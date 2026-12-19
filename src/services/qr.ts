import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Gender,
  GymRegistrationQr,
  MemberQrPass,
  RegistrationRequest,
  ScanQrAttendanceResult,
} from '@/types/database';

export interface PublicGymPlan {
  id: string;
  name: string;
  duration_type: string;
  duration_days: number;
  price: number;
}

export interface PublicGymLookup {
  valid: boolean;
  reason?: 'invalid_token' | 'disabled';
  gym?: {
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    currency: string;
    welcome_message: string | null;
  };
  plans?: PublicGymPlan[];
}

export interface PublicRegistrationReceipt {
  request_id: string;
  gym_name: string;
  customer_name: string;
  plan_name: string;
  plan_price: number;
  currency: string;
  registration_status: string;
  payment_status: string;
}

// ---------------------------------------------------------------------------
// Owner: Gym Registration QR
// ---------------------------------------------------------------------------
export async function ensureGymRegistrationQr(
  supabase: SupabaseClient
): Promise<GymRegistrationQr> {
  const { data, error } = await supabase.rpc('ensure_gym_registration_qr');
  if (error) throw new Error(error.message);
  return data as GymRegistrationQr;
}

export async function updateGymRegistrationQr(
  supabase: SupabaseClient,
  id: string,
  updates: { enabled?: boolean; welcome_message?: string }
): Promise<GymRegistrationQr> {
  const { data, error } = await supabase
    .from('gym_registration_qr')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single<GymRegistrationQr>();

  if (error) throw new Error(error.message);
  return data;
}

export async function regenerateGymRegistrationQr(
  supabase: SupabaseClient
): Promise<GymRegistrationQr> {
  const { data, error } = await supabase.rpc('regenerate_gym_registration_qr');
  if (error) throw new Error(error.message);
  return data as GymRegistrationQr;
}

// ---------------------------------------------------------------------------
// Public Customer Registration (/join/[token])
// ---------------------------------------------------------------------------
export async function fetchPublicGymByToken(
  supabase: SupabaseClient,
  token: string
): Promise<PublicGymLookup> {
  const { data, error } = await supabase.rpc('get_public_gym_for_registration', {
    p_token: token,
  });
  if (error) throw new Error(error.message);
  return data as PublicGymLookup;
}

export async function submitPublicRegistration(
  supabase: SupabaseClient,
  input: {
    token: string;
    customer_name: string;
    phone: string;
    email?: string;
    date_of_birth?: string;
    gender?: Gender | '';
    emergency_contact?: string;
    plan_id: string;
    idempotency_key: string;
  }
): Promise<PublicRegistrationReceipt> {
  const { data, error } = await supabase.rpc('submit_public_registration', {
    p_token: input.token,
    p_customer_name: input.customer_name.trim(),
    p_phone: input.phone.trim(),
    p_email: input.email?.trim() || null,
    p_date_of_birth: input.date_of_birth || null,
    p_gender: input.gender || null,
    p_emergency_contact: input.emergency_contact?.trim() || null,
    p_plan_id: input.plan_id,
    p_idempotency_key: input.idempotency_key,
  });
  if (error) throw new Error(error.message);
  return data as PublicRegistrationReceipt;
}

// ---------------------------------------------------------------------------
// Owner: Registration Requests Management
// ---------------------------------------------------------------------------
export async function listRegistrationRequests(
  supabase: SupabaseClient
): Promise<RegistrationRequest[]> {
  const { data, error } = await supabase
    .from('registration_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as RegistrationRequest[];
}

export async function approveRegistrationRequest(
  supabase: SupabaseClient,
  requestId: string
): Promise<string> {
  const { data, error } = await supabase.rpc('approve_registration_request', {
    p_request_id: requestId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function rejectRegistrationRequest(
  supabase: SupabaseClient,
  requestId: string,
  reason?: string
): Promise<void> {
  const { error } = await supabase.rpc('reject_registration_request', {
    p_request_id: requestId,
    p_reason: reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Member QR Passes & QR Attendance Scan
// ---------------------------------------------------------------------------
export async function getMemberQrPass(
  supabase: SupabaseClient,
  memberId: string
): Promise<MemberQrPass | null> {
  const { data, error } = await supabase
    .from('member_qr_passes')
    .select('*')
    .eq('member_id', memberId)
    .maybeSingle<MemberQrPass>();

  if (error) throw new Error(error.message);
  return data;
}

export async function regenerateMemberQrPass(
  supabase: SupabaseClient,
  memberId: string
): Promise<MemberQrPass> {
  const { data, error } = await supabase.rpc('regenerate_member_qr_pass', {
    p_member_id: memberId,
  });
  if (error) throw new Error(error.message);
  return data as MemberQrPass;
}

export async function revokeMemberQrPass(
  supabase: SupabaseClient,
  memberId: string
): Promise<MemberQrPass> {
  const { data, error } = await supabase.rpc('revoke_member_qr_pass', {
    p_member_id: memberId,
  });
  if (error) throw new Error(error.message);
  return data as MemberQrPass;
}

export async function scanMemberQrAttendance(
  supabase: SupabaseClient,
  token: string
): Promise<ScanQrAttendanceResult> {
  const { data, error } = await supabase.rpc('scan_member_qr_attendance', {
    p_token: token.trim(),
  });
  if (error) throw new Error(error.message);
  return data as ScanQrAttendanceResult;
}
