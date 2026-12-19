export type UserRole = 'owner' | 'staff';
export type MemberStatus = 'active' | 'inactive';
export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type DurationType = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';
export type MembershipStatus = 'active' | 'expired' | 'cancelled';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'other';
export type PaymentStatus = 'paid' | 'partial' | 'pending' | 'voided';
export type AttendanceSource = 'manual' | 'qr';
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';
export type RegistrationPaymentStatus = 'pending' | 'paid' | 'failed';

export interface Gym {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  gym_id: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface GymMember {
  id: string;
  gym_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  age: number | null;
  gender: Gender | null;
  emergency_contact: string | null;
  join_date: string;
  status: MemberStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MembershipPlan {
  id: string;
  gym_id: string;
  name: string;
  duration_type: DurationType;
  duration_days: number;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Membership {
  id: string;
  gym_id: string;
  member_id: string;
  plan_id: string | null;
  plan_name: string;
  duration_type: DurationType;
  price: number;
  start_date: string;
  end_date: string;
  status: MembershipStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  gym_id: string;
  member_id: string;
  membership_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  status: PaymentStatus;
  notes: string | null;
  recorded_by: string | null;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_at: string;
}

export interface Attendance {
  id: string;
  gym_id: string;
  member_id: string;
  attendance_date: string;
  check_in_at: string;
  marked_by: string | null;
  source: AttendanceSource;
  created_at: string;
}

export interface GymRegistrationQr {
  id: string;
  gym_id: string;
  token: string;
  enabled: boolean;
  welcome_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegistrationRequest {
  id: string;
  gym_id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  date_of_birth: string | null;
  gender: Gender | null;
  emergency_contact: string | null;
  membership_plan_id: string | null;
  plan_name_snapshot: string;
  plan_duration_days_snapshot: number;
  plan_duration_type_snapshot: DurationType;
  plan_price_snapshot: number;
  registration_status: RegistrationStatus;
  payment_method_choice: 'pay_at_gym' | 'pay_online';
  payment_status: RegistrationPaymentStatus;
  payment_reference: string | null;
  created_member_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemberQrPass {
  id: string;
  gym_id: string;
  member_id: string;
  token: string;
  is_active: boolean;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScanQrAttendanceResult {
  status: 'success' | 'already_marked' | 'expired' | 'inactive' | 'invalid';
  member_id?: string;
  member_name?: string;
  plan_name?: string | null;
  expiry_date?: string | null;
  check_in_at?: string | null;
  message: string;
}
