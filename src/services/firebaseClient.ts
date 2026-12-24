import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  linkWithPhoneNumber,
  OAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  SEED_CALLS,
  SEED_CHATS,
  SEED_CORTEX_CONVERSATION,
  SEED_STATUSES,
} from '../data/seedData';
import type {
  BlockedUser,
  CallRecord,
  ChatAttachmentType,
  ChatMessage,
  ChatThread,
  CortexConversation,
  CortexMessage,
  DiscoverabilityMode,
  MediaPreferences,
  PlatformMode,
  PublicContactMatch,
  ReasoningMode,
  SavedContact,
  SendChatMessageOptions,
  StatusUpdate,
  ThemeMode,
  UserProfile,
} from '../types/chat';
import {
  canAdvanceReceiptStatus,
  getDirectChatMeta,
  getParticipantRole,
  sortMessagesChronologically,
  type ReceiptStatus,
} from '../utils/messaging';
import { formatWhatsAppTime } from '../utils/platform';
import { shouldUseNativeAndroidGoogleSignIn } from '../utils/authErrors';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

function createCodedAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export async function signInWithGoogle(): Promise<User> {
  const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;

  if (shouldUseNativeAndroidGoogleSignIn(cap)) {
    const nativePlugin = cap?.Plugins?.PulseChatGoogleAuth;
    if (!nativePlugin || typeof nativePlugin.signIn !== 'function') {
      throw createCodedAuthError(
        'NATIVE_GOOGLE_AUTH_UNAVAILABLE',
        'Native Android Google Sign-In plugin is unavailable in this APK build.'
      );
    }
    const response = await nativePlugin.signIn({
      serverClientId: firebaseConfig.oAuthClientId,
    });
    const idToken = typeof response?.idToken === 'string' ? response.idToken.trim() : '';
    const rawNonce = typeof response?.rawNonce === 'string' ? response.rawNonce.trim() : '';
    if (!idToken || !rawNonce) {
      throw createCodedAuthError(
        'GOOGLE_AUTH_FAILED',
        'Google Sign-In did not return a valid ID token and nonce.'
      );
    }
    const credential = new OAuthProvider('google.com').credential({
      idToken,
      rawNonce,
    });
    const cred = await signInWithCredential(auth, credential);
    return cred.user;
  }

  if (typeof window !== 'undefined' && window.location?.protocol === 'app:') {
    throw createCodedAuthError(
      'ELECTRON_HOSTED_REQUIRED',
      'Google Sign-In requires running PulseChat Desktop against your authorized HTTPS URL.'
    );
  }

  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

const pendingEmailDisplayNames = new Map<string, string>();

export async function registerWithEmailPassword(
  displayName: string,
  email: string,
  password: string
): Promise<User> {
  const cleanEmail = email.trim();
  const normalizedKey = cleanEmail.toLowerCase();
  const cleanName = displayName.trim().slice(0, 80) || 'PulseChat User';
  pendingEmailDisplayNames.set(normalizedKey, cleanName);
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    await sendEmailVerification(cred.user).catch(() => {});
    return cred.user;
  } finally {
    // Give onAuthStateChanged a moment to consume the name before cleanup.
    setTimeout(() => pendingEmailDisplayNames.delete(normalizedKey), 5000);
  }
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function refreshAuthToken(): Promise<void> {
  if (auth.currentUser) {
    await auth.currentUser.getIdToken(true);
  }
}

export function createPhoneRecaptchaVerifier(containerOrId: string | HTMLElement): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerOrId, { size: 'invisible' });
}

