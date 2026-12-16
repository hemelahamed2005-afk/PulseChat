export interface CountryOption {
  code: string; // e.g. '+880'
  iso: string;  // e.g. 'BD'
  name: string;
  placeholder: string;
}

export const COUNTRY_CODES: CountryOption[] = [
  { code: '+880', iso: 'BD', name: 'Bangladesh', placeholder: '1712-345678' },
  { code: '+1', iso: 'US', name: 'United States / Canada', placeholder: '415-555-0192' },
  { code: '+44', iso: 'GB', name: 'United Kingdom', placeholder: '7700 900077' },
  { code: '+91', iso: 'IN', name: 'India', placeholder: '98765 43210' },
  { code: '+971', iso: 'AE', name: 'United Arab Emirates', placeholder: '50 123 4567' },
  { code: '+966', iso: 'SA', name: 'Saudi Arabia', placeholder: '50 123 4567' },
  { code: '+65', iso: 'SG', name: 'Singapore', placeholder: '8123 4567' },
  { code: '+60', iso: 'MY', name: 'Malaysia', placeholder: '12-345 6789' },
  { code: '+61', iso: 'AU', name: 'Australia', placeholder: '412 345 678' },
  { code: '+49', iso: 'DE', name: 'Germany', placeholder: '151 23456789' },
  { code: '+33', iso: 'FR', name: 'France', placeholder: '6 12 34 56 78' },
  { code: '+81', iso: 'JP', name: 'Japan', placeholder: '90-1234-5678' },
];

export function normalizePhoneNumber(rawInput: string, defaultCountryCode = '+880'): string | null {
  const cleaned = rawInput.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  let digitsWithPlus = cleaned;

  if (digitsWithPlus.startsWith('00')) {
    digitsWithPlus = '+' + digitsWithPlus.slice(2);
  }

  if (!digitsWithPlus.startsWith('+')) {
    const ccDigits = defaultCountryCode.replace(/\D/g, '');
    let national = digitsWithPlus.replace(/\D/g, '');
    if (!national) return null;

    if (ccDigits === '880') {
      if (national.startsWith('880')) {
        national = national.slice(3);
      }
      if (national.startsWith('0')) {
        national = national.slice(1);
      }
    } else if (national.startsWith(ccDigits) && national.length > 9) {
      national = national.slice(ccDigits.length);
    } else if (national.startsWith('0') && ccDigits !== '1') {
      national = national.slice(1);
    }

    digitsWithPlus = `+${ccDigits}${national}`;
  } else {
    const body = digitsWithPlus.slice(1).replace(/\D/g, '');
    if (body.startsWith('8800') && body.length === 14) {
      digitsWithPlus = `+880${body.slice(4)}`;
    } else {
      digitsWithPlus = `+${body}`;
    }
  }

  if (!/^\+[1-9]\d{6,14}$/.test(digitsWithPlus)) {
    return null;
  }
  return digitsWithPlus;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

export function buildInvitationLink(origin: string, inviterName?: string): {
  inviteUrl: string;
  messageText: string;
  smsHref: string;
  whatsappHref: string;
} {
  const base = origin.replace(/\/$/, '');
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const inviteUrl = `${base}/?invite=${code}`;
  const who = inviterName ? `${inviterName} invited you to` : 'Join me on';
  const messageText = `${who} PulseChat! Fast messaging & Cortex AI assistant across Web, Android, and iPhone: ${inviteUrl}`;
  const encoded = encodeURIComponent(messageText);

  return {
    inviteUrl,
    messageText,
    smsHref: `sms:?body=${encoded}`,
    whatsappHref: `https://wa.me/?text=${encoded}`,
  };
}

export function getDirectChatId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `dm_${first}_${second}`;
}

export type AccountLookupKind = 'email' | 'username' | 'phone';

export function normalizeLookupIdentifier(
  rawInput: string,
  defaultCountryCode = '+880'
): { kind: AccountLookupKind; normalized: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { kind: 'email', normalized: trimmed.toLowerCase().slice(0, 254) };
  }

  if (trimmed.startsWith('@') || /[a-zA-Z]/.test(trimmed)) {
    const clean = trimmed
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._]/g, '')
      .toLowerCase()
      .slice(0, 32);
    if (clean.length >= 2) {
      return { kind: 'username', normalized: clean };
    }
    return null;
  }

  const phone = normalizePhoneNumber(trimmed, defaultCountryCode);
  if (!phone) return null;
  return { kind: 'phone', normalized: phone };
}

