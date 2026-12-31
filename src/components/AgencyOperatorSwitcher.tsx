import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowDown,
  Check,
  ChevronDown,
  Plus,
  Trophy,
  User,
} from 'lucide-react';
import type {
  Language,
  PaymentSlipRecord,
  ProfileSettings,
  RoundRobinState,
} from '../types';
import {computeOperatorLeaderboard} from '../utils/operatorStats';

interface AgencyOperatorSwitcherProps {
  lang: Language;
  operators: string[];
  activeOperator: string;
  records: PaymentSlipRecord[];
  profiles: ProfileSettings[];
  profileStates: Record<string, RoundRobinState>;
  onSelectActiveOperator: (name: string) => void;
  onAddOperator?: (name: string) => void;
}

const getRateBadgeClasses = (rate: number | null): string => {
  if (rate === null) {
    return 'text-slate-400 dark:text-slate-500';
  }
  if (rate >= 70) {
    return 'text-emerald-600 dark:text-emerald-400';
  }
  if (rate >= 40) {
    return 'text-amber-600 dark:text-amber-400';
  }
  return 'text-rose-600 dark:text-rose-400';
};

const getRateBarClasses = (rate: number | null): string => {
  if (rate === null) return 'bg-slate-300 dark:bg-slate-700';
  if (rate >= 70) return 'bg-emerald-500';
  if (rate >= 40) return 'bg-amber-500';
  return 'bg-rose-500';
};

