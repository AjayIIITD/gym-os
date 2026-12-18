'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  Plus,
  Search,
  Loader2,
  AlertCircle,
  Ban,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  getPaymentTotalsAndBalances,
  listPayments,
  recordPayment,
  voidPayment,
  type MemberBalanceSummary,
  type PaymentDashboardTotals,
  type PaymentWithRelations,
} from '@/services/payments';
import { formatCurrency, formatDate, todayISODate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { Membership, PaymentMethod } from '@/types/database';

interface PaymentsClientProps {
  currency: string;
  userId: string;
  isOwner: boolean;
}

export function PaymentsClient({
  currency,
  userId,
  isOwner,
}: PaymentsClientProps) {
  const [payments, setPayments] = useState<PaymentWithRelations[]>([]);
  const [totals, setTotals] = useState<PaymentDashboardTotals | null>(null);
  const [membershipsByMember, setMembershipsByMember] = useState<
    Map<string, Membership[]>
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Record Payment Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedMembershipId, setSelectedMembershipId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISODate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const [payRows, summary, msRes] = await Promise.all([
        listPayments(supabase),
        getPaymentTotalsAndBalances(supabase),
        supabase
          .from('memberships')
          .select('*')
          .neq('status', 'cancelled')
          .order('start_date', { ascending: false }),
      ]);

      if (msRes.error) throw new Error(msRes.error.message);

      const grouped = new Map<string, Membership[]>();
      for (const ms of (msRes.data ?? []) as Membership[]) {
        const list = grouped.get(ms.member_id) ?? [];
        list.push(ms);
        grouped.set(ms.member_id, list);
      }

      setPayments(payRows);
      setTotals(summary);
      setMembershipsByMember(grouped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openRecordModal(preselectMember?: MemberBalanceSummary) {
    setFormError(null);
    const firstMemberId =
      preselectMember?.member_id ??
      totals?.memberBalances[0]?.member_id ??
      '';
    setSelectedMemberId(firstMemberId);
    const memberMs = membershipsByMember.get(firstMemberId) ?? [];
    setSelectedMembershipId(memberMs[0]?.id ?? '');
    setAmount(
      preselectMember && preselectMember.outstanding_balance > 0
        ? String(preselectMember.outstanding_balance)
        : ''
    );
    setPaymentDate(todayISODate());
    setPaymentMethod('upi');
    setNotes('');
    setModalOpen(true);
  }

  function handleMemberChange(memberId: string) {
    setSelectedMemberId(memberId);
    const memberMs = membershipsByMember.get(memberId) ?? [];
    setSelectedMembershipId(memberMs[0]?.id ?? '');
  }

  async function handleRecordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (!selectedMemberId) {
      setFormError('Please select a member.');
      return;
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setFormError('Payment amount must be greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      await recordPayment(supabase, {
        member_id: selectedMemberId,
        membership_id: selectedMembershipId || null,
        amount: numericAmount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        notes,
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVoidPayment(paymentId: string) {
    const reason = window.prompt('Reason for voiding this payment (auditable):');
    if (reason === null) return;
    try {
      const supabase = createClient();
      await voidPayment(supabase, paymentId, userId, reason);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to void payment.');
    }
  }

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        (p.member?.full_name.toLowerCase().includes(q) ?? false) ||
        (p.member?.phone.toLowerCase().includes(q) ?? false) ||
        p.payment_method.toLowerCase().includes(q)
    );
  }, [payments, search]);

  const pendingMembers = useMemo(
    () =>
      (totals?.memberBalances ?? []).filter((b) => b.outstanding_balance > 0),
    [totals]
  );

  const selectedMemberMs = membershipsByMember.get(selectedMemberId) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Payments</h2>
          <p className="text-sm text-slate-500">
            Record full or partial payments and monitor outstanding member balances.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openRecordModal()}
          disabled={(totals?.memberBalances.length ?? 0) === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Record Payment
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">This Month Collections</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totals?.monthlyCollections ?? 0, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Collections</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">
            {formatCurrency(totals?.totalCollections ?? 0, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Outstanding Balances</p>
          <p className="mt-1 text-xl font-semibold text-amber-700">
            {formatCurrency(totals?.totalOutstanding ?? 0, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Members with Dues</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {totals?.pendingCount ?? 0}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Pending Balances Quick Collect */}
      {pendingMembers.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Pending Payment Balances ({pendingMembers.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {pendingMembers.slice(0, 6).map((b) => (
              <div
                key={b.member_id}
                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    href={`/members/${b.member_id}`}
                    className="font-medium text-slate-900 hover:underline truncate block"
                  >
                    {b.full_name}
                  </Link>
                  <p className="text-xs text-amber-700 font-medium">
                    Due: {formatCurrency(b.outstanding_balance, currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openRecordModal(b)}
                  className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 shrink-0"
                >
                  Collect
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search payments by member, phone, or method..."
          className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading payment ledger...
        </div>
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          icon={IndianRupee}
          title="No payments recorded yet"
          description="Record cash, UPI, or bank transfer payments for your members."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Membership</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  {isOwner && <th className="px-4 py-3 text-right">Audit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPayments.map((p) => (
                  <tr
                    key={p.id}
                    className={
                      p.status === 'voided' ? 'bg-slate-50/70 opacity-70' : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-4 py-3.5">
                      {p.member ? (
                        <Link
                          href={`/members/${p.member.id}`}
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {p.member.full_name}
                        </Link>
                      ) : (
                        '—'
                      )}
                      {p.member && (
                        <p className="text-xs text-slate-500 font-mono">
                          {p.member.phone}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 text-xs">
                      {p.membership ? p.membership.plan_name : 'General / Account'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatDate(p.payment_date)}
                    </td>
                    <td className="px-4 py-3.5 uppercase text-xs font-medium text-slate-700">
                      {p.payment_method.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {formatCurrency(Number(p.amount), currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          p.status === 'paid'
                            ? 'success'
                            : p.status === 'partial'
                            ? 'warning'
                            : p.status === 'voided'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3.5 text-right">
                        {p.status !== 'voided' && (
                          <button
                            type="button"
                            onClick={() => handleVoidPayment(p.id)}
                            title="Void payment (preserves audit trail)"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                          >
                            <Ban className="h-3 w-3" />
                            Void
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Payment"
        subtitle="Partial payments are supported; balances update automatically."
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Member *
            </label>
            <select
              required
              value={selectedMemberId}
              onChange={(e) => handleMemberChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select member...</option>
              {(totals?.memberBalances ?? []).map((b) => (
                <option key={b.member_id} value={b.member_id}>
                  {b.full_name} ({b.phone}) — Due:{' '}
                  {formatCurrency(b.outstanding_balance, currency)}
                </option>
              ))}
            </select>
          </div>

          {selectedMemberMs.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Linked Membership (optional)
              </label>
              <select
                value={selectedMembershipId}
                onChange={(e) => setSelectedMembershipId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">General member account</option>
                {selectedMemberMs.map((ms) => (
                  <option key={ms.id} value={ms.id}>
                    {ms.plan_name} ({formatDate(ms.start_date)} →{' '}
                    {formatDate(ms.end_date)}) —{' '}
                    {formatCurrency(Number(ms.price), currency)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1500"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Method *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Notes <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt ref or partial payment note"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Recording...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
