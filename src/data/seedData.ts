import type {
  CallRecord,
  ChatMessage,
  ChatThread,
  CommunityGroup,
  CortexConversation,
  CortexMessage,
  StatusUpdate,
} from '../types/chat';

export const SEED_CHATS: Array<{
  thread: Omit<ChatThread, 'ownerId'>;
  messages: Array<Omit<ChatMessage, 'ownerId' | 'chatId'>>;
}> = [
  {
    thread: {
      id: 'chat_arif',
      contactName: 'Arif Rahman',
      contactAbout: 'Available · Dhaka',
      contactPhone: '+880 1711-048291',
      avatarColor: '#00a884',
      avatarInitials: 'AR',
      lastMessage: 'Sure! Let me know when you push the build.',
      lastMessageTime: '11:42 AM',
      unreadCount: 2,
      isPinned: true,
      isArchived: false,
      isMuted: false,
      isGroup: false,
      isFavorite: true,
      onlineStatus: 'online',
      updatedAtMs: Date.now() - 120_000,
    },
    messages: [
      {
        id: 'm_arif_1',
        sender: 'them',
        text: 'Hey! Did you test the Bengali & English voice note sync?',
        timestampLabel: '11:36 AM',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 420_000,
      },
      {
        id: 'm_arif_2',
        sender: 'me',
        text: 'Yes, streaming and read receipts are working smoothly across Web and mobile.',
        timestampLabel: '11:39 AM',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 260_000,
      },
      {
        id: 'm_arif_3',
        sender: 'them',
        text: 'Sure! Let me know when you push the build.',
        timestampLabel: '11:42 AM',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 120_000,
      },
    ],
  },
  {
    thread: {
      id: 'chat_nadia',
      contactName: 'Nadia Islam',
      contactAbout: 'Designing interfaces',
      contactPhone: '+880 1819-332104',
      avatarColor: '#5c6bc0',
      avatarInitials: 'NI',
      lastMessage: 'আজকে বিকেলে মিটিংটা কি ৫টায় হবে?',
      lastMessageTime: '10:15 AM',
      unreadCount: 1,
      isPinned: false,
      isArchived: false,
      isMuted: false,
      isGroup: false,
      isFavorite: true,
      onlineStatus: 'last seen today at 10:20 AM',
      updatedAtMs: Date.now() - 900_000,
    },
    messages: [
      {
        id: 'm_nadia_1',
        sender: 'me',
        text: 'নাদিয়া, ডিজাইন ফাইলগুলো দেখেছি, খুব সুন্দর হয়েছে।',
        timestampLabel: '10:12 AM',
        status: 'read',
        starred: true,
        createdAtMs: Date.now() - 1_100_000,
      },
      {
        id: 'm_nadia_2',
        sender: 'them',
        text: 'আজকে বিকেলে মিটিংটা কি ৫টায় হবে?',
        timestampLabel: '10:15 AM',
        status: 'delivered',
        starred: false,
        createdAtMs: Date.now() - 900_000,
      },
    ],
  },
  {
    thread: {
      id: 'chat_eng_team',
      contactName: 'Core Product Team',
      contactAbout: 'Arif, Nadia, Farhan, You',
      contactPhone: '',
      avatarColor: '#128c7e',
      avatarInitials: 'CP',
      lastMessage: 'Farhan: All API integration tests passed.',
      lastMessageTime: 'Yesterday',
      unreadCount: 0,
      isPinned: false,
      isArchived: false,
      isMuted: false,
      isGroup: true,
      onlineStatus: 'Arif, Farhan, Nadia, You',
      updatedAtMs: Date.now() - 86_400_000,
    },
    messages: [
      {
        id: 'm_team_1',
        sender: 'them',
        senderName: 'Dr. Farhan Karim',
        text: 'Please verify the responsive layout on both Android and iPhone viewports.',
        timestampLabel: 'Yesterday',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 90_000_000,
      },
      {
        id: 'm_team_2',
        sender: 'me',
        text: 'Verified both! Checking final build now.',
        timestampLabel: 'Yesterday',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 88_000_000,
      },
      {
        id: 'm_team_3',
        sender: 'them',
        senderName: 'Dr. Farhan Karim',
        text: 'All API integration tests passed.',
        timestampLabel: 'Yesterday',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 86_400_000,
      },
    ],
  },
  {
    thread: {
      id: 'chat_farhan',
      contactName: 'Dr. Farhan Karim',
      contactAbout: 'Research & Applied Physics',
      contactPhone: '+1 (415) 555-0194',
      avatarColor: '#0288d1',
      avatarInitials: 'FK',
      lastMessage: 'Shared the PDF spec for review.',
      lastMessageTime: 'Yesterday',
      unreadCount: 0,
      isPinned: false,
      isArchived: false,
      isMuted: true,
      isGroup: false,
      onlineStatus: 'last seen yesterday at 9:40 PM',
      updatedAtMs: Date.now() - 120_000_000,
    },
    messages: [
      {
        id: 'm_farhan_1',
        sender: 'them',
        text: 'Shared the PDF spec for review.',
        attachmentName: 'Architecture_Spec_v2.pdf',
        attachmentType: 'document',
        timestampLabel: 'Yesterday',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 120_000_000,
      },
    ],
  },
  {
    thread: {
      id: 'chat_family',
      contactName: 'Family Group',
      contactAbout: 'Mom, Dad, Sarah, You',
      contactPhone: '',
      avatarColor: '#ef6c00',
      avatarInitials: 'FG',
      lastMessage: 'Mom: Dinner is ready at 8 PM!',
      lastMessageTime: 'Tuesday',
      unreadCount: 0,
      isPinned: false,
      isArchived: true,
      isMuted: false,
      isGroup: true,
      onlineStatus: 'Mom, Dad, Sarah, You',
      updatedAtMs: Date.now() - 200_000_000,
    },
    messages: [
      {
        id: 'm_fam_1',
        sender: 'them',
        senderName: 'Mom',
        text: 'Dinner is ready at 8 PM!',
        timestampLabel: 'Tuesday',
        status: 'read',
        starred: false,
        createdAtMs: Date.now() - 200_000_000,
      },
    ],
  },
];

