import React from 'react';
import type { StickerItem } from '../../data/stickerPacks';
import { Note7EmojiGlyph } from './Note7EmojiGlyph';

interface StickerGraphicProps {
  sticker?: StickerItem;
  fallbackEmoji?: string;
  fallbackLabel?: string;
  imageUrl?: string;
  size?: number;
  animate?: boolean;
}

function getAnimClass(kind?: StickerItem['animationKind'], animate = true): string {
  if (!animate || !kind || kind === 'none') return '';
  switch (kind) {
    case 'bounce':
      return 'wa-stk-bounce';
    case 'pulse':
      return 'wa-stk-pulse';
    case 'wiggle':
      return 'wa-stk-wiggle';
    case 'float':
      return 'wa-stk-float';
    case 'sparkle':
      return 'wa-stk-sparkle';
    default:
      return '';
  }
}

export const StickerGraphic: React.FC<StickerGraphicProps> = ({
  sticker,
  fallbackEmoji = '😂',
  fallbackLabel,
  imageUrl,
  size = 86,
  animate = true,
}) => {
  const resolvedImg = sticker?.imageUrl || imageUrl;
  const animClass = getAnimClass(sticker?.animationKind, animate);

  if (resolvedImg) {
    return (
      <div
        className={`relative inline-flex items-center justify-center select-none ${animClass}`}
        style={{ width: size, height: size }}
      >
        <img
          src={resolvedImg}
          alt={sticker?.caption || fallbackLabel || 'Sticker'}
          loading="lazy"
          className="w-full h-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.22)]"
        />
      </div>
    );
  }

  const emoji = sticker?.emoji || fallbackEmoji;
  const badge = sticker?.badgeText || fallbackLabel || sticker?.label;
  const accent = sticker?.accentColor || '#00a884';
  const variant = sticker?.sceneVariant || 'touchwiz';
  const glyphSize = Math.round(size * 0.66);

  return (
    <div
      className={`relative inline-flex flex-col items-center justify-center select-none ${animClass}`}
      style={{ width: size, height: size }}
    >
      {/* Die-cut transparent sticker aura */}
      <div
        className="relative flex items-center justify-center rounded-full"
        style={{
          width: Math.round(size * 0.84),
          height: Math.round(size * 0.84),
          background:
            variant === 'moonlight'
              ? 'radial-gradient(circle, rgba(79,70,229,0.24) 0%, rgba(15,23,42,0.06) 72%, transparent 100%)'
              : variant === 'sunrise'
                ? 'radial-gradient(circle, rgba(245,158,11,0.28) 0%, rgba(251,191,36,0.06) 72%, transparent 100%)'
                : `radial-gradient(circle, ${accent}2E 0%, ${accent}0D 70%, transparent 100%)`,
          filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.18))',
        }}
      >
        {/* Decorative sticker sparkles / ears / accents */}
        {(variant === 'anime-spark' || variant === 'anime-chibi') && (
          <svg
            viewBox="0 0 64 64"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path d="M10 14 L12 8 L14 14 L20 16 L14 18 L12 24 L10 18 L4 16 Z" fill="#FACC15" />
            <path d="M52 10 L53.5 6 L55 10 L59 11.5 L55 13 L53.5 17 L52 13 L48 11.5 Z" fill="#EC4899" />
            <circle cx="54" cy="48" r="3" fill="#6366F1" opacity="0.7" />
          </svg>
        )}

        {(variant === 'heart-pulse' || variant === 'bunny-love') && (
          <svg
            viewBox="0 0 64 64"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M12 18c-1.5-2.5-5-2-5.5 1-.4 2.5 2.4 4.8 5.5 7 3.1-2.2 5.9-4.5 5.5-7-.5-3-4-3.5-5.5-1z"
              fill="#FB7185"
              opacity="0.85"
            />
            <path
              d="M52 14c-1.2-2-4-1.6-4.4.8-.3 2 1.9 3.8 4.4 5.6 2.5-1.8 4.7-3.6 4.4-5.6-.4-2.4-3.2-2.8-4.4-.8z"
              fill="#F43F5E"
              opacity="0.85"
            />
          </svg>
        )}

        <Note7EmojiGlyph emoji={emoji} size={glyphSize} />
      </div>

      {/* Die-cut WhatsApp sticker comic label pill */}
      {badge && (
        <span
          className="-mt-3 px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide text-white border-2 border-white shadow-sm whitespace-nowrap"
          style={{ backgroundColor: accent }}
        >
          {badge}
        </span>
      )}
    </div>
  );
};
