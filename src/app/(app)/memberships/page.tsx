import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { MembershipsClient } from '@/components/memberships/MembershipsClient';

export default async function MembershipsPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return <MembershipsClient currency={auth.gym.currency} />;
}
