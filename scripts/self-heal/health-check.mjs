import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { detectSecretPatterns, isValidHttpsOrLocalOrigin } from './rules.mjs';

function parseArgs(argv) {
  const args = {
    rootDir: process.cwd(),
    jsonPath: '',
    reportPath: '',
    failOnError: false,
    checkHealthUrl: process.env.PULSECHAT_HEALTH_URL || '',
  };
  for (const raw of argv) {
    if (raw.startsWith('--root=')) args.rootDir = path.resolve(raw.slice('--root='.length).trim());
    if (raw.startsWith('--json=')) args.jsonPath = raw.slice('--json='.length).trim();
    if (raw.startsWith('--report=')) args.reportPath = raw.slice('--report='.length).trim();
    if (raw.startsWith('--health-url=')) args.checkHealthUrl = raw.slice('--health-url='.length).trim();
    if (raw === '--fail-on-error') args.failOnError = true;
  }
  return args;
}

function readSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function stripBom(text) {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

function addCheck(list, { category, name, status, detail }) {
  list.push({ category, name, status, detail });
}

export async function runHealthCheck({ rootDir = process.cwd(), checkHealthUrl = '' } = {}) {
  const checks = [];

  // 1. TypeScript configuration
  const tsconfigPath = path.join(rootDir, 'tsconfig.json');
  const tsconfigRaw = readSafe(tsconfigPath);
  if (tsconfigRaw === null) {
    addCheck(checks, {
      category: 'TypeScript',
      name: 'tsconfig.json',
      status: 'error',
      detail: 'tsconfig.json অনুপস্থিত।',
    });
  } else {
    try {
      JSON.parse(stripBom(tsconfigRaw));
      addCheck(checks, {
        category: 'TypeScript',
        name: 'tsconfig.json',
        status: tsconfigRaw.startsWith('\uFEFF') ? 'warn' : 'ok',
        detail: tsconfigRaw.startsWith('\uFEFF')
          ? 'tsconfig.json-এ UTF-8 BOM আছে (সেলফ-হিলিং এটি নিরাপদে সরাতে পারে)।'
          : 'tsconfig.json বৈধ JSON।',
      });
    } catch (err) {
      addCheck(checks, {
        category: 'TypeScript',
        name: 'tsconfig.json',
        status: 'error',
        detail: `JSON ত্রুটি: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // 2. React startup & formatting safety checks
  const mainTsx = readSafe(path.join(rootDir, 'src/main.tsx'));
  addCheck(checks, {
    category: 'React',
    name: 'Unhandled rejection guard (src/main.tsx)',
    status: mainTsx && mainTsx.includes('unhandledrejection') ? 'ok' : 'warn',
    detail:
      mainTsx && mainTsx.includes('unhandledrejection')
        ? 'Global unhandledrejection হ্যান্ডলার সক্রিয় আছে।'
        : 'src/main.tsx-এ unhandledrejection হ্যান্ডলার পাওয়া যায়নি।',
  });

  const platformTs = readSafe(path.join(rootDir, 'src/utils/platform.ts'));
  addCheck(checks, {
    category: 'React',
    name: 'Markdown / HTML entity sanitizer',
    status:
      platformTs && platformTs.includes('decodeHtmlEntities') && platformTs.includes('normalizeMarkdownText')
        ? 'ok'
        : 'warn',
    detail:
      platformTs && platformTs.includes('decodeHtmlEntities') && platformTs.includes('normalizeMarkdownText')
        ? 'HTML entity ও Markdown ফরম্যাটিং ক্লিনার উপস্থিত।'
        : 'normalizeMarkdownText / decodeHtmlEntities পাওয়া যায়নি।',
  });

  // 3. Electron desktop configuration & security
  const electronMain = readSafe(path.join(rootDir, 'electron/main.cjs'));
  const electronPreload = readSafe(path.join(rootDir, 'electron/preload.cjs'));
  const electronRuntime = readSafe(path.join(rootDir, 'electron/runtime-config.json'));

  if (!electronMain) {
    addCheck(checks, {
      category: 'Electron',
      name: 'electron/main.cjs',
      status: 'error',
      detail: 'electron/main.cjs অনুপস্থিত।',
    });
  } else {
    const secureMain =
      /contextIsolation\s*:\s*true/.test(electronMain) &&
      /nodeIntegration\s*:\s*false/.test(electronMain) &&
      /sandbox\s*:\s*true/.test(electronMain) &&
      /webSecurity\s*:\s*true/.test(electronMain);
    addCheck(checks, {
      category: 'Electron',
      name: 'Window security flags',
      status: secureMain ? 'ok' : 'error',
      detail: secureMain
        ? 'contextIsolation, sandbox, webSecurity চালু এবং nodeIntegration বন্ধ।'
        : 'Electron security flags (contextIsolation/nodeIntegration/sandbox/webSecurity) দুর্বল বা অনুপস্থিত।',
    });

    try {
      execFileSync(process.execPath, ['--check', path.join(rootDir, 'electron/main.cjs')], {
        stdio: 'pipe',
      });
      addCheck(checks, {
        category: 'Electron',
        name: 'electron/main.cjs syntax',
        status: 'ok',
        detail: 'সিনট্যাক্স বৈধ।',
      });
    } catch (err) {
      addCheck(checks, {
        category: 'Electron',
        name: 'electron/main.cjs syntax',
        status: 'error',
        detail: `সিনট্যাক্স ত্রুটি: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  if (!electronPreload) {
    addCheck(checks, {
      category: 'Electron',
      name: 'electron/preload.cjs',
      status: 'error',
      detail: 'electron/preload.cjs অনুপস্থিত।',
    });
  } else {
    const hasUnsafeNodeImports = /require\(\s*['"](node:)?(fs|path|child_process)['"]\s*\)/.test(electronPreload);
    addCheck(checks, {
      category: 'Electron',
      name: 'Preload sandbox safety',
      status: hasUnsafeNodeImports ? 'error' : 'ok',
      detail: hasUnsafeNodeImports
        ? 'sandbox: true preload স্ক্রিপ্টে fs/path/child_process require পাওয়া গেছে!'
        : 'preload.cjs sandbox-নিরাপদ।',
    });
  }

  if (!electronRuntime) {
    addCheck(checks, {
      category: 'Electron',
      name: 'electron/runtime-config.json',
      status: 'warn',
      detail: 'runtime-config.json অনুপস্থিত (সেলফ-হিলিং তৈরি করতে পারে)।',
    });
  } else {
    try {
      const cfg = JSON.parse(stripBom(electronRuntime));
      const valid = isValidHttpsOrLocalOrigin(cfg.serverUrl) && isValidHttpsOrLocalOrigin(cfg.apiBaseUrl);
      addCheck(checks, {
        category: 'Electron',
        name: 'electron/runtime-config.json origin',
        status: valid ? 'ok' : 'error',
        detail: valid
          ? `বৈধ HTTPS অরিজিন: ${cfg.serverUrl}`
          : 'অবৈধ serverUrl/apiBaseUrl — Google Sign-In ব্লক হতে পারে।',
      });
    } catch {
      addCheck(checks, {
        category: 'Electron',
        name: 'electron/runtime-config.json origin',
        status: 'error',
        detail: 'runtime-config.json-এ অবৈধ JSON।',
      });
    }
  }

  // 4. Capacitor security & config
  const capConfig = readSafe(path.join(rootDir, 'capacitor.config.ts'));
  if (!capConfig) {
    addCheck(checks, {
      category: 'Capacitor',
      name: 'capacitor.config.ts',
      status: 'error',
      detail: 'capacitor.config.ts অনুপস্থিত।',
    });
  } else {
    const hasHttps = /androidScheme\s*:\s*['"]https['"]/.test(capConfig);
    const noCleartext = /cleartext\s*:\s*false/.test(capConfig);
    const noMixed = /allowMixedContent\s*:\s*false/.test(capConfig);
    const ok = hasHttps && noCleartext && noMixed;
    addCheck(checks, {
      category: 'Capacitor',
      name: 'Android WebView HTTPS security',
      status: ok ? 'ok' : 'warn',
      detail: ok
        ? 'androidScheme=https, cleartext=false, allowMixedContent=false।'
        : 'Capacitor HTTPS/cleartext/allowMixedContent সেটিংস যাচাই করুন।',
    });
  }

  // 5. Android Gradle & native plugins
  const gradle = readSafe(path.join(rootDir, 'android/app/build.gradle'));
  if (!gradle) {
    addCheck(checks, {
      category: 'Android Gradle',
      name: 'android/app/build.gradle',
      status: 'error',
      detail: 'android/app/build.gradle অনুপস্থিত।',
    });
  } else {
    const hasShrink = /minifyEnabled\s+true/.test(gradle) && /shrinkResources\s+true/.test(gradle);
    const hasCreds = gradle.includes('androidx.credentials:credentials');
    addCheck(checks, {
      category: 'Android Gradle',
      name: 'Release R8 shrinking & native Google Sign-In',
      status: hasShrink && hasCreds ? 'ok' : 'warn',
      detail: `minify/shrink=${hasShrink ? 'on' : 'off'}, CredentialManager=${hasCreds ? 'present' : 'missing'}`,
    });
  }

  const gradlewPath = path.join(rootDir, 'android/gradlew');
  if (fs.existsSync(gradlewPath) && process.platform !== 'win32') {
    const executable = (fs.statSync(gradlewPath).mode & 0o111) !== 0;
    addCheck(checks, {
      category: 'Android Gradle',
      name: 'android/gradlew executable permission',
      status: executable ? 'ok' : 'warn',
      detail: executable ? 'gradlew executable।' : 'gradlew-এ chmod +x নেই (সেলফ-হিলিং ঠিক করতে পারে)।',
    });
  }

  for (const javaRel of [
    'android/app/src/main/java/com/pulsechat/app/MainActivity.java',
    'android/app/src/main/java/com/pulsechat/app/PulseChatGoogleAuthPlugin.java',
    'android/app/src/main/java/com/pulsechat/app/PulseChatStoragePlugin.java',
  ]) {
    addCheck(checks, {
      category: 'Android Gradle',
      name: path.posix.basename(javaRel),
      status: fs.existsSync(path.join(rootDir, javaRel)) ? 'ok' : 'error',
      detail: fs.existsSync(path.join(rootDir, javaRel)) ? 'ফাইল উপস্থিত।' : `অনুপস্থিত: ${javaRel}`,
    });
  }

  // 6. Firebase READ-ONLY integrity check (never modifies!)
  const fbRaw = readSafe(path.join(rootDir, 'firebase-applet-config.json'));
  if (!fbRaw) {
    addCheck(checks, {
      category: 'Firebase',
      name: 'firebase-applet-config.json (read-only)',
      status: 'error',
      detail: 'firebase-applet-config.json অনুপস্থিত।',
    });
  } else {
    try {
      const fb = JSON.parse(stripBom(fbRaw));
      const valid = Boolean(fb.projectId && fb.authDomain && fb.firestoreDatabaseId);
      addCheck(checks, {
        category: 'Firebase',
        name: 'firebase-applet-config.json (read-only)',
        status: valid ? 'ok' : 'error',
        detail: valid
          ? `Project: ${fb.projectId}, DB: ${fb.firestoreDatabaseId}`
          : 'projectId / authDomain / firestoreDatabaseId-এর মধ্যে একটি অনুপস্থিত।',
      });
    } catch {
      addCheck(checks, {
        category: 'Firebase',
        name: 'firebase-applet-config.json (read-only)',
        status: 'error',
        detail: 'JSON পার্স ব্যর্থ হয়েছে।',
      });
    }
  }

  const rulesRaw = readSafe(path.join(rootDir, 'firestore.rules'));
  if (!rulesRaw) {
    addCheck(checks, {
      category: 'Firebase',
      name: 'firestore.rules (read-only)',
      status: 'warn',
      detail: 'firestore.rules পাওয়া যায়নি।',
    });
  } else {
    const openRule = /allow\s+(read|write|read\s*,\s*write)\s*:\s*if\s+true\s*;/.test(rulesRaw);
    addCheck(checks, {
      category: 'Firebase',
      name: 'firestore.rules security check (read-only)',
      status: openRule ? 'error' : 'ok',
      detail: openRule
        ? 'সতর্কতা: firestore.rules-এ উন্মুক্ত `if true` রুল পাওয়া গেছে! ম্যানুয়ালি যাচাই করুন।'
        : 'কোনো উন্মুক্ত `allow ... if true;` রুল নেই।',
    });
  }

  // 7. API, build icons & secret hygiene
  const apiConfigExists = fs.existsSync(path.join(rootDir, 'src/utils/apiConfig.ts'));
  addCheck(checks, {
    category: 'API & Assets',
    name: 'src/utils/apiConfig.ts',
    status: apiConfigExists ? 'ok' : 'error',
    detail: apiConfigExists ? 'API URL resolver উপস্থিত।' : 'src/utils/apiConfig.ts অনুপস্থিত।',
  });

  for (const iconRel of ['build/icon.png', 'build/icon.ico']) {
    const abs = path.join(rootDir, iconRel);
    const exists = fs.existsSync(abs);
    const size = exists ? fs.statSync(abs).size : 0;
    addCheck(checks, {
      category: 'API & Assets',
      name: iconRel,
      status: exists && size > 0 ? 'ok' : 'warn',
      detail:
        exists && size > 0
          ? `উপস্থিত (${size} bytes)।`
          : 'অনুপস্থিত — Windows EXE বিল্ডের আগে build/icon.png ও build/icon.ico রিপোজিটরিতে থাকা আবশ্যক।',
    });
  }

  let secretHits = 0;
  for (const scanRel of ['electron/runtime-config.json', '.env.example', 'capacitor.config.ts', 'electron-builder.yml']) {
    const text = readSafe(path.join(rootDir, scanRel));
    if (!text) continue;
    const found = detectSecretPatterns(text);
    if (found.length > 0) {
      secretHits += found.length;
      addCheck(checks, {
        category: 'Security',
        name: `Secret scan: ${scanRel}`,
        status: 'error',
        detail: `সম্ভাব্য গোপন কী শনাক্ত হয়েছে: ${found.join(', ')}`,
      });
    }
  }
  if (secretHits === 0) {
    addCheck(checks, {
      category: 'Security',
      name: 'Config secret scan',
      status: 'ok',
      detail: 'পরীক্ষিত কনফিগ ফাইলগুলোতে কোনো হার্ডকোডেড সিক্রেট পাওয়া যায়নি।',
    });
  }

  // 8. GitHub Actions workflow supply-chain & least-privilege audit
  const wfDir = path.join(rootDir, '.github/workflows');
  if (fs.existsSync(wfDir)) {
    const wfFiles = fs.readdirSync(wfDir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
    const unpinned = [];
    let hasWriteAll = false;
    let hasPrTarget = false;
    let hasSecretsInherit = false;

    for (const wfName of wfFiles) {
      const text = readSafe(path.join(wfDir, wfName)) || '';
      if (/permissions\s*:\s*write-all/.test(text)) hasWriteAll = true;
      if (/^\s*pull_request_target\s*:/m.test(text)) hasPrTarget = true;
      if (/secrets\s*:\s*inherit\b/.test(text)) hasSecretsInherit = true;
      const lines = text.split('\n');
      for (const line of lines) {
        const m = line.match(/uses:\s*([A-Za-z0-9_.\-]+\/[A-Za-z0-9_.\-/]+)@([^\s#]+)/);
        if (!m) continue;
        const ref = m[2];
        if (!/^[0-9a-f]{40}$/i.test(ref)) {
          unpinned.push(`${wfName}: ${m[1]}@${ref}`);
        }
      }
    }

    addCheck(checks, {
      category: 'GitHub Security',
      name: 'Third-party Actions commit SHA pinning',
      status: unpinned.length === 0 ? 'ok' : 'warn',
      detail:
        unpinned.length === 0
          ? `সব ${wfFiles.length}টি ওয়ার্কফ্লোতে third-party action পূর্ণ ৪০-অক্ষরের SHA-তে পিন করা।`
          : `SHA-তে পিন করা হয়নি: ${unpinned.slice(0, 5).join(', ')}`,
    });

    addCheck(checks, {
      category: 'GitHub Security',
      name: 'Least-privilege & fork isolation',
      status: hasWriteAll || hasPrTarget ? 'error' : hasSecretsInherit ? 'warn' : 'ok',
      detail:
        hasWriteAll || hasPrTarget
          ? 'write-all বা pull_request_target পাওয়া গেছে — অবিলম্বে বন্ধ করুন।'
          : hasSecretsInherit
            ? 'secrets: inherit ব্যবহৃত হচ্ছে — নির্দিষ্ট সিক্রেট নাম ব্যবহার করুন।'
            : 'write-all নেই, pull_request_target নেই, secrets: inherit নেই।',
    });

    // Strict workflow_run privilege-separation check
    let wrUnsafe = [];
    for (const wfName of wfFiles) {
      const text = readSafe(path.join(wfDir, wfName)) || '';
      if (!/^\s*workflow_run\s*:/m.test(text)) continue;

      if (/ref:\s*.*head_branch/.test(text)) {
        wrUnsafe.push(`${wfName}: mutable head_branch checkout`);
      }
      if (!text.includes('workflow_run.head_sha') || !text.includes('workflow_run.event') || !text.includes('workflow_run.head_repository.full_name')) {
        wrUnsafe.push(`${wfName}: missing head_sha/event/head_repository validation`);
      }
      // Split by top-level job blocks under jobs:
      const jobsIdx = text.search(/^jobs:\s*$/m);
      if (jobsIdx !== -1) {
        const jobsBody = text.slice(jobsIdx).split('\n').slice(1);
        let currentJob = '';
        let buf = [];
        const flushJob = () => {
          if (!currentJob) return;
          const jobText = buf
            .filter((l) => !l.trim().startsWith('#'))
            .join('\n');
          const hasWrite = /(contents|pull-requests)\s*:\s*write/.test(jobText);
          const runsBuildOrInstall = /\b(npm\s+(install|ci|test|run\s+build)|npx\s+(cap|electron-builder))\b|\.\/gradlew\b/.test(jobText);
          if (hasWrite && runsBuildOrInstall) {
            wrUnsafe.push(`${wfName}#${currentJob}: write permission mixed with code execution`);
          }
        };
        for (const line of jobsBody) {
          const jm = line.match(/^  ([A-Za-z0-9_-]+):\s*$/);
          if (jm) {
            flushJob();
            currentJob = jm[1];
            buf = [];
          } else {
            buf.push(line);
          }
        }
        flushJob();
      }
    }

    addCheck(checks, {
      category: 'GitHub Security',
      name: 'workflow_run privilege separation',
      status: wrUnsafe.length === 0 ? 'ok' : 'error',
      detail:
        wrUnsafe.length === 0
          ? 'কোনো workflow_run জবে write permission ও আনট্রাস্টেড কোড রান একসাথে নেই; immutable head_sha যাচাই সক্রিয়।'
          : `নিরাপত্তা ত্রুটি: ${wrUnsafe.join('; ')}`,
    });
  }

  // Optional live API health check (bounded timeout, non-destructive GET)
  if (checkHealthUrl && isValidHttpsOrLocalOrigin(checkHealthUrl)) {
    const target = `${new URL(checkHealthUrl).origin}/api/health`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(target, { signal: controller.signal });
      addCheck(checks, {
        category: 'API & Network',
        name: `Live health (${target})`,
        status: res.ok ? 'ok' : 'warn',
        detail: `HTTP ${res.status}`,
      });
    } catch (err) {
      addCheck(checks, {
        category: 'API & Network',
        name: `Live health (${target})`,
        status: 'warn',
        detail: `পৌঁছানো যায়নি: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const counts = {
    ok: checks.filter((c) => c.status === 'ok').length,
    warn: checks.filter((c) => c.status === 'warn').length,
    error: checks.filter((c) => c.status === 'error').length,
  };

  return {
    timestamp: new Date().toISOString(),
    checks,
    counts,
    healthy: counts.error === 0,
  };
}

export function formatHealthCheckMarkdown(result) {
  const icon = (s) => (s === 'ok' ? 'পাস' : s === 'warn' ? 'সতর্কতা' : 'ত্রুটি');
  const lines = [
    '## স্বয়ংক্রিয় বাগ ও নিরাপত্তা নিরীক্ষা (Health Check)',
    '',
    `- পাস: **${result.counts.ok}** | সতর্কতা: **${result.counts.warn}** | ত্রুটি: **${result.counts.error}**`,
    '',
    '| বিভাগ | পরীক্ষা | অবস্থা | বিস্তারিত |',
    '| :--- | :--- | :---: | :--- |',
  ];
  for (const c of result.checks) {
    lines.push(`| ${c.category} | ${c.name} | **${icon(c.status)}** | ${String(c.detail).replace(/\|/g, '\\|')} |`);
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await runHealthCheck({
    rootDir: args.rootDir,
    checkHealthUrl: args.checkHealthUrl,
  });
  const md = formatHealthCheckMarkdown(result);
  if (args.jsonPath) {
    const out = path.resolve(args.rootDir, args.jsonPath);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  }
  if (args.reportPath) {
    const out = path.resolve(args.rootDir, args.reportPath);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md, 'utf8');
  }
  console.log(md);
  if (args.failOnError && !result.healthy) {
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  main();
}
