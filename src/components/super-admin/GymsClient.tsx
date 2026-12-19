'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Building2, Loader2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminGyms,
  type SuperAdminGymRow,
} from '@/services/superAdmin';
import { diffDaysFromToday, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export function GymsClient() {
  const [gyms, setGyms] = useState<SuperAdminGymRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState<
    'all' | 'active' | 'inactive'
  >('all');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d' | '90d'>(
    'all'
  );

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const rows = await fetchSuperAdminGyms(supabase);
        setGyms(rows);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load gyms.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gyms.filter((g) => {
      const matchesQuery =
        !q ||
        g.gym_name.toLowerCase().includes(q) ||
        g.owner_name.toLowerCase().includes(q);
      if (!matchesQuery) return false;

      const daysSinceActive = Math.abs(
        diffDaysFromToday(g.last_activity_at.slice(0, 10))
      );
      if (activityFilter === 'active' && daysSinceActive > 30) return false;
      if (activityFilter === 'inactive' && daysSinceActive <= 30) return false;

      const daysSinceCreated = Math.abs(
        diffDaysFromToday(g.created_at.slice(0, 10))
      );
      if (dateFilter === '7d' && daysSinceCreated > 7) return false;
      if (dateFilter === '30d' && daysSinceCreated > 30) return false;
      if (dateFilter === '90d' && daysSinceCreated > 90) return false;

      return true;
    });
  }, [gyms, search, activityFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Registered Gyms</h2>
        <p className="text-sm text-slate-500">
          Click any gym to inspect aggregate growth, retention, and feature usage.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by gym name or owner..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm"
          />
        </div>

        <select
          value={activityFilter}
          onChange={(e) =>
            setActivityFilter(e.target.value as 'all' | 'active' | 'inactive')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All activity statuses</option>
          <option value="active">Active (last 30d)</option>
          <option value="inactive">Inactive (&gt;30d)</option>
        </select>

        <select
          value={dateFilter}
          onChange={(e) =>
            setDateFilter(e.target.value as 'all' | '7d' | '30d' | '90d')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">Registered: All time</option>
          <option value="7d">Registered: Last 7 days</option>
          <option value="30d">Registered: Last 30 days</option>
          <option value="90d">Registered: Last 90 days</option>
        </select>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading gyms...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No gyms found"
          description="Try adjusting your search or filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Gym</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Members</th>
                  <th className="px-4 py-3">Last Activity</th>
                  <th className="px-4 py-3">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((g) => {
                  const isRecentlyActive =
                    Math.abs(diffDaysFromToday(g.last_activity_at.slice(0, 10))) <=
                    30;
                  return (
                    <tr key={g.gym_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/super-admin/gyms/${g.gym_id}`}
                          className="font-semibold text-slate-900 hover:underline"
                        >
                          {g.gym_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {g.owner_name}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 text-xs">
                        {formatDate(g.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        <span className="font-medium text-slate-900">
                          {g.total_members}
                        </span>{' '}
                        <span className="text-xs text-slate-500">
                          ({g.active_members} active)
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={isRecentlyActive ? 'success' : 'danger'}>
                          {formatDate(g.last_activity_at)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {g.retention_rate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
