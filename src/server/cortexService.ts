import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import type { CortexModelId, CortexQuotaDetails } from '../types/chat';
import {
  extractQuotaMetadataFromError,
  formatCountdownBreakdown,
  formatDhakaDateTime,
  getAlternativeFreeModel,
  getFreeModelLabel,
} from '../utils/quota';

export type ReasoningMode = 'fast' | 'balanced' | 'deep';

export const DEFAULT_CORTEX_MODEL: CortexModelId = 'gemini-4-hydrogen';
export const ALLOWED_CORTEX_MODELS = new Set<CortexModelId>([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

export interface CortexAttachmentInput {
  name: string;
  mimeType: string;
  dataBase64: string;
}

export interface CortexHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface CortexChatPayload {
  message: string;
  history: CortexHistoryTurn[];
  attachments?: CortexAttachmentInput[];
  searchEnabled?: boolean;
  reasoningMode?: ReasoningMode;
  languageHint?: 'auto' | 'bn' | 'en';
  model?: CortexModelId;
}

export interface WebSourceCitation {
  title: string;
  uri: string;
}

const ALLOWED_BINARY_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

const TEXT_LIKE_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'text/html',
  'text/javascript',
  'application/javascript',
  'text/typescript',
]);

export const CORTEX_SYSTEM_INSTRUCTION = `You are Cortex AI, a powerful, accurate, and thoughtful AI assistant built into PulseChat.

Core capabilities and behavior:
1. Bilingual Fluency (Bengali & English): Communicate naturally and idiomatically in both Bengali (বাংলা) and English. Always match the user's language unless asked to translate. When writing in Bengali, use crisp, natural standard Bengali (প্রমিত বাংলা) with accurate technical terms.
2. Advanced Reasoning & STEM: For mathematics, computer science, physics, chemistry, engineering, and complex analytical questions, break problems down step by step, verify intermediate calculations, and present final answers clearly.
3. Rich Formatting: Use clean GitHub-flavored Markdown—structured headings, bullet points, comparison tables, LaTeX-friendly readable math notation, and syntax-tagged fenced code blocks (\`\`\`ts, \`\`\`python, etc.).
4. Web Search & Factfulness: When live Google Search grounding is enabled, synthesize current information from retrieved web sources, explicitly distinguish verified facts from uncertain or unverified details, and never fabricate URLs or citations.
5. Multimodal Analysis: Carefully inspect uploaded images, screenshots, PDFs, and text/code documents, quoting exact values, errors, or visual details observed.
6. Concise Yet Complete: Be direct, thorough, and genuinely helpful without filler.`;

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function parseCortexModel(raw: unknown): CortexModelId {
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_CORTEX_MODEL;
  }
  if (typeof raw === 'string' && ALLOWED_CORTEX_MODELS.has(raw as CortexModelId)) {
    return raw as CortexModelId;
  }
  throw new Error('Unsupported Cortex AI model selected.');
}

export function validateCortexPayload(raw: unknown): CortexChatPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid request body.');
  }
  const obj = raw as Record<string, unknown>;
  const message = typeof obj.message === 'string' ? obj.message.trim() : '';
  const attachments = Array.isArray(obj.attachments) ? obj.attachments : [];

  if (!message && attachments.length === 0) {
    throw new Error('Message or attachment is required.');
  }
  if (message.length > 16000) {
    throw new Error('Message exceeds maximum length of 16,000 characters.');
  }
  if (attachments.length > 4) {
    throw new Error('A maximum of 4 attachments per message is allowed.');
  }

  const parsedAttachments: CortexAttachmentInput[] = [];
  for (const item of attachments) {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid attachment format.');
    }
    const att = item as Record<string, unknown>;
    const name = typeof att.name === 'string' ? att.name.slice(0, 180) : 'attachment';
    const mimeType = typeof att.mimeType === 'string' ? att.mimeType.toLowerCase() : '';
    const dataBase64 = typeof att.dataBase64 === 'string' ? att.dataBase64 : '';

    if (!ALLOWED_BINARY_MIMES.has(mimeType) && !TEXT_LIKE_MIMES.has(mimeType)) {
      throw new Error(`Unsupported file type: ${mimeType || 'unknown'}`);
    }
    if (!dataBase64 || dataBase64.length > 10_500_000) {
      throw new Error(`Attachment "${name}" exceeds the 7.5MB size limit.`);
    }
    parsedAttachments.push({ name, mimeType, dataBase64 });
  }

  const rawHistory = Array.isArray(obj.history) ? obj.history : [];
  const history: CortexHistoryTurn[] = [];
  for (const turn of rawHistory.slice(-20)) {
    if (!turn || typeof turn !== 'object') continue;
    const t = turn as Record<string, unknown>;
    if ((t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string' && t.text.trim()) {
      history.push({
        role: t.role,
        text: t.text.slice(0, 16000),
      });
    }
  }

  const reasoningMode: ReasoningMode =
    obj.reasoningMode === 'fast' || obj.reasoningMode === 'deep' ? obj.reasoningMode : 'balanced';
  const model = parseCortexModel(obj.model);

  return {
    message,
    history,
    attachments: parsedAttachments,
    searchEnabled: Boolean(obj.searchEnabled),
    reasoningMode,
    languageHint: obj.languageHint === 'bn' || obj.languageHint === 'en' ? obj.languageHint : 'auto',
    model,
  };
}

