export type StickerCategoryId =
  | 'cute'
  | 'funny'
  | 'love'
  | 'romantic'
  | 'anime'
  | 'cartoon'
  | 'animal'
  | 'meme'
  | 'sad'
  | 'happy'
  | 'morning'
  | 'night'
  | 'birthday'
  | 'festival'
  | 'friendship'
  | 'expressive';

export type StickerAnimationKind = 'none' | 'bounce' | 'pulse' | 'wiggle' | 'float' | 'sparkle';

export type StickerFormat = 'svg-transparent' | 'png' | 'webp';

export interface StickerItem {
  id: string;
  packId: string;
  label: string;
  caption: string;
  emoji: string;
  categories: StickerCategoryId[];
  animated: boolean;
  animationKind: StickerAnimationKind;
  format: StickerFormat;
  badgeText?: string;
  accentColor: string;
  imageUrl?: string;
  sceneVariant?:
    | 'touchwiz'
    | 'cat-cute'
    | 'bunny-love'
    | 'panda-chill'
    | 'shiba-meme'
    | 'anime-chibi'
    | 'anime-spark'
    | 'heart-pulse'
    | 'sunrise'
    | 'moonlight'
    | 'cake'
    | 'lantern'
    | 'highfive'
    | 'meme-sunglasses'
    | 'raincloud';
}

export interface StickerPack {
  id: string;
  name: string;
  author: string;
  description: string;
  categories: StickerCategoryId[];
  animated: boolean;
  defaultInstalled: boolean;
  coverColor: string;
  isCustom?: boolean;
  stickers: StickerItem[];
}

export const STICKER_CATEGORIES: Array<{ id: StickerCategoryId; label: string }> = [
  { id: 'cute', label: 'Cute' },
  { id: 'funny', label: 'Funny' },
  { id: 'love', label: 'Love' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'anime', label: 'Anime' },
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'animal', label: 'Animal' },
  { id: 'meme', label: 'Meme' },
  { id: 'sad', label: 'Sad & Emotional' },
  { id: 'happy', label: 'Happy Reaction' },
  { id: 'morning', label: 'Good Morning' },
  { id: 'night', label: 'Good Night' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'festival', label: 'Festival' },
  { id: 'friendship', label: 'Friendship' },
  { id: 'expressive', label: 'Expressive Face' },
];

