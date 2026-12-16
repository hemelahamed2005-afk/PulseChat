import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DirectoryService,
  hashPhoneNumber,
  TwilioSmsSender,
  type SmsSender,
} from './directoryService.ts';
import type { FirestoreRestStore, FirestoreScalar } from './firestoreRest.ts';
import { getDirectChatId } from '../utils/phone.ts';

class InMemoryFirestoreStore implements FirestoreRestStore {
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();

  private getCol(name: string): Map<string, Record<string, unknown>> {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  async getDocument(collectionPath: string, docId: string): Promise<Record<string, unknown> | null> {
    return this.getCol(collectionPath).get(docId) ?? null;
  }

  async createDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>
  ): Promise<void> {
    const col = this.getCol(collectionPath);
    if (col.has(docId)) {
      const err = new Error('Document already exists.');
      (err as Error & { status?: number }).status = 409;
      throw err;
    }
    col.set(docId, { ...fields, updatedAt: new Date().toISOString() });
  }

  async upsertDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>
  ): Promise<void> {
    const col = this.getCol(collectionPath);
    const existing = col.get(docId) ?? {};
    col.set(docId, { ...existing, ...fields, updatedAt: new Date().toISOString() });
  }

  async deleteDocument(collectionPath: string, docId: string): Promise<void> {
    this.getCol(collectionPath).delete(docId);
  }
}

class MockSmsSender implements SmsSender {
  public lastCode = '';
  public lastPhone = '';

  isConfigured(): boolean {
    return true;
  }

  async sendOtp(toPhone: string, code: string): Promise<void> {
    this.lastPhone = toPhone;
    this.lastCode = code;
  }
}

test('free development mode without Twilio: works cleanly and rejects arbitrary OTP codes', async () => {
  const prevSid = process.env.TWILIO_ACCOUNT_SID;
  const prevTok = process.env.TWILIO_AUTH_TOKEN;
  const prevFrom = process.env.TWILIO_FROM_NUMBER;
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_FROM_NUMBER;

  try {
    const store = new InMemoryFirestoreStore();
    const defaultSms = new TwilioSmsSender();
    assert.equal(defaultSms.isConfigured(), false);

    const service = new DirectoryService({ store, smsSender: defaultSms, hashSalt: 'free-dev-secret' });

    await store.upsertDocumentWithServerTime('users', 'uid_test_1', {
      uid: 'uid_test_1',
      displayName: 'Test Account One',
      email: 'one@example.com',
    });
    await store.upsertDocumentWithServerTime('users', 'uid_test_2', {
      uid: 'uid_test_2',
      displayName: 'Test Account Two',
      email: 'two@example.com',
    });

    // Without Twilio, requestPhoneOtp reports smsConfigured=false without throwing or leaking fake codes
    const req = await service.requestPhoneOtp({
      callerUid: 'uid_test_1',
      idToken: 'tok_1',
      rawPhone: '+8801700000001',
    });
    assert.equal(req.sent, false);
    assert.equal(req.smsConfigured, false);
    assert.equal('code' in req, false);

    // Arbitrary OTP code MUST be rejected
    await assert.rejects(
      () =>
        service.verifyPhoneOtp({
          callerUid: 'uid_test_1',
          idToken: 'tok_1',
          rawPhone: '+8801700000001',
          code: '123456',
          profile: { displayName: 'Test Account One', discoverable: 'everyone' },
        }),
      /No active verification session found/
    );

    // Two Firebase test phone numbers bound via verified Firebase Phone Auth claims
    await service.claimVerifiedPhone({
      callerUid: 'uid_test_1',
      idToken: 'tok_1',
      normalizedPhone: '+8801700000001',
      profile: { displayName: 'Test Account One', username: 'test_one', discoverable: 'everyone' },
    });
    await service.claimVerifiedPhone({
      callerUid: 'uid_test_2',
      idToken: 'tok_2',
      normalizedPhone: '+8801700000002',
      profile: { displayName: 'Test Account Two', username: 'test_two', discoverable: 'everyone' },
    });

    // Account 1 discovers Account 2 via Firebase test number
    const match2 = await service.lookupPhoneNumber({
      callerUid: 'uid_test_1',
      idToken: 'tok_1',
      rawPhone: '01700000002',
      defaultCountryCode: '+880',
      origin: 'https://pulsechat.example',
      inviterName: 'Test Account One',
    });
    assert.equal(match2.found, true);
    assert.equal(match2.contact?.uid, 'uid_test_2');
    assert.equal(match2.contact?.displayName, 'Test Account Two');

    // Symmetric direct chat ID generation matches both directions
    const dm12 = getDirectChatId('uid_test_1', match2.contact!.uid);
    const dm21 = getDirectChatId('uid_test_2', 'uid_test_1');
    assert.equal(dm12, dm21);

    // Unregistered phone number returns invite link cleanly
    const unreg = await service.lookupPhoneNumber({
      callerUid: 'uid_test_1',
      idToken: 'tok_1',
      rawPhone: '+8801700000099',
      origin: 'https://pulsechat.example',
      inviterName: 'Test Account One',
    });
    assert.equal(unreg.found, false);
    assert.ok(unreg.invite?.inviteUrl.startsWith('https://pulsechat.example/?invite='));
    assert.ok(unreg.invite?.messageText.includes('Test Account One'));
  } finally {
    if (prevSid !== undefined) process.env.TWILIO_ACCOUNT_SID = prevSid;
    if (prevTok !== undefined) process.env.TWILIO_AUTH_TOKEN = prevTok;
    if (prevFrom !== undefined) process.env.TWILIO_FROM_NUMBER = prevFrom;
  }
});

