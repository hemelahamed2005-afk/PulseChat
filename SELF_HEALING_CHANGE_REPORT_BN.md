# PulseChat Self-Healing ও Build Automation — সম্পূর্ণ পরিবর্তন রিপোর্ট (Change Report)

- **তারিখ:** 2026-12-29
- **নীতি:** কোনো আগের ওয়ার্কফ্লো বা অটোমেশন মুছে ফেলা হয়নি; কোনো Duplicate Workflow তৈরি করা হয়নি। বিদ্যমান ফাইলগুলো পরীক্ষা করে ইন-প্লেস এডিট ও আপগ্রেড করা হয়েছে।

---

## ১. আগের সিস্টেমে শনাক্তকৃত ঘাটতি

1. `build-android.yml` এবং `build-windows.yml`-এ `workflow_call` ছিল না, ফলে সেলফ-হিলিং থেকে স্বয়ংক্রিয় সমান্তরাল (Parallel) Rebuild চালানো যেত না।
2. `npm install`, Gradle ও `electron-builder` ধাপে নেটওয়ার্ক সমস্যার জন্য সীমিত Retry ছিল না।
3. Build Artifact তৈরি হওয়ার পর ফাইলের অস্তিত্ব, ন্যূনতম সাইজ, ধরন (debug/signed/unsigned/setup-exe) ও **SHA-256 checksum** যাচাই হতো না।
4. Android ও Windows ওয়ার্কফ্লোতে ব্যর্থ হলে পৃথক বিস্তারিত Error/Health Report Artifact আপলোড হতো না।
5. `build-android.yml`-এ Release signing secrets না থাকলে R8/ProGuard `assembleRelease` যাচাই হতো না।
6. TypeScript, React, Electron security flags, Capacitor HTTPS, Android Gradle, Firebase read-only rules, আইকন ও সিক্রেট হাইজিন একসাথে পরীক্ষা করার কোনো একক স্ক্রিপ্ট ছিল না।
7. Repair PR খোলার পর ব্যাকআপ ব্রাঞ্চটি স্বয়ংক্রিয়ভাবে GitHub-এ পুশ করে PR কমেন্টে Rollback কমান্ড দেখানোর ব্যবস্থা ছিল না।

---

## ২. বাস্তবায়িত আপগ্রেড

### GitHub Actions Workflows (ইন-প্লেস আপগ্রেড)
- **`.github/workflows/build-android.yml`**
  - `workflow_call` + নিরাপদ `checkout_ref` ভ্যালিডেশন যোগ করা হয়েছে।
  - `npm install` ও Gradle বিল্ডে **সর্বোচ্চ ২ বার Retry** (কোনো Infinite Loop নেই)।
  - বিল্ডের আগে ৭-বিভাগ `health-check.mjs` ও পূর্ণ `npm run lint` + `npm test`।
  - Signing secrets থাকলে **Signed Release APK**, না থাকলে (ইচ্ছেমতো) **Unsigned Release APK** তৈরি করে R8/ProGuard যাচাই + সবসময় ইনস্টলযোগ্য **Debug APK**।
  - `verify-artifacts.mjs` দিয়ে APK অস্তিত্ব, ন্যূনতম সাইজ (`>= 100 KB`), ভ্যারিয়েন্ট ও SHA-256 যাচাই।
  - `PulseChat-Android-APK` এবং `PulseChat-Android-Build-Report` (`if: always()`) আপলোড।
- **`.github/workflows/build-windows.yml`**
  - `workflow_call` + নিরাপদ `checkout_ref` ভ্যালিডেশন যোগ করা হয়েছে।
  - `npm install` ও `electron-builder --win nsis --x64 --publish never`-এ **সর্বোচ্চ ২ বার Retry**।
  - বিল্ডের আগে `health-check.mjs`, Electron সিনট্যাক্স চেক (`main.cjs`, `preload.cjs`, `prepare-native-config.mjs`), `npm run lint` ও `npm test`।
  - `verify-artifacts.mjs` দিয়ে Setup `.exe` অস্তিত্ব, সাইজ (`>= 5 MB`), `.blockmap` ও SHA-256 যাচাই।
  - `PulseChat-Windows-x64-Installer` এবং `PulseChat-Windows-Build-Report` (`if: always()`) আপলোড।
