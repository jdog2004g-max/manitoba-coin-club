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

const supabaseUrl = (import.meta.env.PUBLIC_SUPABASE_URL || '').trim();
const supabaseKey = (
  import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

export const MEMBER_LOGIN_EMAIL = (
  import.meta.env.PUBLIC_MEMBER_EMAIL || 'members@manitobacoinclub.org'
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

export async function getCurrentUserRole(client: SupabaseClient): Promise<{
  userId: string | null;
  email: string | null;
  role: AppRole | null;
}> {
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user) {
    return { userId: null, email: null, role: null };
  }

  const { data: roleRow, error: roleError } = await client
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (roleError || !roleRow) {
    return { userId: user.id, email: user.email ?? null, role: null };
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    role: roleRow.role as AppRole,
  };
}
