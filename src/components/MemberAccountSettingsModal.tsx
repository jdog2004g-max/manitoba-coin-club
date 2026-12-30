import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, User, X } from 'lucide-react';
import { getSupabaseClient, invokeEdgeFunction, type MemberProfile } from '@/lib/supabase';

interface MemberAccountSettingsModalProps {
  open: boolean;
  profile: MemberProfile | null;
  onClose: () => void;
  onProfileUpdated: () => Promise<void>;
}

export default function MemberAccountSettingsModal({
  open,
  profile,
  onClose,
  onProfileUpdated,
}: MemberAccountSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [contactEmail, setContactEmail] = useState(profile?.contact_email ?? '');
  const [emailBroadcastOptIn, setEmailBroadcastOptIn] = useState(
    profile?.email_broadcast_opt_in !== false
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const headingId = useId();
  const nameId = useId();
  const emailId = useId();
  const curPwId = useId();
  const newPwId = useId();
  const confirmPwId = useId();

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '');
    setContactEmail(profile?.contact_email ?? '');
    setEmailBroadcastOptIn(profile?.email_broadcast_opt_in !== false);
  }, [profile, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setFeedback(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  async function handleSaveProfile(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setFeedback(null);
    setSavingProfile(true);
    const { error } = await invokeEdgeFunction(supabase, 'member-auth', {
      action: 'update_my_profile',
      displayName: displayName.trim(),
      contactEmail: contactEmail.trim(),
      emailBroadcastOptIn,
    });
    setSavingProfile(false);

    if (error) {
      setFeedback({ kind: 'error', text: error });
      return;
    }

    await onProfileUpdated();
    setFeedback({ kind: 'success', text: 'Your profile and email preferences have been updated.' });
  }

  async function handleChangePassword(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({ kind: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ kind: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPassword(true);
    const { data, error } = await invokeEdgeFunction<{
      success?: boolean;
      session?: { access_token: string; refresh_token: string } | null;
    }>(supabase, 'member-auth', {
      action: 'change_my_password',
      currentPassword,
      newPassword,
    });
    setSavingPassword(false);

    if (error) {
      setFeedback({ kind: 'error', text: error });
      return;
    }

    if (data?.session) {
      await supabase.auth.setSession(data.session);
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback({ kind: 'success', text: 'Your password has been changed successfully.' });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(94vw,40rem)] max-h-[90dvh] rounded-lg p-0 shadow-2xl border border-parchment-300 m-auto overflow-hidden"
    >
      <div className="flex flex-col max-h-[90dvh] bg-white">
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-navy-900 text-white shrink-0">
          <div>
            <h2 id={headingId} className="font-serif text-xl font-bold text-white">
              Account Settings
            </h2>
            {profile?.username && (
              <p className="text-xs text-gold-300 mt-0.5">
                Username: @{profile.username}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-white/25 text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
              className={`p-3.5 rounded-md text-sm font-medium border flex items-start gap-2 ${
                feedback.kind === 'error'
                  ? 'bg-crimson-100 border-crimson-700/40 text-crimson-700'
                  : 'bg-mint-100 border-mint-700/30 text-mint-700'
              }`}
            >
              {feedback.kind === 'success' && (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Section 1: Display Name & Contact Email */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h3 className="font-serif text-lg font-bold text-navy-900 flex items-center gap-2">
              <User className="w-4 h-4 text-bronze-700" aria-hidden="true" />
              Profile Information
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={nameId} className="block text-sm font-bold text-navy-900 mb-1">
                  Full / Display Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id={nameId}
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor={emailId} className="block text-sm font-bold text-navy-900 mb-1">
                  Contact Email (for approvals &amp; renewals)
                </label>
                <input
                  id={emailId}
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-sm text-navy-900 cursor-pointer bg-parchment-50 border border-parchment-200 rounded-md p-3">
              <input
                type="checkbox"
                checked={emailBroadcastOptIn}
                onChange={(e) => setEmailBroadcastOptIn(e.target.checked)}
                className="w-5 h-5 mt-0.5 shrink-0"
              />
              <span>
                <strong>Receive club email broadcasts</strong> (new <em>Bison Tales</em> issues,
                weather/meeting cancellations, and member-wide notices). Password resets and
                essential account notices are always delivered.
              </span>
            </label>

            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? 'Saving Profile…' : 'Save Profile Changes'}
            </button>
          </form>

          <hr className="reeded-rule" />

          {/* Section 2: Change Password */}
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-lg font-bold text-navy-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Change Your Password
              </h3>
              <button
                type="button"
                aria-pressed={showPasswords}
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:text-bronze-800 cursor-pointer"
              >
                {showPasswords ? (
                  <>
                    <EyeOff className="w-4 h-4" aria-hidden="true" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" aria-hidden="true" /> Show
                  </>
                )}
              </button>
            </div>

            <div>
              <label htmlFor={curPwId} className="block text-sm font-bold text-navy-900 mb-1">
                Current Password <span aria-hidden="true">*</span>
              </label>
              <input
                id={curPwId}
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={newPwId} className="block text-sm font-bold text-navy-900 mb-1">
                  New Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id={newPwId}
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full"
                />
              </div>

              <div>
                <label htmlFor={confirmPwId} className="block text-sm font-bold text-navy-900 mb-1">
                  Confirm New Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id={confirmPwId}
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="min-h-[44px] px-5 py-2 rounded-md bg-bronze-800 text-white text-sm font-bold hover:bg-navy-900 disabled:opacity-60 cursor-pointer"
            >
              {savingPassword ? 'Updating Password…' : 'Update My Password'}
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
