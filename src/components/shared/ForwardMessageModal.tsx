import React, { useMemo, useState } from 'react';
import { Forward, Search, Send, X } from 'lucide-react';
import type { ChatMessage, ChatThread } from '../../types/chat';
import { AvatarCircle } from './WhatsAppAssets';

interface ForwardMessageModalProps {
  message: ChatMessage | null;
  chats: ChatThread[];
  onClose: () => void;
  onForward: (targetChatId: string, msg: ChatMessage) => Promise<void>;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  message,
  chats,
  onClose,
  onForward,
}) => {
  const [search, setSearch] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = chats.filter((c) => !c.isArchived);
    if (!q) return list;
    return list.filter((c) => c.contactName.toLowerCase().includes(q));
  }, [chats, search]);

  if (!message) return null;

  const summary =
    message.attachmentType === 'sticker'
      ? `Sticker · ${message.attachmentName || message.text || 'Sticker'}`
      : message.attachmentType === 'gif'
        ? `GIF · ${message.attachmentName || message.text || 'GIF'}`
        : message.text || message.attachmentName || 'Message';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Forward message"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] shadow-2xl border border-[#e9edef] dark:border-[#2a3942] overflow-hidden flex flex-col max-h-[82vh]">
        <header className="px-4 py-3.5 bg-[#008069] dark:bg-[#202c33] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward size={18} />
            <h3 className="text-[16px] font-semibold">Forward message to</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/15"
            aria-label="Close forward modal"
          >
            <X size={18} />
          </button>
        </header>

        <div className="px-4 py-2.5 bg-[#f7f8fa] dark:bg-[#1b272e] border-b border-[#e9edef] dark:border-[#2a3942] space-y-2">
          <div className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#202c33] border-l-4 border-[#00a884] text-[12.5px] text-[#54656f] dark:text-[#aebac1] truncate">
            {summary}
          </div>
          <div className="flex items-center gap-2 bg-white dark:bg-[#2a3942] rounded-lg px-3 py-1.5 border border-[#d1d7db] dark:border-transparent">
            <Search size={14} className="text-[#667781]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats..."
              className="flex-1 bg-transparent text-[13.5px] outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
          {filteredChats.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-[#667781]">No matching chats.</div>
          ) : (
            filteredChats.map((chat) => (
              <button
                key={chat.id}
                type="button"
                disabled={sendingId !== null}
                onClick={async () => {
                  setSendingId(chat.id);
                  try {
                    await onForward(chat.id, message);
                    onClose();
                  } finally {
                    setSendingId(null);
                  }
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33] text-left disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarCircle
                    initials={chat.avatarInitials}
                    color={chat.avatarColor}
                    photoURL={chat.photoURL}
                    size={42}
                    alt={chat.contactName}
                  />
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium truncate">{chat.contactName}</div>
                    <div className="text-[12.5px] text-[#667781] dark:text-[#8696a0] truncate">
                      {chat.isDirectChat ? 'Direct PulseChat Account' : chat.contactAbout || 'Chat'}
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-[#00a884] text-white text-[12px] font-semibold flex items-center gap-1 shrink-0">
                  <Send size={12} />
                  <span>{sendingId === chat.id ? 'Sending' : 'Forward'}</span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
