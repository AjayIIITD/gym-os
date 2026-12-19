'use client';

import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { scanMemberQrAttendance } from '@/services/qr';
import { formatDate } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import type { ScanQrAttendanceResult } from '@/types/database';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onAttendanceMarked: () => void;
}

export function QrScannerModal({
  open,
  onClose,
  onAttendanceMarked,
}: QrScannerModalProps) {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<ScanQrAttendanceResult | null>(null);
  const [manualToken, setManualToken] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<string | null>(null);

  async function processToken(token: string) {
    if (processing || !token.trim()) return;
    setProcessing(true);
    try {
      const supabase = createClient();
      const res = await scanMemberQrAttendance(supabase, token);
      setResult(res);
      if (res.status === 'success') {
        onAttendanceMarked();
      }
    } catch (err) {
      setResult({
        status: 'invalid',
        message:
          err instanceof Error ? err.message : 'Failed to validate QR pass.',
      });
    } finally {
      setProcessing(false);
    }
  }

  useEffect(() => {
    if (!open) {
      setResult(null);
      setCameraError(null);
      lastScannedRef.current = null;
      return;
    }

    let cancelled = false;
    const elementId = 'gym-os-qr-reader';

    async function startCamera() {
      try {
        const scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (cancelled || lastScannedRef.current === decodedText) return;
            lastScannedRef.current = decodedText;
            await processToken(decodedText);
          },
          () => {}
        );
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Camera permission denied or camera unavailable.'
          );
        }
      }
    }

    const timer = setTimeout(startCamera, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {});
      }
    };
  }, [open]);

  function handleScanAnother() {
    setResult(null);
    lastScannedRef.current = null;
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Member QR Pass"
      subtitle="Point the camera at the member's digital QR pass to mark attendance."
    >
      <div className="space-y-4">
        {result ? (
          <div
            className={`rounded-xl border p-5 text-center space-y-3 ${
              result.status === 'success'
                ? 'border-emerald-200 bg-emerald-50'
                : result.status === 'already_marked' || result.status === 'expired'
                ? 'border-amber-200 bg-amber-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm">
              {result.status === 'success' ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : result.status === 'already_marked' ||
                result.status === 'expired' ? (
                <AlertTriangle className="h-6 w-6 text-amber-600" />
              ) : (
                <XCircle className="h-6 w-6 text-red-600" />
              )}
            </div>

            <div>
              {result.member_name && (
                <h3 className="text-base font-semibold text-slate-900">
                  {result.member_name}
                </h3>
              )}
              <p className="text-sm text-slate-700 mt-1">{result.message}</p>
            </div>

            {(result.plan_name || result.expiry_date || result.check_in_at) && (
              <div className="rounded-lg bg-white/80 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
                {result.plan_name && (
                  <p>
                    Plan: <strong className="text-slate-900">{result.plan_name}</strong>
                  </p>
                )}
                {result.expiry_date && (
                  <p>
                    Expiry:{' '}
                    <strong className="text-slate-900">
                      {formatDate(result.expiry_date)}
                    </strong>
                  </p>
                )}
                {result.check_in_at && (
                  <p>
                    Check-in:{' '}
                    <strong className="text-slate-900">
                      {new Date(result.check_in_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </strong>
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleScanAnother}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Scan Next Member
            </button>
          </div>
        ) : (
          <>
            {cameraError ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 space-y-1">
                <div className="flex items-center gap-2 font-medium">
                  <Camera className="h-4 w-4" />
                  Camera unavailable
                </div>
                <p>{cameraError}</p>
                <p>You can still enter a QR token below or use manual check-in.</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <div id="gym-os-qr-reader" className="w-full min-h-[260px]" />
              </div>
            )}

            {processing && (
              <div className="flex items-center justify-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                Validating QR pass...
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Or paste member QR token..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={processing || !manualToken.trim()}
                onClick={() => processToken(manualToken)}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Verify
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
