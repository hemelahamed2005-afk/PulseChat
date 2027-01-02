import { useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CircleDashed,
  Lock,
  LogIn,
  LogOut,
  MessageSquarePlus,
  MessageSquareText,
  Monitor,
  Moon,
  MoreVertical,
  Phone,
  Pin,
  Plus,
  Search,
  Settings,
  Smartphone,
  Sun,
  Users,
  Video,
  VolumeX,
} from 'lucide-react';
import type { PlatformAppProps } from './types';
import type { ChatFilter, PlatformMode } from '../../types/chat';
import { filterAndSortChats } from '../../utils/platform';
import {
  AvatarCircle,
  CortexAiIcon,
  PulseChatLogo,
  ReadReceiptTicks,
} from '../shared/WhatsAppAssets';
import { PersonalConversation } from '../shared/PersonalConversation';
import { CortexAiWorkspace } from '../cortex/CortexAiWorkspace';
import { NewStatusModal } from '../shared/Modals';
import { ContactDiscoveryPanel } from '../contacts/ContactDiscoveryPanel';
import { PhoneVerificationModal } from '../contacts/PhoneVerificationModal';
import { PrivacySettingsSection } from '../contacts/PrivacySettingsSection';
import { EmojiRichText } from '../emoji/Note7EmojiGlyph';

