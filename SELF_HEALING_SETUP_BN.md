# PulseChat Self-Healing ও স্বয়ংক্রিয় Build/Rebuild সিস্টেম — বাংলা সেটআপ গাইড

এই গাইডটি শুধুমাত্র **GitHub ওয়েবসাইট** ব্যবহার করে আপগ্রেড করা Self-Healing Automation ও Android/Windows Build ওয়ার্কফ্লো ইনস্টল করার জন্য (কোনো লোকাল সফটওয়্যার ইনস্টল করতে হবে না)।

---

## ১. এই আপগ্রেডে কী কী ফাইল আছে (কোনো Duplicate Workflow নেই)

| GitHub ফাইল পাথ | কাজ |
| :--- | :--- |
| `.github/workflows/build-android.yml` | Android APK (Debug + Signed Release / Unsigned Release R8 যাচাই), সীমিত Retry (সর্বোচ্চ ২ বার), বাগ নিরীক্ষা, এবং APK সাইজ ও SHA-256 যাচাই। |
| `.github/workflows/build-windows.yml` | Windows 64-bit Setup EXE (`PulseChat-Setup-*-x64.exe`), Electron নিরাপত্তা ও সিনট্যাক্স চেক, সীমিত Retry (সর্বোচ্চ ২ বার), এবং EXE সাইজ ও SHA-256 যাচাই। |
| `.github/workflows/pulsechat-self-healing.yml` | ৭-বিভাগ বাগ শনাক্তকরণ, নিরাপদ মেরামত, `backup/pre-heal-<run_id>` ব্যাকআপ ব্রাঞ্চ পুশ, PR তৈরি, সমান্তরাল (Parallel) Android ও Windows Rebuild, এবং বাংলা রিপোর্ট/Rollback নির্দেশিকা। |
| `scripts/self-heal/rules.mjs` | সুরক্ষিত ফাইল লিস্ট, সিক্রেট ডিটেকশন, লুপ-গার্ড এবং বাংলা রিপোর্ট জেনারেটর। |
| `scripts/self-heal/health-check.mjs` | TypeScript, React, Electron, Capacitor, Android Gradle, Firebase (read-only), API, আইকন ও সিক্রেট নিরীক্ষা। |
| `scripts/self-heal/verify-artifacts.mjs` | তৈরি হওয়া `.apk` ও `.exe` ফাইলের অস্তিত্ব, ন্যূনতম আকার, ধরন এবং SHA-256 যাচাই। |
| `scripts/self-heal/diagnose-and-repair.mjs` | শুধুমাত্র লো-রিস্ক সমস্যা মেরামত এবং সম্পূর্ণ যাচাই না হলে সফল দাবি না করা। |
| `scripts/self-heal/self-heal.test.ts` | Self-healing, স্বাস্থ্য নিরীক্ষা, Artifact যাচাই ও Rollback রিপোর্টের অটোমেটেড রিগ্রেশন টেস্ট। |
| `SELF_HEALING_CHANGE_REPORT_BN.md` | এই আপগ্রেডের সম্পূর্ণ পরিবর্তন ও নিরাপত্তা রিপোর্ট। |

*(বিঃদ্রঃ `build/icon.png` এবং `build/icon.ico` আপনার GitHub রিপোতে অবশ্যই থাকতে হবে — না থাকলে Windows EXE বিল্ড থেমে যাবে।)*

---

## ২. GitHub ওয়েবসাইটে আপলোড করার ধাপ (Step-by-Step)

1. **`pulsechat-self-healing-system.zip`** ডাউনলোড করে আপনার কম্পিউটার বা ফোনে আনজিপ করুন।
2. আপনার PulseChat GitHub রিপোজিটরিতে যান এবং একই ফোল্ডার কাঠামো বজায় রেখে আগের ফাইলগুলো রিপ্লেস/আপলোড করুন (**Add file → Upload files** অথবা প্রতিটি ফাইল খুলে **Edit → Paste → Commit changes**):
   - `.github/workflows/build-android.yml`
   - `.github/workflows/build-windows.yml`
   - `.github/workflows/pulsechat-self-healing.yml`
   - `scripts/self-heal/rules.mjs`
   - `scripts/self-heal/health-check.mjs`
   - `scripts/self-heal/verify-artifacts.mjs`
   - `scripts/self-heal/diagnose-and-repair.mjs`
   - `scripts/self-heal/self-heal.test.ts`
   - `SELF_HEALING_SETUP_BN.md`
   - `SELF_HEALING_CHANGE_REPORT_BN.md`
   - *(ঐচ্ছিক)* `package.json` — যদি `"test"` স্ক্রিপ্টে সেলফ-হিলিং টেস্টটি এখনো না থাকে।

