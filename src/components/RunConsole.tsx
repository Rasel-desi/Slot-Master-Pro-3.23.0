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
  ChevronDown,
  ChevronUp,
  Globe,
  LogIn,
  KeyRound,
  Eye,
  EyeOff,
  Send,
  Siren,
  VolumeX,
  LayoutGrid,
  Table2,
  Columns2,
  ExternalLink,
  Copy,
  Check,
  Keyboard,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import {matchProfileFieldsFromApplicant} from '../utils/pdfExtractor';
import {isChromeExtension} from '../utils/extRuntime';
import {DateDemoChecker} from './DateDemoChecker';
import {PreDropReadinessBar, evaluateProfilesReadiness} from './PreDropReadinessBar';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';
import {ProfileStatusMatrix} from './ProfileStatusMatrix';
import {ScheduleTimerBar} from './ScheduleTimerBar';
import {SmartRetryBar} from './SmartRetryBar';
import {SplitConsoleDock} from './SplitConsoleDock';
import type {
  AutomationStage,
  ConsoleViewMode,
  DateServerSyncStatus,
  Language,
  LiveOtpTimerState,
  LogEntry,
  ProfileSettings,
  RetryPresetId,
  RoundRobinState,
  ScheduleConfig,
  SmartRetryConfig,
  VaultCredential,
} from '../types';

