import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Meeting {
  id: number;
  meeting_date: string;
  start_time: string;
  end_time: string | null;
  title: string;
  speaker_name: string | null;
  speaker_topic: string | null;
  location_name: string;
  location_address: string;
  notes: string | null;
  is_cancelled: boolean;
  is_published: boolean;
}

export interface ClubEvent {
  id: number;
  title: string;
  event_type: 'coin_show' | 'special' | 'outing';
  date_label: string;
  start_date: string | null;
  end_date: string | null;
  hours_summary: string | null;
  venue_name: string;
  venue_address: string | null;
  admission_info: string | null;
  dealer_info: string | null;
  description: string | null;
  poster_url: string | null;
  poster_image_url: string | null;
  is_featured: boolean;
  is_published: boolean;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  audience: 'public' | 'members';
  is_pinned: boolean;
  published_at: string;
  expires_at: string | null;
  is_published: boolean;
}

export interface Newsletter {
  id: number;
  title: string;
  issue_year: number;
  issue_month: number;
  issue_label: string | null;
  summary: string | null;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  created_at: string;
}

export interface MemberDocument {
  id: number;
  title: string;
  category: 'minutes' | 'library' | 'auction' | 'bylaws' | 'other';
  document_date: string | null;
  summary: string | null;
  body: string | null;
  storage_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  created_at: string;
}

export interface BoardMember {
  role: string;
  name: string;
  email: string;
}

export type ResourceCategoryName =
  | 'Associations & Shows'
  | 'Education & Reference'
  | 'Grading & Valuation'
  | 'Regional & Sister Clubs'
  | 'Manitoba & Canadian Dealers'
  | 'World Mints & Central Banks';

export const RESOURCE_CATEGORIES: readonly ResourceCategoryName[] = [
  'Associations & Shows',
  'Education & Reference',
  'Grading & Valuation',
  'Regional & Sister Clubs',
  'Manitoba & Canadian Dealers',
  'World Mints & Central Banks',
] as const;

export interface ResourceItem {
  id: number;
  name: string;
  url: string;
  category: ResourceCategoryName;
  region: string | null;
  description: string;
  sort_order: number;
  is_published: boolean;
}

export function isSafeResourceUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('mailto:');
}

export interface MembershipTier {
  name: string;
  priceCad: number;
  eligibility: string;
  detail: string;
  highlight: boolean;
}

export interface ClubDetailsSettings {
  mint_checkin_notes: string;
  history_milestones: string;
  membership_pdf_url: string;
  membership_pdf_label: string;
  club_logo_url: string;
  venue_photo_url: string;
  venue_photo_caption: string;
  show_photo_url: string;
  show_photo_caption: string;
  membership_tiers: MembershipTier[];
}

export type InquiryType = 'general' | 'membership' | 'coin_show' | 'appraisal' | 'other';
export type InquiryStatus = 'new' | 'read' | 'replied' | 'archived';

export interface Inquiry {
  id: number;
  inquiry_type: InquiryType;
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  status: InquiryStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export type AppRole = 'member' | 'admin';
export type MemberAccountStatus = 'pending' | 'active' | 'suspended';

export interface MemberProfile {
  user_id: string;
  username: string;
  display_name: string;
  contact_email: string | null;
  status: MemberAccountStatus;
  approved_at: string | null;
  admin_notes: string | null;
  dues_paid_through_year: number | null;
  dues_tier: string | null;
  dues_paid_at: string | null;
  dues_payment_method: string | null;
  dues_exempt: boolean;
  auto_suspended_for_year: number | null;
  created_at: string;
}

export interface ManagedMember extends MemberProfile {
  role: AppRole;
  last_sign_in_at: string | null;
  posts_last_7_days: number;
  posts_total: number;
}

export interface DuesEnforcementRun {
  id: number;
  target_year: number;
  suspended_count: number;
  suspended_usernames: string[];
  triggered_by: 'scheduled_jan1' | 'manual_admin';
  triggered_by_user_id: string | null;
  run_at: string;
}

export function getCurrentWinnipegYear(): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Winnipeg',
      year: 'numeric',
    }).format(new Date());
    const parsed = Number.parseInt(formatted, 10);
    if (!Number.isNaN(parsed)) return parsed;
  } catch {
    // Fallback below
  }
  return new Date().getFullYear();
}

export type BulletinCategory = 'looking_for' | 'for_sale' | 'story';
export type BulletinStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface BulletinPost {
  id: number;
  author_id: string;
  author_username: string;
  author_display_name: string;
  category: BulletinCategory;
  title: string;
  body: string;
  price_label: string | null;
  contact_info: string;
  photo_paths: string[];
  status: BulletinStatus;
  duration_days: number;
  approved_at: string | null;
  expires_at: string | null;
  moderated_by: string | null;
  moderation_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BulletinQuota {
  is_admin: boolean;
  limit_per_week: number;
  used_last_7_days: number;
  remaining: number;
  next_slot_at: string | null;
}

export const BULLETIN_CATEGORY_LABELS: Record<BulletinCategory, string> = {
  looking_for: 'Looking For',
  for_sale: 'For Sale / Trade',
  story: 'Collector Story',
};

const supabaseUrl = (import.meta.env.PUBLIC_SUPABASE_URL || '').trim();
const supabaseKey = (
  import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return clientInstance;
}

export async function invokeEdgeFunction<T = Record<string, unknown>>(
  client: SupabaseClient,
  fnName: string,
  body: Record<string, unknown>
): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await client.functions.invoke(fnName, { body });
  if (!error) {
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      return { data: null, error: String((data as { error: unknown }).error) };
    }
    return { data: (data as T) ?? null, error: null };
  }

  let message = error.message || 'Request failed. Please try again.';
  const ctx = (error as { context?: Response }).context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const parsed = (await ctx.clone().json()) as { error?: string; message?: string };
      if (parsed?.error) message = parsed.error;
      else if (parsed?.message) message = parsed.message;
    } catch {
      // Fallback to default error message
    }
  }
  return { data: null, error: message };
}

export async function getCurrentUserRole(client: SupabaseClient): Promise<{
  userId: string | null;
  email: string | null;
  role: AppRole | null;
  profile: MemberProfile | null;
  isActiveMember: boolean;
}> {
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user) {
    return { userId: null, email: null, role: null, profile: null, isActiveMember: false };
  }

  const [roleRes, profileRes] = await Promise.all([
    client.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
    client.from('member_profiles').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  const role = (!roleRes.error && roleRes.data?.role ? (roleRes.data.role as AppRole) : null);
  const profile = (!profileRes.error && profileRes.data ? (profileRes.data as MemberProfile) : null);
  const isActiveMember =
    role === 'admin' || (role === 'member' && profile?.status === 'active');

  return {
    userId: user.id,
    email: profile?.contact_email ?? user.email ?? null,
    role,
    profile,
    isActiveMember,
  };
}
