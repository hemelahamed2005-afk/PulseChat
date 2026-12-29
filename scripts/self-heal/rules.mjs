import path from 'node:path';

export const DEFAULT_HOSTED_SERVER_URL = 'https://pulsechat-xu9f.onrender.com';

export const PROTECTED_EXACT_FILES = new Set([
  'firebase-applet-config.json',
  'firestore.rules',
  'firestore.indexes.json',
  'bun.lock',
  'android/app/google-services.json',
  'src/services/firebaseClient.ts',
  'src/server/firebaseAuth.ts',
  '.github/workflows/build-android.yml',
  '.github/workflows/build-windows.yml',
]);

export const PROTECTED_EXTENSIONS = [
  '.jks',
  '.keystore',
  '.pfx',
  '.p12',
  '.pem',
  '.key',
  '.der',
];

const SECRET_PATTERNS = [
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { name: 'GitHub classic token', regex: /\bgh[pousr]_[0-9A-Za-z]{36,}\b/ },
  { name: 'GitHub fine-grained token', regex: /\bgithub_pat_[0-9A-Za-z_]{22,}\b/ },
  { name: 'Private key block', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: 'Generic OpenAI/AI secret key', regex: /\bsk-[0-9A-Za-z]{20,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
];

export function normalizeRepoPath(relPath) {
  return String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '');
}

/**
 * Strictly blocks self-healing edits to Firebase identity, auth, rules, lockfile,
 * signing keys, secrets, and existing platform build workflows.
 */
export function isProtectedPath(relPath) {
  const norm = normalizeRepoPath(relPath);
  if (!norm) return true;
  if (PROTECTED_EXACT_FILES.has(norm)) return true;

  const base = path.posix.basename(norm);
  if (base.startsWith('.env') && base !== '.env.example') return true;
  if (base === 'google-services.json') return true;
  if (PROTECTED_EXTENSIONS.some((ext) => norm.toLowerCase().endsWith(ext))) return true;
  return false;
}

export function detectSecretPatterns(text) {
  if (!text || typeof text !== 'string') return [];
  const found = [];
  for (const rule of SECRET_PATTERNS) {
    if (rule.regex.test(text)) {
      found.push(rule.name);
    }
  }
  return found;
}

/**
 * Prevents infinite repair loops by refusing to run repairs on self-heal or backup branches.
 */
export function isSafeBranchForSelfHeal(branchName) {
  const name = String(branchName || '').trim();
  if (!name) return false;
  if (name.startsWith('self-heal/')) return false;
  if (name.startsWith('backup/pre-heal-')) return false;
  return true;
}

export function isValidHttpsOrLocalOrigin(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return parsed.protocol === 'https:' || isLocalHttp;
  } catch {
    return false;
  }
}

export const REQUIRED_GITIGNORE_ENTRIES = [
  '.env*',
  '!.env.example',
  '!build/icon.png',
  '!build/icon.ico',
  '*.jks',
  '*.keystore',
  'downloads/',
  'android/app/google-services.json',
];

export const REQUIRED_PROJECT_FILES = [
  'package.json',
  'electron-builder.yml',
  'capacitor.config.ts',
  'firebase-applet-config.json',
  'build/icon.png',
  'build/icon.ico',
  'electron/main.cjs',
  'electron/preload.cjs',
  'electron/splash.html',
  'electron/offline.html',
  'android/app/build.gradle',
  'android/app/proguard-rules.pro',
  'android/app/src/main/java/com/pulsechat/app/MainActivity.java',
  'android/app/src/main/java/com/pulsechat/app/PulseChatGoogleAuthPlugin.java',
  'android/app/src/main/java/com/pulsechat/app/PulseChatStoragePlugin.java',
];

/**
 * Formats a clear, honest Bengali repair report.
 * Never reports success unless every verification check explicitly passed.
 */
