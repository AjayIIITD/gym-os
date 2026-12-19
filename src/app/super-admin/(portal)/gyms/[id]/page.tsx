import { GymDetailClient } from '@/components/super-admin/GymDetailClient';

export default async function SuperAdminGymDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GymDetailClient gymId={id} />;
}
