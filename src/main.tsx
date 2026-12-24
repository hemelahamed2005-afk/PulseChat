import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import './index.css';

function describeRejectionReason(reason: unknown): string {
  if (reason === undefined || reason === null || reason === '') return '';
  if (reason instanceof Error) {
    const code = (reason as { code?: unknown }).code;
    const prefix = typeof code === 'string' && code ? `[${code}] ` : '';
    const detail = reason.message || reason.name;
    return `${prefix}${detail}`.trim();
  }
  if (typeof reason === 'string') return reason.trim();
  if (typeof reason === 'object') {
    const record = reason as { code?: unknown; message?: unknown; name?: unknown };
    const code = typeof record.code === 'string' && record.code ? `[${record.code}] ` : '';
    const msg =
      typeof record.message === 'string' && record.message.trim()
        ? record.message.trim()
        : typeof record.name === 'string' && record.name.trim()
          ? record.name.trim()
          : '';
    if (code || msg) return `${code}${msg}`.trim();
    try {
      const serialized = JSON.stringify(reason);
      return serialized === '{}' ? '' : serialized.slice(0, 300);
    } catch {
      return '';
    }
  }
  return String(reason).trim();
}

window.addEventListener('error', (event) => {
  const detail = event.error?.message || event.message;
  if (!detail) return;
  console.error('PulseChat runtime error:', detail);
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const msg = describeRejectionReason(reason);
  // Ignore empty rejections and benign aborted requests caused by navigation/cancellation.
  if (
    !msg ||
    (typeof reason === 'object' && reason !== null && (reason as { name?: unknown }).name === 'AbortError') ||
    /\babort(ed)?\b/i.test(msg)
  ) {
    event.preventDefault();
    return;
  }
  console.error('PulseChat unhandled promise rejection:', msg);
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
