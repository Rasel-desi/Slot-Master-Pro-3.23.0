import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import {createDemoSandboxProfile, IVAC_MISSIONS} from '../data/ivacCatalog';
import type {Language, LogEntry} from '../types';
import {DateDemoChecker} from './DateDemoChecker';

interface PreApprovalDemoSandboxProps {
  lang: Language;
  onBackToApproval: () => void;
}

type DemoStage = 'idle' | 'login' | 'mission' | 'otp' | 'slot' | 'payment' | 'confirmed';

interface DemoLogRow {
  id: string;
  time: string;
  level: LogEntry['level'];
  en: string;
  bn: string;
}

const STAGE_ORDER: DemoStage[] = ['login', 'mission', 'otp', 'slot', 'payment', 'confirmed'];

export function PreApprovalDemoSandbox({
  lang,
  onBackToApproval,
}: PreApprovalDemoSandboxProps) {
  const demoProfile = useMemo(() => createDemoSandboxProfile(), []);
  const mission =
    IVAC_MISSIONS.find((m) => m.id === demoProfile.missionId) || IVAC_MISSIONS[0];
  const center =
    mission.centers.find((c) => c.id === demoProfile.centerId) || mission.centers[0];

  const [stage, setStage] = useState<DemoStage>('idle');
  const [isRunning, setIsRunning] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [foundSlot, setFoundSlot] = useState<{date: string; timeSlot: string} | null>(null);
  const [serverRev, setServerRev] = useState('v3.26-rev1');
  const [autoHealCount, setAutoHealCount] = useState(0);
  const [logs, setLogs] = useState<DemoLogRow[]>([
    {
      id: 'init-demo',
      time: new Date().toLocaleTimeString(),
      level: 'info',
      en: '[Demo Sandbox] Ready. Click "Start Demo Hit" or use Date Booking Demo Test below to preview how Slot Master Pro works.',
      bn: '[ডেমো স্যান্ডবক্স] প্রস্তুত। Slot Master Pro কীভাবে কাজ করে তা দেখতে "ডেমো হিট শুরু করুন" অথবা নিচের ডেট বুকিং ডেমো টেস্ট ব্যবহার করুন।',
    },
  ]);

  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = useCallback(() => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearScheduledTimers();
  }, [clearScheduledTimers]);

  const appendLog = useCallback((level: LogEntry['level'], en: string, bn: string) => {
    setLogs((prev) =>
      [
        {
          id: `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: new Date().toLocaleTimeString(),
          level,
          en,
          bn,
        },
        ...prev,
      ].slice(0, 24)
    );
  }, []);

  const handleStopDemo = useCallback(() => {
    clearScheduledTimers();
    setIsRunning(false);
    appendLog(
      'warn',
      '[Demo Sandbox] Demo simulation paused by user.',
      '[ডেমো স্যান্ডবক্স] ডেমো সিমুলেশন বন্ধ করা হয়েছে।'
    );
  }, [clearScheduledTimers, appendLog]);

  const handleResetDemo = useCallback(() => {
    clearScheduledTimers();
    setIsRunning(false);
    setStage('idle');
    setAttempts(0);
    setDemoOtp(null);
    setFoundSlot(null);
    appendLog(
      'info',
      '[Demo Sandbox] Demo card reset to Idle.',
      '[ডেমো স্যান্ডবক্স] ডেমো কার্ড রিসেট করা হয়েছে।'
    );
  }, [clearScheduledTimers, appendLog]);

  const handleTriggerDemoOtp = useCallback(() => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setDemoOtp(code);
    if (stage === 'idle' || stage === 'login' || stage === 'mission') {
      setStage('otp');
    }
    appendLog(
      'success',
      `[Demo OTP] Simulated SMS OTP received & auto-filled: ${code}`,
      `[ডেমো OTP] পরীক্ষামূলক SMS OTP পাওয়া গেছে ও অটো-ফিলাপ হয়েছে: ${code}`
    );
  }, [stage, appendLog]);

  const handleTriggerSlotFound = useCallback(
    (dateOverride?: string, timeSlotOverride?: string) => {
      clearScheduledTimers();
      setIsRunning(false);
      const chosenDate = dateOverride || demoProfile.preferredDates[0] || '2026-12-15';
      const chosenTime = timeSlotOverride || '09:30 - 10:30';
      setFoundSlot({date: chosenDate, timeSlot: chosenTime});
      setStage('payment');
      appendLog(
        'slot',
        `[Demo Slot Found] Open slot detected on ${chosenDate} (${chosenTime})! Ready for Demo Payment confirmation.`,
        `[ডেমো স্লট পাওয়া গেছে] ${chosenDate} (${chosenTime}) তারিখে ডেমো স্লট খালি পাওয়া গেছে! ডেমো পেমেন্ট ধাপে প্রস্তুত।`
      );
    },
    [clearScheduledTimers, demoProfile.preferredDates, appendLog]
  );

  const handleSimulateServerUpdate = useCallback(() => {
    setAutoHealCount((c) => {
      const next = c + 1;
      const rev = `v3.26-rev${next + 1}`;
      setServerRev(rev);
      appendLog(
        'sync',
        `[Demo Server Auto-Heal] Date server update detected → synced to ${rev} automatically.`,
        `[ডেমো সার্ভার অটো-সমাধান] ডেট সার্ভার আপডেট শনাক্ত হয়েছে → স্বয়ংক্রিয়ভাবে ${rev}-এ সিঙ্ক সম্পন্ন।`
      );
      return next;
    });
  }, [appendLog]);

  const handleStartDemoHit = useCallback(() => {
    if (isRunning) return;
    clearScheduledTimers();
    setIsRunning(true);
    setFoundSlot(null);
    setDemoOtp(null);
    setAttempts(0);
    setStage('login');
    appendLog(
      'info',
      `[Demo Hit] Starting isolated Demo Sandbox for ${mission.nameEn} (${center.nameEn})...`,
      `[ডেমো হিট] ${mission.nameBn} (${center.nameBn})-এর জন্য ডেমো টেস্ট সিমুলেশন শুরু হয়েছে...`
    );

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(fn, delayMs);
      timersRef.current.push(id);
    };

    schedule(900, () => {
      setStage('mission');
      appendLog(
        'info',
        `[Demo Hit] Session verified. Auto-selecting ${mission.nameEn} → ${center.nameEn}.`,
        `[ডেমো হিট] সেশন যাচাই হয়েছে। ${mission.nameBn} → ${center.nameBn} স্বয়ংক্রিয়ভাবে নির্বাচিত হচ্ছে।`
      );
    });

    schedule(1800, () => {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      setDemoOtp(code);
      setStage('otp');
      appendLog(
        'success',
        `[Demo Hit] Demo OTP auto-filled (${code}). Starting date round-robin scan...`,
        `[ডেমো হিট] ডেমো OTP অটো-ফিলাপ হয়েছে (${code})। ডেট স্ক্যানিং শুরু হচ্ছে...`
      );
    });

    schedule(2700, () => {
      setStage('slot');
      setAttempts(1);
      const d1 = demoProfile.preferredDates[0] || '2026-12-15';
      appendLog(
        'info',
        `[Demo Hit] Checking ${d1} (attempt #1) — no slot open yet, retrying...`,
        `[ডেমো হিট] ${d1} তারিখ চেক করা হচ্ছে (চেষ্টা #১) — এখনো খালি নেই, রিট্রাই চলছে...`
      );
    });

    schedule(3700, () => {
      setAttempts(2);
      const d2 = demoProfile.preferredDates[1] || '2026-12-16';
      appendLog(
        'info',
        `[Demo Hit] Checking ${d2} (attempt #2) — high speed retry active...`,
        `[ডেমো হিট] ${d2} তারিখ চেক করা হচ্ছে (চেষ্টা #২) — দ্রুত রিট্রাই চলছে...`
      );
    });

    schedule(4800, () => {
      setAttempts(3);
      const hitDate = demoProfile.preferredDates[0] || '2026-12-15';
      handleTriggerSlotFound(hitDate, '10:30 - 11:30');
    });
  }, [
    isRunning,
    clearScheduledTimers,
    appendLog,
    mission.nameEn,
    mission.nameBn,
    center.nameEn,
    center.nameBn,
    demoProfile.preferredDates,
    handleTriggerSlotFound,
  ]);

  const handleConfirmDemoPayment = () => {
    const payOtp = String(Math.floor(100000 + Math.random() * 900000));
    setDemoOtp(payOtp);
    setStage('confirmed');
    appendLog(
      'payment',
      `[Demo Payment] bKash demo payment OTP (${payOtp}) verified — Demo Slot Confirmed for ${foundSlot?.date || '2026-12-15'}!`,
      `[ডেমো পেমেন্ট] বিকাশ ডেমো OTP (${payOtp}) যাচাই সম্পন্ন — ${foundSlot?.date || '2026-12-15'} তারিখের ডেমো স্লট কনফার্ম হয়েছে!`
    );
  };

  const currentStageIndex = STAGE_ORDER.indexOf(stage);

  return (
    <div className="space-y-5">
      {/* Top Preview Info Banner */}
      <div className="rounded-2xl border border-violet-500/35 bg-violet-500/[0.07] dark:bg-violet-500/[0.09] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                {lang === 'en'
                  ? 'Interactive Demo Test Preview (Before Approval)'
                  : 'ইন্টারঅ্যাক্টিভ ডেমো টেস্ট প্রিভিউ (অনুমোদনের আগে)'}
              </h2>
              <span className="rounded-md bg-violet-600 text-white px-2 py-0.5 text-[10px] font-bold uppercase">
                {lang === 'en' ? 'Free Demo' : 'ফ্রি ডেমো'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'en'
                ? 'Test the Demo Hit simulation, Date Booking Demo Checker, OTP Auto-Fill, and Server Auto-Heal right here before Admin approval. Real PDF profiles & live IVAC hitting unlock after approval.'
                : 'অ্যাডমিন অনুমোদনের আগেই এখানে ডেমো হিট সিমুলেশন, ডেট বুকিং ডেমো চেকার, OTP অটো-ফিলাপ এবং সার্ভার অটো-সমাধান পরীক্ষা করে দেখুন। অ্যাডমিন অনুমোদনের পর আসল PDF প্রোফাইল ও লাইভ ডেট হিট চালু হবে।'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToApproval}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'en' ? 'Subscribe / Request Trial' : 'সাবস্ক্রিপশন / ট্রায়াল নিন'}</span>
        </button>
      </div>

      {/* Demo Test Card inside Border (matches RunConsole Demo Test Card) */}
      <section className="rounded-xl border-2 border-violet-500/55 dark:border-violet-400/50 bg-violet-50/45 dark:bg-violet-950/15 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-violet-500/25 dark:border-violet-400/20">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-800 dark:text-violet-200">
            <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
            <span>
              {lang === 'en'
                ? 'Demo Test Card (Isolated Sandbox)'
                : 'ডেমো টেস্ট কার্ড (আলাদা স্যান্ডবক্স)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="rounded bg-white/80 dark:bg-[#0D1624] border border-violet-500/30 px-2 py-0.5 text-violet-700 dark:text-violet-300 font-semibold">
              {serverRev} · {lang === 'en' ? 'Heals' : 'সমাধান'}: {autoHealCount}
            </span>
            <span className="rounded bg-white/80 dark:bg-[#0D1624] border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-slate-700 dark:text-slate-300 font-semibold">
              {lang === 'en' ? 'Attempts' : 'চেষ্টা'}: {attempts}
            </span>
          </div>
        </div>

        {/* Inner Demo Profile Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {demoProfile.label}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                    stage === 'confirmed'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : stage === 'payment'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : isRunning
                      ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {stage === 'confirmed'
                    ? lang === 'en'
                      ? 'Demo Confirmed'
                      : 'ডেমো কনফার্মড'
                    : stage === 'payment'
                    ? lang === 'en'
                      ? 'Slot Found · Payment Ready'
                      : 'স্লট পাওয়া গেছে · পেমেন্ট প্রস্তুত'
                    : isRunning
                    ? lang === 'en'
                      ? 'Demo Running'
                      : 'ডেমো চলছে'
                    : lang === 'en'
                    ? 'Ready to Test'
                    : 'টেস্টের জন্য প্রস্তুত'}
                </span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {lang === 'en' ? mission.nameEn : mission.nameBn} ·{' '}
                {lang === 'en' ? center.nameEn : center.nameBn} ·{' '}
                <span className="font-mono">{demoProfile.preferredDates.slice(0, 3).join(', ')}</span>
              </div>
            </div>

            {demoOtp && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300">
                <KeyRound className="h-3.5 w-3.5" />
                <span>OTP: {demoOtp}</span>
              </div>
            )}
          </div>

          {/* 6-Step Stage Pipeline */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {STAGE_ORDER.map((st, idx) => {
              const reached = currentStageIndex >= idx && currentStageIndex !== -1;
              const isCurrent = stage === st;
              const labels: Record<DemoStage, {en: string; bn: string}> = {
                idle: {en: 'Idle', bn: 'প্রস্তুত'},
                login: {en: '1. Login', bn: '১. লগইন'},
                mission: {en: '2. Mission', bn: '২. মিশন'},
                otp: {en: '3. OTP', bn: '৩. OTP'},
                slot: {en: '4. Slot Scan', bn: '৪. স্লট স্ক্যান'},
                payment: {en: '5. Payment', bn: '৫. পেমেন্ট'},
                confirmed: {en: '6. Done', bn: '৬. সম্পন্ন'},
              };
              return (
                <div
                  key={st}
                  className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-bold transition-colors ${
                    isCurrent
                      ? 'border-violet-500 bg-violet-600 text-white'
                      : reached
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {lang === 'en' ? labels[st].en : labels[st].bn}
                </div>
              );
            })}
          </div>

          {/* Interactive Demo Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStartDemoHit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Start Demo Hit' : 'ডেমো হিট শুরু করুন'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopDemo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Stop Demo' : 'বন্ধ করুন'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTriggerDemoOtp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Test OTP Auto-Fill' : 'ডেমো OTP টেস্ট'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerSlotFound()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Test Slot Found' : 'ডেমো স্লট টেস্ট'}</span>
            </button>

            <button
              type="button"
              onClick={handleSimulateServerUpdate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2 text-xs font-bold text-cyan-700 dark:text-cyan-300 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Test Server Auto-Heal' : 'সার্ভার অটো-সমাধান টেস্ট'}</span>
            </button>

            {stage !== 'idle' && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ml-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Reset' : 'রিসেট'}</span>
              </button>
            )}
          </div>

          {/* Demo Slot Found & Payment Confirmation Preview */}
          {(stage === 'payment' || stage === 'confirmed') && foundSlot && (
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                stage === 'confirmed'
                  ? 'border-emerald-500/50 bg-emerald-500/10'
                  : 'border-amber-500/50 bg-amber-500/10'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-50">
                  {stage === 'confirmed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <CreditCard className="h-4 w-4 text-amber-500" />
                  )}
                  <span>
                    {stage === 'confirmed'
                      ? lang === 'en'
                        ? `Demo Slot Confirmed: ${foundSlot.date} (${foundSlot.timeSlot})`
                        : `ডেমো স্লট কনফার্ম সম্পন্ন: ${foundSlot.date} (${foundSlot.timeSlot})`
                      : lang === 'en'
                      ? `Demo Slot Open on ${foundSlot.date} (${foundSlot.timeSlot}) — Payment Ready!`
                      : `${foundSlot.date} (${foundSlot.timeSlot}) তারিখে ডেমো স্লট পাওয়া গেছে — পেমেন্ট প্রস্তুত!`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {stage === 'confirmed'
                    ? lang === 'en'
                      ? 'This simulates the complete end-to-end auto-booking flow. No real IVAC appointment was charged.'
                      : 'এটি সম্পূর্ণ অটো-বুকিং প্রক্রিয়ার ডেমো প্রিভিউ। এতে কোনো আসল টাকা কাটা বা আসল আবেদন হয়নি।'
                    : lang === 'en'
                    ? 'Click below to test automated bKash OTP payment confirmation in sandbox mode.'
                    : 'স্যান্ডবক্স মোডে অটোমেটেড বিকাশ OTP পেমেন্ট কনফার্মেশন টেস্ট করতে নিচে ক্লিক করুন।'}
                </p>
              </div>

              {stage === 'payment' && (
                <button
                  type="button"
                  onClick={handleConfirmDemoPayment}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Confirm Demo Payment' : 'ডেমো পেমেন্ট কনফার্ম'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Full Interactive Date Booking Demo Test Checker (identical to full app) */}
      <DateDemoChecker
        lang={lang}
        demoProfile={demoProfile}
        onLog={appendLog}
        onOpenSlotForPayment={(date, timeSlot) => handleTriggerSlotFound(date, timeSlot)}
        onTriggerServerUpdate={handleSimulateServerUpdate}
      />

      {/* Live Demo Activity Log */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Activity className="h-4 w-4 text-emerald-500" />
            <span>{lang === 'en' ? 'Live Demo Test Activity Log' : 'ডেমো টেস্ট লাইভ লগ'}</span>
          </div>
          <button
            type="button"
            onClick={() => setLogs([])}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{lang === 'en' ? 'Clear' : 'পরিষ্কার'}</span>
          </button>
        </div>

        <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17] divide-y divide-slate-200/70 dark:divide-slate-800/80 text-[11.5px] font-mono">
          {logs.length === 0 ? (
            <div className="p-3 text-center text-slate-500">
              {lang === 'en' ? 'Run any demo test above to see live output.' : 'লাইভ আউটপুট দেখতে উপরে যেকোনো ডেমো টেস্ট চালান।'}
            </div>
          ) : (
            logs.map((row) => (
              <div key={row.id} className="px-3 py-2 flex items-start gap-2.5">
                <span className="text-slate-400 shrink-0 tabular-nums">{row.time}</span>
                <span
                  className={
                    row.level === 'slot' || row.level === 'payment' || row.level === 'success'
                      ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                      : row.level === 'sync'
                      ? 'text-cyan-700 dark:text-cyan-300'
                      : row.level === 'warn'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }
                >
                  {lang === 'en' ? row.en : row.bn}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Locked Live Features Footer Note */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>
              {lang === 'en'
                ? 'Live IVAC Date Hit, Real PDF Upload, Android OTP Bridge & Vault unlock after Admin approval.'
                : 'আসল PDF আপলোড, লাইভ ডেট হিট, Android OTP Bridge এবং ভল্ট অ্যাডমিন অনুমোদনের পর আনলক হবে।'}
            </span>
          </span>
          <button
            type="button"
            onClick={onBackToApproval}
            className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {lang === 'en' ? 'Go to Subscription & Trial →' : 'সাবস্ক্রিপশন ও ট্রায়াল পেজে যান →'}
          </button>
        </div>
      </section>
    </div>
  );
}
