import { useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Camera,
  CircleDashed,
  LogIn,
  LogOut,
  MessageSquarePlus,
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
  X,
} from 'lucide-react';
import type { PlatformAppProps } from './types';
import type { PlatformMode } from '../../types/chat';
import { filterAndSortChats } from '../../utils/platform';
import {
  AvatarCircle,
  CortexAiIcon,
  ReadReceiptTicks,
} from '../shared/WhatsAppAssets';
import { PersonalConversation } from '../shared/PersonalConversation';
import { CortexAiWorkspace } from '../cortex/CortexAiWorkspace';
import { NewStatusModal } from '../shared/Modals';
import { ContactDiscoveryPanel } from '../contacts/ContactDiscoveryPanel';
import { PhoneVerificationModal } from '../contacts/PhoneVerificationModal';
import { PrivacySettingsSection } from '../contacts/PrivacySettingsSection';
import { EmojiRichText } from '../emoji/Note7EmojiGlyph';

export function AndroidApp(props: PlatformAppProps) {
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

  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [newStatusOpen, setNewStatusOpen] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftAbout, setDraftAbout] = useState(profile.about);

  const totalUnread = chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  const archivedCount = chats.filter((c) => c.isArchived).length;
  const visibleChats = filterAndSortChats(chats, searchQuery, chatFilter, showArchived).filter(
    (c) => (showArchived ? c.isArchived : !c.isArchived || Boolean(searchQuery.trim()))
  );

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const shellContent = () => {
    if (activeSection === 'cortex') {
      return (
        <CortexAiWorkspace
          platform="android"
          firebaseUser={firebaseUser}
          conversations={cortexConversations}
          activeConversationId={activeCortexConvId}
          messages={activeCortexMessages}
          onSelectConversation={onSelectCortexConv}
          onCreateConversation={onCreateCortexConv}
          onRenameConversation={onRenameCortexConv}
          onDeleteConversation={onDeleteCortexConv}
          onSaveMessage={onSaveCortexMsg}
          onBack={() => onSetSection('chats')}
          onRequireSignIn={onRequestSignIn}
        />
      );
    }

    if (newChatOpen) {
      return (
        <ContactDiscoveryPanel
          variant="android"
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
      );
    }

    if (activeSection === 'chats' && activeChat) {
      return (
        <PersonalConversation
          platform="android"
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
      );
    }

    if (activeSection === 'settings') {
      return (
        <div className="h-full flex flex-col bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef]">
          <header className="h-[56px] px-4 bg-[#008069] dark:bg-[#202c33] text-white flex items-center gap-4 shrink-0 shadow-xs">
            <button
              type="button"
              onClick={() => onSetSection('chats')}
              className="p-1 -ml-1 rounded-full hover:bg-white/15"
              aria-label="Back"
            >
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-[19px] font-medium">Settings</h1>
          </header>

          <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
            <div className="p-4 flex items-center gap-4">
              <AvatarCircle
                initials={profile.displayName.slice(0, 2)}
                color="#00a884"
                photoURL={profile.photoURL}
                size={60}
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full text-[17px] font-medium bg-transparent border-b border-transparent focus:border-[#00a884] outline-none"
                  aria-label="Display name"
                />
                <input
                  type="text"
                  value={draftAbout}
                  onChange={(e) => setDraftAbout(e.target.value)}
                  className="w-full text-[13.5px] text-[#667781] dark:text-[#8696a0] bg-transparent border-b border-transparent focus:border-[#00a884] outline-none"
                  aria-label="About"
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateProfile({ displayName: draftName, about: draftAbout })}
                className="px-3 py-1.5 rounded-full bg-[#00a884] text-white text-[12px] font-medium"
              >
                Save
              </button>
            </div>

            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                {profile.theme === 'dark' ? (
                  <Moon size={21} className="text-[#667781]" />
                ) : (
                  <Sun size={21} className="text-[#667781]" />
                )}
                <div>
                  <div className="text-[16px]">Theme</div>
                  <div className="text-[13px] text-[#667781] dark:text-[#8696a0]">
                    {profile.theme === 'dark' ? 'Dark' : 'Light'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
                }
                className="px-3.5 py-1.5 rounded-full bg-[#f0f2f5] dark:bg-[#202c33] text-[13px] font-medium"
              >
                Switch
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="flex items-center gap-3">
                <Smartphone size={20} className="text-[#008069] dark:text-[#00a884]" />
                <span className="text-[15.5px] font-medium">Platform Interface</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'android', label: 'Android' },
                    { id: 'ios', label: 'iPhone (iOS)' },
                    { id: 'web', label: 'Web / Desktop' },
                  ] as Array<{ id: PlatformMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateProfile({ platformPreference: opt.id })}
                    className={`py-2 px-3 rounded-lg text-[13px] font-medium border ${
                      profile.platformPreference === opt.id
                        ? 'bg-[#e7fce3] dark:bg-[#0a332c] border-[#00a884] text-[#008069] dark:text-[#00a884]'
                        : 'border-[#e9edef] dark:border-[#2a3942]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <PrivacySettingsSection
              variant="android"
              profile={profile}
              blockedUsers={blockedUsers}
              onOpenPhoneVerify={() => setPhoneModalOpen(true)}
              onUpdatePrivacy={onUpdateProfile}
              onUnblock={onToggleBlockUser}
            />

            {firebaseUser ? (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full p-4 flex items-center gap-4 text-red-600 dark:text-red-400 text-[15.5px]"
              >
                <LogOut size={20} />
                <span>Log out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="w-full p-4 flex items-center gap-4 text-[#008069] dark:text-[#00a884] text-[15.5px] font-medium"
              >
                <LogIn size={20} />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] relative">
        {/* Android Classic #008069 Top App Bar */}
        {searchOpen ? (
          <header className="h-[56px] px-3 bg-white dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#2a3942] flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                onSetSearch('');
                setSearchOpen(false);
              }}
              aria-label="Close search"
              className="p-1 text-[#54656f] dark:text-[#aebac1]"
            >
              <ArrowLeft size={21} />
            </button>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSetSearch(e.target.value)}
              placeholder="Search..."
              autoFocus
              className="flex-1 bg-transparent text-[16px] outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => onSetSearch('')} aria-label="Clear">
                <X size={18} className="text-[#54656f]" />
              </button>
            )}
          </header>
        ) : (
          <header className="bg-[#008069] dark:bg-[#202c33] text-white shrink-0 shadow-xs">
            <div className="h-[54px] px-4 flex items-center justify-between">
              <span className="text-[20px] font-medium tracking-tight">PulseChat</span>
              <div className="flex items-center gap-1 relative">
                <button
                  type="button"
                  onClick={() => setNewStatusOpen(true)}
                  className="p-2 rounded-full hover:bg-white/15"
                  aria-label="Camera status"
                >
                  <Camera size={21} />
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="p-2 rounded-full hover:bg-white/15"
                  aria-label="Search chats"
                >
                  <Search size={21} />
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="p-2 rounded-full hover:bg-white/15"
                  aria-label="More options"
                >
                  <MoreVertical size={21} />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-11 z-40 w-48 py-1.5 rounded-md bg-white dark:bg-[#233138] text-[#111b21] dark:text-[#e9edef] shadow-xl text-[14.5px]">
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatOpen(true);
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      New chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetSection('cortex');
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      Cortex AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetSection('settings');
                        setMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                    >
                      Settings
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Android Top Navigation Tabs */}
            <nav aria-label="Android tabs" className="grid grid-cols-[52px_1fr_1fr_1fr] h-[44px]">
              <button
                type="button"
                onClick={() => onSetSection('communities')}
                className={`flex items-center justify-center border-b-[3px] transition-colors ${
                  activeSection === 'communities'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/70'
                }`}
                aria-label="Communities"
              >
                <Users size={20} />
              </button>
              <button
                type="button"
                onClick={() => onSetSection('chats')}
                className={`flex items-center justify-center gap-1.5 text-[14px] font-semibold uppercase tracking-wide border-b-[3px] transition-colors ${
                  activeSection === 'chats'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/75'
                }`}
              >
                <span>Chats</span>
                {totalUnread > 0 && (
                  <span className="min-w-[19px] h-[19px] px-1 rounded-full bg-white text-[#008069] text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {totalUnread}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSetSection('updates')}
                className={`flex items-center justify-center text-[14px] font-semibold uppercase tracking-wide border-b-[3px] transition-colors ${
                  activeSection === 'updates'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/75'
                }`}
              >
                Updates
              </button>
              <button
                type="button"
                onClick={() => onSetSection('calls')}
                className={`flex items-center justify-center text-[14px] font-semibold uppercase tracking-wide border-b-[3px] transition-colors ${
                  activeSection === 'calls'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/75'
                }`}
              >
                Calls
              </button>
            </nav>
          </header>
        )}

        {/* Tab Body */}
        <main className="flex-1 overflow-y-auto wa-scrollbar">
          {activeSection === 'chats' && (
            <div>
              {/* Filter strip */}
              <div className="px-4 py-2 flex items-center gap-2 border-b border-[#f0f2f5] dark:border-[#202c33]">
                {(['all', 'unread', 'groups'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onSetFilter(f)}
                    className={`px-3 py-1 rounded-full text-[12.5px] font-medium capitalize ${
                      chatFilter === f
                        ? 'bg-[#e7fce3] dark:bg-[#0a332c] text-[#008069] dark:text-[#00a884]'
                        : 'bg-[#f0f2f5] dark:bg-[#202c33] text-[#54656f] dark:text-[#8696a0]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {archivedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="w-full px-5 py-3 flex items-center justify-between hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
                >
                  <div className="flex items-center gap-4">
                    <Archive size={18} className="text-[#008069] dark:text-[#00a884]" />
                    <span className="text-[15.5px] font-medium">
                      {showArchived ? 'Back to Chats' : 'Archived'}
                    </span>
                  </div>
                  <span className="text-[12.5px] text-[#008069] dark:text-[#00a884] font-semibold">
                    {archivedCount}
                  </span>
                </button>
              )}

              {visibleChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onSelectChat(chat.id)}
                  className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-left"
                >
                  <AvatarCircle
                    initials={chat.avatarInitials}
                    color={chat.avatarColor}
                    size={50}
                    alt={chat.contactName}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[16px] font-medium truncate">{chat.contactName}</span>
                      <span
                        className={`text-[12px] shrink-0 tabular-nums ${
                          chat.unreadCount > 0
                            ? 'text-[#00a884] font-semibold'
                            : 'text-[#667781] dark:text-[#8696a0]'
                        }`}
                      >
                        {chat.lastMessageTime}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 text-[14px] text-[#667781] dark:text-[#8696a0]">
                        {chat.lastMessageSender === 'me' && (
                          <ReadReceiptTicks status={chat.lastMessageStatus ?? 'read'} className="shrink-0" />
                        )}
                        <span className="truncate">
                          <EmojiRichText text={chat.lastMessage} emojiSize={15} />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {chat.isPinned && <Pin size={13} className="text-[#8696a0]" />}
                        {chat.unreadCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#25d366] text-white text-[11.5px] font-bold flex items-center justify-center tabular-nums">
                            {chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {activeSection === 'updates' && (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-semibold">Status</h2>
                <button
                  type="button"
                  onClick={() => setNewStatusOpen(true)}
                  className="text-[13.5px] font-medium text-[#008069] dark:text-[#00a884]"
                >
                  + Add status
                </button>
              </div>

              <button
                type="button"
                onClick={() => setNewStatusOpen(true)}
                className="w-full flex items-center gap-3.5 text-left"
              >
                <div className="relative">
                  <AvatarCircle
                    initials={profile.displayName.slice(0, 2)}
                    color="#00a884"
                    photoURL={profile.photoURL}
                    size={50}
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#00a884] text-white text-[13px] font-bold flex items-center justify-center border-2 border-white dark:border-[#111b21]">
                    +
                  </span>
                </div>
                <div>
                  <div className="text-[15.5px] font-medium">My status</div>
                  <div className="text-[13px] text-[#667781] dark:text-[#8696a0]">
                    Tap to add status update
                  </div>
                </div>
              </button>

              <div className="text-[12.5px] font-semibold text-[#667781] dark:text-[#8696a0] pt-2">
                Recent updates
              </div>
              {statuses.map((st) => (
                <div key={st.id} className="flex items-center gap-3.5">
                  <div
                    style={{ backgroundColor: st.backgroundColor }}
                    className="w-[50px] h-[50px] rounded-full ring-2 ring-[#25d366] ring-offset-2 dark:ring-offset-[#111b21] flex items-center justify-center text-white text-[11px] font-semibold shrink-0"
                  >
                    {st.avatarInitials || 'ST'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium truncate">
                      {st.authorName || profile.displayName}
                    </div>
                    <div className="text-[13px] text-[#667781] dark:text-[#8696a0] truncate">
                      {st.text} · {st.timeLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'calls' && (
            <div className="divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
              {calls.map((call) => (
                <div key={call.id} className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AvatarCircle
                      initials={call.avatarInitials || call.contactName.slice(0, 2)}
                      color={call.avatarColor || '#00a884'}
                      size={46}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-[15.5px] font-medium truncate ${
                          call.direction === 'missed' ? 'text-red-600' : ''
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
                    className="p-2 text-[#008069] dark:text-[#00a884]"
                    aria-label={`Call ${call.contactName}`}
                  >
                    {call.type === 'video' ? <Video size={21} /> : <Phone size={20} />}
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'communities' && (
            <div className="p-4 space-y-3">
              {communities.map((comm) => (
                <div
                  key={comm.id}
                  className="p-3.5 rounded-xl border border-[#e9edef] dark:border-[#2a3942] bg-[#f8f9fa] dark:bg-[#202c33]"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#00a884]/15 text-[#008069] flex items-center justify-center">
                      <Users size={22} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[15.5px] truncate">{comm.name}</div>
                      <div className="text-[12.5px] text-[#667781] dark:text-[#8696a0]">
                        {comm.memberCount} members · {comm.timeLabel}
                      </div>
                    </div>
                  </div>
                  <p className="text-[13.5px] text-[#54656f] dark:text-[#aebac1] mt-2">
                    {comm.announcement}
                  </p>
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Authentic Android Dual Floating Action Buttons (Cortex AI + Primary Action) */}
        <div className="absolute bottom-5 right-4 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => onSetSection('cortex')}
            className="w-11 h-11 rounded-xl bg-white dark:bg-[#202c33] shadow-lg border border-[#e9edef] dark:border-[#2a3942] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
            aria-label="Open Cortex AI"
            title="Cortex AI"
          >
            <CortexAiIcon size={24} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeSection === 'updates') setNewStatusOpen(true);
              else setNewChatOpen(true);
            }}
            className="w-14 h-14 rounded-2xl bg-[#00a884] text-white shadow-lg flex items-center justify-center hover:bg-[#008f6f] transition-colors cursor-pointer"
            aria-label={activeSection === 'updates' ? 'Add status' : 'New chat'}
          >
            {activeSection === 'updates' ? (
              <Plus size={25} />
            ) : (
              <MessageSquarePlus size={24} />
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-[#e5e5e5] dark:bg-[#091015] flex items-center justify-center md:p-4">
      <div className="w-full h-screen md:max-w-[412px] md:h-[852px] md:rounded-[26px] md:shadow-2xl md:border md:border-black/15 dark:md:border-white/10 overflow-hidden bg-white dark:bg-[#111b21]">
        {shellContent()}
      </div>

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
