import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { MemberDetailClient } from '@/components/members/MemberDetailClient';

export default async function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  const { id } = await params;
  return <MemberDetailClient memberId={id} currency={auth.gym.currency} />;
}
