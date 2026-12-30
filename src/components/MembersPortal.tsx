import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import MemberAccountSettingsModal from '@/components/MemberAccountSettingsModal';
import MemberBulletinBoard from '@/components/MemberBulletinBoard';
import MemberCardModal from '@/components/MemberCardModal';
import MemberLibraryTab from '@/components/MemberLibraryTab';
import { CLUB_INFO } from '@/data/clubData';
import { formatBytes, formatMonthYear, formatShortDate, MONTH_NAMES } from '@/lib/dates';
import { withBase } from '@/lib/paths';
import {
  getCurrentUserRole,
  getCurrentWinnipegYear,
  getSupabaseClient,
  invokeEdgeFunction,
  isOfficerRole,
  isSupabaseConfigured,
  OFFICER_ROLE_LABELS,
  type Announcement,
  type AppRole,
  type MemberDocument,
  type MemberProfile,
  type Newsletter,
} from '@/lib/supabase';

type PortalTab = 'newsletters' | 'bulletin' | 'library' | 'notices' | 'documents';
type AuthMode = 'login' | 'signup' | 'reset';
type DocFilter = 'all' | MemberDocument['category'];

const DOC_CATEGORY_LABELS: Record<MemberDocument['category'], string> = {
  minutes: 'Meeting Minutes',
  library: 'Club Library',
  auction: 'Auction Lists',
  bylaws: 'Constitution & Bylaws',
  other: 'Club Files',
};