- **`.github/workflows/pulsechat-self-healing.yml`**
  - ৭-বিভাগ বাগ নিরীক্ষা + নিরাপদ মেরামত + `safety_gate` (মডিফাইড ও নতুন untracked উভয় ফাইল স্ক্যান)।
  - PR খোলার আগে **`backup/pre-heal-<run_id>`** ব্যাকআপ ব্রাঞ্চ GitHub-এ পুশ।
  - `rebuild_android` ও `rebuild_windows` একই সঙ্গে **সমান্তরালভাবে (Parallel)** বিদ্যমান `build-android.yml` ও `build-windows.yml` কল করে।
  - `final_report` জব (`if: always()`) বাংলা সারাংশ লেখে এবং PR-এ Android/Windows Rebuild ফলাফল ও **Rollback কমান্ড** কমেন্ট করে। কোনো Rebuild ব্যর্থ হলে **"Merge করবেন না"** সতর্কতা দেয়।

### নতুন ও আপগ্রেডেড স্ক্রিপ্ট
- `scripts/self-heal/health-check.mjs` *(নতুন)* — TypeScript, React, Electron, Capacitor, Android Gradle, Firebase (read-only), API, আইকন ও সিক্রেট নিরীক্ষা।
- `scripts/self-heal/verify-artifacts.mjs` *(নতুন)* — ক্রস-প্ল্যাটফর্ম (Linux + Windows) Artifact ভেরিফায়ার।
- `scripts/self-heal/rules.mjs` *(আপগ্রেডেড)* — Health Check টেবিল, Backup/Rollback সেকশন ও কঠোর ফলাফল যাচাই।
- `scripts/self-heal/diagnose-and-repair.mjs` *(আপগ্রেডেড)* — Health Check যুক্ত করা হয়েছে ও সব অটোমেশন স্ক্রিপ্টে `node --check` চালানো হয়।
- `scripts/self-heal/self-heal.test.ts` *(আপগ্রেডেড)* — স্বাস্থ্য নিরীক্ষা, সিক্রেট ডিটেকশন (কোনো স্ট্যাটিক সিক্রেট স্ট্রিং ছাড়া), Artifact SHA-256/সাইজ ও Rollback রিপোর্টের রিগ্রেশন টেস্ট।

---

## ৩. নিরাপত্তা যাচাই

- **অপরিবর্তিত:** `firebase-applet-config.json` (`projectId: gen-lang-client-0987949619`, DB: `ai-studio-69ebb8c3-992f-4c05-a2e6-4f9ff038cf83`), `firestore.rules`, `firestore.indexes.json`, `bun.lock`, ইউজার ডেটা, মেসেজ, অথেনটিকেশন, ও GitHub Secrets।
- **Electron নিরাপত্তা (যাচাইকৃত):** `main.cjs`-এ `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`; `preload.cjs`-এ কোনো `node:fs`/`node:path` ইমপোর্ট নেই।
- **Firestore rules (read-only যাচাইকৃত):** কোনো উন্মুক্ত `allow read, write: if true;` রুল পাওয়া যায়নি।
- **Secrets hygiene:** কোনো API Key, Password, Token বা Keystore ফাইলে রাখা হয়নি বা ZIP-এ যুক্ত করা হয়নি।

---

## ৪. সৎ সীমাবদ্ধতা ও ম্যানুয়াল করণীয়

- এই ক্লাউড স্যান্ডবক্সে **Android SDK / Windows NSIS রানার** ও **GitHub Actions PR সার্ভিস** নেই; তাই প্রকৃত `.apk` / `.exe` বিল্ড ও PR তৈরি GitHub-এ আপলোড করে পারমিশন চালু করার পরই রান হবে।
- এই ওয়ার্কস্পেসে **`build/icon.png` ও `build/icon.ico` বর্তমানে অনুপস্থিত** — Windows Setup EXE বিল্ড সফল হতে রিপোজিটরিতে এই আইকন দুটি অবশ্যই থাকতে হবে।
- এই ওয়ার্কস্পেসে `PyYAML` ইনস্টল নেই; তবে GitHub Actions (`ubuntu-latest`) রানে YAML সিনট্যাক্স চেক স্বয়ংক্রিয়ভাবে সম্পন্ন হবে।
- কোনো অ্যাপকেই ১০০% বাগ-মুক্ত দাবি করা হয় না; প্রতিটি পরীক্ষায় পাস করলে তবেই ফলাফল সফল হিসেবে রিপোর্ট করা হয়।

---

## ৫. `workflow_run` Privilege Separation নিরাপত্তা সমাধান

