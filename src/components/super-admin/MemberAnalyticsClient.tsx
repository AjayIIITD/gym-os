'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminGyms,
  fetchSuperAdminOverview,
  type SuperAdminGymRow,
  type SuperAdminOverview,
} from '@/services/superAdmin';
import { BarChartCard } from '@/components/super-admin/BarChartCard';

export function MemberAnalyticsClient() {
  const [days, setDays] = useState<number>(30);
  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [gyms, setGyms] = useState<SuperAdminGymRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const [ov, gymList] = await Promise.all([
          fetchSuperAdminOverview(supabase, days),
          fetchSuperAdminGyms(supabase),
        ]);
        setOverview(ov);
        setGyms(gymList);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load member analytics.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [days]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading member analytics...
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{error ?? 'Unable to load member analytics.'}</span>
      </div>
    );
  }

  const sortedGyms = [...gyms].sort((a, b) => b.total_members - a.total_members);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Member Analytics
          </h2>
          <p className="text-sm text-slate-500">
            Aggregate member counts across all gyms (individual member PII is hidden).
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {[
            { label: '7d', value: 7 },
            { label: '30d', value: 30 },
            { label: '90d', value: 90 },
            { label: 'All Time', value: 0 },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setDays(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                days === opt.value
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Total Members</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {overview.total_members}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Active Members</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">
            {overview.active_members}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Inactive Members</p>
          <p className="mt-1 text-2xl font-semibold text-slate-700">
            {overview.inactive_members}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarChartCard
          title="New Members Per Month (Last 6 Months)"
          items={overview.monthly_members.map((m) => ({
            label: m.month,
            value: m.count,
          }))}
        />

        <BarChartCard
          title="Top Gyms by Member Count"
          items={sortedGyms.slice(0, 8).map((g) => ({
            label: g.gym_name,
            value: g.active_members,
            secondaryValue: g.inactive_members,
          }))}
          primaryLabel="Active"
          secondaryLabel="Inactive"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Gym-Wise Member Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Gym</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3">Inactive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sortedGyms.map((g) => (
                <tr key={g.gym_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <Link
                      href={`/super-admin/gyms/${g.gym_id}`}
                      className="font-medium text-slate-900 hover:underline"
                    >
                      {g.gym_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {g.total_members}
                  </td>
                  <td className="px-4 py-3 text-emerald-700">
                    {g.active_members}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {g.inactive_members}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