export const FREE_STICKER_PACKS: StickerPack[] = [
  {
    id: 'pack_note7_expressive',
    name: 'Note7 Expressive Classics',
    author: 'PulseChat Studio',
    description: 'Classic 2016 Galaxy Note7 TouchWiz expressive face stickers with transparent badges.',
    categories: ['expressive', 'happy', 'funny', 'sad'],
    animated: true,
    defaultInstalled: true,
    coverColor: '#FFB300',
    stickers: [
      {
        id: 'stk_tw_lol',
        packId: 'pack_note7_expressive',
        label: 'LOL!',
        caption: 'Laughing Tears',
        emoji: '😂',
        categories: ['expressive', 'funny', 'happy'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'LOL!',
        accentColor: '#F59E0B',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_tw_love',
        packId: 'pack_note7_expressive',
        label: 'ADORE',
        caption: 'Heart Eyes',
        emoji: '😍',
        categories: ['expressive', 'love', 'romantic'],
        animated: true,
        animationKind: 'pulse',
        format: 'svg-transparent',
        badgeText: 'LOVE!',
        accentColor: '#F43F5E',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_tw_cool',
        packId: 'pack_note7_expressive',
        label: 'COOL',
        caption: 'Note7 Shades',
        emoji: '😎',
        categories: ['expressive', 'happy', 'meme'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'COOL',
        accentColor: '#2563EB',
        sceneVariant: 'meme-sunglasses',
      },
      {
        id: 'stk_tw_sob',
        packId: 'pack_note7_expressive',
        label: 'SO SAD',
        caption: 'Waterfalls',
        emoji: '😭',
        categories: ['expressive', 'sad'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'SOB :(',
        accentColor: '#0284C7',
        sceneVariant: 'raincloud',
      },
      {
        id: 'stk_tw_omg',
        packId: 'pack_note7_expressive',
        label: 'OMG!',
        caption: 'Shocked Note7',
        emoji: '😱',
        categories: ['expressive', 'funny'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'OMG!',
        accentColor: '#7C3AED',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_tw_ok',
        packId: 'pack_note7_expressive',
        label: 'OKAY!',
        caption: 'Approved',
        emoji: '👍',
        categories: ['expressive', 'happy', 'friendship'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'OK!',
        accentColor: '#00A884',
        sceneVariant: 'touchwiz',
      },
    ],
  },
  {
    id: 'pack_kawaii_animals',
    name: 'Mochi Pets & Cute Animals',
    author: 'PulseChat Studio',
    description: 'Adorable animated cat, bunny, panda, and shiba doggy reaction stickers.',
    categories: ['cute', 'animal', 'cartoon', 'friendship'],
    animated: true,
    defaultInstalled: true,
    coverColor: '#EC4899',
    stickers: [
      {
        id: 'stk_ani_kitty',
        packId: 'pack_kawaii_animals',
        label: 'MEOW~',
        caption: 'Happy Kitty',
        emoji: '😻',
        categories: ['cute', 'animal', 'happy'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'MEOW~',
        accentColor: '#EC4899',
        sceneVariant: 'cat-cute',
      },
      {
        id: 'stk_ani_bunny',
        packId: 'pack_kawaii_animals',
        label: 'HUG U',
        caption: 'Bunny Hug',
        emoji: '🐰',
        categories: ['cute', 'animal', 'love', 'friendship'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'HUG!',
        accentColor: '#F472B6',
        sceneVariant: 'bunny-love',
      },
      {
        id: 'stk_ani_panda',
        packId: 'pack_kawaii_animals',
        label: 'CHILL',
        caption: 'Cozy Panda',
        emoji: '🐼',
        categories: ['cute', 'animal', 'cartoon'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'CHILL',
        accentColor: '#10B981',
        sceneVariant: 'panda-chill',
      },
      {
        id: 'stk_ani_shiba',
        packId: 'pack_kawaii_animals',
        label: 'BONK!',
        caption: 'Funny Shiba',
        emoji: '🐶',
        categories: ['animal', 'funny', 'meme', 'cartoon'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'MUCH WOW',
        accentColor: '#F59E0B',
        sceneVariant: 'shiba-meme',
      },
      {
        id: 'stk_ani_shy_monkey',
        packId: 'pack_kawaii_animals',
        label: 'OOPS!',
        caption: 'Shy Monkey',
        emoji: '🙈',
        categories: ['cute', 'animal', 'funny'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'SHY!',
        accentColor: '#D97706',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_ani_sad_cat',
        packId: 'pack_kawaii_animals',
        label: 'MISS U',
        caption: 'Sad Kitty',
        emoji: '😿',
        categories: ['animal', 'sad', 'cute'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'PLS :(',
        accentColor: '#3B82F6',
        sceneVariant: 'raincloud',
      },
    ],
  },
  {
    id: 'pack_love_romance',
    name: 'Love & Romantic Hearts',
    author: 'PulseChat Studio',
    description: 'Sweet romantic hearts, flying kisses, and friendship hugs for close chats.',
    categories: ['love', 'romantic', 'friendship', 'cute'],
    animated: true,
    defaultInstalled: true,
    coverColor: '#E11D48',
    stickers: [
      {
        id: 'stk_rom_kiss',
        packId: 'pack_love_romance',
        label: 'MUAH!',
        caption: 'Flying Kiss',
        emoji: '😘',
        categories: ['love', 'romantic'],
        animated: true,
        animationKind: 'pulse',
        format: 'svg-transparent',
        badgeText: 'MUAH ♥',
        accentColor: '#E11D48',
        sceneVariant: 'heart-pulse',
      },
      {
        id: 'stk_rom_hearts',
        packId: 'pack_love_romance',
        label: 'LOVE U',
        caption: 'Heart Burst',
        emoji: '💖',
        categories: ['love', 'romantic', 'cute'],
        animated: true,
        animationKind: 'sparkle',
        format: 'svg-transparent',
        badgeText: 'LOVE YOU',
        accentColor: '#F43F5E',
        sceneVariant: 'heart-pulse',
      },
      {
        id: 'stk_rom_hug',
        packId: 'pack_love_romance',
        label: 'WARM HUG',
        caption: 'Sending Hugs',
        emoji: '🤗',
        categories: ['love', 'friendship', 'cute'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'BIG HUG',
        accentColor: '#FB7185',
        sceneVariant: 'bunny-love',
      },
      {
        id: 'stk_rom_bestie',
        packId: 'pack_love_romance',
        label: 'BESTIE',
        caption: 'True Friendship',
        emoji: '🫶',
        categories: ['friendship', 'love', 'happy'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'BESTIE!',
        accentColor: '#8B5CF6',
        sceneVariant: 'highfive',
      },
      {
        id: 'stk_rom_rose',
        packId: 'pack_love_romance',
        label: 'FOR YOU',
        caption: 'Romantic Rose',
        emoji: '🌹',
        categories: ['romantic', 'love'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'FOR YOU',
        accentColor: '#DC2626',
        sceneVariant: 'heart-pulse',
      },
      {
        id: 'stk_rom_broken',
        packId: 'pack_love_romance',
        label: 'HURTS',
        caption: 'Heartbroken',
        emoji: '💔',
        categories: ['sad', 'romantic'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'OUCH',
        accentColor: '#64748B',
        sceneVariant: 'raincloud',
      },
    ],
  },
  {
    id: 'pack_anime_chibi',
    name: 'Anime Chibi & Manga Vibes',
    author: 'Sakura Pixel',
    description: 'Vibrant animated anime chibi sparkles, shocked manga reactions, and kawaii energy.',
    categories: ['anime', 'cartoon', 'expressive', 'happy'],
    animated: true,
    defaultInstalled: false,
    coverColor: '#6366F1',
    stickers: [
      {
        id: 'stk_ani_nani',
        packId: 'pack_anime_chibi',
        label: 'NANI?!',
        caption: 'Anime Shock',
        emoji: '😲',
        categories: ['anime', 'funny', 'expressive'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'NANI?!',
        accentColor: '#6366F1',
        sceneVariant: 'anime-chibi',
      },
      {
        id: 'stk_ani_sugoi',
        packId: 'pack_anime_chibi',
        label: 'SUGOI!',
        caption: 'Starry Sparkle',
        emoji: '🤩',
        categories: ['anime', 'happy', 'cute'],
        animated: true,
        animationKind: 'sparkle',
        format: 'svg-transparent',
        badgeText: 'SUGOI ✨',
        accentColor: '#A855F7',
        sceneVariant: 'anime-spark',
      },
      {
        id: 'stk_ani_senpai',
        packId: 'pack_anime_chibi',
        label: 'UWU',
        caption: 'Anime Shy Blush',
        emoji: '🥺',
        categories: ['anime', 'cute', 'sad'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'UWU ♥',
        accentColor: '#EC4899',
        sceneVariant: 'anime-chibi',
      },
      {
        id: 'stk_ani_ganbatte',
        packId: 'pack_anime_chibi',
        label: 'FIGHTING!',
        caption: 'You Got This!',
        emoji: '💪',
        categories: ['anime', 'friendship', 'happy'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'GANBATTE!',
        accentColor: '#F97316',
        sceneVariant: 'anime-spark',
      },
      {
        id: 'stk_ani_yare',
        packId: 'pack_anime_chibi',
        label: 'SMIRK',
        caption: 'Manga Smirk',
        emoji: '😏',
        categories: ['anime', 'meme', 'cartoon'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'HEH.',
        accentColor: '#3B82F6',
        sceneVariant: 'anime-chibi',
      },
      {
        id: 'stk_ani_arigato',
        packId: 'pack_anime_chibi',
        label: 'ARIGATO',
        caption: 'Thank You!',
        emoji: '🙏',
        categories: ['anime', 'friendship', 'cute'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'ARIGATO!',
        accentColor: '#10B981',
        sceneVariant: 'anime-spark',
      },
    ],
  },
  {
    id: 'pack_meme_funny',
    name: 'Dank Memes & Cartoon Reactions',
    author: 'PulseMeme Lab',
    description: 'Hilarious meme templates, sarcastic eye-rolls, and cartoon reaction stickers.',
    categories: ['meme', 'funny', 'cartoon', 'expressive'],
    animated: true,
    defaultInstalled: false,
    coverColor: '#EA580C',
    stickers: [
      {
        id: 'stk_mem_deal',
        packId: 'pack_meme_funny',
        label: 'DEAL WITH IT',
        caption: 'Shades Drop',
        emoji: '😎',
        categories: ['meme', 'funny', 'cartoon'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'DEAL WITH IT',
        accentColor: '#1E293B',
        sceneVariant: 'meme-sunglasses',
      },
      {
        id: 'stk_mem_bruh',
        packId: 'pack_meme_funny',
        label: 'BRUH',
        caption: 'Eye Roll Bruh',
        emoji: '🙄',
        categories: ['meme', 'funny', 'expressive'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'BRUH...',
        accentColor: '#64748B',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_mem_mindblown',
        packId: 'pack_meme_funny',
        label: 'BIG BRAIN',
        caption: 'Mind Blown',
        emoji: '🤯',
        categories: ['meme', 'funny'],
        animated: true,
        animationKind: 'pulse',
        format: 'svg-transparent',
        badgeText: 'BIG BRAIN',
        accentColor: '#EA580C',
        sceneVariant: 'anime-spark',
      },
      {
        id: 'stk_mem_sus',
        packId: 'pack_meme_funny',
        label: 'SUS?!',
        caption: 'Side Eye',
        emoji: '🤨',
        categories: ['meme', 'funny', 'cartoon'],
        animated: true,
        animationKind: 'wiggle',
        format: 'svg-transparent',
        badgeText: 'SUS?',
        accentColor: '#7C3AED',
        sceneVariant: 'shiba-meme',
      },
      {
        id: 'stk_mem_clown',
        packId: 'pack_meme_funny',
        label: 'CLOWNING',
        caption: 'Funny Clown',
        emoji: '🤡',
        categories: ['meme', 'funny'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'HONK!',
        accentColor: '#EF4444',
        sceneVariant: 'touchwiz',
      },
      {
        id: 'stk_mem_100',
        packId: 'pack_meme_funny',
        label: 'NO CAP',
        caption: '100% Facts',
        emoji: '💯',
        categories: ['meme', 'happy'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'FACTS 💯',
        accentColor: '#DC2626',
        sceneVariant: 'touchwiz',
      },
    ],
  },
  {
    id: 'pack_daily_greetings',
    name: 'Good Morning & Good Night',
    author: 'PulseChat Studio',
    description: 'Warm Good Morning coffee, Good Night moonbeams, and daily friendship greetings.',
    categories: ['morning', 'night', 'friendship', 'cute'],
    animated: true,
    defaultInstalled: false,
    coverColor: '#0EA5E9',
    stickers: [
      {
        id: 'stk_day_gm_sun',
        packId: 'pack_daily_greetings',
        label: 'GOOD MORNING',
        caption: 'Bright Sunshine!',
        emoji: '☀️',
        categories: ['morning', 'happy'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'GOOD MORNING!',
        accentColor: '#F59E0B',
        sceneVariant: 'sunrise',
      },
      {
        id: 'stk_day_gm_cha',
        packId: 'pack_daily_greetings',
        label: 'MORNING CHA',
        caption: 'Tea & Coffee Time',
        emoji: '☕',
        categories: ['morning', 'friendship'],
        animated: true,
        animationKind: 'pulse',
        format: 'svg-transparent',
        badgeText: 'TEA TIME!',
        accentColor: '#0D9488',
        sceneVariant: 'sunrise',
      },
      {
        id: 'stk_day_gn_moon',
        packId: 'pack_daily_greetings',
        label: 'GOOD NIGHT',
        caption: 'Sweet Dreams',
        emoji: '🌙',
        categories: ['night', 'love', 'cute'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'GOOD NIGHT',
        accentColor: '#4F46E5',
        sceneVariant: 'moonlight',
      },
      {
        id: 'stk_day_gn_zzz',
        packId: 'pack_daily_greetings',
        label: 'SLEEPY ZZZ',
        caption: 'Time to Rest',
        emoji: '😴',
        categories: ['night', 'expressive'],
        animated: true,
        animationKind: 'pulse',
        format: 'svg-transparent',
        badgeText: 'SWEET DREAMS',
        accentColor: '#6366F1',
        sceneVariant: 'moonlight',
      },
      {
        id: 'stk_day_highfive',
        packId: 'pack_daily_greetings',
        label: 'TEAMWORK',
        caption: 'Best Friends High-Five',
        emoji: '🙌',
        categories: ['friendship', 'happy'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'HIGH FIVE!',
        accentColor: '#059669',
        sceneVariant: 'highfive',
      },
    ],
  },
  {
    id: 'pack_celebrate_festival',
    name: 'Birthday & Festival Joy',
    author: 'Dhaka Creative',
    description: 'Birthday cakes, Eid & Pohela Boishakh lanterns, fireworks, and celebration cheer.',
    categories: ['birthday', 'festival', 'happy', 'friendship'],
    animated: true,
    defaultInstalled: false,
    coverColor: '#006A4E',
    stickers: [
      {
        id: 'stk_cel_bday',
        packId: 'pack_celebrate_festival',
        label: 'HAPPY BDAY!',
        caption: 'Make a Wish!',
        emoji: '🎂',
        categories: ['birthday', 'happy'],
        animated: true,
        animationKind: 'bounce',
        format: 'svg-transparent',
        badgeText: 'HAPPY BDAY!',
        accentColor: '#EC4899',
        sceneVariant: 'cake',
      },
      {
        id: 'stk_cel_party',
        packId: 'pack_celebrate_festival',
        label: 'PARTY!',
        caption: 'Confetti Celebration',
        emoji: '🥳',
        categories: ['birthday', 'festival', 'happy'],
        animated: true,
        animationKind: 'sparkle',
        format: 'svg-transparent',
        badgeText: 'CONGRATS!',
        accentColor: '#8B5CF6',
        sceneVariant: 'cake',
      },
      {
        id: 'stk_cel_eid',
        packId: 'pack_celebrate_festival',
        label: 'EID MUBARAK',
        caption: 'Eid Mubarak Lantern',
        emoji: '🏮',
        categories: ['festival', 'friendship', 'love'],
        animated: true,
        animationKind: 'float',
        format: 'svg-transparent',
        badgeText: 'EID MUBARAK',
        accentColor: '#006A4E',
        sceneVariant: 'lantern',
      },
      {
        id: 'stk_cel_fireworks',
        packId: 'pack_celebrate_festival',
        label: 'FESTIVAL!',
        caption: 'Shubho Utshob',
        emoji: '🎆',
        categories: ['festival', 'birthday', 'happy'],
        animated: true,
        animationKind: 'sparkle',
        format: 'svg-transparent',
        badgeText: 'CELEBRATE!',
        accentColor: '#F59E0B',
        sceneVariant: 'lantern',
      },
      {
        id: 'stk_cel_bd',
        packId: 'pack_celebrate_festival',
        label: 'BANGLADESH',
        caption: 'Shonar Bangla',
        emoji: '🇧🇩',
        categories: ['festival', 'friendship'],
        animated: false,
        animationKind: 'none',
        format: 'svg-transparent',
        badgeText: 'DHAKA ♥',
        accentColor: '#006A4E',
        sceneVariant: 'lantern',
      },
    ],
  },
];

const VALID_CATEGORIES = new Set<StickerCategoryId>(STICKER_CATEGORIES.map((c) => c.id));
const VALID_ANIMATIONS = new Set<StickerAnimationKind>(['none', 'bounce', 'pulse', 'wiggle', 'float', 'sparkle']);
const VALID_FORMATS = new Set<StickerFormat>(['svg-transparent', 'png', 'webp']);

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 900) return false;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/gifs/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function exportStickerPackJson(pack: StickerPack): string {
  const payload = {
    schema: 'pulsechat-sticker-pack-v1',
    id: pack.id,
    name: pack.name,
    author: pack.author,
    description: pack.description,
    categories: pack.categories,
    animated: pack.animated,
    coverColor: pack.coverColor,
    stickers: pack.stickers.map((s) => ({
      id: s.id,
      label: s.label,
      caption: s.caption,
      emoji: s.emoji,
      categories: s.categories,
      animated: s.animated,
      animationKind: s.animationKind,
      format: s.format,
      badgeText: s.badgeText,
      accentColor: s.accentColor,
      ...(s.imageUrl && isSafeMediaUrl(s.imageUrl) ? { imageUrl: s.imageUrl } : {}),
      ...(s.sceneVariant ? { sceneVariant: s.sceneVariant } : {}),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedStickerPack(rawJson: string): StickerPack {
  if (!rawJson || rawJson.length > 250_000) {
    throw new Error('Sticker pack JSON is empty or too large (max 250 KB).');
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid sticker pack JSON syntax.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid sticker pack object.');
  }

  const name = typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 60) : '';
  if (!name) throw new Error('Sticker pack must include a name.');

  const rawStickers = Array.isArray(parsed.stickers) ? parsed.stickers.slice(0, 24) : [];
  if (rawStickers.length === 0) {
    throw new Error('Sticker pack must include at least 1 sticker.');
  }

  const packId =
    typeof parsed.id === 'string' && /^[a-zA-Z0-9_\-]{3,64}$/.test(parsed.id)
      ? parsed.id
      : `pack_custom_${Date.now()}`;

  const rawPackCats = Array.isArray(parsed.categories)
    ? parsed.categories.filter((c): c is StickerCategoryId => typeof c === 'string' && VALID_CATEGORIES.has(c as StickerCategoryId))
    : [];
  const categories: StickerCategoryId[] = rawPackCats.length > 0 ? rawPackCats : ['cute'];

  const stickers: StickerItem[] = rawStickers.map((entry, idx) => {
    const s = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const label = typeof s.label === 'string' && s.label.trim() ? s.label.trim().slice(0, 24) : `Sticker ${idx + 1}`;
    const emoji = typeof s.emoji === 'string' && s.emoji.trim() ? s.emoji.trim().slice(0, 8) : '😊';
    const animKind =
      typeof s.animationKind === 'string' && VALID_ANIMATIONS.has(s.animationKind as StickerAnimationKind)
        ? (s.animationKind as StickerAnimationKind)
        : 'none';
    const format =
      typeof s.format === 'string' && VALID_FORMATS.has(s.format as StickerFormat)
        ? (s.format as StickerFormat)
        : 'svg-transparent';
    const rawCats = Array.isArray(s.categories)
      ? s.categories.filter((c): c is StickerCategoryId => typeof c === 'string' && VALID_CATEGORIES.has(c as StickerCategoryId))
      : [];
    const imageUrl =
      typeof s.imageUrl === 'string' && isSafeMediaUrl(s.imageUrl) ? s.imageUrl.trim() : undefined;
    const accentColor =
      typeof s.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)
        ? s.accentColor
        : '#00a884';

    return {
      id:
        typeof s.id === 'string' && /^[a-zA-Z0-9_\-]{3,64}$/.test(s.id)
          ? s.id
          : `${packId}_stk_${idx + 1}`,
      packId,
      label,
      caption: typeof s.caption === 'string' && s.caption.trim() ? s.caption.trim().slice(0, 60) : label,
      emoji,
      categories: rawCats.length > 0 ? rawCats : categories,
      animated: Boolean(s.animated) || animKind !== 'none',
      animationKind: animKind,
      format,
      badgeText: typeof s.badgeText === 'string' ? s.badgeText.trim().slice(0, 20) : label,
      accentColor,
      imageUrl,
      sceneVariant:
        typeof s.sceneVariant === 'string'
          ? (s.sceneVariant as StickerItem['sceneVariant'])
          : 'touchwiz',
    };
  });

  return {
    id: packId,
    name,
    author: typeof parsed.author === 'string' && parsed.author.trim() ? parsed.author.trim().slice(0, 40) : 'Custom Creator',
    description:
      typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim().slice(0, 140)
        : 'Personal PulseChat sticker pack',
    categories,
    animated: stickers.some((st) => st.animated),
    defaultInstalled: true,
    coverColor:
      typeof parsed.coverColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.coverColor)
        ? parsed.coverColor
        : '#00a884',
    isCustom: true,
    stickers,
  };
}

export function buildPackShareUrl(origin: string, pack: StickerPack): string {
  const compact = {
    id: pack.id,
    name: pack.name,
    author: pack.author,
    description: pack.description,
    categories: pack.categories.slice(0, 3),
    coverColor: pack.coverColor,
    stickers: pack.stickers.slice(0, 8).map((s) => ({
      id: s.id,
      label: s.label,
      caption: s.caption,
      emoji: s.emoji,
      categories: s.categories.slice(0, 2),
      animated: s.animated,
      animationKind: s.animationKind,
      format: s.format,
      badgeText: s.badgeText,
      accentColor: s.accentColor,
      ...(s.imageUrl && isSafeMediaUrl(s.imageUrl) ? { imageUrl: s.imageUrl } : {}),
      ...(s.sceneVariant ? { sceneVariant: s.sceneVariant } : {}),
    })),
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${origin.replace(/\/$/, '')}/?stickerPack=${b64}`;
}

export function decodeSharedPackParam(param: string): StickerPack | null {
  try {
    const clean = param.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return parseImportedStickerPack(json);
  } catch {
    return null;
  }
}
