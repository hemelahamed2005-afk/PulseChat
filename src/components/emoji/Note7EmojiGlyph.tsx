import React from 'react';
import { stripSkinToneModifier, type SkinToneModifier } from '../../data/note7Emojis';

interface Note7EmojiGlyphProps {
  emoji: string;
  size?: number;
  className?: string;
}

const SKIN_PALETTES: Record<
  SkinToneModifier,
  { hi: string; mid: string; shadow: string; stroke: string }
> = {
  '': { hi: '#FFE761', mid: '#FFC014', shadow: '#E07D00', stroke: '#B35B00' }, // Classic TouchWiz 2016 Golden-Amber
  '🏻': { hi: '#FFECD9', mid: '#F6CCA4', shadow: '#D8A273', stroke: '#B37A4C' },
  '🏼': { hi: '#F5CBA1', mid: '#DBA26D', shadow: '#B57742', stroke: '#8E5528' },
  '🏽': { hi: '#D69D66', mid: '#B67841', shadow: '#8C5222', stroke: '#693911' },
  '🏾': { hi: '#AD6F40', mid: '#874D24', shadow: '#613212', stroke: '#452008' },
  '🏿': { hi: '#7B4E31', mid: '#59331B', shadow: '#3B1E0D', stroke: '#241106' },
};

let uidCounter = 0;

function useStableUid(prefix: string): string {
  const ref = React.useRef<string>('');
  if (!ref.current) {
    uidCounter += 1;
    ref.current = `${prefix}_${uidCounter}`;
  }
  return ref.current;
}

/**
 * Original vector recreations inspired by the 2016 Samsung Galaxy Note7 (TouchWiz Grace UX)
 * emoji style: warm glossy 3D golden-amber gradients, tilted specular highlights, crisp
 * toothy crescent grins, crystal-blue tear waterfalls, and classic Samsung blue cuffs.
 */
