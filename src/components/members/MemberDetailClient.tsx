'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  Loader2,
  AlertCircle,
  Phone,
  Mail,
  User,
  RefreshCw,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getMemberDetail, type MemberDetailData } from '@/services/members';
import { listMembershipPlans } from '@/services/memberships';
import {
  addDaysToISODate,
  formatCurrency,
  formatDate,
  getEffectiveMembershipState,
  todayISODate,
} from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { AssignMembershipModal } from '@/components/memberships/AssignMembershipModal';
import { MemberQrPassCard } from '@/components/members/MemberQrPassCard';
import type { MembershipPlan } from '@/types/database';

interface MemberDetailClientProps {
  memberId: string;
  currency: string;
}

export function MemberDetailClient({
  memberId,
  currency,
}: MemberDetailClientProps) {
  const [detail, setDetail] = useState<MemberDetailData | null>(null);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renewOpen, setRenewOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const [data, planRows] = await Promise.all([
        getMemberDetail(supabase, memberId),
        listMembershipPlans(supabase, true),
      ]);
      if (!data) {
        setError('Member not found or you do not have access to this record.');
      }
      setDetail(data);
      setPlans(planRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load member.');
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading member profile...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/members"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </Link>
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error ?? 'Member not found.'}</span>
        </div>
      </div>
    );
  }

  const { member, memberships, payments, attendance, totalBilled, totalPaid, outstandingBalance } =
    detail;

  const latestMembership = memberships[0] ?? null;
  const latestEffective = latestMembership
    ? getEffectiveMembershipState(latestMembership)
    : null;

  // Suggest renewal start date: day after current active end_date, or today
  const suggestedStartDate =
    latestMembership && latestEffective?.state !== 'expired'
      ? addDaysToISODate(latestMembership.end_date, 1)
      : todayISODate();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/members"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">
                {member.full_name}
              </h2>
              <Badge variant={member.status === 'active' ? 'success' : 'neutral'}>
                {member.status === 'active' ? 'Active Member' : 'Deactivated'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Joined {formatDate(member.join_date)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRenewOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          {latestMembership ? 'Renew / Assign Plan' : 'Assign Membership'}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Current Membership</p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            {latestMembership ? latestMembership.plan_name : 'No Plan'}
          </p>
          <div className="mt-1.5">
            {latestEffective ? (
              latestEffective.state === 'active' ? (
                <Badge variant="success">
                  Active · ends {formatDate(latestMembership.end_date)}
                </Badge>
              ) : latestEffective.state === 'expiring_soon' ? (
                <Badge variant="warning">
                  Expiring in {latestEffective.daysRemaining}d
                </Badge>
              ) : (
                <Badge variant="danger">
                  Expired {formatDate(latestMembership.end_date)}
                </Badge>
              )
            ) : (
              <Badge variant="neutral">Unassigned</Badge>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Billed</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totalBilled, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {memberships.length} membership{memberships.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Paid</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">
            {formatCurrency(totalPaid, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {payments.filter((p) => p.status !== 'voided').length} payment(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
          <p
            className={`mt-1 text-xl font-semibold ${
              outstandingBalance > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {formatCurrency(outstandingBalance, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {outstandingBalance > 0 ? 'Pending collection' : 'All dues settled'}
          </p>
        </div>
      </div>

      {/* Contact Info */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Member Details
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="flex items-center gap-2 text-slate-700">
            <Phone className="h-4 w-4 text-slate-400" />
            <span>{member.phone}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Mail className="h-4 w-4 text-slate-400" />
            <span>{member.email || 'No email'}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <User className="h-4 w-4 text-slate-400" />
            <span>
              {member.age ? `${member.age} yrs` : 'Age —'} ·{' '}
              <span className="capitalize">
                {member.gender ? member.gender.replaceAll('_', ' ') : 'Gender —'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span>
              Emergency: {member.emergency_contact || 'Not provided'}
            </span>
          </div>
        </div>
      </div>

      {/* Digital Member QR Pass */}
      <MemberQrPassCard memberId={member.id} memberName={member.full_name} />

      {/* Membership History */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-slate-500" />
            Membership History
          </h3>
          <span className="text-xs text-slate-500">
            {memberships.length} record{memberships.length === 1 ? '' : 's'}
          </span>
        </div>

        {memberships.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No memberships assigned yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Plan</th>
                  <th className="px-4 py-2.5">Start Date</th>
                  <th className="px-4 py-2.5">End Date</th>
                  <th className="px-4 py-2.5">Price</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {memberships.map((ms) => {
                  const eff = getEffectiveMembershipState(ms);
                  return (
                    <tr key={ms.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {ms.plan_name}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(ms.start_date)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(ms.end_date)}
                      </td>
                      <td className="px-4 py-3 text-slate-900">
                        {formatCurrency(Number(ms.price), currency)}
                      </td>
                      <td className="px-4 py-3">
                        {eff.state === 'active' && (
                          <Badge variant="success">Active</Badge>
                        )}
                        {eff.state === 'expiring_soon' && (
                          <Badge variant="warning">
                            Expiring ({eff.daysRemaining}d)
                          </Badge>
                        )}
                        {eff.state === 'expired' && (
                          <Badge variant="danger">Expired</Badge>
                        )}
                        {eff.state === 'cancelled' && (
                          <Badge variant="neutral">Cancelled</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment & Attendance History Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Payment History
            </h3>
          </div>
          {payments.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No payments recorded for this member yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-5 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {formatCurrency(Number(p.amount), currency)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(p.payment_date)} ·{' '}
                      <span className="uppercase">{p.payment_method.replace('_', ' ')}</span>
                    </p>
                  </div>
                  <Badge
                    variant={
                      p.status === 'paid'
                        ? 'success'
                        : p.status === 'partial'
                        ? 'warning'
                        : p.status === 'voided'
                        ? 'danger'
                        : 'neutral'
                    }
                  >
                    {p.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Attendance ({attendance.length})
            </h3>
          </div>
          {attendance.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No attendance check-ins recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
              {attendance.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between px-5 py-2.5 text-sm"
                >
                  <span className="font-medium text-slate-900">
                    {formatDate(a.attendance_date)}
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

      <AssignMembershipModal
        open={renewOpen}
        onClose={() => setRenewOpen(false)}
        onSuccess={loadDetail}
        currency={currency}
        plans={plans}
        fixedMember={{
          id: member.id,
          full_name: member.full_name,
          phone: member.phone,
        }}
        defaultStartDate={suggestedStartDate}
      />
    </div>
  );
}
