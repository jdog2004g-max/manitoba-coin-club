import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Download, FileText, MapPin, Megaphone, Sparkles } from 'lucide-react';
import {
  CLUB_INFO,
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_COIN_SHOW,
  DEFAULT_MEETINGS,
} from '@/data/clubData';
import { buildMeetingIcs, formatLongDate, getTodayIsoLocal } from '@/lib/dates';
import { withBase } from '@/lib/paths';
import {
  getSupabaseClient,
  isSafeResourceUrl,
  type Announcement,
  type ClubEvent,
  type Meeting,
} from '@/lib/supabase';

export default function LiveHomeHighlights() {
  const [meetings, setMeetings] = useState<Meeting[]>(DEFAULT_MEETINGS);
  const [featuredShow, setFeaturedShow] = useState<ClubEvent | null>(DEFAULT_COIN_SHOW);
  const [announcements, setAnnouncements] = useState<Announcement[]>(DEFAULT_ANNOUNCEMENTS);
  const [liveSynced, setLiveSynced] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    const today = getTodayIsoLocal();

    async function load() {
      const [meetingsRes, eventsRes, announcementsRes] = await Promise.all([
        supabase!
          .from('meetings')
          .select('*')
          .eq('is_published', true)
          .gte('meeting_date', today)
          .order('meeting_date', { ascending: true })
          .limit(6),
        supabase!
          .from('events')
          .select('*')
          .eq('is_published', true)
          .eq('is_featured', true)
          .order('start_date', { ascending: true, nullsFirst: false })
          .limit(1),
        supabase!
          .from('announcements')
          .select('*')
          .eq('audience', 'public')
          .eq('is_published', true)
          .order('is_pinned', { ascending: false })
          .order('published_at', { ascending: false })
          .limit(3),
      ]);

      if (cancelled) return;

      if (!meetingsRes.error && meetingsRes.data && meetingsRes.data.length > 0) {
        setMeetings(meetingsRes.data as Meeting[]);
      }
      if (!eventsRes.error && eventsRes.data && eventsRes.data.length > 0) {
        setFeaturedShow(eventsRes.data[0] as ClubEvent);
      }
      if (!announcementsRes.error && announcementsRes.data) {
        setAnnouncements(announcementsRes.data as Announcement[]);
      }
      setLiveSynced(true);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const nextMeeting = useMemo(() => {
    const today = getTodayIsoLocal();
    const upcoming = meetings.filter((m) => m.meeting_date >= today && !m.is_cancelled);
    return upcoming[0] ?? meetings[0] ?? null;
  }, [meetings]);

  function handleDownloadIcs() {
    if (!nextMeeting) return;
    const ics = buildMeetingIcs(nextMeeting);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcc-meeting-${nextMeeting.meeting_date}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 sm:-mt-14 relative z-10 space-y-8">
      <div className="grid gap-6 lg:grid-cols-12 items-stretch">
        {/* Next Meeting Highlight Card */}
        <article className="lg:col-span-7 archival-card p-6 sm:p-8 border-t-4 border-t-bronze-700 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-bronze-800 bg-gold-100 px-3 py-1 rounded-full">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                Next Monthly Meeting
              </span>
              <span className="text-xs font-medium text-ink-600">
                {liveSynced ? 'Live club calendar' : 'Scheduled · Sept – June'}
              </span>
            </div>

            {nextMeeting ? (
              <>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
                  {formatLongDate(nextMeeting.meeting_date)}
                </h2>
                <p className="mt-1 text-base font-semibold text-bronze-700">
                  {nextMeeting.title}
                </p>

                <dl className="mt-5 grid gap-3 sm:grid-cols-2 text-sm sm:text-base">
                  <div className="flex items-start gap-2.5 bg-parchment-50 p-3.5 rounded-md border border-parchment-200">
                    <Clock className="w-5 h-5 text-bronze-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
                        Start Time
                      </dt>
                      <dd className="font-semibold text-navy-900 tabular-nums mt-0.5">
                        {nextMeeting.start_time}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 bg-parchment-50 p-3.5 rounded-md border border-parchment-200">
                    <MapPin className="w-5 h-5 text-bronze-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-ink-600">
                        Location
                      </dt>
                      <dd className="font-semibold text-navy-900 mt-0.5">
                        {nextMeeting.location_name}
                      </dd>
                      <dd className="text-xs text-ink-600">{nextMeeting.location_address}</dd>
                    </div>
                  </div>
                </dl>

                {nextMeeting.speaker_topic && nextMeeting.speaker_topic !== '[TBD]' && (
                  <p className="mt-4 text-sm text-ink-700 bg-navy-50 px-4 py-2.5 rounded border border-navy-100">
                    <strong className="text-navy-900">Featured Program:</strong>{' '}
                    {nextMeeting.speaker_topic}
                    {nextMeeting.speaker_name && nextMeeting.speaker_name !== '[TBD]'
                      ? ` — ${nextMeeting.speaker_name}`
                      : ''}
                  </p>
                )}

                {nextMeeting.notes && (
                  <p className="mt-4 text-sm text-ink-700 leading-relaxed">{nextMeeting.notes}</p>
                )}
              </>
            ) : (
              <p className="text-ink-700">
                Regular meetings are held on the second Saturday of each month (September through
                June) at 2:00 PM at the Winnipeg Royal Canadian Mint.
              </p>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-parchment-200 flex flex-wrap items-center gap-3">
            <a
              href={withBase('/meetings')}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 no-underline transition-colors"
            >
              Full Schedule &amp; Guest Info
            </a>
            {nextMeeting && (
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-md border border-navy-900/25 bg-white text-navy-900 font-semibold text-sm hover:bg-parchment-100 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Add to Calendar (.ics)
              </button>
            )}
            <a
              href={CLUB_INFO.meetingVenueMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] px-2 text-sm font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4"
            >
              Directions to Mint
            </a>
          </div>
        </article>

        {/* Upcoming Coin Show Banner Card */}
        <article className="lg:col-span-5 bg-navy-900 text-white rounded-[0.625rem] p-6 sm:p-8 border border-gold-400/40 shadow-lg flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-navy-950 bg-gold-300 px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Annual Coin Show
            </span>

            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white mt-4">
              {featuredShow?.title ?? DEFAULT_COIN_SHOW.title}
            </h2>

            <p className="mt-2 inline-block text-sm font-semibold text-gold-300 bg-white/10 px-3 py-1 rounded">
              {featuredShow?.date_label ?? DEFAULT_COIN_SHOW.date_label}
            </p>

            <p className="mt-4 text-sm sm:text-base text-navy-100/90 leading-relaxed">
              {featuredShow?.description ?? DEFAULT_COIN_SHOW.description}
            </p>

            <dl className="mt-5 space-y-2 text-sm border-t border-white/15 pt-4">
              <div className="flex gap-2">
                <dt className="font-semibold text-gold-300 shrink-0">Venue:</dt>
                <dd className="text-navy-100">
                  {featuredShow?.venue_name ?? CLUB_INFO.showVenueName}
                  {featuredShow?.venue_address ? `, ${featuredShow.venue_address}` : ''}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-semibold text-gold-300 shrink-0">Admission:</dt>
                <dd className="text-navy-100">
                  {featuredShow?.admission_info ?? DEFAULT_COIN_SHOW.admission_info}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 pt-4 border-t border-white/15 flex flex-wrap items-center gap-3">
            <a
              href={withBase('/meetings#coin-show')}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-md bg-gold-400 text-navy-950 font-bold text-sm hover:bg-gold-300 no-underline transition-colors"
            >
              Show &amp; Dealer Details
            </a>
            {featuredShow?.poster_url && isSafeResourceUrl(featuredShow.poster_url) && (
              <a
                href={featuredShow.poster_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 justify-center min-h-[44px] px-4 py-2.5 rounded-md border border-gold-300/70 text-gold-100 font-semibold text-sm hover:bg-white/10 no-underline transition-colors"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                View Show Poster
              </a>
            )}
          </div>
        </article>
      </div>

      {/* Pinned & Recent Public Announcements */}
      {announcements.length > 0 && (
        <div className="archival-card p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Megaphone className="w-5 h-5 text-bronze-700" aria-hidden="true" />
            <h2 className="font-serif text-xl font-bold text-navy-900">Club Announcements</h2>
          </div>
          <ul className="divide-y divide-parchment-200 list-none p-0 m-0">
            {announcements.map((item) => (
              <li key={item.id} className="py-3 first:pt-1 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-lg font-semibold text-navy-900">{item.title}</h3>
                  {item.is_pinned && (
                    <span className="text-xs font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-2 py-0.5 rounded">
                      Pinned
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm sm:text-base text-ink-700 leading-relaxed">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
