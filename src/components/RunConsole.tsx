import {
  Play,
  Pause,
  Square,
  FileText,
  CreditCard,
  CheckCircle2,
  Volume2,
  Trash2,
  Download,
  RefreshCw,
  BellRing,
  Smartphone,
  ShieldCheck,
  SlidersHorizontal,
  Layers,
  Plus,
  Zap,
  CheckSquare,
  Square as UncheckedSquare,
  Webhook,
  Share2,
  ReceiptText,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import {DateDemoChecker} from './DateDemoChecker';
import {ApplicantDetailsCard} from './ApplicantDetailsCard';
import {ScheduleTimerBar} from './ScheduleTimerBar';
import type {
  AutomationStage,
  DateServerSyncStatus,
  Language,
  LogEntry,
  ProfileSettings,
  RoundRobinState,
  ScheduleConfig,
  VaultCredential,
} from '../types';

interface RunConsoleProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  serverSync: DateServerSyncStatus;
  logs: LogEntry[];
  linkedCredential: VaultCredential | null;
  onSelectProfile: (id: string) => void;
  onToggleSelectProfile: (id: string) => void;
  onSelectAllProfiles: () => void;
  onClearSelectedProfiles: () => void;
  onStartSelected: () => void;
  onPauseSelected: () => void;
  onStopSelected: () => void;
  onPauseAllRunning: () => void;
  onStopAllRunning: () => void;
  onStartProfile: (profileId: string) => void;
  onPauseResumeProfile: (profileId: string) => void;
  onStopProfile: (profileId: string) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onShareSlip: (profile: ProfileSettings) => void;
  onAddProfile: () => void;
  onSimulateServerUpdate: () => void;
  onStart: () => void;
  onPauseResume: () => void;
  onStop: () => void;
  onTriggerOtpAlert: () => void;
  onTriggerSlotFound: (dateOverride?: string, timeSlotOverride?: string) => void;
  onTriggerPdfRetry: () => void;
  onProceedToPayment: () => void;
  onAutoFillPaymentPin: () => void;
  onAutoFillPaymentOtp: () => void;
  onConfirmPayment: () => void;
  onClearLogs: () => void;
  onOpenProfiles: () => void;
  onOpenVault: () => void;
  onOpenAudioSettings: () => void;
  onOpenWebhookSettings: () => void;
  schedule: ScheduleConfig;
  onScheduleChange: (next: ScheduleConfig) => void;
  onLog: (level: LogEntry['level'], en: string, bn: string) => void;
}

const STAGE_ORDER: AutomationStage[] = [
  'login',
  'mission',
  'upload',
  'otp',
  'slot',
  'payment',
  'confirmed',
];

function getStageVisuals(stage: AutomationStage, status: RoundRobinState['status']) {
  const isLoginGroup =
    stage === 'login' || stage === 'mission' || stage === 'upload' || stage === 'otp';
  const isSlot = stage === 'slot';
  const isPayment = stage === 'payment';
  const isConfirmed = stage === 'confirmed' || status === 'completed';

  if (isPayment) {
    return {
      group: 'payment' as const,
      pulseClass: 'runner-pulse-payment',
      cardBorder:
        'border-amber-500/80 dark:border-amber-400/75 bg-amber-500/[0.06] dark:bg-amber-500/[0.09]',
      dotColor: 'bg-amber-500 dark:bg-amber-400',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-orange-500',
      flashColor: 'rgba(245, 158, 11, 0.22)',
      shouldPulse: status !== 'stopped',
    };
  }
  if (isSlot) {
    return {
      group: 'slot' as const,
      pulseClass: 'runner-pulse-slot',
      cardBorder:
        'border-emerald-500/80 dark:border-emerald-400/75 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.11]',
      dotColor: 'bg-emerald-500 dark:bg-emerald-400',
      pingColor: 'bg-emerald-400',
      badgeText: 'text-emerald-700 dark:text-emerald-300',
      barColor: 'from-emerald-500 to-teal-400',
      flashColor: 'rgba(16, 185, 129, 0.22)',
      shouldPulse: status === 'running',
    };
  }
  if (isLoginGroup) {
    return {
      group: 'login' as const,
      pulseClass: 'runner-pulse-login',
      cardBorder:
        'border-sky-500/75 dark:border-sky-400/70 bg-sky-500/[0.06] dark:bg-sky-500/[0.1]',
      dotColor: 'bg-sky-500 dark:bg-sky-400',
      pingColor: 'bg-sky-400',
      badgeText: 'text-sky-700 dark:text-sky-300',
      barColor: 'from-sky-500 to-cyan-400',
      flashColor: 'rgba(56, 189, 248, 0.22)',
      shouldPulse: status === 'running',
    };
  }
  if (isConfirmed) {
    return {
      group: 'confirmed' as const,
      pulseClass: '',
      cardBorder:
        'border-cyan-500/70 dark:border-cyan-400/65 bg-cyan-500/[0.06] dark:bg-cyan-500/[0.09]',
      dotColor: 'bg-cyan-500 dark:bg-cyan-400',
      pingColor: 'bg-cyan-400',
      badgeText: 'text-cyan-700 dark:text-cyan-300',
      barColor: 'from-emerald-400 to-cyan-400',
      flashColor: 'rgba(34, 211, 238, 0.18)',
      shouldPulse: false,
    };
  }
  return {
    group: 'idle' as const,
    pulseClass: '',
    cardBorder:
      'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] hover:border-slate-300 dark:hover:border-slate-700',
    dotColor: 'bg-slate-400 dark:bg-slate-600',
    pingColor: 'bg-slate-400',
    badgeText: 'text-slate-500 dark:text-slate-400',
    barColor: 'from-slate-300 to-slate-400 dark:from-slate-700 dark:to-slate-600',
    flashColor: 'rgba(148, 163, 184, 0.08)',
    shouldPulse: false,
  };
}

