import type { Membership } from '@/types/database';

export function todayISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToISODate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDaysFromToday(isoDate: string): number {
  const today = todayISODate();
  const [ty, tm, td] = today.split('-').map(Number);
  const [ey, em, ed] = isoDate.split('-').map(Number);
  const tMs = Date.UTC(ty, tm - 1, td);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.round((eMs - tMs) / (1000 * 60 * 60 * 24));
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export type EffectiveMembershipState = 'active' | 'expiring_soon' | 'expired' | 'cancelled';

/**
 * Enforces Business Rule #1: Expired memberships are never treated as active,
 * even if a stored row status has not been swept yet.
 */
export function getEffectiveMembershipState(
  membership: Pick<Membership, 'status' | 'end_date'>
): {
  state: EffectiveMembershipState;
  daysRemaining: number;
} {
  if (membership.status === 'cancelled') {
    return { state: 'cancelled', daysRemaining: 0 };
  }

  const daysRemaining = diffDaysFromToday(membership.end_date);
  if (daysRemaining < 0 || membership.status === 'expired') {
    return { state: 'expired', daysRemaining };
  }

  if (daysRemaining <= 7) {
    return { state: 'expiring_soon', daysRemaining };
  }

  return { state: 'active', daysRemaining };
}
