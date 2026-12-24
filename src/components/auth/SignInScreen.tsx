import { useState } from 'react';
import { Lock, Mail, Monitor, Phone, Smartphone } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { PulseChatLogo, CortexAiIcon } from '../shared/WhatsAppAssets';
import { COUNTRY_CODES, normalizePhoneNumber } from '../../utils/phone';
import {
  createPhoneRecaptchaVerifier,
  registerWithEmailPassword,
  sendFirebasePhoneSignInOtp,
  signInWithEmailPassword,
} from '../../services/firebaseClient';
import {
  extractFirebaseAuthCode,
  formatEmailAuthError,
} from '../../utils/authErrors';

interface SignInScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onPhoneVerifiedSignIn?: (normalizedPhone: string) => Promise<void>;
  onEnterPreview: () => void;
  onClearAuthError?: () => void;
  authError: string | null;
}

export function SignInScreen({
  onGoogleSignIn,
  onPhoneVerifiedSignIn,
  onEnterPreview,
  onClearAuthError,
  authError,
}: SignInScreenProps) {
  const [authTab, setAuthTab] = useState<'email' | 'google' | 'phone'>('email');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const switchAuthTab = (tab: 'email' | 'google' | 'phone') => {
    setAuthTab(tab);
    setEmailError(null);
    setPhoneError(null);
    setEmailProviderDisabled(false);
    onClearAuthError?.();
  };

  // Phone OTP Sign-In state (Firebase Phone Auth — supports free Firebase Console test numbers)
  const [countryCode, setCountryCode] = useState('+880');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneStatus, setPhoneStatus] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailProviderDisabled(false);
    onClearAuthError?.();
    const email = emailInput.trim();
    if (!email || !email.includes('@')) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    if (passwordInput.length < 6) {
      setEmailError('Password must be at least 6 characters long.');
      return;
    }
    if (emailMode === 'signup' && !displayName.trim()) {
      setEmailError('Please enter your display name.');
      return;
    }

    setSigningIn(true);
    try {
      if (emailMode === 'signup') {
        await registerWithEmailPassword(displayName, email, passwordInput);
      } else {
        await signInWithEmailPassword(email, passwordInput);
      }
    } catch (err) {
      const code = extractFirebaseAuthCode(err);
      if (code === 'auth/operation-not-allowed') {
        setEmailProviderDisabled(true);
      }
      setEmailError(formatEmailAuthError(err, emailMode));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    setPhoneStatus(null);
    const normalized = normalizePhoneNumber(phoneInput, countryCode);
    if (!normalized) {
      setPhoneError('Enter a valid international phone number (e.g. +880 1712-345678).');
      return;
    }

    setSigningIn(true);
    try {
      const verifier = createPhoneRecaptchaVerifier('pulsechat-signin-recaptcha');
      const res = await sendFirebasePhoneSignInOtp(normalized, verifier);
      setConfirmation(res);
      setPhoneStatus(
        `Verification challenge ready for ${normalized}. Enter the 6-digit Firebase verification code (or your configured Firebase Console test code).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start Firebase phone verification.';
      if (msg.includes('auth/operation-not-allowed')) {
        setPhoneError(
          'Phone Sign-In requires enabling the Phone provider in Firebase Console (Authentication -> Sign-in method -> Phone).'
        );
      } else {
        setPhoneError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleConfirmPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    const clean = otpCode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setPhoneError('Enter the 6-digit OTP code from Firebase.');
      return;
    }

    setSigningIn(true);
    setPhoneError(null);
    try {
      const cred = await confirmation.confirm(clean);
      const phoneNum = cred.user.phoneNumber || normalizePhoneNumber(phoneInput, countryCode) || '';
      if (onPhoneVerifiedSignIn && phoneNum) {
        await onPhoneVerifiedSignIn(phoneNum);
      }
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eae6df] dark:bg-[#111b21] flex flex-col relative overflow-x-hidden">
      <div id="pulsechat-signin-recaptcha" />

      {/* Authentic WhatsApp Web top green band */}
      <div className="h-[222px] bg-[#00a884] w-full shrink-0">
        <div className="max-w-[1000px] mx-auto px-6 pt-7 flex items-center gap-3">
          <PulseChatLogo size={38} />
          <span className="text-white font-semibold text-sm tracking-wide uppercase">
            PulseChat
          </span>
        </div>
      </div>

      {/* Main White Card */}
      <div className="flex-1 flex items-start justify-center px-4 -mt-[126px] pb-10">
        <div className="w-full max-w-[920px] bg-white dark:bg-[#202c33] rounded-sm shadow-[0_17px_50px_0_rgba(11,20,26,0.19),0_12px_15px_0_rgba(11,20,26,0.24)] p-8 md:p-12">
          <div className="flex flex-col md:flex-row gap-10 items-start justify-between">
            <div className="flex-1 space-y-5">
              <h1 className="text-[28px] font-light text-[#41525d] dark:text-[#e9edef] leading-tight">
                Use PulseChat on Web, Android &amp; iPhone
              </h1>

              {/* Sign-in Method Tabs */}
              <div className="inline-flex flex-wrap rounded-lg bg-[#f0f2f5] dark:bg-[#111b21] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => switchAuthTab('email')}
                  className={`px-3.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors flex items-center gap-1.5 ${
                    authTab === 'email'
                      ? 'bg-white dark:bg-[#202c33] text-[#008069] dark:text-[#00a884] shadow-xs'
                      : 'text-[#54656f] dark:text-[#8696a0]'
                  }`}
                >
                  <Mail size={14} />
                  <span>Email &amp; Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthTab('google')}
                  className={`px-3.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors ${
                    authTab === 'google'
                      ? 'bg-white dark:bg-[#202c33] text-[#008069] dark:text-[#00a884] shadow-xs'
                      : 'text-[#54656f] dark:text-[#8696a0]'
                  }`}
                >
                  Google Account
                </button>
                <button
                  type="button"
                  onClick={() => switchAuthTab('phone')}
                  className={`px-3.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors flex items-center gap-1.5 ${
                    authTab === 'phone'
                      ? 'bg-white dark:bg-[#202c33] text-[#008069] dark:text-[#00a884] shadow-xs'
                      : 'text-[#54656f] dark:text-[#8696a0]'
                  }`}
                >
                  <Phone size={14} />
                  <span>Phone (Test / SMS)</span>
                </button>
              </div>

              {authTab === 'email' ? (
                <form onSubmit={handleEmailSubmit} className="space-y-3.5 max-w-md">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#54656f] dark:text-[#aebac1]">
                      {emailMode === 'signin'
                        ? 'Sign in with email & password (no SMS cost)'
                        : 'Create a free PulseChat account'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                        setEmailError(null);
                        setEmailProviderDisabled(false);
                      }}
                      className="font-semibold text-[#008069] dark:text-[#00a884] hover:underline"
                    >
                      {emailMode === 'signin' ? 'Create Account' : 'Have an account? Sign In'}
                    </button>
                  </div>

                  {emailMode === 'signup' && (
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Full name (e.g. Arif Rahman)"
                      className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] px-3 py-2.5 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                    />
                  )}

                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Email address"
                    className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] px-3 py-2.5 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                  />

                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Password (min. 6 characters)"
                    className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] px-3 py-2.5 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                  />

                  {emailError && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 space-y-2"
                    >
                      <p>{emailError}</p>
                      {emailProviderDisabled && (
                        <button
                          type="button"
                          onClick={() => switchAuthTab('google')}
                          className="font-semibold underline text-[#008069] dark:text-[#00a884] cursor-pointer"
                        >
                          Use Google Account instead
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={signingIn}
                      className="px-6 py-2.5 rounded-full bg-[#00a884] hover:bg-[#008f6f] text-white font-medium text-[14px] disabled:opacity-60 cursor-pointer"
                    >
                      {signingIn
                        ? 'Please wait...'
                        : emailMode === 'signup'
                          ? 'Create Free Account'
                          : 'Sign In'}
                    </button>
                    <button
                      type="button"
                      onClick={onEnterPreview}
                      className="px-4 py-2 rounded-full text-[13.5px] font-medium text-[#008069] dark:text-[#00a884] hover:bg-[#f0f2f5] dark:hover:bg-[#2a3942]"
                    >
                      Preview UI
                    </button>
                  </div>

                  <p className="text-[12px] text-[#667781] dark:text-[#8696a0]">
                    You can add an optional phone number inside Settings (marked <strong>UNVERIFIED</strong> until verified with Firebase Phone Auth).
                  </p>
                </form>
              ) : authTab === 'google' ? (
                <>
                  <ol className="space-y-3 text-[16px] text-[#3b4a54] dark:text-[#aebac1] leading-relaxed list-decimal pl-5">
                    <li>Sign in with Google or Email &amp; Password — no paid SMS provider required.</li>
                    <li>Add a phone number or verify with official Firebase test numbers for contact discovery.</li>
                    <li>Use <strong>Cortex AI</strong> in Bengali or English with Samsung Note7 TouchWiz emojis.</li>
                  </ol>

                  {authError && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
                    >
                      {authError}
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={handleGoogleClick}
                      disabled={signingIn}
                      className="inline-flex items-center gap-3 px-6 py-3 rounded-full bg-[#00a884] hover:bg-[#008f6f] text-white font-medium text-[15px] shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#ffffff"
                          d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                        />
                      </svg>
                      <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onEnterPreview}
                      className="px-4 py-2.5 rounded-full text-[14px] font-medium text-[#008069] dark:text-[#00a884] hover:bg-[#f0f2f5] dark:hover:bg-[#2a3942] transition-colors cursor-pointer"
                    >
                      Preview UI without signing in
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-2.5 rounded-lg bg-[#f0f2f5] dark:bg-[#111b21] text-[12.5px] text-[#54656f] dark:text-[#aebac1]">
                    <strong>Free Development Testing:</strong> Use fictional test phone numbers &amp; 6-digit codes configured in Firebase Console (<em>Authentication &rarr; Sign-in method &rarr; Phone &rarr; Phone numbers for testing</em>). No SMS charges apply.
                  </div>

                  {!confirmation ? (
                    <form onSubmit={handleSendPhoneOtp} className="space-y-3 max-w-md">
                      <div className="flex gap-2">
                        <select
                          value={countryCode}
                          onChange={(e) => setCountryCode(e.target.value)}
                          className="w-[140px] rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-[#f0f2f5] dark:bg-[#111b21] px-2.5 py-2.5 text-[13px] text-[#111b21] dark:text-[#e9edef] outline-none"
                          aria-label="Country code"
                        >
                          {COUNTRY_CODES.map((c) => (
                            <option key={c.iso} value={c.code}>
                              {c.code} {c.iso} ({c.name})
                            </option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          value={phoneInput}
                          onChange={(e) => setPhoneInput(e.target.value)}
                          placeholder="1700-000001"
                          className="flex-1 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] px-3 py-2.5 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                        />
                      </div>

                      {phoneError && (
                        <div className="p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                          {phoneError}
                        </div>
                      )}

                      <div className="flex items-center gap-3">
                        <button
                          type="submit"
                          disabled={signingIn}
                          className="px-6 py-2.5 rounded-full bg-[#00a884] hover:bg-[#008f6f] text-white font-medium text-[14px] disabled:opacity-60"
                        >
                          {signingIn ? 'Starting...' : 'Verify Phone Number'}
                        </button>
                        <button
                          type="button"
                          onClick={onEnterPreview}
                          className="px-4 py-2 rounded-full text-[13.5px] font-medium text-[#008069] dark:text-[#00a884] hover:bg-[#f0f2f5]"
                        >
                          Preview UI
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmPhoneOtp} className="space-y-3 max-w-md">
                      {phoneStatus && (
                        <div className="p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300">
                          {phoneStatus}
                        </div>
                      )}
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit Firebase code"
                        className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#111b21] px-3 py-2.5 text-[16px] tracking-[0.25em] font-mono outline-none focus:border-[#00a884]"
                      />
                      {phoneError && (
                        <div className="p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                          {phoneError}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmation(null)}
                          className="px-4 py-2 rounded-full border border-[#d1d7db] dark:border-[#3b4a54] text-[13px]"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={signingIn}
                          className="px-6 py-2 rounded-full bg-[#00a884] text-white text-[14px] font-medium disabled:opacity-60"
                        >
                          {signingIn ? 'Verifying...' : 'Verify & Sign In'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Right visual card matching WhatsApp Web QR panel */}
            <div className="w-full md:w-[270px] shrink-0 border border-[#e9edef] dark:border-[#2a3942] rounded-lg p-6 bg-[#f8f9fa] dark:bg-[#111b21] flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 rounded-full bg-white dark:bg-[#202c33] shadow-sm flex items-center justify-center">
                <CortexAiIcon size={38} />
              </div>
              <div className="space-y-1">
                <div className="text-[15px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                  Cortex AI Included
                </div>
                <p className="text-[13px] text-[#667781] dark:text-[#8696a0]">
                  Bilingual Bengali &amp; English reasoning, live web search, image generation, and PDF/image analysis.
                </p>
              </div>
              <div className="w-full pt-3 border-t border-[#e9edef] dark:border-[#2a3942] flex items-center justify-around text-[12px] text-[#667781] dark:text-[#8696a0]">
                <span className="flex items-center gap-1.5">
                  <Monitor size={14} /> Web
                </span>
                <span className="flex items-center gap-1.5">
                  <Smartphone size={14} /> Android
                </span>
                <span className="flex items-center gap-1.5">
                  <Smartphone size={14} /> iPhone
                </span>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#e9edef] dark:border-[#2a3942] flex items-center justify-center gap-2 text-[13px] text-[#8696a0]">
            <Lock size={13} />
            <span>Personal messages and Cortex AI history are private to your account</span>
          </div>
        </div>
      </div>
    </div>
  );
}
