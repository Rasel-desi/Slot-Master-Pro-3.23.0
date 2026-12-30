import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  Trash2,
} from 'lucide-react';
import type {
  DateServerSyncStatus,
  Language,
  SlotDropHistoryEntry,
} from '../types';

const STORAGE_KEY = 'smp_date_peak_samples_24h_v1';
const WINDOW_MS = 24 * 60 * 60 * 1000;

interface DatePeakSample {
  date: string; // YYYY-MM-DD
  peakCount: number;
  latestCount: number;
  peakAt: number; // epoch ms
  lastSeenAt: number; // epoch ms
  hitCount: number;
  source: 'live_ivac_tab' | 'live_probe' | 'relay_probe' | 'history';
}

interface DateAvailabilityHeatmapProps {
  lang: Language;
  serverSync: DateServerSyncStatus;
  slotDropHistory: SlotDropHistoryEntry[];
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTHS_BN = [
  'জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে',
];

function normalizeIsoDate(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 2024 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
  }
  const dmyMatch = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(trimmed);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (y >= 2024 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    }
  }
  return null;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function toMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7); // YYYY-MM
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string, lang: Language): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${lang === 'en' ? MONTHS_EN[mIdx] : MONTHS_BN[mIdx]} ${yStr}`;
}

function formatClock(epochMs: number): string {
  try {
    return new Date(epochMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

function pruneSamples(
  map: Record<string, DatePeakSample>,
  nowMs: number
): Record<string, DatePeakSample> {
  const next: Record<string, DatePeakSample> = {};
  const cutoff = nowMs - WINDOW_MS;
  for (const [key, item] of Object.entries(map)) {
    if (
      item &&
      typeof item.date === 'string' &&
      typeof item.lastSeenAt === 'number' &&
      item.lastSeenAt >= cutoff &&
      Number.isFinite(item.peakCount) &&
      item.peakCount > 0
    ) {
      next[key] = item;
    }
  }
  return next;
}

function loadStoredSamples(): Record<string, DatePeakSample> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return pruneSamples(parsed as Record<string, DatePeakSample>, Date.now());
  } catch {
    return {};
  }
}

function saveStoredSamples(map: Record<string, DatePeakSample>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function getHeatLevel(peakCount: number, maxPeak: number): 0 | 1 | 2 | 3 | 4 {
  if (peakCount <= 0 || maxPeak <= 0) return 0;
  const ratio = peakCount / maxPeak;
  if (ratio > 0.8) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}

function getCellClass(level: 0 | 1 | 2 | 3 | 4, isSelected: boolean, isToday: boolean): string {
  const base =
    'relative flex min-h-[42px] sm:min-h-[46px] flex-col items-center justify-center rounded-md border text-center transition-colors select-none';
  const focusRing = isSelected
    ? ' ring-2 ring-cyan-500 dark:ring-cyan-400 z-10'
    : '';
  if (level === 0) {
    return `${base} ${
      isToday
        ? 'border-cyan-500/45 bg-cyan-500/5 text-slate-700 dark:text-slate-200'
        : 'border-slate-200/75 dark:border-slate-800/80 bg-white/65 dark:bg-[#0B1421]/70 text-slate-400 dark:text-slate-500'
    }${focusRing}`;
  }
  if (level === 1) {
    return `${base} cursor-pointer border-emerald-300/70 dark:border-emerald-700/60 bg-emerald-100/75 dark:bg-emerald-950/55 text-emerald-900 dark:text-emerald-200 hover:brightness-105${focusRing}`;
  }
  if (level === 2) {
    return `${base} cursor-pointer border-emerald-400/75 dark:border-emerald-600/70 bg-emerald-200/85 dark:bg-emerald-900/65 text-emerald-950 dark:text-emerald-100 hover:brightness-105${focusRing}`;
  }
  if (level === 3) {
    return `${base} cursor-pointer border-emerald-500/85 dark:border-emerald-500/80 bg-emerald-400/80 dark:bg-emerald-700/80 text-white dark:text-emerald-50 hover:brightness-105${focusRing}`;
  }
  return `${base} cursor-pointer border-amber-400/90 dark:border-amber-400/85 bg-emerald-500 dark:bg-emerald-500 text-white shadow-sm ring-1 ring-amber-400/50 hover:brightness-105${focusRing}`;
}

export function DateAvailabilityHeatmap({
  lang,
  serverSync,
  slotDropHistory,
}: DateAvailabilityHeatmapProps) {
  const [samples, setSamples] = useState<Record<string, DatePeakSample>>(() =>
    loadStoredSamples()
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [manualMonth, setManualMonth] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const lastProcessedLiveSigRef = useRef<string>('');
  const lastHistorySigRef = useRef<string>('');

  // Keep 24h rolling window fresh every 60s
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      setSamples((prev) => {
        const pruned = pruneSamples(prev, t);
        if (Object.keys(pruned).length !== Object.keys(prev).length) {
          saveStoredSamples(pruned);
          return pruned;
        }
        return prev;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Reset clear confirmation automatically
  useEffect(() => {
    if (!confirmClear) return;
    const id = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(id);
  }, [confirmClear]);

  // Record real live serverSync open dates & per-date slot counts into 24h peak map
  useEffect(() => {
    if (!serverSync.serverOpen || serverSync.source === 'demo_sim') return;
    const countMap = serverSync.dateSlotCounts || {};
    const dateSet = new Set<string>();
    for (const d of serverSync.availableDates || []) {
      const iso = normalizeIsoDate(d);
      if (iso) dateSet.add(iso);
    }
    for (const [rawDate, cnt] of Object.entries(countMap)) {
      const iso = normalizeIsoDate(rawDate);
      if (iso && typeof cnt === 'number' && Number.isFinite(cnt) && cnt > 0) {
        dateSet.add(iso);
      }
    }
    if (dateSet.size === 0) return;

    const sortedDates = Array.from(dateSet).sort();
    const countsSig = sortedDates
      .map((iso) => `${iso}:${countMap[iso] ?? 1}`)
      .join(',');
    const liveSig = `${serverSync.source || 'live'}|${
      serverSync.lastCheckedAt || ''
    }|${countsSig}`;
    if (lastProcessedLiveSigRef.current === liveSig) return;
    lastProcessedLiveSigRef.current = liveSig;

    const now = Date.now();
    const src: DatePeakSample['source'] =
      serverSync.source === 'live_ivac_tab'
        ? 'live_ivac_tab'
        : serverSync.source === 'relay_probe'
        ? 'relay_probe'
        : 'live_probe';

    setNowMs(now);
    setSamples((prev) => {
      const next = pruneSamples(prev, now);
      let changed = false;
      for (const iso of sortedDates) {
        const rawCnt = countMap[iso];
        const count =
          typeof rawCnt === 'number' && Number.isFinite(rawCnt) && rawCnt > 0
            ? Math.round(rawCnt)
            : 1;
        const existing = next[iso];
        if (!existing) {
          next[iso] = {
            date: iso,
            peakCount: count,
            latestCount: count,
            peakAt: now,
            lastSeenAt: now,
            hitCount: 1,
            source: src,
          };
          changed = true;
        } else {
          const isNewPeak = count > existing.peakCount;
          next[iso] = {
            ...existing,
            peakCount: isNewPeak ? count : existing.peakCount,
            latestCount: count,
            peakAt: isNewPeak ? now : existing.peakAt,
            lastSeenAt: now,
            hitCount: existing.hitCount + 1,
            source: src,
          };
          changed = true;
        }
      }
      if (changed) {
        saveStoredSamples(next);
        return next;
      }
      return prev;
    });
  }, [
    serverSync.serverOpen,
    serverSync.source,
    serverSync.lastCheckedAt,
    serverSync.availableDates,
    serverSync.dateSlotCounts,
  ]);

  // Seed/merge real non-manual slotDropHistory samples from the last 24h without overwriting higher live counts
  useEffect(() => {
    const now = Date.now();
    const cutoff = now - WINDOW_MS;
    const recentLive = slotDropHistory.filter(
      (entry) =>
        (entry.source === 'live_tab' || entry.source === 'server_probe') &&
        entry.timestamp >= cutoff &&
        normalizeIsoDate(entry.sampleDate) !== null
    );
    if (recentLive.length === 0) return;

    const sig = recentLive
      .map((e) => `${e.id}:${e.timestamp}:${e.sampleDate}`)
      .join('|');
    if (lastHistorySigRef.current === sig) return;
    lastHistorySigRef.current = sig;

    setSamples((prev) => {
      const next = pruneSamples(prev, now);
      let changed = false;
      for (const entry of recentLive) {
        const iso = normalizeIsoDate(entry.sampleDate);
        if (!iso) continue;
        const existing = next[iso];
        if (!existing) {
          next[iso] = {
            date: iso,
            peakCount: 1,
            latestCount: 1,
            peakAt: entry.timestamp,
            lastSeenAt: entry.timestamp,
            hitCount: 1,
            source: 'history',
          };
          changed = true;
        } else if (existing.source === 'history' && entry.timestamp > existing.lastSeenAt) {
          next[iso] = {
            ...existing,
            lastSeenAt: entry.timestamp,
            hitCount: existing.hitCount + 1,
          };
          changed = true;
        }
      }
      if (changed) {
        saveStoredSamples(next);
        return next;
      }
      return prev;
    });
  }, [slotDropHistory]);

  const activeSamples = useMemo(() => pruneSamples(samples, nowMs), [samples, nowMs]);
  const sampleList = useMemo(
    () =>
      Object.values(activeSamples).sort((a, b) => a.date.localeCompare(b.date)),
    [activeSamples]
  );

  const liveOpenSet = useMemo(() => {
    const s = new Set<string>();
    if (!serverSync.serverOpen) return s;
    for (const d of serverSync.availableDates || []) {
      const iso = normalizeIsoDate(d);
      if (iso) s.add(iso);
    }
    return s;
  }, [serverSync.serverOpen, serverSync.availableDates]);

  const {maxPeak, peakSample, monthKeysWithData} = useMemo(() => {
    let best: DatePeakSample | null = null;
    const months = new Set<string>();
    for (const item of sampleList) {
      months.add(toMonthKey(item.date));
      if (
        !best ||
        item.peakCount > best.peakCount ||
        (item.peakCount === best.peakCount && item.lastSeenAt > best.lastSeenAt)
      ) {
        best = item;
      }
    }
    return {
      maxPeak: best ? best.peakCount : 0,
      peakSample: best,
      monthKeysWithData: Array.from(months).sort(),
    };
  }, [sampleList]);

  const todayIso = getTodayIso();
  const displayMonth = useMemo(() => {
    if (manualMonth) return manualMonth;
    if (peakSample) return toMonthKey(peakSample.date);
    if (sampleList.length > 0) return toMonthKey(sampleList[0].date);
    return toMonthKey(todayIso);
  }, [manualMonth, peakSample, sampleList, todayIso]);

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = displayMonth.split('-');
    const year = Number(yStr);
    const monthIndex = Number(mStr) - 1;
    const firstDayWeekday = new Date(year, monthIndex, 1).getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const cells: Array<{iso: string | null; day: number | null}> = [];
    for (let i = 0; i < firstDayWeekday; i += 1) {
      cells.push({iso: null, day: null});
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(
        day
      ).padStart(2, '0')}`;
      cells.push({iso, day});
    }
    return cells;
  }, [displayMonth]);

  const inspectedSample = useMemo(() => {
    if (hoveredDate && activeSamples[hoveredDate]) return activeSamples[hoveredDate];
    if (selectedDate && activeSamples[selectedDate]) return activeSamples[selectedDate];
    return peakSample;
  }, [hoveredDate, selectedDate, activeSamples, peakSample]);

  const handleClear24h = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setSamples({});
    setSelectedDate(null);
    setHoveredDate(null);
    setManualMonth(null);
    setConfirmClear(false);
    lastProcessedLiveSigRef.current = '';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const weekdays = lang === 'en' ? WEEKDAYS_EN : WEEKDAYS_BN;

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-[#070E17] p-3 space-y-2.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <CalendarDays className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {lang === 'en'
              ? '24h Slot Availability Heatmap'
              : '২৪ ঘণ্টার স্লট পিক হিটম্যাপ'}
          </span>
          {peakSample ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <Flame className="h-3 w-3 text-amber-500" />
              {lang === 'en' ? 'Peak' : 'পিক'}: {peakSample.date} · {peakSample.peakCount}{' '}
              {peakSample.peakCount === 1
                ? lang === 'en'
                  ? 'slot'
                  : 'স্লট'
                : lang === 'en'
                ? 'slots'
                : 'স্লট'}
            </span>
          ) : (
            <span className="rounded-md bg-slate-200/70 dark:bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'en' ? 'Last 24h' : 'গত ২৪ ঘণ্টা'}
            </span>
          )}
          {sampleList.length > 0 && (
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {sampleList.length}{' '}
              {sampleList.length === 1
                ? lang === 'en'
                  ? 'open date'
                  : 'ওপেন ডেট'
                : lang === 'en'
                ? 'open dates'
                : 'ওপেন ডেট'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setManualMonth(shiftMonthKey(displayMonth, -1))}
            title={lang === 'en' ? 'Previous month' : 'আগের মাস'}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] p-1 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 hover:text-cyan-600 dark:hover:text-cyan-400"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[74px] text-center font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 tabular-nums">
            {formatMonthLabel(displayMonth, lang)}
          </span>
          <button
            type="button"
            onClick={() => setManualMonth(shiftMonthKey(displayMonth, 1))}
            title={lang === 'en' ? 'Next month' : 'পরের মাস'}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] p-1 text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 hover:text-cyan-600 dark:hover:text-cyan-400"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          {sampleList.length > 0 && (
            <button
              type="button"
              onClick={handleClear24h}
              className={`ml-1 inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                confirmClear
                  ? 'border-rose-500 bg-rose-500 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-500 dark:text-slate-400 hover:border-rose-400 hover:text-rose-500'
              }`}
              title={lang === 'en' ? 'Clear 24h peak history' : '২৪ ঘণ্টার হিস্ট্রি মুছুন'}
            >
              <Trash2 className="h-3 w-3" />
              {confirmClear ? (lang === 'en' ? 'Confirm' : 'নিশ্চিত?') : null}
            </button>
          )}
        </div>
      </div>

      {/* Multi-month jump strip if peaks span multiple months */}
      {monthKeysWithData.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Active months:' : 'অ্যাক্টিভ মাস:'}
          </span>
          {monthKeysWithData.map((mk) => (
            <button
              key={mk}
              type="button"
              onClick={() => setManualMonth(mk)}
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                mk === displayMonth
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              {formatMonthLabel(mk, lang)}
            </button>
          ))}
        </div>
      )}

      {/* Calendar Grid */}
      <div className="space-y-1">
        <div className="grid grid-cols-7 gap-1">
          {weekdays.map((wd) => (
            <div
              key={wd}
              className="py-0.5 text-center font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            if (!cell.iso || cell.day === null) {
              return <div key={`empty-${idx}`} className="min-h-[42px] sm:min-h-[46px]" />;
            }
            const sample = activeSamples[cell.iso];
            const level = sample ? getHeatLevel(sample.peakCount, maxPeak) : 0;
            const isToday = cell.iso === todayIso;
            const isSelected = selectedDate === cell.iso;
            const isLiveNow = liveOpenSet.has(cell.iso);
            const titleText = sample
              ? `${cell.iso} — Peak: ${sample.peakCount} slots | Latest: ${sample.latestCount} | Seen: ${sample.hitCount}x | Peak at: ${formatClock(sample.peakAt)}`
              : `${cell.iso} — ${
                  lang === 'en' ? 'No open slots recorded (24h)' : 'গত ২৪ ঘণ্টায় কোনো ওপেন স্লট নেই'
                }`;

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={!sample}
                onClick={() =>
                  setSelectedDate((prev) => (prev === cell.iso ? null : cell.iso))
                }
                onMouseEnter={() => {
                  if (sample) setHoveredDate(cell.iso);
                }}
                onMouseLeave={() => setHoveredDate(null)}
                onFocus={() => {
                  if (sample) setHoveredDate(cell.iso);
                }}
                onBlur={() => setHoveredDate(null)}
                title={titleText}
                aria-label={titleText}
                className={getCellClass(level, isSelected, isToday)}
              >
                {isLiveNow && (
                  <span
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-white ring-1 ring-emerald-700 animate-pulse"
                    title={lang === 'en' ? 'Open right now' : 'এখন ওপেন আছে'}
                  />
                )}
                {!isLiveNow && level === 4 && (
                  <Flame className="absolute right-0.5 top-0.5 h-2.5 w-2.5 text-amber-200" />
                )}
                <span className="font-mono text-[11px] font-bold leading-none tabular-nums">
                  {cell.day}
                </span>
                {sample ? (
                  <span
                    className={`mt-0.5 font-mono text-[9px] font-extrabold leading-none tabular-nums ${
                      level >= 3
                        ? 'text-white/95'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {sample.peakCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected / Peak Date Inline Detail Strip OR Honest Empty State */}
      {inspectedSample ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/25 bg-white/80 dark:bg-[#0D1624] px-2.5 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-700 dark:text-slate-200">
            <span className="font-bold text-slate-900 dark:text-white">
              {inspectedSample.date}
            </span>
            {liveOpenSet.has(inspectedSample.date) && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {lang === 'en' ? 'OPEN NOW' : 'এখন ওপেন'}
              </span>
            )}
            <span>
              {lang === 'en' ? 'Peak:' : 'পিক:'}{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {inspectedSample.peakCount}
              </strong>
            </span>
            <span>
              {lang === 'en' ? 'Latest:' : 'সর্বশেষ:'}{' '}
              <strong>{inspectedSample.latestCount}</strong>
            </span>
            <span>
              {lang === 'en' ? 'Peak at:' : 'পিক সময়:'}{' '}
              <strong>{formatClock(inspectedSample.peakAt)}</strong>
            </span>
            <span>
              {lang === 'en' ? 'Checks:' : 'পর্যবেক্ষণ:'}{' '}
              <strong>{inspectedSample.hitCount}x</strong>
            </span>
          </div>
          {inspectedSample.source === 'history' && (
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              {lang === 'en' ? 'From drop history' : 'ড্রপ হিস্ট্রি থেকে'}
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-slate-300 dark:border-slate-700/80 bg-white/50 dark:bg-[#0B1421]/60 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'en'
            ? 'No live open dates recorded in the last 24 hours yet. Peak slot availability will highlight automatically as the live date server opens.'
            : 'গত ২৪ ঘণ্টায় এখনো কোনো লাইভ ওপেন ডেট রেকর্ড হয়নি। লাইভ ডেট সার্ভারে স্লট ওপেন হলেই পিক ডেটগুলো এখানে স্বয়ংক্রিয়ভাবে হাইলাইট হবে।'}
        </div>
      )}

      {/* Intensity Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1.5">
          <span>{lang === 'en' ? 'Less' : 'কম'}</span>
          <span className="h-3 w-3 rounded-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1421]" />
          <span className="h-3 w-3 rounded-sm border border-emerald-300 dark:border-emerald-700 bg-emerald-100 dark:bg-emerald-950/70" />
          <span className="h-3 w-3 rounded-sm border border-emerald-400 dark:border-emerald-600 bg-emerald-200 dark:bg-emerald-900/75" />
          <span className="h-3 w-3 rounded-sm border border-emerald-500 bg-emerald-400 dark:bg-emerald-700" />
          <span className="h-3 w-3 rounded-sm border border-amber-400 bg-emerald-500" />
          <span>{lang === 'en' ? 'Peak' : 'সর্বোচ্চ পিক'}</span>
        </div>
        <span className="font-mono">
          {lang === 'en' ? 'Rolling 24h window' : 'গত ২৪ ঘণ্টার রিয়েল ডাটা'}
        </span>
      </div>
    </div>
  );
}
