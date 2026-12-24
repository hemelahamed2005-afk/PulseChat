export type AuthRuntimePlatform = 'web' | 'android' | 'ios' | 'electron';

export interface CapacitorGoogleAuthResult {
  idToken?: string;
  rawNonce?: string;
  email?: string;
  displayName?: string;
  photoUrl?: string | null;
}

export interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    PulseChatGoogleAuth?: {
      signIn: (options: { serverClientId: string }) => Promise<CapacitorGoogleAuthResult>;
      signOut: () => Promise<void>;
    };
  };
}

export function shouldUseNativeAndroidGoogleSignIn(cap?: CapacitorLike | null): boolean {
  return cap?.isNativePlatform?.() === true && cap?.getPlatform?.() === 'android';
}

export function detectAuthRuntimePlatform(params?: {
  capacitor?: CapacitorLike | null;
  electronPlatform?: string | null;
  userAgent?: string;
}): AuthRuntimePlatform {
  const cap = params?.capacitor;
  if (cap?.isNativePlatform?.() === true) {
    const plat = (cap.getPlatform?.() || '').toLowerCase();
    if (plat === 'android') return 'android';
    if (plat === 'ios') return 'ios';
  }
  if (params?.electronPlatform === 'electron' || /\bElectron\//i.test(params?.userAgent || '')) {
    return 'electron';
  }
  return 'web';
}

export function extractFirebaseAuthCode(error: unknown): string | null {
  if (!error) return null;
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.trim();
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  const firebaseMatch = message.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (firebaseMatch) {
    return firebaseMatch[1].toLowerCase();
  }
  const bareMatch = message.match(/\b(auth\/[a-z0-9-]+)\b/i);
  if (bareMatch) {
    return bareMatch[1].toLowerCase();
  }
  return null;
}

function extractSafeHostname(originOrUrl?: string | null): string | null {
  if (!originOrUrl || typeof originOrUrl !== 'string') return null;
  const trimmed = originOrUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.hostname;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatGoogleSignInError(
  error: unknown,
  context?: { origin?: string; platform?: AuthRuntimePlatform }
): string {
  const code = extractFirebaseAuthCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error || 'Google Sign-In failed.');
  const platform = context?.platform ?? 'web';
  const hostname = extractSafeHostname(context?.origin);

  switch (code) {
    case 'ELECTRON_HOSTED_REQUIRED':
      return (
        'Google Sign-In cannot run from the local app:// desktop origin. ' +
        'Launch PulseChat desktop connected to your deployed HTTPS URL (for example https://pulsechat-xu9f.onrender.com) ' +
        'or sign in with Email & Password.'
      );
    case 'NATIVE_GOOGLE_AUTH_UNAVAILABLE':
      return (
        'Native Android Google Sign-In is unavailable in this APK build. ' +
        'Rebuild the Android APK with the updated Capacitor project so PulseChatGoogleAuthPlugin is included.'
      );
    case 'GOOGLE_AUTH_CANCELLED':
      return 'Google Sign-In was cancelled before completing.';
    case 'GOOGLE_AUTH_CONFIG_ERROR':
      return (
        'Android Google Sign-In is not fully configured in Firebase Console yet. ' +
        'Register Android app package com.pulsechat.app with your APK SHA-1 fingerprint, enable Google Sign-In, ' +
        'and add google-services.json under android/app/.'
      );
    case 'GOOGLE_AUTH_NO_CREDENTIAL':
      return (
        'No Google account credential was available on this device. ' +
        'Confirm a Google account is signed in on Android and that com.pulsechat.app + SHA-1 fingerprint are registered in Firebase Console.'
      );
    case 'GOOGLE_AUTH_FAILED':
      return rawMessage || 'Native Google Sign-In failed on Android.';
    case 'auth/unauthorized-domain':
      if (platform === 'android') {
        return (
          'This Android build attempted web-based Google Sign-In from an unauthorized origin. ' +
          'Rebuild the APK to use native Android Credential Manager Sign-In (do not add com.pulsechat.app as a Firebase authorized web domain).'
        );
      }
      if (platform === 'electron') {
        return (
          'Google Sign-In is blocked for this desktop origin. ' +
          'Connect the desktop app to your authorized HTTPS web domain (for example pulsechat-xu9f.onrender.com) ' +
          'and confirm that domain is listed in Firebase Console -> Authentication -> Settings -> Authorized domains.'
        );
      }
      return hostname
        ? `Domain "${hostname}" is not authorized for Google Sign-In in Firebase Authentication. Add "${hostname}" in Firebase Console -> Authentication -> Settings -> Authorized domains.`
        : 'This domain is not authorized for Google Sign-In in Firebase Authentication. Add your deployed domain (for example pulsechat-xu9f.onrender.com) in Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Console. Enable it under Authentication -> Sign-in method -> Google -> Enable -> Save.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In popup was closed before finishing.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method (such as Email & Password). Sign in with that method first.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google/Firebase Authentication. Check your internet connection and try again.';
    case 'auth/invalid-credential':
      return 'Google authentication token could not be verified by Firebase. Verify that your Android OAuth client and Web Client ID belong to the same Firebase project.';
    default:
      return rawMessage || 'Google Sign-In failed.';
  }
}

export function formatEmailAuthError(error: unknown, mode: 'signin' | 'signup'): string {
  const code = extractFirebaseAuthCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error || 'Email authentication failed.');
  const actionLabel = mode === 'signup' ? 'Account creation' : 'Sign-in';

  switch (code) {
    case 'auth/operation-not-allowed':
      return (
        `${actionLabel} did not complete: Email/Password sign-in is not yet enabled in Firebase Console. ` +
        'Go to Firebase Console -> Authentication -> Sign-in method -> Email/Password -> Enable -> Save, then try again.'
      );
    case 'auth/email-already-in-use':
      return 'Registration did not complete: an account with this email already exists. Switch to Sign In.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Sign-in failed: incorrect email address or password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters (a longer mix of letters and numbers is recommended).';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
    case 'auth/unauthorized-domain':
      return (
        'This site domain is not listed under Firebase Authorized domains. ' +
        'Add your deployed hostname (for example pulsechat-xu9f.onrender.com) in Firebase Console -> Authentication -> Settings -> Authorized domains.'
      );
    default:
      return `${actionLabel} failed: ${rawMessage}`;
  }
}
