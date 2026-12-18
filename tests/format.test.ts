import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToISODate,
  diffDaysFromToday,
  formatCurrency,
  getEffectiveMembershipState,
  todayISODate,
} from '../src/lib/format.ts';

test('addDaysToISODate adds days accurately across month/year boundaries', () => {
  assert.equal(addDaysToISODate('2026-01-30', 2), '2026-02-01');
  assert.equal(addDaysToISODate('2026-12-30', 5), '2027-01-04');
  // 30-day inclusive plan: start + 29 days
  assert.equal(addDaysToISODate('2026-03-01', 29), '2026-03-30');
});

test('getEffectiveMembershipState never treats past-due membership as active', () => {
  const yesterday = addDaysToISODate(todayISODate(), -1);
  const res = getEffectiveMembershipState({
    status: 'active',
    end_date: yesterday,
  });
  assert.equal(res.state, 'expired');
  assert.ok(res.daysRemaining < 0);
});

test('getEffectiveMembershipState flags memberships expiring within 7 days', () => {
  const inThreeDays = addDaysToISODate(todayISODate(), 3);
  const res = getEffectiveMembershipState({
    status: 'active',
    end_date: inThreeDays,
  });
  assert.equal(res.state, 'expiring_soon');
  assert.equal(res.daysRemaining, 3);
});

test('getEffectiveMembershipState marks memberships >7 days away as active', () => {
  const inTwentyDays = addDaysToISODate(todayISODate(), 20);
  const res = getEffectiveMembershipState({
    status: 'active',
    end_date: inTwentyDays,
  });
  assert.equal(res.state, 'active');
  assert.equal(res.daysRemaining, 20);
});

test('getEffectiveMembershipState respects cancelled status', () => {
  const future = addDaysToISODate(todayISODate(), 20);
  const res = getEffectiveMembershipState({
    status: 'cancelled',
    end_date: future,
  });
  assert.equal(res.state, 'cancelled');
});

test('diffDaysFromToday returns 0 for today', () => {
  assert.equal(diffDaysFromToday(todayISODate()), 0);
});

test('formatCurrency formats INR and USD cleanly', () => {
  const inr = formatCurrency(1500, 'INR');
  assert.ok(inr.includes('1,500'));
  const usd = formatCurrency(99.5, 'USD');
  assert.ok(usd.includes('99.50'));
});
