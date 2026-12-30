import { useEffect, useId, useRef } from 'react';
import { Printer, X } from 'lucide-react';
import { CLUB_INFO } from '@/data/clubData';
import { useClubDetails } from '@/lib/clubDetails';
import { withBase } from '@/lib/paths';
import {
  getCurrentWinnipegYear,
  isOfficerRole,
  OFFICER_ROLE_LABELS,
  type AppRole,
  type MemberProfile,
} from '@/lib/supabase';

interface MemberCardModalProps {
  open: boolean;
  profile: MemberProfile | null;
  role: AppRole | null;
  onClose: () => void;
}

export default function MemberCardModal({ open, profile, role, onClose }: MemberCardModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const clubDetails = useClubDetails();
  const headingId = useId();
  const currentYear = getCurrentWinnipegYear();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-member-card');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  function handlePrintCard() {
    document.body.classList.add('printing-member-card');
    window.print();
    // Fallback cleanup in case browser does not fire afterprint consistently
    window.setTimeout(() => {
      document.body.classList.remove('printing-member-card');
    }, 1500);
  }

  const paidYear = profile?.dues_paid_through_year ?? null;
  const isOfficer = isOfficerRole(role);
  const isExempt = Boolean(profile?.dues_exempt) || isOfficer;
  const isCurrent = isExempt || (paidYear !== null && paidYear >= currentYear);
  const tierLabel = isOfficer && role
    ? OFFICER_ROLE_LABELS[role]
    : profile?.dues_tier || 'Member';
  const standingText = isExempt
    ? 'Executive / Life Exempt'
    : paidYear
      ? `Paid Through Dec 31, ${paidYear}`
      : 'Renewal Pending';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(94vw,32rem)] rounded-lg p-0 shadow-2xl border border-parchment-300 m-auto overflow-hidden"
    >
      <div className="bg-white">
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-navy-900 text-white">
          <h2 id={headingId} className="font-serif text-xl font-bold text-white">
            Digital Membership Card
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close membership card"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-white/25 text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Card Preview (also printed in CR80 wallet dimensions via print CSS) */}
          <div className="mcc-wallet-card-print-root flex justify-center">
            <div
              className="mcc-wallet-card w-full max-w-[380px] aspect-[1.586/1] rounded-xl overflow-hidden shadow-lg border-2 border-gold-400 bg-navy-950 text-white flex flex-col justify-between p-4 sm:p-5 relative"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 92% 14%, rgba(207,168,79,0.22) 0%, rgba(11,23,38,0) 48%), linear-gradient(135deg, #102136 0%, #0b1726 100%)',
              }}
            >
              {/* Top Band */}
              <div className="flex items-center justify-between gap-3 border-b border-gold-400/40 pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={clubDetails.club_logo_url || withBase('/images/mcc-logo-192.png')}
                    alt="Manitoba Coin Club crest"
                    className="w-10 h-10 rounded-full object-contain bg-white/95 p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-serif text-sm sm:text-base font-bold text-white leading-tight truncate">
                      {CLUB_INFO.shortName}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-gold-300">
                      Est. {CLUB_INFO.foundedYear} · Winnipeg, MB
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                    isCurrent
                      ? 'bg-mint-100 text-mint-700'
                      : 'bg-gold-100 text-bronze-800'
                  }`}
                >
                  {isCurrent ? 'Good Standing' : 'Pending'}
                </span>
              </div>

              {/* Member Identity */}
              <div className="space-y-1 py-2">
                <p className="text-[10px] uppercase tracking-[0.14em] text-navy-100/70">
                  Official Member Card
                </p>
                <p className="font-serif text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                  {profile?.display_name || 'MCC Member'}
                </p>
                <p className="text-xs text-gold-300 font-medium flex flex-wrap items-center gap-x-2">
                  <span>@{profile?.username || 'member'}</span>
                  {profile?.member_number && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Member #{profile.member_number}</span>
                    </>
                  )}
                </p>
              </div>

              {/* Footer Band */}
              <div className="flex items-end justify-between gap-2 pt-2 border-t border-gold-400/30 text-[10px] sm:text-[11px]">
                <div>
                  <span className="block text-navy-100/65 uppercase tracking-wider">Category</span>
                  <span className="font-bold text-white">{tierLabel}</span>
                </div>
                <div className="text-right">
                  <span className="block text-navy-100/65 uppercase tracking-wider">Dues Status</span>
                  <span className="font-bold text-gold-300">{standingText}</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-ink-600 text-center leading-relaxed">
            Show this card on your phone or print a standard wallet-size copy (3.375&Prime; × 2.125&Prime;)
            for monthly meetings at the Winnipeg Royal Canadian Mint or the Annual Coin Show.
          </p>

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              onClick={handlePrintCard}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print Wallet Card
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-sm font-semibold text-navy-900 hover:bg-parchment-100 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
