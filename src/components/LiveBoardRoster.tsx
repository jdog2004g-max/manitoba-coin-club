import { useEffect, useState } from 'react';
import { Mail, Users } from 'lucide-react';
import { DEFAULT_BOARD_MEMBERS } from '@/data/clubData';
import { getSupabaseClient, type BoardMember } from '@/lib/supabase';

export default function LiveBoardRoster() {
  const [board, setBoard] = useState<BoardMember[]>(DEFAULT_BOARD_MEMBERS);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'board_members')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data?.value || !Array.isArray(data.value)) return;
        setBoard(data.value as BoardMember[]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section aria-labelledby="board-heading" className="space-y-4">
      <div className="flex items-center gap-2.5">
        <Users className="w-6 h-6 text-bronze-700" aria-hidden="true" />
        <h2 id="board-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
          Executive Board
        </h2>
      </div>
      <p className="text-ink-700">
        Manitoba Coin Club is run entirely by elected volunteer officers and directors. Current
        executive names can be updated anytime from the Admin Portal.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {board.map((member, index) => (
          <article key={`${member.role}-${index}`} className="archival-card p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-bronze-800">
                {member.role}
              </p>
              <p className="font-serif text-xl font-bold text-navy-900 mt-1">{member.name}</p>
            </div>
            {member.email ? (
              <a
                href={`mailto:${member.email}`}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-bronze-800 underline underline-offset-4 break-all"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                {member.email}
              </a>
            ) : (
              <p className="mt-3 text-xs text-ink-500">Contact via general club email</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
