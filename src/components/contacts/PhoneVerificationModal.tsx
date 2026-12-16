import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Phone, ShieldCheck, X } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import type { DiscoverabilityMode, UserProfile } from '../../types/chat';
import { COUNTRY_CODES, normalizePhoneNumber } from '../../utils/phone';
import {
  bindFirebasePhoneToDirectory,
  requestPhoneVerificationOtp,
  verifyPhoneVerificationOtp,
} from '../../services/contactsApi';
import {
  createPhoneRecaptchaVerifier,
  linkFirebasePhoneOtp,
  refreshAuthToken,
  updateUserProfileSettings,
} from '../../services/firebaseClient';

interface PhoneVerificationModalProps {
  profile: UserProfile;
  onClose: () => void;
  onVerified: (updated: {
    phoneNormalized: string;
    phoneVerified: boolean;
    username?: string;
    discoverable: DiscoverabilityMode;
  }) => void;
}

export const PhoneVerificationModal: React.FC<PhoneVerificationModalProps> = ({
  profile,
  onClose,
  onVerified,
}) => {
  const [countryCode, setCountryCode] = useState('+880');
  const [phoneInput, setPhoneInput] = useState(profile.phoneNormalized || profile.phone || '');
  const [usernameInput, setUsernameInput] = useState(profile.username || '');
  const [discoverable, setDiscoverable] = useState<DiscoverabilityMode>(
    profile.phoneDiscoverable ?? 'everyone'
  );
  const [otpCode, setOtpCode] = useState('');
  const [step, setStep] = useState<'enter' | 'otp' | 'done'>('enter');
  const [savedAsVerified, setSavedAsVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [firebaseConfirmation, setFirebaseConfirmation] = useState<ConfirmationResult | null>(null);

  useEffect(() => {
    setErrorMsg(null);
  }, [phoneInput, otpCode]);

  const cleanUsernameValue = () =>
    usernameInput
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._]/g, '')
      .slice(0, 32);

  const handleSaveUnverified = async () => {
    const normalized = normalizePhoneNumber(phoneInput, countryCode);
    if (!normalized) {
      setErrorMsg('Please enter a valid international phone number (e.g. +880 1712-345678).');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const cleanUsername = cleanUsernameValue();
      if (profile.uid && profile.uid !== 'preview_user') {
        await updateUserProfileSettings(profile.uid, {
          phone: normalized,
          phoneNormalized: normalized,
          phoneVerified: false,
          phoneDiscoverable: discoverable,
          ...(cleanUsername ? { username: cleanUsername } : {}),
        });
      }
      setSavedAsVerified(false);
      setStep('done');
      onVerified({
        phoneNormalized: normalized,
        phoneVerified: false,
        username: cleanUsername || undefined,
        discoverable,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save phone number.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(phoneInput, countryCode);
    if (!normalized) {
      setErrorMsg('Please enter a valid international phone number (e.g. +880 1700-000001).');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      // Check duplicate registration + optional Twilio gateway if server happens to have it
      const serverResp = await requestPhoneVerificationOtp(normalized, countryCode);
      if (serverResp.sent) {
        setFirebaseConfirmation(null);
        setStatusMsg(serverResp.message);
        setStep('otp');
        return;
      }

      // Free development & Firebase Auth flow (supports Firebase Console test phone numbers)
      const verifier = createPhoneRecaptchaVerifier('pulsechat-link-recaptcha');
      const confirmation = await linkFirebasePhoneOtp(normalized, verifier);
      setFirebaseConfirmation(confirmation);
      setStatusMsg(
        `Firebase Phone Auth ready for ${normalized}. Enter the 6-digit Firebase verification code (or configured Firebase test code).`
      );
      setStep('otp');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start phone verification.';
      if (msg.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          'Phone verification requires enabling Phone Auth in Firebase Console (Authentication -> Sign-in method -> Phone). You can still save the number as UNVERIFIED below without SMS cost.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(phoneInput, countryCode);
    if (!normalized) {
      setErrorMsg('Invalid phone number.');
      return;
    }
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const cleanUsername = cleanUsernameValue();

      if (firebaseConfirmation) {
        await firebaseConfirmation.confirm(cleanCode);
        await refreshAuthToken();
        await bindFirebasePhoneToDirectory({
          displayName: profile.displayName,
          username: cleanUsername,
          photoURL: profile.photoURL,
          about: profile.about,
          discoverable,
        });
      } else {
        await verifyPhoneVerificationOtp({
          phone: normalized,
          defaultCountryCode: countryCode,
          code: cleanCode,
          displayName: profile.displayName,
          username: cleanUsername,
          photoURL: profile.photoURL,
          about: profile.about,
          discoverable,
        });
      }

      await updateUserProfileSettings(profile.uid, {
        phone: normalized,
        phoneNormalized: normalized,
        phoneVerified: true,
        phoneDiscoverable: discoverable,
        ...(cleanUsername ? { username: cleanUsername } : {}),
      });

      setSavedAsVerified(true);
      setStep('done');
      onVerified({
        phoneNormalized: normalized,
        phoneVerified: true,
        username: cleanUsername || undefined,
        discoverable,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#202c33] rounded-xl shadow-2xl overflow-hidden border border-[#e9edef] dark:border-[#2a3942]">
        <div className="bg-[#008069] dark:bg-[#202c33] text-white px-5 py-4 flex items-center justify-between border-b border-black/10 dark:border-[#2a3942]">
          <div className="flex items-center gap-2.5">
            <Phone className="w-5 h-5" />
            <h3 className="text-[16px] font-semibold">Phone Number &amp; Verification</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/15"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div id="pulsechat-link-recaptcha" />

          {step === 'done' ? (
            <div className="py-4 text-center space-y-3">
              {savedAsVerified ? (
                <>
                  <CheckCircle2 className="w-12 h-12 text-[#00a884] mx-auto" />
                  <p className="text-[16px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                    Phone Number Verified
                  </p>
                  <p className="text-[13px] text-[#54656f] dark:text-[#8696a0]">
                    Your verified phone number is registered using HMAC hashing and protected by your discoverability setting ({discoverable}).
                  </p>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
                  <p className="text-[16px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                    Phone Number Saved (UNVERIFIED)
                  </p>
                  <p className="text-[13px] text-[#54656f] dark:text-[#8696a0]">
                    Your number was saved to your profile with status <strong>UNVERIFIED</strong>. It will not appear in phone search until verified with Firebase Phone Auth.
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-lg bg-[#00a884] hover:bg-[#008f6f] text-white font-medium text-[14px]"
              >
                Done
              </button>
            </div>
          ) : step === 'enter' ? (
            <form onSubmit={handleSendOtp} className="space-y-3.5">
              {profile.phoneNormalized && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#f0f2f5] dark:bg-[#111b21] text-[12.5px]">
                  <span className="font-mono text-[#111b21] dark:text-[#e9edef]">
                    {profile.phoneNormalized}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                      profile.phoneVerified
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {profile.phoneVerified ? 'VERIFIED' : 'UNVERIFIED'}
                  </span>
                </div>
              )}

              <p className="text-[12.5px] text-[#54656f] dark:text-[#8696a0]">
                Verify using Firebase Phone Auth (supports free official test numbers configured in Firebase Console — no paid SMS needed) or save as <strong>UNVERIFIED</strong> on your profile.
              </p>

              <div className="grid grid-cols-12 gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="col-span-5 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-[#f0f2f5] dark:bg-[#2a3942] px-2.5 py-2.5 text-[13px] text-[#111b21] dark:text-[#e9edef] outline-none"
                  aria-label="Country code"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.iso} value={c.code}>
                      {c.code} {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="1700-000001"
                  className="col-span-7 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#2a3942] px-3 py-2.5 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                  Public Username (optional)
                </label>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. hemel_bd"
                  className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#2a3942] px-3 py-2 text-[14px] text-[#111b21] dark:text-[#e9edef] outline-none focus:border-[#00a884]"
                />
              </div>

              <div className="bg-[#f0f2f5] dark:bg-[#111b21] rounded-lg p-3 space-y-1.5">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                  <ShieldCheck className="w-4 h-4 text-[#00a884]" />
                  <span>Phone Number Discoverability</span>
                </div>
                <select
                  value={discoverable}
                  onChange={(e) => setDiscoverable(e.target.value as DiscoverabilityMode)}
                  className="w-full rounded-md border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] px-2.5 py-2 text-[13px] text-[#111b21] dark:text-[#e9edef] outline-none"
                >
                  <option value="everyone">Everyone on PulseChat can find me by number</option>
                  <option value="nobody">Nobody (Hide my account from phone search)</option>
                </select>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-[12px] text-red-700 dark:text-red-200">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-60 text-white font-medium text-[14px]"
                >
                  {loading ? 'Starting Verification...' : 'Verify with Firebase Phone Auth'}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSaveUnverified()}
                  className="w-full py-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] hover:bg-black/5 dark:hover:bg-white/5 text-[#111b21] dark:text-[#e9edef] font-medium text-[13px]"
                >
                  Save to Profile (UNVERIFIED · No SMS)
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3.5">
              {statusMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-[12.5px] text-emerald-800 dark:text-emerald-200">
                  {statusMsg}
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                  Enter 6-Digit Firebase Code
                </label>
                <div className="flex items-center gap-2 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#2a3942] px-3 py-2.5">
                  <Lock className="w-4 h-4 text-[#54656f] dark:text-[#8696a0]" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full bg-transparent text-[18px] tracking-[0.35em] font-mono text-[#111b21] dark:text-[#e9edef] outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-[12px] text-red-700 dark:text-red-200">
                  {errorMsg}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('enter')}
                  className="flex-1 py-2.5 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] text-[13px] font-medium text-[#111b21] dark:text-[#e9edef]"
                >
                  Change Number
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-lg bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-60 text-white font-medium text-[14px]"
                >
                  {loading ? 'Verifying...' : 'Verify & Save'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
