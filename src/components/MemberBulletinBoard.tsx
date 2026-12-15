import { useCallback, useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Coins,
  Image as ImageIcon,
  MessageSquarePlus,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { formatShortDate } from '@/lib/dates';
import { withBase } from '@/lib/paths';
import {
  BULLETIN_CATEGORY_LABELS,
  getSupabaseClient,
  invokeEdgeFunction,
  type BulletinCategory,
  type BulletinPost,
  type BulletinQuota,
  type MemberProfile,
} from '@/lib/supabase';

const CATEGORY_BADGES: Record<BulletinCategory, string> = {
  looking_for: 'bg-gold-100 text-bronze-800 border border-gold-400/50',
  for_sale: 'bg-mint-100 text-mint-700 border border-mint-700/25',
  story: 'bg-navy-100 text-navy-900 border border-navy-900/15',
};

const STATUS_BADGES: Record<BulletinPost['status'], { label: string; cls: string }> = {
  pending: { label: 'Pending Approval', cls: 'bg-gold-100 text-bronze-800' },
  approved: { label: 'Live on Board', cls: 'bg-mint-100 text-mint-700' },
  rejected: { label: 'Not Approved', cls: 'bg-crimson-100 text-crimson-700' },
  expired: { label: 'Closed / Expired', cls: 'bg-parchment-200 text-ink-600' },
};

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'coin-photo'
  );
}

function formatExpiryCountdown(expiresAt: string | null): string {
  if (!expiresAt) return 'No expiry set';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days === 1) return 'Expires within 1 day';
  return `Expires in ${days} days (${formatShortDate(expiresAt)})`;
}

interface MemberBulletinBoardProps {
  userId: string;
  isAdmin: boolean;
  profile: MemberProfile | null;
}