export const Note7EmojiGlyph: React.FC<Note7EmojiGlyphProps> = ({
  emoji,
  size = 24,
  className = '',
}) => {
  const id = useStableUid('n7e');
  const { baseChar, tone } = stripSkinToneModifier(emoji);
  const normalizedBase = baseChar.replace(/\uFE0F$/, '');
  const skin = SKIN_PALETTES[tone] || SKIN_PALETTES[''];

  const renderFaceBase = (tiltDeg = 0, tint: 'gold' | 'purple' | 'warm' = 'gold') => {
    const stops =
      tint === 'purple'
        ? ['#E29EFF', '#A855F7', '#7E22CE', '#581C87', '#5B21B6']
        : tint === 'warm'
          ? ['#FFF394', '#FFD23F', '#F97316', '#C2410C', '#9A3412']
          : ['#FFF176', '#FFC412', '#F38D00', '#D96B00', '#C96A00'];
    return (
      <>
        <defs>
          <radialGradient id={`${id}_face`} cx="36%" cy="28%" r="72%">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="48%" stopColor={stops[1]} />
            <stop offset="88%" stopColor={stops[2]} />
            <stop offset="100%" stopColor={stops[3]} />
          </radialGradient>
          <linearGradient id={`${id}_gloss`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g transform={`rotate(${tiltDeg} 32 32)`}>
          <circle cx="32" cy="33" r="27" fill={`url(#${id}_face)`} stroke={stops[4]} strokeWidth="1.2" />
          <ellipse cx="26" cy="17" rx="14" ry="7.5" fill={`url(#${id}_gloss)`} />
        </g>
      </>
    );
  };

  switch (normalizedBase) {
    case '😀':
    case '😃':
    case '😄':
    case '😁':
    case '😆': {
      const closedEyes = normalizedBase === '😄' || normalizedBase === '😁' || normalizedBase === '😆';
      const squint = normalizedBase === '😆';
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-4)}
          <g transform="rotate(-4 32 32)">
            {squint ? (
              <>
                <path d="M16 21 L26 25.5 L16 30" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M48 21 L38 25.5 L48 30" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : closedEyes ? (
              <>
                <path d="M18 27 Q22 20 26 27" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
                <path d="M38 27 Q42 20 46 27" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cx="22.5" cy="24.5" rx="3.4" ry="4.6" fill="#4A2700" />
                <ellipse cx="41.5" cy="24.5" rx="3.4" ry="4.6" fill="#4A2700" />
                <circle cx="21.5" cy="23" r="1.1" fill="#FFF" />
                <circle cx="40.5" cy="23" r="1.1" fill="#FFF" />
              </>
            )}
            <ellipse cx="16.5" cy="33.5" rx="4.5" ry="2.6" fill="#FF6B57" opacity="0.45" />
            <ellipse cx="47.5" cy="33.5" rx="4.5" ry="2.6" fill="#FF6B57" opacity="0.45" />
            <path d="M16 35 Q32 54 48 35 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M17.5 36.2 Q32 41.5 46.5 36.2 L45.2 40.5 Q32 44.5 18.8 40.5 Z" fill="#FFFFFF" />
            {normalizedBase !== '😁' && (
              <path d="M24 46 Q32 42.5 40 46 Q32 50 24 46 Z" fill="#FF5A79" />
            )}
          </g>
        </svg>
      );
    }

    case '😅': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-4)}
          <g transform="rotate(-4 32 32)">
            <path d="M17 26 Q22 20 27 26" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            <path d="M37 26 Q42 20 47 26" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            <path d="M17 35 Q32 52 47 35 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
            <path d="M19 36.5 Q32 41 45 36.5 L43.5 40.5 Q32 43.5 20.5 40.5 Z" fill="#FFF" />
            {/* Crystal sweat drop */}
            <path d="M51 14 C51 14 57 22 57 26 C57 29.5 54.3 32 51 32 C47.7 32 45 29.5 45 26 C45 22 51 14 51 14 Z" fill="#46C9FF" stroke="#0284C7" strokeWidth="1.1" />
            <circle cx="49" cy="25" r="1.4" fill="#FFFFFF" opacity="0.85" />
          </g>
        </svg>
      );
    }

    case '😂':
    case '🤣': {
      const tilt = normalizedBase === '🤣' ? -18 : -7;
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(tilt)}
          <g transform={`rotate(${tilt} 32 32)`}>
            <path d="M16 26 Q21 20 26 26" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M38 26 Q43 20 48 26" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M15 35 Q32 55 49 35 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
            <path d="M17 36 Q32 41 47 36 L45.5 40.5 Q32 44 18.5 40.5 Z" fill="#FFF" />
            <path d="M24 46 Q32 43 40 46 Q32 50 24 46 Z" fill="#FF5A79" />
            <path d="M15 28 C8 30 6 39 11 41 C15 42 18 35 15 28 Z" fill="#46C9FF" stroke="#0284C7" strokeWidth="1" />
            <circle cx="10.5" cy="35" r="1.4" fill="#FFFFFF" opacity="0.85" />
            <path d="M49 28 C56 30 58 39 53 41 C49 42 46 35 49 28 Z" fill="#46C9FF" stroke="#0284C7" strokeWidth="1" />
            <circle cx="53.5" cy="35" r="1.4" fill="#FFFFFF" opacity="0.85" />
          </g>
        </svg>
      );
    }

    case '😊':
    case '🙂':
    case '😌':
    case '😇': {
      const eyesClosed = normalizedBase !== '🙂';
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {normalizedBase === '😇' && (
            <ellipse cx="32" cy="8.5" rx="18" ry="5" fill="none" stroke="#38BDF8" strokeWidth="3.2" />
          )}
          {renderFaceBase(0)}
          {eyesClosed ? (
            <>
              <path d="M17 28 Q22 21 27 28" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
              <path d="M37 28 Q42 21 47 28" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="22.5" cy="26" r="3.4" fill="#4A2700" />
              <circle cx="41.5" cy="26" r="3.4" fill="#4A2700" />
            </>
          )}
          <ellipse cx="16" cy="35" rx="5.2" ry="3.2" fill="#FF5E57" opacity="0.55" />
          <ellipse cx="48" cy="35" rx="5.2" ry="3.2" fill="#FF5E57" opacity="0.55" />
          <path d="M21 38 Q32 47 43 38" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }

    case '😉':
    case '😜':
    case '😝': {
      const tongue = normalizedBase === '😜' || normalizedBase === '😝';
      const bothClosed = normalizedBase === '😝';
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-5)}
          <g transform="rotate(-5 32 32)">
            {bothClosed ? (
              <path d="M16 22 L26 26 L16 30" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <>
                <ellipse cx="22" cy="26" rx="3.4" ry="4.5" fill="#4A2700" />
                <circle cx="21" cy="24.5" r="1.1" fill="#FFF" />
              </>
            )}
            <path d="M36 27 Q42 21 47 28" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
            {tongue ? (
              <>
                <path d="M19 37 Q32 48 45 37 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
                <path d="M26 40 H38 V49 C38 53 35 55 32 55 C29 55 26 53 26 49 Z" fill="#FF5A79" stroke="#B91C1C" strokeWidth="1" />
                <line x1="32" y1="41" x2="32" y2="51" stroke="#DB2777" strokeWidth="1.2" />
              </>
            ) : (
              <path d="M20 38 Q32 48 44 37" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
            )}
          </g>
        </svg>
      );
    }

    case '😍':
    case '🥰': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-4)}
          <g transform="rotate(-4 32 32)">
            <path d="M22 31 C16 26 14 21 18 18 C20.5 16.5 22 19 22 19 C22 19 23.5 16.5 26 18 C30 21 28 26 22 31 Z" fill="#F41D42" stroke="#9E0B22" strokeWidth="1" />
            <path d="M42 31 C36 26 34 21 38 18 C40.5 16.5 42 19 42 19 C42 19 43.5 16.5 46 18 C50 21 48 26 42 31 Z" fill="#F41D42" stroke="#9E0B22" strokeWidth="1" />
            <path d="M20 37 Q32 49 44 37 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
            <path d="M22 38 Q32 41.5 42 38 L40.5 41.2 Q32 43.5 23.5 41.2 Z" fill="#FFF" />
          </g>
        </svg>
      );
    }

    case '😘': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-4)}
          <g transform="rotate(-4 32 32)">
            <ellipse cx="22" cy="25.5" rx="3.4" ry="4.4" fill="#4A2700" />
            <path d="M36 26 Q42 21 47 27" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse cx="16" cy="33" rx="4.5" ry="2.6" fill="#FF5E57" opacity="0.5" />
            <path d="M30 35 C34 35 35 38 31 40 C35 41 35 45 30 45" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            <path d="M49 46 C42 41 39 35 44 31 C47 29 49 32 49 32 C49 32 51 29 54 31 C59 35 56 41 49 46 Z" fill="#F41D42" stroke="#9E0B22" strokeWidth="1" />
          </g>
        </svg>
      );
    }

    case '🥳': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-6)}
          {/* Party Hat */}
          <path d="M16 17 L24 3 L34 15 Z" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.2" />
          <path d="M19 13 L30 11" stroke="#FDE047" strokeWidth="2.4" />
          <circle cx="24" cy="3.5" r="2.8" fill="#F43F5E" />
          <g transform="rotate(-6 32 32)">
            <path d="M18 28 Q22 23 26 28" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            <path d="M37 28 Q41 23 45 28" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
            <path d="M27 38 C32 38 35 42 29 44" fill="none" stroke="#4A2700" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M33 41 L54 34 L56 40 L34 45 Z" fill="#EC4899" stroke="#9D174D" strokeWidth="1" />
          </g>
          <circle cx="11" cy="36" r="2.2" fill="#22C55E" />
          <circle cx="53" cy="18" r="2.2" fill="#F59E0B" />
        </svg>
      );
    }

    case '😎': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(-3)}
          <g transform="rotate(-3 32 32)">
            <path d="M7 22 H57 L55 26 C54 33 47 36 41 35 C36 34 34 29 32 29 C30 29 28 34 23 35 C17 36 10 33 9 26 Z" fill="#1F242D" stroke="#090B0E" strokeWidth="1.2" />
            <path d="M13 24 L20 24 L15 32 L11 30 Z" fill="#FFFFFF" opacity="0.28" />
            <path d="M39 24 L46 24 L41 32 L37 30 Z" fill="#FFFFFF" opacity="0.28" />
            <path d="M22 42 Q32 48 43 40" fill="none" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        </svg>
      );
    }

    case '🤔': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(0)}
          <path d="M17 19 Q22 15 27 19" fill="none" stroke="#4A2700" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M36 22 Q42 20 47 22" fill="none" stroke="#4A2700" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="22.5" cy="26" rx="3.2" ry="4" fill="#4A2700" />
          <ellipse cx="41.5" cy="27" rx="3.2" ry="4" fill="#4A2700" />
          <path d="M24 41 Q32 38 41 40" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          <path d="M15 46 C15 41 20 40 23 43 L28 45 C31 46 31 50 28 51 L22 52 C17 52 15 49 15 46 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.4" />
        </svg>
      );
    }

    case '🙄': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(0)}
          <circle cx="22" cy="26" r="6.2" fill="#FFFFFF" stroke="#B35B00" strokeWidth="1" />
          <circle cx="42" cy="26" r="6.2" fill="#FFFFFF" stroke="#B35B00" strokeWidth="1" />
          <circle cx="22" cy="22.5" r="2.8" fill="#3B2305" />
          <circle cx="42" cy="22.5" r="2.8" fill="#3B2305" />
          <path d="M24 43 H40" stroke="#4A2700" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }

    case '😱': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <linearGradient id={`${id}_scared`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="52%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="33" r="27" fill={`url(#${id}_scared)`} stroke="#9A3412" strokeWidth="1.2" />
          <ellipse cx="22" cy="25" rx="4.5" ry="6" fill="#FFFFFF" />
          <ellipse cx="42" cy="25" rx="4.5" ry="6" fill="#FFFFFF" />
          <circle cx="22" cy="26" r="2" fill="#1E293B" />
          <circle cx="42" cy="26" r="2" fill="#1E293B" />
          <ellipse cx="32" cy="44" rx="7" ry="10" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
          <path d="M12 42 C12 36 17 34 19 39 L19 52 L11 50 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.2" />
          <path d="M52 42 C52 36 47 34 45 39 L45 52 L53 50 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.2" />
        </svg>
      );
    }

    case '😴': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(0)}
          <path d="M17 27 Q22 32 27 27" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          <path d="M37 27 Q42 32 47 27" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="32" cy="43" rx="5" ry="6" fill="#631C06" />
          <text x="41" y="19" fontSize="13" fontWeight="900" fill="#2563EB">Z</text>
          <text x="50" y="12" fontSize="10" fontWeight="900" fill="#3B82F6">z</text>
        </svg>
      );
    }

    case '😭':
    case '😢': {
      const loud = normalizedBase === '😭';
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          {renderFaceBase(0)}
          <path d="M18 28 V55 H26 V28 Z" fill="#3CC2FF" opacity="0.88" />
          <path d="M38 28 V55 H46 V28 Z" fill="#3CC2FF" opacity="0.88" />
          <path d="M16 25 Q22 29 27 25" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          <path d="M37 25 Q42 29 48 25" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          {loud ? (
            <path d="M22 46 Q32 34 42 46 Z" fill="#631C06" stroke="#4A2700" strokeWidth="1.2" />
          ) : (
            <path d="M23 45 Q32 38 41 45" fill="none" stroke="#4A2700" strokeWidth="3" strokeLinecap="round" />
          )}
        </svg>
      );
    }

    case '😡':
    case '😠':
    case '🤬': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <radialGradient id={`${id}_redface`} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FF8A65" />
              <stop offset="50%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="33" r="27" fill={normalizedBase === '😠' ? '#FF9E1B' : `url(#${id}_redface)`} stroke="#991B1B" strokeWidth="1.2" />
          <path d="M16 22 L27 27" stroke="#450A0A" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M48 22 L37 27" stroke="#450A0A" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="22.5" cy="29" r="3.2" fill="#450A0A" />
          <circle cx="41.5" cy="29" r="3.2" fill="#450A0A" />
          <path d="M22 45 Q32 38 42 45" fill="none" stroke="#450A0A" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }

    case '😈': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M13 18 L18 7 L25 14 Z" fill="#9333EA" stroke="#581C87" strokeWidth="1.2" />
          <path d="M51 18 L46 7 L39 14 Z" fill="#9333EA" stroke="#581C87" strokeWidth="1.2" />
          {renderFaceBase(0, 'purple')}
          <path d="M17 24 L27 28" stroke="#2E1065" strokeWidth="3" strokeLinecap="round" />
          <path d="M47 24 L37 28" stroke="#2E1065" strokeWidth="3" strokeLinecap="round" />
          <circle cx="22.5" cy="30" r="3.2" fill="#2E1065" />
          <circle cx="41.5" cy="30" r="3.2" fill="#2E1065" />
          <path d="M20 40 Q32 49 44 40" fill="none" stroke="#2E1065" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }

    case '🤖': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <line x1="32" y1="7" x2="32" y2="15" stroke="#64748B" strokeWidth="3" />
          <circle cx="32" cy="6" r="3.5" fill="#EF4444" />
          <rect x="12" y="15" width="40" height="38" rx="8" fill="#94A3B8" stroke="#475569" strokeWidth="1.5" />
          <rect x="17" y="23" width="11" height="10" rx="3" fill="#0F172A" />
          <rect x="36" y="23" width="11" height="10" rx="3" fill="#0F172A" />
          <circle cx="22.5" cy="28" r="3" fill="#38BDF8" />
          <circle cx="41.5" cy="28" r="3" fill="#38BDF8" />
          <rect x="20" y="39" width="24" height="7" rx="2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
          <path d="M26 39 V46 M32 39 V46 M38 39 V46" stroke="#475569" strokeWidth="1.2" />
        </svg>
      );
    }

    case '❤️':
    case '❤':
    case '💖':
    case '💕':
    case '💚':
    case '💔': {
      const green = normalizedBase === '💚';
      const broken = normalizedBase === '💔';
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <radialGradient id={`${id}_hrt`} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor={green ? '#86EFAC' : '#FF7B95'} />
              <stop offset="50%" stopColor={green ? '#10B981' : '#EF1B44'} />
              <stop offset="100%" stopColor={green ? '#047857' : '#A50B27'} />
            </radialGradient>
          </defs>
          <path
            d="M32 54 C14 42 7 31 7 21 C7 13 13.5 8 20.5 8 C25.8 8 30 11 32 14.5 C34 11 38.2 8 43.5 8 C50.5 8 57 13 57 21 C57 31 50 42 32 54 Z"
            fill={`url(#${id}_hrt)`}
            stroke={green ? '#065F46' : '#8F0922'}
            strokeWidth="1.2"
          />
          <ellipse cx="21" cy="18" rx="6" ry="3.2" transform="rotate(-25 21 18)" fill="#FFFFFF" opacity="0.55" />
          {broken && (
            <path d="M32 14 L27 25 L35 32 L29 44 L32 53" fill="none" stroke="#FFE4E6" strokeWidth="3.2" strokeLinejoin="round" />
          )}
          {normalizedBase === '💖' && (
            <>
              <path d="M51 10 L53 15 L58 17 L53 19 L51 24 L49 19 L44 17 L49 15 Z" fill="#FFE066" />
              <path d="M12 40 L13.5 43.5 L17 45 L13.5 46.5 L12 50 L10.5 46.5 L7 45 L10.5 43.5 Z" fill="#FFE066" />
            </>
          )}
        </svg>
      );
    }

    case '👍': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <linearGradient id={`${id}_thumb`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={skin.hi} />
              <stop offset="55%" stopColor={skin.mid} />
              <stop offset="100%" stopColor={skin.shadow} />
            </linearGradient>
          </defs>
          <path
            d="M20 28 L27 11 C28.5 7.5 34 8 34.5 12.5 L33.5 24 H48 C52 24 54.5 27 53.5 30.5 L49.5 47.5 C48.7 51 45.5 53 41.5 53 H20 V28 Z"
            fill={`url(#${id}_thumb)`}
            stroke={skin.stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="9" y="27" width="11" height="27" rx="3" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.5" />
          <line x1="39" y1="31.5" x2="50" y2="31.5" stroke={skin.stroke} strokeWidth="1.4" opacity="0.55" />
          <line x1="38" y1="39" x2="49" y2="39" stroke={skin.stroke} strokeWidth="1.4" opacity="0.55" />
          <line x1="37" y1="46.5" x2="47" y2="46.5" stroke={skin.stroke} strokeWidth="1.4" opacity="0.55" />
        </svg>
      );
    }

    case '👏':
    case '🙌': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M14 14 L18 20 M32 7 V14 M50 14 L46 20" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M12 52 L14 26 C14.5 21 20 21 20.5 26 L21 36 L25 22 C26.5 17 31 19 30 24 L27 42 L26 54 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.4" />
          <path d="M52 52 L50 26 C49.5 21 44 21 43.5 26 L43 36 L39 22 C37.5 17 33 19 34 24 L37 42 L38 54 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.4" />
        </svg>
      );
    }

    case '👌':
    case '✌️':
    case '✌': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M24 34 L19 12 C18 8 24 7 25 11 L30 30 L34 11 C35 7 41 8 40 12 L36 33 L44 35 C47 36 47 41 44 43 L38 54 H22 L18 42 C16 37 20 33 24 34 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="20" y="51" width="20" height="7" rx="2.5" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.2" />
        </svg>
      );
    }

    case '💪': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M11 49 C11 33 18 22 25 15 C28 12 34 14 33 19 L29 29 C35 26 45 27 48 36 C51 44 46 53 34 54 H17 C13 54 11 52 11 49 Z" fill={skin.mid} stroke={skin.stroke} strokeWidth="1.6" />
          <path d="M29 36 Q37 31 44 38" fill="none" stroke={skin.stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }

    case '🙏': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <linearGradient id={`${id}_pray`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={skin.hi} />
              <stop offset="65%" stopColor={skin.mid} />
              <stop offset="100%" stopColor={skin.shadow} />
            </linearGradient>
          </defs>
          <path d="M17 11 L21 17 M32 6 V13 M47 11 L43 17" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M32 16 L18 44 L29 52 L32 16 Z" fill={`url(#${id}_pray)`} stroke={skin.stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M32 16 L46 44 L35 52 L32 16 Z" fill={`url(#${id}_pray)`} stroke={skin.stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M12 48 L22 41 L29 53 L18 58 Z" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.4" />
          <path d="M52 48 L42 41 L35 53 L46 58 Z" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.4" />
        </svg>
      );
    }

    case '🔥': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <defs>
            <linearGradient id={`${id}_flame`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFE066" />
              <stop offset="45%" stopColor="#FF8C00" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <path
            d="M34 6 C35 16 48 22 48 37 C48 48 40 56 31 56 C20 56 14 48 14 37 C14 27 22 20 24 14 C26 19 29 22 31 22 C31 15 32 10 34 6 Z"
            fill={`url(#${id}_flame)`}
            stroke="#C2410C"
            strokeWidth="1.2"
          />
          <path d="M32 28 C37 33 40 39 39 45 C38 51 35 54 31 54 C26 54 23 49 23 43 C23 36 28 32 32 28 Z" fill="#FFE66D" />
        </svg>
      );
    }

    case '✨': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M26 8 L31 24 L47 29 L31 34 L26 50 L21 34 L5 29 L21 24 Z" fill="#FFD43B" stroke="#E67700" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M49 10 L51.5 17.5 L59 20 L51.5 22.5 L49 30 L46.5 22.5 L39 20 L46.5 17.5 Z" fill="#FFE066" stroke="#E67700" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M47 38 L49 44 L55 46 L49 48 L47 54 L45 48 L39 46 L45 44 Z" fill="#FFD43B" stroke="#E67700" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    }

    case '🎉': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <path d="M10 54 L22 24 L40 42 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M18 33 L32 46 M14 43 L24 51" stroke="#EF4444" strokeWidth="2.4" />
          <path d="M31 22 C35 14 42 12 48 15" fill="none" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
          <path d="M42 29 C48 25 53 28 56 34" fill="none" stroke="#EC4899" strokeWidth="3" strokeLinecap="round" />
          <circle cx="38" cy="9" r="3" fill="#22C55E" />
          <circle cx="53" cy="21" r="3" fill="#FACC15" />
          <circle cx="48" cy="44" r="2.8" fill="#8B5CF6" />
        </svg>
      );
    }

    case '💯': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label={emoji}>
          <text x="8" y="39" fontSize="29" fontWeight="900" fill="#EF4444" stroke="#991B1B" strokeWidth="1" transform="rotate(-7 32 32)">100</text>
          <path d="M10 47 L53 42" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 53 L51 48.5" stroke="#EF4444" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }

    case '🇧🇩': {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`inline-block align-middle shrink-0 ${className}`} aria-label="Bangladesh Flag">
          <rect x="6" y="13" width="52" height="38" rx="4.5" fill="#006A4E" stroke="#004935" strokeWidth="1.4" />
          <circle cx="29.5" cy="32" r="11.5" fill="#F42A41" />
          <rect x="6" y="13" width="52" height="10" rx="4.5" fill="#FFFFFF" opacity="0.14" />
        </svg>
      );
    }

    default:
      return (
        <span
          className={`inline-flex items-center justify-center leading-none select-none align-middle ${className}`}
          style={{ fontSize: `${Math.round(size * 0.86)}px`, width: `${size}px`, height: `${size}px` }}
          aria-label={emoji}
        >
          {emoji}
        </span>
      );
  }
};

