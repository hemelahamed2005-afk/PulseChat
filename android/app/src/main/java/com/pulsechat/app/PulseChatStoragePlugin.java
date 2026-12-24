package com.pulsechat.app;

import android.app.Activity;
import android.content.Context;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * First-party storage utility plugin for Android.
 * Strictly scoped to disposable cache directories (cacheDir / externalCacheDir) and WebView HTTP cache.
 * NEVER touches filesDir, databases/, or shared_prefs/ (preserves messages, auth, and user settings).
 */
@CapacitorPlugin(name = "PulseChatStorage")
public class PulseChatStoragePlugin extends Plugin {
    private static final ExecutorService IO_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final long AUTO_TRIM_THRESHOLD_BYTES = 30L * 1024L * 1024L; // 30 MB

    static long directorySizeBytes(File dir) {
        if (dir == null || !dir.exists()) return 0L;
        long total = 0L;
        File[] children = dir.listFiles();
        if (children == null) return 0L;
        for (File child : children) {
            if (child.isDirectory()) {
                total += directorySizeBytes(child);
            } else {
                total += Math.max(0L, child.length());
            }
        }
        return total;
    }

    static long clearDirectoryContents(File dir) {
        if (dir == null || !dir.exists()) return 0L;
        long freed = 0L;
        File[] children = dir.listFiles();
        if (children == null) return 0L;
        for (File child : children) {
            freed += deleteRecursively(child);
        }
        return freed;
    }

    private static long deleteRecursively(File target) {
        if (target == null || !target.exists()) return 0L;
        long freed = 0L;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    freed += deleteRecursively(child);
                }
            }
            target.delete();
        } else {
            long len = Math.max(0L, target.length());
            if (target.delete()) {
                freed += len;
            }
        }
        return freed;
    }

    static void trimCacheInBackgroundIfNeeded(Context context) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        IO_EXECUTOR.execute(() -> {
            try {
                File internalCache = appCtx.getCacheDir();
                long size = directorySizeBytes(internalCache);
                if (size > AUTO_TRIM_THRESHOLD_BYTES) {
                    clearDirectoryContents(internalCache);
                }
            } catch (Exception ignored) {
                // Background trim must never crash startup.
            }
        });
    }

    @PluginMethod
    public void getStorageStats(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        IO_EXECUTOR.execute(() -> {
            try {
                long cacheBytes = directorySizeBytes(appCtx.getCacheDir());
                File extCache = appCtx.getExternalCacheDir();
                if (extCache != null) {
                    cacheBytes += directorySizeBytes(extCache);
                }
                long filesBytes = directorySizeBytes(appCtx.getFilesDir());

                JSObject result = new JSObject();
                result.put("platform", "android");
                result.put("cacheBytes", cacheBytes);
                result.put("filesBytes", filesBytes);
                result.put("cacheLimitBytes", AUTO_TRIM_THRESHOLD_BYTES);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Failed to read storage usage", e);
            }
        });
    }

    @PluginMethod
    public void clearCache(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        IO_EXECUTOR.execute(() -> {
            try {
                long freedBytes = clearDirectoryContents(appCtx.getCacheDir());
                File extCache = appCtx.getExternalCacheDir();
                if (extCache != null) {
                    freedBytes += clearDirectoryContents(extCache);
                }
                final long totalFreed = freedBytes;

                final Activity activity = getActivity();
                if (activity == null || activity.isFinishing()) {
                    JSObject result = new JSObject();
                    result.put("freedBytes", totalFreed);
                    result.put("remainingCacheBytes", directorySizeBytes(appCtx.getCacheDir()));
                    call.resolve(result);
                    return;
                }

                activity.runOnUiThread(() -> {
                    try {
                        if (getBridge() != null) {
                            WebView webView = getBridge().getWebView();
                            if (webView != null) {
                                webView.clearCache(true);
                            }
                        }
                    } catch (Exception ignored) {
                        // Ignore WebView cleanup errors on teardown.
                    }
                    JSObject result = new JSObject();
                    result.put("freedBytes", totalFreed);
                    result.put("remainingCacheBytes", directorySizeBytes(appCtx.getCacheDir()));
                    call.resolve(result);
                });
            } catch (Exception e) {
                call.reject("Failed to clear cache", e);
            }
        });
    }
}
