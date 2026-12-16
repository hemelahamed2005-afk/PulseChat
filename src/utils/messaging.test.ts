import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAdvanceReceiptStatus,
  computeSendUnreadCounts,
  formatMessageDateDivider,
  getDirectChatMeta,
  getParticipantRole,
  sortMessagesChronologically,
} from './messaging.ts';

test('getDirectChatMeta produces deterministic symmetric IDs regardless of argument order', () => {
  const ab = getDirectChatMeta('user_z', 'user_a');
  const ba = getDirectChatMeta('user_a', 'user_z');
  assert.deepEqual(ab, ba);
  assert.equal(ab.dmId, 'dm_user_a_user_z');
  assert.equal(ab.participantA, 'user_a');
  assert.equal(ab.participantB, 'user_z');
  assert.deepEqual(ab.participants, ['user_a', 'user_z']);
  assert.throws(() => getDirectChatMeta('same_uid', 'same_uid'));
});

test('canAdvanceReceiptStatus enforces recipient-only, forward-only receipt transitions', () => {
  // Sender cannot mark own message delivered or read
  assert.equal(canAdvanceReceiptStatus('sent', 'delivered', 'uid_sender', 'uid_sender'), false);
  assert.equal(canAdvanceReceiptStatus('sent', 'read', 'uid_sender', 'uid_sender'), false);

  // Recipient can advance sent -> delivered -> read or sent -> read
  assert.equal(canAdvanceReceiptStatus('sent', 'delivered', 'uid_sender', 'uid_peer'), true);
  assert.equal(canAdvanceReceiptStatus('delivered', 'read', 'uid_sender', 'uid_peer'), true);
  assert.equal(canAdvanceReceiptStatus('sent', 'read', 'uid_sender', 'uid_peer'), true);

  // Terminal read state cannot revert or repeat
  assert.equal(canAdvanceReceiptStatus('read', 'delivered', 'uid_sender', 'uid_peer'), false);
  assert.equal(canAdvanceReceiptStatus('read', 'sent', 'uid_sender', 'uid_peer'), false);
  assert.equal(canAdvanceReceiptStatus('read', 'read', 'uid_sender', 'uid_peer'), false);
});

test('computeSendUnreadCounts increments only peer unread count and resets sender count', () => {
  assert.equal(getParticipantRole('uid_a', 'uid_a', 'uid_b'), 'A');
  assert.equal(getParticipantRole('uid_b', 'uid_a', 'uid_b'), 'B');
  assert.equal(getParticipantRole('uid_c', 'uid_a', 'uid_b'), null);

  assert.deepEqual(computeSendUnreadCounts('A', 3, 1), { unreadA: 0, unreadB: 2 });
  assert.deepEqual(computeSendUnreadCounts('B', 2, 4), { unreadA: 3, unreadB: 0 });
});

test('formatMessageDateDivider formats Today, Yesterday, and older dates accurately', () => {
  const now = new Date(2026, 11, 13, 15, 0, 0).getTime();
  const todayMsg = new Date(2026, 11, 13, 9, 30, 0).getTime();
  const yesterdayMsg = new Date(2026, 11, 12, 22, 15, 0).getTime();
  const olderMsg = new Date(2026, 10, 1, 12, 0, 0).getTime();

  assert.equal(formatMessageDateDivider(todayMsg, now), 'Today');
  assert.equal(formatMessageDateDivider(yesterdayMsg, now), 'Yesterday');
  const olderLabel = formatMessageDateDivider(olderMsg, now);
  assert.ok(olderLabel !== 'Today' && olderLabel !== 'Yesterday' && olderLabel.length > 0);
});

test('sortMessagesChronologically orders messages stably by createdAtMs then id', () => {
  const sorted = sortMessagesChronologically([
    { id: 'm2', createdAtMs: 200 },
    { id: 'm1b', createdAtMs: 100 },
    { id: 'm1a', createdAtMs: 100 },
  ]);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['m1a', 'm1b', 'm2']
  );
});
