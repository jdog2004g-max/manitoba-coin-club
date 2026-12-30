import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  BookMarked,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Grid2x2,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Printer,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { withBase } from '@/lib/paths';

interface SlideSpec {
  id: string;
  shortTitle: string;
  kicker: string;
  dark?: boolean;
  render: () => ReactNode;
}

const LIVE_BASE = 'https://jdog2004g-max.github.io/manitoba-coin-club';

export default function ExecutiveProposalDeck() {
  const trackRef = useRef<HTMLDivElement>(null);
  const deckShellRef = useRef<HTMLDivElement>(null);
  const overviewDialogRef = useRef<HTMLDialogElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [liveStatus, setLiveStatus] = useState('');
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const pendingTargetRef = useRef<number | null>(null);
  const settledIndexRef = useRef<number>(0);
  const scrollRafRef = useRef<number | null>(null);
  const scrollFallbackTimerRef = useRef<number | null>(null);

  const slides: SlideSpec[] = [
    // SLIDE 1: COVER
    {
      id: 'cover',
      shortTitle: 'Executive Proposal',
      kicker: 'Title',
      dark: true,
      render: () => (
        <div className="h-full flex flex-col justify-between bg-navy-950 text-white p-6 sm:p-9 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 w-96 h-96 rounded-full border border-gold-400/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 rounded-full border border-gold-400/20"
          />

          <div className="flex items-center justify-between gap-4 relative z-10">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-gold-300">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Executive Board Website Proposal · December 2026
            </span>
            <span className="text-xs font-semibold text-navy-100/75 tracking-wide">
              Founded 1954 · Incorporated 1969 · RCNA Charter Member
            </span>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-center my-auto py-4 relative z-10">
            <div className="lg:col-span-8 space-y-5">
              <h1 className="font-serif text-3xl sm:text-5xl lg:text-[3.25rem] font-bold text-white leading-[1.12]">
                Modernizing the Digital Home of the{' '}
                <span className="text-gold-300">Manitoba Coin Club</span>
              </h1>
              <hr className="reeded-rule-gold max-w-md" />
              <p className="text-base sm:text-xl text-navy-100/90 leading-relaxed max-w-2xl">
                Why switching from our legacy desktop-built website to our new mobile-ready,
                self-managed web platform elevates club credibility, saves volunteer hours, and
                costs <strong className="text-white">$0 per month</strong> to operate.
              </p>

              <div className="grid sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-lg bg-navy-900/90 border border-gold-400/35 px-4 py-3">
                  <p className="font-serif text-2xl font-bold text-gold-300 tabular-nums">$0 / mo</p>
                  <p className="text-xs text-navy-100/80 mt-0.5">
                    Hosting, database, PDF storage &amp; email alerts
                  </p>
                </div>
                <div className="rounded-lg bg-navy-900/90 border border-gold-400/35 px-4 py-3">
                  <p className="font-serif text-2xl font-bold text-gold-300">Zero-Code</p>
                  <p className="text-xs text-navy-100/80 mt-0.5">
                    Any officer updates the site from any browser
                  </p>
                </div>
                <div className="rounded-lg bg-navy-900/90 border border-gold-400/35 px-4 py-3">
                  <p className="font-serif text-2xl font-bold text-gold-300">100% Built</p>
                  <p className="text-xs text-navy-100/80 mt-0.5">
                    Live preview ready for Board testing today
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="rounded-2xl bg-navy-900/85 border border-gold-400/40 p-6 sm:p-8 text-center shadow-2xl w-full max-w-xs">
                <img
                  src={withBase('/images/mcc-logo-192.png')}
                  alt="Official Manitoba Coin Club circular silver bison medallion"
                  width={156}
                  height={156}
                  className="w-32 h-32 sm:w-40 sm:h-40 mx-auto rounded-full object-contain drop-shadow-lg"
                />
                <p className="font-serif text-lg font-bold text-white mt-4">
                  Manitoba Coin Club, Incorporated
                </p>
                <p className="text-xs uppercase tracking-[0.14em] text-gold-300 mt-1">
                  Winnipeg, Manitoba
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-navy-100/75 border-t border-white/15 pt-3 relative z-10">
            <span>Prepared for the Manitoba Coin Club Executive Board</span>
            <span>Use arrow keys or buttons below to navigate · Slide 1 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 2: WHY SWITCH NOW? AUDIT FINDINGS
    {
      id: 'audit',
      shortTitle: 'Why Switch Now?',
      kicker: 'Current Site Audit',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              01 · Audit of Current Site (manitobacoinclub.org)
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Why Switch Now? Key Gaps Holding the Club Back
            </h2>
            <p className="text-sm sm:text-base text-ink-700 max-w-3xl">
              An audit of all 15 public pages on our current legacy Xara website revealed mobile,
              legal, accuracy, and maintenance barriers that hurt first impressions and create extra
              work for volunteers.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 my-auto py-3">
            <article className="archival-card p-5 border-t-4 border-t-crimson-700 space-y-2">
              <div className="flex items-center gap-2 text-crimson-700 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                Broken Mobile &amp; Accessibility (AMA)
              </div>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Fixed <code className="text-xs font-semibold">969px</code> Xara layout forces
                  pinching and sideways scrolling on phones and tablets.
                </li>
                <li>
                  Navigation buttons and our postal address are baked into bitmap PNG images—unreadable
                  by screen readers and unclickable on mobile.
                </li>
                <li>
                  Dozens of images have empty <code className="text-xs">alt</code> text and{' '}
                  <code className="text-xs">about mcc.htm</code> wraps individual words in{' '}
                  <code className="text-xs">&lt;h1&gt;</code> headings.
                </li>
              </ul>
            </article>

            <article className="archival-card p-5 border-t-4 border-t-crimson-700 space-y-2">
              <div className="flex items-center gap-2 text-crimson-700 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                Governance &amp; Legal Policy Errors
              </div>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Current Privacy Policy PDF contains a copy-paste error naming{' '}
                  <strong>“South Wellington Coin Society.”</strong>
                </li>
                <li>
                  Current Accessibility Policy PDF references <strong>“SWCS”</strong> and lists
                  expired target dates from <strong>2021 and 2023</strong>.
                </li>
                <li>
                  Members area uses legacy Apache Basic Auth with no logout button and a broken 401
                  error screen.
                </li>
              </ul>
            </article>

            <article className="archival-card p-5 border-t-4 border-t-bronze-700 space-y-2">
              <div className="flex items-center gap-2 text-bronze-800 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                Stale Dates, Branding &amp; Broken Links
              </div>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Site banner still displays <strong>“65 Years (1954–2019)”</strong> (MCC is 72 in
                  2026) and all listed 2026 dates are past.
                </li>
                <li>
                  Footer misspells RCNA as <strong>“RNCA”</strong> on every page; ANA points to an
                  events subpage; no current Executive Board roster is listed.
                </li>
                <li>
                  Resource links contain mis-mapped banks (Austria → Australia, Uruguay → Venezuela),
                  expired Mailchimp trackers, and a 2018 sample newsletter advertising the old Fort
                  Rouge venue.
                </li>
              </ul>
            </article>

            <article className="archival-card p-5 border-t-4 border-t-bronze-700 space-y-2">
              <div className="flex items-center gap-2 text-bronze-800 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                Volunteer Maintenance Bottleneck
              </div>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Every small edit—updating a meeting date, uploading a newsletter, or fixing a typo—requires
                  desktop Xara software and manual FTP uploads.
                </li>
                <li>
                  Contact form relies on free-tier Jotform (500-character limit + third-party ad
                  banners + leaked Jotform metadata).
                </li>
                <li>
                  Zero online tooling for annual dues tracking, coin show dealer listings, or member
                  community interaction.
                </li>
              </ul>
            </article>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Manitoba Coin Club · Website Modernization Proposal</span>
            <span className="tabular-nums font-semibold">Slide 2 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 3: SIDE-BY-SIDE COMPARISON
    {
      id: 'comparison',
      shortTitle: 'Before vs. After',
      kicker: 'Side-by-Side Comparison',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              02 · At a Glance
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Legacy Xara Site vs. New Manitoba Coin Club Platform
            </h2>
          </div>

          <div className="archival-card overflow-hidden my-auto">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <caption className="visually-hidden">
                  Comparison between the legacy Manitoba Coin Club website and the new platform
                </caption>
                <thead>
                  <tr className="bg-navy-900 text-white text-xs uppercase tracking-wider">
                    <th scope="col" className="py-3 px-4 font-semibold w-[22%]">
                      Capability
                    </th>
                    <th scope="col" className="py-3 px-4 font-semibold w-[36%]">
                      Current Site (manitobacoinclub.org)
                    </th>
                    <th scope="col" className="py-3 px-4 font-semibold w-[42%] text-gold-300">
                      New MCC Website Platform
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-parchment-200 bg-white">
                  {[
                    [
                      'Mobile & Accessibility',
                      'Fixed 969px desktop-only layout; PNG text buttons',
                      'Responsive mobile-first design; WCAG 2.1 AA contrast & keyboard support',
                    ],
                    [
                      'Updating Content',
                      'Requires Xara desktop app + FTP file uploads',
                      'Zero-code browser Admin Portal for any authorized officer',
                    ],
                    [
                      'Member Logins & Dues',
                      'Shared Apache HTTP Basic Auth; manual spreadsheet tracking',
                      'Individual accounts, dues tracking, CSV export & auto Jan 1 suspension',
                    ],
                    [
                      'Bison Tales Archive',
                      'Static links behind legacy Basic Auth',
                      'Featured Latest Issue, search/filter by year & mobile-friendly PDF reader',
                    ],
                    [
                      'Member Engagement',
                      'None online between monthly meetings',
                      'Moderated Bulletin Board (3/wk limit) + searchable Club Library requests',
                    ],
                    [
                      'Coin Show & Inquiries',
                      'Ad-supported Jotform; no dealer directory or table form',
                      'Built-in private Executive Inbox, Dealer Directory & Table Request routing',
                    ],
                    [
                      'Automated Emails',
                      'Manual outreach for approvals and renewals',
                      'Live Resend alerts for officers & members + Dec 1 & 15 renewal reminders',
                    ],
                    [
                      'Monthly Hosting Cost',
                      'Traditional web hosting fees',
                      '$0 / month (GitHub Pages + Supabase Free Tier + Resend Free Tier)',
                    ],
                  ].map(([cap, oldText, newText]) => (
                    <tr key={cap} className="hover:bg-parchment-50/70">
                      <th scope="row" className="py-2.5 px-4 font-bold text-navy-900">
                        {cap}
                      </th>
                      <td className="py-2.5 px-4 text-ink-700">
                        <span className="inline-flex items-start gap-1.5">
                          <XCircle
                            className="w-4 h-4 text-crimson-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{oldText}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-navy-900 font-medium bg-mint-100/35">
                        <span className="inline-flex items-start gap-1.5">
                          <CheckCircle2
                            className="w-4 h-4 text-mint-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{newText}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Every feature above is already built, tested, and running in our live preview</span>
            <span className="tabular-nums font-semibold">Slide 3 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 4: PUBLIC FIRST IMPRESSION (HOME SCREENSHOT)
    {
      id: 'home-preview',
      shortTitle: 'Public First Impression',
      kicker: 'Live Home Page',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              03 · Welcoming New &amp; Experienced Collectors
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              A Dignified, Heritage-Meets-Modern Public Front Door
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-center my-auto py-2">
            <div className="lg:col-span-5 space-y-3.5">
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Official Club Identity Front &amp; Centre
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Showcases MCC’s official silver bison medallion, 1954 founding heritage, and
                  corrected RCNA, ONA, and ANA affiliations in a classic navy, gold, and parchment
                  palette.
                </p>
              </div>
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Live “Next Meeting” &amp; Coin Show Highlights
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Automatically highlights the next second-Saturday Royal Canadian Mint meeting from
                  the club database—visitors never see expired dates again.
                </p>
              </div>
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Designed for All Ages &amp; Devices
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Generous 17px body text, WCAG AA contrast, large tap targets for phones/tablets,
                  and proper SEO metadata so Manitoba collectors actually find us on Google.
                </p>
              </div>
            </div>

            <figure className="lg:col-span-7 archival-card overflow-hidden border-2 border-navy-900/15 shadow-lg">
              <div className="bg-navy-900 text-white px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-gold-300">Live Preview — Home Page</span>
                <span className="text-navy-100/75">Desktop &amp; Mobile Responsive</span>
              </div>
              <img
                src={withBase('/images/proposal/home.png')}
                alt="Screenshot of the new Manitoba Coin Club Home page featuring the silver bison medallion, welcome hero, Next Monthly Meeting card, and Annual Coin Show card"
                className="w-full h-auto block object-cover"
              />
            </figure>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Public pages: Home · Meetings &amp; Events · Membership · Gallery · About &amp; Contact · Resources</span>
            <span className="tabular-nums font-semibold">Slide 4 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 5: MEETINGS, COIN SHOW & PHOTO GALLERY
    {
      id: 'meetings-gallery',
      shortTitle: 'Meetings, Show & Gallery',
      kicker: 'Public Engagement',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              04 · Growing Attendance &amp; Show Visibility
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Meetings, Annual Coin Show, Dealers &amp; Photo Gallery
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-center my-auto py-2">
            <figure className="lg:col-span-7 archival-card overflow-hidden border-2 border-navy-900/15 shadow-lg">
              <div className="bg-navy-900 text-white px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-gold-300">
                  Live Preview — Meetings &amp; Annual Coin Show
                </span>
                <span className="text-navy-100/75">Includes .ics &amp; Print Schedule</span>
              </div>
              <img
                src={withBase('/images/proposal/meetings.png')}
                alt="Screenshot of the Manitoba Coin Club Upcoming Meeting Calendar showing 2027 second-Saturday Royal Canadian Mint dates with calendar download and print buttons"
                className="w-full h-auto block object-cover"
              />
            </figure>

            <div className="lg:col-span-5 space-y-3">
              <div className="archival-card p-3.5 flex items-start gap-3">
                <Calendar className="w-5 h-5 text-bronze-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-serif text-base font-bold text-navy-900">
                    1-Click Calendar &amp; Fridge-Ready Schedule
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-700 mt-0.5">
                    Second Saturday (Sept–June, July/Aug break) at the Winnipeg Royal Canadian Mint,
                    with individual or full-year <code>.ics</code> downloads and clean Print view.
                  </p>
                </div>
              </div>

              <div className="archival-card p-3.5 flex items-start gap-3">
                <Store className="w-5 h-5 text-bronze-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-serif text-base font-bold text-navy-900">
                    Coin Show Dealer Directory &amp; Table Requests
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-700 mt-0.5">
                    Showcase confirmed dealers, specialties, and show posters—plus a direct{' '}
                    <strong>Request a Dealer Table</strong> form that routes straight into the
                    Executive Inbox.
                  </p>
                </div>
              </div>

              <div className="archival-card p-3.5 flex items-start gap-3">
                <Camera className="w-5 h-5 text-bronze-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-serif text-base font-bold text-navy-900">
                    Public Club Photo Gallery &amp; Starter Guide
                  </h3>
                  <p className="text-xs sm:text-sm text-ink-700 mt-0.5">
                    Dedicated <code>/gallery/</code> showcase with category filters and full-size
                    lightbox for Coin Shows, exhibits, and awards—plus a Beginner &amp; Youth
                    Starter Guide and searchable Collector Resources.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Includes self-hosted fillable Membership Application PDF &amp; clear CAD dues breakdown</span>
            <span className="tabular-nums font-semibold">Slide 5 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 6: MEMBERS PORTAL (MEMBERS SCREENSHOT)
    {
      id: 'members-portal',
      shortTitle: 'Members-Only Portal',
      kicker: 'Member Value',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              05 · Delivering Clear Value for Annual Dues
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              A Real Members-Only Portal with Individual Accounts
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-center my-auto py-2">
            <div className="lg:col-span-5 space-y-3.5">
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Individual Member Logins &amp; Self-Service
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Replaces the shared Apache password. Each member picks their own username and
                  password, is approved by the Executive, and can update their name, email, or
                  password anytime under <strong>Account Settings</strong>.
                </p>
              </div>
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Searchable <em>Bison Tales</em> Archive
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Highlights the newest issue at the top with mobile-friendly{' '}
                  <strong>Open Full PDF</strong>, quick preview, and instant download—filterable by
                  year, month, or keyword.
                </p>
              </div>
              <div className="archival-card p-4 space-y-1">
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Private Club Documents &amp; Notices
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Centralized, private access to meeting minutes, club auction lists, constitution
                  &amp; bylaws, and member-only announcements.
                </p>
              </div>
            </div>

            <figure className="lg:col-span-7 archival-card overflow-hidden border-2 border-navy-900/15 shadow-lg">
              <div className="bg-navy-900 text-white px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-gold-300">
                  Live Preview — Members Portal (/members/)
                </span>
                <span className="text-navy-100/75">Real Bison Tales PDFs Loaded</span>
              </div>
              <img
                src={withBase('/images/proposal/members.png')}
                alt="Screenshot of the Manitoba Coin Club Members Portal displaying the Featured Latest Issue Bison Tales December 2026 spotlight, search filters, Account Settings button, and five member tabs"
                className="w-full h-auto block object-cover"
              />
            </figure>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>All newsletters &amp; member files are stored in private buckets with short-lived signed URLs</span>
            <span className="tabular-nums font-semibold">Slide 6 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 7: COMMUNITY BULLETIN BOARD & CLUB LIBRARY
    {
      id: 'community-library',
      shortTitle: 'Bulletin Board & Library',
      kicker: 'Between Meetings',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              06 · Keeping Members Connected All Month Long
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Moderated Bulletin Board &amp; Club Reference Library
            </h2>
            <p className="text-sm sm:text-base text-ink-700 max-w-3xl">
              Two high-value member features built right inside <code>/members/</code>—designed with
              strong guardrails so officers stay in full control.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 my-auto py-3">
            <article className="archival-card p-6 border-t-4 border-t-navy-900 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-3 py-1 rounded-full">
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Members-Only Community Bulletin Board
                </div>
                <h3 className="font-serif text-2xl font-bold text-navy-900">
                  Buy, Sell, Trade &amp; Share Stories Safely
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Members can share <strong>Coins Wanted</strong>, <strong>Coins for Sale / Trade</strong>,
                  or <strong>Collecting Stories &amp; Finds</strong>—including up to 3 private coin
                  photos per post.
                </p>
                <ul className="space-y-2 text-sm text-ink-700 list-none p-0 m-0">
                  {[
                    'Executive pre-approval required before any post becomes visible to members',
                    'Database-enforced limit of 3 posts per member per rolling 7 days (prevents spam)',
                    'Automatic 14-day listing window—easily shortened or extended by admins',
                    'Private photo storage accessible only to active approved club members',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            <article className="archival-card p-6 border-t-4 border-t-bronze-700 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-3 py-1 rounded-full">
                  <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                  Searchable Club Reference Library
                </div>
                <h3 className="font-serif text-2xl font-bold text-navy-900">
                  “Bring to Next Meeting” Borrow Requests
                </h3>
                <p className="text-sm text-ink-700 leading-relaxed">
                  Instead of hauling heavy crates of catalogues to every Mint meeting, members browse
                  our reference library online and reserve exact books ahead of time.
                </p>
                <ul className="space-y-2 text-sm text-ink-700 list-none p-0 m-0">
                  {[
                    'All 95 MCC holdings loaded across 6 categories (including individual CNA Journal years) + member book suggestions',
                    '1-click “Request for Next Meeting” sends an instant alert to the Club Librarian',
                    'Admin queue tracks each request: Requested → Packed → Checked Out → Returned',
                    'Book availability automatically updates across the member catalog',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Both features require active paid membership—driving renewals and new sign-ups</span>
            <span className="tabular-nums font-semibold">Slide 7 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 8: ZERO-CODE EXECUTIVE ADMIN PORTAL (ADMIN SCREENSHOT)
    {
      id: 'admin-portal',
      shortTitle: 'Officer Admin Portal',
      kicker: 'Volunteer-Friendly',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              07 · Designed for Non-Technical Volunteers
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Update Anything in Seconds—No Software or FTP Needed
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-center my-auto py-2">
            <figure className="lg:col-span-7 archival-card overflow-hidden border-2 border-navy-900/15 shadow-lg">
              <div className="bg-navy-900 text-white px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-gold-300">
                  Live Preview — Executive Admin Portal (/admin/)
                </span>
                <span className="text-navy-100/75">14 Role-Scoped Management Tabs</span>
              </div>
              <img
                src={withBase('/images/proposal/admin.png')}
                alt="Screenshot of the Executive Admin Portal displaying six club metric cards, twelve management tabs, and the PDF newsletter upload form"
                className="w-full h-auto block object-cover"
              />
            </figure>

            <div className="lg:col-span-5 space-y-3">
              <p className="text-sm text-ink-700 leading-relaxed">
                Any authorized Executive officer can log in from a laptop, tablet, or phone and keep
                the entire club website current without waiting on a webmaster:
              </p>
              <ul className="grid gap-2 text-sm text-ink-700 list-none p-0 m-0">
                {[
                  ['Officer Role Scopes', 'Full Admin, Treasurer, Librarian & Editor + read-only Audit Log'],
                  ['Applications & Renewals', 'Online join/renewal form queue + 1-click dues recording'],
                  ['Email Broadcasts & Alerts', '1-click Bison Tales / weather cancellation blasts + auto-reminders'],
                  ['Bulletin & Library Queues', 'Approve posts (custom expiry), borrow requests & wishlist'],
                  ['Public Tools & Guide', 'Inherited Coins guide, Silver Melt Calculator & grading chart'],
                  ['Member Self-Service', 'Wallet membership card + email forgot-password reset codes'],
                ].map(([title, desc]) => (
                  <li key={title} className="archival-card px-3.5 py-2.5 flex items-start gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-mint-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="text-xs sm:text-sm">
                      <strong className="text-navy-900">{title}:</strong> {desc}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Continuity built in: easy to hand over between future Executive Boards</span>
            <span className="tabular-nums font-semibold">Slide 8 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 9: TREASURER SUPERPOWERS & AUTOMATED EMAIL ALERTS
    {
      id: 'treasurer-email',
      shortTitle: 'Dues & Email Automation',
      kicker: 'Treasurer Tools',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              08 · Automation That Saves Hours Every Month
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              Annual Dues Enforcement, Treasurer Tools &amp; Live Emails
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6 my-auto py-3">
            <article className="archival-card p-6 border-t-4 border-t-navy-900 space-y-4">
              <div className="flex items-center gap-2 text-navy-900">
                <CreditCard className="w-5 h-5 text-bronze-700" aria-hidden="true" />
                <h3 className="font-serif text-xl font-bold">
                  Dues Tracking &amp; Automated Jan 1 Rollover
                </h3>
              </div>
              <ul className="space-y-2.5 text-sm text-ink-700 list-none p-0 m-0">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Tracks <strong>Paid-Through Year</strong>, membership tier (Youth $5, Regular
                    $15, Family $20, Corporate $25), payment method, and Life/Honorary exemptions.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Automatic Jan 1 Enforcement:</strong> Scheduled database job suspends
                    unpaid non-exempt accounts at 12:00 AM Winnipeg time on January 1—and
                    automatically reactivates them when payment is recorded.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <FileSpreadsheet
                    className="w-4 h-4 text-bronze-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Saturday Meeting Time-Savers:</strong> Check off everyone who paid at
                    the door and click <strong>Bulk Mark Paid</strong>, or click{' '}
                    <strong>Export CSV</strong> for a clean Excel roster anytime.
                  </span>
                </li>
              </ul>
            </article>

            <article className="archival-card p-6 border-t-4 border-t-bronze-700 space-y-4">
              <div className="flex items-center gap-2 text-navy-900">
                <BellRing className="w-5 h-5 text-bronze-700" aria-hidden="true" />
                <h3 className="font-serif text-xl font-bold">
                  Automated Email Notifications (Live via Resend)
                </h3>
              </div>
              <ul className="space-y-2.5 text-sm text-ink-700 list-none p-0 m-0">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Instant Executive Alerts:</strong> Automatically emails the Board on new
                    contact messages, Dealer Table requests, member sign-ups, pending bulletin posts,
                    and library borrow requests.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Member Updates:</strong> Welcomes members the moment their account is
                    approved or renewed, and notifies authors when bulletin posts are approved.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>December Renewal Reminders:</strong> Automated reminder workflow runs on{' '}
                    <strong>December 1 &amp; December 15</strong> (plus manual send anytime) to help
                    members renew before Jan 1.
                  </span>
                </li>
              </ul>
            </article>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Every alert toggle and full delivery audit log is controllable right inside Admin → Email Alerts</span>
            <span className="tabular-nums font-semibold">Slide 9 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 10: SECURITY, GOVERNANCE & $0 COST
    {
      id: 'cost-security',
      shortTitle: 'Security & $0 Cost',
      kicker: 'Budget & Risk',
      render: () => (
        <div className="h-full flex flex-col justify-between bg-parchment-50 p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
              09 · Sustainable for a Not-for-Profit Hobby Club
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-navy-900">
              $0/Month Infrastructure, Modern Security &amp; Manitoba Compliance
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-5 my-auto py-3">
            <article className="archival-card p-6 border-t-4 border-t-mint-700 space-y-3">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-mint-100 text-mint-700 font-serif font-bold text-xl">
                $0
              </div>
              <h3 className="font-serif text-xl font-bold text-navy-900">
                Zero Monthly Hosting Fees
              </h3>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  <strong>GitHub Pages:</strong> Free global static hosting &amp; automatic HTTPS
                  SSL certificate.
                </li>
                <li>
                  <strong>Supabase Free Tier:</strong> Postgres database, member authentication &amp;
                  private PDF/photo storage.
                </li>
                <li>
                  <strong>Resend Free Tier:</strong> Up to 3,000 club emails/month at no charge.
                </li>
                <li>
                  MCC keeps only its existing annual <code>manitobacoinclub.org</code> domain
                  renewal.
                </li>
              </ul>
            </article>

            <article className="archival-card p-6 border-t-4 border-t-navy-900 space-y-3">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-navy-100 text-navy-900">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-serif text-xl font-bold text-navy-900">
                Verified Database Security
              </h3>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Real individual encrypted sessions—no shared passwords or hardcoded credentials.
                </li>
                <li>
                  Strict Postgres <strong>Row-Level Security (RLS)</strong> enforced on every table
                  (0 database security advisories).
                </li>
                <li>
                  Private storage buckets generate short-lived signed URLs for newsletters and
                  member photos.
                </li>
                <li>
                  All code is cleanly version-controlled so the club owns 100% of its digital assets.
                </li>
              </ul>
            </article>

            <article className="archival-card p-6 border-t-4 border-t-bronze-700 space-y-3">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-gold-100 text-bronze-800">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-serif text-xl font-bold text-navy-900">
                Authentic MCC Governance
              </h3>
              <ul className="text-sm text-ink-700 space-y-1.5 pl-4 list-disc">
                <li>
                  Dedicated <strong>Manitoba Coin Club Privacy Policy</strong> tailored to member
                  accounts, dues, bulletin posts, and inquiries.
                </li>
                <li>
                  Clear <strong>Terms of Use</strong> covering community bulletin board standards
                  and non-endorsement of member trades.
                </li>
                <li>
                  <strong>AMA-aligned Accessibility Statement</strong> reflecting genuine WCAG 2.1
                  AA compliance—zero leftover copy from other clubs.
                </li>
              </ul>
            </article>
          </div>

          <div className="flex items-center justify-between text-xs text-ink-600 border-t border-parchment-200 pt-2.5">
            <span>Sized comfortably for ~100+ members with massive headroom for growth</span>
            <span className="tabular-nums font-semibold">Slide 10 of 11</span>
          </div>
        </div>
      ),
    },

    // SLIDE 11: ROLLOUT PLAN & CALL TO ACTION
    {
      id: 'rollout',
      shortTitle: 'Rollout & Live Preview',
      kicker: 'Next Steps',
      dark: true,
      render: () => (
        <div className="h-full flex flex-col justify-between bg-navy-950 text-white p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold-300">
              10 · Smooth, Zero-Downtime Transition
            </p>
            <h2 className="font-serif text-2xl sm:text-4xl font-bold text-white">
              Recommended Rollout Plan for the Executive Board
            </h2>
            <p className="text-sm sm:text-base text-navy-100/85 max-w-3xl">
              Because the platform is already built and live in preview, switching over takes minimal
              effort and zero downtime for members.
            </p>
          </div>

          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 my-auto py-3 list-none p-0">
            {[
              [
                'Step 1',
                'Board Review & Approval',
                'Test the live preview site and Admin Portal this week and share any wording or layout tweaks.',
              ],
              [
                'Step 2',
                'Add Current Club Details',
                'Enter current Executive Board names, 2027 Coin Show dates/dealer rates, back-issue PDFs & gallery photos.',
              ],
              [
                'Step 3',
                '15-Minute DNS Switch',
                'Point manitobacoinclub.org to GitHub Pages (automatic free SSL) and verify the domain in Resend.',
              ],
              [
                'Step 4',
                'Member Launch at the Mint',
                'Announce at the next second-Saturday meeting and invite members to create their individual accounts.',
              ],
            ].map(([step, title, body]) => (
              <li
                key={step}
                className="rounded-lg bg-navy-900 border border-gold-400/35 p-5 space-y-2"
              >
                <span className="inline-block text-xs font-bold uppercase tracking-wider bg-gold-300 text-navy-950 px-2.5 py-0.5 rounded">
                  {step}
                </span>
                <h3 className="font-serif text-lg font-bold text-white">{title}</h3>
                <p className="text-xs sm:text-sm text-navy-100/85 leading-relaxed">{body}</p>
              </li>
            ))}
          </ol>

          <div className="rounded-xl bg-navy-900/90 border border-gold-400/45 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-gold-300 flex items-center gap-1.5">
                  <Users className="w-4 h-4" aria-hidden="true" />
                  Try the Live Preview Right Now
                </p>
                <p className="text-sm text-navy-100/90 mt-0.5">
                  Explore every public page, the Members Portal, and the Executive Admin Portal:
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={withBase('/')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-gold-400 text-navy-950 text-xs sm:text-sm font-bold hover:bg-gold-300 no-underline"
                >
                  Open Live Home Page
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <a
                  href={withBase('/meetings')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-gold-400/50 bg-navy-800 text-white text-xs sm:text-sm font-semibold hover:bg-navy-700 no-underline"
                >
                  Meetings &amp; Show
                </a>
                <a
                  href={withBase('/gallery')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-gold-400/50 bg-navy-800 text-white text-xs sm:text-sm font-semibold hover:bg-navy-700 no-underline"
                >
                  Photo Gallery
                </a>
                <a
                  href={withBase('/members')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-gold-400/50 bg-navy-800 text-white text-xs sm:text-sm font-semibold hover:bg-navy-700 no-underline"
                >
                  Members Portal
                </a>
                <a
                  href={withBase('/admin')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-md border border-gold-400/50 bg-navy-800 text-white text-xs sm:text-sm font-semibold hover:bg-navy-700 no-underline"
                >
                  Admin Portal
                </a>
              </div>
            </div>
            <p className="text-[11px] text-navy-100/70">
              Preview URL: <span className="text-gold-300">{LIVE_BASE}/</span>
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-navy-100/70 border-t border-white/15 pt-2.5">
            <span>Manitoba Coin Club, Incorporated · P.O. Box 321, Winnipeg, MB R3C 2H6</span>
            <span className="tabular-nums font-semibold">Slide 11 of 11</span>
          </div>
        </div>
      ),
    },
  ];

  const totalSlides = slides.length;

  const getNearestSlideIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const width = track.clientWidth;
    if (width <= 0) return 0;
    const raw = Math.round(track.scrollLeft / width);
    return Math.max(0, Math.min(totalSlides - 1, raw));
  }, [totalSlides]);

  const goToSlide = useCallback(
    (targetIdx: number, announceImmediately = false) => {
      const track = trackRef.current;
      const clamped = Math.max(0, Math.min(totalSlides - 1, targetIdx));
      pendingTargetRef.current = clamped;
      setCurrentIndex(clamped);

      if (track) {
        const slideEl = track.children[clamped] as HTMLElement | undefined;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (slideEl) {
          track.scrollTo({
            left: slideEl.offsetLeft,
            behavior: reducedMotion ? 'auto' : 'smooth',
          });
        }
      }

      if (announceImmediately) {
        settledIndexRef.current = clamped;
        setLiveStatus(`Slide ${clamped + 1} of ${totalSlides}: ${slides[clamped].shortTitle}`);
      }
    },
    [slides, totalSlides]
  );

  // Manage focus redirection when Previous/Next becomes disabled at deck ends (Modern Web Guidance)
  const handlePrevClick = () => {
    const base = pendingTargetRef.current ?? currentIndex;
    const nextIdx = Math.max(0, base - 1);
    goToSlide(nextIdx);
    if (nextIdx === 0 && document.activeElement === prevBtnRef.current) {
      nextBtnRef.current?.focus();
    }
  };

  const handleNextClick = () => {
    const base = pendingTargetRef.current ?? currentIndex;
    const nextIdx = Math.min(totalSlides - 1, base + 1);
    goToSlide(nextIdx);
    if (nextIdx === totalSlides - 1 && document.activeElement === nextBtnRef.current) {
      prevBtnRef.current?.focus();
    }
  };

  // Settled-scroll tracking using `scrollend` with debounced `scroll` fallback
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleSettled = () => {
      const idx = getNearestSlideIndex();
      pendingTargetRef.current = null;
      setCurrentIndex(idx);
      if (idx !== settledIndexRef.current) {
        settledIndexRef.current = idx;
        setLiveStatus(`Slide ${idx + 1} of ${totalSlides}: ${slides[idx].shortTitle}`);
      }
    };

    const hasScrollEnd = 'onscrollend' in window;

    const handleScroll = () => {
      if (pendingTargetRef.current === null && scrollRafRef.current === null) {
        scrollRafRef.current = window.requestAnimationFrame(() => {
          scrollRafRef.current = null;
          const idx = getNearestSlideIndex();
          setCurrentIndex((prev) => (prev === idx ? prev : idx));
        });
      }
      if (!hasScrollEnd) {
        if (scrollFallbackTimerRef.current) {
          window.clearTimeout(scrollFallbackTimerRef.current);
        }
        scrollFallbackTimerRef.current = window.setTimeout(handleSettled, 140);
      }
    };

    track.addEventListener('scroll', handleScroll, { passive: true });
    if (hasScrollEnd) {
      track.addEventListener('scrollend', handleSettled);
    }

    return () => {
      track.removeEventListener('scroll', handleScroll);
      if (hasScrollEnd) {
        track.removeEventListener('scrollend', handleSettled);
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (scrollFallbackTimerRef.current !== null) {
        window.clearTimeout(scrollFallbackTimerRef.current);
      }
    };
  }, [getNearestSlideIndex, slides, totalSlides]);

  // Global keyboard arrow navigation (preserves native keys on links/inputs/dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overviewOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'A' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        const base = pendingTargetRef.current ?? currentIndex;
        if (base < totalSlides - 1) goToSlide(base + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        const base = pendingTargetRef.current ?? currentIndex;
        if (base > 0) goToSlide(base - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToSlide(totalSlides - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, goToSlide, overviewOpen, totalSlides]);

  // Sync overview <dialog>
  useEffect(() => {
    const dialog = overviewDialogRef.current;
    if (!dialog) return;
    if (overviewOpen && !dialog.open) {
      dialog.showModal();
    } else if (!overviewOpen && dialog.open) {
      dialog.close();
    }
  }, [overviewOpen]);

  useEffect(() => {
    const dialog = overviewDialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      setOverviewOpen(false);
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  async function toggleFullscreen() {
    const el = deckShellRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen?.().catch(() => {});
    } else {
      await document.exitFullscreen?.().catch(() => {});
    }
  }

  return (
    <div ref={deckShellRef} className="proposal-shell min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-navy-950">
      {/* Slim Presenter Toolbar (hidden when printing to PDF) */}
      <header className="no-print bg-navy-900 border-b border-gold-400/35 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={withBase('/images/mcc-logo-192.png')}
            alt=""
            width={36}
            height={36}
            className="w-9 h-9 rounded-full object-contain bg-navy-950/60 border border-gold-400/50 p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-serif text-sm sm:text-base font-bold text-white truncate">
              Manitoba Coin Club — Executive Website Proposal
            </p>
            <p className="text-[11px] text-gold-300 truncate">
              Slide {currentIndex + 1} of {totalSlides}: {slides[currentIndex].shortTitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-white/25 bg-navy-800 text-white text-xs font-semibold hover:bg-navy-700 cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4 text-gold-300" aria-hidden="true" />
            All Slides
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-white/25 bg-navy-800 text-white text-xs font-semibold hover:bg-navy-700 cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4 text-gold-300" aria-hidden="true" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 text-gold-300" aria-hidden="true" />
                Present
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-md bg-gold-400 text-navy-950 text-xs font-bold hover:bg-gold-300 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Save / Print PDF
          </button>

          <a
            href={withBase('/')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-gold-400/50 bg-navy-950/60 text-gold-100 text-xs font-semibold hover:bg-navy-800 no-underline"
          >
            Live Site
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </header>

      {/* Main Slide Carousel Stage */}
      <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 w-full flex flex-col justify-center py-3 px-2 sm:px-6 focus:outline-none">
        <section
          aria-roledescription="carousel"
          aria-label="Manitoba Coin Club Website Modernization Proposal Slides"
          className="proposal-carousel w-full min-w-0 max-w-[1240px] mx-auto space-y-3"
        >
          {/* Slide Track — Native CSS Scroll Snap */}
          <div
            ref={trackRef}
            tabIndex={0}
            role="group"
            aria-label="Presentation slides"
            className="proposal-track flex overflow-x-auto snap-x snap-mandatory rounded-xl shadow-2xl border border-gold-400/35 bg-parchment-50"
          >
            {slides.map((slide, idx) => (
              <div
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} of ${totalSlides}`}
                data-marker-name={`Go to slide ${idx + 1}: ${slide.shortTitle}`}
                className="proposal-slide flex-none w-full snap-center min-h-[520px] lg:min-h-[580px]"
              >
                {slide.render()}
              </div>
            ))}
          </div>

          {/* Screen-reader polite status announcements */}
          <p className="visually-hidden" role="status" aria-live="polite">
            {liveStatus}
          </p>

          {/* Bottom Controls Bar (hidden when printing) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-2">
              <button
                ref={prevBtnRef}
                type="button"
                disabled={currentIndex === 0}
                onClick={handlePrevClick}
                aria-label="Previous slide"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md border border-white/25 bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Previous
              </button>
              <button
                ref={nextBtnRef}
                type="button"
                disabled={currentIndex === totalSlides - 1}
                onClick={handleNextClick}
                aria-label="Next slide"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-md bg-gold-400 text-navy-950 text-sm font-bold hover:bg-gold-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
              >
                Next
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Discrete Slide Marker Navigation (WCAG 2.5.8 target size + non-color active indicator) */}
            <nav aria-label="Choose a slide" className="flex flex-wrap items-center justify-center gap-1.5">
              {slides.map((slide, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    aria-label={`Slide ${idx + 1} of ${totalSlides}: ${slide.shortTitle}`}
                    onClick={() => goToSlide(idx, true)}
                    className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-full cursor-pointer touch-manipulation"
                  >
                    <span
                      aria-hidden="true"
                      className={`block rounded-full transition-all ${
                        isActive
                          ? 'w-7 h-2.5 bg-gold-300 ring-2 ring-white'
                          : 'w-2.5 h-2.5 bg-white/40 hover:bg-white/75'
                      }`}
                    />
                  </button>
                );
              })}
            </nav>

            <p className="text-xs text-navy-100/80 tabular-nums font-semibold">
              Slide {currentIndex + 1} / {totalSlides}
            </p>
          </div>
        </section>
      </main>

      {/* Native <dialog> Slide Overview Grid */}
      <dialog
        ref={overviewDialogRef}
        aria-labelledby="slide-overview-heading"
        {...({ closedby: 'any' } as Record<string, string>)}
        className="w-[min(94vw,54rem)] max-h-[88dvh] rounded-xl p-0 shadow-2xl border border-gold-400/40 bg-parchment-50 m-auto overflow-hidden"
      >
        <div className="flex flex-col max-h-[88dvh]">
          <div className="flex items-center justify-between gap-4 px-6 py-4 bg-navy-900 text-white">
            <div>
              <h2 id="slide-overview-heading" className="font-serif text-xl font-bold text-white">
                Presentation Overview ({totalSlides} Slides)
              </h2>
              <p className="text-xs text-gold-300 mt-0.5">
                Select any slide to jump directly to it
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOverviewOpen(false)}
              aria-label="Close slide overview"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-white/25 text-white hover:bg-white/15 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <ol className="p-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 overflow-y-auto list-none m-0">
            {slides.map((slide, idx) => {
              const isCurrent = idx === currentIndex;
              return (
                <li key={slide.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewOpen(false);
                      goToSlide(idx, true);
                    }}
                    className={`w-full text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-navy-900 text-white border-gold-400 ring-2 ring-gold-400'
                        : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-bold uppercase tracking-wider tabular-nums ${
                        isCurrent ? 'text-gold-300' : 'text-bronze-800'
                      }`}
                    >
                      Slide {idx + 1} · {slide.kicker}
                    </p>
                    <p
                      className={`font-serif text-base font-bold mt-1 ${
                        isCurrent ? 'text-white' : 'text-navy-900'
                      }`}
                    >
                      {slide.shortTitle}
                    </p>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </dialog>
    </div>
  );
}
