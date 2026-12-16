import {
  filterLocalSampleGifs,
  type GifCategoryId,
  type GifLoopEntry,
} from '../data/note7Emojis.ts';

export { filterLocalSampleGifs };

export interface GifQueryResult {
  gifs: GifLoopEntry[];
  onlineAvailable: boolean;
  provider: 'local' | 'giphy';
  notice: string | null;
}

interface CacheEntry {
  expiresAt: number;
  value: GifQueryResult;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const GIF_FETCH_TIMEOUT_MS = 8000;

export function normalizeOptionalApiKey(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(MY|YOUR|CHANGE_ME|REPLACE|PLACEHOLDER|NONE|NULL|UNDEFINED)_?/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

function isSafeGiphyHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'giphy.com' || host.endsWith('.giphy.com');
  } catch {
    return false;
  }
}

function sanitizeGiphyErrorReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'GIPHY service error';
  // Never expose query parameters or keys if a network library includes the URL
  return raw.replace(/api_key=[^&\s]+/gi, 'api_key=[redacted]');
}

export class GifService {
  private cache = new Map<string, CacheEntry>();
  private fetchImpl: typeof fetch;
  private getGiphyKey: () => string;

  constructor(deps?: {
    fetchImpl?: typeof fetch;
    getGiphyKey?: () => string;
  }) {
    this.fetchImpl = deps?.fetchImpl ?? fetch;
    this.getGiphyKey = deps?.getGiphyKey ?? (() => process.env.GIPHY_API_KEY || '');
  }

  public hasOnlineProvider(): boolean {
    return Boolean(normalizeOptionalApiKey(this.getGiphyKey()));
  }

  public async getTrending(category?: string, limit = 24): Promise<GifQueryResult> {
    const cleanCat = (category || 'trending').trim().toLowerCase();
    return this.search('', cleanCat, limit);
  }

  public async search(queryText: string, category?: string, limit = 24): Promise<GifQueryResult> {
    const cleanQuery = queryText.trim().slice(0, 80);
    const cleanCategory = (category || '').trim().toLowerCase();
    const safeLimit = Math.max(1, Math.min(36, Math.trunc(limit) || 24));
    const cacheKey = `${cleanCategory}::${cleanQuery.toLowerCase()}::${safeLimit}`;

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const giphyKey = normalizeOptionalApiKey(this.getGiphyKey());

    if (!giphyKey) {
      const localMatches = filterLocalSampleGifs(cleanQuery, cleanCategory).slice(0, safeLimit);
      return {
        gifs: localMatches,
        onlineAvailable: false,
        provider: 'local',
        notice:
          'Online GIF search is unavailable (GIPHY_API_KEY is not configured). Showing built-in free GIF collection.',
      };
    }

    try {
      const result = await this.queryGiphy(giphyKey, cleanQuery, cleanCategory, safeLimit);
      this.cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
      return result;
    } catch (err) {
      const localMatches = filterLocalSampleGifs(cleanQuery, cleanCategory).slice(0, safeLimit);
      const reason = sanitizeGiphyErrorReason(err);
      return {
        gifs: localMatches,
        onlineAvailable: false,
        provider: 'local',
        notice: `Online GIF search is temporarily unavailable (${reason}). Showing built-in free GIF collection.`,
      };
    }
  }

  private async queryGiphy(
    apiKey: string,
    queryText: string,
    category: string,
    limit: number
  ): Promise<GifQueryResult> {
    const topicCategory =
      category && category !== 'trending' && category !== 'popular' ? category : '';
    const effectiveQuery =
      queryText && topicCategory
        ? `${queryText} ${topicCategory}`
        : queryText || topicCategory;
    const trendingOffset = category === 'popular' && !effectiveQuery ? limit : 0;

    const endpoint = effectiveQuery
      ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(effectiveQuery)}&limit=${limit}&rating=pg-13&lang=en`
      : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(apiKey)}&limit=${limit}&offset=${trendingOffset}&rating=pg-13`;

    let res: Response;
    try {
      res = await this.fetchImpl(endpoint, {
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(GIF_FETCH_TIMEOUT_MS)
            : undefined,
      });
    } catch (err) {
      throw new Error(sanitizeGiphyErrorReason(err));
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error(`GIPHY API key rejected (HTTP ${res.status})`);
      }
      if (res.status === 429) {
        throw new Error('GIPHY rate limit reached (HTTP 429)');
      }
      throw new Error(`GIPHY HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        title?: string;
        images?: {
          fixed_height?: { url?: string; width?: string; height?: string };
          fixed_height_small?: { url?: string };
          fixed_width_small?: { url?: string };
          downsized_medium?: { url?: string };
          downsized?: { url?: string };
          original?: { url?: string };
        };
      }>;
    };

    const gifs: GifLoopEntry[] = [];
    for (const item of json.data || []) {
      const url =
        item.images?.fixed_height?.url ||
        item.images?.downsized_medium?.url ||
        item.images?.downsized?.url ||
        item.images?.original?.url;
      const previewUrl =
        item.images?.fixed_height_small?.url ||
        item.images?.fixed_width_small?.url ||
        item.images?.fixed_height?.url ||
        url;
      if (!isSafeGiphyHttpsUrl(url) || !isSafeGiphyHttpsUrl(previewUrl)) continue;
      const title = (item.title || 'GIF').trim().slice(0, 60) || 'GIF';
      gifs.push({
        id: `giphy_${String(item.id || gifs.length)}`,
        title,
        keywords: [title.toLowerCase()],
        category: (category as GifCategoryId) || 'trending',
        emoji: '🎞️',
        caption: title,
        url,
        previewUrl,
        animationClass: '',
        bgClass: 'from-slate-700 to-slate-900',
        source: 'giphy',
        width: Number(item.images?.fixed_height?.width) || undefined,
        height: Number(item.images?.fixed_height?.height) || undefined,
      });
    }

    return {
      gifs,
      onlineAvailable: true,
      provider: 'giphy',
      notice: null,
    };
  }
}

