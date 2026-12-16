import type { GifLoopEntry } from '../data/note7Emojis';

export interface GifApiResponse {
  gifs: GifLoopEntry[];
  onlineAvailable: boolean;
  provider: 'local' | 'giphy';
  notice: string | null;
}

export async function fetchTrendingGifs(category = 'trending', limit = 24): Promise<GifApiResponse> {
  const params = new URLSearchParams({
    category,
    limit: String(limit),
  });
  const res = await fetch(`/api/gifs/trending?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to load GIFs (${res.status})`);
  }
  return (await res.json()) as GifApiResponse;
}

export async function searchGifs(
  query: string,
  category = '',
  limit = 24
): Promise<GifApiResponse> {
  const params = new URLSearchParams({
    q: query,
    category,
    limit: String(limit),
  });
  const res = await fetch(`/api/gifs/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to search GIFs (${res.status})`);
  }
  return (await res.json()) as GifApiResponse;
}
