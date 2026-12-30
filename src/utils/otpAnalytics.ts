export type MobileOperator =
  | 'grameenphone'
  | 'robi'
  | 'banglalink'
  | 'airtel'
  | 'teletalk'
  | 'other';

export type OtpDeliveryStatus = 'delivered' | 'timeout' | 'failed';
export type OtpMetricSource = 'android_sms' | 'relay_probe' | 'manual_log';
export type OtpTimeRange = '1h' | '24h' | '7d' | '30d' | 'all';

export interface OtpDeliveryMetric {
  id: string;
  ts: number;
  operator: MobileOperator;
  kind: 'login' | 'payment';
  latencyMs: number;
  status: OtpDeliveryStatus;
  source: OtpMetricSource;
  sender?: string;
  simPhone?: string;
  pairingCode?: string;
  profileLabel?: string;
}

export interface OperatorMeta {
  id: MobileOperator;
  labelEn: string;
  labelBn: string;
  shortLabel: string;
  prefixes: string[];
  color: string;
}

export const MOBILE_OPERATORS: OperatorMeta[] = [
  {
    id: 'grameenphone',
    labelEn: 'Grameenphone',
    labelBn: 'গ্রামীণফোন',
    shortLabel: 'GP',
    prefixes: ['017', '013'],
    color: '#0EA5E9',
  },
  {
    id: 'robi',
    labelEn: 'Robi',
    labelBn: 'রবি',
    shortLabel: 'Robi',
    prefixes: ['018'],
    color: '#F43F5E',
  },
  {
    id: 'banglalink',
    labelEn: 'Banglalink',
    labelBn: 'বাংলালিংক',
    shortLabel: 'BL',
    prefixes: ['019', '014'],
    color: '#F59E0B',
  },
  {
    id: 'airtel',
    labelEn: 'Airtel',
    labelBn: 'এয়ারটেল',
    shortLabel: 'Airtel',
    prefixes: ['016'],
    color: '#8B5CF6',
  },
  {
    id: 'teletalk',
    labelEn: 'Teletalk',
    labelBn: 'টেলিটক',
    shortLabel: 'TT',
    prefixes: ['015'],
    color: '#10B981',
  },
  {
    id: 'other',
    labelEn: 'Other',
    labelBn: 'অন্যান্য',
    shortLabel: 'Other',
    prefixes: [],
    color: '#64748B',
  },
];

export const OPERATOR_META_MAP: Record<MobileOperator, OperatorMeta> = Object.fromEntries(
  MOBILE_OPERATORS.map((m) => [m.id, m])
) as Record<MobileOperator, OperatorMeta>;

export const OTP_ANALYTICS_STORAGE_KEY = 'smp_otp_delivery_metrics_v1';
const MAX_STORED_METRICS = 500;

export function detectMobileOperator(rawPhone?: string, sender?: string): MobileOperator {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  let local11 = '';
  if (digits.length >= 11 && digits.slice(-11).startsWith('01')) {
    local11 = digits.slice(-11);
  } else if (digits.length === 10 && digits.startsWith('1')) {
    local11 = `0${digits}`;
  }
  if (local11) {
    const prefix = local11.slice(0, 3);
    if (prefix === '017' || prefix === '013') return 'grameenphone';
    if (prefix === '018') return 'robi';
    if (prefix === '019' || prefix === '014') return 'banglalink';
    if (prefix === '016') return 'airtel';
    if (prefix === '015') return 'teletalk';
  }

  const s = String(sender || '').toLowerCase();
  if (/grameen|\bgp\b|skitto/.test(s)) return 'grameenphone';
  if (/\brobi\b/.test(s)) return 'robi';
  if (/banglalink|\bbl\b/.test(s)) return 'banglalink';
  if (/airtel/.test(s)) return 'airtel';
  if (/teletalk|\btt\b/.test(s)) return 'teletalk';
  return 'other';
}

export function loadOtpDeliveryMetrics(): OtpDeliveryMetric[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OTP_ANALYTICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is OtpDeliveryMetric => {
        return Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.ts === 'number' &&
            Number.isFinite(item.ts) &&
            typeof item.latencyMs === 'number' &&
            Number.isFinite(item.latencyMs) &&
            item.operator in OPERATOR_META_MAP
        );
      })
      .sort((a, b) => a.ts - b.ts)
      .slice(-MAX_STORED_METRICS);
  } catch {
    return [];
  }
}

export function saveOtpDeliveryMetrics(metrics: OtpDeliveryMetric[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      OTP_ANALYTICS_STORAGE_KEY,
      JSON.stringify(metrics.slice(-MAX_STORED_METRICS))
    );
  } catch {
    // ignore quota errors
  }
}

