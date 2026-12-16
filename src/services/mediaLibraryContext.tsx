import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FREE_STICKER_PACKS,
  type StickerAnimationKind,
  type StickerCategoryId,
  type StickerFormat,
  type StickerItem,
  type StickerPack,
} from '../data/stickerPacks';
import type { GifLoopEntry, SkinToneModifier } from '../data/note7Emojis';
import type { MediaPreferences, StoredGifBookmark } from '../types/chat';
import { saveMediaPreferences, subscribeMediaPreferences } from './firebaseClient';

const STORAGE_KEY = 'pulsechat_media_prefs_v1';

const DEFAULT_PREFS: MediaPreferences = {
  recentEmojis: ['😂', '😍', '👍', '❤️', '🔥', '🇧🇩', '😎', '🙏'],
  frequentEmojiCounts: { '😂': 6, '❤️': 5, '👍': 4, '🇧🇩': 3, '😍': 3 },
  favoriteEmojis: ['❤️', '😂', '👍', '🔥', '🇧🇩', '✨'],
  recentStickers: ['stk_tw_lol', 'stk_ani_kitty', 'stk_rom_hearts'],
  favoriteStickers: ['stk_tw_lol', 'stk_rom_hearts'],
  recentGifs: [],
  favoriteGifs: [],
  installedPackIds: FREE_STICKER_PACKS.filter((p) => p.defaultInstalled).map((p) => p.id),
  customPacks: [],
  skinTone: '',
};

function loadLocalPrefs(): MediaPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<MediaPreferences>;
    return {
      recentEmojis: Array.isArray(parsed.recentEmojis) ? parsed.recentEmojis : DEFAULT_PREFS.recentEmojis,
      frequentEmojiCounts:
        parsed.frequentEmojiCounts && typeof parsed.frequentEmojiCounts === 'object'
          ? parsed.frequentEmojiCounts
          : DEFAULT_PREFS.frequentEmojiCounts,
      favoriteEmojis: Array.isArray(parsed.favoriteEmojis)
        ? parsed.favoriteEmojis
        : DEFAULT_PREFS.favoriteEmojis,
      recentStickers: Array.isArray(parsed.recentStickers)
        ? parsed.recentStickers
        : DEFAULT_PREFS.recentStickers,
      favoriteStickers: Array.isArray(parsed.favoriteStickers)
        ? parsed.favoriteStickers
        : DEFAULT_PREFS.favoriteStickers,
      recentGifs: Array.isArray(parsed.recentGifs) ? parsed.recentGifs : [],
      favoriteGifs: Array.isArray(parsed.favoriteGifs) ? parsed.favoriteGifs : [],
      installedPackIds: Array.isArray(parsed.installedPackIds)
        ? parsed.installedPackIds
        : DEFAULT_PREFS.installedPackIds,
      customPacks: Array.isArray(parsed.customPacks) ? parsed.customPacks : [],
      skinTone: typeof parsed.skinTone === 'string' ? parsed.skinTone : '',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function toStickerPack(raw: MediaPreferences['customPacks'][number]): StickerPack {
  return {
    id: raw.id,
    name: raw.name,
    author: raw.author,
    description: raw.description,
    categories: (raw.categories || ['cute']) as StickerCategoryId[],
    animated: raw.stickers.some((s) => s.animated),
    defaultInstalled: true,
    coverColor: raw.coverColor || '#00a884',
    isCustom: true,
    stickers: raw.stickers.map((s) => ({
      id: s.id,
      packId: raw.id,
      label: s.label,
      caption: s.caption,
      emoji: s.emoji,
      categories: (s.categories || ['cute']) as StickerCategoryId[],
      animated: Boolean(s.animated),
      animationKind: (s.animationKind || 'none') as StickerAnimationKind,
      format: (s.format || 'png') as StickerFormat,
      badgeText: s.badgeText,
      accentColor: s.accentColor || '#00a884',
      imageUrl: s.imageUrl,
      sceneVariant: (s.sceneVariant as StickerItem['sceneVariant']) || 'touchwiz',
    })),
  };
}

function toStoredCustomPack(pack: StickerPack): MediaPreferences['customPacks'][number] {
  return {
    id: pack.id,
    name: pack.name,
    author: pack.author,
    description: pack.description,
    categories: pack.categories,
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
      ...(s.badgeText ? { badgeText: s.badgeText } : {}),
      accentColor: s.accentColor,
      ...(s.imageUrl ? { imageUrl: s.imageUrl } : {}),
      ...(s.sceneVariant ? { sceneVariant: s.sceneVariant } : {}),
    })),
  };
}

