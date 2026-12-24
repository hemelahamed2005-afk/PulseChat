export interface PulseChatRuntimeConfig {
  apiBaseUrl?: string;
  platform?: 'electron' | 'capacitor' | 'web';
}

export interface NativeStorageStats {
  platform: 'electron' | 'android';
  cacheBytes: number;
  filesBytes?: number;
  logBytes?: number;
  cacheLimitBytes: number;
}

export interface NativeClearCacheResult {
  freedBytes: number;
  remainingCacheBytes: number;
}

declare global {
  interface Window {
    __PULSECHAT_CONFIG__?: PulseChatRuntimeConfig;
    __PULSECHAT_STORAGE__?: {
      getStats: () => Promise<NativeStorageStats>;
      clearCache: () => Promise<NativeClearCacheResult>;
    };
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      Plugins?: {
        PulseChatGoogleAuth?: {
          signIn: (options: { serverClientId: string }) => Promise<{
            idToken?: string;
            rawNonce?: string;
            email?: string;
            displayName?: string;
            photoUrl?: string | null;
          }>;
          signOut: () => Promise<void>;
        };
        PulseChatStorage?: {
          getStorageStats: () => Promise<NativeStorageStats>;
          clearCache: () => Promise<NativeClearCacheResult>;
        };
      };
    };
  }
}

export function normalizeBaseUrl(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const runtimeBase = normalizeBaseUrl(window.__PULSECHAT_CONFIG__?.apiBaseUrl);
    if (runtimeBase) return runtimeBase;
  }
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL as string | undefined)
      : '';
  return envBase;
}

export function resolveApiUrl(apiPath: string): string {
  if (!apiPath || typeof apiPath !== 'string') return apiPath;
  if (/^https?:\/\//i.test(apiPath)) return apiPath;
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function resolveLocalAssetUrl(assetPath: string): string {
  if (!assetPath || typeof assetPath !== 'string') return assetPath;
  if (typeof window !== 'undefined' && window.location?.protocol === 'file:' && assetPath.startsWith('/')) {
    return `.${assetPath}`;
  }
  return assetPath;
}

export function isNativeAppShell(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__PULSECHAT_CONFIG__?.platform === 'electron') return true;
  if (window.Capacitor?.isNativePlatform?.() === true) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /\bElectron\//i.test(ua);
}
