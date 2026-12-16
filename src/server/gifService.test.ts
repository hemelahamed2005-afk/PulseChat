import test from 'node:test';
import assert from 'node:assert/strict';
import { GIF_CATEGORIES } from '../data/note7Emojis.ts';
import { GifService, normalizeOptionalApiKey } from './gifService.ts';

test('GifService works offline without GIPHY_API_KEY and ignores placeholders', async () => {
  assert.equal(normalizeOptionalApiKey(''), '');
  assert.equal(normalizeOptionalApiKey('MY_GIPHY_API_KEY'), '');
  assert.equal(normalizeOptionalApiKey('real_free_key_123'), 'real_free_key_123');

  let fetchCalls = 0;
  const svc = new GifService({
    fetchImpl: (async () => {
      fetchCalls += 1;
      throw new Error('Should not perform external HTTP request when key is missing/placeholder');
    }) as typeof fetch,
    getGiphyKey: () => 'MY_GIPHY_API_KEY',
  });

  assert.equal(svc.hasOnlineProvider(), false);

  for (const cat of GIF_CATEGORIES) {
    const res = await svc.getTrending(cat.id);
    assert.equal(res.onlineAvailable, false);
    assert.equal(res.provider, 'local');
    assert.ok(res.notice && res.notice.toLowerCase().includes('unavailable'));
    assert.ok(res.gifs.length >= 1, `Expected at least 1 local GIF in category ${cat.id}`);
    assert.ok(res.gifs.every((g) => g.url.startsWith('/gifs/') && g.source === 'local'));
  }

  const unmatched = await svc.search('zzzz_nonexistent_query_9999');
  assert.equal(unmatched.onlineAvailable, false);
  assert.equal(unmatched.gifs.length, 0);

  const love = await svc.search('love');
  assert.ok(love.gifs.length >= 2);
  assert.ok(love.gifs.every((g) => g.url.startsWith('/gifs/')));
  assert.equal(fetchCalls, 0);
});

test('GifService queries GIPHY trending, popular offset, category search, enforces HTTPS giphy hosts, and caches responses', async () => {
  const requestedUrls: string[] = [];
  const mockFetch: typeof fetch = async (input) => {
    requestedUrls.push(String(input));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: [
          {
            id: '123',
            title: 'Cat Dance',
            images: {
              fixed_height: { url: 'https://media1.giphy.com/media/123/200.gif', width: '200', height: '150' },
              fixed_height_small: { url: 'https://media1.giphy.com/media/123/100.gif' },
            },
          },
          {
            id: 'unsafe_http',
            title: 'Unsafe HTTP',
            images: {
              fixed_height: { url: 'http://media.giphy.com/x.gif' },
            },
          },
          {
            id: 'unsafe_host',
            title: 'Non-Giphy Host',
            images: {
              fixed_height: { url: 'https://evil.example/x.gif' },
            },
          },
        ],
      }),
    } as Response;
  };

  const svc = new GifService({
    fetchImpl: mockFetch,
    getGiphyKey: () => 'free_demo_key',
  });

  assert.equal(svc.hasOnlineProvider(), true);

  const first = await svc.search('cat', 'anime', 12);
  assert.equal(first.onlineAvailable, true);
  assert.equal(first.provider, 'giphy');
  assert.equal(first.gifs.length, 1);
  assert.equal(first.gifs[0].url, 'https://media1.giphy.com/media/123/200.gif');
  assert.match(requestedUrls[0], /\/v1\/gifs\/search\?/);
  assert.match(requestedUrls[0], /q=cat%20anime/);

  // Cache hit
  const second = await svc.search('cat', 'anime', 12);
  assert.equal(second.gifs.length, 1);
  assert.equal(requestedUrls.length, 1);

  // Trending vs Popular distinct offsets
  await svc.getTrending('trending', 24);
  assert.match(requestedUrls[1], /\/v1\/gifs\/trending\?/);
  assert.match(requestedUrls[1], /offset=0/);

  await svc.getTrending('popular', 24);
  assert.match(requestedUrls[2], /\/v1\/gifs\/trending\?/);
  assert.match(requestedUrls[2], /offset=24/);
});

test('GifService redacts API key on errors and falls back honestly without fake results', async () => {
  const failingSvc = new GifService({
    fetchImpl: (async () => {
      throw new Error('request failed for https://api.giphy.com/v1/gifs/search?api_key=secret_xyz_123&q=cat');
    }) as typeof fetch,
    getGiphyKey: () => 'secret_xyz_123',
  });

  const fallbackUnmatched = await failingSvc.search('totally_nonexistent_term_xyz');
  assert.equal(fallbackUnmatched.onlineAvailable, false);
  assert.equal(fallbackUnmatched.provider, 'local');
  assert.ok(fallbackUnmatched.notice?.toLowerCase().includes('unavailable'));
  assert.ok(!fallbackUnmatched.notice?.includes('secret_xyz_123'));
  assert.equal(fallbackUnmatched.gifs.length, 0);
});

