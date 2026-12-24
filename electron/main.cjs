const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'pulsechat';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const REMOTE_LOAD_TIMEOUT_MS = 20_000;
const LOCAL_REVEAL_FALLBACK_MS = 5_000;
const MAX_LOG_BYTES = 512 * 1024;
const MAX_PREV_LOG_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const CHROMIUM_DISK_CACHE_BYTES = 50 * 1024 * 1024; // 50 MB
const CHROMIUM_MEDIA_CACHE_BYTES = 25 * 1024 * 1024; // 25 MB
const CRASH_RECOVERY_WINDOW_MS = 60_000;
const MAX_AUTO_RELOADS = 2;

// Cap Chromium HTTP & media caches before app ready to avoid unbounded disk growth.
app.commandLine.appendSwitch('disk-cache-size', String(CHROMIUM_DISK_CACHE_BYTES));
app.commandLine.appendSwitch('media-cache-size', String(CHROMIUM_MEDIA_CACHE_BYTES));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let cachedRuntimeConfig = null;
let cachedAuthOrigins = null;
let mainWindow = null;
let splashWindow = null;
let isQuitting = false;
let loadTimeoutHandle = null;
let revealFallbackHandle = null;
let recentReloadTimestamps = [];
let logFilePath = null;

function initLogger() {
  try {
    const logDir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    logFilePath = path.join(logDir, 'pulsechat.log');
    // Safely remove stale rotated log files older than 7 days.
    const prevLog = `${logFilePath}.prev`;
    if (fs.existsSync(prevLog)) {
      const stat = fs.statSync(prevLog);
      if (Date.now() - stat.mtimeMs > MAX_PREV_LOG_AGE_MS) {
        fs.unlinkSync(prevLog);
      }
    }
  } catch {
    logFilePath = null;
  }
}

function writeLog(level, message, details) {
  const timestamp = new Date().toISOString();
  const safeDetail =
    details instanceof Error
      ? `${details.name}: ${details.message}`
      : typeof details === 'string'
        ? details.slice(0, 400)
        : '';
  const line = `[${timestamp}] [${level}] ${message}${safeDetail ? ` | ${safeDetail}` : ''}\n`;
  try {
    if (level === 'ERROR') {
      console.error(line.trim());
    } else {
      console.log(line.trim());
    }
    if (!logFilePath) return;
    if (fs.existsSync(logFilePath)) {
      const stat = fs.statSync(logFilePath);
      if (stat.size > MAX_LOG_BYTES) {
        fs.renameSync(logFilePath, `${logFilePath}.prev`);
      }
    }
    fs.appendFile(logFilePath, line, 'utf8', () => {});
  } catch {
    // Logging must never crash the desktop app.
  }
}

process.on('uncaughtException', (err) => {
  writeLog('ERROR', 'Uncaught main-process exception', err);
});

process.on('unhandledRejection', (reason) => {
  writeLog('ERROR', 'Unhandled main-process promise rejection', reason instanceof Error ? reason : String(reason));
});

function normalizeOriginUrl(raw) {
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

function loadJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) || {};
  } catch (err) {
    writeLog('WARN', `Failed to parse JSON config ${path.basename(filePath)}`, err);
    return {};
  }
}

function getRuntimeConfig() {
  if (cachedRuntimeConfig) return cachedRuntimeConfig;
  const fileConfig = loadJsonSafe(path.join(__dirname, 'runtime-config.json'));
  const serverUrl = normalizeOriginUrl(process.env.PULSECHAT_SERVER_URL || fileConfig.serverUrl);
  const apiBaseUrl = normalizeOriginUrl(
    process.env.PULSECHAT_API_BASE_URL || fileConfig.apiBaseUrl || serverUrl
  );
  cachedRuntimeConfig = { serverUrl, apiBaseUrl };
  return cachedRuntimeConfig;
}