- **সমস্যা (সমাধানকৃত):** আগে `pulsechat-self-healing.yml`-এ একই জবে `contents: write` ও `pull-requests: write` পারমিশন রেখে `workflow_run`-এর `head_branch` চেকআউট করে `npm install`/বিল্ড/টেস্ট চালানো হতো।
- **স্থায়ী সমাধান:** এখন পুরো ওয়ার্কফ্লোটি **৬টি বিচ্ছিন্ন জবে** বিভক্ত:
  1. `validate_trigger` (`permissions: {}`) — কোনো কোড রান বা চেকআউট ছাড়াই `workflow_run.event` (`push` বা `workflow_dispatch`), `head_repository.full_name`, ডিফল্ট ব্রাঞ্চ ও পূর্ণ ৪০-অক্ষরের `head_sha` যাচাই করে।
  2. `diagnose_and_repair` (`permissions: contents: read`, শূন্য সিক্রেট, `persist-credentials: false`) — immutable `trusted_sha` চেকআউট করে `npm install`, টেস্ট, বিল্ড ও সিক্রেট স্ক্যান চালায় এবং শুধু অনুমোদিত ৫টি ফাইলের ডেটা-অনলি প্যাচ (`self-heal-repair.patch` + SHA-256) তৈরি করে।
  3. `create_safe_pr` (`contents: write`, `pull-requests: write`) — রিপোজিটরির কোনো স্ক্রিপ্ট বা `npm install` **কখনোই চালায় না**; শুধু SHA-256 চেক, path allowlist, binary/symlink ব্লক এবং inline সিক্রেট চেক করে ব্যাকআপ ব্রাঞ্চ ও PR তৈরি করে।
  4. `rebuild_android` ও `rebuild_windows` (`contents: read`, **`allow_signing_secrets: false`**) — শূন্য signing secret ব্যবহার করে parallel unsigned যাচাই বিল্ড চালায়। Signed Release শুধুমাত্র মানুষ PR রিভিউ করে `main`-এ মার্জ করার পরই তৈরি হয়।
  5. `final_report` (`pull-requests: write`) — শুধু বাংলা রিপোর্ট ও rollback নির্দেশিকা কমেন্ট করে।
- **যা এখনো GitHub-এ বাস্তবে যাচাই বাকি:** এই ক্লাউড পরিবেশে প্রকৃত GitHub Actions `workflow_run` ট্রিগার, `gh pr create`, Android SDK এবং Windows NSIS রানার না থাকায় লাইভ end-to-end PR ও সাইনড APK/EXE রান এখনো যাচাই করা যায়নি; `PyYAML`-ভিত্তিক YAML AST পার্সিংও GitHub রানারে চলবে।

---

## ৬. Deep APK (DEX/resources/so) ও Windows EXE/ASAR Secret Scanner আপগ্রেড

- **`scripts/self-heal/secret-scan.mjs` *(আপগ্রেড)*:**
  - Android APK-এর ভেতরে `classes*.dex`, `assets/**`, `*.map` source map, `resources.arsc` (ASCII + UTF-16LE), `res/**` এবং `lib/**/*.so` নিরাপদে ইন-মেমোরি স্ক্যান (zip-bomb সীমাসহ, কোনো ফাইল এক্সিকিউট না করে)।
  - Electron `app.asar` আর্কাইভ pure Node.js Chromium pickle পার্সার দিয়ে পড়া ও `win-unpacked/resources/` স্ক্যান।
  - Windows Setup `.exe`-এ `7z` read-only তালিকা (উপলব্ধ থাকলে) + বাউন্ডেড ASCII/UTF-16LE স্ট্রিং স্ক্যান।
  - কোনো সিক্রেটের আসল মান কখনোই প্রিন্ট বা আপলোড হয় না — শুধুমাত্র পাথ, ধরন এবং **one-way masked SHA-256 fingerprint (`sha256:<10-hex>`)** রিপোর্ট হয়।
- **`.github/workflows/build-windows.yml` *(আপগ্রেড)*:** `electron-builder`-এর পর স্বয়ংক্রিয় `secret-scan.mjs --mode=exe --dir=release/windows` স্টেপ ও রিপোর্ট আপলোড যুক্ত করা হয়েছে।
- **`.github/workflows/pulsechat-self-healing.yml` ও `build-android.yml`:** আগের ৬-জব privilege separation, immutable `trusted_sha`, `allow_signing_secrets: false`, SHA-pinned actions এবং `--mode=apk` স্ক্যান সম্পূর্ণ অক্ষত রাখা হয়েছে।
- **সৎ সীমাবদ্ধতা:** এই পরিবেশে কোনো আসল প্রোডাকশন `.apk` বা Windows `.exe` বিল্ড হয় না; তবে বাস্তব ZIP/DEX/resources.arsc/source-map/.so, বাস্তব Chromium ASAR আর্কাইভ এবং সিন্থেটিক UTF-16LE `.exe` ফাইল দিয়ে ইউনিট টেস্ট চালিয়ে স্ক্যানার যাচাই করা হয়েছে। ১০০% নিরাপত্তা দাবি করা হয় না।


