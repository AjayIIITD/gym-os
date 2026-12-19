'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  fetchSuperAdminGymDetail,
  type SuperAdminGymDetail,
} from '@/services/superAdmin';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { BarChartCard } from '@/components/super-admin/BarChartCard';

export function GymDetailClient({ gymId }: { gymId: string }) {
  const [detail, setDetail] = useState<SuperAdminGymDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const data = await fetchSuperAdminGymDetail(supabase, gymId);
        if (!data) setError('Gym not found.');
        setDetail(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load gym analytics.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [gymId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading gym analytics...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/super-admin/gyms"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Gyms
        </Link>
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error ?? 'Gym not found.'}</span>
        </div>
      </div>
    );
  }

  const totalCheckins = detail.qr_checkins + detail.manual_checkins;
  const retentionPct =
    detail.total_members > 0
      ? Math.round((detail.active_plans / detail.total_members) * 1000) / 10
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/super-admin/gyms"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {detail.gym_name}
          </h2>
          <p className="text-xs text-slate-500">
            Owner: {detail.owner_name} · Registered {formatDate(detail.created_at)}{' '}
            · Last activity {formatDate(detail.last_activity_at)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Total Members</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {detail.total_members}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {detail.active_members} active · {detail.inactive_members} inactive
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Active vs Expired Plans</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">
            {detail.active_plans}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {detail.expired_plans} expired · Retention ~{retentionPct}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">QR Registration</p>
          <div className="mt-1.5">
            <Badge
              variant={detail.qr_registration_enabled ? 'success' : 'neutral'}
            >
              {detail.qr_registration_enabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {detail.qr_registrations} requests ({detail.approved_registrations}{' '}
            approved)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Attendance Check-Ins</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {totalCheckins}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {detail.qr_checkins} QR · {detail.manual_checkins} Manual
          </p>
        </div>
      </div>

      <BarChartCard
        title="Monthly Member Additions (Last 6 Months)"
        subtitle="Aggregate join counts (no individual member PII or financial figures)"
        items={detail.monthly_members.map((m) => ({
          label: m.month,
          value: m.count,
        }))}
      />
    </div>
  );
}