export const SEED_CALLS: Array<Omit<CallRecord, 'ownerId'>> = [
  {
    id: 'call_1',
    contactName: 'Arif Rahman',
    avatarColor: '#00a884',
    avatarInitials: 'AR',
    type: 'video',
    direction: 'outgoing',
    timeLabel: 'Today, 10:48 AM',
    createdAtMs: Date.now() - 1_800_000,
  },
  {
    id: 'call_2',
    contactName: 'Nadia Islam',
    avatarColor: '#5c6bc0',
    avatarInitials: 'NI',
    type: 'voice',
    direction: 'missed',
    timeLabel: 'Yesterday, 7:15 PM',
    createdAtMs: Date.now() - 60_000_000,
  },
  {
    id: 'call_3',
    contactName: 'Dr. Farhan Karim',
    avatarColor: '#0288d1',
    avatarInitials: 'FK',
    type: 'voice',
    direction: 'incoming',
    timeLabel: 'Yesterday, 3:02 PM',
    createdAtMs: Date.now() - 80_000_000,
  },
];

export const SEED_STATUSES: Array<Omit<StatusUpdate, 'ownerId'>> = [
  {
    id: 'st_1',
    authorName: 'Arif Rahman',
    avatarColor: '#00a884',
    avatarInitials: 'AR',
    text: 'Shipping the new PulseChat update today!',
    backgroundColor: '#008069',
    timeLabel: '25 minutes ago',
    viewed: false,
    createdAtMs: Date.now() - 1_500_000,
  },
  {
    id: 'st_2',
    authorName: 'Nadia Islam',
    avatarColor: '#5c6bc0',
    avatarInitials: 'NI',
    text: 'শুভ সকাল! নতুন দিনের শুরু।',
    backgroundColor: '#3b4a54',
    timeLabel: 'Today, 9:10 AM',
    viewed: true,
    createdAtMs: Date.now() - 9_000_000,
  },
];

export const SEED_COMMUNITIES: CommunityGroup[] = [
  {
    id: 'comm_1',
    name: 'Dhaka Developers Hub',
    description: 'TypeScript, AI Engineering & Open Source',
    memberCount: 284,
    announcement: 'Weekly System Design session starts Friday at 8:00 PM BDT.',
    timeLabel: '11:05 AM',
  },
  {
    id: 'comm_2',
    name: 'Applied Science & Math',
    description: 'Physics, Calculus & Research Discussions',
    memberCount: 142,
    announcement: 'New problem set posted in General Discussion.',
    timeLabel: 'Yesterday',
  },
];

export const SEED_CORTEX_CONVERSATION: {
  conversation: Omit<CortexConversation, 'ownerId'>;
  messages: Array<Omit<CortexMessage, 'ownerId' | 'conversationId'>>;
} = {
  conversation: {
    id: 'cortex_welcome',
    title: 'Welcome to Cortex AI',
    lastMessage: 'Ask me anything in Bengali or English — reasoning, code, search, or images.',
    searchEnabled: false,
    reasoningMode: 'balanced',
    messageCount: 1,
    updatedAtMs: Date.now() - 60_000,
  },
  messages: [
    {
      id: 'cortex_msg_welcome',
      role: 'assistant',
      text: `Hello! I am **Cortex AI**, your intelligent assistant inside PulseChat.

I can help you in both **English** and **বাংলা (Bengali)** with:
- **Deep Reasoning & STEM**: Step-by-step math, physics, algorithms, and debugging
- **Live Web Search**: Toggle **Web** to research current events with clickable citations
- **Files & Vision**: Upload images, screenshots, PDFs, or code files for analysis
- **Image Creation**: Switch to **Image** mode to generate custom visuals

আপনি বাংলা বা ইংরেজি যেকোনো ভাষায় প্রশ্ন করতে পারেন!`,
      timestampLabel: 'Now',
      createdAtMs: Date.now() - 60_000,
    },
  ],
};
