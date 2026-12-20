import type { CapacitorConfig } from '@capacitor/cli';

function getOptionalServerUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const hostedServerUrl = getOptionalServerUrl(process.env.CAPACITOR_SERVER_URL);

const config: CapacitorConfig = {
  appId: 'com.pulsechat.app',
  appName: 'PulseChat',
  webDir: 'dist',
  backgroundColor: '#0b141a',
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
    cleartext: false,
    ...(hostedServerUrl ? { url: hostedServerUrl } : {}),
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0b141a',
  },
};

export default config;
