import { useEffect, useId, useMemo, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import {
  BellRing,
  BookMarked,
  BookOpen,
  Calendar,
  Camera,
  ClipboardCheck,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  History,
  Image as ImageIcon,
  Inbox,
  Link2,
  LogOut,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import ApplicationsTab from '@/components/admin/ApplicationsTab';
import AuditLogTab from '@/components/admin/AuditLogTab';
import BulletinModerationTab from '@/components/admin/BulletinModerationTab';
import DealersManager from '@/components/admin/DealersManager';
import EmailAlertsTab, { type BroadcastDraft } from '@/components/admin/EmailAlertsTab';
import GalleryTab from '@/components/admin/GalleryTab';
import InquiriesTab from '@/components/admin/InquiriesTab';
import LibraryTab from '@/components/admin/LibraryTab';
import MembersTab from '@/components/admin/MembersTab';
import SiteContentTab from '@/components/admin/SiteContentTab';
import { CLUB_INFO, DEFAULT_BOARD_MEMBERS, DEFAULT_CLUB_DETAILS } from '@/data/clubData';
import { formatBytes, formatLongDate, formatMonthYear, MONTH_NAMES } from '@/lib/dates';
import { withBase } from '@/lib/paths';
import {
  getCurrentUserRole,
  getCurrentWinnipegYear,
  getSupabaseClient,
  invokeEdgeFunction,
  isOfficerRole,
  isSafeResourceUrl,
  isSupabaseConfigured,
  logAdminAction,
  OFFICER_ALLOWED_TABS,
  OFFICER_ROLE_LABELS,
  RESOURCE_CATEGORIES,
  type AdminAuditLog,
  type AdminTabKey,
  type Announcement,
  type AppRole,
  type BoardMember,
  type BulletinPost,
  type ClubDetailsSettings,
  type ClubEvent,
  type DuesEnforcementRun,
  type EmailAlertSettings,
  type EmailNotificationLog,
  type GalleryPhoto,
  type Inquiry,
  type LibraryBook,
  type LibraryBookSuggestion,
  type LibraryRequest,
  type ManagedMember,
  type Meeting,
  type MemberDocument,
  type MembershipApplication,
  type Newsletter,
  type ResourceCategoryName,
  type ResourceItem,
  type ShowDealer,
} from '@/lib/supabase';

type AdminTab = AdminTabKey;

const DEFAULT_EMAIL_SETTINGS: EmailAlertSettings = {
  id: 1,
  admin_alert_email: '',
  notify_admin_on_inquiry: true,
  notify_admin_on_signup: true,
  notify_admin_on_bulletin: true,
  notify_admin_on_library_request: true,
  notify_member_on_approval: true,
  notify_member_on_bulletin_decision: true,
  enable_dec_renewal_reminders: true,
};

interface PendingDelete {
  title: string;
  message: string;
  onConfirm: () => Promise<void>;
}

function sanitizeFileSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'document'
  );
}

