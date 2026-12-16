import { useCallback, useEffect, useId, useMemo, useState, type SyntheticEvent } from 'react';
import { BookMarked, CheckCircle2, Clock, Search, X } from 'lucide-react';
import { formatLongDate, formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  invokeEdgeFunction,
  LIBRARY_CATEGORIES,
  type LibraryBook,
  type LibraryBookStatus,
  type LibraryCategory,
  type LibraryRequest,
  type Meeting,
  type MemberProfile,
} from '@/lib/supabase';

const BOOK_STATUS_META: Record<LibraryBookStatus, { label: string; cls: string }> = {
  available: { label: 'Available', cls: 'bg-mint-100 text-mint-700 border border-mint-700/25' },
  reserved: { label: 'Reserved for Meeting', cls: 'bg-gold-100 text-bronze-800 border border-gold-400/50' },
  checked_out: { label: 'Checked Out', cls: 'bg-parchment-200 text-ink-700' },
  reference_only: { label: 'Reference Only', cls: 'bg-navy-100 text-navy-900' },
};

const REQUEST_STATUS_META: Record<LibraryRequest['status'], { label: string; cls: string }> = {
  requested: { label: 'Requested', cls: 'bg-gold-100 text-bronze-800' },
  packed: { label: 'Packed for Next Meeting', cls: 'bg-navy-100 text-navy-900' },
  checked_out: { label: 'Checked Out to You', cls: 'bg-mint-100 text-mint-700' },
  returned: { label: 'Returned', cls: 'bg-parchment-200 text-ink-600' },
  cancelled: { label: 'Cancelled', cls: 'bg-parchment-200 text-ink-500' },
};

interface MemberLibraryTabProps {
  userId: string;
  profile: MemberProfile | null;
}

