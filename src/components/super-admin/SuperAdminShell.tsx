'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Shield,
  LayoutDashboard,
  Building2,
  Users,
  TrendingUp,
  Activity,
  Menu,
  X,
  LogOut,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Modal } from '@/components/ui/Modal';

const ADMIN_NAV = [
  { href: '/super-admin/overview', label: 'Overview', icon: LayoutDashboard },
  { href: '/super-admin/gyms', label: 'Gyms', icon: Building2 },
  { href: '/super-admin/members', label: 'Member Analytics', icon: Users },
  { href: '/super-admin/retention', label: 'Retention', icon: TrendingUp },
  { href: '/super-admin/usage', label: 'Platform Usage', icon: Activity },
];

interface SuperAdminShellProps {
  adminEmail: string;
  hasMfaEnrolled: boolean;
  children: ReactNode;
}

export function SuperAdminShell({
  adminEmail,
  hasMfaEnrolled,
  children,
}: SuperAdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Optional MFA enrollment modal
  const [mfaOpen, setMfaOpen] = useState(false);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);

  const activeNav =
    ADMIN_NAV.find(
      (i) => pathname === i.href || pathname.startsWith(`${i.href}/`)
    ) ?? ADMIN_NAV[0];

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/super-admin/login');
    router.refresh();
  }

  async function handleStartMfaEnroll() {
    setMfaOpen(true);
    setMfaMsg(null);
    setMfaBusy(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'GYM OS Super Admin',
      });
      if (error) {
        setMfaMsg(error.message);
        return;
      }
      setFactorId(data.id);
      setQrSvg(data.totp.qr_code);
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleConfirmMfa() {
    if (!factorId || !verifyCode.trim()) return;
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const supabase = createClient();
      const { data: challenge, error: chErr } =
        await supabase.auth.mfa.challenge({ factorId });
      if (chErr) {
        setMfaMsg(chErr.message);
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: verifyCode.trim(),
      });
      if (verErr) {
        setMfaMsg(verErr.message);
        return;
      }
      setMfaOpen(false);
      router.refresh();
    } finally {
      setMfaBusy(false);
    }
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-slate-200">
          <div className="h-9 w-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              GYM OS Admin
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Private SaaS Portal
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 space-y-2.5">
        <p className="text-xs font-medium text-slate-700 truncate">
          {adminEmail}
        </p>
        {!hasMfaEnrolled && (
          <button
            type="button"
            onClick={handleStartMfaEnroll}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Enable MFA (TOTP)
          </button>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 bg-white">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="flex h-14 items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-base font-semibold text-slate-900">
                {activeNav.label}
              </h1>
            </div>

            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              No Financial Data · Aggregate Only
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <Modal
        open={mfaOpen}
        onClose={() => setMfaOpen(false)}
        title="Enable Two-Factor Authentication"
        subtitle="Scan this QR code with Google Authenticator or 1Password."
      >
        <div className="space-y-4">
          {mfaMsg && (
            <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {mfaMsg}
            </p>
          )}
          {mfaBusy && !qrSvg ? (
            <div className="flex items-center justify-center py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Generating TOTP secret...
            </div>
          ) : qrSvg ? (
            <div className="flex flex-col items-center space-y-3">
              <img
                src={qrSvg}
                alt="MFA QR"
                className="h-44 w-44 rounded-xl border border-slate-200 p-2"
              />
              <input
                type="text"
                inputMode="numeric"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-sm"
              />
              <button
                type="button"
                disabled={mfaBusy || !verifyCode.trim()}
                onClick={handleConfirmMfa}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Verify &amp; Enable MFA
              </button>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
