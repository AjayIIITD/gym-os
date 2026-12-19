'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Copy,
  Check,
  Download,
  Printer,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ensureGymRegistrationQr,
  regenerateGymRegistrationQr,
  updateGymRegistrationQr,
} from '@/services/qr';
import { Badge } from '@/components/ui/Badge';
import type { GymRegistrationQr } from '@/types/database';

interface GymRegistrationQrSectionProps {
  gymName: string;
  isOwner: boolean;
}

export function GymRegistrationQrSection({
  gymName,
  isOwner,
}: GymRegistrationQrSectionProps) {
  const [qrConfig, setQrConfig] = useState<GymRegistrationQr | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [welcomeMsg, setWelcomeMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const registrationUrl =
    qrConfig && typeof window !== 'undefined'
      ? `${window.location.origin}/join/${qrConfig.token}`
      : '';

  async function renderQr(token: string) {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/join/${token}`;
    const dataUrl = await QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    setQrDataUrl(dataUrl);
  }

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const cfg = await ensureGymRegistrationQr(supabase);
        setQrConfig(cfg);
        setWelcomeMsg(cfg.welcome_message ?? '');
        await renderQr(cfg.token);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load QR configuration.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handleToggleEnabled() {
    if (!qrConfig) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const updated = await updateGymRegistrationQr(supabase, qrConfig.id, {
        enabled: !qrConfig.enabled,
      });
      setQrConfig(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update QR status.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveWelcome() {
    if (!qrConfig) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const updated = await updateGymRegistrationQr(supabase, qrConfig.id, {
        welcome_message: welcomeMsg.trim() || 'Welcome! Join our gym.',
      });
      setQrConfig(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save message.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerate() {
    if (
      !window.confirm(
        'Regenerate QR code? The previous QR code and link will immediately stop working.'
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const updated = await regenerateGymRegistrationQr(supabase);
      setQrConfig(updated);
      await renderQr(updated.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate QR.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    if (!registrationUrl) return;
    await navigator.clipboard.writeText(registrationUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${gymName.toLowerCase().replace(/\s+/g, '-')}-registration-qr.png`;
    link.click();
  }

  function handlePrint() {
    if (!qrDataUrl) return;
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) return;
    win.document.write(`
      <html>
        <head><title>${gymName} — Registration QR</title></head>
        <body style="font-family: system-ui, sans-serif; text-align: center; padding: 40px;">
          <h1 style="margin-bottom: 6px;">${gymName}</h1>
          <p style="color: #475569; margin-bottom: 24px;">Scan to register & choose your membership plan</p>
          <img src="${qrDataUrl}" style="width: 280px; height: 280px; border: 1px solid #e2e8f0; border-radius: 16px; padding: 12px;" />
          <p style="margin-top: 20px; font-size: 12px; color: #64748b;">${registrationUrl}</p>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              QR Registration
            </h3>
            {qrConfig && (
              <Badge variant={qrConfig.enabled ? 'success' : 'neutral'}>
                {qrConfig.enabled ? 'Enabled' : 'Disabled'}
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Print or share this QR code so new customers can self-register in their browser without installing an app.
          </p>
        </div>

        {isOwner && qrConfig && (
          <button
            type="button"
            disabled={saving}
            onClick={handleToggleEnabled}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {qrConfig.enabled ? 'Disable Public QR' : 'Enable Public QR'}
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center text-sm text-slate-500 py-6">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading QR code...
        </div>
      ) : qrConfig ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] items-start">
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`${gymName} Registration QR`}
                className="h-44 w-44 rounded-lg bg-white p-2 border border-slate-200"
              />
            )}
            <p className="mt-2.5 text-xs font-medium text-slate-600 text-center">
              {gymName}
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Public Registration Link
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={registrationUrl}
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Poster
              </button>
              {isOwner && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRegenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerate Token
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                Customer Welcome Message
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  disabled={!isOwner}
                  value={welcomeMsg}
                  onChange={(e) => setWelcomeMsg(e.target.value)}
                  placeholder="Welcome! Fill in your details to join."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
                {isOwner && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveWelcome}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Save
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
