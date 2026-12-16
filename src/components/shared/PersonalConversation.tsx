import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BellOff,
  Camera,
  ChevronLeft,
  CornerUpLeft,
  FileText,
  Forward,
  Image as ImageIcon,
  Lock,
  Mic,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  Plus,
  Search,
  Send,
  Smile,
  Square,
  Star,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatThread,
  ResolvedPlatform,
  SendChatMessageOptions,
} from '../../types/chat';
import type { StickerPack } from '../../data/stickerPacks';
import { uploadChatMedia } from '../../services/contactsApi';
import { useMediaLibrary } from '../../services/mediaLibraryContext';
import { formatMessageDateDivider } from '../../utils/messaging';
import { sanitizeMediaUrl } from '../../utils/platform';
import { EmojiMediaPicker } from '../emoji/EmojiMediaPicker';
import { EmojiRichText, Note7EmojiGlyph } from '../emoji/Note7EmojiGlyph';
import { StickerGraphic } from '../emoji/StickerGraphic';
import { StickerStoreModal } from '../emoji/StickerStoreModal';
import { StickerCreatorModal } from '../emoji/StickerCreatorModal';
import { ForwardMessageModal } from './ForwardMessageModal';
import {
  AvatarCircle,
  BubbleTailLeft,
  BubbleTailRight,
  ReadReceiptTicks,
  WHATSAPP_DOODLE_SVG,
} from './WhatsAppAssets';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface PersonalConversationProps {
  platform: ResolvedPlatform;
  chat: ChatThread;
  allChats?: ChatThread[];
  currentUserUid?: string;
  messages: ChatMessage[];
  isBlocked?: boolean;
  onSendMessage: (
    chatId: string,
    text: string,
    options?: SendChatMessageOptions
  ) => Promise<void>;
  onToggleReaction?: (chat: ChatThread, message: ChatMessage, emoji: string) => Promise<void>;
  onForwardMessage?: (targetChatId: string, sourceMessage: ChatMessage) => Promise<void>;
  onStartCall: (contactName: string, type: 'voice' | 'video') => Promise<void>;
  onTogglePin: (chat: ChatThread) => Promise<void>;
  onToggleArchive: (chat: ChatThread) => Promise<void>;
  onToggleMute: (chat: ChatThread) => Promise<void>;
  onToggleBlock?: (peerUid: string, peerName: string) => Promise<void>;
  onBack?: () => void;
  unreadBackCount?: number;
}

