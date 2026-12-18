import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { MembersClient } from '@/components/members/MembersClient';

export default async function MembersPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return <MembersClient gymId={auth.gym.id} currency={auth.gym.currency} />;
}
