export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Parse a YYYY-MM-DD date string in local calendar terms without UTC timezone shift,
 * or parse a full ISO timestamp cleanly in the viewer's local timezone.
 */
export function parseLocalDate(isoDate: string): Date {
  if (!isoDate) return new Date(NaN);
  if (isoDate.includes('T') || isoDate.includes(' ')) {
    const parsed = new Date(isoDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function formatLongDate(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  return new Intl.DateTimeFormat('en-CA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}

export function formatShortDate(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatMonthYear(year: number, month: number): string {
  const name = MONTH_NAMES[month - 1] ?? `Month ${month}`;
  return `${name} ${year}`;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Generates an RFC 5545 .ics calendar file string for one or more club meetings.
 */
function buildVEventLines(meeting: {
  meeting_date: string;
  title: string;
  location_name: string;
  location_address: string;
  speaker_name?: string | null;
  speaker_topic?: string | null;
  notes?: string | null;
}): string[] {
  const compact = meeting.meeting_date.replaceAll('-', '');
  const details = [
    meeting.speaker_topic && meeting.speaker_topic !== '[TBD]'
      ? `Presentation: ${meeting.speaker_topic}${meeting.speaker_name && meeting.speaker_name !== '[TBD]' ? ` by ${meeting.speaker_name}` : ''}`
      : null,
    meeting.notes || null,
    'Manitoba Coin Club Incorporated (MCC) — https://manitobacoinclub.org',
  ]
    .filter(Boolean)
    .join('\\n');

  return [
    'BEGIN:VEVENT',
    `UID:mcc-meeting-${compact}@manitobacoinclub.org`,
    `DTSTART;TZID=America/Winnipeg:${compact}T140000`,
    `DTEND;TZID=America/Winnipeg:${compact}T163000`,
    `SUMMARY:Manitoba Coin Club — ${meeting.title}`,
    `LOCATION:${meeting.location_name}, ${meeting.location_address}`,
    `DESCRIPTION:${details}`,
    'END:VEVENT',
  ];
}

export function buildMeetingIcs(meeting: {
  meeting_date: string;
  title: string;
  location_name: string;
  location_address: string;
  speaker_name?: string | null;
  speaker_topic?: string | null;
  notes?: string | null;
}): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Manitoba Coin Club Inc.//Website//EN',
    'X-WR-CALNAME:Manitoba Coin Club Meetings',
    ...buildVEventLines(meeting),
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildMeetingsSeriesIcs(
  meetings: Array<{
    meeting_date: string;
    title: string;
    location_name: string;
    location_address: string;
    speaker_name?: string | null;
    speaker_topic?: string | null;
    notes?: string | null;
    is_cancelled?: boolean;
  }>,
  calendarName = 'Manitoba Coin Club Meetings'
): string {
  const active = meetings.filter((m) => !m.is_cancelled);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Manitoba Coin Club Inc.//Website//EN',
    `X-WR-CALNAME:${calendarName}`,
    ...active.flatMap((m) => buildVEventLines(m)),
    'END:VCALENDAR',
  ].join('\r\n');
}
