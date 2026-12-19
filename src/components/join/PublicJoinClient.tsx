'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Dumbbell,
  MapPin,
  Phone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  ChevronLeft,
  CreditCard,
  Building2,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  fetchPublicGymByToken,
  submitPublicRegistration,
  type PublicGymLookup,
  type PublicGymPlan,
  type PublicRegistrationReceipt,
} from '@/services/qr';
import { formatCurrency } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import type { Gender } from '@/types/database';

interface PublicJoinClientProps {
  token: string;
}

export function PublicJoinClient({ token }: PublicJoinClientProps) {
  const [lookup, setLookup] = useState<PublicGymLookup | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  // Step 1: Personal Info
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [emergencyContact, setEmergencyContact] = useState('');

  // Step 2: Plan
  const [selectedPlan, setSelectedPlan] = useState<PublicGymPlan | null>(null);

  // Step 3: Payment & Submission
  const [paymentChoice, setPaymentChoice] = useState<'pay_at_gym' | 'pay_online'>('pay_at_gym');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Step 4: Receipt
  const [receipt, setReceipt] = useState<PublicRegistrationReceipt | null>(null);

  useEffect(() => {
    async function loadGym() {
      if (!isSupabaseConfigured()) {
        setLoadError('Service is not configured.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const supabase = createClient();
        const res = await fetchPublicGymByToken(supabase, token);
        setLookup(res);
        if (res.plans && res.plans.length > 0) {
          setSelectedPlan(res.plans[0]);
        }
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load gym registration.'
        );
      } finally {
        setLoading(false);
      }
    }
    loadGym();
  }, [token]);

  function handleStep1Next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name (at least 2 characters).');
      return;
    }
    const cleanPhone = phone.replace(/[\s()-]/g, '');
    if (cleanPhone.length < 6 || !/^\+?\d{6,15}$/.test(cleanPhone)) {
      setFormError('Please enter a valid mobile number (6–15 digits).');
      return;
    }
    setStep(2);
  }

  function handleStep2Next() {
    setFormError(null);
    if (!selectedPlan) {
      setFormError('Please select a membership plan.');
      return;
    }
    setStep(3);
  }

  async function handleSubmitRegistration() {
    if (!selectedPlan || submitting) return;
    if (paymentChoice === 'pay_online') {
      setFormError(
        'Online payment gateway is not enabled for this gym yet. Please choose "Pay at Gym".'
      );
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const res = await submitPublicRegistration(supabase, {
        token,
        customer_name: customerName,
        phone,
        email,
        date_of_birth: dob || undefined,
        gender,
        emergency_contact: emergencyContact,
        plan_id: selectedPlan.id,
        idempotency_key: idempotencyKey,
      });
      setReceipt(res);
      setStep(4);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Failed to submit registration. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading gym registration...
        </div>
      </main>
    );
  }

  if (loadError || !lookup || !lookup.valid || !lookup.gym) {
    const disabled = lookup?.reason === 'disabled';
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">
            {disabled
              ? 'Public Registration Disabled'
              : 'Invalid or Expired QR Link'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {loadError
              ? loadError
              : disabled
              ? 'This gym has temporarily paused self-service QR registration. Please contact the gym front desk.'
              : 'This registration QR code is invalid or has been revoked. Please ask the gym for the latest QR code.'}
          </p>
        </div>
      </main>
    );
  }

  const gym = lookup.gym;
  const plans = lookup.plans ?? [];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {/* Gym Header Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-slate-900 truncate">
                {gym.name}
              </h1>
              <p className="text-xs text-slate-500">
                Powered by GYM OS · Self-Service Registration
              </p>
            </div>
          </div>

          {gym.welcome_message && (
            <p className="mt-3 text-sm text-slate-600">{gym.welcome_message}</p>
          )}

          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
            {gym.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" />
                {gym.phone}
              </span>
            )}
            {gym.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {gym.address}
              </span>
            )}
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-medium">
          {[
            { num: 1, label: 'Details' },
            { num: 2, label: 'Plan' },
            { num: 3, label: 'Payment' },
            { num: 4, label: 'Done' },
          ].map((s) => (
            <div
              key={s.num}
              className={`rounded-lg border py-2 ${
                step === s.num
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : step > s.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              {s.num}. {s.label}
            </div>
          ))}
        </div>

        {/* Form Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {formError && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1Next} className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Personal Information
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your contact details to register with {gym.name}.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Rahul Sharma"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Email <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rahul@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Date of Birth <span className="text-slate-400 font-normal">(opt)</span>
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Gender <span className="text-slate-400 font-normal">(opt)</span>
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender | '')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Select...</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Emergency Contact{' '}
                  <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Name & phone number"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800"
              >
                Continue to Plans
                <ChevronRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Choose a Membership Plan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a plan from {gym.name}&apos;s active offerings.
                </p>
              </div>

              {plans.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No active membership plans are configured for this gym yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {plans.map((plan) => {
                    const selected = selectedPlan?.id === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan)}
                        className={`w-full text-left rounded-xl border p-4 transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {plan.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 capitalize">
                              {plan.duration_days} days ·{' '}
                              {plan.duration_type.replace('_', ' ')}
                            </p>
                          </div>
                          <p className="text-base font-semibold text-slate-900">
                            {formatCurrency(Number(plan.price), gym.currency)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={!selectedPlan}
                  onClick={handleStep2Next}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Continue to Payment
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && selectedPlan && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Payment Option
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Selected: <strong>{selectedPlan.name}</strong> (
                  {formatCurrency(Number(selectedPlan.price), gym.currency)})
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentChoice('pay_at_gym')}
                  className={`w-full text-left rounded-xl border p-4 ${
                    paymentChoice === 'pay_at_gym'
                      ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Building2 className="h-5 w-5 text-slate-700 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">
                        Pay at Gym (Recommended)
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Submit your registration now and pay via Cash or UPI at the gym desk.
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentChoice('pay_online')}
                  className={`w-full text-left rounded-xl border p-4 opacity-75 ${
                    paymentChoice === 'pay_online'
                      ? 'border-amber-500 bg-amber-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <CreditCard className="h-5 w-5 text-slate-500 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-900 text-sm">
                          Pay Online
                        </p>
                        <Badge variant="neutral">Not Configured</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Online payment gateway is not enabled for this gym yet.
                      </p>
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitRegistration}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Submitting...' : 'Submit Registration'}
                </button>
              </div>
            </div>
          )}

          {step === 4 && receipt && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Registration Submitted!
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Your registration request has been submitted successfully. The
                  gym will confirm your membership shortly.
                </p>
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
                  Your registration request has been submitted. Please complete your
                  payment at the gym.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Gym</span>
                  <span className="font-medium text-slate-900">{receipt.gym_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Name</span>
                  <span className="font-medium text-slate-900">{receipt.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Selected Plan</span>
                  <span className="font-medium text-slate-900">
                    {receipt.plan_name} (
                    {formatCurrency(Number(receipt.plan_price), receipt.currency)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Registration Status</span>
                  <Badge variant="warning">{receipt.registration_status}</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Status</span>
                  <Badge variant="warning">{receipt.payment_status}</Badge>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-slate-200">
                  <span className="text-slate-500">Request ID</span>
                  <span className="font-mono text-slate-700">
                    {receipt.request_id.slice(0, 8).toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
