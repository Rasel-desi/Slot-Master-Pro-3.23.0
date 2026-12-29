import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Download,
  Plus,
  Target,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  Language,
  PaymentSlipRecord,
  ProfileSettings,
  RoundRobinState,
} from '../types';
import {
  computeOperatorLeaderboard,
  getRecordMonthKey,
} from '../utils/operatorStats';
import {
  AGENCY_TARGETS_STORAGE_KEY,
  computeOperatorCommissions,
  DEFAULT_AGENCY_TARGET_CONFIG,
  sanitizeAgencyTargetConfig,
  type AgencyTargetConfig,
} from '../utils/agencyTargets';

interface AgencyFinanceDashboardProps {
  lang: Language;
  records: PaymentSlipRecord[];
  operators: string[];
  activeOperator: string;
  onSelectActiveOperator: (name: string) => void;
  onAddOperator: (name: string) => void;
  onRemoveOperator: (name: string) => void;
  profiles?: ProfileSettings[];
  profileStates?: Record<string, RoundRobinState>;
}

type LeaderboardSortKey = 'today' | 'bookings' | 'rate' | 'fee' | 'paid';

const getLastSixMonthKeys = (): string[] => {
  const now = new Date();
  const keys: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
};

const formatMonthLabel = (key: string, lang: Language): string => {
  const [yStr, mStr] = key.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return key;
  const d = new Date(y, m - 1, 1);
  try {
    return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'short',
      year: '2-digit',
    });
  } catch {
    return key;
  }
};

const formatBdt = (amount: number): string => {
  const rounded = Math.round(Number(amount || 0));
  return `৳${rounded.toLocaleString('en-US')}`;
};