export function gifToBookmark(gif: GifLoopEntry): StoredGifBookmark {
  return {
    id: gif.id,
    title: gif.title,
    caption: gif.caption,
    emoji: gif.emoji,
    url: gif.url,
    previewUrl: gif.previewUrl,
    source: gif.source,
  };
}

export function bookmarkToGif(bm: StoredGifBookmark): GifLoopEntry {
  return {
    id: bm.id,
    title: bm.title,
    keywords: [bm.title.toLowerCase()],
    category: 'trending',
    emoji: bm.emoji,
    caption: bm.caption,
    url: bm.url,
    previewUrl: bm.previewUrl,
    animationClass: 'animate-pulse',
    bgClass: 'from-slate-700 to-slate-900',
    source: bm.source,
  };
}

interface MediaLibraryContextValue {
  prefs: MediaPreferences;
  allPacks: StickerPack[];
  installedPacks: StickerPack[];
  stickerById: Map<string, StickerItem>;
  recordEmojiUse: (emojiChar: string) => void;
  toggleFavoriteEmoji: (emojiChar: string) => void;
  setSkinTone: (tone: SkinToneModifier) => void;
  recordStickerUse: (stickerId: string) => void;
  toggleFavoriteSticker: (stickerId: string) => void;
  recordGifUse: (gif: GifLoopEntry) => void;
  toggleFavoriteGif: (gif: GifLoopEntry) => void;
  installPack: (packId: string) => void;
  uninstallPack: (packId: string) => void;
  saveCustomPack: (pack: StickerPack) => void;
  deleteCustomPack: (packId: string) => void;
}

const MediaLibraryContext = createContext<MediaLibraryContextValue | null>(null);

