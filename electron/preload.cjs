const { contextBridge, ipcRenderer } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function readApiBaseUrl() {
  const envUrl = typeof process.env.PULSECHAT_API_BASE_URL === 'string'
    ? process.env.PULSECHAT_API_BASE_URL.trim()
    : '';
  if (/^https?:\/\//i.test(envUrl)) return envUrl;
  try {
    const configPath = path.join(__dirname, 'runtime-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const candidate = typeof parsed.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()
        ? parsed.apiBaseUrl.trim()
        : typeof parsed.serverUrl === 'string'
          ? parsed.serverUrl.trim()
          : '';
      if (/^https?:\/\//i.test(candidate)) return candidate;
    }
  } catch {
    // ignore malformed optional config
  }
  return '';
}

contextBridge.exposeInMainWorld('__PULSECHAT_CONFIG__', {
  platform: 'electron',
  apiBaseUrl: readApiBaseUrl(),
});

contextBridge.exposeInMainWorld('__PULSECHAT_STORAGE__', {
  getStats: () => ipcRenderer.invoke('pulsechat:get-cache-stats'),
  clearCache: () => ipcRenderer.invoke('pulsechat:clear-cache'),
});
