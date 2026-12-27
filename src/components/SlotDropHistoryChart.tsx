import {useMemo, useState} from 'react';
import {BarChart3, CalendarClock, PlusCircle, Trash2} from 'lucide-react';
import {IVAC_MISSIONS} from '../data/ivacCatalog';
import type {Language, ProfileSettings, SlotDropHistoryEntry} from '../types';

interface SlotDropHistoryChartProps {
  lang: Language;
  entries: SlotDropHistoryEntry[];
  activeProfile: ProfileSettings;
  onLogManualOpening: (missionName: string, centerName: string, dateCount: number) => void;
  onClearHistory: () => void;
}

type RangeFilter = '7d' | '30d' | 'all';

const DISPLAY_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

function formatHourLabel(hour: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour >= 12 ? 'P' : 'A';
  return `${h12}${suffix}`;
}

export function SlotDropHistoryChart({
  lang,
  entries,
  activeProfile,
  onLogManualOpening,
  onClearHistory,
}: SlotDropHistoryChartProps) {
  const [range, setRange] = useState<RangeFilter>('30d');
  const [centerFilter, setCenterFilter] = useState<string>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const centerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.centerName) set.add(e.centerName);
    }
    for (const m of IVAC_MISSIONS) {
      for (const c of m.centers) {
        set.add(c.nameEn);
      }
    }
    return Array.from(set);
  }, [entries]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const cutoff =
      range === '7d'
        ? now - 7 * 24 * 60 * 60 * 1000
        : range === '30d'
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;
    return entries.filter((e) => {
      if (cutoff > 0 && e.timestamp < cutoff) return false;
      if (centerFilter !== 'all' && e.centerName !== centerFilter) return false;
      return true;
    });
  }, [entries, range, centerFilter]);

  const {hourBuckets, maxCount, peakHour, peakCount} = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const h of DISPLAY_HOURS) counts[h] = 0;
    for (const e of filtered) {
      const h = new Date(e.timestamp).getHours();
      const clamped = Math.min(20, Math.max(8, h));
      counts[clamped] = (counts[clamped] || 0) + 1;
    }
    let max = 0;
    let bestH = -1;
    for (const h of DISPLAY_HOURS) {
      if (counts[h] > max) {
        max = counts[h];
        bestH = h;
      }
    }
    return {
      hourBuckets: DISPLAY_HOURS.map((h) => ({hour: h, count: counts[h] || 0})),
      maxCount: max,
      peakHour: bestH,
      peakCount: max,
    };
  }, [filtered]);

  const activeMission = IVAC_MISSIONS.find((m) => m.id === activeProfile.missionId) || IVAC_MISSIONS[0];
  const activeCenter =
    activeMission?.centers.find((c) => c.id === activeProfile.centerId) || activeMission?.centers[0];

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BarChart3 className="h-4 w-4 text-cyan-500 shrink-0" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'en'
              ? 'Live Slot Opening History by Center'
              : 'সেন্টার অনুযায়ী লাইভ স্লট ছাড়ার হিস্ট্রি চার্ট'}
          </h3>
          <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
            {filtered.length} {lang === 'en' ? 'drops' : 'বার ওপেন'}
          </span>
          {peakHour >= 0 && peakCount > 0 && (
            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {lang === 'en' ? 'Peak:' : 'পিক সময়:'} {String(peakHour).padStart(2, '0')}:00–
              {String(peakHour).padStart(2, '0')}:59 ({peakCount}x)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={centerFilter}
            onChange={(e) => setCenterFilter(e.target.value)}
            aria-label={lang === 'en' ? 'Filter by IVAC center' : 'সেন্টার ফিল্টার'}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 focus:border-cyan-500 focus:outline-none max-w-[180px]"
          >
            <option value="all">
              {lang === 'en' ? 'All Centers' : 'সব সেন্টার'}
            </option>
            {centerOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5">
            {(['7d', '30d', 'all'] as RangeFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {r === 'all' ? (lang === 'en' ? 'All' : 'সব') : r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onLogManualOpening(
                activeMission?.nameEn || activeProfile.missionId,
                activeCenter?.nameEn || activeProfile.centerId,
                1
              )
            }
            title={
              lang === 'en'
                ? 'Log a manual slot drop timestamp for the active center'
                : 'সক্রিয় সেন্টারে এই মুহূর্তের স্লট ওপেন ম্যানুয়ালি রেকর্ড করুন'
            }
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Log Open Now' : 'এখন রেকর্ড'}</span>
          </button>

          {entries.length > 0 &&
            (confirmClear ? (
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="rounded-lg border border-rose-500 bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                {lang === 'en' ? 'Confirm Clear' : 'নিশ্চিত মুছুন'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                title={lang === 'en' ? 'Clear drop history' : 'হিস্ট্রি মুছুন'}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-500 hover:text-rose-600 hover:border-rose-500/40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ))}
        </div>
      </div>

      {/* Hourly Drop Frequency Bar Chart */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070F1B] p-3">
        <div className="flex items-end justify-between gap-1.5 h-24 pt-2">
          {hourBuckets.map(({hour, count}) => {
            const pct = maxCount > 0 ? Math.max(count > 0 ? 18 : 4, Math.round((count / maxCount) * 100)) : 4;
            const isPeak = count > 0 && hour === peakHour;
            return (
              <div
                key={hour}
                className="flex-1 flex flex-col items-center justify-end gap-1 h-full min-w-0"
                title={`${String(hour).padStart(2, '0')}:00 — ${count} ${lang === 'en' ? 'openings' : 'বার'}`}
              >
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums leading-none ${
                    count > 0
                      ? isPeak
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-cyan-700 dark:text-cyan-300'
                      : 'text-transparent select-none'
                  }`}
                >
                  {count}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    style={{height: `${pct}%`}}
                    className={`w-full rounded-t transition-all ${
                      count === 0
                        ? 'bg-slate-200/80 dark:bg-slate-800/80'
                        : isPeak
                        ? 'bg-emerald-500 dark:bg-emerald-400'
                        : 'bg-cyan-500/80 dark:bg-cyan-400/75'
                    }`}
                  />
                </div>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums leading-none">
                  {formatHourLabel(hour)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Slot Openings Feed */}
      {filtered.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
          <CalendarClock className="h-4 w-4 text-slate-400 shrink-0" />
          <span>
            {lang === 'en'
              ? 'No slot opening recorded for this filter yet. Whenever the live IVAC server opens dates, the exact time & center will be logged here automatically.'
              : 'এই ফিল্টারে এখনো কোনো স্লট ওপেন রেকর্ড হয়নি। লাইভ IVAC সার্ভারে ডেট ছাড়লেই সেন্টার ও সঠিক সময় এখানে স্বয়ংক্রিয়ভাবে জমা হবে।'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-0.5">
          {filtered.slice(0, 12).map((item) => {
            const dt = new Date(item.timestamp);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#09121F] px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {item.centerName}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {item.missionName} · {item.datesCount}{' '}
                    {lang === 'en' ? 'date(s)' : 'টি ডেট'}
                    {item.sampleDate ? ` (${item.sampleDate})` : ''}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">
                    {dt.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {dt.toLocaleDateString([], {month: 'short', day: 'numeric'})}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
