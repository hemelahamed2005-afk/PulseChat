import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  DEFAULT_HOSTED_SERVER_URL,
  REQUIRED_GITIGNORE_ENTRIES,
  REQUIRED_PROJECT_FILES,
  detectSecretPatterns,
  generateBengaliReport,
  isProtectedPath,
  isValidHttpsOrLocalOrigin,
} from './rules.mjs';
import { formatHealthCheckMarkdown, runHealthCheck } from './health-check.mjs';
import { formatSecretScanMarkdown, runSecretScan } from './secret-scan.mjs';

function parseArgs(argv) {
  const args = {
    mode: 'diagnose-and-repair',
    reportPath: 'SELF_HEALING_REPORT_BN.md',
    summaryJsonPath: 'self-healing-summary.json',
    rootDir: process.cwd(),
    skipVerification: false,
  };
  for (const raw of argv) {
    if (raw.startsWith('--mode=')) args.mode = raw.slice('--mode='.length).trim();
    if (raw.startsWith('--report=')) args.reportPath = raw.slice('--report='.length).trim();
    if (raw.startsWith('--summary-json=')) args.summaryJsonPath = raw.slice('--summary-json='.length).trim();
    if (raw.startsWith('--root=')) args.rootDir = path.resolve(raw.slice('--root='.length).trim());
    if (raw === '--skip-verification') args.skipVerification = true;
  }
  return args;
}

function readTextSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function stripUtf8Bom(text) {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

export function runSafeRepairs({ rootDir, allowRepairs }) {
  const issuesFound = [];
  const repairsApplied = [];
  const manualIssues = [];

  const recordRepair = (relFile, description, writeFn) => {
    if (isProtectedPath(relFile)) {
      manualIssues.push(`সুরক্ষিত ফাইল \`${relFile}\` স্বয়ংক্রিয়ভাবে পরিবর্তন করা হয়নি।`);
      return;
    }
    if (!allowRepairs) {
      manualIssues.push(`\`${relFile}\`: ${description} (diagnose মোডে পরিবর্তন করা হয়নি)`);
      return;
    }
    writeFn();
    repairsApplied.push({ file: relFile, description });
  };

  // 1. Check required files exist (never fake icons or protected files)
  for (const rel of REQUIRED_PROJECT_FILES) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) {
      issuesFound.push(`প্রয়োজনীয় ফাইল অনুপস্থিত: \`${rel}\``);
      manualIssues.push(`\`${rel}\` ফাইলটি পুনরুদ্ধার করুন (স্বয়ংক্রিয়ভাবে তৈরি করা নিরাপদ নয়)।`);
    }
  }

  // 2. Ensure electron/runtime-config.json exists and points to a valid HTTPS origin
  const runtimeConfigRel = 'electron/runtime-config.json';
  const runtimeConfigAbs = path.join(rootDir, runtimeConfigRel);
  let runtimeNeedsRepair = false;
  let runtimeTarget = {
    serverUrl: DEFAULT_HOSTED_SERVER_URL,
    apiBaseUrl: DEFAULT_HOSTED_SERVER_URL,
  };
  if (!fs.existsSync(runtimeConfigAbs)) {
    issuesFound.push('`electron/runtime-config.json` অনুপস্থিত।');
    runtimeNeedsRepair = true;
  } else {
    const raw = readTextSafe(runtimeConfigAbs) || '';
    const cleaned = stripUtf8Bom(raw);
    try {
      const parsed = JSON.parse(cleaned);
      const validServer = isValidHttpsOrLocalOrigin(parsed?.serverUrl);
      const validApi = isValidHttpsOrLocalOrigin(parsed?.apiBaseUrl);
      if (!validServer || !validApi) {
        issuesFound.push('`electron/runtime-config.json`-এ বৈধ HTTPS `serverUrl` বা `apiBaseUrl` নেই।');
        runtimeTarget = {
          serverUrl: validServer ? new URL(parsed.serverUrl).origin : DEFAULT_HOSTED_SERVER_URL,
          apiBaseUrl: validApi
            ? new URL(parsed.apiBaseUrl).origin
            : validServer
              ? new URL(parsed.serverUrl).origin
              : DEFAULT_HOSTED_SERVER_URL,
        };
        runtimeNeedsRepair = true;
      } else if (cleaned !== raw) {
        issuesFound.push('`electron/runtime-config.json`-এ অপ্রয়োজনীয় UTF-8 BOM পাওয়া গেছে।');
        runtimeTarget = {
          serverUrl: new URL(parsed.serverUrl).origin,
          apiBaseUrl: new URL(parsed.apiBaseUrl).origin,
        };
        runtimeNeedsRepair = true;
      }
    } catch {
      issuesFound.push('`electron/runtime-config.json`-এ অবৈধ JSON ফরম্যাট পাওয়া গেছে।');
      runtimeNeedsRepair = true;
    }
  }
  if (runtimeNeedsRepair) {
    recordRepair(
      runtimeConfigRel,
      `বৈধ HTTPS origin (\`${runtimeTarget.serverUrl}\`) দিয়ে কনফিগারেশন ঠিক করা হয়েছে।`,
      () => {
        fs.mkdirSync(path.dirname(runtimeConfigAbs), { recursive: true });
        fs.writeFileSync(runtimeConfigAbs, `${JSON.stringify(runtimeTarget, null, 2)}\n`, 'utf8');
      }
    );
  }

  // 3. Remove stray UTF-8 BOM from non-protected JSON configs
  for (const rel of ['package.json', 'tsconfig.json']) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = readTextSafe(abs);
    if (raw === null) continue;
    if (raw.startsWith('\uFEFF')) {
      issuesFound.push(`\`${rel}\`-এ UTF-8 BOM পাওয়া গেছে যা বিল্ড বা JSON পার্সিং ভাঙতে পারে।`);
      recordRepair(rel, 'অপ্রয়োজনীয় UTF-8 BOM অপসারণ করা হয়েছে।', () => {
        fs.writeFileSync(abs, stripUtf8Bom(raw), 'utf8');
      });
    }
    try {
      JSON.parse(stripUtf8Bom(raw));
    } catch (err) {
      issuesFound.push(`\`${rel}\`-এ JSON সিনট্যাক্স ত্রুটি: ${err instanceof Error ? err.message : String(err)}`);
      manualIssues.push(`\`${rel}\` ফাইলের JSON সিনট্যাক্স ম্যানুয়ালি ঠিক করুন।`);
    }
  }

  // 4. Validate firebase-applet-config.json READ-ONLY (never modify!)
  const fbPath = path.join(rootDir, 'firebase-applet-config.json');
  if (fs.existsSync(fbPath)) {
    try {
      const fb = JSON.parse(stripUtf8Bom(readTextSafe(fbPath) || '{}'));
      if (!fb.projectId || !fb.authDomain) {
        issuesFound.push('`firebase-applet-config.json`-এ `projectId` বা `authDomain` অনুপস্থিত।');
        manualIssues.push(
          'সুরক্ষা নীতির কারণে `firebase-applet-config.json` স্বয়ংক্রিয়ভাবে পরিবর্তন করা হয়নি — ম্যানুয়ালি যাচাই করুন।'
        );
      }
    } catch {
      issuesFound.push('`firebase-applet-config.json`-এর JSON পড়া যায়নি।');
      manualIssues.push(
        '`firebase-applet-config.json` ম্যানুয়ালি যাচাই করুন (সেলফ-হিলিং এই ফাইল পরিবর্তন করে না)।'
      );
    }
  }

  // 5. Ensure critical .gitignore safety entries exist (prevents accidental secret/artifact commits)
  const gitignoreRel = '.gitignore';
  const gitignoreAbs = path.join(rootDir, gitignoreRel);
  const existingIgnore = fs.existsSync(gitignoreAbs) ? readTextSafe(gitignoreAbs) || '' : '';
  const ignoreLines = new Set(
    existingIgnore
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
  );
  const missingEntries = REQUIRED_GITIGNORE_ENTRIES.filter((entry) => !ignoreLines.has(entry));
  if (missingEntries.length > 0) {
    issuesFound.push(`.gitignore ফাইলে ${missingEntries.length}টি নিরাপত্তা/আইকন রুল অনুপস্থিত।`);
    recordRepair(
      gitignoreRel,
      `অনুপস্থিত রুল যোগ করা হয়েছে: ${missingEntries.map((e) => `\`${e}\``).join(', ')}`,
      () => {
        const prefix = existingIgnore && !existingIgnore.endsWith('\n') ? '\n' : '';
        fs.writeFileSync(gitignoreAbs, `${existingIgnore}${prefix}${missingEntries.join('\n')}\n`, 'utf8');
      }
    );
  }

  // 6. Ensure android/gradlew is executable when present on Unix
  const gradlewRel = 'android/gradlew';
  const gradlewAbs = path.join(rootDir, gradlewRel);
  if (fs.existsSync(gradlewAbs) && process.platform !== 'win32') {
    const mode = fs.statSync(gradlewAbs).mode;
    if ((mode & 0o111) === 0) {
      issuesFound.push('`android/gradlew` ফাইলে executable permission নেই।');
      recordRepair(gradlewRel, 'executable permission (`chmod +x`) যোগ করা হয়েছে।', () => {
        fs.chmodSync(gradlewAbs, mode | 0o755);
      });
    }
  }

  // 7. Warn if any modified/checked source files contain hardcoded secret patterns (read-only scan)
  for (const rel of ['electron/runtime-config.json', '.env.example', 'capacitor.config.ts']) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) continue;
    const found = detectSecretPatterns(readTextSafe(abs) || '');
    if (found.length > 0) {
      issuesFound.push(`\`${rel}\`-এ সম্ভাব্য গোপন কী শনাক্ত হয়েছে (${found.join(', ')})।`);
      manualIssues.push(
        `\`${rel}\` থেকে গোপন কী সরিয়ে GitHub Secrets-এ রাখুন এবং কীটি রোটেশন করুন।`
      );
    }
  }

  return { issuesFound, repairsApplied, manualIssues };
}

