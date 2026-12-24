import type { User } from 'firebase/auth';
import type {
  CortexAttachment,
  CortexModelId,
  CortexQuotaDetails,
  ReasoningMode,
  WebSourceCitation,
} from '../types/chat';
import { resolveApiUrl } from '../utils/apiConfig';
import { fetchWithTimeout } from '../utils/network';

const CORTEX_CONNECT_TIMEOUT_MS = 35_000;
const CORTEX_AVAILABILITY_TIMEOUT_MS = 18_000;
const CORTEX_IMAGE_TIMEOUT_MS = 65_000;

export class CortexApiError extends Error {
  readonly status: number;
  readonly quota?: CortexQuotaDetails;

  constructor(message: string, status = 500, quota?: CortexQuotaDetails) {
    super(message);
    this.name = 'CortexApiError';
    this.status = status;
    this.quota = quota;
  }
}

export type CortexStreamPhase = 'searching' | 'thinking' | 'retrying' | 'streaming';

export interface StreamCortexOptions {
  user: User | null;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  attachments: CortexAttachment[];
  searchEnabled: boolean;
  reasoningMode: ReasoningMode;
  model?: CortexModelId;
  signal: AbortSignal;
  onStatus: (phase: CortexStreamPhase, meta?: { attempt?: number; delayMs?: number }) => void;
  onDelta: (chunk: string) => void;
  onSources: (sources: WebSourceCitation[], queries: string[]) => void;
}

export interface CortexAvailabilityResponse {
  available: boolean;
  model: CortexModelId;
  checkedAtMs: number;
  status?: number;
  message?: string;
  quota?: CortexQuotaDetails;
  error?: string;
}

export async function streamCortexChat(opts: StreamCortexOptions): Promise<void> {
  if (!opts.user) {
    throw new Error('Please sign in with Google to use Cortex AI.');
  }

  const token = await opts.user.getIdToken();
  const res = await fetchWithTimeout(
    resolveApiUrl('/api/cortex/chat'),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        message: opts.message,
        history: opts.history,
        attachments: opts.attachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          dataBase64: a.dataBase64,
        })),
        searchEnabled: opts.searchEnabled,
        reasoningMode: opts.reasoningMode,
        model: opts.model ?? 'gemini-4-hydrogen',
      }),
      signal: opts.signal,
    },
    CORTEX_CONNECT_TIMEOUT_MS,
    'Cortex AI timed out while connecting. Please check your internet connection and try again.'
  );

  if (!res.ok) {
    let errText = `Cortex AI request failed (${res.status})`;
    let quota: CortexQuotaDetails | undefined;
    try {
      const json = (await res.json()) as { error?: string; quota?: CortexQuotaDetails };
      if (json.error) errText = json.error;
      quota = json.quota;
    } catch {
      // ignore
    }
    throw new CortexApiError(errText, res.status, quota);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const block of events) {
      const lines = block.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) continue;
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(jsonStr) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (parsed.type === 'status' && typeof parsed.phase === 'string') {
          if (
            parsed.phase === 'searching' ||
            parsed.phase === 'thinking' ||
            parsed.phase === 'retrying' ||
            parsed.phase === 'streaming'
          ) {
            opts.onStatus(parsed.phase, {
              attempt: typeof parsed.attempt === 'number' ? parsed.attempt : undefined,
              delayMs: typeof parsed.delayMs === 'number' ? parsed.delayMs : undefined,
            });
          }
        } else if (parsed.type === 'delta' && typeof parsed.text === 'string') {
          opts.onDelta(parsed.text);
        } else if (parsed.type === 'sources') {
          const sources = Array.isArray(parsed.sources)
            ? (parsed.sources as WebSourceCitation[])
            : [];
          const queries = Array.isArray(parsed.searchQueries)
            ? (parsed.searchQueries as string[])
            : [];
          opts.onSources(sources, queries);
        } else if (parsed.type === 'error') {
          throw new CortexApiError(
            typeof parsed.error === 'string'
              ? parsed.error
              : 'Cortex AI failed to generate a response.',
            typeof parsed.status === 'number' ? parsed.status : 500,
            parsed.quota as CortexQuotaDetails | undefined
          );
        }
      }
    }
  }
}

export async function checkCortexModelAvailability(
  user: User | null,
  model: CortexModelId
): Promise<CortexAvailabilityResponse> {
  if (!user) {
    return {
      available: false,
      model,
      checkedAtMs: Date.now(),
      error: 'Please sign in with Google to check model availability.',
    };
  }
  const token = await user.getIdToken();
  const res = await fetchWithTimeout(
    resolveApiUrl(`/api/cortex/availability?model=${encodeURIComponent(model)}`),
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    CORTEX_AVAILABILITY_TIMEOUT_MS,
    'Availability check timed out.'
  );
  const data = (await res.json()) as CortexAvailabilityResponse;
  return data;
}

export async function generateCortexImage(
  user: User | null,
  prompt: string,
  aspectRatio = '1:1',
  highQuality = false
): Promise<{ imageDataUrl: string; caption: string; model: string }> {
  if (!user) {
    throw new Error('Please sign in with Google to generate images with Cortex AI.');
  }
  const token = await user.getIdToken();
  const res = await fetchWithTimeout(
    resolveApiUrl('/api/cortex/generate-image'),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ prompt, aspectRatio, highQuality }),
    },
    CORTEX_IMAGE_TIMEOUT_MS,
    'Image generation timed out. Please try again.'
  );

  const data = (await res.json()) as {
    imageDataUrl?: string;
    caption?: string;
    model?: string;
    error?: string;
    quota?: CortexQuotaDetails;
  };

  if (!res.ok || !data.imageDataUrl) {
    throw new CortexApiError(
      data.error || `Image generation failed (${res.status})`,
      res.status,
      data.quota
    );
  }

  return {
    imageDataUrl: data.imageDataUrl,
    caption: data.caption || '',
    model: data.model || 'gemini-3.1-flash-lite-image',
  };
}
