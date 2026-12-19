import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseEnvConfigured } from '@/services/auth';

export interface SuperAdminContext {
  userId: string;
  email: string;
  mfaRequired: boolean;
  hasMfaEnrolled: boolean;
}

export interface MonthlyBucket {
  month: string;
  count: number;
}

export interface MonthlyRetentionBucket {
  month: string;
  total_joined: number;
  retained: number;
}

export interface SuperAdminOverview {
  total_gyms: number;
  active_gyms: number;
  inactive_gyms: number;
  new_gyms_today: number;
  new_gyms_week: number;
  new_gyms_month: number;
  total_members: number;
  active_members: number;
  inactive_members: number;
  evaluated_members: number;
  retained_members: number;
  churned_members: number;
  retention_rate: number;
  churn_rate: number;
  monthly_gyms: MonthlyBucket[];
  monthly_members: MonthlyBucket[];
  monthly_retention: MonthlyRetentionBucket[];
}

export interface SuperAdminGymRow {
  gym_id: string;
  gym_name: string;
  owner_name: string;
  created_at: string;
  total_members: number;
  active_members: number;
  inactive_members: number;
  last_activity_at: string;
  retention_rate: number;
  qr_registrations_count: number;
  qr_checkins_count: number;
  manual_checkins_count: number;
}

export interface SuperAdminGymDetail {
  gym_id: string;
  gym_name: string;
  owner_name: string;
  created_at: string;
  last_activity_at: string;
  total_members: number;
  active_members: number;
  inactive_members: number;
  active_plans: number;
  expired_plans: number;
  qr_registration_enabled: boolean;
  qr_registrations: number;
  approved_registrations: number;
  qr_checkins: number;
  manual_checkins: number;
  monthly_members: MonthlyBucket[];
}

export interface DailyAttendanceBucket {
  date: string;
  qr_count: number;
  manual_count: number;
}

export interface SuperAdminUsageAnalytics {
  dau_gyms: number;
  mau_gyms: number;
  total_attendance: number;
  qr_attendance: number;
  manual_attendance: number;
  qr_registrations: number;
  approved_registrations: number;
  gyms_with_qr_enabled: number;
  gyms_using_qr_attendance: number;
  daily_attendance: DailyAttendanceBucket[];
}

export async function getSuperAdminContext(): Promise<SuperAdminContext | null> {
  if (!isSupabaseEnvConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return null;
  }

  // Optional env-level allowlist defense-in-depth
  const envAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (envAdminEmail && user.email.toLowerCase() !== envAdminEmail) {
    return null;
  }

  const { data: isAdmin, error } = await supabase.rpc('bind_super_admin_user');
  if (error || !isAdmin) {
    return null;
  }

  const { data: aalData } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  const hasMfaEnrolled = aalData?.nextLevel === 'aal2';
  const mfaRequired =
    hasMfaEnrolled && aalData?.currentLevel !== 'aal2';

  return {
    userId: user.id,
    email: user.email,
    mfaRequired,
    hasMfaEnrolled,
  };
}

export async function fetchSuperAdminOverview(
  supabase: SupabaseClient,
  days = 30
): Promise<SuperAdminOverview> {
  const { data, error } = await supabase.rpc('get_super_admin_overview', {
    p_days: days,
  });
  if (error) throw new Error(error.message);
  return data as SuperAdminOverview;
}

export async function fetchSuperAdminGyms(
  supabase: SupabaseClient
): Promise<SuperAdminGymRow[]> {
  const { data, error } = await supabase.rpc('get_super_admin_gyms');
  if (error) throw new Error(error.message);
  return (data ?? []) as SuperAdminGymRow[];
}

export async function fetchSuperAdminGymDetail(
  supabase: SupabaseClient,
  gymId: string
): Promise<SuperAdminGymDetail | null> {
  const { data, error } = await supabase.rpc('get_super_admin_gym_detail', {
    p_gym_id: gymId,
  });
  if (error) throw new Error(error.message);
  return (data as SuperAdminGymDetail | null) ?? null;
}

export async function fetchSuperAdminUsage(
  supabase: SupabaseClient,
  days = 30
): Promise<SuperAdminUsageAnalytics> {
  const { data, error } = await supabase.rpc(
    'get_super_admin_usage_analytics',
    { p_days: days }
  );
  if (error) throw new Error(error.message);
  return data as SuperAdminUsageAnalytics;
}
