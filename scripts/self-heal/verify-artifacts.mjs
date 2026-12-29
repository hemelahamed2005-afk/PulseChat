import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    platform: 'android',
    dirs: [],
    extensions: [],
    minBytes: 1024,
    outputJson: 'artifact-verification.json',
    summaryMd: '',
  };
  for (const raw of argv) {
    if (raw.startsWith('--platform=')) args.platform = raw.slice('--platform='.length).trim();
    if (raw.startsWith('--dir=')) args.dirs.push(raw.slice('--dir='.length).trim());
    if (raw.startsWith('--ext=')) args.extensions.push(raw.slice('--ext='.length).trim().toLowerCase());
    if (raw.startsWith('--min-bytes=')) {
      const n = Number(raw.slice('--min-bytes='.length).trim());
      if (Number.isFinite(n) && n >= 0) args.minBytes = n;
    }
    if (raw.startsWith('--output-json=')) args.outputJson = raw.slice('--output-json='.length).trim();
    if (raw.startsWith('--summary-md=')) args.summaryMd = raw.slice('--summary-md='.length).trim();
  }
  return args;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

/**
 * Verifies built APK/EXE artifacts exist, meet minimum size thresholds, and computes SHA-256 checksums.
 * @param {{ rootDir?: string, platform?: string, dirs?: string[], extensions?: string[], minBytes?: number }} [options]
 */
export function verifyBuildArtifacts({
  rootDir = process.cwd(),
  platform = 'android',
  dirs = [],
  extensions = ['.apk'],
  minBytes = 100 * 1024,
} = {}) {
  const extSet = new Set(extensions.map((e) => (e.startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`)));
  const found = [];
  const errors = [];

  for (const relDir of dirs) {
    const absDir = path.resolve(rootDir, relDir);
    if (!fs.existsSync(absDir)) continue;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!extSet.has(ext)) continue;
      const absFile = path.join(absDir, entry.name);
      const stat = fs.statSync(absFile);
      const sha256 = sha256File(absFile);
      const isPrimary = ext === '.apk' || ext === '.exe';
      const sizeOk = !isPrimary || stat.size >= minBytes;
      if (!sizeOk) {
        errors.push(`ফাইলের আকার সন্দেহজনকভাবে ছোট (${formatSize(stat.size)} < ${formatSize(minBytes)}): ${entry.name}`);
      }
      let variant = 'artifact';
      if (ext === '.apk') {
        if (/unsigned/i.test(entry.name)) variant = 'release-unsigned';
        else if (/release/i.test(entry.name)) variant = 'release-signed';
        else if (/debug/i.test(entry.name)) variant = 'debug-installable';
      } else if (ext === '.exe') {
        variant = 'windows-setup-exe';
      }
      found.push({
        file: entry.name,
        relativePath: path.relative(rootDir, absFile).replace(/\\/g, '/'),
        sizeBytes: stat.size,
        sizeFormatted: formatSize(stat.size),
        sha256,
        variant,
        sizeOk,
      });
    }
  }

  const primaryCount = found.filter((f) => f.file.endsWith('.apk') || f.file.endsWith('.exe')).length;
  if (primaryCount === 0) {
    errors.push(`কোনো ${platform === 'windows' ? '.exe' : '.apk'} Artifact পাওয়া যায়নি।`);
  }

  const ok = primaryCount > 0 && errors.length === 0;
  return {
    timestamp: new Date().toISOString(),
    platform,
    minBytes,
    ok,
    artifacts: found,
    errors,
  };
}

export function formatArtifactMarkdown(result) {
  const title = result.platform === 'windows' ? 'Windows Setup EXE' : 'Android APK';
  const lines = [
    `## ${title} Artifact যাচাই রিপোর্ট`,
    '',
    `- **অবস্থা:** **${result.ok ? 'যাচাই সফল' : 'ব্যর্থ'}**`,
    `- **মোট ফাইল:** ${result.artifacts.length}`,
    '',
  ];
  if (result.artifacts.length > 0) {
    lines.push('| ফাইল | ধরন | আকার | SHA-256 (প্রথম ১৬ অক্ষর) | স্ট্যাটাস |');
    lines.push('| :--- | :--- | :---: | :--- | :---: |');
    for (const a of result.artifacts) {
      lines.push(
        `| \`${a.file}\` | ${a.variant} | ${a.sizeFormatted} | \`${a.sha256.slice(0, 16)}…\` | ${a.sizeOk ? 'OK' : 'ছোট'} |`
      );
    }
  }
  if (result.errors.length > 0) {
    lines.push('', '### ত্রুটিসমূহ');
    for (const err of result.errors) lines.push(`- ${err}`);
  }
  return `${lines.join('\n')}\n`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = verifyBuildArtifacts({
    rootDir: process.cwd(),
    platform: args.platform,
    dirs: args.dirs,
    extensions: args.extensions.length > 0 ? args.extensions : args.platform === 'windows' ? ['.exe', '.blockmap'] : ['.apk'],
    minBytes: args.minBytes,
  });

  const md = formatArtifactMarkdown(result);
  if (args.outputJson) {
    const out = path.resolve(process.cwd(), args.outputJson);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }
  if (args.summaryMd) {
    const out = path.resolve(process.cwd(), args.summaryMd);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md, 'utf8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${md}\n`, 'utf8');
  }
  console.log(md);
  if (!result.ok) {
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  main();
}