export async function sendFirebasePhoneSignInOtp(
  phoneE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export async function linkFirebasePhoneOtp(
  phoneE164: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  if (!auth.currentUser) throw new Error('Must be signed in to link a phone number.');
  return linkWithPhoneNumber(auth.currentUser, phoneE164, verifier);
}

export async function signOutAccount(): Promise<void> {
  const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
  if (shouldUseNativeAndroidGoogleSignIn(cap)) {
    await cap?.Plugins?.PulseChatGoogleAuth?.signOut?.().catch(() => {});
  }
  await signOut(auth);
}

export async function ensureUserProfileAndSeed(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: user.uid,
      email: String(data.email ?? user.email ?? ''),
      displayName:
        String(data.displayName ?? user.displayName ?? user.phoneNumber ?? 'PulseChat User').trim() ||
        'PulseChat User',
      username: typeof data.username === 'string' ? data.username : undefined,
      about: String(data.about ?? 'Hey there! I am using PulseChat.'),
      phone: typeof data.phone === 'string' ? data.phone : user.phoneNumber || '',
      phoneNormalized:
        typeof data.phoneNormalized === 'string'
          ? data.phoneNormalized
          : user.phoneNumber || undefined,
      phoneVerified: Boolean(data.phoneVerified ?? Boolean(user.phoneNumber)),
      phoneDiscoverable: data.phoneDiscoverable === 'nobody' ? 'nobody' : 'everyone',
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : user.photoURL || '',
      theme: data.theme === 'dark' ? 'dark' : 'light',
      platformPreference:
        data.platformPreference === 'web' ||
        data.platformPreference === 'android' ||
        data.platformPreference === 'ios'
          ? data.platformPreference
          : 'auto',
    };
  }

  const phoneFromAuth = (user.phoneNumber || '').trim().slice(0, 32);
  const emailKey = (user.email || '').trim().toLowerCase();
  const pendingName = emailKey ? pendingEmailDisplayNames.get(emailKey) : undefined;
  if (emailKey && pendingName) {
    pendingEmailDisplayNames.delete(emailKey);
  }
  const rawDisplayName = (user.displayName || pendingName || phoneFromAuth || 'PulseChat User').trim();
  const profile: UserProfile = {
    uid: user.uid,
    email: (user.email || '').trim().slice(0, 254),
    displayName: rawDisplayName.slice(0, 80) || 'PulseChat User',
    about: 'Hey there! I am using PulseChat.',
    phone: phoneFromAuth,
    ...(phoneFromAuth ? { phoneNormalized: phoneFromAuth, phoneVerified: true } : { phoneVerified: false }),
    phoneDiscoverable: 'everyone',
    photoURL: (user.photoURL || '').trim().slice(0, 1000),
    theme: 'light',
    platformPreference: 'auto',
  };

  try {
    await setDoc(userRef, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  const chatsPath = `users/${user.uid}/chats`;
  try {
    const chatsBatch = writeBatch(db);
    for (const item of SEED_CHATS) {
      const chatRef = doc(db, 'users', user.uid, 'chats', item.thread.id);
      chatsBatch.set(chatRef, {
        ownerId: user.uid,
        contactName: item.thread.contactName.slice(0, 80),
        contactAbout: (item.thread.contactAbout || '').slice(0, 140),
        contactPhone: (item.thread.contactPhone || '').slice(0, 32),
        avatarColor: item.thread.avatarColor,
        avatarInitials: item.thread.avatarInitials.slice(0, 4),
        lastMessage: item.thread.lastMessage.slice(0, 500),
        lastMessageTime: item.thread.lastMessageTime.slice(0, 32),
        unreadCount: item.thread.unreadCount,
        isPinned: item.thread.isPinned,
        isArchived: item.thread.isArchived,
        isMuted: item.thread.isMuted,
        isGroup: item.thread.isGroup,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const msg of item.messages) {
        const msgRef = doc(db, 'users', user.uid, 'chats', item.thread.id, 'messages', msg.id);
        chatsBatch.set(msgRef, {
          ownerId: user.uid,
          chatId: item.thread.id,
          sender: msg.sender,
          ...(msg.senderName ? { senderName: msg.senderName.slice(0, 80) } : {}),
          text: msg.text.slice(0, 4000),
          timestampLabel: msg.timestampLabel.slice(0, 32),
          status: msg.status,
          ...(msg.attachmentName ? { attachmentName: msg.attachmentName.slice(0, 200) } : {}),
          ...(msg.attachmentType ? { attachmentType: msg.attachmentType } : {}),
          starred: msg.starred,
          createdAt: serverTimestamp(),
        });
      }
    }
    await chatsBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, chatsPath);
  }

  const cortexPath = `users/${user.uid}/cortexConversations/${SEED_CORTEX_CONVERSATION.conversation.id}`;
  try {
    const cortexBatch = writeBatch(db);
    const convRef = doc(
      db,
      'users',
      user.uid,
      'cortexConversations',
      SEED_CORTEX_CONVERSATION.conversation.id
    );
    cortexBatch.set(convRef, {
      ownerId: user.uid,
      title: SEED_CORTEX_CONVERSATION.conversation.title,
      lastMessage: SEED_CORTEX_CONVERSATION.conversation.lastMessage,
      searchEnabled: SEED_CORTEX_CONVERSATION.conversation.searchEnabled,
      reasoningMode: SEED_CORTEX_CONVERSATION.conversation.reasoningMode,
      messageCount: SEED_CORTEX_CONVERSATION.conversation.messageCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const cMsg of SEED_CORTEX_CONVERSATION.messages) {
      const cMsgRef = doc(
        db,
        'users',
        user.uid,
        'cortexConversations',
        SEED_CORTEX_CONVERSATION.conversation.id,
        'messages',
        cMsg.id
      );
      cortexBatch.set(cMsgRef, {
        ownerId: user.uid,
        conversationId: SEED_CORTEX_CONVERSATION.conversation.id,
        role: cMsg.role,
        text: cMsg.text,
        timestampLabel: cMsg.timestampLabel,
        createdAt: serverTimestamp(),
      });
    }
    await cortexBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cortexPath);
  }

  const callsPath = `users/${user.uid}/calls`;
  try {
    const activityBatch = writeBatch(db);
    for (const call of SEED_CALLS) {
      const callRef = doc(db, 'users', user.uid, 'calls', call.id);
      activityBatch.set(callRef, {
        ownerId: user.uid,
        contactName: call.contactName.slice(0, 80),
        type: call.type,
        direction: call.direction,
        timeLabel: call.timeLabel.slice(0, 48),
        createdAt: serverTimestamp(),
      });
    }

    for (const st of SEED_STATUSES) {
      const stRef = doc(db, 'users', user.uid, 'statuses', st.id);
      activityBatch.set(stRef, {
        ownerId: user.uid,
        text: st.text.slice(0, 400),
        backgroundColor: st.backgroundColor.slice(0, 16),
        timeLabel: st.timeLabel.slice(0, 48),
        createdAt: serverTimestamp(),
      });
    }
    await activityBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, callsPath);
  }

  return profile;
}

