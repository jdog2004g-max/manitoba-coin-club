import { useState, type SyntheticEvent } from 'react';
import { Pencil, Store, Trash2 } from 'lucide-react';
import { getSupabaseClient, isSafeResourceUrl, type ShowDealer } from '@/lib/supabase';

interface DealersManagerProps {
  dealers: ShowDealer[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDeleteDealer: (dealer: ShowDealer) => void;
}

export default function DealersManager({
  dealers,
  onNotify,
  onRefresh,
  onRequestDeleteDealer,
}: DealersManagerProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [dealerName, setDealerName] = useState('');
  const [tableLabel, setTableLabel] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [locationOrigin, setLocationOrigin] = useState('');
  const [websiteOrContact, setWebsiteOrContact] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  function startEdit(d: ShowDealer) {
    setEditingId(d.id);
    setDealerName(d.dealer_name);
    setTableLabel(d.table_label ?? '');
    setSpecialties(d.specialties);
    setLocationOrigin(d.location_origin ?? '');
    setWebsiteOrContact(d.website_or_contact ?? '');
    setSortOrder(String(d.sort_order ?? 0));
    setIsPublished(d.is_published);
  }

  function resetForm() {
    setEditingId(null);
    setDealerName('');
    setTableLabel('');
    setSpecialties('');
    setLocationOrigin('');
    setWebsiteOrContact('');
    setSortOrder('0');
    setIsPublished(true);
  }

  async function handleSaveDealer(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let normalizedContact: string | null = websiteOrContact.trim() || null;
    if (normalizedContact) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedContact)) {
        normalizedContact = `mailto:${normalizedContact}`;
      } else if (!isSafeResourceUrl(normalizedContact)) {
        onNotify('error', 'Website/Contact must start with https://, http://, or be an email address.');
        return;
      }
    }

    setSaving(true);
    const parsedSort = Number.parseInt(sortOrder, 10);
    const payload = {
      dealer_name: dealerName.trim(),
      table_label: tableLabel.trim() || null,
      specialties: specialties.trim(),
      location_origin: locationOrigin.trim() || null,
      website_or_contact: normalizedContact,
      sort_order: Number.isNaN(parsedSort) ? 0 : parsedSort,
      is_published: isPublished,
    };

    const { error } = editingId
      ? await supabase.from('show_dealers').update(payload).eq('id', editingId)
      : await supabase.from('show_dealers').insert(payload);

    setSaving(false);
    if (error) {
      onNotify('error', `Could not save coin show dealer: ${error.message}`);
      return;
    }

    onNotify(
      'success',
      editingId
        ? `Updated dealer "${payload.dealer_name}".`
        : `Added dealer "${payload.dealer_name}" to the Coin Show directory.`
    );
    resetForm();
    await onRefresh();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 items-start pt-4 border-t border-parchment-200">
      <form
        onSubmit={handleSaveDealer}
        aria-labelledby="dealer-form-heading"
        className="lg:col-span-5 archival-card p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="dealer-form-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Store className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            {editingId ? 'Edit Coin Show Dealer' : 'Add Confirmed Coin Show Dealer'}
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
          <label htmlFor="dlr-name" className="block text-sm font-bold text-navy-900 mb-1">
            Dealer / Business Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="dlr-name"
            type="text"
            required
            minLength={2}
            maxLength={140}
            value={dealerName}
            onChange={(e) => setDealerName(e.target.value)}
            placeholder="e.g., Prairie Numismatics"
            className="w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="dlr-table" className="block text-sm font-bold text-navy-900 mb-1">
              Table # / Booth
            </label>
            <input
              id="dlr-table"
              type="text"
              maxLength={40}
              value={tableLabel}
              onChange={(e) => setTableLabel(e.target.value)}
              placeholder="e.g., Tables 4–5"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="dlr-origin" className="block text-sm font-bold text-navy-900 mb-1">
              City / Province
            </label>
            <input
              id="dlr-origin"
              type="text"
              maxLength={80}
              value={locationOrigin}
              onChange={(e) => setLocationOrigin(e.target.value)}
              placeholder="e.g., Winnipeg, MB"
              className="w-full"
            />
          </div>
        </div>

        <div>
          <label htmlFor="dlr-spec" className="block text-sm font-bold text-navy-900 mb-1">
            Specialties <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="dlr-spec"
            rows={2}
            required
            minLength={2}
            maxLength={300}
            value={specialties}
            onChange={(e) => setSpecialties(e.target.value)}
            placeholder="e.g., Canadian Silver, Chartered Banknotes, World Coins & Supplies"
            className="w-full"
          />
        </div>

        <div>
          <label htmlFor="dlr-web" className="block text-sm font-bold text-navy-900 mb-1">
            Website or Contact Email (optional)
          </label>
          <input
            id="dlr-web"
            type="text"
            value={websiteOrContact}
            onChange={(e) => setWebsiteOrContact(e.target.value)}
            placeholder="https://example.ca or dealer@example.ca"
            className="w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div>
            <label htmlFor="dlr-sort" className="block text-sm font-bold text-navy-900 mb-1">
              Sort Order
            </label>
            <input
              id="dlr-sort"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full tabular-nums"
            />
          </div>
          <div className="flex items-center gap-2 pt-6">
            <input
              id="dlr-pub"
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="w-5 h-5"
            />
            <label htmlFor="dlr-pub" className="text-sm font-semibold text-navy-900">
              Show on public site
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving…' : editingId ? 'Save Dealer Changes' : 'Add Dealer to Directory'}
        </button>
      </form>

      <div className="lg:col-span-7 archival-card p-6 space-y-4">
        <h2 className="font-serif text-xl font-bold text-navy-900">
          Coin Show Participating Dealers ({dealers.length})
        </h2>
        {dealers.length === 0 ? (
          <p className="text-sm text-ink-600">
            No confirmed dealers listed yet. Add dealers on the left as tables are confirmed—they
            appear automatically on the Meetings &amp; Events page under the Annual Coin Show.
          </p>
        ) : (
          <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
            {dealers.map((d) => (
              <li key={d.id} className="py-3.5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {d.table_label && (
                      <span className="text-xs font-bold uppercase tracking-wider bg-navy-900 text-gold-300 px-2 py-0.5 rounded">
                        {d.table_label}
                      </span>
                    )}
                    {!d.is_published && (
                      <span className="text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2 py-0.5 rounded">
                        Hidden
                      </span>
                    )}
                    {d.location_origin && (
                      <span className="text-xs text-ink-500">{d.location_origin}</span>
                    )}
                  </div>
                  <p className="font-serif font-bold text-navy-900 mt-1">{d.dealer_name}</p>
                  <p className="text-xs text-ink-600 mt-0.5">{d.specialties}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(d)}
                    aria-label={`Edit ${d.dealer_name}`}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteDealer(d)}
                    aria-label={`Delete ${d.dealer_name}`}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