interface RunConsoleProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  demoProfile: ProfileSettings;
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
  onCheckLiveDateServer: () => void;
  onUpdateProfileCredentials: (
    profileId: string,
    patch: {phone?: string; portalPassword?: string; autoFillOtp?: boolean}
  ) => void;
  onUpdateProfileOtp: (profileId: string, otpCode: string, pushToLive?: boolean) => void;
  onHitProfileSignIn: (profileId: string) => void;
  onHitSelectedSignIn: () => void;
  onResendProfileOtp: (profileId: string) => void;
  liveOtpTimer: LiveOtpTimerState | null;
  otpTimerNow: number;
  onTriggerOtpAlert: () => void;
  onTriggerSlotFound: (dateOverride?: string, timeSlotOverride?: string) => void;
  onTestConfirmPayment: () => void;
  onProceedToPayment: () => void;
  onAutoFillPaymentPin: () => void;
  onAutoFillPaymentOtp: () => void;
  onConfirmPayment: () => void;
  onConfirmPaymentForProfile: (profileId: string) => void;
  onClearLogs: () => void;
  onEditProfile: (profileId: string) => void;
  onOpenVault: () => void;
  sirenActive?: boolean;
  onStopSiren?: () => void;
  consoleViewMode: ConsoleViewMode;
  onConsoleViewModeChange: (mode: ConsoleViewMode) => void;
  smartRetry: SmartRetryConfig;
  onSelectRetryPreset: (preset: RetryPresetId) => void;
  onToggleAutoCooldown: (enabled: boolean) => void;
  onCancelCooldown: () => void;
  boundTabs: Record<string, {tabId: number; url: string; active: boolean}>;
  onLaunchProfileTab: (profile: ProfileSettings) => void;
  onExpressAutoFillPayment: () => void;
  vaultCredentials: VaultCredential[];
  vaultUnlocked: boolean;
  onOpenCookiesSettings: (profileId: string) => void;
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
  demoProfile,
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
  onCheckLiveDateServer,
  onUpdateProfileCredentials,
  onUpdateProfileOtp,
  onHitProfileSignIn,
  onHitSelectedSignIn,
  onResendProfileOtp,
  liveOtpTimer,
  otpTimerNow,
  onTriggerOtpAlert,
  onTriggerSlotFound,
  onTestConfirmPayment,
  onProceedToPayment,
  onAutoFillPaymentPin,
  onAutoFillPaymentOtp,
  onConfirmPayment,
  onConfirmPaymentForProfile,
  onClearLogs,
  onEditProfile,
  onOpenVault,
  sirenActive = false,
  onStopSiren,
  consoleViewMode,
  onConsoleViewModeChange,
  smartRetry,
  onSelectRetryPreset,
  onToggleAutoCooldown,
  onCancelCooldown,
  boundTabs,
  onLaunchProfileTab,
  onExpressAutoFillPayment,
  vaultCredentials,
  vaultUnlocked,
  onOpenCookiesSettings,
  schedule,
  onScheduleChange,
  onLog,
}: RunConsoleProps) {
  const t = COPY[lang];
  const [logFilter, setLogFilter] = useState<
    'all' | 'sync' | 'otp' | 'slot' | 'upload' | 'payment' | 'error'
  >('all');
  const [showFullHealReport, setShowFullHealReport] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedPaymentField, setCopiedPaymentField] = useState<string | null>(null);
  const [readinessExpanded, setReadinessExpanded] = useState(false);
  const [preStartWarningActive, setPreStartWarningActive] = useState(false);
  const [showHotkeysBar, setShowHotkeysBar] = useState(false);
  const inExt = isChromeExtension();
  const inCooldown = Boolean(smartRetry.cooldownUntil && smartRetry.cooldownUntil > otpTimerNow);

  const handleStartSelectedChecked = () => {
    const check = evaluateProfilesReadiness(
      profiles,
      selectedProfileIds,
      vaultCredentials,
      vaultUnlocked,
      lang,
      otpTimerNow
    );
    if (check.criticalIssueCount > 0 && !preStartWarningActive) {
      setReadinessExpanded(true);
      setPreStartWarningActive(true);
      return;
    }
    setPreStartWarningActive(false);
    onStartSelected();
  };

  const handleCopyPaymentQuick = async (field: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedPaymentField(field);
      window.setTimeout(
        () => setCopiedPaymentField((prev) => (prev === field ? null : prev)),
        1500
      );
    } catch {
      // Ignore clipboard denial
    }
  };

  const realProfiles = useMemo(() => profiles.filter((p) => !p.isDemo), [profiles]);
  const demoProfiles = useMemo(() => profiles.filter((p) => p.isDemo), [profiles]);
  const firstRealProfile = realProfiles[0] || profiles[0];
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

  const {totalUploadedMainFiles, totalUploadedPdfs} = useMemo(() => {
    let mainCount = 0;
    let pdfCount = 0;
    for (const p of realProfiles) {
      const mainSlot = p.webfiles.find((w) => w.slotIndex === 0) || p.webfiles[0];
      if (mainSlot && Boolean(mainSlot.fileName || mainSlot.fileId)) {
        mainCount += 1;
      }
      for (const w of p.webfiles) {
        if (w.fileName || w.fileId) {
          pdfCount += 1;
        }
      }
    }
    return {totalUploadedMainFiles: mainCount, totalUploadedPdfs: pdfCount};
  }, [realProfiles]);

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
          <div className="flex flex-wrap items-center gap-2 min-w-0">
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
            <span
              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200 whitespace-nowrap tabular-nums"
              title={
                lang === 'en'
                  ? 'Total uploaded Main applicant PDF files across ready profiles'
                  : 'সকল প্রোফাইলে মোট আপলোডকৃত মেইন আবেদনকারীর ফাইল সংখ্যা'
              }
            >
              <FileText className="h-3 w-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>
                {lang === 'en' ? 'Main Files:' : 'মেইন ফাইল:'}{' '}
                <strong className="font-mono font-bold">{totalUploadedMainFiles}</strong>
              </span>
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 whitespace-nowrap tabular-nums"
              title={
                lang === 'en'
                  ? 'Total uploaded PDF files across all profiles and slots'
                  : 'সকল প্রোফাইলের সব স্লটে মোট আপলোডকৃত পিডিএফ সংখ্যা'
              }
            >
              <FileText className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {lang === 'en' ? 'Total PDFs:' : 'মোট পিডিএফ:'}{' '}
                <strong className="font-mono font-bold">{totalUploadedPdfs}</strong>
              </span>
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
                realProfiles.length > 0 && selectedProfileIds.length >= realProfiles.length
                  ? onClearSelectedProfiles
                  : onSelectAllProfiles
              }
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {realProfiles.length > 0 && selectedProfileIds.length >= realProfiles.length
                ? lang === 'en'
                  ? 'Clear'
                  : 'বাতিল'
                : lang === 'en'
                ? 'Select All'
                : 'সব নির্বাচন'}
            </button>
            <button
              type="button"
              onClick={onHitSelectedSignIn}
              disabled={selectedProfileIds.length === 0}
              title={
                lang === 'en'
                  ? 'Hit Sign-In simultaneously across multiple live IVAC tabs for all selected profiles'
                  : 'নির্বাচিত সব প্রোফাইলের জন্য একসাথে একাধিক লাইভ IVAC ট্যাবে সাইন-ইন হিট করুন'
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 dark:from-sky-500 dark:to-indigo-500 dark:hover:from-sky-400 dark:hover:to-indigo-400 px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'en'
                  ? `Multi Sign-In (${selectedProfileIds.length})`
                  : `মাল্টি সাইন-ইন (${selectedProfileIds.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={handleStartSelectedChecked}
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

            {/* 3-Mode Workspace View Toggle: Cards · Status Grid · Split Console */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800"
              role="group"
              aria-label={lang === 'en' ? 'Runner layout mode' : 'রানার ভিউ মোড'}
            >
              <button
                type="button"
                onClick={() => onConsoleViewModeChange('cards')}
                title={lang === 'en' ? 'Detailed Cards View' : 'বিস্তারিত কার্ড ভিউ'}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  consoleViewMode === 'cards'
                    ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{lang === 'en' ? 'Cards' : 'কার্ড'}</span>
              </button>
              <button
                type="button"
                onClick={() => onConsoleViewModeChange('matrix')}
                title={lang === 'en' ? 'Live Status Grid & Tab Launcher' : 'লাইভ স্ট্যাটাস গ্রিড ও ট্যাব'}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  consoleViewMode === 'matrix'
                    ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Table2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{lang === 'en' ? 'Status Grid' : 'স্ট্যাটাস গ্রিড'}</span>
              </button>
              <button
                type="button"
                onClick={() => onConsoleViewModeChange('split')}
                title={lang === 'en' ? 'Side-by-Side Split Console (Runners + Live OTPs)' : 'পাশাপাশি স্প্লিট কনসোল (রানার + লাইভ OTP)'}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  consoleViewMode === 'split'
                    ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{lang === 'en' ? 'Split Console' : 'স্প্লিট কনসোল'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHotkeysBar((prev) => !prev)}
              title={lang === 'en' ? 'Keyboard shortcuts' : 'কিবোর্ড শর্টকাট'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showHotkeysBar
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">{lang === 'en' ? 'Keys' : 'শর্টকাট'}</span>
            </button>
          </div>
        </div>

        {/* Optional 1-Line Keyboard Shortcuts Hint Bar */}
        {showHotkeysBar && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+S</kbd>{' '}
              {lang === 'en' ? 'Start / Pause' : 'স্টার্ট / পজ'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+L</kbd>{' '}
              {lang === 'en' ? 'Multi Sign-In' : 'মাল্টি সাইন-ইন'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+M</kbd>{' '}
              {lang === 'en' ? 'Stop Siren' : 'সাইরেন বন্ধ'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+R</kbd>{' '}
              {lang === 'en' ? 'Check Live Server' : 'সার্ভার চেক'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+1/2/3</kbd>{' '}
              {lang === 'en' ? 'Cards / Grid / Split' : 'কার্ড / গ্রিড / স্প্লিট'}
            </span>
          </div>
        )}

        {/* Cron-Style Scheduling Timer */}
        <ScheduleTimerBar
          lang={lang}
          schedule={schedule}
          selectedCount={selectedProfileIds.length}
          totalProfiles={profiles.length}
          onScheduleChange={onScheduleChange}
        />

        {/* Smart Retry Presets & Adaptive Auto-Cooldown Bar */}
        <SmartRetryBar
          lang={lang}
          config={smartRetry}
          nowMs={otpTimerNow}
          selectedCount={selectedProfileIds.length}
          onSelectPreset={onSelectRetryPreset}
          onToggleAutoCooldown={onToggleAutoCooldown}
          onCancelCooldown={onCancelCooldown}
        />

        {/* Pre-Drop Readiness Check & Cookie Expiry Warning */}
        <PreDropReadinessBar
          lang={lang}
          profiles={profiles}
          selectedProfileIds={selectedProfileIds}
          vaultCredentials={vaultCredentials}
          vaultUnlocked={vaultUnlocked}
          nowMs={otpTimerNow}
          expanded={readinessExpanded}
          triggeredBeforeStart={preStartWarningActive}
          onToggleExpanded={() => setReadinessExpanded((prev) => !prev)}
          onStartAnyway={() => {
            setPreStartWarningActive(false);
            setReadinessExpanded(false);
            onStartSelected();
          }}
          onDismissPreStart={() => setPreStartWarningActive(false)}
          onEditProfile={onEditProfile}
          onOpenVault={onOpenVault}
          onOpenCookiesSettings={onOpenCookiesSettings}
        />

        {consoleViewMode === 'matrix' ? (
          <ProfileStatusMatrix
            lang={lang}
            profiles={profiles}
            activeProfileId={profile.id}
            profileStates={profileStates}
            selectedProfileIds={selectedProfileIds}
            boundTabs={boundTabs}
            inCooldown={inCooldown}
            onSelectProfile={onSelectProfile}
            onToggleSelectProfile={onToggleSelectProfile}
            onLaunchProfileTab={onLaunchProfileTab}
            onHitProfileSignIn={onHitProfileSignIn}
            onUpdateProfileOtp={onUpdateProfileOtp}
            onStartProfile={onStartProfile}
            onPauseResumeProfile={onPauseResumeProfile}
            onStopProfile={onStopProfile}
            onConfirmPaymentForProfile={onConfirmPaymentForProfile}
            onDownloadSlip={onDownloadSlip}
            onEditProfile={onEditProfile}
          />
        ) : consoleViewMode === 'split' ? (
          <SplitConsoleDock
            lang={lang}
            profiles={profiles}
            activeProfile={profile}
            profileStates={profileStates}
            selectedProfileIds={selectedProfileIds}
            boundTabs={boundTabs}
            linkedCredential={linkedCredential}
            liveOtpTimer={liveOtpTimer}
            otpTimerNow={otpTimerNow}
            sirenActive={sirenActive}
            inCooldown={inCooldown}
            onSelectProfile={onSelectProfile}
            onToggleSelectProfile={onToggleSelectProfile}
            onLaunchProfileTab={onLaunchProfileTab}
            onHitProfileSignIn={onHitProfileSignIn}
            onUpdateProfileCredentials={onUpdateProfileCredentials}
            onUpdateProfileOtp={onUpdateProfileOtp}
            onResendProfileOtp={onResendProfileOtp}
            onStartProfile={onStartProfile}
            onPauseResumeProfile={onPauseResumeProfile}
            onStopProfile={onStopProfile}
            onExpressAutoFillPayment={onExpressAutoFillPayment}
            onConfirmPaymentForProfile={onConfirmPaymentForProfile}
            onDownloadSlip={onDownloadSlip}
            onStopSiren={onStopSiren}
          />
        ) : (
        /* Selectable Parallel Profile Tiles with Photo, Main Name & Large Controls */
        (() => {
          const renderProfileCard = (p: ProfileSettings) => {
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
              : p.isDemo
              ? isActiveView
                ? 'border-violet-500 dark:border-violet-400 bg-gradient-to-b from-violet-50/80 to-white dark:from-[#171636] dark:to-[#0C1626]'
                : 'border-violet-500/45 dark:border-violet-400/40 bg-white dark:bg-[#0D1624]'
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
                          {p.isDemo && (
                            <span className="rounded border border-violet-500/45 bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase leading-none text-violet-700 dark:text-violet-300 shrink-0">
                              DEMO
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-bold truncate ${
                              p.isDemo
                                ? 'text-violet-700 dark:text-violet-300'
                                : isPaymentConfirmed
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
                        <div
                          className="mt-0.5 flex items-center gap-1 text-[11px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300 truncate"
                          title={
                            (p.phone || p.extractedApplicant?.mobileNo || '').trim() ||
                            (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')
                          }
                        >
                          <Smartphone className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                          <span className="truncate font-semibold">
                            {(p.phone || p.extractedApplicant?.mobileNo || '').trim() ||
                              (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')}
                          </span>
                        </div>
                        {(() => {
                          const mainInfo =
                            p.webfiles?.[0]?.extractedApplicant ||
                            (p.extractedApplicant?.sourceSlotIndex === 0 ? p.extractedApplicant : null);
                          if (!mainInfo) return null;
                          const matchedMainVisa = matchProfileFieldsFromApplicant(mainInfo);
                          const mainVisaText = mainInfo.visaCategory
                            ? lang === 'bn' && matchedMainVisa?.visaLabelBn
                              ? matchedMainVisa.visaLabelBn
                              : matchedMainVisa?.visaLabelEn || mainInfo.visaCategory
                            : null;
                          if (!mainVisaText && !mainInfo.bgdrNo && !mainInfo.passportNo) return null;
                          return (
                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px]">
                              {mainVisaText && (
                                <span className="rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 leading-none">
                                  {mainVisaText}
                                </span>
                              )}
                              {mainInfo.bgdrNo && (
                                <span className="font-mono text-slate-600 dark:text-slate-400">
                                  {mainInfo.bgdrNo}
                                </span>
                              )}
                              {mainInfo.passportNo && (
                                <span className="font-mono text-slate-600 dark:text-slate-400">
                                  PP: {mainInfo.passportNo}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {inExt ? (
                          <button
                            type="button"
                            onClick={() => onLaunchProfileTab(p)}
                            title={
                              boundTabs[p.id]
                                ? lang === 'en'
                                  ? `Focus bound IVAC tab #${boundTabs[p.id].tabId}`
                                  : `ট্যাব #${boundTabs[p.id].tabId} ফোকাস করুন`
                                : lang === 'en'
                                ? `Open live IVAC tab for ${p.label}`
                                : `${p.label}-এর লাইভ IVAC ট্যাব খুলুন`
                            }
                            aria-label={`Open IVAC tab for ${p.label}`}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                              boundTabs[p.id]
                                ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                : 'border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] text-slate-600 dark:text-slate-300 hover:border-emerald-500/60'
                            }`}
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                          </button>
                        ) : (
                          <a
                            href="https://appointment.ivacbd.com/signin"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onLaunchProfileTab(p)}
                            title={
                              lang === 'en'
                                ? `Open live IVAC portal for ${p.label}`
                                : `${p.label}-এর জন্য IVAC পেজ খুলুন`
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditProfile(p.id)}
                          title={lang === 'en' ? `Edit ${p.label}` : `${p.label} এডিট করুন`}
                          aria-label={`Edit ${p.label}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] hover:border-cyan-500/60 hover:text-cyan-700 dark:hover:text-cyan-300 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Edit' : 'এডিট'}</span>
                        </button>
                      </div>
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

                {/* Additional Uploaded PDFs (#2-#4) with Photo, Visa Category & Extracted Details (PDF #1 already shown above) */}
                {(() => {
                  const extraSlots = p.webfiles.filter((w) => w.slotIndex > 0 && Boolean(w.fileName));
                  if (extraSlots.length === 0) return null;
                  return (
                    <div className="relative z-10 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-[#07111E] p-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3 w-3 shrink-0" />
                          <span>
                            {lang === 'en'
                              ? `Additional PDFs (+${extraSlots.length})`
                              : `অতিরিক্ত PDF (+${extraSlots.length})`}
                          </span>
                        </span>
                      </div>
                      <div className="space-y-1">
                        {extraSlots.map((w) => {
                          const info =
                            w.extractedApplicant ||
                            (p.extractedApplicant?.sourceSlotIndex === w.slotIndex
                              ? p.extractedApplicant
                              : null);
                          const matchedVisa = info ? matchProfileFieldsFromApplicant(info) : null;
                          const visaText = info?.visaCategory
                            ? lang === 'bn' && matchedVisa?.visaLabelBn
                              ? matchedVisa.visaLabelBn
                              : matchedVisa?.visaLabelEn || info.visaCategory
                            : null;
                          return (
                            <div
                              key={w.slotIndex}
                              className="flex items-start gap-2 rounded-md border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#0B1524] px-2 py-1.5 text-[10px]"
                            >
                              <div className="w-8 h-10 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center">
                                {info?.photoDataUrl ? (
                                  <img
                                    src={info.photoDataUrl}
                                    alt={info.fullName || w.fileName || `PDF #${w.slotIndex + 1}`}
                                    className="h-full w-full object-cover object-top"
                                  />
                                ) : (
                                  <User className="h-3.5 w-3.5 text-slate-400 dark:text-slate-600" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center justify-between gap-1.5 min-w-0">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                      #{w.slotIndex + 1}
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {info?.fullName || w.fileName}
                                    </span>
                                  </div>
                                  {visaText && (
                                    <span className="shrink-0 rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 leading-none">
                                      {visaText}
                                    </span>
                                  )}
                                </div>
                                {info && (
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    {info.bgdrNo && <span>{info.bgdrNo}</span>}
                                    {info.passportNo && <span>PP: {info.passportNo}</span>}
                                    {info.mobileNo && <span>{info.mobileNo}</span>}
                                    {info.email && <span className="truncate max-w-[160px]">{info.email}</span>}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Per-Profile Manual Sign-In, Password & Auto-Webhook OTP Box */}
                <div
                  className="relative z-10 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/85 dark:bg-[#070F1A]/90 p-2.5 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      <KeyRound className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>
                        {lang === 'en' ? 'Sign-In · Password · OTP' : 'সাইন-ইন · পাসওয়ার্ড · OTP'}
                      </span>
                    </div>
                    {pState?.loginOtp ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {lang === 'en' ? 'OTP SYNCED' : 'OTP এসেছে'}
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400">
                        {p.autoFillOtp === false
                          ? lang === 'en'
                            ? 'Manual OTP · Auto Sign-In'
                            : 'ম্যানুয়াল OTP · অটো সাইন-ইন'
                          : lang === 'en'
                          ? 'Auto OTP · Auto Sign-In'
                          : 'অটো OTP · অটো সাইন-ইন'}
                      </span>
                    )}
                  </div>

                  <ProfileOtpTimerBar
                    lang={lang}
                    profileLabel={p.label}
                    autoFillOtp={p.autoFillOtp !== false}
                    isTimerTarget={
                      Boolean(liveOtpTimer?.active) &&
                      (liveOtpTimer?.profileId
                        ? liveOtpTimer.profileId === p.id
                        : p.id === activeProfile.id)
                    }
                    liveOtpTimer={liveOtpTimer}
                    otpTimerNow={otpTimerNow}
                    onToggleOtpMode={(nextAuto) =>
                      onUpdateProfileCredentials(p.id, {autoFillOtp: nextAuto})
                    }
                    onResendOtp={() => onResendProfileOtp(p.id)}
                    compact
                  />

                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="tel"
                      value={p.phone || ''}
                      onChange={(e) =>
                        onUpdateProfileCredentials(p.id, {phone: e.target.value})
                      }
                      placeholder={lang === 'en' ? 'Sign-In Mobile' : 'সাইন-ইন মোবাইল'}
                      aria-label={`Sign-In Mobile for ${p.label}`}
                      className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1.5 text-[11px] font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                    />
                    <div className="relative flex items-center">
                      <input
                        type={visiblePasswords[p.id] ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={p.portalPassword || ''}
                        onChange={(e) =>
                          onUpdateProfileCredentials(p.id, {portalPassword: e.target.value})
                        }
                        placeholder={lang === 'en' ? 'Password' : 'পাসওয়ার্ড'}
                        aria-label={`Sign-In Password for ${p.label}`}
                        className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] pl-2 pr-6 py-1.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVisiblePasswords((prev) => ({...prev, [p.id]: !prev[p.id]}))
                        }
                        title={visiblePasswords[p.id] ? 'Hide' : 'Show'}
                        aria-label="Toggle password visibility"
                        className="absolute right-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {visiblePasswords[p.id] ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={pState?.loginOtp || ''}
                        onChange={(e) => onUpdateProfileOtp(p.id, e.target.value, false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (pState?.loginOtp || '').length >= 4) {
                            e.preventDefault();
                            onUpdateProfileOtp(p.id, pState?.loginOtp || '', true);
                          }
                        }}
                        placeholder={
                          p.autoFillOtp === false
                            ? lang === 'en'
                              ? 'Type OTP (Auto Sign-In)'
                              : 'OTP লিখুন (অটো সাইন-ইন)'
                            : lang === 'en'
                            ? 'OTP (Auto Webhook / Manual)'
                            : 'OTP (অটো ওয়েবহুক / ম্যানুয়াল)'
                        }
                        aria-label={`OTP for ${p.label}`}
                        className={`w-full min-w-0 rounded-md border px-2 py-1.5 pr-7 text-[11px] font-mono font-bold tracking-widest tabular-nums focus:outline-none ${
                          pState?.loginOtp
                            ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500'
                        }`}
                      />
                      {(pState?.loginOtp || '').length >= 4 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfileOtp(p.id, pState?.loginOtp || '', true)
                          }
                          title={
                            lang === 'en'
                              ? 'Fill OTP & Sign-In on live IVAC server now'
                              : 'এই OTP লাইভ সার্ভারে ফিলাপ করে এখনই সাইন-ইন করুন'
                          }
                          aria-label={`Send OTP to live server for ${p.label}`}
                          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onHitProfileSignIn(p.id)}
                      title={
                        lang === 'en'
                          ? `Manually hit Sign-In on live IVAC server for ${p.label}`
                          : `${p.label}-এর জন্য লাইভ সার্ভারে ম্যানুয়ালি সাইন-ইন হিট করুন`
                      }
                      aria-label={`Hit Sign-In for ${p.label}`}
                      className="inline-flex h-[30px] items-center justify-center gap-1 rounded-md bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 dark:from-sky-500 dark:to-indigo-500 dark:hover:from-sky-400 dark:hover:to-indigo-400 px-2.5 text-[11px] font-bold text-white shadow-xs active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 transition-all"
                    >
                      <LogIn className="h-3 w-3 shrink-0" />
                      <span>{lang === 'en' ? 'Hit Sign-In' : 'সাইন-ইন হিট'}</span>
                    </button>
                  </div>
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

                {/* Compact Live Date Server Open Signal inside each ready real profile card */}
                {serverSync.serverOpen && !p.isDemo && !isPaymentConfirmed && (
                  <div
                    className="relative z-10 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-950/35 px-2.5 py-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                        <span className="stage-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 status-led-glow-green" />
                      </span>
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 truncate">
                        {lang === 'en'
                          ? 'Date Server Open · Signal Active'
                          : 'ডেট সার্ভার ওপেন · সিগনাল সক্রিয়'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-200 shrink-0 tabular-nums">
                      {(() => {
                        const matchCount = p.preferredDates.filter((d) =>
                          serverSync.availableDates.includes(d)
                        ).length;
                        if (matchCount > 0) {
                          return lang === 'en'
                            ? `${matchCount} match`
                            : `${matchCount}টি ম্যাচ`;
                        }
                        return lang === 'en'
                          ? `${serverSync.availableDates.length} open`
                          : `${serverSync.availableDates.length}টি ওপেন`;
                      })()}
                    </span>
                  </div>
                )}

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
          };

          return (
            <div className="space-y-4">
              {realProfiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#08101C]/70 p-6 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'en'
                      ? 'No applicant profile uploaded yet'
                      : 'এখনো কোনো প্রোফাইল আপলোড করা হয়নি'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {lang === 'en'
                      ? 'Add a new profile or upload applicant PDF files from the Profiles tab to start live date booking.'
                      : 'লাইভ ডেট হিট শুরু করতে নতুন প্রোফাইল যোগ করুন অথবা প্রোফাইল ট্যাব থেকে আবেদনকারীর PDF আপলোড করুন।'}
                  </p>
                  <button
                    type="button"
                    onClick={onAddProfile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-white dark:text-slate-950 shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Add New Profile' : 'নতুন প্রোফাইল যোগ করুন'}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {realProfiles.map(renderProfileCard)}
                </div>
              )}

              {demoProfiles.length > 0 && (
                <div className="rounded-xl border-2 border-violet-500/55 dark:border-violet-400/50 bg-violet-50/45 dark:bg-violet-950/15 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-violet-500/25 dark:border-violet-400/20">
                    <div className="flex items-center gap-2 text-xs font-bold text-violet-800 dark:text-violet-200">
                      <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
                      <span>
                        {lang === 'en'
                          ? 'Demo Test Card (Isolated Sandbox)'
                          : 'ডেমো টেস্ট কার্ড (আলাদা স্যান্ডবক্স)'}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-violet-700/90 dark:text-violet-300/80">
                      {lang === 'en'
                        ? 'Separate from your real uploaded profiles'
                        : 'আপনার আসল আপলোডকৃত প্রোফাইল থেকে সম্পূর্ণ আলাদা'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {demoProfiles.map(renderProfileCard)}
                  </div>
                </div>
              )}
            </div>
          );
        })()
        )}
      </section>

      {/* Date Server Update Auto-Detect & Self-Heal Full Report Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
            <Zap
              className={`h-4 w-4 shrink-0 ${
                serverSync.state === 'adapting' || serverSync.state === 'update_detected'
                  ? 'text-amber-500'
                  : serverSync.serverOpen
                  ? 'text-emerald-500'
                  : 'text-cyan-500'
              }`}
            />
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'Date Server Auto-Heal Report' : 'ডেট সার্ভার অটো-সমাধান রিপোর্ট'}
            </span>
            <span
              className={`font-mono font-semibold px-2 py-0.5 rounded border ${
                serverSync.state === 'adapting' || serverSync.state === 'update_detected'
                  ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : serverSync.serverOpen
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
              }`}
            >
              {syncLabel} · {serverSync.endpointRevision}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {lang === 'en' ? 'Heals:' : 'সমাধান:'} {serverSync.totalAutoHeals}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCheckLiveDateServer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Real Server Check' : 'রিয়াল সার্ভার চেক'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFullHealReport((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] hover:border-cyan-500/50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {showFullHealReport ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                {showFullHealReport
                  ? lang === 'en'
                    ? 'Hide History'
                    : 'হিস্ট্রি লুকান'
                  : lang === 'en'
                  ? `Full Report (${serverSync.reportHistory?.length || 1})`
                  : `সম্পূর্ণ রিপোর্ট (${serverSync.reportHistory?.length || 1})`}
              </span>
            </button>
            <button
              type="button"
              onClick={onSimulateServerUpdate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {lang === 'en' ? 'Simulate Update (Demo)' : 'সার্ভার আপডেট টেস্ট (ডেমো)'}
              </span>
            </button>
          </div>
        </div>

        {/* Always-Visible Complete Untruncated Current Report Box */}
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/85 dark:bg-[#070E17] px-3.5 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>
              {lang === 'en' ? 'Source:' : 'সোর্স:'}{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {serverSync.source === 'live_ivac_tab'
                  ? lang === 'en'
                    ? 'Live IVAC Browser Tab'
                    : 'লাইভ IVAC ব্রাউজার ট্যাব'
                  : serverSync.source === 'live_probe'
                  ? lang === 'en'
                    ? 'Chrome Direct Live Check'
                    : 'ক্রোম সরাসরি লাইভ চেক'
                  : lang === 'en'
                  ? 'Real IVAC Server Probe'
                  : 'রিয়াল IVAC সার্ভার চেক'}
              </strong>
            </span>
            {serverSync.httpStatus !== undefined && (
              <span>
                HTTP <strong>{serverSync.httpStatus}</strong>
              </span>
            )}
            {serverSync.latencyMs !== undefined && (
              <span>
                {lang === 'en' ? 'Latency:' : 'রেসপন্স:'}{' '}
                <strong>{serverSync.latencyMs}ms</strong>
              </span>
            )}
            {serverSync.lastCheckedAt && (
              <span>
                {lang === 'en' ? 'Last Checked:' : 'সর্বশেষ চেক:'}{' '}
                <strong>{serverSync.lastCheckedAt}</strong>
              </span>
            )}
            {serverSync.portalUrl && (
              <span className="break-all text-cyan-700 dark:text-cyan-400">
                {serverSync.portalUrl}
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-normal break-words">
            {lang === 'en' ? serverSync.lastNoteEn : serverSync.lastNoteBn}
          </p>
        </div>

        {/* Expandable Complete Report History */}
        {showFullHealReport && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#060C14] p-3 space-y-2 max-h-64 overflow-y-auto">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Complete Date Server Check & Auto-Heal History'
                : 'সম্পূর্ণ ডেট সার্ভার চেক ও অটো-সমাধান রিপোর্ট হিস্ট্রি'}
            </div>
            {(serverSync.reportHistory && serverSync.reportHistory.length > 0
              ? serverSync.reportHistory
              : [
                  {
                    id: 'current-report',
                    time: serverSync.lastCheckedAt || '—',
                    revision: serverSync.endpointRevision,
                    status: serverSync.liveStatus || serverSync.state,
                    source: serverSync.source || 'relay_probe',
                    noteEn: serverSync.lastNoteEn,
                    noteBn: serverSync.lastNoteBn,
                  },
                ]
            ).map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0D1624] px-3 py-2 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-bold uppercase ${
                        entry.source === 'demo_sim'
                          ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                          : entry.status === 'dates_open'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      {entry.source === 'live_ivac_tab'
                        ? 'LIVE TAB'
                        : entry.source === 'live_probe'
                        ? 'LIVE PROBE'
                        : entry.source === 'demo_sim'
                        ? 'DEMO TEST'
                        : 'SERVER PROBE'}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300 font-semibold">
                      {entry.revision}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">({entry.status})</span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {entry.time}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                  {lang === 'en' ? entry.noteEn : entry.noteBn}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main Split: Active Profile Control Surface + Live Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-5">
          {profile.isDemo && (
            <div className="rounded-xl border border-violet-500/45 bg-violet-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-violet-900 dark:text-violet-200 min-w-0">
                <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <span className="font-semibold">
                  {lang === 'en'
                    ? 'Demo Sandbox Profile active — your real date-hit PDF profiles remain 100% untouched.'
                    : 'ডেমো স্যান্ডবক্স প্রোফাইল চালু আছে — ডেট হিট করার জন্য প্রস্তুত আপনার আসল PDF প্রোফাইল সম্পূর্ণ নিরাপদ আছে।'}
                </span>
              </div>
              {firstRealProfile && firstRealProfile.id !== profile.id && (
                <button
                  type="button"
                  onClick={() => onSelectProfile(firstRealProfile.id)}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-[11px] font-bold text-white dark:text-slate-950 cursor-pointer whitespace-nowrap"
                >
                  {lang === 'en' ? 'Back to Real Profile' : 'আসল প্রোফাইলে ফিরুন'}
                </button>
              )}
            </div>
          )}

          {/* Date Booking Demo Test Checking Panel (strictly isolated to Demo Sandbox Profile) */}
          <DateDemoChecker
            lang={lang}
            demoProfile={demoProfile}
            onLog={onLog}
            onOpenSlotForPayment={(date, timeSlot) => onTriggerSlotFound(date, timeSlot)}
            onTriggerServerUpdate={onSimulateServerUpdate}
          />

          {/* Slot Found & Payment Gateway Auto-OTP Panel */}
          <AnimatePresence>
            {(state.foundDate || state.stage === 'payment' || state.stage === 'confirmed') && (
              <motion.section
                id="slot-payment-panel"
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
                    ) : sirenActive ? (
                      <Siren className="h-5 w-5 text-rose-600 dark:text-rose-400 animate-bounce" />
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
                <div className="flex flex-wrap items-center gap-2">
                  {sirenActive && state.stage !== 'confirmed' && onStopSiren && (
                    <button
                      type="button"
                      onClick={onStopSiren}
                      className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-500 px-3 py-1 text-xs font-bold text-white shadow-xs animate-pulse cursor-pointer"
                    >
                      <VolumeX className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Stop Siren' : 'সাইরেন বন্ধ'}</span>
                    </button>
                  )}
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
              </div>

              {state.stage !== 'confirmed' && (
                <div className="space-y-3">
                  {/* Express Slot-to-Payment Speed Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/[0.07] dark:bg-[#08101C] px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onExpressAutoFillPayment}
                        className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer whitespace-nowrap"
                      >
                        <Zap className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {lang === 'en'
                            ? 'Express Auto-Fill (Step 1→3)'
                            : '১-ক্লিক অটো-ফিলাপ (ধাপ ১→৩)'}
                        </span>
                      </button>

                      {inExt ? (
                        <button
                          type="button"
                          onClick={() => onLaunchProfileTab(profile)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'en' ? 'Jump to Live Tab' : 'লাইভ ট্যাবে যান'}</span>
                        </button>
                      ) : (
                        <a
                          href="https://appointment.ivacbd.com/signin"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onLaunchProfileTab(profile)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'en' ? 'Jump to Live Tab' : 'লাইভ ট্যাবে যান'}</span>
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {linkedCredential && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyPaymentQuick('account', linkedCredential.accountNumber)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                          >
                            {copiedPaymentField === 'account' ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{lang === 'en' ? 'Copy Account' : 'একাউন্ট কপি'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyPaymentQuick('pin', linkedCredential.secretPin)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 px-2.5 py-1 text-[11px] font-mono font-semibold text-cyan-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap"
                          >
                            {copiedPaymentField === 'pin' ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{lang === 'en' ? 'Copy PIN' : 'পিন কপি'}</span>
                          </button>
                        </>
                      )}
                      {state.paymentOtp && (
                        <button
                          type="button"
                          onClick={() => void handleCopyPaymentQuick('otp', state.paymentOtp)}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-200 cursor-pointer whitespace-nowrap"
                        >
                          {copiedPaymentField === 'otp' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {lang === 'en' ? `Copy OTP (${state.paymentOtp})` : `OTP কপি (${state.paymentOtp})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Volume2 className="h-4 w-4 text-emerald-500" />
                <span>{t.quickTriggers}</span>
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Demo Profile Only' : 'শুধু ডেমো প্রোফাইল'}</span>
              </span>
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
                onClick={onTestConfirmPayment}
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
