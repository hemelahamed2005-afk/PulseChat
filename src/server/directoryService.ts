import crypto from 'node:crypto';
import {
  buildInvitationLink,
  normalizeLookupIdentifier,
  normalizePhoneNumber,
  type AccountLookupKind,
} from '../utils/phone.ts';
import { SlidingWindowRateLimiter } from './cortexService.ts';
import { getFirebaseConfigIds, type FirestoreRestStore } from './firestoreRest.ts';

export type DiscoverabilitySetting = 'everyone' | 'nobody';

export interface PublicContactMatch {
  uid: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  isSelf: boolean;
  isBlockedByMe: boolean;
}

export interface PhoneLookupResponse {
  found: boolean;
  normalizedPhone: string;
  contact?: PublicContactMatch;
  invite?: {
    inviteUrl: string;
    messageText: string;
    smsHref: string;
    whatsappHref: string;
  };
}

export interface AccountLookupResponse {
  found: boolean;
  kind: AccountLookupKind;
  normalizedIdentifier: string;
  contact?: PublicContactMatch;
  invite?: {
    inviteUrl: string;
    messageText: string;
    smsHref: string;
    whatsappHref: string;
  };
}

export interface ContactSyncInputItem {
  name?: string;
  phone: string;
}

export interface ContactSyncRegisteredItem {
  inputName?: string;
  normalizedPhone: string;
  contact: PublicContactMatch;
}

export interface ContactSyncUnregisteredItem {
  inputName?: string;
  normalizedPhone: string;
  invite: {
    inviteUrl: string;
    messageText: string;
    smsHref: string;
    whatsappHref: string;
  };
}

export interface ContactSyncResponse {
  registered: ContactSyncRegisteredItem[];
  unregistered: ContactSyncUnregisteredItem[];
  invalidCount: number;
}

export interface DirectoryProfilePayload {
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  discoverable?: DiscoverabilitySetting;
}

interface OtpChallengeRecord {
  uid: string;
  phoneNormalized: string;
  salt: string;
  codeHashHex: string;
  expiresAt: number;
  attemptsLeft: number;
}

export interface SmsSender {
  isConfigured(): boolean;
  sendOtp(toPhone: string, code: string): Promise<void>;
}

export class TwilioSmsSender implements SmsSender {
  isConfigured(): boolean {
    return Boolean(
      process.env.TWILIO_ACCOUNT_SID?.trim() &&
        process.env.TWILIO_AUTH_TOKEN?.trim() &&
        process.env.TWILIO_FROM_NUMBER?.trim()
    );
  }

