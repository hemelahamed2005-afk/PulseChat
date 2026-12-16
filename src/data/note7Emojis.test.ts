import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySkinTone,
  EMOJI_CATEGORIES,
  NOTE7_EMOJI_CATALOG,
  NOTE7_STICKERS,
  PULSE_GIFS,
  searchNote7Emojis,
  stripSkinToneModifier,
} from './note7Emojis.ts';

test('Note7 emoji catalog covers all categories, skin tones, Bangladesh flag, stickers, and GIFs', () => {
  const nonMetaCategories = EMOJI_CATEGORIES.filter(
    (c) => c.id !== 'recent' && c.id !== 'frequent' && c.id !== 'favorites'
  );
  for (const cat of nonMetaCategories) {
    const count = NOTE7_EMOJI_CATALOG.filter((item) => item.category === cat.id).length;
    assert.ok(count >= 15, `Category ${cat.id} should contain rich emoji coverage`);
  }

  // Skin tone application and stripping
  assert.equal(applySkinTone('👍', true, '🏽'), '👍🏽');
  assert.equal(applySkinTone('✌️', true, '🏾'), '✌🏾');
  assert.equal(applySkinTone('😂', false, '🏽'), '😂');
  assert.deepEqual(stripSkinToneModifier('👍🏿'), { baseChar: '👍', tone: '🏿' });

  // Search includes Bangladesh flag, expressions, and family/gender variations
  const bd = searchNote7Emojis('bangladesh');
  assert.ok(bd.some((e) => e.char === '🇧🇩'));

  const cry = searchNote7Emojis('cry');
  assert.ok(cry.some((e) => e.char === '😭'));

  const family = searchNote7Emojis('family');
  assert.ok(family.some((e) => e.char === '👨‍👩‍👧‍👦'));

  assert.ok(NOTE7_STICKERS.length >= 8);
  assert.ok(PULSE_GIFS.length >= 10);
  assert.ok(PULSE_GIFS.every((g) => g.url.startsWith('/gifs/') && g.url.endsWith('.gif')));
});
