import { redirect } from 'next/navigation';
import { Dumbbell, KeyRound, Database } from 'lucide-react';
import { getAuthContext, isSupabaseEnvConfigured } from '@/services/auth';

export default async function HomePage() {
  if (!isSupabaseEnvConfigured()) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">
                GYM OS — Setup Required
              </h1>
              <p className="text-sm text-slate-500">
                Connect your Supabase project to activate authentication and RLS.
              </p>
            </div>
          </div>

          <ol className="space-y-4 text-sm text-slate-700">
            <li className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <Database className="h-4 w-4 mt-0.5 text-slate-700 shrink-0" />
              <div>
                <p className="font-medium text-slate-900">
                  1. Run the SQL migration
                </p>
                <p className="text-slate-600 mt-0.5">
                  Execute{' '}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                    supabase/migrations/0001_initial_schema.sql
                  </code>{' '}
                  in your Supabase SQL Editor.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <KeyRound className="h-4 w-4 mt-0.5 text-slate-700 shrink-0" />
              <div>
                <p className="font-medium text-slate-900">
                  2. Configure environment variables
                </p>
                <p className="text-slate-600 mt-0.5">
                  Copy{' '}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                    .env.local.example
                  </code>{' '}
                  to{' '}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                    .env.local
                  </code>{' '}
                  and add{' '}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>{' '}
                  and{' '}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>
                  .
                </p>
              </div>
            </li>
          </ol>
        </div>
      </main>
    );
  }

  const auth = await getAuthContext();
  if (!auth) {
    redirect('/login');
  }
  if (!auth.profile || !auth.gym) {
    redirect('/onboarding');
  }
  redirect('/dashboard');
}
