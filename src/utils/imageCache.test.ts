import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CACHE_SETTINGS_KEY,
  IMAGE_INDEX_KEY,
  IMAGE_STORAGE_PREFIX,
  clearImageCache,
  formatBytes,
  getLocalCacheStats,
  pruneImageCache,
  resetMemoryImageCacheForTests,
  resolveGeneratedImageUrl,
  storeGeneratedImageLocally,
  updateCacheSettings,
} from './imageCache.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('deduplicates identical generated images by content hash', () => {
  resetMemoryImageCacheForTests();
  const storage = createMemoryStorage();
  const sample = 'data:image/png;base64,' + 'A'.repeat(200);

  const first = storeGeneratedImageLocally(sample, storage);
  const second = storeGeneratedImageLocally(sample, storage);

  assert.equal(first, second);
  assert.equal(resolveGeneratedImageUrl(first, storage), sample);
  const stats = getLocalCacheStats(storage);
  assert.equal(stats.imageCount, 1);
});

test('prunes oldest cached images when exceeding configured byte limit', () => {
  resetMemoryImageCacheForTests();
  const storage = createMemoryStorage();
  const chunk = 'B'.repeat(400); // ~800 UTF-16 bytes each

  const id1 = storeGeneratedImageLocally(`data:image/png;base64,1${chunk}`, storage);
  const id2 = storeGeneratedImageLocally(`data:image/png;base64,2${chunk}`, storage);
  const id3 = storeGeneratedImageLocally(`data:image/png;base64,3${chunk}`, storage);

  const { evictedCount } = pruneImageCache(1700, storage);
  assert.ok(evictedCount >= 1);
  assert.equal(storage.getItem(`${IMAGE_STORAGE_PREFIX}${id1.slice('local://'.length)}`), null);
  assert.ok(resolveGeneratedImageUrl(id2, storage) || resolveGeneratedImageUrl(id3, storage));
});

test('clearImageCache deletes only cached images and preserves user prefs, auth, and settings', () => {
  resetMemoryImageCacheForTests();
  const storage = createMemoryStorage();
  storage.setItem('pulsechat_media_prefs_v1', '{"favorites":["abc"]}');
  storage.setItem('firebase:authUser:test', '{"uid":"user-123"}');
  updateCacheSettings({ maxSizeMb: 5, autoCleanup: true }, storage);

  storeGeneratedImageLocally('data:image/png;base64,' + 'C'.repeat(100), storage);
  storeGeneratedImageLocally('data:image/png;base64,' + 'D'.repeat(100), storage);

  const result = clearImageCache(storage);
  assert.equal(result.clearedCount, 2);
  assert.ok(result.freedBytes > 0);
  assert.equal(storage.getItem(IMAGE_INDEX_KEY), null);
  assert.equal(storage.getItem('pulsechat_media_prefs_v1'), '{"favorites":["abc"]}');
  assert.equal(storage.getItem('firebase:authUser:test'), '{"uid":"user-123"}');
  assert.ok(storage.getItem(CACHE_SETTINGS_KEY));
});

test('formatBytes renders human-readable sizes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});
