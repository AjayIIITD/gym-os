'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  RefreshCw,
  Ban,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  getMemberQrPass,
  regenerateMemberQrPass,
  revokeMemberQrPass,
} from '@/services/qr';
import { Badge } from '@/components/ui/Badge';
import type { MemberQrPass } from '@/types/database';

interface MemberQrPassCardProps {
  memberId: string;
  memberName: string;
}

export function MemberQrPassCard({
  memberId,
  memberName,
}: MemberQrPassCardProps) {
  const [pass, setPass] = useState<MemberQrPass | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function renderToken(token: string) {
    const url = await QRCode.toDataURL(token, {
      width: 400,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    setQrDataUrl(url);
  }

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        let row = await getMemberQrPass(supabase, memberId);
        if (!row) {
          row = await regenerateMemberQrPass(supabase, memberId);
        }
        setPass(row);
        if (row.is_active) {
          await renderToken(row.token);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load member QR pass.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [memberId]);

  async function handleRegenerate() {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const updated = await regenerateMemberQrPass(supabase, memberId);
      setPass(updated);
      await renderToken(updated.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate pass.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke() {
    if (!window.confirm('Revoke this member QR pass?')) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const updated = await revokeMemberQrPass(supabase, memberId);
      setPass(updated);
      setQrDataUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke pass.');
    } finally {
      setSaving(false);
    }
  }

  function handleDownload() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${memberName.toLowerCase().replace(/\s+/g, '-')}-qr-pass.png`;
    link.click();
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-slate-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Digital Member QR Pass
          </h3>
        </div>
        {pass && (
          <Badge variant={pass.is_active ? 'success' : 'danger'}>
            {pass.is_active ? 'Active' : 'Revoked'}
          </Badge>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center text-xs text-slate-500 py-4">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Generating QR pass...
        </div>
      ) : pass ? (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          {pass.is_active && qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${memberName} QR Pass`}
              className="h-32 w-32 rounded-xl border border-slate-200 bg-white p-1.5"
            />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
              Pass Revoked
            </div>
          )}

          <div className="flex-1 space-y-2.5 text-xs text-slate-600">
            <p>
              Scan this pass at the gym reception to mark daily attendance. It
              uses a revocable token and does not expose raw database IDs.
            </p>
            <div className="flex flex-wrap gap-2">
              {pass.is_active && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Pass
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {pass.is_active ? 'Regenerate' : 'Re-activate'}
              </button>
              {pass.is_active && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRevoke}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Revoke
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