function getFirebaseAuthOrigins() {
  if (cachedAuthOrigins) return cachedAuthOrigins;
  const firebaseConfig = loadJsonSafe(path.join(__dirname, '..', 'firebase-applet-config.json'));
  const origins = new Set([
    'https://accounts.google.com',
    'https://oauth2.googleapis.com',
    'https://apis.google.com',
    'https://consent.google.com',
    'https://accounts.youtube.com',
  ]);
  if (typeof firebaseConfig.authDomain === 'string' && firebaseConfig.authDomain.trim()) {
    const normalized = normalizeOriginUrl(`https://${firebaseConfig.authDomain.trim()}`);
    if (normalized) origins.add(normalized);
  }
  if (typeof firebaseConfig.projectId === 'string' && firebaseConfig.projectId.trim()) {
    const normalized = normalizeOriginUrl(
      `https://${firebaseConfig.projectId.trim()}.firebaseapp.com`
    );
    if (normalized) origins.add(normalized);
  }
  cachedAuthOrigins = origins;
  return origins;
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedAuthPopupUrl(rawUrl, authOrigins, appServerOrigin) {
  if (rawUrl === 'about:blank' || rawUrl === '') return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (authOrigins.has(parsed.origin)) return true;
    if (appServerOrigin && parsed.origin === appServerOrigin) return true;
    return false;
  } catch {
    return false;
  }
}

function clearStartupTimers() {
  if (loadTimeoutHandle) {
    clearTimeout(loadTimeoutHandle);
    loadTimeoutHandle = null;
  }
  if (revealFallbackHandle) {
    clearTimeout(revealFallbackHandle);
    revealFallbackHandle = null;
  }
}

function setSplashStatus(message) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  const escaped = JSON.stringify(String(message || 'Loading...'));
  splashWindow.webContents
    .executeJavaScript(`window.__setSplashStatus && window.__setSplashStatus(${escaped});`, true)
    .catch(() => {});
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.destroy();
  }
  splashWindow = null;
}

function revealMainWindow() {
  clearStartupTimers();
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
  closeSplashWindow();
}

function createSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) return splashWindow;
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  splashWindow = new BrowserWindow({
    width: 360,
    height: 290,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    show: false,
    skipTaskbar: false,
    alwaysOnTop: false,
    backgroundColor: '#00000000',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  splashWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.show();
    }
  });

  splashWindow.on('closed', () => {
    splashWindow = null;
  });

  void splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  return splashWindow;
}

function registerBundledAppProtocol() {
  const distDir = path.resolve(__dirname, '..', 'dist');
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url);
      if (reqUrl.host !== APP_HOST) {
        return new Response('Forbidden', { status: 403 });
      }
      let decodedPath = decodeURIComponent(reqUrl.pathname || '/');
      if (decodedPath === '/' || decodedPath === '') {
        decodedPath = '/index.html';
      }
      const relativeTarget = decodedPath.replace(/^\/+/, '');
      let resolvedPath = path.resolve(distDir, relativeTarget);
      if (!resolvedPath.startsWith(distDir + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }

      if (!fs.existsSync(resolvedPath)) {
        if (!path.extname(relativeTarget)) {
          resolvedPath = path.join(distDir, 'index.html');
        } else {
          return new Response('Not Found', { status: 404 });
        }
      } else if ((await fs.promises.stat(resolvedPath)).isDirectory()) {
        if (!path.extname(relativeTarget)) {
          resolvedPath = path.join(distDir, 'index.html');
        } else {
          return new Response('Not Found', { status: 404 });
        }
      }

      if (!resolvedPath.startsWith(distDir + path.sep) || !fs.existsSync(resolvedPath)) {
        return new Response('Not Found', { status: 404 });
      }

      const ext = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const data = await fs.promises.readFile(resolvedPath);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (err) {
      writeLog('ERROR', 'Bundled protocol handler failed', err);
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}

function configurePermissions(trustedOrigins) {
  const defaultSession = session.defaultSession;
  const allowedPermissions = new Set(['media', 'audioCapture', 'notifications', 'clipboard-sanitized-write']);

  const isTrustedOrigin = (requestingOrigin) => {
    if (!requestingOrigin) return false;
    try {
      const parsed = new URL(requestingOrigin);
      return trustedOrigins.has(parsed.origin);
    } catch {
      return false;
    }
  };

  defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return allowedPermissions.has(permission) && isTrustedOrigin(requestingOrigin);
  });

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details?.requestingUrl || webContents?.getURL() || '';
    callback(allowedPermissions.has(permission) && isTrustedOrigin(origin));
  });
}

