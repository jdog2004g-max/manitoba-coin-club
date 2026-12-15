import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { withBase } from '@/lib/paths';
import { getSupabaseClient, invokeEdgeFunction, type InquiryType } from '@/lib/supabase';

const TOPIC_OPTIONS: Array<{ value: InquiryType; label: string }> = [
  { value: 'general', label: 'General Club Question' },
  { value: 'membership', label: 'Membership, Renewal or e-Transfer' },
  { value: 'dealer_table', label: 'Dealer Table Request (Annual Coin Show)' },
  { value: 'coin_show', label: 'Annual Coin Show General Inquiry' },
  { value: 'appraisal', label: 'Coin Identification / Appraisal Inquiry' },
  { value: 'other', label: 'Other' },
];

const VALID_TOPICS = new Set<InquiryType>([
  'general',
  'membership',
  'dealer_table',
  'coin_show',
  'appraisal',
  'other',
]);

export default function ContactInquiryForm() {
  const [inquiryType, setInquiryType] = useState<InquiryType>('general');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const loadedAtRef = useRef<number>(Date.now());
  const headingId = useId();
  const topicId = useId();
  const nameId = useId();
  const emailId = useId();
  const subjectId = useId();
  const messageId = useId();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const topicParam = params.get('topic') as InquiryType | null;
    if (topicParam && VALID_TOPICS.has(topicParam)) {
      setInquiryType(topicParam);
      if (topicParam === 'dealer_table') {
        setSubject('Annual Coin Show — Dealer Table Request');
      }
    }
  }, []);

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    // Silent anti-spam honeypot check
    if (honeypot.trim().length > 0) {
      setSubmitted(true);
      return;
    }

    // Minimal bot-speed guard (1.5 seconds)
    if (Date.now() - loadedAtRef.current < 1500) {
      setErrorMsg('Please take a moment to review your message and submit again.');
      return;
    }

    const trimmedName = senderName.trim();
    const trimmedEmail = senderEmail.trim();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      document.getElementById(nameId)?.focus();
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address so we can reply to you.');
      document.getElementById(emailId)?.focus();
      return;
    }
    if (trimmedSubject.length < 2) {
      setErrorMsg('Please enter a short subject line.');
      document.getElementById(subjectId)?.focus();
      return;
    }
    if (trimmedMessage.length < 10) {
      setErrorMsg('Please enter a message of at least 10 characters.');
      document.getElementById(messageId)?.focus();
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg('Online form is temporarily unavailable. Please email president@manitobacoinclub.org directly.');
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from('inquiries').insert({
      inquiry_type: inquiryType,
      sender_name: trimmedName,
      sender_email: trimmedEmail,
      subject: trimmedSubject,
      message: trimmedMessage,
      status: 'new',
      admin_notes: null,
    });
    setSubmitting(false);

    if (error) {
      setErrorMsg(
        `We could not submit your message right now (${error.message}). You can also email president@manitobacoinclub.org directly.`
      );
      return;
    }

    // Fire-and-forget admin alert email
    invokeEdgeFunction(supabase, 'send-club-email', {
      action: 'new_inquiry',
      senderEmail: trimmedEmail,
      subject: trimmedSubject,
    }).catch(() => {});

    setSubmitted(true);
    setSenderName('');
    setSenderEmail('');
    setSubject('');
    setMessage('');
  }

  return (
    <section
      aria-labelledby={headingId}
      className="archival-card p-6 sm:p-8 border-t-4 border-t-bronze-700"
    >
      <div className="flex items-center gap-2 text-bronze-800 mb-1.5">
        <Mail className="w-5 h-5" aria-hidden="true" />
        <span className="text-xs font-bold uppercase tracking-[0.14em]">
          Direct Club Inquiry Form
        </span>
      </div>
      <h3 id={headingId} className="font-serif text-2xl font-bold text-navy-900">
        Send a Message to the Manitoba Coin Club
      </h3>
      <p className="mt-1.5 text-sm sm:text-base text-ink-700">
        No email app needed—messages go straight to the Executive Board inbox in our Admin Portal.
        We do not share your email address with third parties.
      </p>

      {submitted ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-6 p-6 rounded-lg bg-mint-100 border border-mint-700/30 space-y-3"
        >
          <div className="flex items-center gap-2.5 text-mint-700 font-bold text-lg font-serif">
            <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
            Message Received — Thank You!
          </div>
          <p className="text-sm sm:text-base text-ink-900 leading-relaxed">
            Your inquiry has been delivered to the Manitoba Coin Club Executive Board. A volunteer
            officer will reply to your email address shortly.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              loadedAtRef.current = Date.now();
            }}
            className="min-h-[44px] px-4 py-2 rounded-md border border-mint-700/40 bg-white text-navy-900 font-semibold text-sm hover:bg-parchment-50 cursor-pointer"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5" aria-labelledby={headingId}>
          {errorMsg && (
            <div
              role="alert"
              className="p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-sm text-crimson-700 font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Anti-spam honeypot hidden from both visual users and assistive tech */}
          <div className="visually-hidden" aria-hidden="true">
            <label htmlFor="mcc-contact-website">Leave this field empty</label>
            <input
              id="mcc-contact-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={nameId} className="block text-sm font-bold text-navy-900">
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id={nameId}
                name="sender_name"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={emailId} className="block text-sm font-bold text-navy-900">
                Email Address <span aria-hidden="true">*</span>
              </label>
              <input
                id={emailId}
                name="sender_email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={topicId} className="block text-sm font-bold text-navy-900">
                Topic
              </label>
              <select
                id={topicId}
                name="inquiry_type"
                value={inquiryType}
                onChange={(e) => setInquiryType(e.target.value as InquiryType)}
                className="w-full"
              >
                {TOPIC_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={subjectId} className="block text-sm font-bold text-navy-900">
                Subject <span aria-hidden="true">*</span>
              </label>
              <input
                id={subjectId}
                name="subject"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief subject of your inquiry"
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={messageId} className="block text-sm font-bold text-navy-900">
                Message <span aria-hidden="true">*</span>
              </label>
              <span className="text-xs text-ink-500 tabular-nums" aria-live="off">
                {message.length} / 2000
              </span>
            </div>
            <p id={`${messageId}-hint`} className="text-xs text-ink-600">
              {inquiryType === 'dealer_table'
                ? 'Please include your business/dealer name, number of 8-foot tables requested, main specialties (e.g., Canadian Silver, Banknotes, World, Supplies), and preferred phone/email.'
                : 'Include details about your question, meeting visit, or coin inquiry (at least 10 characters).'}
            </p>
            <textarea
              id={messageId}
              name="message"
              rows={5}
              required
              minLength={10}
              maxLength={2000}
              aria-describedby={`${messageId}-hint`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-base hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Sending Message…' : 'Send Message'}
            </button>
            <p className="text-xs text-ink-600">
              Handled in accordance with our{' '}
              <a
                href={withBase('/privacy')}
                className="text-bronze-800 font-semibold underline underline-offset-4 hover:text-navy-900"
              >
                Privacy Policy
              </a>
              . Prefer postal mail? Send correspondence to our Winnipeg P.O. Box above.
            </p>
          </div>
        </form>
      )}
    </section>
  );
}
