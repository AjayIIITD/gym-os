'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Users,
  TrendingUp,
  Activity,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminGyms,
  fetchSuperAdminOverview,
  type SuperAdminGymRow,
  type SuperAdminOverview,
} from '@/services/superAdmin';
import { diffDaysFromToday, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { BarChartCard } from '@/components/super-admin/BarChartCard';

export function OverviewClient() {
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
          err instanceof Error ? err.message : 'Failed to load platform analytics.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [days]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-24 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading platform analytics...
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{error ?? 'Unable to load overview.'}</span>
      </div>
    );
  }

  const inactiveGyms = gyms.filter(
    (g) => diffDaysFromToday(g.last_activity_at.slice(0, 10)) < -30
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Platform Overview
          </h2>
          <p className="text-sm text-slate-500">
            Cross-gym adoption, member counts, and retention (financial data excluded).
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

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Gyms</span>
            <Building2 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {overview.total_gyms}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.active_gyms} active · {overview.inactive_gyms} inactive (30d)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>New Gyms</span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {overview.new_gyms_month}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Today: {overview.new_gyms_today} · This week: {overview.new_gyms_week}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Members ({days > 0 ? `${days}d` : 'All'})</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {overview.total_members}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.active_members} active · {overview.inactive_members} inactive
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Platform Retention</span>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-emerald-700">
            {overview.retention_rate}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Churn: {overview.churn_rate}% ({overview.evaluated_members} evaluated)
          </p>
        </div>
      </div>

      {/* Growth Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarChartCard
          title="Gym Signups (Last 6 Months)"
          subtitle="New gyms registered on GYM OS per month"
          items={overview.monthly_gyms.map((m) => ({
            label: m.month,
            value: m.count,
          }))}
        />
        <BarChartCard
          title="New Members Added (Last 6 Months)"
          subtitle="Cross-platform member additions by join month"
          items={overview.monthly_members.map((m) => ({
            label: m.month,
            value: m.count,
          }))}
        />
      </div>

      {/* Inactive Gyms Watchlist */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Inactive Gyms (No activity in 30+ days)
            </h3>
            <p className="text-xs text-slate-500">
              Gyms that have stopped recording members, memberships, attendance, or QR registrations.
            </p>
          </div>
          <Link
            href="/super-admin/gyms"
            className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
          >
            All gyms <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {inactiveGyms.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            All registered gyms have been active within the last 30 days.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {inactiveGyms.slice(0, 6).map((g) => (
              <Link
                key={g.gym_id}
                href={`/super-admin/gyms/${g.gym_id}`}
                className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
              >
                <div>
                  <p className="font-medium text-slate-900">{g.gym_name}</p>
                  <p className="text-xs text-slate-500">
                    Owner: {g.owner_name} · {g.total_members} members
                  </p>
                </div>
                <Badge variant="danger">
                  Last active {formatDate(g.last_activity_at)}
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
