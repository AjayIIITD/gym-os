import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { AttendanceClient } from '@/components/attendance/AttendanceClient';

export default async function AttendancePage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return <AttendanceClient gymId={auth.gym.id} userId={auth.userId} />;
}
