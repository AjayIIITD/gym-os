'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  listMembershipPlans,
  listMemberships,
  type MembershipWithMember,
} from '@/services/memberships';
import {
  addDaysToISODate,
  formatCurrency,
  formatDate,
  getEffectiveMembershipState,
  todayISODate,
} from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { AssignMembershipModal } from '@/components/memberships/AssignMembershipModal';
import type { GymMember, MembershipPlan } from '@/types/database';

interface MembershipsClientProps {
  currency: string;
}

type MembershipFilter = 'all' | 'active' | 'expiring_soon' | 'expired';

export function MembershipsClient({ currency }: MembershipsClientProps) {
  const [memberships, setMemberships] = useState<MembershipWithMember[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [members, setMembers] = useState<
    Pick<GymMember, 'id' | 'full_name' | 'phone' | 'status'>[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<MembershipFilter>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [renewMember, setRenewMember] = useState<
    Pick<GymMember, 'id' | 'full_name' | 'phone'> | null
  >(null);
  const [renewStartDate, setRenewStartDate] = useState<string>(todayISODate());

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const [msRows, planRows, memberRes] = await Promise.all([
        listMemberships(supabase),
        listMembershipPlans(supabase, false),
        supabase
          .from('gym_members')
          .select('id, full_name, phone, status')
          .order('full_name', { ascending: true }),
      ]);

      if (memberRes.error) throw new Error(memberRes.error.message);

      setMemberships(msRows);
      setPlans(planRows);
      setMembers(
        (memberRes.data ?? []) as Pick<
          GymMember,
          'id' | 'full_name' | 'phone' | 'status'
        >[]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load memberships.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const enriched = useMemo(() => {
    return memberships.map((ms) => ({
      ...ms,
      effective: getEffectiveMembershipState(ms),
    }));
  }, [memberships]);

  const counts = useMemo(() => {
    return {
      all: enriched.length,
      active: enriched.filter(
        (m) => m.effective.state === 'active' || m.effective.state === 'expiring_soon'
      ).length,
      expiring_soon: enriched.filter(
        (m) => m.effective.state === 'expiring_soon'
      ).length,
      expired: enriched.filter((m) => m.effective.state === 'expired').length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((ms) => {
      const matchesQuery =
        !q ||
        (ms.member?.full_name.toLowerCase().includes(q) ?? false) ||
        (ms.member?.phone.toLowerCase().includes(q) ?? false) ||
        ms.plan_name.toLowerCase().includes(q);

      if (!matchesQuery) return false;
      if (filter === 'all') return true;
      if (filter === 'active') {
        return (
          ms.effective.state === 'active' ||
          ms.effective.state === 'expiring_soon'
        );
      }
      return ms.effective.state === filter;
    });
  }, [enriched, filter, search]);

  function openAssignNew() {
    setRenewMember(null);
    setRenewStartDate(todayISODate());
    setModalOpen(true);
  }

  function openRenew(ms: MembershipWithMember) {
    if (!ms.member) return;
    const eff = getEffectiveMembershipState(ms);
    setRenewMember({
      id: ms.member.id,
      full_name: ms.member.full_name,
      phone: ms.member.phone,
    });
    setRenewStartDate(
      eff.state === 'expired'
        ? todayISODate()
        : addDaysToISODate(ms.end_date, 1)
    );
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Memberships</h2>
          <p className="text-sm text-slate-500">
            Track active plans, upcoming renewals, and full membership history.
          </p>
        </div>

        <button
          type="button"
          onClick={openAssignNew}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Assign Membership
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { key: 'all', label: `All (${counts.all})` },
              { key: 'active', label: `Active (${counts.active})` },
              { key: 'expiring_soon', label: `Expiring ≤7d (${counts.expiring_soon})` },
              { key: 'expired', label: `Expired (${counts.expired})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === tab.key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search member or plan..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>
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
          Loading memberships...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No memberships found"
          description="Assign a membership plan to a member to start tracking renewals and expirations."
          action={
            <button
              type="button"
              onClick={openAssignNew}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Assign Membership
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((ms) => (
                  <tr key={ms.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      {ms.member ? (
                        <Link
                          href={`/members/${ms.member.id}`}
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {ms.member.full_name}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Unknown member</span>
                      )}
                      {ms.member && (
                        <p className="text-xs text-slate-500 font-mono">
                          {ms.member.phone}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-slate-900">
                        {ms.plan_name}
                      </span>
                      <span className="block text-xs text-slate-500 capitalize">
                        {ms.duration_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 text-xs">
                      {formatDate(ms.start_date)} →{' '}
                      <strong className="text-slate-900">
                        {formatDate(ms.end_date)}
                      </strong>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {formatCurrency(Number(ms.price), currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      {ms.effective.state === 'active' && (
                        <Badge variant="success">
                          Active ({ms.effective.daysRemaining}d left)
                        </Badge>
                      )}
                      {ms.effective.state === 'expiring_soon' && (
                        <Badge variant="warning">
                          Expiring in {ms.effective.daysRemaining}d
                        </Badge>
                      )}
                      {ms.effective.state === 'expired' && (
                        <Badge variant="danger">Expired</Badge>
                      )}
                      {ms.effective.state === 'cancelled' && (
                        <Badge variant="neutral">Cancelled</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {ms.member && (
                        <button
                          type="button"
                          onClick={() => openRenew(ms)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Renew
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AssignMembershipModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={loadData}
        currency={currency}
        plans={plans}
        members={members}
        fixedMember={renewMember}
        defaultStartDate={renewStartDate}
      />
    </div>
  );
}
