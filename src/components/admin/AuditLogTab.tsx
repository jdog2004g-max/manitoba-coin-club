import { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import {
  OFFICER_ROLE_LABELS,
  type AdminAuditLog,
  type AppRole,
} from '@/lib/supabase';

interface AuditLogTabProps {
  logs: AdminAuditLog[];
}

export default function AuditLogTab({ logs }: AuditLogTabProps) {
  const [query, setQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState('all');

  const targetTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) set.add(l.target_type);
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((row) => {
      if (targetFilter !== 'all' && row.target_type !== targetFilter) return false;
      if (!q) return true;
      return (
        row.actor_username.toLowerCase().includes(q) ||
        row.actor_role.toLowerCase().includes(q) ||
        row.action_type.toLowerCase().includes(q) ||
        row.target_label.toLowerCase().includes(q) ||
        JSON.stringify(row.details ?? {}).toLowerCase().includes(q)
      );
    });
  }, [logs, query, targetFilter]);

  return (
    <div className="archival-card p-6 space-y-5 border-t-4 border-t-navy-900">
      <div>
        <h2 className="font-serif text-2xl font-bold text-navy-900 flex items-center gap-2">
          <History className="w-5 h-5 text-bronze-700" aria-hidden="true" />
          Executive Activity Audit Log ({logs.length})
        </h2>
        <p className="text-sm text-ink-700 mt-0.5">
          Read-only record of key actions taken by Executive officers (Full Admin only).
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-8 relative">
          <label htmlFor="audit-search" className="visually-hidden">
            Search audit log
          </label>
          <Search
            className="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search officer, action, target, or details…"
            className="w-full pl-10"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="audit-filter" className="visually-hidden">
            Filter by area
          </label>
          <select
            id="audit-filter"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="w-full"
          >
            <option value="all">All Areas ({logs.length})</option>
            {targetTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-ink-600 bg-parchment-50 border border-parchment-200 rounded p-4">
          No audit entries recorded yet matching this filter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-parchment-200 text-xs uppercase tracking-wider text-ink-600">
                <th scope="col" className="py-2.5 pr-4">When</th>
                <th scope="col" className="py-2.5 pr-4">Officer</th>
                <th scope="col" className="py-2.5 pr-4">Action</th>
                <th scope="col" className="py-2.5 pr-4">Target</th>
                <th scope="col" className="py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-parchment-200">
              {filtered.map((row) => {
                const roleLabel =
                  OFFICER_ROLE_LABELS[row.actor_role as AppRole] ?? row.actor_role;
                const detailStr =
                  row.details && Object.keys(row.details).length > 0
                    ? Object.entries(row.details)
                        .filter(([, v]) => v !== null && v !== undefined && v !== '')
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(' · ')
                    : '—';
                return (
                  <tr key={row.id} className="hover:bg-parchment-50/70">
                    <td className="py-2.5 pr-4 whitespace-nowrap text-xs text-ink-500 tabular-nums">
                      {new Date(row.created_at).toLocaleString('en-CA', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="text-xs font-bold text-navy-900">@{row.actor_username}</span>
                      <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider bg-navy-100 text-navy-900 px-1.5 py-0.5 rounded">
                        {roleLabel}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-bronze-800 whitespace-nowrap">
                      {row.action_type}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-navy-900 font-medium">
                      {row.target_label}
                    </td>
                    <td className="py-2.5 text-xs text-ink-600 max-w-xs truncate" title={detailStr}>
                      {detailStr}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