test('two registered accounts (+8801711111111, +8801822222222) and one unregistered (+8801933333333) with privacy and blocking', async () => {
  const store = new InMemoryFirestoreStore();
  const smsSender = new MockSmsSender();
  const service = new DirectoryService({ store, smsSender, hashSalt: 'test-salt' });

  // Seed user profiles
  await store.upsertDocumentWithServerTime('users', 'uid_alice', {
    uid: 'uid_alice',
    displayName: 'Alice Rahman',
    email: 'alice@example.com',
  });
  await store.upsertDocumentWithServerTime('users', 'uid_bob', {
    uid: 'uid_bob',
    displayName: 'Bob Hasan',
    email: 'bob@example.com',
  });

  // Register Alice via optional OTP (+8801711111111)
  const reqAlice = await service.requestPhoneOtp({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '01711111111',
    defaultCountryCode: '+880',
  });
  assert.equal(reqAlice.sent, true);
  assert.equal(reqAlice.normalizedPhone, '+8801711111111');
  assert.equal('code' in reqAlice, false, 'OTP code must never be returned in API response');

  // Wrong OTP rejects and decrements attempts
  await assert.rejects(
    () =>
      service.verifyPhoneOtp({
        callerUid: 'uid_alice',
        idToken: 'tok_alice',
        rawPhone: '+8801711111111',
        code: '000000',
        profile: { displayName: 'Alice Rahman', username: 'alice_bd', discoverable: 'everyone' },
      }),
    /Incorrect verification code/
  );

  // Correct OTP verifies Alice
  const verifyAlice = await service.verifyPhoneOtp({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '+8801711111111',
    code: smsSender.lastCode,
    profile: { displayName: 'Alice Rahman', username: 'alice_bd', discoverable: 'everyone' },
  });
  assert.equal(verifyAlice.verified, true);
  assert.equal(verifyAlice.normalizedPhone, '+8801711111111');

  // Bob cannot hijack Alice's registered phone number (409 Conflict)
  await assert.rejects(
    () =>
      service.requestPhoneOtp({
        callerUid: 'uid_bob',
        idToken: 'tok_bob',
        rawPhone: '+8801711111111',
      }),
    /already registered to another PulseChat account/
  );

  // Register Bob (+8801822222222)
  await service.claimVerifiedPhone({
    callerUid: 'uid_bob',
    idToken: 'tok_bob',
    normalizedPhone: '+8801822222222',
    profile: {
      displayName: 'Bob Hasan',
      username: 'bob_dev',
      about: 'Building in Dhaka',
      discoverable: 'everyone',
    },
  });

  // Alice looks up Bob (registered) and an unregistered number (+8801933333333)
  const bobLookup = await service.lookupPhoneNumber({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '+880 1822-222222',
    origin: 'https://pulsechat.example',
    inviterName: 'Alice Rahman',
  });
  assert.equal(bobLookup.found, true);
  assert.equal(bobLookup.contact?.uid, 'uid_bob');
  assert.equal(bobLookup.contact?.username, 'bob_dev');

  const unregLookup = await service.lookupPhoneNumber({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '01933333333',
    defaultCountryCode: '+880',
    origin: 'https://pulsechat.example',
    inviterName: 'Alice Rahman',
  });
  assert.equal(unregLookup.found, false);
  assert.ok(unregLookup.invite?.inviteUrl.startsWith('https://pulsechat.example/?invite='));

  // Batch contact sync separates registered vs unregistered
  const syncResult = await service.syncContactsBatch({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    contacts: [
      { name: 'Bob Phone', phone: '01822222222' },
      { name: 'Unregistered Friend', phone: '+8801933333333' },
      { name: 'Invalid Entry', phone: '12' },
    ],
    defaultCountryCode: '+880',
    origin: 'https://pulsechat.example',
    inviterName: 'Alice Rahman',
  });
  assert.equal(syncResult.registered.length, 1);
  assert.equal(syncResult.registered[0].contact.uid, 'uid_bob');
  assert.equal(syncResult.unregistered.length, 1);
  assert.equal(syncResult.unregistered[0].normalizedPhone, '+8801933333333');
  assert.equal(syncResult.invalidCount, 1);

  // Privacy toggle: Bob sets discoverable = 'nobody' -> hidden from Alice
  await service.syncDirectoryProfile({
    callerUid: 'uid_bob',
    idToken: 'tok_bob',
    profile: { displayName: 'Bob Hasan', discoverable: 'nobody' },
  });
  const hiddenLookup = await service.lookupPhoneNumber({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '+8801822222222',
    origin: 'https://pulsechat.example',
  });
  assert.equal(hiddenLookup.found, false);

  // Restore discoverable = 'everyone', then Bob blocks Alice -> hidden from Alice
  await service.syncDirectoryProfile({
    callerUid: 'uid_bob',
    idToken: 'tok_bob',
    profile: { displayName: 'Bob Hasan', discoverable: 'everyone' },
  });
  await store.upsertDocumentWithServerTime('blocks', 'uid_bob_uid_alice', {
    blockerUid: 'uid_bob',
    blockedUid: 'uid_alice',
  });
  const blockedLookup = await service.lookupPhoneNumber({
    callerUid: 'uid_alice',
    idToken: 'tok_alice',
    rawPhone: '+8801822222222',
    origin: 'https://pulsechat.example',
  });
  assert.equal(blockedLookup.found, false);

  // Ensure phoneDirectory keys use HMAC-SHA256 keyed with PHONE_HASH_SALT and never store raw phone numbers
  const hashed1 = hashPhoneNumber('+8801711111111', 'test-salt');
  const hashed2 = hashPhoneNumber('+8801711111111', 'other-salt');
  assert.match(hashed1, /^[a-f0-9]{64}$/);
  assert.notEqual(hashed1, hashed2);
  assert.equal(await store.getDocument('phoneDirectory', '+8801711111111'), null);
});