export default function AdminPortal() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Admin Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('newsletters');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  // Data collections
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [documents, setDocuments] = useState<MemberDocument[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [applications, setApplications] = useState<MembershipApplication[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [broadcastDraft, setBroadcastDraft] = useState<BroadcastDraft | null>(null);
  const [lastUploadedNlTitle, setLastUploadedNlTitle] = useState<string | null>(null);
  const [enforcementRuns, setEnforcementRuns] = useState<DuesEnforcementRun[]>([]);
  const [currentWinnipegYear, setCurrentWinnipegYear] = useState<number>(() =>
    getCurrentWinnipegYear()
  );
  const [bulletinPosts, setBulletinPosts] = useState<BulletinPost[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [libraryRequests, setLibraryRequests] = useState<LibraryRequest[]>([]);
  const [librarySuggestions, setLibrarySuggestions] = useState<LibraryBookSuggestion[]>([]);
  const [showDealers, setShowDealers] = useState<ShowDealer[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [emailSettings, setEmailSettings] = useState<EmailAlertSettings>(DEFAULT_EMAIL_SETTINGS);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);
  const [emailProviderConfigured, setEmailProviderConfigured] = useState(false);
  const [emailFromAddress, setEmailFromAddress] = useState(
    'Manitoba Coin Club <onboarding@resend.dev>'
  );
  const [clubDetails, setClubDetails] = useState<ClubDetailsSettings>(DEFAULT_CLUB_DETAILS);
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>(DEFAULT_BOARD_MEMBERS);

  // Form 1: Newsletter Upload
  const currentYear = new Date().getFullYear();
  const [nlTitle, setNlTitle] = useState('');
  const [nlYear, setNlYear] = useState(String(currentYear));
  const [nlMonth, setNlMonth] = useState(String(new Date().getMonth() + 1));
  const [nlLabel, setNlLabel] = useState('');
  const [nlSummary, setNlSummary] = useState('');
  const [nlFile, setNlFile] = useState<File | null>(null);
  const [uploadingNl, setUploadingNl] = useState(false);

  // Form 2: Meeting Add / Edit
  const [editingMeetingId, setEditingMeetingId] = useState<number | null>(null);
  const [mtgDate, setMtgDate] = useState('');
  const [mtgTime, setMtgTime] = useState('2:00 PM CST');
  const [mtgTitle, setMtgTitle] = useState('Monthly Club Meeting');
  const [mtgSpeakerName, setMtgSpeakerName] = useState('');
  const [mtgSpeakerTopic, setMtgSpeakerTopic] = useState('');
  const [mtgLocationName, setMtgLocationName] = useState<string>(CLUB_INFO.meetingVenueName);
  const [mtgLocationAddress, setMtgLocationAddress] = useState<string>(CLUB_INFO.meetingVenueAddress);
  const [mtgNotes, setMtgNotes] = useState('');
  const [mtgCancelled, setMtgCancelled] = useState(false);
  const [savingMeeting, setSavingMeeting] = useState(false);

  // Form 2b: Coin Show / Event Edit
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDateLabel, setEvDateLabel] = useState('');
  const [evHours, setEvHours] = useState('');
  const [evVenueName, setEvVenueName] = useState<string>(CLUB_INFO.showVenueName);
  const [evVenueAddress, setEvVenueAddress] = useState<string>(CLUB_INFO.showVenueAddress);
  const [evAdmission, setEvAdmission] = useState('');
  const [evDealerInfo, setEvDealerInfo] = useState('');
  const [evDescription, setEvDescription] = useState('');
  const [evPosterUrl, setEvPosterUrl] = useState('');
  const [evPosterImageUrl, setEvPosterImageUrl] = useState('');
  const [uploadingEvAsset, setUploadingEvAsset] = useState<'poster' | 'image' | null>(null);
  const [evFeatured, setEvFeatured] = useState(true);
  const [savingEvent, setSavingEvent] = useState(false);

  // Form 3a: Announcement Add / Edit
  const [editingAnnId, setEditingAnnId] = useState<number | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'public' | 'members'>('public');
  const [annPinned, setAnnPinned] = useState(false);
  const [savingAnn, setSavingAnn] = useState(false);

  // Form 3b: Member Document Upload
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<MemberDocument['category']>('minutes');
  const [docDate, setDocDate] = useState('');
  const [docSummary, setDocSummary] = useState('');
  const [docBody, setDocBody] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);

  // Form 3c: Collector Resources Add / Edit / Filter
  const [editingResourceId, setEditingResourceId] = useState<number | null>(null);
  const [resName, setResName] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resCategory, setResCategory] = useState<ResourceCategoryName>('Education & Reference');
  const [resRegion, setResRegion] = useState('');
  const [resDescription, setResDescription] = useState('');
  const [resSortOrder, setResSortOrder] = useState('0');
  const [resPublished, setResPublished] = useState(true);
  const [savingResource, setSavingResource] = useState(false);
  const [resSearch, setResSearch] = useState('');
  const [resCategoryFilter, setResCategoryFilter] = useState<'All' | ResourceCategoryName>('All');

  // Form 4: Board Save
  const [savingBoard, setSavingBoard] = useState(false);

  const loginEmailId = useId();
  const loginPasswordId = useId();

  function notify(kind: 'success' | 'error', text: string) {
    setFeedback({ kind, text });
  }

  async function refreshAllData(activeRoleOverride?: AppRole | null) {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const effectiveRole = activeRoleOverride ?? role;
    if (!isOfficerRole(effectiveRole)) return;

    const can = (tab: AdminTab) => OFFICER_ALLOWED_TABS[effectiveRole].includes(tab);
    setLoading(true);

    const [
      nlRes,
      mtgRes,
      evRes,
      annRes,
      docRes,
      resRes,
      inqRes,
      bulletinRes,
      membersRes,
      appsRes,
      auditRes,
      booksRes,
      libReqRes,
      libSugRes,
      dealersRes,
      galleryRes,
      emailStatusRes,
      boardRes,
      detailsRes,
    ] = await Promise.all([
      can('newsletters')
        ? supabase
            .from('newsletters')
            .select('*')
            .order('issue_year', { ascending: false })
            .order('issue_month', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('meetings')
        ? supabase.from('meetings').select('*').order('meeting_date', { ascending: true })
        : Promise.resolve({ error: null, data: null }),
      can('meetings')
        ? supabase
            .from('events')
            .select('*')
            .order('is_featured', { ascending: false })
            .order('id', { ascending: true })
        : Promise.resolve({ error: null, data: null }),
      can('notices')
        ? supabase
            .from('announcements')
            .select('*')
            .order('is_pinned', { ascending: false })
            .order('published_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('notices')
        ? supabase
            .from('member_documents')
            .select('*')
            .order('document_date', { ascending: false, nullsFirst: false })
            .order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('resources')
        ? supabase
            .from('resources')
            .select('*')
            .order('category', { ascending: true })
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true })
        : Promise.resolve({ error: null, data: null }),
      can('inbox')
        ? supabase.from('inquiries').select('*').order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('bulletin')
        ? supabase.from('bulletin_posts').select('*').order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('members')
        ? invokeEdgeFunction<{
            members?: ManagedMember[];
            currentWinnipegYear?: number;
            enforcementRuns?: DuesEnforcementRun[];
          }>(supabase, 'manage-members', {
            action: 'list',
          })
        : Promise.resolve({ error: null, data: null }),
      can('applications')
        ? supabase
            .from('membership_applications')
            .select('*')
            .order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('audit')
        ? supabase
            .from('admin_audit_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(200)
        : Promise.resolve({ error: null, data: null }),
      can('library')
        ? supabase
            .from('library_books')
            .select('*')
            .order('category', { ascending: true })
            .order('title', { ascending: true })
        : Promise.resolve({ error: null, data: null }),
      can('library')
        ? supabase.from('library_requests').select('*').order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('library')
        ? supabase
            .from('library_book_suggestions')
            .select('*')
            .order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('meetings')
        ? supabase
            .from('show_dealers')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('dealer_name', { ascending: true })
        : Promise.resolve({ error: null, data: null }),
      can('gallery')
        ? supabase
            .from('gallery_photos')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false })
        : Promise.resolve({ error: null, data: null }),
      can('emails')
        ? invokeEdgeFunction<{
            providerConfigured?: boolean;
            fromEmail?: string;
            settings?: EmailAlertSettings;
            logs?: EmailNotificationLog[];
          }>(supabase, 'send-club-email', {
            action: 'status',
          })
        : Promise.resolve({ error: null, data: null }),
      can('board')
        ? supabase.from('site_settings').select('value').eq('key', 'board_members').maybeSingle()
        : Promise.resolve({ error: null, data: null }),
      can('content')
        ? supabase.from('site_settings').select('value').eq('key', 'club_details').maybeSingle()
        : Promise.resolve({ error: null, data: null }),
    ]);

    if (!nlRes.error && nlRes.data) setNewsletters((nlRes.data as Newsletter[]) ?? []);
    if (!mtgRes.error && mtgRes.data) setMeetings((mtgRes.data as Meeting[]) ?? []);
    if (!evRes.error && evRes.data) setEvents((evRes.data as ClubEvent[]) ?? []);
    if (!annRes.error && annRes.data) setAnnouncements((annRes.data as Announcement[]) ?? []);
    if (!docRes.error && docRes.data) setDocuments((docRes.data as MemberDocument[]) ?? []);
    if (!resRes.error && resRes.data) setResources((resRes.data as ResourceItem[]) ?? []);
    if (!inqRes.error && inqRes.data) setInquiries((inqRes.data as Inquiry[]) ?? []);
    if (!bulletinRes.error && bulletinRes.data) {
      setBulletinPosts((bulletinRes.data as BulletinPost[]) ?? []);
    }
    if (!appsRes.error && appsRes.data) {
      setApplications((appsRes.data as MembershipApplication[]) ?? []);
    }
    if (!auditRes.error && auditRes.data) {
      setAuditLogs((auditRes.data as AdminAuditLog[]) ?? []);
    }
    if (!booksRes.error && booksRes.data) setLibraryBooks((booksRes.data as LibraryBook[]) ?? []);
    if (!libReqRes.error && libReqRes.data) {
      setLibraryRequests((libReqRes.data as LibraryRequest[]) ?? []);
    }
    if (!libSugRes.error && libSugRes.data) {
      setLibrarySuggestions((libSugRes.data as LibraryBookSuggestion[]) ?? []);
    }
    if (!dealersRes.error && dealersRes.data) {
      setShowDealers((dealersRes.data as ShowDealer[]) ?? []);
    }
    if (!galleryRes.error && galleryRes.data) {
      setGalleryPhotos((galleryRes.data as GalleryPhoto[]) ?? []);
    }
    if (!emailStatusRes.error && emailStatusRes.data) {
      if (typeof emailStatusRes.data.providerConfigured === 'boolean') {
        setEmailProviderConfigured(emailStatusRes.data.providerConfigured);
      }
      if (typeof emailStatusRes.data.fromEmail === 'string' && emailStatusRes.data.fromEmail) {
        setEmailFromAddress(emailStatusRes.data.fromEmail);
      }
      if (emailStatusRes.data.settings) {
        setEmailSettings({
          ...DEFAULT_EMAIL_SETTINGS,
          ...emailStatusRes.data.settings,
        });
      }
      if (Array.isArray(emailStatusRes.data.logs)) {
        setEmailLogs(emailStatusRes.data.logs);
      }
    }
    if (!membersRes.error && membersRes.data) {
      if (Array.isArray(membersRes.data.members)) {
        setMembers(membersRes.data.members);
      }
      if (typeof membersRes.data.currentWinnipegYear === 'number') {
        setCurrentWinnipegYear(membersRes.data.currentWinnipegYear);
      }
      if (Array.isArray(membersRes.data.enforcementRuns)) {
        setEnforcementRuns(membersRes.data.enforcementRuns);
      }
    }
    if (!boardRes.error && Array.isArray(boardRes.data?.value)) {
      setBoardMembers(boardRes.data.value as BoardMember[]);
    }
    if (
      !detailsRes.error &&
      detailsRes.data?.value &&
      typeof detailsRes.data.value === 'object'
    ) {
      const raw = detailsRes.data.value as Partial<ClubDetailsSettings>;
      setClubDetails({
        ...DEFAULT_CLUB_DETAILS,
        ...raw,
        membership_tiers:
          Array.isArray(raw.membership_tiers) && raw.membership_tiers.length > 0
            ? raw.membership_tiers
            : DEFAULT_CLUB_DETAILS.membership_tiers,
      });
    }

    setLoading(false);
  }

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    let cancelled = false;
    async function check() {
      const info = await getCurrentUserRole(supabase!);
      if (cancelled) return;
      setRole(info.role);
      setUserId(info.userId);
      setUserEmail(info.email);
      setCheckingAuth(false);
    }

    check();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setRole(null);
        setUserId(null);
        setUserEmail(null);
      } else {
        check();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isOfficerRole(role)) {
      const allowed = OFFICER_ALLOWED_TABS[role];
      if (!allowed.includes(activeTab)) {
        setActiveTab(allowed[0]);
      }
      refreshAllData(role);
    }
  }, [role]);

  async function handleAdminLogin(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setLoggingIn(true);
    const identifier = loginEmail.trim();
    const { data, error } = await invokeEdgeFunction<{
      session?: { access_token: string; refresh_token: string };
    }>(supabase, 'member-auth', {
      action: 'login',
      identifier,
      password: loginPassword,
    });

    if (error || !data?.session) {
      setLoginError('Invalid administrator username/email or password.');
      setLoggingIn(false);
      return;
    }

    const { error: sessionErr } = await supabase.auth.setSession(data.session);
    if (sessionErr) {
      setLoginError(sessionErr.message);
      setLoggingIn(false);
      return;
    }

    const info = await getCurrentUserRole(supabase);
    setRole(info.role);
    setUserId(info.userId);
    setUserEmail(info.email);
    setLoginPassword('');
    setLoggingIn(false);

    if (!isOfficerRole(info.role)) {
      setLoginError(
        'This account does not have Executive officer privileges. Sign in with an authorized Executive account.'
      );
    }
  }

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setRole(null);
    setUserId(null);
    setUserEmail(null);
    setFeedback(null);
  }

  // --- NEWSLETTER UPLOAD & DELETE ---
  async function handleUploadNewsletter(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !nlFile) {
      notify('error', 'Please choose a PDF file to upload.');
      return;
    }
    if (nlFile.type !== 'application/pdf' && !nlFile.name.toLowerCase().endsWith('.pdf')) {
      notify('error', 'Newsletter files must be in PDF format.');
      return;
    }

    setUploadingNl(true);
    setFeedback(null);

    const yearNum = Number(nlYear);
    const monthNum = Number(nlMonth);
    const mm = String(monthNum).padStart(2, '0');
    const storagePath = `${yearNum}/${yearNum}-${mm}-${Date.now()}-${sanitizeFileSlug(nlTitle)}.pdf`;

    const { error: uploadErr } = await supabase.storage
      .from('newsletters')
      .upload(storagePath, nlFile, { contentType: 'application/pdf', upsert: false });

    if (uploadErr) {
      notify('error', `PDF upload failed: ${uploadErr.message}`);
      setUploadingNl(false);
      return;
    }

    const { error: insertErr } = await supabase.from('newsletters').insert({
      title: nlTitle.trim(),
      issue_year: yearNum,
      issue_month: monthNum,
      issue_label: nlLabel.trim() || null,
      summary: nlSummary.trim() || null,
      storage_path: storagePath,
      file_name: nlFile.name,
      file_size_bytes: nlFile.size,
      uploaded_by: userId,
    });

    if (insertErr) {
      await supabase.storage.from('newsletters').remove([storagePath]);
      notify('error', `Could not save newsletter record: ${insertErr.message}`);
      setUploadingNl(false);
      return;
    }

    const publishedTitle = nlTitle.trim();
    setNlTitle('');
    setNlLabel('');
    setNlSummary('');
    setNlFile(null);
    const fileInput = document.getElementById('nl-pdf-input') as HTMLInputElement | null;
    if (fileInput) fileInput.value = '';
    setUploadingNl(false);
    setLastUploadedNlTitle(publishedTitle);
    await logAdminAction(supabase, 'upload_newsletter', 'newsletter', publishedTitle, {
      year: yearNum,
      month: monthNum,
    });
    notify('success', 'Newsletter PDF uploaded and published to the Members Area.');
    await refreshAllData();
  }

  function requestDeleteNewsletter(item: Newsletter) {
    setPendingDelete({
      title: 'Delete Newsletter Issue?',
      message: `This will permanently remove "${item.title}" (${formatMonthYear(item.issue_year, item.issue_month)}) and its PDF file from storage.`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('newsletters').delete().eq('id', item.id);
        if (error) {
          notify('error', `Delete failed: ${error.message}`);
          return;
        }
        await supabase.storage.from('newsletters').remove([item.storage_path]);
        await logAdminAction(supabase, 'delete_newsletter', 'newsletter', item.title);
        notify('success', `Deleted newsletter "${item.title}".`);
        await refreshAllData();
      },
    });
  }

  // --- MEETING CRUD ---
  function startEditMeeting(m: Meeting) {
    setEditingMeetingId(m.id);
    setMtgDate(m.meeting_date);
    setMtgTime(m.start_time);
    setMtgTitle(m.title);
    setMtgSpeakerName(m.speaker_name ?? '');
    setMtgSpeakerTopic(m.speaker_topic ?? '');
    setMtgLocationName(m.location_name);
    setMtgLocationAddress(m.location_address);
    setMtgNotes(m.notes ?? '');
    setMtgCancelled(m.is_cancelled);
  }

  function resetMeetingForm() {
    setEditingMeetingId(null);
    setMtgDate('');
    setMtgTime('2:00 PM CST');
    setMtgTitle('Monthly Club Meeting');
    setMtgSpeakerName('');
    setMtgSpeakerTopic('');
    setMtgLocationName(CLUB_INFO.meetingVenueName);
    setMtgLocationAddress(CLUB_INFO.meetingVenueAddress);
    setMtgNotes('');
    setMtgCancelled(false);
  }

  async function handleSaveMeeting(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSavingMeeting(true);
    setFeedback(null);

    const payload = {
      meeting_date: mtgDate,
      start_time: mtgTime.trim(),
      title: mtgTitle.trim(),
      speaker_name: mtgSpeakerName.trim() || null,
      speaker_topic: mtgSpeakerTopic.trim() || null,
      location_name: mtgLocationName.trim(),
      location_address: mtgLocationAddress.trim(),
      notes: mtgNotes.trim() || null,
      is_cancelled: mtgCancelled,
      is_published: true,
    };

    const { error } = editingMeetingId
      ? await supabase.from('meetings').update(payload).eq('id', editingMeetingId)
      : await supabase.from('meetings').insert(payload);

    setSavingMeeting(false);
    if (error) {
      notify('error', `Could not save meeting: ${error.message}`);
      return;
    }
    notify('success', editingMeetingId ? 'Meeting updated.' : 'New meeting added to the schedule.');
    resetMeetingForm();
    await refreshAllData();
  }

  function requestDeleteMeeting(m: Meeting) {
    setPendingDelete({
      title: 'Delete Scheduled Meeting?',
      message: `Remove "${m.title}" on ${formatLongDate(m.meeting_date)} from the public meeting calendar?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('meetings').delete().eq('id', m.id);
        if (error) {
          notify('error', `Could not delete meeting: ${error.message}`);
          return;
        }
        notify('success', 'Meeting removed.');
        await refreshAllData();
      },
    });
  }

  // --- COIN SHOW / EVENT CRUD ---
  function startEditEvent(ev: ClubEvent) {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDateLabel(ev.date_label);
    setEvHours(ev.hours_summary ?? '');
    setEvVenueName(ev.venue_name);
    setEvVenueAddress(ev.venue_address ?? '');
    setEvAdmission(ev.admission_info ?? '');
    setEvDealerInfo(ev.dealer_info ?? '');
    setEvDescription(ev.description ?? '');
    setEvPosterUrl(ev.poster_url ?? '');
    setEvPosterImageUrl(ev.poster_image_url ?? '');
    setEvFeatured(ev.is_featured);
  }

  function resetEventForm() {
    setEditingEventId(null);
    setEvTitle('');
    setEvDateLabel('');
    setEvHours('');
    setEvVenueName(CLUB_INFO.showVenueName);
    setEvVenueAddress(CLUB_INFO.showVenueAddress);
    setEvAdmission('');
    setEvDealerInfo('');
    setEvDescription('');
    setEvPosterUrl('');
    setEvPosterImageUrl('');
    setEvFeatured(true);
  }

  async function handleUploadEventAsset(file: File, kind: 'poster' | 'image') {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    if (kind === 'poster') {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        notify('error', 'Show poster download must be a PDF file.');
        return;
      }
    } else if (!file.type.startsWith('image/')) {
      notify('error', 'Poster preview must be an image file (PNG, JPG, or WebP).');
      return;
    }

    setUploadingEvAsset(kind);
    const ext = file.name.split('.').pop()?.toLowerCase() || (kind === 'poster' ? 'pdf' : 'png');
    const storagePath = `posters/${Date.now()}-${sanitizeFileSlug(evTitle || file.name)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('public-assets')
      .upload(storagePath, file, { contentType: file.type || undefined, upsert: false });

    setUploadingEvAsset(null);
    if (uploadError) {
      notify('error', `Upload failed: ${uploadError.message}`);
      return;
    }

    const { data } = supabase.storage.from('public-assets').getPublicUrl(storagePath);
    if (kind === 'poster') {
      setEvPosterUrl(data.publicUrl);
      notify(
        'success',
        'Show Poster PDF uploaded. Click "Save Coin Show Changes" to publish it on the site.'
      );
    } else {
      setEvPosterImageUrl(data.publicUrl);
      notify(
        'success',
        'Poster preview image uploaded. Click "Save Coin Show Changes" to publish it on the site.'
      );
    }
  }

  async function handleSaveEvent(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSavingEvent(true);
    setFeedback(null);

    const safePosterUrl =
      evPosterUrl.trim() && isSafeResourceUrl(evPosterUrl.trim()) ? evPosterUrl.trim() : null;
    const safePosterImageUrl =
      evPosterImageUrl.trim() && isSafeResourceUrl(evPosterImageUrl.trim())
        ? evPosterImageUrl.trim()
        : null;

    const payload = {
      title: evTitle.trim(),
      event_type: 'coin_show' as const,
      date_label: evDateLabel.trim(),
      hours_summary: evHours.trim() || null,
      venue_name: evVenueName.trim(),
      venue_address: evVenueAddress.trim() || null,
      admission_info: evAdmission.trim() || null,
      dealer_info: evDealerInfo.trim() || null,
      description: evDescription.trim() || null,
      poster_url: safePosterUrl,
      poster_image_url: safePosterImageUrl,
      is_featured: evFeatured,
      is_published: true,
    };

    const { error } = editingEventId
      ? await supabase.from('events').update(payload).eq('id', editingEventId)
      : await supabase.from('events').insert(payload);

    setSavingEvent(false);
    if (error) {
      notify('error', `Could not save event: ${error.message}`);
      return;
    }
    notify('success', editingEventId ? 'Coin Show / Event updated.' : 'Event added.');
    resetEventForm();
    await refreshAllData();
  }

  // --- ANNOUNCEMENTS CRUD ---
  function startEditAnnouncement(a: Announcement) {
    setEditingAnnId(a.id);
    setAnnTitle(a.title);
    setAnnBody(a.body);
    setAnnAudience(a.audience);
    setAnnPinned(a.is_pinned);
  }

  function resetAnnouncementForm() {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnBody('');
    setAnnAudience('public');
    setAnnPinned(false);
  }

  async function handleSaveAnnouncement(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSavingAnn(true);
    setFeedback(null);

    const payload = {
      title: annTitle.trim(),
      body: annBody.trim(),
      audience: annAudience,
      is_pinned: annPinned,
      is_published: true,
    };

    const { error } = editingAnnId
      ? await supabase.from('announcements').update(payload).eq('id', editingAnnId)
      : await supabase.from('announcements').insert(payload);

    setSavingAnn(false);
    if (error) {
      notify('error', `Could not save announcement: ${error.message}`);
      return;
    }
    notify('success', editingAnnId ? 'Announcement updated.' : 'Announcement published.');
    resetAnnouncementForm();
    await refreshAllData();
  }

  function requestDeleteAnnouncement(a: Announcement) {
    setPendingDelete({
      title: 'Delete Announcement?',
      message: `Delete "${a.title}" (${a.audience === 'public' ? 'Public' : 'Members Only'})?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('announcements').delete().eq('id', a.id);
        if (error) {
          notify('error', `Could not delete announcement: ${error.message}`);
          return;
        }
        notify('success', 'Announcement deleted.');
        await refreshAllData();
      },
    });
  }

  // --- MEMBER DOCUMENTS UPLOAD & DELETE ---
  async function handleSaveDocument(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSavingDoc(true);
    setFeedback(null);

    let storagePath: string | null = null;
    let fileName: string | null = null;
    let fileSize: number | null = null;

    if (docFile) {
      const ext = docFile.name.split('.').pop()?.toLowerCase() || 'pdf';
      storagePath = `${docCategory}/${Date.now()}-${sanitizeFileSlug(docTitle)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('member-docs')
        .upload(storagePath, docFile, { upsert: false });

      if (uploadErr) {
        notify('error', `File upload failed: ${uploadErr.message}`);
        setSavingDoc(false);
        return;
      }
      fileName = docFile.name;
      fileSize = docFile.size;
    }

    const { error: insertErr } = await supabase.from('member_documents').insert({
      title: docTitle.trim(),
      category: docCategory,
      document_date: docDate || null,
      summary: docSummary.trim() || null,
      body: docBody.trim() || null,
      storage_path: storagePath,
      file_name: fileName,
      file_size_bytes: fileSize,
      uploaded_by: userId,
    });

    if (insertErr) {
      if (storagePath) await supabase.storage.from('member-docs').remove([storagePath]);
      notify('error', `Could not save document: ${insertErr.message}`);
      setSavingDoc(false);
      return;
    }

    setDocTitle('');
    setDocDate('');
    setDocSummary('');
    setDocBody('');
    setDocFile(null);
    const fileInput = document.getElementById('member-doc-file') as HTMLInputElement | null;
    if (fileInput) fileInput.value = '';
    setSavingDoc(false);
    notify('success', 'Member document saved to the Members Area.');
    await refreshAllData();
  }

  function requestDeleteDocument(doc: MemberDocument) {
    setPendingDelete({
      title: 'Delete Member Document?',
      message: `Permanently delete "${doc.title}" from the Members Area?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('member_documents').delete().eq('id', doc.id);
        if (error) {
          notify('error', `Could not delete document: ${error.message}`);
          return;
        }
        if (doc.storage_path) {
          await supabase.storage.from('member-docs').remove([doc.storage_path]);
        }
        notify('success', 'Member document deleted.');
        await refreshAllData();
      },
    });
  }

  // --- EXECUTIVE BOARD SAVE ---
  async function handleSaveBoard(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setSavingBoard(true);
    setFeedback(null);

    const cleaned = boardMembers
      .map((m) => ({
        role: m.role.trim(),
        name: m.name.trim() || '[TBD]',
        email: m.email.trim(),
      }))
      .filter((m) => m.role.length > 0);

    const { error } = await supabase
      .from('site_settings')
      .upsert({ key: 'board_members', value: cleaned }, { onConflict: 'key' });

    setSavingBoard(false);
    if (error) {
      notify('error', `Could not update Executive Board: ${error.message}`);
      return;
    }
    setBoardMembers(cleaned);
    notify('success', 'Executive Board roster updated on the public About & Contact page.');
  }

  // --- COLLECTOR RESOURCES CRUD ---
  const filteredResources = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    return resources.filter((item) => {
      if (resCategoryFilter !== 'All' && item.category !== resCategoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.region && item.region.toLowerCase().includes(q))
      );
    });
  }, [resources, resSearch, resCategoryFilter]);

  function startEditResource(item: ResourceItem) {
    setEditingResourceId(item.id);
    setResName(item.name);
    setResUrl(item.url);
    setResCategory(item.category);
    setResRegion(item.region ?? '');
    setResDescription(item.description);
    setResSortOrder(String(item.sort_order ?? 0));
    setResPublished(item.is_published);
    const formHeading = document.getElementById('resource-form-heading');
    formHeading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetResourceForm() {
    setEditingResourceId(null);
    setResName('');
    setResUrl('');
    setResCategory('Education & Reference');
    setResRegion('');
    setResDescription('');
    setResSortOrder('0');
    setResPublished(true);
  }

  async function handleSaveResource(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let normalizedUrl = resUrl.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUrl)) {
      normalizedUrl = `mailto:${normalizedUrl}`;
    } else if (!isSafeResourceUrl(normalizedUrl)) {
      notify('error', 'URL must start with https://, http://, or mailto: (or be an email address).');
      return;
    }

    setSavingResource(true);
    setFeedback(null);

    const parsedOrder = Number.parseInt(resSortOrder, 10);
    const payload = {
      name: resName.trim(),
      url: normalizedUrl,
      category: resCategory,
      region: resRegion.trim() || null,
      description: resDescription.trim(),
      sort_order: Number.isNaN(parsedOrder) ? 0 : parsedOrder,
      is_published: resPublished,
    };

    const { error } = editingResourceId
      ? await supabase.from('resources').update(payload).eq('id', editingResourceId)
      : await supabase.from('resources').insert(payload);

    setSavingResource(false);
    if (error) {
      notify('error', `Could not save resource: ${error.message}`);
      return;
    }
    notify(
      'success',
      editingResourceId
        ? `Updated resource "${payload.name}" on the public Resources page.`
        : `Added "${payload.name}" to the public Resources page.`
    );
    resetResourceForm();
    await refreshAllData();
  }

  function requestDeleteResource(item: ResourceItem) {
    setPendingDelete({
      title: 'Delete Collector Resource?',
      message: `Remove "${item.name}" (${item.category}) from the public Collector Resources directory?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('resources').delete().eq('id', item.id);
        if (error) {
          notify('error', `Could not delete resource: ${error.message}`);
          return;
        }
        if (editingResourceId === item.id) {
          resetResourceForm();
        }
        notify('success', `Deleted resource "${item.name}".`);
        await refreshAllData();
      },
    });
  }

  // --- INQUIRIES, MEMBERS & BULLETIN COUNTS / DELETE ---
  const newInquiriesCount = useMemo(
    () => inquiries.filter((item) => item.status === 'new').length,
    [inquiries]
  );

  const pendingMembersCount = useMemo(
    () => members.filter((m) => m.status === 'pending').length,
    [members]
  );

  const pendingApplicationsCount = useMemo(
    () => applications.filter((a) => a.status === 'submitted').length,
    [applications]
  );

  const pendingBulletinCount = useMemo(
    () => bulletinPosts.filter((p) => p.status === 'pending').length,
    [bulletinPosts]
  );

  const pendingLibraryRequestsCount = useMemo(
    () =>
      libraryRequests.filter((r) => r.status === 'requested').length +
      librarySuggestions.filter((s) => s.status === 'suggested').length,
    [libraryRequests, librarySuggestions]
  );

  function requestDeleteInquiry(item: Inquiry) {
    setPendingDelete({
      title: 'Delete Inquiry?',
      message: `Permanently delete the inquiry from ${item.sender_name} (${item.sender_email})?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('inquiries').delete().eq('id', item.id);
        if (error) {
          notify('error', `Could not delete inquiry: ${error.message}`);
          return;
        }
        notify('success', `Deleted inquiry from ${item.sender_name}.`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteMember(member: ManagedMember) {
    setPendingDelete({
      title: 'Delete Member Account?',
      message: `Permanently delete ${member.display_name} (@${member.username}) and any bulletin board posts they submitted? This cannot be undone.`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await invokeEdgeFunction(supabase, 'manage-members', {
          action: 'delete',
          userId: member.user_id,
        });
        if (error) {
          notify('error', `Could not delete member account: ${error}`);
          return;
        }
        notify('success', `Deleted member account @${member.username}.`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteBulletinPost(post: BulletinPost) {
    setPendingDelete({
      title: 'Delete Bulletin Post?',
      message: `Permanently delete "${post.title}" by @${post.author_username} and any attached coin photos?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('bulletin_posts').delete().eq('id', post.id);
        if (error) {
          notify('error', `Could not delete bulletin post: ${error.message}`);
          return;
        }
        if (post.photo_paths && post.photo_paths.length > 0) {
          await supabase.storage.from('bulletin-photos').remove(post.photo_paths);
        }
        notify('success', `Deleted bulletin post "${post.title}".`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteLibraryBook(book: LibraryBook) {
    setPendingDelete({
      title: 'Delete Library Book?',
      message: `Remove "${book.title}" and any associated borrow requests from the Club Reference Library?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('library_books').delete().eq('id', book.id);
        if (error) {
          notify('error', `Could not delete library book: ${error.message}`);
          return;
        }
        notify('success', `Deleted library book "${book.title}".`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteLibrarySuggestion(sug: LibraryBookSuggestion) {
    setPendingDelete({
      title: 'Delete Book Suggestion?',
      message: `Remove "${sug.title}" suggested by @${sug.suggester_username}?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase
          .from('library_book_suggestions')
          .delete()
          .eq('id', sug.id);
        if (error) {
          notify('error', `Could not delete book suggestion: ${error.message}`);
          return;
        }
        notify('success', `Deleted book suggestion "${sug.title}".`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteShowDealer(dealer: ShowDealer) {
    setPendingDelete({
      title: 'Remove Participating Dealer?',
      message: `Remove "${dealer.dealer_name}" from the Annual Coin Show participating dealers directory?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('show_dealers').delete().eq('id', dealer.id);
        if (error) {
          notify('error', `Could not remove dealer: ${error.message}`);
          return;
        }
        notify('success', `Removed dealer "${dealer.dealer_name}".`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteGalleryPhoto(photo: GalleryPhoto) {
    setPendingDelete({
      title: 'Delete Gallery Photo?',
      message: `Permanently delete "${photo.title}" from the public Club Photo Gallery?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase.from('gallery_photos').delete().eq('id', photo.id);
        if (error) {
          notify('error', `Could not delete gallery photo: ${error.message}`);
          return;
        }
        if (photo.storage_path) {
          await supabase.storage.from('public-assets').remove([photo.storage_path]);
        }
        notify('success', `Deleted gallery photo "${photo.title}".`);
        await refreshAllData();
      },
    });
  }

  function requestDeleteApplication(app: MembershipApplication) {
    setPendingDelete({
      title: 'Delete Membership Application?',
      message: `Permanently delete the ${app.application_type} submission from ${app.full_name} (${app.membership_tier})?`,
      onConfirm: async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const { error } = await supabase
          .from('membership_applications')
          .delete()
          .eq('id', app.id);
        if (error) {
          notify('error', `Could not delete application: ${error.message}`);
          return;
        }
        await logAdminAction(
          supabase,
          'delete_membership_application',
          'application',
          `${app.full_name} (${app.membership_tier})`
        );
        notify('success', `Deleted application from ${app.full_name}.`);
        await refreshAllData();
      },
    });
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!isOfficerRole(role)) return;
    const tabs: AdminTab[] = [...OFFICER_ALLOWED_TABS[role]];
    const idx = tabs.indexOf(activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(tabs[(idx + 1) % tabs.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(tabs[(idx - 1 + tabs.length) % tabs.length]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(tabs[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveTab(tabs[tabs.length - 1]);
    }
  }

  if (checkingAuth) {
    return (
      <div className="archival-card p-10 text-center space-y-3">
        <p className="font-serif text-xl font-semibold text-navy-900">
          Verifying administrator session…
        </p>
        <progress aria-label="Checking administrator authentication" className="w-48 mx-auto block" />
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="archival-card p-8 border-l-4 border-l-crimson-700 space-y-3">
        <h2 className="font-serif text-2xl font-bold text-navy-900">Backend Setup Required</h2>
        <p className="text-ink-700">
          Configure <code>PUBLIC_SUPABASE_URL</code> and{' '}
          <code>PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to enable the Admin Portal.
        </p>
      </div>
    );
  }

  // Signed in as non-officer (e.g., regular member account)
  if (userId && !isOfficerRole(role)) {
    return (
      <div className="archival-card p-8 max-w-2xl mx-auto space-y-4 border-t-4 border-t-crimson-700">
        <h2 className="font-serif text-2xl font-bold text-navy-900">
          Executive Officer Account Required
        </h2>
        <p className="text-ink-700">
          You are currently signed in as <strong>{userEmail}</strong> (role:{' '}
          <code>{role ?? 'unassigned'}</code>), which does not have Executive portal access.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-[44px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 cursor-pointer"
          >
            Sign Out &amp; Sign In as Officer
          </button>
          <a
            href={withBase('/members')}
            className="inline-flex items-center min-h-[44px] px-4 py-2.5 rounded-md border border-parchment-300 bg-white text-navy-900 font-semibold text-sm no-underline hover:bg-parchment-100"
          >
            Go to Members Area
          </a>
        </div>
      </div>
    );
  }

  // Admin Login Form
  if (!isOfficerRole(role)) {
    return (
      <section
        aria-labelledby="admin-login-heading"
        className="archival-card p-6 sm:p-8 max-w-xl mx-auto border-t-4 border-t-navy-900"
      >
        <div className="flex items-center gap-2 text-bronze-800 mb-2">
          <Shield className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-[0.14em]">
            Executive Access Only
          </span>
        </div>
        <h2 id="admin-login-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
          Admin Portal Sign In
        </h2>
        <p className="mt-2 text-sm text-ink-700">
          Sign in with your designated Manitoba Coin Club administrator account to upload
          newsletters, update meetings or coin show dates, and manage member access.
        </p>

        {loginError && (
          <div role="alert" className="mt-4 p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-sm text-crimson-700 font-medium">
            {loginError}
          </div>
        )}

        <form onSubmit={handleAdminLogin} className="mt-6 space-y-5" aria-labelledby="admin-login-heading">
          <div className="space-y-1.5">
            <label htmlFor={loginEmailId} className="block text-sm font-bold text-navy-900">
              Admin Email or Username <span aria-hidden="true">*</span>
            </label>
            <input
              id={loginEmailId}
              name="username"
              type="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor={loginPasswordId} className="block text-sm font-bold text-navy-900">
                Admin Password <span aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                aria-pressed={showLoginPassword}
                onClick={() => setShowLoginPassword((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:text-bronze-800 px-2 py-1 rounded cursor-pointer"
              >
                {showLoginPassword ? (
                  <>
                    <EyeOff className="w-4 h-4" aria-hidden="true" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" aria-hidden="true" /> Show
                  </>
                )}
              </button>
            </div>
            <input
              id={loginPasswordId}
              name="password"
              type={showLoginPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full"
            />
          </div>

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-base hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {loggingIn ? 'Signing in…' : 'Sign In to Admin Portal'}
          </button>
        </form>
      </section>
    );
  }

  // Authenticated Admin Dashboard
  return (
    <div className="space-y-8">
      {/* Header Bar */}
      <div className="archival-card px-5 py-4 flex flex-wrap items-center justify-between gap-4 bg-navy-50/80">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-bronze-700 shrink-0" aria-hidden="true" />
          <div className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-navy-900">Executive Portal</p>
              <span className="text-[11px] font-bold uppercase tracking-wider bg-navy-900 text-gold-300 px-2 py-0.5 rounded-full">
                {OFFICER_ROLE_LABELS[role]}
              </span>
            </div>
            <p className="text-xs text-ink-600">Signed in as {userEmail}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={withBase('/members')}
            className="inline-flex items-center min-h-[40px] px-4 py-1.5 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 no-underline hover:bg-parchment-100"
          >
            Preview Members Area
          </a>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Summary Counts */}
      <dl className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">Newsletter PDFs</dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {newsletters.length}
          </dd>
        </div>
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Members ({pendingMembersCount} pending)
          </dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {members.length}
          </dd>
        </div>
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Bulletin ({pendingBulletinCount} pending)
          </dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {bulletinPosts.length}
          </dd>
        </div>
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">Scheduled Meetings</dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {meetings.length}
          </dd>
        </div>
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">Collector Resources</dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {resources.length}
          </dd>
        </div>
        <div className="archival-card p-4">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Inbox ({newInquiriesCount} new)
          </dt>
          <dd className="font-serif text-3xl font-bold text-navy-900 tabular-nums mt-1">
            {inquiries.length}
          </dd>
        </div>
      </dl>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
          className={`p-4 rounded-md text-sm font-medium border ${
            feedback.kind === 'error'
              ? 'bg-crimson-100 border-crimson-700/40 text-crimson-700'
              : 'bg-mint-100 border-mint-700/30 text-mint-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Dashboard Tabs */}
      <div
        role="tablist"
        aria-label="Admin management sections"
        onKeyDown={handleTabKeyDown}
        className="flex flex-wrap gap-2 border-b border-parchment-200 pb-3"
      >
        {(
          [
            { id: 'newsletters', label: 'Newsletters (PDF)', Icon: BookOpen, badge: 0 },
            {
              id: 'bulletin',
              label: 'Bulletin Board',
              Icon: MessageSquare,
              badge: pendingBulletinCount,
            },
            { id: 'members', label: 'Members', Icon: UserCheck, badge: pendingMembersCount },
            {
              id: 'applications',
              label: 'Applications',
              Icon: ClipboardCheck,
              badge: pendingApplicationsCount,
            },
            {
              id: 'library',
              label: 'Club Library',
              Icon: BookMarked,
              badge: pendingLibraryRequestsCount,
            },
            { id: 'meetings', label: 'Meetings & Coin Show', Icon: Calendar, badge: 0 },
            { id: 'gallery', label: 'Photo Gallery', Icon: Camera, badge: 0 },
            { id: 'notices', label: 'Notices & Member Docs', Icon: Megaphone, badge: 0 },
            { id: 'inbox', label: 'Inbox', Icon: Inbox, badge: newInquiriesCount },
            { id: 'emails', label: 'Email Alerts', Icon: BellRing, badge: 0 },
            { id: 'resources', label: 'Resources', Icon: Link2, badge: 0 },
            { id: 'content', label: 'Site Content & Media', Icon: SlidersHorizontal, badge: 0 },
            { id: 'board', label: 'Executive Board', Icon: Users, badge: 0 },
            { id: 'audit', label: 'Audit Log', Icon: History, badge: 0 },
          ] as const
        )
          .filter(({ id }) => OFFICER_ALLOWED_TABS[role].includes(id))
          .map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`admin-tab-${id}`}
            aria-selected={activeTab === id}
            aria-controls={`admin-panel-${id}`}
            tabIndex={activeTab === id ? 0 : -1}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
              activeTab === id
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
            {badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                  activeTab === id
                    ? 'bg-gold-300 text-navy-950'
                    : 'bg-gold-100 text-bronze-800 border border-gold-400/50'
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-ink-600">Refreshing club records…</p>}

      {/* PANEL 1: NEWSLETTERS */}
      <section
        id="admin-panel-newsletters"
        role="tabpanel"
        aria-labelledby="admin-tab-newsletters"
        hidden={activeTab !== 'newsletters'}
        className="grid gap-8 lg:grid-cols-12 items-start"
      >
        <form
          onSubmit={handleUploadNewsletter}
          aria-labelledby="upload-nl-heading"
          className="lg:col-span-5 archival-card p-6 space-y-4"
        >
          <h2 id="upload-nl-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
            <Upload className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            Upload Monthly Newsletter (PDF)
          </h2>

          <div>
            <label htmlFor="nl-title" className="block text-sm font-bold text-navy-900 mb-1">
              Newsletter Title <span aria-hidden="true">*</span>
            </label>
            <input
              id="nl-title"
              type="text"
              required
              value={nlTitle}
              onChange={(e) => setNlTitle(e.target.value)}
              placeholder="e.g., Bison Tales — January 2027"
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nl-month" className="block text-sm font-bold text-navy-900 mb-1">
                Month <span aria-hidden="true">*</span>
              </label>
              <select
                id="nl-month"
                value={nlMonth}
                onChange={(e) => setNlMonth(e.target.value)}
                className="w-full"
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={String(i + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="nl-year" className="block text-sm font-bold text-navy-900 mb-1">
                Year <span aria-hidden="true">*</span>
              </label>
              <input
                id="nl-year"
                type="number"
                min={1954}
                max={2100}
                required
                value={nlYear}
                onChange={(e) => setNlYear(e.target.value)}
                className="w-full tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="nl-label" className="block text-sm font-bold text-navy-900 mb-1">
              Issue Label (optional)
            </label>
            <input
              id="nl-label"
              type="text"
              value={nlLabel}
              onChange={(e) => setNlLabel(e.target.value)}
              placeholder="e.g., Issue 1"
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="nl-summary" className="block text-sm font-bold text-navy-900 mb-1">
              Highlights / Summary (optional)
            </label>
            <textarea
              id="nl-summary"
              rows={3}
              value={nlSummary}
              onChange={(e) => setNlSummary(e.target.value)}
              placeholder="Featured articles, speaker recap, or auction notes…"
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="nl-pdf-input" className="block text-sm font-bold text-navy-900 mb-1">
              PDF File (max 25 MB) <span aria-hidden="true">*</span>
            </label>
            <input
              id="nl-pdf-input"
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => setNlFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-900 file:font-semibold hover:file:bg-parchment-200 cursor-pointer"
            />
          </div>

          <button
            type="submit"
            disabled={uploadingNl}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {uploadingNl ? 'Uploading PDF…' : 'Upload & Publish Newsletter'}
          </button>

          {lastUploadedNlTitle && OFFICER_ALLOWED_TABS[role].includes('emails') && (
            <button
              type="button"
              onClick={() => {
                setBroadcastDraft({
                  templateType: 'bison_tales',
                  subject: `New Issue Available: ${lastUploadedNlTitle}`,
                  body: `Hello MCC Members,\n\n"${lastUploadedNlTitle}" is now live in the Manitoba Coin Club Members Area! Sign in anytime to read online or download the PDF.\n\nSee you at our next monthly meeting at the Winnipeg Royal Canadian Mint.`,
                });
                setLastUploadedNlTitle(null);
                setActiveTab('emails');
              }}
              className="w-full min-h-[42px] px-4 py-2 rounded-md border border-gold-400 bg-gold-100/70 text-navy-900 font-bold text-xs hover:bg-gold-100 cursor-pointer"
            >
              Notify Opted-In Members About “{lastUploadedNlTitle}” &rarr;
            </button>
          )}
        </form>

        <div className="lg:col-span-7 archival-card p-6 space-y-4">
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Published Newsletters ({newsletters.length})
          </h2>
          {newsletters.length === 0 ? (
            <p className="text-sm text-ink-600">No newsletters uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
              {newsletters.map((nl) => (
                <li key={nl.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-bronze-800 tabular-nums">
                      {formatMonthYear(nl.issue_year, nl.issue_month)}
                      {nl.issue_label ? ` · ${nl.issue_label}` : ''}
                    </p>
                    <p className="font-serif font-bold text-navy-900 text-lg">{nl.title}</p>
                    {nl.summary && <p className="text-xs text-ink-600 mt-0.5">{nl.summary}</p>}
                    <p className="text-xs text-ink-500 mt-1">
                      {nl.file_name} {nl.file_size_bytes ? `(${formatBytes(nl.file_size_bytes)})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestDeleteNewsletter(nl)}
                    aria-label={`Delete ${nl.title}`}
                    className="shrink-0 inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* PANEL 1b: BULLETIN BOARD MODERATION */}
      <section
        id="admin-panel-bulletin"
        role="tabpanel"
        aria-labelledby="admin-tab-bulletin"
        hidden={activeTab !== 'bulletin'}
      >
        <BulletinModerationTab
          currentAdminId={userId}
          posts={bulletinPosts}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDelete={requestDeleteBulletinPost}
        />
      </section>

      {/* PANEL 1c: MEMBER ACCOUNTS */}
      <section
        id="admin-panel-members"
        role="tabpanel"
        aria-labelledby="admin-tab-members"
        hidden={activeTab !== 'members'}
      >
        <MembersTab
          currentAdminId={userId}
          currentUserRole={role}
          currentWinnipegYear={currentWinnipegYear}
          members={members}
          enforcementRuns={enforcementRuns}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDelete={requestDeleteMember}
        />
      </section>

      {/* PANEL 1c-2: ONLINE MEMBERSHIP APPLICATIONS (#10) */}
      <section
        id="admin-panel-applications"
        role="tabpanel"
        aria-labelledby="admin-tab-applications"
        hidden={activeTab !== 'applications'}
      >
        <ApplicationsTab
          applications={applications}
          members={members}
          currentWinnipegYear={currentWinnipegYear}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDelete={requestDeleteApplication}
        />
      </section>

      {/* PANEL 1d: CLUB REFERENCE LIBRARY */}
      <section
        id="admin-panel-library"
        role="tabpanel"
        aria-labelledby="admin-tab-library"
        hidden={activeTab !== 'library'}
      >
        <LibraryTab
          books={libraryBooks}
          requests={libraryRequests}
          suggestions={librarySuggestions}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDeleteBook={requestDeleteLibraryBook}
          onRequestDeleteSuggestion={requestDeleteLibrarySuggestion}
        />
      </section>

      {/* PANEL 2: MEETINGS & COIN SHOW */}
      <section
        id="admin-panel-meetings"
        role="tabpanel"
        aria-labelledby="admin-tab-meetings"
        hidden={activeTab !== 'meetings'}
        className="space-y-10"
      >
        {/* Meetings CRUD */}
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleSaveMeeting}
            aria-labelledby="meeting-form-heading"
            className="lg:col-span-5 archival-card p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="meeting-form-heading" className="font-serif text-xl font-bold text-navy-900">
                {editingMeetingId ? 'Edit Meeting' : 'Add Monthly Meeting'}
              </h2>
              {editingMeetingId && (
                <button
                  type="button"
                  onClick={resetMeetingForm}
                  className="text-xs font-semibold text-bronze-800 underline cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mtg-date" className="block text-sm font-bold text-navy-900 mb-1">
                  Date <span aria-hidden="true">*</span>
                </label>
                <input
                  id="mtg-date"
                  type="date"
                  required
                  value={mtgDate}
                  onChange={(e) => setMtgDate(e.target.value)}
                  className="w-full"
                />
              </div>
              <div>
                <label htmlFor="mtg-time" className="block text-sm font-bold text-navy-900 mb-1">
                  Start Time <span aria-hidden="true">*</span>
                </label>
                <input
                  id="mtg-time"
                  type="text"
                  required
                  value={mtgTime}
                  onChange={(e) => setMtgTime(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <label htmlFor="mtg-title" className="block text-sm font-bold text-navy-900 mb-1">
                Meeting Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="mtg-title"
                type="text"
                required
                value={mtgTitle}
                onChange={(e) => setMtgTitle(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mtg-speaker" className="block text-sm font-bold text-navy-900 mb-1">
                  Speaker
                </label>
                <input
                  id="mtg-speaker"
                  type="text"
                  value={mtgSpeakerName}
                  onChange={(e) => setMtgSpeakerName(e.target.value)}
                  placeholder="[TBD]"
                  className="w-full"
                />
              </div>
              <div>
                <label htmlFor="mtg-topic" className="block text-sm font-bold text-navy-900 mb-1">
                  Program / Topic
                </label>
                <input
                  id="mtg-topic"
                  type="text"
                  value={mtgSpeakerTopic}
                  onChange={(e) => setMtgSpeakerTopic(e.target.value)}
                  placeholder="[TBD]"
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <label htmlFor="mtg-loc" className="block text-sm font-bold text-navy-900 mb-1">
                Venue Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="mtg-loc"
                type="text"
                required
                value={mtgLocationName}
                onChange={(e) => setMtgLocationName(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="mtg-addr" className="block text-sm font-bold text-navy-900 mb-1">
                Venue Address <span aria-hidden="true">*</span>
              </label>
              <input
                id="mtg-addr"
                type="text"
                required
                value={mtgLocationAddress}
                onChange={(e) => setMtgLocationAddress(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="mtg-notes" className="block text-sm font-bold text-navy-900 mb-1">
                Notes
              </label>
              <textarea
                id="mtg-notes"
                rows={2}
                value={mtgNotes}
                onChange={(e) => setMtgNotes(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id="mtg-cancelled"
                type="checkbox"
                checked={mtgCancelled}
                onChange={(e) => setMtgCancelled(e.target.checked)}
                className="w-5 h-5"
              />
              <label htmlFor="mtg-cancelled" className="text-sm font-semibold text-navy-900">
                Mark this meeting as cancelled
              </label>
            </div>

            <button
              type="submit"
              disabled={savingMeeting}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {savingMeeting ? 'Saving…' : editingMeetingId ? 'Save Meeting Changes' : 'Add Meeting'}
            </button>
          </form>

          <div className="lg:col-span-7 archival-card p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold text-navy-900">
              Scheduled Meetings ({meetings.length})
            </h2>
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0 max-h-[34rem] overflow-y-auto pr-1">
              {meetings.map((m) => (
                <li key={m.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-bronze-800 tabular-nums">
                      {formatLongDate(m.meeting_date)} · {m.start_time}
                    </p>
                    <p className="font-serif font-bold text-navy-900">
                      {m.title}{' '}
                      {m.is_cancelled && (
                        <span className="text-xs bg-crimson-100 text-crimson-700 px-2 py-0.5 rounded ml-1">
                          Cancelled
                        </span>
                      )}
                    </p>
                    {m.speaker_topic && (
                      <p className="text-xs text-ink-600 mt-0.5">
                        Program: {m.speaker_topic} ({m.speaker_name || '[TBD]'})
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditMeeting(m)}
                      aria-label={`Edit ${m.title} on ${formatLongDate(m.meeting_date)}`}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteMeeting(m)}
                      aria-label={`Delete ${m.title} on ${formatLongDate(m.meeting_date)}`}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Coin Show / Events Editor */}
        <div className="grid gap-8 lg:grid-cols-12 items-start pt-4 border-t border-parchment-200">
          <form
            onSubmit={handleSaveEvent}
            aria-labelledby="event-form-heading"
            className="lg:col-span-6 archival-card p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="event-form-heading" className="font-serif text-xl font-bold text-navy-900">
                {editingEventId ? 'Edit Coin Show / Event' : 'Add Coin Show / Special Event'}
              </h2>
              {editingEventId && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="text-xs font-semibold text-bronze-800 underline cursor-pointer"
                >
                  New event
                </button>
              )}
            </div>

            <div>
              <label htmlFor="ev-title" className="block text-sm font-bold text-navy-900 mb-1">
                Event Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="ev-title"
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="e.g., Annual Fall Coin, Stamp & Collectible Show"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="ev-datelabel" className="block text-sm font-bold text-navy-900 mb-1">
                Display Dates <span aria-hidden="true">*</span>
              </label>
              <input
                id="ev-datelabel"
                type="text"
                required
                value={evDateLabel}
                onChange={(e) => setEvDateLabel(e.target.value)}
                placeholder="e.g., [TBD — 2027 Dates Not Yet Set] or Sept 25–26, 2027"
                className="w-full"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-venue" className="block text-sm font-bold text-navy-900 mb-1">
                  Venue Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="ev-venue"
                  type="text"
                  required
                  value={evVenueName}
                  onChange={(e) => setEvVenueName(e.target.value)}
                  className="w-full"
                />
              </div>
              <div>
                <label htmlFor="ev-address" className="block text-sm font-bold text-navy-900 mb-1">
                  Venue Address
                </label>
                <input
                  id="ev-address"
                  type="text"
                  value={evVenueAddress}
                  onChange={(e) => setEvVenueAddress(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-hours" className="block text-sm font-bold text-navy-900 mb-1">
                  Show Hours
                </label>
                <input
                  id="ev-hours"
                  type="text"
                  value={evHours}
                  onChange={(e) => setEvHours(e.target.value)}
                  placeholder="Sat 10 AM – 5 PM, Sun 10 AM – 4 PM"
                  className="w-full"
                />
              </div>
              <div>
                <label htmlFor="ev-admission" className="block text-sm font-bold text-navy-900 mb-1">
                  Admission
                </label>
                <input
                  id="ev-admission"
                  type="text"
                  value={evAdmission}
                  onChange={(e) => setEvAdmission(e.target.value)}
                  placeholder="$5 CAD"
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ev-dealer" className="block text-sm font-bold text-navy-900 mb-1">
                Dealer Table Information
              </label>
              <textarea
                id="ev-dealer"
                rows={2}
                value={evDealerInfo}
                onChange={(e) => setEvDealerInfo(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="ev-desc" className="block text-sm font-bold text-navy-900 mb-1">
                Event Description
              </label>
              <textarea
                id="ev-desc"
                rows={2}
                value={evDescription}
                onChange={(e) => setEvDescription(e.target.value)}
                className="w-full"
              />
            </div>

            {/* Show Poster PDF & Preview Image Uploaders */}
            <div className="pt-3 border-t border-parchment-200 space-y-4">
              <div>
                <label htmlFor="ev-poster-pdf" className="block text-sm font-bold text-navy-900 mb-1">
                  Show Poster PDF (optional — shown on Home &amp; Meetings)
                </label>
                {evPosterUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 p-2.5 rounded bg-parchment-50 border border-parchment-200 text-xs">
                    <a
                      href={evPosterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-navy-900 underline"
                    >
                      <FileText className="w-3.5 h-3.5 text-bronze-700" aria-hidden="true" />
                      Current Show Poster PDF
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setEvPosterUrl('')}
                      className="text-crimson-700 font-semibold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
                <input
                  id="ev-poster-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={uploadingEvAsset !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadEventAsset(file, 'poster');
                    e.target.value = '';
                  }}
                  className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-900 file:font-semibold hover:file:bg-parchment-200 cursor-pointer"
                />
                {uploadingEvAsset === 'poster' && (
                  <p className="text-xs text-ink-600 mt-1">Uploading Show Poster PDF…</p>
                )}
              </div>

              <div>
                <label htmlFor="ev-poster-img" className="block text-sm font-bold text-navy-900 mb-1">
                  Poster / Flyer Preview Image (optional — PNG, JPG, WebP)
                </label>
                {evPosterImageUrl && (
                  <div className="mb-2 p-2.5 rounded bg-parchment-50 border border-parchment-200 space-y-2">
                    <img
                      src={evPosterImageUrl}
                      alt="Uploaded coin show poster preview"
                      className="max-h-40 rounded border border-parchment-200 object-contain bg-white"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 text-ink-600 font-medium">
                        <ImageIcon className="w-3.5 h-3.5 text-bronze-700" aria-hidden="true" />
                        Preview image attached
                      </span>
                      <button
                        type="button"
                        onClick={() => setEvPosterImageUrl('')}
                        className="text-crimson-700 font-semibold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}
                <input
                  id="ev-poster-img"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingEvAsset !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadEventAsset(file, 'image');
                    e.target.value = '';
                  }}
                  className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-900 file:font-semibold hover:file:bg-parchment-200 cursor-pointer"
                />
                {uploadingEvAsset === 'image' && (
                  <p className="text-xs text-ink-600 mt-1">Uploading poster preview image…</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id="ev-featured"
                type="checkbox"
                checked={evFeatured}
                onChange={(e) => setEvFeatured(e.target.checked)}
                className="w-5 h-5"
              />
              <label htmlFor="ev-featured" className="text-sm font-semibold text-navy-900">
                Feature on the Home page Coin Show banner
              </label>
            </div>

            <button
              type="submit"
              disabled={savingEvent}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {savingEvent ? 'Saving…' : editingEventId ? 'Save Coin Show Changes' : 'Add Event'}
            </button>
          </form>

          <div className="lg:col-span-6 archival-card p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold text-navy-900">
              Current Coin Shows &amp; Events ({events.length})
            </h2>
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
              {events.map((ev) => (
                <li key={ev.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-serif font-bold text-navy-900">{ev.title}</p>
                    <p className="text-xs font-semibold text-bronze-800 mt-0.5">{ev.date_label}</p>
                    <p className="text-xs text-ink-600 mt-0.5">{ev.venue_name}</p>
                    {(ev.poster_url || ev.poster_image_url) && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {ev.poster_url && (
                          <span className="text-[11px] font-bold uppercase tracking-wider bg-mint-100 text-mint-700 px-2 py-0.5 rounded">
                            Poster PDF
                          </span>
                        )}
                        {ev.poster_image_url && (
                          <span className="text-[11px] font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2 py-0.5 rounded">
                            Poster Image
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => startEditEvent(ev)}
                    className="shrink-0 inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Participating Coin Show Dealers Directory */}
        <div className="pt-4 border-t border-parchment-200">
          <DealersManager
            dealers={showDealers}
            onNotify={notify}
            onRefresh={refreshAllData}
            onRequestDeleteDealer={requestDeleteShowDealer}
          />
        </div>
      </section>

      {/* PANEL 2b: PHOTO GALLERY */}
      <section
        id="admin-panel-gallery"
        role="tabpanel"
        aria-labelledby="admin-tab-gallery"
        hidden={activeTab !== 'gallery'}
      >
        <GalleryTab
          photos={galleryPhotos}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDeletePhoto={requestDeleteGalleryPhoto}
        />
      </section>

      {/* PANEL 3: ANNOUNCEMENTS & MEMBER DOCS */}
      <section
        id="admin-panel-notices"
        role="tabpanel"
        aria-labelledby="admin-tab-notices"
        hidden={activeTab !== 'notices'}
        className="space-y-10"
      >
        {/* Announcements */}
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleSaveAnnouncement}
            aria-labelledby="ann-form-heading"
            className="lg:col-span-5 archival-card p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="ann-form-heading" className="font-serif text-xl font-bold text-navy-900">
                {editingAnnId ? 'Edit Announcement' : 'Post Announcement'}
              </h2>
              {editingAnnId && (
                <button
                  type="button"
                  onClick={resetAnnouncementForm}
                  className="text-xs font-semibold text-bronze-800 underline cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div>
              <label htmlFor="ann-title" className="block text-sm font-bold text-navy-900 mb-1">
                Headline <span aria-hidden="true">*</span>
              </label>
              <input
                id="ann-title"
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="ann-audience" className="block text-sm font-bold text-navy-900 mb-1">
                Audience
              </label>
              <select
                id="ann-audience"
                value={annAudience}
                onChange={(e) => setAnnAudience(e.target.value as 'public' | 'members')}
                className="w-full"
              >
                <option value="public">Public (Home page)</option>
                <option value="members">Members Only (/members portal)</option>
              </select>
            </div>

            <div>
              <label htmlFor="ann-body" className="block text-sm font-bold text-navy-900 mb-1">
                Message <span aria-hidden="true">*</span>
              </label>
              <textarea
                id="ann-body"
                rows={4}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <input
                id="ann-pinned"
                type="checkbox"
                checked={annPinned}
                onChange={(e) => setAnnPinned(e.target.checked)}
                className="w-5 h-5"
              />
              <label htmlFor="ann-pinned" className="text-sm font-semibold text-navy-900">
                Pin to top of announcements
              </label>
            </div>

            <button
              type="submit"
              disabled={savingAnn}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {savingAnn ? 'Saving…' : editingAnnId ? 'Save Changes' : 'Publish Announcement'}
            </button>
          </form>

          <div className="lg:col-span-7 archival-card p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold text-navy-900">
              All Announcements ({announcements.length})
            </h2>
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
              {announcements.map((a) => (
                <li key={a.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          a.audience === 'members'
                            ? 'bg-gold-100 text-bronze-800'
                            : 'bg-navy-100 text-navy-900'
                        }`}
                      >
                        {a.audience === 'members' ? 'Members Only' : 'Public'}
                      </span>
                      {a.is_pinned && (
                        <span className="text-xs font-semibold text-ink-600">Pinned</span>
                      )}
                    </div>
                    <p className="font-serif font-bold text-navy-900 mt-1">{a.title}</p>
                    <p className="text-xs text-ink-600 mt-0.5 line-clamp-2">{a.body}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditAnnouncement(a)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteAnnouncement(a)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Member-Only Documents (Minutes, Library, Auctions) */}
        <div className="grid gap-8 lg:grid-cols-12 items-start pt-4 border-t border-parchment-200">
          <form
            onSubmit={handleSaveDocument}
            aria-labelledby="doc-form-heading"
            className="lg:col-span-5 archival-card p-6 space-y-4"
          >
            <h2 id="doc-form-heading" className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-bronze-700" aria-hidden="true" />
              Add Member Document (Minutes / Library / Auction)
            </h2>

            <div>
              <label htmlFor="doc-title" className="block text-sm font-bold text-navy-900 mb-1">
                Document Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="doc-title"
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., January 2027 Meeting Minutes"
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="doc-category" className="block text-sm font-bold text-navy-900 mb-1">
                  Category
                </label>
                <select
                  id="doc-category"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as MemberDocument['category'])}
                  className="w-full"
                >
                  <option value="minutes">Meeting Minutes</option>
                  <option value="library">Club Library List</option>
                  <option value="auction">Auction List</option>
                  <option value="bylaws">Constitution &amp; Bylaws</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="doc-date" className="block text-sm font-bold text-navy-900 mb-1">
                  Date (optional)
                </label>
                <input
                  id="doc-date"
                  type="date"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <label htmlFor="doc-summary" className="block text-sm font-bold text-navy-900 mb-1">
                Short Summary
              </label>
              <input
                id="doc-summary"
                type="text"
                value={docSummary}
                onChange={(e) => setDocSummary(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="doc-body" className="block text-sm font-bold text-navy-900 mb-1">
                Notes / Text Content (optional)
              </label>
              <textarea
                id="doc-body"
                rows={3}
                value={docBody}
                onChange={(e) => setDocBody(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="member-doc-file" className="block text-sm font-bold text-navy-900 mb-1">
                Attachment File (PDF, CSV, Word, Excel — optional)
              </label>
              <input
                id="member-doc-file"
                type="file"
                accept=".pdf,.txt,.csv,.docx,.xlsx"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-navy-100 file:text-navy-900 file:font-semibold hover:file:bg-parchment-200 cursor-pointer"
              />
            </div>

            <button
              type="submit"
              disabled={savingDoc}
              className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              {savingDoc ? 'Saving…' : 'Add to Members Area'}
            </button>
          </form>

          <div className="lg:col-span-7 archival-card p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold text-navy-900">
              Member Documents ({documents.length})
            </h2>
            {documents.length === 0 ? (
              <p className="text-sm text-ink-600">No member documents added yet.</p>
            ) : (
              <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
                {documents.map((doc) => (
                  <li key={doc.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-bronze-800">
                        {doc.category}
                      </span>
                      <p className="font-serif font-bold text-navy-900">{doc.title}</p>
                      {doc.file_name && (
                        <p className="text-xs text-ink-500 mt-0.5">Attachment: {doc.file_name}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteDocument(doc)}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-crimson-700/35 text-crimson-700 text-xs font-semibold hover:bg-crimson-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* PANEL 3b: INBOX */}
      <section
        id="admin-panel-inbox"
        role="tabpanel"
        aria-labelledby="admin-tab-inbox"
        hidden={activeTab !== 'inbox'}
      >
        <InquiriesTab
          inquiries={inquiries}
          onNotify={notify}
          onRefresh={refreshAllData}
          onRequestDelete={requestDeleteInquiry}
        />
      </section>

      {/* PANEL 3c: EMAIL ALERTS & RENEWAL REMINDERS */}
      <section
        id="admin-panel-emails"
        role="tabpanel"
        aria-labelledby="admin-tab-emails"
        hidden={activeTab !== 'emails'}
      >
        <EmailAlertsTab
          currentUserRole={role}
          settings={emailSettings}
          providerConfigured={emailProviderConfigured}
          fromEmail={emailFromAddress}
          logs={emailLogs}
          members={members}
          currentWinnipegYear={currentWinnipegYear}
          initialBroadcastDraft={broadcastDraft}
          onClearBroadcastDraft={() => setBroadcastDraft(null)}
          onChange={setEmailSettings}
          onNotify={notify}
          onRefresh={refreshAllData}
        />
      </section>

      {/* PANEL 4: COLLECTOR RESOURCES */}
      <section
        id="admin-panel-resources"
        role="tabpanel"
        aria-labelledby="admin-tab-resources"
        hidden={activeTab !== 'resources'}
        className="grid gap-8 lg:grid-cols-12 items-start"
      >
        <form
          onSubmit={handleSaveResource}
          aria-labelledby="resource-form-heading"
          className="lg:col-span-5 archival-card p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="resource-form-heading"
              className="font-serif text-xl font-bold text-navy-900 flex items-center gap-2"
            >
              <Link2 className="w-5 h-5 text-bronze-700" aria-hidden="true" />
              {editingResourceId ? 'Edit Collector Resource' : 'Add Collector Resource'}
            </h2>
            {editingResourceId && (
              <button
                type="button"
                onClick={resetResourceForm}
                className="text-xs font-semibold text-bronze-800 underline cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div>
            <label htmlFor="res-name" className="block text-sm font-bold text-navy-900 mb-1">
              Resource Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="res-name"
              type="text"
              required
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              placeholder="e.g., Royal Canadian Numismatic Association (RCNA)"
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="res-url" className="block text-sm font-bold text-navy-900 mb-1">
              Website URL or Email <span aria-hidden="true">*</span>
            </label>
            <p id="res-url-hint" className="text-xs text-ink-600 mb-1">
              Enter a full link (<code>https://…</code>) or email address (<code>mailto:…</code>).
            </p>
            <input
              id="res-url"
              type="text"
              required
              aria-describedby="res-url-hint"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://example.ca/ or dealer@example.ca"
              className="w-full"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-category" className="block text-sm font-bold text-navy-900 mb-1">
                Category <span aria-hidden="true">*</span>
              </label>
              <select
                id="res-category"
                value={resCategory}
                onChange={(e) => setResCategory(e.target.value as ResourceCategoryName)}
                className="w-full"
              >
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="res-region" className="block text-sm font-bold text-navy-900 mb-1">
                Region (optional)
              </label>
              <input
                id="res-region"
                type="text"
                value={resRegion}
                onChange={(e) => setResRegion(e.target.value)}
                placeholder="e.g., Winnipeg, MB or Canada"
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="res-desc" className="block text-sm font-bold text-navy-900 mb-1">
              Description <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="res-desc"
              rows={3}
              required
              value={resDescription}
              onChange={(e) => setResDescription(e.target.value)}
              placeholder="Brief helpful description for collectors…"
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label htmlFor="res-order" className="block text-sm font-bold text-navy-900 mb-1">
                Sort Order
              </label>
              <input
                id="res-order"
                type="number"
                value={resSortOrder}
                onChange={(e) => setResSortOrder(e.target.value)}
                className="w-full tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2.5 pt-6">
              <input
                id="res-published"
                type="checkbox"
                checked={resPublished}
                onChange={(e) => setResPublished(e.target.checked)}
                className="w-5 h-5"
              />
              <label htmlFor="res-published" className="text-sm font-semibold text-navy-900">
                Visible on public site
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingResource}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {savingResource
              ? 'Saving…'
              : editingResourceId
                ? 'Save Resource Changes'
                : 'Add Collector Resource'}
          </button>
        </form>

        <div className="lg:col-span-7 archival-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-bold text-navy-900">
              Collector Resources ({resources.length})
            </h2>
            <a
              href={withBase('/resources')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4"
            >
              View public page
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7 relative">
              <label htmlFor="admin-res-search" className="visually-hidden">
                Search resources to edit
              </label>
              <Search
                className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-res-search"
                type="search"
                value={resSearch}
                onChange={(e) => setResSearch(e.target.value)}
                placeholder="Filter by name, region, or URL…"
                className="w-full pl-10"
              />
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="admin-res-cat-filter" className="visually-hidden">
                Filter by category
              </label>
              <select
                id="admin-res-cat-filter"
                value={resCategoryFilter}
                onChange={(e) =>
                  setResCategoryFilter(e.target.value as 'All' | ResourceCategoryName)
                }
                className="w-full"
              >
                <option value="All">All Categories</option>
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p role="status" aria-live="polite" className="text-xs text-ink-600">
            Showing <strong className="text-navy-900 tabular-nums">{filteredResources.length}</strong>{' '}
            of <span className="tabular-nums">{resources.length}</span> resources
          </p>

          {filteredResources.length === 0 ? (
            <p className="text-sm text-ink-600 py-4">No resources match that filter.</p>
          ) : (
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0 max-h-[36rem] overflow-y-auto pr-1">
              {filteredResources.map((item) => (
                <li key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2 py-0.5 rounded">
                        {item.category}
                      </span>
                      {item.region && (
                        <span className="text-xs font-semibold bg-parchment-100 text-ink-700 px-2 py-0.5 rounded">
                          {item.region}
                        </span>
                      )}
                      {!item.is_published && (
                        <span className="text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2 py-0.5 rounded">
                          Hidden
                        </span>
                      )}
                    </div>
                    <p className="font-serif font-bold text-navy-900 mt-1">{item.name}</p>
                    <p className="text-xs text-bronze-800 truncate">{item.url}</p>
                    <p className="text-xs text-ink-600 mt-0.5 line-clamp-2">{item.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditResource(item)}
                      aria-label={`Edit ${item.name}`}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteResource(item)}
                      aria-label={`Delete ${item.name}`}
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
      </section>

      {/* PANEL 4b: SITE CONTENT & MEDIA */}
      <section
        id="admin-panel-content"
        role="tabpanel"
        aria-labelledby="admin-tab-content"
        hidden={activeTab !== 'content'}
      >
        <SiteContentTab
          details={clubDetails}
          onChange={setClubDetails}
          onNotify={notify}
          onRefresh={refreshAllData}
        />
      </section>

      {/* PANEL 5: EXECUTIVE BOARD */}
      <section
        id="admin-panel-board"
        role="tabpanel"
        aria-labelledby="admin-tab-board"
        hidden={activeTab !== 'board'}
      >
        <form onSubmit={handleSaveBoard} className="archival-card p-6 sm:p-8 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-bold text-navy-900">
                Executive Board Roster
              </h2>
              <p className="text-sm text-ink-700 mt-1">
                Replace <code>[TBD]</code> entries below whenever officers are elected or updated.
                Changes publish live to the About &amp; Contact page.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBoardMembers((prev) => [...prev, { role: '', name: '[TBD]', email: '' }])
              }
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Role
            </button>
          </div>

          <div className="space-y-3">
            {boardMembers.map((member, idx) => (
              <div
                key={idx}
                className="grid gap-3 sm:grid-cols-12 items-end bg-parchment-50 p-4 rounded-md border border-parchment-200"
              >
                <div className="sm:col-span-4">
                  <label htmlFor={`board-role-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Position / Title
                  </label>
                  <input
                    id={`board-role-${idx}`}
                    type="text"
                    value={member.role}
                    onChange={(e) =>
                      setBoardMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, role: e.target.value } : row))
                      )
                    }
                    className="w-full"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor={`board-name-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Officer Name
                  </label>
                  <input
                    id={`board-name-${idx}`}
                    type="text"
                    value={member.name}
                    onChange={(e) =>
                      setBoardMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                      )
                    }
                    className="w-full"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor={`board-email-${idx}`} className="block text-xs font-bold text-navy-900 mb-1">
                    Email (optional)
                  </label>
                  <input
                    id={`board-email-${idx}`}
                    type="email"
                    value={member.email}
                    onChange={(e) =>
                      setBoardMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, email: e.target.value } : row))
                      )
                    }
                    className="w-full"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label={`Remove ${member.role || 'row'}`}
                    onClick={() => setBoardMembers((prev) => prev.filter((_, i) => i !== idx))}
                    className="min-w-[42px] min-h-[48px] inline-flex items-center justify-center rounded border border-crimson-700/35 text-crimson-700 hover:bg-crimson-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingBoard}
            className="min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {savingBoard ? 'Saving Roster…' : 'Save Executive Board Roster'}
          </button>
        </form>
      </section>

      {/* PANEL 6: EXECUTIVE ACTIVITY AUDIT LOG (#8 — Full Admin Only) */}
      <section
        id="admin-panel-audit"
        role="tabpanel"
        aria-labelledby="admin-tab-audit"
        hidden={activeTab !== 'audit'}
      >
        <AuditLogTab logs={auditLogs} />
      </section>

      {/* Native <dialog> Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title ?? ''}
        message={pendingDelete?.message ?? ''}
        confirmLabel="Yes, Delete"
        cancelLabel="Cancel"
        destructive={true}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const action = pendingDelete?.onConfirm;
          setPendingDelete(null);
          if (action) action();
        }}
      />
    </div>
  );
}
