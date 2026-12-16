import React, { useRef, useState } from 'react';
import { ImagePlus, Sparkles, Upload, X } from 'lucide-react';
import {
  STICKER_CATEGORIES,
  type StickerAnimationKind,
  type StickerCategoryId,
  type StickerItem,
  type StickerPack,
} from '../../data/stickerPacks';
import { uploadChatMedia } from '../../services/contactsApi';
import { useMediaLibrary } from '../../services/mediaLibraryContext';
import { StickerGraphic } from './StickerGraphic';

interface StickerCreatorModalProps {
  open: boolean;
  onClose: () => void;
  existingCustomPack?: StickerPack | null;
}

const PRESET_EMOJIS = ['😂', '😍', '🔥', '😎', '🥳', '❤️', '🙏', '🇧🇩', '🐱', '🌸', '🎂', '😭', '🤯', '✨'];
const ACCENT_COLORS = ['#00a884', '#e11d48', '#2563eb', '#f59e0b', '#7c3aed', '#ec4899', '#006a4e'];
const ANIMATION_OPTIONS: Array<{ id: StickerAnimationKind; label: string }> = [
  { id: 'none', label: 'Static' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'float', label: 'Float' },
  { id: 'wiggle', label: 'Wiggle' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'sparkle', label: 'Sparkle' },
];

function readBlobAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const StickerCreatorModal: React.FC<StickerCreatorModalProps> = ({
  open,
  onClose,
  existingCustomPack = null,
}) => {
  const { saveCustomPack } = useMediaLibrary();
  const [packName, setPackName] = useState(existingCustomPack?.name || 'My Personal Stickers');
  const [label, setLabel] = useState('AWESOME!');
  const [emoji, setEmoji] = useState('🥳');
  const [category, setCategory] = useState<StickerCategoryId>('cute');
  const [accentColor, setAccentColor] = useState('#00a884');
  const [animationKind, setAnimationKind] = useState<StickerAnimationKind>('bounce');
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedFormat, setUploadedFormat] = useState<'png' | 'webp' | 'svg-transparent'>('svg-transparent');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const previewSticker: StickerItem = {
    id: 'preview_stk',
    packId: existingCustomPack?.id || 'custom_preview',
    label: label.trim() || 'STICKER',
    caption: label.trim() || 'Custom Sticker',
    emoji,
    categories: [category],
    animated: animationKind !== 'none' || uploadedFormat === 'webp',
    animationKind,
    format: uploadedFormat,
    badgeText: label.trim().slice(0, 18) || undefined,
    accentColor,
    imageUrl: uploadedUrl || undefined,
    sceneVariant: 'touchwiz',
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    setError(null);
    const mime = file.type.toLowerCase();
    if (!['image/png', 'image/webp', 'image/gif'].includes(mime)) {
      setError('Please upload a transparent PNG, animated WebP, or GIF sticker file.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readBlobAsDataUrl(file);
      const uploaded = await uploadChatMedia({
        mimeType: mime,
        dataBase64: dataUrl,
        originalName: file.name,
      });
      setUploadedUrl(uploaded.url);
      setUploadedFormat(mime === 'image/webp' ? 'webp' : 'png');
      if (!label.trim()) {
        setLabel(file.name.replace(/\.[^.]+$/, '').slice(0, 16).toUpperCase());
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign in required to upload custom PNG/WebP sticker files to server.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPackName = packName.trim().slice(0, 60);
    if (!cleanPackName) {
      setError('Please enter a sticker pack name.');
      return;
    }

    const packId = existingCustomPack?.id || `pack_custom_${Date.now()}`;
    const newSticker: StickerItem = {
      ...previewSticker,
      id: `stk_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      packId,
      label: label.trim().slice(0, 24) || 'CUSTOM',
      caption: label.trim().slice(0, 48) || 'Custom Sticker',
    };

    const nextPack: StickerPack = existingCustomPack
      ? {
          ...existingCustomPack,
          name: cleanPackName,
          categories: Array.from(new Set([...existingCustomPack.categories, category])),
          animated: existingCustomPack.animated || newSticker.animated,
          stickers: [newSticker, ...existingCustomPack.stickers].slice(0, 24),
        }
      : {
          id: packId,
          name: cleanPackName,
          author: 'You',
          description: 'Personal custom sticker pack created in PulseChat',
          categories: [category],
          animated: newSticker.animated,
          defaultInstalled: true,
          coverColor: accentColor,
          isCustom: true,
          stickers: [newSticker],
        };

    saveCustomPack(nextPack);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create custom sticker"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] shadow-2xl border border-[#e9edef] dark:border-[#2a3942] overflow-hidden flex flex-col max-h-[90vh]">
        <header className="px-5 py-3.5 bg-[#008069] dark:bg-[#111b21] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles size={18} />
            <h2 className="text-[16px] font-semibold">Custom Sticker Studio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/15"
            aria-label="Close sticker creator"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSave} className="p-4 space-y-4 overflow-y-auto">
          {/* Live Transparent Preview */}
          <div className="rounded-xl p-4 bg-[#efeae2] dark:bg-[#0b141a] border border-[#d1d7db] dark:border-[#2a3942] flex items-center justify-between gap-4">
            <div className="flex-1">
              <div className="text-[12px] font-semibold text-[#008069] dark:text-[#00a884] uppercase tracking-wide">
                Live Sticker Preview
              </div>
              <div className="text-[13px] text-[#54656f] dark:text-[#aebac1] mt-0.5">
                {previewSticker.animated ? 'Animated' : 'Static'} · {previewSticker.format.toUpperCase()}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2a3942] border border-[#d1d7db] dark:border-[#3b4a54] text-[12px] font-medium hover:bg-[#f5f6f6]"
                >
                  <Upload size={13} />
                  <span>{uploading ? 'Uploading...' : 'Upload PNG / WebP'}</span>
                </button>
                {uploadedUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedUrl(null);
                      setUploadedFormat('svg-transparent');
                    }}
                    className="px-2 py-1 rounded-lg text-[11.5px] text-red-600 bg-red-50 dark:bg-red-900/30"
                  >
                    Use Emoji Designer
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  void handleFileUpload(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="w-24 h-24 rounded-xl bg-white/60 dark:bg-white/5 flex items-center justify-center shrink-0">
              <StickerGraphic sticker={previewSticker} size={86} />
            </div>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-[12.5px]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                Sticker Pack Name
              </label>
              <input
                type="text"
                value={packName}
                onChange={(e) => setPackName(e.target.value)}
                maxLength={60}
                className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[13.5px] outline-none focus:border-[#00a884]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                Caption / Label Pill
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={24}
                placeholder="e.g. AWESOME!"
                className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[13.5px] outline-none focus:border-[#00a884]"
              />
            </div>
          </div>

          {!uploadedUrl && (
            <>
              <div>
                <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                  Note7 Emoji Base
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmoji(em)}
                      className={`w-8 h-8 rounded-lg text-[18px] flex items-center justify-center border ${
                        emoji === em
                          ? 'bg-[#e7fce3] dark:bg-[#0a332c] border-[#00a884]'
                          : 'border-[#e9edef] dark:border-[#2a3942]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                  Badge Accent Color
                </label>
                <div className="flex items-center gap-2">
                  {ACCENT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-6 h-6 rounded-full transition-transform ${
                        accentColor === hex ? 'ring-2 ring-offset-2 ring-[#00a884] scale-110' : ''
                      }`}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as StickerCategoryId)}
                className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[13.5px] outline-none"
              >
                {STICKER_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                Animation Style
              </label>
              <select
                value={animationKind}
                onChange={(e) => setAnimationKind(e.target.value as StickerAnimationKind)}
                className="w-full px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] text-[13.5px] outline-none"
              >
                {ANIMATION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#e9edef] dark:border-[#2a3942]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-[13.5px] font-medium text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#00a884] text-white text-[13.5px] font-medium hover:bg-[#008f6f] disabled:opacity-50"
            >
              <ImagePlus size={15} />
              <span>Save Sticker to Pack</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
