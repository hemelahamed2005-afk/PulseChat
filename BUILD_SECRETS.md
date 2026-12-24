# PulseChat Build Secrets, Variables & Firebase Console Setup

**Never** commit private API keys, `.env` files, keystores, passwords, or `google-services.json` to a public GitHub repository. Configure them under **GitHub → Settings → Secrets and variables → Actions**.

---

## 1. GitHub Actions Repository Variables (Non-Secret)
Add under **Variables** tab:
| Name | Example Value | Purpose |
| --- | --- | --- |
| `PULSECHAT_SERVER_URL` | `https://pulsechat-xu9f.onrender.com` | Shared HTTPS backend origin baked into both Android APK and Windows EXE builds. |

---

## 2. GitHub Actions Secrets (Optional but Recommended)
Add under **Secrets** tab:

### Android (`Build Android APK`)
| Secret Name | Required? | Purpose |
| --- | --- | --- |
| `GOOGLE_SERVICES_JSON_BASE64` | Required for native Android Google Sign-In | Base64-encoded contents of your `google-services.json` downloaded from Firebase Console (`com.pulsechat.app`). Restored temporarily during build and deleted in `if: always()`. |
| `ANDROID_KEYSTORE_BASE64` | Optional (for signed release APK) | Base64-encoded `.jks`/`.keystore` file. |
| `ANDROID_KEYSTORE_PASSWORD` | Optional | Keystore password. |
| `ANDROID_KEY_ALIAS` | Optional | Signing key alias. |
| `ANDROID_KEY_PASSWORD` | Optional | Signing key password. |

*If release signing secrets are omitted, the workflow safely builds an installable debug APK without failing.*

### Windows (`Build Windows EXE`)
| Secret Name | Required? | Purpose |
| --- | --- | --- |
| `WINDOWS_CSC_LINK` | Optional | Base64-encoded `.pfx` code-signing certificate for SmartScreen trust. |
| `WINDOWS_CSC_KEY_PASSWORD` | Optional | Password for the `.pfx` certificate. |

*If omitted, the workflow safely builds an unsigned Windows x64 NSIS installer.*

---

## 3. Render / Backend Server Environment Variables
Configure these in your **Render Dashboard → Environment** (never inside client code or GitHub):
- `GEMINI_API_KEY` — Server-side Gemini API key for Cortex AI.
- `PHONE_HASH_SALT` — Random secret string for privacy-preserving phone number hashing.
- `GIPHY_API_KEY` — Optional free-tier server-side GIPHY key (falls back to built-in local GIFs if omitted).
- `ALLOWED_ORIGINS` — Comma-separated allowed origins if serving custom web/desktop/mobile hosts (e.g. `https://pulsechat-xu9f.onrender.com`).

---

## 4. Required Manual Firebase Console Steps
Your existing Firebase project (`firebase-applet-config.json`) and security rules (`firestore.rules`) are preserved unchanged. Verify these settings in **Firebase Console**:

1. **Enable Email/Password Sign-In**:
   - Go to **Authentication → Sign-in method → Email/Password** → toggle **Enable** → **Save**.
2. **Authorize Web Domain for Google Sign-In**:
   - Go to **Authentication → Settings → Authorized domains** → add your live host (e.g. `pulsechat-xu9f.onrender.com`).
   - Do **not** add an Android package name here.
3. **Register Android App for Native Google Sign-In**:
   - Go to **Project Settings → General → Your apps → Add app (Android)** with package name **`com.pulsechat.app`**.
   - Add the **SHA-1** (and optionally SHA-256) fingerprint of the keystore used to sign your APK (debug keystore SHA-1 for debug APKs, release keystore SHA-1 for release APKs).
   - Download the updated `google-services.json`, base64-encode it, and save it as the GitHub Secret `GOOGLE_SERVICES_JSON_BASE64`.
4. **Confirm Google Sign-In Provider Is Enabled**:
   - Go to **Authentication → Sign-in method → Google** → ensure **Enable** is active and a support email is selected.
