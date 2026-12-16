import type { CortexModelId, CortexQuotaDetails, QuotaKind } from '../types/chat';

export const CORTEX_FREE_MODELS: Array<{
  id: CortexModelId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: '4 Hydrogen',
    description: 'Primary free-tier model · Balanced reasoning & bilingual fluency',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    shortLabel: '3.5 Flash Lite',
    description: 'Fast free-tier model · Separate daily quota pool',
  },
];

export function getAlternativeFreeModel(current: string): CortexModelId {
  return current === 'gemini-3.5-flash-lite' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';
}

export function getFreeModelLabel(modelId: string): string {
  return CORTEX_FREE_MODELS.find((m) => m.id === modelId)?.label ?? modelId;
}

export function formatDhakaDateTime(timestampMs: number): {
  dateDDMMYYYY: string;
  time12h: string;
  fullLabel: string;
} {
  const date = new Date(timestampMs);
  const dateDDMMYYYY = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);

  const time12h = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  return {
    dateDDMMYYYY,
    time12h,
    fullLabel: `${dateDDMMYYYY}, ${time12h} BST (UTC+6)`,
  };
}

export function formatCountdownBreakdown(remainingMs: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  exactLabel: string;
  dailyHeadline: string;
} {
  const clampedMs = Math.max(0, remainingMs);
  const totalSeconds = Math.floor(clampedMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const totalHours = days * 24 + hours;

  return {
    days,
    hours,
    minutes,
    seconds,
    exactLabel: `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`,
    dailyHeadline: `Daily limit reached. Resets in ${pad(totalHours)} hours and ${pad(minutes)} minutes.`,
  };
}

export function parseRetryDelayToMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 1000);
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs > 0 ? Math.round(secs * 1000) : null;
  }

  // Matches protobuf Duration e.g. "42s", "1.5s", "500ms", or compound "1h30m15s"
  const compoundMatch = trimmed.match(
    /^(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+(?:\.\d+)?)m)?\s*(?:(\d+(?:\.\d+)?)s)?\s*(?:(\d+(?:\.\d+)?)ms)?$/i
  );
  if (compoundMatch && (compoundMatch[1] || compoundMatch[2] || compoundMatch[3] || compoundMatch[4])) {
    const h = Number(compoundMatch[1] || 0);
    const m = Number(compoundMatch[2] || 0);
    const s = Number(compoundMatch[3] || 0);
    const ms = Number(compoundMatch[4] || 0);
    const total = Math.round(h * 3_600_000 + m * 60_000 + s * 1000 + ms);
    return total > 0 ? total : null;
  }

  return null;
}

export function parseResetTimestampMs(raw: unknown, nowMs = Date.now()): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Heuristic: epoch seconds vs milliseconds
    const candidate = raw < 1e12 ? raw * 1000 : raw;
    return candidate > nowMs ? candidate : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    const candidate = n < 1e12 ? n * 1000 : n;
    return candidate > nowMs ? Math.round(candidate) : null;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate) && parsedDate > nowMs) {
    return parsedDate;
  }
  return null;
}

function readHeaderValue(headers: unknown, names: string[]): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const lowerNames = names.map((n) => n.toLowerCase());
  const maybeGet = (headers as { get?: (name: string) => string | null }).get;
  if (typeof maybeGet === 'function') {
    for (const name of names) {
      const val = maybeGet.call(headers, name);
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (lowerNames.includes(k.toLowerCase()) && typeof v === 'string' && v.trim()) {
      return v.trim();
    }
  }
  return null;
}

