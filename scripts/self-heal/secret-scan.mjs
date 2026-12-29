import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Redacted Deep Credential & Secret Leak Scanner for PulseChat.
 *
 * Security guarantees:
 * - Never prints, uploads, or stores actual secret values.
 * - Reports only file/archive paths, secret categories, line/offset info, and
 *   one-way masked SHA-256 fingerprints (`sha256:<10 hex>` + length).
 * - Never executes any extracted binary, APK, DEX, SO, ASAR, or EXE file.
 * - Distinguishes the public scoped Firebase Web browser apiKey in
 *   `firebase-applet-config.json` from private Gemini / Firebase Admin credentials.
 * - Inspects:
 *   - Full repository (`--mode=repo`)
 *   - Changed files (`--mode=changed`)
 *   - Frontend production bundles & source maps (`--mode=bundle`)
 *   - Android APK archives including classes*.dex, assets/, resources.arsc,
 *     res/, XML/JSON/source maps, and lib/**.so (`--mode=apk`)
 *   - Windows EXE installers (safe 7z read-only inspection if available +
 *     bounded ASCII/UTF-16LE string scan), Electron `app.asar` archives (pure
 *     Node.js Chromium pickle parser), `app.asar.unpacked/`, and loose resources (`--mode=exe`)
 */

const SECRET_RULES = [
  { id: 'google-api-key', label: 'Google / Gemini API key (non-Firebase-web)', regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g },
  { id: 'firebase-admin-type', label: 'Firebase Admin / GCP service account JSON', regex: /"type"\s*:\s*"service_account"/g },
  { id: 'firebase-admin-privkey', label: 'Service account private_key_id field', regex: /"private_key_id"\s*:\s*"[0-9a-f]{20,}"/gi },
  { id: 'private-key-block', label: 'PEM private key block', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g },
  { id: 'github-classic-token', label: 'GitHub classic personal/OAuth token', regex: /\bgh[pousr]_[0-9A-Za-z]{36,}\b/g },
  { id: 'github-pat', label: 'GitHub fine-grained PAT', regex: /\bgithub_pat_[0-9A-Za-z_]{22,}\b/g },
  { id: 'openai-anthropic-key', label: 'AI provider secret key (sk-...)', regex: /\bsk-(?:proj-|ant-)?[0-9A-Za-z\-_]{20,}\b/g },
  { id: 'aws-access-key', label: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: 'stripe-live-key', label: 'Stripe live secret key', regex: /\b(?:sk|rk)_live_[0-9A-Za-z]{16,}\b/g },
  { id: 'slack-token', label: 'Slack API token', regex: /\bxox[baprs]-[0-9A-Za-z\-]{10,}\b/g },
  { id: 'db-uri-password', label: 'Database connection URI with embedded credentials', regex: /\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis):\/\/[^:\s'"`]+:[^@\s'"`]{6,}@/gi },
  {
    id: 'env-secret-literal',
    label: 'Hardcoded private env secret assignment',
    regex: /\b(?:GEMINI_API_KEY|GOOGLE_CLIENT_SECRET|PHONE_HASH_SALT|GIPHY_API_KEY|ANDROID_KEYSTORE_PASSWORD|ANDROID_KEY_PASSWORD|WINDOWS_CSC_KEY_PASSWORD|FIREBASE_ADMIN_KEY)\s*[:=]\s*['"](?!MY_GEMINI_API_KEY['"]|YOUR_|REPLACE_|EXAMPLE_|<|\$\{)[^'"\s]{12,}['"]/g,
  },
];

const FORBIDDEN_FILE_PATTERNS = [
  {
    label: 'Environment secret file (.env*)',
    test: (rel) => {
      const base = path.posix.basename(rel);
      return base.startsWith('.env') && base !== '.env.example';
    },
  },
  { label: 'Android signing keystore', test: (rel) => /\.(jks|keystore)$/i.test(rel) },
  { label: 'Private certificate / key file', test: (rel) => /\.(pfx|p12|pem|key|der)$/i.test(rel) },
  { label: 'Service account / Firebase Admin JSON', test: (rel) => /service[-_]?account.*\.json$/i.test(path.posix.basename(rel)) },
];

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'downloads',
  '.gradle',
  'build',
  '.idea',
  '.vscode',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.yml', '.yaml',
  '.md', '.txt', '.html', '.css', '.xml', '.gradle', '.pro', '.properties',
  '.java', '.kt', '.swift', '.sh', '.ps1', '.env', '.example', '.toml',
  '.map', '.cfg', '.conf', '.ini', '.svg',
]);

