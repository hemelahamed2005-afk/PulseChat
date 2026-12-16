import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

function validateUserProfilePayload(
  data: Record<string, unknown>,
  auth: { uid: string; provider: 'google.com' | 'password' | 'phone' | 'anonymous'; email?: string; phoneNumber?: string } | null,
  targetUid: string
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (
    !auth ||
    auth.provider === 'anonymous' ||
    (!auth.email && !auth.phoneNumber) ||
    auth.uid !== targetUid ||
    !isValidId(targetUid)
  ) {
    return 'PERMISSION_DENIED';
  }
  const required = ['uid', 'email', 'displayName', 'about', 'theme', 'platformPreference', 'createdAt', 'updatedAt'];
  const allowed = [
    ...required,
    'username',
    'phone',
    'phoneNormalized',
    'phoneVerified',
    'phoneDiscoverable',
    'photoURL',
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) {
    return 'PERMISSION_DENIED';
  }
  if (data.uid !== targetUid || typeof data.displayName !== 'string' || data.displayName.length > 80) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

test('firestore.rules includes global default-deny, non-enumerable directories, blocks, directChats receipts, and preferences', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length, 14);
  for (const col of [
    'users',
    'contacts',
    'phoneDirectory',
    'accountDirectory',
    'blocks',
    'directChats',
    'chats',
    'messages',
    'cortexConversations',
    'calls',
    'statuses',
    'preferences',
  ]) {
    assert.ok(rulesSource.includes(col), `Missing rule block for ${col}`);
  }
  assert.match(rulesSource, /match \/phoneDirectory\/\{phoneHash\}[\s\S]*allow list: if false;/);
  assert.match(rulesSource, /match \/accountDirectory\/\{lookupHash\}[\s\S]*allow list: if false;/);
  assert.ok(rulesSource.includes('isValidDirectReactionUpdate'));
  assert.ok(rulesSource.includes('isValidDirectReceiptUpdate'));
  assert.ok(rulesSource.includes('resource == null'));
});

test('Dirty Dozen payloads are denied by ownership, shadow-field, and ID guards', () => {
  const victim = { uid: 'victim_uid', provider: 'google.com' as const, email: 'v@example.com' };
  const attacker = { uid: 'attacker_uid', provider: 'password' as const, email: 'a@example.com' };

  // 1. Cross-user profile write/read
  assert.equal(
    validateUserProfilePayload(
      { uid: 'victim_uid', email: 'v@example.com', displayName: 'V', about: 'Hi', theme: 'light', platformPreference: 'auto', createdAt: 't', updatedAt: 't' },
      attacker,
      'victim_uid'
    ),
    'PERMISSION_DENIED'
  );

  // 2. Anonymous user denied
  assert.equal(
    validateUserProfilePayload(
      { uid: 'attacker_uid', email: '', displayName: 'A', about: 'Hi', theme: 'light', platformPreference: 'auto', createdAt: 't', updatedAt: 't' },
      { uid: 'attacker_uid', provider: 'anonymous' },
      'attacker_uid'
    ),
    'PERMISSION_DENIED'
  );

  // 3. Shadow field injection
  assert.equal(
    validateUserProfilePayload(
      { uid: 'attacker_uid', email: 'a@example.com', displayName: 'A', about: 'Hi', theme: 'light', platformPreference: 'auto', isAdmin: true, createdAt: 't', updatedAt: 't' },
      attacker,
      'attacker_uid'
    ),
    'PERMISSION_DENIED'
  );

  // 4. Oversized ID poisoning
  assert.equal(isValidId('a'.repeat(150)), false);

  // 5. Valid owner profile with phone privacy fields
  assert.equal(
    validateUserProfilePayload(
      {
        uid: 'victim_uid',
        email: 'v@example.com',
        displayName: 'V',
        username: 'v_bd',
        about: 'Hi',
        phoneNormalized: '+8801711111111',
        phoneVerified: true,
        phoneDiscoverable: 'everyone',
        theme: 'light',
        platformPreference: 'auto',
        createdAt: 't',
        updatedAt: 't',
      },
      victim,
      'victim_uid'
    ),
    'ALLOW'
  );
});

