import type { SupabaseClient } from '@supabase/supabase-js';
import type { DurationType, GymMember, Membership, MembershipPlan } from '@/types/database';

export interface MembershipWithMember extends Membership {
  member: Pick<GymMember, 'id' | 'full_name' | 'phone' | 'status'> | null;
}

export async function listMembershipPlans(
  supabase: SupabaseClient,
  activeOnly = false
): Promise<MembershipPlan[]> {
  let query = supabase
    .from('membership_plans')
    .select('*')
    .order('duration_days', { ascending: true });

  if (activeOnly) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as MembershipPlan[];
}

export async function createMembershipPlan(
  supabase: SupabaseClient,
  gymId: string,
  input: {
    name: string;
    duration_type: DurationType;
    duration_days: number;
    price: number;
  }
): Promise<MembershipPlan> {
  const { data, error } = await supabase
    .from('membership_plans')
    .insert({
      gym_id: gymId,
      name: input.name.trim(),
      duration_type: input.duration_type,
      duration_days: input.duration_days,
      price: input.price,
      is_active: true,
    })
    .select('*')
    .single<MembershipPlan>();

  if (error) throw new Error(error.message);
  return data;
}

export async function toggleMembershipPlanActive(
  supabase: SupabaseClient,
  planId: string,
  isActive: boolean
): Promise<void> {
  const { error } = await supabase
    .from('membership_plans')
    .update({ is_active: isActive })
    .eq('id', planId);

  if (error) throw new Error(error.message);
}

export async function listMemberships(
  supabase: SupabaseClient
): Promise<MembershipWithMember[]> {
  const { data, error } = await supabase
    .from('memberships')
    .select('*, member:gym_members(id, full_name, phone, status)')
    .order('end_date', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as MembershipWithMember[];
}

export async function assignOrRenewMembership(
  supabase: SupabaseClient,
  input: {
    member_id: string;
    plan_id: string | null;
    plan_name: string;
    duration_type: DurationType;
    duration_days: number;
    price: number;
    start_date: string;
  }
): Promise<string> {
  const { data, error } = await supabase.rpc('assign_or_renew_membership', {
    p_member_id: input.member_id,
    p_plan_id: input.plan_id,
    p_plan_name: input.plan_name.trim(),
    p_duration_type: input.duration_type,
    p_duration_days: input.duration_days,
    p_price: input.price,
    p_start_date: input.start_date,
  });

  if (error) throw new Error(error.message);
  return data as string;
}