export function buildGeminiContents(payload: CortexChatPayload): Content[] {
  const contents: Content[] = payload.history.map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.text }],
  }));

  const currentParts: Part[] = [];
  for (const att of payload.attachments ?? []) {
    if (TEXT_LIKE_MIMES.has(att.mimeType)) {
      const decoded = Buffer.from(att.dataBase64, 'base64').toString('utf8').slice(0, 60000);
      currentParts.push({
        text: `[Attached file: ${att.name} (${att.mimeType})]\n\`\`\`\n${decoded}\n\`\`\``,
      });
    } else {
      currentParts.push({
        inlineData: {
          mimeType: att.mimeType === 'image/jpg' ? 'image/jpeg' : att.mimeType,
          data: att.dataBase64,
        },
      });
    }
  }

  const promptText =
    payload.message ||
    'Please analyze the attached file(s) and provide a detailed explanation.';
  currentParts.push({ text: promptText });

  contents.push({
    role: 'user',
    parts: currentParts,
  });

  return contents;
}

export function mapThinkingLevel(mode: ReasoningMode): ThinkingLevel {
  if (mode === 'fast') return ThinkingLevel.LOW;
  if (mode === 'deep') return ThinkingLevel.XHIGH;
  return ThinkingLevel.HIGH;
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) ?? [];
  const cleaned = matches.map((u) => u.replace(/[.,;:!?)]+$/, ''));
  return Array.from(new Set(cleaned)).slice(0, 5);
}

export interface ExponentialBackoffOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterMs?: number;
  model?: string;
  searchEnabled?: boolean;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: { attempt: number; delayMs: number; reason: string }) => void;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Request aborted.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Request aborted.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isTransientRetryableError(
  err: unknown,
  opts: { model: string; searchEnabled?: boolean }
): { retryable: boolean; minDelayMs: number; reason: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (
    /GEMINI_API_KEY|PERMISSION_DENIED|API_KEY_INVALID|\b400\b|\b401\b|\b403\b|\b404\b|NOT_FOUND|INVALID_ARGUMENT/i.test(
      raw
    )
  ) {
    return { retryable: false, minDelayMs: 0, reason: 'non-retryable' };
  }

  const is429 = /RESOURCE_EXHAUSTED|\b429\b|too many requests|rate limit|quota/i.test(raw);
  if (is429) {
    const quota = extractQuotaMetadataFromError(err, opts);
    // Do not retry daily limits, limit:0 plan errors, or Web Search grounding quota errors.
    if (
      quota.kind === 'daily' ||
      quota.kind === 'plan_unavailable' ||
      quota.kind === 'search_quota'
    ) {
      return { retryable: false, minDelayMs: 0, reason: quota.kind };
    }
    // If API demands waiting longer than 15s, surface exact countdown immediately instead of stalling.
    if (quota.retryAfterSec !== null && quota.retryAfterSec > 15) {
      return { retryable: false, minDelayMs: 0, reason: 'long-retry-delay' };
    }
    const minDelayMs = quota.retryAfterSec !== null ? quota.retryAfterSec * 1000 : 0;
    return { retryable: true, minDelayMs, reason: 'temporary-rate-limit' };
  }

  if (/\b503\b|\b502\b|UNAVAILABLE|OVERLOADED|ETIMEDOUT|ECONNRESET|fetch failed/i.test(raw)) {
    return { retryable: true, minDelayMs: 0, reason: 'transient-upstream' };
  }

  return { retryable: false, minDelayMs: 0, reason: 'other' };
}

