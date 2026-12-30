import fs from 'node:fs';
import path from 'node:path';

function normalizeOrigin(raw) {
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

// Keep desktop builds on the Firebase-authorized HTTPS origin even when the optional
// repository variable is missing from a workflow run.
const DEFAULT_SERVER_URL = 'https://pulsechat-xu9f.onrender.com';
const serverUrl = normalizeOrigin(process.env.PULSECHAT_SERVER_URL) || DEFAULT_SERVER_URL;
const apiBaseUrl = normalizeOrigin(process.env.VITE_API_BASE_URL) || serverUrl;

const targetPath = path.resolve(process.cwd(), 'electron', 'runtime-config.json');
fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.writeFileSync(
  targetPath,
  `${JSON.stringify({ serverUrl, apiBaseUrl }, null, 2)}\n`,
  'utf8'
);

console.log(
  `Prepared electron/runtime-config.json (serverUrl=${serverUrl || '<bundled>'}, apiBaseUrl=${apiBaseUrl || '<relative>'})`
);
