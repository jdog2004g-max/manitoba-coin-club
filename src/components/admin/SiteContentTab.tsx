import { useState, type SyntheticEvent } from 'react';
import { ExternalLink, FileText, Image as ImageIcon, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { clearClubDetailsCache, resolveMembershipPdfUrl } from '@/lib/clubDetails';
import { withBase } from '@/lib/paths';
import {
  getSupabaseClient,
  type ClubDetailsSettings,
  type MembershipTier,
} from '@/lib/supabase';

interface SiteContentTabProps {
  details: ClubDetailsSettings;
  onChange: (next: ClubDetailsSettings) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
}

function sanitizeAssetSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'asset'
  );
}

export default function SiteContentTab({
  details,
  onChange,
  onNotify,
  onRefresh,
}: SiteContentTabProps) {
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  async function persistDetails(next: ClubDetailsSettings, successText: string) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSaving(true);
    const { error } = await supabase
      .from('site_settings')
      .upsert({ key: 'club_details', value: next }, { onConflict: 'key' });
    setSaving(false);

    if (error) {
      onNotify('error', `Could not save site content: ${error.message}`);
      return;
    }

    clearClubDetailsCache();
    onChange(next);
    onNotify('success', successText);
    await onRefresh();
  }

  async function handleSaveAll(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedTiers: MembershipTier[] = details.membership_tiers
      .map((tier) => ({
        name: tier.name.trim(),
        priceCad: Number.isFinite(Number(tier.priceCad)) ? Number(tier.priceCad) : 0,
        eligibility: tier.eligibility.trim(),
        detail: tier.detail.trim(),
        highlight: Boolean(tier.highlight),
      }))
      .filter((t) => t.name.length > 0);

    const next: ClubDetailsSettings = {
      ...details,
      mint_checkin_notes: details.mint_checkin_notes.trim(),
      history_milestones: details.history_milestones.trim(),
      membership_pdf_label:
        details.membership_pdf_label.trim() || 'MCC New/Renewal Membership Application (PDF)',
      venue_photo_caption: details.venue_photo_caption.trim(),
      show_photo_caption: details.show_photo_caption.trim(),
      membership_tiers: cleanedTiers,
    };

    await persistDetails(next, 'Site content, dues tiers, and branding settings saved live.');
  }

  async function uploadPublicAsset(
    file: File,
    folder: 'membership' | 'branding' | 'photos',
    fieldKey: 'membership_pdf_url' | 'club_logo_url' | 'venue_photo_url' | 'show_photo_url',
    successMessage: string
  ) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setUploadingField(fieldKey);
    const path = `${folder}/${Date.now()}-${sanitizeAssetSlug(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from('public-assets')
      .upload(path, file, { contentType: file.type || undefined, upsert: false });

    if (uploadError) {
      setUploadingField(null);
      onNotify('error', `Upload failed: ${uploadError.message}`);
      return;
    }

    const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(path);
    const publicUrl = urlData.publicUrl;
    const next: ClubDetailsSettings = {
      ...details,
      [fieldKey]: publicUrl,
      ...(fieldKey === 'membership_pdf_url' ? { membership_pdf_label: file.name } : {}),
    };

    setUploadingField(null);
    await persistDetails(next, successMessage);
  }

  const activePdfUrl = resolveMembershipPdfUrl(details);

  return (
    <form onSubmit={handleSaveAll} className="space-y-8">
      {/* Section 1: Mint Arrival Notes & Club History */}
      <section className="archival-card p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Editable Club Copy (Meetings &amp; History)
          </h2>
          <p className="text-sm text-ink-700 mt-1">
            Update Royal Canadian Mint check-in instructions and club history milestones anytime—no
            code edits or redeployment needed.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="site-mint-notes" className="block text-sm font-bold text-navy-900">
            Royal Canadian Mint Arrival, Parking &amp; Check-In Instructions (shown on /meetings)
          </label>
          <textarea
            id="site-mint-notes"
            rows={3}
            value={details.mint_checkin_notes}
            onChange={(e) => onChange({ ...details, mint_checkin_notes: e.target.value })}
            className="w-full"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="site-history-notes" className="block text-sm font-bold text-navy-900">
            Club History Milestones &amp; Archival Notes (shown on /about)
          </label>
          <textarea
            id="site-history-notes"
            rows={4}
            value={details.history_milestones}
            onChange={(e) => onChange({ ...details, history_milestones: e.target.value })}
            className="w-full"
          />
        </div>
      </section>

      {/* Section 2: Membership Application PDF & Official Club Media */}
      <section className="archival-card p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            Membership Application PDF, Official Crest &amp; Club Photos
          </h2>
          <p className="text-sm text-ink-700 mt-1">
            Files uploaded here are hosted in your public Supabase Storage bucket and update the
            live site immediately.
          </p>
        </div>

        {/* Membership PDF Upload */}
        <div className="bg-parchment-50 border border-parchment-200 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-bold text-navy-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-bronze-700" aria-hidden="true" />
              Membership Application Form (PDF)
            </h3>
            <a
              href={activePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-bronze-800 underline underline-offset-4"
            >
              View Current PDF
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
          <p className="text-xs text-ink-600">
            Currently serving:{' '}
            <strong>{details.membership_pdf_url ? details.membership_pdf_label : 'Self-hosted official MCC PDF (built-in default)'}</strong>
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {uploadingField === 'membership_pdf_url' ? 'Uploading PDF…' : 'Upload New Application PDF'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="visually-hidden"
                disabled={Boolean(uploadingField)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    uploadPublicAsset(
                      file,
                      'membership',
                      'membership_pdf_url',
                      'Uploaded new Membership Application PDF to /membership.'
                    );
                  }
                }}
              />
            </label>
            {details.membership_pdf_url && (
              <button
                type="button"
                onClick={() =>
                  persistDetails(
                    {
                      ...details,
                      membership_pdf_url: '',
                      membership_pdf_label: 'MCC New/Renewal Membership Application (PDF)',
                    },
                    'Reverted Membership Application link to built-in self-hosted PDF.'
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Use Default PDF
              </button>
            )}
          </div>
        </div>

        {/* Official Club Logo / Crest + Venue Photo + Show Photo */}
        <div className="grid gap-5 md:grid-cols-3">
          {/* Official Crest */}
          <div className="bg-parchment-50 border border-parchment-200 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <h3 className="font-serif text-base font-bold text-navy-900 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Official Club Crest / Logo
              </h3>
              <p className="text-xs text-ink-600">
                The official Manitoba Coin Club silver bison medallion is built in by default. Upload
                an alternate crest/logo here anytime to override it across the site.
              </p>
              <img
                src={details.club_logo_url || withBase('/images/mcc-logo-192.png')}
                alt="Official Manitoba Coin Club medallion preview"
                className="w-20 h-20 rounded-full object-contain bg-navy-900 p-1 border border-gold-400/60"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {uploadingField === 'club_logo_url' ? 'Uploading…' : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="visually-hidden"
                  disabled={Boolean(uploadingField)}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      uploadPublicAsset(
                        file,
                        'branding',
                        'club_logo_url',
                        'Uploaded official club logo across the website.'
                      );
                    }
                  }}
                />
              </label>
              {details.club_logo_url && (
                <button
                  type="button"
                  onClick={() =>
                    persistDetails({ ...details, club_logo_url: '' }, 'Reverted to built-in heritage crest.')
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-md border border-parchment-300 bg-white text-xs font-semibold text-ink-700 hover:bg-parchment-100 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Meeting Venue Photo */}
          <div className="bg-parchment-50 border border-parchment-200 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <h3 className="font-serif text-base font-bold text-navy-900 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Royal Canadian Mint Photo
              </h3>
              <p className="text-xs text-ink-600">
                Optional venue photograph displayed on the Meetings &amp; Events page.
              </p>
              {details.venue_photo_url && (
                <img
                  src={details.venue_photo_url}
                  alt="Uploaded Mint venue preview"
                  className="w-full h-24 rounded object-cover border border-parchment-200"
                />
              )}
              <div>
                <label htmlFor="venue-photo-cap" className="block text-xs font-bold text-navy-900 mb-1">
                  Photo Caption
                </label>
                <input
                  id="venue-photo-cap"
                  type="text"
                  value={details.venue_photo_caption}
                  onChange={(e) => onChange({ ...details, venue_photo_caption: e.target.value })}
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {uploadingField === 'venue_photo_url' ? 'Uploading…' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="visually-hidden"
                  disabled={Boolean(uploadingField)}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      uploadPublicAsset(
                        file,
                        'photos',
                        'venue_photo_url',
                        'Uploaded meeting venue photo to /meetings.'
                      );
                    }
                  }}
                />
              </label>
              {details.venue_photo_url && (
                <button
                  type="button"
                  onClick={() =>
                    persistDetails({ ...details, venue_photo_url: '' }, 'Removed meeting venue photo.')
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-md border border-parchment-300 bg-white text-xs font-semibold text-ink-700 hover:bg-parchment-100 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Coin Show Photo */}
          <div className="bg-parchment-50 border border-parchment-200 rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <h3 className="font-serif text-base font-bold text-navy-900 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-bronze-700" aria-hidden="true" />
                Coin Show Bourse Photo
              </h3>
              <p className="text-xs text-ink-600">
                Optional real photo of the annual Coin Show floor shown under the Coin Show section.
              </p>
              {details.show_photo_url && (
                <img
                  src={details.show_photo_url}
                  alt="Uploaded coin show floor preview"
                  className="w-full h-24 rounded object-cover border border-parchment-200"
                />
              )}
              <div>
                <label htmlFor="show-photo-cap" className="block text-xs font-bold text-navy-900 mb-1">
                  Photo Caption
                </label>
                <input
                  id="show-photo-cap"
                  type="text"
                  value={details.show_photo_caption}
                  onChange={(e) => onChange({ ...details, show_photo_caption: e.target.value })}
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {uploadingField === 'show_photo_url' ? 'Uploading…' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="visually-hidden"
                  disabled={Boolean(uploadingField)}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      uploadPublicAsset(
                        file,
                        'photos',
                        'show_photo_url',
                        'Uploaded Coin Show photo to /meetings.'
                      );
                    }
                  }}
                />
              </label>
              {details.show_photo_url && (
                <button
                  type="button"
                  onClick={() =>
                    persistDetails({ ...details, show_photo_url: '' }, 'Removed Coin Show photo.')
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-md border border-parchment-300 bg-white text-xs font-semibold text-ink-700 hover:bg-parchment-100 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Editable Membership Tiers */}
      <section className="archival-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-bold text-navy-900">
              Membership Tiers &amp; Annual Dues (CAD)
            </h2>
            <p className="text-sm text-ink-700 mt-1">
              Edit annual dues rates or eligibility wording displayed on the Membership page.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...details,
                membership_tiers: [
                  ...details.membership_tiers,
                  { name: '', priceCad: 15, eligibility: '', detail: '', highlight: false },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Tier
          </button>
        </div>

        <div className="space-y-4">
          {details.membership_tiers.map((tier, idx) => (
            <div
              key={idx}
              className="bg-parchment-50 border border-parchment-200 rounded-md p-4 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-12 items-end">
                <div className="sm:col-span-3">
                  <label htmlFor={`tier-name-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Tier Name
                  </label>
                  <input
                    id={`tier-name-${idx}`}
                    type="text"
                    value={tier.name}
                    onChange={(e) =>
                      onChange({
                        ...details,
                        membership_tiers: details.membership_tiers.map((t, i) =>
                          i === idx ? { ...t, name: e.target.value } : t
                        ),
                      })
                    }
                    className="w-full"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`tier-price-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Annual CAD ($)
                  </label>
                  <input
                    id={`tier-price-${idx}`}
                    type="number"
                    min={0}
                    step={1}
                    value={tier.priceCad}
                    onChange={(e) =>
                      onChange({
                        ...details,
                        membership_tiers: details.membership_tiers.map((t, i) =>
                          i === idx ? { ...t, priceCad: Number(e.target.value) } : t
                        ),
                      })
                    }
                    className="w-full tabular-nums"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor={`tier-elig-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Eligibility
                  </label>
                  <input
                    id={`tier-elig-${idx}`}
                    type="text"
                    value={tier.eligibility}
                    onChange={(e) =>
                      onChange({
                        ...details,
                        membership_tiers: details.membership_tiers.map((t, i) =>
                          i === idx ? { ...t, eligibility: e.target.value } : t
                        ),
                      })
                    }
                    className="w-full"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-2 pb-3">
                  <input
                    id={`tier-hi-${idx}`}
                    type="checkbox"
                    checked={tier.highlight}
                    onChange={(e) =>
                      onChange({
                        ...details,
                        membership_tiers: details.membership_tiers.map((t, i) =>
                          i === idx ? { ...t, highlight: e.target.checked } : t
                        ),
                      })
                    }
                    className="w-5 h-5"
                  />
                  <label htmlFor={`tier-hi-${idx}`} className="text-xs font-semibold text-navy-900">
                    Highlight
                  </label>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label={`Remove ${tier.name || 'tier'}`}
                    onClick={() =>
                      onChange({
                        ...details,
                        membership_tiers: details.membership_tiers.filter((_, i) => i !== idx),
                      })
                    }
                    className="min-w-[42px] min-h-[48px] inline-flex items-center justify-center rounded border border-crimson-700/35 text-crimson-700 hover:bg-crimson-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor={`tier-detail-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                  Description
                </label>
                <input
                  id={`tier-detail-${idx}`}
                  type="text"
                  value={tier.detail}
                  onChange={(e) =>
                    onChange({
                      ...details,
                      membership_tiers: details.membership_tiers.map((t, i) =>
                        i === idx ? { ...t, detail: e.target.value } : t
                      ),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || Boolean(uploadingField)}
          className="min-h-[48px] px-7 py-3 rounded-md bg-navy-900 text-white font-bold text-base hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving Site Content…' : 'Save All Site Content Changes'}
        </button>
      </div>
    </form>
  );
}