export const MediaLibraryProvider: React.FC<{
  firebaseUser: User | null;
  children: React.ReactNode;
}> = ({ firebaseUser, children }) => {
  const [prefs, setPrefs] = useState<MediaPreferences>(loadLocalPrefs);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uidRef = useRef<string | null>(null);
  uidRef.current = firebaseUser?.uid ?? null;

  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeMediaPreferences(firebaseUser.uid, (remote) => {
      if (!remote) return;
      setPrefs((prev) => {
        const merged: MediaPreferences = {
          recentEmojis: remote.recentEmojis ?? prev.recentEmojis,
          frequentEmojiCounts: remote.frequentEmojiCounts ?? prev.frequentEmojiCounts,
          favoriteEmojis: remote.favoriteEmojis ?? prev.favoriteEmojis,
          recentStickers: remote.recentStickers ?? prev.recentStickers,
          favoriteStickers: remote.favoriteStickers ?? prev.favoriteStickers,
          recentGifs: remote.recentGifs ?? prev.recentGifs,
          favoriteGifs: remote.favoriteGifs ?? prev.favoriteGifs,
          installedPackIds: remote.installedPackIds ?? prev.installedPackIds,
          customPacks: remote.customPacks ?? prev.customPacks,
          skinTone: remote.skinTone ?? prev.skinTone,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      });
    });
  }, [firebaseUser?.uid]);

  const updatePrefs = useCallback((updater: (prev: MediaPreferences) => MediaPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      const activeUid = uidRef.current;
      if (activeUid) {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          void saveMediaPreferences(activeUid, next).catch(() => {});
        }, 450);
      }
      return next;
    });
  }, []);

  const recordEmojiUse = useCallback(
    (emojiChar: string) => {
      updatePrefs((prev) => ({
        ...prev,
        recentEmojis: [emojiChar, ...prev.recentEmojis.filter((x) => x !== emojiChar)].slice(0, 36),
        frequentEmojiCounts: {
          ...prev.frequentEmojiCounts,
          [emojiChar]: (prev.frequentEmojiCounts[emojiChar] || 0) + 1,
        },
      }));
    },
    [updatePrefs]
  );

  const toggleFavoriteEmoji = useCallback(
    (emojiChar: string) => {
      updatePrefs((prev) => ({
        ...prev,
        favoriteEmojis: prev.favoriteEmojis.includes(emojiChar)
          ? prev.favoriteEmojis.filter((x) => x !== emojiChar)
          : [emojiChar, ...prev.favoriteEmojis].slice(0, 48),
      }));
    },
    [updatePrefs]
  );

  const setSkinTone = useCallback(
    (tone: SkinToneModifier) => {
      updatePrefs((prev) => ({ ...prev, skinTone: tone }));
    },
    [updatePrefs]
  );

  const recordStickerUse = useCallback(
    (stickerId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        recentStickers: [stickerId, ...prev.recentStickers.filter((x) => x !== stickerId)].slice(0, 28),
      }));
    },
    [updatePrefs]
  );

  const toggleFavoriteSticker = useCallback(
    (stickerId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        favoriteStickers: prev.favoriteStickers.includes(stickerId)
          ? prev.favoriteStickers.filter((x) => x !== stickerId)
          : [stickerId, ...prev.favoriteStickers].slice(0, 48),
      }));
    },
    [updatePrefs]
  );

  const recordGifUse = useCallback(
    (gif: GifLoopEntry) => {
      const bm = gifToBookmark(gif);
      updatePrefs((prev) => ({
        ...prev,
        recentGifs: [bm, ...prev.recentGifs.filter((x) => x.id !== bm.id)].slice(0, 24),
      }));
    },
    [updatePrefs]
  );

  const toggleFavoriteGif = useCallback(
    (gif: GifLoopEntry) => {
      const bm = gifToBookmark(gif);
      updatePrefs((prev) => ({
        ...prev,
        favoriteGifs: prev.favoriteGifs.some((x) => x.id === bm.id)
          ? prev.favoriteGifs.filter((x) => x.id !== bm.id)
          : [bm, ...prev.favoriteGifs].slice(0, 32),
      }));
    },
    [updatePrefs]
  );

  const installPack = useCallback(
    (packId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        installedPackIds: prev.installedPackIds.includes(packId)
          ? prev.installedPackIds
          : [packId, ...prev.installedPackIds],
      }));
    },
    [updatePrefs]
  );

  const uninstallPack = useCallback(
    (packId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        installedPackIds: prev.installedPackIds.filter((id) => id !== packId),
      }));
    },
    [updatePrefs]
  );

  const saveCustomPack = useCallback(
    (pack: StickerPack) => {
      const stored = toStoredCustomPack(pack);
      updatePrefs((prev) => {
        const exists = prev.customPacks.some((p) => p.id === stored.id);
        const nextCustom = exists
          ? prev.customPacks.map((p) => (p.id === stored.id ? stored : p))
          : [stored, ...prev.customPacks].slice(0, 12);
        const nextInstalled = prev.installedPackIds.includes(stored.id)
          ? prev.installedPackIds
          : [stored.id, ...prev.installedPackIds];
        return {
          ...prev,
          customPacks: nextCustom,
          installedPackIds: nextInstalled,
        };
      });
    },
    [updatePrefs]
  );

  const deleteCustomPack = useCallback(
    (packId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        customPacks: prev.customPacks.filter((p) => p.id !== packId),
        installedPackIds: prev.installedPackIds.filter((id) => id !== packId),
      }));
    },
    [updatePrefs]
  );

  const allPacks = useMemo(() => {
    const customConverted = prefs.customPacks.map(toStickerPack);
    return [...customConverted, ...FREE_STICKER_PACKS];
  }, [prefs.customPacks]);

  const installedPacks = useMemo(() => {
    const installedSet = new Set(prefs.installedPackIds);
    return allPacks.filter((p) => installedSet.has(p.id));
  }, [allPacks, prefs.installedPackIds]);

  const stickerById = useMemo(() => {
    const map = new Map<string, StickerItem>();
    for (const pack of allPacks) {
      for (const s of pack.stickers) {
        map.set(s.id, s);
      }
    }
    return map;
  }, [allPacks]);

  const value: MediaLibraryContextValue = {
    prefs,
    allPacks,
    installedPacks,
    stickerById,
    recordEmojiUse,
    toggleFavoriteEmoji,
    setSkinTone,
    recordStickerUse,
    toggleFavoriteSticker,
    recordGifUse,
    toggleFavoriteGif,
    installPack,
    uninstallPack,
    saveCustomPack,
    deleteCustomPack,
  };

  return <MediaLibraryContext.Provider value={value}>{children}</MediaLibraryContext.Provider>;
};

export function useMediaLibrary(): MediaLibraryContextValue {
  const ctx = useContext(MediaLibraryContext);
  if (!ctx) {
    throw new Error('useMediaLibrary must be used inside MediaLibraryProvider');
  }
  return ctx;
}