export default function MemberLibraryTab({ userId, profile }: MemberLibraryTabProps) {
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [requests, setRequests] = useState<LibraryRequest[]>([]);
  const [nextMeetingLabel, setNextMeetingLabel] = useState('Next Monthly Meeting');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | LibraryCategory>('All');
  const [availableOnly, setAvailableOnly] = useState(false);

  // Inline request form
  const [requestingBookId, setRequestingBookId] = useState<number | null>(null);
  const [meetingChoice, setMeetingChoice] = useState('');
  const [memberNote, setMemberNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const searchId = useId();

  const loadLibrary = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setLoading(true);

    const todayIso = new Date().toISOString().slice(0, 10);
    const [booksRes, reqRes, mtgRes] = await Promise.all([
      supabase
        .from('library_books')
        .select('*')
        .order('category', { ascending: true })
        .order('title', { ascending: true }),
      supabase
        .from('library_requests')
        .select('*')
        .eq('requester_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('meetings')
        .select('*')
        .eq('is_published', true)
        .eq('is_cancelled', false)
        .gte('meeting_date', todayIso)
        .order('meeting_date', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!booksRes.error) setBooks((booksRes.data as LibraryBook[]) ?? []);
    if (!reqRes.error) setRequests((reqRes.data as LibraryRequest[]) ?? []);
    if (!mtgRes.error && mtgRes.data) {
      const m = mtgRes.data as Meeting;
      setNextMeetingLabel(formatLongDate(m.meeting_date));
    }

    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const bookMap = useMemo(() => {
    const map = new Map<number, LibraryBook>();
    for (const b of books) map.set(b.id, b);
    return map;
  }, [books]);

  const activeRequestBookIds = useMemo(() => {
    const set = new Set<number>();
    for (const r of requests) {
      if (['requested', 'packed', 'checked_out'].includes(r.status)) {
        set.add(r.book_id);
      }
    }
    return set;
  }, [requests]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: books.length };
    for (const c of LIBRARY_CATEGORIES) counts[c] = 0;
    for (const b of books) {
      counts[b.category] = (counts[b.category] ?? 0) + 1;
    }
    return counts;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (availableOnly && b.status !== 'available') return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.author && b.author.toLowerCase().includes(q)) ||
        (b.call_number && b.call_number.toLowerCase().includes(q)) ||
        (b.edition_year && b.edition_year.toLowerCase().includes(q)) ||
        (b.format && b.format.toLowerCase().includes(q)) ||
        (b.isbn && b.isbn.toLowerCase().includes(q)) ||
        (b.notes && b.notes.toLowerCase().includes(q)) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [books, searchQuery, categoryFilter, availableOnly]);

  async function handleSubmitRequest(e: SyntheticEvent<HTMLFormElement>, book: LibraryBook) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSubmittingReq(true);
    setFeedback(null);

    const targetLabel = (meetingChoice.trim() || nextMeetingLabel).slice(0, 100);

    const { data, error } = await supabase
      .from('library_requests')
      .insert({
        book_id: book.id,
        requester_id: userId,
        requester_username: profile?.username ?? 'member',
        requester_display_name: profile?.display_name ?? 'MCC Member',
        target_meeting_label: targetLabel,
        member_note: memberNote.trim() || null,
        status: 'requested',
      })
      .select('id')
      .single();

    setSubmittingReq(false);

    if (error) {
      setFeedback({ kind: 'error', text: error.message });
      return;
    }

    // Fire-and-forget alert to Admin/Librarian
    if (data?.id) {
      invokeEdgeFunction(supabase, 'send-club-email', {
        action: 'new_library_request',
        requestId: data.id,
      }).catch(() => {});
    }

    setRequestingBookId(null);
    setMemberNote('');
    setFeedback({
      kind: 'success',
      text: `Requested "${book.title}" for ${targetLabel}. The Club Librarian will pack it for the meeting!`,
    });
    await loadLibrary();
  }

  async function handleCancelRequest(req: LibraryRequest) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setFeedback(null);

    const { error } = await supabase
      .from('library_requests')
      .update({ status: 'cancelled' })
      .eq('id', req.id);

    if (error) {
      setFeedback({ kind: 'error', text: `Could not cancel request: ${error.message}` });
      return;
    }

    setFeedback({ kind: 'success', text: 'Borrow request cancelled.' });
    await loadLibrary();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="archival-card p-5 sm:p-6 bg-parchment-100/70 space-y-1.5">
        <h2 className="font-serif text-2xl font-bold text-navy-900">
          MCC Reference Library &amp; Borrow Requests
        </h2>
        <p className="text-sm text-ink-700 leading-relaxed max-w-3xl">
          Browse the club’s numismatic catalogues, grading guides, and reference volumes. Click{' '}
          <strong>Request for Next Meeting</strong> on any available book so the Club Librarian can
          bring it to the Royal Canadian Mint for you to borrow.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
          className={`p-4 rounded-md text-sm font-medium border flex items-start gap-2 ${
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

      {/* Search & Category Filter */}
      <search className="archival-card p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-12 items-center">
          <div className="sm:col-span-8 relative">
            <label htmlFor={searchId} className="visually-hidden">
              Search club reference library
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
              placeholder="Search title, author, year, format, ISBN, or topic…"
              className="w-full pl-10 pr-10"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear library search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-ink-600 hover:bg-parchment-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="sm:col-span-4 flex items-center gap-2.5 sm:justify-end">
            <input
              id="lib-avail-only"
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="w-5 h-5"
            />
            <label htmlFor="lib-avail-only" className="text-sm font-semibold text-navy-900">
              Available books only
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter library by subject">
          {(['All', ...LIBRARY_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer tabular-nums ${
                categoryFilter === cat
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
              }`}
            >
              {cat} ({categoryCounts[cat] ?? 0})
            </button>
          ))}
        </div>

        <p role="status" aria-live="polite" className="text-xs text-ink-600">
          Showing <strong className="text-navy-900 tabular-nums">{filteredBooks.length}</strong> of{' '}
          <span className="tabular-nums">{books.length}</span> library holdings
        </p>
      </search>

      {/* Catalog Grid */}
      {loading ? (
        <div className="archival-card p-8 text-center text-sm text-ink-600">
          Loading Club Reference Library…
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="archival-card p-8 text-center space-y-2">
          <BookMarked className="w-8 h-8 text-bronze-700 mx-auto" aria-hidden="true" />
          <p className="font-serif text-xl font-bold text-navy-900">
            {books.length === 0
              ? 'Club Library catalogue is being loaded'
              : 'No library volumes match your filter'}
          </p>
          <p className="text-sm text-ink-600 max-w-md mx-auto">
            {books.length === 0
              ? 'Executive administrators can add Charlton catalogues, grading books, and club reference titles from Admin → Club Library.'
              : 'Try clearing your search or selecting “All” categories.'}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 list-none p-0 m-0">
          {filteredBooks.map((book) => {
            const statusMeta = BOOK_STATUS_META[book.status];
            const alreadyRequested = activeRequestBookIds.has(book.id);
            const canRequest = book.status === 'available' && !alreadyRequested;

            return (
              <li key={book.id} className="archival-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider bg-parchment-100 text-navy-900 px-2.5 py-0.5 rounded">
                      {book.category}
                    </span>
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${statusMeta.cls}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-lg font-bold text-navy-900 leading-snug">
                      {book.title}
                    </h3>
                    <p className="text-xs text-ink-600 mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      {book.author && <span>{book.author}</span>}
                      {book.edition_year && <span className="tabular-nums">{book.edition_year}</span>}
                      {book.format && (
                        <span>
                          {book.format}
                          {book.pages ? ` · ${book.pages.toLocaleString('en-CA')} pp.` : ''}
                        </span>
                      )}
                      {!book.format && book.pages && (
                        <span className="tabular-nums">{book.pages.toLocaleString('en-CA')} pp.</span>
                      )}
                      {book.isbn &&
                        !/^(n\/a|none)/i.test(book.isbn.trim()) && (
                          <span className="font-mono">
                            {/^issn/i.test(book.isbn.trim()) ? book.isbn : `ISBN ${book.isbn}`}
                          </span>
                        )}
                      {book.call_number && <span className="font-mono">#{book.call_number}</span>}
                    </p>
                  </div>

                  {book.notes && (
                    <p className="text-sm text-ink-700 leading-relaxed">{book.notes}</p>
                  )}

                  {book.status === 'checked_out' && book.due_back_label && (
                    <p className="text-xs text-ink-500">Expected back: {book.due_back_label}</p>
                  )}
                </div>

                {/* Request Action or Inline Form */}
                <div className="pt-3 border-t border-parchment-200">
                  {alreadyRequested ? (
                    <p className="text-xs font-semibold text-mint-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      You have an active borrow request for this book (see below).
                    </p>
                  ) : requestingBookId === book.id ? (
                    <form
                      onSubmit={(e) => handleSubmitRequest(e, book)}
                      className="space-y-3 bg-parchment-50 p-3.5 rounded-md border border-parchment-200"
                    >
                      <div>
                        <label
                          htmlFor={`req-mtg-${book.id}`}
                          className="block text-xs font-bold text-navy-900 mb-1"
                        >
                          Which meeting will you pick it up at?
                        </label>
                        <input
                          id={`req-mtg-${book.id}`}
                          type="text"
                          value={meetingChoice}
                          onChange={(e) => setMeetingChoice(e.target.value)}
                          placeholder={nextMeetingLabel}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`req-note-${book.id}`}
                          className="block text-xs font-bold text-navy-900 mb-1"
                        >
                          Optional note for the Club Librarian
                        </label>
                        <input
                          id={`req-note-${book.id}`}
                          type="text"
                          maxLength={500}
                          value={memberNote}
                          onChange={(e) => setMemberNote(e.target.value)}
                          placeholder="e.g., Looking forward to reading this before the fall show"
                          className="w-full"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={submittingReq}
                          className="min-h-[40px] px-4 py-1.5 rounded bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                        >
                          {submittingReq ? 'Sending Request…' : 'Confirm Request'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestingBookId(null)}
                          className="min-h-[40px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : canRequest ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRequestingBookId(book.id);
                        setMeetingChoice(nextMeetingLabel);
                        setMemberNote('');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 cursor-pointer"
                    >
                      <BookMarked className="w-4 h-4" aria-hidden="true" />
                      Request for Next Meeting
                    </button>
                  ) : (
                    <p className="text-xs text-ink-500">
                      {book.status === 'reference_only'
                        ? 'Available to consult in person at meetings.'
                        : 'Currently reserved or checked out by another member.'}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* My Borrow Requests */}
      {requests.length > 0 && (
        <div className="archival-card p-6 space-y-4">
          <h3 className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Clock className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            My Library Borrow Requests ({requests.length})
          </h3>
          <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
            {requests.map((req) => {
              const book = bookMap.get(req.book_id);
              const badge = REQUEST_STATUS_META[req.status];
              return (
                <li key={req.id} className="py-3.5 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-ink-500">
                        Requested {formatShortDate(req.created_at)}
                      </span>
                    </div>
                    <p className="font-serif font-bold text-navy-900">
                      {book?.title ?? `Book #${req.book_id}`}
                    </p>
                    {req.target_meeting_label && (
                      <p className="text-xs text-ink-600">
                        Pickup meeting: <strong>{req.target_meeting_label}</strong>
                      </p>
                    )}
                    {req.admin_notes && (
                      <p className="text-xs text-navy-900 bg-parchment-50 border border-parchment-200 rounded px-2.5 py-1">
                        <strong>Librarian Note:</strong> {req.admin_notes}
                      </p>
                    )}
                  </div>

                  {req.status === 'requested' && (
                    <button
                      type="button"
                      onClick={() => handleCancelRequest(req)}
                      className="min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer shrink-0"
                    >
                      Cancel Request
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
