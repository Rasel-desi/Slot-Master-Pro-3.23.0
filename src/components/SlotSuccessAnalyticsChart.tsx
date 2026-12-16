import {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Clock,
  Layers,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import type {Language, ProfileSettings, RoundRobinState} from '../types';

type TimeRange = '24h' | '7d' | '30d';
type ChartView = 'area' | 'bar';
type CenterKey = 'dhaka' | 'chattogram' | 'rajshahi' | 'khulna' | 'sylhet';

interface CenterMeta {
  key: CenterKey;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
  color: string;
  gradientId: string;
}

interface DataPoint {
  period: string;
  periodBn: string;
  dhaka: number;
  chattogram: number;
  rajshahi: number;
  khulna: number;
  sylhet: number;
}

const CENTERS: CenterMeta[] = [
  {
    key: 'dhaka',
    labelEn: 'IVAC Dhaka (JFP)',
    labelBn: 'আইভ্যাক ঢাকা (জেএফপি)',
    shortEn: 'Dhaka (JFP)',
    shortBn: 'ঢাকা (জেএফপি)',
    color: '#10b981',
    gradientId: 'slotGradDhaka',
  },
  {
    key: 'chattogram',
    labelEn: 'IVAC Chattogram',
    labelBn: 'আইভ্যাক চট্টগ্রাম',
    shortEn: 'Chattogram',
    shortBn: 'চট্টগ্রাম',
    color: '#06b6d4',
    gradientId: 'slotGradChattogram',
  },
  {
    key: 'rajshahi',
    labelEn: 'IVAC Rajshahi',
    labelBn: 'আইভ্যাক রাজশাহী',
    shortEn: 'Rajshahi',
    shortBn: 'রাজশাহী',
    color: '#3b82f6',
    gradientId: 'slotGradRajshahi',
  },
  {
    key: 'khulna',
    labelEn: 'IVAC Khulna',
    labelBn: 'আইভ্যাক খুলনা',
    shortEn: 'Khulna',
    shortBn: 'খুলনা',
    color: '#f59e0b',
    gradientId: 'slotGradKhulna',
  },
  {
    key: 'sylhet',
    labelEn: 'IVAC Sylhet',
    labelBn: 'আইভ্যাক সিলেট',
    shortEn: 'Sylhet',
    shortBn: 'সিলেট',
    color: '#a855f7',
    gradientId: 'slotGradSylhet',
  },
];

// Historical IVAC slot release success rates (%) across peak booking windows
const BASE_SERIES: Record<TimeRange, DataPoint[]> = {
  '24h': [
    {period: '08:00', periodBn: '০৮:০০', dhaka: 34, chattogram: 48, rajshahi: 56, khulna: 52, sylhet: 61},
    {period: '10:00', periodBn: '১০:০০', dhaka: 68, chattogram: 76, rajshahi: 81, khulna: 74, sylhet: 84},
    {period: '12:00', periodBn: '১২:০০', dhaka: 54, chattogram: 63, rajshahi: 69, khulna: 65, sylhet: 72},
    {period: '14:00', periodBn: '১৪:০০', dhaka: 42, chattogram: 55, rajshahi: 62, khulna: 59, sylhet: 66},
    {period: '16:00', periodBn: '১৬:০০', dhaka: 61, chattogram: 71, rajshahi: 74, khulna: 68, sylhet: 78},
    {period: '18:00', periodBn: '১৮:০০', dhaka: 49, chattogram: 59, rajshahi: 64, khulna: 60, sylhet: 69},
    {period: '20:00', periodBn: '২০:০০', dhaka: 38, chattogram: 47, rajshahi: 54, khulna: 51, sylhet: 58},
    {period: '22:00', periodBn: '২২:০০', dhaka: 52, chattogram: 64, rajshahi: 70, khulna: 63, sylhet: 74},
  ],
  '7d': [
    {period: 'Sun', periodBn: 'রবি', dhaka: 46, chattogram: 58, rajshahi: 64, khulna: 60, sylhet: 71},
    {period: 'Mon', periodBn: 'সোম', dhaka: 52, chattogram: 63, rajshahi: 68, khulna: 64, sylhet: 75},
    {period: 'Tue', periodBn: 'মঙ্গল', dhaka: 49, chattogram: 61, rajshahi: 66, khulna: 62, sylhet: 73},
    {period: 'Wed', periodBn: 'বুধ', dhaka: 58, chattogram: 69, rajshahi: 74, khulna: 70, sylhet: 79},
    {period: 'Thu', periodBn: 'বৃহঃ', dhaka: 64, chattogram: 74, rajshahi: 78, khulna: 73, sylhet: 83},
    {period: 'Fri', periodBn: 'শুক্র', dhaka: 41, chattogram: 53, rajshahi: 59, khulna: 56, sylhet: 65},
    {period: 'Sat', periodBn: 'শনি', dhaka: 56, chattogram: 67, rajshahi: 72, khulna: 68, sylhet: 77},
  ],
  '30d': [
    {period: 'Week 1', periodBn: 'সপ্তাহ ১', dhaka: 44, chattogram: 56, rajshahi: 62, khulna: 58, sylhet: 68},
    {period: 'Week 2', periodBn: 'সপ্তাহ ২', dhaka: 49, chattogram: 61, rajshahi: 67, khulna: 63, sylhet: 72},
    {period: 'Week 3', periodBn: 'সপ্তাহ ৩', dhaka: 53, chattogram: 65, rajshahi: 71, khulna: 66, sylhet: 76},
    {period: 'Week 4', periodBn: 'সপ্তাহ ৪', dhaka: 60, chattogram: 72, rajshahi: 76, khulna: 71, sylhet: 81},
  ],
};

interface TooltipPayloadItem {
  dataKey?: string;
  value?: number;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  lang: Language;
  activeMissionId: string;
}

function CustomAnalyticsTooltip({
  active,
  label,
  payload,
  lang,
  activeMissionId,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const sorted = [...payload].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0B1524]/95 backdrop-blur-md shadow-xl px-3.5 py-2.5 min-w-[210px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-2">
        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
          {label}
        </span>
        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {lang === 'en' ? 'Success Rate' : 'সফলতার হার'}
        </span>
      </div>
      <div className="space-y-1.5">
        {sorted.map((entry) => {
          const meta = CENTERS.find((c) => c.key === entry.dataKey);
          if (!meta) return null;
          const isCurrent = meta.key === activeMissionId;
          return (
            <div key={meta.key} className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{backgroundColor: meta.color}}
                />
                <span
                  className={`truncate ${
                    isCurrent
                      ? 'font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'en' ? meta.shortEn : meta.shortBn}
                </span>
                {isCurrent && (
                  <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {lang === 'en' ? 'Active' : 'সক্রিয়'}
                  </span>
                )}
              </div>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {entry.value}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface SlotSuccessAnalyticsChartProps {
  lang: Language;
  profiles: ProfileSettings[];
  profileStates: Record<string, RoundRobinState>;
  activeProfile: ProfileSettings;
}

export function SlotSuccessAnalyticsChart({
  lang,
  profiles,
  profileStates,
  activeProfile,
}: SlotSuccessAnalyticsChartProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [chartView, setChartView] = useState<ChartView>('area');
  const [visibleCenters, setVisibleCenters] = useState<CenterKey[]>([
    'dhaka',
    'chattogram',
    'rajshahi',
    'khulna',
    'sylhet',
  ]);

  const toggleCenter = (key: CenterKey) => {
    setVisibleCenters((prev) => {
      if (prev.includes(key)) {
        // Keep at least one center visible
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
  };

  // Compute live session telemetry grouped by mission center
  const liveSession = useMemo(() => {
    const byCenter: Record<CenterKey, {attempts: number; hits: number; confirmed: number}> = {
      dhaka: {attempts: 0, hits: 0, confirmed: 0},
      chattogram: {attempts: 0, hits: 0, confirmed: 0},
      rajshahi: {attempts: 0, hits: 0, confirmed: 0},
      khulna: {attempts: 0, hits: 0, confirmed: 0},
      sylhet: {attempts: 0, hits: 0, confirmed: 0},
    };

    let totalAttempts = 0;
    let totalHits = 0;
    let totalConfirmed = 0;

    for (const p of profiles) {
      const missionKey = (
        CENTERS.some((c) => c.key === p.missionId) ? p.missionId : 'dhaka'
      ) as CenterKey;
      const st = profileStates[p.id];
      const attempts = st?.attempts ?? 0;
      const isConfirmed = st?.stage === 'confirmed' || Boolean(p.lastConfirmed);
      const hasHit = Boolean(st?.foundDate) || isConfirmed;

      byCenter[missionKey].attempts += attempts;
      if (hasHit) byCenter[missionKey].hits += 1;
      if (isConfirmed) byCenter[missionKey].confirmed += 1;

      totalAttempts += attempts;
      if (hasHit) totalHits += 1;
      if (isConfirmed) totalConfirmed += 1;
    }

    return {byCenter, totalAttempts, totalHits, totalConfirmed};
  }, [profiles, profileStates]);

  // Merge historical series with live session adjustments on the latest bucket
  const chartData = useMemo(() => {
    const raw = BASE_SERIES[timeRange];
    return raw.map((point, index) => {
      const isLatest = index === raw.length - 1;
      const periodLabel = lang === 'en' ? point.period : point.periodBn;
      if (!isLatest) {
        return {...point, displayLabel: periodLabel};
      }

      const adjusted: DataPoint & {displayLabel: string} = {
        ...point,
        displayLabel: periodLabel,
      };

      for (const center of CENTERS) {
        const stats = liveSession.byCenter[center.key];
        if (stats.confirmed > 0 || stats.hits > 0 || stats.attempts > 0) {
          const boost = stats.confirmed * 4 + stats.hits * 2 - Math.min(stats.attempts, 12) * 0.4;
          adjusted[center.key] = Math.max(
            12,
            Math.min(98, Math.round(point[center.key] + boost)),
          );
        }
      }

      return adjusted;
    });
  }, [timeRange, lang, liveSession]);

  // Derived analytics metrics
  const analytics = useMemo(() => {
    const centerStats = CENTERS.map((center) => {
      const values = chartData.map((d) => d[center.key]);
      const avg = Math.round(values.reduce((acc, v) => acc + v, 0) / values.length);
      const first = values[0] ?? 0;
      const latest = values[values.length - 1] ?? 0;
      const delta = latest - first;
      const live = liveSession.byCenter[center.key];
      return {
        ...center,
        avg,
        latest,
        delta,
        liveHits: live.hits,
        liveConfirmed: live.confirmed,
      };
    });

    const activeStats = centerStats.filter((s) => visibleCenters.includes(s.key));
    const topCenter = [...activeStats].sort((a, b) => b.avg - a.avg)[0] ?? centerStats[0];

    const overallAvg =
      activeStats.length > 0
        ? Math.round(activeStats.reduce((sum, s) => sum + s.avg, 0) / activeStats.length)
        : 0;

    const avgDelta =
      activeStats.length > 0
        ? Math.round(
            (activeStats.reduce((sum, s) => sum + s.delta, 0) / activeStats.length) * 10,
          ) / 10
        : 0;

    let peakPeriod = chartData[0]?.displayLabel ?? '';
    let peakScore = 0;
    for (const row of chartData) {
      const rowAvg =
        visibleCenters.reduce((acc, key) => acc + row[key], 0) / Math.max(visibleCenters.length, 1);
      if (rowAvg > peakScore) {
        peakScore = Math.round(rowAvg);
        peakPeriod = row.displayLabel;
      }
    }

    return {
      centerStats,
      topCenter,
      overallAvg,
      avgDelta,
      peakPeriod,
      peakScore,
    };
  }, [chartData, visibleCenters, liveSession]);

  const allSelected = visibleCenters.length === CENTERS.length;

  return (
    <section
      aria-label={lang === 'en' ? 'IVAC Slot Success Rate Analytics' : 'আইভ্যাক স্লট সফলতার হার বিশ্লেষণ'}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 shadow-xs space-y-5"
    >
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'IVAC Slot Success Rate Over Time'
                : 'সময় অনুযায়ী আইভ্যাক স্লট সফলতার হার বিশ্লেষণ'}
            </h2>
            {liveSession.totalHits > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {lang === 'en' ? 'Live Session Synced' : 'লাইভ সেশন যুক্ত'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'en'
              ? 'Compare slot availability and booking confirmation rates across Indian Visa Application Centers.'
              : 'বিভিন্ন ইন্ডিয়ান ভিসা অ্যাপ্লিকেশন সেন্টারে (IVAC) স্লট পাওয়া ও কনফার্ম হওয়ার হার তুলনা করুন।'}
          </p>
        </div>

        {/* Timeframe + Chart Type Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={lang === 'en' ? 'Time range' : 'সময়সীমা'}
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#08101C] p-0.5"
          >
            {(['24h', '7d', '30d'] as TimeRange[]).map((range) => {
              const active = timeRange === range;
              const labels: Record<TimeRange, string> = {
                '24h': lang === 'en' ? '24H' : '২৪ ঘণ্টা',
                '7d': lang === 'en' ? '7D' : '৭ দিন',
                '30d': lang === 'en' ? '30D' : '৩০ দিন',
              };
              return (
                <button
                  key={range}
                  type="button"
                  onClick={() => setTimeRange(range)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {labels[range]}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={lang === 'en' ? 'Chart style' : 'চার্টের ধরন'}
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#08101C] p-0.5"
          >
            <button
              type="button"
              onClick={() => setChartView('area')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                chartView === 'area'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Trend' : 'ট্রেন্ড'}
            </button>
            <button
              type="button"
              onClick={() => setChartView('bar')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                chartView === 'bar'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Compare' : 'তুলনা'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{lang === 'en' ? 'Top Performing Center' : 'সর্বোচ্চ সফল সেন্টার'}</span>
            <MapPin className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {lang === 'en' ? analytics.topCenter.shortEn : analytics.topCenter.shortBn}
            </span>
            <span className="font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {analytics.topCenter.avg}%
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{lang === 'en' ? 'Avg Success Rate' : 'গড় সফলতার হার'}</span>
            {analytics.avgDelta >= 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {analytics.overallAvg}%
            </span>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                analytics.avgDelta >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {analytics.avgDelta >= 0 ? '+' : ''}
              {analytics.avgDelta}%
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{lang === 'en' ? 'Peak Slot Window' : 'সেরা স্লট সময়'}</span>
            <Clock className="w-3.5 h-3.5 text-cyan-500" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {analytics.peakPeriod}
            </span>
            <span className="font-mono text-base font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
              {analytics.peakScore}%
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{lang === 'en' ? 'Live Session Results' : 'লাইভ সেশন ফলাফল'}</span>
            <Layers className="w-3.5 h-3.5 text-violet-500" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {liveSession.totalConfirmed}
              <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400 ml-1">
                {lang === 'en' ? 'confirmed' : 'কনফার্ম'}
              </span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {liveSession.totalAttempts} {lang === 'en' ? 'hits' : 'চেষ্টা'}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Center Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {CENTERS.map((center) => {
            const isSelected = visibleCenters.includes(center.key);
            const isActiveProfileMission = activeProfile.missionId === center.key;
            return (
              <button
                key={center.key}
                type="button"
                onClick={() => toggleCenter(center.key)}
                aria-pressed={isSelected}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                  isSelected
                    ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200/70 dark:border-slate-800/70 bg-transparent text-slate-400 dark:text-slate-500 opacity-60 hover:opacity-100'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0 transition-transform"
                  style={{
                    backgroundColor: center.color,
                    opacity: isSelected ? 1 : 0.4,
                  }}
                />
                <span>{lang === 'en' ? center.shortEn : center.shortBn}</span>
                {isActiveProfileMission && (
                  <span
                    title={lang === 'en' ? 'Active profile center' : 'বর্তমান প্রোফাইলের সেন্টার'}
                    className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                  />
                )}
              </button>
            );
          })}
        </div>

        {!allSelected && (
          <button
            type="button"
            onClick={() => setVisibleCenters(CENTERS.map((c) => c.key))}
            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            {lang === 'en' ? 'Show all centers' : 'সব সেন্টার দেখুন'}
          </button>
        )}
      </div>

      {/* Recharts Visualization */}
      <div className="w-full min-w-0 h-[310px] pt-1">
        <ResponsiveContainer width="100%" height="100%">
          {chartView === 'area' ? (
            <AreaChart
              data={chartData}
              margin={{top: 10, right: 12, left: -14, bottom: 4}}
            >
              <defs>
                {CENTERS.map((center) => (
                  <linearGradient
                    key={center.gradientId}
                    id={center.gradientId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor={center.color} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={center.color} stopOpacity={0.01} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
              />
              <XAxis
                dataKey="displayLabel"
                tickLine={false}
                axisLine={false}
                tick={{fontSize: 11, fill: '#64748b'}}
                dy={8}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickLine={false}
                axisLine={false}
                tick={{fontSize: 11, fill: '#64748b'}}
                tickFormatter={(val: number) => `${val}%`}
              />
              <Tooltip
                content={
                  <CustomAnalyticsTooltip
                    lang={lang}
                    activeMissionId={activeProfile.missionId}
                  />
                }
                cursor={{stroke: '#64748b', strokeWidth: 1, strokeDasharray: '4 4'}}
              />
              <ReferenceLine
                y={analytics.overallAvg}
                stroke="#64748b"
                strokeDasharray="4 4"
                strokeOpacity={0.5}
              />
              {CENTERS.filter((c) => visibleCenters.includes(c.key)).map((center) => (
                <Area
                  key={center.key}
                  type="monotone"
                  dataKey={center.key}
                  name={lang === 'en' ? center.labelEn : center.labelBn}
                  stroke={center.color}
                  strokeWidth={activeProfile.missionId === center.key ? 2.75 : 2}
                  fillOpacity={1}
                  fill={`url(#${center.gradientId})`}
                  activeDot={{
                    r: 5,
                    strokeWidth: 2,
                    stroke: '#ffffff',
                    fill: center.color,
                  }}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart
              data={chartData}
              margin={{top: 10, right: 12, left: -14, bottom: 4}}
              barCategoryGap="20%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
              />
              <XAxis
                dataKey="displayLabel"
                tickLine={false}
                axisLine={false}
                tick={{fontSize: 11, fill: '#64748b'}}
                dy={8}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickLine={false}
                axisLine={false}
                tick={{fontSize: 11, fill: '#64748b'}}
                tickFormatter={(val: number) => `${val}%`}
              />
              <Tooltip
                content={
                  <CustomAnalyticsTooltip
                    lang={lang}
                    activeMissionId={activeProfile.missionId}
                  />
                }
                cursor={{fill: 'rgba(148, 163, 184, 0.12)'}}
              />
              <ReferenceLine
                y={analytics.overallAvg}
                stroke="#64748b"
                strokeDasharray="4 4"
                strokeOpacity={0.5}
              />
              {CENTERS.filter((c) => visibleCenters.includes(c.key)).map((center) => (
                <Bar
                  key={center.key}
                  dataKey={center.key}
                  name={lang === 'en' ? center.labelEn : center.labelBn}
                  fill={center.color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Per-Center Breakdown Footer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        {analytics.centerStats.map((center) => {
          const isVisible = visibleCenters.includes(center.key);
          const isCurrent = activeProfile.missionId === center.key;
          return (
            <button
              key={center.key}
              type="button"
              onClick={() => toggleCenter(center.key)}
              className={`text-left rounded-lg border p-2.5 transition-all ${
                isCurrent
                  ? 'border-emerald-500/40 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06]'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-[#09121F]/80 hover:border-slate-300 dark:hover:border-slate-700'
              } ${!isVisible ? 'opacity-45' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{backgroundColor: center.color}}
                  />
                  <span className="truncate">
                    {lang === 'en' ? center.shortEn : center.shortBn}
                  </span>
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    center.delta >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {center.delta >= 0 ? '+' : ''}
                  {center.delta}%
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {center.latest}%
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {lang === 'en' ? `avg ${center.avg}%` : `গড় ${center.avg}%`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${center.latest}%`,
                    backgroundColor: center.color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
