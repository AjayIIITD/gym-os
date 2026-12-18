import type { SupabaseClient } from '@supabase/supabase-js';
import type { Attendance, GymMember } from '@/types/database';

export interface AttendanceWithMember extends Attendance {
  member: Pick<GymMember, 'id' | 'full_name' | 'phone' | 'status'> | null;
}

export async function listAttendance(
  supabase: SupabaseClient,
  limit = 150
): Promise<AttendanceWithMember[]> {
  const { data, error } = await supabase
    .from('attendance')
    .select('*, member:gym_members(id, full_name, phone, status)')
    .order('attendance_date', { ascending: false })
    .order('check_in_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as AttendanceWithMember[];
}

export async function markAttendance(
  supabase: SupabaseClient,
  gymId: string,
  memberId: string,
  markedBy: string,
  attendanceDate: string
): Promise<void> {
  const { error } = await supabase.from('attendance').insert({
    gym_id: gymId,
    member_id: memberId,
    attendance_date: attendanceDate,
    marked_by: markedBy,
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('Attendance is already marked for this member today.');
    }
    throw new Error(error.message);
  }
}

export async function deleteAttendance(
  supabase: SupabaseClient,
  attendanceId: string
): Promise<void> {
  const { error } = await supabase
    .from('attendance')
    .delete()
    .eq('id', attendanceId);

  if (error) throw new Error(error.message);
}
