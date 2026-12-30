import {useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  RefreshCw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {Language, ThemeMode} from '../types';
import {
  buildOperatorBreakdown,
  buildTimeSeriesBuckets,
  computeOtpSummary,
  exportOtpMetricsCsv,
  filterOtpMetrics,
  formatLatencyCompact,
  MOBILE_OPERATORS,
  OPERATOR_META_MAP,
  type MobileOperator,
  type OtpDeliveryMetric,
  type OtpTimeRange,
} from '../utils/otpAnalytics';

interface OtpAnalyticsTabProps {
  lang: Language;
  theme: ThemeMode;
  metrics: OtpDeliveryMetric[];
  onClearMetrics: () => void;
  onRunRelayPingTest: (operator: MobileOperator) => Promise<{ok: boolean; latencyMs: number; error?: string}>;
  onOpenAndroidBridge: () => void;
}

const TIME_RANGES: Array<{id: OtpTimeRange; labelEn: string; labelBn: string}> = [
  {id: '1h', labelEn: '1H', labelBn: '১ ঘ.'},
  {id: '24h', labelEn: '24H', labelBn: '২৪ ঘ.'},
  {id: '7d', labelEn: '7D', labelBn: '৭ দিন'},
  {id: '30d', labelEn: '30D', labelBn: '৩০ দিন'},
  {id: 'all', labelEn: 'All', labelBn: 'সব'},
];

export function OtpAnalyticsTab({
  lang,
  theme,
  metrics,
  onClearMetrics,
  onRunRelayPingTest,
  onOpenAndroidBridge,
}: OtpAnalyticsTabProps) {
  const [range, setRange] = useState<OtpTimeRange>('24h');
  const [operatorFilter, setOperatorFilter] = useState<MobileOperator | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'login' | 'payment'>('all');
  const [pingOperator, setPingOperator] = useState<MobileOperator>('grameenphone');
  const [pingBusy, setPingBusy] = useState(false);
  const [pingFeedback, setPingFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.09)';
  const axisTickColor = isDark ? '#94A3B8' : '#475569';
  const tooltipBg = isDark ? '#0B1524' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';
  const tooltipText = isDark ? '#F1F5F9' : '#0F172A';

  const filtered = useMemo(
    () => filterOtpMetrics(metrics, {range, operator: operatorFilter, kind: kindFilter}),
    [metrics, range, operatorFilter, kindFilter]
  );

  const summary = useMemo(() => computeOtpSummary(filtered), [filtered]);
  const buckets = useMemo(() => buildTimeSeriesBuckets(filtered, range), [filtered, range]);
  const operatorRows = useMemo(() => buildOperatorBreakdown(filtered), [filtered]);
  const activeOperators = useMemo(
    () =>
      operatorFilter === 'all'
        ? operatorRows.map((r) => OPERATOR_META_MAP[r.operator])
        : [OPERATOR_META_MAP[operatorFilter]],
    [operatorFilter, operatorRows]
  );

  const operatorAlerts = useMemo(
    () =>
      operatorRows
        .map((row) => {
          const nonDelivered = row.timeout + row.failed;
          const failRate = row.total > 0 ? nonDelivered / row.total : 0;
          const slowLatency = row.avgLatencyMs !== null && row.avgLatencyMs > 10_000;
          const timeoutSpike = (row.total >= 2 && failRate >= 0.2) || row.timeout >= 2;
          if (!slowLatency && !timeoutSpike) return null;
          return {
            operator: row.operator,
            labelEn: row.labelEn,
            labelBn: row.labelBn,
            avgLatencyMs: row.avgLatencyMs,
            timeout: row.timeout,
            failed: row.failed,
            failPct: Math.round(failRate * 100),
            slowLatency,
            timeoutSpike,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [operatorRows]
  );

  const operatorExtremes = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayRows = buildOperatorBreakdown(
      metrics.filter((m) => m.ts >= startOfToday.getTime())
    );
    const isTodayScope = todayRows.length > 0;
    const sourceRows = (isTodayScope ? todayRows : operatorRows).filter(
      (r) => r.delivered > 0 && r.avgLatencyMs !== null
    );
    if (sourceRows.length === 0) return null;
    const bySpeed = [...sourceRows].sort(
      (a, b) => (a.avgLatencyMs ?? Infinity) - (b.avgLatencyMs ?? Infinity) || b.successRate - a.successRate
    );
    const fastest = bySpeed[0];
    const slowest = bySpeed[bySpeed.length - 1];
    return {
      isTodayScope,
      fastest,
      slowest: slowest.operator !== fastest.operator ? slowest : null,
    };
  }, [metrics, operatorRows]);

  const recentRows = useMemo(
    () => [...filtered].sort((a, b) => b.ts - a.ts).slice(0, 40),
    [filtered]
  );

  const handleRelayPing = async () => {
    setPingBusy(true);
    setPingFeedback(null);
    try {
      const res = await onRunRelayPingTest(pingOperator);
      const opMeta = OPERATOR_META_MAP[pingOperator];
      const opLabel = lang === 'en' ? opMeta.labelEn : opMeta.labelBn;
      if (res.ok) {
        setPingFeedback({
          ok: true,
          text:
            lang === 'en'
              ? `Relay health ping recorded (${opLabel}): ${formatLatencyCompact(res.latencyMs)}`
              : `রিলে পিং রেকর্ড হয়েছে (${opLabel}): ${formatLatencyCompact(res.latencyMs)}`,
        });
      } else {
        setPingFeedback({
          ok: false,
          text:
            lang === 'en'
              ? `Relay ping failed (${res.error || 'Unreachable'})`
              : `রিলে পিং ব্যর্থ (${res.error || 'সংযোগ পাওয়া যায়নি'})`,
        });
      }
    } finally {
      setPingBusy(false);
    }
  };

  const handleCopyReport = async () => {
    const lines: string[] = [
      lang === 'en'
        ? `OTP Health Report (${range.toUpperCase()})`
        : `OTP হেলথ রিপোর্ট (${range.toUpperCase()})`,
      lang === 'en'
        ? `Total: ${summary.total} | Success: ${summary.successRate.toFixed(1)}% | Avg: ${formatLatencyCompact(summary.avgLatencyMs)} | P95: ${formatLatencyCompact(summary.p95LatencyMs)}`
        : `মোট: ${summary.total} | সফলতা: ${summary.successRate.toFixed(1)}% | গড়: ${formatLatencyCompact(summary.avgLatencyMs)} | P95: ${formatLatencyCompact(summary.p95LatencyMs)}`,
      '',
      ...operatorRows.map((r) => {
        const name = lang === 'en' ? r.labelEn : r.labelBn;
        return `- ${name}: ${formatLatencyCompact(r.avgLatencyMs)} avg · ${r.successRate.toFixed(0)}% ok · ${r.timeout} timeout`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {lang === 'en' ? 'Android OTP Delivery Analytics' : 'Android OTP ডেলিভারি অ্যানালিটিক্স'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? 'Real-time OTP delivery latency and success rates across Bangladesh mobile operators.'
              : 'বাংলাদেশের বিভিন্ন মোবাইল অপারেটরে OTP পৌঁছানোর সময় ও সফলতার হার বিশ্লেষণ।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pingOperator}
            onChange={(e) => setPingOperator(e.target.value as MobileOperator)}
            aria-label={lang === 'en' ? 'Operator for relay test' : 'টেস্ট অপারেটর নির্বাচন'}
            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            {MOBILE_OPERATORS.map((op) => (
              <option key={op.id} value={op.id}>
                {lang === 'en' ? op.labelEn : op.labelBn}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleRelayPing()}
            disabled={pingBusy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${pingBusy ? 'animate-spin' : ''}`} />
            <span>
              {lang === 'en' ? 'Test Relay Latency' : 'রিলে লেটেন্সি টেস্ট'}
            </span>
          </button>

          {filtered.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedReport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedReport
                    ? lang === 'en'
                      ? 'Copied'
                      : 'কপি হয়েছে'
                    : lang === 'en'
                    ? 'Copy Report'
                    : 'রিপোর্ট কপি'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => exportOtpMetricsCsv(filtered)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Export CSV' : 'CSV ডাউনলোড'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {pingFeedback && (
        <div
          role="status"
          className={`text-xs font-medium ${
            pingFeedback.ok
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`}
        >
          {pingFeedback.text}
        </div>
      )}

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Time Range Segmented Control */}
        <div
          className="inline-flex items-center gap-0.5 rounded-lg bg-slate-200/70 dark:bg-[#0B1524] p-1"
          role="group"
          aria-label={lang === 'en' ? 'Time range' : 'সময়সীমা'}
        >
          {TIME_RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                range === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'en' ? item.labelEn : item.labelBn}
            </button>
          ))}
        </div>

        {/* Operator & OTP Type Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-200/70 dark:bg-[#0B1524] p-1"
            role="group"
            aria-label={lang === 'en' ? 'Mobile operator filter' : 'মোবাইল অপারেটর ফিল্টার'}
          >
            <button
              type="button"
              onClick={() => setOperatorFilter('all')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                operatorFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'en' ? 'All Operators' : 'সব অপারেটর'}
            </button>
            {MOBILE_OPERATORS.filter((o) => o.id !== 'other' || operatorRows.some((r) => r.operator === 'other')).map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => setOperatorFilter(op.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  operatorFilter === op.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {op.shortLabel}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-200/70 dark:bg-[#0B1524] p-1"
            role="group"
            aria-label={lang === 'en' ? 'OTP type filter' : 'OTP ধরন'}
          >
            {(
              [
                {id: 'all', en: 'All', bn: 'সব'},
                {id: 'login', en: 'Login', bn: 'লগইন'},
                {id: 'payment', en: 'Payment', bn: 'পেমেন্ট'},
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKindFilter(k.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  kindFilter === k.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'en' ? k.en : k.bn}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unboxed Hairline KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="py-4 px-3 sm:px-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Average Latency' : 'গড় ডেলিভারি সময়'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {formatLatencyCompact(summary.avgLatencyMs)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.minLatencyMs !== null && summary.maxLatencyMs !== null
              ? `${formatLatencyCompact(summary.minLatencyMs)} – ${formatLatencyCompact(summary.maxLatencyMs)}`
              : lang === 'en'
              ? 'No delivered samples yet'
              : 'এখনো ডেটা আসেনি'}
          </div>
        </div>

        <div className="py-4 px-3 sm:px-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'P95 Latency' : 'P95 লেটেন্সি'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {formatLatencyCompact(summary.p95LatencyMs)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {summary.fastestOperator
              ? `${lang === 'en' ? 'Fastest:' : 'দ্রুততম:'} ${
                  lang === 'en'
                    ? OPERATOR_META_MAP[summary.fastestOperator].labelEn
                    : OPERATOR_META_MAP[summary.fastestOperator].labelBn
                }`
              : lang === 'en'
              ? 'Target under 10s'
              : 'টার্গেট ১০ সেকেন্ডের নিচে'}
          </div>
        </div>

        <div className="py-4 px-3 sm:px-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Success Rate' : 'সফলতার হার'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.total > 0 ? `${summary.successRate.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {lang === 'en'
              ? `${summary.delivered} delivered · ${summary.timeout} timeout · ${summary.failed} failed`
              : `${summary.delivered} সফল · ${summary.timeout} টাইমআউট · ${summary.failed} ব্যর্থ`}
          </div>
        </div>

        <div className="py-4 px-3 sm:px-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Total Events' : 'মোট রেকর্ড'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {summary.total}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {lang === 'en'
              ? `${operatorRows.length} operator${operatorRows.length === 1 ? '' : 's'} tracked`
              : `${operatorRows.length}টি অপারেটর`}
          </div>
        </div>
      </div>

      {/* Slow Latency / Timeout Spike Auto-Alert Banner */}
      {operatorAlerts.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-500/8 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {lang === 'en'
                  ? 'Operator Latency / Timeout Alert'
                  : 'অপারেটর লেটেন্সি / টাইমআউট সতর্কতা'}
              </div>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                {operatorAlerts
                  .map((al) => {
                    const name = lang === 'en' ? al.labelEn : al.labelBn;
                    const parts: string[] = [];
                    if (al.slowLatency) {
                      parts.push(
                        lang === 'en'
                          ? `${formatLatencyCompact(al.avgLatencyMs)} avg`
                          : `গড় ${formatLatencyCompact(al.avgLatencyMs)}`
                      );
                    }
                    if (al.timeoutSpike) {
                      parts.push(
                        lang === 'en'
                          ? `${al.failPct}% timeout/failed`
                          : `${al.failPct}% টাইমআউট/ব্যর্থ`
                      );
                    }
                    return `${name}: ${parts.join(', ')}`;
                  })
                  .join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {operatorAlerts.map((al) => (
              <button
                key={al.operator}
                type="button"
                onClick={() => setOperatorFilter(al.operator)}
                className="h-7 rounded-md border border-amber-500/50 bg-white/80 dark:bg-amber-900/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 px-2.5 text-[11px] font-semibold text-amber-900 dark:text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'en'
                  ? `Inspect ${OPERATOR_META_MAP[al.operator].shortLabel}`
                  : `${OPERATOR_META_MAP[al.operator].shortLabel} দেখুন`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Best & Slowest Mobile Operator Daily Summary */}
      {operatorExtremes && (
        <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0D1624] divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {operatorExtremes.isTodayScope
                  ? lang === 'en'
                    ? "Today's Fastest Operator"
                    : 'আজকের দ্রুততম অপারেটর'
                  : lang === 'en'
                  ? 'Fastest Operator (Selected Range)'
                  : 'দ্রুততম অপারেটর (নির্বাচিত সময়)'}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {lang === 'en'
                  ? operatorExtremes.fastest.labelEn
                  : operatorExtremes.fastest.labelBn}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {formatLatencyCompact(operatorExtremes.fastest.avgLatencyMs)} ·{' '}
                {operatorExtremes.fastest.successRate.toFixed(0)}%{' '}
                {lang === 'en' ? 'success' : 'সফল'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOperatorFilter(operatorExtremes.fastest.operator)}
              className="h-7 rounded-md border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
            >
              {lang === 'en' ? 'Filter' : 'ফিল্টার'}
            </button>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            {operatorExtremes.slowest ? (
              <>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    {operatorExtremes.isTodayScope
                      ? lang === 'en'
                        ? "Today's Slowest Operator"
                        : 'আজকের ধীরতম অপারেটর'
                      : lang === 'en'
                      ? 'Slowest Operator (Selected Range)'
                      : 'ধীরতম অপারেটর (নির্বাচিত সময়)'}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {lang === 'en'
                      ? operatorExtremes.slowest.labelEn
                      : operatorExtremes.slowest.labelBn}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatLatencyCompact(operatorExtremes.slowest.avgLatencyMs)} ·{' '}
                    {operatorExtremes.slowest.timeout}{' '}
                    {lang === 'en' ? 'timeout' : 'টাইমআউট'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOperatorFilter(operatorExtremes.slowest!.operator)}
                  className="h-7 rounded-md border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  {lang === 'en' ? 'Inspect' : 'দেখুন'}
                </button>
              </>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'Add samples from another mobile operator to compare fastest vs slowest.'
                  : 'দ্রুততম ও ধীরতম তুলনা করতে অন্য একটি মোবাইল অপারেটরের ডেটা প্রয়োজন।'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty State when no real events match */}
      {filtered.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-8 sm:p-12 text-center space-y-4">
          <BarChart3 className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {metrics.length === 0
                ? lang === 'en'
                  ? 'No OTP delivery metrics recorded yet'
                  : 'এখনো কোনো OTP ডেলিভারি ডেটা রেকর্ড হয়নি'
                : lang === 'en'
                ? 'No records match the selected filters'
                : 'নির্বাচিত ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {metrics.length === 0
                ? lang === 'en'
                  ? 'Charts populate automatically whenever login or payment OTPs arrive from your paired Android device, or when you run a live relay latency test above.'
                  : 'আপনার পেয়ার করা Android ফোন থেকে লগইন বা পেমেন্ট OTP আসলে অথবা উপরের রিলে লেটেন্সি টেস্ট চালালে এই চার্টগুলো স্বয়ংক্রিয়ভাবে আপডেট হবে।'
                : lang === 'en'
                ? 'Try widening the time range or selecting All Operators.'
                : 'সময়সীমা বাড়িয়ে অথবা সব অপারেটর নির্বাচন করে দেখুন।'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleRelayPing()}
              disabled={pingBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Activity className="h-4 w-4" />
              <span>{lang === 'en' ? 'Run Relay Ping Test' : 'রিলে পিং টেস্ট চালান'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAndroidBridge}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              <span>{lang === 'en' ? 'Open Android OTP Setup' : 'Android OTP সেটআপ'}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Primary Chart: OTP Delivery Latency Over Time */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Delivery Latency Over Time'
                    : 'সময়ের সাথে OTP ডেলিভারি লেটেন্সি'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Average milliseconds from OTP request or relay send to receipt by operator'
                    : 'অপারেটর অনুযায়ী গড় ডেলিভারি সময় (মিলিসেকেন্ড)'}
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {lang === 'en' ? `${buckets.length} intervals` : `${buckets.length}টি ধাপ`}
              </span>
            </div>

            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={buckets} margin={{top: 10, right: 12, left: 0, bottom: 0}}>
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{fill: axisTickColor, fontSize: 11}}
                    tickLine={false}
                    axisLine={{stroke: gridStroke}}
                  />
                  <YAxis
                    tick={{fill: axisTickColor, fontSize: 11}}
                    tickLine={false}
                    axisLine={false}
                    width={58}
                    tickFormatter={(v) => formatLatencyCompact(Number(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: tooltipText,
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      formatLatencyCompact(Number(value)),
                      String(name),
                    ]}
                  />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <ReferenceLine
                    y={10000}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                    label={{
                      value: '10s',
                      position: 'insideTopRight',
                      fill: '#F59E0B',
                      fontSize: 10,
                    }}
                  />
                  {operatorFilter === 'all' && activeOperators.length > 1 ? (
                    activeOperators.map((meta) => (
                      <Area
                        key={meta.id}
                        type="monotone"
                        dataKey={`lat_${meta.id}`}
                        name={lang === 'en' ? meta.labelEn : meta.labelBn}
                        stroke={meta.color}
                        fill={meta.color}
                        fillOpacity={0.12}
                        strokeWidth={2}
                        connectNulls
                        dot={{r: 3}}
                      />
                    ))
                  ) : (
                    <Area
                      type="monotone"
                      dataKey="avgLatencyMs"
                      name={
                        operatorFilter === 'all'
                          ? lang === 'en'
                            ? 'Average Latency'
                            : 'গড় লেটেন্সি'
                          : lang === 'en'
                          ? OPERATOR_META_MAP[operatorFilter].labelEn
                          : OPERATOR_META_MAP[operatorFilter].labelBn
                      }
                      stroke={
                        operatorFilter === 'all'
                          ? '#10B981'
                          : OPERATOR_META_MAP[operatorFilter].color
                      }
                      fill={
                        operatorFilter === 'all'
                          ? '#10B981'
                          : OPERATOR_META_MAP[operatorFilter].color
                      }
                      fillOpacity={0.16}
                      strokeWidth={2.2}
                      connectNulls
                      dot={{r: 3}}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Secondary Charts Grid: Success Rate Trend + Operator Comparison */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Success Rate Over Time */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en' ? 'Success Rate Over Time' : 'সময়ের সাথে সফলতার হার'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Percentage of OTP requests delivered before timeout'
                    : 'টাইমআউটের আগেই সফলভাবে পৌঁছানো OTP-এর শতকরা হার'}
                </p>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={buckets} margin={{top: 10, right: 12, left: 0, bottom: 0}}>
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{fill: axisTickColor, fontSize: 11}}
                      tickLine={false}
                      axisLine={{stroke: gridStroke}}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{fill: axisTickColor, fontSize: 11}}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value: unknown, name: unknown) => [
                        `${Number(value).toFixed(1)}%`,
                        String(name),
                      ]}
                    />
                    <Legend wrapperStyle={{fontSize: '12px'}} />
                    {operatorFilter === 'all' && activeOperators.length > 1 ? (
                      activeOperators.map((meta) => (
                        <Line
                          key={meta.id}
                          type="monotone"
                          dataKey={`rate_${meta.id}`}
                          name={lang === 'en' ? meta.labelEn : meta.labelBn}
                          stroke={meta.color}
                          strokeWidth={2}
                          connectNulls
                          dot={{r: 3}}
                        />
                      ))
                    ) : (
                      <Line
                        type="monotone"
                        dataKey="successRate"
                        name={lang === 'en' ? 'Success Rate' : 'সফলতার হার'}
                        stroke="#10B981"
                        strokeWidth={2.2}
                        connectNulls
                        dot={{r: 3}}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Operator Comparison Bar Chart */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Mobile Operator Comparison'
                    : 'মোবাইল অপারেটর তুলনা'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Average delivery latency (ms) by detected carrier prefix'
                    : 'সিম প্রিফিক্স অনুযায়ী গড় ডেলিভারি সময়'}
                </p>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={operatorRows.map((r) => ({
                      ...r,
                      name: lang === 'en' ? r.labelEn : r.labelBn,
                      avgLatency: r.avgLatencyMs ?? 0,
                    }))}
                    margin={{top: 10, right: 12, left: 0, bottom: 0}}
                  >
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{fill: axisTickColor, fontSize: 11}}
                      tickLine={false}
                      axisLine={{stroke: gridStroke}}
                    />
                    <YAxis
                      tick={{fill: axisTickColor, fontSize: 11}}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      tickFormatter={(v) => formatLatencyCompact(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value: unknown) => [
                        formatLatencyCompact(Number(value)),
                        lang === 'en' ? 'Avg Latency' : 'গড় লেটেন্সি',
                      ]}
                    />
                    <Bar dataKey="avgLatency" radius={[6, 6, 0, 0]} maxBarSize={52}>
                      {operatorRows.map((entry) => (
                        <Cell key={entry.operator} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Operator Summary Table */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Operator Breakdown' : 'অপারেটরভিত্তিক সারসংক্ষেপ'}
              </h3>
              <div className="flex items-center gap-2">
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Clear History' : 'ডেটা মুছুন'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClearMetrics();
                        setConfirmClear(false);
                      }}
                      className="h-8 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      {lang === 'en' ? 'Confirm Clear' : 'নিশ্চিত মুছুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {lang === 'en' ? 'Cancel' : 'বাতিল'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 sm:px-6 font-semibold">
                      {lang === 'en' ? 'Operator' : 'অপারেটর'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      {lang === 'en' ? 'Events' : 'মোট'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      {lang === 'en' ? 'Delivered' : 'সফল'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      {lang === 'en' ? 'Success Rate' : 'সফলতার হার'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      {lang === 'en' ? 'Avg Latency' : 'গড় সময়'}
                    </th>
                    <th className="py-2.5 px-4 sm:px-6 font-semibold text-right">
                      {lang === 'en' ? 'P95' : 'P95'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {operatorRows.map((row) => (
                    <tr key={row.operator} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="py-2.5 px-4 sm:px-6 font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'en' ? row.labelEn : row.labelBn}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.total}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.delivered}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.successRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatLatencyCompact(row.avgLatencyMs)}
                      </td>
                      <td className="py-2.5 px-4 sm:px-6 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatLatencyCompact(row.p95LatencyMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Recent Delivery Events */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Recent Delivery Log' : 'সাম্প্রতিক ডেলিভারি লগ'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 sm:px-6 font-semibold">
                      {lang === 'en' ? 'Time' : 'সময়'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      {lang === 'en' ? 'Operator' : 'অপারেটর'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      {lang === 'en' ? 'Type' : 'ধরন'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      {lang === 'en' ? 'Source' : 'সোর্স'}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      {lang === 'en' ? 'Latency' : 'সময়'}
                    </th>
                    <th className="py-2.5 px-4 sm:px-6 font-semibold text-right">
                      {lang === 'en' ? 'Outcome' : 'অবস্থা'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {recentRows.map((entry) => {
                    const meta = OPERATOR_META_MAP[entry.operator];
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="py-2 px-4 sm:px-6 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {new Date(entry.ts).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {lang === 'en' ? meta.labelEn : meta.labelBn}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                          {entry.kind === 'payment'
                            ? lang === 'en'
                              ? 'Payment'
                              : 'পেমেন্ট'
                            : lang === 'en'
                            ? 'Login'
                            : 'লগইন'}
                        </td>
                        <td className="py-2 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {entry.source === 'relay_probe'
                            ? lang === 'en'
                              ? 'Relay Test'
                              : 'রিলে টেস্ট'
                            : entry.source === 'manual_log'
                            ? lang === 'en'
                              ? 'Manual'
                              : 'ম্যানুয়াল'
                            : lang === 'en'
                            ? 'Android SMS'
                            : 'Android SMS'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatLatencyCompact(entry.latencyMs)}
                        </td>
                        <td
                          className={`py-2 px-4 sm:px-6 text-right font-semibold ${
                            entry.status === 'delivered'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : entry.status === 'timeout'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {entry.status === 'delivered'
                            ? lang === 'en'
                              ? 'Delivered'
                              : 'সফল'
                            : entry.status === 'timeout'
                            ? lang === 'en'
                              ? 'Timeout'
                              : 'টাইমআউট'
                            : lang === 'en'
                            ? 'Failed'
                            : 'ব্যর্থ'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
