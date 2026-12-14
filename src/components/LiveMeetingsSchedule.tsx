import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Download, ExternalLink, FileText, MapPin, Printer, Sparkles } from 'lucide-react';
import { CLUB_INFO, DEFAULT_COIN_SHOW, DEFAULT_MEETINGS } from '@/data/clubData';
import { useClubDetails } from '@/lib/clubDetails';
import {
  buildMeetingIcs,
  buildMeetingsSeriesIcs,
  formatLongDate,
  getTodayIsoLocal,
} from '@/lib/dates';
import {
  getSupabaseClient,
  isSafeResourceUrl,
  type ClubEvent,
  type Meeting,
} from '@/lib/supabase';

export default function LiveMeetingsSchedule() {
  const [meetings, setMeetings] = useState<Meeting[]>(DEFAULT_MEETINGS);
  const [events, setEvents] = useState<ClubEvent[]>([DEFAULT_COIN_SHOW]);
  const [showPast, setShowPast] = useState(false);
  const clubDetails = useClubDetails();

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    async function load() {
      const [meetingsRes, eventsRes] = await Promise.all([
        supabase!
          .from('meetings')
          .select('*')
          .eq('is_published', true)
          .order('meeting_date', { ascending: true }),
        supabase!
          .from('events')
          .select('*')
          .eq('is_published', true)
          .order('is_featured', { ascending: false })
          .order('start_date', { ascending: true, nullsFirst: false }),
      ]);

      if (cancelled) return;
      if (!meetingsRes.error && meetingsRes.data && meetingsRes.data.length > 0) {
        setMeetings(meetingsRes.data as Meeting[]);
      }
      if (!eventsRes.error && eventsRes.data && eventsRes.data.length > 0) {
        setEvents(eventsRes.data as ClubEvent[]);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const today = getTodayIsoLocal();

  const { visibleMeetings, upcomingMeetings, nextMeetingId, pastCount, calendarYearLabel } = useMemo(() => {
    const upcoming = meetings.filter((m) => m.meeting_date >= today);
    const past = meetings.filter((m) => m.meeting_date < today);
    const next = upcoming.find((m) => !m.is_cancelled);
    const list = showPast ? meetings : upcoming.length > 0 ? upcoming : meetings;
    const firstYear = (upcoming[0] ?? meetings[0])?.meeting_date.slice(0, 4) ?? '2027';
    return {
      visibleMeetings: list,
      upcomingMeetings: upcoming.length > 0 ? upcoming : meetings,
      nextMeetingId: next?.id ?? null,
      pastCount: past.length,
      calendarYearLabel: firstYear,
    };
  }, [meetings, showPast, today]);

  function triggerIcsDownload(icsContent: string, filename: string) {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadSingleIcs(meeting: Meeting) {
    triggerIcsDownload(buildMeetingIcs(meeting), `mcc-meeting-${meeting.meeting_date}.ics`);
  }

  function downloadFullSeriesIcs() {
    const active = upcomingMeetings.filter((m) => !m.is_cancelled);
    if (active.length === 0) return;
    triggerIcsDownload(
      buildMeetingsSeriesIcs(active, `Manitoba Coin Club ${calendarYearLabel} Meetings`),
      `mcc-meetings-${calendarYearLabel}.ics`
    );
  }

  const hasShowPhoto = Boolean(
    clubDetails.show_photo_url && isSafeResourceUrl(clubDetails.show_photo_url)
  );

  return (
    <div className="space-y-12">
      {/* Upcoming Meetings Table */}
      <section aria-labelledby="schedule-heading">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h2 id="schedule-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
              Upcoming Meeting Calendar
            </h2>
            <p className="text-ink-700 mt-1">
              Second Saturday of every month at 2:00 PM Central · Summer break in July &amp; August.
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={downloadFullSeriesIcs}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Download {calendarYearLabel} Calendar (.ics)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print Schedule
            </button>
            {pastCount > 0 && (
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                aria-pressed={showPast}
                className="min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
              >
                {showPast ? 'Hide Past Meetings' : `Show Past (${pastCount})`}
              </button>
            )}
          </div>
        </div>

        <div className="archival-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <caption className="visually-hidden">
                Manitoba Coin Club scheduled monthly meetings at the Winnipeg Royal Canadian Mint
              </caption>
              <thead>
                <tr className="bg-navy-900 text-white text-xs uppercase tracking-wider">
                  <th scope="col" className="py-3.5 px-4 font-semibold">Date</th>
                  <th scope="col" className="py-3.5 px-4 font-semibold">Time</th>
                  <th scope="col" className="py-3.5 px-4 font-semibold">Meeting &amp; Program</th>
                  <th scope="col" className="py-3.5 px-4 font-semibold">Venue</th>
                  <th scope="col" className="no-print py-3.5 px-4 font-semibold text-right">Calendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-parchment-200 text-sm sm:text-base">
                {visibleMeetings.map((meeting) => {
                  const isNext = meeting.id === nextMeetingId;
                  return (
                    <tr
                      key={meeting.id}
                      className={
                        meeting.is_cancelled
                          ? 'bg-crimson-100/40'
                          : isNext
                            ? 'bg-gold-100/55'
                            : 'bg-white hover:bg-parchment-50'
                      }
                    >
                      <th scope="row" className="py-4 px-4 font-semibold text-navy-900 whitespace-nowrap align-top">
                        <div className="tabular-nums">{formatLongDate(meeting.meeting_date)}</div>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {isNext && (
                            <span className="inline-block text-xs font-bold uppercase tracking-wider bg-mint-100 text-mint-700 px-2 py-0.5 rounded">
                              Next Meeting
                            </span>
                          )}
                          {meeting.is_cancelled && (
                            <span className="inline-block text-xs font-bold uppercase tracking-wider bg-crimson-100 text-crimson-700 px-2 py-0.5 rounded">
                              Cancelled
                            </span>
                          )}
                        </div>
                      </th>
                      <td className="py-4 px-4 whitespace-nowrap text-ink-700 tabular-nums align-top">
                        {meeting.start_time}
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="font-semibold text-navy-900">{meeting.title}</div>
                        {meeting.speaker_topic && (
                          <div className="text-sm text-ink-700 mt-0.5">
                            <span className="font-medium">Program:</span> {meeting.speaker_topic}
                            {meeting.speaker_name && meeting.speaker_name !== '[TBD]'
                              ? ` (${meeting.speaker_name})`
                              : ''}
                          </div>
                        )}
                        {meeting.notes && (
                          <p className="text-xs text-ink-600 mt-1">{meeting.notes}</p>
                        )}
                      </td>
                      <td className="py-4 px-4 text-sm text-ink-700 align-top">
                        <div className="font-medium text-navy-900">{meeting.location_name}</div>
                        <div className="text-xs text-ink-600">{meeting.location_address}</div>
                      </td>
                      <td className="no-print py-4 px-4 text-right align-top">
                        {!meeting.is_cancelled && (
                          <button
                            type="button"
                            onClick={() => downloadSingleIcs(meeting)}
                            aria-label={`Download calendar file for ${meeting.title} on ${formatLongDate(meeting.meeting_date)}`}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded border border-parchment-300 bg-white text-xs font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            .ics
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="bg-parchment-100/75 px-4 py-3 text-sm text-ink-700 border-t border-parchment-200 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-bronze-700 shrink-0" aria-hidden="true" />
            <span>
              <strong>Summer Recess:</strong> No regular monthly meetings are held in{' '}
              <strong>July or August</strong>. Regular meetings resume on the second Saturday of
              September.
            </span>
          </div>
        </div>
      </section>

      {/* Annual Coin Show & Special Events */}
      <section id="coin-show" aria-labelledby="coin-show-heading" className="scroll-mt-24">
        <div className="mb-5">
          <h2 id="coin-show-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Annual Coin Show &amp; Special Events
          </h2>
          <p className="text-ink-700 mt-1">
            Manitoba’s premier gathering for coin, banknote, stamp, and collectible enthusiasts.
          </p>
        </div>

        <div className="space-y-6">
          {events.map((ev) => {
            const hasPosterImage = Boolean(
              ev.poster_image_url && isSafeResourceUrl(ev.poster_image_url)
            );
            const hasPosterPdf = Boolean(ev.poster_url && isSafeResourceUrl(ev.poster_url));

            return (
              <article
                key={ev.id}
                className="archival-card overflow-hidden border-t-4 border-t-navy-900"
              >
                <div className="bg-navy-900 text-white px-6 py-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-gold-300">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {ev.event_type === 'coin_show' ? 'Annual Coin Show' : 'Club Event'}
                    </span>
                    <h3 className="font-serif text-2xl font-bold text-white mt-1">{ev.title}</h3>
                  </div>
                  <span className="inline-block text-sm font-bold text-navy-950 bg-gold-300 px-3.5 py-1.5 rounded-md">
                    {ev.date_label}
                  </span>
                </div>

                <div className="p-6 sm:p-8 grid gap-6 lg:grid-cols-12 items-start">
                  <div className={hasPosterImage ? 'lg:col-span-8 space-y-6' : 'lg:col-span-12 space-y-6'}>
                    {ev.description && (
                      <p className="text-ink-700 text-base leading-relaxed">{ev.description}</p>
                    )}

                    <dl className="grid gap-4 sm:grid-cols-2">
                      <div className="bg-parchment-50 p-4 rounded-md border border-parchment-200">
                        <dt className="text-xs font-bold uppercase tracking-wider text-bronze-800 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4" aria-hidden="true" /> Venue
                        </dt>
                        <dd className="mt-1 font-semibold text-navy-900">{ev.venue_name}</dd>
                        {ev.venue_address && (
                          <dd className="text-sm text-ink-700 mt-0.5">{ev.venue_address}</dd>
                        )}
                        <dd className="no-print mt-2">
                          <a
                            href={CLUB_INFO.showVenueMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-semibold text-bronze-800 hover:text-navy-900 underline underline-offset-4"
                          >
                            Open venue in Google Maps
                          </a>
                        </dd>
                      </div>

                      <div className="bg-parchment-50 p-4 rounded-md border border-parchment-200">
                        <dt className="text-xs font-bold uppercase tracking-wider text-bronze-800 flex items-center gap-1.5">
                          <Clock className="w-4 h-4" aria-hidden="true" /> Hours &amp; Admission
                        </dt>
                        <dd className="mt-1 text-sm text-navy-900 font-medium">
                          {ev.hours_summary || '[TBD]'}
                        </dd>
                        <dd className="mt-2 text-sm text-ink-700">
                          <strong className="text-navy-900">Admission:</strong>{' '}
                          {ev.admission_info || '[TBD]'}
                        </dd>
                      </div>
                    </dl>

                    <div className="bg-navy-50 border border-navy-100 rounded-md p-4 sm:p-5">
                      <h4 className="font-serif text-lg font-bold text-navy-900">
                        Dealer Tables &amp; Bourse Information
                      </h4>
                      <p className="mt-1.5 text-sm sm:text-base text-ink-700 leading-relaxed">
                        {ev.dealer_info ||
                          '[TBD] — Dealer table details will be posted once confirmed.'}
                      </p>
                    </div>

                    {hasPosterPdf && (
                      <div className="no-print pt-1">
                        <a
                          href={ev.poster_url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 no-underline"
                        >
                          <FileText className="w-4 h-4" aria-hidden="true" />
                          View / Download Show Poster (PDF)
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>

                  {hasPosterImage && (
                    <figure className="lg:col-span-4 overflow-hidden rounded-md border border-parchment-200 bg-parchment-50">
                      <img
                        src={ev.poster_image_url!}
                        alt={`${ev.title} official poster`}
                        loading="lazy"
                        className="w-full h-auto object-contain block"
                      />
                      <figcaption className="px-3 py-2 text-xs text-ink-600 text-center border-t border-parchment-200">
                        Official Show Poster
                      </figcaption>
                    </figure>
                  )}
                </div>
              </article>
            );
          })}

          {hasShowPhoto && (
            <figure className="no-print archival-card overflow-hidden">
              <img
                src={clubDetails.show_photo_url}
                alt={clubDetails.show_photo_caption || 'Manitoba Coin Club Coin Show bourse floor'}
                loading="lazy"
                className="w-full max-h-96 object-cover block"
              />
              {clubDetails.show_photo_caption && (
                <figcaption className="px-5 py-3 text-sm text-ink-700 bg-parchment-50 border-t border-parchment-200">
                  {clubDetails.show_photo_caption}
                </figcaption>
              )}
            </figure>
          )}
        </div>
      </section>
    </div>
  );
}
