'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Users,
  Loader2,
  AlertCircle,
  Edit2,
  UserX,
  UserCheck,
  Eye,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createMember,
  listMembersWithLatestMembership,
  setMemberStatus,
  updateMember,
  type MemberWithMembership,
} from '@/services/members';
import { listMembershipPlans } from '@/services/memberships';
import { addDaysToISODate, formatCurrency, formatDate, todayISODate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { DurationType, Gender, MembershipPlan } from '@/types/database';

interface MembersClientProps {
  gymId: string;
  currency: string;
}

type StatusFilter =
  | 'all'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'inactive'
  | 'none';

export function MembersClient({ gymId, currency }: MembersClientProps) {
  const [members, setMembers] = useState<MemberWithMembership[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberWithMembership | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Member form fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [joinDate, setJoinDate] = useState(todayISODate());
  const [notes, setNotes] = useState('');

  // Optional initial membership on Add
  const [assignPlan, setAssignPlan] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planName, setPlanName] = useState('Monthly');
  const [durationType, setDurationType] = useState<DurationType>('monthly');
  const [durationDays, setDurationDays] = useState(30);
  const [planPrice, setPlanPrice] = useState('1500');
  const [planStartDate, setPlanStartDate] = useState(todayISODate());

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const [memberRows, planRows] = await Promise.all([
        listMembersWithLatestMembership(supabase),
        listMembershipPlans(supabase, true),
      ]);
      setMembers(memberRows);
      setPlans(planRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openAddModal() {
    setEditingMember(null);
    setFormError(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setAge('');
    setGender('');
    setEmergencyContact('');
    setJoinDate(todayISODate());
    setNotes('');
    setAssignPlan(true);
    setPlanStartDate(todayISODate());

    if (plans.length > 0) {
      const first = plans[0];
      setSelectedPlanId(first.id);
      setPlanName(first.name);
      setDurationType(first.duration_type);
      setDurationDays(first.duration_days);
      setPlanPrice(String(first.price));
    } else {
      setSelectedPlanId('custom');
      setPlanName('Monthly');
      setDurationType('monthly');
      setDurationDays(30);
      setPlanPrice('1500');
    }
    setModalOpen(true);
  }

  function openEditModal(member: MemberWithMembership) {
    setEditingMember(member);
    setFormError(null);
    setFullName(member.full_name);
    setPhone(member.phone);
    setEmail(member.email ?? '');
    setAge(member.age ? String(member.age) : '');
    setGender(member.gender ?? '');
    setEmergencyContact(member.emergency_contact ?? '');
    setJoinDate(member.join_date);
    setNotes(member.notes ?? '');
    setModalOpen(true);
  }

  function handlePlanSelect(planId: string) {
    setSelectedPlanId(planId);
    if (planId === 'custom') {
      setDurationType('custom');
      setPlanName('Custom Plan');
      return;
    }
    const found = plans.find((p) => p.id === planId);
    if (found) {
      setPlanName(found.name);
      setDurationType(found.duration_type);
      setDurationDays(found.duration_days);
      setPlanPrice(String(found.price));
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (phone.trim().length < 6) {
      setFormError('Phone number must be at least 6 characters.');
      return;
    }

    const parsedAge = age.trim() ? Number(age) : null;
    if (parsedAge !== null && (Number.isNaN(parsedAge) || parsedAge <= 0 || parsedAge >= 120)) {
      setFormError('Please enter a valid age between 1 and 119.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      if (editingMember) {
        await updateMember(supabase, editingMember.id, {
          full_name: fullName,
          phone,
          email,
          age: parsedAge,
          gender: gender || null,
          emergency_contact: emergencyContact,
          join_date: joinDate,
          notes,
        });
      } else {
        await createMember(supabase, gymId, {
          full_name: fullName,
          phone,
          email,
          age: parsedAge,
          gender: gender || null,
          emergency_contact: emergencyContact,
          join_date: joinDate,
          notes,
          initial_plan: assignPlan
            ? {
                plan_id:
                  selectedPlanId && selectedPlanId !== 'custom'
                    ? selectedPlanId
                    : null,
                plan_name: planName,
                duration_type: durationType,
                duration_days: durationDays,
                price: Number(planPrice) || 0,
                start_date: planStartDate,
              }
            : null,
        });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save member.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(member: MemberWithMembership) {
    try {
      const supabase = createClient();
      const nextStatus = member.status === 'active' ? 'inactive' : 'active';
      await setMemberStatus(supabase, member.id, nextStatus);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update member status.');
    }
  }

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchesQuery =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q);

      if (!matchesQuery) return false;

      if (statusFilter === 'all') return true;
      if (statusFilter === 'inactive') return m.status === 'inactive';
      if (statusFilter === 'active') {
        return (
          m.status === 'active' &&
          (m.effective_membership_state === 'active' ||
            m.effective_membership_state === 'expiring_soon')
        );
      }
      return m.effective_membership_state === statusFilter;
    });
  }, [members, search, statusFilter]);

  function renderMembershipBadge(member: MemberWithMembership) {
    if (member.status === 'inactive') {
      return <Badge variant="neutral">Inactive Member</Badge>;
    }
    switch (member.effective_membership_state) {
      case 'active':
        return <Badge variant="success">Active</Badge>;
      case 'expiring_soon':
        return (
          <Badge variant="warning">
            Expiring ({member.days_remaining}d left)
          </Badge>
        );
      case 'expired':
        return <Badge variant="danger">Expired</Badge>;
      case 'cancelled':
        return <Badge variant="neutral">Cancelled</Badge>;
      default:
        return <Badge variant="neutral">No Plan</Badge>;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Members</h2>
          <p className="text-sm text-slate-500">
            Search, filter, and manage your gym&apos;s member directory.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Member
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by member name or phone number..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="active">Active memberships</option>
          <option value="expiring_soon">Expiring within 7 days</option>
          <option value="expired">Expired memberships</option>
          <option value="none">No membership</option>
          <option value="inactive">Deactivated members</option>
        </select>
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
          Loading members...
        </div>
      ) : filteredMembers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={members.length === 0 ? 'No members yet' : 'No matching members'}
          description={
            members.length === 0
              ? 'Add your first gym member to start tracking memberships, payments, and attendance.'
              : 'Try adjusting your search query or status filter.'
          }
          action={
            members.length === 0 ? (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Add your first member
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Current Plan</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/members/${member.id}`}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {member.full_name}
                      </Link>
                      {member.email && (
                        <p className="text-xs text-slate-500">{member.email}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 font-mono text-xs">
                      {member.phone}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {member.latest_membership ? (
                        <div>
                          <span className="font-medium">
                            {member.latest_membership.plan_name}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {formatCurrency(
                              Number(member.latest_membership.price),
                              currency
                            )}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {member.latest_membership
                        ? formatDate(member.latest_membership.end_date)
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5">{renderMembershipBadge(member)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/members/${member.id}`}
                          title="View profile"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          title="Edit member"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(member)}
                          title={
                            member.status === 'active'
                              ? 'Deactivate member'
                              : 'Reactivate member'
                          }
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          {member.status === 'active' ? (
                            <UserX className="h-4 w-4" />
                          ) : (
                            <UserCheck className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMember ? 'Edit Member' : 'Add New Member'}
        subtitle={
          editingMember
            ? 'Update member contact details and profile.'
            : 'Register a new member and optionally assign their starting membership.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Amit Verma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="amit@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Age <span className="text-slate-400 font-normal">(opt)</span>
              </label>
              <input
                type="number"
                min={1}
                max={119}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="26"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender | '')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Join Date *
              </label>
              <input
                type="date"
                required
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Emergency Contact
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Parent / Spouse"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {!editingMember && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignPlan}
                  onChange={(e) => setAssignPlan(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                Assign initial membership plan
              </label>

              {assignPlan && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Select Plan
                    </label>
                    <select
                      value={selectedPlanId}
                      onChange={(e) => handlePlanSelect(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.duration_days} days —{' '}
                          {formatCurrency(Number(p.price), currency)})
                        </option>
                      ))}
                      <option value="custom">Custom Duration</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        required={assignPlan}
                        value={durationDays}
                        onChange={(e) => setDurationDays(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Price ({currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required={assignPlan}
                        value={planPrice}
                        onChange={(e) => setPlanPrice(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        required={assignPlan}
                        value={planStartDate}
                        onChange={(e) => setPlanStartDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Membership end date:{' '}
                    <strong className="text-slate-800">
                      {planStartDate && durationDays > 0
                        ? formatDate(addDaysToISODate(planStartDate, durationDays - 1))
                        : '—'}
                    </strong>
                  </p>
                </div>
              )}
            </div>
          )}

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
              {submitting
                ? 'Saving...'
                : editingMember
                ? 'Save Changes'
                : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
