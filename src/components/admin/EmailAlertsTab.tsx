import { useMemo, useState, type SyntheticEvent } from 'react';
import { BellRing, CheckCircle2, Mail, Send, ShieldAlert } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  invokeEdgeFunction,
  type EmailAlertSettings,
  type EmailNotificationLog,
  type ManagedMember,
} from '@/lib/supabase';

interface EmailAlertsTabProps {
  settings: EmailAlertSettings;
  providerConfigured: boolean;
  fromEmail: string;
  logs: EmailNotificationLog[];
  members: ManagedMember[];
  currentWinnipegYear: number;
  onChange: (next: EmailAlertSettings) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
}

const LOG_STATUS_STYLE: Record<EmailNotificationLog['status'], { label: string; cls: string }> = {
  sent: { label: 'Sent', cls: 'bg-mint-100 text-mint-700' },
  queued_no_provider: { label: 'Logged (No API Key)', cls: 'bg-gold-100 text-bronze-800' },
  failed: { label: 'Failed', cls: 'bg-crimson-100 text-crimson-700' },
};

export default function EmailAlertsTab({
  settings,
  providerConfigured,
  fromEmail,
  logs,
  members,
  currentWinnipegYear,
  onChange,
  onNotify,
  onRefresh,
}: EmailAlertsTabProps) {
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderTargetYear, setReminderTargetYear] = useState<number>(currentWinnipegYear + 1);
  const [confirmRemindersOpen, setConfirmRemindersOpen] = useState(false);

  const eligibleReminderMembers = useMemo(() => {
    return members.filter(
      (m) =>
        m.status === 'active' &&
        m.role !== 'admin' &&
        !m.dues_exempt &&
        (m.dues_paid_through_year ?? 0) < reminderTargetYear &&
        Boolean(m.contact_email)
    );
  }, [members, reminderTargetYear]);

  async function handleSaveSettings(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSaving(true);
    const { error } = await supabase
      .from('email_alert_settings')
      .upsert(
        {
          id: 1,
          admin_alert_email: settings.admin_alert_email.trim(),
          notify_admin_on_inquiry: settings.notify_admin_on_inquiry,
          notify_admin_on_signup: settings.notify_admin_on_signup,
          notify_admin_on_bulletin: settings.notify_admin_on_bulletin,
          notify_admin_on_library_request: settings.notify_admin_on_library_request,
          notify_member_on_approval: settings.notify_member_on_approval,
          notify_member_on_bulletin_decision: settings.notify_member_on_bulletin_decision,
          enable_dec_renewal_reminders: settings.enable_dec_renewal_reminders,
        },
        { onConflict: 'id' }
      );
    setSaving(false);

    if (error) {
      onNotify('error', `Could not save email alert settings: ${error.message}`);
      return;
    }

    onNotify('success', 'Email alert preferences saved.');
    await onRefresh();
  }

  async function handleSendTestEmail() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSendingTest(true);
    const trimmedEmail = settings.admin_alert_email.trim();
    const { data, error } = await invokeEdgeFunction<{
      providerConfigured?: boolean;
      result?: { status?: string; error?: string };
    }>(supabase, 'send-club-email', {
      action: 'test_email',
      ...(trimmedEmail ? { toEmail: trimmedEmail } : {}),
    });
    setSendingTest(false);

    if (error) {
      onNotify('error', `Test email failed: ${error}`);
      return;
    }

    if (data?.result?.status === 'sent') {
      onNotify('success', `Test email sent to ${settings.admin_alert_email.trim()}!`);
    } else if (data?.result?.status === 'queued_no_provider') {
      onNotify(
        'success',
        'Pipeline verified & logged! Add RESEND_API_KEY in Supabase Edge Function secrets to send live emails.'
      );
    } else {
      onNotify('error', `Email delivery failed: ${data?.result?.error || 'Check provider configuration.'}`);
    }
    await onRefresh();
  }

  async function handleSendRenewalReminders() {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSendingReminders(true);
    const { data, error } = await invokeEdgeFunction<{
      targetYear?: number;
      attempted?: number;
      sent?: number;
      queued?: number;
      failed?: number;
      providerConfigured?: boolean;
    }>(supabase, 'send-club-email', {
      action: 'send_renewal_reminders',
      targetYear: reminderTargetYear,
    });
    setSendingReminders(false);

    if (error) {
      onNotify('error', `Could not send renewal reminders: ${error}`);
      return;
    }

    const attempted = data?.attempted ?? 0;
    if (attempted === 0) {
      onNotify(
        'success',
        `No active unpaid members with an email address needed a ${reminderTargetYear} renewal reminder.`
      );
    } else if (data?.providerConfigured) {
      onNotify(
        'success',
        `Sent ${data.sent ?? 0} of ${attempted} renewal reminders for ${reminderTargetYear}${data.failed ? ` (${data.failed} failed)` : ''}.`
      );
    } else {
      onNotify(
        'success',
        `Logged ${data?.queued ?? attempted} renewal reminders for ${reminderTargetYear}. Add RESEND_API_KEY in Supabase Secrets to deliver them live.`
      );
    }
    await onRefresh();
  }

  return (
    <div className="space-y-8">
      {/* Provider Status Banner */}
      <div
        className={`archival-card p-5 sm:p-6 border-l-4 flex flex-wrap items-start justify-between gap-4 ${
          providerConfigured ? 'border-l-mint-700 bg-mint-100/35' : 'border-l-gold-400 bg-parchment-100/70'
        }`}
      >
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2">
            {providerConfigured ? (
              <CheckCircle2 className="w-5 h-5 text-mint-700 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-bronze-800 shrink-0" aria-hidden="true" />
            )}
            <h2 className="font-serif text-xl font-bold text-navy-900">
              {providerConfigured
                ? 'Automated Email Delivery Active (Resend)'
                : 'Email Alerts Wired & Ready — Add Resend API Key to Activate'}
            </h2>
          </div>
          <p className="text-sm text-ink-700 leading-relaxed">
            {providerConfigured ? (
              <>
                Live notifications are sending from <code>{fromEmail}</code>. December 1 &amp;
                December 15 scheduled renewal reminders are configured via GitHub Actions.
              </>
            ) : (
              <>
                All triggers (inquiries, member sign-ups, approvals, bulletin posts, library
                requests, and December renewal reminders) are active and logging below. To send
                live emails, create a free account at <strong>resend.com</strong> (3,000
                emails/month free) and add <code>RESEND_API_KEY</code> (plus optional{' '}
                <code>MCC_FROM_EMAIL</code>) in Supabase Edge Function secrets.
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={sendingTest}
          onClick={handleSendTestEmail}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          {sendingTest ? 'Testing…' : 'Send Test Email'}
        </button>
      </div>

      {/* Settings & Manual Renewal Trigger */}
      <div className="grid gap-8 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSaveSettings}
          aria-labelledby="email-settings-heading"
          className="lg:col-span-7 archival-card p-6 space-y-5"
        >
          <h2 id="email-settings-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <BellRing className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            Notification Rules &amp; Recipient
          </h2>

          <div>
            <label htmlFor="admin-alert-email" className="block text-sm font-bold text-navy-900 mb-1">
              Executive Alert Email Address <span aria-hidden="true">*</span>
            </label>
            <input
              id="admin-alert-email"
              type="email"
              required
              value={settings.admin_alert_email}
              onChange={(e) => onChange({ ...settings, admin_alert_email: e.target.value })}
              className="w-full"
            />
          </div>

          <fieldset className="space-y-3 border-t border-parchment-200 pt-4">
            <legend className="text-xs font-bold uppercase tracking-wider text-bronze-800 mb-2">
              Alerts Sent to Executive Admin
            </legend>
            {[
              {
                key: 'notify_admin_on_inquiry' as const,
                label: 'New Contact Form & Dealer Table requests',
              },
              {
                key: 'notify_admin_on_signup' as const,
                label: 'New Member Account sign-ups waiting for approval',
              },
              {
                key: 'notify_admin_on_bulletin' as const,
                label: 'New Community Bulletin Board posts waiting for moderation',
              },
              {
                key: 'notify_admin_on_library_request' as const,
                label: 'New Club Library borrow requests for the next meeting',
              },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-sm text-navy-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) => onChange({ ...settings, [item.key]: e.target.checked })}
                  className="w-5 h-5"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-3 border-t border-parchment-200 pt-4">
            <legend className="text-xs font-bold uppercase tracking-wider text-bronze-800 mb-2">
              Emails Sent to Club Members (when they have a Contact Email)
            </legend>
            {[
              {
                key: 'notify_member_on_approval' as const,
                label: 'Welcome / Reactivation email when account is approved or paid',
              },
              {
                key: 'notify_member_on_bulletin_decision' as const,
                label: 'Bulletin Board post approved or rejected notification',
              },
              {
                key: 'enable_dec_renewal_reminders' as const,
                label: 'Automated December 1 & December 15 annual renewal reminders',
              },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-sm text-navy-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) => onChange({ ...settings, [item.key]: e.target.checked })}
                  className="w-5 h-5"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </fieldset>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving Preferences…' : 'Save Notification Settings'}
          </button>
        </form>

        {/* Manual Renewal Reminder Blaster */}
        <div className="lg:col-span-5 archival-card p-6 space-y-4">
          <h2 className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Mail className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            Send Annual Renewal Reminders
          </h2>
          <p className="text-sm text-ink-700 leading-relaxed">
            Send a friendly renewal reminder email (including Interac e-Transfer details and the
            January 1 auto-suspension notice) to all active, non-exempt members who have not yet
            renewed for the selected year.
          </p>

          <div>
            <label htmlFor="rem-year" className="block text-sm font-bold text-navy-900 mb-1">
              Target Renewal Year
            </label>
            <div className="flex items-center gap-2">
              <input
                id="rem-year"
                type="number"
                min={2024}
                max={2100}
                value={reminderTargetYear}
                onChange={(e) =>
                  setReminderTargetYear(Number.parseInt(e.target.value, 10) || currentWinnipegYear + 1)
                }
                className="w-28 tabular-nums"
              />
              {[currentWinnipegYear, currentWinnipegYear + 1].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setReminderTargetYear(yr)}
                  className={`min-h-[38px] px-3 py-1 rounded text-xs font-bold border tabular-nums cursor-pointer ${
                    reminderTargetYear === yr
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-parchment-50 border border-parchment-200 rounded-md p-3.5 text-xs text-ink-700">
            <strong className="text-navy-900 tabular-nums">
              {eligibleReminderMembers.length}
            </strong>{' '}
            active non-exempt {eligibleReminderMembers.length === 1 ? 'member' : 'members'} with an
            email address {eligibleReminderMembers.length === 1 ? 'is' : 'are'} currently unpaid for{' '}
            <strong>{reminderTargetYear}</strong>.
          </div>

          <button
            type="button"
            disabled={sendingReminders || eligibleReminderMembers.length === 0}
            onClick={() => setConfirmRemindersOpen(true)}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-md bg-bronze-800 text-white font-bold text-sm hover:bg-navy-900 disabled:opacity-50 cursor-pointer"
          >
            {sendingReminders
              ? 'Sending Reminders…'
              : `Send ${reminderTargetYear} Reminders (${eligibleReminderMembers.length})`}
          </button>
        </div>
      </div>

      {/* Recent Email Log */}
      <div className="archival-card p-6 space-y-4">
        <h2 className="font-serif text-xl font-bold text-navy-900">
          Recent Email Notification Log ({logs.length})
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-ink-600">No email notifications triggered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-parchment-200 text-xs uppercase tracking-wider text-ink-600">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Event</th>
                  <th className="py-2.5 pr-4">Recipient</th>
                  <th className="py-2.5 pr-4">Subject</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-parchment-200">
                {logs.map((row) => {
                  const st = LOG_STATUS_STYLE[row.status];
                  return (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-4 whitespace-nowrap text-xs text-ink-500 tabular-nums">
                        {formatShortDate(row.created_at)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-mono text-ink-700">{row.event_type}</td>
                      <td className="py-2.5 pr-4 text-xs text-navy-900">{row.recipient_email}</td>
                      <td className="py-2.5 pr-4 text-xs text-ink-700 max-w-xs truncate">
                        {row.subject}
                      </td>
                      <td className="py-2.5 whitespace-nowrap">
                        <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemindersOpen}
        title={`Send ${reminderTargetYear} Renewal Reminders?`}
        message={`This will send ${reminderTargetYear} annual dues renewal reminders to ${eligibleReminderMembers.length} active unpaid ${
          eligibleReminderMembers.length === 1 ? 'member' : 'members'
        } with an email address on file.`}
        confirmLabel="Yes, Send Reminders"
        cancelLabel="Cancel"
        destructive={false}
        onCancel={() => setConfirmRemindersOpen(false)}
        onConfirm={() => {
          setConfirmRemindersOpen(false);
          handleSendRenewalReminders();
        }}
      />
    </div>
  );
}