export function extractQuotaMetadataFromError(
  err: unknown,
  opts: { model: string; searchEnabled?: boolean; nowMs?: number }
): CortexQuotaDetails {
  const nowMs = opts.nowMs ?? Date.now();
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const errObj = (err && typeof err === 'object' ? err : {}) as Record<string, unknown>;

  let parsedJson: Record<string, unknown> | null = null;
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart >= 0) {
    try {
      parsedJson = JSON.parse(rawMessage.slice(jsonStart)) as Record<string, unknown>;
    } catch {
      parsedJson = null;
    }
  }

  const innerError =
    parsedJson?.error && typeof parsedJson.error === 'object'
      ? (parsedJson.error as Record<string, unknown>)
      : parsedJson;

  const detailsArray = Array.isArray(innerError?.details)
    ? (innerError.details as Array<Record<string, unknown>>)
    : Array.isArray(errObj.details)
      ? (errObj.details as Array<Record<string, unknown>>)
      : [];

  let resetAtMs: number | null = null;
  let retryAfterSec: number | null = null;
  let resetSource: CortexQuotaDetails['resetSource'] = 'unknown';
  let quotaMetric = '';
  let quotaId = '';
  let hasZeroLimit = /limit:\s*0\b/i.test(rawMessage);

  for (const detail of detailsArray) {
    const typeStr = String(detail['@type'] || '');
    if (typeStr.includes('RetryInfo') && detail.retryDelay !== undefined) {
      const delayMs = parseRetryDelayToMs(detail.retryDelay);
      if (delayMs !== null) {
        retryAfterSec = Math.max(1, Math.ceil(delayMs / 1000));
        resetAtMs = nowMs + delayMs;
        resetSource = 'api_retry_info';
      }
    }
    if (typeStr.includes('QuotaFailure') && Array.isArray(detail.violations)) {
      for (const v of detail.violations as Array<Record<string, unknown>>) {
        if (typeof v.quotaMetric === 'string' && !quotaMetric) quotaMetric = v.quotaMetric;
        if (typeof v.quotaId === 'string' && !quotaId) quotaId = v.quotaId;
        if (v.quotaValue === '0' || v.quotaValue === 0) {
          hasZeroLimit = true;
        }
      }
    }
    if (detail.metadata && typeof detail.metadata === 'object') {
      const meta = detail.metadata as Record<string, unknown>;
      const ts =
        parseResetTimestampMs(meta.quota_reset_time, nowMs) ??
        parseResetTimestampMs(meta.resetTime, nowMs) ??
        parseResetTimestampMs(meta.reset_at, nowMs);
      if (ts !== null) {
        resetAtMs = ts;
        retryAfterSec = Math.max(1, Math.ceil((ts - nowMs) / 1000));
        resetSource = 'api_timestamp';
      }
    }
  }

  // Inspect HTTP headers if exposed on SDK error
  const headers =
    errObj.headers ??
    ((errObj.response as Record<string, unknown> | undefined)?.headers ?? undefined);
  const resetHeader = readHeaderValue(headers, [
    'x-ratelimit-reset',
    'x-ratelimit-reset-requests',
    'x-ratelimit-reset-tokens',
  ]);
  const retryAfterHeader = readHeaderValue(headers, ['retry-after']);

  if (resetAtMs === null && resetHeader) {
    const ts = parseResetTimestampMs(resetHeader, nowMs);
    if (ts !== null) {
      resetAtMs = ts;
      retryAfterSec = Math.max(1, Math.ceil((ts - nowMs) / 1000));
      resetSource = 'api_header';
    } else {
      const relMs = parseRetryDelayToMs(resetHeader);
      if (relMs !== null) {
        resetAtMs = nowMs + relMs;
        retryAfterSec = Math.max(1, Math.ceil(relMs / 1000));
        resetSource = 'api_header';
      }
    }
  }

  if (resetAtMs === null && retryAfterHeader) {
    const relMs = parseRetryDelayToMs(retryAfterHeader);
    if (relMs !== null) {
      resetAtMs = nowMs + relMs;
      retryAfterSec = Math.max(1, Math.ceil(relMs / 1000));
      resetSource = 'api_header';
    } else {
      const ts = parseResetTimestampMs(retryAfterHeader, nowMs);
      if (ts !== null) {
        resetAtMs = ts;
        retryAfterSec = Math.max(1, Math.ceil((ts - nowMs) / 1000));
        resetSource = 'api_header';
      }
    }
  }

  // Text fallback only for explicit API retry durations (e.g. "Please retry in 38.4s.")
  if (resetAtMs === null) {
    const textRetryMatch = rawMessage.match(/please\s+retry\s+in\s+([0-9hms.\s]+)/i);
    if (textRetryMatch?.[1]) {
      const relMs = parseRetryDelayToMs(textRetryMatch[1].replace(/\s+/g, ''));
      if (relMs !== null) {
        resetAtMs = nowMs + relMs;
        retryAfterSec = Math.max(1, Math.ceil(relMs / 1000));
        resetSource = 'api_retry_info';
      }
    }
  }

  const metricMatch = rawMessage.match(/Quota exceeded for metric:\s*([^\s,\n]+)/i);
  if (!quotaMetric && metricMatch?.[1]) {
    quotaMetric = metricMatch[1];
  }

  const combinedText = `${rawMessage} ${quotaMetric} ${quotaId}`.toLowerCase();
  const isDailyLimit =
    /perday|per_day|daily|rpd|tpd|requestsperday|tokensperday/i.test(combinedText) ||
    (retryAfterSec !== null && retryAfterSec >= 3600);

  let kind: QuotaKind = 'rate_limit';
  if (hasZeroLimit) {
    kind = 'plan_unavailable';
  } else if (opts.searchEnabled && /grounding|search|resource_exhausted|429/i.test(combinedText)) {
    kind = isDailyLimit ? 'daily' : 'search_quota';
  } else if (isDailyLimit) {
    kind = 'daily';
  }

  return {
    kind,
    model: opts.model,
    resetAtMs,
    retryAfterSec,
    resetSource,
    ...(quotaMetric ? { quotaMetric } : {}),
    isDailyLimit,
    alternativeModel: getAlternativeFreeModel(opts.model),
  };
}
