import type { GifLoopEntry } from '../data/note7Emojis';
import { resolveApiUrl } from '../utils/apiConfig';
import {
  createInFlightDeduplicator,
  fetchWithTimeout,
  retryWithBackoff,
} from '../utils/network';

export interface GifApiResponse {
  gifs: GifLoopEntry[];
  onlineAvailable: boolean;
  provider: 'local' | 'giphy';
  notice: string | null;
}

const GIF_TIMEOUT_MS = 12_000;
const gifDedup = createInFlightDeduplicator<GifApiResponse>();

export async function fetchTrendingGifs(
  category = 'trending',
  limit = 24,
  signal?: AbortSignal
): Promise<GifApiResponse> {
  const params = new URLSearchParams({
    category,
    limit: String(limit),
  });
  const url = resolveApiUrl(`/api/gifs/trending?${params.toString()}`);

  const run = () =>
    retryWithBackoff(
      async () => {
        const res = await fetchWithTimeout(
          url,
          { signal },
          GIF_TIMEOUT_MS,
          'GIF library timed out. Please check your connection.'
        );
        if (!res.ok) {
          throw new Error(`Failed to load GIFs (${res.status})`);
        }
        return (await res.json()) as GifApiResponse;
      },
      { retries: 1, baseDelayMs: 350, signal }
    );

  return signal ? run() : gifDedup.run(`trending:${category}:${limit}`, run);
}

export async function searchGifs(
  query: string,
  category = '',
  limit = 24,
  signal?: AbortSignal
): Promise<GifApiResponse> {
  const params = new URLSearchParams({
    q: query,
    category,
    limit: String(limit),
  });
  const url = resolveApiUrl(`/api/gifs/search?${params.toString()}`);

  const run = () =>
    retryWithBackoff(
      async () => {
        const res = await fetchWithTimeout(
          url,
          { signal },
          GIF_TIMEOUT_MS,
          'GIF search timed out. Please try again.'
        );
        if (!res.ok) {
          throw new Error(`Failed to search GIFs (${res.status})`);
        }
        return (await res.json()) as GifApiResponse;
      },
      { retries: 1, baseDelayMs: 350, signal }
    );

  return signal ? run() : gifDedup.run(`search:${query}:${category}:${limit}`, run);
}
