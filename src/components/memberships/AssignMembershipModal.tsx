'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { assignOrRenewMembership } from '@/services/memberships';
import { addDaysToISODate, formatCurrency, formatDate, todayISODate } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import type { DurationType, GymMember, MembershipPlan } from '@/types/database';

interface AssignMembershipModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currency: string;
  plans: MembershipPlan[];
  members?: Pick<GymMember, 'id' | 'full_name' | 'phone' | 'status'>[];
  fixedMember?: Pick<GymMember, 'id' | 'full_name' | 'phone'> | null;
  defaultStartDate?: string;
}

const DURATION_DEFAULTS: Record<DurationType, number> = {
  monthly: 30,
  quarterly: 90,
  half_yearly: 180,
  yearly: 365,
  custom: 30,
};

export function AssignMembershipModal({
  open,
  onClose,
  onSuccess,
  currency,
  plans,
  members = [],
  fixedMember = null,
  defaultStartDate,
}: AssignMembershipModalProps) {
  const activePlans = useMemo(
    () => plans.filter((p) => p.is_active),
    [plans]
  );
  const [selectedMemberId, setSelectedMemberId] = useState(fixedMember?.id ?? '');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [planName, setPlanName] = useState('Monthly');
  const [durationType, setDurationType] = useState<DurationType>('monthly');
  const [durationDays, setDurationDays] = useState(30);
  const [price, setPrice] = useState('1500');
  const [startDate, setStartDate] = useState(defaultStartDate ?? todayISODate());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedMemberId(fixedMember?.id ?? members.find((m) => m.status === 'active')?.id ?? '');
    setStartDate(defaultStartDate ?? todayISODate());

    if (activePlans.length > 0) {
      const first = activePlans[0];
      setSelectedPlanId(first.id);
      setPlanName(first.name);
      setDurationType(first.duration_type);
      setDurationDays(first.duration_days);
      setPrice(String(first.price));
    } else {
      setSelectedPlanId('custom');
      setPlanName('Custom Plan');
      setDurationType('custom');
      setDurationDays(30);
      setPrice('1500');
    }
  }, [open, fixedMember?.id, defaultStartDate, activePlans, members]);

  function handlePlanSelect(planId: string) {
    setSelectedPlanId(planId);
    if (planId === 'custom') {
      setDurationType('custom');
      setPlanName('Custom Plan');
      return;
    }
    const found = activePlans.find((p) => p.id === planId);
    if (found) {
      setPlanName(found.name);
      setDurationType(found.duration_type);
      setDurationDays(found.duration_days);
      setPrice(String(found.price));
    }
  }

  function handleDurationTypeChange(nextType: DurationType) {
    setDurationType(nextType);
    if (nextType !== 'custom') {
      setDurationDays(DURATION_DEFAULTS[nextType]);
    }
  }

  const previewEndDate =
    startDate && durationDays > 0
      ? addDaysToISODate(startDate, durationDays - 1)
      : '—';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const memberId = fixedMember?.id ?? selectedMemberId;
    if (!memberId) {
      setError('Please select a member.');
      return;
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setError('Please enter a valid price.');
      return;
    }
    if (!durationDays || durationDays <= 0) {
      setError('Duration days must be greater than 0.');
      return;
    }
    if (!planName.trim()) {
      setError('Plan name is required.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      await assignOrRenewMembership(supabase, {
        member_id: memberId,
        plan_id: selectedPlanId && selectedPlanId !== 'custom' ? selectedPlanId : null,
        plan_name: planName.trim(),
        duration_type: durationType,
        duration_days: durationDays,
        price: numericPrice,
        start_date: startDate,
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign membership.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={fixedMember ? `Assign / Renew Membership` : 'Assign Membership'}
      subtitle={
        fixedMember
          ? `${fixedMember.full_name} (${fixedMember.phone}) — Previous history is preserved.`
          : 'Create a new membership record. Previous membership history is never overwritten.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!fixedMember && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Member
            </label>
            <select
              required
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Select a member...</option>
              {members
                .filter((m) => m.status === 'active')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.phone})
                  </option>
                ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Membership Plan
          </label>
          <select
            value={selectedPlanId}
            onChange={(e) => handlePlanSelect(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            {activePlans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} ({plan.duration_days} days — {formatCurrency(Number(plan.price), currency)})
              </option>
            ))}
            <option value="custom">Custom Duration / Override</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Plan Label
            </label>
            <input
              type="text"
              required
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Duration Type
            </label>
            <select
              value={durationType}
              onChange={(e) => handleDurationTypeChange(e.target.value as DurationType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="half_yearly">Half-Yearly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Days
            </label>
            <input
              type="number"
              min={1}
              required
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Price ({currency})
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Start Date
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex items-center justify-between">
          <span>Calculated expiry date:</span>
          <strong className="text-slate-900">
            {previewEndDate !== '—' ? formatDate(previewEndDate) : '—'}
          </strong>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? 'Saving...' : 'Save Membership'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