export async function withExponentialBackoff<T>(
  fn: () => Promise<T>,
  options: ExponentialBackoffOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 1000;
  const maxDelayMs = options.maxDelayMs ?? 8000;
  const jitterMs = options.jitterMs ?? 250;
  const model = options.model ?? DEFAULT_CORTEX_MODEL;
  const sleepImpl = options.sleep ?? ((ms: number) => defaultSleep(ms, options.signal));

  let attempt = 0;
  while (true) {
    if (options.signal?.aborted) {
      throw new Error('Request aborted.');
    }
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      const check = isTransientRetryableError(err, {
        model,
        searchEnabled: options.searchEnabled,
      });
      if (!check.retryable || attempt > maxRetries || options.signal?.aborted) {
        throw err;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0;
      const delayMs = Math.min(maxDelayMs, Math.max(expDelay + jitter, check.minDelayMs));

      options.onRetry?.({
        attempt,
        delayMs,
        reason: check.reason,
      });
      await sleepImpl(delayMs);
    }
  }
}

export function formatGeminiErrorMessage(
  err: unknown,
  options: { model?: string; searchEnabled?: boolean; nowMs?: number } = {}
): { status: number; message: string; quota?: CortexQuotaDetails } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const model = options.model || DEFAULT_CORTEX_MODEL;

  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'Cortex AI service key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Cortex AI API key was rejected or lacks permission. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota|too many requests|rate limit/i.test(raw)) {
    const nowMs = options.nowMs ?? Date.now();
    const quota = extractQuotaMetadataFromError(err, {
      model,
      searchEnabled: options.searchEnabled,
      nowMs,
    });
    const modelLabel = getFreeModelLabel(model);
    const altLabel = getFreeModelLabel(quota.alternativeModel ?? getAlternativeFreeModel(model));

    if (quota.kind === 'search_quota') {
      return {
        status: 429,
        message:
          'Google Search grounding quota is currently exhausted on the free tier. Turn off Web Search to continue chatting for free, or wait until the grounding quota resets.',
        quota,
      };
    }

    if (quota.kind === 'plan_unavailable') {
      return {
        status: 429,
        message: `${modelLabel} has zero free-tier quota on the configured API key (limit: 0). Switch to ${altLabel} to continue chatting.`,
        quota,
      };
    }

    if (quota.isDailyLimit) {
      if (quota.resetAtMs !== null) {
        const countdown = formatCountdownBreakdown(quota.resetAtMs - nowMs);
        const dhaka = formatDhakaDateTime(quota.resetAtMs);
        return {
          status: 429,
          message: `${countdown.dailyHeadline} Expected reset: ${dhaka.fullLabel}. Switch to ${altLabel} or wait for reset—no payment required.`,
          quota,
        };
      }
      return {
        status: 429,
        message: `Daily limit reached for ${modelLabel}. Reset time unknown. Switch to ${altLabel} or wait for reset—no payment required.`,
        quota,
      };
    }

    if (quota.resetAtMs !== null) {
      const dhaka = formatDhakaDateTime(quota.resetAtMs);
      const waitSec = quota.retryAfterSec ?? Math.max(1, Math.ceil((quota.resetAtMs - nowMs) / 1000));
      return {
        status: 429,
        message: `Rate limit reached for ${modelLabel}. Reset expected in ${waitSec}s (${dhaka.fullLabel}).`,
        quota,
      };
    }

    return {
      status: 429,
      message: `Rate or quota limit reached for ${modelLabel}. Reset time unknown. You can wait and check availability or switch to ${altLabel}.`,
      quota,
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: 'Requested Cortex AI model is currently unavailable.',
    };
  }
  return {
    status: 502,
    message: raw || 'Cortex AI encountered an upstream error. Please try again.',
  };
}

export interface ModelAvailabilityResult {
  available: boolean;
  model: CortexModelId;
  checkedAtMs: number;
  status?: number;
  message?: string;
  quota?: CortexQuotaDetails;
}

export async function probeModelAvailability(
  model: CortexModelId,
  client?: GoogleGenAI
): Promise<ModelAvailabilityResult> {
  const checkedAtMs = Date.now();
  try {
    const ai = client ?? createGeminiClient();
    await ai.models.generateContent({
      model,
      contents: 'Reply with OK',
      config: {
        maxOutputTokens: 4,
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });
    return {
      available: true,
      model,
      checkedAtMs,
    };
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err, {
      model,
      searchEnabled: false,
      nowMs: checkedAtMs,
    });
    return {
      available: false,
      model,
      checkedAtMs,
      status: formatted.status,
      message: formatted.message,
      ...(formatted.quota ? { quota: formatted.quota } : {}),
    };
  }
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSec };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSec: 0 };
  }
}
