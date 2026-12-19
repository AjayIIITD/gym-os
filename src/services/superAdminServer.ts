import { createClient } from '@/lib/supabase/server';
import { isSupabaseEnvConfigured } from '@/services/auth';

export interface SuperAdminContext {
  userId: string;
  email: string;
  mfaRequired: boolean;
  hasMfaEnrolled: boolean;
}

export async function getSuperAdminContext(): Promise<SuperAdminContext | null> {
  if (!isSupabaseEnvConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return null;
  }

  // Optional env-level allowlist defense-in-depth
  const envAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (envAdminEmail && user.email.toLowerCase() !== envAdminEmail) {
    return null;
  }

  const { data: isAdmin, error } = await supabase.rpc('bind_super_admin_user');
  if (error || !isAdmin) {
    return null;
  }

  const { data: aalData } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  const hasMfaEnrolled = aalData?.nextLevel === 'aal2';
  const mfaRequired =
    hasMfaEnrolled && aalData?.currentLevel !== 'aal2';

  return {
    userId: user.id,
    email: user.email,
    mfaRequired,
    hasMfaEnrolled,
  };
}
