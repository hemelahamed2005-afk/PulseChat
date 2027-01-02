import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatform,
  filterAndSortChats,
  parseMarkdownBlocks,
  sanitizeExternalUrl,
} from './platform';
import type { ChatThread } from '../types/chat';

test('detectPlatform resolves Android, Desktop Web, and explicit platform overrides accurately', () => {
  // iPhone/iPad are not a supported native platform; narrow-screen browsers use the Android-style mobile UI.
  assert.equal(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 390, 'auto'), 'android');
  assert.equal(detectPlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 412, 'auto'), 'android');
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 1440, 'auto'), 'web');
  assert.equal(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)', 390, 'auto'), 'android');
  assert.equal(detectPlatform('Mozilla/5.0 (iPhone)', 390, 'web'), 'web');
});

test('filterAndSortChats prioritizes pinned chats, filters unread/groups/archived, and matches search', () => {
  const chats: ChatThread[] = [
    {
      id: '1',
      ownerId: 'u1',
      contactName: 'Arif Rahman',
      avatarColor: '#00a884',
      avatarInitials: 'AR',
      lastMessage: 'See you at 5',
      lastMessageTime: '4:10 PM',
      unreadCount: 2,
      isPinned: false,
      isArchived: false,
      isMuted: false,
      isGroup: false,
      updatedAtMs: 200,
    },
    {
      id: '2',
      ownerId: 'u1',
      contactName: 'Engineering Team',
      avatarColor: '#128c7e',
      avatarInitials: 'ET',
      lastMessage: 'Release ready',
      lastMessageTime: '3:00 PM',
      unreadCount: 0,
      isPinned: true,
      isArchived: false,
      isMuted: false,
      isGroup: true,
      updatedAtMs: 100,
    },
    {
      id: '3',
      ownerId: 'u1',
      contactName: 'Old Archive',
      avatarColor: '#667781',
      avatarInitials: 'OA',
      lastMessage: 'Done',
      lastMessageTime: 'Yesterday',
      unreadCount: 0,
      isPinned: false,
      isArchived: true,
      isMuted: false,
      isGroup: false,
      updatedAtMs: 300,
    },
  ];

  const defaultList = filterAndSortChats(chats, '', 'all');
  assert.deepEqual(defaultList.map((c) => c.id), ['2', '1']);

  const unreadList = filterAndSortChats(chats, '', 'unread');
  assert.deepEqual(unreadList.map((c) => c.id), ['1']);

  const groupList = filterAndSortChats(chats, '', 'groups');
  assert.deepEqual(groupList.map((c) => c.id), ['2']);

  const searchList = filterAndSortChats(chats, 'arif', 'all');
  assert.deepEqual(searchList.map((c) => c.id), ['1']);
});

test('parseMarkdownBlocks parses headings, tables, code blocks, lists, and sanitizeExternalUrl blocks javascript:', () => {
  const md = `# Overview

| Model | Role |
| --- | --- |
| Gemini | Reasoning |

- Step one
- Step two

\`\`\`ts
const x = 1;
\`\`\`
`;
  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'table');
  assert.equal(blocks[2].type, 'list');
  assert.equal(blocks[3].type, 'code');

  assert.equal(sanitizeExternalUrl('https://example.com/docs'), 'https://example.com/docs');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
});
