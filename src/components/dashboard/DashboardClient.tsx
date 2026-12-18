'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  IndianRupee,
  CalendarCheck,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getDashboardMetrics, type DashboardMetrics } from '@/services/dashboard';
import { formatCurrency, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';

interface DashboardClientProps {
  currency: string;
  gymName: string;
}

export function DashboardClient({ currency, gymName }: DashboardClientProps) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const data = await getDashboardMetrics(supabase);
        setMetrics(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load dashboard metrics.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-24 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading live metrics for {gymName}...
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{error ?? 'Unable to load dashboard.'}</span>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Members',
      value: String(metrics.totalMembers),
      icon: Users,
      href: '/members',
      tone: 'text-slate-900',
    },
    {
      label: 'Active Memberships',
      value: String(metrics.activeMemberships),
      icon: CheckCircle2,
      href: '/memberships',
      tone: 'text-emerald-700',
    },
    {
      label: 'Expiring Within 7 Days',
      value: String(metrics.expiringSoonCount),
      icon: Clock,
      href: '/memberships',
      tone: metrics.expiringSoonCount > 0 ? 'text-amber-700' : 'text-slate-900',
    },
    {
      label: 'Expired Memberships',
      value: String(metrics.expiredMemberships),
      icon: XCircle,
      href: '/memberships',
      tone: metrics.expiredMemberships > 0 ? 'text-red-700' : 'text-slate-900',
    },
    {
      label: 'Monthly Collections',
      value: formatCurrency(metrics.monthlyCollections, currency),
      icon: IndianRupee,
      href: '/payments',
      tone: 'text-emerald-700',
    },
    {
      label: 'Pending Payments',
      value: formatCurrency(metrics.pendingPaymentsAmount, currency),
      sub: `${metrics.pendingPaymentsCount} member(s)`,
      icon: AlertTriangle,
      href: '/payments',
      tone: metrics.pendingPaymentsAmount > 0 ? 'text-amber-700' : 'text-slate-900',
    },
    {
      label: "Today's Attendance",
      value: String(metrics.todayAttendanceCount),
      icon: CalendarCheck,
      href: '/attendance',
      tone: 'text-slate-900',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-slate-400 group-hover:text-slate-600" />
              </div>
              <p className={`mt-2 text-2xl font-semibold ${card.tone}`}>
                {card.value}
              </p>
              {card.sub && (
                <p className="mt-0.5 text-xs text-slate-500">{card.sub}</p>
              )}
            </Link>
          );
        })}
      </div>

      {/* Membership & Payment Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Expiring Within 7 Days */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Expiring Within 7 Days
            </h3>
            <Badge variant={metrics.expiringSoonCount > 0 ? 'warning' : 'neutral'}>
              {metrics.expiringSoonCount}
            </Badge>
          </div>
          {metrics.expiringSoonList.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No memberships expiring in the next 7 days.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.expiringSoonList.slice(0, 5).map((item) => (
                <Link
                  key={item.membership_id}
                  href={`/members/${item.member_id}`}
                  className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {item.member_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.plan_name} · {formatDate(item.end_date)}
                    </p>
                  </div>
                  <Badge variant="warning">
                    {item.days_remaining === 0
                      ? 'Today'
                      : `${item.days_remaining}d left`}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Already Expired */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Expired Memberships
            </h3>
            <Badge variant={metrics.expiredMemberships > 0 ? 'danger' : 'neutral'}>
              {metrics.expiredMemberships}
            </Badge>
          </div>
          {metrics.expiredList.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No expired active-member plans.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.expiredList.slice(0, 5).map((item) => (
                <Link
                  key={item.membership_id}
                  href={`/members/${item.member_id}`}
                  className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {item.member_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.plan_name} · ended {formatDate(item.end_date)}
                    </p>
                  </div>
                  <Badge variant="danger">Expired</Badge>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Pending Payment Reminders */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Pending Payment Reminders
            </h3>
            <Badge variant={metrics.pendingPaymentsCount > 0 ? 'warning' : 'neutral'}>
              {metrics.pendingPaymentsCount}
            </Badge>
          </div>
          {metrics.pendingBalancesList.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              All member balances are settled.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.pendingBalancesList.slice(0, 5).map((b) => (
                <Link
                  key={b.member_id}
                  href={`/members/${b.member_id}`}
                  className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {b.full_name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {b.phone}
                    </p>
                  </div>
                  <span className="font-semibold text-amber-700 text-xs">
                    {formatCurrency(b.outstanding_balance, currency)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Activity Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Payments */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Payments
            </h3>
            <Link
              href="/payments"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {metrics.recentPayments.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.recentPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-5 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {p.member?.full_name ?? 'Member'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(p.payment_date)} ·{' '}
                      <span className="uppercase">
                        {p.payment_method.replace('_', ' ')}
                      </span>
                    </p>
                  </div>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(Number(p.amount), currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Members */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Members
            </h3>
            <Link
              href="/members"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {metrics.recentMembers.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No members registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.recentMembers.map((m) => (
                <Link
                  key={m.id}
                  href={`/members/${m.id}`}
                  className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50"
                >
                  <div>
                    <p className="font-medium text-slate-900">{m.full_name}</p>
                    <p className="text-xs text-slate-500 font-mono">{m.phone}</p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatDate(m.join_date)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Today's Attendance Overview */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Today&apos;s Attendance
            </h3>
            <Link
              href="/attendance"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
            >
              Check in <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {metrics.todayAttendance.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No check-ins recorded today yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {metrics.todayAttendance.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between px-5 py-3 text-sm"
                >
                  <span className="font-medium text-slate-900">
                    {a.member?.full_name ?? 'Member'}
                  </span>
                  <span className="text-xs text-slate-500">
                    {new Date(a.check_in_at).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
