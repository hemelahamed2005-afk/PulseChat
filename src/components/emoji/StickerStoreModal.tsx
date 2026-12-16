import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FolderPlus,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildPackShareUrl,
  exportStickerPackJson,
  parseImportedStickerPack,
  STICKER_CATEGORIES,
  type StickerCategoryId,
  type StickerPack,
} from '../../data/stickerPacks';
import { useMediaLibrary } from '../../services/mediaLibraryContext';
import { StickerGraphic } from './StickerGraphic';

interface StickerStoreModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCreator: (pack?: StickerPack | null) => void;
}

export const StickerStoreModal: React.FC<StickerStoreModalProps> = ({
  open,
  onClose,
  onOpenCreator,
}) => {
  const {
    prefs,
    allPacks,
    installPack,
    uninstallPack,
    saveCustomPack,
    deleteCustomPack,
  } = useMediaLibrary();

  const [tab, setTab] = useState<'all' | 'installed' | 'custom'>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | StickerCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewPack, setPreviewPack] = useState<StickerPack | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const installedSet = useMemo(() => new Set(prefs.installedPackIds), [prefs.installedPackIds]);

  const visiblePacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPacks.filter((pack) => {
      if (tab === 'installed' && !installedSet.has(pack.id)) return false;
      if (tab === 'custom' && !pack.isCustom) return false;
      if (selectedCategory !== 'all' && !pack.categories.includes(selectedCategory)) return false;
      if (!q) return true;
      return (
        pack.name.toLowerCase().includes(q) ||
        pack.description.toLowerCase().includes(q) ||
        pack.stickers.some((s) => s.label.toLowerCase().includes(q) || s.caption.toLowerCase().includes(q))
      );
    });
  }, [allPacks, tab, installedSet, selectedCategory, searchQuery]);

  if (!open) return null;

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleExportPack = (pack: StickerPack) => {
    const json = exportStickerPackJson(pack);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pulsepack.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported "${pack.name}" JSON pack.`);
  };

  const handleSharePack = async (pack: StickerPack) => {
    const shareUrl = buildPackShareUrl(window.location.origin, pack);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Share link for "${pack.name}" copied!`);
    } catch {
      showToast(`Share link ready: ${shareUrl.slice(0, 48)}...`);
    }
  };

  const handleImportJsonFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    try {
      const raw = await files[0].text();
      const imported = parseImportedStickerPack(raw);
      saveCustomPack(imported);
      setPreviewPack(imported);
      showToast(`Imported & installed "${imported.name}" (${imported.stickers.length} stickers).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import sticker pack.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="PulseChat Free Sticker Store"
    >
      <div className="w-full max-w-3xl h-[86vh] rounded-2xl bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] shadow-2xl border border-[#e9edef] dark:border-[#2a3942] flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-4 sm:px-5 py-3.5 bg-[#008069] dark:bg-[#202c33] text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-[17px] font-semibold leading-tight">PulseChat Free Sticker Store</h2>
            <p className="text-[12px] text-white/80">
              All packs 100% free · Static, Animated, PNG &amp; WebP support
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-[12px] font-medium flex items-center gap-1"
            >
              <Upload size={13} />
              <span className="hidden sm:inline">Import JSON</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCreator(null)}
              className="px-2.5 py-1.5 rounded-lg bg-[#25d366] hover:bg-[#1fb858] text-white text-[12px] font-semibold flex items-center gap-1"
            >
              <Plus size={14} />
              <span>Create Pack</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/15"
              aria-label="Close Sticker Store"
            >
              <X size={19} />
            </button>
          </div>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json,.pulsepack.json"
            className="hidden"
            onChange={(e) => {
              void handleImportJsonFile(e.target.files);
              e.target.value = '';
            }}
          />
        </header>

        {statusNotice && (
          <div className="px-4 py-2 bg-[#d9fdd3] dark:bg-[#0a332c] text-[#008069] dark:text-[#00a884] text-[12.5px] font-medium flex items-center justify-between">
            <span>{statusNotice}</span>
            <button type="button" onClick={() => setStatusNotice(null)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#e9edef] dark:border-[#2a3942] bg-[#f7f8fa] dark:bg-[#1b272e] space-y-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-white dark:bg-[#2a3942] rounded-lg px-2.5 py-1.5 flex-1 min-w-[180px] border border-[#d1d7db] dark:border-transparent gap-1.5">
              <Search size={14} className="text-[#667781]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sticker packs (anime, meme, love, Eid, cute)..."
                className="flex-1 bg-transparent text-[13px] outline-none"
              />
            </div>

            <div className="flex items-center bg-[#e9edef] dark:bg-[#111b21] rounded-lg p-0.5 text-[12px] font-medium">
              {(
                [
                  { id: 'all', label: `All (${allPacks.length})` },
                  { id: 'installed', label: `Installed (${installedSet.size})` },
                  { id: 'custom', label: 'My Packs' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 py-1 rounded-md ${
                    tab === t.id
                      ? 'bg-white dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884] shadow-2xs'
                      : 'text-[#54656f] dark:text-[#8696a0]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto wa-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#00a884] text-white'
                  : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
              }`}
            >
              All Categories
            </button>
            {STICKER_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium shrink-0 ${
                  selectedCategory === c.id
                    ? 'bg-[#00a884] text-white'
                    : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body: Pack Grid OR Single Pack Preview */}
        <div className="flex-1 overflow-y-auto wa-scrollbar p-4">
          {previewPack ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e9edef] dark:border-[#2a3942]">
                <div>
                  <button
                    type="button"
                    onClick={() => setPreviewPack(null)}
                    className="text-[12.5px] font-medium text-[#008069] dark:text-[#00a884] hover:underline mb-1"
                  >
                    ← Back to all packs
                  </button>
                  <h3 className="text-[18px] font-bold flex items-center gap-2">
                    <span>{previewPack.name}</span>
                    {previewPack.animated && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10.5px] font-semibold">
                        ANIMATED
                      </span>
                    )}
                  </h3>
                  <p className="text-[13px] text-[#667781] dark:text-[#8696a0]">
                    By {previewPack.author} · {previewPack.stickers.length} stickers · {previewPack.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSharePack(previewPack)}
                    className="px-3 py-1.5 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[12.5px] font-medium flex items-center gap-1.5 hover:bg-black/5"
                  >
                    <Share2 size={14} />
                    <span>Share Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPack(previewPack)}
                    className="px-3 py-1.5 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[12.5px] font-medium flex items-center gap-1.5 hover:bg-black/5"
                  >
                    <Download size={14} />
                    <span>Export</span>
                  </button>
                  {previewPack.isCustom && (
                    <button
                      type="button"
                      onClick={() => onOpenCreator(previewPack)}
                      className="px-3 py-1.5 rounded-lg bg-[#008069]/10 text-[#008069] dark:text-[#00a884] text-[12.5px] font-medium flex items-center gap-1"
                    >
                      <FolderPlus size={14} />
                      <span>Add Sticker</span>
                    </button>
                  )}
                  {installedSet.has(previewPack.id) ? (
                    <button
                      type="button"
                      onClick={() => uninstallPack(previewPack.id)}
                      className="px-4 py-1.5 rounded-full bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 text-[13px] font-semibold"
                    >
                      Remove Pack
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => installPack(previewPack.id)}
                      className="px-4 py-1.5 rounded-full bg-[#00a884] text-white text-[13px] font-semibold hover:bg-[#008f6f]"
                    >
                      Install Free
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                {previewPack.stickers.map((stk) => (
                  <div
                    key={stk.id}
                    className="p-2.5 rounded-xl bg-[#f7f8fa] dark:bg-[#202c33] border border-[#e9edef] dark:border-[#2a3942] flex flex-col items-center gap-1 text-center"
                  >
                    <StickerGraphic sticker={stk} size={78} />
                    <span className="text-[11.5px] font-medium truncate w-full">{stk.caption}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : visiblePacks.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center text-[#667781] dark:text-[#8696a0] gap-2">
              <Sparkles size={26} />
              <p className="text-[14px]">No sticker packs match this filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {visiblePacks.map((pack) => {
                const isInstalled = installedSet.has(pack.id);
                return (
                  <div
                    key={pack.id}
                    className="rounded-xl border border-[#e9edef] dark:border-[#2a3942] bg-[#f8f9fa] dark:bg-[#202c33] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-[15.5px] font-semibold">{pack.name}</h3>
                            {pack.animated && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                ANIMATED
                              </span>
                            )}
                            {pack.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#667781] dark:text-[#8696a0]">
                            {pack.author} · {pack.stickers.length} stickers · Free
                          </p>
                        </div>

                        {pack.isCustom && (
                          <button
                            type="button"
                            onClick={() => deleteCustomPack(pack.id)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                            title="Delete custom pack"
                            aria-label={`Delete ${pack.name}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      {/* Mini 4-Sticker Strip Preview */}
                      <button
                        type="button"
                        onClick={() => setPreviewPack(pack)}
                        className="mt-2.5 w-full rounded-lg bg-white dark:bg-[#111b21] p-2 flex items-center justify-around border border-[#e9edef] dark:border-[#2a3942] hover:border-[#00a884] transition-colors"
                      >
                        {pack.stickers.slice(0, 4).map((stk) => (
                          <StickerGraphic key={stk.id} sticker={stk} size={56} animate={false} />
                        ))}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewPack(pack)}
                          className="px-2.5 py-1 rounded-md text-[12px] font-medium text-[#008069] dark:text-[#00a884] hover:bg-[#00a884]/10"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSharePack(pack)}
                          className="p-1.5 rounded-md text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
                          title="Share pack link"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportPack(pack)}
                          className="p-1.5 rounded-md text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
                          title="Export JSON"
                        >
                          <Download size={14} />
                        </button>
                      </div>

                      {isInstalled ? (
                        <button
                          type="button"
                          onClick={() => uninstallPack(pack.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#e7fce3] dark:bg-[#0a332c] text-[#008069] dark:text-[#00a884] text-[12px] font-semibold"
                        >
                          <Check size={13} />
                          <span>Installed</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => installPack(pack.id)}
                          className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-[#00a884] text-white text-[12px] font-semibold hover:bg-[#008f6f]"
                        >
                          <Download size={13} />
                          <span>Get Free</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
