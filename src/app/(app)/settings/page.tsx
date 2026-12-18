import { redirect } from 'next/navigation';
import { getAuthContext } from '@/services/auth';
import { SettingsClient } from '@/components/settings/SettingsClient';

export default async function SettingsPage() {
  const auth = await getAuthContext();
  if (!auth?.profile || !auth?.gym) {
    redirect('/login');
  }

  return (
    <SettingsClient
      gym={auth.gym}
      isOwner={auth.profile.role === 'owner'}
    />
  );
}
