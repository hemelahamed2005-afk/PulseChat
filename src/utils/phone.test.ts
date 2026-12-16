import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvitationLink,
  getDirectChatId,
  isValidE164,
  normalizePhoneNumber,
} from './phone';

test('normalizePhoneNumber handles Bangladesh +880 and international numbers', () => {
  assert.equal(normalizePhoneNumber('01711-048291', '+880'), '+8801711048291');
  assert.equal(normalizePhoneNumber('1711048291', '+880'), '+8801711048291');
  assert.equal(normalizePhoneNumber('+880 1819-332104', '+880'), '+8801819332104');
  assert.equal(normalizePhoneNumber('8801912345678', '+880'), '+8801912345678');
  assert.equal(normalizePhoneNumber('+1 (415) 555-0194', '+1'), '+14155550194');
  assert.equal(normalizePhoneNumber('07700 900077', '+44'), '+447700900077');
  assert.equal(normalizePhoneNumber('abc', '+880'), null);
  assert.equal(normalizePhoneNumber('123', '+880'), null);
  assert.equal(isValidE164('+8801711048291'), true);
  assert.equal(isValidE164('01711048291'), false);
});

test('buildInvitationLink generates PulseChat invite URL and SMS/WhatsApp share targets', () => {
  const inv = buildInvitationLink('https://pulsechat.example.com', 'Arif');
  assert.match(inv.inviteUrl, /^https:\/\/pulsechat\.example\.com\/\?invite=[A-Z0-9]+$/);
  assert.match(inv.messageText, /PulseChat/);
  assert.match(inv.smsHref, /^sms:\?body=/);
  assert.match(inv.whatsappHref, /^https:\/\/wa\.me\/\?text=/);
});

test('getDirectChatId produces symmetric deterministic DM IDs', () => {
  assert.equal(getDirectChatId('uid_b', 'uid_a'), getDirectChatId('uid_a', 'uid_b'));
  assert.equal(getDirectChatId('uid_b', 'uid_a'), 'dm_uid_a_uid_b');
});