function runCommandSafe(cmd, args, cwd) {
  try {
    execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8', timeout: 180_000 });
    return { ok: true, output: '' };
  } catch (err) {
    const stdout = err && typeof err === 'object' && 'stdout' in err ? String(err.stdout || '') : '';
    const stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr || '') : '';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, output: (stderr || stdout || msg).slice(-1800) };
  }
}

function runVerification(rootDir) {
  const errorLogs = [];
  const lint = runCommandSafe('npm', ['run', 'lint'], rootDir);
  if (!lint.ok) errorLogs.push({ step: 'TypeScript Check (npm run lint)', output: lint.output });

  const tests = runCommandSafe('npm', ['test'], rootDir);
  if (!tests.ok) errorLogs.push({ step: 'Unit Tests (npm test)', output: tests.output });

  const build = runCommandSafe('npm', ['run', 'build'], rootDir);
  if (!build.ok) errorLogs.push({ step: 'Production Build (npm run build)', output: build.output });

  const scriptFiles = [
    'electron/main.cjs',
    'electron/preload.cjs',
    'scripts/prepare-native-config.mjs',
    'scripts/self-heal/rules.mjs',
    'scripts/self-heal/health-check.mjs',
    'scripts/self-heal/secret-scan.mjs',
    'scripts/self-heal/verify-artifacts.mjs',
    'scripts/self-heal/diagnose-and-repair.mjs',
  ].filter((f) => fs.existsSync(path.join(rootDir, f)));
  let electronSyntaxPassed = true;
  for (const rel of scriptFiles) {
    const check = runCommandSafe(process.execPath, ['--check', rel], rootDir);
    if (!check.ok) {
      electronSyntaxPassed = false;
      errorLogs.push({ step: `Syntax Check (${rel})`, output: check.output });
    }
  }

  return {
    verification: {
      ran: true,
      lintPassed: lint.ok,
      testsPassed: tests.ok,
      buildPassed: build.ok,
      electronSyntaxPassed,
    },
    errorLogs,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const allowRepairs = args.mode === 'diagnose-and-repair';
  const branch = process.env.GITHUB_REF_NAME || process.env.TARGET_BRANCH || 'main';
  const backupBranch = process.env.BACKUP_BRANCH || '';

  const { issuesFound, repairsApplied, manualIssues } = runSafeRepairs({
    rootDir: args.rootDir,
    allowRepairs,
  });

  const healthCheck = await runHealthCheck({
    rootDir: args.rootDir,
    checkHealthUrl: process.env.PULSECHAT_HEALTH_URL || '',
  });
  const healthCheckMarkdown = formatHealthCheckMarkdown(healthCheck);

  const { verification, errorLogs } = args.skipVerification
    ? { verification: { ran: false, lintPassed: false, testsPassed: false, buildPassed: false, electronSyntaxPassed: false }, errorLogs: [] }
    : runVerification(args.rootDir);

  const repoSecretScan = runSecretScan({ rootDir: args.rootDir, mode: 'repo' });
  const bundleSecretScan =
    verification.ran && verification.buildPassed && fs.existsSync(path.join(args.rootDir, 'dist'))
      ? runSecretScan({ rootDir: args.rootDir, mode: 'bundle', dirs: ['dist'] })
      : null;
  const secretsClean = repoSecretScan.clean && (bundleSecretScan ? bundleSecretScan.clean : true);

  if (!repoSecretScan.clean) {
    manualIssues.push(
      `রিপোজিটরিতে ${repoSecretScan.findingsCount}টি সম্ভাব্য সিক্রেট লিক শনাক্ত হয়েছে (মান গোপন রাখা হয়েছে)। PR ও বিল্ড ব্লক করা হয়েছে।`
    );
  }
  if (bundleSecretScan && !bundleSecretScan.clean) {
    manualIssues.push(
      `ফ্রন্টএন্ড প্রোডাকশন বান্ডেল (dist/)-এ ${bundleSecretScan.findingsCount}টি সম্ভাব্য সিক্রেট শনাক্ত হয়েছে!`
    );
  }

  if (verification.ran && !verification.lintPassed) {
    manualIssues.push('TypeScript টাইপ ত্রুটি পাওয়া গেছে — `npm run lint` লগ দেখে ম্যানুয়ালি ঠিক করুন।');
  }
  if (verification.ran && !verification.testsPassed) {
    manualIssues.push('এক বা একাধিক ইউনিট বা রিগ্রেশন টেস্ট ব্যর্থ হয়েছে — `npm test` লগ দেখে ঠিক করুন।');
  }
  if (verification.ran && !verification.buildPassed) {
    manualIssues.push('প্রোডাকশন বিল্ড ব্যর্থ হয়েছে — `npm run build` লগ দেখে ঠিক করুন।');
  }
  if (!healthCheck.healthy) {
    manualIssues.push(
      `স্বয়ংক্রিয় বাগ ও নিরাপত্তা নিরীক্ষায় ${healthCheck.counts.error}টি ত্রুটি পাওয়া গেছে — নিচের টেবিল দেখুন।`
    );
  }

  const allPassed =
    verification.ran &&
    verification.lintPassed &&
    verification.testsPassed &&
    verification.buildPassed &&
    verification.electronSyntaxPassed &&
    healthCheck.healthy &&
    secretsClean;

  const secretScanMd = [
    formatSecretScanMarkdown(repoSecretScan),
    bundleSecretScan ? formatSecretScanMarkdown(bundleSecretScan) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const summary = {
    timestamp: new Date().toISOString(),
    mode: args.mode,
    branch,
    backupBranch,
    prMode: allowRepairs,
    issuesFound,
    repairsApplied,
    manualIssues,
    verification,
    healthCheck,
    healthCheckMarkdown: `${healthCheckMarkdown}\n${secretScanMd}`,
    secretScan: {
      repoClean: repoSecretScan.clean,
      repoFindings: repoSecretScan.findingsCount,
      bundleClean: bundleSecretScan ? bundleSecretScan.clean : null,
      bundleFindings: bundleSecretScan ? bundleSecretScan.findingsCount : null,
    },
    errorLogs,
    allPassed,
  };

  const report = generateBengaliReport(summary);
  const reportAbs = path.resolve(args.rootDir, args.reportPath);
  fs.mkdirSync(path.dirname(reportAbs), { recursive: true });
  fs.writeFileSync(reportAbs, report, 'utf8');

  const summaryAbs = path.resolve(args.rootDir, args.summaryJsonPath);
  fs.writeFileSync(summaryAbs, `${JSON.stringify({ ...summary, healthCheckMarkdown: undefined }, null, 2)}\n`, 'utf8');

  console.log(report);
  console.log(
    `SELF_HEAL_RESULT: repairs=${repairsApplied.length} allPassed=${allPassed} manualIssues=${manualIssues.length} healthErrors=${healthCheck.counts.error}`
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  main();
}
