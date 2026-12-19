'use client';

import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Info } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminUsage,
  type SuperAdminUsageAnalytics,
} from '@/services/superAdmin';
import { BarChartCard } from '@/components/super-admin/BarChartCard';

export function UsageAnalyticsClient() {
  const [days, setDays] = useState<number>(30);
  const [usage, setUsage] = useState<SuperAdminUsageAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const data = await fetchSuperAdminUsage(supabase, days);
        setUsage(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load usage analytics.'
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
        Loading platform usage...
      </div>
    );
  }

  if (error || !usage) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{error ?? 'Unable to load usage analytics.'}</span>
      </div>
    );
  }

  const qrSharePct =
    usage.total_attendance > 0
      ? Math.round((usage.qr_attendance / usage.total_attendance) * 1000) / 10
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Platform Usage Analytics
          </h2>
          <p className="text-sm text-slate-500">
            Gym-owner engagement, attendance check-ins, and QR feature adoption.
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

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
        <Info className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
        <p>
          <strong>Active Gym Owners (DAU / MAU):</strong> Because{' '}
          <code className="bg-slate-100 px-1 rounded">profiles</code> does not
          store a <code className="bg-slate-100 px-1 rounded">last_login_at</code>{' '}
          timestamp, daily and monthly active gyms are measured by operational
          actions (attendance, new members, or memberships recorded).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Daily Active Gyms (Today)</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {usage.dau_gyms}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            MAU (30d): {usage.mau_gyms} gyms
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Attendance Records</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {usage.total_attendance}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {usage.qr_attendance} QR ({qrSharePct}%) · {usage.manual_attendance}{' '}
            Manual
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">QR Registrations</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {usage.qr_registrations}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {usage.approved_registrations} approved into members
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">QR Feature Adoption</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">
            {usage.gyms_with_qr_enabled}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {usage.gyms_using_qr_attendance} gyms scanning QR check-ins
          </p>
        </div>
      </div>

      <BarChartCard
        title="Daily Attendance: QR vs Manual (Last 14 Days)"
        subtitle="Platform-wide check-in method comparison"
        items={usage.daily_attendance.map((d) => ({
          label: d.date,
          value: d.manual_count,
          secondaryValue: d.qr_count,
        }))}
        primaryLabel="Manual"
        secondaryLabel="QR"
      />
    </div>
  );
}
