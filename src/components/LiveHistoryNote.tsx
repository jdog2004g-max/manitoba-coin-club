import { useClubDetails } from '@/lib/clubDetails';

export default function LiveHistoryNote() {
  const details = useClubDetails();

  return (
    <div className="text-sm text-ink-700 bg-parchment-100/75 border border-parchment-200 rounded-md p-4 space-y-1">
      <p className="font-semibold text-navy-900">Historical Highlights &amp; Club Milestones</p>
      <p className="whitespace-pre-line leading-relaxed">{details.history_milestones}</p>
    </div>
  );
}