export const AgencyFinanceDashboard: React.FC<AgencyFinanceDashboardProps> = ({
  lang,
  records,
  operators,
  activeOperator,
  onSelectActiveOperator,
  onAddOperator,
  onRemoveOperator,
  profiles = [],
  profileStates = {},
}) => {
  const isBn = lang === 'bn';
  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [newOperatorInput, setNewOperatorInput] = useState('');
  const [showManageOperators, setShowManageOperators] = useState(false);
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('today');
  const [showOnlyWithBookings, setShowOnlyWithBookings] = useState(false);
  const [targetConfig, setTargetConfig] = useState<AgencyTargetConfig>(() => {
    try {
      const raw = window.localStorage.getItem(AGENCY_TARGETS_STORAGE_KEY);
      if (raw) return sanitizeAgencyTargetConfig(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return {...DEFAULT_AGENCY_TARGET_CONFIG};
  });
  const [showTargetConfig, setShowTargetConfig] = useState(false);

  const updateTargetConfig = (patch: Partial<AgencyTargetConfig>) => {
    setTargetConfig((prev) => {
      const next = sanitizeAgencyTargetConfig({...prev, ...patch});
      try {
        window.localStorage.setItem(AGENCY_TARGETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonthKey]);
    for (const r of records) {
      const k = getRecordMonthKey(r);
      if (k) set.add(k);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records, currentMonthKey]);

  const filteredRecords = useMemo(() => {
    if (selectedMonth === 'all') return records;
    return records.filter((r) => getRecordMonthKey(r) === selectedMonth);
  }, [records, selectedMonth]);

  const kpis = useMemo(() => {
    let totalFee = 0;
    let totalPaid = 0;
    let totalDue = 0;
    for (const r of filteredRecords) {
      const fee = Math.max(0, Number(r.serviceFeeBdt || 0));
      const paid = Math.max(0, Number(r.paidAmountBdt || 0));
      totalFee += fee;
      totalPaid += paid;
      totalDue += Math.max(0, fee - paid);
    }
    const collectionRatePct =
      totalFee > 0 ? Math.min(100, Math.round((totalPaid / totalFee) * 100)) : 0;
    return {
      totalFee,
      totalPaid,
      totalDue,
      collectionRatePct,
      confirmedCount: filteredRecords.length,
    };
  }, [filteredRecords]);

  const handleExportCsvReport = () => {
    const csvEsc = (val: unknown) => {
      const s = String(val ?? '');
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const headers = [
      'Confirmed At',
      'Applicant Name',
      'BGDR No',
      'Passport No',
      'Mobile',
      'Mission',
      'Center',
      'Visa Category',
      'Slot Date',
      'Time Slot',
      'Payment Provider',
      'Ref ID',
      'Operator',
      'Service Fee (BDT)',
      'Paid (BDT)',
      'Due (BDT)',
      'Status',
    ];
    const rows = filteredRecords.map((r) => {
      const fee = Math.max(0, Number(r.serviceFeeBdt || 0));
      const paid = Math.max(0, Number(r.paidAmountBdt || 0));
      const due = Math.max(0, fee - paid);
      return [
        r.confirmedAt,
        r.applicantName,
        r.bgdrNo || '',
        r.passportNo || '',
        r.mobileNo || '',
        r.missionName,
        r.centerName,
        r.visaCategory,
        r.date,
        r.timeSlot,
        r.paymentProvider,
        r.refId,
        r.operatorName || 'Unassigned',
        fee,
        paid,
        due,
        due === 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'DUE',
      ]
        .map(csvEsc)
        .join(',');
    });
    const csvContent = '\uFEFF' + [headers.map(csvEsc).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agency-billing-report-${selectedMonth}.csv`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sixMonthSeries = useMemo(() => {
    const keys = getLastSixMonthKeys();
    const bucketMap = new Map<
      string,
      {key: string; fee: number; paid: number; count: number}
    >();
    for (const k of keys) {
      bucketMap.set(k, {key: k, fee: 0, paid: 0, count: 0});
    }
    for (const r of records) {
      const k = getRecordMonthKey(r);
      const bucket = bucketMap.get(k);
      if (!bucket) continue;
      bucket.fee += Math.max(0, Number(r.serviceFeeBdt || 0));
      bucket.paid += Math.max(0, Number(r.paidAmountBdt || 0));
      bucket.count += 1;
    }
    const items = keys.map((k) => bucketMap.get(k)!);
    const maxVal = Math.max(
      1,
      ...items.map((it) => Math.max(it.fee, it.paid))
    );
    return {items, maxVal};
  }, [records]);

  const leaderboardData = useMemo(() => {
    const unassignedLabel = isBn ? 'অনির্ধারিত (Unassigned)' : 'Unassigned';
    return computeOperatorLeaderboard({
      operators,
      records,
      profiles,
      profileStates,
      selectedMonth,
      unassignedLabel,
    });
  }, [operators, records, profiles, profileStates, selectedMonth, isBn]);

  const commissionData = useMemo(
    () => computeOperatorCommissions(leaderboardData.rows, targetConfig),
    [leaderboardData.rows, targetConfig]
  );

  const operatorCountsByLower = useMemo(() => {
    const map = new Map<string, {today: number; total: number}>();
    for (const row of leaderboardData.rows) {
      if (!row.isUnassigned) {
        map.set(row.key, {today: row.todayBookings, total: row.totalBookings});
      }
    }
    return map;
  }, [leaderboardData.rows]);

  const operatorLeaderboard = useMemo(() => {
    const base = showOnlyWithBookings
      ? leaderboardData.rows.filter(
          (r) => r.totalBookings > 0 || r.todayBookings > 0 || r.todayActiveOrFailed > 0
        )
      : leaderboardData.rows;

    return [...base].sort((a, b) => {
      if (sortBy === 'today') {
        if (b.todayBookings !== a.todayBookings) return b.todayBookings - a.todayBookings;
        if (b.totalBookings !== a.totalBookings) return b.totalBookings - a.totalBookings;
      } else if (sortBy === 'bookings') {
        if (b.totalBookings !== a.totalBookings) return b.totalBookings - a.totalBookings;
        if (b.todayBookings !== a.todayBookings) return b.todayBookings - a.todayBookings;
      } else if (sortBy === 'rate') {
        const ra = a.dailySuccessRate ?? -1;
        const rb = b.dailySuccessRate ?? -1;
        if (rb !== ra) return rb - ra;
        if (b.todayBookings !== a.todayBookings) return b.todayBookings - a.todayBookings;
      } else if (sortBy === 'fee') {
        if (b.fee !== a.fee) return b.fee - a.fee;
      } else if (sortBy === 'paid') {
        if (b.paid !== a.paid) return b.paid - a.paid;
      }
      if (b.paid !== a.paid) return b.paid - a.paid;
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
  }, [leaderboardData.rows, sortBy, showOnlyWithBookings]);

  const handleAddOperatorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newOperatorInput.trim();
    if (!cleaned) return;
    onAddOperator(cleaned);
    onSelectActiveOperator(cleaned);
    setNewOperatorInput('');
  };

  return (
    <section
      id="agency-operator-leaderboard"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] overflow-hidden scroll-mt-4"
    >
      {/* Header Row */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {isBn
                ? 'এজেন্সি মাসিক আয় ও অপারেটর ড্যাশবোর্ড'
                : 'Agency Finance & Operator Dashboard'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isBn
                ? 'কনফার্ম হওয়া স্লটের মোট ফি, জমা, বাকি ও স্টাফ অনুযায়ী পারফরম্যান্স'
                : 'Monthly confirmed fee, collection, due balances, and staff attribution'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label={isBn ? 'মাস নির্বাচন করুন' : 'Select Month'}
            className="text-xs font-mono font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            <option value="all">{isBn ? 'সব সময় (All Time)' : 'All Time'}</option>
            {monthOptions.map((mKey) => (
              <option key={mKey} value={mKey}>
                {formatMonthLabel(mKey, lang)} ({mKey})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsvReport}
            disabled={filteredRecords.length === 0}
            title={
              isBn
                ? 'এই মাসের বিল ও স্লিপ রিপোর্ট CSV ডাউনলোড করুন'
                : 'Download Excel-ready CSV billing & slip report'
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'CSV রিপোর্ট' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTargetConfig((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              showTargetConfig
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-800 dark:text-sky-200'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0A1320] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{isBn ? 'টার্গেট ও কমিশন' : 'Targets & Comm.'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManageOperators((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0A1320] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{isBn ? 'অপারেটর তালিকা' : 'Manage Staff'}</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              ({operators.length})
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Daily Target & Commission Settings */}
      {showTargetConfig && (
        <div className="px-4 py-3 bg-sky-50/55 dark:bg-sky-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'দৈনিক টার্গেট/জন:' : 'Daily Target/Staff:'}
              </span>
              <input
                type="number"
                min={1}
                max={200}
                value={targetConfig.dailyTargetPerOperator}
                onChange={(e) =>
                  updateTargetConfig({dailyTargetPerOperator: Number(e.target.value) || 1})
                }
                className="w-16 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 font-mono font-bold text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'কমিশন ধরন:' : 'Mode:'}
              </span>
              <select
                value={targetConfig.commissionMode}
                onChange={(e) =>
                  updateTargetConfig({
                    commissionMode:
                      e.target.value === 'fixed_per_slot' ? 'fixed_per_slot' : 'percent_paid',
                  })
                }
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value="percent_paid">
                  {isBn ? 'জমার % (Percent)' : '% of Collected'}
                </option>
                <option value="fixed_per_slot">
                  {isBn ? 'প্রতি স্লট ৳ (Fixed)' : 'Fixed ৳ / Slot'}
                </option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {targetConfig.commissionMode === 'percent_paid'
                  ? isBn
                    ? 'হার (%):'
                    : 'Rate (%):'
                  : isBn
                  ? 'টাকা (৳):'
                  : 'BDT (৳):'}
              </span>
              <input
                type="number"
                min={0}
                max={targetConfig.commissionMode === 'percent_paid' ? 100 : 100000}
                value={targetConfig.commissionRate}
                onChange={(e) => updateTargetConfig({commissionRate: Number(e.target.value) || 0})}
                className="w-20 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 font-mono font-bold text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
            <span className="text-slate-600 dark:text-slate-300">
              {isBn ? 'টার্গেট পূরণ:' : 'Targets Met:'}{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {commissionData.operatorsMeetingTarget}/{operators.length}
              </strong>
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {isBn ? 'মোট কমিশন:' : 'Total Commission:'}{' '}
              <strong className="text-sky-700 dark:text-sky-300">
                {formatBdt(commissionData.totalCommissionBdt)}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Collapsible Operator Manager */}
      {showManageOperators && (
        <div className="px-4 py-3 bg-slate-50/70 dark:bg-[#070E17] border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <form
            onSubmit={handleAddOperatorSubmit}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={newOperatorInput}
              onChange={(e) => setNewOperatorInput(e.target.value)}
              placeholder={
                isBn
                  ? 'নতুন অপারেটর/স্টাফের নাম লিখুন (যেমন: Rasel, Hasan)'
                  : 'Add staff / operator name (e.g. Rasel, Hasan)'
              }
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            <button
              type="submit"
              disabled={!newOperatorInput.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isBn ? 'যোগ করুন' : 'Add Staff'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {operators.map((op) => {
              const isActive = op === activeOperator;
              const counts = operatorCountsByLower.get(op.trim().toLowerCase());
              return (
                <div
                  key={op}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectActiveOperator(op)}
                    className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                    title={isBn ? 'সক্রিয় অপারেটর হিসেবে বেছে নিন' : 'Set as active operator'}
                  >
                    <span>{op}</span>
                    <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                      ({counts?.today ?? 0}/{counts?.total ?? 0})
                    </span>
                  </button>
                  {operators.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveOperator(op)}
                      className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                      title={isBn ? 'তালিকা থেকে বাদ দিন' : 'Remove operator'}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'মোট ফি (Total Fee)' : 'Total Fee'}</span>
            <Wallet className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatBdt(kpis.totalFee)}
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'মোট জমা (Collected)' : 'Collected'}</span>
            <Coins className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatBdt(kpis.totalPaid)}
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'মোট বাকি (Due)' : 'Total Due'}</span>
            <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {formatBdt(kpis.totalDue)}
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'কনফার্ম স্লট' : 'Confirmed Slots'}</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {kpis.confirmedCount}
          </div>
        </div>
      </div>

      {/* Collection Rate Progress Bar */}
      {kpis.totalFee > 0 && (
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#08101C] flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
            {isBn ? 'আদায়ের হার' : 'Collection Rate'}
          </span>
          <div className="flex-1 min-w-[120px] h-2 rounded-full bg-amber-500/20 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{width: `${kpis.collectionRatePct}%`}}
            />
          </div>
          <span className="font-mono text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            {kpis.collectionRatePct}% {isBn ? 'জমা' : 'Collected'}
          </span>
          {kpis.totalDue > 0 && (
            <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap">
              · {formatBdt(kpis.totalDue)} {isBn ? 'বাকি' : 'due'}
            </span>
          )}
        </div>
      )}

      {/* Main Content Split: 6-Month Chart + Operator Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* 6-Month Fee vs Collected Chart */}
        <div className="lg:col-span-5 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {isBn ? 'গত ৬ মাসের আয় ও জমা' : 'Last 6 Months Fee vs. Collected'}
            </h4>
            <div className="flex items-center gap-3 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-slate-300 dark:bg-slate-600" />
                {isBn ? 'মোট ফি' : 'Fee'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                {isBn ? 'জমা' : 'Collected'}
              </span>
            </div>
          </div>

          {records.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
              {isBn
                ? 'স্লট কনফার্ম হওয়ার পর এখানে গত ৬ মাসের আয়ের চার্ট স্বয়ংক্রিয়ভাবে তৈরি হবে।'
                : '6-month revenue bars will appear here automatically once slots are confirmed.'}
            </div>
          ) : (
            <div className="h-40 flex items-end justify-between gap-2 pt-4">
              {sixMonthSeries.items.map((item) => {
                const feePct = Math.round((item.fee / sixMonthSeries.maxVal) * 100);
                const paidPct = Math.round((item.paid / sixMonthSeries.maxVal) * 100);
                const isSelected = selectedMonth === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) => (prev === item.key ? 'all' : item.key))
                    }
                    title={`${formatMonthLabel(item.key, lang)} · ${isBn ? 'ফি' : 'Fee'}: ${formatBdt(item.fee)} · ${isBn ? 'জমা' : 'Paid'}: ${formatBdt(item.paid)} · ${item.count} ${isBn ? 'স্লট' : 'slots'}`}
                    className={`flex-1 flex flex-col items-center gap-1.5 group rounded-md px-1 py-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {item.count > 0 ? `${item.count}` : '0'}
                    </span>
                    <div className="w-full h-24 flex items-end justify-center gap-1">
                      <div
                        className="w-2.5 rounded-t-xs bg-slate-300 dark:bg-slate-600 transition-all"
                        style={{height: `${item.fee > 0 ? Math.max(6, feePct) : 2}%`}}
                      />
                      <div
                        className="w-2.5 rounded-t-xs bg-emerald-500 dark:bg-emerald-400 transition-all"
                        style={{height: `${item.paid > 0 ? Math.max(6, paidPct) : 2}%`}}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-mono truncate max-w-full ${
                        isSelected
                          ? 'font-bold text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {formatMonthLabel(item.key, lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Dedicated Operator Leaderboard Table */}
        <div className="lg:col-span-7 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {isBn ? 'অপারেটর বুকিং ও দৈনিক লিডারবোর্ড' : 'Staff Booking & Daily Success Leaderboard'}
              </h4>
              <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? `আজকের বুকিং: ${leaderboardData.totalTodayBookings}`
                  : `Today: ${leaderboardData.totalTodayBookings} booked`}
                {leaderboardData.overallDailySuccessRate !== null && (
                  <>
                    {' · '}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {leaderboardData.overallDailySuccessRate}% ({leaderboardData.totalTodayBookings}/{leaderboardData.totalTodayDenominator})
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setShowOnlyWithBookings(false)}
                  className={`px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                    !showOnlyWithBookings
                      ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {isBn ? 'সব স্টাফ' : 'All Staff'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowOnlyWithBookings(true)}
                  className={`px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                    showOnlyWithBookings
                      ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {isBn ? 'বুকিংসহ' : 'Active'}
                </button>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {isBn ? 'সক্রিয়:' : 'Shift:'}{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {activeOperator || '—'}
                </strong>
              </span>
            </div>
          </div>

          {operatorLeaderboard.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
              {isBn
                ? 'এই সময়ে কোনো কনফার্ম বুকিং রেকর্ড নেই।'
                : 'No staff booking records match the selected filter.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-2 font-semibold whitespace-nowrap">
                      {isBn ? 'অপারেটর / স্টাফ' : 'Operator / Staff'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSortBy('today')}
                        className={`inline-flex items-center gap-0.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
                          sortBy === 'today' ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        <span>{isBn ? 'আজ' : 'Today'}</span>
                        <ArrowUpDown className="w-2.5 h-2.5" />
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSortBy('bookings')}
                        className={`inline-flex items-center gap-0.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
                          sortBy === 'bookings' ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        <span>{isBn ? 'মোট' : 'Bookings'}</span>
                        <ArrowUpDown className="w-2.5 h-2.5" />
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSortBy('rate')}
                        className={`inline-flex items-center gap-0.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
                          sortBy === 'rate' ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        <span>{isBn ? 'দৈনিক হার' : 'Daily Rate'}</span>
                        <ArrowUpDown className="w-2.5 h-2.5" />
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSortBy('fee')}
                        className={`inline-flex items-center gap-0.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
                          sortBy === 'fee' ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        <span>{isBn ? 'মোট ফি' : 'Fee'}</span>
                        <ArrowUpDown className="w-2.5 h-2.5" />
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSortBy('paid')}
                        className={`inline-flex items-center gap-0.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 ${
                          sortBy === 'paid' ? 'text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      >
                        <span>{isBn ? 'জমা' : 'Collected'}</span>
                        <ArrowUpDown className="w-2.5 h-2.5" />
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      {isBn ? 'বাকি' : 'Due'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right whitespace-nowrap">
                      {isBn ? 'টার্গেট' : 'Target'}
                    </th>
                    <th className="py-1.5 pl-2 font-semibold text-right whitespace-nowrap">
                      {isBn ? 'কমিশন' : 'Comm.'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {operatorLeaderboard.map((row, idx) => {
                    const isActive =
                      !row.isUnassigned &&
                      row.key === activeOperator.trim().toLowerCase();
                    const rateTone =
                      row.dailySuccessRate === null
                        ? 'text-slate-400 dark:text-slate-500'
                        : row.dailySuccessRate >= 70
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.dailySuccessRate >= 40
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400';
                    const barTone =
                      row.dailySuccessRate === null
                        ? 'bg-slate-300 dark:bg-slate-700'
                        : row.dailySuccessRate >= 70
                        ? 'bg-emerald-500'
                        : row.dailySuccessRate >= 40
                        ? 'bg-amber-500'
                        : 'bg-rose-500';
                    return (
                      <tr
                        key={row.key}
                        onClick={() => {
                          if (!row.isUnassigned) onSelectActiveOperator(row.name);
                        }}
                        title={
                          row.isUnassigned
                            ? undefined
                            : isBn
                            ? 'এই অপারেটরকে সক্রিয় করতে ক্লিক করুন'
                            : 'Click to switch active operator'
                        }
                        className={`transition-colors ${
                          !row.isUnassigned ? 'cursor-pointer' : ''
                        } ${
                          isActive
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/30'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-400 w-4">
                              #{idx + 1}
                            </span>
                            <span
                              className={
                                isActive
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : ''
                              }
                            >
                              {row.name}
                            </span>
                            {isActive && (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            {row.runningCount > 0 && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                title={
                                  isBn
                                    ? `${row.runningCount}টি রানিং`
                                    : `${row.runningCount} running`
                                }
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-sky-700 dark:text-sky-400">
                          {row.todayBookings}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.totalBookings}
                        </td>
                        <td className="py-2 px-2 text-right">
                          {row.dailySuccessRate === null ? (
                            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              —
                            </span>
                          ) : (
                            <div
                              className="inline-flex flex-col items-end gap-0.5 min-w-[66px]"
                              title={
                                isBn
                                  ? `আজ কনফার্ম: ${row.todayBookings} / মোট সক্রিয় ও ব্যর্থ: ${row.todayDenominator}`
                                  : `Confirmed today: ${row.todayBookings} / total active today: ${row.todayDenominator}`
                              }
                            >
                              <div className="flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold">
                                <span className={rateTone}>{row.dailySuccessRate}%</span>
                                <span className="text-[9px] font-normal text-slate-400">
                                  {row.todayBookings}/{row.todayDenominator}
                                </span>
                              </div>
                              <div className="w-14 h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${barTone}`}
                                  style={{width: `${Math.min(100, row.dailySuccessRate)}%`}}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatBdt(row.fee)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatBdt(row.paid)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {formatBdt(row.due)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.isUnassigned ? (
                            <span className="text-[10px] text-slate-400">—</span>
                          ) : (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                commissionData.byKey[row.key]?.targetMet
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {row.todayBookings}/{targetConfig.dailyTargetPerOperator}
                            </span>
                          )}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-300">
                          {row.isUnassigned
                            ? '—'
                            : formatBdt(commissionData.byKey[row.key]?.commissionBdt ?? 0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
