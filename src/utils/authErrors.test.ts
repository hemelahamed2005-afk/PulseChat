import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAuthRuntimePlatform,
  extractFirebaseAuthCode,
  formatEmailAuthError,
  formatGoogleSignInError,
  shouldUseNativeAndroidGoogleSignIn,
} from './authErrors';

test('extractFirebaseAuthCode extracts codes from objects and Firebase error strings', () => {
  assert.equal(extractFirebaseAuthCode({ code: 'auth/unauthorized-domain' }), 'auth/unauthorized-domain');
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/operation-not-allowed).')),
    'auth/operation-not-allowed'
  );
  assert.equal(extractFirebaseAuthCode({ code: 'GOOGLE_AUTH_CANCELLED' }), 'GOOGLE_AUTH_CANCELLED');
  assert.equal(extractFirebaseAuthCode(new Error('Unknown error')), null);
});

test('shouldUseNativeAndroidGoogleSignIn only activates on native Capacitor Android', () => {
  assert.equal(shouldUseNativeAndroidGoogleSignIn(undefined), false);
  assert.equal(
    shouldUseNativeAndroidGoogleSignIn({ isNativePlatform: () => false, getPlatform: () => 'web' }),
    false
  );
  assert.equal(
    shouldUseNativeAndroidGoogleSignIn({ isNativePlatform: () => true, getPlatform: () => 'ios' }),
    false
  );
  assert.equal(
    shouldUseNativeAndroidGoogleSignIn({ isNativePlatform: () => true, getPlatform: () => 'android' }),
    true
  );
});

test('detectAuthRuntimePlatform identifies android, ios, electron, and web cleanly', () => {
  assert.equal(
    detectAuthRuntimePlatform({
      capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
    }),
    'android'
  );
  assert.equal(
    detectAuthRuntimePlatform({ electronPlatform: 'electron' }),
    'electron'
  );
  assert.equal(
    detectAuthRuntimePlatform({ userAgent: 'Mozilla/5.0 Chrome/130' }),
    'web'
  );
});

test('formatGoogleSignInError handles auth/unauthorized-domain distinctly for web, android, and electron', () => {
  const webErr = formatGoogleSignInError(
    { code: 'auth/unauthorized-domain' },
    { origin: 'https://pulsechat-xu9f.onrender.com', platform: 'web' }
  );
  assert.match(webErr, /pulsechat-xu9f\.onrender\.com/);
  assert.match(webErr, /Authorized domains/);

  const androidErr = formatGoogleSignInError(
    { code: 'auth/unauthorized-domain' },
    { origin: 'https://localhost', platform: 'android' }
  );
  assert.match(androidErr, /do not add com\.pulsechat\.app/i);
  assert.match(androidErr, /Credential Manager/);

  const electronErr = formatGoogleSignInError(
    { code: 'ELECTRON_HOSTED_REQUIRED' },
    { origin: 'app://pulsechat', platform: 'electron' }
  );
  assert.match(electronErr, /app:\/\//);

  const shaErr = formatGoogleSignInError({ code: 'GOOGLE_AUTH_CONFIG_ERROR' }, { platform: 'android' });
  assert.match(shaErr, /SHA-1/);
  assert.match(shaErr, /com\.pulsechat\.app/);
});

test('formatEmailAuthError clearly reports disabled provider and never falsely reports success', () => {
  const signupDisabled = formatEmailAuthError(
    new Error('Firebase: Error (auth/operation-not-allowed).'),
    'signup'
  );
  assert.match(signupDisabled, /did not complete/i);
  assert.match(signupDisabled, /Email\/Password/);
  assert.match(signupDisabled, /Sign-in method/);

  const signinDisabled = formatEmailAuthError(
    { code: 'auth/operation-not-allowed' },
    'signin'
  );
  assert.match(signinDisabled, /Sign-in did not complete/i);

  assert.match(
    formatEmailAuthError({ code: 'auth/email-already-in-use' }, 'signup'),
    /already exists/i
  );
  assert.match(
    formatEmailAuthError({ code: 'auth/invalid-credential' }, 'signin'),
    /incorrect email address or password/i
  );
  assert.match(
    formatEmailAuthError({ code: 'auth/weak-password' }, 'signup'),
    /at least 6 characters/i
  );
  assert.match(
    formatEmailAuthError({ code: 'auth/unauthorized-domain' }, 'signin'),
    /Authorized domains/i
  );
});
