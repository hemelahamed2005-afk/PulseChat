const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'pulsechat';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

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
  } catch {
    return {};
  }
}

function getRuntimeConfig() {
  const fileConfig = loadJsonSafe(path.join(__dirname, 'runtime-config.json'));
  const serverUrl = normalizeOriginUrl(process.env.PULSECHAT_SERVER_URL || fileConfig.serverUrl);
  const apiBaseUrl = normalizeOriginUrl(
    process.env.PULSECHAT_API_BASE_URL || fileConfig.apiBaseUrl || serverUrl
  );
  return { serverUrl, apiBaseUrl };
}

function getFirebaseAuthOrigins() {
  const firebaseConfig = loadJsonSafe(path.join(__dirname, '..', 'firebase-applet-config.json'));
  const origins = new Set(['https://accounts.google.com', 'https://oauth2.googleapis.com']);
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

      if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
        // SPA fallback for client routes without file extensions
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
      const data = fs.readFileSync(resolvedPath);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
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

let mainWindow = null;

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
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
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

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (isAllowedAuthPopupUrl(targetUrl, authOrigins, serverUrl)) return;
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

  win.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    // Ignore benign cancellations (-3)
    if (!isMainFrame || errorCode === -3) return;
    if (serverUrl && validatedURL && validatedURL.startsWith(serverUrl)) {
      const offlineFile = path.join(__dirname, 'offline.html');
      const query = new URLSearchParams({
        serverUrl,
        localUrl: `${APP_ORIGIN}/index.html`,
      });
      void win.loadFile(offlineFile, { search: query.toString() });
    }
  });

  const targetUrl = serverUrl || `${APP_ORIGIN}/index.html`;
  void win.loadURL(targetUrl);

  win.on('closed', () => {
    mainWindow = null;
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

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.pulsechat.desktop');
    registerBundledAppProtocol();
    buildMinimalMenu();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
