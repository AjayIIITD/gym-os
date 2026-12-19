import { PublicJoinClient } from '@/components/join/PublicJoinClient';

export default async function PublicJoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicJoinClient token={token} />;
}
