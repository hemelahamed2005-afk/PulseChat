# PulseChat

**PulseChat** is a cross-platform messaging application for **Web, Android, and Windows**. The current release scope is Android and Windows; iPhone/iOS builds are not supported or maintained.

## Main capabilities

- Email/password and Google account authentication (requires Firebase provider and domain configuration).
- One-to-one account discovery by email, username, or phone number, subject to account discoverability and privacy settings.
- Personal chats, message reactions, forwarding, attachments, and contact management.
- Status updates, calls UI, communities UI, and Cortex AI interface.
- Emoji, GIF, and sticker interface with available local/server media sources.
- Responsive web layout shared by desktop and mobile browsers.

> Some capabilities depend on Firebase configuration, server environment variables, provider quotas, and external services. A visible UI control does not by itself guarantee that a live provider integration is configured.

## Use PulseChat

Open the hosted web app:

**https://pulsechat-xu9f.onrender.com**

For sign-in, use an account registered with the configured Firebase project. Email/password and Google sign-in require the corresponding Firebase Authentication providers to be enabled and the hosted domain to be authorized.

## Download Android APK or Windows installer

Builds are produced by GitHub Actions:

1. Open the [PulseChat Actions page](https://github.com/hemelahamed2005-afk/PulseChat/actions).
2. Select the latest successful **Build Android APK** or **Build Windows EXE** run on the `main` branch.
3. Open the run's **Artifacts** section and download the corresponding artifact ZIP.
4. Extract the ZIP:
   - Android: install the APK on an Android device. Android may ask you to allow installation from the browser or file manager used to open it.
   - Windows: run the `PulseChat-Setup-*-x64.exe` installer.
5. Only install artifacts from successful runs in this official repository.

Pull-request builds are verification builds and may be unsigned. A successful CI build does not replace testing on a physical phone or Windows computer.

## Build workflows

- `.github/workflows/build-android.yml` — Android APK build.
- `.github/workflows/build-windows.yml` — Windows x64 installer build.
- `.github/workflows/pulsechat-self-healing.yml` (if present) — guarded diagnostics and repair proposals; it does not guarantee automatic repair.

## Development

**Requirements:** Node.js 22 (see the workflow configuration), npm, and for Android builds the Android SDK/Java versions configured by GitHub Actions.

```bash
npm install
npm run dev
npm run build
npm test
```

Do not commit `.env`, API keys, Firebase service-account files, signing keystores, passwords, or access tokens. Configure deployment/build secrets only in the appropriate hosting or GitHub Actions secret settings. Keep Firebase Authentication and Firestore security rules enabled.

## Backend and deployment

The hosted service is deployed on Render:

- Web app: https://pulsechat-xu9f.onrender.com
- Render service: PulseChat
- Build command: `npm install && npm run build`
- Start command: `npx tsx server.ts`

The server's health endpoint is `/api/health`. Its response reports configuration state; it does not prove that every third-party integration or user workflow works.

## Privacy and data safety

PulseChat uses Firebase Authentication and Firestore for account and application data. Do not disable authentication or loosen Firestore rules to work around login or messaging errors. Do not delete the existing Firebase project or database when troubleshooting. Test with separate test accounts and non-sensitive sample messages.

## Current platform scope

- Supported targets: Web, Android, Windows.
- Not in scope: iPhone/iOS.
