import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  DEFAULT_HOSTED_SERVER_URL,
  detectSecretPatterns,
  generateBengaliReport,
  isProtectedPath,
  isSafeBranchForSelfHeal,
  isValidHttpsOrLocalOrigin,
} from './rules.mjs';
import { runSafeRepairs } from './diagnose-and-repair.mjs';
import { runHealthCheck } from './health-check.mjs';
import { verifyBuildArtifacts } from './verify-artifacts.mjs';
import {
  extractPrintableStrings,
  formatSecretScanMarkdown,
  makeMaskedFingerprint,
  runSecretScan,
  scanApkArchiveDeep,
  scanAsarArchive,
  scanTextForSecrets,
} from './secret-scan.mjs';

test('isProtectedPath blocks Firebase identity, rules, lockfile, secrets, and platform workflows', () => {
  assert.equal(isProtectedPath('firebase-applet-config.json'), true);
  assert.equal(isProtectedPath('firestore.rules'), true);
  assert.equal(isProtectedPath('bun.lock'), true);
  assert.equal(isProtectedPath('.env'), true);
  assert.equal(isProtectedPath('.env.production'), true);
  assert.equal(isProtectedPath('android/app/google-services.json'), true);
  assert.equal(isProtectedPath('keys/release.keystore'), true);
  assert.equal(isProtectedPath('.github/workflows/build-android.yml'), true);
  assert.equal(isProtectedPath('.github/workflows/build-windows.yml'), true);
  assert.equal(isProtectedPath('src/services/firebaseClient.ts'), true);

  assert.equal(isProtectedPath('.env.example'), false);
  assert.equal(isProtectedPath('electron/runtime-config.json'), false);
  assert.equal(isProtectedPath('.gitignore'), false);
});

test('detectSecretPatterns flags common leaked credentials', () => {
  assert.deepEqual(detectSecretPatterns('const ok = "https://pulsechat-xu9f.onrender.com";'), []);
  const fakeGoogleKey = 'AIza' + 'SyD' + '1'.repeat(32);
  const fakePrivateKey = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
  const fakeGitHubToken = 'ghp_' + 'a'.repeat(36);
  assert.ok(detectSecretPatterns(fakeGoogleKey).length > 0);
  assert.ok(detectSecretPatterns(fakePrivateKey).length > 0);
  assert.ok(detectSecretPatterns(fakeGitHubToken).length > 0);
});

test('isSafeBranchForSelfHeal prevents infinite repair loops on automated branches', () => {
  assert.equal(isSafeBranchForSelfHeal('main'), true);
  assert.equal(isSafeBranchForSelfHeal('feature/chat-fix'), true);
  assert.equal(isSafeBranchForSelfHeal('self-heal/auto-repair-123'), false);
  assert.equal(isSafeBranchForSelfHeal('backup/pre-heal-123'), false);
  assert.equal(isSafeBranchForSelfHeal(''), false);
});

test('isValidHttpsOrLocalOrigin allows HTTPS and localhost HTTP only', () => {
  assert.equal(isValidHttpsOrLocalOrigin('https://pulsechat-xu9f.onrender.com'), true);
  assert.equal(isValidHttpsOrLocalOrigin('http://localhost:3000'), true);
  assert.equal(isValidHttpsOrLocalOrigin('http://insecure.example.com'), false);
  assert.equal(isValidHttpsOrLocalOrigin('app://pulsechat'), false);
});