const MAX_TEXT_BYTES = 8 * 1024 * 1024; // 8 MB per text/source-map file
const MAX_ZIP_ENTRY_BYTES = 32 * 1024 * 1024; // 32 MB per APK entry (zip-bomb protection)
const MAX_ZIP_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB total decompressed scan budget per APK
const MAX_ASAR_HEADER_BYTES = 16 * 1024 * 1024; // 16 MB header guard
const MAX_ASAR_ENTRY_BYTES = 16 * 1024 * 1024; // 16 MB per ASAR entry
const MAX_EXE_SCAN_BYTES = 250 * 1024 * 1024; // 250 MB max raw binary scan per EXE
const MAX_STRING_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB sliding chunk window for raw binary scanning

function parseArgs(argv) {
  const args = {
    rootDir: process.cwd(),
    mode: 'repo', // repo | changed | bundle | apk | exe
    dirs: [],
    reportMd: '',
    reportJson: '',
  };
  for (const raw of argv) {
    if (raw.startsWith('--root=')) args.rootDir = path.resolve(raw.slice('--root='.length).trim());
    if (raw.startsWith('--mode=')) args.mode = raw.slice('--mode='.length).trim();
    if (raw.startsWith('--dir=')) args.dirs.push(raw.slice('--dir='.length).trim());
    if (raw.startsWith('--report-md=')) args.reportMd = raw.slice('--report-md='.length).trim();
    if (raw.startsWith('--report-json=')) args.reportJson = raw.slice('--report-json='.length).trim();
  }
  return args;
}

function normalizeRel(rootDir, absPath) {
  return path.relative(rootDir, absPath).replace(/\\/g, '/');
}

/**
 * Produces a strictly one-way masked fingerprint so zero characters of a real
 * credential ever appear in logs, reports, or artifacts.
 */
export function makeMaskedFingerprint(rawValue) {
  const text = String(rawValue || '');
  const digest = crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 10);
  return `sha256:${digest} (len=${text.length})`;
}

function readPublicFirebaseWebKey(rootDir) {
  try {
    const cfgPath = path.join(rootDir, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return '';
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, ''));
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

function isProbablyTextFile(relPath) {
  const base = path.posix.basename(relPath);
  if (base === '.env' || base.startsWith('.env.') || base === '.gitignore' || base === 'gradlew') return true;
  const ext = path.posix.extname(relPath).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

/**
 * Extracts printable ASCII and UTF-16LE strings from a binary buffer safely in memory
 * (no external process execution, no file extraction to disk).
 */
export function extractPrintableStrings(buffer, { minLength = 12 } = {}) {
  const chunks = [];
  // ASCII printable runs
  let start = -1;
  for (let i = 0; i < buffer.length; i++) {
    const b = buffer[i];
    const isPrintable = b >= 0x20 && b <= 0x7e;
    if (isPrintable) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= minLength) {
        chunks.push(buffer.subarray(start, i).toString('latin1'));
      }
      start = -1;
    }
  }
  if (start !== -1 && buffer.length - start >= minLength) {
    chunks.push(buffer.subarray(start).toString('latin1'));
  }

  // UTF-16LE printable runs (common inside Windows PE/EXE installers and .NET/NSIS strings)
  let uStart = -1;
  let uLen = 0;
  for (let i = 0; i + 1 < buffer.length; i += 2) {
    const lo = buffer[i];
    const hi = buffer[i + 1];
    if (hi === 0x00 && lo >= 0x20 && lo <= 0x7e) {
      if (uStart === -1) {
        uStart = i;
        uLen = 1;
      } else {
        uLen++;
      }
    } else {
      if (uLen >= minLength) {
        chunks.push(buffer.subarray(uStart, uStart + uLen * 2).toString('utf16le'));
      }
      uStart = -1;
      uLen = 0;
    }
  }
  if (uLen >= minLength) {
    chunks.push(buffer.subarray(uStart, uStart + uLen * 2).toString('utf16le'));
  }

  return chunks.join('\n');
}

/**
 * Scans text for private credential patterns and returns ONLY redacted metadata
 * (file path, line number, rule category, and one-way masked SHA-256 fingerprint).
 */
