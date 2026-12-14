import { useEffect, useState } from 'react';
import { CLUB_INFO, DEFAULT_CLUB_DETAILS } from '@/data/clubData';
import { withBase } from '@/lib/paths';
import {
  getSupabaseClient,
  isSafeResourceUrl,
  type ClubDetailsSettings,
} from '@/lib/supabase';

let cachedDetails: ClubDetailsSettings | null = null;
let inflightPromise: Promise<ClubDetailsSettings> | null = null;

function mergeClubDetails(raw: unknown): ClubDetailsSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_CLUB_DETAILS;
  const obj = raw as Partial<ClubDetailsSettings>;
  return {
    ...DEFAULT_CLUB_DETAILS,
    ...obj,
    membership_tiers:
      Array.isArray(obj.membership_tiers) && obj.membership_tiers.length > 0
        ? obj.membership_tiers
        : DEFAULT_CLUB_DETAILS.membership_tiers,
  };
}

export async function fetchClubDetails(force = false): Promise<ClubDetailsSettings> {
  if (!force && cachedDetails) return cachedDetails;
  if (!force && inflightPromise) return inflightPromise;

  const supabase = getSupabaseClient();
  if (!supabase) return DEFAULT_CLUB_DETAILS;

  inflightPromise = Promise.resolve(
    supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'club_details')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data?.value) return DEFAULT_CLUB_DETAILS;
        const merged = mergeClubDetails(data.value);
        cachedDetails = merged;
        return merged;
      })
  ).finally(() => {
    inflightPromise = null;
  });

  return inflightPromise;
}

export function clearClubDetailsCache() {
  cachedDetails = null;
}

export function resolveMembershipPdfUrl(details: ClubDetailsSettings): string {
  if (details.membership_pdf_url && isSafeResourceUrl(details.membership_pdf_url)) {
    return details.membership_pdf_url;
  }
  return withBase(CLUB_INFO.membershipFormPath);
}

export function useClubDetails(): ClubDetailsSettings {
  const [details, setDetails] = useState<ClubDetailsSettings>(
    cachedDetails ?? DEFAULT_CLUB_DETAILS
  );

  useEffect(() => {
    let cancelled = false;
    fetchClubDetails().then((data) => {
      if (!cancelled) setDetails(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return details;
}