test('accountDirectory enables Email and @Username discovery across non-phone users with privacy & blocking', async () => {
  const store = new InMemoryFirestoreStore();
  const service = new DirectoryService({ store, hashSalt: 'acct-salt' });

  await store.upsertDocumentWithServerTime('users', 'uid_google_a', {
    uid: 'uid_google_a',
    displayName: 'Tania Chowdhury',
    email: 'tania@example.com',
    username: 'tania_c',
    phoneDiscoverable: 'everyone',
  });
  await store.upsertDocumentWithServerTime('users', 'uid_email_b', {
    uid: 'uid_email_b',
    displayName: 'Imran Mahmud',
    email: 'Imran@Example.com',
    username: 'imran_dev',
    phoneDiscoverable: 'everyone',
  });

  const syncA = await service.syncAccountDirectory({
    callerUid: 'uid_google_a',
    idToken: 'tok_a',
    email: 'tania@example.com',
    profile: { displayName: 'Tania Chowdhury', username: '@tania_c', discoverable: 'everyone' },
  });
  const syncB = await service.syncAccountDirectory({
    callerUid: 'uid_email_b',
    idToken: 'tok_b',
    email: 'Imran@Example.com',
    profile: { displayName: 'Imran Mahmud', username: 'imran_dev', discoverable: 'everyone' },
  });
  assert.equal(syncA.syncedKeys, 2);
  assert.equal(syncB.syncedKeys, 2);

  // Lookup by case-insensitive email
  const byEmail = await service.lookupAccount({
    callerUid: 'uid_google_a',
    idToken: 'tok_a',
    identifier: 'imran@example.com',
    origin: 'https://pulsechat.example',
  });
  assert.equal(byEmail.found, true);
  assert.equal(byEmail.kind, 'email');
  assert.equal(byEmail.contact?.uid, 'uid_email_b');

  // Lookup by @username
  const byUsername = await service.lookupAccount({
    callerUid: 'uid_email_b',
    idToken: 'tok_b',
    identifier: '@tania_c',
    origin: 'https://pulsechat.example',
  });
  assert.equal(byUsername.found, true);
  assert.equal(byUsername.kind, 'username');
  assert.equal(byUsername.contact?.uid, 'uid_google_a');

  // Privacy toggle hides account from discovery
  await service.syncAccountDirectory({
    callerUid: 'uid_email_b',
    idToken: 'tok_b',
    email: 'imran@example.com',
    profile: { displayName: 'Imran Mahmud', username: 'imran_dev', discoverable: 'nobody' },
  });
  const hiddenEmail = await service.lookupAccount({
    callerUid: 'uid_google_a',
    idToken: 'tok_a',
    identifier: 'imran@example.com',
    origin: 'https://pulsechat.example',
  });
  assert.equal(hiddenEmail.found, false);

  // Raw email is never stored as a Firestore document ID
  assert.equal(await store.getDocument('accountDirectory', 'imran@example.com'), null);
});

