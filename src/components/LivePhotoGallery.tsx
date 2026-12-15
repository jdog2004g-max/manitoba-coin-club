import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  GALLERY_CATEGORIES,
  getSupabaseClient,
  isSafeResourceUrl,
  type GalleryCategory,
  type GalleryPhoto,
} from '@/lib/supabase';

export default function LivePhotoGallery() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'All' | GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    supabase
      .from('gallery_photos')
      .select('*')
      .eq('is_published', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) {
          setPhotos(
            (data as GalleryPhoto[]).filter((p) => Boolean(p.image_url) && isSafeResourceUrl(p.image_url))
          );
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (categoryFilter === 'All') return photos;
    return photos.filter((p) => p.category === categoryFilter);
  }, [photos, categoryFilter]);

  const activePhoto =
    lightboxIndex !== null && filtered[lightboxIndex] ? filtered[lightboxIndex] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activePhoto && !dialog.open) {
      dialog.showModal();
    } else if (!activePhoto && dialog.open) {
      dialog.close();
    }
  }, [activePhoto]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      setLightboxIndex(null);
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  function showPrev() {
    if (lightboxIndex === null || filtered.length === 0) return;
    setLightboxIndex((lightboxIndex - 1 + filtered.length) % filtered.length);
  }

  function showNext() {
    if (lightboxIndex === null || filtered.length === 0) return;
    setLightboxIndex((lightboxIndex + 1) % filtered.length);
  }

  return (
    <div className="space-y-8">
      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter gallery photos by category">
          {(['All', ...GALLERY_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={categoryFilter === cat}
              onClick={() => {
                setCategoryFilter(cat);
                setLightboxIndex(null);
              }}
              className={`min-h-[40px] px-4 py-1.5 rounded-full text-sm font-bold border cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <p role="status" aria-live="polite" className="text-sm text-ink-600 tabular-nums">
          {loading
            ? 'Loading gallery…'
            : `${filtered.length} ${filtered.length === 1 ? 'photo' : 'photos'}`}
        </p>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="archival-card p-10 text-center text-sm text-ink-600">
          Loading Manitoba Coin Club gallery…
        </div>
      ) : filtered.length === 0 ? (
        <div className="archival-card p-10 text-center space-y-3">
          <Camera className="w-10 h-10 text-bronze-700 mx-auto" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-bold text-navy-900">
            {photos.length === 0
              ? 'Club Photo Gallery Coming Soon'
              : `No photos in “${categoryFilter}” yet`}
          </h2>
          <p className="text-sm sm:text-base text-ink-700 max-w-xl mx-auto leading-relaxed">
            {photos.length === 0
              ? 'Highlights from our Annual Coin Show floor, member numismatic exhibits, award presentations, and youth collector tables will appear here as photos are uploaded by the Executive Board.'
              : 'Try selecting “All” to browse all published club photographs.'}
          </p>
        </div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 list-none p-0 m-0">
          {filtered.map((photo, idx) => (
            <li key={photo.id} className="archival-card overflow-hidden flex flex-col">
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                aria-label={`View full-size photo: ${photo.title}`}
                className="group relative aspect-[4/3] w-full overflow-hidden bg-navy-950/10 cursor-pointer border-0 p-0 text-left"
              >
                <img
                  src={photo.image_url}
                  alt={photo.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <span className="absolute top-3 left-3 text-[11px] font-bold uppercase tracking-wider bg-navy-950/85 text-gold-300 px-2.5 py-1 rounded-full">
                  {photo.category}
                </span>
              </button>

              <div className="p-5 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-navy-900 leading-snug">
                    {photo.title}
                  </h2>
                  {photo.caption && (
                    <p className="mt-1.5 text-sm text-ink-700 leading-relaxed">{photo.caption}</p>
                  )}
                </div>
                {(photo.photo_date_label || photo.photographer_credit) && (
                  <p className="text-xs text-ink-500 pt-2 border-t border-parchment-200 flex flex-wrap gap-x-3 gap-y-0.5">
                    {photo.photo_date_label && <span>{photo.photo_date_label}</span>}
                    {photo.photographer_credit && <span>Photo: {photo.photographer_credit}</span>}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Native <dialog> Full-Size Lightbox */}
      <dialog
        ref={dialogRef}
        aria-label={activePhoto?.title ?? 'Gallery photo viewer'}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="w-[min(95vw,60rem)] rounded-lg bg-navy-950 text-white p-0 shadow-2xl border border-gold-400/40 m-auto overflow-hidden"
      >
        {activePhoto && (
          <div>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/15">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-gold-300">
                  {activePhoto.category}
                  {activePhoto.photo_date_label ? ` · ${activePhoto.photo_date_label}` : ''}
                </p>
                <p className="font-serif text-lg font-bold text-white truncate">
                  {activePhoto.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close photo lightbox"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-white/25 text-white hover:bg-white/15 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative bg-black/50 p-4 flex items-center justify-center">
              <img
                src={activePhoto.image_url}
                alt={activePhoto.title}
                className="max-h-[70vh] w-auto object-contain rounded"
              />
              {filtered.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={showPrev}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-navy-950/85 border border-white/25 text-white inline-flex items-center justify-center hover:bg-navy-800 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-navy-950/85 border border-white/25 text-white inline-flex items-center justify-center hover:bg-navy-800 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {(activePhoto.caption || activePhoto.photographer_credit) && (
              <div className="px-5 py-3.5 border-t border-white/15 text-sm text-navy-100/90 space-y-1">
                {activePhoto.caption && <p>{activePhoto.caption}</p>}
                {activePhoto.photographer_credit && (
                  <p className="text-xs text-gold-300/90">
                    Photo credit: {activePhoto.photographer_credit}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