function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function PersonalConversation({
  platform,
  chat,
  allChats = [],
  currentUserUid = 'preview_user',
  messages,
  isBlocked = false,
  onSendMessage,
  onToggleReaction,
  onForwardMessage,
  onStartCall,
  onTogglePin,
  onToggleArchive,
  onToggleMute,
  onToggleBlock,
  onBack,
  unreadBackCount = 0,
}: PersonalConversationProps) {
  const { stickerById } = useMediaLibrary();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorTargetPack, setCreatorTargetPack] = useState<StickerPack | null>(null);
  const [forwardTargetMsg, setForwardTargetMsg] = useState<ChatMessage | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [callBanner, setCallBanner] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachKindRef = useRef<'image' | 'video' | 'document'>('document');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [chat.id, messages.length]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isBlocked) return;
    const clean = text.trim();
    if (!clean) return;
    setText('');
    setEmojiOpen(false);
    const replySnapshot = replyTo || undefined;
    setReplyTo(null);
    await onSendMessage(chat.id, clean, { replyToText: replySnapshot });
  };

  const handleCall = async (type: 'voice' | 'video') => {
    setCallBanner(`${type === 'video' ? 'Video' : 'Voice'} calling ${chat.contactName}...`);
    await onStartCall(chat.contactName, type);
    setTimeout(() => setCallBanner(null), 2600);
  };

  const handleAttachment = async (files: FileList | null) => {
    if (!files || !files[0] || isBlocked) return;
    const f = files[0];
    setAttachMenuOpen(false);
    setMediaError(null);
    setUploading(true);
    try {
      const base64 = await readFileAsBase64(f);
      let attachmentUrl: string | undefined;
      let attachmentType: 'image' | 'video' | 'audio' | 'document' =
        f.type.startsWith('video/')
          ? 'video'
          : f.type.startsWith('image/')
            ? 'image'
            : f.type.startsWith('audio/')
              ? 'audio'
              : attachKindRef.current === 'image'
                ? 'image'
                : 'document';

      try {
        const uploaded = await uploadChatMedia({
          mimeType: f.type || 'application/octet-stream',
          dataBase64: base64,
          originalName: f.name,
        });
        attachmentUrl = uploaded.url;
        attachmentType = uploaded.attachmentType;
      } catch {
        // Preview mode or offline fallback keeps attachment name clean
      }

      await onSendMessage(chat.id, text.trim() || `Shared ${f.name}`, {
        attachmentName: f.name,
        attachmentUrl,
        attachmentType,
      });
      setText('');
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to send attachment.');
    } finally {
      setUploading(false);
    }
  };

  const handleVoiceRecordToggle = async () => {
    if (isBlocked) return;
    setMediaError(null);

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size === 0) return;
        setUploading(true);
        try {
          const base64 = await readFileAsBase64(blob);
          let attachmentUrl: string | undefined;
          try {
            const uploaded = await uploadChatMedia({
              mimeType,
              dataBase64: base64,
              originalName: 'voice-message.webm',
            });
            attachmentUrl = uploaded.url;
          } catch {
            // preview fallback
          }
          await onSendMessage(chat.id, 'Voice message', {
            attachmentName: 'Voice message',
            attachmentUrl,
            attachmentType: 'audio',
          });
        } finally {
          setUploading(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMediaError('Microphone permission denied or unavailable.');
    }
  };

  const visibleMessages = searchTerm.trim()
    ? messages.filter((m) => m.text.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    : messages;

  const headerClass =
    platform === 'android'
      ? 'bg-[#008069] dark:bg-[#202c33] text-white'
      : platform === 'ios'
      ? 'bg-[#f6f6f6]/95 dark:bg-[#1c1c1e]/95 backdrop-blur-md text-[#111b21] dark:text-[#e9edef] border-b border-[#c6c6c8] dark:border-[#2a3942]'
      : 'bg-[#f0f2f5] dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] border-b border-[#e9edef] dark:border-[#2a3942]';

  return (
    <div className="flex h-full w-full relative overflow-hidden bg-[#efeae2] dark:bg-[#0b141a]">
      <div
        className="absolute inset-0 pointer-events-none opacity-95 dark:opacity-20"
        style={{ backgroundImage: WHATSAPP_DOODLE_SVG }}
      />

      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Header */}
        <header className={`h-[59px] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 ${headerClass}`}>
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center p-1 -ml-1 rounded-full hover:bg-black/10 cursor-pointer"
                aria-label="Back to chats"
              >
                {platform === 'ios' ? (
                  <span className="inline-flex items-center text-[#007aff] text-[16px]">
                    <ChevronLeft size={25} className="-mr-1" />
                    {unreadBackCount > 0 && (
                      <span className="text-[15px] font-medium">{unreadBackCount}</span>
                    )}
                  </span>
                ) : (
                  <ArrowLeft size={21} />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              aria-label={`Open ${chat.contactName} contact info`}
            >
              {chat.photoURL ? (
                <img
                  src={chat.photoURL}
                  alt={chat.contactName}
                  className={`${platform === 'ios' ? 'w-9 h-9' : 'w-10 h-10'} rounded-full object-cover shrink-0`}
                />
              ) : (
                <AvatarCircle
                  initials={chat.avatarInitials}
                  color={chat.avatarColor}
                  size={platform === 'ios' ? 36 : 40}
                  alt={chat.contactName}
                />
              )}
              <div className="min-w-0">
                <div className="font-medium text-[15.5px] leading-tight truncate">
                  {chat.contactName}
                </div>
                <div
                  className={`text-[12px] leading-tight truncate ${
                    platform === 'android'
                      ? 'text-white/85'
                      : 'text-[#667781] dark:text-[#8696a0]'
                  }`}
                >
                  {isBlocked
                    ? 'Blocked'
                    : chat.isDirectChat
                      ? 'PulseChat account · Real-time 1-to-1'
                      : chat.onlineStatus || 'Sample thread · private to your account'}
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            <button
              type="button"
              onClick={() => handleCall('video')}
              className={`p-2 rounded-full cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : platform === 'ios'
                  ? 'text-[#007aff] hover:bg-black/5'
                  : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label={`Video call ${chat.contactName}`}
            >
              <Video size={20} />
            </button>

            <button
              type="button"
              onClick={() => handleCall('voice')}
              className={`p-2 rounded-full cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : platform === 'ios'
                  ? 'text-[#007aff] hover:bg-black/5'
                  : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label={`Voice call ${chat.contactName}`}
            >
              <Phone size={19} />
            </button>

            {platform === 'web' && (
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                className="p-2 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Search messages in chat"
              >
                <Search size={19} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`p-2 rounded-full cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label="Chat options menu"
            >
              <MoreVertical size={20} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 z-40 w-48 py-1.5 rounded-md bg-white dark:bg-[#233138] shadow-lg border border-[#e9edef] dark:border-[#2a3942] text-[14px] text-[#3b4a54] dark:text-[#d1d7db]">
                <button
                  type="button"
                  onClick={() => {
                    setInfoOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                >
                  Contact info
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((v) => !v);
                    setMenuOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                >
                  Search messages
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onTogglePin(chat);
                    setMenuOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                >
                  {chat.isPinned ? 'Unpin chat' : 'Pin chat'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onToggleMute(chat);
                    setMenuOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                >
                  {chat.isMuted ? 'Unmute notifications' : 'Mute notifications'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onToggleArchive(chat);
                    setMenuOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                >
                  {chat.isArchived ? 'Unarchive chat' : 'Archive chat'}
                </button>
                {chat.isDirectChat && chat.peerUid && onToggleBlock && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleBlock(chat.peerUid!, chat.contactName);
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-red-600 dark:text-red-400 hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
                  >
                    {isBlocked ? 'Unblock contact' : 'Block contact'}
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Search in Chat Subbar */}
        {searchOpen && (
          <div className="px-4 py-2 bg-white dark:bg-[#111b21] border-b border-[#e9edef] dark:border-[#2a3942] flex items-center gap-2">
            <Search size={16} className="text-[#667781]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search messages..."
              autoFocus
              className="flex-1 text-[13.5px] bg-transparent text-[#111b21] dark:text-[#e9edef] outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSearchOpen(false);
              }}
              aria-label="Close message search"
            >
              <X size={16} className="text-[#667781]" />
            </button>
          </div>
        )}

        {/* Active Call / Media Error Banners */}
        {callBanner && (
          <div className="px-4 py-2 bg-[#008069] text-white text-[13px] flex items-center justify-between">
            <span>{callBanner}</span>
            <button type="button" onClick={() => setCallBanner(null)} aria-label="End call notice">
              <X size={15} />
            </button>
          </div>
        )}

        {mediaError && (
          <div className="px-4 py-2 bg-red-600 text-white text-[12.5px] flex items-center justify-between">
            <span>{mediaError}</span>
            <button type="button" onClick={() => setMediaError(null)} aria-label="Dismiss alert">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto wa-scrollbar px-3 sm:px-8 md:px-14 py-4 space-y-2">
          {visibleMessages.length === 0 && (
            <div className="flex justify-center mb-2">
              <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] text-[12px] text-[#54656f] dark:text-[#8696a0] uppercase tracking-wide">
                Today
              </span>
            </div>
          )}

          <div className="flex justify-center mb-3">
            <div className="max-w-md px-3.5 py-2 rounded-lg bg-[#ffeecd] dark:bg-[#182229] text-[12px] text-[#54656f] dark:text-[#ffd279] text-center shadow-[0_1px_0.5px_rgba(11,20,26,0.1)] flex items-center gap-1.5">
              <Lock size={12} className="shrink-0" />
              <span>
                {chat.isDirectChat
                  ? 'Real-time PulseChat 1-to-1 conversation protected by account rules.'
                  : 'Sample thread stored privately in your account.'}
              </span>
            </div>
          </div>

          {visibleMessages.map((msg, idx) => {
            const isMe = msg.sender === 'me';
            const dateLabel = formatMessageDateDivider(msg.createdAtMs);
            const prevDateLabel =
              idx > 0 ? formatMessageDateDivider(visibleMessages[idx - 1].createdAtMs) : null;
            const showDateDivider = idx === 0 || dateLabel !== prevDateLabel;
            const prevSame =
              !showDateDivider && idx > 0 && visibleMessages[idx - 1].sender === msg.sender;
            const isSticker = msg.attachmentType === 'sticker';
            const isGif = msg.attachmentType === 'gif';
            const resolvedSticker = msg.stickerId ? stickerById.get(msg.stickerId) : undefined;
            const reactionEntries = msg.reactions ? Object.entries(msg.reactions) : [];
            const reactionCounts = new Map<string, { count: number; mine: boolean }>();
            for (const [reactorUid, emoji] of reactionEntries) {
              const cur = reactionCounts.get(emoji) ?? { count: 0, mine: false };
              cur.count += 1;
              if (reactorUid === currentUserUid) cur.mine = true;
              reactionCounts.set(emoji, cur);
            }
            const replySnippet =
              isSticker
                ? `Sticker · ${msg.attachmentName || msg.text || 'Sticker'}`
                : isGif
                  ? `GIF · ${msg.attachmentName || msg.text || 'GIF'}`
                  : msg.text || msg.attachmentName || 'Attachment';

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex justify-center my-2">
                    <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] text-[12px] text-[#54656f] dark:text-[#8696a0] uppercase tracking-wide">
                      {dateLabel}
                    </span>
                  </div>
                )}
                <div
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} ${
                    prevSame ? 'mt-0.5' : 'mt-2'
                  }`}
                >
                <div
                  onClick={() =>
                    setActiveActionMsgId((cur) => (cur === msg.id ? null : msg.id))
                  }
                  onDoubleClick={() => setReplyTo(replySnippet)}
                  className={`group relative max-w-[84%] sm:max-w-[68%] ${
                    isSticker && !msg.replyToText && !msg.text
                      ? 'bg-transparent px-1 py-1'
                      : `rounded-lg px-2.5 pt-1.5 pb-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                          isMe
                            ? 'bg-[#d9fdd3] dark:bg-[#005c4b] rounded-tr-none'
                            : 'bg-white dark:bg-[#202c33] rounded-tl-none'
                        }`
                  }`}
                >
                  {!(isSticker && !msg.replyToText && !msg.text) &&
                    !prevSame &&
                    (isMe ? <BubbleTailRight /> : <BubbleTailLeft />)}

                  {/* Quick Hover / Tap Actions Toolbar */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute -top-8 ${
                      isMe ? 'right-0' : 'left-0'
                    } z-20 items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white dark:bg-[#233138] shadow-md border border-[#e9edef] dark:border-[#2a3942] ${
                      activeActionMsgId === msg.id ? 'flex' : 'hidden group-hover:flex'
                    }`}
                  >
                    {QUICK_REACTIONS.map((rx) => (
                      <button
                        key={rx}
                        type="button"
                        onClick={() => {
                          setActiveActionMsgId(null);
                          void onToggleReaction?.(chat, msg, rx);
                        }}
                        className="w-6 h-6 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-transform hover:scale-125"
                        aria-label={`React ${rx}`}
                      >
                        <Note7EmojiGlyph emoji={rx} size={16} />
                      </button>
                    ))}
                    <div className="w-px h-4 bg-[#e9edef] dark:bg-[#3b4a54] mx-0.5" />
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(replySnippet);
                        setActiveActionMsgId(null);
                      }}
                      title="Reply"
                      aria-label="Reply to message"
                      className="p-1 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
                    >
                      <CornerUpLeft size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForwardTargetMsg(msg);
                        setActiveActionMsgId(null);
                      }}
                      title="Forward"
                      aria-label="Forward message"
                      className="p-1 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5"
                    >
                      <Forward size={13} />
                    </button>
                  </div>

                  {msg.forwarded && (
                    <div className="flex items-center gap-1 text-[11px] italic text-[#667781] dark:text-[#8696a0] mb-0.5">
                      <Forward size={11} />
                      <span>Forwarded</span>
                    </div>
                  )}

                  {chat.isGroup && !isMe && msg.senderName && (
                    <div className="text-[12.5px] font-semibold text-[#008069] dark:text-[#53bdeb] mb-0.5">
                      {msg.senderName}
                    </div>
                  )}

                  {msg.replyToText && (
                    <div className="mb-1.5 px-2.5 py-1.5 rounded bg-black/[0.05] dark:bg-black/20 border-l-4 border-[#00a884] text-[12.5px] text-[#54656f] dark:text-[#aebac1] line-clamp-2">
                      {msg.replyToText}
                    </div>
                  )}

                  {(() => {
                    const safeAttachmentUrl = sanitizeMediaUrl(msg.attachmentUrl);
                    return isSticker ? (
                      <div className="flex flex-col items-center py-0.5">
                        <StickerGraphic
                          sticker={resolvedSticker}
                          imageUrl={safeAttachmentUrl ?? undefined}
                          fallbackEmoji={msg.text || '😂'}
                          fallbackLabel={msg.attachmentName}
                          size={118}
                        />
                      </div>
                    ) : isGif && safeAttachmentUrl ? (
                      <div className="mb-1.5 relative overflow-hidden rounded-md max-w-[260px] bg-black/90">
                        <img
                          src={safeAttachmentUrl}
                          alt={msg.attachmentName || 'Animated GIF'}
                          loading="lazy"
                          className="w-full max-h-[220px] object-contain rounded-md"
                        />
                        <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-black/60 text-white px-1.5 py-0.5 rounded">
                          GIF
                        </span>
                      </div>
                    ) : safeAttachmentUrl && msg.attachmentType === 'image' ? (
                      <div className="mb-1.5 overflow-hidden rounded-md max-w-[260px]">
                        <img
                          src={safeAttachmentUrl}
                          alt={msg.attachmentName || 'Image attachment'}
                          className="w-full max-h-[240px] object-cover rounded-md"
                        />
                      </div>
                    ) : safeAttachmentUrl && msg.attachmentType === 'video' ? (
                      <div className="mb-1.5 overflow-hidden rounded-md max-w-[270px]">
                        <video
                          src={safeAttachmentUrl}
                          controls
                          className="w-full max-h-[240px] rounded-md bg-black"
                        />
                      </div>
                    ) : safeAttachmentUrl && msg.attachmentType === 'audio' ? (
                      <div className="mb-1.5 max-w-[250px]">
                        <audio src={safeAttachmentUrl} controls className="w-full h-9" />
                      </div>
                    ) : msg.attachmentName ? (
                      <div className="mb-1.5 px-2.5 py-2 rounded bg-black/[0.05] dark:bg-black/20 flex items-center gap-2 text-[13px] text-[#111b21] dark:text-[#e9edef]">
                        {msg.attachmentType === 'image' ? (
                          <ImageIcon size={16} className="text-[#00a884] shrink-0" />
                        ) : msg.attachmentType === 'video' ? (
                          <Video size={16} className="text-[#00a884] shrink-0" />
                        ) : msg.attachmentType === 'audio' ? (
                          <Mic size={16} className="text-[#00a884] shrink-0" />
                        ) : (
                          <FileText size={16} className="text-[#00a884] shrink-0" />
                        )}
                        {safeAttachmentUrl ? (
                          <a
                            href={safeAttachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="truncate max-w-[200px] underline text-[#008069] dark:text-[#53bdeb]"
                          >
                            {msg.attachmentName}
                          </a>
                        ) : (
                          <span className="truncate max-w-[200px]">{msg.attachmentName}</span>
                        )}
                      </div>
                    ) : null;
                  })()}

                  <div className="text-[14.2px] leading-[19px] text-[#111b21] dark:text-[#e9edef] whitespace-pre-wrap break-words">
                    {(!isSticker || msg.text) && <EmojiRichText text={msg.text} emojiSize={21} />}
                    <span
                      className={`inline-flex items-center gap-1 float-right ml-2.5 mt-1 text-[11px] tabular-nums select-none ${
                        isSticker && !msg.replyToText && !msg.text
                          ? 'px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-[#202c33]/85 text-[#54656f] dark:text-[#aebac1] shadow-2xs'
                          : 'text-[#667781] dark:text-[#8696a0]'
                      }`}
                    >
                      {msg.starred && <Star size={10} fill="currentColor" />}
                      <span>{msg.timestampLabel}</span>
                      {isMe && <ReadReceiptTicks status={msg.status} />}
                    </span>
                  </div>
                </div>

                {/* Aggregated Reactions Pills */}
                {reactionCounts.size > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mt-0.5 px-1">
                    {Array.from(reactionCounts.entries()).map(([emoji, meta]) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void onToggleReaction?.(chat, msg, emoji)}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] border shadow-2xs cursor-pointer ${
                          meta.mine
                            ? 'bg-[#d9fdd3] dark:bg-[#005c4b] border-[#00a884] text-[#111b21] dark:text-white'
                            : 'bg-white dark:bg-[#202c33] border-[#e9edef] dark:border-[#2a3942] text-[#54656f] dark:text-[#aebac1]'
                        }`}
                      >
                        <Note7EmojiGlyph emoji={emoji} size={13} />
                        {meta.count > 1 && <span className="font-semibold">{meta.count}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              </React.Fragment>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Blocked Banner */}
        {isBlocked && (
          <div className="px-4 py-3 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#2a3942] text-center text-[13px] text-[#54656f] dark:text-[#8696a0]">
            You blocked this contact.{' '}
            {chat.peerUid && onToggleBlock && (
              <button
                type="button"
                onClick={() => void onToggleBlock(chat.peerUid!, chat.contactName)}
                className="text-[#008069] dark:text-[#00a884] font-medium underline ml-1"
              >
                Tap to unblock
              </button>
            )}
          </div>
        )}

        {/* Reply Preview */}
        {replyTo && (
          <div className="px-4 py-2 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#2a3942] flex items-center justify-between gap-3">
            <div className="flex-1 px-3 py-1.5 rounded bg-white dark:bg-[#111b21] border-l-4 border-[#00a884] text-[13px] text-[#54656f] dark:text-[#aebac1] truncate">
              {replyTo}
            </div>
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
              <X size={18} className="text-[#54656f]" />
            </button>
          </div>
        )}

        {/* Samsung Galaxy Note7 (2016) TouchWiz Emoji / GIF / Sticker Picker */}
        {emojiOpen && !isBlocked && (
          <EmojiMediaPicker
            compact={platform !== 'web'}
            onSelectEmoji={(em) => setText((prev) => `${prev}${em}`)}
            onSelectSticker={async (stk, caption) => {
              setEmojiOpen(false);
              const replySnapshot = replyTo || undefined;
              setReplyTo(null);
              await onSendMessage(chat.id, caption || '', {
                replyToText: replySnapshot,
                attachmentType: 'sticker',
                attachmentName: stk.caption,
                attachmentUrl: stk.imageUrl,
                stickerId: stk.id,
                stickerPackId: stk.packId,
              });
            }}
            onSelectGif={async (gif, caption) => {
              setEmojiOpen(false);
              const replySnapshot = replyTo || undefined;
              setReplyTo(null);
              await onSendMessage(chat.id, caption || '', {
                replyToText: replySnapshot,
                attachmentType: 'gif',
                attachmentName: gif.title,
                attachmentUrl: gif.url,
              });
            }}
            onOpenStickerStore={() => setStoreOpen(true)}
            onOpenStickerCreator={(pack) => {
              setCreatorTargetPack(pack || null);
              setCreatorOpen(true);
            }}
            onClose={() => setEmojiOpen(false)}
          />
        )}

        {/* Attachment Menu Popover */}
        {attachMenuOpen && !isBlocked && (
          <div className="absolute bottom-16 left-4 z-30 w-52 py-2 rounded-xl bg-white dark:bg-[#233138] shadow-xl border border-[#e9edef] dark:border-[#2a3942] text-[14px] text-[#111b21] dark:text-[#e9edef]">
            <button
              type="button"
              onClick={() => {
                attachKindRef.current = 'image';
                if (fileInputRef.current) fileInputRef.current.accept = 'image/*,video/mp4,video/webm';
                fileInputRef.current?.click();
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
            >
              <ImageIcon size={18} className="text-[#007aff]" />
              <span>Photos &amp; videos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                attachKindRef.current = 'document';
                if (fileInputRef.current) fileInputRef.current.accept = 'application/pdf,.pdf';
                fileInputRef.current?.click();
              }}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[#f5f6f6] dark:hover:bg-[#182229]"
            >
              <FileText size={18} className="text-[#7f66ff]" />
              <span>Document (PDF)</span>
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            void handleAttachment(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Platform-Accurate Message Composer */}
        {!isBlocked &&
          (platform === 'android' ? (
            <form
              onSubmit={handleSubmit}
              className="px-2 py-2 flex items-end gap-1.5 bg-transparent relative z-20"
            >
              <div className="flex-1 bg-white dark:bg-[#2a3942] rounded-full px-3 py-2 flex items-center gap-2 shadow-sm">
                <button
                  type="button"
                  onClick={() => setEmojiOpen((v) => !v)}
                  className={`cursor-pointer ${
                    emojiOpen ? 'text-[#00a884]' : 'text-[#54656f] dark:text-[#aebac1]'
                  }`}
                  aria-label="Emoji picker"
                >
                  <Smile size={22} />
                </button>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={uploading ? 'Uploading media...' : recording ? 'Recording voice...' : 'Message'}
                  className="flex-1 bg-transparent text-[15px] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setAttachMenuOpen((v) => !v)}
                  className="text-[#54656f] dark:text-[#aebac1] cursor-pointer"
                  aria-label="Attach file"
                >
                  <Paperclip size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    attachKindRef.current = 'image';
                    if (fileInputRef.current) fileInputRef.current.accept = 'image/*,video/mp4,video/webm';
                    fileInputRef.current?.click();
                  }}
                  className="text-[#54656f] dark:text-[#aebac1] cursor-pointer"
                  aria-label="Camera"
                >
                  <Camera size={20} />
                </button>
              </div>
              <button
                type={text.trim() ? 'submit' : 'button'}
                onClick={text.trim() ? undefined : () => void handleVoiceRecordToggle()}
                className={`w-11 h-11 rounded-full text-white flex items-center justify-center shadow-md shrink-0 cursor-pointer ${
                  recording ? 'bg-red-500 animate-pulse' : 'bg-[#00a884]'
                }`}
                aria-label={text.trim() ? 'Send message' : recording ? 'Stop recording' : 'Record voice message'}
              >
                {text.trim() ? <Send size={19} /> : recording ? <Square size={17} /> : <Mic size={20} />}
              </button>
            </form>
          ) : platform === 'ios' ? (
            <form
              onSubmit={handleSubmit}
              className="px-2.5 py-2 bg-[#f6f6f6]/95 dark:bg-[#1c1c1e] border-t border-[#c6c6c8] dark:border-[#2a3942] flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                className="p-1 text-[#007aff] cursor-pointer"
                aria-label="Add attachment"
              >
                <Plus size={25} />
              </button>
              <div className="flex-1 bg-white dark:bg-[#2c2c2e] rounded-full border border-[#d1d1d6] dark:border-[#3a3a3c] px-3 py-1.5 flex items-center gap-2">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={uploading ? 'Uploading media...' : recording ? 'Recording voice...' : 'Message'}
                  className="flex-1 bg-transparent text-[15px] text-[#111b21] dark:text-[#e9edef] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setEmojiOpen((v) => !v)}
                  className={`cursor-pointer ${emojiOpen ? 'text-[#007aff]' : 'text-[#8e8e93]'}`}
                  aria-label="Emoji picker"
                >
                  <Smile size={20} />
                </button>
              </div>
              {text.trim() ? (
                <button
                  type="submit"
                  className="w-8 h-8 rounded-full bg-[#007aff] text-white flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send size={15} />
                </button>
              ) : (
                <div className="flex items-center gap-2 text-[#007aff]">
                  <button
                    type="button"
                    onClick={() => {
                      attachKindRef.current = 'image';
                      if (fileInputRef.current) fileInputRef.current.accept = 'image/*,video/mp4,video/webm';
                      fileInputRef.current?.click();
                    }}
                    aria-label="Camera"
                    className="p-1 cursor-pointer"
                  >
                    <Camera size={22} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVoiceRecordToggle()}
                    aria-label={recording ? 'Stop recording' : 'Voice note'}
                    className={`p-1 cursor-pointer ${recording ? 'text-red-500 animate-pulse' : ''}`}
                  >
                    {recording ? <Square size={20} /> : <Mic size={22} />}
                  </button>
                </div>
              )}
            </form>
          ) : (
            /* WhatsApp Web Composer */
            <form
              onSubmit={handleSubmit}
              className="min-h-[62px] px-4 py-2.5 bg-[#f0f2f5] dark:bg-[#202c33] flex items-center gap-2.5 border-t border-[#e9edef] dark:border-[#2a3942]"
            >
              <button
                type="button"
                onClick={() => setEmojiOpen((v) => !v)}
                className={`p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer ${
                  emojiOpen ? 'text-[#00a884]' : 'text-[#54656f] dark:text-[#aebac1]'
                }`}
                aria-label="Emoji picker"
              >
                <Smile size={24} />
              </button>
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                className="p-1.5 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Attach"
              >
                <Plus size={24} />
              </button>

              <div className="flex-1 bg-white dark:bg-[#2a3942] rounded-lg px-3.5 py-2.5">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={uploading ? 'Uploading media...' : recording ? 'Recording voice message...' : 'Type a message'}
                  className="w-full bg-transparent text-[15px] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] dark:placeholder:text-[#8696a0] outline-none"
                />
              </div>

              {text.trim() ? (
                <button
                  type="submit"
                  className="p-2 rounded-full text-[#54656f] dark:text-[#aebac1] hover:text-[#00a884] cursor-pointer"
                  aria-label="Send message"
                >
                  <Send size={22} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleVoiceRecordToggle()}
                  className={`p-2 rounded-full cursor-pointer ${
                    recording
                      ? 'text-red-500 animate-pulse'
                      : 'text-[#54656f] dark:text-[#aebac1] hover:text-[#00a884]'
                  }`}
                  aria-label={recording ? 'Stop recording' : 'Voice message'}
                >
                  {recording ? <Square size={21} /> : <Mic size={22} />}
                </button>
              )}
            </form>
          ))}
      </div>

      {/* Contact Info Right Drawer */}
      {infoOpen && (
        <aside
          aria-label="Contact info"
          className="absolute md:relative inset-y-0 right-0 z-30 w-[330px] max-w-[90vw] bg-[#f0f2f5] dark:bg-[#111b21] border-l border-[#e9edef] dark:border-[#2a3942] flex flex-col"
        >
          <div className="h-[59px] px-4 flex items-center gap-4 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#2a3942]">
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="p-1 rounded-full hover:bg-black/5 text-[#54656f] dark:text-[#aebac1]"
              aria-label="Close contact info"
            >
              <X size={20} />
            </button>
            <span className="font-medium text-[16px] text-[#111b21] dark:text-[#e9edef]">
              Contact info
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pb-6">
            <div className="bg-white dark:bg-[#111b21] py-7 px-5 flex flex-col items-center text-center shadow-2xs">
              {chat.photoURL ? (
                <img
                  src={chat.photoURL}
                  alt={chat.contactName}
                  className="w-28 h-28 rounded-full object-cover"
                />
              ) : (
                <AvatarCircle
                  initials={chat.avatarInitials}
                  color={chat.avatarColor}
                  size={110}
                  alt={chat.contactName}
                />
              )}
              <h3 className="mt-4 text-[21px] font-medium text-[#111b21] dark:text-[#e9edef]">
                {chat.contactName}
              </h3>
              {chat.contactPhone && (
                <p className="text-[14px] text-[#667781] dark:text-[#8696a0] mt-1">
                  {chat.contactPhone}
                </p>
              )}
              <div className="mt-5 flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => handleCall('voice')}
                  className="flex flex-col items-center gap-1 text-[#008069] dark:text-[#00a884] text-[12px] cursor-pointer"
                >
                  <Phone size={20} />
                  <span>Audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCall('video')}
                  className="flex flex-col items-center gap-1 text-[#008069] dark:text-[#00a884] text-[12px] cursor-pointer"
                >
                  <Video size={20} />
                  <span>Video</span>
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111b21] px-5 py-4 shadow-2xs">
              <div className="text-[13px] text-[#667781] dark:text-[#8696a0]">About</div>
              <div className="text-[15px] text-[#111b21] dark:text-[#e9edef] mt-1">
                {chat.contactAbout || 'Hey there! I am using PulseChat.'}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111b21] divide-y divide-[#f0f2f5] dark:divide-[#202c33] shadow-2xs">
              <button
                type="button"
                onClick={() => onTogglePin(chat)}
                className="w-full px-5 py-3.5 flex items-center gap-4 text-[15px] text-[#111b21] dark:text-[#e9edef] hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
              >
                <Pin size={18} className="text-[#667781]" />
                <span>{chat.isPinned ? 'Unpin chat' : 'Pin chat'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleMute(chat)}
                className="w-full px-5 py-3.5 flex items-center gap-4 text-[15px] text-[#111b21] dark:text-[#e9edef] hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
              >
                <BellOff size={18} className="text-[#667781]" />
                <span>{chat.isMuted ? 'Unmute notifications' : 'Mute notifications'}</span>
              </button>
              {chat.isDirectChat && chat.peerUid && onToggleBlock && (
                <button
                  type="button"
                  onClick={() => void onToggleBlock(chat.peerUid!, chat.contactName)}
                  className="w-full px-5 py-3.5 flex items-center gap-4 text-[15px] text-red-600 dark:text-red-400 hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]"
                >
                  <Ban size={18} />
                  <span>{isBlocked ? 'Unblock contact' : 'Block contact'}</span>
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      <StickerStoreModal
        open={storeOpen}
        onClose={() => setStoreOpen(false)}
        onOpenCreator={(pack) => {
          setStoreOpen(false);
          setCreatorTargetPack(pack || null);
          setCreatorOpen(true);
        }}
      />

      <StickerCreatorModal
        open={creatorOpen}
        existingCustomPack={creatorTargetPack}
        onClose={() => setCreatorOpen(false)}
      />

      <ForwardMessageModal
        message={forwardTargetMsg}
        chats={allChats}
        onClose={() => setForwardTargetMsg(null)}
        onForward={async (targetChatId, srcMsg) => {
          if (onForwardMessage) {
            await onForwardMessage(targetChatId, srcMsg);
          }
        }}
      />
    </div>
  );
}