export function scanTextForSecrets(text, { publicFirebaseWebKey = '', fileLabel = 'unknown' } = {}) {
  const findings = [];
  if (!text || typeof text !== 'string') return findings;

  for (const rule of SECRET_RULES) {
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      const matchedVal = match[0];
      // Explicitly permit ONLY the exact public scoped Firebase Web browser apiKey.
      if (
        rule.id === 'google-api-key' &&
        publicFirebaseWebKey &&
        matchedVal === publicFirebaseWebKey
      ) {
        continue;
      }
      const before = text.slice(0, match.index);
      const line = before.split('\n').length;
      findings.push({
        file: fileLabel,
        line,
        ruleId: rule.id,
        rule: rule.label,
        fingerprint: makeMaskedFingerprint(matchedVal),
      });
      if (findings.length >= 25) return findings;
    }
  }
  return findings;
}

/**
 * Streams a raw binary file in overlapping chunks to scan ASCII & UTF-16LE strings
 * without exhausting memory and without executing the file.
 */
function scanBinaryFileStrings(absPath, { publicFirebaseWebKey = '', fileLabel = 'binary', maxBytes = MAX_EXE_SCAN_BYTES } = {}) {
  const findings = [];
  const stat = fs.statSync(absPath);
  const scanLimit = Math.min(stat.size, maxBytes);
  const overlap = 2048;
  const fd = fs.openSync(absPath, 'r');
  try {
    let offset = 0;
    const buf = Buffer.allocUnsafe(MAX_STRING_CHUNK_BYTES);
    while (offset < scanLimit) {
      const toRead = Math.min(MAX_STRING_CHUNK_BYTES, scanLimit - offset);
      const bytesRead = fs.readSync(fd, buf, 0, toRead, offset);
      if (bytesRead <= 0) break;
      const slice = buf.subarray(0, bytesRead);
      const extracted = extractPrintableStrings(slice, { minLength: 12 });
      const hits = scanTextForSecrets(extracted, { publicFirebaseWebKey, fileLabel });
      for (const h of hits) {
        findings.push({ ...h, line: 0 });
      }
      if (findings.length >= 25) break;
      if (offset + bytesRead >= scanLimit) break;
      offset += Math.max(1, bytesRead - overlap);
    }
  } finally {
    fs.closeSync(fd);
  }
  return { findings, truncated: stat.size > maxBytes };
}

function checkForbiddenFilename(relPath) {
  const findings = [];
  for (const rule of FORBIDDEN_FILE_PATTERNS) {
    if (rule.test(relPath)) {
      findings.push({
        file: relPath,
        line: 0,
        ruleId: 'forbidden-file',
        rule: rule.label,
        fingerprint: 'file-presence',
      });
    }
  }
  return findings;
}

function walkFiles(baseDir, rootDir, out = [], { skipIgnored = true } = {}) {
  if (!fs.existsSync(baseDir)) return out;
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipIgnored && entry.isDirectory() && IGNORED_DIRS.has(entry.name)) {
      continue;
    }
    if (entry.isSymbolicLink()) continue;
    const abs = path.join(baseDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(abs, rootDir, out, { skipIgnored });
    } else if (entry.isFile()) {
      out.push(abs);
    }
  }
  return out;
}