export default function MemberBulletinBoard({
  userId,
  isAdmin,
  profile,
}: MemberBulletinBoardProps) {
  const [posts, setPosts] = useState<BulletinPost[]>([]);
  const [quota, setQuota] = useState<BulletinQuota | null>(null);
  const [photoUrlMap, setPhotoUrlMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'all' | BulletinCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'board' | 'mine'>('board');

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [category, setCategory] = useState<BulletinCategory>('looking_for');
  const [title, setTitle] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [body, setBody] = useState('');
  const [contactInfo, setContactInfo] = useState(
    profile?.contact_email
      ? `Email ${profile.contact_email} or find me at the next monthly meeting`
      : 'Find me at the next monthly MCC meeting'
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Lightbox & close confirmation
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; alt: string } | null>(null);
  const [closingPost, setClosingPost] = useState<BulletinPost | null>(null);

  const searchId = useId();
  const titleId = useId();
  const categoryId = useId();
  const priceId = useId();
  const bodyId = useId();
  const contactId = useId();
  const photoInputId = useId();

  useEffect(() => {
    const urls = selectedFiles.map((file) => URL.createObjectURL(file));
    setPreviewUrls(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [selectedFiles]);

  useEffect(() => {
    const dialog = lightboxRef.current;
    if (!dialog) return;
    if (lightboxImage && !dialog.open) {
      dialog.showModal();
    } else if (!lightboxImage && dialog.open) {
      dialog.close();
    }
  }, [lightboxImage]);

  useEffect(() => {
    const dialog = lightboxRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      setLightboxImage(null);
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const loadBoard = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setLoading(true);
    setErrorMsg(null);

    const [postsRes, quotaRes] = await Promise.all([
      supabase
        .from('bulletin_posts')
        .select('*')
        .order('approved_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      supabase.rpc('get_my_bulletin_quota'),
    ]);

    if (postsRes.error) {
      setErrorMsg(`Could not load the Community Bulletin Board: ${postsRes.error.message}`);
      setLoading(false);
      return;
    }

    const loadedPosts = (postsRes.data as BulletinPost[]) ?? [];
    setPosts(loadedPosts);

    if (!quotaRes.error && quotaRes.data) {
      setQuota(quotaRes.data as BulletinQuota);
    }

    // Batch-sign all attached coin photos in one Storage request
    const uniquePaths = Array.from(
      new Set(loadedPosts.flatMap((p) => p.photo_paths ?? []).filter(Boolean))
    );
    if (uniquePaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from('bulletin-photos')
        .createSignedUrls(uniquePaths, 1800);
      if (signed) {
        const nextMap: Record<string, string> = {};
        for (const item of signed) {
          if (item.path && item.signedUrl) {
            nextMap[item.path] = item.signedUrl;
          }
        }
        setPhotoUrlMap(nextMap);
      }
    } else {
      setPhotoUrlMap({});
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const nowMs = Date.now();

  const liveBoardPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (p.status !== 'approved') return false;
      if (p.expires_at && new Date(p.expires_at).getTime() <= nowMs) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.author_display_name.toLowerCase().includes(q) ||
        p.author_username.toLowerCase().includes(q) ||
        (p.price_label && p.price_label.toLowerCase().includes(q))
      );
    });
  }, [posts, categoryFilter, searchQuery, nowMs]);

  const myPosts = useMemo(
    () => posts.filter((p) => p.author_id === userId),
    [posts, userId]
  );

  const myPendingCount = useMemo(
    () => myPosts.filter((p) => p.status === 'pending').length,
    [myPosts]
  );

  function handleSelectPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const incoming = Array.from(fileList);
    const combined = [...selectedFiles];

    for (const file of incoming) {
      if (combined.length >= MAX_PHOTOS) {
        setErrorMsg(`You can attach up to ${MAX_PHOTOS} coin photos per post.`);
        break;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setErrorMsg(`"${file.name}" is not a supported image format. Please use JPG, PNG, or WebP.`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 5 MB per-photo limit.`);
        continue;
      }
      combined.push(file);
    }

    setSelectedFiles(combined);
  }

  async function handleSubmitPost(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isAdmin && quota && quota.remaining <= 0) {
      setErrorMsg('You have already reached the limit of 3 posts per 7-day period.');
      return;
    }

    if (title.trim().length < 3) {
      setErrorMsg('Please enter a post title (at least 3 characters).');
      return;
    }
    if (body.trim().length < 10) {
      setErrorMsg('Please write at least a brief description or story (10+ characters).');
      return;
    }
    if (contactInfo.trim().length < 3) {
      setErrorMsg('Please tell fellow members how to reach you.');
      return;
    }

    setSubmitting(true);
    const uploadedPaths: string[] = [];

    try {
      // 1. Upload any selected coin photos to private bucket bulletin-photos/<userId>/...
      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const storagePath = `${userId}/${Date.now()}-${i}-${sanitizeSlug(file.name)}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('bulletin-photos')
          .upload(storagePath, file, { contentType: file.type, upsert: false });

        if (uploadErr) {
          throw new Error(`Photo upload failed: ${uploadErr.message}`);
        }
        uploadedPaths.push(storagePath);
      }

      // 2. Insert post (server trigger enforces pending status, 14-day default, and 3/week cap)
      const { data: insertedPost, error: insertErr } = await supabase
        .from('bulletin_posts')
        .insert({
          author_id: userId,
          author_username: profile?.username ?? 'member',
          author_display_name: profile?.display_name ?? 'MCC Member',
          category,
          title: title.trim(),
          body: body.trim(),
          price_label: priceLabel.trim() || null,
          contact_info: contactInfo.trim(),
          photo_paths: uploadedPaths,
          status: 'pending',
          duration_days: 14,
        })
        .select('id')
        .single();

      if (insertErr) {
        if (uploadedPaths.length > 0) {
          await supabase.storage.from('bulletin-photos').remove(uploadedPaths);
        }
        throw new Error(insertErr.message);
      }

      if (insertedPost?.id) {
        invokeEdgeFunction(supabase, 'send-club-email', {
          action: 'new_bulletin_post',
          postId: insertedPost.id,
        }).catch(() => {});
      }

      setTitle('');
      setPriceLabel('');
      setBody('');
      setSelectedFiles([]);
      setComposerOpen(false);
      setViewMode('mine');
      await loadBoard();
      setSuccessMsg(
        'Your post has been submitted for Executive Admin approval! Once approved, it will stay live for 14 days (or as set by the Executive).'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit bulletin post.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmClosePost(post: BulletinPost) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setErrorMsg(null);
    const { error } = await supabase.rpc('close_my_bulletin_post', {
      target_post_id: post.id,
    });
    if (error) {
      setErrorMsg(`Could not close post: ${error.message}`);
      return;
    }
    setSuccessMsg(`Closed "${post.title}" — it is no longer listed on the active board.`);
    await loadBoard();
  }

  const remainingPosts = quota ? quota.remaining : 3;
  const atWeeklyLimit = !isAdmin && quota !== null && quota.remaining <= 0;

  return (
    <div className="space-y-6">
      {/* Header & Weekly Quota Callout */}
      <div className="archival-card p-5 sm:p-6 bg-parchment-100/70 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Community Bulletin Board
          </h2>
          <p className="text-sm text-ink-700 leading-relaxed">
            Share coins you are looking for, offer pieces for sale or trade, or share numismatic
            stories with fellow Manitoba Coin Club members. Posts require Executive Admin approval
            and stay up for <strong>14 days</strong> by default.
          </p>
          {quota && (
            <p className="text-xs font-semibold text-navy-900 pt-1 flex flex-wrap items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-bronze-700 shrink-0" aria-hidden="true" />
              {isAdmin ? (
                <span>Executive Admin: no weekly posting cap.</span>
              ) : atWeeklyLimit ? (
                <span className="text-crimson-700">
                  Weekly limit reached (3 of 3 posts used in the last 7 days).
                  {quota.next_slot_at
                    ? ` Next slot opens ${formatShortDate(quota.next_slot_at)}.`
                    : ''}
                </span>
              ) : (
                <span>
                  Weekly allowance:{' '}
                  <strong className="tabular-nums text-bronze-800">
                    {remainingPosts} of {quota.limit_per_week}
                  </strong>{' '}
                  {remainingPosts === 1 ? 'post' : 'posts'} remaining this week.
                </span>
              )}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setComposerOpen((v) => !v);
            setErrorMsg(null);
          }}
          disabled={atWeeklyLimit && !composerOpen}
          className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-55 cursor-pointer shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
          {composerOpen ? 'Close Post Form' : 'New Bulletin Post'}
        </button>
      </div>

      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-md bg-mint-100 border border-mint-700/30 text-sm text-mint-700 font-medium flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-sm text-crimson-700 font-medium"
        >
          {errorMsg}
        </div>
      )}

      {/* New Post Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmitPost}
          aria-labelledby="bulletin-composer-heading"
          className="archival-card p-6 sm:p-8 border-t-4 border-t-gold-400 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="bulletin-composer-heading" className="font-serif text-xl font-bold text-navy-900">
                Submit a Community Bulletin Post
              </h3>
              <p className="text-xs text-ink-600 mt-0.5">
                Posting as <strong>{profile?.display_name ?? 'MCC Member'}</strong> (@
                {profile?.username ?? 'member'}) · Limit 3 posts per 7 days · Admin approval required
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-xs font-semibold text-ink-600 hover:text-navy-900 underline cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={categoryId} className="block text-sm font-bold text-navy-900 mb-1">
                Post Type <span aria-hidden="true">*</span>
              </label>
              <select
                id={categoryId}
                value={category}
                onChange={(e) => setCategory(e.target.value as BulletinCategory)}
                className="w-full"
              >
                <option value="looking_for">Looking For (Coin / Banknote Wanted)</option>
                <option value="for_sale">For Sale / Trade</option>
                <option value="story">Collector Story / Show &amp; Tell</option>
              </select>
            </div>

            <div>
              <label htmlFor={priceId} className="block text-sm font-bold text-navy-900 mb-1">
                {category === 'story' ? 'Coin / Series Reference (optional)' : 'Asking Price / Budget (optional)'}
              </label>
              <input
                id={priceId}
                type="text"
                maxLength={60}
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder={
                  category === 'for_sale'
                    ? 'e.g., $45 CAD or Trade / OBO'
                    : category === 'looking_for'
                      ? 'e.g., Up to $80 CAD depending on grade'
                      : 'e.g., 1935 Voyageur Silver Dollar'
                }
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor={titleId} className="block text-sm font-bold text-navy-900 mb-1">
              Headline <span aria-hidden="true">*</span>
            </label>
            <input
              id={titleId}
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'looking_for'
                  ? 'e.g., Looking for 1948 Canadian Silver Dollar (VF–EF)'
                  : category === 'for_sale'
                    ? 'e.g., 1967 Centennial Silver Proof-Like Set in Original Case'
                    : 'e.g., Found a 1926 Near-6 Nickel in a Winnipeg Estate Roll!'
              }
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor={bodyId} className="block text-sm font-bold text-navy-900 mb-1">
              Details / Story <span aria-hidden="true">*</span>
            </label>
            <textarea
              id={bodyId}
              rows={5}
              required
              minLength={10}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Include dates, mint marks, grading notes, condition details, or share your collector story…"
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor={contactId} className="block text-sm font-bold text-navy-900 mb-1">
              Preferred Contact Method (visible to MCC members only) <span aria-hidden="true">*</span>
            </label>
            <input
              id={contactId}
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="e.g., Email member@example.com, text 204-555-0199, or meet at next Saturday meeting"
              className="w-full"
            />
          </div>

          {/* Optional Coin Photos (up to 3) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={photoInputId} className="block text-sm font-bold text-navy-900">
                Coin Photos (optional — up to {MAX_PHOTOS} images, JPG/PNG/WebP, max 5 MB each)
              </label>
              <span className="text-xs text-ink-600 tabular-nums">
                {selectedFiles.length} / {MAX_PHOTOS} selected
              </span>
            </div>

            {selectedFiles.length < MAX_PHOTOS && (
              <label
                htmlFor={photoInputId}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-md border border-parchment-300 bg-parchment-50 text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Add Coin Photo
                <input
                  id={photoInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    handleSelectPhotos(e.target.files);
                    e.target.value = '';
                  }}
                  className="visually-hidden"
                />
              </label>
            )}

            {previewUrls.length > 0 && (
              <div className="flex flex-wrap gap-3 pt-1">
                {previewUrls.map((url, idx) => (
                  <div
                    key={url}
                    className="relative w-24 h-24 rounded-md overflow-hidden border border-parchment-300 bg-white"
                  >
                    <img
                      src={url}
                      alt={`Selected coin photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() =>
                        setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-navy-950/85 text-white flex items-center justify-center hover:bg-crimson-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting || atWeeklyLimit}
              className="min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting Post…' : 'Submit for Executive Approval'}
            </button>
            <p className="text-xs text-ink-600">
              Buy/sell transactions are solely between club members; MCC does not broker sales. See{' '}
              <a
                href={withBase('/terms#bulletin')}
                className="text-bronze-800 font-semibold underline underline-offset-4 hover:text-navy-900"
              >
                Bulletin Board Terms of Use
              </a>
              .
            </p>
          </div>
        </form>
      )}

      {/* Board View Switcher (Active Board vs My Submissions) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Bulletin view">
          <button
            type="button"
            aria-pressed={viewMode === 'board'}
            onClick={() => setViewMode('board')}
            className={`min-h-[40px] px-4 py-1.5 rounded-md text-sm font-bold border cursor-pointer ${
              viewMode === 'board'
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
            }`}
          >
            Active Bulletin Board ({liveBoardPosts.length})
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'mine'}
            onClick={() => setViewMode('mine')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md text-sm font-bold border cursor-pointer ${
              viewMode === 'mine'
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
            }`}
          >
            My Submissions ({myPosts.length})
            {myPendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-xs bg-gold-300 text-navy-950 font-bold tabular-nums">
                {myPendingCount} pending
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Filters (Active Board View) */}
      {viewMode === 'board' && (
        <search className="archival-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bulletin posts by type">
              {(
                [
                  { id: 'all', label: 'All Posts' },
                  { id: 'looking_for', label: 'Looking For' },
                  { id: 'for_sale', label: 'For Sale / Trade' },
                  { id: 'story', label: 'Collector Stories' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={categoryFilter === opt.id}
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    categoryFilter === opt.id
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <label htmlFor={searchId} className="visually-hidden">
                Search bulletin posts
              </label>
              <Search
                className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search coins, dates, stories…"
                className="w-full pl-10"
              />
            </div>
          </div>
        </search>
      )}

      {/* Post Feed */}
      {loading ? (
        <div className="archival-card p-8 text-center text-sm text-ink-600">
          Loading Community Bulletin Board…
        </div>
      ) : viewMode === 'board' ? (
        liveBoardPosts.length === 0 ? (
          <div className="archival-card p-8 text-center space-y-2">
            <Coins className="w-8 h-8 text-bronze-700 mx-auto" aria-hidden="true" />
            <p className="font-serif text-xl font-bold text-navy-900">
              No active bulletin posts yet
            </p>
            <p className="text-sm text-ink-600 max-w-md mx-auto">
              Be the first member to post a coin you’re looking for, list a spare piece for sale or
              trade, or share a collecting story!
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {liveBoardPosts.map((post) => (
              <article
                key={post.id}
                className="archival-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${CATEGORY_BADGES[post.category]}`}
                    >
                      {BULLETIN_CATEGORY_LABELS[post.category]}
                    </span>
                    {post.price_label && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-parchment-100 text-navy-900 px-2.5 py-0.5 rounded border border-parchment-300">
                        <Tag className="w-3 h-3 text-bronze-700" aria-hidden="true" />
                        {post.price_label}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-serif text-xl font-bold text-navy-900 leading-snug">
                      {post.title}
                    </h3>
                    <p className="text-xs text-ink-600 mt-1">
                      Posted by <strong className="text-navy-900">{post.author_display_name}</strong>{' '}
                      (@{post.author_username}) ·{' '}
                      {formatShortDate(post.approved_at ?? post.created_at)}
                    </p>
                  </div>

                  <p className="text-sm text-ink-700 leading-relaxed whitespace-pre-line">
                    {post.body}
                  </p>

                  {/* Attached Coin Photos */}
                  {post.photo_paths && post.photo_paths.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {post.photo_paths.map((path, idx) => {
                        const signed = photoUrlMap[path];
                        if (!signed) return null;
                        return (
                          <button
                            key={path}
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                url: signed,
                                alt: `${post.title} — photo ${idx + 1}`,
                              })
                            }
                            aria-label={`View larger photo ${idx + 1} for ${post.title}`}
                            className="group relative w-24 h-24 rounded-md overflow-hidden border border-parchment-300 bg-parchment-50 cursor-pointer hover:border-navy-900"
                          >
                            <img
                              src={signed}
                              alt={`${post.title} — coin photo ${idx + 1}`}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-parchment-200 space-y-2">
                  <div className="bg-parchment-50 border border-parchment-200 rounded px-3 py-2 text-xs text-ink-700">
                    <strong className="text-navy-900">Contact:</strong> {post.contact_info}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatExpiryCountdown(post.expires_at)}
                    </span>
                    {post.author_id === userId && (
                      <button
                        type="button"
                        onClick={() => setClosingPost(post)}
                        className="font-semibold text-crimson-700 hover:underline cursor-pointer"
                      >
                        Mark Closed / Remove
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : myPosts.length === 0 ? (
        <div className="archival-card p-8 text-center space-y-2">
          <Sparkles className="w-7 h-7 text-bronze-700 mx-auto" aria-hidden="true" />
          <p className="font-serif text-xl font-bold text-navy-900">
            You haven’t submitted any posts yet
          </p>
          <p className="text-sm text-ink-600">
            Click <strong>New Bulletin Post</strong> above to submit a Looking For, For Sale, or
            Collector Story post.
          </p>
        </div>
      ) : (
        <ul className="space-y-4 list-none p-0 m-0">
          {myPosts.map((post) => {
            const isPastExpiry =
              post.status === 'approved' &&
              Boolean(post.expires_at) &&
              new Date(post.expires_at!).getTime() <= nowMs;
            const badge = isPastExpiry ? STATUS_BADGES.expired : STATUS_BADGES[post.status];

            return (
              <li key={post.id} className="archival-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${CATEGORY_BADGES[post.category]}`}
                    >
                      {BULLETIN_CATEGORY_LABELS[post.category]}
                    </span>
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    {post.photo_paths.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-600">
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        {post.photo_paths.length}{' '}
                        {post.photo_paths.length === 1 ? 'photo' : 'photos'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-ink-500">
                    Submitted {formatShortDate(post.created_at)}
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-lg font-bold text-navy-900">{post.title}</h3>
                  <p className="text-sm text-ink-700 mt-1 whitespace-pre-line">{post.body}</p>
                </div>

                {post.moderation_notes && (
                  <div className="p-3 rounded bg-parchment-50 border border-parchment-200 text-xs text-ink-700">
                    <strong className="text-navy-900">Executive Note:</strong>{' '}
                    {post.moderation_notes}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600 pt-2 border-t border-parchment-200">
                  <span>
                    {post.status === 'approved' && !isPastExpiry
                      ? formatExpiryCountdown(post.expires_at)
                      : post.status === 'pending'
                        ? 'Awaiting Executive Admin review (will stay live 14 days by default once approved)'
                        : 'Not currently visible on the active board'}
                  </span>
                  {(post.status === 'pending' || (post.status === 'approved' && !isPastExpiry)) && (
                    <button
                      type="button"
                      onClick={() => setClosingPost(post)}
                      className="font-semibold text-crimson-700 hover:underline cursor-pointer"
                    >
                      {post.status === 'pending' ? 'Withdraw Submission' : 'Mark Closed / Remove'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Native <dialog> Photo Lightbox */}
      <dialog
        ref={lightboxRef}
        aria-label={lightboxImage?.alt ?? 'Coin photo preview'}
        className="w-[min(94vw,52rem)] rounded-lg bg-navy-950 text-white p-0 shadow-2xl border border-gold-400/40 m-auto"
      >
        {lightboxImage && (
          <div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/15">
              <p className="text-sm font-semibold text-white truncate">{lightboxImage.alt}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close photo preview"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-white/25 text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 flex justify-center bg-black/40">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.alt}
                className="max-h-[75vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        )}
      </dialog>

      {/* Native <dialog> Close Post Confirmation */}
      <ConfirmDialog
        open={Boolean(closingPost)}
        title={closingPost?.status === 'pending' ? 'Withdraw Bulletin Submission?' : 'Close Bulletin Listing?'}
        message={
          closingPost
            ? `Remove "${closingPost.title}" from the Community Bulletin Board? (Note: closing a post does not reset your 3-posts-per-week allowance.)`
            : ''
        }
        confirmLabel="Yes, Close Post"
        cancelLabel="Keep Active"
        destructive={true}
        onCancel={() => setClosingPost(null)}
        onConfirm={() => {
          const target = closingPost;
          setClosingPost(null);
          if (target) handleConfirmClosePost(target);
        }}
      />
    </div>
  );
}
