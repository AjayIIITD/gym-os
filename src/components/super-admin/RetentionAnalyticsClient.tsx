'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, AlertCircle, Info } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminGyms,
  fetchSuperAdminOverview,
  type SuperAdminGymRow,
  type SuperAdminOverview,
} from '@/services/superAdmin';
import { BarChartCard } from '@/components/super-admin/BarChartCard';

export function RetentionAnalyticsClient() {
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
          fetchSuperAdminOverview(supabase, 0),
          fetchSuperAdminGyms(supabase),
        ]);
        setOverview(ov);
        setGyms(gymList);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load retention analytics.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Calculating retention &amp; churn...
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{error ?? 'Unable to load retention analytics.'}</span>
      </div>
    );
  }

  // Group monthly retention buckets into quarters for quarterly view
  const quarterlyMap = new Map<string, { joined: number; retained: number }>();
  for (const m of overview.monthly_retention) {
    const [y, mo] = m.month.split('-').map(Number);
    const q = Math.ceil(mo / 3);
    const key = `${y}-Q${q}`;
    const prev = quarterlyMap.get(key) ?? { joined: 0, retained: 0 };
    quarterlyMap.set(key, {
      joined: prev.joined + m.total_joined,
      retained: prev.retained + m.retained,
    });
  }
  const quarterlyItems = Array.from(quarterlyMap.entries()).map(([label, v]) => ({
    label,
    value: v.retained,
    secondaryValue: Math.max(0, v.joined - v.retained),
  }));

  const sortedGyms = [...gyms].sort((a, b) => b.retention_rate - a.retention_rate);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Retention &amp; Churn Analytics
        </h2>
        <p className="text-sm text-slate-500">
          Calculated strictly from actual PostgreSQL membership and member status records.
        </p>
      </div>

      {/* Methodology & Schema Note */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
        <Info className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <p className="font-medium text-slate-900">
            Retention &amp; Churn Calculation Definitions
          </p>
          <p>
            <strong>Retained:</strong> Active members whose latest non-cancelled
            membership has <code className="bg-slate-100 px-1 rounded">end_date &gt;= current_date</code> or who have renewed (≥2 memberships).
            <strong> Churned:</strong> Members marked <code className="bg-slate-100 px-1 rounded">inactive</code> or whose latest membership expired &gt;30 days ago without renewal.
          </p>
          <p className="text-slate-500">
            <strong>Schema note:</strong> <code className="bg-slate-100 px-1 rounded">gym_members</code> does not currently record an explicit <code className="bg-slate-100 px-1 rounded">deactivated_at</code> timestamp, so historical churn timing uses <code className="bg-slate-100 px-1 rounded">memberships.end_date</code> and <code className="bg-slate-100 px-1 rounded">join_date</code> cohorts.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Member Retention Rate</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">
            {overview.retention_rate}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {overview.retained_members} of {overview.evaluated_members} evaluated
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Member Churn Rate</p>
          <p className="mt-1 text-2xl font-semibold text-red-700">
            {overview.churn_rate}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {overview.churned_members} churned members
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Evaluated Members</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {overview.evaluated_members}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            With membership history or deactivated status
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarChartCard
          title="Monthly Join Cohort Retention"
          subtitle="Retained vs unretained/expired from each join month"
          items={overview.monthly_retention.map((m) => ({
            label: m.month,
            value: m.retained,
            secondaryValue: Math.max(0, m.total_joined - m.retained),
          }))}
          primaryLabel="Retained"
          secondaryLabel="Expired / Inactive"
        />

        <BarChartCard
          title="Quarterly Retention Trend"
          subtitle="Quarterly cohort breakdown"
          items={quarterlyItems}
          primaryLabel="Retained"
          secondaryLabel="Expired / Inactive"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Gym-Wise Retention Comparison
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Gym</th>
                <th className="px-4 py-3">Total Members</th>
                <th className="px-4 py-3">Active Members</th>
                <th className="px-4 py-3">Retention %</th>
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
                  <td className="px-4 py-3 text-slate-700">{g.total_members}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {g.active_members}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {g.retention_rate}%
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
