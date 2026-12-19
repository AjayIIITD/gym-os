'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createMembershipPlan,
  listMembershipPlans,
  toggleMembershipPlanActive,
} from '@/services/memberships';
import { formatCurrency } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { GymRegistrationQrSection } from '@/components/settings/GymRegistrationQrSection';
import type { DurationType, Gym, MembershipPlan } from '@/types/database';

interface SettingsClientProps {
  gym: Gym;
  isOwner: boolean;
}

const DURATION_DEFAULTS: Record<DurationType, number> = {
  monthly: 30,
  quarterly: 90,
  half_yearly: 180,
  yearly: 365,
  custom: 45,
};

export function SettingsClient({ gym, isOwner }: SettingsClientProps) {
  const router = useRouter();
  const [name, setName] = useState(gym.name);
  const [phone, setPhone] = useState(gym.phone ?? '');
  const [email, setEmail] = useState(gym.email ?? '');
  const [address, setAddress] = useState(gym.address ?? '');
  const [currency, setCurrency] = useState(gym.currency);
  const [savingGym, setSavingGym] = useState(false);
  const [gymSuccess, setGymSuccess] = useState(false);
  const [gymError, setGymError] = useState<string | null>(null);

  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [planName, setPlanName] = useState('');
  const [durationType, setDurationType] = useState<DurationType>('custom');
  const [durationDays, setDurationDays] = useState(45);
  const [planPrice, setPlanPrice] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  async function loadPlans() {
    setPlansLoading(true);
    try {
      const supabase = createClient();
      const rows = await listMembershipPlans(supabase, false);
      setPlans(rows);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to load plans.');
    } finally {
      setPlansLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  async function handleSaveGym(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGymError(null);
    setGymSuccess(false);

    if (name.trim().length < 2) {
      setGymError('Gym name must be at least 2 characters.');
      return;
    }

    setSavingGym(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('gyms')
        .update({
          name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          address: address.trim() || null,
          currency,
        })
        .eq('id', gym.id);

      if (error) {
        setGymError(error.message);
        return;
      }

      setGymSuccess(true);
      router.refresh();
    } catch {
      setGymError('Network error while saving gym settings.');
    } finally {
      setSavingGym(false);
    }
  }

  async function handleCreatePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPlanError(null);

    const numericPrice = Number(planPrice);
    if (planName.trim().length < 2) {
      setPlanError('Plan name must be at least 2 characters.');
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setPlanError('Please enter a valid price.');
      return;
    }
    if (!durationDays || durationDays <= 0) {
      setPlanError('Duration days must be positive.');
      return;
    }

    setAddingPlan(true);
    try {
      const supabase = createClient();
      await createMembershipPlan(supabase, gym.id, {
        name: planName,
        duration_type: durationType,
        duration_days: durationDays,
        price: numericPrice,
      });
      setPlanName('');
      setPlanPrice('');
      await loadPlans();
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to create plan.');
    } finally {
      setAddingPlan(false);
    }
  }

  async function handleTogglePlan(plan: MembershipPlan) {
    try {
      const supabase = createClient();
      await toggleMembershipPlanActive(supabase, plan.id, !plan.is_active);
      await loadPlans();
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to update plan.');
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Settings</h2>
        <p className="text-sm text-slate-500">
          Manage your gym profile and membership plan templates.
        </p>
      </div>

      {/* Gym Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-slate-900 mb-1">
          Gym Profile
        </h3>
        <p className="text-xs text-slate-500 mb-5">
          {isOwner
            ? 'Update your gym details and default billing currency.'
            : 'Only gym owners can modify gym profile settings.'}
        </p>

        <form onSubmit={handleSaveGym} className="space-y-4 max-w-2xl">
          {gymError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{gymError}</span>
            </div>
          )}
          {gymSuccess && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Gym profile updated.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Gym Name
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Currency
              </label>
              <select
                disabled={!isOwner}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                type="tel"
                disabled={!isOwner}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email
              </label>
              <input
                type="email"
                disabled={!isOwner}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Address
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, City, State"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>

          {isOwner && (
            <button
              type="submit"
              disabled={savingGym}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingGym && <Loader2 className="h-4 w-4 animate-spin" />}
              {savingGym ? 'Saving...' : 'Save Gym Profile'}
            </button>
          )}
        </form>
      </section>

      {/* QR Registration */}
      <GymRegistrationQrSection gymName={gym.name} isOwner={isOwner} />

      {/* Membership Plans */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Membership Plans
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure standard and custom membership templates for quick assignment.
          </p>
        </div>

        {planError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{planError}</span>
          </div>
        )}

        <form
          onSubmit={handleCreatePlan}
          className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Plan Name
            </label>
            <input
              type="text"
              required
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="e.g. 45-Day Transformation"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Type
            </label>
            <select
              value={durationType}
              onChange={(e) => {
                const t = e.target.value as DurationType;
                setDurationType(t);
                setDurationDays(DURATION_DEFAULTS[t]);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="half_yearly">Half-Yearly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Days / Price
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={1}
                required
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                placeholder="Days"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                placeholder="Price"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={addingPlan}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {addingPlan ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add Plan
          </button>
        </form>

        {plansLoading ? (
          <div className="flex items-center text-sm text-slate-500 py-4">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Loading plans...
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900">
                      {plan.name}
                    </span>
                    <Badge variant={plan.is_active ? 'success' : 'neutral'}>
                      {plan.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {plan.duration_days} days ·{' '}
                    {formatCurrency(Number(plan.price), currency)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleTogglePlan(plan)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {plan.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
