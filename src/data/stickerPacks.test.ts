import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPackShareUrl,
  decodeSharedPackParam,
  exportStickerPackJson,
  FREE_STICKER_PACKS,
  parseImportedStickerPack,
  STICKER_CATEGORIES,
} from './stickerPacks.ts';

test('Free sticker library covers all 16 requested categories and safe import/export', () => {
  const covered = new Set<string>();
  for (const pack of FREE_STICKER_PACKS) {
    for (const stk of pack.stickers) {
      for (const cat of stk.categories) covered.add(cat);
    }
  }
  for (const cat of STICKER_CATEGORIES) {
    assert.ok(covered.has(cat.id), `Missing sticker coverage for category: ${cat.id}`);
  }

  // Default installed packs should be available immediately
  const defaultInstalled = FREE_STICKER_PACKS.filter((p) => p.defaultInstalled);
  assert.ok(defaultInstalled.length >= 3);

  // Round-trip export -> import validation
  const sample = FREE_STICKER_PACKS[0];
  const exported = exportStickerPackJson(sample);
  const imported = parseImportedStickerPack(exported);
  assert.equal(imported.name, sample.name);
  assert.equal(imported.stickers.length, sample.stickers.length);
  assert.equal(imported.isCustom, true);

  // Reject unsafe URLs in imported sticker packs
  const malicious = JSON.stringify({
    name: 'Evil Pack',
    stickers: [
      {
        id: 'evil_1',
        label: 'XSS',
        emoji: '😎',
        imageUrl: 'javascript:alert(1)',
      },
    ],
  });
  const sanitized = parseImportedStickerPack(malicious);
  assert.equal(sanitized.stickers[0].imageUrl, undefined);

  // Share link round-trip
  const shareUrl = buildPackShareUrl('https://pulsechat.example', sample);
  const param = new URL(shareUrl).searchParams.get('stickerPack');
  assert.ok(param);
  const decoded = decodeSharedPackParam(param!);
  assert.ok(decoded);
  assert.equal(decoded!.name, sample.name);
});
