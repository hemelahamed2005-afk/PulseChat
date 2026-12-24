import React, { useCallback, useEffect, useState } from 'react';
import { HardDrive, Trash2 } from 'lucide-react';
import {
  CACHE_LIMIT_PRESETS_MB,
  clearImageCache,
  formatBytes,
  getCacheSettings,
  getLocalCacheStats,
  pruneImageCache,
  updateCacheSettings,
  type CacheSettings,
  type LocalCacheStats,
} from '../../utils/imageCache';
import type { NativeStorageStats } from '../../utils/apiConfig';

interface StorageSettingsSectionProps {
  variant: 'web' | 'android' | 'ios';
}

export const StorageSettingsSection: React.FC<StorageSettingsSectionProps> = ({ variant }) => {
  const [localStats, setLocalStats] = useState<LocalCacheStats>(() => getLocalCacheStats());
  const [settings, setSettings] = useState<CacheSettings>(() => getCacheSettings());
  const [nativeStats, setNativeStats] = useState<NativeStorageStats | null>(null);
  const [clearing, setClearing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLocalStats(getLocalCacheStats());
    setSettings(getCacheSettings());
    try {
      if (typeof window === 'undefined') return;
      if (window.__PULSECHAT_STORAGE__?.getStats) {
        setNativeStats(await window.__PULSECHAT_STORAGE__.getStats());
      } else if (window.Capacitor?.Plugins?.PulseChatStorage?.getStorageStats) {
        setNativeStats(await window.Capacitor.Plugins.PulseChatStorage.getStorageStats());
      }
    } catch {
      // Native stats are optional; local image cache stats remain available.
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleLimitChange = (maxSizeMb: number) => {
    const next = updateCacheSettings({ maxSizeMb });
    setSettings(next);
    setLocalStats(getLocalCacheStats());
    setStatusMessage(`Image cache limit updated to ${next.maxSizeMb} MB.`);
  };

  const handleAutoCleanupToggle = () => {
    const next = updateCacheSettings({ autoCleanup: !settings.autoCleanup });
    setSettings(next);
    if (next.autoCleanup) {
      pruneImageCache(next.maxSizeMb * 1024 * 1024);
    }
    setLocalStats(getLocalCacheStats());
  };

  const handleClearCache = async () => {
    setClearing(true);
    setStatusMessage(null);
    let totalFreed = 0;
    try {
      const localResult = clearImageCache();
      totalFreed += localResult.freedBytes;

      if (typeof window !== 'undefined') {
        if (window.__PULSECHAT_STORAGE__?.clearCache) {
          const nativeRes = await window.__PULSECHAT_STORAGE__.clearCache();
          totalFreed += nativeRes?.freedBytes ?? 0;
        } else if (window.Capacitor?.Plugins?.PulseChatStorage?.clearCache) {
          const nativeRes = await window.Capacitor.Plugins.PulseChatStorage.clearCache();
          totalFreed += nativeRes?.freedBytes ?? 0;
        } else if ('caches' in window && window.caches) {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((key) => window.caches.delete(key)));
        }
      }

      await loadStats();
      setStatusMessage(
        totalFreed > 0
          ? `Cache cleared. Freed ${formatBytes(totalFreed)}.`
          : 'Cache is already clean.'
      );
    } catch {
      setStatusMessage('Some cached files could not be cleared. Try again shortly.');
    } finally {
      setClearing(false);
    }
  };

  const accentClass =
    variant === 'ios' ? 'text-[#007aff]' : 'text-[#008069] dark:text-[#00a884]';
  const totalCacheBytes = localStats.imageCacheBytes + (nativeStats?.cacheBytes ?? 0);

  return (
    <div className="p-4 space-y-3" data-testid="storage-settings-section">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[14.5px] font-medium">
          <HardDrive size={18} className={accentClass} />
          <span>Storage &amp; Cache</span>
        </div>
        <span className="text-[12px] font-medium text-[#667781] dark:text-[#8696a0]">
          {formatBytes(totalCacheBytes)} cached
        </span>
      </div>

      {/* Live breakdown */}
      <div className="rounded-lg bg-[#f7f8fa] dark:bg-[#202c33] px-3 py-2.5 text-[12.5px] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#667781] dark:text-[#8696a0]">
            Cached AI Images ({localStats.imageCount})
          </span>
          <span className="font-medium">{formatBytes(localStats.imageCacheBytes)}</span>
        </div>

        {nativeStats && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#667781] dark:text-[#8696a0]">
              {nativeStats.platform === 'electron' ? 'Desktop Web Cache' : 'App Media Cache'}
            </span>
            <span className="font-medium">
              {formatBytes(nativeStats.cacheBytes)} / {formatBytes(nativeStats.cacheLimitBytes)}
            </span>
          </div>
        )}

        {nativeStats?.platform === 'android' && typeof nativeStats.filesBytes === 'number' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#667781] dark:text-[#8696a0]">Protected App Files</span>
            <span className="font-medium">{formatBytes(nativeStats.filesBytes)}</span>
          </div>
        )}

        {nativeStats?.platform === 'electron' && typeof nativeStats.logBytes === 'number' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#667781] dark:text-[#8696a0]">Diagnostic Logs</span>
            <span className="font-medium">{formatBytes(nativeStats.logBytes)}</span>
          </div>
        )}
      </div>

      {/* Cache limit selector */}
      <div className="space-y-1.5">
        <label
          htmlFor="pulsechat-cache-limit"
          className="block text-[12.5px] text-[#667781] dark:text-[#8696a0]"
        >
          Image cache limit
        </label>
        <select
          id="pulsechat-cache-limit"
          value={settings.maxSizeMb}
          onChange={(e) => handleLimitChange(Number(e.target.value))}
          className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] px-2.5 py-2 text-[13px] outline-none"
        >
          {CACHE_LIMIT_PRESETS_MB.map((mb) => (
            <option key={mb} value={mb}>
              {mb} MB maximum
            </option>
          ))}
        </select>
      </div>

      {/* Auto cleanup toggle */}
      <label className="flex items-center justify-between gap-3 text-[13px] cursor-pointer">
        <span>Automatic cache cleanup</span>
        <input
          type="checkbox"
          checked={settings.autoCleanup}
          onChange={handleAutoCleanupToggle}
          className="h-4 w-4 accent-[#00a884] cursor-pointer"
        />
      </label>

      {/* Clear cache button */}
      <button
        type="button"
        disabled={clearing}
        onClick={() => void handleClearCache()}
        className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] hover:bg-[#f0f2f5] dark:hover:bg-[#2a3942] px-3 py-2 text-[13px] font-medium cursor-pointer disabled:opacity-60"
      >
        <Trash2 size={15} className="text-amber-600 dark:text-amber-400" />
        <span>{clearing ? 'Clearing cache...' : 'Clear Cache'}</span>
      </button>

      {statusMessage && (
        <p className="text-[12px] text-[#008069] dark:text-[#00a884]">{statusMessage}</p>
      )}

      <p className="text-[11.5px] leading-relaxed text-[#667781] dark:text-[#8696a0]">
        Clearing cache removes only temporary images and web cache. Your messages, account,
        settings, and saved bookmarks are never deleted.
      </p>
    </div>
  );
};
