import { useState, type SyntheticEvent } from 'react';
import { Camera, ExternalLink, Pencil, Trash2, Upload } from 'lucide-react';
import { withBase } from '@/lib/paths';
import {
  GALLERY_CATEGORIES,
  getSupabaseClient,
  type GalleryCategory,
  type GalleryPhoto,
} from '@/lib/supabase';

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'photo'
  );
}

interface GalleryTabProps {
  photos: GalleryPhoto[];
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefresh: () => Promise<void>;
  onRequestDeletePhoto: (photo: GalleryPhoto) => void;
}

export default function GalleryTab({
  photos,
  onNotify,
  onRefresh,
  onRequestDeletePhoto,
}: GalleryTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('Coin Show');
  const [caption, setCaption] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [credit, setCredit] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(true);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [existingStoragePath, setExistingStoragePath] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  function startEdit(p: GalleryPhoto) {
    setEditingId(p.id);
    setTitle(p.title);
    setCategory(p.category);
    setCaption(p.caption ?? '');
    setDateLabel(p.photo_date_label ?? '');
    setCredit(p.photographer_credit ?? '');
    setSortOrder(String(p.sort_order ?? 0));
    setIsPublished(p.is_published);
    setExistingImageUrl(p.image_url);
    setExistingStoragePath(p.storage_path);
    setFile(null);
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setCategory('Coin Show');
    setCaption('');
    setDateLabel('');
    setCredit('');
    setSortOrder('0');
    setIsPublished(true);
    setExistingImageUrl('');
    setExistingStoragePath(null);
    setFile(null);
    const input = document.getElementById('gallery-photo-file') as HTMLInputElement | null;
    if (input) input.value = '';
  }

  async function handleSave(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    if (!editingId && !file) {
      onNotify('error', 'Please select a photo (JPG, PNG, or WebP) to upload.');
      return;
    }

    setSaving(true);
    let imageUrl = existingImageUrl;
    let storagePath = existingStoragePath;

    if (file) {
      if (!file.type.startsWith('image/')) {
        setSaving(false);
        onNotify('error', 'Gallery uploads must be image files (JPG, PNG, or WebP).');
        return;
      }

      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const newPath = `gallery/${Date.now()}-${sanitizeSlug(title || file.name)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('public-assets')
        .upload(newPath, file, { contentType: file.type, upsert: false });

      if (uploadErr) {
        setSaving(false);
        onNotify('error', `Photo upload failed: ${uploadErr.message}`);
        return;
      }

      const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(newPath);
      imageUrl = urlData.publicUrl;
      storagePath = newPath;
    }

    const parsedOrder = Number.parseInt(sortOrder, 10);
    const payload = {
      title: title.trim(),
      category,
      caption: caption.trim() || null,
      photo_date_label: dateLabel.trim() || null,
      photographer_credit: credit.trim() || null,
      image_url: imageUrl,
      storage_path: storagePath,
      sort_order: Number.isNaN(parsedOrder) ? 0 : parsedOrder,
      is_published: isPublished,
    };

    const { error } = editingId
      ? await supabase.from('gallery_photos').update(payload).eq('id', editingId)
      : await supabase.from('gallery_photos').insert(payload);

    setSaving(false);
    if (error) {
      onNotify('error', `Could not save gallery photo: ${error.message}`);
      return;
    }

    onNotify(
      'success',
      editingId
        ? `Updated gallery photo "${payload.title}".`
        : `Uploaded "${payload.title}" to the public Photo Gallery.`
    );
    resetForm();
    await onRefresh();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 items-start">
      <form
        onSubmit={handleSave}
        aria-labelledby="gallery-form-heading"
        className="lg:col-span-5 archival-card p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="gallery-form-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Upload className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            {editingId ? 'Edit Gallery Photo' : 'Upload Club Gallery Photo'}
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
          <label htmlFor="gal-title" className="block text-sm font-bold text-navy-900 mb-1">
            Photo Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="gal-title"
            type="text"
            required
            minLength={2}
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Fall Coin Show Bourse Floor"
            className="w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="gal-cat" className="block text-sm font-bold text-navy-900 mb-1">
              Category
            </label>
            <select
              id="gal-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as GalleryCategory)}
              className="w-full"
            >
              {GALLERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="gal-date" className="block text-sm font-bold text-navy-900 mb-1">
              Date / Event Label
            </label>
            <input
              id="gal-date"
              type="text"
              maxLength={60}
              value={dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              placeholder="e.g., October 2026"
              className="w-full"
            />
          </div>
        </div>

        <div>
          <label htmlFor="gal-caption" className="block text-sm font-bold text-navy-900 mb-1">
            Caption (optional)
          </label>
          <textarea
            id="gal-caption"
            rows={3}
            maxLength={600}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Describe the exhibit, award winner, or show moment…"
            className="w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="gal-credit" className="block text-sm font-bold text-navy-900 mb-1">
              Photo Credit (optional)
            </label>
            <input
              id="gal-credit"
              type="text"
              maxLength={100}
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              placeholder="e.g., MCC Archives"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="gal-sort" className="block text-sm font-bold text-navy-900 mb-1">
              Sort Order
            </label>
            <input
              id="gal-sort"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full tabular-nums"
            />
          </div>
        </div>

        <div>
          <label htmlFor="gallery-photo-file" className="block text-sm font-bold text-navy-900 mb-1">
            Image File (JPG, PNG, WebP) {!editingId && <span aria-hidden="true">*</span>}
          </label>
          {editingId && existingImageUrl && (
            <img
              src={existingImageUrl}
              alt="Current gallery photo"
              className="w-full h-32 object-cover rounded border border-parchment-200 mb-2"
            />
          )}
          <input
            id="gallery-photo-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required={!editingId}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-900 file:font-semibold hover:file:bg-parchment-200 cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <input
            id="gal-pub"
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="w-5 h-5"
          />
          <label htmlFor="gal-pub" className="text-sm font-semibold text-navy-900">
            Visible on public Photo Gallery page
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Uploading…' : editingId ? 'Save Photo Changes' : 'Upload to Gallery'}
        </button>
      </form>

      <div className="lg:col-span-7 archival-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Camera className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            Published Gallery Photos ({photos.length})
          </h2>
          <a
            href={withBase('/gallery')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4"
          >
            View public gallery
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        {photos.length === 0 ? (
          <p className="text-sm text-ink-600">
            No club photos uploaded yet. Upload your first Coin Show, Exhibit, or Award highlight
            using the form on the left.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 list-none p-0 m-0">
            {photos.map((photo) => (
              <li
                key={photo.id}
                className="bg-parchment-50 border border-parchment-200 rounded-md overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <img
                    src={photo.image_url}
                    alt={photo.title}
                    className="w-full h-36 object-cover block"
                  />
                  <div className="p-3.5 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2 py-0.5 rounded">
                        {photo.category}
                      </span>
                      {!photo.is_published && (
                        <span className="text-[11px] font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2 py-0.5 rounded">
                          Hidden
                        </span>
                      )}
                    </div>
                    <p className="font-serif font-bold text-navy-900">{photo.title}</p>
                    {photo.caption && (
                      <p className="text-xs text-ink-600 line-clamp-2">{photo.caption}</p>
                    )}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 border-t border-parchment-200 flex items-center justify-end gap-2 bg-white">
                  <button
                    type="button"
                    onClick={() => startEdit(photo)}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeletePhoto(photo)}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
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
