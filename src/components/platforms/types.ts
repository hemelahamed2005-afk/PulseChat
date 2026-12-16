import type { User } from 'firebase/auth';
import type {
  BlockedUser,
  CallRecord,
  ChatFilter,
  ChatMessage,
  ChatThread,
  CommunityGroup,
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
} from '../../types/chat';

export interface PlatformAppProps {
  firebaseUser: User | null;
  profile: UserProfile;
  chats: ChatThread[];
  savedContacts: SavedContact[];
  blockedUsers: BlockedUser[];
  activeChatId: string | null;
  activeChatMessages: ChatMessage[];
  cortexConversations: CortexConversation[];
  activeCortexConvId: string;
  activeCortexMessages: CortexMessage[];
  calls: CallRecord[];
  statuses: StatusUpdate[];
  communities: CommunityGroup[];
  activeSection: NavSection;
  chatFilter: ChatFilter;
  searchQuery: string;
  onSetSection: (section: NavSection) => void;
  onSelectChat: (chatId: string | null) => void;
  onSetFilter: (filter: ChatFilter) => void;
  onSetSearch: (q: string) => void;
  onSendMessage: (
    chatId: string,
    text: string,
    options?: SendChatMessageOptions
  ) => Promise<void>;
  onToggleReaction: (chat: ChatThread, message: ChatMessage, emoji: string) => Promise<void>;
  onForwardMessage: (targetChatId: string, sourceMessage: ChatMessage) => Promise<void>;
  onCreateChat: (name: string, phone: string) => Promise<void>;
  onOpenDirectChat: (contact: PublicContactMatch) => Promise<void>;
  onToggleBlockUser: (peerUid: string, peerName: string) => Promise<void>;
  onTogglePin: (chat: ChatThread) => Promise<void>;
  onToggleArchive: (chat: ChatThread) => Promise<void>;
  onToggleMute: (chat: ChatThread) => Promise<void>;
  onStartCall: (contactName: string, type: 'voice' | 'video') => Promise<void>;
  onAddStatus: (text: string, color: string) => Promise<void>;
  onSelectCortexConv: (convId: string) => void;
  onCreateCortexConv: (searchEnabled: boolean, reasoningMode: ReasoningMode) => Promise<string>;
  onRenameCortexConv: (convId: string, title: string) => Promise<void>;
  onDeleteCortexConv: (convId: string) => Promise<void>;
  onSaveCortexMsg: (
    convId: string,
    msg: Omit<CortexMessage, 'ownerId' | 'conversationId' | 'createdAtMs'>,
    metaUpdate: { title?: string; lastMessage: string; messageCount: number }
  ) => Promise<void>;
  onUpdateProfile: (updates: {
    displayName?: string;
    username?: string;
    about?: string;
    phoneNormalized?: string;
    phoneVerified?: boolean;
    phoneDiscoverable?: DiscoverabilityMode;
    theme?: ThemeMode;
    platformPreference?: PlatformMode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onRequestSignIn: () => void;
}
