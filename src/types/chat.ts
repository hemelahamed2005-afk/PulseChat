export type PlatformMode = 'auto' | 'web' | 'android' | 'ios';
export type ResolvedPlatform = 'web' | 'android' | 'ios';
export type ThemeMode = 'light' | 'dark';
export type NavSection = 'chats' | 'updates' | 'calls' | 'communities' | 'cortex' | 'settings';
export type ChatFilter = 'all' | 'unread' | 'favorites' | 'groups';
export type ReasoningMode = 'fast' | 'balanced' | 'deep';
export type CortexModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
export type QuotaKind =
  | 'rate_limit'
  | 'daily'
  | 'plan_unavailable'
  | 'search_quota'
  | 'unknown';

export interface CortexQuotaDetails {
  kind: QuotaKind;
  model: string;
  resetAtMs: number | null;
  retryAfterSec: number | null;
  resetSource: 'api_header' | 'api_retry_info' | 'api_timestamp' | 'unknown';
  quotaMetric?: string;
  isDailyLimit: boolean;
  alternativeModel?: CortexModelId;
}

export type DiscoverabilityMode = 'everyone' | 'nobody';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  username?: string;
  about: string;
  phone?: string;
  phoneNormalized?: string;
  phoneVerified?: boolean;
  phoneDiscoverable?: DiscoverabilityMode;
  photoURL?: string;
  theme: ThemeMode;
  platformPreference: PlatformMode;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  contactName: string;
  contactAbout?: string;
  contactPhone?: string;
  avatarColor: string;
  avatarInitials: string;
  photoURL?: string;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageSender?: 'me' | 'them';
  lastMessageStatus?: 'sent' | 'delivered' | 'read';
  unreadCount: number;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  isGroup: boolean;
  isFavorite?: boolean;
  onlineStatus?: string;
  isDirectChat?: boolean;
  dmId?: string;
  peerUid?: string;
  updatedAtMs: number;
}

export type ChatAttachmentType =
  | 'none'
  | 'image'
  | 'document'
  | 'audio'
  | 'video'
  | 'sticker'
  | 'gif';

export interface SendChatMessageOptions {
  replyToText?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentType?: Exclude<ChatAttachmentType, 'none'>;
  stickerId?: string;
  stickerPackId?: string;
  forwarded?: boolean;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  chatId: string;
  sender: 'me' | 'them';
  senderUid?: string;
  senderName?: string;
  text: string;
  timestampLabel: string;
  status: 'sent' | 'delivered' | 'read';
  replyToText?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentType?: ChatAttachmentType;
  stickerId?: string;
  stickerPackId?: string;
  forwarded?: boolean;
  reactions?: Record<string, string>;
  starred: boolean;
  createdAtMs: number;
  deliveredAtMs?: number;
  readAtMs?: number;
}

export interface StoredGifBookmark {
  id: string;
  title: string;
  caption: string;
  emoji: string;
  url: string;
  previewUrl: string;
  source: 'local' | 'giphy' | 'tenor';
}

export interface MediaPreferences {
  recentEmojis: string[];
  frequentEmojiCounts: Record<string, number>;
  favoriteEmojis: string[];
  recentStickers: string[];
  favoriteStickers: string[];
  recentGifs: StoredGifBookmark[];
  favoriteGifs: StoredGifBookmark[];
  installedPackIds: string[];
  customPacks: Array<{
    id: string;
    name: string;
    author: string;
    description: string;
    categories: string[];
    coverColor: string;
    stickers: Array<{
      id: string;
      label: string;
      caption: string;
      emoji: string;
      categories: string[];
      animated: boolean;
      animationKind: string;
      format: string;
      badgeText?: string;
      accentColor: string;
      imageUrl?: string;
      sceneVariant?: string;
    }>;
  }>;
  skinTone: string;
}


export interface SavedContact {
  id: string;
  ownerId: string;
  contactUid?: string;
  displayName: string;
  username?: string;
  phoneNormalized: string;
  about?: string;
  photoURL?: string;
  isRegistered: boolean;
  updatedAtMs: number;
}

export interface BlockedUser {
  id: string; // blockerUid_blockedUid
  blockerUid: string;
  blockedUid: string;
  blockedName: string;
  createdAtMs: number;
}

export interface PublicContactMatch {
  uid: string;
  displayName: string;
  username?: string;
  photoURL?: string;
  about?: string;
  isSelf: boolean;
  isBlockedByMe: boolean;
}

export interface InvitePayload {
  inviteUrl: string;
  messageText: string;
  smsHref: string;
  whatsappHref: string;
}

export interface PhoneLookupResult {
  found: boolean;
  normalizedPhone: string;
  contact?: PublicContactMatch;
  invite?: InvitePayload;
}

export interface AccountLookupResult {
  found: boolean;
  kind: 'email' | 'username' | 'phone';
  normalizedIdentifier: string;
  contact?: PublicContactMatch;
  invite?: InvitePayload;
}

export interface ContactSyncResult {
  registered: Array<{
    inputName?: string;
    normalizedPhone: string;
    contact: PublicContactMatch;
  }>;
  unregistered: Array<{
    inputName?: string;
    normalizedPhone: string;
    invite: InvitePayload;
  }>;
  invalidCount: number;
}

export interface WebSourceCitation {
  title: string;
  uri: string;
}

export interface CortexAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl?: string;
  sizeBytes: number;
}

export interface CortexConversation {
  id: string;
  ownerId: string;
  title: string;
  lastMessage: string;
  searchEnabled: boolean;
  reasoningMode: ReasoningMode;
  messageCount: number;
  updatedAtMs: number;
}

export interface CortexMessage {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  text: string;
  timestampLabel: string;
  attachmentLabel?: string;
  attachmentPreviews?: Array<{ name: string; mimeType: string; previewUrl?: string }>;
  sourcesCount?: number;
  sources?: WebSourceCitation[];
  searchQueries?: string[];
  generatedImageUrl?: string;
  createdAtMs: number;
}

export interface CallRecord {
  id: string;
  ownerId: string;
  contactName: string;
  avatarColor?: string;
  avatarInitials?: string;
  type: 'voice' | 'video';
  direction: 'incoming' | 'outgoing' | 'missed';
  timeLabel: string;
  createdAtMs: number;
}

export interface StatusUpdate {
  id: string;
  ownerId: string;
  authorName?: string;
  avatarColor?: string;
  avatarInitials?: string;
  text: string;
  backgroundColor: string;
  timeLabel: string;
  viewed?: boolean;
  createdAtMs: number;
}

export interface CommunityGroup {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  announcement: string;
  timeLabel: string;
}
