export const IMAGE_STORAGE_PREFIX = 'pulsechat_img_';
export const IMAGE_INDEX_KEY = 'pulsechat_img_index_v1';
export const CACHE_SETTINGS_KEY = 'pulsechat_cache_settings_v1';
export const CACHE_LIMIT_PRESETS_MB = [1, 2, 5, 10, 20] as const;

const PROTECTED_PREF_KEYS = new Set<string>([
  'pulsechat_media_prefs_v1',
  CACHE_SETTINGS_KEY,
]);

export interface ImageCacheEntry {
  id: string;
  hash: string;
  sizeBytes: number;
  lastAccessMs: number;
}

export interface CacheSettings {
  maxSizeMb: number;
  autoCleanup: boolean;
}

export interface LocalCacheStats {
  imageCacheBytes: number;
  imageCount: number;
  prefsBytes: number;
  totalLocalCacheBytes: number;
  maxSizeBytes: number;
  autoCleanup: boolean;
}

const memoryCache = new Map<string, string>();
let memoryIndex: ImageCacheEntry[] | null = null;

function isLikelyMobileRuntime(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

export function getDefaultCacheSettings(): CacheSettings {
  return {
    maxSizeMb: isLikelyMobileRuntime() ? 2 : 8,
    autoCleanup: true,
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function computeContentHash(value: string): string {
  // Dual 32-bit FNV-1a hash + length for low-collision fast deduplication in JS without async crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${value.length.toString(36)}`;
}

function estimateUtf16Bytes(value: string): number {
  return value.length * 2;
}

function normalizeSettings(raw: Partial<CacheSettings> | null | undefined): CacheSettings {
  const defaults = getDefaultCacheSettings();
  const maxCandidate = Number(raw?.maxSizeMb);
  const maxSizeMb = Number.isFinite(maxCandidate)
    ? Math.min(20, Math.max(1, Math.round(maxCandidate)))
    : defaults.maxSizeMb;
  return {
    maxSizeMb,
    autoCleanup: typeof raw?.autoCleanup === 'boolean' ? raw.autoCleanup : defaults.autoCleanup,
  };
}

export function getCacheSettings(storage: Storage | null = getSafeStorage()): CacheSettings {
  if (!storage) return getDefaultCacheSettings();
  try {
    const raw = storage.getItem(CACHE_SETTINGS_KEY);
    if (!raw) return getDefaultCacheSettings();
    return normalizeSettings(JSON.parse(raw) as Partial<CacheSettings>);
  } catch {
    return getDefaultCacheSettings();
  }
}

export function updateCacheSettings(
  updates: Partial<CacheSettings>,
  storage: Storage | null = getSafeStorage()
): CacheSettings {
  const next = normalizeSettings({ ...getCacheSettings(storage), ...updates });
  if (storage) {
    try {
      storage.setItem(CACHE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors while keeping caller state consistent.
    }
  }
  if (next.autoCleanup) {
    pruneImageCache(next.maxSizeMb * 1024 * 1024, storage);
  }
  return next;
}

function readIndex(storage: Storage | null): ImageCacheEntry[] {
  if (memoryIndex && !storage) return memoryIndex;
  if (!storage) return [];
  try {
    const raw = storage.getItem(IMAGE_INDEX_KEY);
    if (!raw) {
      memoryIndex = [];
      return memoryIndex;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryIndex = [];
      return memoryIndex;
    }
    const valid: ImageCacheEntry[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.hash === 'string' &&
        typeof item.sizeBytes === 'number' &&
        item.sizeBytes >= 0 &&
        typeof item.lastAccessMs === 'number'
      ) {
        valid.push(item);
      }
    }
    memoryIndex = valid;
    return valid;
  } catch {
    memoryIndex = [];
    return memoryIndex;
  }
}

function writeIndex(entries: ImageCacheEntry[], storage: Storage | null): void {
  memoryIndex = entries;
  if (!storage) return;
  try {
    if (entries.length === 0) {
      storage.removeItem(IMAGE_INDEX_KEY);
    } else {
      storage.setItem(IMAGE_INDEX_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore quota failure when saving the lightweight index.
  }
}

function reconcileLegacyKeys(entries: ImageCacheEntry[], storage: Storage | null): ImageCacheEntry[] {
  if (!storage) return entries;
  const knownIds = new Set(entries.map((entry) => entry.id));
  const reconciled = [...entries];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(IMAGE_STORAGE_PREFIX) || key === IMAGE_INDEX_KEY) continue;
      const id = key.slice(IMAGE_STORAGE_PREFIX.length);
      if (knownIds.has(id)) continue;
      const value = storage.getItem(key);
      if (!value) continue;
      reconciled.push({
        id,
        hash: computeContentHash(value),
        sizeBytes: estimateUtf16Bytes(value),
        lastAccessMs: 0, // Prioritize legacy unindexed images first for eviction if over budget.
      });
      knownIds.add(id);
    }
  } catch {
    return entries;
  }
  if (reconciled.length !== entries.length) {
    writeIndex(reconciled, storage);
  }
  return reconciled;
}

export function pruneImageCache(
  maxBytes?: number,
  storage: Storage | null = getSafeStorage()
): { evictedCount: number; freedBytes: number } {
  const settings = getCacheSettings(storage);
  const budget =
    typeof maxBytes === 'number' && Number.isFinite(maxBytes) && maxBytes >= 0
      ? maxBytes
      : settings.maxSizeMb * 1024 * 1024;

  const entries = reconcileLegacyKeys(readIndex(storage), storage);
  let totalBytes = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
  if (totalBytes <= budget) {
    return { evictedCount: 0, freedBytes: 0 };
  }

  const sortedByAge = [...entries].sort((a, b) => a.lastAccessMs - b.lastAccessMs);
  const removedIds = new Set<string>();
  let evictedCount = 0;
  let freedBytes = 0;

  for (const entry of sortedByAge) {
    if (totalBytes <= budget) break;
    removedIds.add(entry.id);
    memoryCache.delete(entry.id);
    if (storage) {
      try {
        storage.removeItem(`${IMAGE_STORAGE_PREFIX}${entry.id}`);
      } catch {
        // Ignore removal errors.
      }
    }
    totalBytes -= entry.sizeBytes;
    freedBytes += entry.sizeBytes;
    evictedCount += 1;
  }

  const remaining = entries.filter((entry) => !removedIds.has(entry.id));
  writeIndex(remaining, storage);
  return { evictedCount, freedBytes };
}

export function storeGeneratedImageLocally(
  dataUrl: string,
  storage: Storage | null = getSafeStorage()
): string {
  const hash = computeContentHash(dataUrl);
  const sizeBytes = estimateUtf16Bytes(dataUrl);
  const now = Date.now();
  const entries = reconcileLegacyKeys(readIndex(storage), storage);

  // Deduplicate identical images instead of storing duplicate copies.
  const existing = entries.find((entry) => entry.hash === hash && entry.sizeBytes === sizeBytes);
  if (existing) {
    existing.lastAccessMs = now;
    memoryCache.set(existing.id, dataUrl);
    writeIndex(entries, storage);
    return `local://${existing.id}`;
  }

  const id = `cortex-img-${now}-${Math.random().toString(36).slice(2, 8)}`;
  const settings = getCacheSettings(storage);
  const maxBytes = settings.maxSizeMb * 1024 * 1024;

  // Always keep in memory cache for the active session, capping memory entries to match budget.
  memoryCache.set(id, dataUrl);

  const nextEntries: ImageCacheEntry[] = [
    ...entries,
    { id, hash, sizeBytes, lastAccessMs: now },
  ];

  // Skip persisting an image larger than the entire configured limit to avoid thrashing cache.
  if (storage && (!settings.autoCleanup || sizeBytes <= maxBytes)) {
    if (settings.autoCleanup) {
      pruneImageCache(Math.max(0, maxBytes - sizeBytes), storage);
    }
    const postPruneEntries = readIndex(storage);
    const updatedEntries = [
      ...postPruneEntries.filter((entry) => entry.id !== id),
      { id, hash, sizeBytes, lastAccessMs: now },
    ];
    try {
      storage.setItem(`${IMAGE_STORAGE_PREFIX}${id}`, dataUrl);
      writeIndex(updatedEntries, storage);
    } catch {
      // On QuotaExceededError, evict oldest half and retry once.
      pruneImageCache(Math.floor(maxBytes / 2), storage);
      try {
        storage.setItem(`${IMAGE_STORAGE_PREFIX}${id}`, dataUrl);
        writeIndex(
          [
            ...readIndex(storage).filter((entry) => entry.id !== id),
            { id, hash, sizeBytes, lastAccessMs: now },
          ],
          storage
        );
      } catch {
        // Keep in memory only for this session.
      }
    }
  } else {
    writeIndex(nextEntries, storage);
  }

  if (memoryCache.size > 24) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }

  return `local://${id}`;
}

export function resolveGeneratedImageUrl(
  url?: string,
  storage: Storage | null = getSafeStorage()
): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('local://')) return url;
  const id = url.slice('local://'.length);
  const fromMem = memoryCache.get(id);
  if (fromMem) {
    const entries = readIndex(storage);
    const match = entries.find((entry) => entry.id === id);
    if (match) {
      match.lastAccessMs = Date.now();
      writeIndex(entries, storage);
    }
    return fromMem;
  }
  if (!storage) return undefined;
  try {
    const fromStorage = storage.getItem(`${IMAGE_STORAGE_PREFIX}${id}`);
    if (fromStorage) {
      memoryCache.set(id, fromStorage);
      const entries = readIndex(storage);
      const match = entries.find((entry) => entry.id === id);
      if (match) {
        match.lastAccessMs = Date.now();
        writeIndex(entries, storage);
      }
      return fromStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function getLocalCacheStats(storage: Storage | null = getSafeStorage()): LocalCacheStats {
  const settings = getCacheSettings(storage);
  let imageCacheBytes = 0;
  let imageCount = 0;
  let prefsBytes = 0;

  if (storage) {
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key) continue;
        const val = storage.getItem(key) || '';
        const bytes = estimateUtf16Bytes(key) + estimateUtf16Bytes(val);
        if (key.startsWith(IMAGE_STORAGE_PREFIX) && key !== IMAGE_INDEX_KEY) {
          imageCacheBytes += estimateUtf16Bytes(val);
          imageCount += 1;
        } else if (key === IMAGE_INDEX_KEY) {
          imageCacheBytes += bytes;
        } else if (PROTECTED_PREF_KEYS.has(key)) {
          prefsBytes += bytes;
        }
      }
    } catch {
      // Ignore storage inspection failures.
    }
  } else {
    imageCount = memoryCache.size;
    for (const val of memoryCache.values()) {
      imageCacheBytes += estimateUtf16Bytes(val);
    }
  }

  return {
    imageCacheBytes,
    imageCount,
    prefsBytes,
    totalLocalCacheBytes: imageCacheBytes + prefsBytes,
    maxSizeBytes: settings.maxSizeMb * 1024 * 1024,
    autoCleanup: settings.autoCleanup,
  };
}

/**
 * Deletes ONLY cached generated images (pulsechat_img_* and its index).
 * Never touches Firebase Auth tokens, messages, settings, bookmarks, or quota data.
 */
export function clearImageCache(
  storage: Storage | null = getSafeStorage()
): { clearedCount: number; freedBytes: number } {
  let clearedCount = 0;
  let freedBytes = 0;

  if (storage) {
    const keysToDelete: string[] = [];
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key) continue;
        if (key.startsWith(IMAGE_STORAGE_PREFIX)) {
          keysToDelete.push(key);
        }
      }
      for (const key of keysToDelete) {
        const val = storage.getItem(key) || '';
        if (key !== IMAGE_INDEX_KEY) {
          clearedCount += 1;
          freedBytes += estimateUtf16Bytes(val);
        }
        storage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors.
    }
  } else {
    clearedCount = memoryCache.size;
    for (const val of memoryCache.values()) {
      freedBytes += estimateUtf16Bytes(val);
    }
  }

  memoryCache.clear();
  memoryIndex = [];
  return { clearedCount, freedBytes };
}

export function resetMemoryImageCacheForTests(): void {
  memoryCache.clear();
  memoryIndex = null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