export function RunConsole({
  lang,
  profiles,
  activeProfile,
  profileStates,
  selectedProfileIds,
  serverSync,
  logs,
  linkedCredential,
  onSelectProfile,
  onToggleSelectProfile,
  onSelectAllProfiles,
  onClearSelectedProfiles,
  onStartSelected,
  onPauseSelected,
  onStopSelected,
  onPauseAllRunning,
  onStopAllRunning,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onDownloadSlip,
  onShareSlip,
  onAddProfile,
  onSimulateServerUpdate,
  onStart,
  onPauseResume,
  onStop,
  onTriggerOtpAlert,
  onTriggerSlotFound,
  onTriggerPdfRetry,
  onProceedToPayment,
  onAutoFillPaymentPin,
  onAutoFillPaymentOtp,
  onConfirmPayment,
  onClearLogs,
  onOpenProfiles,
  onOpenVault,
  onOpenAudioSettings,
  onOpenWebhookSettings,
  schedule,
  onScheduleChange,
  onLog,
}: RunConsoleProps) {
  const t = COPY[lang];
  const [logFilter, setLogFilter] = useState<
    'all' | 'sync' | 'otp' | 'slot' | 'upload' | 'payment' | 'error'
  >('all');

  const profile = activeProfile;
  const state = profileStates[profile.id] || {
    stage: 'idle' as AutomationStage,
    status: 'idle' as const,
    attempts: 0,
    cycle: 1,
    nextInSec: profile.retryIntervalSec,
    currentDate: null,
    currentDateAttempt: 0,
    foundDate: null,
    foundTimeSlot: null,
    loginOtp: '',
    paymentOtp: '',
    turnstileStatus: 'waiting' as const,
    sessionTokenPreview: 'Manual check ready',
    paymentStep: 'idle' as const,
    lastError: null,
    serverVersion: serverSync.schemaVersion,
    autoHealedCount: 0,
  };

  const runningCount = useMemo(
    () => profiles.filter((p) => profileStates[p.id]?.status === 'running').length,
    [profiles, profileStates]
  );

  const mission = IVAC_MISSIONS.find((m) => m.id === profile.missionId) || IVAC_MISSIONS[0];
  const center = mission.centers.find((c) => c.id === profile.centerId) || mission.centers[0];
  const paymentMeta = PAYMENT_PROVIDERS.find((p) => p.id === profile.paymentProvider);

  const stageLabelMap: Record<AutomationStage, string> = {
    idle: t.stageIdle,
    login: t.stageLogin,
    mission: t.stageMission,
    upload: t.stageUpload,
    otp: t.stageOtp,
    slot: t.stageSlot,
    payment: t.stagePayment,
    confirmed: t.stageConfirmed,
  };

  const activeStageIndex = STAGE_ORDER.indexOf(state.stage);
  const completedSegments =
    state.stage === 'confirmed'
      ? 10
      : activeStageIndex >= 0
      ? Math.min(10, Math.max(1, Math.round(((activeStageIndex + 1) / STAGE_ORDER.length) * 10)))
      : 0;

  const uploadedPdfCount = profile.webfiles.filter((w) => w.status === 'uploaded').length;
  const queuedPdfCount = profile.webfiles.filter((w) => Boolean(w.fileName)).length;
  const failedPdfCount = profile.webfiles.filter((w) => w.status === 'failed').length;

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs;
    return logs.filter((l) => l.level === logFilter);
  }, [logs, logFilter]);

  const exportLogs = () => {
    const content = logs
      .map(
        (l) =>
          `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.profileLabel}] ${
            lang === 'en' ? l.messageEn : l.messageBn
          }`
      )
      .join('\n');
    const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slot-master-log.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isRunning = state.status === 'running';
  const isPaused = state.status === 'paused';

  const statusText =
    state.status === 'running'
      ? lang === 'en'
        ? 'RUNNING'
        : 'চলছে'
      : state.status === 'paused'
      ? lang === 'en'
        ? 'PAUSED'
        : 'পজ করা'
      : state.status === 'completed'
      ? lang === 'en'
        ? 'CONFIRMED'
        : 'সম্পন্ন'
      : state.status === 'stopped'
      ? lang === 'en'
        ? 'STOPPED'
        : 'বন্ধ'
      : lang === 'en'
      ? 'IDLE'
      : 'প্রস্তুত';

  const syncLabel =
    serverSync.state === 'update_detected'
      ? lang === 'en'
        ? 'Update detected'
        : 'আপডেট ধরা পড়েছে'
      : serverSync.state === 'adapting'
      ? lang === 'en'
        ? 'Auto-resolving...'
        : 'অটো-সমাধান হচ্ছে...'
      : serverSync.state === 'resolved'
      ? lang === 'en'
        ? 'Auto-resolved'
        : 'সমাধান সম্পন্ন'
      : lang === 'en'
      ? 'Synced'
      : 'সিঙ্ক আছে';

  return (
    <div className="space-y-5">
      {/* Multi-Profile Parallel Date Runner Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="h-4 w-4 text-emerald-500 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {lang === 'en'
                ? 'Parallel Multi-Profile Date Runner'
                : 'একাধিক প্রোফাইল একসঙ্গে ডেট হিট'}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              · {runningCount}/{profiles.length}{' '}
              {lang === 'en' ? 'running' : 'চলছে'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={
                selectedProfileIds.length === profiles.length
                  ? onClearSelectedProfiles
                  : onSelectAllProfiles
              }
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {selectedProfileIds.length === profiles.length
                ? lang === 'en'
                  ? 'Clear'
                  : 'বাতিল'
                : lang === 'en'
                ? 'Select All'
                : 'সব নির্বাচন'}
            </button>
            <button
              type="button"
              onClick={onStartSelected}
              disabled={selectedProfileIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {lang === 'en'
                  ? `Start (${selectedProfileIds.length})`
                  : `স্টার্ট (${selectedProfileIds.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={onPauseSelected}
              disabled={selectedProfileIds.length === 0}
              title={lang === 'en' ? 'Pause selected profiles' : 'নির্বাচিত প্রোফাইল পজ করুন'}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/12 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Pause' : 'পজ'}</span>
            </button>
            <button
              type="button"
              onClick={onStopSelected}
              disabled={selectedProfileIds.length === 0}
              title={lang === 'en' ? 'Stop selected profiles' : 'নির্বাচিত প্রোফাইল বন্ধ করুন'}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Stop' : 'স্টপ'}</span>
            </button>
            <button
              type="button"
              onClick={onPauseAllRunning}
              disabled={runningCount === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? 'Pause All' : 'সব পজ'}</span>
            </button>
            <button
              type="button"
              onClick={onStopAllRunning}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? 'Stop All' : 'সব স্টপ'}</span>
            </button>
            <button
              type="button"
              onClick={onAddProfile}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              title={t.addProfile}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{lang === 'en' ? 'Add' : 'যোগ'}</span>
            </button>
          </div>
        </div>

        {/* Cron-Style Scheduling Timer */}
        <ScheduleTimerBar
          lang={lang}
          schedule={schedule}
          selectedCount={selectedProfileIds.length}
          totalProfiles={profiles.length}
          onScheduleChange={onScheduleChange}
        />

        {/* Selectable Parallel Profile Tiles with Stage Pulse & Transition Animations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {profiles.map((p) => {
            const pState = profileStates[p.id];
            const isSelected = selectedProfileIds.includes(p.id);
            const isActiveView = p.id === profile.id;
            const pStatus = pState?.status || 'idle';
            const pStage = pState?.stage || 'idle';
            const visuals = getStageVisuals(pStage, pStatus);
            const stageIdx = STAGE_ORDER.indexOf(pStage);
            const stagePct =
              pStage === 'confirmed'
                ? 100
                : stageIdx >= 0
                ? Math.round(((stageIdx + 1) / STAGE_ORDER.length) * 100)
                : 0;
            const statusColor =
              pStatus === 'running'
                ? 'text-emerald-600 dark:text-emerald-400'
                : pStatus === 'paused'
                ? 'text-amber-600 dark:text-amber-400'
                : pStatus === 'completed'
                ? 'text-cyan-600 dark:text-cyan-400'
                : pStatus === 'stopped'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400';

            const compactStageText =
              pStage === 'payment'
                ? lang === 'en'
                  ? 'Payment'
                  : 'পেমেন্ট'
                : pStage === 'slot'
                ? lang === 'en'
                  ? 'Slot check'
                  : 'স্লট চেক'
                : pStage === 'confirmed'
                ? lang === 'en'
                  ? 'Confirmed'
                  : 'সম্পন্ন'
                : pStage === 'idle'
                ? lang === 'en'
                  ? 'Ready'
                  : 'প্রস্তুত'
                : lang === 'en'
                ? stageLabelMap[pStage]
                : stageLabelMap[pStage];

            const cardHighlightClass =
              visuals.shouldPulse
                ? `${visuals.cardBorder} ${visuals.pulseClass}`
                : isActiveView
                ? 'border-emerald-500 bg-emerald-500/8 dark:bg-emerald-500/12'
                : visuals.cardBorder;

            return (
              <motion.div
                key={p.id}
                layout
                onClick={() => onSelectProfile(p.id)}
                whileTap={{scale: 0.99}}
                transition={{layout: {duration: 0.25, ease: 'easeOut'}}}
                className={`relative overflow-hidden rounded-lg border p-3 transition-[border-color,background-color,box-shadow] duration-500 ease-out cursor-pointer flex items-start gap-2.5 ${cardHighlightClass} ${
                  isActiveView
                    ? visuals.group === 'payment'
                      ? 'ring-1 ring-amber-400/55 dark:ring-amber-400/45'
                      : visuals.group === 'login'
                      ? 'ring-1 ring-sky-400/55 dark:ring-sky-400/45'
                      : 'ring-1 ring-emerald-500/40 dark:ring-emerald-400/35'
                    : ''
                }`}
              >
                {/* One-shot transition shimmer when stage switches between login, slot, payment */}
                <AnimatePresence mode="popLayout">
                  {pStage !== 'idle' && (
                    <motion.span
                      key={`${p.id}-${visuals.group}`}
                      aria-hidden="true"
                      initial={{opacity: 0.75, scale: 0.92}}
                      animate={{opacity: 0, scale: 1.06}}
                      exit={{opacity: 0}}
                      transition={{duration: 0.65, ease: 'easeOut'}}
                      className="pointer-events-none absolute inset-0 rounded-lg"
                      style={{
                        background: `radial-gradient(circle at 20% 25%, ${visuals.flashColor}, transparent 72%)`,
                      }}
                    />
                  )}
                </AnimatePresence>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelectProfile(p.id);
                  }}
                  aria-label={`Select ${p.label}`}
                  className="relative z-10 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
                >
                  {isSelected ? (
                    <CheckSquare className="h-4 w-4" />
                  ) : (
                    <UncheckedSquare className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                  )}
                </button>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                        {visuals.shouldPulse && (
                          <span
                            className={`stage-dot-ping absolute inline-flex h-full w-full rounded-full ${visuals.pingColor}`}
                          />
                        )}
                        <span
                          className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${visuals.dotColor}`}
                        />
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {p.label}
                      </span>
                    </div>
                    <span className={`text-[10px] font-mono font-bold uppercase shrink-0 ${statusColor}`}>
                      {pStatus}
                    </span>
                  </div>

                  {/* Animated stage label */}
                  <div className="mt-1 flex items-center justify-between gap-2 min-h-[16px]">
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={pStage}
                        initial={{opacity: 0, y: 4}}
                        animate={{opacity: 1, y: 0}}
                        exit={{opacity: 0, y: -4}}
                        transition={{duration: 0.22, ease: 'easeOut'}}
                        className={`text-[11px] font-semibold truncate transition-colors duration-300 ${visuals.badgeText}`}
                      >
                        {compactStageText}
                      </motion.span>
                    </AnimatePresence>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {pState?.attempts || 0} {lang === 'en' ? 'hits' : 'হিট'}
                    </span>
                  </div>

                  <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                    {pState?.currentDate || p.preferredDates[0] || '—'}
                    {(pState?.autoHealedCount || 0) > 0 ? ` · ${pState?.autoHealedCount} sync` : ''}
                  </div>

                  {/* Mini 7-Step Working Stage Strip */}
                  <div className="mt-2 flex items-center gap-0.5" title={compactStageText}>
                    {STAGE_ORDER.map((st, idx) => {
                      const done =
                        pStage === 'confirmed' || (stageIdx >= 0 && idx < stageIdx);
                      const current = pStage === st;
                      return (
                        <span
                          key={st}
                          title={stageLabelMap[st]}
                          className={`h-1.5 flex-1 rounded-full transition-colors ${
                            done
                              ? 'bg-emerald-500'
                              : current
                              ? pStage === 'payment'
                                ? 'bg-amber-500'
                                : pStage === 'login'
                                ? 'bg-sky-500'
                                : 'bg-cyan-400'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      );
                    })}
                  </div>

                  {/* Per-Profile Quick Start / Pause / Stop Controls */}
                  <div
                    className="mt-2 flex items-center justify-between gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartProfile(p.id)}
                        disabled={pStatus === 'running'}
                        title={lang === 'en' ? `Start ${p.label}` : `${p.label} স্টার্ট`}
                        aria-label={`Start ${p.label}`}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-35 disabled:cursor-not-allowed px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        <Play className="h-2.5 w-2.5" />
                        <span>{lang === 'en' ? 'Start' : 'শুরু'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPauseResumeProfile(p.id)}
                        disabled={pStatus !== 'running' && pStatus !== 'paused'}
                        title={
                          pStatus === 'paused'
                            ? lang === 'en'
                              ? 'Resume'
                              : 'চালু'
                            : lang === 'en'
                            ? 'Pause'
                            : 'পজ'
                        }
                        aria-label={pStatus === 'paused' ? `Resume ${p.label}` : `Pause ${p.label}`}
                        className="inline-flex items-center justify-center rounded border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-35 disabled:cursor-not-allowed p-1 text-amber-700 dark:text-amber-300 cursor-pointer"
                      >
                        {pStatus === 'paused' ? (
                          <Play className="h-2.5 w-2.5" />
                        ) : (
                          <Pause className="h-2.5 w-2.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onStopProfile(p.id)}
                        disabled={pStatus !== 'running' && pStatus !== 'paused'}
                        title={lang === 'en' ? 'Stop' : 'বন্ধ'}
                        aria-label={`Stop ${p.label}`}
                        className="inline-flex items-center justify-center rounded border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-35 disabled:cursor-not-allowed p-1 text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        <Square className="h-2.5 w-2.5" />
                      </button>
                    </div>
                    <span className="text-[9px] font-mono text-slate-400">
                      {stageIdx >= 0 ? `${stageIdx + 1}/${STAGE_ORDER.length}` : `0/${STAGE_ORDER.length}`}
                    </span>
                  </div>

                  {/* Persistent Last Confirmed Status + Payment Slip Download/Share */}
                  {p.lastConfirmed && (
                    <div
                      className="mt-2 pt-2 border-t border-cyan-500/30 space-y-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 min-w-0">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {lang === 'en' ? 'Last:' : 'সর্বশেষ:'} {p.lastConfirmed.date} ·{' '}
                          {p.lastConfirmed.paymentProvider.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[9px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="truncate">{p.lastConfirmed.refId}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDownloadSlip(p)}
                            title={lang === 'en' ? 'Download Payment Slip' : 'পেমেন্ট স্লিপ ডাউনলোড'}
                            aria-label="Download Payment Slip"
                            className="inline-flex items-center gap-0.5 rounded border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                          >
                            <Download className="h-2.5 w-2.5" />
                            <span>{lang === 'en' ? 'Slip' : 'স্লিপ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onShareSlip(p)}
                            title={lang === 'en' ? 'Share Payment Slip' : 'পেমেন্ট স্লিপ শেয়ার'}
                            aria-label="Share Payment Slip"
                            className="inline-flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800 p-0.5 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Share2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Smooth bottom stage progress track */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-slate-200/70 dark:bg-slate-800/80">
                  <motion.div
                    initial={false}
                    animate={{width: `${stagePct}%`}}
                    transition={{duration: 0.45, ease: 'easeOut'}}
                    className={`h-full bg-gradient-to-r ${visuals.barColor}`}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Date Server Update Auto-Detect & Self-Heal Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs min-w-0">
          <Zap
            className={`h-4 w-4 shrink-0 ${
              serverSync.state === 'adapting' || serverSync.state === 'update_detected'
                ? 'text-amber-500'
                : 'text-cyan-500'
            }`}
          />
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Date Server Auto-Heal' : 'ডেট সার্ভার অটো-সমাধান'}
          </span>
          <span
            className={`font-mono font-semibold px-2 py-0.5 rounded border ${
              serverSync.state === 'adapting' || serverSync.state === 'update_detected'
                ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
            }`}
          >
            {syncLabel} · {serverSync.endpointRevision}
          </span>
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[440px]">
            {lang === 'en' ? serverSync.lastNoteEn : serverSync.lastNoteBn}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Heals:' : 'সমাধান:'} {serverSync.totalAutoHeals}
          </span>
          <button
            type="button"
            onClick={onSimulateServerUpdate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              {lang === 'en' ? 'Simulate Server Update' : 'সার্ভার আপডেট টেস্ট'}
            </span>
          </button>
        </div>
      </section>

      {/* Main Split: Active Profile Control Surface + Live Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* Stage Progress Panel with Smooth State Transitions */}
          {(() => {
            const activeVisuals = getStageVisuals(state.stage, state.status);
            return (
              <section
                className={`rounded-xl border bg-white dark:bg-[#0D1624] p-5 space-y-4 transition-[border-color,box-shadow] duration-500 ease-out ${
                  activeVisuals.shouldPulse
                    ? `${activeVisuals.pulseClass} ${
                        activeVisuals.group === 'payment'
                          ? 'border-amber-500/60 dark:border-amber-400/50'
                          : activeVisuals.group === 'slot'
                          ? 'border-emerald-500/60 dark:border-emerald-400/50'
                          : 'border-sky-500/60 dark:border-sky-400/50'
                      }`
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase inline-flex items-center gap-1.5">
                      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                        {activeVisuals.shouldPulse && (
                          <span
                            className={`stage-dot-ping absolute inline-flex h-full w-full rounded-full ${activeVisuals.pingColor}`}
                          />
                        )}
                        <span
                          className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${activeVisuals.dotColor}`}
                        />
                      </span>
                      {t.stage} · {profile.label}
                    </span>
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={`${profile.id}-${state.stage}`}
                        initial={{opacity: 0, y: 6}}
                        animate={{opacity: 1, y: 0}}
                        exit={{opacity: 0, y: -6}}
                        transition={{duration: 0.24, ease: 'easeOut'}}
                        className="text-base md:text-lg font-bold text-slate-900 dark:text-slate-50 truncate"
                      >
                        {stageLabelMap[state.stage]}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold px-2.5 py-1 rounded-md border transition-colors duration-300 ${
                      isRunning
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : isPaused
                        ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : state.status === 'completed'
                        ? 'border-cyan-500/40 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>

                <div className="grid grid-cols-10 gap-1.5" aria-label="Workflow progress">
                  {Array.from({length: 10}, (_, i) => {
                    const filled = i < completedSegments;
                    const activeTip = isRunning && i === completedSegments - 1;
                    return (
                      <div
                        key={i}
                        className={`h-2 rounded-sm transition-all duration-300 ease-out ${
                          filled
                            ? activeTip
                              ? 'bg-lime-400 dark:bg-lime-400 segment-active'
                              : `bg-gradient-to-r ${activeVisuals.barColor}`
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
                  <span>
                    {lang === 'en' ? mission.nameEn : mission.nameBn} ·{' '}
                    {lang === 'en' ? center.nameEn : center.nameBn}
                  </span>
                  <span className="font-mono tabular-nums">
                    {profile.phone || 'No phone'} ·{' '}
                    {lang === 'en' ? paymentMeta?.nameEn : paymentMeta?.nameBn}
                  </span>
                </div>
              </section>
            );
          })()}

          {/* Individual Profile Control Triad: Start/Running · Pause/Resume · Stop */}
          <section className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={isPaused ? onPauseResume : onStart}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3.5 text-sm font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
                isRunning
                  ? 'border-cyan-400 bg-cyan-500/18 text-cyan-800 dark:text-cyan-200'
                  : 'border-emerald-500 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <Play className="h-4 w-4 shrink-0" />
              <span>{isRunning ? t.btnRunning : t.btnStart}</span>
            </button>

            <button
              type="button"
              onClick={onPauseResume}
              disabled={!isRunning && !isPaused}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3.5 text-sm font-bold tracking-wide transition-all whitespace-nowrap ${
                isRunning || isPaused
                  ? 'border-amber-500 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 cursor-pointer'
                  : 'border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1320] text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              <Pause className="h-4 w-4 shrink-0" />
              <span>{isPaused ? t.btnResume : t.btnPause}</span>
            </button>

            <button
              type="button"
              onClick={onStop}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-rose-500 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-3.5 text-sm font-bold tracking-wide text-rose-700 dark:text-rose-300 transition-all cursor-pointer whitespace-nowrap"
            >
              <Square className="h-4 w-4 shrink-0" />
              <span>{t.btnStop}</span>
            </button>
          </section>

          {/* Webfiles PDF Status Row (0/4) */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.webfiles}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {uploadedPdfCount}/{queuedPdfCount || 4}
                {failedPdfCount > 0 ? ` · ${failedPdfCount} failed` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTriggerPdfRetry}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.testPdfRetry}</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={onOpenProfiles}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {lang === 'en' ? 'Manage 4 PDFs' : '৪টি PDF ম্যানেজ'}
              </button>
            </div>
          </section>

          {/* Compact Extracted Applicant Photo & Copy Icons */}
          {profile.extractedApplicant && (
            <ApplicantDetailsCard
              lang={lang}
              applicant={profile.extractedApplicant}
              variant="compact"
            />
          )}

          {/* 4-Column Tabular KPI Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: t.attempts,
                value: String(state.attempts),
                accent: 'text-emerald-600 dark:text-emerald-400',
              },
              {
                label: t.cycle,
                value: String(state.cycle),
                accent: 'text-cyan-600 dark:text-cyan-400',
              },
              {
                label: t.dates,
                value: String(profile.preferredDates.length),
                accent: 'text-rose-600 dark:text-rose-400',
              },
              {
                label: t.nextIn,
                value: `${state.nextInSec}s`,
                accent: 'text-amber-600 dark:text-amber-400',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 text-center"
              >
                <div className={`text-2xl font-bold font-mono tabular-nums ${kpi.accent}`}>
                  {kpi.value}
                </div>
                <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
              </div>
            ))}
          </section>

          {/* Live Round-Robin Date Monitor */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 space-y-3.5 text-xs md:text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{t.trying}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {state.currentDate
                  ? `${state.currentDate} (${state.currentDateAttempt}/${profile.maxAttemptsPerDate})`
                  : lang === 'en'
                  ? 'Waiting to start'
                  : 'শুরুর অপেক্ষায়'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                {t.available}
              </span>
              <p className="font-mono tabular-nums text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-right">
                {profile.preferredDates.length > 0
                  ? profile.preferredDates.join(', ')
                  : lang === 'en'
                  ? 'No dates selected'
                  : 'কোনো তারিখ নির্বাচিত নেই'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                {t.verification}
              </span>
              <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 truncate max-w-[300px]">
                {state.sessionTokenPreview}
              </span>
            </div>
          </section>

          {/* Date Booking Demo Test Checking Panel */}
          <DateDemoChecker
            lang={lang}
            activeProfile={profile}
            onLog={onLog}
            onOpenSlotForPayment={(date, timeSlot) => onTriggerSlotFound(date, timeSlot)}
            onTriggerServerUpdate={onSimulateServerUpdate}
          />

          {/* Slot Found & Payment Gateway Auto-OTP Panel */}
          <AnimatePresence>
            {(state.foundDate || state.stage === 'payment' || state.stage === 'confirmed') && (
              <motion.section
                key={`payment-${profile.id}`}
                initial={{opacity: 0, y: 12, scale: 0.985}}
                animate={{opacity: 1, y: 0, scale: 1}}
                exit={{opacity: 0, y: 8, scale: 0.985}}
                transition={{duration: 0.3, ease: 'easeOut'}}
                className={`rounded-xl border-2 p-5 space-y-4 transition-colors duration-500 ${
                  state.stage === 'confirmed'
                    ? 'border-cyan-500/60 bg-cyan-50/70 dark:bg-cyan-950/25'
                    : 'border-amber-500/70 bg-amber-50/70 dark:bg-amber-950/20 runner-pulse-payment'
                }`}
              >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-base">
                    {state.stage === 'confirmed' ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <CreditCard className="h-5 w-5" />
                    )}
                    <span>
                      {state.stage === 'confirmed' ? t.paymentComplete : t.slotFoundBanner}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {profile.label} · {state.foundDate} · {state.foundTimeSlot || '09:30 - 10:30'} ·{' '}
                    {lang === 'en' ? paymentMeta?.nameEn : paymentMeta?.nameBn}
                  </p>
                </div>
                {linkedCredential ? (
                  <span className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                    Vault: {linkedCredential.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenVault}
                    className="text-xs font-semibold text-amber-700 dark:text-amber-300 underline cursor-pointer"
                  >
                    {lang === 'en' ? 'Unlock / Link Vault PIN' : 'ভল্ট পিন লিংক করুন'}
                  </button>
                )}
              </div>

              {state.stage !== 'confirmed' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={onProceedToPayment}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    1. {t.proceedPayment}
                  </button>
                  <button
                    type="button"
                    onClick={onAutoFillPaymentPin}
                    className="rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-3 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                  >
                    2. {lang === 'en' ? 'Auto-Fill Saved PIN' : 'সেভ পিন ফিলাপ'}
                  </button>
                  <button
                    type="button"
                    onClick={onAutoFillPaymentOtp}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    3. {t.fillPaymentOtp}
                  </button>
                  <button
                    type="button"
                    onClick={onConfirmPayment}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
                  >
                    4. {t.confirmPayment}
                  </button>
                </div>
              )}

              {state.stage === 'confirmed' && profile.lastConfirmed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/40 bg-white/80 dark:bg-[#0D1624] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <ReceiptText className="h-4 w-4 text-cyan-500 shrink-0" />
                    <div className="text-xs min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {lang === 'en' ? 'Payment Slip Ready' : 'পেমেন্ট স্লিপ প্রস্তুত'} ·{' '}
                        <span className="font-mono text-cyan-600 dark:text-cyan-400">
                          {profile.lastConfirmed.refId}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                        {new Date(profile.lastConfirmed.confirmedAt).toLocaleString(
                          lang === 'bn' ? 'bn-BD' : 'en-US'
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDownloadSlip(profile)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Download Slip' : 'স্লিপ ডাউনলোড'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareSlip(profile)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Share Slip' : 'শেয়ার করুন'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>
                  PIN:{' '}
                  {state.paymentStep === 'pin_filled' ||
                  state.paymentStep === 'awaiting_otp' ||
                  state.paymentStep === 'paid'
                    ? '•••• (auto-filled)'
                    : '—'}
                </span>
                <span>Payment OTP: {state.paymentOtp ? state.paymentOtp : '—'}</span>
              </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Right Column: Live Activity Log & Quick Sound/Workflow Triggers */}
        <aside className="xl:col-span-5 space-y-5">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Volume2 className="h-4 w-4 text-emerald-500" />
                <span>{t.quickTriggers}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenWebhookSettings}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  <Webhook className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Webhooks' : 'ওয়েবহুক'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAudioSettings}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Customize' : 'কাস্টমাইজ'}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onTriggerOtpAlert}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                <span className="truncate">{t.testOtp}</span>
              </button>
              <button
                type="button"
                onClick={() => onTriggerSlotFound()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.testSlot}</span>
              </button>
              <button
                type="button"
                onClick={onConfirmPayment}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-2 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.testPayConfirm}</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] flex flex-col h-[500px]">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t.activityLog}
                  <span className="ml-2 text-xs font-mono font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredLogs.length}
                  </span>
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={exportLogs}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>{t.exportLog}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearLogs}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{t.clearLog}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(['all', 'sync', 'otp', 'slot', 'upload', 'payment', 'error'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLogFilter(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap transition-colors cursor-pointer ${
                      logFilter === cat
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat === 'all' ? t.allLogs : cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 font-mono text-xs">
              {filteredLogs.length === 0 ? (
                <p className="py-12 text-center font-sans text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Activity entries appear here when you start one or more profiles.'
                    : 'এক বা একাধিক প্রোফাইল স্টার্ট করলে প্রতিটি কাজের লগ এখানে দেখা যাবে।'}
                </p>
              ) : (
                filteredLogs.map((entry) => {
                  const color =
                    entry.level === 'error'
                      ? 'text-rose-600 dark:text-rose-400'
                      : entry.level === 'sync'
                      ? 'text-indigo-600 dark:text-indigo-300'
                      : entry.level === 'slot' || entry.level === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : entry.level === 'otp'
                      ? 'text-cyan-600 dark:text-cyan-400'
                      : entry.level === 'payment'
                      ? 'text-amber-600 dark:text-amber-400'
                      : entry.level === 'upload'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-600 dark:text-slate-300';

                  return (
                    <div
                      key={entry.id}
                      className="rounded-md px-2.5 py-1.5 bg-slate-50 dark:bg-[#070E17]/80 leading-relaxed"
                    >
                      <span className="text-slate-400 dark:text-slate-500 tabular-nums mr-2">
                        {entry.timestamp}
                      </span>
                      <span className={`font-semibold uppercase mr-1.5 ${color}`}>
                        [{entry.level}]
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 mr-1.5 font-semibold">
                        {entry.profileLabel}:
                      </span>
                      <span className="text-slate-800 dark:text-slate-200 font-sans">
                        {lang === 'en' ? entry.messageEn : entry.messageBn}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
