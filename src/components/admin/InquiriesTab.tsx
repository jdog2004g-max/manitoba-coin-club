import { useMemo, useState } from 'react';
import { Archive, CheckCircle2, Mail, MailOpen, Trash2 } from 'lucide-react';
import { formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  type Inquiry,
  type InquiryStatus,
  type InquiryType,
} from '@/lib/supabase';

const TYPE_LABELS: Record<InquiryType, string> = {
  general: 'General',
  membership: 'Membership',
  coin_show: 'Coin Show',
  dealer_table: 'Dealer Table',
  appraisal: 'Appraisal',
  other: 'Other',
};

const STATUS_BADGES: Record<InquiryStatus, string> = {
  new: 'bg-gold-100 text-bronze-800',
  read: 'bg-navy-100 text-navy-900',
  replied: 'bg-mint-100 text-mint-700',
  archived: 'bg-parchment-200 text-ink-600',
};

interface InquiriesTabProps {
  inquiries: Inquiry[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDelete: (inquiry: Inquiry) => void;
}

export default function InquiriesTab({
  inquiries,
  onNotify,
  onRefresh,
  onRequestDelete,
}: InquiriesTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryStatus>('all');
  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return inquiries;
    return inquiries.filter((item) => item.status === statusFilter);
  }, [inquiries, statusFilter]);

  const counts = useMemo(() => {
    const map = { all: inquiries.length, new: 0, read: 0, replied: 0, archived: 0 };
    for (const item of inquiries) {
      map[item.status] += 1;
    }
    return map;
  }, [inquiries]);

  async function updateStatus(item: Inquiry, status: InquiryStatus) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusyId(item.id);
    const { error } = await supabase.from('inquiries').update({ status }).eq('id', item.id);
    setBusyId(null);
    if (error) {
      onNotify('error', `Could not update status: ${error.message}`);
      return;
    }
    onNotify('success', `Marked inquiry from ${item.sender_name} as ${status}.`);
    await onRefresh();
  }

  async function saveNotes(item: Inquiry) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const draft = notesDrafts[item.id] ?? item.admin_notes ?? '';
    setBusyId(item.id);
    const { error } = await supabase
      .from('inquiries')
      .update({ admin_notes: draft.trim() || null })
      .eq('id', item.id);
    setBusyId(null);
    if (error) {
      onNotify('error', `Could not save notes: ${error.message}`);
      return;
    }
    onNotify('success', `Saved executive notes for ${item.sender_name}.`);
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="archival-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Member &amp; Visitor Inbox
          </h2>
          <p className="text-sm text-ink-700 mt-0.5">
            Messages submitted via the built-in contact form on About &amp; Contact. Only
            Executive Admins can view this inbox.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'new', 'read', 'replied', 'archived'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-semibold border cursor-pointer capitalize ${
                statusFilter === status
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
              }`}
            >
              {status} ({counts[status]})
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="archival-card p-8 text-center space-y-1">
          <p className="font-serif text-xl font-bold text-navy-900">
            {inquiries.length === 0 ? 'Inbox is empty' : `No ${statusFilter} inquiries`}
          </p>
          <p className="text-sm text-ink-600">
            {inquiries.length === 0
              ? 'New visitor and membership inquiries submitted on the website will appear here.'
              : 'Select another status filter above to view other messages.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-4 list-none p-0 m-0">
          {filtered.map((item) => {
            const notesValue = notesDrafts[item.id] ?? item.admin_notes ?? '';
            const replyMailto = `mailto:${encodeURIComponent(item.sender_email)}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`;
            const isBusy = busyId === item.id;

            return (
              <li
                key={item.id}
                className={`archival-card p-6 space-y-4 ${
                  item.status === 'new' ? 'border-l-4 border-l-bronze-700' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${STATUS_BADGES[item.status]}`}
                      >
                        {item.status}
                      </span>
                      <span className="text-xs font-semibold bg-parchment-100 text-ink-700 px-2.5 py-0.5 rounded-full">
                        {TYPE_LABELS[item.inquiry_type]}
                      </span>
                      <span className="text-xs text-ink-500 tabular-nums">
                        {formatShortDate(item.created_at.slice(0, 10))}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl font-bold text-navy-900 mt-1.5">
                      {item.subject}
                    </h3>
                    <p className="text-sm text-ink-700 mt-0.5">
                      From <strong className="text-navy-900">{item.sender_name}</strong> (
                      <a
                        href={replyMailto}
                        className="text-bronze-800 font-semibold underline underline-offset-4"
                      >
                        {item.sender_email}
                      </a>
                      )
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={replyMailto}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-semibold no-underline hover:bg-navy-800"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      Reply via Email
                    </a>
                    {item.status !== 'read' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(item, 'read')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Read
                      </button>
                    )}
                    {item.status !== 'replied' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(item, 'replied')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-mint-700/35 bg-mint-100/60 text-xs font-semibold text-mint-700 hover:bg-mint-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Replied
                      </button>
                    )}
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(item, 'archived')}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-ink-700 hover:bg-parchment-100 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        Archive
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestDelete(item)}
                      aria-label={`Delete inquiry from ${item.sender_name}`}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="bg-parchment-50 border border-parchment-200 rounded-md p-4 text-sm sm:text-base text-ink-900 whitespace-pre-line leading-relaxed">
                  {item.message}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end pt-1">
                  <div className="flex-1">
                    <label
                      htmlFor={`inquiry-notes-${item.id}`}
                      className="block text-xs font-bold uppercase tracking-wider text-ink-600 mb-1"
                    >
                      Private Executive Notes
                    </label>
                    <input
                      id={`inquiry-notes-${item.id}`}
                      type="text"
                      value={notesValue}
                      onChange={(e) =>
                        setNotesDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="e.g., Treasurer replied with e-Transfer instructions on Jan 4…"
                      className="w-full"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => saveNotes(item)}
                    className="min-h-[48px] px-4 py-2 rounded-md border border-navy-900/25 bg-white text-navy-900 font-semibold text-sm hover:bg-parchment-100 cursor-pointer"
                  >
                    Save Note
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
