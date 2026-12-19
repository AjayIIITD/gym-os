import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { RegistrationsClient } from '@/components/registrations/RegistrationsClient';

export default async function RegistrationsPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return <RegistrationsClient currency={auth.gym.currency} />;
}
