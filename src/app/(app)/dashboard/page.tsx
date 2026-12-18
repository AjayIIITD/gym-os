import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { DashboardClient } from '@/components/dashboard/DashboardClient';

export default async function DashboardPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return (
    <DashboardClient
      currency={auth.gym.currency}
      gymName={auth.gym.name}
    />
  );
}
