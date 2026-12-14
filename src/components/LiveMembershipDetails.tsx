import { Download, FileText } from 'lucide-react';
import { resolveMembershipPdfUrl, useClubDetails } from '@/lib/clubDetails';

export default function LiveMembershipDetails() {
  const details = useClubDetails();
  const pdfUrl = resolveMembershipPdfUrl(details);
  const pdfLabel = details.membership_pdf_label || 'Download Membership Application (PDF)';

  return (
    <section aria-labelledby="dues-heading" className="space-y-6">
      <div className="max-w-3xl">
        <h2 id="dues-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
          Annual Membership Tiers (CAD)
        </h2>
        <p className="mt-2 text-ink-700">
          Membership runs on a calendar year (January 1 – December 31) with annual renewals due on
          or before <strong>January 1</strong>. All rates are in Canadian Dollars (CAD).
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {details.membership_tiers.map((tier) => (
          <article
            key={tier.name}
            className={`archival-card p-6 flex flex-col justify-between ${
              tier.highlight ? 'ring-2 ring-bronze-700 bg-white' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-2xl font-bold text-navy-900">{tier.name}</h3>
                {tier.highlight && (
                  <span className="text-xs font-bold uppercase tracking-wider bg-gold-100 text-bronze-800 px-2.5 py-0.5 rounded-full">
                    Most Common
                  </span>
                )}
              </div>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="font-serif text-4xl font-bold text-navy-900 tabular-nums">
                  ${tier.priceCad}
                </span>
                <span className="text-sm font-semibold text-ink-600">CAD / year</span>
              </p>
              <p className="mt-2 text-sm font-semibold text-bronze-800">{tier.eligibility}</p>
              <p className="mt-3 text-sm text-ink-700 leading-relaxed">{tier.detail}</p>
            </div>
          </article>
        ))}
      </div>

      {/* Post Sept-30 Bonus Callout + Self-Hosted / Admin-Uploaded PDF */}
      <div className="bg-gold-100/75 border border-bronze-600/35 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-xl font-bold text-navy-900">
            Joining After September 30? Get the Next Calendar Year Included
          </h3>
          <p className="text-sm sm:text-base text-ink-700 mt-1">
            Per MCC’s official application policy, new members joining after{' '}
            <strong>September 30</strong> are paid in full for both the remainder of the current
            year and the entire following calendar year.
          </p>
        </div>
        <a
          href={pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-2 justify-center min-h-[48px] px-5 py-2.5 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 no-underline"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download Application (PDF)
        </a>
      </div>

      <p className="text-xs text-ink-600 flex items-center gap-1.5">
        <FileText className="w-4 h-4 text-bronze-700 shrink-0" aria-hidden="true" />
        <span>
          Current application document:{' '}
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-bronze-800 font-semibold underline underline-offset-4"
          >
            {pdfLabel}
          </a>{' '}
          (hosted directly by MCC—officers can upload updated editions in the Admin Portal).
        </span>
      </p>
    </section>
  );
}