const CUSTOM_TOUCHWIZ_SET = new Set([
  '😀',
  '😃',
  '😄',
  '😁',
  '😆',
  '😅',
  '😂',
  '🤣',
  '😊',
  '🙂',
  '😌',
  '😇',
  '😉',
  '😜',
  '😝',
  '😍',
  '🥰',
  '😘',
  '🥳',
  '😎',
  '🤔',
  '🙄',
  '😱',
  '😴',
  '😭',
  '😢',
  '😡',
  '😠',
  '🤬',
  '😈',
  '🤖',
  '❤️',
  '❤',
  '💖',
  '💕',
  '💚',
  '💔',
  '👍',
  '👏',
  '🙌',
  '👌',
  '✌️',
  '✌',
  '💪',
  '🙏',
  '🔥',
  '✨',
  '🎉',
  '💯',
  '🇧🇩',
]);

const NOTE7_TOKEN_REGEX =
  /(🇧🇩|💯|🎉|🤖|🥳|🙄|😱|😴|😇|😅|😆|😜|😝|🥰|🤬|👏|🙌|👌|✌️|✌|💪|💔|(?:😀|😃|😄|😁|😂|🤣|😊|🙂|😌|😉|😍|😘|😎|🤔|😭|😢|😡|😠|😈|❤️|❤|💖|💕|💚|👍|🙏|🔥|✨)(?:🏻|🏼|🏽|🏾|🏿)?)/g;

export const EmojiRichText: React.FC<{
  text: string;
  emojiSize?: number;
}> = ({ text, emojiSize = 20 }) => {
  if (!text) return null;
  const parts = text.split(NOTE7_TOKEN_REGEX);
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        const { baseChar } = stripSkinToneModifier(part);
        const normalized = baseChar.replace(/\uFE0F$/, '');
        if (part === '🇧🇩' || CUSTOM_TOUCHWIZ_SET.has(baseChar) || CUSTOM_TOUCHWIZ_SET.has(normalized)) {
          return (
            <Note7EmojiGlyph
              key={idx}
              emoji={part}
              size={emojiSize}
              className="mx-[1px] -mt-0.5"
            />
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};
