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

export type InquiryType =
  | 'general'
  | 'membership'
  | 'coin_show'
  | 'dealer_table'
  | 'appraisal'
  | 'other';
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

export type AppRole = 'member' | 'admin' | 'treasurer' | 'librarian' | 'editor';
export type OfficerRole = 'admin' | 'treasurer' | 'librarian' | 'editor';
export type MemberAccountStatus = 'pending' | 'active' | 'suspended';

export type AdminTabKey =
  | 'newsletters'
  | 'bulletin'
  | 'members'
  | 'applications'
  | 'library'
  | 'meetings'
  | 'gallery'
  | 'notices'
  | 'inbox'
  | 'emails'
  | 'resources'
  | 'content'
  | 'board'
  | 'audit';

export const OFFICER_ROLE_LABELS: Record<AppRole, string> = {
  member: 'Member',
  admin: 'Full Admin',
  treasurer: 'Treasurer',
  librarian: 'Club Librarian',
  editor: 'Newsletter / Site Editor',
};

export const OFFICER_ALLOWED_TABS: Record<OfficerRole, readonly AdminTabKey[]> = {
  admin: [
    'newsletters',
    'bulletin',
    'members',
    'applications',
    'library',
    'meetings',
    'gallery',
    'notices',
    'inbox',
    'emails',
    'resources',
    'content',
    'board',
    'audit',
  ],
  treasurer: ['members', 'applications', 'emails', 'inbox'],
  librarian: ['library'],
  editor: ['newsletters', 'bulletin', 'notices', 'gallery', 'meetings', 'resources', 'emails'],
};

export function isOfficerRole(role: AppRole | null | undefined): role is OfficerRole {
  return role === 'admin' || role === 'treasurer' || role === 'librarian' || role === 'editor';
}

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
  member_number: string | null;
  email_broadcast_opt_in: boolean;
  created_at: string;
}

export type MembershipApplicationType = 'new' | 'renewal';
export type MembershipApplicationTier = 'Youth' | 'Regular' | 'Family' | 'Corporate';
export type MembershipPaymentMethod = 'etransfer' | 'in_person' | 'cheque_mail';
export type MembershipApplicationStatus = 'submitted' | 'payment_received' | 'completed' | 'archived';

export interface MembershipApplication {
  id: number;
  application_type: MembershipApplicationType;
  membership_tier: MembershipApplicationTier;
  dues_amount_cad: number;
  full_name: string;
  household_names: string | null;
  email: string;
  phone: string | null;
  city_province: string | null;
  delivery_preference: 'digital' | 'postal';
  payment_method: MembershipPaymentMethod;
  payment_reference: string | null;
  existing_username: string | null;
  notes: string | null;
  status: MembershipApplicationStatus;
  admin_notes: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminAuditLog {
  id: number;
  actor_user_id: string | null;
  actor_username: string;
  actor_role: string;
  action_type: string;
  target_type: string;
  target_label: string;
  details: Record<string, unknown>;
  created_at: string;
}

export async function logAdminAction(
  client: SupabaseClient,
  actionType: string,
  targetType: string,
  targetLabel: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    await client.rpc('log_admin_action', {
      p_action_type: actionType,
      p_target_type: targetType,
      p_target_label: targetLabel,
      p_details: details,
    });
  } catch {
    // Non-blocking audit logging
  }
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

export type LibraryCategory =
  | 'Numismatic History'
  | 'Coin & Paper Money Catalogues'
  | 'Token & Medal Catalogues'
  | 'Auction Catalogues'
  | 'Compact Discs'
  | 'CNA Journals';

export const LIBRARY_CATEGORIES: readonly LibraryCategory[] = [
  'Numismatic History',
  'Coin & Paper Money Catalogues',
  'Token & Medal Catalogues',
  'Auction Catalogues',
  'Compact Discs',
  'CNA Journals',
] as const;

export type LibraryBookStatus = 'available' | 'reserved' | 'checked_out' | 'reference_only';

export interface LibraryBook {
  id: number;
  title: string;
  author: string | null;
  category: LibraryCategory;
  edition_year: string | null;
  format: string | null;
  pages: number | null;
  isbn: string | null;
  call_number: string | null;
  notes: string | null;
  status: LibraryBookStatus;
  checked_out_to_user_id: string | null;
  checked_out_to_name: string | null;
  due_back_label: string | null;
  created_at: string;
  updated_at: string;
}

export type LibraryRequestStatus = 'requested' | 'packed' | 'checked_out' | 'returned' | 'cancelled';

export interface LibraryRequest {
  id: number;
  book_id: number;
  requester_id: string;
  requester_username: string;
  requester_display_name: string;
  target_meeting_label: string | null;
  member_note: string | null;
  status: LibraryRequestStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export type LibrarySuggestionStatus =
  | 'suggested'
  | 'under_review'
  | 'approved'
  | 'acquired'
  | 'declined';

export interface LibraryBookSuggestion {
  id: number;
  suggested_by: string;
  suggester_username: string;
  suggester_display_name: string;
  title: string;
  author: string | null;
  category: LibraryCategory;
  edition_year: string | null;
  isbn: string | null;
  reference_url: string | null;
  estimated_price: string | null;
  reason: string;
  status: LibrarySuggestionStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShowDealer {
  id: number;
  event_id: number | null;
  dealer_name: string;
  table_label: string | null;
  specialties: string;
  location_origin: string | null;
  website_or_contact: string | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type GalleryCategory =
  | 'Coin Show'
  | 'Exhibits & Displays'
  | 'Meetings & Speakers'
  | 'Awards & Recognition'
  | 'Youth & Community';

export const GALLERY_CATEGORIES: readonly GalleryCategory[] = [
  'Coin Show',
  'Exhibits & Displays',
  'Meetings & Speakers',
  'Awards & Recognition',
  'Youth & Community',
] as const;

export interface GalleryPhoto {
  id: number;
  title: string;
  category: GalleryCategory;
  caption: string | null;
  photo_date_label: string | null;
  photographer_credit: string | null;
  image_url: string;
  storage_path: string | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailAlertSettings {
  id: number;
  admin_alert_email: string;
  notify_admin_on_inquiry: boolean;
  notify_admin_on_signup: boolean;
  notify_admin_on_bulletin: boolean;
  notify_admin_on_library_request: boolean;
  notify_member_on_approval: boolean;
  notify_member_on_bulletin_decision: boolean;
  enable_dec_renewal_reminders: boolean;
  updated_at?: string;
}

export interface EmailNotificationLog {
  id: number;
  event_type: string;
  recipient_email: string;
  subject: string;
  status: 'sent' | 'queued_no_provider' | 'failed';
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
}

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
    isOfficerRole(role) || (role === 'member' && profile?.status === 'active');

  return {
    userId: user.id,
    email: profile?.contact_email ?? user.email ?? null,
    role,
    profile,
    isActiveMember,
  };
}
