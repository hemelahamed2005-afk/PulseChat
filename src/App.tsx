import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  SEED_CALLS,
  SEED_CHATS,
  SEED_COMMUNITIES,
  SEED_CORTEX_CONVERSATION,
  SEED_STATUSES,
} from './data/seedData';
import {
  addCallRecord,
  addStatusUpdate,
  blockUser,
  createCortexConversation,
  createPersonalChat,
  deleteCortexConversation,
  ensureUserProfileAndSeed,
  markDirectChatRead,
  openOrCreateDirectChat,
  saveCortexMessage,
  sendDirectMessage,
  sendPersonalMessage,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
  subscribeBlockedUsers,
  subscribeCalls,
  subscribeChatMessages,
  subscribeCortexConversations,
  subscribeCortexMessages,
  subscribeDirectChats,
  subscribeDirectMessages,
  subscribeSavedContacts,
  subscribeStatuses,
  subscribeUserChats,
  toggleMessageReaction,
  unblockUser,
  updateChatFlags,
  updateCortexConversation,
  updateDirectChatFlags,
  updateUserProfileSettings,
} from './services/firebaseClient';
import {
  bindFirebasePhoneToDirectory,
  syncAccountDirectory,
  syncDirectoryVisibility,
} from './services/contactsApi';
import { decodeSharedPackParam } from './data/stickerPacks';
import { MediaLibraryProvider, useMediaLibrary } from './services/mediaLibraryContext';
import type {
  BlockedUser,
  CallRecord,
  ChatFilter,
  ChatMessage,
  ChatThread,
  CortexConversation,
  CortexMessage,
  DiscoverabilityMode,
  NavSection,
  PlatformMode,
  PublicContactMatch,
  ReasoningMode,
  SavedContact,
  SendChatMessageOptions,
  StatusUpdate,
  ThemeMode,
  UserProfile,
} from './types/chat';
import { detectPlatform, formatWhatsAppTime } from './utils/platform';
import { detectAuthRuntimePlatform, formatGoogleSignInError } from './utils/authErrors';
import { withTimeout } from './utils/network';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { SignInScreen } from './components/auth/SignInScreen';

const WebDesktopApp = lazy(() =>
  import('./components/platforms/WebDesktopApp').then((m) => ({ default: m.WebDesktopApp }))
);
const AndroidApp = lazy(() =>
  import('./components/platforms/AndroidApp').then((m) => ({ default: m.AndroidApp }))
);

