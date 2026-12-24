# PulseChat Legacy Build Recovery & Upgrade Changelog

This package upgrades your existing PulseChat source code so GitHub Actions can build fresh **replacement** Android APK and Windows x64 EXE installers. Existing older `.apk` and `.exe` binaries are **not** modified directly—they are replaced by newly compiled builds generated from this updated source.

## Authentication & Security
- **Android Native Google Sign-In**: Added `PulseChatGoogleAuthPlugin.java` using Jetpack Credential Manager with a SHA-256 nonce verified via Firebase `OAuthProvider('google.com').credential({ idToken, rawNonce })`.
- **Google Sign-In Popup Compatibility (Windows & Web)**: Updated `electron/main.cjs` to allow Firebase Auth's `about:blank` popup bootstrap and Google OAuth origins while blocking arbitrary external navigation inside app windows.
- **Email/Password Authentication**: Preserved registration, sign-in, and sign-out flows, fixed display name handling on registration, and added clear user guidance when the Firebase Email/Password provider is disabled (`auth/operation-not-allowed`).
- **Error Formatting Utility**: Added `src/utils/authErrors.ts` (with unit tests) to distinguish `auth/unauthorized-domain` across Web, Electron, and Android without weakening Firebase security.
- **Existing Data Preserved**: `firebase-applet-config.json`, `firestore.rules`, user accounts, messages, and `bun.lock` remain untouched and compatible.

## Startup Speed, Reliability & Anti-Freeze
- **Windows Instant Splash & Recovery**: Added `electron/splash.html` and `electron/offline.html`, async bundled `app://` protocol reads, 20-second remote connection timeout, crash/unresponsive recovery dialogs, single-instance lock, and rolling diagnostic logs in `userData/logs/pulsechat.log`.
- **Android WebView & ANR Prevention**: Updated `MainActivity.java` with hardware acceleration, `#0B141A` launch background, `onTrimMemory` cache relief, and `resumeTimers()`. Updated `styles.xml` and `AndroidManifest.xml` for clean dark launch without white/black flash.
- **Network Timeouts & Deduplication**: Added `src/utils/network.ts` (`withTimeout`, `fetchWithTimeout`, `retryWithBackoff`, `createInFlightDeduplicator`) with unit tests and wired them into API services.
- **Lazy Loading & Error Recovery**: Lazy-loaded platform shells (`WebDesktopApp`, `AndroidApp`, `IPhoneApp`), added auth/profile watchdogs and offline banner in `src/App.tsx`, added root `ErrorBoundary` in `src/main.tsx`, and added clean rejection formatting and `try/catch` handling in fire-and-forget Firestore UI handlers to prevent unhandled promise rejections.

## Storage & Installation Size Optimization
- **Image & Icon Optimization**:
  - `android/app/src/main/res/`: `1,225,282 B` → `68,620 B` (**−94.4%**) by converting bloated 16-bit PNGs to stripped 8-bit PNG8.
  - `public/`: `291,627 B` → `70,473 B` (**−75.8%**) (`icon-512.png` `201,780 B` → `15,189 B`, `icon-192.png` `37,220 B` → `2,657 B`).
  - `build/`: `284,982 B` → `267,034 B` (**−6.3%**), preserving smooth RGBA transparency in `build/icon.png` and valid 4-resolution `build/icon.ico`.
  - Production `dist/` bundle: `1,903,894 B` → `1,694,306 B` (**−11.0%**).
- **Android Release Shrinking**: Enabled R8 `minifyEnabled true` and `shrinkResources true` with safe ProGuard keep rules for Capacitor, Credential Manager, Google ID, and first-party PulseChat plugins.
- **Windows Packaging Compression**: Set `compression: maximum` in `electron-builder.yml` and excluded test files from the packaged app.
- **Deduplicated, Bounded Image Cache**: Upgraded `src/utils/imageCache.ts` with content-hash deduplication, LRU index, configurable size limits (`1–20 MB`; default `2 MB` mobile / `8 MB` desktop), automatic pruning, and safe `clearImageCache()`.
- **Native Cache Controls & Cleanup**:
  - **Windows**: Capped Chromium disk cache (50 MB) & media cache (25 MB), pruned stale rotated logs (>7 days), and exposed origin-validated `pulsechat:get-cache-stats` / `pulsechat:clear-cache` IPC handlers.
  - **Android**: Added `PulseChatStoragePlugin.java` with non-blocking startup auto-trim (`cacheDir` > 30 MB), strictly limited to `cacheDir`, `externalCacheDir`, and WebView HTTP cache.
  - **Shared Settings UI**: Added `StorageSettingsSection.tsx` inside `PrivacySettingsSection.tsx` across Web, Android, and iOS. Clearing cache never removes messages, Firebase Auth sessions, cookies, preferences, bookmarks, `filesDir`, `databases/`, or `shared_prefs/`.

## Hardened GitHub Actions Workflows
- Added required-file and `firebase-applet-config.json` validation steps in both `build-android.yml` and `build-windows.yml`.
- Added `npm run lint` and `npm test` quality gates before building either platform.
- Android workflow now validates decoded `google-services.json` JSON and deletes temporary `release.keystore` / secret `google-services.json` inside `if: always()`.
- Windows workflow supports optional `WINDOWS_CSC_LINK` / `WINDOWS_CSC_KEY_PASSWORD` code-signing secrets while remaining unsigned-build compatible.
