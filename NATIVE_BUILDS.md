# PulseChat Native Builds (Windows EXE & Android APK)

PulseChat is preconfigured to build both a **Windows 64-bit installer (`.exe`)** with Electron and a **native Android `.apk`** with Capacitor entirely in the cloud using free **GitHub Actions** runners—no local Android Studio, Xcode, Visual Studio, or paid services required.

## 1. Upload to GitHub (Free)
1. Export or push this PulseChat project to a GitHub repository.
2. *(Recommended)* In GitHub, open **Settings → Secrets and variables → Actions → Variables** and add:
   - **Name:** `PULSECHAT_SERVER_URL`
   - **Value:** Your deployed PulseChat HTTPS URL (for example, your Cloud Run / published web app URL).
   - If your backend lives on a separate origin from the bundled app, also set `ALLOWED_ORIGINS` on the server if needed (native origins `https://localhost`, `http://localhost`, `capacitor://localhost`, and `app://pulsechat` are already allowed).
   - **Never** add private API keys (`GEMINI_API_KEY`, `GIPHY_API_KEY`, `PHONE_HASH_SALT`) as GitHub Actions variables for client builds—those stay strictly on your PulseChat backend server.

## 2. Build & Download the Windows Installer (`.exe`)
1. Open your GitHub repository → **Actions** tab.
2. Select **Build Windows EXE** on the left.
3. Click **Run workflow** (optionally paste your `server_url` override) → **Run workflow**.
4. Wait ~3–5 minutes for the green checkmark.
5. Open the completed run and scroll to **Artifacts**.
6. Download **`PulseChat-Windows-x64-Installer`** and unzip it to get **`PulseChat-Setup-0.0.0-x64.exe`**.

> Because unsigned free builds do not include a paid Windows code-signing certificate, Windows SmartScreen may show "Windows protected your PC" on first run. Click **More info → Run anyway** to install.

## 3. Build & Download the Android APK (`.apk`)
1. Open your GitHub repository → **Actions** tab.
2. Select **Build Android APK** on the left.
3. Click **Run workflow**:
   - Leave **`hosted_mode`** unchecked to bundle PulseChat's web UI directly inside the APK (connects to `PULSECHAT_SERVER_URL` for Cortex AI, GIPHY, contact discovery, and media uploads).
   - Check **`hosted_mode`** if you want the APK to open your hosted HTTPS PulseChat URL directly inside the native Android WebView.
4. Wait ~4–7 minutes for the green checkmark.
5. Open the completed run → **Artifacts** → download **`PulseChat-Android-APK`**.
6. Unzip and transfer **`app-debug.apk`** to your Android phone, then tap to install (enable **Install unknown apps** if Android prompts).

> **Optional signed release APK:** Add repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` and the workflow will automatically also output a signed release APK.

## 4. Firebase Authentication Notes
- **Email/Password** sign-in works across Web, Windows Electron, and Android APK.
- **Google Sign-In:** Electron explicitly allows Firebase/Google OAuth popup windows (`accounts.google.com` and your project's `authDomain`). Make sure your deployed `PULSECHAT_SERVER_URL` hostname (and `localhost` if using bundled mode) is listed under **Firebase Console → Authentication → Settings → Authorized domains**.
- Keep `GEMINI_API_KEY` and `GIPHY_API_KEY` configured only on your backend server—both native apps automatically route `/api/*` requests to the shared backend.
