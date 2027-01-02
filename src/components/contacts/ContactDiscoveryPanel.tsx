import React, { useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Ban,
  Check,
  Copy,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  BlockedUser,
  ContactSyncResult,
  InvitePayload,
  PublicContactMatch,
  SavedContact,
  UserProfile,
} from '../../types/chat';
import {
  buildInvitationLink,
  COUNTRY_CODES,
  normalizeLookupIdentifier,
  normalizePhoneNumber,
} from '../../utils/phone';
import {
  lookupPhoneAccount,
  lookupPulseChatAccount,
  syncDeviceContactsBatch,
} from '../../services/contactsApi';
import {
  blockUser,
  saveUserContact,
  unblockUser,
} from '../../services/firebaseClient';

interface NavigatorContactsExtension {
  contacts?: {
    select?: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
  };
}

interface ContactDiscoveryPanelProps {
  profile: UserProfile;
  savedContacts: SavedContact[];
  blockedUsers: BlockedUser[];
  onClose: () => void;
  onOpenDirectChat: (contact: PublicContactMatch) => Promise<void>;
  onOpenPhoneVerify: () => void;
  variant?: 'web' | 'android' | 'ios';
}

export const ContactDiscoveryPanel: React.FC<ContactDiscoveryPanelProps> = ({
  profile,
  savedContacts,
  blockedUsers,
  onClose,
  onOpenDirectChat,
  onOpenPhoneVerify,
  variant = 'web',
}) => {
  const [searchMode, setSearchMode] = useState<'phone' | 'account'>('phone');
  const [countryCode, setCountryCode] = useState('+880');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchIdentifier, setSearchIdentifier] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    found: boolean;
    normalizedLabel: string;
    kind: 'phone' | 'email' | 'username';
    contact?: PublicContactMatch;
    invite?: InvitePayload;
  } | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openingChatUid, setOpeningChatUid] = useState<string | null>(null);

  // Contact Sync State (consent-gated)
  const [syncConsentGiven, setSyncConsentGiven] = useState(false);
  const [showManualSyncInput, setShowManualSyncInput] = useState(false);
  const [manualContactsText, setManualContactsText] = useState('');
  const [lastSyncedContacts, setLastSyncedContacts] = useState<Array<{ name?: string; phone: string }>>([]);
  const [syncResult, setSyncResult] = useState<ContactSyncResult | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const blockedUidSet = new Set(blockedUsers.map((b) => b.blockedUid));

  const handlePhoneLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);

    if (searchMode === 'account') {
      const parsed = normalizeLookupIdentifier(searchIdentifier, countryCode);
      if (!parsed) {
        setLookupError('Enter an email address (e.g. name@example.com) or @username.');
        return;
      }
      setSearching(true);
      try {
        const res = await lookupPulseChatAccount(searchIdentifier, countryCode, profile.displayName);
        setLookupResult({
          found: res.found,
          normalizedLabel:
            res.kind === 'username' ? `@${res.normalizedIdentifier}` : res.normalizedIdentifier,
          kind: res.kind,
          contact: res.contact,
          invite: res.invite,
        });
      } catch (err) {
        setLookupError(err instanceof Error ? err.message : 'Unable to search PulseChat account.');
      } finally {
        setSearching(false);
      }
      return;
    }

    const normalized = normalizePhoneNumber(searchPhone, countryCode);
    if (!normalized) {
      setLookupError('Enter a valid phone number with country code (e.g. +880 1712-345678).');
      return;
    }

    setSearching(true);
    try {
      const res = await lookupPhoneAccount(normalized, countryCode, profile.displayName);
      setLookupResult({
        found: res.found,
        normalizedLabel: res.normalizedPhone,
        kind: 'phone',
        contact: res.contact,
        invite: res.invite,
      });
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to search phone number.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyInvite = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareInvite = async (
    key: string,
    invite: { inviteUrl: string; messageText: string }
  ) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join me on PulseChat',
          text: invite.messageText,
          url: invite.inviteUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopyInvite(key, invite.inviteUrl);
  };

  const handleStartChat = async (match: PublicContactMatch) => {
    if (match.isSelf) {
      setLookupError('This phone number belongs to your own PulseChat account.');
      return;
    }
    setOpeningChatUid(match.uid);
    try {
      await onOpenDirectChat(match);
    } finally {
      setOpeningChatUid(null);
    }
  };

  const handleAddContact = async (match: PublicContactMatch, normalizedPhone: string) => {
    await saveUserContact(profile.uid, {
      contactUid: match.uid,
      displayName: match.displayName,
      username: match.username,
      phoneNormalized: normalizedPhone,
      about: match.about,
      photoURL: match.photoURL,
      isRegistered: true,
    });
  };

  const handleToggleBlock = async (uid: string, name: string) => {
    if (blockedUidSet.has(uid)) {
      await unblockUser(profile.uid, uid);
    } else {
      await blockUser(profile.uid, uid, name);
    }
    if (lookupResult?.contact?.uid === uid) {
      setLookupResult({
        ...lookupResult,
        contact: {
          ...lookupResult.contact,
          isBlockedByMe: !blockedUidSet.has(uid),
        },
      });
    }
  };

  const runSyncBatch = async (items: Array<{ name?: string; phone: string }>) => {
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await syncDeviceContactsBatch(items, countryCode, profile.displayName);
      setLastSyncedContacts(items);
      setSyncResult(res);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to synchronize contacts.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeviceContactPicker = async () => {
    setSyncError(null);
    const nav = navigator as unknown as NavigatorContactsExtension;
    if (!nav.contacts?.select) {
      setShowManualSyncInput(true);
      setSyncError(
        'Device Contact Picker API is only available on supported mobile browsers. Paste or enter contacts below to match them against PulseChat.'
      );
      return;
    }

    try {
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
      const items: Array<{ name?: string; phone: string }> = [];
      for (const person of picked) {
        const name = person.name?.[0] || undefined;
        for (const tel of person.tel ?? []) {
          if (tel.trim()) {
            items.push({ name, phone: tel.trim() });
          }
        }
      }
      if (items.length === 0) {
        setSyncError('No phone numbers were selected from your device.');
        return;
      }
      await runSyncBatch(items.slice(0, 50));
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Contact access was cancelled.');
    }
  };

  const handleManualBatchSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = manualContactsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: Array<{ name?: string; phone: string }> = lines.map((line) => {
      const parts = line.split(/[,\t|]/);
      if (parts.length >= 2) {
        return { name: parts[0].trim(), phone: parts.slice(1).join(' ').trim() };
      }
      return { phone: line };
    });

    if (parsed.length === 0) {
      setSyncError('Enter at least one phone number (e.g. "Rafiqul Islam, +8801712345678").');
      return;
    }

    await runSyncBatch(parsed.slice(0, 50));
  };

  const headerClasses =
    variant === 'ios'
      ? 'bg-[#f6f6f6] dark:bg-[#1c1c1e] text-[#111b21] dark:text-white border-b border-[#d1d1d6] dark:border-[#38383a]'
      : 'bg-[#008069] dark:bg-[#202c33] text-white';

  const genericInvite = buildInvitationLink(window.location.origin, profile.displayName);

  return (
    <div
      data-testid="contact-discovery-panel"
      className="flex flex-col h-full bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef]"
    >
      {/* WhatsApp Header */}
      <div className={`px-4 py-3.5 flex items-center justify-between shrink-0 ${headerClasses}`}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-[16px] font-semibold leading-tight">Select Contact</h2>
            <p className="text-[12px] opacity-80">
              {savedContacts.length} saved · Find people by phone or email
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPhoneVerify}
          className={`text-[12px] font-medium px-2.5 py-1 rounded-lg flex items-center gap-1.5 ${
            variant === 'ios'
              ? 'bg-[#007AFF]/10 text-[#007AFF]'
              : 'bg-white/15 hover:bg-white/25 text-white'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            {profile.phoneVerified
              ? 'My Phone'
              : profile.phoneNormalized
                ? 'Unverified'
                : 'Add Phone'}
          </span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#e9edef] dark:divide-[#202c33]">
        {/* Section 1: Search by Phone Number or Account */}
        <div className="p-4 space-y-3 bg-[#f7f8fa] dark:bg-[#182229]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[#008069] dark:text-[#00a884]">
              {searchMode === 'phone' ? 'Search by Phone Number' : 'Search by Email or @Username'}
            </span>
            <div className="inline-flex rounded-lg bg-[#e9edef] dark:bg-[#202c33] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => {
                  setSearchMode('phone');
                  setLookupError(null);
                  setLookupResult(null);
                }}
                className={`px-2 py-0.5 rounded-md ${
                  searchMode === 'phone'
                    ? 'bg-white dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                    : 'text-[#667781] dark:text-[#8696a0]'
                }`}
              >
                Phone
              </button>
              <button
                type="button"
                data-testid="account-search-mode-btn"
                onClick={() => {
                  setSearchMode('account');
                  setLookupError(null);
                  setLookupResult(null);
                }}
                className={`px-2 py-0.5 rounded-md ${
                  searchMode === 'account'
                    ? 'bg-white dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                    : 'text-[#667781] dark:text-[#8696a0]'
                }`}
              >
                Email / @User
              </button>
            </div>
          </div>

          <form onSubmit={handlePhoneLookup} className="space-y-2.5">
            {searchMode === 'phone' ? (
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  data-testid="country-code-select"
                  className="w-[112px] shrink-0 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] px-2 py-2 text-[12.5px] outline-none"
                  aria-label="Country code"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.iso} value={c.code}>
                      {c.code} {c.iso} ({c.name})
                    </option>
                  ))}
                </select>

                <div className="flex-1 min-w-0 flex items-center bg-white dark:bg-[#202c33] rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] px-2.5">
                  <Phone className="w-4 h-4 text-[#667781] mr-1.5 shrink-0" />
                  <input
                    type="tel"
                    data-testid="phone-search-input"
                    value={searchPhone}
                    onChange={(e) => setSearchPhone(e.target.value)}
                    placeholder="Phone number..."
                    className="w-full min-w-0 py-2 bg-transparent text-[13.5px] outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center bg-white dark:bg-[#202c33] rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] px-2.5">
                <AtSign className="w-4 h-4 text-[#667781] mr-1.5 shrink-0" />
                <input
                  type="text"
                  data-testid="account-search-input"
                  value={searchIdentifier}
                  onChange={(e) => setSearchIdentifier(e.target.value)}
                  placeholder="Enter email address or @username..."
                  className="w-full min-w-0 py-2 bg-transparent text-[13.5px] outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              data-testid="phone-search-submit"
              disabled={searching}
              className="w-full py-2.5 rounded-lg bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-60 text-white font-medium text-[13.5px] flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              <span>
                {searching
                  ? 'Checking PulseChat Directory...'
                  : searchMode === 'phone'
                    ? 'Search Phone Number'
                    : 'Search PulseChat Account'}
              </span>
            </button>
          </form>

          {lookupError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-[12.5px] text-red-700 dark:text-red-200">
              {lookupError}
            </div>
          )}

          {/* Account Availability Result */}
          {lookupResult && (
            <div
              data-testid="phone-lookup-result"
              className="rounded-xl border border-[#d1d7db] dark:border-[#2a3942] bg-white dark:bg-[#202c33] p-3.5 shadow-xs space-y-3"
            >
              {lookupResult.found && lookupResult.contact ? (
                <>
                  <div className="flex items-center gap-3">
                    {lookupResult.contact.photoURL ? (
                      <img
                        src={lookupResult.contact.photoURL}
                        alt={lookupResult.contact.displayName}
                        className="w-12 h-12 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#00a884] text-white font-semibold flex items-center justify-center text-[16px] shrink-0">
                        {lookupResult.contact.displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-[15px] truncate">
                          {lookupResult.contact.displayName}
                        </p>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#d9fdd3] dark:bg-[#005c4b] text-[#008069] dark:text-[#d9fdd3] shrink-0">
                          On PulseChat
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#54656f] dark:text-[#8696a0] truncate">
                        {lookupResult.contact.username ? `@${lookupResult.contact.username} · ` : ''}
                        {lookupResult.normalizedLabel}
                      </p>
                      {lookupResult.contact.about && (
                        <p className="text-[12px] text-[#667781] dark:text-[#8696a0] truncate mt-0.5">
                          {lookupResult.contact.about}
                        </p>
                      )}
                    </div>
                  </div>

                  {!lookupResult.contact.isSelf && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={
                          openingChatUid === lookupResult.contact.uid ||
                          blockedUidSet.has(lookupResult.contact.uid)
                        }
                        onClick={() => void handleStartChat(lookupResult.contact!)}
                        className="flex-1 min-w-[120px] py-2 px-3 rounded-lg bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-50 text-white text-[13px] font-medium flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>
                          {openingChatUid === lookupResult.contact.uid ? 'Opening...' : 'Open Chat'}
                        </span>
                      </button>

                      {lookupResult.kind === 'phone' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAddContact(lookupResult.contact!, lookupResult.normalizedLabel)
                          }
                          className="py-2 px-3 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] hover:bg-black/5 dark:hover:bg-white/5 text-[13px] font-medium flex items-center gap-1.5"
                        >
                          <UserPlus className="w-4 h-4 text-[#00a884]" />
                          <span>Add to Contacts</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleBlock(
                            lookupResult.contact!.uid,
                            lookupResult.contact!.displayName
                          )
                        }
                        className={`py-2 px-3 rounded-lg border text-[13px] font-medium flex items-center gap-1.5 ${
                          blockedUidSet.has(lookupResult.contact.uid)
                            ? 'border-amber-400 text-amber-700 dark:text-amber-300'
                            : 'border-red-200 dark:border-red-800 text-red-600 dark:text-red-400'
                        }`}
                      >
                        <Ban className="w-4 h-4" />
                        <span>
                          {blockedUidSet.has(lookupResult.contact.uid) ? 'Unblock' : 'Block'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div>
                    <p className="text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                      This contact is not on PulseChat
                    </p>
                    <p className="text-[12.5px] text-[#54656f] dark:text-[#8696a0]">
                      {lookupResult.normalizedLabel} is not registered or is hidden by privacy settings.
                    </p>
                  </div>

                  {lookupResult.invite && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleShareInvite('lookup_share', lookupResult.invite!)}
                        className="flex-1 min-w-[120px] py-2 px-3 rounded-lg bg-[#00a884] hover:bg-[#008f6f] text-white text-[13px] font-medium flex items-center justify-center gap-1.5"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Invite to PulseChat</span>
                      </button>
                      <a
                        href={lookupResult.invite.smsHref}
                        className="py-2 px-3 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        SMS
                      </a>
                      <a
                        href={lookupResult.invite.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyInvite('lookup_invite', lookupResult.invite!.inviteUrl)
                        }
                        className="py-2 px-3 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[13px] font-medium flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        {copiedKey === 'lookup_invite' ? (
                          <Check className="w-4 h-4 text-[#00a884]" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>{copiedKey === 'lookup_invite' ? 'Copied' : 'Copy Link'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 2: Consent-Gated Contact Synchronization */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#008069] dark:text-[#00a884]" />
              <span className="text-[13.5px] font-semibold">Contact Synchronization</span>
            </div>
            {syncResult && lastSyncedContacts.length > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => void runSyncBatch(lastSyncedContacts)}
                className="text-[12px] font-medium text-[#008069] dark:text-[#00a884] flex items-center gap-1 hover:underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Refresh contacts</span>
              </button>
            )}
          </div>

          {!syncConsentGiven ? (
            <div className="rounded-xl border border-[#e9edef] dark:border-[#2a3942] bg-[#f7f8fa] dark:bg-[#182229] p-3.5 space-y-2.5">
              <p className="text-[12.5px] text-[#54656f] dark:text-[#8696a0]">
                PulseChat only checks selected phone numbers after your explicit permission. Phone numbers are normalized and hashed privately without exposing the user directory.
              </p>
              <button
                type="button"
                data-testid="grant-contact-sync-btn"
                onClick={() => setSyncConsentGiven(true)}
                className="w-full py-2 rounded-lg bg-[#008069] hover:bg-[#006e5a] text-white text-[13px] font-medium flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                <span>Allow & Sync Contacts</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeviceContactPicker()}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#00a884] hover:bg-[#008f6f] text-white text-[13px] font-medium flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Select Device Contacts</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualSyncInput((v) => !v)}
                  className="py-2 px-3 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[13px] font-medium"
                >
                  {showManualSyncInput ? 'Hide Batch Entry' : 'Manual / Batch Entry'}
                </button>
              </div>

              {showManualSyncInput && (
                <form onSubmit={handleManualBatchSync} className="space-y-2">
                  <textarea
                    rows={3}
                    value={manualContactsText}
                    onChange={(e) => setManualContactsText(e.target.value)}
                    placeholder={'One per line: Name, Phone\nRafiq, +8801711111111\nNadia, 01822222222'}
                    className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] p-2.5 text-[13px] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={syncing}
                    className="w-full py-2 rounded-lg bg-[#008069] text-white text-[13px] font-medium"
                  >
                    {syncing ? 'Matching Contacts...' : 'Match Numbers on PulseChat'}
                  </button>
                </form>
              )}

              {syncError && (
                <p className="text-[12px] text-amber-700 dark:text-amber-300">{syncError}</p>
              )}

              {syncResult && (
                <div className="space-y-3">
                  {/* Registered List */}
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#008069] dark:text-[#00a884] mb-1.5">
                      Contacts on PulseChat ({syncResult.registered.length})
                    </p>
                    {syncResult.registered.length === 0 ? (
                      <p className="text-[12.5px] text-[#667781] dark:text-[#8696a0]">
                        None of the selected numbers are registered yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {syncResult.registered.map((item) => (
                          <div
                            key={item.normalizedPhone}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#f7f8fa] dark:bg-[#182229]"
                          >
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-medium truncate">
                                {item.contact.displayName}
                              </p>
                              <p className="text-[11.5px] text-[#667781] dark:text-[#8696a0] truncate">
                                {item.inputName ? `${item.inputName} · ` : ''}
                                {item.normalizedPhone}
                              </p>
                            </div>
                            {!item.contact.isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleStartChat(item.contact)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#00a884] text-white text-[12px] font-medium shrink-0"
                              >
                                Chat
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Unregistered Invitations List */}
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696a0] mb-1.5">
                      Invite to PulseChat ({syncResult.unregistered.length})
                    </p>
                    <div className="space-y-1.5">
                      {syncResult.unregistered.map((item) => (
                        <div
                          key={item.normalizedPhone}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#f7f8fa] dark:bg-[#182229]"
                        >
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium truncate">
                              {item.inputName || item.normalizedPhone}
                            </p>
                            <p className="text-[11.5px] text-[#667781] dark:text-[#8696a0] truncate">
                              {item.normalizedPhone} · Not on PulseChat
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={item.invite.smsHref}
                              className="px-2.5 py-1.5 rounded-lg border border-[#00a884] text-[#008069] dark:text-[#00a884] text-[12px] font-medium"
                            >
                              Invite
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyInvite(item.normalizedPhone, item.invite.inviteUrl)
                              }
                              className="p-1.5 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[12px]"
                              title="Copy invitation link"
                            >
                              {copiedKey === item.normalizedPhone ? (
                                <Check className="w-3.5 h-3.5 text-[#00a884]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Saved Contacts */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[#008069] dark:text-[#00a884]">
              Saved PulseChat Contacts ({savedContacts.length})
            </span>
            <button
              type="button"
              onClick={() => void handleShareInvite('share_app', genericInvite)}
              className="text-[12px] text-[#008069] dark:text-[#00a884] flex items-center gap-1 hover:underline"
            >
              {copiedKey === 'share_app' ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'share_app' ? 'Invite Link Copied' : 'Share Invite'}</span>
            </button>
          </div>

          {savedContacts.length === 0 ? (
            <p className="text-[12.5px] text-[#667781] dark:text-[#8696a0]">
              Search any phone number above and tap "Add to Contacts" to save people here.
            </p>
          ) : (
            <div className="space-y-1.5">
              {savedContacts.map((ct) => (
                <div
                  key={ct.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#128c7e] text-white text-[13px] font-semibold flex items-center justify-center shrink-0">
                      {ct.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium truncate">{ct.displayName}</p>
                      <p className="text-[12px] text-[#667781] dark:text-[#8696a0] truncate">
                        {ct.username ? `@${ct.username} · ` : ''}
                        {ct.phoneNormalized}
                      </p>
                    </div>
                  </div>
                  {ct.contactUid && !blockedUidSet.has(ct.contactUid) && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleStartChat({
                          uid: ct.contactUid!,
                          displayName: ct.displayName,
                          username: ct.username,
                          about: ct.about,
                          photoURL: ct.photoURL,
                          isSelf: false,
                          isBlockedByMe: false,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#00a884] text-white text-[12px] font-medium shrink-0"
                    >
                      Open Chat
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
