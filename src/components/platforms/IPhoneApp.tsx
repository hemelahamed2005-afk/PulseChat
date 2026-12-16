import { useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  ChevronRight,
  CircleDashed,
  LogIn,
  LogOut,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Phone,
  Pin,
  Plus,
  Search,
  Settings,
  Smartphone,
  Sun,
  Users,
  Video,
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

export function IPhoneApp(props: PlatformAppProps) {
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
          platform="ios"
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
          variant="ios"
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
          platform="ios"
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
          unreadBackCount={totalUnread}
        />
      );
    }

    return (
      <div className="h-full flex flex-col bg-white dark:bg-[#000000] text-[#111b21] dark:text-[#ffffff] relative">
        {/* iOS Top Navigation Bar */}
        <header className="px-4 pt-3 pb-2 bg-[#f6f6f6]/95 dark:bg-[#1c1c1e]/95 backdrop-blur-md border-b border-[#c6c6c8]/70 dark:border-[#2c2c2e] shrink-0">
          <div className="flex items-center justify-between h-8">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="w-7 h-7 rounded-full bg-black/[0.06] dark:bg-white/10 flex items-center justify-center text-[#111b21] dark:text-white"
              aria-label="More options"
            >
              <MoreHorizontal size={16} />
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onSetSection('cortex')}
                className="p-1 rounded-full hover:bg-black/5"
                aria-label="Open Cortex AI"
                title="Cortex AI"
              >
                <CortexAiIcon size={23} />
              </button>
              <button
                type="button"
                onClick={() => setNewStatusOpen(true)}
                className="p-1 text-[#111b21] dark:text-white"
                aria-label="Camera"
              >
                <Camera size={21} />
              </button>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="w-7 h-7 rounded-full bg-[#25d366] text-white flex items-center justify-center"
                aria-label="New chat"
              >
                <Plus size={18} />
              </button>
            </div>
          </div>

          <h1 className="text-[31px] font-bold tracking-tight mt-1">
            {activeSection === 'updates'
              ? 'Updates'
              : activeSection === 'calls'
              ? 'Calls'
              : activeSection === 'communities'
              ? 'Communities'
              : activeSection === 'settings'
              ? 'Settings'
              : 'Chats'}
          </h1>

          {/* iOS Rounded Search Bar */}
          {activeSection !== 'settings' && (
            <div className="mt-2 h-[34px] rounded-[10px] bg-[#e9e9eb] dark:bg-[#1c1c1e] px-2.5 flex items-center gap-2">
              <Search size={15} className="text-[#8e8e93] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSetSearch(e.target.value)}
                placeholder="Ask Cortex AI or Search"
                className="flex-1 bg-transparent text-[15px] placeholder:text-[#8e8e93] outline-none"
              />
            </div>
          )}
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto wa-scrollbar pb-16">
          {activeSection === 'chats' && (
            <div>
              {/* iOS Filter Pills & Broadcast/New Group row */}
              <div className="px-4 py-2 flex items-center justify-between text-[14px] text-[#007aff] border-b border-[#e5e5ea] dark:border-[#2c2c2e]">
                <button type="button" onClick={() => onSetFilter(chatFilter === 'unread' ? 'all' : 'unread')}>
                  {chatFilter === 'unread' ? 'All Chats' : 'Unread'}
                </button>
                <button type="button" onClick={() => setNewChatOpen(true)}>
                  New Chat
                </button>
              </div>

              {archivedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between border-b border-[#e5e5ea] dark:border-[#2c2c2e] text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-7 flex justify-center">
                      <Archive size={18} className="text-[#8e8e93]" />
                    </div>
                    <span className="text-[15.5px] font-semibold">
                      {showArchived ? 'Back to Chats' : 'Archived'}
                    </span>
                  </div>
                  <span className="text-[14px] text-[#8e8e93] tabular-nums">{archivedCount}</span>
                </button>
              )}

              {/* Cortex AI Row inside iOS Chat List */}
              <button
                type="button"
                onClick={() => onSetSection('cortex')}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-[#f5f5f7] dark:hover:bg-[#1c1c1e]"
              >
                <div className="w-[52px] h-[52px] rounded-full bg-[#f2f2f7] dark:bg-[#1c1c1e] flex items-center justify-center shrink-0">
                  <CortexAiIcon size={30} />
                </div>
                <div className="flex-1 min-w-0 py-1 border-b border-[#e5e5ea] dark:border-[#2c2c2e]">
                  <div className="flex items-center justify-between">
                    <span className="text-[16px] font-semibold">Cortex AI</span>
                    <span className="text-[13px] text-[#1dab61] font-medium">Assistant</span>
                  </div>
                  <div className="text-[14px] text-[#8e8e93] truncate mt-0.5">
                    {cortexConversations[0]?.lastMessage || 'Bengali & English AI · Web Search'}
                  </div>
                </div>
              </button>

              {visibleChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onSelectChat(chat.id)}
                  className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-[#f5f5f7] dark:hover:bg-[#1c1c1e]"
                >
                  <AvatarCircle
                    initials={chat.avatarInitials}
                    color={chat.avatarColor}
                    size={52}
                    alt={chat.contactName}
                  />
                  <div className="flex-1 min-w-0 py-1 border-b border-[#e5e5ea] dark:border-[#2c2c2e]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[16px] font-semibold truncate">{chat.contactName}</span>
                      <span
                        className={`text-[13px] shrink-0 tabular-nums ${
                          chat.unreadCount > 0 ? 'text-[#007aff]' : 'text-[#8e8e93]'
                        }`}
                      >
                        {chat.lastMessageTime}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 text-[14px] text-[#8e8e93]">
                        {chat.lastMessageSender === 'me' && (
                          <ReadReceiptTicks status={chat.lastMessageStatus ?? 'read'} className="shrink-0" />
                        )}
                        <span className="truncate">
                          <EmojiRichText text={chat.lastMessage} emojiSize={15} />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {chat.isPinned && <Pin size={13} className="text-[#8e8e93]" />}
                        {chat.unreadCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#1dab61] text-white text-[12px] font-semibold flex items-center justify-center tabular-nums">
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
                <h2 className="text-[18px] font-bold">Status</h2>
                <button
                  type="button"
                  onClick={() => setNewStatusOpen(true)}
                  className="text-[14px] font-medium text-[#007aff]"
                >
                  Add Status
                </button>
              </div>
              {statuses.map((st) => (
                <div key={st.id} className="flex items-center gap-3">
                  <div
                    style={{ backgroundColor: st.backgroundColor }}
                    className="w-[52px] h-[52px] rounded-full ring-2 ring-[#25d366] ring-offset-2 flex items-center justify-center text-white text-[11px] font-semibold shrink-0"
                  >
                    {st.avatarInitials || 'ST'}
                  </div>
                  <div className="flex-1 min-w-0 pb-2 border-b border-[#e5e5ea] dark:border-[#2c2c2e]">
                    <div className="text-[15.5px] font-semibold truncate">
                      {st.authorName || profile.displayName}
                    </div>
                    <div className="text-[13.5px] text-[#8e8e93] truncate">
                      {st.text} · {st.timeLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'calls' && (
            <div className="divide-y divide-[#e5e5ea] dark:divide-[#2c2c2e]">
              {calls.map((call) => (
                <div key={call.id} className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarCircle
                      initials={call.avatarInitials || call.contactName.slice(0, 2)}
                      color={call.avatarColor || '#00a884'}
                      size={42}
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-[15.5px] font-semibold truncate ${
                          call.direction === 'missed' ? 'text-red-500' : ''
                        }`}
                      >
                        {call.contactName}
                      </div>
                      <div className="flex items-center gap-1 text-[13px] text-[#8e8e93]">
                        {call.direction === 'outgoing' ? (
                          <ArrowUpRight size={13} />
                        ) : (
                          <ArrowDownLeft size={13} />
                        )}
                        <span>{call.timeLabel}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartCall(call.contactName, call.type)}
                    className="p-2 text-[#007aff]"
                    aria-label={`Call ${call.contactName}`}
                  >
                    {call.type === 'video' ? <Video size={20} /> : <Phone size={19} />}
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
                  className="p-3.5 rounded-xl bg-[#f2f2f7] dark:bg-[#1c1c1e] space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[16px]">{comm.name}</span>
                    <span className="text-[12px] text-[#8e8e93]">{comm.timeLabel}</span>
                  </div>
                  <div className="text-[13px] text-[#8e8e93]">{comm.memberCount} members</div>
                  <p className="text-[14px]">{comm.announcement}</p>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="min-h-full bg-[#f2f2f7] dark:bg-[#000000] p-4 space-y-5">
              {/* Grouped Profile Card */}
              <div className="bg-white dark:bg-[#1c1c1e] rounded-xl p-3.5 flex items-center gap-3">
                <AvatarCircle
                  initials={profile.displayName.slice(0, 2)}
                  color="#00a884"
                  photoURL={profile.photoURL}
                  size={56}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full text-[17px] font-semibold bg-transparent outline-none"
                    aria-label="Name"
                  />
                  <input
                    type="text"
                    value={draftAbout}
                    onChange={(e) => setDraftAbout(e.target.value)}
                    className="w-full text-[13.5px] text-[#8e8e93] bg-transparent outline-none"
                    aria-label="About"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ displayName: draftName, about: draftAbout })}
                  className="text-[14px] font-semibold text-[#007aff]"
                >
                  Save
                </button>
              </div>

              {/* Grouped Appearance */}
              <div className="bg-white dark:bg-[#1c1c1e] rounded-xl divide-y divide-[#e5e5ea] dark:divide-[#2c2c2e] overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfile({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
                  }
                  className="w-full px-4 py-3 flex items-center justify-between text-[15.5px]"
                >
                  <span className="flex items-center gap-3">
                    {profile.theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
                    <span>Appearance</span>
                  </span>
                  <span className="flex items-center gap-1 text-[#8e8e93] text-[14px]">
                    {profile.theme === 'dark' ? 'Dark' : 'Light'}
                    <ChevronRight size={16} />
                  </span>
                </button>

                <div className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[14.5px] font-medium">
                    <Smartphone size={17} className="text-[#007aff]" />
                    <span>Platform Interface</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: 'ios', label: 'iPhone (iOS)' },
                        { id: 'android', label: 'Android' },
                        { id: 'web', label: 'Web / Desktop' },
                      ] as Array<{ id: PlatformMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateProfile({ platformPreference: opt.id })}
                        className={`py-2 px-3 rounded-lg text-[13px] font-medium border ${
                          profile.platformPreference === opt.id
                            ? 'bg-[#007aff]/10 border-[#007aff] text-[#007aff]'
                            : 'border-[#e5e5ea] dark:border-[#2c2c2e]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <PrivacySettingsSection
                variant="ios"
                profile={profile}
                blockedUsers={blockedUsers}
                onOpenPhoneVerify={() => setPhoneModalOpen(true)}
                onUpdatePrivacy={onUpdateProfile}
                onUnblock={onToggleBlockUser}
              />

              {/* Account Action */}
              <div className="bg-white dark:bg-[#1c1c1e] rounded-xl overflow-hidden">
                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full px-4 py-3 flex items-center gap-3 text-red-500 text-[15.5px]"
                  >
                    <LogOut size={18} />
                    <span>Log out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="w-full px-4 py-3 flex items-center gap-3 text-[#007aff] text-[15.5px] font-medium"
                  >
                    <LogIn size={18} />
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Authentic iPhone 5-Tab Bottom Navigation Bar */}
        <nav
          aria-label="iPhone tab bar"
          className="absolute bottom-0 inset-x-0 h-[56px] bg-[#f7f7f7]/95 dark:bg-[#1c1c1e]/95 backdrop-blur-md border-t border-[#c6c6c8]/80 dark:border-[#2c2c2e] grid grid-cols-5 items-center z-20"
        >
          {(
            [
              { id: 'updates', label: 'Updates', icon: CircleDashed },
              { id: 'calls', label: 'Calls', icon: Phone },
              { id: 'communities', label: 'Communities', icon: Users },
              { id: 'chats', label: 'Chats', icon: MessageCircle, badge: totalUnread },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSetSection(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
                  active ? 'text-[#111b21] dark:text-white' : 'text-[#8e8e93]'
                }`}
              >
                <div className="relative">
                  <Icon size={22} strokeWidth={active ? 2.2 : 1.7} />
                  {'badge' in tab && tab.badge > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#1dab61] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-[#e5e5e5] dark:bg-[#000000] flex items-center justify-center md:p-4">
      <div className="w-full h-screen md:max-w-[393px] md:h-[852px] md:rounded-[38px] md:shadow-2xl md:border md:border-black/15 dark:md:border-white/15 overflow-hidden bg-white dark:bg-[#000000]">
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
