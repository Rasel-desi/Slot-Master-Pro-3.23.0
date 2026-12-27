import {
  BellRing,
  CheckCircle2,
  Download,
  FlaskConical,
  Pause,
  Play,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../data/ivacCatalog';
import type {
  DateServerSyncStatus,
  Language,
  LogEntry,
  ProfileSettings,
  RoundRobinState,
} from '../types';
import {DateDemoChecker} from './DateDemoChecker';

interface DemoServicesPanelProps {
  lang: Language;
  demoProfile: ProfileSettings;
  demoState: RoundRobinState;
  serverSync: DateServerSyncStatus;
  logs: LogEntry[];
  onUpdateDemoProfile: (next: ProfileSettings) => void;
  onStartDemo: () => void;
  onPauseResumeDemo: () => void;
  onStopDemo: () => void;
  onTriggerOtpAlert: () => void;
  onTriggerSlotFound: (dateOverride?: string, timeSlotOverride?: string) => void;
  onTestConfirmPayment: () => void;
  onSimulateServerUpdate: () => void;
  onDownloadDemoSlip: (profile: ProfileSettings) => void;
  onPrintDemoSlip?: (profile: ProfileSettings) => void;
  onClearDemoLogs: () => void;
  onLog: (
    level: LogEntry['level'],
    en: string,
    bn: string
  ) => void;
}

const DEMO_STAGE_ORDER = [
  'login',
  'mission',
  'upload',
  'otp',
  'slot',
  'payment',
  'confirmed',
] as const;

export function DemoServicesPanel({
  lang,
  demoProfile,
  demoState,
  serverSync,
  logs,
  onUpdateDemoProfile,
  onStartDemo,
  onPauseResumeDemo,
  onStopDemo,
  onTriggerOtpAlert,
  onTriggerSlotFound,
  onTestConfirmPayment,
  onSimulateServerUpdate,
  onDownloadDemoSlip,
  onPrintDemoSlip,
  onClearDemoLogs,
  onLog,
}: DemoServicesPanelProps) {
  const t = COPY[lang];
  const selectedMission =
    IVAC_MISSIONS.find((m) => m.id === demoProfile.missionId) || IVAC_MISSIONS[0];
  const isRunning = demoState.status === 'running';
  const isPaused = demoState.status === 'paused';
  const currentStageIndex = DEMO_STAGE_ORDER.indexOf(
    demoState.stage as (typeof DEMO_STAGE_ORDER)[number]
  );

  const demoLogs = logs
    .filter(
      (entry) =>
        entry.profileId === demoProfile.id ||
        /\[Demo|\[ডেমো|demo|ডেমো/i.test(entry.messageEn) ||
        /\[Demo|\[ডেমো|demo|ডেমো/i.test(entry.messageBn)
    )
    .slice(0, 60);

  const handleDemoMissionChange = (missionId: string) => {
    const mission = IVAC_MISSIONS.find((m) => m.id === missionId) || IVAC_MISSIONS[0];
    onUpdateDemoProfile({
      ...demoProfile,
      missionId: mission.id,
      centerId: mission.centers[0]?.id || '',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-violet-500/40 bg-white dark:bg-[#0D1624] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-500/35 text-violet-600 dark:text-violet-300">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg md:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {lang === 'en'
                ? 'Demo Test Sandbox & Simulation Lab'
                : 'ডেমো টেস্ট স্যান্ডবক্স ও সিমুলেশন ল্যাব'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'All demo tests, simulated slot checks, sound/OTP alert checks, and server-update tests run strictly inside this isolated lab — your real profiles stay 100% clean and untouched.'
                : 'সব ধরনের ডেমো টেস্ট, ডেট বুকিং ডেমো চেক, সাউন্ড/OTP অ্যালার্ট টেস্ট ও সার্ভার আপডেট সিমুলেশন শুধুমাত্র এই আলাদা ডেমো মেনুতে চলবে — আপনার আসল প্রোফাইল সম্পূর্ণ নিরাপদ ও পরিষ্কার থাকবে।'}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 shrink-0">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{lang === 'en' ? '100% Isolated Sandbox' : 'সম্পূর্ণ আলাদা ডেমো পরিবেশ'}</span>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Demo Runner + Date Demo Checker */}
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Demo Automation Simulator Card */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Demo Slot Booking Workflow Simulator'
                    : 'ডেমো স্লট বুকিং অটোমেশন সিমুলেটর'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'en'
                    ? 'Test full round-robin progression (Login · Mission · OTP · Slot · Payment) safely.'
                    : 'লগইন · মিশন · OTP · স্লট · পেমেন্ট — সম্পূর্ণ ধাপ নিরাপদে টেস্ট করে দেখুন।'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onStartDemo}
                  disabled={isRunning}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? 'Start Demo Hit' : 'ডেমো হিট শুরু করুন'}</span>
                </button>
                {(isRunning || isPaused) && (
                  <button
                    type="button"
                    onClick={onPauseResumeDemo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
                  >
                    <Pause className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isPaused
                        ? lang === 'en'
                          ? 'Resume'
                          : 'চালু করুন'
                        : lang === 'en'
                        ? 'Pause'
                        : 'পজ'}
                    </span>
                  </button>
                )}
                {(isRunning || isPaused || demoState.stage !== 'idle') && (
                  <button
                    type="button"
                    onClick={onStopDemo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
                  >
                    <Square className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'en' ? 'Reset' : 'রিসেট'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sandbox Mission / Center / Visa / Payment selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Demo Mission' : 'ডেমো মিশন'}
                </span>
                <select
                  value={demoProfile.missionId}
                  onChange={(e) => handleDemoMissionChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  {IVAC_MISSIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'en' ? m.nameEn : m.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Demo Center' : 'ডেমো সেন্টার'}
                </span>
                <select
                  value={demoProfile.centerId}
                  onChange={(e) =>
                    onUpdateDemoProfile({...demoProfile, centerId: e.target.value})
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  {selectedMission.centers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'en' ? c.nameEn : c.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Visa Type' : 'ভিসা ক্যাটাগরি'}
                </span>
                <select
                  value={demoProfile.visaCategory}
                  onChange={(e) =>
                    onUpdateDemoProfile({...demoProfile, visaCategory: e.target.value})
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  {VISA_CATEGORIES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {lang === 'en' ? v.nameEn : v.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Payment Method' : 'পেমেন্ট মেথড'}
                </span>
                <select
                  value={demoProfile.paymentProvider}
                  onChange={(e) =>
                    onUpdateDemoProfile({
                      ...demoProfile,
                      paymentProvider: e.target.value as ProfileSettings['paymentProvider'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  {PAYMENT_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {lang === 'en' ? p.nameEn : p.nameBn}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Live Demo Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Status' : 'অবস্থা'}
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-900 dark:text-slate-100 capitalize">
                  {demoState.status}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Stage' : 'ধাপ'}
                </div>
                <div className="mt-0.5 text-xs font-bold text-violet-700 dark:text-violet-300 capitalize">
                  {demoState.stage}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Attempts' : 'চেষ্টা'}
                </div>
                <div className="mt-0.5 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {demoState.attempts}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Active Date' : 'বর্তমান তারিখ'}
                </div>
                <div className="mt-0.5 text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300 truncate">
                  {demoState.foundDate || demoState.currentDate || '—'}
                </div>
              </div>
            </div>

            {/* Stage Progress Bar */}
            <div className="grid grid-cols-7 gap-1 pt-1">
              {DEMO_STAGE_ORDER.map((stageKey, idx) => {
                const done = currentStageIndex > idx || demoState.stage === 'confirmed';
                const current = currentStageIndex === idx;
                return (
                  <div
                    key={stageKey}
                    className={`rounded-md px-1.5 py-1.5 text-center text-[10px] font-semibold capitalize truncate border ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : current
                        ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {stageKey}
                  </div>
                );
              })}
            </div>

            {/* Demo Slot Found / Confirmed Slip Preview */}
            {(demoState.foundDate || demoProfile.lastConfirmed) && (
              <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>
                      {demoState.stage === 'confirmed' || demoProfile.lastConfirmed
                        ? lang === 'en'
                          ? 'Demo Booking Confirmed — Sample Slip Ready'
                          : 'ডেমো বুকিং সম্পন্ন — স্যাম্পল স্লিপ প্রস্তুত'
                        : lang === 'en'
                        ? `Demo Slot Found: ${demoState.foundDate} (${demoState.foundTimeSlot || '10:30'})`
                        : `ডেমো স্লট পাওয়া গেছে: ${demoState.foundDate} (${demoState.foundTimeSlot || '10:30'})`}
                    </span>
                  </div>
                  {demoProfile.lastConfirmed && (
                    <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {demoProfile.lastConfirmed.refId} · {demoProfile.lastConfirmed.date} ·{' '}
                      {demoProfile.lastConfirmed.paymentProvider.toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {demoState.stage !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={onTestConfirmPayment}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'en' ? 'Confirm Demo Payment' : 'ডেমো পেমেন্ট কনফার্ম'}
                      </span>
                    </button>
                  )}
                  {demoProfile.lastConfirmed && (
                    <>
                      <button
                        type="button"
                        onClick={() => onDownloadDemoSlip(demoProfile)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{lang === 'en' ? 'Demo Slip' : 'ডেমো স্লিপ'}</span>
                      </button>
                      {onPrintDemoSlip && (
                        <button
                          type="button"
                          onClick={() => onPrintDemoSlip(demoProfile)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 2. Date Booking Demo Test Checking Panel */}
          <DateDemoChecker
            lang={lang}
            demoProfile={demoProfile}
            onLog={(level, en, bn) => onLog(level, en, bn)}
            onOpenSlotForPayment={(date, timeSlot) => onTriggerSlotFound(date, timeSlot)}
            onTriggerServerUpdate={onSimulateServerUpdate}
          />
        </div>

        {/* Right 5 Cols: Quick Alert/Server Simulators + Demo Activity Log */}
        <aside className="xl:col-span-5 space-y-6">
          {/* 3. Quick Sound, Alert & Server-Update Demo Triggers */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-violet-500 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en'
                  ? 'Demo Alert & Server Update Simulators'
                  : 'ডেমো অ্যালার্ট ও সার্ভার আপডেট টেস্ট'}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onTriggerOtpAlert}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer transition-colors"
              >
                <Smartphone className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                <span className="truncate">{t.testOtp}</span>
              </button>

              <button
                type="button"
                onClick={() => onTriggerSlotFound()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.testSlot}</span>
              </button>

              <button
                type="button"
                onClick={onTestConfirmPayment}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.testPayConfirm}</span>
              </button>

              <button
                type="button"
                onClick={onSimulateServerUpdate}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 px-3 py-2.5 text-xs font-semibold text-violet-700 dark:text-violet-300 cursor-pointer transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {lang === 'en' ? 'Simulate Server Update' : 'সার্ভার আপডেট টেস্ট'}
                </span>
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] px-3 py-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>{serverSync.endpointRevision}</span>
                </span>
                <span className="tabular-nums">
                  {lang === 'en' ? 'Auto-Heals:' : 'অটো-সমাধান:'} {serverSync.totalAutoHeals}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {lang === 'en' ? serverSync.lastNoteEn : serverSync.lastNoteBn}
              </p>
            </div>
          </section>

          {/* 4. Demo Activity Log */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] flex flex-col h-[460px]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Demo Test Activity Log' : 'ডেমো টেস্ট লাইভ লগ'}
                <span className="ml-2 text-xs font-mono font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                  {demoLogs.length}
                </span>
              </h3>
              <button
                type="button"
                onClick={onClearDemoLogs}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>{t.clearLog}</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 px-4">
              {demoLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 space-y-2">
                  <FlaskConical className="h-6 w-6 text-violet-400" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'en'
                      ? 'Run any demo simulation or alert test to inspect real-time sandbox logs here.'
                      : 'লাইভ ডেমো আউটপুট দেখতে বাম পাশের যেকোনো ডেমো টেস্ট বা অ্যালার্ট বাটন চাপুন।'}
                  </p>
                </div>
              ) : (
                demoLogs.map((entry) => (
                  <div key={entry.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      <span className="uppercase font-bold text-violet-600 dark:text-violet-400">
                        {entry.level}
                      </span>
                      <span className="tabular-nums">{entry.timestamp}</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                      {lang === 'en' ? entry.messageEn : entry.messageBn}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