export const AgencyOperatorSwitcher: React.FC<AgencyOperatorSwitcherProps> = ({
  lang,
  operators,
  activeOperator,
  records,
  profiles,
  profileStates,
  onSelectActiveOperator,
  onAddOperator,
}) => {
  const isBn = lang === 'bn';
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    top: 0,
    left: 8,
    width: 380,
    maxHeight: 420,
    visibility: 'hidden',
  });

  const updatePopoverPosition = useCallback(() => {
    const triggerEl = containerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;
    const rect = triggerEl.getBoundingClientRect();
    const margin = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelWidth = Math.min(420, Math.max(260, vw - margin * 2));

    // Prefer right-aligning with trigger, then clamp strictly inside viewport
    const preferredLeft = rect.right - panelWidth;
    const clampedLeft = Math.max(
      margin,
      Math.min(preferredLeft, vw - panelWidth - margin)
    );

    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;
    const openUpward = spaceBelow < 260 && spaceAbove > spaceBelow;

    if (openUpward) {
      const maxHeight = Math.max(180, Math.min(460, spaceAbove));
      setPopoverStyle({
        position: 'fixed',
        bottom: Math.max(margin, vh - rect.top + 6),
        left: clampedLeft,
        width: panelWidth,
        maxHeight,
        visibility: 'visible',
      });
    } else {
      const maxHeight = Math.max(180, Math.min(460, spaceBelow));
      setPopoverStyle({
        position: 'fixed',
        top: Math.max(margin, rect.bottom + 6),
        left: clampedLeft,
        width: panelWidth,
        maxHeight,
        visibility: 'visible',
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      const target = ev.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inDropdown = dropdownRef.current?.contains(target);
      if (!inTrigger && !inDropdown) {
        setOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePopoverPosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePopoverPosition]);

  const stats = useMemo(
    () =>
      computeOperatorLeaderboard({
        operators,
        records,
        profiles,
        profileStates,
        selectedMonth: 'all',
        unassignedLabel: isBn ? 'অনির্ধারিত' : 'Unassigned',
      }),
    [operators, records, profiles, profileStates, isBn]
  );

  const activeRow = useMemo(() => {
    const key = activeOperator.trim().toLowerCase();
    return stats.rows.find((r) => !r.isUnassigned && r.key === key) || null;
  }, [stats.rows, activeOperator]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || !onAddOperator) return;
    onAddOperator(cleaned);
    onSelectActiveOperator(cleaned);
    setNewName('');
  };

  const handleJumpToFullLeaderboard = () => {
    setOpen(false);
    const el = document.getElementById('agency-operator-leaderboard');
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          isBn
            ? 'সক্রিয় অপারেটর ও লিডারবোর্ড'
            : 'Active Operator & Staff Leaderboard'
        }
        title={
          isBn
            ? 'অপারেটর পরিবর্তন ও দৈনিক লিডারবোর্ড দেখুন'
            : 'Switch shift operator & view live booking leaderboard'
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0A1320] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80'
        }`}
      >
        <User className="h-3 w-3 text-emerald-500 shrink-0" />
        <span className="max-w-[96px] truncate">{activeOperator}</span>
        <span
          className="font-mono tabular-nums text-[10px] px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          title={isBn ? 'আজকের বুকিং সংখ্যা' : "Today's confirmed bookings"}
        >
          {activeRow ? activeRow.todayBookings : 0}
        </span>
        {activeRow && activeRow.dailySuccessRate !== null && (
          <span
            className={`font-mono tabular-nums text-[10px] font-bold ${getRateBadgeClasses(
              activeRow.dailySuccessRate
            )}`}
            title={
              isBn
                ? `আজকের সাফল্যের হার (${activeRow.todayBookings}/${activeRow.todayDenominator})`
                : `Daily success rate (${activeRow.todayBookings}/${activeRow.todayDenominator})`
            }
          >
            {activeRow.dailySuccessRate}%
          </span>
        )}
        <ChevronDown
          className={`h-3 w-3 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            role="dialog"
            aria-label={isBn ? 'স্টাফ বুকিং লিডারবোর্ড' : 'Staff Booking Leaderboard'}
            style={popoverStyle}
            className="z-[9999] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] shadow-2xl shadow-slate-900/25 dark:shadow-black/70 overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {isBn ? 'স্টাফ বুকিং লিডারবোর্ড' : 'Staff Booking Leaderboard'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {isBn
                    ? `আজ: ${stats.totalTodayBookings} বুকিং · মোট: ${stats.totalPeriodBookings}`
                    : `Today: ${stats.totalTodayBookings} booked · Total: ${stats.totalPeriodBookings}`}
                  {stats.overallDailySuccessRate !== null &&
                    ` · ${stats.overallDailySuccessRate}%`}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-400 shrink-0">
              {stats.todayKey}
            </span>
          </div>

          {/* Dedicated Compact Leaderboard Table */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 bg-white dark:bg-[#0D1624] border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-1.5 pl-3 pr-1 font-semibold">#</th>
                  <th className="py-1.5 px-2 font-semibold">
                    {isBn ? 'অপারেটর' : 'Operator'}
                  </th>
                  <th className="py-1.5 px-2 font-semibold text-right">
                    {isBn ? 'আজ' : 'Today'}
                  </th>
                  <th className="py-1.5 px-2 font-semibold text-right">
                    {isBn ? 'মোট' : 'Total'}
                  </th>
                  <th className="py-1.5 pl-2 pr-3 font-semibold text-right">
                    {isBn ? 'দৈনিক হার' : 'Daily Rate'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {stats.rows.map((row, idx) => {
                  const isActive =
                    !row.isUnassigned &&
                    row.key === activeOperator.trim().toLowerCase();
                  const selectable = !row.isUnassigned;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => {
                        if (!selectable) return;
                        onSelectActiveOperator(row.name);
                        setOpen(false);
                      }}
                      className={`transition-colors ${
                        selectable ? 'cursor-pointer' : 'opacity-80'
                      } ${
                        isActive
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                          : selectable
                          ? 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          : ''
                      }`}
                    >
                      <td className="py-2 pl-3 pr-1 font-mono tabular-nums text-[10px] text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`font-semibold truncate max-w-[125px] ${
                              isActive
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {row.name}
                          </span>
                          {isActive && (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                          {row.runningCount > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                              title={
                                isBn
                                  ? `${row.runningCount}টি প্রোফাইল রানিং`
                                  : `${row.runningCount} active running`
                              }
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {row.todayBookings}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.totalBookings}
                      </td>
                      <td className="py-2 pl-2 pr-3 text-right">
                        {row.dailySuccessRate === null ? (
                          <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                            —
                          </span>
                        ) : (
                          <div
                            className="inline-flex flex-col items-end gap-0.5 min-w-[68px]"
                            title={
                              isBn
                                ? `আজ কনফার্ম: ${row.todayBookings} / সক্রিয় ও ব্যর্থ: ${row.todayDenominator}`
                                : `Confirmed today: ${row.todayBookings} / total active today: ${row.todayDenominator}`
                            }
                          >
                            <div className="flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold">
                              <span className={getRateBadgeClasses(row.dailySuccessRate)}>
                                {row.dailySuccessRate}%
                              </span>
                              <span className="text-[9px] font-normal text-slate-400">
                                {row.todayBookings}/{row.todayDenominator}
                              </span>
                            </div>
                            <div className="w-14 h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${getRateBarClasses(
                                  row.dailySuccessRate
                                )}`}
                                style={{width: `${Math.min(100, row.dailySuccessRate)}%`}}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer: Quick Add Staff + Jump to Full Leaderboard */}
          <div className="shrink-0 px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] flex flex-wrap items-center justify-between gap-2">
            {onAddOperator ? (
              <form onSubmit={handleAdd} className="flex items-center gap-1.5 flex-1 min-w-[170px]">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={isBn ? 'নতুন স্টাফের নাম...' : 'Add staff name...'}
                  className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white cursor-pointer shrink-0"
                >
                  <Plus className="h-3 w-3" />
                  <span>{isBn ? 'যোগ' : 'Add'}</span>
                </button>
              </form>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleJumpToFullLeaderboard}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
            >
              <span>{isBn ? 'পূর্ণ লিডারবোর্ড' : 'Full Leaderboard'}</span>
              <ArrowDown className="h-3 w-3" />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
