'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  UserPlus,
  Check,
  X,
  Phone,
  Eye,
  Loader2,
  AlertCircle,
  IndianRupee,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  approveRegistrationRequest,
  listRegistrationRequests,
  rejectRegistrationRequest,
} from '@/services/qr';
import { formatCurrency, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { RegistrationRequest, RegistrationStatus } from '@/types/database';

interface RegistrationsClientProps {
  currency: string;
}

export function RegistrationsClient({ currency }: RegistrationsClientProps) {
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<RegistrationStatus>('pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] =
    useState<RegistrationRequest | null>(null);

  async function loadRequests() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const rows = await listRegistrationRequests(supabase);
      setRequests(rows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load registrations.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, []);

  const counts = useMemo(
    () => ({
      pending: requests.filter((r) => r.registration_status === 'pending').length,
      approved: requests.filter((r) => r.registration_status === 'approved').length,
      rejected: requests.filter((r) => r.registration_status === 'rejected').length,
    }),
    [requests]
  );

  const filtered = useMemo(
    () => requests.filter((r) => r.registration_status === tab),
    [requests, tab]
  );

  async function handleApprove(requestId: string) {
    if (processingId) return;
    setProcessingId(requestId);
    setError(null);
    try {
      const supabase = createClient();
      await approveRegistrationRequest(supabase, requestId);
      setSelectedRequest(null);
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to approve registration.'
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function handleReject(requestId: string) {
    if (processingId) return;
    const reason = window.prompt('Optional rejection reason:');
    if (reason === null) return;
    setProcessingId(requestId);
    setError(null);
    try {
      const supabase = createClient();
      await rejectRegistrationRequest(supabase, requestId, reason);
      setSelectedRequest(null);
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to reject registration.'
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Registrations</h2>
        <p className="text-sm text-slate-500">
          Review and approve self-service QR registration requests from prospective members.
        </p>
      </div>

      {/* Status Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {(
          [
            { key: 'pending', label: `Pending (${counts.pending})` },
            { key: 'approved', label: `Approved (${counts.approved})` },
            { key: 'rejected', label: `Rejected (${counts.rejected})` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === t.key
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading registration requests...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={`No ${tab} registrations`}
          description={
            tab === 'pending'
              ? 'Share your Gym Registration QR from Settings so customers can self-register.'
              : `No ${tab} registration requests yet.`
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Selected Plan</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">
                        {req.customer_name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {req.phone}
                        {req.email ? ` · ${req.email}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">
                        {req.plan_name_snapshot}
                      </p>
                      <p className="text-xs text-slate-500">
                        {req.plan_duration_days_snapshot}d ·{' '}
                        {formatCurrency(Number(req.plan_price_snapshot), currency)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 text-xs">
                      {formatDate(req.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          req.payment_status === 'paid'
                            ? 'success'
                            : req.payment_status === 'failed'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {req.payment_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          req.registration_status === 'approved'
                            ? 'success'
                            : req.registration_status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {req.registration_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRequest(req)}
                          title="View details"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <a
                          href={`tel:${req.phone}`}
                          title="Call customer"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Phone className="h-4 w-4" />
                        </a>

                        {req.registration_status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={processingId === req.id}
                              onClick={() => handleApprove(req.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              {processingId === req.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={processingId === req.id}
                              onClick={() => handleReject(req.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                        {req.registration_status === 'approved' &&
                          req.created_member_id && (
                            <>
                              <Link
                                href={`/members/${req.created_member_id}`}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Member Profile
                              </Link>
                              <Link
                                href="/payments"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <IndianRupee className="h-3 w-3" />
                                Pay
                              </Link>
                            </>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        title="Registration Details"
        subtitle={
          selectedRequest
            ? `Submitted on ${formatDate(selectedRequest.created_at)}`
            : undefined
        }
      >
        {selectedRequest && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Customer Name</p>
                <p className="font-medium text-slate-900">
                  {selectedRequest.customer_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-mono text-slate-900">{selectedRequest.phone}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="text-slate-900">{selectedRequest.email || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Date of Birth</p>
                <p className="text-slate-900">
                  {selectedRequest.date_of_birth
                    ? formatDate(selectedRequest.date_of_birth)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Gender</p>
                <p className="capitalize text-slate-900">
                  {selectedRequest.gender || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Emergency Contact</p>
                <p className="text-slate-900">
                  {selectedRequest.emergency_contact || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Selected Plan</p>
                <p className="font-medium text-slate-900">
                  {selectedRequest.plan_name_snapshot} (
                  {formatCurrency(
                    Number(selectedRequest.plan_price_snapshot),
                    currency
                  )}
                  )
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Payment Choice</p>
                <p className="text-slate-900 capitalize">
                  {selectedRequest.payment_method_choice.replace('_', ' ')} (
                  {selectedRequest.payment_status})
                </p>
              </div>
            </div>

            {selectedRequest.rejection_reason && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <strong>Rejection reason:</strong>{' '}
                {selectedRequest.rejection_reason}
              </div>
            )}

            {selectedRequest.registration_status === 'pending' && (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={processingId === selectedRequest.id}
                  onClick={() => handleReject(selectedRequest.id)}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={processingId === selectedRequest.id}
                  onClick={() => handleApprove(selectedRequest.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  {processingId === selectedRequest.id && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Approve & Create Member
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
