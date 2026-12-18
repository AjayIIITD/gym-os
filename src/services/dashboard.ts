import type { SupabaseClient } from '@supabase/supabase-js';
import type { GymMember, Membership } from '@/types/database';
import { getEffectiveMembershipState, todayISODate } from '@/lib/format';
import {
  getPaymentTotalsAndBalances,
  listPayments,
  type MemberBalanceSummary,
  type PaymentWithRelations,
} from '@/services/payments';
import { listAttendance, type AttendanceWithMember } from '@/services/attendance';

export interface MembershipAlertItem {
  membership_id: string;
  member_id: string;
  member_name: string;
  member_phone: string;
  plan_name: string;
  end_date: string;
  days_remaining: number;
}

export interface DashboardMetrics {
  totalMembers: number;
  activeMemberships: number;
  expiredMemberships: number;
  expiringSoonCount: number;
  pendingPaymentsAmount: number;
  pendingPaymentsCount: number;
  monthlyCollections: number;
  todayAttendanceCount: number;
  expiringSoonList: MembershipAlertItem[];
  expiredList: MembershipAlertItem[];
  pendingBalancesList: MemberBalanceSummary[];
  recentPayments: PaymentWithRelations[];
  recentMembers: GymMember[];
  todayAttendance: AttendanceWithMember[];
}

export async function getDashboardMetrics(
  supabase: SupabaseClient
): Promise<DashboardMetrics> {
  const today = todayISODate();

  const [membersRes, membershipsRes, paymentTotals, recentPayments, attendanceRows] =
    await Promise.all([
      supabase
        .from('gym_members')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('memberships')
        .select('*')
        .order('end_date', { ascending: false }),
      getPaymentTotalsAndBalances(supabase),
      listPayments(supabase),
      listAttendance(supabase, 50),
    ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (membershipsRes.error) throw new Error(membershipsRes.error.message);

  const members = (membersRes.data ?? []) as GymMember[];
  const memberships = (membershipsRes.data ?? []) as Membership[];

  const memberMap = new Map<string, GymMember>();
  for (const m of members) {
    memberMap.set(m.id, m);
  }

  // Evaluate latest membership per active member so counts reflect current member standing
  const latestByMember = new Map<string, Membership>();
  for (const ms of memberships) {
    if (!latestByMember.has(ms.member_id)) {
      latestByMember.set(ms.member_id, ms);
    }
  }

  let activeMemberships = 0;
  let expiredMemberships = 0;
  const expiringSoonList: MembershipAlertItem[] = [];
  const expiredList: MembershipAlertItem[] = [];

  for (const [memberId, ms] of latestByMember.entries()) {
    const member = memberMap.get(memberId);
    if (!member || member.status === 'inactive') continue;

    const eff = getEffectiveMembershipState(ms);
    if (eff.state === 'active') {
      activeMemberships += 1;
    } else if (eff.state === 'expiring_soon') {
      activeMemberships += 1;
      expiringSoonList.push({
        membership_id: ms.id,
        member_id: member.id,
        member_name: member.full_name,
        member_phone: member.phone,
        plan_name: ms.plan_name,
        end_date: ms.end_date,
        days_remaining: eff.daysRemaining,
      });
    } else if (eff.state === 'expired') {
      expiredMemberships += 1;
      expiredList.push({
        membership_id: ms.id,
        member_id: member.id,
        member_name: member.full_name,
        member_phone: member.phone,
        plan_name: ms.plan_name,
        end_date: ms.end_date,
        days_remaining: eff.daysRemaining,
      });
    }
  }

  expiringSoonList.sort((a, b) => a.days_remaining - b.days_remaining);
  expiredList.sort((a, b) => b.end_date.localeCompare(a.end_date));

  const todayAttendance = attendanceRows.filter(
    (a) => a.attendance_date === today
  );

  return {
    totalMembers: members.length,
    activeMemberships,
    expiredMemberships,
    expiringSoonCount: expiringSoonList.length,
    pendingPaymentsAmount: paymentTotals.totalOutstanding,
    pendingPaymentsCount: paymentTotals.pendingCount,
    monthlyCollections: paymentTotals.monthlyCollections,
    todayAttendanceCount: todayAttendance.length,
    expiringSoonList,
    expiredList,
    pendingBalancesList: paymentTotals.memberBalances.filter(
      (b) => b.outstanding_balance > 0
    ),
    recentPayments: recentPayments.slice(0, 6),
    recentMembers: members.slice(0, 6),
    todayAttendance: todayAttendance.slice(0, 8),
  };
}