export function generateBengaliReport(summary) {
  const healthErrors = summary.healthCheck?.counts?.error ?? 0;
  const verificationOk =
    summary.verification &&
    summary.verification.ran &&
    summary.verification.lintPassed &&
    summary.verification.testsPassed &&
    summary.verification.buildPassed &&
    summary.verification.electronSyntaxPassed &&
    healthErrors === 0;

  const hasRepairs = summary.repairsApplied.length > 0;
  const hasManualIssues = summary.manualIssues.length > 0;

  let statusText = 'যাচাই প্রয়োজন (পরীক্ষা সম্পন্ন হয়নি)';
  if (summary.verification?.ran && !verificationOk) {
    statusText = 'ব্যর্থ — পরীক্ষা পাস করেনি (পরিবর্তনগুলো প্রত্যাহার করা হবে / কোনো PR খোলা হবে না)';
  } else if (hasRepairs && verificationOk) {
    statusText = summary.prMode
      ? 'সফল — নিরাপদ মেরামত সম্পন্ন ও সব পরীক্ষা পাস করেছে (Pull Request ও Rebuild-এর জন্য প্রস্তুত)'
      : 'সফল — নিরাপদ মেরামত যাচাই করা হয়েছে';
  } else if (!hasRepairs && verificationOk && !hasManualIssues) {
    statusText = 'স্বাভাবিক — কোনো ত্রুটি পাওয়া যায়নি, সব পরীক্ষা পাস করেছে';
  } else if (!hasRepairs && hasManualIssues) {
    statusText = 'ম্যানুয়াল হস্তক্ষেপ প্রয়োজন — স্বয়ংক্রিয়ভাবে ঠিক করা ঝুঁকিপূর্ণ';
  }

  const lines = [
    '# PulseChat স্বয়ংক্রিয় সেলফ-হিলিং রিপোর্ট',
    '',
    `- **সময়:** ${summary.timestamp}`,
    `- **মোড:** ${summary.mode}`,
    `- **টার্গেট ব্রাঞ্চ:** \`${summary.branch || 'unknown'}\``,
    `- **সর্বশেষ ফলাফল:** **${statusText}**`,
    `- **নিরাপত্তা নীতি:** Firebase Project ID, ইউজার, মেসেজ, অথেনটিকেশন, Firestore rules, \`firebase-applet-config.json\`, \`bun.lock\`, ও GitHub Secrets স্পর্শ করা হয়নি।`,
  ];

  if (summary.backupBranch) {
    lines.push(`- **Backup Branch:** \`${summary.backupBranch}\``);
  }

  lines.push('', '## ১. শনাক্তকৃত সমস্যা');

  if (summary.issuesFound.length === 0) {
    lines.push('- কোনো স্বয়ংক্রিয় শনাক্তযোগ্য কনফিগারেশন বা ফরম্যাটিং সমস্যা পাওয়া যায়নি।');
  } else {
    for (const issue of summary.issuesFound) {
      lines.push(`- ${issue}`);
    }
  }

  lines.push('', '## ২. স্বয়ংক্রিয়ভাবে করা নিরাপদ মেরামত');
  if (summary.repairsApplied.length === 0) {
    lines.push('- কোনো ফাইলে পরিবর্তন করা হয়নি।');
  } else {
    for (const repair of summary.repairsApplied) {
      lines.push(`- \`${repair.file}\`: ${repair.description}`);
    }
  }

  lines.push('', '## ৩. যেসব সমস্যা ম্যানুয়ালি ঠিক করতে হবে');
  if (summary.manualIssues.length === 0) {
    lines.push('- নেই।');
  } else {
    for (const item of summary.manualIssues) {
      lines.push(`- ${item}`);
    }
  }

  lines.push('', '## ৪. যাচাই ও পরীক্ষার ফলাফল');
  if (!summary.verification || !summary.verification.ran) {
    lines.push('- যাচাই পরীক্ষা চালানো হয়নি।');
  } else {
    const badge = (ok) => (ok ? 'পাস' : 'ব্যর্থ');
    lines.push(`- TypeScript চেক (\`npm run lint\`): **${badge(summary.verification.lintPassed)}**`);
    lines.push(`- ইউনিট ও রিগ্রেশন টেস্ট (\`npm test\`): **${badge(summary.verification.testsPassed)}**`);
    lines.push(`- প্রোডাকশন বিল্ড (\`npm run build\`): **${badge(summary.verification.buildPassed)}**`);
    lines.push(
      `- Electron ও অটোমেশন স্ক্রিপ্ট সিনট্যাক্স চেক: **${badge(summary.verification.electronSyntaxPassed)}**`
    );
    if (summary.healthCheck) {
      lines.push(
        `- ৭-বিভাগ বাগ ও নিরাপত্তা নিরীক্ষা: পাস **${summary.healthCheck.counts.ok}**, সতর্কতা **${summary.healthCheck.counts.warn}**, ত্রুটি **${summary.healthCheck.counts.error}**`
      );
    }
  }

  if (summary.healthCheckMarkdown) {
    lines.push('', summary.healthCheckMarkdown.trim());
  }

  lines.push('', '## ৫. Backup ও Rollback নির্দেশিকা');
  if (summary.backupBranch) {
    lines.push(`- কোনো সমস্যা হলে এই PR বন্ধ করে আগের ব্যাকআপ ব্রাঞ্চ \`${summary.backupBranch}\` ব্যবহার করে পুনরুদ্ধার করুন:`);
    lines.push('```bash');
    lines.push(`git checkout ${summary.backupBranch}`);
    lines.push('```');
  } else {
    lines.push('- মেরামত PR খোলার আগে GitHub Actions স্বয়ংক্রিয়ভাবে `backup/pre-heal-<run_id>` ব্রাঞ্চ তৈরি ও পুশ করে।');
  }

  lines.push('', '## ৬. পরবর্তী করণীয়');
  if (summary.verification?.ran && !verificationOk) {
    lines.push(
      '- নিচের লগগুলো দেখে ত্রুটিটি ম্যানুয়ালি ঠিক করুন। সব পরীক্ষা ও বিল্ড পাস না করা পর্যন্ত কোনো পরিবর্তন `main` ব্রাঞ্চে মার্জ করবেন না।'
    );
  } else if (hasRepairs && verificationOk) {
    lines.push(
      '- তৈরি হওয়া Pull Request-টি ও সমান্তরাল Android APK / Windows EXE Rebuild ফলাফল রিভিউ করুন। সব সবুজ থাকলে **Merge pull request** চাপুন।'
    );
  } else {
    lines.push('- কোনো Pull Request প্রয়োজন নেই। প্রয়োজনে ম্যানুয়ালি Android/Windows বিল্ড ওয়ার্কফ্লো চালান।');
  }

  if (summary.errorLogs && summary.errorLogs.length > 0) {
    lines.push('', '## ৭. সংক্ষিপ্ত ত্রুটির লগ');
    for (const entry of summary.errorLogs) {
      lines.push(`### ${entry.step}`, '```text', String(entry.output || '').slice(0, 1800), '```');
    }
  }

  return `${lines.join('\n')}\n`;
}
