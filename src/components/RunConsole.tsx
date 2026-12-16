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
  Layers,
  Plus,
  Zap,
  CheckSquare,
  Square as UncheckedSquare,
  Share2,
  ReceiptText,
  Pencil,
  User,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import {DateDemoChecker} from './DateDemoChecker';
import {ApplicantDetailsCard} from './ApplicantDetailsCard';
import {ScheduleTimerBar} from './ScheduleTimerBar';
import {SlotSuccessAnalyticsChart} from './SlotSuccessAnalyticsChart';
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
  onConfirmPaymentForProfile: (profileId: string) => void;
  onClearLogs: () => void;
  onOpenProfiles: () => void;
  onEditProfile: (profileId: string) => void;
  onOpenVault: () => void;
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

function getStageVisuals(
  stage: AutomationStage,
  status: RoundRobinState['status'],
  hasPersistedConfirmed = false
) {
  const isLoginGroup =
    stage === 'login' || stage === 'mission' || stage === 'upload' || stage === 'otp';
  const isSlot = stage === 'slot';
  const isPayment = stage === 'payment';
  const isLiveConfirmed = stage === 'confirmed' || status === 'completed';
  const isPersistedConfirmed = hasPersistedConfirmed && status === 'idle' && stage === 'idle';

  if (isLiveConfirmed || isPersistedConfirmed) {
    return {
      group: 'confirmed' as const,
      pulseClass: isLiveConfirmed ? 'runner-pulse-confirmed' : '',
      cardBorder:
        'border-emerald-500/65 dark:border-emerald-400/55 bg-gradient-to-b from-emerald-50/70 via-white to-white dark:from-emerald-950/30 dark:via-[#0C1826] dark:to-[#0B1422] shadow-sm shadow-emerald-900/5 dark:shadow-black/30',
      dotColor: 'bg-emerald-500 dark:bg-emerald-400',
      pingColor: 'bg-emerald-400',
      badgeText: 'text-emerald-700 dark:text-emerald-300',
      barColor: 'from-emerald-500 to-green-400',
      flashColor: 'rgba(16, 185, 129, 0.14)',
      shouldPulse: isLiveConfirmed,
    };
  }
  if (isPayment) {
    return {
      group: 'payment' as const,
      pulseClass: 'runner-pulse-payment',
      cardBorder:
        'border-amber-400/70 dark:border-amber-500/50 bg-gradient-to-b from-amber-50/65 via-white to-white dark:from-amber-950/25 dark:via-[#0D1726] dark:to-[#0B1422]',
      dotColor: 'bg-amber-500 dark:bg-amber-400',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-orange-400',
      flashColor: 'rgba(245, 158, 11, 0.14)',
      shouldPulse: status !== 'stopped',
    };
  }
  if (isSlot) {
    return {
      group: 'slot' as const,
      pulseClass: 'runner-pulse-slot',
      cardBorder:
        'border-teal-400/70 dark:border-teal-500/50 bg-gradient-to-b from-teal-50/60 via-white to-white dark:from-teal-950/25 dark:via-[#0C1826] dark:to-[#0B1422]',
      dotColor: 'bg-teal-500 dark:bg-teal-400',
      pingColor: 'bg-teal-400',
      badgeText: 'text-teal-700 dark:text-teal-300',
      barColor: 'from-teal-500 to-cyan-400',
      flashColor: 'rgba(20, 184, 166, 0.14)',
      shouldPulse: status === 'running',
    };
  }
  if (isLoginGroup) {
    return {
      group: 'login' as const,
      pulseClass: 'runner-pulse-login',
      cardBorder:
        'border-sky-400/65 dark:border-sky-500/45 bg-gradient-to-b from-sky-50/60 via-white to-white dark:from-sky-950/25 dark:via-[#0C1726] dark:to-[#0B1422]',
      dotColor: 'bg-sky-500 dark:bg-sky-400',
      pingColor: 'bg-sky-400',
      badgeText: 'text-sky-700 dark:text-sky-300',
      barColor: 'from-sky-500 to-blue-400',
      flashColor: 'rgba(56, 189, 248, 0.14)',
      shouldPulse: status === 'running',
    };
  }
  return {
    group: 'idle' as const,
    pulseClass: '',
    cardBorder:
      'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0B1422] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-[#0E1A2C]',
    dotColor: 'bg-slate-400 dark:bg-slate-600',
    pingColor: 'bg-slate-400',
    badgeText: 'text-slate-500 dark:text-slate-400',
    barColor: 'from-slate-300 to-slate-400 dark:from-slate-700 dark:to-slate-600',
    flashColor: 'rgba(148, 163, 184, 0.06)',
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
  onConfirmPaymentForProfile,
  onClearLogs,
  onOpenProfiles,
  onEditProfile,
  onOpenVault,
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

  const confirmedCount = useMemo(
    () =>
      profiles.filter(
        (p) =>
          profileStates[p.id]?.status === 'completed' ||
          profileStates[p.id]?.stage === 'confirmed' ||
          Boolean(p.lastConfirmed)
      ).length,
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
            {confirmedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-green-500/50 bg-green-600 dark:bg-green-500 px-2.5 py-0.5 text-[11px] font-bold text-white dark:text-slate-950 shadow-xs shadow-green-500/25 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-white dark:bg-slate-950 shrink-0" />
                <span>
                  {confirmedCount}{' '}
                  {lang === 'en' ? 'Paid Confirmed' : 'পেমেন্ট কনফার্ম'}
                </span>
              </span>
            )}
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
              className="ctrl-btn-spin ctrl-btn-start inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 px-3.5 py-1.5 text-xs font-bold text-white dark:text-slate-950 shadow-sm shadow-emerald-600/25 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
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
              className="ctrl-btn-spin ctrl-btn-pause inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/55 px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/65 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5 fill-current" />
              <span>{lang === 'en' ? 'Pause' : 'পজ'}</span>
            </button>
            <button
              type="button"
              onClick={onStopSelected}
              disabled={selectedProfileIds.length === 0}
              title={lang === 'en' ? 'Stop selected profiles' : 'নির্বাচিত প্রোফাইল বন্ধ করুন'}
              className="ctrl-btn-spin ctrl-btn-stop inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/55 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/65 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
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

        {/* Selectable Parallel Profile Tiles with Photo, Main Name & Large Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {profiles.map((p) => {
            const pState = profileStates[p.id];
            const isSelected = selectedProfileIds.includes(p.id);
            const isActiveView = p.id === profile.id;
            const pStatus = pState?.status || 'idle';
            const pStage = pState?.stage || 'idle';
            const isPaymentConfirmed =
              pStatus === 'completed' ||
              pStage === 'confirmed' ||
              (Boolean(p.lastConfirmed) && pStatus === 'idle' && pStage === 'idle');
            const visuals = getStageVisuals(pStage, pStatus, Boolean(p.lastConfirmed));
            const stageIdx = STAGE_ORDER.indexOf(pStage);
            const stagePct =
              isPaymentConfirmed
                ? 100
                : stageIdx >= 0
                ? Math.round(((stageIdx + 1) / STAGE_ORDER.length) * 100)
                : 0;
            const statusColor = isPaymentConfirmed
              ? 'text-white dark:text-slate-950 bg-green-600 dark:bg-green-500 border-green-500 shadow-xs shadow-green-500/30'
              : pStatus === 'running'
              ? 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/12 border-cyan-500/35'
              : pStatus === 'paused'
              ? 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/35'
              : pStatus === 'stopped'
              ? 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/35'
              : 'text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800/80 border-slate-300/70 dark:border-slate-700';

            const statusLabel = isPaymentConfirmed
              ? lang === 'en'
                ? 'PAID ✓'
                : 'কনফার্ম ✓'
              : pStatus === 'running'
              ? lang === 'en'
                ? 'RUNNING'
                : 'চলছে'
              : pStatus === 'paused'
              ? lang === 'en'
                ? 'PAUSED'
                : 'পজ'
              : pStatus === 'stopped'
              ? lang === 'en'
                ? 'STOPPED'
                : 'বন্ধ'
              : lang === 'en'
              ? 'READY'
              : 'প্রস্তুত';

            const mainApplicantName =
              p.applicantName?.trim() ||
              p.extractedApplicant?.fullName?.trim() ||
              p.webfiles?.[0]?.extractedApplicant?.fullName?.trim() ||
              '';

            const applicantPhotoUrl =
              p.extractedApplicant?.photoDataUrl ||
              p.webfiles?.[0]?.extractedApplicant?.photoDataUrl ||
              p.webfiles.find((w) => Boolean(w.extractedApplicant?.photoDataUrl))
                ?.extractedApplicant?.photoDataUrl ||
              null;

            const compactStageText = isPaymentConfirmed
              ? lang === 'en'
                ? 'Slot & Payment Confirmed'
                : 'স্লট ও পেমেন্ট কনফার্ম হয়েছে'
              : pStage === 'payment'
              ? lang === 'en'
                ? 'Slot Found · Payment Ready'
                : 'স্লট পাওয়া গেছে · পেমেন্ট করুন'
              : pStage === 'slot'
              ? lang === 'en'
                ? 'Slot check'
                : 'স্লট চেক চলছে'
              : pStage === 'idle'
              ? lang === 'en'
                ? 'Ready to start'
                : 'শুরুর জন্য প্রস্তুত'
              : stageLabelMap[pStage];

            const isSlotFoundSuccess =
              !isPaymentConfirmed && (Boolean(pState?.foundDate) || pStage === 'payment');
            const hasSlotSucceeded = isPaymentConfirmed || isSlotFoundSuccess;

            const cardHighlightClass = isPaymentConfirmed
              ? `${visuals.cardBorder} ${visuals.pulseClass}`
              : visuals.shouldPulse
              ? `${visuals.cardBorder} ${visuals.pulseClass}`
              : isActiveView
              ? 'border-emerald-500/65 dark:border-emerald-400/55 bg-gradient-to-b from-slate-50/90 to-white dark:from-[#101F34] dark:to-[#0C1626]'
              : visuals.cardBorder;

            return (
              <motion.div
                key={p.id}
                layout
                onClick={() => onSelectProfile(p.id)}
                whileTap={{scale: 0.992}}
                transition={{layout: {duration: 0.28, ease: [0.22, 1, 0.36, 1]}}}
                className={`profile-card-elevate relative overflow-hidden rounded-xl border p-3.5 pb-4 cursor-pointer flex flex-col gap-3 ${cardHighlightClass} ${
                  isActiveView
                    ? isPaymentConfirmed
                      ? 'ring-1 ring-emerald-500/50 dark:ring-emerald-400/45 shadow-md shadow-emerald-900/10 dark:shadow-black/40'
                      : visuals.group === 'payment'
                      ? 'ring-1 ring-amber-400/55 dark:ring-amber-400/45 shadow-md shadow-amber-900/10 dark:shadow-black/40'
                      : visuals.group === 'login'
                      ? 'ring-1 ring-sky-400/50 dark:ring-sky-400/40 shadow-md shadow-sky-900/10 dark:shadow-black/40'
                      : 'ring-1 ring-emerald-500/35 dark:ring-emerald-400/35 shadow-md shadow-slate-900/8 dark:shadow-black/40'
                    : ''
                }`}
              >
                {/* Refined 2px top status accent bar for active or stage-highlighted cards */}
                {(isActiveView || isPaymentConfirmed || visuals.group !== 'idle') && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${
                      isPaymentConfirmed
                        ? 'from-emerald-500 via-green-400 to-teal-400'
                        : visuals.group === 'payment'
                        ? 'from-amber-400 via-orange-400 to-amber-500'
                        : visuals.group === 'slot'
                        ? 'from-teal-400 via-cyan-400 to-emerald-400'
                        : visuals.group === 'login'
                        ? 'from-sky-400 via-blue-400 to-cyan-400'
                        : 'from-emerald-500/80 via-teal-400/80 to-cyan-400/80'
                    }`}
                  />
                )}
                {/* One-shot transition shimmer when stage switches between login, slot, payment, confirmed */}
                <AnimatePresence mode="popLayout">
                  {(pStage !== 'idle' || isPaymentConfirmed) && (
                    <motion.span
                      key={`${p.id}-${visuals.group}`}
                      aria-hidden="true"
                      initial={{opacity: 0.75, scale: 0.92}}
                      animate={{opacity: 0, scale: 1.06}}
                      exit={{opacity: 0}}
                      transition={{duration: 0.65, ease: 'easeOut'}}
                      className="pointer-events-none absolute inset-0 rounded-xl"
                      style={{
                        background: `radial-gradient(circle at 20% 25%, ${visuals.flashColor}, transparent 72%)`,
                      }}
                    />
                  )}
                </AnimatePresence>

                {/* Top Row: Selection Checkbox + PDF Person Photo + Main Profile & Applicant Name + Status/Edit */}
                <div className="relative z-10 flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelectProfile(p.id);
                    }}
                    aria-label={`Select ${p.label}`}
                    className="mt-1 text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <UncheckedSquare className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                    )}
                  </button>

                  {/* Applicant Photo from Uploaded PDF with Glowing Success Status Ring */}
                  <div
                    className={`relative h-14 w-12 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 dark:bg-[#0B1524] flex items-center justify-center transition-shadow duration-300 ${
                      isPaymentConfirmed
                        ? 'border-emerald-500 dark:border-emerald-400 slot-success-ring-green'
                        : isSlotFoundSuccess
                        ? 'border-amber-500 dark:border-amber-400 slot-success-ring-amber'
                        : 'border-slate-200 dark:border-slate-700 shadow-xs'
                    }`}
                  >
                    {applicantPhotoUrl ? (
                      <img
                        src={applicantPhotoUrl}
                        alt={mainApplicantName || p.label}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <User className="h-6 w-6 text-slate-400 dark:text-slate-600" />
                    )}
                    <span
                      className="absolute bottom-1 right-1 flex h-3 w-3"
                      aria-hidden="true"
                    >
                      {(visuals.shouldPulse || hasSlotSucceeded) && (
                        <span
                          className={`stage-dot-ping absolute inline-flex h-full w-full rounded-full ${visuals.pingColor}`}
                        />
                      )}
                      <span
                        className={`relative inline-flex h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#0D1624] transition-all duration-300 ${visuals.dotColor} ${
                          isPaymentConfirmed
                            ? 'status-led-glow-green'
                            : isSlotFoundSuccess
                            ? 'status-led-glow-amber'
                            : ''
                        }`}
                      />
                    </span>
                  </div>

                  {/* Main Profile Name + Applicant Name + Status */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[11px] font-bold truncate ${
                              isPaymentConfirmed
                                ? 'text-green-700 dark:text-green-300'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {p.label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase leading-none shrink-0 transition-shadow duration-300 ${statusColor} ${
                              isPaymentConfirmed
                                ? 'slot-success-ring-green'
                                : isSlotFoundSuccess
                                ? 'slot-success-ring-amber'
                                : ''
                            }`}
                          >
                            {hasSlotSucceeded && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isPaymentConfirmed
                                    ? 'bg-white dark:bg-slate-950'
                                    : 'bg-amber-500 dark:bg-amber-300'
                                }`}
                              />
                            )}
                            {statusLabel}
                          </span>
                        </div>
                        <div
                          className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-50 truncate"
                          title={mainApplicantName || p.label}
                        >
                          {mainApplicantName ||
                            (lang === 'en' ? 'Unnamed Applicant' : 'আবেদনকারীর নাম নেই')}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditProfile(p.id);
                        }}
                        title={lang === 'en' ? `Edit ${p.label}` : `${p.label} এডিট করুন`}
                        aria-label={`Edit ${p.label}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] hover:border-cyan-500/60 hover:text-cyan-700 dark:hover:text-cyan-300 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Edit' : 'এডিট'}</span>
                      </button>
                    </div>

                    {/* Stage & Attempts Info */}
                    <div className="mt-1 flex items-center justify-between gap-2 min-h-[16px]">
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={isPaymentConfirmed ? 'confirmed' : pStage}
                          initial={{opacity: 0, y: 4}}
                          animate={{opacity: 1, y: 0}}
                          exit={{opacity: 0, y: -4}}
                          transition={{duration: 0.22, ease: 'easeOut'}}
                          className={`text-[11px] font-bold truncate transition-colors duration-300 ${visuals.badgeText}`}
                        >
                          {compactStageText}
                        </motion.span>
                      </AnimatePresence>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {pState?.attempts || 0} {lang === 'en' ? 'hits' : 'হিট'} ·{' '}
                        {isPaymentConfirmed
                          ? `${STAGE_ORDER.length}/${STAGE_ORDER.length}`
                          : stageIdx >= 0
                          ? `${stageIdx + 1}/${STAGE_ORDER.length}`
                          : `0/${STAGE_ORDER.length}`}
                      </span>
                    </div>

                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {pState?.currentDate || p.lastConfirmed?.date || p.preferredDates[0] || '—'} ·{' '}
                      {Math.max(1, Number(p.retryIntervalSec) || 2)}s
                      {(pState?.autoHealedCount || 0) > 0
                        ? ` · ${pState?.autoHealedCount} sync`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Mini 7-Step Working Stage Strip */}
                <div className="relative z-10 flex items-center gap-1" title={compactStageText}>
                  {STAGE_ORDER.map((st, idx) => {
                    const done =
                      isPaymentConfirmed || (stageIdx >= 0 && idx < stageIdx);
                    const current = !isPaymentConfirmed && pStage === st;
                    return (
                      <span
                        key={st}
                        title={stageLabelMap[st]}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          done
                            ? isPaymentConfirmed
                              ? 'bg-green-500'
                              : 'bg-emerald-500'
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

                {/* Attractive Per-Profile Start / Pause / Stop Bar with Rotating Animated Borders */}
                <div
                  className="relative z-10 grid grid-cols-3 gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onStartProfile(p.id)}
                    disabled={pStatus === 'running'}
                    title={lang === 'en' ? `Start ${p.label}` : `${p.label} শুরু করুন`}
                    aria-label={`Start ${p.label}`}
                    className="ctrl-btn-spin ctrl-btn-start inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 text-white dark:text-slate-950 font-bold text-xs shadow-sm shadow-emerald-600/25 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                    <span>{lang === 'en' ? 'Start' : 'স্টার্ট'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPauseResumeProfile(p.id)}
                    disabled={pStatus !== 'running' && pStatus !== 'paused'}
                    title={
                      pStatus === 'paused'
                        ? lang === 'en'
                          ? `Resume ${p.label}`
                          : `${p.label} পুনরায় চালু করুন`
                        : lang === 'en'
                        ? `Pause ${p.label}`
                        : `${p.label} পজ করুন`
                    }
                    aria-label={pStatus === 'paused' ? `Resume ${p.label}` : `Pause ${p.label}`}
                    className={`ctrl-btn-spin inline-flex h-10 items-center justify-center gap-1.5 rounded-full font-bold text-xs shadow-sm active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap ${
                      pStatus === 'paused'
                        ? 'ctrl-btn-resume bg-gradient-to-r from-sky-500 to-cyan-500 text-white dark:text-slate-950 shadow-sky-500/25'
                        : 'ctrl-btn-pause bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {pStatus === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                        <span>{lang === 'en' ? 'Resume' : 'চালু'}</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current shrink-0" />
                        <span>{lang === 'en' ? 'Pause' : 'পজ'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onStopProfile(p.id)}
                    disabled={pStatus !== 'running' && pStatus !== 'paused'}
                    title={lang === 'en' ? `Stop ${p.label}` : `${p.label} স্টপ করুন`}
                    aria-label={`Stop ${p.label}`}
                    className="ctrl-btn-spin ctrl-btn-stop inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-200 font-bold text-xs shadow-sm active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    <Square className="h-3.5 w-3.5 fill-current shrink-0" />
                    <span>{lang === 'en' ? 'Stop' : 'স্টপ'}</span>
                  </button>
                </div>

                {/* Quick 1-Click Confirm Payment button when this specific profile hits a slot */}
                {pStage === 'payment' && !isPaymentConfirmed && (
                  <div
                    className="relative z-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onConfirmPaymentForProfile(p.id)}
                      className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'en'
                          ? 'Confirm Slot Payment Now'
                          : 'এই প্রোফাইলের পেমেন্ট কনফার্ম করুন'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Green Payment Confirmed Signal + Prominent Per-Profile Payment Slip Download */}
                {p.lastConfirmed && (
                  <div
                    className="relative z-10 rounded-lg border border-emerald-500/35 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-950/35 p-2.5 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full bg-green-500 shrink-0 shadow-xs shadow-green-500/70" />
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {lang === 'en' ? 'Payment Confirmed' : 'পেমেন্ট কনফার্ম হয়েছে'}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                        {p.lastConfirmed.refId}
                      </span>
                    </div>

                    <div className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-emerald-200/75 truncate">
                      {p.lastConfirmed.date} · {p.lastConfirmed.timeSlot} ·{' '}
                      {p.lastConfirmed.paymentProvider.toUpperCase()}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDownloadSlip(p)}
                        title={
                          lang === 'en'
                            ? `Download Payment Slip (${p.label})`
                            : `${p.label} পেমেন্ট স্লিপ ডাউনলোড`
                        }
                        aria-label={`Download Payment Slip for ${p.label}`}
                        className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 text-xs font-bold text-white dark:text-slate-950 shadow-xs shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {lang === 'en' ? 'Download Payment Slip' : 'পেমেন্ট স্লিপ ডাউনলোড'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareSlip(p)}
                        title={lang === 'en' ? 'Share Payment Slip' : 'পেমেন্ট স্লিপ শেয়ার'}
                        aria-label={`Share Payment Slip for ${p.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors shrink-0"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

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
              className={`ctrl-btn-spin flex items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-bold tracking-wide active:scale-[0.98] cursor-pointer whitespace-nowrap shadow-sm ${
                isRunning
                  ? 'ctrl-btn-resume bg-gradient-to-r from-cyan-600 to-teal-500 dark:from-cyan-500 dark:to-teal-400 text-white dark:text-slate-950 shadow-cyan-500/30'
                  : 'ctrl-btn-start bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 text-white dark:text-slate-950 shadow-emerald-600/30'
              }`}
            >
              <Play className="h-4 w-4 fill-current shrink-0" />
              <span>{isRunning ? t.btnRunning : t.btnStart}</span>
            </button>

            <button
              type="button"
              onClick={onPauseResume}
              disabled={!isRunning && !isPaused}
              className={`ctrl-btn-spin flex items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-bold tracking-wide active:scale-[0.98] whitespace-nowrap shadow-sm ${
                isPaused
                  ? 'ctrl-btn-resume bg-gradient-to-r from-sky-500 to-cyan-500 text-white dark:text-slate-950 shadow-sky-500/30 cursor-pointer'
                  : isRunning
                  ? 'ctrl-btn-pause bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200 cursor-pointer'
                  : 'ctrl-btn-pause bg-slate-100 dark:bg-[#0A1320] text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              {isPaused ? (
                <Play className="h-4 w-4 fill-current shrink-0" />
              ) : (
                <Pause className="h-4 w-4 fill-current shrink-0" />
              )}
              <span>{isPaused ? t.btnResume : t.btnPause}</span>
            </button>

            <button
              type="button"
              onClick={onStop}
              className="ctrl-btn-spin ctrl-btn-stop flex items-center justify-center gap-2 rounded-full bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 px-4 py-3.5 text-sm font-bold tracking-wide text-rose-700 dark:text-rose-200 active:scale-[0.98] cursor-pointer whitespace-nowrap shadow-sm"
            >
              <Square className="h-4 w-4 fill-current shrink-0" />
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
                className={`rounded-xl border p-5 space-y-4 transition-colors duration-500 ${
                  state.stage === 'confirmed'
                    ? 'border-emerald-500/60 dark:border-emerald-400/50 bg-gradient-to-b from-emerald-50/75 via-white to-white dark:from-emerald-950/30 dark:via-[#0D1624] dark:to-[#0D1624] runner-pulse-confirmed'
                    : 'border-amber-400/70 dark:border-amber-500/50 bg-gradient-to-b from-amber-50/65 via-white to-white dark:from-amber-950/25 dark:via-[#0D1624] dark:to-[#0D1624] runner-pulse-payment'
                }`}
              >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div
                    className={`flex items-center gap-2 font-bold text-base ${
                      state.stage === 'confirmed'
                        ? 'text-green-700 dark:text-green-300'
                        : 'text-emerald-800 dark:text-emerald-300'
                    }`}
                  >
                    {state.stage === 'confirmed' ? (
                      <>
                        <span className="h-3 w-3 rounded-full bg-green-500 shrink-0 shadow-xs shadow-green-500/70" />
                        <CheckCircle2 className="h-5 w-5" />
                      </>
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
                    className="rounded-lg bg-green-600 hover:bg-green-500 dark:bg-green-500 dark:hover:bg-green-400 px-3 py-2 text-xs font-bold text-white dark:text-slate-950 cursor-pointer"
                  >
                    4. {t.confirmPayment}
                  </button>
                </div>
              )}

              {state.stage === 'confirmed' && profile.lastConfirmed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-500/50 bg-white/90 dark:bg-[#0D1624] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <ReceiptText className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                    <div className="text-xs min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {lang === 'en' ? 'Payment Slip Ready' : 'পেমেন্ট স্লিপ প্রস্তুত'} ·{' '}
                        <span className="font-mono text-green-600 dark:text-green-400">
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 hover:bg-green-500 dark:bg-green-500 dark:hover:bg-green-400 px-3.5 py-2 text-xs font-bold text-white dark:text-slate-950 shadow-xs cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Download Payment Slip' : 'পেমেন্ট স্লিপ ডাউনলোড'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareSlip(profile)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-green-500/40 bg-white dark:bg-[#070E17] hover:bg-green-50 dark:hover:bg-green-950/40 px-3 py-2 text-xs font-semibold text-green-700 dark:text-green-300 cursor-pointer"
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

      {/* IVAC Slot Success Rate Analytics (Recharts) */}
      <SlotSuccessAnalyticsChart
        lang={lang}
        profiles={profiles}
        profileStates={profileStates}
        activeProfile={activeProfile}
      />
    </div>
  );
}