export async function updateUserProfileSettings(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'username'
      | 'about'
      | 'phone'
      | 'phoneNormalized'
      | 'phoneVerified'
      | 'phoneDiscoverable'
      | 'theme'
      | 'platformPreference'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = updates.displayName.trim().slice(0, 80) || 'PulseChat User';
    if (updates.username !== undefined) {
      clean.username = updates.username.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 32);
    }
    if (updates.about !== undefined) clean.about = updates.about.trim().slice(0, 140);
    if (updates.phone !== undefined) clean.phone = updates.phone.trim().slice(0, 32);
    if (updates.phoneNormalized !== undefined) clean.phoneNormalized = updates.phoneNormalized.trim().slice(0, 32);
    if (updates.phoneVerified !== undefined) clean.phoneVerified = Boolean(updates.phoneVerified);
    if (updates.phoneDiscoverable !== undefined) {
      clean.phoneDiscoverable = updates.phoneDiscoverable as DiscoverabilityMode;
    }
    if (updates.theme !== undefined) clean.theme = updates.theme as ThemeMode;
    if (updates.platformPreference !== undefined) clean.platformPreference = updates.platformPreference as PlatformMode;
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserChats(
  uid: string,
  onData: (chats: ChatThread[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/chats`;
  const q = query(collection(db, 'users', uid, 'chats'), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatThread[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          contactName: String(data.contactName ?? 'Contact'),
          contactAbout: typeof data.contactAbout === 'string' ? data.contactAbout : '',
          contactPhone: typeof data.contactPhone === 'string' ? data.contactPhone : '',
          avatarColor: String(data.avatarColor ?? '#00a884'),
          avatarInitials: String(data.avatarInitials ?? 'PC'),
          lastMessage: String(data.lastMessage ?? ''),
          lastMessageTime: String(data.lastMessageTime ?? ''),
          unreadCount: Number(data.unreadCount ?? 0),
          isPinned: Boolean(data.isPinned),
          isArchived: Boolean(data.isArchived),
          isMuted: Boolean(data.isMuted),
          isGroup: Boolean(data.isGroup),
          onlineStatus: 'Sample thread · private to your account',
          updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeChatMessages(
  uid: string,
  chatId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/chats/${chatId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'chats', chatId, 'messages'),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        const createdAtMs = data.createdAt?.toMillis?.() ?? Date.now();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          chatId: String(data.chatId ?? chatId),
          sender: data.sender === 'them' ? 'them' : 'me',
          senderName: typeof data.senderName === 'string' ? data.senderName : undefined,
          text: String(data.text ?? ''),
          timestampLabel: String(data.timestampLabel ?? '') || formatWhatsAppTime(new Date(createdAtMs)),
          status:
            data.status === 'sent' || data.status === 'delivered' ? data.status : 'read',
          replyToText: typeof data.replyToText === 'string' ? data.replyToText : undefined,
          attachmentName: typeof data.attachmentName === 'string' ? data.attachmentName : undefined,
          attachmentUrl: typeof data.attachmentUrl === 'string' ? data.attachmentUrl : undefined,
          attachmentType:
            data.attachmentType === 'image' ||
            data.attachmentType === 'document' ||
            data.attachmentType === 'audio' ||
            data.attachmentType === 'video' ||
            data.attachmentType === 'sticker' ||
            data.attachmentType === 'gif'
              ? (data.attachmentType as ChatAttachmentType)
              : undefined,
          stickerId: typeof data.stickerId === 'string' ? data.stickerId : undefined,
          stickerPackId: typeof data.stickerPackId === 'string' ? data.stickerPackId : undefined,
          forwarded: Boolean(data.forwarded),
          reactions:
            data.reactions && typeof data.reactions === 'object' && !Array.isArray(data.reactions)
              ? (data.reactions as Record<string, string>)
              : undefined,
          starred: Boolean(data.starred),
          createdAtMs,
        };
      });
      onData(sortMessagesChronologically(list));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendPersonalMessage(
  uid: string,
  chatId: string,
  text: string,
  options?: SendChatMessageOptions
): Promise<void> {
  const cleanText = text.trim().slice(0, 4000);
  if (!cleanText && !options?.attachmentName && !options?.attachmentUrl && !options?.stickerId) return;
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const timeLabel = formatWhatsAppTime();
  const path = `users/${uid}/chats/${chatId}/messages/${msgId}`;

  try {
    const batch = writeBatch(db);
    const msgRef = doc(db, 'users', uid, 'chats', chatId, 'messages', msgId);
    batch.set(msgRef, {
      ownerId: uid,
      chatId,
      sender: 'me',
      text: cleanText,
      timestampLabel: timeLabel,
      status: 'read',
      ...(options?.replyToText ? { replyToText: options.replyToText.slice(0, 300) } : {}),
      ...(options?.attachmentName ? { attachmentName: options.attachmentName.slice(0, 200) } : {}),
      ...(options?.attachmentUrl ? { attachmentUrl: options.attachmentUrl.slice(0, 1000) } : {}),
      ...(options?.attachmentType ? { attachmentType: options.attachmentType } : {}),
      ...(options?.stickerId ? { stickerId: options.stickerId.slice(0, 80) } : {}),
      ...(options?.stickerPackId ? { stickerPackId: options.stickerPackId.slice(0, 80) } : {}),
      ...(options?.forwarded ? { forwarded: true } : {}),
      starred: false,
      createdAt: serverTimestamp(),
    });

    const previewLabel =
      cleanText ||
      (options?.attachmentType === 'sticker'
        ? `Sticker · ${options.attachmentName || 'Sticker'}`
        : options?.attachmentType === 'gif'
          ? `GIF · ${options.attachmentName || 'GIF'}`
          : options?.attachmentName || 'Attachment');

    const chatRef = doc(db, 'users', uid, 'chats', chatId);
    batch.update(chatRef, {
      lastMessage: previewLabel.slice(0, 500),
      lastMessageTime: timeLabel,
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPersonalChat(
  uid: string,
  contactName: string,
  phone: string
): Promise<string> {
  const cleanName = contactName.trim().slice(0, 80);
  if (!cleanName) throw new Error('Contact name is required');
  const chatId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const initials = cleanName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'PC';
  const colors = ['#00a884', '#128c7e', '#5c6bc0', '#0288d1', '#ef6c00'];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];
  const path = `users/${uid}/chats/${chatId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'chats', chatId), {
      ownerId: uid,
      contactName: cleanName,
      contactAbout: 'Hey there! I am using PulseChat.',
      contactPhone: phone.trim().slice(0, 32),
      avatarColor,
      avatarInitials: initials.slice(0, 4),
      lastMessage: 'Tap to start messaging',
      lastMessageTime: formatWhatsAppTime(),
      unreadCount: 0,
      isPinned: false,
      isArchived: false,
      isMuted: false,
      isGroup: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatFlags(
  uid: string,
  chatId: string,
  flags: Partial<Pick<ChatThread, 'unreadCount' | 'isPinned' | 'isArchived' | 'isMuted'>>
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCortexConversations(
  uid: string,
  onData: (convs: CortexConversation[]) => void
): Unsubscribe {
  const path = `users/${uid}/cortexConversations`;
  const q = query(
    collection(db, 'users', uid, 'cortexConversations'),
    where('ownerId', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CortexConversation[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? 'New Conversation'),
          lastMessage: String(data.lastMessage ?? ''),
          searchEnabled: Boolean(data.searchEnabled),
          reasoningMode:
            data.reasoningMode === 'fast' || data.reasoningMode === 'deep'
              ? data.reasoningMode
              : 'balanced',
          messageCount: Number(data.messageCount ?? 0),
          updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeCortexMessages(
  uid: string,
  convId: string,
  onData: (messages: CortexMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/cortexConversations/${convId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'cortexConversations', convId, 'messages'),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CortexMessage[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          conversationId: String(data.conversationId ?? convId),
          role: data.role === 'user' ? 'user' : 'assistant',
          text: String(data.text ?? ''),
          timestampLabel: String(data.timestampLabel ?? ''),
          attachmentLabel:
            typeof data.attachmentLabel === 'string' ? data.attachmentLabel : undefined,
          sourcesCount: typeof data.sourcesCount === 'number' ? data.sourcesCount : undefined,
          sources: Array.isArray(data.sources) ? data.sources : undefined,
          generatedImageUrl:
            typeof data.generatedImageUrl === 'string' ? data.generatedImageUrl : undefined,
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      onData(sortMessagesChronologically(list));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createCortexConversation(
  uid: string,
  title = 'New Cortex Chat',
  searchEnabled = true,
  reasoningMode: ReasoningMode = 'balanced'
): Promise<string> {
  const convId = `cortex_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/cortexConversations/${convId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'cortexConversations', convId), {
      ownerId: uid,
      title: title.trim().slice(0, 120) || 'New Cortex Chat',
      lastMessage: 'Start a conversation with Cortex AI',
      searchEnabled,
      reasoningMode,
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCortexConversation(
  uid: string,
  convId: string,
  updates: Partial<Pick<CortexConversation, 'title' | 'lastMessage' | 'searchEnabled' | 'reasoningMode' | 'messageCount'>>
): Promise<void> {
  const path = `users/${uid}/cortexConversations/${convId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 120) || 'Untitled Chat';
    if (updates.lastMessage !== undefined) clean.lastMessage = updates.lastMessage.slice(0, 500);
    if (updates.searchEnabled !== undefined) clean.searchEnabled = updates.searchEnabled;
    if (updates.reasoningMode !== undefined) clean.reasoningMode = updates.reasoningMode;
    if (updates.messageCount !== undefined) clean.messageCount = updates.messageCount;
    await updateDoc(doc(db, 'users', uid, 'cortexConversations', convId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCortexConversation(uid: string, convId: string): Promise<void> {
  const path = `users/${uid}/cortexConversations/${convId}`;
  try {
    const msgsSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'cortexConversations', convId, 'messages'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    const batch = writeBatch(db);
    for (const d of msgsSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'users', uid, 'cortexConversations', convId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCortexMessage(
  uid: string,
  convId: string,
  msg: Omit<CortexMessage, 'ownerId' | 'conversationId' | 'createdAtMs'>,
  convMetaUpdate?: { title?: string; lastMessage: string; messageCount: number }
): Promise<void> {
  const path = `users/${uid}/cortexConversations/${convId}/messages/${msg.id}`;
  try {
    const batch = writeBatch(db);
    const msgRef = doc(db, 'users', uid, 'cortexConversations', convId, 'messages', msg.id);
    const cleanSources = (msg.sources ?? []).slice(0, 15).map((s) => ({
      title: String(s.title).slice(0, 180),
      uri: String(s.uri).slice(0, 500),
    }));
    batch.set(msgRef, {
      ownerId: uid,
      conversationId: convId,
      role: msg.role,
      text: msg.text.slice(0, 32000),
      timestampLabel: msg.timestampLabel.slice(0, 32),
      ...(msg.attachmentLabel ? { attachmentLabel: msg.attachmentLabel.slice(0, 240) } : {}),
      ...(cleanSources.length > 0 ? { sourcesCount: cleanSources.length, sources: cleanSources } : {}),
      ...(msg.generatedImageUrl ? { generatedImageUrl: msg.generatedImageUrl.slice(0, 500) } : {}),
      createdAt: serverTimestamp(),
    });

    if (convMetaUpdate) {
      const convRef = doc(db, 'users', uid, 'cortexConversations', convId);
      const updateObj: Record<string, unknown> = {
        lastMessage: convMetaUpdate.lastMessage.slice(0, 500),
        messageCount: convMetaUpdate.messageCount,
        updatedAt: serverTimestamp(),
      };
      if (convMetaUpdate.title) {
        updateObj.title = convMetaUpdate.title.trim().slice(0, 120);
      }
      batch.update(convRef, updateObj);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCortexMessage(uid: string, convId: string, msgId: string): Promise<void> {
  const path = `users/${uid}/cortexConversations/${convId}/messages/${msgId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cortexConversations', convId, 'messages', msgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCalls(
  uid: string,
  onData: (calls: CallRecord[]) => void
): Unsubscribe {
  const path = `users/${uid}/calls`;
  const q = query(collection(db, 'users', uid, 'calls'), where('ownerId', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list: CallRecord[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          contactName: String(data.contactName ?? ''),
          type: data.type === 'video' ? 'video' : 'voice',
          direction:
            data.direction === 'incoming' || data.direction === 'missed'
              ? data.direction
              : 'outgoing',
          timeLabel: String(data.timeLabel ?? ''),
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function addCallRecord(
  uid: string,
  contactName: string,
  type: 'voice' | 'video'
): Promise<void> {
  const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `users/${uid}/calls/${callId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'calls', callId), {
      ownerId: uid,
      contactName: contactName.slice(0, 80),
      type,
      direction: 'outgoing',
      timeLabel: `Today, ${formatWhatsAppTime()}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeStatuses(
  uid: string,
  onData: (statuses: StatusUpdate[]) => void
): Unsubscribe {
  const path = `users/${uid}/statuses`;
  const q = query(collection(db, 'users', uid, 'statuses'), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: StatusUpdate[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          text: String(data.text ?? ''),
          backgroundColor: String(data.backgroundColor ?? '#008069'),
          timeLabel: String(data.timeLabel ?? ''),
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function addStatusUpdate(
  uid: string,
  text: string,
  backgroundColor = '#008069'
): Promise<void> {
  const clean = text.trim().slice(0, 400);
  if (!clean) return;
  const statusId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `users/${uid}/statuses/${statusId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'statuses', statusId), {
      ownerId: uid,
      text: clean,
      backgroundColor: backgroundColor.slice(0, 16),
      timeLabel: `Today, ${formatWhatsAppTime()}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const acknowledgedDeliveryTokens = new Set<string>();
const acknowledgedReadMessages = new Set<string>();

export function subscribeDirectChats(
  uid: string,
  onData: (chats: ChatThread[]) => void
): Unsubscribe {
  const path = 'directChats';
  const q = query(collection(db, 'directChats'), where('participants', 'array-contains', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const colors = ['#00a884', '#128c7e', '#5c6bc0', '#0288d1', '#ef6c00'];
      const list: ChatThread[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        const isA = data.participantA === uid;
        const peerUid = String(isA ? data.participantB : data.participantA);
        const peerName = String(isA ? data.nameB : data.nameA) || 'PulseChat User';
        const peerAbout = String((isA ? data.aboutB : data.aboutA) ?? '');
        const peerPhoto = String((isA ? data.photoB : data.photoA) ?? '');
        const updatedAtMs = data.updatedAt?.toMillis?.() ?? Date.now();
        const lastSenderUid = typeof data.lastSenderUid === 'string' ? data.lastSenderUid : '';
        const lastMessageStatus: ReceiptStatus =
          data.lastMessageStatus === 'delivered' || data.lastMessageStatus === 'read'
            ? data.lastMessageStatus
            : 'sent';
        const unreadCount = Math.max(0, Number(isA ? data.unreadA ?? 0 : data.unreadB ?? 0));

        // Automatically acknowledge delivery when recipient receives a newly sent DM
        if (lastSenderUid && lastSenderUid !== uid && lastMessageStatus === 'sent') {
          const token = `${d.id}:${lastSenderUid}:${updatedAtMs}`;
          if (!acknowledgedDeliveryTokens.has(token)) {
            acknowledgedDeliveryTokens.add(token);
            void updateDoc(doc(db, 'directChats', d.id), {
              lastMessageStatus: 'delivered',
              updatedAt: serverTimestamp(),
            }).catch(() => {
              acknowledgedDeliveryTokens.delete(token);
            });
          }
        }

        const initials =
          peerName
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('') || 'PC';
        const colorIndex =
          peerUid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % colors.length;
        return {
          id: d.id,
          ownerId: uid,
          contactName: peerName,
          contactAbout: peerAbout,
          avatarColor: colors[colorIndex],
          avatarInitials: initials.slice(0, 4),
          photoURL: peerPhoto || undefined,
          lastMessage: String(data.lastMessage ?? ''),
          lastMessageTime: String(data.lastMessageTime ?? ''),
          lastMessageSender:
            lastSenderUid === uid ? 'me' : lastSenderUid ? 'them' : undefined,
          lastMessageStatus,
          unreadCount,
          isPinned: Boolean(isA ? data.pinnedA : data.pinnedB),
          isArchived: Boolean(isA ? data.archivedA : data.archivedB),
          isMuted: Boolean(isA ? data.mutedA : data.mutedB),
          isGroup: false,
          onlineStatus: 'PulseChat account · Real-time 1-to-1',
          isDirectChat: true,
          dmId: d.id,
          peerUid,
          updatedAtMs,
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function openOrCreateDirectChat(
  currentUser: UserProfile,
  peer: PublicContactMatch
): Promise<string> {
  if (!peer.uid || peer.uid === currentUser.uid) {
    throw new Error('Cannot open a direct chat with your own account.');
  }
  const { dmId, participantA, participantB, participants } = getDirectChatMeta(
    currentUser.uid,
    peer.uid
  );
  const path = `directChats/${dmId}`;
  const ref = doc(db, 'directChats', dmId);

  const isCurrentA = currentUser.uid === participantA;
  const nameA = (isCurrentA ? currentUser.displayName : peer.displayName).slice(0, 80) || 'PulseChat User';
  const nameB = (isCurrentA ? peer.displayName : currentUser.displayName).slice(0, 80) || 'PulseChat User';
  const photoA = (isCurrentA ? currentUser.photoURL : peer.photoURL) || '';
  const photoB = (isCurrentA ? peer.photoURL : currentUser.photoURL) || '';
  const aboutA = (isCurrentA ? currentUser.about : peer.about) || '';
  const aboutB = (isCurrentA ? peer.about : currentUser.about) || '';

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        nameA,
        nameB,
        photoA: photoA.slice(0, 1000),
        photoB: photoB.slice(0, 1000),
        aboutA: aboutA.slice(0, 140),
        aboutB: aboutB.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
      return dmId;
    }

    await setDoc(ref, {
      dmId,
      participantA,
      participantB,
      participants,
      nameA,
      nameB,
      photoA: photoA.slice(0, 1000),
      photoB: photoB.slice(0, 1000),
      aboutA: aboutA.slice(0, 140),
      aboutB: aboutB.slice(0, 140),
      lastMessage: 'Say hello on PulseChat',
      lastMessageTime: formatWhatsAppTime(),
      lastSenderUid: '',
      lastMessageStatus: 'sent',
      unreadA: 0,
      unreadB: 0,
      pinnedA: false,
      pinnedB: false,
      archivedA: false,
      archivedB: false,
      mutedA: false,
      mutedB: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return dmId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markDirectChatRead(
  dmId: string,
  currentUid: string,
  peerUid: string,
  markLastMessageRead = false
): Promise<void> {
  const { participantA, participantB } = getDirectChatMeta(currentUid, peerUid);
  const role = getParticipantRole(currentUid, participantA, participantB);
  if (!role) return;
  const path = `directChats/${dmId}`;
  try {
    await updateDoc(doc(db, 'directChats', dmId), {
      ...(role === 'A' ? { unreadA: 0 } : { unreadB: 0 }),
      ...(markLastMessageRead ? { lastMessageStatus: 'read' } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDirectChatFlags(
  dmId: string,
  currentUid: string,
  peerUid: string,
  flags: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean }
): Promise<void> {
  const { participantA, participantB } = getDirectChatMeta(currentUid, peerUid);
  const role = getParticipantRole(currentUid, participantA, participantB);
  if (!role) return;
  const path = `directChats/${dmId}`;
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (flags.isPinned !== undefined) patch[role === 'A' ? 'pinnedA' : 'pinnedB'] = flags.isPinned;
  if (flags.isArchived !== undefined) patch[role === 'A' ? 'archivedA' : 'archivedB'] = flags.isArchived;
  if (flags.isMuted !== undefined) patch[role === 'A' ? 'mutedA' : 'mutedB'] = flags.isMuted;
  try {
    await updateDoc(doc(db, 'directChats', dmId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeDirectMessages(
  dmId: string,
  currentUid: string,
  peerUid: string | undefined,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `directChats/${dmId}/messages`;
  const q = query(
    collection(db, 'directChats', dmId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const pendingReadUpdates: Array<{ id: string }> = [];
      const list: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        const senderUid = String(data.senderUid ?? '');
        const createdAtMs = data.createdAt?.toMillis?.() ?? Date.now();
        const status: ReceiptStatus =
          data.status === 'delivered' || data.status === 'read' ? data.status : 'sent';

        if (
          senderUid &&
          canAdvanceReceiptStatus(status, 'read', senderUid, currentUid) &&
          !acknowledgedReadMessages.has(d.id)
        ) {
          acknowledgedReadMessages.add(d.id);
          pendingReadUpdates.push({ id: d.id });
        }

        return {
          id: d.id,
          ownerId: senderUid,
          chatId: dmId,
          sender: senderUid === currentUid ? 'me' : 'them',
          senderUid,
          senderName: typeof data.senderName === 'string' ? data.senderName : undefined,
          text: String(data.text ?? ''),
          timestampLabel:
            String(data.timestampLabel ?? '') || formatWhatsAppTime(new Date(createdAtMs)),
          status,
          replyToText: typeof data.replyToText === 'string' ? data.replyToText : undefined,
          attachmentName: typeof data.attachmentName === 'string' ? data.attachmentName : undefined,
          attachmentUrl: typeof data.attachmentUrl === 'string' ? data.attachmentUrl : undefined,
          attachmentType:
            data.attachmentType === 'image' ||
            data.attachmentType === 'document' ||
            data.attachmentType === 'audio' ||
            data.attachmentType === 'video' ||
            data.attachmentType === 'sticker' ||
            data.attachmentType === 'gif'
              ? (data.attachmentType as ChatAttachmentType)
              : undefined,
          stickerId: typeof data.stickerId === 'string' ? data.stickerId : undefined,
          stickerPackId: typeof data.stickerPackId === 'string' ? data.stickerPackId : undefined,
          forwarded: Boolean(data.forwarded),
          reactions:
            data.reactions && typeof data.reactions === 'object' && !Array.isArray(data.reactions)
              ? (data.reactions as Record<string, string>)
              : undefined,
          starred: false,
          createdAtMs,
          deliveredAtMs: data.deliveredAt?.toMillis?.() ?? undefined,
          readAtMs: data.readAt?.toMillis?.() ?? undefined,
        };
      });

      if (pendingReadUpdates.length > 0) {
        const batch = writeBatch(db);
        for (const item of pendingReadUpdates.slice(0, 40)) {
          batch.update(doc(db, 'directChats', dmId, 'messages', item.id), {
            status: 'read',
            readAt: serverTimestamp(),
          });
        }
        if (peerUid) {
          const { participantA, participantB } = getDirectChatMeta(currentUid, peerUid);
          const role = getParticipantRole(currentUid, participantA, participantB);
          if (role) {
            batch.update(doc(db, 'directChats', dmId), {
              ...(role === 'A' ? { unreadA: 0 } : { unreadB: 0 }),
              lastMessageStatus: 'read',
              updatedAt: serverTimestamp(),
            });
          }
        }
        void batch.commit().catch(() => {
          for (const item of pendingReadUpdates) {
            acknowledgedReadMessages.delete(item.id);
          }
        });
      }

      onData(sortMessagesChronologically(list));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendDirectMessage(
  dmId: string,
  currentUser: UserProfile,
  text: string,
  options?: SendChatMessageOptions,
  peerUid?: string
): Promise<void> {
  const cleanText = text.trim().slice(0, 4000);
  if (!cleanText && !options?.attachmentUrl && !options?.attachmentName && !options?.stickerId) return;
  const msgId = `dmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const timeLabel = formatWhatsAppTime();
  const path = `directChats/${dmId}/messages/${msgId}`;

  try {
    let senderRole: 'A' | 'B' | null = null;
    if (peerUid) {
      const meta = getDirectChatMeta(currentUser.uid, peerUid);
      senderRole = getParticipantRole(currentUser.uid, meta.participantA, meta.participantB);
    } else {
      const dmSnap = await getDoc(doc(db, 'directChats', dmId));
      if (dmSnap.exists()) {
        const dmData = dmSnap.data();
        senderRole = getParticipantRole(
          currentUser.uid,
          String(dmData.participantA ?? ''),
          String(dmData.participantB ?? '')
        );
      }
    }

    const batch = writeBatch(db);
    const msgRef = doc(db, 'directChats', dmId, 'messages', msgId);
    batch.set(msgRef, {
      dmId,
      senderUid: currentUser.uid,
      senderName: currentUser.displayName.slice(0, 80),
      text: cleanText,
      timestampLabel: timeLabel,
      status: 'sent',
      ...(options?.replyToText ? { replyToText: options.replyToText.slice(0, 300) } : {}),
      ...(options?.attachmentName ? { attachmentName: options.attachmentName.slice(0, 200) } : {}),
      ...(options?.attachmentUrl ? { attachmentUrl: options.attachmentUrl.slice(0, 1000) } : {}),
      ...(options?.attachmentType ? { attachmentType: options.attachmentType } : {}),
      ...(options?.stickerId ? { stickerId: options.stickerId.slice(0, 80) } : {}),
      ...(options?.stickerPackId ? { stickerPackId: options.stickerPackId.slice(0, 80) } : {}),
      ...(options?.forwarded ? { forwarded: true } : {}),
      createdAt: serverTimestamp(),
    });

    const previewLabel =
      cleanText ||
      (options?.attachmentType === 'sticker'
        ? `Sticker · ${options.attachmentName || 'Sticker'}`
        : options?.attachmentType === 'gif'
          ? `GIF · ${options.attachmentName || 'GIF'}`
          : options?.attachmentName || 'Attachment');

    const dmRef = doc(db, 'directChats', dmId);
    batch.update(dmRef, {
      lastMessage: previewLabel.slice(0, 500),
      lastMessageTime: timeLabel,
      lastSenderUid: currentUser.uid,
      lastMessageStatus: 'sent',
      ...(senderRole === 'A'
        ? { unreadA: 0, unreadB: increment(1) }
        : senderRole === 'B'
          ? { unreadA: increment(1), unreadB: 0 }
          : {}),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleMessageReaction(params: {
  uid: string;
  chatId: string;
  messageId: string;
  emoji: string;
  isDirectChat?: boolean;
  existingReactions?: Record<string, string>;
}): Promise<void> {
  const { uid, chatId, messageId, emoji, isDirectChat, existingReactions } = params;
  const cleanEmoji = emoji.trim().slice(0, 16);
  if (!cleanEmoji) return;

  const nextReactions: Record<string, string> = { ...(existingReactions ?? {}) };
  if (nextReactions[uid] === cleanEmoji) {
    delete nextReactions[uid];
  } else {
    nextReactions[uid] = cleanEmoji;
  }

  const msgRef = isDirectChat
    ? doc(db, 'directChats', chatId, 'messages', messageId)
    : doc(db, 'users', uid, 'chats', chatId, 'messages', messageId);

  const path = isDirectChat
    ? `directChats/${chatId}/messages/${messageId}`
    : `users/${uid}/chats/${chatId}/messages/${messageId}`;

  try {
    await updateDoc(msgRef, { reactions: nextReactions });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePersonalMessageStar(
  uid: string,
  chatId: string,
  messageId: string,
  starred: boolean
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId, 'messages', messageId), { starred });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSavedContacts(
  uid: string,
  onData: (contacts: SavedContact[]) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(collection(db, 'users', uid, 'contacts'), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: SavedContact[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          contactUid: typeof data.contactUid === 'string' ? data.contactUid : undefined,
          displayName: String(data.displayName ?? 'Contact'),
          username: typeof data.username === 'string' ? data.username : undefined,
          phoneNormalized: String(data.phoneNormalized ?? ''),
          about: typeof data.about === 'string' ? data.about : undefined,
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
          isRegistered: Boolean(data.isRegistered),
          updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveUserContact(
  uid: string,
  contact: {
    contactUid?: string;
    displayName: string;
    username?: string;
    phoneNormalized: string;
    about?: string;
    photoURL?: string;
    isRegistered: boolean;
  }
): Promise<string> {
  const digits = contact.phoneNormalized.replace(/\D/g, '');
  const safeId =
    digits.length >= 4
      ? `ct_${digits.slice(0, 32)}`
      : contact.contactUid
        ? `ct_${contact.contactUid.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64)}`
        : `ct_${contact.phoneNormalized.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48)}`;
  const path = `users/${uid}/contacts/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'contacts', safeId);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      ...(contact.contactUid ? { contactUid: contact.contactUid.slice(0, 128) } : {}),
      displayName: contact.displayName.trim().slice(0, 80) || 'PulseChat Contact',
      ...(contact.username ? { username: contact.username.slice(0, 32) } : {}),
      phoneNormalized: contact.phoneNormalized.slice(0, 32),
      ...(contact.about ? { about: contact.about.slice(0, 140) } : {}),
      ...(contact.photoURL ? { photoURL: contact.photoURL.slice(0, 1000) } : {}),
      isRegistered: Boolean(contact.isRegistered),
      updatedAt: serverTimestamp(),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeBlockedUsers(
  uid: string,
  onData: (blocked: BlockedUser[]) => void
): Unsubscribe {
  const path = 'blocks';
  const q = query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: BlockedUser[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          blockerUid: String(data.blockerUid ?? uid),
          blockedUid: String(data.blockedUid ?? ''),
          blockedName: String(data.blockedName ?? 'Blocked Contact'),
          createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function blockUser(
  blockerUid: string,
  blockedUid: string,
  blockedName: string
): Promise<void> {
  const blockId = `${blockerUid}_${blockedUid}`;
  const path = `blocks/${blockId}`;
  try {
    await setDoc(doc(db, 'blocks', blockId), {
      blockerUid,
      blockedUid,
      blockedName: blockedName.trim().slice(0, 80) || 'Blocked Contact',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(blockerUid: string, blockedUid: string): Promise<void> {
  const blockId = `${blockerUid}_${blockedUid}`;
  const path = `blocks/${blockId}`;
  try {
    await deleteDoc(doc(db, 'blocks', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMediaPreferences(
  uid: string,
  onData: (prefs: Partial<MediaPreferences> | null) => void
): Unsubscribe {
  const path = `users/${uid}/preferences/media`;
  return onSnapshot(
    doc(db, 'users', uid, 'preferences', 'media'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        recentEmojis: Array.isArray(data.recentEmojis) ? data.recentEmojis : undefined,
        frequentEmojiCounts:
          data.frequentEmojiCounts && typeof data.frequentEmojiCounts === 'object'
            ? (data.frequentEmojiCounts as Record<string, number>)
            : undefined,
        favoriteEmojis: Array.isArray(data.favoriteEmojis) ? data.favoriteEmojis : undefined,
        recentStickers: Array.isArray(data.recentStickers) ? data.recentStickers : undefined,
        favoriteStickers: Array.isArray(data.favoriteStickers) ? data.favoriteStickers : undefined,
        recentGifs: Array.isArray(data.recentGifs) ? data.recentGifs : undefined,
        favoriteGifs: Array.isArray(data.favoriteGifs) ? data.favoriteGifs : undefined,
        installedPackIds: Array.isArray(data.installedPackIds) ? data.installedPackIds : undefined,
        customPacks: Array.isArray(data.customPacks) ? data.customPacks : undefined,
        skinTone: typeof data.skinTone === 'string' ? data.skinTone : undefined,
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export async function saveMediaPreferences(
  uid: string,
  prefs: MediaPreferences
): Promise<void> {
  const path = `users/${uid}/preferences/media`;
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'media'), {
      ownerId: uid,
      recentEmojis: prefs.recentEmojis.slice(0, 40),
      frequentEmojiCounts: Object.fromEntries(
        Object.entries(prefs.frequentEmojiCounts).slice(0, 100)
      ),
      favoriteEmojis: prefs.favoriteEmojis.slice(0, 50),
      recentStickers: prefs.recentStickers.slice(0, 32),
      favoriteStickers: prefs.favoriteStickers.slice(0, 50),
      recentGifs: prefs.recentGifs.slice(0, 24),
      favoriteGifs: prefs.favoriteGifs.slice(0, 36),
      installedPackIds: prefs.installedPackIds.slice(0, 36),
      customPacks: prefs.customPacks.slice(0, 12),
      skinTone: prefs.skinTone.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}


