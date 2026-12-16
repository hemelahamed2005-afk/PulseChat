import type {
  AccountLookupResult,
  ContactSyncResult,
  DiscoverabilityMode,
  PhoneLookupResult,
} from '../types/chat';
import { auth } from './firebaseClient';

async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken(forceRefresh);
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function lookupPhoneAccount(
  phone: string,
  defaultCountryCode = '+880',
  inviterName?: string
): Promise<PhoneLookupResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/contacts/lookup', {
    method: 'POST',
    headers,
    body: JSON.stringify({ phone, defaultCountryCode, inviterName }),
  });
  return handleJsonResponse<PhoneLookupResult>(res);
}

export async function lookupPulseChatAccount(
  identifier: string,
  defaultCountryCode = '+880',
  inviterName?: string
): Promise<AccountLookupResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/contacts/lookup-account', {
    method: 'POST',
    headers,
    body: JSON.stringify({ identifier, defaultCountryCode, inviterName }),
  });
  return handleJsonResponse<AccountLookupResult>(res);
}

export async function syncAccountDirectory(params: {
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  discoverable?: DiscoverabilityMode;
}): Promise<{ syncedKeys: number; usernameConflict?: boolean }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account/sync-directory', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function syncDeviceContactsBatch(
  contacts: Array<{ name?: string; phone: string }>,
  defaultCountryCode = '+880',
  inviterName?: string
): Promise<ContactSyncResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/contacts/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify({ contacts, defaultCountryCode, inviterName }),
  });
  return handleJsonResponse<ContactSyncResult>(res);
}

export async function requestPhoneVerificationOtp(
  phone: string,
  defaultCountryCode = '+880'
): Promise<{
  sent: boolean;
  smsConfigured: boolean;
  normalizedPhone: string;
  expiresInSeconds: number;
  message: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/phone/request-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ phone, defaultCountryCode }),
  });
  return handleJsonResponse(res);
}

export async function verifyPhoneVerificationOtp(params: {
  phone: string;
  defaultCountryCode?: string;
  code: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  discoverable?: DiscoverabilityMode;
}): Promise<{ verified: boolean; normalizedPhone: string; discoverable: DiscoverabilityMode }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/phone/verify-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function bindFirebasePhoneToDirectory(params: {
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  discoverable?: DiscoverabilityMode;
}): Promise<{ verified: boolean; normalizedPhone: string; discoverable: DiscoverabilityMode }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/phone/bind-firebase', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function syncDirectoryVisibility(params: {
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  discoverable?: DiscoverabilityMode;
}): Promise<{ synced: boolean }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/phone/sync-profile', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function uploadChatMedia(params: {
  mimeType: string;
  dataBase64: string;
  originalName?: string;
}): Promise<{
  fileName: string;
  url: string;
  attachmentType: 'image' | 'video' | 'audio' | 'document';
  sizeBytes: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}