export default function MembersPortal() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [isActiveMember, setIsActiveMember] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Login / Sign Up form state
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Sign-Up specific fields
  const [signupUsername, setSignupUsername] = useState('');
  const [signupDisplayName, setSignupDisplayName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [signupHoneypot, setSignupHoneypot] = useState('');
  const signupMountedAt = useRef<number>(Date.now());

  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  // Self-Service Password Reset (#1)
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Portal data state
  const [activeTab, setActiveTab] = useState<PortalTab>('newsletters');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [notices, setNotices] = useState<Announcement[]>([]);
  const [documents, setDocuments] = useState<MemberDocument[]>([]);

  // Newsletter archive filters
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  // Document filters + keyword search
  const [docFilter, setDocFilter] = useState<DocFilter>('all');
  const [docSearchQuery, setDocSearchQuery] = useState('');

  // PDF Preview native <dialog>
  const previewDialogRef = useRef<HTMLDialogElement>(null);
  const [previewFile, setPreviewFile] = useState<{
    title: string;
    url: string;
    fileName: string;
  } | null>(null);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const identifierFieldId = useId();
  const passwordFieldId = useId();
  const signupUsernameId = useId();
  const signupNameId = useId();
  const signupEmailId = useId();
  const signupPasswordId = useId();
  const signupConfirmId = useId();
  const searchFieldId = useId();
  const yearFieldId = useId();
  const monthFieldId = useId();
  const docSearchFieldId = useId();
  const previewTitleId = useId();

  async function syncSessionState() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const info = await getCurrentUserRole(supabase);
    setUserId(info.userId);
    setRole(info.role);
    setProfile(info.profile);
    setIsActiveMember(info.isActiveMember);
    setSignedInEmail(info.email);
  }

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    let cancelled = false;

    async function checkSession() {
      const info = await getCurrentUserRole(supabase!);
      if (cancelled) return;
      setUserId(info.userId);
      setRole(info.role);
      setProfile(info.profile);
      setIsActiveMember(info.isActiveMember);
      setSignedInEmail(info.email);
      setCheckingAuth(false);
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUserId(null);
        setRole(null);
        setProfile(null);
        setIsActiveMember(false);
        setSignedInEmail(null);
        setNewsletters([]);
        setNotices([]);
        setDocuments([]);
      } else {
        checkSession();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isActiveMember) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    setLoadingData(true);
    setDataError(null);

    Promise.all([
      supabase
        .from('newsletters')
        .select('*')
        .order('issue_year', { ascending: false })
        .order('issue_month', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('announcements')
        .select('*')
        .eq('audience', 'members')
        .eq('is_published', true)
        .order('is_pinned', { ascending: false })
        .order('published_at', { ascending: false }),
      supabase
        .from('member_documents')
        .select('*')
        .order('document_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
    ]).then(([newsRes, noticesRes, docsRes]) => {
      if (cancelled) return;
      if (newsRes.error || noticesRes.error || docsRes.error) {
        setDataError(
          newsRes.error?.message ||
            noticesRes.error?.message ||
            docsRes.error?.message ||
            'Unable to load member resources.'
        );
      } else {
        setNewsletters((newsRes.data as Newsletter[]) ?? []);
        setNotices((noticesRes.data as Announcement[]) ?? []);
        setDocuments((docsRes.data as MemberDocument[]) ?? []);
      }
      setLoadingData(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isActiveMember]);

  useEffect(() => {
    const dialog = previewDialogRef.current;
    if (!dialog) return;

    if (previewFile && !dialog.open) {
      dialog.showModal();
    } else if (!previewFile && dialog.open) {
      dialog.close();
    }
  }, [previewFile]);

  useEffect(() => {
    const dialog = previewDialogRef.current;
    if (!dialog) return;

    const onClose = () => {
      dialog.returnValue = '';
      setPreviewFile(null);
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  async function handleLogin(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setAuthNotice(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoginError('Backend connection is not configured yet.');
      return;
    }

    const identifier = identifierInput.trim();
    if (!identifier || !passwordInput) {
      setLoginError('Please enter both your username (or email) and password.');
      return;
    }

    setSubmitting(true);
    const { data, error } = await invokeEdgeFunction<{
      session?: { access_token: string; refresh_token: string };
    }>(supabase, 'member-auth', {
      action: 'login',
      identifier,
      password: passwordInput,
    });

    if (error || !data?.session) {
      setLoginError(error || 'Invalid username or password. Please try again.');
      setSubmitting(false);
      return;
    }

    const { error: sessionErr } = await supabase.auth.setSession(data.session);
    if (sessionErr) {
      setLoginError(`Could not establish session: ${sessionErr.message}`);
      setSubmitting(false);
      return;
    }

    await syncSessionState();
    setPasswordInput('');
    setSubmitting(false);
  }

  async function handleSignup(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setAuthNotice(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoginError('Backend connection is not configured yet.');
      return;
    }

    const normalizedUsername = signupUsername.trim().replace(/^@+/, '').toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(normalizedUsername)) {
      setLoginError(
        'Username must be 3–30 characters, start with a letter or number, and use only lowercase letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    if (signupDisplayName.trim().length < 2) {
      setLoginError('Please enter your full name or display name.');
      return;
    }

    if (signupPassword.length < 8) {
      setLoginError('Password must be at least 8 characters long.');
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      setLoginError('Passwords do not match. Please re-enter both password fields.');
      return;
    }

    setSubmitting(true);
    const { data, error } = await invokeEdgeFunction<{
      session?: { access_token: string; refresh_token: string } | null;
      username?: string;
    }>(supabase, 'member-auth', {
      action: 'signup',
      username: normalizedUsername,
      displayName: signupDisplayName.trim(),
      email: signupEmail.trim(),
      password: signupPassword,
      website: signupHoneypot,
      elapsedMs: Date.now() - signupMountedAt.current,
    });

    if (error) {
      setLoginError(error);
      setSubmitting(false);
      return;
    }

    if (data?.session) {
      await supabase.auth.setSession(data.session);
      await syncSessionState();
    } else {
      setAuthNotice(
        `Account "@${normalizedUsername}" created! Once an Executive Admin approves your account, sign in below.`
      );
      setAuthMode('login');
      setIdentifierInput(normalizedUsername);
    }

    setSignupPassword('');
    setSignupConfirmPassword('');
    setSubmitting(false);
  }

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserId(null);
    setRole(null);
    setProfile(null);
    setIsActiveMember(false);
    setSignedInEmail(null);
    setStatusMessage('You have been signed out of the Members Area.');
  }

  async function handleRefreshApprovalStatus() {
    setRefreshingStatus(true);
    await syncSessionState();
    setRefreshingStatus(false);
  }

  async function openPrivateFile(
    bucket: 'newsletters' | 'member-docs',
    storagePath: string,
    title: string,
    fileName: string,
    mode: 'open' | 'preview' | 'download'
  ) {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const key = `${bucket}:${storagePath}:${mode}`;
    setOpeningFileId(key);
    setDataError(null);

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(storagePath, 600, mode === 'download' ? { download: fileName } : undefined);

    setOpeningFileId(null);

    if (error || !data?.signedUrl) {
      setDataError(
        `Could not open "${title}". ${error?.message || 'Please try signing out and back in.'}`
      );
      return;
    }

    if (mode === 'open') {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      setStatusMessage(`Opened ${title} in a new tab.`);
    } else if (mode === 'download') {
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.download = fileName;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatusMessage(`Started download for ${title}.`);
    } else {
      setPreviewFile({ title, url: data.signedUrl, fileName });
    }
  }

  const latestNewsletter = newsletters[0] ?? null;

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(newsletters.map((n) => n.issue_year)));
    return years.sort((a, b) => b - a);
  }, [newsletters]);

  const filteredNewsletters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return newsletters.filter((n) => {
      if (yearFilter !== 'all' && String(n.issue_year) !== yearFilter) return false;
      if (monthFilter !== 'all' && String(n.issue_month) !== monthFilter) return false;
      if (!q) return true;
      const monthName = MONTH_NAMES[n.issue_month - 1]?.toLowerCase() ?? '';
      return (
        n.title.toLowerCase().includes(q) ||
        (n.summary && n.summary.toLowerCase().includes(q)) ||
        (n.issue_label && n.issue_label.toLowerCase().includes(q)) ||
        monthName.includes(q) ||
        String(n.issue_year).includes(q)
      );
    });
  }, [newsletters, searchQuery, yearFilter, monthFilter]);

  const filteredDocuments = useMemo(() => {
    const q = docSearchQuery.trim().toLowerCase();
    return documents.filter((d) => {
      if (docFilter !== 'all' && d.category !== docFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.summary && d.summary.toLowerCase().includes(q)) ||
        (d.body && d.body.toLowerCase().includes(q)) ||
        (d.file_name && d.file_name.toLowerCase().includes(q)) ||
        DOC_CATEGORY_LABELS[d.category].toLowerCase().includes(q)
      );
    });
  }, [documents, docFilter, docSearchQuery]);

  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const tabs: PortalTab[] = ['newsletters', 'bulletin', 'library', 'notices', 'documents'];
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
          Checking member session…
        </p>
        <progress aria-label="Checking authentication status" className="w-48 mx-auto block" />
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="archival-card p-8 border-l-4 border-l-crimson-700 space-y-3">
        <h2 className="font-serif text-2xl font-bold text-navy-900">Backend Setup Required</h2>
        <p className="text-ink-700">
          Supabase environment variables (<code>PUBLIC_SUPABASE_URL</code> and{' '}
          <code>PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>) are not configured in this build. See{' '}
          <code>SETUP.md</code> for setup instructions.
        </p>
      </div>
    );
  }

  // Signed in, awaiting Executive approval or suspended
  if (userId && !isActiveMember) {
    const isPending = profile?.status === 'pending';
    const autoSuspendedYear = !isPending ? (profile?.auto_suspended_for_year ?? null) : null;
    return (
      <section
        aria-labelledby="member-status-heading"
        className={`archival-card p-6 sm:p-8 max-w-2xl mx-auto border-t-4 space-y-5 ${
          isPending ? 'border-t-gold-400' : 'border-t-crimson-700'
        }`}
      >
        <div className="flex items-center gap-2.5 text-bronze-800">
          {isPending ? (
            <Clock className="w-5 h-5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-crimson-700" aria-hidden="true" />
          )}
          <span className="text-xs font-bold uppercase tracking-[0.14em]">
            {isPending
              ? 'Awaiting Executive Approval'
              : autoSuspendedYear
                ? 'Annual Dues Renewal Required'
                : 'Account Inactive'}
          </span>
        </div>

        <div>
          <h2 id="member-status-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            {isPending
              ? 'Your Member Account Is Pending Approval'
              : autoSuspendedYear
                ? `${autoSuspendedYear} Membership Dues Required to Reactivate`
                : 'Your Member Account Is Currently Inactive'}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-ink-700 leading-relaxed">
            {isPending ? (
              <>
                Thank you for registering, <strong>{profile?.display_name}</strong> (
                <code>@{profile?.username}</code>)! An Executive Board administrator will verify
                your club membership and activate your account shortly. Once approved, you’ll have
                full access to <em>{CLUB_INFO.newsletterName}</em> PDFs, meeting minutes, and the
                Community Bulletin Board.
              </>
            ) : autoSuspendedYear ? (
              <>
                Your account (<strong>@{profile?.username}</strong>) was automatically paused on
                January 1, {autoSuspendedYear} because {autoSuspendedYear} annual membership dues
                have not yet been recorded
                {profile?.dues_paid_through_year
                  ? ` (last recorded through ${profile.dues_paid_through_year})`
                  : ''}
                . Once you renew by e-Transfer to{' '}
                <a
                  href={`mailto:${CLUB_INFO.emails.treasurer}?subject=MCC%20${autoSuspendedYear}%20Dues%20Renewal%20(@${profile?.username ?? ''})`}
                  className="text-bronze-800 font-semibold underline underline-offset-4"
                >
                  {CLUB_INFO.emails.treasurer}
                </a>{' '}
                or in person at a monthly meeting, the Executive will record your payment and
                restore access immediately.
              </>
            ) : (
              <>
                Your account ({profile?.username ? `@${profile.username}` : signedInEmail}) is not
                currently active for the Members Area. Please reach out to the club Treasurer or
                President if you believe this is an error or need to renew your annual membership.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {(isPending || Boolean(autoSuspendedYear)) && (
            <button
              type="button"
              onClick={handleRefreshApprovalStatus}
              disabled={refreshingStatus}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshingStatus ? 'animate-spin' : ''}`} aria-hidden="true" />
              {refreshingStatus
                ? 'Checking…'
                : isPending
                  ? 'Check Approval Status'
                  : 'Check Reactivation Status'}
            </button>
          )}
          {autoSuspendedYear && (
            <a
              href={withBase('/membership')}
              className="inline-flex items-center min-h-[44px] px-4 py-2 rounded-md bg-gold-400 text-navy-950 text-sm font-bold no-underline hover:bg-gold-300"
            >
              View Dues &amp; Renewal Info
            </a>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
          <a
            href={withBase('/about#contact')}
            className="text-sm font-semibold text-bronze-800 underline underline-offset-4 hover:text-navy-900"
          >
            Contact the Executive Board
          </a>
        </div>
      </section>
    );
  }

  // Unauthenticated Gate (Individual Username Sign In + Member Sign Up)
  if (!isActiveMember) {
    return (
      <div className="grid gap-8 lg:grid-cols-12 items-start">
        <section
          aria-labelledby="member-login-heading"
          className="lg:col-span-7 archival-card p-6 sm:p-8 border-t-4 border-t-navy-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2 text-bronze-800">
              {authMode === 'login' ? (
                <Lock className="w-5 h-5" aria-hidden="true" />
              ) : authMode === 'reset' ? (
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              ) : (
                <UserPlus className="w-5 h-5" aria-hidden="true" />
              )}
              <span className="text-xs font-bold uppercase tracking-[0.14em]">
                Protected Club Portal
              </span>
            </div>

            <div
              role="group"
              aria-label="Member authentication mode"
              className="inline-flex rounded-md border border-parchment-300 bg-parchment-50 p-1"
            >
              <button
                type="button"
                aria-pressed={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login');
                  setLoginError(null);
                }}
                className={`min-h-[36px] px-3.5 py-1 rounded text-xs font-bold cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-navy-900 text-white'
                    : 'text-navy-900 hover:bg-parchment-200/60'
                }`}
              >
                Member Sign In
              </button>
              <button
                type="button"
                aria-pressed={authMode === 'signup'}
                onClick={() => {
                  setAuthMode('signup');
                  setLoginError(null);
                  signupMountedAt.current = Date.now();
                }}
                className={`min-h-[36px] px-3.5 py-1 rounded text-xs font-bold cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-navy-900 text-white'
                    : 'text-navy-900 hover:bg-parchment-200/60'
                }`}
              >
                Create Account
              </button>
            </div>
          </div>

          <h2 id="member-login-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            {authMode === 'login'
              ? 'Member Sign In'
              : authMode === 'reset'
                ? 'Reset Your Password'
                : 'Create Your Member Account'}
          </h2>
          <p className="mt-2 text-ink-700 text-sm sm:text-base">
            {authMode === 'login' ? (
              <>
                Sign in with your Manitoba Coin Club username (or email) and password to access{' '}
                <em>{CLUB_INFO.newsletterName}</em> PDFs, meeting minutes, and the Community
                Bulletin Board.
              </>
            ) : authMode === 'reset' ? (
              <>
                Enter your username or contact email to receive a 6-digit verification code (valid
                for 15 minutes).
              </>
            ) : (
              <>
                Choose your own username and password below. New accounts require quick Executive
                Board approval to confirm active MCC membership before unlocking member resources.
              </>
            )}
          </p>

          {authNotice && (
            <div role="status" className="mt-4 p-4 rounded-md bg-gold-100 border border-bronze-600/40 text-sm text-navy-900">
              {authNotice}
            </div>
          )}

          {loginError && (
            <div role="alert" className="mt-4 p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-sm text-crimson-700 font-medium">
              {loginError}
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="mt-6 space-y-5" aria-labelledby="member-login-heading">
              <div className="space-y-1.5">
                <label htmlFor={identifierFieldId} className="block text-sm font-bold text-navy-900">
                  Username or Email <span aria-hidden="true">*</span>
                </label>
                <input
                  id={identifierFieldId}
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={identifierInput}
                  onChange={(e) => {
                    setIdentifierInput(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="e.g., coincollector204 or member@example.com"
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={passwordFieldId} className="block text-sm font-bold text-navy-900">
                    Password <span aria-hidden="true">*</span>
                  </label>
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:text-bronze-800 px-2 py-1 rounded cursor-pointer"
                  >
                    {showPassword ? (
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
                  id={passwordFieldId}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  className="w-full"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-base hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Signing in…' : 'Enter Members Area'}
                </button>

                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('reset');
                      setResetStep('request');
                      setResetIdentifier(identifierInput.trim());
                      setResetNotice(null);
                      setLoginError(null);
                    }}
                    className="font-semibold text-navy-800 hover:text-bronze-800 underline underline-offset-4 cursor-pointer"
                  >
                    Forgot your password?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setLoginError(null);
                      signupMountedAt.current = Date.now();
                    }}
                    className="font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4 cursor-pointer"
                  >
                    Create an account
                  </button>
                </div>
              </div>
            </form>
          ) : authMode === 'reset' ? (
            <div className="mt-6 space-y-5">
              {resetNotice && (
                <div role="status" className="p-4 rounded-md bg-mint-100 border border-mint-700/35 text-sm text-mint-700 font-medium">
                  {resetNotice}
                </div>
              )}

              {resetStep === 'request' ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const supabase = getSupabaseClient();
                    if (!supabase) return;
                    setLoginError(null);
                    setResetNotice(null);
                    setSubmitting(true);
                    const { data, error } = await invokeEdgeFunction<{ message?: string }>(
                      supabase,
                      'member-auth',
                      {
                        action: 'request_password_reset',
                        identifier: resetIdentifier.trim(),
                      }
                    );
                    setSubmitting(false);
                    if (error) {
                      setLoginError(error);
                      return;
                    }
                    setResetNotice(
                      data?.message ||
                        'If an account with a contact email matches what you entered, a 6-digit reset code has been sent.'
                    );
                    setResetStep('confirm');
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="reset-identifier" className="block text-sm font-bold text-navy-900 mb-1">
                      Username or Contact Email <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="reset-identifier"
                      type="text"
                      required
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      placeholder="e.g., coincollector204 or member@example.com"
                      className="w-full"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[46px] px-6 py-2 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Sending Code…' : 'Send 6-Digit Reset Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetStep('confirm')}
                      className="text-sm font-semibold text-navy-800 underline underline-offset-4 cursor-pointer"
                    >
                      Already have a code?
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setLoginError(null);
                      }}
                      className="text-sm font-semibold text-bronze-800 underline underline-offset-4 cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const supabase = getSupabaseClient();
                    if (!supabase) return;
                    setLoginError(null);
                    if (resetNewPassword.length < 8) {
                      setLoginError('New password must be at least 8 characters long.');
                      return;
                    }
                    if (resetNewPassword !== resetConfirmPassword) {
                      setLoginError('New password and confirmation do not match.');
                      return;
                    }
                    setSubmitting(true);
                    const { error } = await invokeEdgeFunction(supabase, 'member-auth', {
                      action: 'confirm_password_reset',
                      identifier: resetIdentifier.trim(),
                      code: resetCode.trim(),
                      newPassword: resetNewPassword,
                    });
                    setSubmitting(false);
                    if (error) {
                      setLoginError(error);
                      return;
                    }
                    setIdentifierInput(resetIdentifier.trim());
                    setPasswordInput('');
                    setResetCode('');
                    setResetNewPassword('');
                    setResetConfirmPassword('');
                    setResetNotice(null);
                    setAuthNotice('Password reset successful! You can now sign in with your new password.');
                    setAuthMode('login');
                  }}
                  className="space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reset-id-confirm" className="block text-sm font-bold text-navy-900 mb-1">
                        Username or Email <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="reset-id-confirm"
                        type="text"
                        required
                        value={resetIdentifier}
                        onChange={(e) => setResetIdentifier(e.target.value)}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="reset-code" className="block text-sm font-bold text-navy-900 mb-1">
                        6-Digit Verification Code <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="reset-code"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="w-full font-mono tracking-widest"
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reset-new-pw" className="block text-sm font-bold text-navy-900 mb-1">
                        New Password <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="reset-new-pw"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={128}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="reset-confirm-pw" className="block text-sm font-bold text-navy-900 mb-1">
                        Confirm New Password <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="reset-confirm-pw"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={128}
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[46px] px-6 py-2 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Resetting Password…' : 'Set New Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetStep('request');
                        setLoginError(null);
                      }}
                      className="text-sm font-semibold text-navy-800 underline underline-offset-4 cursor-pointer"
                    >
                      Send a new code
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setLoginError(null);
                      }}
                      className="text-sm font-semibold text-bronze-800 underline underline-offset-4 cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSignup} className="mt-6 space-y-4" aria-labelledby="member-login-heading">
              {/* Honeypot anti-spam trap */}
              <div className="visually-hidden" aria-hidden="true">
                <label htmlFor="member-signup-website">Leave blank</label>
                <input
                  id="member-signup-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={signupHoneypot}
                  onChange={(e) => setSignupHoneypot(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor={signupUsernameId} className="block text-sm font-bold text-navy-900">
                    Choose a Username <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={signupUsernameId}
                    name="new-username"
                    type="text"
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    minLength={3}
                    maxLength={30}
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value.toLowerCase())}
                    placeholder="e.g., wpg.collector"
                    aria-describedby={`${signupUsernameId}-hint`}
                    className="w-full"
                  />
                  <p id={`${signupUsernameId}-hint`} className="text-xs text-ink-600">
                    3–30 chars: letters, numbers, dots, hyphens, or underscores.
                  </p>
                </div>

                <div className="space-y-1">
                  <label htmlFor={signupNameId} className="block text-sm font-bold text-navy-900">
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={signupNameId}
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={80}
                    value={signupDisplayName}
                    onChange={(e) => setSignupDisplayName(e.target.value)}
                    placeholder="Used to verify club membership"
                    className="w-full"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor={signupEmailId} className="block text-sm font-bold text-navy-900">
                  Email Address (optional — helps Executive verify &amp; contact you)
                </label>
                <input
                  id={signupEmailId}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={signupPasswordId} className="block text-sm font-bold text-navy-900">
                      Password <span aria-hidden="true">*</span>
                    </label>
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:text-bronze-800 cursor-pointer"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <input
                    id={signupPasswordId}
                    name="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor={signupConfirmId} className="block text-sm font-bold text-navy-900">
                    Confirm Password <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={signupConfirmId}
                    name="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={signupConfirmPassword}
                    onChange={(e) => setSignupConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full"
                  />
                </div>
              </div>

              <p className="text-xs text-ink-600 leading-relaxed">
                By creating an account, you agree to the MCC{' '}
                <a
                  href={withBase('/terms')}
                  className="text-bronze-800 font-semibold underline underline-offset-4 hover:text-navy-900"
                >
                  Terms of Use
                </a>{' '}
                (including annual Jan 1 dues rollover and Community Bulletin Board rules) and{' '}
                <a
                  href={withBase('/privacy')}
                  className="text-bronze-800 font-semibold underline underline-offset-4 hover:text-navy-900"
                >
                  Privacy Policy
                </a>
                .
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-base hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating Account…' : 'Create Member Account'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setLoginError(null);
                  }}
                  className="text-sm font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4 cursor-pointer"
                >
                  Already have an account? Sign in
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="lg:col-span-5 archival-card p-6 sm:p-8 bg-parchment-100/70 space-y-4">
          <h3 className="font-serif text-xl font-bold text-navy-900">
            Inside the Members Area
          </h3>
          <ul className="space-y-2.5 text-sm text-ink-700 pl-5 list-disc">
            <li>
              <strong><em>{CLUB_INFO.newsletterName}</em> PDF Archive:</strong> Featured latest
              edition plus searchable history by year and month, with mobile-friendly PDF reading
              and downloads.
            </li>
            <li>
              <strong>Community Bulletin Board:</strong> Post coins you’re looking for, coins for
              sale/trade, or collector stories (up to 3 posts/week, Executive-moderated, live 14
              days).
            </li>
            <li>
              <strong>Member-Only Notices &amp; Documents:</strong> Club updates, meeting minutes,
              reference library lists, and auction sheets.
            </li>
          </ul>
          <hr className="reeded-rule" />
          <p className="text-sm text-ink-700">
            <strong>Forgot your password?</strong> Click <strong>Forgot your password?</strong> on
            the sign-in form to receive a 6-digit reset code by email. Still stuck? Reach out via
            our{' '}
            <a
              href={withBase('/about#contact')}
              className="text-bronze-800 font-semibold underline underline-offset-4"
            >
              contact form
            </a>{' '}
            or email{' '}
            <a
              href={`mailto:${CLUB_INFO.emails.webmaster}?subject=MCC%20Member%20Password%20Reset`}
              className="text-bronze-800 font-semibold underline underline-offset-4"
            >
              {CLUB_INFO.emails.webmaster}
            </a>{' '}
            and an administrator can reset it from the dashboard. Not a member yet?{' '}
            <a
              href={withBase('/membership')}
              className="text-bronze-800 font-semibold underline underline-offset-4"
            >
              Learn how to join MCC
            </a>
            .
          </p>
        </aside>
      </div>
    );
  }

  // Authenticated & Active Members Portal
  const currentWinnipegYear = getCurrentWinnipegYear();
  const isOfficer = isOfficerRole(role);
  const isExemptDues = isOfficer || Boolean(profile?.dues_exempt);
  const paidYear = profile?.dues_paid_through_year ?? null;
  const isPaidCurrentYear = isExemptDues || (paidYear !== null && paidYear >= currentWinnipegYear);

  return (
    <div className="space-y-8">
      {/* Status bar */}
      <div className="archival-card px-5 py-4 flex flex-wrap items-center justify-between gap-4 bg-navy-50/70">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-mint-700 shrink-0" aria-hidden="true" />
          <div className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-navy-900">
                Signed in as {profile?.display_name ?? (isOfficer && role ? OFFICER_ROLE_LABELS[role] : 'MCC Club Member')}
                {profile?.username ? ` (@${profile.username})` : ''}
              </p>
              {!isOfficer && (
                isExemptDues ? (
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2 py-0.5 rounded-full">
                    Dues Exempt
                  </span>
                ) : isPaidCurrentYear ? (
                  <span className="text-[11px] font-bold uppercase tracking-wider bg-mint-100 text-mint-700 px-2 py-0.5 rounded-full tabular-nums">
                    Dues Paid Through {paidYear}
                  </span>
                ) : (
                  <a
                    href={withBase('/membership')}
                    className="text-[11px] font-bold uppercase tracking-wider bg-crimson-100 text-crimson-700 px-2 py-0.5 rounded-full no-underline hover:underline"
                  >
                    {currentWinnipegYear} Dues Unpaid — Renew
                  </a>
                )
              )}
            </div>
            <p className="text-xs text-ink-600 mt-0.5">
              {isOfficer && role ? OFFICER_ROLE_LABELS[role] : 'Approved MCC Member'}
              {profile?.member_number ? ` · Member #${profile.member_number}` : ''}
              {profile?.dues_tier ? ` · ${profile.dues_tier}` : ''}
              {signedInEmail ? ` · ${signedInEmail}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isOfficer && (
            <a
              href={withBase('/admin')}
              className="inline-flex items-center min-h-[40px] px-4 py-1.5 rounded-md bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 no-underline"
            >
              Open Admin Portal
            </a>
          )}
          <button
            type="button"
            onClick={() => setCardOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md border border-gold-400/70 bg-gold-100/70 text-sm font-semibold text-navy-900 hover:bg-gold-100 cursor-pointer"
          >
            <CreditCard className="w-4 h-4 text-bronze-800" aria-hidden="true" />
            Membership Card
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            Account Settings
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {statusMessage && (
        <p role="status" aria-live="polite" className="text-sm font-medium text-mint-700 bg-mint-100 px-4 py-2.5 rounded-md">
          {statusMessage}
        </p>
      )}

      {dataError && (
        <div role="alert" className="p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-sm text-crimson-700 font-medium">
          {dataError}
        </div>
      )}

      {/* Accessible Tablist */}
      <div
        role="tablist"
        aria-label="Members area sections"
        onKeyDown={handleTabKeyDown}
        className="flex flex-wrap gap-2 border-b border-parchment-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          id="tab-newsletters"
          aria-selected={activeTab === 'newsletters'}
          aria-controls="panel-newsletters"
          tabIndex={activeTab === 'newsletters' ? 0 : -1}
          onClick={() => setActiveTab('newsletters')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
            activeTab === 'newsletters'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
          }`}
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          Bison Tales Archive ({newsletters.length})
        </button>

        <button
          type="button"
          role="tab"
          id="tab-bulletin"
          aria-selected={activeTab === 'bulletin'}
          aria-controls="panel-bulletin"
          tabIndex={activeTab === 'bulletin' ? 0 : -1}
          onClick={() => setActiveTab('bulletin')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
            activeTab === 'bulletin'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
          }`}
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          Community Bulletin Board
        </button>

        <button
          type="button"
          role="tab"
          id="tab-library"
          aria-selected={activeTab === 'library'}
          aria-controls="panel-library"
          tabIndex={activeTab === 'library' ? 0 : -1}
          onClick={() => setActiveTab('library')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
            activeTab === 'library'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
          }`}
        >
          <BookMarked className="w-4 h-4" aria-hidden="true" />
          Club Library
        </button>

        <button
          type="button"
          role="tab"
          id="tab-notices"
          aria-selected={activeTab === 'notices'}
          aria-controls="panel-notices"
          tabIndex={activeTab === 'notices' ? 0 : -1}
          onClick={() => setActiveTab('notices')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
            activeTab === 'notices'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
          }`}
        >
          <Megaphone className="w-4 h-4" aria-hidden="true" />
          Member Notices ({notices.length})
        </button>

        <button
          type="button"
          role="tab"
          id="tab-documents"
          aria-selected={activeTab === 'documents'}
          aria-controls="panel-documents"
          tabIndex={activeTab === 'documents' ? 0 : -1}
          onClick={() => setActiveTab('documents')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold cursor-pointer border transition-colors ${
            activeTab === 'documents'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
          }`}
        >
          <FileText className="w-4 h-4" aria-hidden="true" />
          Minutes, Library &amp; Auctions ({documents.length})
        </button>
      </div>

      {loadingData ? (
        <div className="archival-card p-8 text-center">
          <p className="text-ink-700">Loading member archive…</p>
        </div>
      ) : (
        <>
          {/* TAB 1: NEWSLETTER ARCHIVE */}
          <section
            id="panel-newsletters"
            role="tabpanel"
            aria-labelledby="tab-newsletters"
            hidden={activeTab !== 'newsletters'}
            className="space-y-6"
          >
            {/* Featured Latest Issue Spotlight */}
            {latestNewsletter && (
              <article className="bg-navy-900 text-white rounded-lg p-6 sm:p-8 border border-gold-400/45 shadow-md space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] bg-gold-300 text-navy-950 px-3 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Latest Issue
                  </span>
                  <span className="text-xs font-semibold text-gold-300 tabular-nums">
                    {formatMonthYear(latestNewsletter.issue_year, latestNewsletter.issue_month)}
                    {latestNewsletter.issue_label ? ` · ${latestNewsletter.issue_label}` : ''}
                    {latestNewsletter.file_size_bytes
                      ? ` · PDF (${formatBytes(latestNewsletter.file_size_bytes)})`
                      : ''}
                  </span>
                </div>

                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
                    {latestNewsletter.title}
                  </h2>
                  {latestNewsletter.summary && (
                    <p className="mt-2 text-sm sm:text-base text-navy-100/90 max-w-3xl leading-relaxed">
                      {latestNewsletter.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      openPrivateFile(
                        'newsletters',
                        latestNewsletter.storage_path,
                        latestNewsletter.title,
                        latestNewsletter.file_name,
                        'open'
                      )
                    }
                    disabled={
                      openingFileId === `newsletters:${latestNewsletter.storage_path}:open`
                    }
                    className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-md bg-gold-400 text-navy-950 font-bold text-sm hover:bg-gold-300 cursor-pointer disabled:opacity-60"
                  >
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    Open Full PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPrivateFile(
                        'newsletters',
                        latestNewsletter.storage_path,
                        latestNewsletter.title,
                        latestNewsletter.file_name,
                        'preview'
                      )
                    }
                    disabled={
                      openingFileId === `newsletters:${latestNewsletter.storage_path}:preview`
                    }
                    className="hidden sm:inline-flex items-center gap-2 min-h-[46px] px-4 py-2.5 rounded-md border border-gold-300/65 text-white font-semibold text-sm hover:bg-white/10 cursor-pointer disabled:opacity-60"
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                    Quick Preview
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPrivateFile(
                        'newsletters',
                        latestNewsletter.storage_path,
                        latestNewsletter.title,
                        latestNewsletter.file_name,
                        'download'
                      )
                    }
                    disabled={
                      openingFileId === `newsletters:${latestNewsletter.storage_path}:download`
                    }
                    className="inline-flex items-center gap-2 min-h-[46px] px-4 py-2.5 rounded-md border border-white/25 text-navy-100 font-semibold text-sm hover:bg-white/10 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    Download PDF
                  </button>
                </div>
              </article>
            )}

            <search className="archival-card p-5 space-y-4">
              <form onSubmit={(e) => e.preventDefault()} className="grid gap-4 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label htmlFor={searchFieldId} className="block text-sm font-bold text-navy-900 mb-1">
                    Search issues
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      id={searchFieldId}
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title, topic, or issue…"
                      className="w-full pl-10"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor={yearFieldId} className="block text-sm font-bold text-navy-900 mb-1">
                    Year
                  </label>
                  <select
                    id={yearFieldId}
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="w-full"
                  >
                    <option value="all">All Years</option>
                    {availableYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor={monthFieldId} className="block text-sm font-bold text-navy-900 mb-1">
                    Month
                  </label>
                  <select
                    id={monthFieldId}
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="w-full"
                  >
                    <option value="all">All Months</option>
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={String(i + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600 pt-1 border-t border-parchment-200">
                <p role="status" aria-live="polite">
                  Showing <strong className="text-navy-900 tabular-nums">{filteredNewsletters.length}</strong>{' '}
                  {filteredNewsletters.length === 1 ? 'issue' : 'issues'}
                </p>
                {(searchQuery || yearFilter !== 'all' || monthFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setYearFilter('all');
                      setMonthFilter('all');
                    }}
                    className="text-bronze-800 font-semibold underline underline-offset-4 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </search>

            {filteredNewsletters.length === 0 ? (
              <div className="archival-card p-8 text-center space-y-2">
                <p className="font-serif text-xl font-bold text-navy-900">
                  {newsletters.length === 0
                    ? 'No newsletter PDFs uploaded yet'
                    : 'No newsletters match your filters'}
                </p>
                <p className="text-sm text-ink-700">
                  {newsletters.length === 0
                    ? 'Executive admins can upload monthly Bison Tales PDF issues directly from the Admin Portal.'
                    : 'Try clearing your search or selecting a different year or month.'}
                </p>
              </div>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 list-none p-0 m-0">
                {filteredNewsletters.map((issue) => (
                  <li key={issue.id} className="archival-card p-6 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
                        <span className="bg-gold-100 text-bronze-800 px-2.5 py-0.5 rounded-full tabular-nums">
                          {formatMonthYear(issue.issue_year, issue.issue_month)}
                        </span>
                        {issue.issue_label && (
                          <span className="bg-navy-100 text-navy-900 px-2.5 py-0.5 rounded-full">
                            {issue.issue_label}
                          </span>
                        )}
                        {issue.file_size_bytes && (
                          <span className="text-ink-500 font-normal normal-case tabular-nums">
                            PDF · {formatBytes(issue.file_size_bytes)}
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif text-xl font-bold text-navy-900 mt-2.5">
                        {issue.title}
                      </h3>
                      {issue.summary && (
                        <p className="mt-2 text-sm text-ink-700 leading-relaxed">{issue.summary}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-3 border-t border-parchment-200">
                      <button
                        type="button"
                        onClick={() =>
                          openPrivateFile(
                            'newsletters',
                            issue.storage_path,
                            issue.title,
                            issue.file_name,
                            'open'
                          )
                        }
                        disabled={openingFileId === `newsletters:${issue.storage_path}:open`}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 cursor-pointer disabled:opacity-60"
                      >
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        Open Full PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openPrivateFile(
                            'newsletters',
                            issue.storage_path,
                            issue.title,
                            issue.file_name,
                            'preview'
                          )
                        }
                        disabled={openingFileId === `newsletters:${issue.storage_path}:preview`}
                        className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-sm font-semibold hover:bg-parchment-100 cursor-pointer disabled:opacity-60"
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openPrivateFile(
                            'newsletters',
                            issue.storage_path,
                            issue.title,
                            issue.file_name,
                            'download'
                          )
                        }
                        disabled={openingFileId === `newsletters:${issue.storage_path}:download`}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-sm font-semibold hover:bg-parchment-100 cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Download
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* TAB 1b: COMMUNITY BULLETIN BOARD */}
          <section
            id="panel-bulletin"
            role="tabpanel"
            aria-labelledby="tab-bulletin"
            hidden={activeTab !== 'bulletin'}
          >
            {userId && (
              <MemberBulletinBoard
                userId={userId}
                isAdmin={role === 'admin'}
                profile={profile}
              />
            )}
          </section>

          {/* TAB 1c: CLUB REFERENCE LIBRARY */}
          <section
            id="panel-library"
            role="tabpanel"
            aria-labelledby="tab-library"
            hidden={activeTab !== 'library'}
          >
            {userId && <MemberLibraryTab userId={userId} profile={profile} />}
          </section>

          {/* TAB 2: MEMBER NOTICES */}
          <section
            id="panel-notices"
            role="tabpanel"
            aria-labelledby="tab-notices"
            hidden={activeTab !== 'notices'}
            className="space-y-4"
          >
            {notices.length === 0 ? (
              <div className="archival-card p-8 text-center">
                <p className="font-serif text-xl font-bold text-navy-900">
                  No member-only notices posted yet
                </p>
                <p className="text-sm text-ink-700 mt-1">
                  Club announcements marked for members only will appear here.
                </p>
              </div>
            ) : (
              notices.map((notice) => (
                <article key={notice.id} className="archival-card p-6 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-xl font-bold text-navy-900">{notice.title}</h3>
                    {notice.is_pinned && (
                      <span className="text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2 py-0.5 rounded">
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-500 tabular-nums">
                    Posted {formatShortDate(notice.published_at.slice(0, 10))}
                  </p>
                  <p className="text-ink-700 whitespace-pre-line leading-relaxed">{notice.body}</p>
                </article>
              ))
            )}
          </section>

          {/* TAB 3: MINUTES, LIBRARY & AUCTION LISTS (with Search + Category Filters) */}
          <section
            id="panel-documents"
            role="tabpanel"
            aria-labelledby="tab-documents"
            hidden={activeTab !== 'documents'}
            className="space-y-5"
          >
            <search className="archival-card p-5 space-y-4">
              <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
                <div>
                  <label htmlFor={docSearchFieldId} className="block text-sm font-bold text-navy-900 mb-1">
                    Search minutes, library books, or auction lots
                  </label>
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id={docSearchFieldId}
                      type="search"
                      value={docSearchQuery}
                      onChange={(e) => setDocSearchQuery(e.target.value)}
                      placeholder="Search document title, keywords, book titles, or lots…"
                      className="w-full pl-10 pr-10"
                    />
                    {docSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setDocSearchQuery('')}
                        aria-label="Clear document search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded text-ink-600 hover:bg-parchment-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(['all', 'minutes', 'library', 'auction', 'bylaws', 'other'] as DocFilter[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={docFilter === cat}
                        onClick={() => setDocFilter(cat)}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-md text-sm font-semibold border cursor-pointer ${
                          docFilter === cat
                            ? 'bg-navy-900 text-white border-navy-900'
                            : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                        }`}
                      >
                        {cat === 'all' ? 'All Categories' : DOC_CATEGORY_LABELS[cat]}
                      </button>
                    )
                  )}
                </div>
              </form>

              <p role="status" aria-live="polite" className="text-sm text-ink-600 pt-1 border-t border-parchment-200">
                Showing <strong className="text-navy-900 tabular-nums">{filteredDocuments.length}</strong>{' '}
                of <span className="tabular-nums">{documents.length}</span> club documents
              </p>
            </search>

            {filteredDocuments.length === 0 ? (
              <div className="archival-card p-8 text-center">
                <p className="font-serif text-xl font-bold text-navy-900">
                  {documents.length === 0
                    ? 'No documents posted yet'
                    : 'No matching documents found'}
                </p>
                <p className="text-sm text-ink-700 mt-1">
                  {documents.length === 0
                    ? 'Meeting minutes, club library lists, and auction sheets added by the Executive will appear here.'
                    : 'Try clearing your search or selecting “All Categories”.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-4 list-none p-0 m-0">
                {filteredDocuments.map((doc) => (
                  <li key={doc.id} className="archival-card p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2.5 py-0.5 rounded-full">
                        {DOC_CATEGORY_LABELS[doc.category]}
                      </span>
                      {doc.document_date && (
                        <span className="text-xs text-ink-500 tabular-nums">
                          {formatShortDate(doc.document_date)}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-xl font-bold text-navy-900">{doc.title}</h3>
                    {doc.summary && <p className="text-sm text-ink-700">{doc.summary}</p>}
                    {doc.body && (
                      <div className="bg-parchment-50 border border-parchment-200 rounded p-4 text-sm text-ink-700 whitespace-pre-line">
                        {doc.body}
                      </div>
                    )}
                    {doc.storage_path && doc.file_name && (
                      <div className="flex flex-wrap gap-2.5 pt-2">
                        {doc.file_name.toLowerCase().endsWith('.pdf') && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openPrivateFile(
                                  'member-docs',
                                  doc.storage_path!,
                                  doc.title,
                                  doc.file_name!,
                                  'open'
                                )
                              }
                              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4" aria-hidden="true" />
                              Open Full PDF
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openPrivateFile(
                                  'member-docs',
                                  doc.storage_path!,
                                  doc.title,
                                  doc.file_name!,
                                  'preview'
                                )
                              }
                              className="hidden sm:inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-sm font-semibold hover:bg-parchment-100 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" aria-hidden="true" />
                              Preview
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            openPrivateFile(
                              'member-docs',
                              doc.storage_path!,
                              doc.title,
                              doc.file_name!,
                              'download'
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 text-sm font-semibold hover:bg-parchment-100 cursor-pointer"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                          Download {doc.file_name}
                          {doc.file_size_bytes ? ` (${formatBytes(doc.file_size_bytes)})` : ''}
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* Self-Service Account Settings Modal (<dialog>) */}
      <MemberAccountSettingsModal
        open={settingsOpen}
        profile={profile}
        onClose={() => setSettingsOpen(false)}
        onProfileUpdated={syncSessionState}
      />

      {/* Digital / Printable Wallet Membership Card (<dialog>) */}
      <MemberCardModal
        open={cardOpen}
        profile={profile}
        role={role}
        onClose={() => setCardOpen(false)}
      />

      {/* Native PDF Preview Modal (<dialog>) */}
      <dialog
        ref={previewDialogRef}
        aria-labelledby={previewTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="w-[min(95dvw,64rem)] h-[88dvh]"
      >
        {previewFile && (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-navy-900 text-white">
              <h1 id={previewTitleId} className="font-serif text-lg font-bold text-white truncate">
                {previewFile.title}
              </h1>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded bg-gold-400 text-navy-950 font-bold text-xs no-underline hover:bg-gold-300"
                >
                  Open in New Tab
                </a>
                <form method="dialog">
                  <button
                    type="submit"
                    aria-label="Close document preview"
                    className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded border border-white/25 text-white hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </div>
            <iframe
              title={`PDF Preview: ${previewFile.title}`}
              src={previewFile.url}
              className="flex-1 w-full border-0 bg-parchment-100"
            />
          </div>
        )}
      </dialog>
    </div>
  );
}
