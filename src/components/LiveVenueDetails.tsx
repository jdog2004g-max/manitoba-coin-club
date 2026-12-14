import { useClubDetails } from '@/lib/clubDetails';
import { isSafeResourceUrl } from '@/lib/supabase';

export default function LiveVenueDetails() {
  const details = useClubDetails();
  const hasVenuePhoto = Boolean(
    details.venue_photo_url && isSafeResourceUrl(details.venue_photo_url)
  );

  return (
    <div className="space-y-4">
      <div className="bg-parchment-50 border border-parchment-200 rounded-md p-4 text-sm text-ink-700 space-y-1.5">
        <p className="font-semibold text-navy-900">Arrival, Parking &amp; Check-In Notes</p>
        <p className="whitespace-pre-line leading-relaxed">{details.mint_checkin_notes}</p>
      </div>

      {hasVenuePhoto && (
        <figure className="overflow-hidden rounded-md border border-parchment-200 bg-parchment-100">
          <img
            src={details.venue_photo_url}
            alt={details.venue_photo_caption || 'Winnipeg Royal Canadian Mint meeting venue'}
            loading="lazy"
            className="w-full h-52 object-cover block"
          />
          {details.venue_photo_caption && (
            <figcaption className="px-3.5 py-2 text-xs text-ink-600 bg-parchment-50 border-t border-parchment-200">
              {details.venue_photo_caption}
            </figcaption>
          )}
        </figure>
      )}
    </div>
  );
}
