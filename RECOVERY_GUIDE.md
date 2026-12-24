# PulseChat Recovery & Upgrade Guide (GitHub Website Workflow)

You do **not** need to install Node.js, Android Studio, Java, or Electron locally. Everything runs through the **GitHub website** and **GitHub Actions**.

> **Important:** Older `.apk` and `.exe` installer files are **not** modified directly. Uploading these updated source files lets GitHub Actions compile **new replacement** `.apk` and `.exe` installers using your existing Firebase project, accounts, messages, and security rules.

---

## Step 1: Back Up Your Current Repository
1. Open your PulseChat repository on GitHub.
2. Click **Code** → **Download ZIP** and save it on your computer as a backup.
3. Optional (recommended): Create a new branch on GitHub (for example `upgrade/recovery-package`) so you can test the new builds before merging to `main`.

## Step 2: Upload the Updated Files to GitHub
1. Download and unzip **`pulsechat-recovery-upgrade-package.zip`** on your computer.
2. Inside the unzipped folder, every file already matches your exact GitHub repository structure (`src/...`, `electron/...`, `android/...`, `build/...`, `public/...`, `.github/workflows/...`, etc.).
3. On GitHub, either:
   - Upload each folder/file via **Add file → Upload files** (preserving folder paths — GitHub's web uploader accepts dragging folders in directly!), **or**
   - Upload critical files individually using the direct links provided.
4. **Do NOT delete or overwrite**:
   - `firebase-applet-config.json` (your existing Firebase web config)
   - `firestore.rules` (your existing security rules)
   - `bun.lock` (if you already use it — unchanged in this package)
   - Never upload a `.env` file, API keys, `.keystore`, or `google-services.json` into a public repository.
5. Commit your changes to `main` (or your test branch).

## Step 3: Configure Required Secrets & Variables
See **`BUILD_SECRETS.md`** for the exact list of GitHub Actions Variables, Secrets, and Firebase Console switches needed for:
- Render backend URL (`PULSECHAT_SERVER_URL`)
- Email/Password provider toggle in Firebase Console
- Web authorized domains in Firebase Console
- Android SHA-1 fingerprint & optional `GOOGLE_SERVICES_JSON_BASE64`
- Optional Android release keystore & optional Windows code signing

## Step 4: Generate Replacement Android APK
1. Open your repository on GitHub → **Actions** tab.
2. Select **Build Android APK** → click **Run workflow**.
3. Leave `server_url` blank to use your `PULSECHAT_SERVER_URL` repository variable (or enter your HTTPS Render URL, e.g. `https://pulsechat-xu9f.onrender.com`).
4. Wait for the workflow to pass (it validates files, runs `npm run lint`, runs `npm test`, builds web assets, syncs Capacitor, and builds the APK).
5. Scroll to **Artifacts** → download **`PulseChat-Android-APK`**.
6. Unzip it and install the replacement `.apk` on your Android phone.
   - *Note:* If your old APK used a different signing key than the new GitHub Actions debug APK, uninstall the old APK first before installing the new one. Your cloud messages and account remain safe in Firebase!

## Step 5: Generate Replacement Windows x64 EXE
1. In the **Actions** tab, select **Build Windows EXE** → click **Run workflow**.
2. Leave `server_url` blank to use `PULSECHAT_SERVER_URL` (or enter your HTTPS Render URL).
3. Wait for the workflow to pass (validates `build/icon.ico`, `build/icon.png`, Electron files, runs `npm run lint` & `npm test`, builds `dist/`, prepares runtime config, and runs `electron-builder`).
4. Scroll to **Artifacts** → download **`PulseChat-Windows-x64-Installer`**.
5. Unzip and run `PulseChat-Setup-1.0.0-x64.exe` to install the replacement desktop app.
   - *Note:* `deleteAppDataOnUninstall` is set to `false` so upgrading preserves your local app data directory.

## Troubleshooting Quick Checks
- **`auth/unauthorized-domain` on Web**: Add your Render hostname (e.g. `pulsechat-xu9f.onrender.com`) in Firebase Console → Authentication → Settings → Authorized domains.
- **`auth/operation-not-allowed` on Email/Password**: Enable Email/Password in Firebase Console → Authentication → Sign-in method.
- **Native Google Sign-In fails on Android**: Confirm `GOOGLE_SERVICES_JSON_BASE64` secret is set and the APK's SHA-1 fingerprint is registered in Firebase Console → Project Settings → Your Android app (`com.pulsechat.app`).
- **Storage cleanup verification**: Inside the app open **Settings → Privacy → Storage & Cache** to inspect cached bytes, adjust the cache limit (`1–20 MB`), toggle automatic cleanup, or click **Clear Cache**.
