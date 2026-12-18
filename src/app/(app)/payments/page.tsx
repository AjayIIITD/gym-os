import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { PaymentsClient } from '@/components/payments/PaymentsClient';

export default async function PaymentsPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return (
    <PaymentsClient
      currency={auth.gym.currency}
      userId={auth.userId}
      isOwner={auth.profile.role === 'owner'}
    />
  );
}