function listChangedFiles(rootDir) {
  try {
    const out = execFileSync('git', ['status', '--porcelain', '-uall'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out
      .split('\n')
      .map((line) => line.replace(/^.../, '').replace(/.* -> /, '').trim())
      .filter(Boolean)
      .map((rel) => path.resolve(rootDir, rel))
      .filter((abs) => abs.startsWith(rootDir + path.sep) && fs.existsSync(abs) && fs.statSync(abs).isFile());
  } catch {
    return [];
  }
}

/**
 * Pure Node.js Electron ASAR archive inspector (Chromium pickle header + JSON tree).
 * Reads payloads directly by offset without extracting or executing anything.
 */
export function scanAsarArchive(asarPath, { publicFirebaseWebKey = '', archiveLabel = asarPath } = {}) {
  const findings = [];
  const stats = {
    entriesScanned: 0,
    skippedUnpacked: 0,
    skippedOversized: 0,
    parsed: false,
  };

  let fd;
  try {
    fd = fs.openSync(asarPath, 'r');
    const pre = Buffer.alloc(16);
    if (fs.readSync(fd, pre, 0, 16, 0) < 16) {
      return { findings, stats };
    }
    // Chromium ASAR header layout:
    // [0..3] uint32 sizePickleSize (usually 4)
    // [4..7] uint32 headerPickleSize
    // [8..11] uint32 headerPayloadSize
    // [12..15] uint32 jsonLength
    const headerPickleSize = pre.readUInt32LE(4);
    const jsonLength = pre.readUInt32LE(12);
    if (jsonLength === 0 || jsonLength > MAX_ASAR_HEADER_BYTES || headerPickleSize < jsonLength + 4) {
      return { findings, stats };
    }
    const headerBuf = Buffer.alloc(jsonLength);
    fs.readSync(fd, headerBuf, 0, jsonLength, 16);
    const tree = JSON.parse(headerBuf.toString('utf8'));
    const dataOffsetBase = 8 + headerPickleSize;
    stats.parsed = true;

    const visit = (node, prefix) => {
      if (!node || typeof node !== 'object' || !node.files || typeof node.files !== 'object') return;
      for (const [name, meta] of Object.entries(node.files)) {
        const entryPath = prefix ? `${prefix}/${name}` : name;
        if (!meta || typeof meta !== 'object') continue;
        if (meta.files) {
          visit(meta, entryPath);
          continue;
        }
        const entryLabel = `${archiveLabel}!/${entryPath}`;
        for (const f of checkForbiddenFilename(entryPath)) {
          findings.push({ ...f, file: entryLabel });
        }
        if (meta.unpacked) {
          stats.skippedUnpacked++;
          continue;
        }
        const size = Number(meta.size || 0);
        const offset = Number(meta.offset || 0);
        if (!Number.isFinite(size) || !Number.isFinite(offset) || size <= 0) continue;
        if (size > MAX_ASAR_ENTRY_BYTES) {
          stats.skippedOversized++;
          continue;
        }
        if (!isProbablyTextFile(entryPath) && !entryPath.toLowerCase().endsWith('.node')) {
          continue;
        }
        const payload = Buffer.alloc(size);
        fs.readSync(fd, payload, 0, size, dataOffsetBase + offset);
        stats.entriesScanned++;
        if (entryPath.toLowerCase().endsWith('.node')) {
          const extracted = extractPrintableStrings(payload, { minLength: 12 });
          findings.push(...scanTextForSecrets(extracted, { publicFirebaseWebKey, fileLabel: entryLabel }));
        } else {
          findings.push(...scanTextForSecrets(payload.toString('utf8'), { publicFirebaseWebKey, fileLabel: entryLabel }));
        }
      }
    };

    visit(tree, '');
  } catch (err) {
    stats.error = err instanceof Error ? err.message : String(err);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }

  return { findings, stats };
}

/**
 * Deep Android APK inspector (DEX bytecode strings, assets, source maps,
 * resources.arsc strings, XML/JSON configs, and lib/**.so strings).
 * Uses Python stdlib zipfile in-memory with strict zip-bomb caps (never executes).
 */
export function scanApkArchiveDeep(apkPath, { publicFirebaseWebKey = '', archiveLabel = apkPath } = {}) {
  const pyScript = String.raw`
import json, re, sys, zipfile

apk_path = sys.argv[1]
public_key = sys.argv[2]
label = sys.argv[3]
max_entry = int(sys.argv[4])
max_total = int(sys.argv[5])

rules = [
    ("google-api-key", "Google / Gemini API key (non-Firebase-web)", re.compile(r"\bAIza[0-9A-Za-z\-_]{35}\b")),
    ("firebase-admin-type", "Firebase Admin / GCP service account JSON", re.compile(r'"type"\s*:\s*"service_account"')),
    ("firebase-admin-privkey", "Service account private_key_id field", re.compile(r'"private_key_id"\s*:\s*"[0-9a-f]{20,}"', re.I)),
    ("private-key-block", "PEM private key block", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
    ("github-classic-token", "GitHub classic personal/OAuth token", re.compile(r"\bgh[pousr]_[0-9A-Za-z]{36,}\b")),
    ("github-pat", "GitHub fine-grained PAT", re.compile(r"\bgithub_pat_[0-9A-Za-z_]{22,}\b")),
    ("openai-anthropic-key", "AI provider secret key (sk-...)", re.compile(r"\bsk-(?:proj-|ant-)?[0-9A-Za-z\-_]{20,}\b")),
    ("aws-access-key", "AWS Access Key ID", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("stripe-live-key", "Stripe live secret key", re.compile(r"\b(?:sk|rk)_live_[0-9A-Za-z]{16,}\b")),
    ("slack-token", "Slack API token", re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{10,}\b")),
    ("db-uri-password", "Database connection URI with embedded credentials", re.compile(r"\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis)://[^:\s'\"\x60]+:[^@\s'\"\x60]{6,}@", re.I)),
    ("env-secret-literal", "Hardcoded private env secret assignment", re.compile(r"\b(?:GEMINI_API_KEY|GOOGLE_CLIENT_SECRET|PHONE_HASH_SALT|GIPHY_API_KEY|ANDROID_KEYSTORE_PASSWORD|ANDROID_KEY_PASSWORD|WINDOWS_CSC_KEY_PASSWORD|FIREBASE_ADMIN_KEY)\s*[:=]\s*['\"](?!MY_GEMINI_API_KEY['\"]|YOUR_|REPLACE_|EXAMPLE_|<|\$\{)[^'\"\s]{12,}['\"]")),
]

import hashlib
def fp(val):
    return f"sha256:{hashlib.sha256(val.encode('utf-8', 'ignore')).hexdigest()[:10]} (len={len(val)})"

def scan_text(text, entry_name):
    hits = []
    for rid, rlabel, rx in rules:
        for m in rx.finditer(text):
            val = m.group(0)
            if rid == "google-api-key" and public_key and val == public_key:
                continue
            line = text[:m.start()].count("\n") + 1
            hits.append({"file": f"{label}!/{entry_name}", "line": line, "ruleId": rid, "rule": rlabel, "fingerprint": fp(val)})
            if len(hits) >= 25:
                return hits
    return hits

ascii_re = re.compile(rb"[\x20-\x7e]{12,}")
utf16_re = re.compile(rb"(?:[\x20-\x7e]\x00){12,}")
text_exts = (".js", ".mjs", ".cjs", ".json", ".xml", ".properties", ".txt", ".html", ".css", ".map", ".svg", ".cfg", ".conf", ".ini", ".pro")
findings = []
stats = {"entriesTotal": 0, "dexScanned": 0, "assetsScanned": 0, "resourcesScanned": 0, "nativeLibsScanned": 0, "skippedOversized": 0, "parsed": True}
total_read = 0

with zipfile.ZipFile(apk_path, "r") as zf:
    for info in zf.infolist():
        if info.is_dir():
            continue
        name = info.filename
        low = name.lower()
        base = name.rsplit("/", 1)[-1].lower()
        stats["entriesTotal"] += 1

        if (base.startswith(".env") and base != ".env.example") or base.endswith((".jks", ".keystore", ".pfx", ".p12", ".pem", ".key", ".der")) or re.match(r".*service[-_]?account.*\.json$", base):
            findings.append({"file": f"{label}!/{name}", "line": 0, "ruleId": "artifact-forbidden-entry", "rule": "APK-এর ভেতরে গোপন ফাইল শনাক্ত হয়েছে", "fingerprint": "file-presence"})

        is_dex = low.endswith(".dex")
        is_arsc = low == "resources.arsc"
        is_so = low.endswith(".so")
        is_text = low.endswith(text_exts) or (base.startswith(".env"))

        if not (is_dex or is_arsc or is_so or is_text):
            continue
        if info.file_size > max_entry or (total_read + info.file_size) > max_total:
            stats["skippedOversized"] += 1
            continue

        raw = zf.read(info)
        total_read += len(raw)

        if is_dex:
            stats["dexScanned"] += 1
            text = "\n".join(m.decode("latin1") for m in ascii_re.findall(raw))
            hits = scan_text(text, name)
            for h in hits:
                h["line"] = 0
                h["rule"] = f"[DEX] {h['rule']}"
            findings.extend(hits)
        elif is_arsc:
            stats["resourcesScanned"] += 1
            parts = [m.decode("latin1") for m in ascii_re.findall(raw)]
            parts.extend(m.decode("utf-16le", "ignore") for m in utf16_re.findall(raw))
            hits = scan_text("\n".join(parts), name)
            for h in hits:
                h["line"] = 0
                h["rule"] = f"[resources.arsc] {h['rule']}"
            findings.extend(hits)
        elif is_so:
            stats["nativeLibsScanned"] += 1
            parts = [m.decode("latin1") for m in ascii_re.findall(raw)]
            hits = scan_text("\n".join(parts), name)
            for h in hits:
                h["line"] = 0
                h["rule"] = f"[native .so] {h['rule']}"
            findings.extend(hits)
        else:
            if low.startswith("assets/"):
                stats["assetsScanned"] += 1
            else:
                stats["resourcesScanned"] += 1
            findings.extend(scan_text(raw.decode("utf-8", "ignore"), name))

print(json.dumps({"findings": findings, "stats": stats}))
`;

  try {
    const out = execFileSync(
      'python3',
      ['-c', pyScript, apkPath, publicFirebaseWebKey, archiveLabel, String(MAX_ZIP_ENTRY_BYTES), String(MAX_ZIP_TOTAL_BYTES)],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, maxBuffer: 16 * 1024 * 1024 }
    );
    return JSON.parse(out);
  } catch (err) {
    return {
      findings: [],
      stats: {
        parsed: false,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

/**
 * Attempts safe read-only NSIS/EXE archive listing via 7z (if installed on the runner)
 * without executing the installer. Never extracts executable binaries to run.
 */
function tryListExeWith7z(exePath, exeLabel) {
  const findings = [];
  let available = false;
  let listedEntries = 0;
  for (const bin of ['7z', '7za']) {
    try {
      const out = execFileSync(bin, ['l', '-slt', exePath], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 45_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      available = true;
      for (const line of out.split('\n')) {
        const m = line.match(/^Path\s*=\s*(.+)$/);
        if (!m) continue;
        const entryPath = m[1].trim().replace(/\\/g, '/');
        if (!entryPath || entryPath === exePath.replace(/\\/g, '/')) continue;
        listedEntries++;
        for (const f of checkForbiddenFilename(entryPath)) {
          findings.push({ ...f, file: `${exeLabel}!/${entryPath}` });
        }
      }
      break;
    } catch {
      // 7z unavailable or archive format unsupported; fallback to raw string scan
    }
  }
  return { available, listedEntries, findings };
}

/**
 * Runs redacted deep secret scanning across repo, changed files, frontend bundles,
 * Android APKs (DEX/assets/resources/so), or Windows EXEs / Electron ASARs.
 * @param {{ rootDir?: string, mode?: string, dirs?: string[] }} [options]
 */
export function runSecretScan({ rootDir = process.cwd(), mode = 'repo', dirs = [] } = {}) {
  const publicFirebaseWebKey = readPublicFirebaseWebKey(rootDir);
  const findings = [];
  const scannedFiles = [];
  const coverageNotes = [];
  const details = {
    apkStats: [],
    asarStats: [],
    exeStats: [],
  };

  let targets = [];
  if (mode === 'changed') {
    targets = listChangedFiles(rootDir);
  } else if (mode === 'bundle' || mode === 'apk' || mode === 'exe') {
    const defaultDirs =
      mode === 'bundle'
        ? ['dist']
        : mode === 'apk'
          ? ['android/app/build/outputs/apk']
          : ['release/windows'];
    const scanDirs = dirs.length > 0 ? dirs : defaultDirs;
    for (const d of scanDirs) {
      const absDir = path.resolve(rootDir, d);
      if (absDir.startsWith(rootDir + path.sep) || absDir === rootDir) {
        if (fs.existsSync(absDir) && fs.statSync(absDir).isFile()) {
          targets.push(absDir);
        } else {
          walkFiles(absDir, rootDir, targets, { skipIgnored: false });
        }
      }
    }
  } else {
    walkFiles(rootDir, rootDir, targets, { skipIgnored: true });
    const capAssets = path.join(rootDir, 'android/app/src/main/assets/public');
    if (fs.existsSync(capAssets)) {
      walkFiles(capAssets, rootDir, targets, { skipIgnored: false });
    }
  }

  const uniqueTargets = [...new Set(targets)];
  for (const abs of uniqueTargets) {
    const rel = normalizeRel(rootDir, abs);
    const low = rel.toLowerCase();
    scannedFiles.push(rel);

    if (mode !== 'bundle') {
      findings.push(...checkForbiddenFilename(rel));
    } else if (/\.(env|jks|keystore|pfx|p12|pem|key)$/i.test(rel) || path.posix.basename(rel).startsWith('.env')) {
      findings.push({
        file: rel,
        line: 0,
        ruleId: 'bundle-forbidden-file',
        rule: 'প্রোডাকশন বান্ডেলের ভেতরে গোপন ফাইল পাওয়া গেছে',
        fingerprint: 'file-presence',
      });
    }

    if (low.endsWith('.apk')) {
      const apkRes = scanApkArchiveDeep(abs, { publicFirebaseWebKey, archiveLabel: rel });
      findings.push(...apkRes.findings);
      details.apkStats.push({ file: rel, ...apkRes.stats });
      if (!apkRes.stats.parsed) {
        coverageNotes.push(`APK deep scan আংশিক/ব্যর্থ (${rel}): ${apkRes.stats.error || 'python3 zipfile অপ্রাপ্য'}`);
      } else if (apkRes.stats.skippedOversized > 0) {
        coverageNotes.push(`APK ${rel}: ${apkRes.stats.skippedOversized}টি অতিবৃহৎ এন্ট্রি নিরাপত্তা সীমার কারণে বাদ দেওয়া হয়েছে।`);
      }
      continue;
    }

    if (low.endsWith('.asar')) {
      const asarRes = scanAsarArchive(abs, { publicFirebaseWebKey, archiveLabel: rel });
      findings.push(...asarRes.findings);
      details.asarStats.push({ file: rel, ...asarRes.stats });
      if (!asarRes.stats.parsed) {
        coverageNotes.push(`ASAR পার্স ব্যর্থ (${rel}): ${asarRes.stats.error || 'অবৈধ হেডার'}`);
      }
      continue;
    }

    if (low.endsWith('.exe')) {
      const archiveCheck = tryListExeWith7z(abs, rel);
      findings.push(...archiveCheck.findings);
      const binRes = scanBinaryFileStrings(abs, { publicFirebaseWebKey, fileLabel: rel });
      findings.push(...binRes.findings);
      details.exeStats.push({
        file: rel,
        sevenZipListing: archiveCheck.available,
        archiveEntriesListed: archiveCheck.listedEntries,
        rawStringScanTruncated: binRes.truncated,
      });
      if (!archiveCheck.available) {
        coverageNotes.push(`Windows EXE (${rel}): 7z অপ্রাপ্য থাকায় শুধু ASCII/UTF-16LE string স্ক্যান চালানো হয়েছে (NSIS LZMA-কম্প্রেসড পে-লোড সম্পূর্ণ খুলতে win-unpacked/resources/app.asar স্ক্যান ও 7z ব্যবহার করুন)।`);
      } else if (binRes.truncated) {
        coverageNotes.push(`Windows EXE (${rel}): ফাইল আকার সীমার কারণে আংশিক string স্ক্যান চালানো হয়েছে।`);
      }
      continue;
    }

    if (low.endsWith('.node') || low.endsWith('.dll') || low.endsWith('.so')) {
      const binRes = scanBinaryFileStrings(abs, { publicFirebaseWebKey, fileLabel: rel });
      findings.push(...binRes.findings);
      continue;
    }

    if (!isProbablyTextFile(rel)) continue;
    const stat = fs.statSync(abs);
    if (stat.size > MAX_TEXT_BYTES) {
      coverageNotes.push(`টেক্সট ফাইল ${rel} (${stat.size} B) স্ক্যান সীমার বাইরে থাকায় বাদ দেওয়া হয়েছে।`);
      continue;
    }
    const text = fs.readFileSync(abs, 'utf8');
    findings.push(...scanTextForSecrets(text, { publicFirebaseWebKey, fileLabel: rel }));
  }

  // Deduplicate identical (file, line, ruleId, fingerprint)
  const seen = new Set();
  const uniqueFindings = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.ruleId}:${f.fingerprint || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueFindings.push(f);
    }
  }

  return {
    timestamp: new Date().toISOString(),
    mode,
    filesScanned: scannedFiles.length,
    publicFirebaseWebKeyRecognized: Boolean(publicFirebaseWebKey),
    findingsCount: uniqueFindings.length,
    clean: uniqueFindings.length === 0,
    findings: uniqueFindings,
    details,
    coverageNotes,
  };
}

export function formatSecretScanMarkdown(result) {
  const modeLabel =
    result.mode === 'bundle'
      ? 'প্রোডাকশন ফ্রন্টএন্ড বান্ডেল ও Source Map স্ক্যান'
      : result.mode === 'apk'
        ? 'Android APK Deep স্ক্যান (DEX, assets, resources.arsc, .so)'
        : result.mode === 'exe'
          ? 'Windows EXE ও Electron ASAR স্ক্যান'
          : result.mode === 'changed'
            ? 'পরিবর্তিত ফাইল স্ক্যান'
            : 'সম্পূর্ণ রিপোজিটরি স্ক্যান';

  const lines = [
    `## গোপন কী ও সিক্রেট সুরক্ষা স্ক্যান (${modeLabel})`,
    '',
    `- **স্ক্যানকৃত ফাইল:** ${result.filesScanned}`,
    `- **ফলাফল:** **${result.clean ? 'নিরাপদ (পরীক্ষিত অংশে কোনো প্রাইভেট সিক্রেট লিক পাওয়া যায়নি)' : `সতর্কতা — ${result.findingsCount}টি সম্ভাব্য লিক শনাক্ত!`}**`,
    `- **নোট:** কোনো সিক্রেটের আসল মান কখনোই প্রিন্ট বা আপলোড করা হয় না; শুধুমাত্র পাথ, ধরন এবং one-way masked fingerprint (\`sha256:...\`) দেখানো হয়। পাবলিক Firebase Web \`apiKey\` (যদি থাকে) আলাদাভাবে চিহ্নিত করা হয়।`,
    '',
  ];

  if (result.details?.apkStats?.length > 0) {
    lines.push('### APK Deep Inspection সারাংশ');
    for (const s of result.details.apkStats) {
      lines.push(
        `- \`${s.file}\`: মোট এন্ট্রি **${s.entriesTotal ?? 0}**, DEX **${s.dexScanned ?? 0}**, assets **${s.assetsScanned ?? 0}**, resources **${s.resourcesScanned ?? 0}**, native .so **${s.nativeLibsScanned ?? 0}**`
      );
    }
    lines.push('');
  }
  if (result.details?.asarStats?.length > 0) {
    lines.push('### Electron ASAR Inspection সারাংশ');
    for (const s of result.details.asarStats) {
      lines.push(`- \`${s.file}\`: স্ক্যানকৃত এন্ট্রি **${s.entriesScanned ?? 0}**, unpacked skip **${s.skippedUnpacked ?? 0}**`);
    }
    lines.push('');
  }
  if (result.details?.exeStats?.length > 0) {
    lines.push('### Windows EXE Inspection সারাংশ');
    for (const s of result.details.exeStats) {
      lines.push(
        `- \`${s.file}\`: 7z listing **${s.sevenZipListing ? `হ্যাঁ (${s.archiveEntriesListed} এন্ট্রি)` : 'না (string scan)'}**, truncated **${s.rawStringScanTruncated ? 'হ্যাঁ' : 'না'}**`
      );
    }
    lines.push('');
  }

  if (result.findings.length > 0) {
    lines.push('| ফাইল / আর্টিফ্যাক্ট | লাইন | ধরন | Masked Fingerprint |');
    lines.push('| :--- | :---: | :--- | :--- |');
    for (const f of result.findings) {
      lines.push(`| \`${f.file}\` | ${f.line > 0 ? f.line : '-'} | ${f.rule} | \`${f.fingerprint || 'n/a'}\` |`);
    }
    lines.push(
      '',
      '### জরুরি করণীয় (স্বয়ংক্রিয়ভাবে কোনো কী ডিলিট বা রোটেশন করা হয়নি)',
      '1. এই বিল্ড/PR প্রকাশ বা মার্জ করা বন্ধ রাখুন।',
      '2. সংশ্লিষ্ট কীটি সার্ভার বা GitHub Secrets থেকে নিরাপদে রোটেশন করুন — বিস্তারিত দেখুন `SECRET_PROTECTION_GUIDE_BN.md`।',
      '3. প্রাইভেট কী সবসময় শুধু ব্যাকএন্ড Environment Variable বা GitHub Secrets-এ রাখুন।'
    );
  }

  if (result.coverageNotes?.length > 0) {
    lines.push('', '### স্ক্যান সীমাবদ্ধতা ও নোট');
    for (const note of result.coverageNotes) {
      lines.push(`- ${note}`);
    }
  }

  return `${lines.join('\n')}\n`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = runSecretScan({
    rootDir: args.rootDir,
    mode: args.mode,
    dirs: args.dirs,
  });
  const md = formatSecretScanMarkdown(result);

  if (args.reportJson) {
    const out = path.resolve(args.rootDir, args.reportJson);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }
  if (args.reportMd) {
    const out = path.resolve(args.rootDir, args.reportMd);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md, 'utf8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${md}\n`, 'utf8');
  }

  console.log(md);
  if (!result.clean) {
    console.error(`SECRET_SCAN_BLOCKED: ${result.findingsCount} finding(s) detected (values redacted; masked fingerprints only).`);
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  main();
}
