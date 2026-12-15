import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatShortDate } from '@/lib/dates';
import {
  BULLETIN_CATEGORY_LABELS,
  getSupabaseClient,
  invokeEdgeFunction,
  type BulletinCategory,
  type BulletinPost,
} from '@/lib/supabase';

const CATEGORY_BADGES: Record<BulletinCategory, string> = {
  looking_for: 'bg-gold-100 text-bronze-800 border border-gold-400/50',
  for_sale: 'bg-mint-100 text-mint-700 border border-mint-700/25',
  story: 'bg-navy-100 text-navy-900 border border-navy-900/15',
};

const QUICK_DURATIONS = [7, 14, 30, 60] as const;

type ModerationFilter = 'all' | 'pending' | 'live' | 'rejected' | 'expired';

function isPostCurrentlyLive(post: BulletinPost): boolean {
  if (post.status !== 'approved') return false;
  if (!post.expires_at) return true;
  return new Date(post.expires_at).getTime() > Date.now();
}

function toLocalDateInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

interface BulletinModerationTabProps {
  currentAdminId: string | null;
  posts: BulletinPost[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDelete: (post: BulletinPost) => void;
}

export default function BulletinModerationTab({
  currentAdminId,
  posts,
  onNotify,
  onRefresh,
  onRequestDelete,
}: BulletinModerationTabProps) {
  const [filter, setFilter] = useState<ModerationFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | BulletinCategory>('all');
  const [durationDrafts, setDurationDrafts] = useState<Record<number, number>>({});
  const [customExpiryDrafts, setCustomExpiryDrafts] = useState<Record<number, string>>({});
  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const paths = Array.from(new Set(posts.flatMap((p) => p.photo_paths ?? []).filter(Boolean)));
    if (paths.length === 0) {
      setPhotoUrls({});
      return;
    }

    let cancelled = false;
    supabase.storage
      .from('bulletin-photos')
      .createSignedUrls(paths, 1800)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const map: Record<string, string> = {};
        for (const item of data) {
          if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
        }
        setPhotoUrls(map);
      });

    return () => {
      cancelled = true;
    };
  }, [posts]);

  const counts = useMemo(() => {
    const c = { all: posts.length, pending: 0, live: 0, rejected: 0, expired: 0 };
    for (const p of posts) {
      if (p.status === 'pending') c.pending += 1;
      else if (p.status === 'rejected') c.rejected += 1;
      else if (isPostCurrentlyLive(p)) c.live += 1;
      else c.expired += 1;
    }
    return c;
  }, [posts]);

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (filter === 'all') return true;
      if (filter === 'pending') return p.status === 'pending';
      if (filter === 'rejected') return p.status === 'rejected';
      if (filter === 'live') return isPostCurrentlyLive(p);
      return p.status === 'expired' || (p.status === 'approved' && !isPostCurrentlyLive(p));
    });
  }, [posts, filter, categoryFilter]);

  async function approveOrUpdateDuration(post: BulletinPost, overrideDays?: number) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const days = overrideDays ?? durationDrafts[post.id] ?? post.duration_days ?? 14;
    const clampedDays = Math.min(365, Math.max(1, Math.round(days)));
    const customDateStr = customExpiryDrafts[post.id];
    const notes = (notesDrafts[post.id] ?? post.moderation_notes ?? '').trim() || null;

    let expiresIso: string;
    if (!overrideDays && customDateStr) {
      // End of selected day in local time
      const endOfDay = new Date(`${customDateStr}T23:59:59`);
      if (Number.isNaN(endOfDay.getTime())) {
        onNotify('error', 'Please choose a valid expiration date.');
        return;
      }
      expiresIso = endOfDay.toISOString();
    } else {
      const target = new Date(Date.now() + clampedDays * 24 * 60 * 60 * 1000);
      expiresIso = target.toISOString();
    }

    setBusyId(post.id);
    const { error } = await supabase
      .from('bulletin_posts')
      .update({
        status: 'approved',
        duration_days: clampedDays,
        approved_at: post.approved_at ?? new Date().toISOString(),
        expires_at: expiresIso,
        moderated_by: currentAdminId,
        moderation_notes: notes,
      })
      .eq('id', post.id);
    setBusyId(null);

    if (error) {
      onNotify('error', `Could not update post: ${error.message}`);
      return;
    }

    if (post.status !== 'approved') {
      invokeEdgeFunction(supabase, 'send-club-email', {
        action: 'bulletin_decision',
        postId: post.id,
      }).catch(() => {});
    }

    onNotify(
      'success',
      `"${post.title}" is now live on the Bulletin Board until ${formatShortDate(expiresIso)}.`
    );
    await onRefresh();
  }

  async function rejectPost(post: BulletinPost) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const notes = (notesDrafts[post.id] ?? post.moderation_notes ?? '').trim() || null;
    setBusyId(post.id);
    const { error } = await supabase
      .from('bulletin_posts')
      .update({
        status: 'rejected',
        expires_at: null,
        moderated_by: currentAdminId,
        moderation_notes: notes,
      })
      .eq('id', post.id);
    setBusyId(null);

    if (error) {
      onNotify('error', `Could not reject post: ${error.message}`);
      return;
    }

    invokeEdgeFunction(supabase, 'send-club-email', {
      action: 'bulletin_decision',
      postId: post.id,
    }).catch(() => {});

    onNotify('success', `Marked "${post.title}" as not approved.`);
    await onRefresh();
  }

  async function expireNow(post: BulletinPost) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(post.id);
    const { error } = await supabase
      .from('bulletin_posts')
      .update({
        status: 'expired',
        expires_at: new Date().toISOString(),
        moderated_by: currentAdminId,
      })
      .eq('id', post.id);
    setBusyId(null);

    if (error) {
      onNotify('error', `Could not expire post: ${error.message}`);
      return;
    }

    onNotify('success', `Unpublished "${post.title}" from the live Bulletin Board.`);
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="archival-card p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Community Bulletin Board Moderation
          </h2>
          <p className="text-sm text-ink-700 mt-0.5">
            Review member-submitted Looking For, For Sale, and Collector Story posts before they
            appear in the Members Area. Default duration is <strong>14 days</strong>, and you can
            set any shorter or longer duration or custom expiration date.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-parchment-200">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bulletin posts by status">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'pending', label: `Pending Review (${counts.pending})` },
                { id: 'live', label: `Live Now (${counts.live})` },
                { id: 'expired', label: `Expired / Closed (${counts.expired})` },
                { id: 'rejected', label: `Rejected (${counts.rejected})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                onClick={() => setFilter(opt.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  filter === opt.id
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

          <select
            aria-label="Filter by post type"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | BulletinCategory)}
            className="w-full sm:w-52"
          >
            <option value="all">All Post Types</option>
            <option value="looking_for">Looking For</option>
            <option value="for_sale">For Sale / Trade</option>
            <option value="story">Collector Stories</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="archival-card p-8 text-center text-sm text-ink-600">
          No bulletin board posts match this filter.
        </div>
      ) : (
        <ul className="space-y-5 list-none p-0 m-0">
          {filtered.map((post) => {
            const live = isPostCurrentlyLive(post);
            const draftDays = durationDrafts[post.id] ?? post.duration_days ?? 14;
            const draftCustomDate =
              customExpiryDrafts[post.id] ??
              (live && post.expires_at ? toLocalDateInput(post.expires_at) : '');
            const draftNotes = notesDrafts[post.id] ?? post.moderation_notes ?? '';
            const isBusy = busyId === post.id;

            return (
              <li
                key={post.id}
                className={`archival-card p-6 space-y-4 ${
                  post.status === 'pending' ? 'border-l-4 border-l-gold-400' : ''
                }`}
              >
                {/* Meta header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${CATEGORY_BADGES[post.category]}`}
                      >
                        {BULLETIN_CATEGORY_LABELS[post.category]}
                      </span>
                      {post.status === 'pending' && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2.5 py-0.5 rounded">
                          Pending Approval
                        </span>
                      )}
                      {live && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-mint-100 text-mint-700 px-2.5 py-0.5 rounded">
                          Live until {post.expires_at ? formatShortDate(post.expires_at) : 'No expiry'}
                        </span>
                      )}
                      {post.status === 'rejected' && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-crimson-100 text-crimson-700 px-2.5 py-0.5 rounded">
                          Not Approved
                        </span>
                      )}
                      {((post.status === 'approved' && !live) || post.status === 'expired') && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-parchment-200 text-ink-600 px-2.5 py-0.5 rounded">
                          Expired / Closed
                        </span>
                      )}
                      {post.price_label && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold bg-parchment-100 text-navy-900 px-2.5 py-0.5 rounded border border-parchment-300">
                          <Tag className="w-3 h-3 text-bronze-700" aria-hidden="true" />
                          {post.price_label}
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-xl font-bold text-navy-900">{post.title}</h3>
                    <p className="text-xs text-ink-600">
                      Submitted by <strong className="text-navy-900">{post.author_display_name}</strong>{' '}
                      (@{post.author_username}) on {formatShortDate(post.created_at)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRequestDelete(post)}
                    aria-label={`Delete post ${post.title}`}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>

                {/* Body + Contact + Photos */}
                <div className="bg-parchment-50 border border-parchment-200 rounded-md p-4 space-y-3">
                  <p className="text-sm text-ink-800 whitespace-pre-line leading-relaxed">
                    {post.body}
                  </p>
                  <p className="text-xs text-ink-700 pt-2 border-t border-parchment-200">
                    <strong className="text-navy-900">Member Contact Info:</strong>{' '}
                    {post.contact_info}
                  </p>

                  {post.photo_paths.length > 0 && (
                    <div className="pt-2 border-t border-parchment-200 space-y-2">
                      <p className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-bronze-700" aria-hidden="true" />
                        Attached Coin Photos ({post.photo_paths.length})
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {post.photo_paths.map((path, idx) => {
                          const signed = photoUrls[path];
                          if (!signed) return null;
                          return (
                            <a
                              key={path}
                              href={signed}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block w-24 h-24 rounded border border-parchment-300 overflow-hidden bg-white hover:border-navy-900"
                            >
                              <img
                                src={signed}
                                alt={`${post.title} photo ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Moderation Controls: Duration, Custom Expiry, Note, Approve/Reject/Expire */}
                <div className="pt-3 border-t border-parchment-200 space-y-3">
                  <div className="grid gap-3 md:grid-cols-12 items-end">
                    <div className="md:col-span-5 space-y-1.5">
                      <label
                        htmlFor={`dur-days-${post.id}`}
                        className="block text-xs font-bold text-navy-900"
                      >
                        Display Duration (days from approval — default 14)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          id={`dur-days-${post.id}`}
                          type="number"
                          min={1}
                          max={365}
                          value={draftDays}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value, 10);
                            setDurationDrafts((prev) => ({
                              ...prev,
                              [post.id]: Number.isNaN(val) ? 14 : val,
                            }));
                            setCustomExpiryDrafts((prev) => ({ ...prev, [post.id]: '' }));
                          }}
                          className="w-20 tabular-nums"
                        />
                        {QUICK_DURATIONS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              setDurationDrafts((prev) => ({ ...prev, [post.id]: d }));
                              setCustomExpiryDrafts((prev) => ({ ...prev, [post.id]: '' }));
                            }}
                            className={`min-h-[36px] px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                              draftDays === d && !draftCustomDate
                                ? 'bg-navy-900 text-white border-navy-900'
                                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                            }`}
                          >
                            {d}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="md:col-span-3">
                      <label
                        htmlFor={`exp-date-${post.id}`}
                        className="block text-xs font-bold text-navy-900 mb-1"
                      >
                        Or Exact End Date (optional)
                      </label>
                      <input
                        id={`exp-date-${post.id}`}
                        type="date"
                        value={draftCustomDate}
                        onChange={(e) =>
                          setCustomExpiryDrafts((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        className="w-full"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <label
                        htmlFor={`mod-note-${post.id}`}
                        className="block text-xs font-bold text-navy-900 mb-1"
                      >
                        Executive Note (optional — visible to author)
                      </label>
                      <input
                        id={`mod-note-${post.id}`}
                        type="text"
                        value={draftNotes}
                        onChange={(e) =>
                          setNotesDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Reason if rejected or scheduling note…"
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => approveOrUpdateDuration(post)}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      {live
                        ? 'Update Expiration'
                        : post.status === 'pending'
                          ? `Approve & Publish (${draftCustomDate ? `until ${draftCustomDate}` : `${draftDays} days`})`
                          : `Re-Approve (${draftCustomDate ? `until ${draftCustomDate}` : `${draftDays} days`})`}
                    </button>

                    {live && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => approveOrUpdateDuration(post, 14)}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-xs font-semibold hover:bg-parchment-100 cursor-pointer"
                        >
                          <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                          Extend +14d from Today
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => expireNow(post)}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-ink-700 text-xs font-semibold hover:bg-parchment-100 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Expire Now
                        </button>
                      </>
                    )}

                    {post.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => rejectPost(post)}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