export function appendOtpDeliveryMetric(
  prev: OtpDeliveryMetric[],
  entry: Omit<OtpDeliveryMetric, 'id'> & {id?: string}
): OtpDeliveryMetric[] {
  const id = entry.id || `otpm-${entry.ts}-${Math.random().toString(36).slice(2, 7)}`;
  const safeLatency = Math.max(0, Math.round(entry.latencyMs));
  const nextEntry: OtpDeliveryMetric = {
    ...entry,
    id,
    latencyMs: safeLatency,
  };
  const deduped = prev.filter((item) => item.id !== id);
  const next = [...deduped, nextEntry].sort((a, b) => a.ts - b.ts).slice(-MAX_STORED_METRICS);
  saveOtpDeliveryMetrics(next);
  return next;
}

export function clearOtpDeliveryMetrics(): OtpDeliveryMetric[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(OTP_ANALYTICS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  return [];
}

export function getRangeStartMs(range: OtpTimeRange, nowMs: number = Date.now()): number {
  switch (range) {
    case '1h':
      return nowMs - 60 * 60_000;
    case '24h':
      return nowMs - 24 * 60 * 60_000;
    case '7d':
      return nowMs - 7 * 24 * 60 * 60_000;
    case '30d':
      return nowMs - 30 * 24 * 60 * 60_000;
    case 'all':
    default:
      return 0;
  }
}

export function filterOtpMetrics(
  metrics: OtpDeliveryMetric[],
  opts: {
    range: OtpTimeRange;
    operator: MobileOperator | 'all';
    kind: 'all' | 'login' | 'payment';
    nowMs?: number;
  }
): OtpDeliveryMetric[] {
  const startMs = getRangeStartMs(opts.range, opts.nowMs);
  return metrics.filter((m) => {
    if (m.ts < startMs) return false;
    if (opts.operator !== 'all' && m.operator !== opts.operator) return false;
    if (opts.kind !== 'all' && m.kind !== opts.kind) return false;
    return true;
  });
}

export interface OtpSummaryStats {
  total: number;
  delivered: number;
  timeout: number;
  failed: number;
  successRate: number;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  fastestOperator: MobileOperator | null;
}

function computePercentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function computeOtpSummary(metrics: OtpDeliveryMetric[]): OtpSummaryStats {
  const total = metrics.length;
  const delivered = metrics.filter((m) => m.status === 'delivered').length;
  const timeout = metrics.filter((m) => m.status === 'timeout').length;
  const failed = metrics.filter((m) => m.status === 'failed').length;
  const successRate = total > 0 ? Math.round((delivered / total) * 1000) / 10 : 0;

  const deliveredLatencies = metrics
    .filter((m) => m.status === 'delivered' && m.latencyMs >= 0)
    .map((m) => m.latencyMs)
    .sort((a, b) => a - b);

  const avgLatencyMs =
    deliveredLatencies.length > 0
      ? Math.round(deliveredLatencies.reduce((acc, v) => acc + v, 0) / deliveredLatencies.length)
      : null;
  const p95LatencyMs = computePercentile(deliveredLatencies, 95);
  const minLatencyMs = deliveredLatencies.length > 0 ? deliveredLatencies[0] : null;
  const maxLatencyMs =
    deliveredLatencies.length > 0 ? deliveredLatencies[deliveredLatencies.length - 1] : null;

  const breakdown = buildOperatorBreakdown(metrics).filter((b) => b.avgLatencyMs !== null);
  breakdown.sort((a, b) => (a.avgLatencyMs ?? Infinity) - (b.avgLatencyMs ?? Infinity));

  return {
    total,
    delivered,
    timeout,
    failed,
    successRate,
    avgLatencyMs,
    p95LatencyMs,
    minLatencyMs,
    maxLatencyMs,
    fastestOperator: breakdown[0]?.operator ?? null,
  };
}

export interface OperatorBreakdownRow {
  operator: MobileOperator;
  labelEn: string;
  labelBn: string;
  shortLabel: string;
  color: string;
  total: number;
  delivered: number;
  timeout: number;
  failed: number;
  successRate: number;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
}

export function buildOperatorBreakdown(metrics: OtpDeliveryMetric[]): OperatorBreakdownRow[] {
  const rows: OperatorBreakdownRow[] = [];
  for (const meta of MOBILE_OPERATORS) {
    const group = metrics.filter((m) => m.operator === meta.id);
    if (group.length === 0) continue;
    const delivered = group.filter((m) => m.status === 'delivered').length;
    const timeout = group.filter((m) => m.status === 'timeout').length;
    const failed = group.filter((m) => m.status === 'failed').length;
    const lats = group
      .filter((m) => m.status === 'delivered')
      .map((m) => m.latencyMs)
      .sort((a, b) => a - b);
    const avgLatencyMs =
      lats.length > 0 ? Math.round(lats.reduce((acc, v) => acc + v, 0) / lats.length) : null;
    rows.push({
      operator: meta.id,
      labelEn: meta.labelEn,
      labelBn: meta.labelBn,
      shortLabel: meta.shortLabel,
      color: meta.color,
      total: group.length,
      delivered,
      timeout,
      failed,
      successRate: Math.round((delivered / group.length) * 1000) / 10,
      avgLatencyMs,
      p95LatencyMs: computePercentile(lats, 95),
    });
  }
  return rows.sort((a, b) => b.total - a.total);
}

export interface TimeSeriesBucket {
  bucketKey: string;
  label: string;
  ts: number;
  total: number;
  delivered: number;
  avgLatencyMs: number | null;
  successRate: number;
  [seriesKey: string]: string | number | null;
}

function getBucketStepMs(range: OtpTimeRange, spanMs: number): number {
  if (range === '1h') return 5 * 60_000;
  if (range === '24h') return 60 * 60_000;
  if (range === '7d') return 12 * 60 * 60_000;
  if (range === '30d') return 24 * 60 * 60_000;
  if (spanMs <= 2 * 60 * 60_000) return 5 * 60_000;
  if (spanMs <= 36 * 60 * 60_000) return 60 * 60_000;
  if (spanMs <= 10 * 24 * 60 * 60_000) return 12 * 60 * 60_000;
  return 24 * 60 * 60_000;
}

function formatBucketLabel(ts: number, stepMs: number): string {
  const d = new Date(ts);
  if (stepMs < 24 * 60 * 60_000) {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return stepMs >= 12 * 60 * 60_000
      ? `${d.getMonth() + 1}/${d.getDate()} ${hh}:00`
      : `${hh}:${mm}`;
  }
  return d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

export function buildTimeSeriesBuckets(
  metrics: OtpDeliveryMetric[],
  range: OtpTimeRange
): TimeSeriesBucket[] {
  if (metrics.length === 0) return [];
  const sorted = [...metrics].sort((a, b) => a.ts - b.ts);
  const spanMs = Math.max(60_000, sorted[sorted.length - 1].ts - sorted[0].ts);
  const stepMs = getBucketStepMs(range, spanMs);
  const map = new Map<number, OtpDeliveryMetric[]>();

  for (const m of sorted) {
    const bucketTs = Math.floor(m.ts / stepMs) * stepMs;
    const list = map.get(bucketTs) || [];
    list.push(m);
    map.set(bucketTs, list);
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([bucketTs, items]) => {
      const delivered = items.filter((m) => m.status === 'delivered');
      const avgLatencyMs =
        delivered.length > 0
          ? Math.round(delivered.reduce((acc, m) => acc + m.latencyMs, 0) / delivered.length)
          : null;
      const successRate = Math.round((delivered.length / items.length) * 1000) / 10;

      const row: TimeSeriesBucket = {
        bucketKey: String(bucketTs),
        label: formatBucketLabel(bucketTs, stepMs),
        ts: bucketTs,
        total: items.length,
        delivered: delivered.length,
        avgLatencyMs,
        successRate,
      };

      for (const meta of MOBILE_OPERATORS) {
        const opItems = items.filter((m) => m.operator === meta.id);
        if (opItems.length === 0) continue;
        const opDel = opItems.filter((m) => m.status === 'delivered');
        row[`lat_${meta.id}`] =
          opDel.length > 0
            ? Math.round(opDel.reduce((acc, m) => acc + m.latencyMs, 0) / opDel.length)
            : null;
        row[`rate_${meta.id}`] = Math.round((opDel.length / opItems.length) * 1000) / 10;
      }

      return row;
    });
}

export function formatLatencyCompact(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)}s`;
}

export function exportOtpMetricsCsv(metrics: OtpDeliveryMetric[]): void {
  if (typeof document === 'undefined' || metrics.length === 0) return;
  const header = [
    'timestamp_iso',
    'operator',
    'kind',
    'status',
    'latency_ms',
    'source',
    'sender',
    'sim_phone',
    'pairing_code',
    'profile_label',
  ];
  const escape = (val: unknown) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    header.join(','),
    ...metrics.map((m) =>
      [
        new Date(m.ts).toISOString(),
        m.operator,
        m.kind,
        m.status,
        m.latencyMs,
        m.source,
        m.sender || '',
        m.simPhone || '',
        m.pairingCode || '',
        m.profileLabel || '',
      ]
        .map(escape)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `slot-master-otp-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
