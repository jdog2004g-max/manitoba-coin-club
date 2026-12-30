import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Trash2, UserCheck } from 'lucide-react';
import { formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  invokeEdgeFunction,
  logAdminAction,
  type ManagedMember,
  type MembershipApplication,
  type MembershipApplicationStatus,
} from '@/lib/supabase';

const STATUS_META: Record<MembershipApplicationStatus, { label: string; cls: string }> = {
  submitted: { label: 'Submitted', cls: 'bg-gold-100 text-bronze-800 border border-gold-400/50' },
  payment_received: { label: 'Payment Received', cls: 'bg-navy-100 text-navy-900' },
  completed: { label: 'Completed', cls: 'bg-mint-100 text-mint-700' },
  archived: { label: 'Archived', cls: 'bg-parchment-200 text-ink-600' },
};

const PAYMENT_LABELS: Record<MembershipApplication['payment_method'], string> = {
  etransfer: 'Interac e-Transfer',
  in_person: 'In Person at Meeting',
  cheque_mail: 'Cheque / Money Order',
};

interface ApplicationsTabProps {
  applications: MembershipApplication[];
  members: ManagedMember[];
  currentWinnipegYear: number;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDelete: (app: MembershipApplication) => void;
}

export default function ApplicationsTab({
  applications,
  members,
  currentWinnipegYear,
  onNotify,
  onRefresh,
  onRequestDelete,
}: ApplicationsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | MembershipApplicationStatus>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return applications;
    return applications.filter((a) => a.status === statusFilter);
  }, [applications, statusFilter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: applications.length,
      submitted: 0,
      payment_received: 0,
      completed: 0,
      archived: 0,
    };
    for (const a of applications) {
      c[a.status] = (c[a.status] ?? 0) + 1;
    }
    return c;
  }, [applications]);

  function findMatchedMember(app: MembershipApplication): ManagedMember | null {
    const uname = app.existing_username?.trim().toLowerCase();
    if (uname) {
      const byU = members.find((m) => m.username.toLowerCase() === uname);
      if (byU) return byU;
    }
    const email = app.email.trim().toLowerCase();
    if (email) {
      const byE = members.find((m) => m.contact_email?.toLowerCase() === email);
      if (byE) return byE;
    }
    return null;
  }

  async function updateStatus(app: MembershipApplication, nextStatus: MembershipApplicationStatus) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(app.id);
    const adminNotes = (noteDrafts[app.id] ?? app.admin_notes ?? '').trim() || null;
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase
      .from('membership_applications')
      .update({
        status: nextStatus,
        admin_notes: adminNotes,
        ...(nextStatus === 'completed' || nextStatus === 'payment_received'
          ? { processed_by: user?.id ?? null, processed_at: new Date().toISOString() }
          : {}),
      })
      .eq('id', app.id);

    setBusyId(null);
    if (error) {
      onNotify('error', `Could not update application: ${error.message}`);
      return;
    }

    await logAdminAction(
      supabase,
      'update_membership_application',
      'application',
      `${app.full_name} (${app.membership_tier})`,
      { status: nextStatus, application_type: app.application_type }
    );
    onNotify('success', `Marked ${app.full_name}’s ${app.application_type} as ${STATUS_META[nextStatus].label}.`);
    await onRefresh();
  }

  async function recordDuesAndComplete(app: MembershipApplication, matched: ManagedMember) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(app.id);
    const methodLabel = PAYMENT_LABELS[app.payment_method];
    const { error: payErr } = await invokeEdgeFunction(supabase, 'manage-members', {
      action: 'record_payment',
      userId: matched.user_id,
      paidThroughYear: currentWinnipegYear,
      tier: app.membership_tier,
      paymentMethod: app.payment_reference ? `${methodLabel} (${app.payment_reference})` : methodLabel,
      activateAccount: true,
    });

    if (payErr) {
      setBusyId(null);
      onNotify('error', `Could not record dues payment: ${payErr}`);
      return;
    }

    await updateStatus(app, 'completed');
  }

  return (
    <div className="space-y-6">
      <div className="archival-card p-6 space-y-4 border-t-4 border-t-gold-400">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-navy-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-bronze-700" aria-hidden="true" />
              Online Membership Applications &amp; Renewals ({applications.length})
            </h2>
            <p className="text-sm text-ink-700 mt-0.5">
              Review submissions from the <code>/membership</code> online form. Matched member
              accounts can have <strong>{currentWinnipegYear} dues recorded</strong> in one click.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter applications by status">
          {(['all', 'submitted', 'payment_received', 'completed', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer tabular-nums ${
                statusFilter === st
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
              }`}
            >
              {st === 'all' ? 'All' : STATUS_META[st].label} ({counts[st] ?? 0})
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-ink-600 bg-parchment-50 border border-parchment-200 rounded p-4">
            No membership applications match this filter.
          </p>
        ) : (
          <ul className="space-y-4 list-none p-0 m-0">
            {filtered.map((app) => {
              const meta = STATUS_META[app.status];
              const matched = findMatchedMember(app);
              const isBusy = busyId === app.id;

              return (
                <li
                  key={app.id}
                  className="bg-parchment-50 border border-parchment-200 rounded-md p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <span className="text-xs font-bold bg-navy-900 text-gold-300 px-2 py-0.5 rounded uppercase">
                          {app.application_type === 'renewal' ? 'Renewal' : 'New Member'}
                        </span>
                        <span className="text-xs font-bold bg-white border border-parchment-200 text-navy-900 px-2 py-0.5 rounded tabular-nums">
                          {app.membership_tier} — ${app.dues_amount_cad} CAD
                        </span>
                        <span className="text-xs text-ink-500">
                          {formatShortDate(app.created_at)}
                        </span>
                      </div>

                      <h3 className="font-serif text-xl font-bold text-navy-900">
                        {app.full_name}
                      </h3>

                      <p className="text-xs text-ink-700 flex flex-wrap gap-x-3 gap-y-0.5">
                        <a href={`mailto:${app.email}`} className="text-bronze-800 font-semibold underline">
                          {app.email}
                        </a>
                        {app.phone && <span>{app.phone}</span>}
                        {app.city_province && <span>{app.city_province}</span>}
                        <span>Delivery: <strong>{app.delivery_preference}</strong></span>
                      </p>

                      <p className="text-xs text-ink-700">
                        Payment: <strong>{PAYMENT_LABELS[app.payment_method]}</strong>
                        {app.payment_reference ? ` · Ref: ${app.payment_reference}` : ''}
                        {app.existing_username ? ` · Username: @${app.existing_username}` : ''}
                      </p>

                      {app.household_names && (
                        <p className="text-xs text-ink-700">
                          Household members: {app.household_names}
                        </p>
                      )}
                      {app.notes && (
                        <p className="text-xs text-ink-600 italic">“{app.notes}”</p>
                      )}

                      {matched && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-mint-700 bg-mint-100/70 px-2.5 py-1 rounded mt-1">
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Matched account: @{matched.username} ({matched.display_name})
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2 pt-3 border-t border-parchment-200">
                    <div className="flex-1 min-w-[200px]">
                      <label htmlFor={`app-note-${app.id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Treasurer Notes
                      </label>
                      <input
                        id={`app-note-${app.id}`}
                        type="text"
                        value={noteDrafts[app.id] ?? app.admin_notes ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        placeholder="e.g., e-Transfer confirmed, receipt sent"
                        className="w-full"
                      />
                    </div>

                    {matched && app.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => recordDuesAndComplete(app, matched)}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Record {currentWinnipegYear} Dues &amp; Complete
                      </button>
                    )}

                    {app.status === 'submitted' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(app, 'payment_received')}
                        className="min-h-[42px] px-3 py-1.5 rounded bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 cursor-pointer"
                      >
                        Payment Received
                      </button>
                    )}

                    {app.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(app, 'completed')}
                        className="min-h-[42px] px-3 py-1.5 rounded border border-mint-700/40 bg-white text-mint-700 text-xs font-bold hover:bg-mint-100 cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    )}

                    {app.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(app, 'archived')}
                        className="min-h-[42px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-ink-700 text-xs font-semibold hover:bg-parchment-100 cursor-pointer"
                      >
                        Archive
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestDelete(app)}
                      aria-label={`Delete application from ${app.full_name}`}
                      className="inline-flex items-center gap-1 min-h-[42px] px-3 py-1.5 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
