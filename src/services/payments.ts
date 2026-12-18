import type { SupabaseClient } from '@supabase/supabase-js';
import type { GymMember, Membership, Payment, PaymentMethod } from '@/types/database';
import { todayISODate } from '@/lib/format';

export interface PaymentWithRelations extends Payment {
  member: Pick<GymMember, 'id' | 'full_name' | 'phone'> | null;
  membership: Pick<Membership, 'id' | 'plan_name' | 'price' | 'start_date' | 'end_date'> | null;
}

export interface MemberBalanceSummary {
  member_id: string;
  full_name: string;
  phone: string;
  total_billed: number;
  total_paid: number;
  outstanding_balance: number;
}

export interface PaymentDashboardTotals {
  monthlyCollections: number;
  totalCollections: number;
  totalOutstanding: number;
  pendingCount: number;
  memberBalances: MemberBalanceSummary[];
}

export async function listPayments(
  supabase: SupabaseClient
): Promise<PaymentWithRelations[]> {
  const { data, error } = await supabase
    .from('payments')
    .select(
      '*, member:gym_members(id, full_name, phone), membership:memberships(id, plan_name, price, start_date, end_date)'
    )
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as PaymentWithRelations[];
}

export async function getPaymentTotalsAndBalances(
  supabase: SupabaseClient
): Promise<PaymentDashboardTotals> {
  const [membersRes, msRes, payRes] = await Promise.all([
    supabase.from('gym_members').select('id, full_name, phone'),
    supabase.from('memberships').select('id, member_id, price, status'),
    supabase.from('payments').select('id, member_id, amount, payment_date, status'),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (msRes.error) throw new Error(msRes.error.message);
  if (payRes.error) throw new Error(payRes.error.message);

  const billedByMember = new Map<string, number>();
  for (const ms of (msRes.data ?? []) as Pick<
    Membership,
    'id' | 'member_id' | 'price' | 'status'
  >[]) {
    if (ms.status === 'cancelled') continue;
    billedByMember.set(
      ms.member_id,
      (billedByMember.get(ms.member_id) ?? 0) + Number(ms.price)
    );
  }

  const currentMonthPrefix = todayISODate().slice(0, 7); // YYYY-MM
  let monthlyCollections = 0;
  let totalCollections = 0;
  const paidByMember = new Map<string, number>();

  for (const p of (payRes.data ?? []) as Pick<
    Payment,
    'id' | 'member_id' | 'amount' | 'payment_date' | 'status'
  >[]) {
    if (p.status === 'voided') continue;
    const amt = Number(p.amount);
    totalCollections += amt;
    if (p.payment_date.startsWith(currentMonthPrefix)) {
      monthlyCollections += amt;
    }
    paidByMember.set(p.member_id, (paidByMember.get(p.member_id) ?? 0) + amt);
  }

  const memberBalances: MemberBalanceSummary[] = [];
  let totalOutstanding = 0;
  let pendingCount = 0;

  for (const m of (membersRes.data ?? []) as Pick<
    GymMember,
    'id' | 'full_name' | 'phone'
  >[]) {
    const totalBilled = billedByMember.get(m.id) ?? 0;
    const totalPaid = paidByMember.get(m.id) ?? 0;
    const outstanding = Math.max(0, totalBilled - totalPaid);

    if (outstanding > 0) {
      totalOutstanding += outstanding;
      pendingCount += 1;
    }

    memberBalances.push({
      member_id: m.id,
      full_name: m.full_name,
      phone: m.phone,
      total_billed: totalBilled,
      total_paid: totalPaid,
      outstanding_balance: outstanding,
    });
  }

  memberBalances.sort((a, b) => b.outstanding_balance - a.outstanding_balance);

  return {
    monthlyCollections,
    totalCollections,
    totalOutstanding,
    pendingCount,
    memberBalances,
  };
}

export async function recordPayment(
  supabase: SupabaseClient,
  input: {
    member_id: string;
    membership_id: string | null;
    amount: number;
    payment_date: string;
    payment_method: PaymentMethod;
    notes?: string;
  }
): Promise<string> {
  const { data, error } = await supabase.rpc('record_payment', {
    p_member_id: input.member_id,
    p_membership_id: input.membership_id,
    p_amount: input.amount,
    p_payment_date: input.payment_date,
    p_payment_method: input.payment_method,
    p_notes: input.notes?.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data as string;
}

export async function voidPayment(
  supabase: SupabaseClient,
  paymentId: string,
  userId: string,
  reason: string
): Promise<void> {
  const { error } = await supabase
    .from('payments')
    .update({
      status: 'voided',
      voided_at: new Date().toISOString(),
      voided_by: userId,
      void_reason: reason.trim() || 'Voided by owner',
    })
    .eq('id', paymentId);

  if (error) throw new Error(error.message);
}
