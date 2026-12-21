import {
  CalendarCheck2,
  Play,
  RotateCcw,
  CreditCard,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {IVAC_MISSIONS} from '../data/ivacCatalog';
import type {Language, LogEntry, ProfileSettings} from '../types';

export type DemoScenario = 'auto' | 'open' | 'full' | 'server_update';

export interface DemoCheckResult {
  id: string;
  date: string;
  status: 'open' | 'full' | 'retry' | 'server_update';
  openSlots: number;
  timeSlots: string[];
  latencyMs: number;
  serverRevision: string;
  checkedAt: string;
  messageEn: string;
  messageBn: string;
}

interface DateDemoCheckerProps {
  lang: Language;
  demoProfile: ProfileSettings;
  onLog: (level: LogEntry['level'], en: string, bn: string) => void;
  onOpenSlotForPayment: (date: string, timeSlot?: string) => void;
  onTriggerServerUpdate: () => void;
}

export function DateDemoChecker({
  lang,
  demoProfile,
  onLog,
  onOpenSlotForPayment,
  onTriggerServerUpdate,
}: DateDemoCheckerProps) {
  const [scenario, setScenario] = useState<DemoScenario>('auto');
  const [demoMissionId, setDemoMissionId] = useState<string>(demoProfile.missionId || 'dhaka');
  const [demoCenterId, setDemoCenterId] = useState<string>(demoProfile.centerId || 'dhaka-jfp');
  const [singleDate, setSingleDate] = useState<string>(
    demoProfile.preferredDates[0] || '2026-12-15'
  );
  const [isScanning, setIsScanning] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [results, setResults] = useState<DemoCheckResult[]>([]);
  const cancelRef = useRef(false);

  useEffect(() => {
    setSingleDate(demoProfile.preferredDates[0] || '2026-12-15');
  }, [demoProfile.id, demoProfile.preferredDates]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
    };
  }, []);

  const mission =
    IVAC_MISSIONS.find((m) => m.id === demoMissionId) || IVAC_MISSIONS[0];
  const center =
    mission.centers.find((c) => c.id === demoCenterId) || mission.centers[0];

  const handleDemoMissionChange = (nextMissionId: string) => {
    setDemoMissionId(nextMissionId);
    const nextMission = IVAC_MISSIONS.find((m) => m.id === nextMissionId) || IVAC_MISSIONS[0];
    setDemoCenterId(nextMission.centers[0]?.id || '');
  };

  const runSingleDateRequest = async (
    date: string,
    mode: DemoScenario
  ): Promise<DemoCheckResult> => {
    try {
      const res = await fetch('/api/dates/demo-check', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          date,
          missionId: mission.id,
          centerId: center.id,
          profileLabel: demoProfile.label,
          scenario: mode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          return {
            id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: data.date,
            status: data.status,
            openSlots: Number(data.openSlots || 0),
            timeSlots: Array.isArray(data.timeSlots) ? data.timeSlots : [],
            latencyMs: Number(data.latencyMs || 140),
            serverRevision: data.serverRevision || 'v3.26-rev1',
            checkedAt: new Date(data.checkedAt || Date.now()).toLocaleTimeString(),
            messageEn: `[Demo Sandbox] ${data.messageEn}`,
            messageBn: `[ডেমো প্রোফাইল] ${data.messageBn}`,
          };
        }
      }
    } catch {
      // Fallback local demo check if server temporarily unreachable
    }

    const fallbackOpen = mode === 'open';
    return {
      id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      status: fallbackOpen ? 'open' : mode === 'server_update' ? 'server_update' : 'full',
      openSlots: fallbackOpen ? 3 : 0,
      timeSlots: fallbackOpen ? ['09:30 - 10:30', '10:30 - 11:30'] : [],
      latencyMs: 185,
      serverRevision: 'local-demo',
      checkedAt: new Date().toLocaleTimeString(),
      messageEn: fallbackOpen
        ? `[Demo Sandbox] Local demo: 3 slots open on ${date}.`
        : `[Demo Sandbox] Local demo: Checked ${date} — no slot open.`,
      messageBn: fallbackOpen
        ? `[ডেমো প্রোফাইল] লোকাল ডেমো: ${date} তারিখে ৩টি স্লট খালি আছে।`
        : `[ডেমো প্রোফাইল] লোকাল ডেমো: ${date} তারিখ চেক সম্পন্ন — এখনো খালি নেই।`,
    };
  };

  const handleTestSingleDate = async () => {
    if (!singleDate || isScanning) return;
    setIsScanning(true);
    setProgressText(
      lang === 'en' ? `Checking ${singleDate} on Demo Sandbox...` : `ডেমো প্রোফাইলে ${singleDate} চেক হচ্ছে...`
    );

    const item = await runSingleDateRequest(singleDate, scenario);
    setResults((prev) => [item, ...prev].slice(0, 18));
    onLog(
      item.status === 'open'
        ? 'slot'
        : item.status === 'server_update'
        ? 'sync'
        : item.status === 'retry'
        ? 'warn'
        : 'info',
      item.messageEn,
      item.messageBn
    );

    if (item.status === 'server_update') {
      onTriggerServerUpdate();
    } else if (item.status === 'open') {
      onOpenSlotForPayment(item.date, item.timeSlots[0]);
    }

    setProgressText(null);
    setIsScanning(false);
  };

  const handleRunAllDatesDemo = async () => {
    const dates =
      demoProfile.preferredDates.length > 0
        ? demoProfile.preferredDates
        : [singleDate || '2026-12-15'];

    cancelRef.current = false;
    setIsScanning(true);
    setResults([]);

    let foundOpen: DemoCheckResult | null = null;

    for (let i = 0; i < dates.length; i++) {
      if (cancelRef.current) break;
      const d = dates[i];
      setProgressText(
        lang === 'en'
          ? `Demo scanning ${d} (${i + 1}/${dates.length})...`
          : `ডেমো প্রোফাইলে চেক চলছে: ${d} (${i + 1}/${dates.length})...`
      );

      const item = await runSingleDateRequest(d, scenario);
      setResults((prev) => [item, ...prev].slice(0, 20));
      onLog(
        item.status === 'open'
          ? 'slot'
          : item.status === 'server_update'
          ? 'sync'
          : item.status === 'retry'
          ? 'warn'
          : 'info',
        item.messageEn,
        item.messageBn
      );

      if (item.status === 'open' && !foundOpen) {
        foundOpen = item;
        if (scenario === 'open') {
          break;
        }
      }
      if (item.status === 'server_update') {
        onTriggerServerUpdate();
        break;
      }

      if (i < dates.length - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 260));
      }
    }

    if (foundOpen) {
      onOpenSlotForPayment(foundOpen.date, foundOpen.timeSlots[0]);
    }

    setProgressText(null);
    setIsScanning(false);
  };

  const openCount = results.filter((r) => r.status === 'open').length;
  const fullCount = results.filter((r) => r.status === 'full').length;
  const retryCount = results.filter(
    (r) => r.status === 'retry' || r.status === 'server_update'
  ).length;

  const scenarios: {id: DemoScenario; labelEn: string; labelBn: string}[] = [
    {id: 'auto', labelEn: 'Auto Scan', labelBn: 'অটো স্ক্যান'},
    {id: 'open', labelEn: 'Slot Open', labelBn: 'স্লট খালি'},
    {id: 'full', labelEn: 'All Full', labelBn: 'সব বুকড'},
    {id: 'server_update', labelEn: 'Server Update', labelBn: 'সার্ভার আপডেট'},
  ];

  return (
    <section className="rounded-xl border-2 border-violet-500/45 dark:border-violet-400/40 bg-white dark:bg-[#0D1624] p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarCheck2 className="h-4 w-4 text-violet-500 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en'
                  ? 'Date Booking Demo Test Check'
                  : 'ডেট বুকিং ডেমো টেস্ট চেকিং'}
              </h3>
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Demo Sandbox Only' : 'শুধু ডেমো প্রোফাইল'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'en' ? mission.nameEn : mission.nameBn} ·{' '}
              {lang === 'en' ? center.nameEn : center.nameBn} · {demoProfile.label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
            {lang === 'en' ? 'Open:' : 'খালি:'} {openCount}
          </span>
          <span>·</span>
          <span>
            {lang === 'en' ? 'Full:' : 'ফুল:'} {fullCount}
          </span>
          <span>·</span>
          <span className="text-amber-600 dark:text-amber-400">
            {lang === 'en' ? 'Retry:' : 'রিট্রাই:'} {retryCount}
          </span>
        </div>
      </div>

      {/* Isolation Protection Banner */}
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-800 dark:text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>
          {lang === 'en'
            ? 'Isolated Demo Profile active — your real uploaded PDF profiles ready for date hitting are never touched or modified.'
            : 'আলাদা ডেমো প্রোফাইল সক্রিয় — ডেট হিট করার জন্য আপলোড করা আপনার আসল PDF প্রোফাইলে কোনো ডেমো টেস্ট চলবে না এবং কোনো পরিবর্তন হবে না।'}
        </span>
      </div>

      {/* Sandbox Mission / Center Selector (does not alter any real profile) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <select
          value={mission.id}
          onChange={(e) => handleDemoMissionChange(e.target.value)}
          disabled={isScanning}
          aria-label={lang === 'en' ? 'Demo Mission' : 'ডেমো মিশন'}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none disabled:opacity-50"
        >
          {IVAC_MISSIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {lang === 'en' ? m.nameEn : m.nameBn}
            </option>
          ))}
        </select>
        <select
          value={center.id}
          onChange={(e) => setDemoCenterId(e.target.value)}
          disabled={isScanning}
          aria-label={lang === 'en' ? 'Demo Center' : 'ডেমো সেন্টার'}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none disabled:opacity-50"
        >
          {mission.centers.map((c) => (
            <option key={c.id} value={c.id}>
              {lang === 'en' ? c.nameEn : c.nameBn}
            </option>
          ))}
        </select>
      </div>

      {/* Scenario Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          {lang === 'en' ? 'Test Mode:' : 'টেস্ট মোড:'}
        </span>
        {scenarios.map((s) => {
          const active = scenario === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setScenario(s.id)}
              disabled={isScanning}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                active
                  ? 'border-violet-500 bg-violet-500/15 text-violet-800 dark:text-violet-200'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {lang === 'en' ? s.labelEn : s.labelBn}
            </button>
          );
        })}
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="date"
          value={singleDate}
          onChange={(e) => setSingleDate(e.target.value)}
          disabled={isScanning}
          aria-label={lang === 'en' ? 'Select demo date' : 'ডেমো তারিখ নির্বাচন করুন'}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
        />

        <button
          type="button"
          onClick={handleTestSingleDate}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {isScanning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CalendarCheck2 className="h-3.5 w-3.5" />
          )}
          <span>{lang === 'en' ? 'Check Single Date' : 'একটি তারিখ টেস্ট'}</span>
        </button>

        <button
          type="button"
          onClick={handleRunAllDatesDemo}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5" />
          <span>
            {lang === 'en'
              ? `Run All Dates Demo (${demoProfile.preferredDates.length})`
              : `সব তারিখ ডেমো চেক (${demoProfile.preferredDates.length})`}
          </span>
        </button>

        {isScanning && (
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
            }}
            className="rounded-lg border border-rose-500/45 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            {lang === 'en' ? 'Cancel' : 'বাতিল'}
          </button>
        )}

        {results.length > 0 && !isScanning && (
          <button
            type="button"
            onClick={() => setResults([])}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Clear' : 'মুছুন'}</span>
          </button>
        )}
      </div>

      {progressText && (
        <div className="flex items-center gap-2 text-xs font-mono text-cyan-700 dark:text-cyan-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>{progressText}</span>
        </div>
      )}

      {/* Results List */}
      <AnimatePresence initial={false}>
        {results.length > 0 && (
          <motion.div
            initial={{opacity: 0, y: 6}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0}}
            className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden divide-y divide-slate-200 dark:divide-slate-800 max-h-[260px] overflow-y-auto"
          >
            {results.map((item) => {
              const isOpen = item.status === 'open';
              const isRetry = item.status === 'retry';
              const isSync = item.status === 'server_update';

              return (
                <div
                  key={item.id}
                  className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isOpen
                      ? 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.11]'
                      : isSync
                      ? 'bg-cyan-500/[0.07] dark:bg-cyan-500/[0.09]'
                      : isRetry
                      ? 'bg-amber-500/[0.07] dark:bg-amber-500/[0.09]'
                      : 'bg-slate-50/70 dark:bg-[#070E17]/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isOpen ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : isSync ? (
                      <RefreshCw className="h-4 w-4 text-cyan-500 shrink-0" />
                    ) : isRetry ? (
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {item.date}
                    </span>
                    <span
                      className={`font-mono font-semibold uppercase text-[10px] ${
                        isOpen
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isSync
                          ? 'text-cyan-600 dark:text-cyan-400'
                          : isRetry
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isOpen
                        ? `${item.openSlots} ${lang === 'en' ? 'OPEN' : 'খালি'}`
                        : isSync
                        ? lang === 'en'
                          ? 'UPDATE'
                          : 'আপডেট'
                        : isRetry
                        ? lang === 'en'
                          ? 'RETRY'
                          : 'রিট্রাই'
                        : lang === 'en'
                        ? 'FULL'
                        : 'ফুল'}
                    </span>
                    {isOpen && item.timeSlots[0] && (
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 hidden sm:inline">
                        {item.timeSlots[0]}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3" />
                      {item.latencyMs}ms
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 hidden sm:inline">
                      {item.checkedAt}
                    </span>
                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => onOpenSlotForPayment(item.date, item.timeSlots[0])}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-slate-950 cursor-pointer"
                      >
                        <CreditCard className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Pay Demo' : 'পেমেন্ট টেস্ট'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
