'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  Check,
  Search,
  Loader2,
  AlertCircle,
  Trash2,
  QrCode,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  deleteAttendance,
  listAttendance,
  markAttendance,
  type AttendanceWithMember,
} from '@/services/attendance';
import { listMembersWithLatestMembership, type MemberWithMembership } from '@/services/members';
import { addDaysToISODate, formatDate, todayISODate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { QrScannerModal } from '@/components/attendance/QrScannerModal';

interface AttendanceClientProps {
  gymId: string;
  userId: string;
}

export function AttendanceClient({ gymId, userId }: AttendanceClientProps) {
  const [members, setMembers] = useState<MemberWithMembership[]>([]);
  const [records, setRecords] = useState<AttendanceWithMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [view, setView] = useState<'today' | 'history'>('today');
  const [historyRange, setHistoryRange] = useState<'today' | 'week' | 'month' | 'all'>('all');
  const [scannerOpen, setScannerOpen] = useState(false);

  const today = todayISODate();

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const [memberRows, attRows] = await Promise.all([
        listMembersWithLatestMembership(supabase),
        listAttendance(supabase, 200),
      ]);
      setMembers(memberRows.filter((m) => m.status === 'active'));
      setRecords(attRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const checkedInTodayMap = useMemo(() => {
    const map = new Map<string, AttendanceWithMember>();
    for (const r of records) {
      if (r.attendance_date === today) {
        map.set(r.member_id, r);
      }
    }
    return map;
  }, [records, today]);

  const todayRecords = useMemo(
    () => records.filter((r) => r.attendance_date === today),
    [records, today]
  );

  const filteredHistory = useMemo(() => {
    if (historyRange === 'all') return records;
    if (historyRange === 'today') return todayRecords;
    if (historyRange === 'week') {
      const weekAgo = addDaysToISODate(today, -6);
      return records.filter((r) => r.attendance_date >= weekAgo);
    }
    const monthPrefix = today.slice(0, 7);
    return records.filter((r) => r.attendance_date.startsWith(monthPrefix));
  }, [records, todayRecords, historyRange, today]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(
      (m) =>
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  }, [members, search]);

  async function handleCheckIn(memberId: string) {
    setError(null);
    setMarkingId(memberId);
    try {
      const supabase = createClient();
      await markAttendance(supabase, gymId, memberId, userId, today);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark attendance.');
    } finally {
      setMarkingId(null);
    }
  }

  async function handleUndo(attendanceId: string) {
    setError(null);
    try {
      const supabase = createClient();
      await deleteAttendance(supabase, attendanceId);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove check-in.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Attendance</h2>
          <p className="text-sm text-slate-500">
            Mark daily member check-ins ({formatDate(today)}) and review attendance history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <QrCode className="h-4 w-4" />
            Scan Member QR
          </button>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setView('today')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'today'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Today ({todayRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setView('history')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'history'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Full History ({records.length})
            </button>
          </div>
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
          Loading attendance...
        </div>
      ) : view === 'today' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Quick Check-in Panel */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Quick Check-In
                </h3>
                <span className="text-xs text-slate-500">
                  {members.length} active members
                </span>
              </div>
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search member by name or phone..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CalendarCheck}
                  title="No active members"
                  description="Add active members first to mark their attendance."
                />
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[480px] overflow-y-auto">
                {filteredMembers.map((member) => {
                  const checkedIn = checkedInTodayMap.get(member.id);
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between px-5 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/members/${member.id}`}
                          className="font-medium text-slate-900 hover:underline truncate block"
                        >
                          {member.full_name}
                        </Link>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">{member.phone}</span>
                          {member.effective_membership_state === 'expired' && (
                            <Badge variant="danger">Expired</Badge>
                          )}
                        </div>
                      </div>

                      {checkedIn ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          Checked In
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={markingId === member.id}
                          onClick={() => handleCheckIn(member.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {markingId === member.id && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Mark Present
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Today's Checked-In List */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Today&apos;s Check-Ins ({todayRecords.length})
              </h3>
              <span className="text-xs text-slate-500">{formatDate(today)}</span>
            </div>

            {todayRecords.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CalendarCheck}
                  title="No check-ins today"
                  description="Mark members present from the Quick Check-In list."
                />
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[480px] overflow-y-auto">
                {todayRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900">
                          {rec.member?.full_name ?? 'Member'}
                        </p>
                        <Badge variant={rec.source === 'qr' ? 'info' : 'neutral'}>
                          {rec.source === 'qr' ? 'QR' : 'Manual'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        Checked in at{' '}
                        {new Date(rec.check_in_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUndo(rec.id)}
                      title="Remove accidental check-in"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { key: 'today', label: 'Today' },
                { key: 'week', label: 'This Week' },
                { key: 'month', label: 'This Month' },
                { key: 'all', label: 'All' },
              ] as const
            ).map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setHistoryRange(r.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  historyRange === r.key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {filteredHistory.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CalendarCheck}
                  title="No attendance history"
                  description="Daily check-ins will appear here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Check-In Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredHistory.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {formatDate(rec.attendance_date)}
                        </td>
                        <td className="px-4 py-3">
                          {rec.member ? (
                            <Link
                              href={`/members/${rec.member.id}`}
                              className="font-medium text-slate-900 hover:underline"
                            >
                              {rec.member.full_name}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {rec.member?.phone ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={rec.source === 'qr' ? 'info' : 'neutral'}>
                            {rec.source === 'qr' ? 'QR' : 'Manual'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {new Date(rec.check_in_at).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onAttendanceMarked={loadData}
      />
    </div>
  );
}