function PulseChatLoadingScreen({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-screen flex flex-col items-center justify-center gap-4 bg-[#f0f2f5] dark:bg-[#0b141a] text-[#111b21] dark:text-[#e9edef] p-6"
    >
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path
          d="M24 4C12.954 4 4 12.735 4 23.51c0 3.74 1.078 7.235 2.946 10.203L4.4 43.2l9.776-2.517A20.14 20.14 0 0 0 24 43.02c11.046 0 20-8.735 20-19.51C44 12.735 35.046 4 24 4Z"
          fill="#00a884"
        />
        <path
          d="M12.5 24h4.5l2.7-6.8 4.4 13.6 3.7-9.6 2.2 2.8H35.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="text-[17px] font-semibold tracking-wide">PulseChat</div>
      <div className="w-40 h-1 rounded-full bg-[#d1d7db] dark:bg-[#202c33] overflow-hidden">
        <div className="h-full w-1/2 bg-[#00a884] rounded-full animate-pulse" />
      </div>
      <p className="text-xs text-[#667781] dark:text-[#8696a0] text-center">{label}</p>
    </div>
  );
}

const DEFAULT_PROFILE: UserProfile = {
  uid: 'preview_user',
  email: 'preview@pulsechat.app',
  displayName: 'You',
  about: 'Hey there! I am using PulseChat.',
  phone: '+880 1700-000000',
  theme: 'light',
  platformPreference: 'auto',
};

function createPreviewChats(): ChatThread[] {
  return SEED_CHATS.map((item) => ({ ...item.thread, ownerId: 'preview_user' }));
}

function createPreviewMessagesMap(): Record<string, ChatMessage[]> {
  const map: Record<string, ChatMessage[]> = {};
  for (const item of SEED_CHATS) {
    map[item.thread.id] = item.messages.map((m) => ({
      ...m,
      ownerId: 'preview_user',
      chatId: item.thread.id,
    }));
  }
  return map;
}

function SharedStickerPackParamSync({ encodedParam }: { encodedParam: string | null }) {
  const { saveCustomPack } = useMediaLibrary();
  useEffect(() => {
    if (!encodedParam) return;
    const pack = decodeSharedPackParam(encodedParam);
    if (pack) {
      saveCustomPack(pack);
    }
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('stickerPack');
    window.history.replaceState({}, '', cleanUrl.toString());
  }, [encodedParam, saveCustomPack]);
  return null;
}

function PulseChatRoot() {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { autostart: false, platform: null as string | null, stickerPack: null as string | null };
    }
    const sp = new URLSearchParams(window.location.search);
    return {
      autostart: sp.get('autostart') === '1',
      platform: sp.get('platform'),
      stickerPack: sp.get('stickerPack'),
    };
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [profileRetryNonce, setProfileRetryNonce] = useState(0);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [previewMode, setPreviewMode] = useState(initialParams.autostart);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [chatsSyncing, setChatsSyncing] = useState(false);
  const googleSignInInFlightRef = useRef(false);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [chats, setChats] = useState<ChatThread[]>(createPreviewChats);
  const [directChats, setDirectChats] = useState<ChatThread[]>([]);
  const [savedContacts, setSavedContacts] = useState<SavedContact[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [localMessagesMap, setLocalMessagesMap] = useState<Record<string, ChatMessage[]>>(
    createPreviewMessagesMap
  );
  const [firestoreChatMessages, setFirestoreChatMessages] = useState<ChatMessage[]>([]);

  const [cortexConversations, setCortexConversations] = useState<CortexConversation[]>([
    { ...SEED_CORTEX_CONVERSATION.conversation, ownerId: 'preview_user' },
  ]);
  const [activeCortexConvId, setActiveCortexConvId] = useState<string>(
    SEED_CORTEX_CONVERSATION.conversation.id
  );
  const [localCortexMap, setLocalCortexMap] = useState<Record<string, CortexMessage[]>>({
    [SEED_CORTEX_CONVERSATION.conversation.id]: SEED_CORTEX_CONVERSATION.messages.map((m) => ({
      ...m,
      ownerId: 'preview_user',
      conversationId: SEED_CORTEX_CONVERSATION.conversation.id,
    })),
  });
  const [firestoreCortexMessages, setFirestoreCortexMessages] = useState<CortexMessage[]>([]);

  const [calls, setCalls] = useState<CallRecord[]>(
    SEED_CALLS.map((c) => ({ ...c, ownerId: 'preview_user' }))
  );
  const [statuses, setStatuses] = useState<StatusUpdate[]>(
    SEED_STATUSES.map((s) => ({ ...s, ownerId: 'preview_user' }))
  );

  const [activeSection, setActiveSection] = useState<NavSection>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', profile.theme === 'dark');
  }, [profile.theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let resolved = false;
    const watchdog = setTimeout(() => {
      if (!resolved) {
        setAuthReady(true);
      }
    }, 8_000);

    const unsub = subscribeAuth((user) => {
      resolved = true;
      clearTimeout(watchdog);
      setFirebaseUser(user);
      setAuthReady(true);
      setProfileReady(false);
      if (user) {
        // Keep preview fixtures out of every authenticated account view.
        setPreviewMode(false);
        setChats([]);
        setDirectChats([]);
        setSavedContacts([]);
        setBlockedUsers([]);
        setCalls([]);
        setStatuses([]);
        setCortexConversations([]);
        setActiveCortexConvId('');
        setFirestoreChatMessages([]);
        setFirestoreCortexMessages([]);
        setAuthError(null);
      } else {
        setProfile(DEFAULT_PROFILE);
        setChats(createPreviewChats());
        setLocalMessagesMap(createPreviewMessagesMap());
        setCalls(SEED_CALLS.map((c) => ({ ...c, ownerId: 'preview_user' })));
        setStatuses(SEED_STATUSES.map((s) => ({ ...s, ownerId: 'preview_user' })));
        setCortexConversations([
          { ...SEED_CORTEX_CONVERSATION.conversation, ownerId: 'preview_user' },
        ]);
        setActiveCortexConvId(SEED_CORTEX_CONVERSATION.conversation.id);
      }
    });
    return () => {
      clearTimeout(watchdog);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    setProfileReady(false);
    setAuthError(null);
    void withTimeout(
      ensureUserProfileAndSeed(firebaseUser),
      15_000,
      'Syncing your PulseChat profile timed out. Check your internet connection and retry.'
    )
      .then((loaded) => {
        if (cancelled) return;
        setProfile(loaded);
        setProfileReady(true);
        void syncAccountDirectory({
          displayName: loaded.displayName,
          username: loaded.username,
          photoURL: loaded.photoURL,
          about: loaded.about,
          discoverable: loaded.phoneDiscoverable ?? 'everyone',
        }).catch(() => {});
      })
      .catch((err) => {
        if (cancelled) return;
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize your PulseChat profile.');
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid, profileRetryNonce]);

  // Firestore real-time subscriptions gated strictly on authReady && firebaseUser && profileReady
  useEffect(() => {
    if (!authReady || !firebaseUser || !profileReady) {
      setDirectChats([]);
      setSavedContacts([]);
      setBlockedUsers([]);
      setChatsSyncing(false);
      return;
    }
    const uid = firebaseUser.uid;
    setChatsSyncing(true);

    const unsubChats = subscribeUserChats(
      uid,
      (list) => {
        setChats(list);
        setChatsSyncing(false);
      },
      () => {
        setChatsSyncing(false);
      }
    );
    const unsubDirectChats = subscribeDirectChats(uid, setDirectChats);
    const unsubSavedContacts = subscribeSavedContacts(uid, setSavedContacts);
    const unsubBlocked = subscribeBlockedUsers(uid, setBlockedUsers);
    const unsubCortex = subscribeCortexConversations(uid, (convs) => {
      setCortexConversations(convs);
      setActiveCortexConvId((prev) =>
        convs.length > 0 && !convs.some((c) => c.id === prev) ? convs[0].id : prev
      );
    });
    const unsubCalls = subscribeCalls(uid, setCalls);
    const unsubStatuses = subscribeStatuses(uid, setStatuses);

    return () => {
      unsubChats();
      unsubDirectChats();
      unsubSavedContacts();
      unsubBlocked();
      unsubCortex();
      unsubCalls();
      unsubStatuses();
    };
  }, [authReady, firebaseUser?.uid, profileReady]);

  const mergedChats = useMemo(
    () => [...directChats, ...chats].sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [directChats, chats]
  );

  const activeChat = useMemo(
    () => mergedChats.find((c) => c.id === activeChatId) || null,
    [mergedChats, activeChatId]
  );

  useEffect(() => {
    if (!authReady || !firebaseUser || !profileReady || !activeChatId) {
      setFirestoreChatMessages([]);
      return;
    }
    if (activeChat?.isDirectChat) {
      return subscribeDirectMessages(
        activeChatId,
        firebaseUser.uid,
        activeChat.peerUid,
        setFirestoreChatMessages
      );
    }
    return subscribeChatMessages(firebaseUser.uid, activeChatId, setFirestoreChatMessages);
  }, [
    authReady,
    firebaseUser?.uid,
    profileReady,
    activeChatId,
    activeChat?.isDirectChat,
    activeChat?.peerUid,
  ]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !profileReady || !activeCortexConvId) {
      setFirestoreCortexMessages([]);
      return;
    }
    return subscribeCortexMessages(
      firebaseUser.uid,
      activeCortexConvId,
      setFirestoreCortexMessages
    );
  }, [authReady, firebaseUser?.uid, profileReady, activeCortexConvId]);

  const resolvedPlatform = detectPlatform(
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
    viewportWidth,
    profile.platformPreference,
    initialParams.platform
  );

  const handleSelectChat = async (chatId: string | null) => {
    setActiveChatId(chatId);
    if (!chatId) return;
    const target = mergedChats.find((c) => c.id === chatId);
    if (!target) return;

    if (target.isDirectChat && firebaseUser && target.peerUid) {
      const needsUnreadReset = target.unreadCount > 0;
      const needsReadStatus =
        target.lastMessageSender === 'them' && target.lastMessageStatus !== 'read';
      if (needsUnreadReset || needsReadStatus) {
        await markDirectChatRead(
          chatId,
          firebaseUser.uid,
          target.peerUid,
          needsReadStatus
        ).catch(() => {});
      }
      return;
    }

    if (!target.isDirectChat && target.unreadCount > 0) {
      if (firebaseUser) {
        await updateChatFlags(firebaseUser.uid, chatId, { unreadCount: 0 }).catch((err) => {
          console.warn('Could not clear unread count:', err instanceof Error ? err.message : err);
        });
      } else {
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
        );
      }
    }
  };

  const handleSendMessage = async (
    chatId: string,
    text: string,
    options?: SendChatMessageOptions
  ) => {
    if (firebaseUser) {
      const target = mergedChats.find((c) => c.id === chatId);
      if (target?.isDirectChat) {
        await sendDirectMessage(chatId, profile, text, options, target.peerUid);
      } else {
        await sendPersonalMessage(firebaseUser.uid, chatId, text, options);
      }
      return;
    }
    const nowLabel = formatWhatsAppTime();
    const newMsg: ChatMessage = {
      id: `local_${Date.now()}`,
      ownerId: 'preview_user',
      chatId,
      sender: 'me',
      text,
      timestampLabel: nowLabel,
      status: 'read',
      replyToText: options?.replyToText,
      attachmentName: options?.attachmentName,
      attachmentUrl: options?.attachmentUrl,
      attachmentType: options?.attachmentType,
      stickerId: options?.stickerId,
      stickerPackId: options?.stickerPackId,
      forwarded: options?.forwarded,
      starred: false,
      createdAtMs: Date.now(),
    };
    const previewLabel =
      text ||
      (options?.attachmentType === 'sticker'
        ? `Sticker · ${options?.attachmentName || 'Sticker'}`
        : options?.attachmentType === 'gif'
          ? `GIF · ${options?.attachmentName || 'GIF'}`
          : options?.attachmentName || '');

    setLocalMessagesMap((prev) => ({
      ...prev,
      [chatId]: [...(prev[chatId] ?? []), newMsg],
    }));
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              lastMessage: previewLabel,
              lastMessageTime: nowLabel,
              lastMessageSender: 'me',
              updatedAtMs: Date.now(),
            }
          : c
      )
    );
  };

  const handleToggleReaction = async (chat: ChatThread, message: ChatMessage, emoji: string) => {
    if (firebaseUser) {
      await toggleMessageReaction({
        uid: firebaseUser.uid,
        chatId: chat.id,
        messageId: message.id,
        emoji,
        isDirectChat: chat.isDirectChat,
        existingReactions: message.reactions,
      });
      return;
    }
    const uid = 'preview_user';
    setLocalMessagesMap((prev) => {
      const list = prev[chat.id] ?? [];
      return {
        ...prev,
        [chat.id]: list.map((m) => {
          if (m.id !== message.id) return m;
          const next = { ...(m.reactions ?? {}) };
          if (next[uid] === emoji) delete next[uid];
          else next[uid] = emoji;
          return { ...m, reactions: next };
        }),
      };
    });
  };

  const handleForwardMessage = async (targetChatId: string, sourceMessage: ChatMessage) => {
    await handleSendMessage(targetChatId, sourceMessage.text, {
      attachmentName: sourceMessage.attachmentName,
      attachmentUrl: sourceMessage.attachmentUrl,
      attachmentType:
        sourceMessage.attachmentType && sourceMessage.attachmentType !== 'none'
          ? sourceMessage.attachmentType
          : undefined,
      stickerId: sourceMessage.stickerId,
      stickerPackId: sourceMessage.stickerPackId,
      forwarded: true,
    });
    setActiveChatId(targetChatId);
    setActiveSection('chats');
  };

  const handleCreateChat = async (name: string, phone: string) => {
    if (firebaseUser) {
      const id = await createPersonalChat(firebaseUser.uid, name, phone);
      setActiveChatId(id);
      setActiveSection('chats');
      return;
    }
    const id = `local_chat_${Date.now()}`;
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
    const newChat: ChatThread = {
      id,
      ownerId: 'preview_user',
      contactName: name,
      contactPhone: phone,
      contactAbout: 'Hey there! I am using PulseChat.',
      avatarColor: '#00a884',
      avatarInitials: initials || 'PC',
      lastMessage: 'Tap to start messaging',
      lastMessageTime: formatWhatsAppTime(),
      unreadCount: 0,
      isPinned: false,
      isArchived: false,
      isMuted: false,
      isGroup: false,
      updatedAtMs: Date.now(),
    };
    setChats((prev) => [newChat, ...prev]);
    setLocalMessagesMap((prev) => ({ ...prev, [id]: [] }));
    setActiveChatId(id);
    setActiveSection('chats');
  };

  const handleOpenDirectChat = async (contact: PublicContactMatch) => {
    if (!firebaseUser) {
      setPreviewMode(false);
      return;
    }
    const dmId = await openOrCreateDirectChat(profile, contact);
    setActiveChatId(dmId);
    setActiveSection('chats');
  };

  const handleToggleBlockUser = async (peerUid: string, peerName: string) => {
    if (!firebaseUser) return;
    const isBlocked = blockedUsers.some((b) => b.blockedUid === peerUid);
    if (isBlocked) {
      await unblockUser(firebaseUser.uid, peerUid);
    } else {
      await blockUser(firebaseUser.uid, peerUid, peerName);
    }
  };

  const handleTogglePin = async (chat: ChatThread) => {
    if (firebaseUser) {
      try {
        if (chat.isDirectChat && chat.peerUid) {
          await updateDirectChatFlags(chat.id, firebaseUser.uid, chat.peerUid, {
            isPinned: !chat.isPinned,
          });
        } else {
          await updateChatFlags(firebaseUser.uid, chat.id, { isPinned: !chat.isPinned });
        }
      } catch (err) {
        console.warn('Could not update pin state:', err instanceof Error ? err.message : err);
      }
    } else {
      setChats((prev) =>
        prev.map((c) => (c.id === chat.id ? { ...c, isPinned: !c.isPinned } : c))
      );
    }
  };

  const handleToggleArchive = async (chat: ChatThread) => {
    if (firebaseUser) {
      try {
        if (chat.isDirectChat && chat.peerUid) {
          await updateDirectChatFlags(chat.id, firebaseUser.uid, chat.peerUid, {
            isArchived: !chat.isArchived,
          });
        } else {
          await updateChatFlags(firebaseUser.uid, chat.id, { isArchived: !chat.isArchived });
        }
      } catch (err) {
        console.warn('Could not update archive state:', err instanceof Error ? err.message : err);
        return;
      }
    } else {
      setChats((prev) =>
        prev.map((c) => (c.id === chat.id ? { ...c, isArchived: !c.isArchived } : c))
      );
    }
    if (activeChatId === chat.id) setActiveChatId(null);
  };

  const handleToggleMute = async (chat: ChatThread) => {
    if (firebaseUser) {
      try {
        if (chat.isDirectChat && chat.peerUid) {
          await updateDirectChatFlags(chat.id, firebaseUser.uid, chat.peerUid, {
            isMuted: !chat.isMuted,
          });
        } else {
          await updateChatFlags(firebaseUser.uid, chat.id, { isMuted: !chat.isMuted });
        }
      } catch (err) {
        console.warn('Could not update mute state:', err instanceof Error ? err.message : err);
      }
    } else {
      setChats((prev) =>
        prev.map((c) => (c.id === chat.id ? { ...c, isMuted: !c.isMuted } : c))
      );
    }
  };

  const handleStartCall = async (contactName: string, type: 'voice' | 'video') => {
    if (firebaseUser) {
      await addCallRecord(firebaseUser.uid, contactName, type);
    } else {
      setCalls((prev) => [
        {
          id: `call_${Date.now()}`,
          ownerId: 'preview_user',
          contactName,
          type,
          direction: 'outgoing',
          timeLabel: `Today, ${formatWhatsAppTime()}`,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
  };

  const handleAddStatus = async (text: string, color: string) => {
    if (firebaseUser) {
      await addStatusUpdate(firebaseUser.uid, text, color);
    } else {
      setStatuses((prev) => [
        {
          id: `st_${Date.now()}`,
          ownerId: 'preview_user',
          authorName: profile.displayName,
          avatarInitials: profile.displayName.slice(0, 2).toUpperCase(),
          text,
          backgroundColor: color,
          timeLabel: `Today, ${formatWhatsAppTime()}`,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
  };

  const handleCreateCortexConv = async (searchEnabled: boolean, reasoningMode: ReasoningMode) => {
    if (firebaseUser) {
      return createCortexConversation(
        firebaseUser.uid,
        'New Cortex Chat',
        searchEnabled,
        reasoningMode
      );
    }
    const id = `local_cortex_${Date.now()}`;
    setCortexConversations((prev) => [
      {
        id,
        ownerId: 'preview_user',
        title: 'New Cortex Chat',
        lastMessage: 'Start a conversation with Cortex AI',
        searchEnabled,
        reasoningMode,
        messageCount: 0,
        updatedAtMs: Date.now(),
      },
      ...prev,
    ]);
    setLocalCortexMap((prev) => ({ ...prev, [id]: [] }));
    return id;
  };

  const handleRenameCortexConv = async (convId: string, title: string) => {
    if (firebaseUser) {
      await updateCortexConversation(firebaseUser.uid, convId, { title });
    } else {
      setCortexConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title } : c))
      );
    }
  };

  const handleDeleteCortexConv = async (convId: string) => {
    if (firebaseUser) {
      await deleteCortexConversation(firebaseUser.uid, convId);
    } else {
      const remaining = cortexConversations.filter((c) => c.id !== convId);
      setCortexConversations(remaining);
      if (activeCortexConvId === convId && remaining[0]) {
        setActiveCortexConvId(remaining[0].id);
      }
    }
  };

  const handleSaveCortexMsg = async (
    convId: string,
    msg: Omit<CortexMessage, 'ownerId' | 'conversationId' | 'createdAtMs'>,
    metaUpdate: { title?: string; lastMessage: string; messageCount: number }
  ) => {
    if (firebaseUser) {
      await saveCortexMessage(firebaseUser.uid, convId, msg, metaUpdate);
    }
  };

  const handleUpdateProfile = async (updates: {
    displayName?: string;
    username?: string;
    about?: string;
    phoneNormalized?: string;
    phoneVerified?: boolean;
    phoneDiscoverable?: DiscoverabilityMode;
    theme?: ThemeMode;
    platformPreference?: PlatformMode;
  }) => {
    const nextProfile: UserProfile = {
      ...profile,
      ...updates,
      ...(updates.phoneNormalized ? { phone: updates.phoneNormalized } : {}),
    };
    setProfile(nextProfile);
    if (firebaseUser) {
      try {
        await updateUserProfileSettings(firebaseUser.uid, {
          ...updates,
          ...(updates.phoneNormalized ? { phone: updates.phoneNormalized } : {}),
        });
      } catch (err) {
        console.warn('Could not persist profile update:', err instanceof Error ? err.message : err);
        return;
      }
      try {
        await syncAccountDirectory({
          displayName: nextProfile.displayName,
          username: nextProfile.username,
          photoURL: nextProfile.photoURL,
          about: nextProfile.about,
          discoverable: nextProfile.phoneDiscoverable ?? 'everyone',
        });
      } catch {
        // Non-fatal if account directory sync fails transiently
      }
      if (nextProfile.phoneVerified === true && updates.phoneVerified !== false) {
        try {
          await syncDirectoryVisibility({
            displayName: nextProfile.displayName,
            username: nextProfile.username,
            photoURL: nextProfile.photoURL,
            about: nextProfile.about,
            discoverable: nextProfile.phoneDiscoverable ?? 'everyone',
          });
        } catch {
          // Directory entry may not exist yet prior to phone verification
        }
      }
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleSignInInFlightRef.current) return;
    googleSignInInFlightRef.current = true;
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const platform = detectAuthRuntimePlatform({
        capacitor: typeof window !== 'undefined' ? window.Capacitor : undefined,
        electronPlatform:
          typeof window !== 'undefined' ? window.__PULSECHAT_CONFIG__?.platform : undefined,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      });
      const origin = typeof window !== 'undefined' ? window.location?.origin : undefined;
      setAuthError(formatGoogleSignInError(err, { origin, platform }));
    } finally {
      googleSignInInFlightRef.current = false;
    }
  };

  const handlePhoneVerifiedSignIn = async (normalizedPhone: string) => {
    try {
      await bindFirebasePhoneToDirectory({
        displayName: profile.displayName && profile.displayName !== 'You' ? profile.displayName : normalizedPhone,
        discoverable: 'everyone',
      });
    } catch {
      // Non-fatal if phone binding already completed
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
    } finally {
      setAuthError(null);
      setProfileReady(false);
      setProfile(DEFAULT_PROFILE);
      setPreviewMode(false);
      setActiveChatId(null);
      setActiveSection('chats');
    }
  };

  if (!authReady) {
    return <PulseChatLoadingScreen label="Initializing secure session..." />;
  }

  if (firebaseUser && !profileReady && !authError && !previewMode) {
    return <PulseChatLoadingScreen label="Syncing your PulseChat profile..." />;
  }

  if (firebaseUser && !profileReady && authError && !previewMode) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#eae6df] dark:bg-[#111b21] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#202c33] rounded-xl shadow-md p-6 border border-[#e9edef] dark:border-[#2a3942]">
          <h2 className="text-lg font-semibold text-[#111b21] dark:text-[#e9edef] mb-2">
            Unable to initialize account
          </h2>
          <p className="text-sm text-[#667781] dark:text-[#8696a0] mb-4 break-words">
            {authError}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setProfileRetryNonce((n) => n + 1)}
              className="px-4 py-2 rounded-full bg-[#00a884] text-white text-sm font-medium hover:bg-[#008f6f] transition-colors cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode(true)}
              className="px-4 py-2 rounded-full border border-[#d1d7db] dark:border-[#3b4a54] text-sm font-medium text-[#008069] dark:text-[#00a884] cursor-pointer"
            >
              Open Offline Preview
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="px-4 py-2 rounded-full border border-[#d1d7db] dark:border-[#3b4a54] text-sm font-medium text-[#54656f] dark:text-[#aebac1] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser && !previewMode) {
    return (
      <SignInScreen
        onGoogleSignIn={handleGoogleSignIn}
        onPhoneVerifiedSignIn={handlePhoneVerifiedSignIn}
        onEnterPreview={() => setPreviewMode(true)}
        onClearAuthError={() => setAuthError(null)}
        authError={authError}
      />
    );
  }

  const activeChatMessages = activeChatId
    ? firebaseUser
      ? firestoreChatMessages
      : localMessagesMap[activeChatId] ?? []
    : [];

  const activeCortexMessages = firebaseUser
    ? firestoreCortexMessages
    : localCortexMap[activeCortexConvId] ?? [];

  const sharedProps = {
    firebaseUser,
    profile,
    chats: mergedChats,
    savedContacts,
    blockedUsers,
    activeChatId,
    activeChatMessages,
    cortexConversations,
    activeCortexConvId,
    activeCortexMessages,
    calls,
    statuses,
    communities: firebaseUser ? [] : SEED_COMMUNITIES,
    activeSection,
    chatFilter,
    searchQuery,
    onSetSection: setActiveSection,
    onSelectChat: handleSelectChat,
    onSetFilter: setChatFilter,
    onSetSearch: setSearchQuery,
    onSendMessage: handleSendMessage,
    onToggleReaction: handleToggleReaction,
    onForwardMessage: handleForwardMessage,
    onCreateChat: handleCreateChat,
    onOpenDirectChat: handleOpenDirectChat,
    onToggleBlockUser: handleToggleBlockUser,
    onTogglePin: handleTogglePin,
    onToggleArchive: handleToggleArchive,
    onToggleMute: handleToggleMute,
    onStartCall: handleStartCall,
    onAddStatus: handleAddStatus,
    onSelectCortexConv: setActiveCortexConvId,
    onCreateCortexConv: handleCreateCortexConv,
    onRenameCortexConv: handleRenameCortexConv,
    onDeleteCortexConv: handleDeleteCortexConv,
    onSaveCortexMsg: handleSaveCortexMsg,
    onUpdateProfile: handleUpdateProfile,
    onSignOut: handleSignOut,
    onRequestSignIn: () => setPreviewMode(false),
  };

  return (
    <MediaLibraryProvider firebaseUser={profileReady ? firebaseUser : null}>
      <SharedStickerPackParamSync encodedParam={initialParams.stickerPack} />
      {(!isOnline || (firebaseUser && chatsSyncing)) && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-0 left-0 right-0 z-50 px-3 py-1 text-center text-[11.5px] font-medium pointer-events-none ${
            !isOnline
              ? 'bg-amber-600/95 text-white'
              : 'bg-[#008069]/95 text-white'
          }`}
        >
          {!isOnline
            ? "You're offline — showing cached view. Messaging will resume when reconnected."
            : 'Syncing chats...'}
        </div>
      )}
      <Suspense fallback={<PulseChatLoadingScreen label="Loading interface..." />}>
        {resolvedPlatform === 'android' ? (
          <AndroidApp {...sharedProps} />
        ) : (
          <WebDesktopApp {...sharedProps} />
        )}
      </Suspense>
    </MediaLibraryProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PulseChatRoot />
    </ErrorBoundary>
  );
}