test('runSafeRepairs repairs only low-risk config issues and never modifies firebase-applet-config.json', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-heal-test-'));
  try {
    const fbOriginal = '{"projectId":"demo-proj","authDomain":"demo.firebaseapp.com"}\n';
    fs.writeFileSync(path.join(tempDir, 'firebase-applet-config.json'), fbOriginal, 'utf8');
    fs.writeFileSync(path.join(tempDir, 'package.json'), '\uFEFF{"name":"pulsechat"}\n', 'utf8');
    fs.writeFileSync(path.join(tempDir, '.gitignore'), 'node_modules/\n', 'utf8');

    const result = runSafeRepairs({ rootDir: tempDir, allowRepairs: true });
    assert.ok(result.repairsApplied.some((r) => r.file === 'electron/runtime-config.json'));
    assert.ok(result.repairsApplied.some((r) => r.file === 'package.json'));
    assert.ok(result.repairsApplied.some((r) => r.file === '.gitignore'));

    const runtimeCfg = JSON.parse(
      fs.readFileSync(path.join(tempDir, 'electron', 'runtime-config.json'), 'utf8')
    );
    assert.equal(runtimeCfg.serverUrl, DEFAULT_HOSTED_SERVER_URL);

    // Protected Firebase config must remain byte-for-byte identical.
    assert.equal(
      fs.readFileSync(path.join(tempDir, 'firebase-applet-config.json'), 'utf8'),
      fbOriginal
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('runHealthCheck detects insecure Electron preload, open Firestore rules, and Capacitor cleartext warnings', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-health-test-'));
  try {
    fs.mkdirSync(path.join(tempDir, 'electron'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'src/utils'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'android/app'), { recursive: true });

    fs.writeFileSync(path.join(tempDir, 'tsconfig.json'), '{"compilerOptions":{}}', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'electron/main.cjs'), 'const opts = { contextIsolation: true, nodeIntegration: true, sandbox: false, webSecurity: true };', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'electron/preload.cjs'), "const fs = require('node:fs');", 'utf8');
    fs.writeFileSync(path.join(tempDir, 'electron/runtime-config.json'), JSON.stringify({ serverUrl: 'app://pulsechat', apiBaseUrl: 'app://pulsechat' }), 'utf8');
    fs.writeFileSync(path.join(tempDir, 'capacitor.config.ts'), "export default { server: { androidScheme: 'http', cleartext: true }, android: { allowMixedContent: true } };", 'utf8');
    fs.writeFileSync(path.join(tempDir, 'firestore.rules'), 'rules_version = "2"; match /{document=**} { allow read, write: if true; }', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'firebase-applet-config.json'), JSON.stringify({ projectId: 'demo', authDomain: 'demo.firebaseapp.com', firestoreDatabaseId: 'db1' }), 'utf8');

    const result = await runHealthCheck({ rootDir: tempDir });
    assert.equal(result.healthy, false);
    assert.ok(result.checks.some((c) => c.name === 'Window security flags' && c.status === 'error'));
    assert.ok(result.checks.some((c) => c.name === 'Preload sandbox safety' && c.status === 'error'));
    assert.ok(result.checks.some((c) => c.name === 'electron/runtime-config.json origin' && c.status === 'error'));
    assert.ok(result.checks.some((c) => c.name === 'firestore.rules security check (read-only)' && c.status === 'error'));
    assert.ok(result.checks.some((c) => c.name === 'Android WebView HTTPS security' && c.status === 'warn'));
    assert.ok(result.checks.some((c) => c.name === 'build/icon.png' && c.status === 'warn'));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('verifyBuildArtifacts validates APK/EXE existence, size threshold, variants, and SHA-256', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-artifact-test-'));
  try {
    const apkDir = path.join(tempDir, 'apk');
    const winDir = path.join(tempDir, 'win');
    fs.mkdirSync(apkDir, { recursive: true });
    fs.mkdirSync(winDir, { recursive: true });

    fs.writeFileSync(path.join(apkDir, 'app-debug.apk'), Buffer.alloc(1500, 1));
    fs.writeFileSync(path.join(apkDir, 'app-release-unsigned.apk'), Buffer.alloc(1600, 2));
    const apkRes = verifyBuildArtifacts({
      rootDir: tempDir,
      platform: 'android',
      dirs: ['apk'],
      extensions: ['.apk'],
      minBytes: 1024,
    });
    assert.equal(apkRes.ok, true);
    assert.equal(apkRes.artifacts.length, 2);
    assert.ok(apkRes.artifacts.every((a) => /^[a-f0-9]{64}$/.test(a.sha256)));
    assert.ok(apkRes.artifacts.some((a) => a.variant === 'debug-installable'));
    assert.ok(apkRes.artifacts.some((a) => a.variant === 'release-unsigned'));

    // Tiny EXE must fail minimum size check
    fs.writeFileSync(path.join(winDir, 'PulseChat-Setup-1.0.0-x64.exe'), Buffer.alloc(500, 3));
    const winBad = verifyBuildArtifacts({
      rootDir: tempDir,
      platform: 'windows',
      dirs: ['win'],
      extensions: ['.exe'],
      minBytes: 1024,
    });
    assert.equal(winBad.ok, false);
    assert.ok(winBad.errors.length > 0);

    // Missing directory must fail
    const missing = verifyBuildArtifacts({
      rootDir: tempDir,
      platform: 'windows',
      dirs: ['does-not-exist'],
      extensions: ['.exe'],
      minBytes: 1024,
    });
    assert.equal(missing.ok, false);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('generateBengaliReport includes backup rollback command and never claims success on error', () => {
  const failedReport = generateBengaliReport({
    timestamp: '2026-12-28T00:00:00Z',
    mode: 'diagnose-and-repair',
    branch: 'main',
    backupBranch: 'backup/pre-heal-99',
    prMode: true,
    issuesFound: ['Sample issue'],
    repairsApplied: [{ file: '.gitignore', description: 'Added rule' }],
    manualIssues: [],
    verification: {
      ran: true,
      lintPassed: true,
      testsPassed: false,
      buildPassed: true,
      electronSyntaxPassed: true,
    },
    healthCheck: { counts: { ok: 10, warn: 1, error: 1 } },
    errorLogs: [{ step: 'Unit Tests', output: 'AssertionError' }],
  });
  assert.match(failedReport, /ব্যর্থ/);
  assert.doesNotMatch(failedReport, /\*\*সফল/);
  assert.match(failedReport, /backup\/pre-heal-99/);

  const okReport = generateBengaliReport({
    timestamp: '2026-12-28T00:00:00Z',
    mode: 'diagnose-and-repair',
    branch: 'main',
    backupBranch: 'backup/pre-heal-100',
    prMode: true,
    issuesFound: ['Sample issue'],
    repairsApplied: [{ file: '.gitignore', description: 'Added rule' }],
    manualIssues: [],
    verification: {
      ran: true,
      lintPassed: true,
      testsPassed: true,
      buildPassed: true,
      electronSyntaxPassed: true,
    },
    healthCheck: { counts: { ok: 12, warn: 0, error: 0 } },
    errorLogs: [],
  });
  assert.match(okReport, /সফল/);
  assert.match(okReport, /Pull Request/);
  assert.match(okReport, /backup\/pre-heal-100/);
});

test('secret-scan blocks private keys, redacts secret values, and allows only public Firebase web key', () => {
  const pubKey = 'AIza' + 'SyP' + '2'.repeat(32);
  const leakedGeminiKey = 'AIza' + 'SyG' + '9'.repeat(32);
  const fakeServiceAcct = '{"type":"service' + '_account","private_key_id":"' + 'a'.repeat(40) + '"}';
  const fakeEnvAssign = 'GEMINI_' + 'API_KEY="' + 'secretValue123456789' + '"';

  // Public Firebase web key matching config is permitted
  assert.deepEqual(
    scanTextForSecrets(`const cfg = "${pubKey}";`, { publicFirebaseWebKey: pubKey, fileLabel: 'dist/app.js' }),
    []
  );

  // Any other AIza key (e.g., Gemini API key) must be blocked AND never printed in report
  const findings = scanTextForSecrets(`${leakedGeminiKey}\n${fakeServiceAcct}\n${fakeEnvAssign}`, {
    publicFirebaseWebKey: pubKey,
    fileLabel: 'dist/leak.js',
  });
  assert.ok(findings.length >= 3);
  const md = formatSecretScanMarkdown({
    timestamp: '2026-12-28T00:00:00Z',
    mode: 'bundle',
    filesScanned: 1,
    publicFirebaseWebKeyRecognized: true,
    findingsCount: findings.length,
    clean: false,
    findings,
  });
  assert.equal(md.includes(leakedGeminiKey), false);
  assert.equal(md.includes('secretValue123456789'), false);
  assert.match(md, /dist\/leak\.js/);
});

test('runSecretScan detects forbidden .env and keystore files inside frontend bundle directory', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-secret-test-'));
  try {
    const distDir = path.join(tempDir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'app.js'), 'console.log("ok");', 'utf8');
    fs.writeFileSync(path.join(distDir, '.env.production'), 'DUMMY=1', 'utf8');
    fs.writeFileSync(path.join(distDir, 'release.keystore'), 'binary', 'utf8');

    const res = runSecretScan({ rootDir: tempDir, mode: 'bundle', dirs: ['dist'] });
    assert.equal(res.clean, false);
    assert.ok(res.findings.some((f) => f.file === 'dist/.env.production'));
    assert.ok(res.findings.some((f) => f.file === 'dist/release.keystore'));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('workflow_run self-healing strictly separates untrusted execution from privileged PR creation', async () => {
  const wfPath = path.resolve(process.cwd(), '.github/workflows/pulsechat-self-healing.yml');
  const wfText = fs.readFileSync(wfPath, 'utf8');

  // Must NEVER checkout mutable workflow_run head_branch
  assert.doesNotMatch(wfText, /ref:\s*.*head_branch/);
  // Must validate event origin, repository, branch, and immutable 40-char head_sha
  assert.match(wfText, /workflow_run\\.event/);
  assert.match(wfText, /workflow_run\\.head_repository\\.full_name/);
  assert.match(wfText, /workflow_run\\.head_branch/);
  assert.match(wfText, /workflow_run\\.head_sha/);
  // The automation is intentionally read-only at GitHub level and never receives signing secrets.
  assert.match(wfText, /^permissions:\\s*\\{\\s*\\}\\s*$/m);
  assert.match(wfText, /allow_signing_secrets:\\s*false/);
  assert.doesNotMatch(wfText, /secrets:\\s*inherit/);
  assert.doesNotMatch(wfText, /ANDROID_KEYSTORE_BASE64|WINDOWS_CSC_LINK|GOOGLE_SERVICES_JSON_BASE64/);
  assert.doesNotMatch(wfText, /contents:\\s*write|pull-requests:\\s*write/);
  assert.match(wfText, /persist-credentials:\\s*false/);
  assert.match(wfText, /git diff --binary/);
  assert.match(wfText, /actions\\/upload-artifact@v4/);

  // Real negative test: health-check must flag vulnerable workflow_run mixing write perms & npm install
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-wr-vuln-test-'));
  try {
    fs.mkdirSync(path.join(tempDir, '.github/workflows'), { recursive: true });
    fs.writeFileSync(
      path.join(tempDir, '.github/workflows/bad.yml'),
      [
        'name: Bad',
        'on:',
        '  workflow_run:',
        '    workflows: ["Build"]',
        'jobs:',
        '  pwn:',
        '    permissions:',
        '      contents: write',
        '    steps:',
        '      - uses: actions/checkout@v4',
        '        with:',
        '          ref: ${{ github.event.workflow_run.head_branch }}',
        '      - run: npm install',
      ].join('\n'),
      'utf8'
    );
    const res = await runHealthCheck({ rootDir: tempDir });
    const wrCheck = res.checks.find((c) => c.name === 'workflow_run privilege separation');
    assert.ok(wrCheck);
    assert.equal(wrCheck.status, 'error');
    assert.match(wrCheck.detail, /head_branch/);
    assert.match(wrCheck.detail, /write permission mixed with code execution/);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('deep APK scan inspects DEX, resources.arsc UTF-16LE, source maps, and native .so with masked fingerprints', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-apk-scan-test-'));
  try {
    const apkPath = path.join(tempDir, 'pulsechat-test.apk');
    const pubKey = 'AIza' + 'SyP' + '3'.repeat(32);
    const leakedDexKey = 'AIza' + 'SyD' + '8'.repeat(32);
    const leakedArscToken = 'ghp_' + 'x'.repeat(36);
    const leakedMapKey = 'AIza' + 'SyM' + '7'.repeat(32);
    const leakedSoKey = 'AKIA' + '9'.repeat(16);

    execFileSync('python3', [
      '-c',
      [
        'import sys, zipfile',
        'apk, pub, dex_k, arsc_t, map_k, so_k = sys.argv[1:7]',
        'with zipfile.ZipFile(apk, "w") as zf:',
        '    zf.writestr("classes.dex", (b"dex\\n035\\x00" + pub.encode() + b"\\x00" + dex_k.encode() + b"\\x00"))',
        '    zf.writestr("resources.arsc", b"\\x02\\x00" + arsc_t.encode("utf-16le") + b"\\x00\\x00")',
        '    zf.writestr("assets/public/app.js.map", "{\\"sourcesContent\\":[\\"" + map_k + "\\"]}")',
        '    zf.writestr("lib/arm64-v8a/libnative.so", b"\\x7fELF\\x00" + so_k.encode() + b"\\x00")',
        '    zf.writestr("assets/public/safe.js", "const k = \\"" + pub + "\\";")',
      ].join('\n'),
      apkPath,
      pubKey,
      leakedDexKey,
      leakedArscToken,
      leakedMapKey,
      leakedSoKey,
    ]);

    const res = scanApkArchiveDeep(apkPath, { publicFirebaseWebKey: pubKey, archiveLabel: 'app.apk' });
    assert.equal(res.stats.parsed, true);
    assert.equal(res.stats.dexScanned, 1);
    assert.equal(res.stats.resourcesScanned, 1);
    assert.equal(res.stats.assetsScanned, 2);
    assert.equal(res.stats.nativeLibsScanned, 1);

    // Public Firebase web key must NOT trigger false positives
    const pubFp = makeMaskedFingerprint(pubKey);
    assert.equal(res.findings.some((f: { fingerprint: string }) => f.fingerprint === pubFp), false);

    // All 4 private leaks must be caught with masked SHA-256 fingerprints
    assert.ok(res.findings.some((f: { file: string; fingerprint: string }) => f.file.includes('classes.dex') && f.fingerprint === makeMaskedFingerprint(leakedDexKey)));
    assert.ok(res.findings.some((f: { file: string; fingerprint: string }) => f.file.includes('resources.arsc') && f.fingerprint === makeMaskedFingerprint(leakedArscToken)));
    assert.ok(res.findings.some((f: { file: string; fingerprint: string }) => f.file.includes('app.js.map') && f.fingerprint === makeMaskedFingerprint(leakedMapKey)));
    assert.ok(res.findings.some((f: { file: string; fingerprint: string }) => f.file.includes('libnative.so') && f.fingerprint === makeMaskedFingerprint(leakedSoKey)));

    // Verify ZERO raw secret characters appear in serialized JSON/Markdown
    const serialized = JSON.stringify(res);
    for (const secret of [leakedDexKey, leakedArscToken, leakedMapKey, leakedSoKey]) {
      assert.equal(serialized.includes(secret), false);
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Electron ASAR binary parser and Windows EXE UTF-16LE string scan detect leaks without printing secrets', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsechat-exe-scan-test-'));
  try {
    const winDir = path.join(tempDir, 'release/windows/win-unpacked/resources');
    fs.mkdirSync(winDir, { recursive: true });
    const leakedPem = '-----BEGIN ' + 'PRIVATE KEY-----';
    const leakedExeToken = 'ghp_' + 'z'.repeat(36);

    // Build a valid minimal Chromium ASAR binary archive
    const filePayload = Buffer.from(`const bad = "${leakedPem}";`, 'utf8');
    const envPayload = Buffer.from('DUMMY=1', 'utf8');
    const tree = {
      files: {
        electron: {
          files: {
            'main.cjs': { size: filePayload.length, offset: '0' },
          },
        },
        '.env.production': { size: envPayload.length, offset: String(filePayload.length) },
      },
    };
    const jsonBuf = Buffer.from(JSON.stringify(tree), 'utf8');
    const pad = (4 - (jsonBuf.length % 4)) % 4;
    const headerPayloadSize = 4 + jsonBuf.length + pad;
    const headerPickleSize = 4 + headerPayloadSize;
    const pre = Buffer.alloc(16);
    pre.writeUInt32LE(4, 0);
    pre.writeUInt32LE(headerPickleSize, 4);
    pre.writeUInt32LE(headerPayloadSize, 8);
    pre.writeUInt32LE(jsonBuf.length, 12);
    const asarBuf = Buffer.concat([pre, jsonBuf, Buffer.alloc(pad), filePayload, envPayload]);
    const asarPath = path.join(winDir, 'app.asar');
    fs.writeFileSync(asarPath, asarBuf);

    // Build a synthetic EXE buffer with UTF-16LE leaked token
    const exePath = path.join(tempDir, 'release/windows/PulseChat-Setup-1.0.0-x64.exe');
    const exeBuf = Buffer.concat([Buffer.from('MZ\x90\x00', 'latin1'), Buffer.from(leakedExeToken, 'utf16le'), Buffer.from('\x00\x00', 'latin1')]);
    fs.writeFileSync(exePath, exeBuf);

    // Unit check direct ASAR parser & UTF-16LE extractor
    const asarDirect = scanAsarArchive(asarPath, { archiveLabel: 'app.asar' });
    assert.equal(asarDirect.stats.parsed, true);
    assert.ok(asarDirect.findings.some((f) => f.file.includes('main.cjs') && f.ruleId === 'private-key-block'));
    assert.ok(asarDirect.findings.some((f) => f.file.includes('.env.production') && f.ruleId === 'forbidden-file'));
    assert.match(extractPrintableStrings(exeBuf), new RegExp(leakedExeToken));

    // Full --mode=exe run
    const full = runSecretScan({ rootDir: tempDir, mode: 'exe', dirs: ['release/windows'] });
    assert.equal(full.clean, false);
    assert.ok(full.findings.some((f) => f.file.includes('app.asar!/electron/main.cjs')));
    assert.ok(full.findings.some((f) => f.file.includes('PulseChat-Setup-1.0.0-x64.exe') && f.fingerprint === makeMaskedFingerprint(leakedExeToken)));
    assert.equal(JSON.stringify(full).includes(leakedPem), false);
    assert.equal(JSON.stringify(full).includes(leakedExeToken), false);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