export function WebDesktopApp(props: PlatformAppProps) {
  const {
    firebaseUser,
    profile,
    chats,
    savedContacts,
    blockedUsers,
    activeChatId,
    activeChatMessages,
    cortexConversations,
    activeCortexConvId,
    activeCortexMessages,
    calls,
    statuses,
    communities,
    activeSection,
    chatFilter,
    searchQuery,
    onSetSection,
    onSelectChat,
    onSetFilter,
    onSetSearch,
    onSendMessage,
    onToggleReaction,
    onForwardMessage,
    onOpenDirectChat,
    onToggleBlockUser,
    onTogglePin,
    onToggleArchive,
    onToggleMute,
    onStartCall,
    onAddStatus,
    onSelectCortexConv,
    onCreateCortexConv,
    onRenameCortexConv,
    onDeleteCortexConv,
    onSaveCortexMsg,
    onUpdateProfile,
    onSignOut,
    onRequestSignIn,
  } = props;

  const [showArchived, setShowArchived] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [newStatusOpen, setNewStatusOpen] = useState(false);
  const [profileEditMode, setProfileEditMode] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftAbout, setDraftAbout] = useState(profile.about);

  const totalUnread = chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  const archivedCount = chats.filter((c) => c.isArchived).length;
  const visibleChats = filterAndSortChats(chats, searchQuery, chatFilter, showArchived).filter(
    (c) => (showArchived ? c.isArchived : !c.isArchived || Boolean(searchQuery.trim()))
  );

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#eae6df] dark:bg-[#0b141a] text-[#111b21] dark:text-[#e9edef]">
      {/* Far-Left WhatsApp Web Icon Rail */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex w-[64px] shrink-0 bg-[#f0f2f5] dark:bg-[#202c33] border-r border-[#e9edef] dark:border-[#2a3942] flex-col items-center justify-between py-3"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => onSetSection('chats')}
            className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'chats'
                ? 'bg-[#d9fdd3] dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Chats"
            title="Chats"
          >
            <MessageSquareText size={22} />
            {totalUnread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#25d366] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                {totalUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSetSection('updates')}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'updates'
                ? 'bg-[#d9fdd3] dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Status Updates"
            title="Updates"
          >
            <CircleDashed size={22} />
          </button>

          <button
            type="button"
            onClick={() => onSetSection('calls')}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'calls'
                ? 'bg-[#d9fdd3] dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Calls"
            title="Calls"
          >
            <Phone size={21} />
          </button>

          <button
            type="button"
            onClick={() => onSetSection('communities')}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'communities'
                ? 'bg-[#d9fdd3] dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Communities"
            title="Communities"
          >
            <Users size={22} />
          </button>

          <div className="w-7 h-px bg-[#d1d7db] dark:bg-[#2a3942] my-1" />

          <button
            type="button"
            onClick={() => onSetSection('cortex')}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'cortex'
                ? 'bg-white dark:bg-[#2a3942] shadow-xs ring-2 ring-[#00a884]/40'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Cortex AI"
            title="Cortex AI Assistant"
          >
            <CortexAiIcon size={24} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => onSetSection('settings')}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeSection === 'settings'
                ? 'bg-[#d9fdd3] dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884]'
                : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={21} />
          </button>

          <button
            type="button"
            onClick={() => {
              setDraftName(profile.displayName);
              setDraftAbout(profile.about);
              setProfileEditMode(true);
              onSetSection('settings');
            }}
            className="rounded-full overflow-hidden ring-1 ring-black/10 cursor-pointer"
            aria-label="Profile"
            title={profile.displayName}
          >
            <AvatarCircle
              initials={profile.displayName.slice(0, 2)}
              color="#00a884"
              photoURL={profile.photoURL}
              size={34}
              alt={profile.displayName}
            />
          </button>
        </div>
      </nav>

      {/* Left Sidebar Panel */}
      <aside className={`${activeChat || activeSection === 'cortex' ? 'hidden md:flex' : 'flex'} w-full md:w-[360px] lg:w-[400px] shrink-0 bg-white dark:bg-[#111b21] border-r border-[#e9edef] dark:border-[#2a3942] flex-col`}>
        {newChatOpen ? (
          <ContactDiscoveryPanel
            variant="web"
            profile={profile}
            savedContacts={savedContacts}
            blockedUsers={blockedUsers}
            onClose={() => setNewChatOpen(false)}
            onOpenDirectChat={async (contact) => {
              await onOpenDirectChat(contact);
              setNewChatOpen(false);
            }}
            onOpenPhoneVerify={() => setPhoneModalOpen(true)}
          />
        ) : activeSection === 'chats' || activeSection === 'cortex' ? (
          <>
            {/* Chats Sidebar Header */}
            <header className="h-[59px] px-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <PulseChatLogo size={26} />
                <h1 className="text-[20px] font-bold tracking-tight text-[#111b21] dark:text-[#e9edef]">
                  PulseChat
                </h1>
              </div>

              <div className="flex items-center gap-1 relative">
                <button
                  type="button"
                  onClick={() => setNewChatOpen(true)}
                  className="p-2 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] cursor-pointer"
                  aria-label="New chat"
                  title="New chat"
                >
                  <MessageSquarePlus size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="p-2 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] cursor-pointer"
                  aria-label="Menu"
                >
                  <MoreVertical size={20} />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-11 z-40 w-48 py-1.5 rounded-md bg-white dark:bg-[#233138] shadow-lg border border-[#e9edef] dark:border-[#2a3942] text-[14px] text-[#3b4a54] dark:text-[#d1d7db]">
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatOpen(true);
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      New chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetSection('cortex');
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      Open Cortex AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetSection('settings');
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      Settings
                    </button>
                    {firebaseUser ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          await onSignOut();
                        }}
                        className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229] text-red-600 dark:text-red-400"
                      >
                        Log out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onRequestSignIn();
                        }}
                        className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229] text-[#008069]"
                      >
                        Sign in with Google
                      </button>
                    )}
                  </div>
                )}
              </div>
            </header>

            {/* Search Input */}
            <div className="px-3 pb-2">
              <div className="h-[36px] bg-[#f0f2f5] dark:bg-[#202c33] rounded-lg px-3 flex items-center gap-3">
                <Search size={16} className="text-[#54656f] dark:text-[#8696a0] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSetSearch(e.target.value)}
                  placeholder="Search or start a new chat"
                  className="flex-1 bg-transparent text-[14px] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] dark:placeholder:text-[#8696a0] outline-none"
                />
              </div>
            </div>

            {/* Filter Chips matching WhatsApp Web */}
            <div className="px-3 pb-2 flex items-center gap-1.5">
              {(['all', 'unread', 'favorites', 'groups'] as ChatFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onSetFilter(f)}
                  className={`px-3 py-1 rounded-full text-[13px] capitalize transition-colors cursor-pointer ${
                    chatFilter === f
                      ? 'bg-[#e7fce3] dark:bg-[#0a332c] text-[#008069] dark:text-[#00a884] font-medium'
                      : 'bg-[#f0f2f5] dark:bg-[#202c33] text-[#54656f] dark:text-[#8696a0] hover:bg-[#e4e7ea] dark:hover:bg-[#2a3942]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {/* Chat List */}
            <div className="flex-1 overflow-y-auto wa-scrollbar">
              {/* Dedicated Cortex AI Pinned Entry */}
              <button
                type="button"
                onClick={() => onSetSection('cortex')}
                className={`w-full h-[72px] px-3.5 flex items-center gap-3 transition-colors cursor-pointer border-b border-[#f0f2f5] dark:border-[#202c33] ${
                  activeSection === 'cortex'
                    ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                    : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
                }`}
              >
                <div className="w-[49px] h-[49px] rounded-full bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-center shrink-0 border border-[#e9edef] dark:border-[#2a3942]">
                  <CortexAiIcon size={30} />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[16px] font-medium text-[#111b21] dark:text-[#e9edef]">
                      Cortex AI
                    </span>
                    <span className="text-[11.5px] font-medium text-[#00a884]">AI Assistant</span>
                  </div>
                  <div className="text-[13.5px] text-[#667781] dark:text-[#8696a0] truncate mt-0.5">
                    {cortexConversations[0]?.lastMessage || 'Ask in English or বাংলা · Search & Vision'}
                  </div>
                </div>
              </button>

              {/* Archived Toggle Row */}
              {archivedCount > 0 && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="w-full h-[50px] px-4 flex items-center justify-between hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] border-b border-[#f0f2f5] dark:border-[#202c33] cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <Archive size={19} className="text-[#00a884]" />
                    <span className="text-[15px] font-medium text-[#111b21] dark:text-[#e9edef]">
                      {showArchived ? 'Back from Archived' : 'Archived'}
                    </span>
                  </div>
                  <span className="text-[12.5px] font-medium text-[#00a884] tabular-nums">
                    {archivedCount}
                  </span>
                </button>
              )}

              {visibleChats.map((chat) => {
                const isSelected = activeSection === 'chats' && activeChatId === chat.id;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => {
                      onSelectChat(chat.id);
                      onSetSection('chats');
                    }}
                    className={`w-full h-[72px] px-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                        : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
                    }`}
                  >
                    <AvatarCircle
                      initials={chat.avatarInitials}
                      color={chat.avatarColor}
                      size={49}
                      alt={chat.contactName}
                    />
                    <div className="flex-1 min-w-0 h-full flex flex-col justify-center border-b border-[#f0f2f5] dark:border-[#202c33] text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[16px] text-[#111b21] dark:text-[#e9edef] truncate">
                          {chat.contactName}
                        </span>
                        <span
                          className={`text-[12px] shrink-0 tabular-nums ${
                            chat.unreadCount > 0
                              ? 'text-[#00a884] font-medium'
                              : 'text-[#667781] dark:text-[#8696a0]'
                          }`}
                        >
                          {chat.lastMessageTime}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <div className="flex items-center gap-1 min-w-0 text-[13.5px] text-[#667781] dark:text-[#8696a0]">
                          {chat.lastMessageSender === 'me' && (
                            <ReadReceiptTicks status={chat.lastMessageStatus ?? 'read'} className="shrink-0" />
                          )}
                          <span className="truncate">
                            <EmojiRichText text={chat.lastMessage} emojiSize={15} />
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {chat.isMuted && <VolumeX size={14} className="text-[#8696a0]" />}
                          {chat.isPinned && <Pin size={14} className="text-[#8696a0]" />}
                          {chat.unreadCount > 0 && (
                            <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#25d366] text-white text-[11.5px] font-semibold flex items-center justify-center tabular-nums">
                              {chat.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}

              {visibleChats.length === 0 && (
                <div className="py-12 px-6 text-center text-[14px] text-[#667781] dark:text-[#8696a0]">
                  No chats match your filter.
                </div>
              )}
            </div>
          </>
        ) : activeSection === 'updates' ? (
          <div className="flex-1 flex flex-col">
            <header className="h-[59px] px-4 flex items-center justify-between border-b border-[#e9edef] dark:border-[#2a3942]">
              <h2 className="text-[20px] font-bold">Status</h2>
              <button
                type="button"
                onClick={() => setNewStatusOpen(true)}
                className="p-2 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33]"
                aria-label="Add status"
              >
                <Plus size={21} />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <button
                type="button"
                onClick={() => setNewStatusOpen(true)}
                className="w-full p-2.5 rounded-lg flex items-center gap-3 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-left cursor-pointer"
              >
                <div className="relative">
                  <AvatarCircle
                    initials={profile.displayName.slice(0, 2)}
                    color="#00a884"
                    photoURL={profile.photoURL}
                    size={48}
                  />
                  <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-[#00a884] text-white flex items-center justify-center border-2 border-white dark:border-[#111b21] text-[13px] font-bold">
                    +
                  </span>
                </div>
                <div>
                  <div className="text-[15.5px] font-medium">My status</div>
                  <div className="text-[13px] text-[#667781] dark:text-[#8696a0]">
                    Click to add status update
                  </div>
                </div>
              </button>

              <div className="px-2 pt-2 text-[12.5px] font-semibold text-[#008069] dark:text-[#00a884] uppercase">
                Recent
              </div>
              {statuses.map((st) => (
                <div
                  key={st.id}
                  className="p-2.5 rounded-lg flex items-center gap-3 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
                >
                  <div
                    style={{ backgroundColor: st.backgroundColor }}
                    className="w-12 h-12 rounded-full ring-2 ring-[#25d366] ring-offset-2 dark:ring-offset-[#111b21] flex items-center justify-center text-white text-[11px] font-medium p-1 text-center shrink-0"
                  >
                    {st.avatarInitials || 'ST'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium truncate">
                      {st.authorName || profile.displayName}
                    </div>
                    <div className="text-[13px] text-[#667781] dark:text-[#8696a0] truncate">
                      {st.text} · {st.timeLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeSection === 'calls' ? (
          <div className="flex-1 flex flex-col">
            <header className="h-[59px] px-4 flex items-center justify-between border-b border-[#e9edef] dark:border-[#2a3942]">
              <h2 className="text-[20px] font-bold">Calls</h2>
            </header>
            <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
              {calls.map((call) => (
                <div
                  key={call.id}
                  className="px-4 py-3 flex items-center justify-between hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarCircle
                      initials={call.avatarInitials || call.contactName.slice(0, 2)}
                      color={call.avatarColor || '#00a884'}
                      size={44}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-[15.5px] font-medium truncate ${
                          call.direction === 'missed' ? 'text-red-600 dark:text-red-400' : ''
                        }`}
                      >
                        {call.contactName}
                      </div>
                      <div className="flex items-center gap-1 text-[13px] text-[#667781] dark:text-[#8696a0]">
                        {call.direction === 'outgoing' ? (
                          <ArrowUpRight size={14} className="text-[#25d366]" />
                        ) : (
                          <ArrowDownLeft
                            size={14}
                            className={call.direction === 'missed' ? 'text-red-500' : 'text-[#25d366]'}
                          />
                        )}
                        <span>{call.timeLabel}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartCall(call.contactName, call.type)}
                    className="p-2 rounded-full text-[#008069] dark:text-[#00a884] hover:bg-black/5 cursor-pointer"
                    aria-label={`Call ${call.contactName}`}
                  >
                    {call.type === 'video' ? <Video size={20} /> : <Phone size={19} />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : activeSection === 'communities' ? (
          <div className="flex-1 flex flex-col">
            <header className="h-[59px] px-4 flex items-center border-b border-[#e9edef] dark:border-[#2a3942]">
              <h2 className="text-[20px] font-bold">Communities</h2>
            </header>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {communities.map((comm) => (
                <div
                  key={comm.id}
                  className="p-3.5 rounded-lg border border-[#e9edef] dark:border-[#2a3942] bg-[#f8f9fa] dark:bg-[#202c33] space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#00a884]/15 text-[#008069] dark:text-[#00a884] flex items-center justify-center">
                        <Users size={20} />
                      </div>
                      <div>
                        <div className="text-[15px] font-semibold">{comm.name}</div>
                        <div className="text-[12px] text-[#667781] dark:text-[#8696a0]">
                          {comm.memberCount} members
                        </div>
                      </div>
                    </div>
                    <span className="text-[11.5px] text-[#667781]">{comm.timeLabel}</span>
                  </div>
                  <p className="text-[13px] text-[#54656f] dark:text-[#aebac1]">{comm.announcement}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Settings & Profile Sidebar */
          <div className="flex-1 flex flex-col overflow-y-auto">
            <header className="h-[59px] px-4 flex items-center gap-3 border-b border-[#e9edef] dark:border-[#2a3942] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setProfileEditMode(false);
                  onSetSection('chats');
                }}
                className="p-1 rounded-full hover:bg-black/5"
                aria-label="Back to chats"
              >
                <ArrowLeft size={20} />
              </button>
              <h2 className="text-[19px] font-semibold">
                {profileEditMode ? 'Profile' : 'Settings'}
              </h2>
            </header>

            {profileEditMode ? (
              <div className="p-5 space-y-5">
                <div className="flex justify-center">
                  <AvatarCircle
                    initials={profile.displayName.slice(0, 2)}
                    color="#00a884"
                    photoURL={profile.photoURL}
                    size={110}
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="text-[12.5px] text-[#008069] dark:text-[#00a884] font-medium">
                      Your name
                    </label>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] text-[15px] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[12.5px] text-[#008069] dark:text-[#00a884] font-medium">
                      About
                    </label>
                    <input
                      type="text"
                      value={draftAbout}
                      onChange={(e) => setDraftAbout(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] text-[15px] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateProfile({ displayName: draftName, about: draftAbout });
                      setProfileEditMode(false);
                    }}
                    className="w-full py-2.5 rounded-full bg-[#00a884] text-white text-[14px] font-medium hover:bg-[#008f6f] cursor-pointer"
                  >
                    Save Profile
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(profile.displayName);
                    setDraftAbout(profile.about);
                    setProfileEditMode(true);
                  }}
                  className="w-full p-4 flex items-center gap-3.5 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-left cursor-pointer"
                >
                  <AvatarCircle
                    initials={profile.displayName.slice(0, 2)}
                    color="#00a884"
                    photoURL={profile.photoURL}
                    size={56}
                  />
                  <div className="min-w-0">
                    <div className="text-[16px] font-medium truncate">{profile.displayName}</div>
                    <div className="text-[13.5px] text-[#667781] dark:text-[#8696a0] truncate">
                      {profile.about}
                    </div>
                  </div>
                </button>

                {/* Theme Toggle */}
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {profile.theme === 'dark' ? <Moon size={19} /> : <Sun size={19} />}
                    <span className="text-[15px]">Theme</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProfile({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
                    }
                    className="px-3.5 py-1.5 rounded-full bg-[#f0f2f5] dark:bg-[#202c33] text-[13px] font-medium cursor-pointer"
                  >
                    {profile.theme === 'dark' ? 'Dark' : 'Light'}
                  </button>
                </div>

                {/* Platform Interface Switcher */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[14px] font-medium">
                    <Smartphone size={18} className="text-[#00a884]" />
                    <span>Platform Interface</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Auto Detect', icon: Monitor },
                        { id: 'web', label: 'Web / Desktop', icon: Monitor },
                        { id: 'android', label: 'Android UI', icon: Smartphone },
                        { id: 'ios', label: 'iPhone (iOS)', icon: Smartphone },
                      ] as Array<{ id: PlatformMode; label: string; icon: typeof Monitor }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateProfile({ platformPreference: opt.id })}
                        className={`px-3 py-2 rounded-lg text-[13px] font-medium border text-left transition-colors cursor-pointer ${
                          profile.platformPreference === opt.id
                            ? 'bg-[#e7fce3] dark:bg-[#0a332c] border-[#00a884] text-[#008069] dark:text-[#00a884]'
                            : 'border-[#e9edef] dark:border-[#2a3942] hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <PrivacySettingsSection
                  variant="web"
                  profile={profile}
                  blockedUsers={blockedUsers}
                  onOpenPhoneVerify={() => setPhoneModalOpen(true)}
                  onUpdatePrivacy={onUpdateProfile}
                  onUnblock={onToggleBlockUser}
                />

                <div className="p-4 flex items-center gap-3 text-[14.5px] text-[#54656f] dark:text-[#aebac1]">
                  <Bell size={18} />
                  <span>Notifications &amp; Privacy active</span>
                </div>

                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full p-4 flex items-center gap-3 text-red-600 dark:text-red-400 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-[15px] cursor-pointer"
                  >
                    <LogOut size={18} />
                    <span>Log out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="w-full p-4 flex items-center gap-3 text-[#008069] dark:text-[#00a884] hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-[15px] font-medium cursor-pointer"
                  >
                    <LogIn size={18} />
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Right Main Conversation Workspace */}
      <main className={`${activeChat || activeSection === 'cortex' ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col`}>
        {activeSection === 'cortex' ? (
          <CortexAiWorkspace
            platform="web"
            firebaseUser={firebaseUser}
            conversations={cortexConversations}
            activeConversationId={activeCortexConvId}
            messages={activeCortexMessages}
            onSelectConversation={onSelectCortexConv}
            onCreateConversation={onCreateCortexConv}
            onRenameConversation={onRenameCortexConv}
            onDeleteConversation={onDeleteCortexConv}
            onSaveMessage={onSaveCortexMsg}
            onRequireSignIn={onRequestSignIn}
          />
        ) : activeChat ? (
          <PersonalConversation
            platform="web"
            chat={activeChat}
            allChats={chats}
            currentUserUid={profile.uid}
            messages={activeChatMessages}
            isBlocked={Boolean(
              activeChat.peerUid && blockedUsers.some((b) => b.blockedUid === activeChat.peerUid)
            )}
            onSendMessage={onSendMessage}
            onToggleReaction={onToggleReaction}
            onForwardMessage={onForwardMessage}
            onStartCall={onStartCall}
            onTogglePin={onTogglePin}
            onToggleArchive={onToggleArchive}
            onToggleMute={onToggleMute}
            onToggleBlock={onToggleBlockUser}
            onBack={() => onSelectChat(null)}
          />
        ) : (
          /* Authentic WhatsApp Web Empty State */
          <div className="flex-1 bg-[#f0f2f5] dark:bg-[#222e35] border-b-[6px] border-[#25d366] flex flex-col items-center justify-center p-8 text-center">
            <div className="max-w-md space-y-5">
              <div className="flex justify-center">
                <PulseChatLogo size={72} />
              </div>
              <h2 className="text-[32px] font-light text-[#41525d] dark:text-[#e9edef]">
                PulseChat Web
              </h2>
              <p className="text-[14px] text-[#667781] dark:text-[#8696a0] leading-relaxed">
                Send and receive messages seamlessly across your devices. Select a conversation from the list or launch Cortex AI.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onSetSection('cortex')}
                  className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full bg-[#00a884] text-white text-[14px] font-medium hover:bg-[#008f6f] transition-colors shadow-xs cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                    <CortexAiIcon size={16} />
                  </span>
                  <span>Chat with Cortex AI</span>
                </button>
              </div>
            </div>
            <div className="mt-16 flex items-center gap-1.5 text-[13px] text-[#8696a0]">
              <Lock size={13} />
              <span>End-to-end private account sync</span>
            </div>
          </div>
        )}
      </main>

      <NewStatusModal
        open={newStatusOpen}
        onClose={() => setNewStatusOpen(false)}
        onCreate={onAddStatus}
      />
      {phoneModalOpen && (
        <PhoneVerificationModal
          profile={profile}
          onClose={() => setPhoneModalOpen(false)}
          onVerified={(updated) => {
            void onUpdateProfile({
              phoneNormalized: updated.phoneNormalized,
              phoneVerified: updated.phoneVerified,
              phoneDiscoverable: updated.discoverable,
              ...(updated.username ? { username: updated.username } : {}),
            });
          }}
        />
      )}
    </div>
  );
}
