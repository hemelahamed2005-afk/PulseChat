const STORAGE_PREFIX = 'pulsechat_img_';
const memoryCache = new Map<string, string>();

export function storeGeneratedImageLocally(dataUrl: string): string {
  const id = `cortex-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  memoryCache.set(id, dataUrl);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${STORAGE_PREFIX}${id}`, dataUrl);
    }
  } catch {
    // Ignore storage quota overflow; memoryCache still holds the image for this session.
  }
  return `local://${id}`;
}

export function resolveGeneratedImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('local://')) return url;
  const id = url.slice('local://'.length);
  const fromMem = memoryCache.get(id);
  if (fromMem) return fromMem;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const fromStorage = window.localStorage.getItem(`${STORAGE_PREFIX}${id}`);
      if (fromStorage) {
        memoryCache.set(id, fromStorage);
        return fromStorage;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}
