import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { CLUB_INFO } from '@/data/clubData';
import { useClubDetails } from '@/lib/clubDetails';
import {
  getSupabaseClient,
  invokeEdgeFunction,
  isSupabaseConfigured,
  type MembershipApplicationTier,
  type MembershipApplicationType,
  type MembershipPaymentMethod,
} from '@/lib/supabase';

const VALID_TIERS: readonly MembershipApplicationTier[] = ['Youth', 'Regular', 'Family', 'Corporate'];

export default function MembershipApplicationForm() {
  const clubDetails = useClubDetails();
  const mountedAt = useRef<number>(Date.now());

  const [appType, setAppType] = useState<MembershipApplicationType>('new');
  const [tierName, setTierName] = useState<MembershipApplicationTier>('Regular');
  const [fullName, setFullName] = useState('');
  const [householdNames, setHouseholdNames] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [cityProvince, setCityProvince] = useState('Winnipeg, MB');
  const [existingUsername, setExistingUsername] = useState('');
  const [deliveryPref, setDeliveryPref] = useState<'digital' | 'postal'>('digital');
  const [paymentMethod, setPaymentMethod] = useState<MembershipPaymentMethod>('etransfer');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    type: MembershipApplicationType;
    tier: MembershipApplicationTier;
    amount: number;
    method: MembershipPaymentMethod;
  } | null>(null);

  const headingId = useId();
  const nameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const cityId = useId();
  const householdId = useId();
  const usernameId = useId();
  const refId = useId();
  const notesId = useId();

  const tierOptions = clubDetails.membership_tiers.filter((t) =>
    VALID_TIERS.includes(t.name as MembershipApplicationTier)
  );
  const selectedTierObj =
    tierOptions.find((t) => t.name === tierName) ??
    tierOptions[0] ?? { name: 'Regular', priceCad: 15 };

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (honeypot.trim().length > 0 || Date.now() - mountedAt.current < 1500) {
      setError('Please take a moment before submitting your application.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured) {
      setError('Online applications are temporarily unavailable. Please use the printable PDF or email the Treasurer.');
      return;
    }

    setSubmitting(true);
    const trimmedEmail = email.trim().toLowerCase();
    const { error: insertErr } = await supabase
      .from('membership_applications')
      .insert({
        application_type: appType,
        membership_tier: tierName,
        dues_amount_cad: selectedTierObj.priceCad,
        full_name: fullName.trim(),
        household_names: tierName === 'Family' ? householdNames.trim() || null : null,
        email: trimmedEmail,
        phone: phone.trim() || null,
        city_province: cityProvince.trim() || null,
        delivery_preference: deliveryPref,
        payment_method: paymentMethod,
        payment_reference: paymentRef.trim() || null,
        existing_username:
          appType === 'renewal' && existingUsername.trim()
            ? existingUsername.trim().replace(/^@+/, '').toLowerCase()
            : null,
        notes: notes.trim() || null,
        status: 'submitted',
      });

    if (insertErr) {
      setSubmitting(false);
      setError(insertErr.message);
      return;
    }

    await invokeEdgeFunction(supabase, 'send-club-email', {
      action: 'new_membership_application',
      email: trimmedEmail,
    }).catch(() => {});

    setSubmitting(false);
    setSubmittedInfo({
      type: appType,
      tier: tierName,
      amount: selectedTierObj.priceCad,
      method: paymentMethod,
    });
    setFullName('');
    setHouseholdNames('');
    setEmail('');
    setPhone('');
    setExistingUsername('');
    setPaymentRef('');
    setNotes('');
  }

  return (
    <section
      id="apply-online"
      aria-labelledby={headingId}
      className="archival-card p-6 sm:p-8 border-t-4 border-t-gold-400 scroll-mt-24 space-y-5"
    >
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
          Fast Online Submission
        </p>
        <h2 id={headingId} className="font-serif text-2xl sm:text-3xl font-bold text-navy-900 mt-1">
          Apply or Renew Online
        </h2>
        <p className="mt-1 text-ink-700 text-sm sm:text-base">
          Submit your membership details straight to the MCC Treasurer—no printing or mailing
          required (printable PDF remains available above if you prefer).
        </p>
      </div>

      {submittedInfo && (
        <div
          role="status"
          aria-live="polite"
          className="p-5 rounded-md bg-mint-100 border border-mint-700/35 text-mint-700 space-y-2"
        >
          <p className="font-bold flex items-center gap-2 text-base">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            {submittedInfo.type === 'renewal' ? 'Renewal Received!' : 'Application Received!'}
          </p>
          <p className="text-sm text-ink-900 leading-relaxed">
            Thank you for submitting your <strong>{submittedInfo.tier}</strong>{' '}
            {submittedInfo.type === 'renewal' ? 'renewal' : 'application'} (
            <strong className="tabular-nums">${submittedInfo.amount} CAD</strong>). The MCC
            Treasurer has been notified.
          </p>
          {submittedInfo.method === 'etransfer' && (
            <p className="text-sm text-ink-900">
              <strong>Next step (Interac e-Transfer):</strong> Send{' '}
              <strong>${submittedInfo.amount} CAD</strong> to{' '}
              <strong>{CLUB_INFO.emails.treasurer}</strong> and include your name in the transfer
              memo.
            </p>
          )}
          {submittedInfo.method === 'cheque_mail' && (
            <p className="text-sm text-ink-900">
              <strong>Next step (Cheque / Money Order):</strong> Mail payable to “Manitoba Coin Club
              Inc.” to {CLUB_INFO.postalAddress}.
            </p>
          )}
          {submittedInfo.method === 'in_person' && (
            <p className="text-sm text-ink-900">
              <strong>Next step (In Person):</strong> Bring cash, cheque, or money order to our next
              monthly meeting at the Winnipeg Royal Canadian Mint.
            </p>
          )}
          <button
            type="button"
            onClick={() => setSubmittedInfo(null)}
            className="text-xs font-bold underline cursor-pointer text-navy-900"
          >
            Submit another application or renewal
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-md bg-crimson-100 border border-crimson-700/40 text-crimson-700 text-sm font-medium"
        >
          {error}
        </div>
      )}

      {!submittedInfo && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Honeypot */}
          <div className="visually-hidden" aria-hidden="true">
            <label htmlFor="mcc-app-website">Leave blank</label>
            <input
              id="mcc-app-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="space-y-2">
              <legend className="text-sm font-bold text-navy-900">Application Type</legend>
              <div className="flex flex-wrap gap-2.5">
                {(
                  [
                    { value: 'new', label: 'New Membership' },
                    { value: 'renewal', label: 'Annual Renewal' },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md border text-sm font-semibold cursor-pointer ${
                      appType === opt.value
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
                    }`}
                  >
                    <input
                      type="radio"
                      name="appType"
                      value={opt.value}
                      checked={appType === opt.value}
                      onChange={() => setAppType(opt.value)}
                      className="sr-only"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="app-tier" className="block text-sm font-bold text-navy-900 mb-1">
                Membership Tier (CAD / year)
              </label>
              <select
                id="app-tier"
                value={tierName}
                onChange={(e) => setTierName(e.target.value as MembershipApplicationTier)}
                className="w-full"
              >
                {VALID_TIERS.map((t) => {
                  const found = tierOptions.find((o) => o.name === t);
                  const price = found ? found.priceCad : 15;
                  return (
                    <option key={t} value={t}>
                      {t} — ${price} CAD / year
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={nameId} className="block text-sm font-bold text-navy-900 mb-1">
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id={nameId}
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor={emailId} className="block text-sm font-bold text-navy-900 mb-1">
                Email Address <span aria-hidden="true">*</span>
              </label>
              <input
                id={emailId}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full"
              />
            </div>
          </div>

          {tierName === 'Family' && (
            <div>
              <label htmlFor={householdId} className="block text-sm font-bold text-navy-900 mb-1">
                Additional Family / Household Member Names
              </label>
              <input
                id={householdId}
                type="text"
                maxLength={240}
                value={householdNames}
                onChange={(e) => setHouseholdNames(e.target.value)}
                placeholder="Names of spouse/children included under Family membership"
                className="w-full"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={phoneId} className="block text-sm font-bold text-navy-900 mb-1">
                Phone (optional)
              </label>
              <input
                id={phoneId}
                type="text"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="204-555-0100"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor={cityId} className="block text-sm font-bold text-navy-900 mb-1">
                City / Province
              </label>
              <input
                id={cityId}
                type="text"
                maxLength={80}
                value={cityProvince}
                onChange={(e) => setCityProvince(e.target.value)}
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="app-delivery" className="block text-sm font-bold text-navy-900 mb-1">
                Newsletter Delivery
              </label>
              <select
                id="app-delivery"
                value={deliveryPref}
                onChange={(e) => setDeliveryPref(e.target.value as 'digital' | 'postal')}
                className="w-full"
              >
                <option value="digital">Digital (Email / Members Area)</option>
                <option value="postal">Postal Mail (Printed Copy)</option>
              </select>
            </div>
          </div>

          {appType === 'renewal' && (
            <div>
              <label htmlFor={usernameId} className="block text-sm font-bold text-navy-900 mb-1">
                Existing Members Area Username (optional)
              </label>
              <input
                id={usernameId}
                type="text"
                maxLength={40}
                value={existingUsername}
                onChange={(e) => setExistingUsername(e.target.value)}
                placeholder="e.g., jsmith"
                className="w-full"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="app-payment" className="block text-sm font-bold text-navy-900 mb-1">
                Payment Method (${selectedTierObj.priceCad} CAD)
              </label>
              <select
                id="app-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as MembershipPaymentMethod)}
                className="w-full"
              >
                <option value="etransfer">Interac e-Transfer ({CLUB_INFO.emails.treasurer})</option>
                <option value="in_person">In Person at Next Monthly Meeting</option>
                <option value="cheque_mail">Cheque / Money Order by Mail</option>
              </select>
            </div>

            <div>
              <label htmlFor={refId} className="block text-sm font-bold text-navy-900 mb-1">
                e-Transfer Memo / Reference (optional)
              </label>
              <input
                id={refId}
                type="text"
                maxLength={100}
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g., Sent Dec 29 from Jane Doe"
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor={notesId} className="block text-sm font-bold text-navy-900 mb-1">
              Collecting Interests or Notes (optional)
            </label>
            <textarea
              id={notesId}
              rows={2}
              maxLength={600}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Canadian decimal coins, Manitoba tokens, banknotes…"
              className="w-full"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-md bg-navy-900 text-white font-bold text-sm hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting
              ? 'Submitting…'
              : appType === 'renewal'
                ? `Submit Renewal ($${selectedTierObj.priceCad} CAD)`
                : `Submit Membership Application ($${selectedTierObj.priceCad} CAD)`}
          </button>
        </form>
      )}
    </section>
  );
}
