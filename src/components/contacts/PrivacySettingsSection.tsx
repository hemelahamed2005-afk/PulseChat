import React, { useState } from 'react';
import { Ban, CheckCircle2, Phone, ShieldCheck } from 'lucide-react';
import type { BlockedUser, DiscoverabilityMode, UserProfile } from '../../types/chat';
import { StorageSettingsSection } from '../settings/StorageSettingsSection';

interface PrivacySettingsSectionProps {
  profile: UserProfile;
  blockedUsers: BlockedUser[];
  variant: 'web' | 'android' | 'ios';
  onOpenPhoneVerify: () => void;
  onUpdatePrivacy: (updates: {
    username?: string;
    phoneDiscoverable?: DiscoverabilityMode;
  }) => Promise<void>;
  onUnblock: (blockedUid: string, blockedName: string) => Promise<void>;
}

export const PrivacySettingsSection: React.FC<PrivacySettingsSectionProps> = ({
  profile,
  blockedUsers,
  variant,
  onOpenPhoneVerify,
  onUpdatePrivacy,
  onUnblock,
}) => {
  const [username, setUsername] = useState(profile.username || '');
  const [saving, setSaving] = useState(false);

  const handleSaveUsername = async () => {
    setSaving(true);
    try {
      await onUpdatePrivacy({ username });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={variant === 'ios' ? 'bg-white dark:bg-[#1c1c1e] rounded-xl divide-y divide-[#e5e5ea] dark:divide-[#2c2c2e] overflow-hidden' : 'divide-y divide-[#f0f2f5] dark:divide-[#202c33]'}>
      {/* Phone Number & Verification */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Phone size={18} className={variant === 'ios' ? 'text-[#007aff] shrink-0' : 'text-[#008069] dark:text-[#00a884] shrink-0'} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[14.5px] font-medium">Phone Number</span>
                {profile.phoneNormalized && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                      profile.phoneVerified
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {profile.phoneVerified ? 'VERIFIED' : 'UNVERIFIED'}
                  </span>
                )}
              </div>
              <div className="text-[12.5px] text-[#667781] dark:text-[#8696a0] truncate">
                {profile.phoneNormalized
                  ? profile.phoneNormalized
                  : 'No phone number added yet'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPhoneVerify}
            className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium flex items-center gap-1 cursor-pointer shrink-0 ${
              variant === 'ios'
                ? 'bg-[#007aff]/10 text-[#007aff]'
                : 'bg-[#e7fce3] dark:bg-[#0a332c] text-[#008069] dark:text-[#00a884]'
            }`}
          >
            {profile.phoneVerified && <CheckCircle2 size={13} />}
            <span>
              {profile.phoneVerified
                ? 'Change'
                : profile.phoneNormalized
                  ? 'Verify'
                  : 'Add / Verify'}
            </span>
          </button>
        </div>

        {profile.phoneNormalized && !profile.phoneVerified && (
          <p className="text-[11.5px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1.5 rounded-md">
            This number is marked UNVERIFIED and is hidden from contact discovery until verified via Firebase Phone Auth.
          </p>
        )}

        {/* Public Username */}
        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Public username (optional)"
            className="flex-1 rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-[#f7f8fa] dark:bg-[#202c33] px-2.5 py-1.5 text-[13px] outline-none"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveUsername()}
            className="px-3 py-1.5 rounded-lg bg-[#00a884] text-white text-[12px] font-medium cursor-pointer"
          >
            {saving ? '...' : 'Set'}
          </button>
        </div>
      </div>

      {/* Phone Number Discoverability */}
      <div className="p-4 space-y-2">
        <div className="flex items-center gap-2 text-[14.5px] font-medium">
          <ShieldCheck size={18} className={variant === 'ios' ? 'text-[#007aff]' : 'text-[#008069] dark:text-[#00a884]'} />
          <span>Phone Discoverability</span>
        </div>
        <select
          value={profile.phoneDiscoverable ?? 'everyone'}
          onChange={(e) =>
            void onUpdatePrivacy({ phoneDiscoverable: e.target.value as DiscoverabilityMode })
          }
          data-testid="discoverability-select"
          className="w-full rounded-lg border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#202c33] px-2.5 py-2 text-[13px] outline-none"
        >
          <option value="everyone">Everyone can find me by phone number</option>
          <option value="nobody">Nobody (Hide my number from search)</option>
        </select>
      </div>

      {/* Blocked Contacts */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[14.5px] font-medium">
            <Ban size={17} className="text-red-500" />
            <span>Blocked Contacts ({blockedUsers.length})</span>
          </div>
        </div>
        {blockedUsers.length === 0 ? (
          <p className="text-[12.5px] text-[#667781] dark:text-[#8696a0]">
            No blocked contacts.
          </p>
        ) : (
          <div className="space-y-1.5">
            {blockedUsers.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-[#f7f8fa] dark:bg-[#202c33] text-[13px]"
              >
                <span className="truncate">{b.blockedName}</span>
                <button
                  type="button"
                  onClick={() => void onUnblock(b.blockedUid, b.blockedName)}
                  className="text-[12px] font-medium text-[#008069] dark:text-[#00a884] hover:underline shrink-0"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Storage & Cache */}
      <StorageSettingsSection variant={variant} />
    </div>
  );
};