3. **GitHub Actions পারমিশন চালু করুন (খুবই জরুরি):**
   - রিপোজিটরির **Settings → Actions → General → Workflow permissions**-এ যান।
   - **Read and write permissions** নির্বাচন করুন।
   - **Allow GitHub Actions to create and approve pull requests** টিক দিন।
   - **Save** চাপুন।

4. **ঐচ্ছিক Secrets ও Variables (আগে থেকেই থাকলে পরিবর্তন করবেন না):**
   - Variable: `PULSECHAT_SERVER_URL` → যেমন `https://pulsechat-xu9f.onrender.com`
   - Android Native Google Sign-In ও Signed Release APK-এর জন্য (ঐচ্ছিক): `GOOGLE_SERVICES_JSON_BASE64`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`
   - Windows Code Signing-এর জন্য (ঐচ্ছিক): `WINDOWS_CSC_LINK`, `WINDOWS_CSC_KEY_PASSWORD`

---

## ৩. কীভাবে চালাবেন

1. **Actions → PulseChat Self-Healing Automation → Run workflow**-এ ক্লিক করুন।
2. অপশনগুলো:
   - **`mode`**:
     - প্রথমবার নিরাপদে শুধু পরীক্ষা করতে: `diagnose`
     - নিরাপদ মেরামত + PR + Rebuild চালাতে: `diagnose-and-repair`
   - **`run_parallel_builds`**: `true` রাখলে **Android APK এবং Windows Setup EXE একই সঙ্গে (Parallel)** তৈরি হবে।
   - **`build_release_unsigned`**: Signing secrets না থাকলেও R8/ProGuard যাচাইয়ের জন্য Unsigned Release APK তৈরি করতে `true` রাখুন।
   - **`server_url`**: ফাঁকা রাখলে `PULSECHAT_SERVER_URL` (এবং Windows-এ `https://pulsechat-xu9f.onrender.com`) ব্যবহৃত হবে।

---

## ৪. রিপোর্ট, Artifact ও Rollback

- প্রতিটি রান শেষে **Actions → Summary** পেজে সম্পূর্ণ বাংলা রিপোর্ট দেখা যাবে।
- **Artifacts** সেকশন থেকে পাবেন:
  - `PulseChat-Android-APK` এবং `PulseChat-Android-Build-Report`
  - `PulseChat-Windows-x64-Installer` এবং `PulseChat-Windows-Build-Report`
  - `pulsechat-self-healing-report-bn`
- কোনো মেরামত PR তৈরি হলে আগে **`backup/pre-heal-<run_id>`** ব্রাঞ্চ পুশ করা থাকে। কোনো সমস্যা হলে PR বন্ধ করুন অথবা ব্যাকআপ ব্রাঞ্চে ফিরে যান:
  ```bash
  git checkout backup/pre-heal-<run_id>
  ```
- যদি Android বা Windows Rebuild-এর যেকোনো একটি ব্যর্থ হয়, চূড়ান্ত রিপোর্টে স্পষ্টভাবে **"Merge করবেন না"** সতর্কতা দেখানো হবে।

---

## ৫. নিরাপত্তা প্রতিশ্রুতি

- Firebase Project ID, ইউজার, মেসেজ, Firestore ডেটাবেস, `firestore.rules`, `firebase-applet-config.json`, `bun.lock` এবং GitHub Secrets কখনোই স্পর্শ করা হয় না।
- `main` ব্রাঞ্চে সরাসরি কোনো ঝুঁকিপূর্ণ পরিবর্তন পুশ করা হয় না; শুধুমাত্র Pull Request খোলা হয়।
- Infinite Loop রোধে `self-heal/*`, `backup/pre-heal-*`, concurrency lock ও open-PR গার্ড রয়েছে।
