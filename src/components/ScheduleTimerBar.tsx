import {
  Clock,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CalendarClock,
  Flame,
  ExternalLink,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import type {Language, ScheduleConfig} from '../types';
import {parseCronExpression} from '../utils/cronScheduler';
import {evaluateBstDropWindow, evaluatePreDropWindow} from '../utils/preDropWarmup';

interface ScheduleTimerBarProps {
  lang: Language;
  schedule: ScheduleConfig;
  selectedCount: number;
  totalProfiles: number;
  onScheduleChange: (next: ScheduleConfig) => void;
  onWarmUpTabs?: () => void;
}

const DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LABELS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const PEAK_DROP_PRESETS = [
  {time: '09:00:00', labelEn: '09:00 AM', labelBn: 'সকাল ০৯:০০'},
  {time: '12:00:00', labelEn: '12:00 PM', labelBn: 'দুপুর ১২:০০'},
  {time: '15:00:00', labelEn: '03:00 PM', labelBn: 'বিকেল ০৩:০০'},
];

const CRON_PRESETS = [
  {expr: '0 9 * * 0-4', labelEn: 'Sun–Thu 09:00', labelBn: 'রবি–বৃহঃ ০৯:০০'},
  {expr: '55 8 * * *', labelEn: 'Daily 08:55', labelBn: 'প্রতিদিন ০৮:৫৫'},
  {expr: '0 10 * * *', labelEn: 'Daily 10:00', labelBn: 'প্রতিদিন ১০:০০'},
  {expr: '*/15 * * * *', labelEn: 'Every 15m', labelBn: 'প্রতি ১৫ মি.'},
];

export function ScheduleTimerBar({
  lang,
  schedule,
  selectedCount,
  totalProfiles,
  onScheduleChange,
  onWarmUpTabs,
}: ScheduleTimerBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [nowTick, setNowTick] = useState(() => new Date());

  useEffect(() => {
    setNowTick(new Date());
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowTick(new Date());
    }, 1000);
    const onVis = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setNowTick(new Date());
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      window.clearInterval(id);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, []);

  const cronValid =
    schedule.mode === 'daily' || parseCronExpression(schedule.cronExpression) !== null;

  const preDrop = useMemo(
    () => evaluatePreDropWindow(schedule, nowTick),
    [schedule, nowTick]
  );

  const bstWindow = useMemo(
    () => evaluateBstDropWindow(nowTick),
    [nowTick]
  );

  const nextRunDate = preDrop.nextRunDate;
  const countdown = preDrop.countdownLabel;

  const toggleDay = (dayIdx: number) => {
    const exists = schedule.daysOfWeek.includes(dayIdx);
    const nextDays = exists
      ? schedule.daysOfWeek.filter((d) => d !== dayIdx)
      : [...schedule.daysOfWeek, dayIdx].sort();
    onScheduleChange({
      ...schedule,
      daysOfWeek: nextDays.length > 0 ? nextDays : [dayIdx],
    });
  };

  const targetCount = schedule.target === 'all' ? totalProfiles : selectedCount;
  const nextRunLabel = nextRunDate
    ? nextRunDate.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: schedule.mode === 'daily' ? '2-digit' : undefined,
      })
    : '—';

  return (
    <div
      className={`rounded-lg border transition-colors ${
        preDrop.phase === 'imminent_60s'
          ? 'border-rose-500/65 bg-rose-500/[0.08] dark:bg-rose-950/30'
          : preDrop.phase === 'warmup_10m'
          ? 'border-amber-500/60 bg-amber-500/[0.09] dark:bg-amber-950/25'
          : schedule.enabled && cronValid
          ? 'border-emerald-500/45 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17]'
      }`}
    >
      {/* Compact Single-Row Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
        >
          {preDrop.isWithinWarmup ? (
            <Flame
              className={`h-3.5 w-3.5 shrink-0 animate-pulse ${
                preDrop.phase === 'imminent_60s' ? 'text-rose-500' : 'text-amber-500'
              }`}
            />
          ) : (
            <Clock
              className={`h-3.5 w-3.5 shrink-0 ${
                schedule.enabled && cronValid
                  ? 'text-emerald-500'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
          )}
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            {lang === 'en' ? 'Auto-Schedule Timer' : 'অটো শিডিউল টাইমার'}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            · {schedule.mode === 'daily' ? schedule.timeOfDay : schedule.cronExpression}
          </span>
          {schedule.enabled && cronValid && (
            <span
              className={`hidden sm:inline text-[11px] font-mono font-bold tabular-nums ${
                preDrop.phase === 'imminent_60s'
                  ? 'text-rose-600 dark:text-rose-400'
                  : preDrop.phase === 'warmup_10m'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              ({countdown})
            </span>
          )}
          {preDrop.isWithinWarmup && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${
                preDrop.phase === 'imminent_60s'
                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                  : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
              }`}
            >
              {preDrop.phase === 'imminent_60s'
                ? lang === 'en'
                  ? 'Drop Imminent'
                  : 'ড্রপ আসন্ন'
                : lang === 'en'
                ? '10m Warm-Up'
                : '১০মি প্রস্তুতি'}
            </span>
          )}
          {!cronValid && (
            <span className="inline-flex items-center gap-1 text-[10px] text-rose-500 font-semibold">
              <AlertCircle className="h-3 w-3" />
              {lang === 'en' ? 'Invalid cron' : 'ভুল ক্রন'}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {schedule.enabled && cronValid && (
            <span
              className={`sm:hidden text-[11px] font-mono font-bold tabular-nums ${
                preDrop.phase === 'imminent_60s'
                  ? 'text-rose-600 dark:text-rose-400'
                  : preDrop.phase === 'warmup_10m'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {countdown}
            </span>
          )}
          {preDrop.isWithinWarmup && onWarmUpTabs && (
            <button
              type="button"
              onClick={onWarmUpTabs}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Warm-Up Tabs' : 'ট্যাব ওয়ার্ম-আপ'}</span>
            </button>
          )}
          <span className="hidden md:inline text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'en' ? `Next: ${nextRunLabel}` : `পরবর্তী: ${nextRunLabel}`} ·{' '}
            {targetCount}{' '}
            {lang === 'en' ? (targetCount === 1 ? 'profile' : 'profiles') : 'টি প্রোফাইল'}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>{expanded ? (lang === 'en' ? 'Hide' : 'লুকান') : lang === 'en' ? 'Configure' : 'সেটআপ'}</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={schedule.enabled}
            aria-label={lang === 'en' ? 'Toggle scheduled auto-start' : 'অটো শিডিউল চালু/বন্ধ'}
            onClick={() => onScheduleChange({...schedule, enabled: !schedule.enabled})}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              schedule.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                schedule.enabled ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Live 12:00–14:30 BST (15-Day Window) & First 20m Golden Rush Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px] ${
          bstWindow.phase === 'golden_rush'
            ? 'border-rose-500/35 bg-rose-500/[0.08] text-rose-800 dark:text-rose-200'
            : bstWindow.phase === 'pre_drop_warmup'
            ? 'border-amber-500/35 bg-amber-500/[0.08] text-amber-800 dark:text-amber-200'
            : bstWindow.phase === 'open_window'
            ? 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-800 dark:text-emerald-200'
            : 'border-slate-200/70 dark:border-slate-800/80 bg-white/40 dark:bg-[#0B1421]/60 text-slate-600 dark:text-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span className="font-mono font-bold tabular-nums">
            {lang === 'en' ? 'BST' : 'বাংলাদেশ সময়'} {bstWindow.bstClockLabel}
          </span>
          <span className="font-semibold">
            {bstWindow.phase === 'golden_rush'
              ? lang === 'en'
                ? '12:00–12:20 Golden Rush (15d Window)'
                : '১২:০০–১২:২০ গোল্ডেন রাশ (১৫ দিনের স্লট)'
              : bstWindow.phase === 'pre_drop_warmup'
              ? lang === 'en'
                ? 'Pre-Drop Warm-Up (Keep Login Active)'
                : 'ওপেন হওয়ার প্রস্তুতি (লগইন সচল রাখুন)'
              : bstWindow.phase === 'open_window'
              ? lang === 'en'
                ? '12:00–14:30 Window Open (Cancel Watch)'
                : '১২:০০–১৪:৩০ উইন্ডো চালু (বাতিল স্লট চেক)'
              : lang === 'en'
              ? 'Next 12:00–14:30 BST Drop (15d Window)'
              : 'পরবর্তী ১২:০০–১৪:৩০ স্লট উইন্ডো (১৫ দিন)'}
          </span>
          <span className="font-mono font-bold tabular-nums">
            {bstWindow.phase === 'golden_rush'
              ? lang === 'en'
                ? `Rush left ${bstWindow.targetCountdownLabel}`
                : `রাশ বাকি ${bstWindow.targetCountdownLabel}`
              : bstWindow.phase === 'open_window'
              ? lang === 'en'
                ? `Closes in ${bstWindow.targetCountdownLabel}`
                : `বন্ধ হবে ${bstWindow.targetCountdownLabel}`
              : lang === 'en'
              ? `Opens in ${bstWindow.targetCountdownLabel}`
              : `ওপেন বাকি ${bstWindow.targetCountdownLabel}`}
          </span>
        </div>

        {(schedule.mode !== 'daily' || schedule.timeOfDay !== '12:00:00' || !schedule.enabled) && (
          <button
            type="button"
            onClick={() =>
              onScheduleChange({
                ...schedule,
                enabled: true,
                mode: 'daily',
                timeOfDay: '12:00:00',
              })
            }
            className="rounded border border-cyan-500/50 bg-cyan-500/12 hover:bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-300 cursor-pointer whitespace-nowrap"
          >
            {lang === 'en' ? 'Set 12:00 PM' : '১২:০০ সেট'}
          </button>
        )}
      </div>

      {/* Expandable Schedule Controls */}
      {expanded && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
          {/* Row 1: Mode Switch + Target + Repeat */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] p-0.5">
              <button
                type="button"
                onClick={() => onScheduleChange({...schedule, mode: 'daily'})}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  schedule.mode === 'daily'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'en' ? 'Time of Day' : 'নির্দিষ্ট সময়'}
              </button>
              <button
                type="button"
                onClick={() => onScheduleChange({...schedule, mode: 'cron'})}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  schedule.mode === 'cron'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'en' ? 'Cron Expression' : 'ক্রন এক্সপ্রেশন'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Target:' : 'টার্গেট:'}
                </span>
                <select
                  value={schedule.target}
                  onChange={(e) =>
                    onScheduleChange({
                      ...schedule,
                      target: e.target.value === 'all' ? 'all' : 'selected',
                    })
                  }
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="selected">
                    {lang === 'en'
                      ? `Selected (${selectedCount})`
                      : `নির্বাচিত (${selectedCount})`}
                  </option>
                  <option value="all">
                    {lang === 'en'
                      ? `All Profiles (${totalProfiles})`
                      : `সব প্রোফাইল (${totalProfiles})`}
                  </option>
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule.repeat}
                  onChange={(e) =>
                    onScheduleChange({...schedule, repeat: e.target.checked})
                  }
                  className="accent-emerald-500 rounded"
                />
                <span>{lang === 'en' ? 'Repeat' : 'পুনরায় চালু'}</span>
              </label>
            </div>
          </div>

          {/* Row 2: Daily Time Picker OR Cron Expression Input */}
          {schedule.mode === 'daily' ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Start at' : 'শুরুর সময়'}
                </label>
                <input
                  type="time"
                  step={1}
                  value={schedule.timeOfDay}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const normalized = val.length === 5 ? `${val}:00` : val;
                    onScheduleChange({...schedule, timeOfDay: normalized});
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(lang === 'en' ? DAY_LABELS_EN : DAY_LABELS_BN).map((label, idx) => {
                  const active = schedule.daysOfWeek.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 w-full">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Drop Window:' : 'স্লট ড্রপ সময়:'}
                </span>
                {PEAK_DROP_PRESETS.map((preset) => (
                  <button
                    key={preset.time}
                    type="button"
                    onClick={() =>
                      onScheduleChange({...schedule, mode: 'daily', timeOfDay: preset.time, enabled: true})
                    }
                    className={`rounded border px-2 py-0.5 text-[10px] font-mono transition-colors cursor-pointer ${
                      schedule.timeOfDay === preset.time && schedule.enabled
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {lang === 'en' ? preset.labelEn : preset.labelBn}
                  </button>
                ))}
                {onWarmUpTabs && (
                  <button
                    type="button"
                    onClick={onWarmUpTabs}
                    className="ml-auto inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span>{lang === 'en' ? 'Warm-Up Selected Tabs' : 'নির্বাচিত ট্যাব ওয়ার্ম-আপ'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={schedule.cronExpression}
                  onChange={(e) =>
                    onScheduleChange({...schedule, cronExpression: e.target.value})
                  }
                  placeholder="0 9 * * 0-4"
                  className={`flex-1 min-w-[180px] rounded-lg border bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none ${
                    cronValid
                      ? 'border-slate-300 dark:border-slate-700 focus:border-emerald-500'
                      : 'border-rose-500 focus:border-rose-500'
                  }`}
                />
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'min hour dom month dow'
                    : 'মিনিট ঘণ্টা তারিখ মাস বার'}
                </span>
              </div>
              {!cronValid && (
                <p className="text-[10px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>
                    {lang === 'en'
                      ? 'Invalid 5-field cron expression. Example: 0 9 * * 0-4'
                      : 'সঠিক ৫-ফিল্ড ক্রন এক্সপ্রেশন দিন। উদাহরণ: 0 9 * * 0-4'}
                  </span>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                {CRON_PRESETS.map((preset) => (
                  <button
                    key={preset.expr}
                    type="button"
                    onClick={() =>
                      onScheduleChange({...schedule, cronExpression: preset.expr})
                    }
                    className={`rounded border px-2 py-0.5 text-[10px] font-mono transition-colors cursor-pointer ${
                      schedule.cronExpression.trim() === preset.expr
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                    }`}
                  >
                    {lang === 'en' ? preset.labelEn : preset.labelBn}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Row 3: Live Status Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>
                {lang === 'en' ? 'Next trigger:' : 'পরবর্তী রান:'}{' '}
                <strong className="font-mono text-slate-800 dark:text-slate-200">
                  {nextRunLabel}
                </strong>
                {cronValid && nextRunDate && (
                  <span className="ml-1.5 font-mono text-emerald-600 dark:text-emerald-400">
                    ({countdown})
                  </span>
                )}
              </span>
            </div>
            {schedule.lastTriggeredAt && (
              <span className="font-mono text-[10px]">
                {lang === 'en' ? 'Last fired:' : 'সর্বশেষ চালু:'} {schedule.lastTriggeredAt}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