  async sendOtp(toPhone: string, code: string): Promise<void> {
    const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
    const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim() || '';

    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('SMS provider is not configured on this server.');
    }

    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const body = new URLSearchParams({
      To: toPhone,
      From: fromNumber,
      Body: `Your PulseChat verification code is ${code}. It expires in 5 minutes. Never share this code.`,
    });

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to dispatch SMS verification (${res.status}): ${errText.slice(0, 200)}`);
    }
  }
}

export function hashPhoneNumber(normalizedE164: string, customSalt?: string): string {
  const secret =
    customSalt ??
    (process.env.PHONE_HASH_SALT?.trim() || `${getFirebaseConfigIds().projectId}:pulsechat-phone-hmac-v1`);
  return crypto.createHmac('sha256', secret).update(normalizedE164).digest('hex');
}

export function hashAccountIdentifier(
  kind: 'email' | 'username',
  normalizedValue: string,
  customSalt?: string
): string {
  const secret =
    customSalt ??
    (process.env.PHONE_HASH_SALT?.trim() || `${getFirebaseConfigIds().projectId}:pulsechat-phone-hmac-v1`);
  return crypto
    .createHmac('sha256', secret)
    .update(`${kind}:${normalizedValue.trim().toLowerCase()}`)
    .digest('hex');
}

function hashOtpCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function cleanUsername(username?: string): string {
  if (!username) return '';
  return username.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 32);
}

export class DirectoryService {
  private readonly store: FirestoreRestStore;
  private readonly smsSender: SmsSender;
  private readonly otpStore = new Map<string, OtpChallengeRecord>();
  private readonly lookupLimiter = new SlidingWindowRateLimiter(20, 60_000);
  private readonly syncLimiter = new SlidingWindowRateLimiter(6, 60_000);
  private readonly otpLimiter = new SlidingWindowRateLimiter(5, 10 * 60_000);
  private readonly hashSalt?: string;

  constructor(options: { store: FirestoreRestStore; smsSender?: SmsSender; hashSalt?: string }) {
    this.store = options.store;
    this.smsSender = options.smsSender ?? new TwilioSmsSender();
    this.hashSalt = options.hashSalt;
  }

  private hashPhone(normalizedE164: string): string {
    return hashPhoneNumber(normalizedE164, this.hashSalt);
  }

  private hashIdentifier(kind: 'email' | 'username', normalizedValue: string): string {
    return hashAccountIdentifier(kind, normalizedValue, this.hashSalt);
  }

  private async isBlocked(blockerUid: string, blockedUid: string, idToken: string): Promise<boolean> {
    if (!blockerUid || !blockedUid || blockerUid === blockedUid) return false;
    try {
      const blockDoc = await this.store.getDocument('blocks', `${blockerUid}_${blockedUid}`, idToken);
      return Boolean(blockDoc);
    } catch {
      return false;
    }
  }

  async lookupPhoneNumber(params: {
    callerUid: string;
    idToken: string;
    rawPhone: string;
    defaultCountryCode?: string;
    origin: string;
    inviterName?: string;
    skipRateLimit?: boolean;
  }): Promise<PhoneLookupResponse> {
    if (!params.skipRateLimit) {
      const rate = this.lookupLimiter.check(params.callerUid);
      if (!rate.allowed) {
        const err = new Error(
          `Too many phone lookups. Please wait ${rate.retryAfterSec} seconds before searching again.`
        );
        (err as Error & { status?: number }).status = 429;
        throw err;
      }
    }

    const normalized = normalizePhoneNumber(params.rawPhone, params.defaultCountryCode || '+880');
    if (!normalized) {
      const err = new Error('Please enter a valid international phone number including country code.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const phoneHash = this.hashPhone(normalized);
    const entry = await this.store.getDocument('phoneDirectory', phoneHash, params.idToken);

    const targetUid = typeof entry?.uid === 'string' ? entry.uid : '';
    const discoverable = entry?.discoverable === 'everyone' ? 'everyone' : 'nobody';
    const isSelf = targetUid === params.callerUid;

    if (!entry || !targetUid || (!isSelf && discoverable !== 'everyone')) {
      return {
        found: false,
        normalizedPhone: normalized,
        invite: buildInvitationLink(params.origin, params.inviterName),
      };
    }

    if (!isSelf) {
      const blockedCaller = await this.isBlocked(targetUid, params.callerUid, params.idToken);
      if (blockedCaller) {
        return {
          found: false,
          normalizedPhone: normalized,
          invite: buildInvitationLink(params.origin, params.inviterName),
        };
      }
    }

    const isBlockedByMe = isSelf
      ? false
      : await this.isBlocked(params.callerUid, targetUid, params.idToken);

    return {
      found: true,
      normalizedPhone: normalized,
      contact: {
        uid: targetUid,
        displayName: String(entry.displayName || 'PulseChat User').slice(0, 80),
        username: typeof entry.username === 'string' && entry.username ? entry.username : undefined,
        photoURL: typeof entry.photoURL === 'string' && entry.photoURL ? entry.photoURL : undefined,
        about: typeof entry.about === 'string' && entry.about ? entry.about : undefined,
        isSelf,
        isBlockedByMe,
      },
    };
  }

  async syncContactsBatch(params: {
    callerUid: string;
    idToken: string;
    contacts: ContactSyncInputItem[];
    defaultCountryCode?: string;
    origin: string;
    inviterName?: string;
  }): Promise<ContactSyncResponse> {
    const rate = this.syncLimiter.check(params.callerUid);
    if (!rate.allowed) {
      const err = new Error(
        `Contact sync rate limit reached. Please wait ${rate.retryAfterSec} seconds.`
      );
      (err as Error & { status?: number }).status = 429;
      throw err;
    }

    if (!Array.isArray(params.contacts) || params.contacts.length === 0) {
      const err = new Error('Please provide at least one contact to sync.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    if (params.contacts.length > 50) {
      const err = new Error('Maximum 50 contacts can be synced in a single batch.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const deduped = new Map<string, string | undefined>();
    let invalidCount = 0;

    for (const item of params.contacts) {
      if (!item || typeof item.phone !== 'string') {
        invalidCount += 1;
        continue;
      }
      const normalized = normalizePhoneNumber(item.phone, params.defaultCountryCode || '+880');
      if (!normalized) {
        invalidCount += 1;
        continue;
      }
      if (!deduped.has(normalized)) {
        const cleanName = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : undefined;
        deduped.set(normalized, cleanName || undefined);
      }
    }

    const entries = Array.from(deduped.entries());
    const registered: ContactSyncRegisteredItem[] = [];
    const unregistered: ContactSyncUnregisteredItem[] = [];

    const concurrency = 8;
    for (let i = 0; i < entries.length; i += concurrency) {
      const slice = entries.slice(i, i + concurrency);
      const settled = await Promise.all(
        slice.map(async ([normalizedPhone, inputName]) => {
          const result = await this.lookupPhoneNumber({
            callerUid: params.callerUid,
            idToken: params.idToken,
            rawPhone: normalizedPhone,
            defaultCountryCode: params.defaultCountryCode,
            origin: params.origin,
            inviterName: params.inviterName,
            skipRateLimit: true,
          });
          return { normalizedPhone, inputName, result };
        })
      );

      for (const row of settled) {
        if (row.result.found && row.result.contact) {
          registered.push({
            inputName: row.inputName,
            normalizedPhone: row.normalizedPhone,
            contact: row.result.contact,
          });
        } else {
          unregistered.push({
            inputName: row.inputName,
            normalizedPhone: row.normalizedPhone,
            invite: row.result.invite ?? buildInvitationLink(params.origin, params.inviterName),
          });
        }
      }
    }

    return { registered, unregistered, invalidCount };
  }

  async requestPhoneOtp(params: {
    callerUid: string;
    idToken: string;
    rawPhone: string;
    defaultCountryCode?: string;
  }): Promise<{
    sent: boolean;
    smsConfigured: boolean;
    normalizedPhone: string;
    expiresInSeconds: number;
    message: string;
  }> {
    const rate = this.otpLimiter.check(params.callerUid);
    if (!rate.allowed) {
      const err = new Error(
        `Too many verification attempts. Please wait ${rate.retryAfterSec} seconds.`
      );
      (err as Error & { status?: number }).status = 429;
      throw err;
    }

    const normalized = normalizePhoneNumber(params.rawPhone, params.defaultCountryCode || '+880');
    if (!normalized) {
      const err = new Error('Please enter a valid international phone number.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const phoneHash = this.hashPhone(normalized);
    const existing = await this.store.getDocument('phoneDirectory', phoneHash, params.idToken);
    if (existing && typeof existing.uid === 'string' && existing.uid !== params.callerUid) {
      const err = new Error('This phone number is already registered to another PulseChat account.');
      (err as Error & { status?: number }).status = 409;
      throw err;
    }

    if (!this.smsSender.isConfigured()) {
      return {
        sent: false,
        smsConfigured: false,
        normalizedPhone: normalized,
        expiresInSeconds: 0,
        message:
          'Paid SMS gateway is not required. Use Firebase Phone Authentication (supports official Firebase test phone numbers for free development) or save this number as unverified.',
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHashHex = hashOtpCode(code, salt);

    this.otpStore.set(`${params.callerUid}:${normalized}`, {
      uid: params.callerUid,
      phoneNormalized: normalized,
      salt,
      codeHashHex,
      expiresAt: Date.now() + 5 * 60_000,
      attemptsLeft: 5,
    });

    await this.smsSender.sendOtp(normalized, code);

    return {
      sent: true,
      smsConfigured: true,
      normalizedPhone: normalized,
      expiresInSeconds: 300,
      message: `A 6-digit verification code has been sent to ${normalized}.`,
    };
  }

  async verifyPhoneOtp(params: {
    callerUid: string;
    idToken: string;
    rawPhone: string;
    defaultCountryCode?: string;
    code: string;
    profile: DirectoryProfilePayload;
  }): Promise<{ verified: boolean; normalizedPhone: string; discoverable: DiscoverabilitySetting }> {
    const normalized = normalizePhoneNumber(params.rawPhone, params.defaultCountryCode || '+880');
    if (!normalized) {
      const err = new Error('Invalid phone number.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const cleanCode = params.code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      const err = new Error('Please enter the 6-digit verification code.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const key = `${params.callerUid}:${normalized}`;
    const challenge = this.otpStore.get(key);
    if (!challenge) {
      const err = new Error('No active verification session found. Please request a new code.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    if (Date.now() > challenge.expiresAt) {
      this.otpStore.delete(key);
      const err = new Error('Verification code expired. Please request a new code.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    if (challenge.attemptsLeft <= 0) {
      this.otpStore.delete(key);
      const err = new Error('Maximum verification attempts exceeded. Please request a new code.');
      (err as Error & { status?: number }).status = 429;
      throw err;
    }

    const candidateHash = Buffer.from(hashOtpCode(cleanCode, challenge.salt), 'hex');
    const expectedHash = Buffer.from(challenge.codeHashHex, 'hex');
    const matches =
      candidateHash.length === expectedHash.length &&
      crypto.timingSafeEqual(candidateHash, expectedHash);

    if (!matches) {
      challenge.attemptsLeft -= 1;
      if (challenge.attemptsLeft <= 0) {
        this.otpStore.delete(key);
      }
      const err = new Error('Incorrect verification code.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    this.otpStore.delete(key);
    const discoverable: DiscoverabilitySetting =
      params.profile.discoverable === 'nobody' ? 'nobody' : 'everyone';

    await this.claimVerifiedPhone({
      callerUid: params.callerUid,
      idToken: params.idToken,
      normalizedPhone: normalized,
      profile: { ...params.profile, discoverable },
    });

    return { verified: true, normalizedPhone: normalized, discoverable };
  }

  async claimVerifiedPhone(params: {
    callerUid: string;
    idToken: string;
    normalizedPhone: string;
    profile: DirectoryProfilePayload;
  }): Promise<void> {
    const phoneHash = this.hashPhone(params.normalizedPhone);
    const existing = await this.store.getDocument('phoneDirectory', phoneHash, params.idToken);

    if (existing && typeof existing.uid === 'string' && existing.uid !== params.callerUid) {
      const err = new Error('This phone number is already registered to another PulseChat account.');
      (err as Error & { status?: number }).status = 409;
      throw err;
    }

    const discoverable: DiscoverabilitySetting =
      params.profile.discoverable === 'nobody' ? 'nobody' : 'everyone';

    const userDoc = await this.store.getDocument('users', params.callerUid, params.idToken);
    const prevNormalized =
      typeof userDoc?.phoneNormalized === 'string' ? userDoc.phoneNormalized : '';

    if (prevNormalized && prevNormalized !== params.normalizedPhone) {
      const oldHash = this.hashPhone(prevNormalized);
      if (oldHash !== phoneHash) {
        await this.store.deleteDocument('phoneDirectory', oldHash, params.idToken).catch(() => {});
      }
    }

    const dirFields = {
      uid: params.callerUid,
      displayName: (params.profile.displayName || 'PulseChat User').trim().slice(0, 80) || 'PulseChat User',
      username: cleanUsername(params.profile.username),
      photoURL: (params.profile.photoURL || '').trim().slice(0, 1000),
      about: (params.profile.about || 'Hey there! I am using PulseChat.').trim().slice(0, 140),
      discoverable,
    };

    if (!existing) {
      await this.store.createDocumentWithServerTime(
        'phoneDirectory',
        phoneHash,
        dirFields,
        ['updatedAt'],
        params.idToken
      );
    } else {
      await this.store.upsertDocumentWithServerTime(
        'phoneDirectory',
        phoneHash,
        dirFields,
        ['uid', 'displayName', 'username', 'photoURL', 'about', 'discoverable'],
        ['updatedAt'],
        params.idToken
      );
    }

    if (userDoc) {
      await this.store.upsertDocumentWithServerTime(
        'users',
        params.callerUid,
        {
          phone: params.normalizedPhone,
          phoneNormalized: params.normalizedPhone,
          phoneVerified: true,
          phoneDiscoverable: discoverable,
          ...(params.profile.username !== undefined ? { username: cleanUsername(params.profile.username) } : {}),
        },
        [
          'phone',
          'phoneNormalized',
          'phoneVerified',
          'phoneDiscoverable',
          ...(params.profile.username !== undefined ? ['username'] : []),
        ],
        ['updatedAt'],
        params.idToken
      );
    }
  }

  async syncDirectoryProfile(params: {
    callerUid: string;
    idToken: string;
    profile: DirectoryProfilePayload;
  }): Promise<{ synced: boolean }> {
    const userDoc = await this.store.getDocument('users', params.callerUid, params.idToken);
    const phoneNormalized =
      typeof userDoc?.phoneNormalized === 'string' ? userDoc.phoneNormalized : '';
    const phoneVerified = Boolean(userDoc?.phoneVerified);

    if (!phoneNormalized || !phoneVerified) {
      return { synced: false };
    }

    const phoneHash = this.hashPhone(phoneNormalized);
    const existing = await this.store.getDocument('phoneDirectory', phoneHash, params.idToken);
    if (existing && typeof existing.uid === 'string' && existing.uid !== params.callerUid) {
      return { synced: false };
    }

    const discoverable: DiscoverabilitySetting =
      params.profile.discoverable === 'nobody'
        ? 'nobody'
        : params.profile.discoverable === 'everyone'
          ? 'everyone'
          : userDoc?.phoneDiscoverable === 'nobody'
            ? 'nobody'
            : 'everyone';

    await this.store.upsertDocumentWithServerTime(
      'phoneDirectory',
      phoneHash,
      {
        uid: params.callerUid,
        displayName: (params.profile.displayName || String(userDoc?.displayName || 'PulseChat User'))
          .trim()
          .slice(0, 80),
        username: cleanUsername(
          params.profile.username !== undefined
            ? params.profile.username
            : typeof userDoc?.username === 'string'
              ? userDoc.username
              : ''
        ),
        photoURL: (params.profile.photoURL ?? String(userDoc?.photoURL || '')).trim().slice(0, 1000),
        about: (params.profile.about ?? String(userDoc?.about || '')).trim().slice(0, 140),
        discoverable,
      },
      ['uid', 'displayName', 'username', 'photoURL', 'about', 'discoverable'],
      ['updatedAt'],
      params.idToken
    );

    return { synced: true };
  }

  async lookupAccount(params: {
    callerUid: string;
    idToken: string;
    identifier: string;
    defaultCountryCode?: string;
    origin: string;
    inviterName?: string;
  }): Promise<AccountLookupResponse> {
    const parsed = normalizeLookupIdentifier(params.identifier, params.defaultCountryCode || '+880');
    if (!parsed) {
      const err = new Error('Enter a valid email address, @username, or phone number.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    if (parsed.kind === 'phone') {
      const phoneRes = await this.lookupPhoneNumber({
        callerUid: params.callerUid,
        idToken: params.idToken,
        rawPhone: parsed.normalized,
        defaultCountryCode: params.defaultCountryCode,
        origin: params.origin,
        inviterName: params.inviterName,
      });
      return {
        found: phoneRes.found,
        kind: 'phone',
        normalizedIdentifier: phoneRes.normalizedPhone,
        contact: phoneRes.contact,
        invite: phoneRes.invite,
      };
    }

    const rate = this.lookupLimiter.check(params.callerUid);
    if (!rate.allowed) {
      const err = new Error(
        `Too many account lookups. Please wait ${rate.retryAfterSec} seconds before searching again.`
      );
      (err as Error & { status?: number }).status = 429;
      throw err;
    }

    const hashKey = this.hashIdentifier(parsed.kind, parsed.normalized);
    const entry = await this.store.getDocument('accountDirectory', hashKey, params.idToken);

    const targetUid = typeof entry?.uid === 'string' ? entry.uid : '';
    const discoverable = entry?.discoverable === 'everyone' ? 'everyone' : 'nobody';
    const isSelf = targetUid === params.callerUid;

    if (!entry || !targetUid || (!isSelf && discoverable !== 'everyone')) {
      return {
        found: false,
        kind: parsed.kind,
        normalizedIdentifier: parsed.normalized,
        invite: buildInvitationLink(params.origin, params.inviterName),
      };
    }

    if (!isSelf) {
      const blockedCaller = await this.isBlocked(targetUid, params.callerUid, params.idToken);
      if (blockedCaller) {
        return {
          found: false,
          kind: parsed.kind,
          normalizedIdentifier: parsed.normalized,
          invite: buildInvitationLink(params.origin, params.inviterName),
        };
      }
    }

    const isBlockedByMe = isSelf
      ? false
      : await this.isBlocked(params.callerUid, targetUid, params.idToken);

    return {
      found: true,
      kind: parsed.kind,
      normalizedIdentifier: parsed.normalized,
      contact: {
        uid: targetUid,
        displayName: String(entry.displayName || 'PulseChat User').slice(0, 80),
        username: typeof entry.username === 'string' && entry.username ? entry.username : undefined,
        photoURL: typeof entry.photoURL === 'string' && entry.photoURL ? entry.photoURL : undefined,
        about: typeof entry.about === 'string' && entry.about ? entry.about : undefined,
        isSelf,
        isBlockedByMe,
      },
    };
  }

  async syncAccountDirectory(params: {
    callerUid: string;
    idToken: string;
    email?: string;
    profile: DirectoryProfilePayload;
  }): Promise<{ syncedKeys: number; usernameConflict?: boolean }> {
    const userDoc = await this.store.getDocument('users', params.callerUid, params.idToken);
    const cleanUser = cleanUsername(
      params.profile.username !== undefined
        ? params.profile.username
        : typeof userDoc?.username === 'string'
          ? userDoc.username
          : ''
    );
    const discoverable: DiscoverabilitySetting =
      params.profile.discoverable === 'nobody'
        ? 'nobody'
        : params.profile.discoverable === 'everyone'
          ? 'everyone'
          : userDoc?.phoneDiscoverable === 'nobody'
            ? 'nobody'
            : 'everyone';

    const dirFields = {
      uid: params.callerUid,
      displayName:
        (params.profile.displayName || String(userDoc?.displayName || 'PulseChat User'))
          .trim()
          .slice(0, 80) || 'PulseChat User',
      username: cleanUser,
      photoURL: (params.profile.photoURL ?? String(userDoc?.photoURL || '')).trim().slice(0, 1000),
      about: (params.profile.about ?? String(userDoc?.about || 'Hey there! I am using PulseChat.'))
        .trim()
        .slice(0, 140),
      discoverable,
    };

    let syncedKeys = 0;
    let usernameConflict = false;

    const cleanEmail = (params.email || (typeof userDoc?.email === 'string' ? userDoc.email : ''))
      .trim()
      .toLowerCase();
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const emailHash = this.hashIdentifier('email', cleanEmail);
      const existingEmail = await this.store.getDocument('accountDirectory', emailHash, params.idToken);
      if (!existingEmail) {
        await this.store.createDocumentWithServerTime(
          'accountDirectory',
          emailHash,
          dirFields,
          ['updatedAt'],
          params.idToken
        );
        syncedKeys += 1;
      } else if (existingEmail.uid === params.callerUid) {
        await this.store.upsertDocumentWithServerTime(
          'accountDirectory',
          emailHash,
          dirFields,
          ['uid', 'displayName', 'username', 'photoURL', 'about', 'discoverable'],
          ['updatedAt'],
          params.idToken
        );
        syncedKeys += 1;
      }
    }

    if (cleanUser.length >= 2) {
      const usernameHash = this.hashIdentifier('username', cleanUser.toLowerCase());
      const existingUsername = await this.store.getDocument('accountDirectory', usernameHash, params.idToken);
      if (!existingUsername) {
        await this.store.createDocumentWithServerTime(
          'accountDirectory',
          usernameHash,
          dirFields,
          ['updatedAt'],
          params.idToken
        );
        syncedKeys += 1;
      } else if (existingUsername.uid === params.callerUid) {
        await this.store.upsertDocumentWithServerTime(
          'accountDirectory',
          usernameHash,
          dirFields,
          ['uid', 'displayName', 'username', 'photoURL', 'about', 'discoverable'],
          ['updatedAt'],
          params.idToken
        );
        syncedKeys += 1;
      } else {
        usernameConflict = true;
      }
    }

    return { syncedKeys, ...(usernameConflict ? { usernameConflict: true } : {}) };
  }
}
