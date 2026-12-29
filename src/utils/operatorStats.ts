import type {
  PaymentSlipRecord,
  ProfileSettings,
  RoundRobinState,
} from '../types';

export interface OperatorLeaderboardRow {
  key: string;
  name: string;
  isRegistered: boolean;
  isUnassigned: boolean;
  totalBookings: number;
  allTimeBookings: number;
  todayBookings: number;
  assignedProfiles: number;
  todayActiveOrFailed: number;
  todayDenominator: number;
  dailySuccessRate: number | null;
  runningCount: number;
  errorCount: number;
  fee: number;
  paid: number;
  due: number;
  sharePct: number;
}

export const getLocalDayKey = (input?: string | number | Date | null): string => {
  if (!input) return '';
  const ts =
    typeof input === 'number'
      ? input
      : input instanceof Date
      ? input.getTime()
      : Date.parse(input);
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const getRecordMonthKey = (rec: PaymentSlipRecord): string => {
  const ts = Date.parse(rec.confirmedAt || '');
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

export interface ComputeOperatorLeaderboardParams {
  operators: string[];
  records: PaymentSlipRecord[];
  profiles?: ProfileSettings[];
  profileStates?: Record<string, RoundRobinState>;
  selectedMonth?: string; // 'all' | 'YYYY-MM'
  unassignedLabel: string;
  now?: Date;
}

export function computeOperatorLeaderboard({
  operators,
  records,
  profiles = [],
  profileStates = {},
  selectedMonth = 'all',
  unassignedLabel,
  now = new Date(),
}: ComputeOperatorLeaderboardParams): {
  rows: OperatorLeaderboardRow[];
  todayKey: string;
  totalPeriodBookings: number;
  totalTodayBookings: number;
  overallDailySuccessRate: number | null;
  totalTodayDenominator: number;
} {
  const todayKey = getLocalDayKey(now);
  const UNASSIGNED_KEY = '__unassigned__';

  const canonicalByLower = new Map<string, {key: string; name: string; isRegistered: boolean}>();
  const bucketMap = new Map<string, OperatorLeaderboardRow>();

  const ensureBucket = (rawName: string | undefined | null, forceRegistered = false) => {
    const trimmed = String(rawName || '').trim();
    if (!trimmed) {
      let row = bucketMap.get(UNASSIGNED_KEY);
      if (!row) {
        row = {
          key: UNASSIGNED_KEY,
          name: unassignedLabel,
          isRegistered: false,
          isUnassigned: true,
          totalBookings: 0,
          allTimeBookings: 0,
          todayBookings: 0,
          assignedProfiles: 0,
          todayActiveOrFailed: 0,
          todayDenominator: 0,
          dailySuccessRate: null,
          runningCount: 0,
          errorCount: 0,
          fee: 0,
          paid: 0,
          due: 0,
          sharePct: 0,
        };
        bucketMap.set(UNASSIGNED_KEY, row);
      }
      return row;
    }

    const lower = trimmed.toLowerCase();
    let meta = canonicalByLower.get(lower);
    if (!meta) {
      meta = {key: lower, name: trimmed, isRegistered: forceRegistered};
      canonicalByLower.set(lower, meta);
    } else if (forceRegistered) {
      meta.isRegistered = true;
    }

    let row = bucketMap.get(meta.key);
    if (!row) {
      row = {
        key: meta.key,
        name: meta.name,
        isRegistered: meta.isRegistered,
        isUnassigned: false,
        totalBookings: 0,
        allTimeBookings: 0,
        todayBookings: 0,
        assignedProfiles: 0,
        todayActiveOrFailed: 0,
        todayDenominator: 0,
        dailySuccessRate: null,
        runningCount: 0,
        errorCount: 0,
        fee: 0,
        paid: 0,
        due: 0,
        sharePct: 0,
      };
      bucketMap.set(meta.key, row);
    } else if (forceRegistered) {
      row.isRegistered = true;
    }
    return row;
  };

  // Seed all registered operators so every staff member appears even with 0 bookings
  for (const op of operators) {
    if (op && op.trim()) {
      ensureBucket(op, true);
    }
  }

  // Track confirmed booking keys today to avoid double-counting a profile in both confirmed & active
  let totalPeriodBookings = 0;
  let totalTodayBookings = 0;
  const confirmedPhonesOrBgdrToday = new Set<string>();

  for (const r of records) {
    const row = ensureBucket(r.operatorName, false);
    const inPeriod =
      selectedMonth === 'all' || getRecordMonthKey(r) === selectedMonth;
    const isToday = getLocalDayKey(r.confirmedAt) === todayKey;

    row.allTimeBookings += 1;

    if (isToday) {
      row.todayBookings += 1;
      totalTodayBookings += 1;
      const phoneKey = String(r.mobileNo || '').replace(/\D/g, '').slice(-10);
      const bgdrKey = String(r.bgdrNo || '').trim().toUpperCase();
      if (phoneKey) confirmedPhonesOrBgdrToday.add(`p:${phoneKey}`);
      if (bgdrKey) confirmedPhonesOrBgdrToday.add(`b:${bgdrKey}`);
    }

    if (inPeriod) {
      const fee = Math.max(0, Number(r.serviceFeeBdt || 0));
      const paid = Math.max(0, Number(r.paidAmountBdt || 0));
      row.totalBookings += 1;
      row.fee += fee;
      row.paid += paid;
      row.due += Math.max(0, fee - paid);
      totalPeriodBookings += 1;
    }
  }

  // Incorporate live assigned non-demo profiles & attempt states for real daily success rates
  for (const p of profiles) {
    if (!p || p.isDemo) continue;
    const hasExplicitOperator = Boolean(p.assignedOperator && p.assignedOperator.trim());
    const row = hasExplicitOperator
      ? ensureBucket(p.assignedOperator, false)
      : null;

    const st = profileStates[p.id];
    const isConfirmedToday =
      Boolean(p.lastConfirmed?.confirmedAt && getLocalDayKey(p.lastConfirmed.confirmedAt) === todayKey) ||
      Boolean(
        p.phone &&
          confirmedPhonesOrBgdrToday.has(`p:${p.phone.replace(/\D/g, '').slice(-10)}`)
      ) ||
      Boolean(
        p.extractedApplicant?.bgdrNo &&
          confirmedPhonesOrBgdrToday.has(`b:${p.extractedApplicant.bgdrNo.trim().toUpperCase()}`)
      );

    if (!row) {
      // Only create/update Unassigned bucket for unassigned profiles that have activity or bookings
      if (st && (st.status === 'running' || st.status === 'paused' || Boolean(st.lastError) || st.attempts > 0)) {
        const uRow = ensureBucket('', false);
        uRow.assignedProfiles += 1;
        if (st.status === 'running') uRow.runningCount += 1;
        if (st.lastError) uRow.errorCount += 1;
        if (!isConfirmedToday) {
          uRow.todayActiveOrFailed += 1;
        }
      }
      continue;
    }

    row.assignedProfiles += 1;
    if (st) {
      if (st.status === 'running') row.runningCount += 1;
      if (st.lastError) row.errorCount += 1;
      const hasLiveWorkToday =
        st.status === 'running' ||
        st.status === 'paused' ||
        Boolean(st.lastError) ||
        st.attempts > 0;
      if (hasLiveWorkToday && !isConfirmedToday) {
        row.todayActiveOrFailed += 1;
      }
    }
  }

  let totalTodayDenominator = 0;
  const rows = Array.from(bucketMap.values())
    .filter((row) => {
      if (row.isUnassigned) {
        return (
          row.totalBookings > 0 ||
          row.todayBookings > 0 ||
          row.allTimeBookings > 0 ||
          row.todayActiveOrFailed > 0
        );
      }
      return true;
    })
    .map((row) => {
      const denom = row.todayBookings + row.todayActiveOrFailed;
      totalTodayDenominator += denom;
      return {
        ...row,
        todayDenominator: denom,
        dailySuccessRate:
          denom > 0 ? Math.round((row.todayBookings / denom) * 100) : null,
        sharePct:
          totalPeriodBookings > 0
            ? Math.round((row.totalBookings / totalPeriodBookings) * 100)
            : 0,
      };
    });

  rows.sort((a, b) => {
    if (b.todayBookings !== a.todayBookings) return b.todayBookings - a.todayBookings;
    if (b.totalBookings !== a.totalBookings) return b.totalBookings - a.totalBookings;
    const rateA = a.dailySuccessRate ?? -1;
    const rateB = b.dailySuccessRate ?? -1;
    if (rateB !== rateA) return rateB - rateA;
    if (b.paid !== a.paid) return b.paid - a.paid;
    if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  const overallDailySuccessRate =
    totalTodayDenominator > 0
      ? Math.round((totalTodayBookings / totalTodayDenominator) * 100)
      : null;

  return {
    rows,
    todayKey,
    totalPeriodBookings,
    totalTodayBookings,
    overallDailySuccessRate,
    totalTodayDenominator,
  };
}
