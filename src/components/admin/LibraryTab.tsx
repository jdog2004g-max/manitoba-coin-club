import { useMemo, useState, type SyntheticEvent } from 'react';
import { BookMarked, CheckCircle2, PackageCheck, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { formatShortDate } from '@/lib/dates';
import {
  getSupabaseClient,
  LIBRARY_CATEGORIES,
  type LibraryBook,
  type LibraryBookStatus,
  type LibraryCategory,
  type LibraryRequest,
  type LibraryRequestStatus,
} from '@/lib/supabase';

const BOOK_STATUS_LABELS: Record<LibraryBookStatus, { label: string; cls: string }> = {
  available: { label: 'Available', cls: 'bg-mint-100 text-mint-700' },
  reserved: { label: 'Reserved', cls: 'bg-gold-100 text-bronze-800' },
  checked_out: { label: 'Checked Out', cls: 'bg-navy-100 text-navy-900' },
  reference_only: { label: 'Reference Only', cls: 'bg-parchment-200 text-ink-700' },
};

const REQ_STATUS_LABELS: Record<LibraryRequestStatus, { label: string; cls: string }> = {
  requested: { label: 'Requested', cls: 'bg-gold-100 text-bronze-800' },
  packed: { label: 'Packed for Meeting', cls: 'bg-navy-100 text-navy-900' },
  checked_out: { label: 'Checked Out', cls: 'bg-mint-100 text-mint-700' },
  returned: { label: 'Returned', cls: 'bg-parchment-200 text-ink-600' },
  cancelled: { label: 'Cancelled', cls: 'bg-parchment-200 text-ink-500' },
};

interface LibraryTabProps {
  books: LibraryBook[];
  requests: LibraryRequest[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDeleteBook: (book: LibraryBook) => void;
}

export default function LibraryTab({
  books,
  requests,
  onNotify,
  onRefresh,
  onRequestDeleteBook,
}: LibraryTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState<LibraryCategory>('Canadian Coins');
  const [editionYear, setEditionYear] = useState('');
  const [callNumber, setCallNumber] = useState('');
  const [status, setStatus] = useState<LibraryBookStatus>('available');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [busyReqId, setBusyReqId] = useState<number | null>(null);
  const [reqNoteDrafts, setReqNoteDrafts] = useState<Record<number, string>>({});

  const bookMap = useMemo(() => {
    const map = new Map<number, LibraryBook>();
    for (const b of books) map.set(b.id, b);
    return map;
  }, [books]);

  const activeRequests = useMemo(
    () => requests.filter((r) => ['requested', 'packed', 'checked_out'].includes(r.status)),
    [requests]
  );

  function startEdit(book: LibraryBook) {
    setEditingId(book.id);
    setTitle(book.title);
    setAuthor(book.author ?? '');
    setCategory(book.category);
    setEditionYear(book.edition_year ?? '');
    setCallNumber(book.call_number ?? '');
    setStatus(book.status);
    setNotes(book.notes ?? '');
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setAuthor('');
    setCategory('Canadian Coins');
    setEditionYear('');
    setCallNumber('');
    setStatus('available');
    setNotes('');
  }

  async function handleSaveBook(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSaving(true);
    const payload = {
      title: title.trim(),
      author: author.trim() || null,
      category,
      edition_year: editionYear.trim() || null,
      call_number: callNumber.trim() || null,
      status,
      notes: notes.trim() || null,
    };

    const { error } = editingId
      ? await supabase.from('library_books').update(payload).eq('id', editingId)
      : await supabase.from('library_books').insert(payload);

    setSaving(false);
    if (error) {
      onNotify('error', `Could not save library book: ${error.message}`);
      return;
    }

    onNotify('success', editingId ? `Updated "${payload.title}".` : `Added "${payload.title}" to Club Library.`);
    resetForm();
    await onRefresh();
  }

  async function updateRequestStatus(req: LibraryRequest, nextStatus: LibraryRequestStatus) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyReqId(req.id);
    const adminNotes = (reqNoteDrafts[req.id] ?? req.admin_notes ?? '').trim() || null;

    const { error: reqErr } = await supabase
      .from('library_requests')
      .update({ status: nextStatus, admin_notes: adminNotes })
      .eq('id', req.id);

    if (reqErr) {
      setBusyReqId(null);
      onNotify('error', `Could not update borrow request: ${reqErr.message}`);
      return;
    }

    // Automatically synchronize the book's catalog availability status
    let bookPatch: Record<string, unknown> | null = null;
    if (nextStatus === 'packed') {
      bookPatch = {
        status: 'reserved',
        checked_out_to_user_id: req.requester_id,
        checked_out_to_name: req.requester_display_name,
        due_back_label: req.target_meeting_label || 'Next Monthly Meeting',
      };
    } else if (nextStatus === 'checked_out') {
      bookPatch = {
        status: 'checked_out',
        checked_out_to_user_id: req.requester_id,
        checked_out_to_name: req.requester_display_name,
        due_back_label: 'Next Monthly Meeting',
      };
    } else if (nextStatus === 'returned' || nextStatus === 'cancelled') {
      bookPatch = {
        status: 'available',
        checked_out_to_user_id: null,
        checked_out_to_name: null,
        due_back_label: null,
      };
    }

    if (bookPatch) {
      await supabase.from('library_books').update(bookPatch).eq('id', req.book_id);
    }

    setBusyReqId(null);
    onNotify('success', `Marked library request for @${req.requester_username} as ${nextStatus.replace('_', ' ')}.`);
    await onRefresh();
  }

  return (
    <div className="space-y-8">
      {/* Active Borrow Requests Queue */}
      <div className="archival-card p-6 space-y-4 border-t-4 border-t-gold-400">
        <div>
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Member Borrow Requests ({activeRequests.length} active)
          </h2>
          <p className="text-sm text-ink-700 mt-0.5">
            Track which reference books members asked the Club Librarian to bring to the next
            monthly meeting at the Royal Canadian Mint.
          </p>
        </div>

        {activeRequests.length === 0 ? (
          <p className="text-sm text-ink-600 bg-parchment-50 border border-parchment-200 rounded p-4">
            No pending or active borrow requests right now.
          </p>
        ) : (
          <ul className="space-y-3 list-none p-0 m-0">
            {activeRequests.map((req) => {
              const book = bookMap.get(req.book_id);
              const meta = REQ_STATUS_LABELS[req.status];
              const isBusy = busyReqId === req.id;

              return (
                <li
                  key={req.id}
                  className="bg-parchment-50 border border-parchment-200 rounded-md p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <span className="text-xs text-ink-500">
                          Requested {formatShortDate(req.created_at)}
                        </span>
                      </div>
                      <p className="font-serif text-lg font-bold text-navy-900">
                        {book?.title ?? `Book #${req.book_id}`}
                      </p>
                      <p className="text-xs text-ink-700">
                        Requested by <strong>{req.requester_display_name}</strong> (@{req.requester_username})
                        {req.target_meeting_label ? ` · For: ${req.target_meeting_label}` : ''}
                      </p>
                      {req.member_note && (
                        <p className="text-xs text-ink-600 italic">“{req.member_note}”</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-parchment-200">
                    <div className="flex-1 min-w-[200px]">
                      <label htmlFor={`lib-note-${req.id}`} className="block text-xs font-bold text-navy-900 mb-1">
                        Librarian Note (visible to member)
                      </label>
                      <input
                        id={`lib-note-${req.id}`}
                        type="text"
                        value={reqNoteDrafts[req.id] ?? req.admin_notes ?? ''}
                        onChange={(e) =>
                          setReqNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="e.g., Packed in the library bin for Saturday"
                        className="w-full"
                      />
                    </div>

                    {req.status === 'requested' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateRequestStatus(req, 'packed')}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-1.5 rounded bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Packed
                      </button>
                    )}

                    {(req.status === 'requested' || req.status === 'packed') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateRequestStatus(req, 'checked_out')}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Checked Out
                      </button>
                    )}

                    {req.status === 'checked_out' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateRequestStatus(req, 'returned')}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-1.5 rounded bg-mint-700 text-white text-xs font-bold hover:bg-mint-700/90 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Returned
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateRequestStatus(req, 'cancelled')}
                      className="min-h-[42px] px-3 py-1.5 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add / Edit Book + Catalog List */}
      <div className="grid gap-8 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSaveBook}
          aria-labelledby="lib-book-form-heading"
          className="lg:col-span-5 archival-card p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="lib-book-form-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-bronze-700" aria-hidden="true" />
              {editingId ? 'Edit Library Book' : 'Add Library Book'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-bronze-800 underline cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div>
            <label htmlFor="lib-title" className="block text-sm font-bold text-navy-900 mb-1">
              Book / Catalogue Title <span aria-hidden="true">*</span>
            </label>
            <input
              id="lib-title"
              type="text"
              required
              minLength={2}
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Charlton Standard Catalogue of Canadian Coins Vol. 1"
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lib-author" className="block text-sm font-bold text-navy-900 mb-1">
                Author / Publisher
              </label>
              <input
                id="lib-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g., W.K. Cross / Charlton"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="lib-edition" className="block text-sm font-bold text-navy-900 mb-1">
                Edition / Year
              </label>
              <input
                id="lib-edition"
                type="text"
                value={editionYear}
                onChange={(e) => setEditionYear(e.target.value)}
                placeholder="e.g., 78th Ed. (2025)"
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lib-cat" className="block text-sm font-bold text-navy-900 mb-1">
                Subject Category
              </label>
              <select
                id="lib-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as LibraryCategory)}
                className="w-full"
              >
                {LIBRARY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lib-call" className="block text-sm font-bold text-navy-900 mb-1">
                Call # / Shelf ID
              </label>
              <input
                id="lib-call"
                type="text"
                value={callNumber}
                onChange={(e) => setCallNumber(e.target.value)}
                placeholder="e.g., MCC-014"
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lib-status" className="block text-sm font-bold text-navy-900 mb-1">
              Availability Status
            </label>
            <select
              id="lib-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as LibraryBookStatus)}
              className="w-full"
            >
              <option value="available">Available to Borrow</option>
              <option value="reserved">Reserved for Next Meeting</option>
              <option value="checked_out">Checked Out</option>
              <option value="reference_only">In-Library Reference Only</option>
            </select>
          </div>

          <div>
            <label htmlFor="lib-notes" className="block text-sm font-bold text-navy-900 mb-1">
              Description / Notes (optional)
            </label>
            <textarea
              id="lib-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Covers decimal coinage, varieties, grading tips…"
              className="w-full"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving…' : editingId ? 'Save Book Changes' : 'Add to Club Library'}
          </button>
        </form>

        <div className="lg:col-span-7 archival-card p-6 space-y-4">
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Club Library Catalog ({books.length})
          </h2>
          {books.length === 0 ? (
            <p className="text-sm text-ink-600">
              No books added yet. Use the form on the left to add club reference catalogues and
              books.
            </p>
          ) : (
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0 max-h-[36rem] overflow-y-auto pr-1">
              {books.map((book) => {
                const statusMeta = BOOK_STATUS_LABELS[book.status];
                return (
                  <li key={book.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider bg-parchment-100 text-navy-900 px-2 py-0.5 rounded">
                          {book.category}
                        </span>
                        <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        {book.call_number && (
                          <span className="text-xs font-mono text-ink-500">#{book.call_number}</span>
                        )}
                      </div>
                      <p className="font-serif font-bold text-navy-900 mt-1">{book.title}</p>
                      <p className="text-xs text-ink-600">
                        {[book.author, book.edition_year].filter(Boolean).join(' · ')}
                        {book.checked_out_to_name ? ` · Borrower: ${book.checked_out_to_name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(book)}
                        aria-label={`Edit ${book.title}`}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteBook(book)}
                        aria-label={`Delete ${book.title}`}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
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
    </div>
  );
}
