import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Info,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  applySkinTone,
  EMOJI_CATEGORIES,
  filterLocalSampleGifs,
  GIF_CATEGORIES,
  NOTE7_EMOJI_CATALOG,
  searchNote7Emojis,
  SKIN_TONE_OPTIONS,
  type EmojiCategoryId,
  type GifCategoryId,
  type GifLoopEntry,
  type SkinToneModifier,
} from '../../data/note7Emojis';
import type { StickerItem, StickerPack } from '../../data/stickerPacks';
import { fetchTrendingGifs, searchGifs } from '../../services/mediaApi';
import { bookmarkToGif, useMediaLibrary } from '../../services/mediaLibraryContext';
import { sanitizeMediaUrl } from '../../utils/platform';
import { Note7EmojiGlyph } from './Note7EmojiGlyph';
import { StickerGraphic } from './StickerGraphic';

type PickerTab = 'emoji' | 'sticker' | 'gif';

interface EmojiMediaPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (sticker: StickerItem, caption?: string) => void;
  onSelectGif: (gif: GifLoopEntry, caption?: string) => void;
  onOpenStickerStore: () => void;
  onOpenStickerCreator: (pack?: StickerPack | null) => void;
  onClose: () => void;
  compact?: boolean;
}

export const EmojiMediaPicker: React.FC<EmojiMediaPickerProps> = ({
  onSelectEmoji,
  onSelectSticker,
  onSelectGif,
  onOpenStickerStore,
  onOpenStickerCreator,
  onClose,
  compact = false,
}) => {
  const {
    prefs,
    installedPacks,
    stickerById,
    recordEmojiUse,
    toggleFavoriteEmoji,
    setSkinTone,
    recordStickerUse,
    toggleFavoriteSticker,
    recordGifUse,
    toggleFavoriteGif,
  } = useMediaLibrary();

  const [activeTab, setActiveTab] = useState<PickerTab>('emoji');
  const [activeCategory, setActiveCategory] = useState<EmojiCategoryId>('smileys');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteMode, setFavoriteMode] = useState(false);

  // Stickers state
  const [stickerFilter, setStickerFilter] = useState<'recent' | 'favorites' | string>(
    installedPacks[0]?.id || 'recent'
  );
  const [previewSticker, setPreviewSticker] = useState<StickerItem | null>(null);

  // GIFs state
  const [gifFilter, setGifFilter] = useState<GifCategoryId | 'recent' | 'favorites'>('trending');
  const [gifResults, setGifResults] = useState<GifLoopEntry[]>([]);
  const [gifNotice, setGifNotice] = useState<string | null>(null);
  const [gifOnlineAvailable, setGifOnlineAvailable] = useState(false);
  const [gifLoading, setGifLoading] = useState(false);
  const [previewGif, setPreviewGif] = useState<GifLoopEntry | null>(null);
  const [previewCaption, setPreviewCaption] = useState('');

  const skinTone = (prefs.skinTone || '') as SkinToneModifier;

  // Fetch live GIPHY trending/search GIFs (with local fallback) when on GIF tab
  useEffect(() => {
    if (activeTab !== 'gif') return;
    const trimmedQuery = searchQuery.trim().toLowerCase();

    if (gifFilter === 'recent') {
      const items = prefs.recentGifs.map(bookmarkToGif);
      setGifResults(
        trimmedQuery
          ? items.filter(
              (g) =>
                g.title.toLowerCase().includes(trimmedQuery) ||
                g.caption.toLowerCase().includes(trimmedQuery)
            )
          : items
      );
      setGifNotice(null);
      setGifLoading(false);
      return;
    }
    if (gifFilter === 'favorites') {
      const items = prefs.favoriteGifs.map(bookmarkToGif);
      setGifResults(
        trimmedQuery
          ? items.filter(
              (g) =>
                g.title.toLowerCase().includes(trimmedQuery) ||
                g.caption.toLowerCase().includes(trimmedQuery)
            )
          : items
      );
      setGifNotice(null);
      setGifLoading(false);
      return;
    }

    let cancelled = false;
    const runFetch = async () => {
      setGifLoading(true);
      try {
        const res = searchQuery.trim()
          ? await searchGifs(searchQuery.trim(), gifFilter === 'trending' ? '' : gifFilter, 24)
          : await fetchTrendingGifs(gifFilter, 24);
        if (!cancelled) {
          setGifResults(res.gifs);
          setGifNotice(res.notice);
          setGifOnlineAvailable(res.onlineAvailable);
        }
      } catch {
        if (!cancelled) {
          setGifNotice(
            'Online GIF search is unavailable. Showing built-in free local GIF collection.'
          );
          setGifOnlineAvailable(false);
          setGifResults(
            filterLocalSampleGifs(searchQuery.trim(), gifFilter === 'trending' ? '' : gifFilter)
          );
        }
      } finally {
        if (!cancelled) setGifLoading(false);
      }
    };

    if (!searchQuery.trim()) {
      void runFetch();
      return () => {
        cancelled = true;
      };
    }

    const timer = setTimeout(() => {
      void runFetch();
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, gifFilter, searchQuery, prefs.recentGifs, prefs.favoriteGifs]);

  const frequentEmojis = useMemo(() => {
    return Object.entries(prefs.frequentEmojiCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([char]) => char)
      .slice(0, 32);
  }, [prefs.frequentEmojiCounts]);

  const displayedEmojis = useMemo(() => {
    if (searchQuery.trim()) {
      return searchNote7Emojis(searchQuery).map((item) => ({
        key: item.char,
        char: applySkinTone(item.char, item.supportsSkinTone, skinTone),
        name: item.name,
      }));
    }
    if (activeCategory === 'recent') {
      return prefs.recentEmojis.map((char, i) => ({ key: `rec_${i}_${char}`, char, name: char }));
    }
    if (activeCategory === 'frequent') {
      return frequentEmojis.map((char, i) => ({ key: `freq_${i}_${char}`, char, name: char }));
    }
    if (activeCategory === 'favorites') {
      return prefs.favoriteEmojis.map((char, i) => ({ key: `fav_${i}_${char}`, char, name: char }));
    }
    return NOTE7_EMOJI_CATALOG.filter((item) => item.category === activeCategory).map((item) => ({
      key: item.char,
      char: applySkinTone(item.char, item.supportsSkinTone, skinTone),
      name: item.name,
    }));
  }, [searchQuery, activeCategory, prefs.recentEmojis, frequentEmojis, prefs.favoriteEmojis, skinTone]);

  const displayedStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const results: StickerItem[] = [];
      for (const pack of installedPacks) {
        for (const s of pack.stickers) {
          if (
            s.label.toLowerCase().includes(q) ||
            s.caption.toLowerCase().includes(q) ||
            s.categories.some((c) => c.includes(q))
          ) {
            results.push(s);
          }
        }
      }
      return results;
    }

    if (stickerFilter === 'recent') {
      return prefs.recentStickers
        .map((id) => stickerById.get(id))
        .filter((s): s is StickerItem => Boolean(s));
    }
    if (stickerFilter === 'favorites') {
      return prefs.favoriteStickers
        .map((id) => stickerById.get(id))
        .filter((s): s is StickerItem => Boolean(s));
    }
    const pack = installedPacks.find((p) => p.id === stickerFilter) || installedPacks[0];
    return pack ? pack.stickers : [];
  }, [searchQuery, stickerFilter, installedPacks, prefs.recentStickers, prefs.favoriteStickers, stickerById]);

  const handlePickEmoji = (char: string) => {
    if (favoriteMode) {
      toggleFavoriteEmoji(char);
      return;
    }
    recordEmojiUse(char);
    onSelectEmoji(char);
  };

  const handleConfirmSendPreview = () => {
    if (previewSticker) {
      recordStickerUse(previewSticker.id);
      onSelectSticker(previewSticker, previewCaption.trim() || undefined);
      setPreviewSticker(null);
      setPreviewCaption('');
      return;
    }
    if (previewGif) {
      recordGifUse(previewGif);
      onSelectGif(previewGif, previewCaption.trim() || undefined);
      setPreviewGif(null);
      setPreviewCaption('');
    }
  };

  const isPreviewFav = previewSticker
    ? prefs.favoriteStickers.includes(previewSticker.id)
    : previewGif
      ? prefs.favoriteGifs.some((g) => g.id === previewGif.id)
      : false;

  return (
    <div
      data-testid="emoji-media-picker"
      className={`w-full bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#d1d7db] dark:border-[#2a3942] flex flex-col relative ${
        compact ? 'h-[300px]' : 'h-[350px]'
      }`}
    >
      {/* Top Bar: Search + Segmented WhatsApp Tabs + Close */}
      <div className="px-3 py-2 flex items-center gap-2 border-b border-[#e2e8ec] dark:border-[#2a3942]">
        <div className="flex items-center bg-white dark:bg-[#2a3942] rounded-lg px-2.5 py-1 flex-1 gap-1.5 border border-[#e9edef] dark:border-transparent">
          <Search className="w-3.5 h-3.5 text-[#54656f] dark:text-[#8696a0] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'gif'
                ? 'Search GIFs...'
                : activeTab === 'sticker'
                  ? 'Search installed stickers...'
                  : 'Search emoji...'
            }
            className="w-full min-w-0 bg-transparent text-[13px] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] dark:placeholder:text-[#8696a0] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[#54656f] hover:text-[#111b21] dark:text-[#8696a0]"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* WhatsApp Emoji / GIF / Stickers Tabs */}
        <div className="flex items-center bg-[#e9edef] dark:bg-[#111b21] rounded-lg p-0.5 text-[12px] font-medium shrink-0">
          {(['emoji', 'gif', 'sticker'] as PickerTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setPreviewSticker(null);
                setPreviewGif(null);
                setSearchQuery('');
                setActiveTab(tab);
              }}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                activeTab === tab
                  ? 'bg-white dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884] shadow-xs'
                  : 'text-[#54656f] dark:text-[#8696a0]'
              }`}
            >
              {tab === 'gif' ? 'GIF' : tab === 'sticker' ? 'Stickers' : 'Emoji'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full text-[#54656f] dark:text-[#8696a0] hover:bg-black/5 dark:hover:bg-white/10"
          aria-label="Close emoji picker"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-navigation bar per tab */}
      {activeTab === 'emoji' && (
        <div className="px-2.5 py-1.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 border-b border-[#e2e8ec] dark:border-[#2a3942] bg-[#f7f8fa] dark:bg-[#1b272e]">
          <div className="flex items-center gap-0.5 overflow-x-auto wa-scrollbar max-w-full">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                title={cat.label}
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory(cat.id);
                }}
                className={`w-7 h-7 shrink-0 rounded-md flex items-center justify-center text-[15px] transition-colors ${
                  !searchQuery && activeCategory === cat.id
                    ? 'bg-[#d9fdd3] dark:bg-[#005c4b] ring-1 ring-[#00a884]/40'
                    : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-80 hover:opacity-100'
                }`}
              >
                <Note7EmojiGlyph emoji={cat.icon} size={18} />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => setFavoriteMode((v) => !v)}
              title="Pin/unpin favorite emojis"
              className={`px-2 py-0.5 rounded text-[11px] flex items-center gap-1 border ${
                favoriteMode
                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-400'
                  : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#8696a0] border-[#d1d7db] dark:border-[#3b4a54]'
              }`}
            >
              <Star className="w-3 h-3" />
              <span>{favoriteMode ? 'Pinning' : 'Fav'}</span>
            </button>

            <div className="flex items-center gap-1 bg-white dark:bg-[#2a3942] px-1.5 py-0.5 rounded border border-[#d1d7db] dark:border-[#3b4a54]">
              {SKIN_TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  title={`Skin tone: ${opt.label}`}
                  onClick={() => setSkinTone(opt.modifier)}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    skinTone === opt.modifier ? 'ring-2 ring-[#00a884] scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: opt.swatchHex }}
                  aria-label={`Skin tone ${opt.label}`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sticker' && (
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 border-b border-[#e2e8ec] dark:border-[#2a3942] bg-[#f7f8fa] dark:bg-[#1b272e]">
          <div className="flex items-center gap-1 overflow-x-auto wa-scrollbar flex-1">
            <button
              type="button"
              title="Recent stickers"
              onClick={() => setStickerFilter('recent')}
              className={`p-1.5 rounded-md shrink-0 ${
                stickerFilter === 'recent'
                  ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069]'
                  : 'text-[#54656f] dark:text-[#8696a0] hover:bg-black/5'
              }`}
            >
              <Clock size={15} />
            </button>
            <button
              type="button"
              title="Favorite stickers"
              onClick={() => setStickerFilter('favorites')}
              className={`p-1.5 rounded-md shrink-0 ${
                stickerFilter === 'favorites'
                  ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069]'
                  : 'text-[#54656f] dark:text-[#8696a0] hover:bg-black/5'
              }`}
            >
              <Star size={15} />
            </button>
            {installedPacks.map((pack) => (
              <button
                key={pack.id}
                type="button"
                title={pack.name}
                onClick={() => {
                  setSearchQuery('');
                  setStickerFilter(pack.id);
                }}
                className={`px-2 py-1 rounded-md text-[11.5px] font-medium shrink-0 flex items-center gap-1 ${
                  stickerFilter === pack.id && !searchQuery
                    ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069] dark:text-[#00a884]'
                    : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
                }`}
              >
                <span>{pack.stickers[0]?.emoji || '🎨'}</span>
                <span className="max-w-[82px] truncate">{pack.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenStickerCreator(null)}
              title="Create custom sticker"
              className="px-2 py-1 rounded-md bg-white dark:bg-[#2a3942] border border-[#d1d7db] dark:border-[#3b4a54] text-[11.5px] font-medium flex items-center gap-1 hover:bg-[#f5f6f6]"
            >
              <Plus size={13} className="text-[#00a884]" />
              <span className="hidden sm:inline">Create</span>
            </button>
            <button
              type="button"
              onClick={onOpenStickerStore}
              title="Open Free Sticker Store"
              className="px-2.5 py-1 rounded-md bg-[#00a884] text-white text-[11.5px] font-semibold flex items-center gap-1 hover:bg-[#008f6f]"
            >
              <Store size={13} />
              <span>Store</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'gif' && (
        <div className="px-2.5 py-1.5 flex items-center gap-1 overflow-x-auto wa-scrollbar border-b border-[#e2e8ec] dark:border-[#2a3942] bg-[#f7f8fa] dark:bg-[#1b272e]">
          <button
            type="button"
            onClick={() => setGifFilter('recent')}
            className={`px-2 py-1 rounded-md text-[11.5px] font-medium shrink-0 flex items-center gap-1 ${
              gifFilter === 'recent'
                ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069]'
                : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
            }`}
          >
            <Clock size={12} />
            <span>Recent</span>
          </button>
          <button
            type="button"
            onClick={() => setGifFilter('favorites')}
            className={`px-2 py-1 rounded-md text-[11.5px] font-medium shrink-0 flex items-center gap-1 ${
              gifFilter === 'favorites'
                ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069]'
                : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
            }`}
          >
            <Star size={12} />
            <span>Favorites</span>
          </button>
          {GIF_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setGifFilter(cat.id)}
              className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium shrink-0 ${
                gifFilter === cat.id
                  ? 'bg-[#00a884] text-white'
                  : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {/* Preview-Before-Sending Overlay */}
      {(previewSticker || previewGif) && (
        <div
          data-testid="media-send-preview"
          className="absolute inset-x-0 bottom-0 top-[44px] z-20 bg-[#f0f2f5]/95 dark:bg-[#111b21]/95 backdrop-blur-sm p-3 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-[#008069] dark:text-[#00a884] flex items-center gap-1.5">
              <Sparkles size={14} />
              <span>Preview before sending</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (previewSticker) toggleFavoriteSticker(previewSticker.id);
                  else if (previewGif) toggleFavoriteGif(previewGif);
                }}
                className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium flex items-center gap-1 border ${
                  isPreviewFav
                    ? 'bg-amber-100 border-amber-400 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                    : 'bg-white dark:bg-[#202c33] border-[#d1d7db] dark:border-[#3b4a54]'
                }`}
              >
                <Star size={12} fill={isPreviewFav ? 'currentColor' : 'none'} />
                <span>{isPreviewFav ? 'Favorited' : 'Favorite'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewSticker(null);
                  setPreviewGif(null);
                  setPreviewCaption('');
                }}
                className="p-1.5 rounded-full hover:bg-black/10"
                aria-label="Cancel preview"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center my-1 overflow-hidden">
            {previewSticker ? (
              <div className="flex flex-col items-center gap-1">
                <StickerGraphic sticker={previewSticker} size={116} />
                <span className="text-[12px] text-[#54656f] dark:text-[#8696a0]">
                  {previewSticker.caption}
                </span>
              </div>
            ) : previewGif ? (
              <div className="relative rounded-xl overflow-hidden shadow-lg border border-[#d1d7db] dark:border-[#2a3942] max-h-[155px]">
                <img
                  src={sanitizeMediaUrl(previewGif.url) || sanitizeMediaUrl(previewGif.previewUrl) || ''}
                  alt={previewGif.title}
                  className="max-h-[150px] w-auto object-contain bg-black"
                />
                <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-black/65 text-white px-1.5 py-0.5 rounded">
                  GIF
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={previewCaption}
              onChange={(e) => setPreviewCaption(e.target.value)}
              placeholder="Add an optional caption..."
              className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#2a3942] border border-[#d1d7db] dark:border-transparent text-[13px] outline-none"
            />
            <button
              type="button"
              onClick={handleConfirmSendPreview}
              className="px-4 py-2 rounded-full bg-[#00a884] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#008f6f]"
            >
              <Send size={14} />
              <span>Send</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto wa-scrollbar px-3 py-2">
        {activeTab === 'emoji' && (
          <>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wide text-[#667781] dark:text-[#8696a0]">
                {searchQuery
                  ? `Results (${displayedEmojis.length})`
                  : EMOJI_CATEGORIES.find((c) => c.id === activeCategory)?.label}
                {' · Note7 TouchWiz (2016)'}
              </span>
              {favoriteMode && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Tap emoji to save/remove Favorites
                </span>
              )}
            </div>

            {displayedEmojis.length === 0 ? (
              <div className="h-32 flex items-center justify-center text-[13px] text-[#667781] dark:text-[#8696a0]">
                No emojis match "{searchQuery}".
              </div>
            ) : (
              <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                {displayedEmojis.map((item) => {
                  const isFav = prefs.favoriteEmojis.includes(item.char);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.name}
                      onClick={() => handlePickEmoji(item.char)}
                      className={`relative h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-transform ${
                        favoriteMode && isFav ? 'ring-1 ring-amber-400 bg-amber-50/70 dark:bg-amber-900/20' : ''
                      }`}
                    >
                      <Note7EmojiGlyph emoji={item.char} size={26} />
                      {favoriteMode && isFav && (
                        <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === 'sticker' && (
          <div>
            {displayedStickers.length === 0 ? (
              <div className="h-36 flex flex-col items-center justify-center text-center gap-2 text-[13px] text-[#667781] dark:text-[#8696a0]">
                <span>No stickers here yet.</span>
                <button
                  type="button"
                  onClick={onOpenStickerStore}
                  className="px-3 py-1.5 rounded-full bg-[#00a884] text-white text-[12px] font-medium"
                >
                  Browse Free Sticker Store
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {displayedStickers.map((stk) => {
                  const isFav = prefs.favoriteStickers.includes(stk.id);
                  return (
                    <div
                      key={stk.id}
                      className="relative group rounded-xl p-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex flex-col items-center justify-center transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewSticker(stk)}
                        className="flex flex-col items-center justify-center w-full"
                        title={`Preview "${stk.caption}"`}
                      >
                        <StickerGraphic sticker={stk} size={74} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteSticker(stk.id)}
                        className={`absolute top-1 right-1 p-1 rounded-full ${
                          isFav
                            ? 'text-amber-500 opacity-100'
                            : 'text-[#8696a0] opacity-0 group-hover:opacity-100'
                        }`}
                        aria-label={`Favorite ${stk.caption}`}
                      >
                        <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'gif' && (
          <div className="space-y-2">
            {gifNotice && (
              <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-[11.5px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Info size={13} className="shrink-0" />
                <span>{gifNotice}</span>
              </div>
            )}

            {!gifNotice && gifOnlineAvailable && gifFilter !== 'recent' && gifFilter !== 'favorites' && (
              <div className="flex items-center justify-between text-[11px] text-[#667781] dark:text-[#8696a0]">
                <span>
                  {searchQuery.trim()
                    ? `Results for "${searchQuery.trim()}"`
                    : `${GIF_CATEGORIES.find((c) => c.id === gifFilter)?.label || 'Trending'} GIFs`}
                </span>
                <span className="font-semibold tracking-wide uppercase text-[10px] text-[#008069] dark:text-[#00a884]">
                  Powered by GIPHY
                </span>
              </div>
            )}

            {gifLoading ? (
              <div className="h-32 flex items-center justify-center text-[13px] text-[#667781] dark:text-[#8696a0]">
                {searchQuery.trim() ? 'Searching GIPHY GIFs...' : 'Loading trending GIFs...'}
              </div>
            ) : gifResults.length === 0 ? (
              <div className="h-32 flex flex-col items-center justify-center text-center text-[13px] text-[#667781] dark:text-[#8696a0] px-4">
                <span>
                  {searchQuery.trim()
                    ? gifOnlineAvailable
                      ? `No GIFs found for "${searchQuery}".`
                      : `No matching GIFs in the built-in local collection for "${searchQuery}". Online GIF search is unavailable.`
                    : gifFilter === 'favorites'
                      ? 'No favorite GIFs saved yet. Tap the star on any GIF to save it here.'
                      : gifFilter === 'recent'
                        ? 'No recently sent GIFs yet.'
                        : 'No GIFs in this category yet.'}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {gifResults.map((gif) => {
                  const safePreview = sanitizeMediaUrl(gif.previewUrl) || sanitizeMediaUrl(gif.url);
                  if (!safePreview) return null;
                  const isFav = prefs.favoriteGifs.some((x) => x.id === gif.id);
                  return (
                    <div
                      key={gif.id}
                      className="relative group h-24 rounded-xl overflow-hidden bg-black/90 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewGif(gif)}
                        className="w-full h-full relative flex items-center justify-center"
                        title={`Preview GIF: ${gif.title}`}
                      >
                        <img
                          src={safePreview}
                          alt={gif.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-black/60 text-white px-1.5 py-0.5 rounded">
                          GIF
                        </span>
                        <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-gradient-to-t from-black/80 to-transparent text-[10.5px] font-medium text-white truncate text-left">
                          {gif.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteGif(gif)}
                        className={`absolute top-1 right-1 p-1 rounded-full bg-black/45 ${
                          isFav ? 'text-amber-400' : 'text-white/80 opacity-0 group-hover:opacity-100'
                        }`}
                        aria-label={`Favorite GIF ${gif.title}`}
                      >
                        <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
