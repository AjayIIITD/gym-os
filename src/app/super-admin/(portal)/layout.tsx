import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getSuperAdminContext } from '@/services/superAdminServer';
import { SuperAdminShell } from '@/components/super-admin/SuperAdminShell';

export default async function SuperAdminPortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await getSuperAdminContext();

  if (!admin || admin.mfaRequired) {
    redirect('/super-admin/login');
  }

  return (
    <SuperAdminShell
      adminEmail={admin.email}
      hasMfaEnrolled={admin.hasMfaEnrolled}
    >
      {children}
    </SuperAdminShell>
  );
}
