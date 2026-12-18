import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Attendance,
  DurationType,
  Gender,
  GymMember,
  Membership,
  MemberStatus,
  Payment,
} from '@/types/database';
import { getEffectiveMembershipState } from '@/lib/format';

export interface MemberWithMembership extends GymMember {
  latest_membership: Membership | null;
  effective_membership_state: 'active' | 'expiring_soon' | 'expired' | 'cancelled' | 'none';
  days_remaining: number | null;
}

export interface CreateMemberInput {
  full_name: string;
  phone: string;
  email?: string;
  age?: number | null;
  gender?: Gender | null;
  emergency_contact?: string;
  join_date: string;
  notes?: string;
  initial_plan?: {
    plan_id: string | null;
    plan_name: string;
    duration_type: DurationType;
    duration_days: number;
    price: number;
    start_date: string;
  } | null;
}

export interface UpdateMemberInput {
  full_name: string;
  phone: string;
  email?: string;
  age?: number | null;
  gender?: Gender | null;
  emergency_contact?: string;
  join_date: string;
  notes?: string;
}

export async function listMembersWithLatestMembership(
  supabase: SupabaseClient
): Promise<MemberWithMembership[]> {
  const { data: members, error: membersError } = await supabase
    .from('gym_members')
    .select('*')
    .order('created_at', { ascending: false });

  if (membersError) {
    throw new Error(membersError.message);
  }

  const { data: memberships, error: msError } = await supabase
    .from('memberships')
    .select('*')
    .order('end_date', { ascending: false });

  if (msError) {
    throw new Error(msError.message);
  }

  const latestByMember = new Map<string, Membership>();
  for (const ms of (memberships ?? []) as Membership[]) {
    if (!latestByMember.has(ms.member_id)) {
      latestByMember.set(ms.member_id, ms);
    }
  }

  return ((members ?? []) as GymMember[]).map((member) => {
    const latest = latestByMember.get(member.id) ?? null;
    if (!latest) {
      return {
        ...member,
        latest_membership: null,
        effective_membership_state: 'none',
        days_remaining: null,
      };
    }

    const { state, daysRemaining } = getEffectiveMembershipState(latest);
    return {
      ...member,
      latest_membership: latest,
      effective_membership_state: state,
      days_remaining: daysRemaining,
    };
  });
}

export async function createMember(
  supabase: SupabaseClient,
  gymId: string,
  input: CreateMemberInput
): Promise<GymMember> {
  const { data: member, error } = await supabase
    .from('gym_members')
    .insert({
      gym_id: gymId,
      full_name: input.full_name.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || null,
      age: input.age ?? null,
      gender: input.gender ?? null,
      emergency_contact: input.emergency_contact?.trim() || null,
      join_date: input.join_date,
      notes: input.notes?.trim() || null,
      status: 'active',
    })
    .select('*')
    .single<GymMember>();

  if (error) {
    if (error.code === '23505') {
      throw new Error('A member with this phone number already exists in your gym.');
    }
    throw new Error(error.message);
  }

  if (input.initial_plan) {
    const { error: rpcError } = await supabase.rpc('assign_or_renew_membership', {
      p_member_id: member.id,
      p_plan_id: input.initial_plan.plan_id,
      p_plan_name: input.initial_plan.plan_name,
      p_duration_type: input.initial_plan.duration_type,
      p_duration_days: input.initial_plan.duration_days,
      p_price: input.initial_plan.price,
      p_start_date: input.initial_plan.start_date,
    });

    if (rpcError) {
      throw new Error(`Member created, but membership assignment failed: ${rpcError.message}`);
    }
  }

  return member;
}

export async function updateMember(
  supabase: SupabaseClient,
  memberId: string,
  input: UpdateMemberInput
): Promise<GymMember> {
  const { data, error } = await supabase
    .from('gym_members')
    .update({
      full_name: input.full_name.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || null,
      age: input.age ?? null,
      gender: input.gender ?? null,
      emergency_contact: input.emergency_contact?.trim() || null,
      join_date: input.join_date,
      notes: input.notes?.trim() || null,
    })
    .eq('id', memberId)
    .select('*')
    .single<GymMember>();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Another member in your gym already uses this phone number.');
    }
    throw new Error(error.message);
  }

  return data;
}

export async function setMemberStatus(
  supabase: SupabaseClient,
  memberId: string,
  status: MemberStatus
): Promise<void> {
  const { error } = await supabase
    .from('gym_members')
    .update({ status })
    .eq('id', memberId);

  if (error) {
    throw new Error(error.message);
  }
}

export interface MemberDetailData {
  member: GymMember;
  memberships: Membership[];
  payments: Payment[];
  attendance: Attendance[];
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
}

export async function getMemberDetail(
  supabase: SupabaseClient,
  memberId: string
): Promise<MemberDetailData | null> {
  const { data: member, error: memberError } = await supabase
    .from('gym_members')
    .select('*')
    .eq('id', memberId)
    .maybeSingle<GymMember>();

  if (memberError) {
    throw new Error(memberError.message);
  }
  if (!member) {
    return null;
  }

  const [msRes, payRes, attRes] = await Promise.all([
    supabase
      .from('memberships')
      .select('*')
      .eq('member_id', memberId)
      .order('start_date', { ascending: false }),
    supabase
      .from('payments')
      .select('*')
      .eq('member_id', memberId)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('attendance')
      .select('*')
      .eq('member_id', memberId)
      .order('attendance_date', { ascending: false })
      .limit(90),
  ]);

  if (msRes.error) throw new Error(msRes.error.message);
  if (payRes.error) throw new Error(payRes.error.message);
  if (attRes.error) throw new Error(attRes.error.message);

  const memberships = (msRes.data ?? []) as Membership[];
  const payments = (payRes.data ?? []) as Payment[];
  const attendance = (attRes.data ?? []) as Attendance[];

  const totalBilled = memberships
    .filter((m) => m.status !== 'cancelled')
    .reduce((sum, m) => sum + Number(m.price), 0);

  const totalPaid = payments
    .filter((p) => p.status !== 'voided')
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const outstandingBalance = Math.max(0, totalBilled - totalPaid);

  return {
    member,
    memberships,
    payments,
    attendance,
    totalBilled,
    totalPaid,
    outstandingBalance,
  };
}