function loadOfflineFallback(win, serverUrl, reason) {
  if (!win || win.isDestroyed()) return;
  writeLog('WARN', 'Loading offline fallback screen', reason || 'network unavailable');
  const offlineFile = path.join(__dirname, 'offline.html');
  const query = new URLSearchParams({
    serverUrl: serverUrl || '',
    localUrl: `${APP_ORIGIN}/index.html`,
    reason: reason || '',
  });
  void win.loadFile(offlineFile, { search: query.toString() }).finally(() => {
    revealMainWindow();
  });
}

function createMainWindow() {
  const { serverUrl } = getRuntimeConfig();
  const authOrigins = getFirebaseAuthOrigins();
  const trustedOrigins = new Set([APP_ORIGIN]);
  if (serverUrl) {
    trustedOrigins.add(serverUrl);
  }
  configurePermissions(trustedOrigins);

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    show: false,
    title: 'PulseChat',
    backgroundColor: '#0b141a',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true,
      backgroundThrottling: true,
    },
  });

  let didFinishInitialLoad = false;

  win.once('ready-to-show', () => {
    didFinishInitialLoad = true;
    writeLog('INFO', 'Main window ready-to-show');
    revealMainWindow();
  });

  // Never leave the app stuck behind an invisible window or splash screen.
  if (serverUrl) {
    setSplashStatus('Connecting to PulseChat...');
    loadTimeoutHandle = setTimeout(() => {
      if (!didFinishInitialLoad && mainWindow && !mainWindow.isDestroyed()) {
        loadOfflineFallback(win, serverUrl, 'Connection timed out. Server may be waking up.');
      }
    }, REMOTE_LOAD_TIMEOUT_MS);
  } else {
    setSplashStatus('Loading PulseChat...');
    revealFallbackHandle = setTimeout(() => {
      if (!didFinishInitialLoad && mainWindow && !mainWindow.isDestroyed()) {
        writeLog('WARN', 'Reveal fallback triggered for bundled app');
        revealMainWindow();
      }
    }, LOCAL_REVEAL_FALLBACK_MS);
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Firebase Auth signInWithPopup opens about:blank synchronously before navigating to authDomain.
    if (isAllowedAuthPopupUrl(url, authOrigins, serverUrl)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (childWin) => {
    childWin.webContents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });
    childWin.webContents.on('will-navigate', (event, targetUrl) => {
      if (isAllowedAuthPopupUrl(targetUrl, authOrigins, serverUrl)) return;
      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    });
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl !== 'about:blank' && isAllowedAuthPopupUrl(targetUrl, authOrigins, serverUrl)) return;
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === APP_ORIGIN || parsed.protocol === 'file:') {
        return;
      }
    } catch {
      // fall through to block
    }
    event.preventDefault();
    if (isSafeExternalUrl(targetUrl)) {
      void shell.openExternal(targetUrl);
    }
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    // Ignore benign cancellations (-3)
    if (!isMainFrame || errorCode === -3) return;
    writeLog('WARN', `Main frame load failed (${errorCode}): ${errorDescription}`, validatedURL);
    if (serverUrl && validatedURL && validatedURL.startsWith(serverUrl)) {
      loadOfflineFallback(win, serverUrl, errorDescription || `Error ${errorCode}`);
    } else if (!didFinishInitialLoad) {
      revealMainWindow();
    }
  });

  win.on('unresponsive', () => {
    writeLog('WARN', 'Main window renderer became unresponsive');
    if (isQuitting || win.isDestroyed()) return;
    void dialog
      .showMessageBox(win, {
        type: 'warning',
        title: 'PulseChat is not responding',
        message: 'PulseChat is taking longer than expected to respond.',
        detail: 'You can wait a moment or reload the window safely.',
        buttons: ['Wait', 'Reload PulseChat'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        if (response === 1 && !win.isDestroyed()) {
          win.webContents.reloadIgnoringCache();
        }
      })
      .catch(() => {});
  });

  win.on('responsive', () => {
    writeLog('INFO', 'Main window renderer recovered');
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    writeLog('ERROR', `Renderer process gone: ${details.reason}`, `exitCode=${details.exitCode}`);
    if (isQuitting || win.isDestroyed()) return;

    const now = Date.now();
    recentReloadTimestamps = recentReloadTimestamps.filter((ts) => now - ts < CRASH_RECOVERY_WINDOW_MS);
    if (details.reason !== 'clean-exit' && recentReloadTimestamps.length < MAX_AUTO_RELOADS) {
      recentReloadTimestamps.push(now);
      void win.loadURL(`${APP_ORIGIN}/index.html`);
      return;
    }

    loadOfflineFallback(win, serverUrl, 'The app recovered from an unexpected display error.');
  });

  win.on('close', () => {
    clearStartupTimers();
  });

  win.on('closed', () => {
    clearStartupTimers();
    mainWindow = null;
  });

  const targetUrl = serverUrl || `${APP_ORIGIN}/index.html`;
  writeLog('INFO', 'Starting main window load', serverUrl ? 'hosted' : 'bundled');
  void win.loadURL(targetUrl).catch((err) => {
    writeLog('ERROR', 'Initial loadURL rejected', err);
    if (serverUrl) {
      loadOfflineFallback(win, serverUrl, err instanceof Error ? err.message : 'Load failed');
    } else {
      revealMainWindow();
    }
  });

  mainWindow = win;
}

function buildMinimalMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerStorageIpcHandlers() {
  const isAuthorizedSender = (event) => {
    const { serverUrl } = getRuntimeConfig();
    const senderUrl = event?.senderFrame?.url || event?.sender?.getURL() || '';
    if (!senderUrl) return false;
    try {
      const parsed = new URL(senderUrl);
      if (parsed.origin === APP_ORIGIN) return true;
      if (serverUrl && parsed.origin === serverUrl) return true;
      return false;
    } catch {
      return false;
    }
  };

  ipcMain.handle('pulsechat:get-cache-stats', async (event) => {
    if (!isAuthorizedSender(event)) {
      throw new Error('Unauthorized IPC sender');
    }
    const cacheBytes = await session.defaultSession.getCacheSize().catch(() => 0);
    let logBytes = 0;
    try {
      const logDir = path.join(app.getPath('userData'), 'logs');
      if (fs.existsSync(logDir)) {
        for (const name of await fs.promises.readdir(logDir)) {
          const stat = await fs.promises.stat(path.join(logDir, name));
          if (stat.isFile()) logBytes += stat.size;
        }
      }
    } catch {
      logBytes = 0;
    }
    return {
      platform: 'electron',
      cacheBytes,
      logBytes,
      cacheLimitBytes: CHROMIUM_DISK_CACHE_BYTES + CHROMIUM_MEDIA_CACHE_BYTES,
    };
  });

  ipcMain.handle('pulsechat:clear-cache', async (event) => {
    if (!isAuthorizedSender(event)) {
      throw new Error('Unauthorized IPC sender');
    }
    const beforeBytes = await session.defaultSession.getCacheSize().catch(() => 0);
    // Clear ONLY disposable HTTP/cachestorage/shader caches.
    // NEVER clear cookies, localstorage, or indexdb (preserves Firebase Auth & user data).
    await session.defaultSession.clearCache();
    await session.defaultSession.clearStorageData({
      storages: ['cachestorage', 'shadercache'],
    });
    try {
      const prevLog = logFilePath ? `${logFilePath}.prev` : '';
      if (prevLog && fs.existsSync(prevLog)) {
        await fs.promises.unlink(prevLog);
      }
    } catch {
      // Ignore stale log cleanup failures.
    }
    const afterBytes = await session.defaultSession.getCacheSize().catch(() => 0);
    writeLog('INFO', `Cleared desktop cache (${Math.max(0, beforeBytes - afterBytes)} bytes)`);
    return {
      freedBytes: Math.max(0, beforeBytes - afterBytes),
      remainingCacheBytes: afterBytes,
    };
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    clearStartupTimers();
    closeSplashWindow();
  });

  app.whenReady().then(() => {
    initLogger();
    writeLog('INFO', `PulseChat starting (v${app.getVersion()})`);
    app.setAppUserModelId('com.pulsechat.desktop');
    registerBundledAppProtocol();
    registerStorageIpcHandlers();
    buildMinimalMenu();
    createSplashWindow();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createSplashWindow();
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    clearStartupTimers();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
