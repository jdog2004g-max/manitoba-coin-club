import { useMemo, useState, type SyntheticEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  invokeEdgeFunction,
  isOfficerRole,
  OFFICER_ROLE_LABELS,
  type AppRole,
  type DuesEnforcementRun,
  type ManagedMember,
  type MemberAccountStatus,
} from '@/lib/supabase';

const STATUS_STYLE: Record<MemberAccountStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending Approval', cls: 'bg-gold-100 text-bronze-800 border border-gold-400/50' },
  active: { label: 'Active', cls: 'bg-mint-100 text-mint-700 border border-mint-700/25' },
  suspended: { label: 'Suspended', cls: 'bg-crimson-100 text-crimson-700 border border-crimson-700/30' },
};

const DUES_TIERS = ['Regular', 'Youth', 'Family', 'Corporate', 'Life / Honorary'] as const;
const PAYMENT_METHODS = ['e-Transfer', 'Cash / In-Person', 'Cheque', 'Exempt / Other'] as const;

type PaymentFilter = 'all' | 'paid_current' | 'unpaid_current' | 'paid_next' | 'exempt';

function isExemptFromDues(member: ManagedMember): boolean {
  return isOfficerRole(member.role) || Boolean(member.dues_exempt);
}

function isPaidForYear(member: ManagedMember, year: number): boolean {
  if (isExemptFromDues(member)) return true;
  return (member.dues_paid_through_year ?? 0) >= year;
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

interface MembersTabProps {
  currentAdminId: string | null;
  currentUserRole: AppRole;
  currentWinnipegYear: number;
  members: ManagedMember[];
  enforcementRuns: DuesEnforcementRun[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDelete: (member: ManagedMember) => void;
}

export default function MembersTab({
  currentAdminId,
  currentUserRole,
  currentWinnipegYear,
  members,
  enforcementRuns,
  onNotify,
  onRefresh,
  onRequestDelete,
}: MembersTabProps) {
  const isFullAdmin = currentUserRole === 'admin';
  const nextYear = currentWinnipegYear + 1;

  const [statusFilter, setStatusFilter] = useState<'all' | MemberAccountStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Manual Jan 1 / Current-Year Suspension confirmation
  const [confirmSuspensionOpen, setConfirmSuspensionOpen] = useState(false);
  const [runningSuspension, setRunningSuspension] = useState(false);

  // Treasurer Bulk Mark Paid state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkYear, setBulkYear] = useState<string>(String(currentWinnipegYear));
  const [bulkMethod, setBulkMethod] = useState<string>('e-Transfer');
  const [bulkTier, setBulkTier] = useState<string>('');
  const [bulkActivate, setBulkActivate] = useState<boolean>(true);
  const [runningBulk, setRunningBulk] = useState(false);

  // Add Member form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<AppRole>('member');
  const [newMemberNumber, setNewMemberNumber] = useState('');
  const [newStatus, setNewStatus] = useState<MemberAccountStatus>('active');
  const [newPaidYear, setNewPaidYear] = useState(String(currentWinnipegYear));
  const [newDuesTier, setNewDuesTier] = useState<string>('Regular');
  const [newPaymentMethod, setNewPaymentMethod] = useState<string>('e-Transfer');
  const [newDuesExempt, setNewDuesExempt] = useState(false);
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline Record Payment state
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payYear, setPayYear] = useState<string>(String(currentWinnipegYear));
  const [payTier, setPayTier] = useState<string>('Regular');
  const [payMethod, setPayMethod] = useState<string>('e-Transfer');
  const [payActivate, setPayActivate] = useState<boolean>(true);

  // Inline Edit Member state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<AppRole>('member');
  const [editMemberNumber, setEditMemberNumber] = useState('');
  const [editPaidYear, setEditPaidYear] = useState('');
  const [editDuesTier, setEditDuesTier] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState('');
  const [editDuesExempt, setEditDuesExempt] = useState(false);
  const [editNotes, setEditNotes] = useState('');

  // Inline Reset Password state
  const [resetPwId, setResetPwId] = useState<string | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  const counts = useMemo(() => {
    const map = { all: members.length, pending: 0, active: 0, suspended: 0 };
    for (const m of members) {
      map[m.status] += 1;
    }
    return map;
  }, [members]);

  const duesStats = useMemo(() => {
    let paidCurrent = 0;
    let unpaidActiveCurrent: ManagedMember[] = [];
    let unpaidAllCurrent = 0;
    let paidNext = 0;
    let unpaidActiveNext: ManagedMember[] = [];
    let autoSuspended = 0;
    let exemptCount = 0;

    for (const m of members) {
      if (m.auto_suspended_for_year && m.status === 'suspended') {
        autoSuspended += 1;
      }
      if (isExemptFromDues(m)) {
        exemptCount += 1;
        continue;
      }
      const paidYr = m.dues_paid_through_year ?? 0;
      if (paidYr >= currentWinnipegYear) {
        paidCurrent += 1;
      } else {
        unpaidAllCurrent += 1;
        if (m.status === 'active') unpaidActiveCurrent.push(m);
      }

      if (paidYr >= nextYear) {
        paidNext += 1;
      } else if (m.status === 'active') {
        unpaidActiveNext.push(m);
      }
    }

    return {
      paidCurrent,
      unpaidActiveCurrent,
      unpaidAllCurrent,
      paidNext,
      unpaidActiveNext,
      autoSuspended,
      exemptCount,
    };
  }, [members, currentWinnipegYear, nextYear]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;

      if (paymentFilter === 'exempt' && !isExemptFromDues(m)) return false;
      if (paymentFilter === 'paid_current' && (isExemptFromDues(m) || !isPaidForYear(m, currentWinnipegYear))) {
        return false;
      }
      if (paymentFilter === 'unpaid_current' && isPaidForYear(m, currentWinnipegYear)) {
        return false;
      }
      if (paymentFilter === 'paid_next' && (isExemptFromDues(m) || !isPaidForYear(m, nextYear))) {
        return false;
      }

      if (!q) return true;
      return (
        m.username.toLowerCase().includes(q) ||
        m.display_name.toLowerCase().includes(q) ||
        (m.contact_email && m.contact_email.toLowerCase().includes(q)) ||
        (m.dues_tier && m.dues_tier.toLowerCase().includes(q)) ||
        (m.admin_notes && m.admin_notes.toLowerCase().includes(q))
      );
    });
  }, [members, statusFilter, paymentFilter, searchQuery, currentWinnipegYear, nextYear]);

  const memberIdSet = useMemo(() => new Set(members.map((m) => m.user_id)), [members]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => memberIdSet.has(id)),
    [selectedIds, memberIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);

  const selectableFiltered = useMemo(
    () => filtered.filter((m) => !isExemptFromDues(m)),
    [filtered]
  );
  const unpaidSelectableFiltered = useMemo(
    () => selectableFiltered.filter((m) => !isPaidForYear(m, currentWinnipegYear)),
    [selectableFiltered, currentWinnipegYear]
  );

  function toggleMemberSelection(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function handleExportCsv() {
    const rowsToExport = filtered;
    const headers = [
      'Username',
      'Full Name',
      'Member #',
      'Contact Email',
      'Role',
      'Broadcast Opt-In',
      'Account Status',
      `Dues Status (${currentWinnipegYear})`,
      'Paid Through Year',
      'Membership Tier',
      'Payment Method',
      'Last Paid Date',
      'Dues Exempt',
      'Auto-Suspended Year',
      'Joined Date',
      'Last Sign-In',
      'Bulletin Posts (Last 7d)',
      'Bulletin Posts (Total)',
      'Executive Notes',
    ];

    const lines = [
      headers.map(csvCell).join(','),
      ...rowsToExport.map((m) => {
        const exempt = isExemptFromDues(m);
        const paidStatus = exempt
          ? 'Exempt'
          : isPaidForYear(m, currentWinnipegYear)
            ? 'Paid'
            : 'Unpaid';
        return [
          m.username,
          m.display_name,
          m.member_number ?? '',
          m.contact_email ?? '',
          OFFICER_ROLE_LABELS[m.role] ?? m.role,
          m.email_broadcast_opt_in !== false ? 'Yes' : 'No',
          m.status,
          paidStatus,
          m.dues_paid_through_year ?? '',
          m.dues_tier ?? '',
          m.dues_payment_method ?? '',
          m.dues_paid_at ? m.dues_paid_at.slice(0, 10) : '',
          exempt ? 'Yes' : 'No',
          m.auto_suspended_for_year ?? '',
          m.created_at ? m.created_at.slice(0, 10) : '',
          m.last_sign_in_at ? m.last_sign_in_at.slice(0, 10) : '',
          m.posts_last_7_days,
          m.posts_total,
          m.admin_notes ?? '',
        ]
          .map(csvCell)
          .join(',');
      }),
    ];

    const csvContent = `\uFEFF${lines.join('\r\n')}\r\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcc-members-roster-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onNotify(
      'success',
      `Exported ${rowsToExport.length} ${rowsToExport.length === 1 ? 'member' : 'members'} to mcc-members-roster-${today}.csv.`
    );
  }

  async function handleBulkRecordPayment(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || activeSelectedIds.length === 0) return;

    const yearNum = Number.parseInt(bulkYear, 10);
    if (Number.isNaN(yearNum) || yearNum < 1954 || yearNum > 2150) {
      onNotify('error', 'Please enter a valid dues year (e.g., 2026 or 2027).');
      return;
    }

    setRunningBulk(true);
    const { data, error } = await invokeEdgeFunction<{
      updatedCount?: number;
      paidThroughYear?: number;
    }>(supabase, 'manage-members', {
      action: 'bulk_record_payment',
      userIds: activeSelectedIds,
      paidThroughYear: yearNum,
      paymentMethod: bulkMethod,
      tier: bulkTier || undefined,
      activateAccounts: bulkActivate,
    });
    setRunningBulk(false);

    if (error) {
      onNotify('error', `Bulk dues update failed: ${error}`);
      return;
    }

    const updated = data?.updatedCount ?? activeSelectedIds.length;
    setSelectedIds([]);
    onNotify(
      'success',
      `Marked ${updated} ${updated === 1 ? 'member' : 'members'} paid through ${data?.paidThroughYear ?? yearNum} (${bulkMethod}).`
    );
    await onRefresh();
  }

  async function handleCreateMember(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setCreating(true);
    const { error } = await invokeEdgeFunction(supabase, 'manage-members', {
      action: 'create',
      username: newUsername.trim().toLowerCase(),
      displayName: newDisplayName.trim(),
      contactEmail: newEmail.trim(),
      password: newPassword,
      role: isFullAdmin ? newRole : 'member',
      memberNumber: newMemberNumber.trim(),
      status: newStatus,
      duesPaidThroughYear: newPaidYear.trim() ? Number.parseInt(newPaidYear, 10) : null,
      duesTier: newDuesTier,
      duesPaymentMethod: newPaidYear.trim() ? newPaymentMethod : '',
      duesExempt: isOfficerRole(newRole) ? true : newDuesExempt,
      adminNotes: newNotes.trim(),
    });
    setCreating(false);

    if (error) {
      onNotify('error', error);
      return;
    }

    onNotify('success', `Created member account "@${newUsername.trim().toLowerCase()}".`);
    setNewUsername('');
    setNewDisplayName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('member');
    setNewMemberNumber('');
    setNewStatus('active');
    setNewPaidYear(String(currentWinnipegYear));
    setNewDuesTier('Regular');
    setNewPaymentMethod('e-Transfer');
    setNewDuesExempt(false);
    setNewNotes('');
    setShowCreateForm(false);
    await onRefresh();
  }

  function startRecordPayment(member: ManagedMember) {
    setEditingId(null);
    setResetPwId(null);
    setPayingId(member.user_id);
    const suggestedYear =
      (member.dues_paid_through_year ?? 0) >= currentWinnipegYear
        ? nextYear
        : currentWinnipegYear;
    setPayYear(String(suggestedYear));
    setPayTier(member.dues_tier || 'Regular');
    setPayMethod(member.dues_payment_method || 'e-Transfer');
    setPayActivate(true);
  }

  async function handleRecordPayment(e: SyntheticEvent<HTMLFormElement>, member: ManagedMember) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const yearNum = Number.parseInt(payYear, 10);
    if (Number.isNaN(yearNum) || yearNum < 1954 || yearNum > 2150) {
      onNotify('error', 'Please enter a valid dues year (e.g., 2026 or 2027).');
      return;
    }

    setBusyId(member.user_id);
    const { data, error } = await invokeEdgeFunction<{ activated?: boolean }>(
      supabase,
      'manage-members',
      {
        action: 'record_payment',
        userId: member.user_id,
        paidThroughYear: yearNum,
        tier: payTier,
        paymentMethod: payMethod,
        activateAccount: payActivate,
      }
    );
    setBusyId(null);

    if (error) {
      onNotify('error', error);
      return;
    }

    setPayingId(null);
    onNotify(
      'success',
      `Recorded ${yearNum} dues (${payTier}, ${payMethod}) for ${member.display_name} (@${member.username})${data?.activated ? ' and activated account' : ''}.`
    );
    await onRefresh();
  }

  async function handleRunCurrentYearSuspension() {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setRunningSuspension(true);
    const { data, error } = await invokeEdgeFunction<{
      targetYear?: number;
      suspendedCount?: number;
      suspendedUsernames?: string[];
    }>(supabase, 'manage-members', {
      action: 'run_dues_suspension',
      targetYear: currentWinnipegYear,
    });
    setRunningSuspension(false);

    if (error) {
      onNotify('error', `Could not run unpaid suspension check: ${error}`);
      return;
    }

    const count = data?.suspendedCount ?? 0;
    const yr = data?.targetYear ?? currentWinnipegYear;
    onNotify(
      'success',
      count === 0
        ? `Dues check complete for ${yr}: 0 active accounts needed suspension.`
        : `Suspended ${count} unpaid ${count === 1 ? 'account' : 'accounts'} for ${yr} (${(data?.suspendedUsernames ?? []).map((u) => `@${u}`).join(', ')}).`
    );
    await onRefresh();
  }

  async function quickUpdateStatus(member: ManagedMember, nextStatus: MemberAccountStatus) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusyId(member.user_id);
    const { error } = await invokeEdgeFunction(supabase, 'manage-members', {
      action: 'update',
      userId: member.user_id,
      status: nextStatus,
    });
    setBusyId(null);

    if (error) {
      onNotify('error', error);
      return;
    }

    const verb =
      nextStatus === 'active'
        ? 'Approved and activated'
        : nextStatus === 'suspended'
          ? 'Suspended'
          : 'Moved to pending';
    onNotify('success', `${verb} ${member.display_name} (@${member.username}).`);
    await onRefresh();
  }

  function startEdit(member: ManagedMember) {
    setResetPwId(null);
    setPayingId(null);
    setEditingId(member.user_id);
    setEditUsername(member.username);
    setEditDisplayName(member.display_name);
    setEditEmail(member.contact_email ?? '');
    setEditRole(member.role);
    setEditMemberNumber(member.member_number ?? '');
    setEditPaidYear(member.dues_paid_through_year ? String(member.dues_paid_through_year) : '');
    setEditDuesTier(member.dues_tier ?? '');
    setEditPaymentMethod(member.dues_payment_method ?? '');
    setEditDuesExempt(Boolean(member.dues_exempt));
    setEditNotes(member.admin_notes ?? '');
  }

  async function handleSaveEdit(e: SyntheticEvent<HTMLFormElement>, member: ManagedMember) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(member.user_id);
    const { error } = await invokeEdgeFunction(supabase, 'manage-members', {
      action: 'update',
      userId: member.user_id,
      username: editUsername.trim().toLowerCase(),
      displayName: editDisplayName.trim(),
      contactEmail: editEmail.trim(),
      ...(isFullAdmin ? { role: editRole } : {}),
      memberNumber: editMemberNumber.trim(),
      duesPaidThroughYear: editPaidYear.trim() ? Number.parseInt(editPaidYear, 10) : null,
      duesTier: editDuesTier.trim(),
      duesPaymentMethod: editPaymentMethod.trim(),
      duesExempt: isOfficerRole(editRole) ? true : editDuesExempt,
      adminNotes: editNotes.trim(),
    });
    setBusyId(null);

    if (error) {
      onNotify('error', error);
      return;
    }

    setEditingId(null);
    onNotify('success', `Updated account for ${editDisplayName.trim()} (@${editUsername.trim().toLowerCase()}).`);
    await onRefresh();
  }

  async function handleResetPassword(e: SyntheticEvent<HTMLFormElement>, member: ManagedMember) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    if (resetPwValue.length < 8) {
      onNotify('error', 'New password must be at least 8 characters long.');
      return;
    }

    setBusyId(member.user_id);
    const { error } = await invokeEdgeFunction(supabase, 'manage-members', {
      action: 'reset_password',
      userId: member.user_id,
      newPassword: resetPwValue,
    });
    setBusyId(null);

    if (error) {
      onNotify('error', error);
      return;
    }

    setResetPwId(null);
    setResetPwValue('');
    onNotify('success', `Password reset for @${member.username}. Share the new password directly with the member.`);
  }

  const latestRun = enforcementRuns[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Annual Dues & Automatic Jan 1 Rollover Summary Card */}
      <div className="archival-card p-5 sm:p-6 border-t-4 border-t-navy-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-mint-100 text-mint-700 border border-mint-700/25 px-2.5 py-0.5 rounded-full">
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                Auto-Suspension Active: Jan 1 · 12:00 AM Winnipeg Time (CST)
              </span>
            </div>
            <h2 className="font-serif text-2xl font-bold text-navy-900 pt-1">
              Annual Dues Tracking &amp; Jan 1 Rollover ({currentWinnipegYear})
            </h2>
            <p className="text-sm text-ink-700 leading-relaxed">
              Every <strong>January 1 at 12:00 AM Winnipeg time</strong>, Supabase automatically
              suspends any active, non-exempt member account whose{' '}
              <strong>Paid Through Year</strong> is earlier than the new year. Executive Admins and
              Life/Honorary Exempt accounts are never auto-suspended. Recording a member’s payment
              automatically reactivates their account.
            </p>
          </div>

          <button
            type="button"
            disabled={runningSuspension || duesStats.unpaidActiveCurrent.length === 0}
            onClick={() => setConfirmSuspensionOpen(true)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md border border-crimson-700/40 bg-crimson-100/70 text-crimson-700 text-xs sm:text-sm font-bold hover:bg-crimson-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            {runningSuspension
              ? 'Running Check…'
              : `Suspend Unpaid for ${currentWinnipegYear} (${duesStats.unpaidActiveCurrent.length})`}
          </button>
        </div>

        {/* 4 Dues KPIs */}
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-parchment-50 border border-parchment-200 rounded-md p-3.5">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
              Paid for {currentWinnipegYear}
            </dt>
            <dd className="font-serif text-2xl font-bold text-mint-700 tabular-nums mt-0.5">
              {duesStats.paidCurrent}
            </dd>
            <p className="text-[11px] text-ink-600 mt-0.5">
              + {duesStats.exemptCount} admin/exempt
            </p>
          </div>

          <div className="bg-parchment-50 border border-parchment-200 rounded-md p-3.5">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
              Unpaid ({currentWinnipegYear})
            </dt>
            <dd
              className={`font-serif text-2xl font-bold tabular-nums mt-0.5 ${
                duesStats.unpaidActiveCurrent.length > 0 ? 'text-crimson-700' : 'text-navy-900'
              }`}
            >
              {duesStats.unpaidActiveCurrent.length}{' '}
              <span className="font-sans text-xs font-medium text-ink-600">active</span>
            </dd>
            <p className="text-[11px] text-ink-600 mt-0.5">
              {duesStats.unpaidAllCurrent} total unpaid
            </p>
          </div>

          <div className="bg-parchment-50 border border-parchment-200 rounded-md p-3.5">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
              Renewed for {nextYear}+
            </dt>
            <dd className="font-serif text-2xl font-bold text-navy-900 tabular-nums mt-0.5">
              {duesStats.paidNext}
            </dd>
            <p className="text-[11px] text-ink-600 mt-0.5">
              {duesStats.unpaidActiveNext.length} active due before Jan 1, {nextYear}
            </p>
          </div>

          <div className="bg-parchment-50 border border-parchment-200 rounded-md p-3.5">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
              Auto-Suspended (Dues)
            </dt>
            <dd className="font-serif text-2xl font-bold text-navy-900 tabular-nums mt-0.5">
              {duesStats.autoSuspended}
            </dd>
            <p className="text-[11px] text-ink-600 mt-0.5">
              {latestRun
                ? `Last run ${formatShortDate(latestRun.run_at)} (${latestRun.suspended_count})`
                : `Next auto-run: Jan 1, ${nextYear}`}
            </p>
          </div>
        </dl>
      </div>

      {/* Header & Filter Controls */}
      <div className="archival-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-xl font-bold text-navy-900">
              Member Accounts &amp; Approvals
            </h3>
            <p className="text-sm text-ink-700 mt-0.5">
              Approve new member sign-ups, record annual dues payments, edit usernames or roles,
              reset passwords, or suspend/delete inactive accounts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-sm font-bold hover:bg-parchment-100 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-bronze-700" aria-hidden="true" />
              Export CSV ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {showCreateForm ? 'Close Add Form' : 'Add Member Account'}
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-parchment-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter members by status">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'pending', label: `Pending Approval (${counts.pending})` },
                  { id: 'active', label: `Active (${counts.active})` },
                  { id: 'suspended', label: `Suspended (${counts.suspended})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={statusFilter === opt.id}
                  onClick={() => setStatusFilter(opt.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    statusFilter === opt.id
                      ? 'bg-navy-900 text-white border-navy-900'
                      : opt.id === 'pending' && counts.pending > 0
                        ? 'bg-gold-100 text-bronze-800 border-gold-400/60 hover:bg-gold-200/70'
                        : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <search className="relative w-full sm:w-72">
              <label htmlFor="admin-members-search" className="visually-hidden">
                Search member accounts
              </label>
              <Search
                className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-members-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search username, name, tier…"
                className="w-full pl-10"
              />
            </search>
          </div>

          {/* Payment Status Filters */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter members by dues payment status">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-600 mr-1">
              Dues Filter:
            </span>
            {(
              [
                { id: 'all', label: 'All Payment Statuses' },
                { id: 'paid_current', label: `Paid (${currentWinnipegYear})` },
                { id: 'unpaid_current', label: `Unpaid (${currentWinnipegYear})` },
                { id: 'paid_next', label: `Paid Ahead (${nextYear}+)` },
                { id: 'exempt', label: 'Exempt / Admin' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={paymentFilter === opt.id}
                onClick={() => setPaymentFilter(opt.id)}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                  paymentFilter === opt.id
                    ? 'bg-bronze-800 text-white border-bronze-800'
                    : 'bg-parchment-50 text-navy-900 border-parchment-300 hover:bg-parchment-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Create Member Account Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateMember}
          aria-labelledby="create-member-heading"
          className="archival-card p-6 border-t-4 border-t-gold-400 space-y-4"
        >
          <h3 id="create-member-heading" className="font-serif text-xl font-bold text-navy-900">
            Create Member or Executive Account
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="new-mem-username" className="block text-sm font-bold text-navy-900 mb-1">
                Username <span aria-hidden="true">*</span>
              </label>
              <input
                id="new-mem-username"
                type="text"
                required
                minLength={3}
                maxLength={30}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                placeholder="e.g., jsmith"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="new-mem-name" className="block text-sm font-bold text-navy-900 mb-1">
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="new-mem-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="e.g., Jane Smith"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="new-mem-email" className="block text-sm font-bold text-navy-900 mb-1">
                Contact Email (optional)
              </label>
              <input
                id="new-mem-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="jane@example.com"
                className="w-full"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="new-mem-pw" className="block text-sm font-bold text-navy-900">
                  Initial Password <span aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="text-xs font-semibold text-navy-800 hover:text-bronze-800 cursor-pointer"
                >
                  {showNewPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="new-mem-pw"
                type={showNewPassword ? 'text' : 'password'}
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
              <label htmlFor="new-mem-role" className="block text-sm font-bold text-navy-900 mb-1">
                Access Role
              </label>
              <select
                id="new-mem-role"
                value={isFullAdmin ? newRole : 'member'}
                disabled={!isFullAdmin}
                onChange={(e) => setNewRole(e.target.value as AppRole)}
                className="w-full"
              >
                <option value="member">Club Member</option>
                {isFullAdmin && (
                  <>
                    <option value="admin">Full Admin</option>
                    <option value="treasurer">Treasurer</option>
                    <option value="librarian">Club Librarian</option>
                    <option value="editor">Newsletter / Site Editor</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="new-mem-number" className="block text-sm font-bold text-navy-900 mb-1">
                Member # (optional)
              </label>
              <input
                id="new-mem-number"
                type="text"
                maxLength={30}
                value={newMemberNumber}
                onChange={(e) => setNewMemberNumber(e.target.value)}
                placeholder="e.g., MCC-1042"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="new-mem-status" className="block text-sm font-bold text-navy-900 mb-1">
                Account Status
              </label>
              <select
                id="new-mem-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as MemberAccountStatus)}
                className="w-full"
              >
                <option value="active">Active (Immediate Access)</option>
                <option value="pending">Pending Approval</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <div>
              <label htmlFor="new-mem-paid-yr" className="block text-sm font-bold text-navy-900 mb-1">
                Dues Paid Through Year (blank = unpaid)
              </label>
              <input
                id="new-mem-paid-yr"
                type="number"
                min={1954}
                max={2150}
                value={newPaidYear}
                onChange={(e) => setNewPaidYear(e.target.value)}
                placeholder={`e.g., ${currentWinnipegYear} or ${nextYear}`}
                className="w-full tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="new-mem-tier" className="block text-sm font-bold text-navy-900 mb-1">
                Membership Tier
              </label>
              <select
                id="new-mem-tier"
                value={newDuesTier}
                onChange={(e) => setNewDuesTier(e.target.value)}
                className="w-full"
              >
                {DUES_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-mem-method" className="block text-sm font-bold text-navy-900 mb-1">
                Payment Method
              </label>
              <select
                id="new-mem-method"
                value={newPaymentMethod}
                onChange={(e) => setNewPaymentMethod(e.target.value)}
                className="w-full"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              id="new-mem-exempt"
              type="checkbox"
              checked={newRole === 'admin' ? true : newDuesExempt}
              disabled={newRole === 'admin'}
              onChange={(e) => setNewDuesExempt(e.target.checked)}
              className="w-5 h-5"
            />
            <label htmlFor="new-mem-exempt" className="text-sm font-semibold text-navy-900">
              Exempt from automatic Jan 1 unpaid suspension (Life / Honorary / Executive)
            </label>
          </div>

          <div>
            <label htmlFor="new-mem-notes" className="block text-sm font-bold text-navy-900 mb-1">
              Executive Notes (optional, private)
            </label>
            <input
              id="new-mem-notes"
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="e.g., Paid 2027 dues at December meeting"
              className="w-full"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={creating}
              className="min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {creating ? 'Creating Account…' : 'Create Account'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Treasurer Selection Bar & Bulk Mark Paid Panel */}
      {selectableFiltered.length > 0 && (
        <div className="archival-card p-4 sm:p-5 space-y-4 bg-parchment-50/70">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-navy-900">
                <CheckSquare className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Bulk Treasurer Actions:
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(selectableFiltered.map((m) => m.user_id))}
                className="min-h-[34px] px-3 py-1 rounded border border-parchment-300 bg-white font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
              >
                Select All Visible ({selectableFiltered.length})
              </button>
              {unpaidSelectableFiltered.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(unpaidSelectableFiltered.map((m) => m.user_id))}
                  className="min-h-[34px] px-3 py-1 rounded border border-crimson-700/35 bg-crimson-100/60 font-semibold text-crimson-700 hover:bg-crimson-100 cursor-pointer"
                >
                  Select Visible Unpaid ({unpaidSelectableFiltered.length})
                </button>
              )}
              {activeSelectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="min-h-[34px] px-3 py-1 rounded border border-parchment-300 bg-white font-semibold text-ink-700 hover:bg-parchment-100 cursor-pointer"
                >
                  Clear Selection ({activeSelectedIds.length})
                </button>
              )}
            </div>
            <p className="text-xs text-ink-600">
              {activeSelectedIds.length === 0
                ? 'Check members below after a meeting to record annual dues in one click.'
                : `${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? 'member' : 'members'} selected for bulk dues update.`}
            </p>
          </div>

          {activeSelectedIds.length > 0 && (
            <form
              onSubmit={handleBulkRecordPayment}
              aria-labelledby="bulk-pay-heading"
              className="pt-4 border-t border-gold-400/50 bg-white p-4 rounded-md border space-y-3"
            >
              <h4
                id="bulk-pay-heading"
                className="text-xs font-bold uppercase tracking-wider text-bronze-800"
              >
                Bulk Mark Paid — {activeSelectedIds.length}{' '}
                {activeSelectedIds.length === 1 ? 'Selected Member' : 'Selected Members'}
              </h4>
              <div className="grid gap-3 sm:grid-cols-3 items-end">
                <div>
                  <label htmlFor="bulk-pay-year" className="block text-xs font-bold text-navy-900 mb-1">
                    Paid Through Year
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      id="bulk-pay-year"
                      type="number"
                      required
                      min={1954}
                      max={2150}
                      value={bulkYear}
                      onChange={(e) => setBulkYear(e.target.value)}
                      className="w-24 tabular-nums"
                    />
                    {[currentWinnipegYear, nextYear, nextYear + 1].map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setBulkYear(String(yr))}
                        className={`min-h-[36px] px-2.5 py-1 rounded text-xs font-bold border tabular-nums cursor-pointer ${
                          bulkYear === String(yr)
                            ? 'bg-navy-900 text-white border-navy-900'
                            : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="bulk-pay-method" className="block text-xs font-bold text-navy-900 mb-1">
                    Payment Method
                  </label>
                  <select
                    id="bulk-pay-method"
                    value={bulkMethod}
                    onChange={(e) => setBulkMethod(e.target.value)}
                    className="w-full"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bulk-pay-tier" className="block text-xs font-bold text-navy-900 mb-1">
                    Membership Tier (optional)
                  </label>
                  <select
                    id="bulk-pay-tier"
                    value={bulkTier}
                    onChange={(e) => setBulkTier(e.target.value)}
                    className="w-full"
                  >
                    <option value="">Keep each member’s current tier</option>
                    {DUES_TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        Set all to {tier}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    id="bulk-pay-activate"
                    type="checkbox"
                    checked={bulkActivate}
                    onChange={(e) => setBulkActivate(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <label htmlFor="bulk-pay-activate" className="text-xs font-semibold text-navy-900">
                    Also approve / reactivate any pending or suspended accounts in selection
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={runningBulk}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 rounded-md bg-mint-700 text-white text-xs sm:text-sm font-bold hover:bg-mint-700/90 disabled:opacity-60 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  {runningBulk
                    ? 'Updating Accounts…'
                    : `Mark ${activeSelectedIds.length} Paid Through ${bulkYear || currentWinnipegYear}`}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Members Directory */}
      {filtered.length === 0 ? (
        <div className="archival-card p-8 text-center text-sm text-ink-600">
          No member accounts match this filter.
        </div>
      ) : (
        <ul className="space-y-4 list-none p-0 m-0">
          {filtered.map((member) => {
            const isSelf = member.user_id === currentAdminId;
            const statusMeta = STATUS_STYLE[member.status];
            const isBusy = busyId === member.user_id;
            const exempt = isExemptFromDues(member);
            const paidCurrent = isPaidForYear(member, currentWinnipegYear);
            const isSelected = selectedIdSet.has(member.user_id);

            return (
              <li
                key={member.user_id}
                className={`archival-card p-5 space-y-4 ${
                  isSelected
                    ? 'ring-2 ring-bronze-700 bg-gold-100/20'
                    : member.status === 'pending'
                      ? 'border-l-4 border-l-gold-400'
                      : !exempt && !paidCurrent && member.status === 'active'
                        ? 'border-l-4 border-l-crimson-700'
                        : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {!exempt && (
                      <div className="pt-1">
                        <input
                          id={`select-member-${member.user_id}`}
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleMemberSelection(member.user_id)}
                          aria-label={`Select ${member.display_name} (@${member.username}) for bulk payment`}
                          className="w-5 h-5 cursor-pointer"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${statusMeta.cls}`}
                      >
                        {statusMeta.label}
                      </span>

                      {isOfficerRole(member.role) && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-navy-900 text-gold-300 px-2.5 py-0.5 rounded-full">
                          <Shield className="w-3 h-3" aria-hidden="true" />
                          {OFFICER_ROLE_LABELS[member.role]}
                        </span>
                      )}

                      {member.member_number && (
                        <span className="text-xs font-mono font-bold bg-parchment-100 border border-parchment-300 text-navy-900 px-2 py-0.5 rounded-full">
                          #{member.member_number}
                        </span>
                      )}

                      {/* Dues Status Badge */}
                      {exempt ? (
                        <span className="text-xs font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2.5 py-0.5 rounded-full">
                          Dues Exempt
                        </span>
                      ) : paidCurrent ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-mint-100 text-mint-700 border border-mint-700/25 px-2.5 py-0.5 rounded-full tabular-nums">
                          <CreditCard className="w-3 h-3" aria-hidden="true" />
                          Paid thru {member.dues_paid_through_year}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-crimson-100 text-crimson-700 border border-crimson-700/30 px-2.5 py-0.5 rounded-full tabular-nums">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          {member.dues_paid_through_year
                            ? `Unpaid ${currentWinnipegYear} (last paid ${member.dues_paid_through_year})`
                            : `Unpaid for ${currentWinnipegYear}`}
                        </span>
                      )}

                      {member.auto_suspended_for_year && member.status === 'suspended' && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-crimson-700 text-white px-2.5 py-0.5 rounded-full tabular-nums">
                          Auto-Suspended ({member.auto_suspended_for_year} Dues)
                        </span>
                      )}

                      {isSelf && (
                        <span className="text-xs font-semibold text-ink-600">(Your account)</span>
                      )}
                    </div>

                    <h3 className="font-serif text-xl font-bold text-navy-900">
                      {member.display_name}{' '}
                      <span className="font-sans text-sm font-semibold text-bronze-800">
                        @{member.username}
                      </span>
                    </h3>

                    <p className="text-xs text-ink-600 flex flex-wrap gap-x-3 gap-y-1">
                      {member.contact_email && <span>{member.contact_email}</span>}
                      {member.dues_tier && <span>Tier: <strong>{member.dues_tier}</strong></span>}
                      {member.dues_payment_method && member.dues_paid_at && (
                        <span>
                          Last paid {formatShortDate(member.dues_paid_at)} ({member.dues_payment_method})
                        </span>
                      )}
                      <span>Joined {formatShortDate(member.created_at)}</span>
                      <span>
                        Last sign-in:{' '}
                        {member.last_sign_in_at ? formatShortDate(member.last_sign_in_at) : 'Never'}
                      </span>
                      <span className="tabular-nums">
                        Bulletin: <strong>{member.posts_last_7_days}/3</strong> this week (
                        {member.posts_total} total)
                      </span>
                    </p>

                    {member.admin_notes && (
                      <p className="text-xs text-ink-700 bg-parchment-50 border border-parchment-200 rounded px-2.5 py-1.5 mt-1">
                        <strong>Note:</strong> {member.admin_notes}
                      </p>
                    )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!exempt && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          payingId === member.user_id
                            ? setPayingId(null)
                            : startRecordPayment(member)
                        }
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded bg-bronze-800 text-white text-xs font-bold hover:bg-navy-900 disabled:opacity-60 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                        Record Payment
                      </button>
                    )}

                    {member.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => quickUpdateStatus(member, 'active')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve Member
                      </button>
                    )}

                    {member.status === 'suspended' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => quickUpdateStatus(member, 'active')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 disabled:opacity-60 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Reactivate
                      </button>
                    )}

                    {member.status !== 'suspended' && !isSelf && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => quickUpdateStatus(member, 'suspended')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-ink-700 text-xs font-semibold hover:bg-parchment-100 disabled:opacity-60 cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                        {member.status === 'pending' ? 'Decline' : 'Suspend'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => (editingId === member.user_id ? setEditingId(null) : startEdit(member))}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-navy-900 text-xs font-semibold hover:bg-parchment-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingId(null);
                        setPayingId(null);
                        setResetPwValue('');
                        setResetPwId(resetPwId === member.user_id ? null : member.user_id);
                      }}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-navy-900 text-xs font-semibold hover:bg-parchment-100 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      Reset Password
                    </button>

                    {isFullAdmin && !isSelf && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRequestDelete(member)}
                        aria-label={`Delete member ${member.username}`}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Record Payment Panel */}
                {payingId === member.user_id && (
                  <form
                    onSubmit={(e) => handleRecordPayment(e, member)}
                    className="pt-4 border-t border-parchment-200 bg-parchment-50 p-4 rounded-md space-y-3"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-bronze-800">
                      Record Annual Dues Payment — @{member.username}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3 items-end">
                      <div>
                        <label htmlFor={`pay-yr-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                          Paid Through Year
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            id={`pay-yr-${member.user_id}`}
                            type="number"
                            required
                            min={1954}
                            max={2150}
                            value={payYear}
                            onChange={(e) => setPayYear(e.target.value)}
                            className="w-24 tabular-nums"
                          />
                          {[currentWinnipegYear, nextYear, nextYear + 1].map((yr) => (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => setPayYear(String(yr))}
                              className={`min-h-[36px] px-2.5 py-1 rounded text-xs font-bold border tabular-nums cursor-pointer ${
                                payYear === String(yr)
                                  ? 'bg-navy-900 text-white border-navy-900'
                                  : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                              }`}
                            >
                              {yr}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label htmlFor={`pay-tier-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                          Membership Tier
                        </label>
                        <select
                          id={`pay-tier-${member.user_id}`}
                          value={payTier}
                          onChange={(e) => setPayTier(e.target.value)}
                          className="w-full"
                        >
                          {DUES_TIERS.map((tier) => (
                            <option key={tier} value={tier}>
                              {tier}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor={`pay-method-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                          Payment Method
                        </label>
                        <select
                          id={`pay-method-${member.user_id}`}
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="w-full"
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {member.status !== 'active' && (
                      <div className="flex items-center gap-2">
                        <input
                          id={`pay-act-${member.user_id}`}
                          type="checkbox"
                          checked={payActivate}
                          onChange={(e) => setPayActivate(e.target.checked)}
                          className="w-4 h-4"
                        />
                        <label htmlFor={`pay-act-${member.user_id}`} className="text-xs font-semibold text-navy-900">
                          {member.status === 'pending'
                            ? 'Also approve & activate this member account'
                            : 'Also reactivate this suspended member account'}
                        </label>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="min-h-[40px] px-4 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 disabled:opacity-60 cursor-pointer"
                      >
                        {isBusy ? 'Saving Payment…' : `Mark Paid Through ${payYear || currentWinnipegYear}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayingId(null)}
                        className="min-h-[40px] px-4 py-1.5 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Edit Panel */}
                {editingId === member.user_id && (
                  <form
                    onSubmit={(e) => handleSaveEdit(e, member)}
                    className="pt-4 border-t border-parchment-200 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 bg-parchment-50 p-4 rounded-md"
                  >
                    <div>
                      <label htmlFor={`edit-u-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Username
                      </label>
                      <input
                        id={`edit-u-${member.user_id}`}
                        type="text"
                        required
                        minLength={3}
                        maxLength={30}
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label htmlFor={`edit-n-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Full Name
                      </label>
                      <input
                        id={`edit-n-${member.user_id}`}
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={editDisplayName}
                        onChange={(e) => setEditDisplayName(e.target.value)}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label htmlFor={`edit-e-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Contact Email
                      </label>
                      <input
                        id={`edit-e-${member.user_id}`}
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label htmlFor={`edit-r-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Role
                      </label>
                      <select
                        id={`edit-r-${member.user_id}`}
                        value={editRole}
                        disabled={isSelf || !isFullAdmin}
                        onChange={(e) => setEditRole(e.target.value as AppRole)}
                        className="w-full"
                      >
                        <option value="member">Club Member</option>
                        <option value="admin">Full Admin</option>
                        <option value="treasurer">Treasurer</option>
                        <option value="librarian">Club Librarian</option>
                        <option value="editor">Newsletter / Site Editor</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`edit-memno-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Member # (wallet card)
                      </label>
                      <input
                        id={`edit-memno-${member.user_id}`}
                        type="text"
                        maxLength={30}
                        value={editMemberNumber}
                        onChange={(e) => setEditMemberNumber(e.target.value)}
                        placeholder="e.g., MCC-1042"
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label htmlFor={`edit-yr-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Paid Through Year (blank = unpaid)
                      </label>
                      <input
                        id={`edit-yr-${member.user_id}`}
                        type="number"
                        min={1954}
                        max={2150}
                        value={editPaidYear}
                        onChange={(e) => setEditPaidYear(e.target.value)}
                        placeholder="Unpaid"
                        className="w-full tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor={`edit-tier-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Dues Tier
                      </label>
                      <select
                        id={`edit-tier-${member.user_id}`}
                        value={editDuesTier}
                        onChange={(e) => setEditDuesTier(e.target.value)}
                        className="w-full"
                      >
                        <option value="">Not set</option>
                        {DUES_TIERS.map((tier) => (
                          <option key={tier} value={tier}>
                            {tier}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`edit-method-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Payment Method
                      </label>
                      <select
                        id={`edit-method-${member.user_id}`}
                        value={editPaymentMethod}
                        onChange={(e) => setEditPaymentMethod(e.target.value)}
                        className="w-full"
                      >
                        <option value="">Not set</option>
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2 pt-5">
                      <input
                        id={`edit-exempt-${member.user_id}`}
                        type="checkbox"
                        checked={isOfficerRole(editRole) ? true : editDuesExempt}
                        disabled={isOfficerRole(editRole)}
                        onChange={(e) => setEditDuesExempt(e.target.checked)}
                        className="w-4 h-4"
                      />
                      <label htmlFor={`edit-exempt-${member.user_id}`} className="text-xs font-semibold text-navy-900">
                        Dues Exempt (Life / Honorary)
                      </label>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label htmlFor={`edit-notes-${member.user_id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Executive Notes
                      </label>
                      <input
                        id={`edit-notes-${member.user_id}`}
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="min-h-[40px] px-4 py-1.5 rounded bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                      >
                        {isBusy ? 'Saving…' : 'Save Account Changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[40px] px-4 py-1.5 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Reset Password Panel */}
                {resetPwId === member.user_id && (
                  <form
                    onSubmit={(e) => handleResetPassword(e, member)}
                    className="pt-4 border-t border-parchment-200 flex flex-wrap items-end gap-3 bg-parchment-50 p-4 rounded-md"
                  >
                    <div className="flex-1 min-w-[220px]">
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor={`reset-pw-${member.user_id}`}
                          className="block text-xs font-bold text-navy-900"
                        >
                          New Password for @{member.username} (min 8 chars)
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowResetPw((v) => !v)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 cursor-pointer"
                        >
                          {showResetPw ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Show
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        id={`reset-pw-${member.user_id}`}
                        type={showResetPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={resetPwValue}
                        onChange={(e) => setResetPwValue(e.target.value)}
                        placeholder="Enter a new temporary or chosen password"
                        className="w-full"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="min-h-[44px] px-4 py-2 rounded bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                    >
                      {isBusy ? 'Updating…' : 'Set New Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPwId(null);
                        setResetPwValue('');
                      }}
                      className="min-h-[44px] px-3 py-2 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Native <dialog> Confirmation for Manual Unpaid Suspension */}
      <ConfirmDialog
        open={confirmSuspensionOpen}
        title={`Suspend Unpaid Members for ${currentWinnipegYear}?`}
        message={
          duesStats.unpaidActiveCurrent.length > 0
            ? `This will suspend ${duesStats.unpaidActiveCurrent.length} active non-exempt ${
                duesStats.unpaidActiveCurrent.length === 1 ? 'account' : 'accounts'
              } not marked paid for ${currentWinnipegYear}: ${duesStats.unpaidActiveCurrent
                .map((m) => `@${m.username}`)
                .join(', ')}. Recording their payment later will automatically reactivate their account.`
            : `No active non-exempt members are currently unpaid for ${currentWinnipegYear}.`
        }
        confirmLabel={`Yes, Suspend ${duesStats.unpaidActiveCurrent.length} Unpaid`}
        cancelLabel="Cancel"
        destructive={true}
        onCancel={() => setConfirmSuspensionOpen(false)}
        onConfirm={() => {
          setConfirmSuspensionOpen(false);
          handleRunCurrentYearSuspension();
        }}
      />
    </div>
  );
}
