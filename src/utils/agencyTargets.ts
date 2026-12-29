import type {OperatorLeaderboardRow} from './operatorStats';

export type CommissionMode = 'percent_paid' | 'fixed_per_slot';

export interface AgencyTargetConfig {
  dailyTargetPerOperator: number;
  commissionMode: CommissionMode;
  commissionRate: number; // % (0..100) when percent_paid, BDT when fixed_per_slot
}

export interface OperatorCommissionRow {
  key: string;
  targetPct: number;
  targetMet: boolean;
  remainingToTarget: number;
  commissionBdt: number;
}

export const DEFAULT_AGENCY_TARGET_CONFIG: AgencyTargetConfig = {
  dailyTargetPerOperator: 5,
  commissionMode: 'percent_paid',
  commissionRate: 10,
};

export const AGENCY_TARGETS_STORAGE_KEY = 'smp_agency_targets_v1';

export function sanitizeAgencyTargetConfig(raw: unknown): AgencyTargetConfig {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_AGENCY_TARGET_CONFIG};
  const obj = raw as Partial<AgencyTargetConfig>;
  const target = Math.max(1, Math.min(200, Math.round(Number(obj.dailyTargetPerOperator) || 5)));
  const mode: CommissionMode =
    obj.commissionMode === 'fixed_per_slot' ? 'fixed_per_slot' : 'percent_paid';
  const rawRate = Number(obj.commissionRate);
  const rate =
    mode === 'percent_paid'
      ? Math.max(0, Math.min(100, Number.isFinite(rawRate) ? rawRate : 10))
      : Math.max(0, Math.min(100000, Number.isFinite(rawRate) ? Math.round(rawRate) : 100));
  return {
    dailyTargetPerOperator: target,
    commissionMode: mode,
    commissionRate: rate,
  };
}

export function computeOperatorCommissions(
  rows: OperatorLeaderboardRow[],
  config: AgencyTargetConfig
): {
  byKey: Record<string, OperatorCommissionRow>;
  totalCommissionBdt: number;
  totalDailyTarget: number;
  operatorsMeetingTarget: number;
} {
  const safe = sanitizeAgencyTargetConfig(config);
  const byKey: Record<string, OperatorCommissionRow> = {};
  let totalCommissionBdt = 0;
  let staffCount = 0;
  let operatorsMeetingTarget = 0;

  for (const row of rows) {
    if (row.isUnassigned) {
      byKey[row.key] = {
        key: row.key,
        targetPct: 0,
        targetMet: false,
        remainingToTarget: 0,
        commissionBdt: 0,
      };
      continue;
    }
    staffCount += 1;
    const targetPct = Math.min(
      100,
      Math.round((Math.max(0, row.todayBookings) / safe.dailyTargetPerOperator) * 100)
    );
    const targetMet = row.todayBookings >= safe.dailyTargetPerOperator;
    if (targetMet) operatorsMeetingTarget += 1;
    const remainingToTarget = Math.max(0, safe.dailyTargetPerOperator - row.todayBookings);
    const commissionBdt =
      safe.commissionMode === 'fixed_per_slot'
        ? Math.max(0, row.totalBookings) * safe.commissionRate
        : Math.round((Math.max(0, row.paid) * safe.commissionRate) / 100);

    totalCommissionBdt += commissionBdt;
    byKey[row.key] = {
      key: row.key,
      targetPct,
      targetMet,
      remainingToTarget,
      commissionBdt,
    };
  }

  return {
    byKey,
    totalCommissionBdt,
    totalDailyTarget: staffCount * safe.dailyTargetPerOperator,
    operatorsMeetingTarget,
  };
}

/**
 * Extracts a likely payment transaction/reference ID from a checkout URL query string or fallback.
 */
export function extractPaymentRefFromUrl(url: string, fallbackRef?: string | null): string {
  try {
    const parsed = new URL(url);
    const keys = [
      'paymentID',
      'paymentId',
      'payment_id',
      'trxID',
      'trx_id',
      'tran_id',
      'orderId',
      'order_id',
      'ref',
      'refId',
      'invoice',
      'invoiceId',
      'token',
    ];
    for (const k of keys) {
      const val = parsed.searchParams.get(k)?.trim();
      if (val && val.length >= 4 && val.length <= 64) return val;
    }
  } catch {
    // ignore invalid URL
  }
  return (fallbackRef || '').trim();
}
