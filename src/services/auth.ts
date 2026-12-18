import { createClient } from '@/lib/supabase/server';
import type { Gym, Profile } from '@/types/database';

export interface AuthContext {
  userId: string;
  email: string | null;
  profile: Profile | null;
  gym: Gym | null;
}

export function isSupabaseEnvConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function getAuthContext(): Promise<AuthContext | null> {
  if (!isSupabaseEnvConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle<Profile>();

  if (!profile) {
    return {
      userId: user.id,
      email: user.email ?? null,
      profile: null,
      gym: null,
    };
  }

  const { data: gym } = await supabase
    .from('gyms')
    .select('*')
    .eq('id', profile.gym_id)
    .maybeSingle<Gym>();

  return {
    userId: user.id,
    email: user.email ?? null,
    profile,
    gym,
  };
}
