import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getAuthContext, isSupabaseEnvConfigured } from '@/services/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseEnvConfigured()) {
    redirect('/');
  }

  const auth = await getAuthContext();
  if (!auth) {
    redirect('/login');
  }
  if (!auth.profile || !auth.gym) {
    redirect('/onboarding');
  }

  return (
    <DashboardShell gym={auth.gym} profile={auth.profile}>
      {children}
    </DashboardShell>
  );
}
