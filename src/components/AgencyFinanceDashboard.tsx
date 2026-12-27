import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Coins,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type {Language, PaymentSlipRecord} from '../types';

interface AgencyFinanceDashboardProps {
  lang: Language;
  records: PaymentSlipRecord[];
  operators: string[];
  activeOperator: string;
  onSelectActiveOperator: (name: string) => void;
  onAddOperator: (name: string) => void;
  onRemoveOperator: (name: string) => void;
}

const getRecordMonthKey = (rec: PaymentSlipRecord): string => {
  const ts = Date.parse(rec.confirmedAt || '');
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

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
}) => {
  const isBn = lang === 'bn';
  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [newOperatorInput, setNewOperatorInput] = useState('');
  const [showManageOperators, setShowManageOperators] = useState(false);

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
    return {
      totalFee,
      totalPaid,
      totalDue,
      confirmedCount: filteredRecords.length,
    };
  }, [filteredRecords]);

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

  const operatorLeaderboard = useMemo(() => {
    const unassignedLabel = isBn ? 'অনির্ধারিত (Unassigned)' : 'Unassigned';
    const map = new Map<
      string,
      {name: string; count: number; fee: number; paid: number; due: number}
    >();
    for (const r of filteredRecords) {
      const op = r.operatorName?.trim() || unassignedLabel;
      const existing = map.get(op) || {
        name: op,
        count: 0,
        fee: 0,
        paid: 0,
        due: 0,
      };
      const fee = Math.max(0, Number(r.serviceFeeBdt || 0));
      const paid = Math.max(0, Number(r.paidAmountBdt || 0));
      existing.count += 1;
      existing.fee += fee;
      existing.paid += paid;
      existing.due += Math.max(0, fee - paid);
      map.set(op, existing);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || b.paid - a.paid
    );
  }, [filteredRecords, isBn]);

  const handleAddOperatorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newOperatorInput.trim();
    if (!cleaned) return;
    onAddOperator(cleaned);
    onSelectActiveOperator(cleaned);
    setNewOperatorInput('');
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] overflow-hidden">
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
                    className="hover:underline cursor-pointer"
                    title={isBn ? 'সক্রিয় অপারেটর হিসেবে বেছে নিন' : 'Set as active operator'}
                  >
                    {op}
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

        {/* Operator Leaderboard Table */}
        <div className="lg:col-span-7 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {isBn ? 'অপারেটর অনুযায়ী বুকিং ও হিসাব' : 'Operator Performance Leaderboard'}
            </h4>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {isBn ? 'সক্রিয়:' : 'Active:'}{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {activeOperator || '—'}
              </strong>
            </span>
          </div>

          {operatorLeaderboard.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
              {isBn
                ? 'এই সময়ে কোনো কনফার্ম বুকিং রেকর্ড নেই।'
                : 'No confirmed booking records in the selected period.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-2 font-semibold">
                      {isBn ? 'অপারেটর / স্টাফ' : 'Operator / Staff'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right">
                      {isBn ? 'স্লট' : 'Slots'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right">
                      {isBn ? 'মোট ফি' : 'Fee'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right">
                      {isBn ? 'জমা' : 'Collected'}
                    </th>
                    <th className="py-1.5 px-2 font-semibold text-right">
                      {isBn ? 'বাকি' : 'Due'}
                    </th>
                    <th className="py-1.5 pl-2 font-semibold text-right">
                      {isBn ? 'অংশ' : 'Share'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {operatorLeaderboard.map((row, idx) => {
                    const sharePct =
                      kpis.confirmedCount > 0
                        ? Math.round((row.count / kpis.confirmedCount) * 100)
                        : 0;
                    return (
                      <tr
                        key={row.name}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-200">
                          <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                            #{idx + 1}
                          </span>
                          {row.name}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.count}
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
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {sharePct}%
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
