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
  Printer,
  AlertTriangle,
  Radio,
  X,
  Focus,
  Search,
  Star,
  Minimize2,
  Clock,
  LogOut,
  Wifi,
  WifiOff,
  Activity,
  Pin,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  loadPinnedProfileIds,
  subscribePinnedProfiles,
  togglePinnedProfileId,
} from '../utils/pinnedProfiles';
import {AnimatePresence, motion} from 'motion/react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import {matchProfileFieldsFromApplicant} from '../utils/pdfExtractor';
import {
  isChromeExtension,
  requestExtHuntDateNow,
  retryExtCurrentStep,
  type ExtLiveCaptchaAlert,
} from '../utils/extRuntime';
import {AgencyFinanceDashboard} from './AgencyFinanceDashboard';
import {AgencyOperatorSwitcher} from './AgencyOperatorSwitcher';
import {BookingHistoryCard, printBookingReceiptIframe} from './BookingHistoryCard';
import {IvacStepDebuggerBar} from './IvacStepDebuggerBar';
import {PreDropReadinessBar, evaluateProfilesReadiness} from './PreDropReadinessBar';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';
import {ProfileStatusMatrix} from './ProfileStatusMatrix';
import {ScheduleTimerBar} from './ScheduleTimerBar';
import {DateAvailabilityHeatmap} from './DateAvailabilityHeatmap';
import {SlotDropHistoryChart} from './SlotDropHistoryChart';
import {SlotLockControlBar} from './SlotLockControlBar';
import {StuckUrlRecoveryBar} from './StuckUrlRecoveryBar';
import {SmsOtpArrivalChecker} from './SmsOtpArrivalChecker';
import {SmartRetryBar} from './SmartRetryBar';
import {FailoverRecoveryBadge} from './FailoverRecoveryBadge';
import {
  DEFAULT_SLOT_LOCK_CONFIG,
  type PaymentSessionRecoverySnapshot,
  type SlotLockClaim,
  type SlotLockConfig,
} from '../utils/slotLock';
import {SplitConsoleDock} from './SplitConsoleDock';
import {OtpQueueStrip} from './OtpQueueStrip';
import {SessionExpiryWarningBar} from './SessionExpiryWarningBar';
import type {ConcurrentOtpQueueItem} from '../utils/otpRouting';
import {evaluateSessionExpiryWarnings} from '../utils/sessionHealth';
import {
  appendLatencySample,
  evaluateLatencyHealth,
  type LatencySample,
} from '../utils/latencyMonitor';
import {
  evaluateStrictPreUploadIdentity,
  type FailoverRotationEvent,
} from '../utils/runnerSafeguards';
import {
  AUTO_RELOAD_FROZEN_SEC,
  DEFAULT_WATCHDOG_CONFIG,
  detectFrozenLiveTabs,
} from '../utils/tabHealth';
import {TabWatchdogBar} from './TabWatchdogBar';
import type {
  AndroidDeviceHeartbeat,
  AutomationStage,
  ConsoleViewMode,
  DateServerSyncStatus,
  Language,
  LiveIvacTabStage,
  LiveOtpTimerState,
  LiveSessionLogoutAlert,
  LiveTabStageInfo,
  LogEntry,
  PaymentSlipRecord,
  ProfileSettings,
  RetryPresetId,
  RoundRobinState,
  ScheduleConfig,
  SlotDropHistoryEntry,
  SmartRetryConfig,
  TabWatchdogConfig,
  TabWatchdogEvent,
  TabWatchdogState,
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
  onSelectVipProfiles?: () => void;
  onClearSelectedProfiles: () => void;
  onStartSelected: (bypassReadiness?: boolean, overrideIds?: string[]) => void;
  onPauseSelected: () => void;
  onStopSelected: () => void;
  onPauseAllRunning: () => void;
  onRetryAllStuck?: () => void;
  stuckProfileCount?: number;
  backgroundOtpBanner?: {
    profileId: string;
    profileLabel: string;
    otpCode: string;
    kind: 'login' | 'payment';
    ts: number;
  } | null;
  onDismissBackgroundOtpBanner?: () => void;
  onSelectBackgroundOtpProfile?: (profileId: string) => void;
  onStopAllRunning: () => void;
  onStartProfile: (profileId: string) => void;
  onPauseResumeProfile: (profileId: string) => void;
  onStopProfile: (profileId: string) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onPrintSlip?: (profile: ProfileSettings) => void;
  onShareSlip: (profile: ProfileSettings) => void;
  onAddProfile: () => void;
  onSimulateServerUpdate: () => void;
  onCheckLiveDateServer: () => void;
  onUpdateProfileCredentials: (
    profileId: string,
    patch: {
      phone?: string;
      portalPassword?: string;
      autoFillOtp?: boolean;
      retryIntervalSec?: number;
      smartDateRotation?: boolean;
      autoFailoverOnBlock?: boolean;
    }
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
  audioEnabled: boolean;
  onToggleAudioMute: () => void;
  bookingHistory: PaymentSlipRecord[];
  onUpdateBookingRecord?: (refId: string, patch: Partial<PaymentSlipRecord>) => void;
  onDeleteBookingRecord: (refId: string) => void;
  onClearBookingHistory: () => void;
  onRetrySlipBackup?: (record: PaymentSlipRecord) => void | Promise<void>;
  onOpenBackup?: () => void;
  liveTabStages?: LiveTabStageInfo[];
  liveCaptchaAlert?: ExtLiveCaptchaAlert | null;
  liveSessionLogoutAlert?: LiveSessionLogoutAlert | null;
  onFocusLiveTab?: (tabId: number) => void;
  onReloadLiveTab?: (tabId: number) => void;
  tabWatchdogConfig?: TabWatchdogConfig;
  tabWatchdogState?: TabWatchdogState | null;
  tabWatchdogEvents?: TabWatchdogEvent[];
  onTabWatchdogConfigChange?: (next: TabWatchdogConfig) => void;
  onTabWatchdogScanNow?: () => void;
  onTabWatchdogClearEvents?: () => void;
  onDismissCaptchaAlert?: () => void;
  onDismissSessionLogoutAlert?: () => void;
  dropFocusMode?: boolean;
  onToggleDropFocusMode?: () => void;
  deviceHeartbeats?: AndroidDeviceHeartbeat[];
  delayedOtpAlert?: {
    profileId: string;
    profileLabel: string;
    elapsedSec: number;
    phone?: string;
  } | null;
  otpQueue?: ConcurrentOtpQueueItem[];
  simFilter?: string;
  strictSimOnly?: boolean;
  onSimFilterChange?: (value: string) => void;
  onStrictSimOnlyChange?: (value: boolean) => void;
  onWarmUpTabs?: () => void;
  onSendDelayedOtpTelegramAlert?: (profileId: string) => void;
  slotDropHistory?: SlotDropHistoryEntry[];
  onLogManualSlotOpening?: (missionName: string, centerName: string, dateCount: number) => void;
  onClearSlotDropHistory?: () => void;
  operators?: string[];
  activeOperator?: string;
  onSelectActiveOperator?: (name: string) => void;
  onAddOperator?: (name: string) => void;
  onRemoveOperator?: (name: string) => void;
  failoverHistory?: FailoverRotationEvent[];
  onRotateFailoverNow?: () => void;
  slotLockConfig?: SlotLockConfig;
  liveSlotLockHold?: SlotLockClaim | null;
  paymentRecoverySnapshot?: PaymentSessionRecoverySnapshot | null;
  paymentUrlsByProfile?: Record<string, string>;
  onReopenPaymentLink?: (profileId: string) => void;
  onQuickUpdateMeta?: (
    profileId: string,
    patch: {assignedOperator?: string; portalUserNote?: string}
  ) => void;
  onCheckAllSessions?: () => void;
  restoringPaymentSession?: boolean;
  activeClaimCount?: number;
  slotLockClaims?: SlotLockClaim[];
  onHuntAllNow?: () => void;
  onSlotLockConfigChange?: (next: SlotLockConfig) => void;
  onFocusLockedPaymentTab?: (tabId: number, paymentUrl?: string) => void;
  onRestoreAndRetryPayment?: () => void;
  onCopyPaymentSessionCookies?: () => Promise<boolean> | boolean | void;
  onClearPaymentRecoverySnapshot?: () => void;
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
      dotGlowClass: 'status-led-glow-green',
      pingColor: 'bg-emerald-400',
      badgeText: 'text-emerald-700 dark:text-emerald-300',
      barColor: 'from-emerald-500 to-green-400',
      flashColor: 'rgba(16, 185, 129, 0.22)',
      glowColor: 'rgba(16, 185, 129, 0.55)',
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
      dotGlowClass: 'status-led-glow-amber',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-orange-400',
      flashColor: 'rgba(245, 158, 11, 0.24)',
      glowColor: 'rgba(245, 158, 11, 0.6)',
      shouldPulse: status !== 'stopped',
    };
  }
  if (status === 'paused') {
    return {
      group: 'paused' as const,
      pulseClass: 'runner-pulse-paused',
      cardBorder:
        'border-amber-400/55 dark:border-amber-500/40 bg-gradient-to-b from-amber-50/45 via-white to-white dark:from-amber-950/20 dark:via-[#0D1726] dark:to-[#0B1422]',
      dotColor: 'bg-amber-400 dark:bg-amber-400',
      dotGlowClass: 'status-led-glow-amber',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-amber-300',
      flashColor: 'rgba(245, 158, 11, 0.18)',
      glowColor: 'rgba(245, 158, 11, 0.45)',
      shouldPulse: true,
    };
  }
  if (status === 'stopped') {
    return {
      group: 'stopped' as const,
      pulseClass: '',
      cardBorder:
        'border-rose-400/45 dark:border-rose-500/35 bg-gradient-to-b from-rose-50/40 via-white to-white dark:from-rose-950/18 dark:via-[#0C1524] dark:to-[#0B1422]',
      dotColor: 'bg-rose-500 dark:bg-rose-400',
      dotGlowClass: 'status-led-glow-rose',
      pingColor: 'bg-rose-400',
      badgeText: 'text-rose-700 dark:text-rose-300',
      barColor: 'from-rose-500 to-rose-400',
      flashColor: 'rgba(244, 63, 94, 0.18)',
      glowColor: 'rgba(244, 63, 94, 0.45)',
      shouldPulse: false,
    };
  }
  if (isSlot) {
    return {
      group: 'slot' as const,
      pulseClass: 'runner-pulse-slot',
      cardBorder:
        'border-teal-400/70 dark:border-teal-500/50 bg-gradient-to-b from-teal-50/60 via-white to-white dark:from-teal-950/25 dark:via-[#0C1826] dark:to-[#0B1422]',
      dotColor: 'bg-teal-500 dark:bg-teal-400',
      dotGlowClass: 'status-led-glow-teal',
      pingColor: 'bg-teal-400',
      badgeText: 'text-teal-700 dark:text-teal-300',
      barColor: 'from-teal-500 to-cyan-400',
      flashColor: 'rgba(20, 184, 166, 0.22)',
      glowColor: 'rgba(20, 184, 166, 0.58)',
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
      dotGlowClass: 'status-led-glow-sky',
      pingColor: 'bg-sky-400',
      badgeText: 'text-sky-700 dark:text-sky-300',
      barColor: 'from-sky-500 to-blue-400',
      flashColor: 'rgba(56, 189, 248, 0.22)',
      glowColor: 'rgba(56, 189, 248, 0.55)',
      shouldPulse: status === 'running',
    };
  }
  return {
    group: 'idle' as const,
    pulseClass: '',
    cardBorder:
      'border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0B1422] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-[#0E1A2C]',
    dotColor: 'bg-slate-400 dark:bg-slate-600',
    dotGlowClass: '',
    pingColor: 'bg-slate-400',
    badgeText: 'text-slate-500 dark:text-slate-400',
    barColor: 'from-slate-300 to-slate-400 dark:from-slate-700 dark:to-slate-600',
    flashColor: 'rgba(148, 163, 184, 0.08)',
    glowColor: 'rgba(148, 163, 184, 0.25)',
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
  onSelectVipProfiles,
  onClearSelectedProfiles,
  onStartSelected,
  onPauseSelected,
  onStopSelected,
  onPauseAllRunning,
  onRetryAllStuck,
  stuckProfileCount = 0,
  backgroundOtpBanner = null,
  onDismissBackgroundOtpBanner,
  onSelectBackgroundOtpProfile,
  onStopAllRunning,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onDownloadSlip,
  onPrintSlip,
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
  audioEnabled,
  onToggleAudioMute,
  bookingHistory,
  onUpdateBookingRecord,
  onDeleteBookingRecord,
  onClearBookingHistory,
  onRetrySlipBackup,
  onOpenBackup,
  liveTabStages = [],
  liveCaptchaAlert = null,
  liveSessionLogoutAlert = null,
  onFocusLiveTab,
  onReloadLiveTab,
  tabWatchdogConfig,
  tabWatchdogState = null,
  tabWatchdogEvents = [],
  onTabWatchdogConfigChange,
  onTabWatchdogScanNow,
  onTabWatchdogClearEvents,
  onDismissCaptchaAlert,
  onDismissSessionLogoutAlert,
  dropFocusMode = false,
  onToggleDropFocusMode,
  deviceHeartbeats = [],
  delayedOtpAlert = null,
  otpQueue = [],
  simFilter = '',
  strictSimOnly = false,
  onSimFilterChange,
  onStrictSimOnlyChange,
  onWarmUpTabs,
  onSendDelayedOtpTelegramAlert,
  slotDropHistory = [],
  onLogManualSlotOpening,
  onClearSlotDropHistory,
  operators = ['Main Operator'],
  activeOperator = 'Main Operator',
  onSelectActiveOperator,
  onAddOperator,
  onRemoveOperator,
  failoverHistory = [],
  onRotateFailoverNow,
  slotLockConfig = DEFAULT_SLOT_LOCK_CONFIG,
  liveSlotLockHold = null,
  paymentRecoverySnapshot = null,
  paymentUrlsByProfile = {},
  onReopenPaymentLink,
  onQuickUpdateMeta,
  onCheckAllSessions,
  restoringPaymentSession = false,
  activeClaimCount = 0,
  slotLockClaims = [],
  onHuntAllNow,
  onSlotLockConfigChange,
  onFocusLockedPaymentTab,
  onRestoreAndRetryPayment,
  onCopyPaymentSessionCookies,
  onClearPaymentRecoverySnapshot,
  onLog,
}: RunConsoleProps) {
  const t = COPY[lang];
  const [logFilter, setLogFilter] = useState<
    'all' | 'sync' | 'otp' | 'slot' | 'upload' | 'payment' | 'error'
  >('all');
  const [logProfileFilter, setLogProfileFilter] = useState<string>('all');
  const [logSearch, setLogSearch] = useState<string>('');
  const [showFullHealReport, setShowFullHealReport] = useState(false);
  const [healFilter, setHealFilter] = useState<'all' | 'heals' | 'errors' | 'open'>('all');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedPaymentField, setCopiedPaymentField] = useState<string | null>(null);
  const [readinessExpanded, setReadinessExpanded] = useState(false);
  const [preStartWarningActive, setPreStartWarningActive] = useState(false);
  const [showHotkeysBar, setShowHotkeysBar] = useState(false);
  const [sessionWarningDismissedKey, setSessionWarningDismissedKey] = useState<string>('');
  const [autoReloadFrozen, setAutoReloadFrozen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('smp_auto_reload_frozen') === '1';
    } catch {
      return false;
    }
  });
  const [miniHudMode, setMiniHudMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('smp_mini_hud_mode') === '1';
    } catch {
      return false;
    }
  });
  const hideSecondaryPanels = Boolean(dropFocusMode || miniHudMode);
  const toggleMiniHudMode = () => {
    setMiniHudMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('smp_mini_hud_mode', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const lastReloadAtByTabRef = useRef<Record<number, number>>({});
  const lastLatencyKeyRef = useRef<string>('');
  const lastBlockCountRef = useRef<number>(smartRetry.consecutiveBlocks || 0);
  const [latencySamples, setLatencySamples] = useState<LatencySample[]>([]);
  const inExt = isChromeExtension();
  const inCooldown = Boolean(smartRetry.cooldownUntil && smartRetry.cooldownUntil > otpTimerNow);
  const phoneOnline = deviceHeartbeats.some((h) => h.online);

  useEffect(() => {
    const ms = serverSync.latencyMs;
    const isBlockedStatus =
      serverSync.httpStatus === 429 ||
      serverSync.httpStatus === 403 ||
      serverSync.httpStatus === 503;
    const key = `${serverSync.lastCheckedAt || ''}|${ms ?? ''}|${serverSync.httpStatus ?? ''}`;
    if (key === lastLatencyKeyRef.current) return;
    if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
      lastLatencyKeyRef.current = key;
      setLatencySamples((prev) => appendLatencySample(prev, ms, isBlockedStatus, Date.now()));
    } else if (isBlockedStatus && serverSync.lastCheckedAt) {
      lastLatencyKeyRef.current = key;
      setLatencySamples((prev) => appendLatencySample(prev, 0, true, Date.now()));
    }
  }, [serverSync.lastCheckedAt, serverSync.latencyMs, serverSync.httpStatus]);

  useEffect(() => {
    const currentBlocks = smartRetry.consecutiveBlocks || 0;
    if (currentBlocks > lastBlockCountRef.current) {
      const now = Date.now();
      setLatencySamples((prev) => appendLatencySample(prev, serverSync.latencyMs || 0, true, now));
    }
    lastBlockCountRef.current = currentBlocks;
  }, [smartRetry.consecutiveBlocks, serverSync.latencyMs]);

  const latencyHealth = useMemo(
    () => evaluateLatencyHealth(latencySamples, otpTimerNow, smartRetry.consecutiveBlocks || 0),
    [latencySamples, otpTimerNow, smartRetry.consecutiveBlocks]
  );

  const effectiveWatchdogConfig = tabWatchdogConfig || {
    ...DEFAULT_WATCHDOG_CONFIG,
    enabled: autoReloadFrozen,
  };
  const tabFreezeReport = detectFrozenLiveTabs(
    liveTabStages,
    otpTimerNow,
    effectiveWatchdogConfig.freezeTimeoutSec
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('smp_auto_reload_frozen', autoReloadFrozen ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [autoReloadFrozen]);

  useEffect(() => {
    const shouldAuto = tabWatchdogConfig ? tabWatchdogConfig.enabled : autoReloadFrozen;
    if (!shouldAuto || !onReloadLiveTab) return;
    const minSec = tabWatchdogConfig?.freezeTimeoutSec ?? AUTO_RELOAD_FROZEN_SEC;
    const cooldownMs = (tabWatchdogConfig?.reloadCooldownSec ?? 25) * 1000;
    for (const ft of tabFreezeReport.frozenTabs) {
      if (ft.staleSec < minSec) continue;
      const last = lastReloadAtByTabRef.current[ft.tabId] || 0;
      if (otpTimerNow - last >= cooldownMs) {
        lastReloadAtByTabRef.current[ft.tabId] = otpTimerNow;
        onReloadLiveTab(ft.tabId);
      }
    }
  }, [tabWatchdogConfig, autoReloadFrozen, onReloadLiveTab, tabFreezeReport.frozenTabs, otpTimerNow]);

  const sessionExpiryWarnings = evaluateSessionExpiryWarnings(
    profiles,
    selectedProfileIds,
    profileStates,
    otpTimerNow,
    600
  );
  const sessionWarningKey = sessionExpiryWarnings
    .map((w) => `${w.profileId}:${w.severity}`)
    .join('|');
  const showProactiveSessionWarning =
    !liveSessionLogoutAlert?.active &&
    sessionExpiryWarnings.length > 0 &&
    sessionWarningDismissedKey !== sessionWarningKey;

  const knownSimNumbers = profiles
    .filter((p) => !p.isDemo && (p.simPhone || p.phone))
    .map((p) => ({label: p.label, phone: (p.simPhone || p.phone || '').trim()}))
    .filter((x) => x.phone.length >= 6);

  const handleWarmUpTabsAction = () => {
    if (onWarmUpTabs) {
      onWarmUpTabs();
      return;
    }
    const targets = profiles.filter((p) => !p.isDemo && selectedProfileIds.includes(p.id));
    const list = targets.length > 0 ? targets : profiles.filter((p) => !p.isDemo).slice(0, 4);
    for (const target of list) {
      onLaunchProfileTab(target);
    }
  };

  const handleStartSelectedChecked = () => {
    const effectiveIds =
      selectedProfileIds.length > 0 ? selectedProfileIds : activeProfile?.id ? [activeProfile.id] : [];
    const check = evaluateProfilesReadiness(
      profiles,
      effectiveIds,
      vaultCredentials,
      vaultUnlocked,
      lang,
      otpTimerNow
    );
    if (check.criticalIssueCount > 0 && !preStartWarningActive) {
      const readyIds = check.items
        .filter((it) => it.missingCritical.length === 0)
        .map((it) => it.profile.id);
      const skippedLabels = check.items
        .filter((it) => it.missingCritical.length > 0)
        .map((it) => it.profile.label);
      setReadinessExpanded(true);
      if (readyIds.length > 0 && skippedLabels.length > 0) {
        onLog(
          'warn',
          `Auto-skipped ${skippedLabels.length} incomplete profile(s) (${skippedLabels.join(', ')}) — starting ${readyIds.length} ready profile(s). Fix missing PDF/SIM/wallet above.`,
          `${skippedLabels.length}টি অসম্পূর্ণ প্রোফাইল (${skippedLabels.join(', ')}) অটো-স্কিপ করে ${readyIds.length}টি প্রস্তুত প্রোফাইল চালু করা হলো। উপরের তালিকা থেকে সমস্যাগুলো ঠিক করুন।`
        );
        setPreStartWarningActive(false);
        onStartSelected(true, readyIds);
        return;
      }
      setPreStartWarningActive(true);
      window.setTimeout(() => {
        document.getElementById('pre-drop-readiness-anchor')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 60);
      return;
    }
    const shouldBypass = preStartWarningActive;
    setPreStartWarningActive(false);
    onStartSelected(shouldBypass);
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

  const [profileSearch, setProfileSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedProfileIds());
  useEffect(() => subscribePinnedProfiles(setPinnedIds), []);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const realProfiles = useMemo(() => profiles.filter((p) => !p.isDemo), [profiles]);
  const vipProfileCount = useMemo(
    () =>
      realProfiles.filter((p) => p.priorityTag === 'urgent' || p.priorityTag === 'medical').length,
    [realProfiles]
  );
  const visibleRealProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    const filtered = !q
      ? realProfiles
      : realProfiles.filter((p) => {
          const hay = [
            p.label,
            p.applicantName,
            p.phone,
            p.email,
            p.extractedApplicant?.fullName || '',
            p.extractedApplicant?.passportNo || '',
            p.extractedApplicant?.bgdrNo || '',
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
    if (pinnedSet.size === 0) return filtered;
    const pinned = filtered.filter((p) => pinnedSet.has(p.id));
    const rest = filtered.filter((p) => !pinnedSet.has(p.id));
    return [...pinned, ...rest];
  }, [realProfiles, profileSearch, pinnedSet]);
  const profile = activeProfile.isDemo && realProfiles.length > 0 ? realProfiles[0] : activeProfile;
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
    () => realProfiles.filter((p) => profileStates[p.id]?.status === 'running').length,
    [realProfiles, profileStates]
  );

  const confirmedCount = useMemo(
    () =>
      realProfiles.filter(
        (p) =>
          profileStates[p.id]?.status === 'completed' ||
          profileStates[p.id]?.stage === 'confirmed' ||
          Boolean(p.lastConfirmed)
      ).length,
    [realProfiles, profileStates]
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

  const logProfileOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const l of logs) {
      if (!l.profileId || seen.has(l.profileId)) continue;
      seen.set(l.profileId, l.profileLabel || l.profileId);
    }
    return Array.from(seen.entries()).map(([id, label]) => ({id, label}));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logFilter !== 'all' && l.level !== logFilter) return false;
      if (logProfileFilter !== 'all' && l.profileId !== logProfileFilter) return false;
      if (q) {
        const hay = `${l.messageEn} ${l.messageBn} ${l.profileLabel} ${l.level} ${l.timestamp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logFilter, logProfileFilter, logSearch]);

  const hasActiveLogFilter =
    logFilter !== 'all' || logProfileFilter !== 'all' || logSearch.trim().length > 0;

  const exportLogs = () => {
    const source = filteredLogs.length > 0 ? filteredLogs : logs;
    const content = source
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
    a.download = hasActiveLogFilter ? 'slot-master-log-filtered.txt' : 'slot-master-log.txt';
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
            {(() => {
              const pairedProfiles = profiles.some((p) => Boolean(p.androidPairingCode));
              if (!pairedProfiles && deviceHeartbeats.length === 0) return null;
              const onlinePhones = deviceHeartbeats.filter((h) => h.online);
              return (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums ${
                    onlinePhones.length > 0
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                  }`}
                  title={
                    onlinePhones.length > 0
                      ? onlinePhones
                          .map((p) => `${p.deviceName}${p.simPhone ? ` (${p.simPhone})` : ''}`)
                          .join(', ')
                      : lang === 'en'
                      ? 'No Android OTP Sender heartbeat detected in the last 45s'
                      : 'গত ৪৫ সেকেন্ডে কোনো অ্যান্ড্রয়েড OTP ফোনের হার্টবিট পাওয়া যায়নি'
                  }
                >
                  {onlinePhones.length > 0 ? (
                    <Wifi className="h-3 w-3 text-emerald-500 shrink-0" />
                  ) : (
                    <WifiOff className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {onlinePhones.length > 0
                      ? lang === 'en'
                        ? `Phone Online (${onlinePhones.length})`
                        : `ফোন অনলাইন (${onlinePhones.length})`
                      : lang === 'en'
                      ? 'Phone Offline'
                      : 'ফোন অফলাইন'}
                  </span>
                </span>
              );
            })()}
            <FailoverRecoveryBadge
              lang={lang}
              profiles={profiles}
              profileStates={profileStates}
              liveTabStages={liveTabStages}
              smartRetry={smartRetry}
              nowMs={otpTimerNow}
              failoverHistory={failoverHistory}
              onSelectProfile={onSelectProfile}
              onCancelCooldown={onCancelCooldown}
              onFocusLiveTab={onFocusLiveTab}
              onRotateFailoverNow={onRotateFailoverNow}
            />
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
            {onSelectVipProfiles && vipProfileCount > 0 && (
              <button
                type="button"
                onClick={onSelectVipProfiles}
                title={
                  lang === 'en'
                    ? 'Select all urgent/medical VIP profiles in 1 click'
                    : 'সব জরুরি/মেডিকেল VIP প্রোফাইল ১ ক্লিকে নির্বাচন করুন'
                }
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/12 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Star className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'en'
                    ? `Select VIP (${vipProfileCount})`
                    : `VIP নির্বাচন (${vipProfileCount})`}
                </span>
              </button>
            )}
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
              disabled={selectedProfileIds.length === 0 && !activeProfile?.id}
              className="ctrl-btn-spin ctrl-btn-start inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 px-3.5 py-1.5 text-xs font-bold text-white dark:text-slate-950 shadow-sm shadow-emerald-600/25 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {lang === 'en'
                  ? `Start (${selectedProfileIds.length || 1})`
                  : `স্টার্ট (${selectedProfileIds.length || 1})`}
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
              title={
                lang === 'en'
                  ? 'Emergency Pause All currently running profiles immediately'
                  : 'চলমান সব প্রোফাইল জরুরিভাবে এক ক্লিকে পজ করুন'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap ${
                runningCount > 0
                  ? 'border border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-xs'
                  : 'border border-slate-300 dark:border-slate-700 text-amber-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Pause className="h-3.5 w-3.5 fill-current shrink-0" />
              <span>
                {runningCount > 0
                  ? lang === 'en'
                    ? `Emergency Pause (${runningCount})`
                    : `জরুরি সব পজ (${runningCount})`
                  : lang === 'en'
                  ? 'Pause All'
                  : 'সব পজ'}
              </span>
            </button>
            {onRetryAllStuck && stuckProfileCount > 0 && (
              <button
                type="button"
                onClick={onRetryAllStuck}
                title={
                  lang === 'en'
                    ? 'Resume & retry all paused or stuck profiles in priority order'
                    : 'পজ বা আটকে থাকা সব প্রোফাইল প্রায়োরিটি অনুযায়ী ১ ক্লিকে চালু করুন'
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1.5 text-xs font-bold text-sky-800 dark:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'en'
                    ? `Retry Stuck (${stuckProfileCount})`
                    : `আটকা রিট্রাই (${stuckProfileCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onStopAllRunning}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? 'Stop All' : 'সব স্টপ'}</span>
            </button>
            <span className="hidden xl:inline text-[10px] font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap ml-1">
              {lang === 'en'
                ? 'Alt+S Start/Pause · Alt+P Pause All · Alt+Y Retry'
                : 'Alt+S চালু/পজ · Alt+P সব পজ · Alt+Y রিট্রাই'}
            </span>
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
              onClick={onToggleAudioMute}
              title={
                lang === 'en'
                  ? audioEnabled
                    ? 'Mute alert sounds & siren (Alt+M)'
                    : 'Unmute alert sounds (Alt+M)'
                  : audioEnabled
                  ? 'সাউন্ড ও সাইরেন মিউট করুন (Alt+M)'
                  : 'সাউন্ড চালু করুন (Alt+M)'
              }
              aria-label={audioEnabled ? 'Mute alert sounds' : 'Unmute alert sounds'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                audioEnabled
                  ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
              }`}
            >
              {audioEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden xl:inline">
                {audioEnabled
                  ? lang === 'en'
                    ? 'Sound'
                    : 'সাউন্ড'
                  : lang === 'en'
                  ? 'Muted'
                  : 'মিউট'}
              </span>
            </button>

            {onSelectActiveOperator && operators.length > 0 && (
              <AgencyOperatorSwitcher
                lang={lang}
                operators={operators}
                activeOperator={activeOperator}
                records={bookingHistory}
                profiles={profiles}
                profileStates={profileStates}
                onSelectActiveOperator={onSelectActiveOperator}
                onAddOperator={onAddOperator}
              />
            )}

            {onToggleDropFocusMode && (
              <button
                type="button"
                onClick={onToggleDropFocusMode}
                title={
                  lang === 'en'
                    ? 'Distraction-free Drop Focus Mode (Alt+F)'
                    : 'ব্যস্ত ড্রপের জন্য ফোকাস মোড (Alt+F)'
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  dropFocusMode
                    ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {dropFocusMode ? (
                  <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Focus className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
                )}
                <span>
                  {dropFocusMode
                    ? lang === 'en'
                      ? 'Exit Focus'
                      : 'ফোকাস বন্ধ'
                    : lang === 'en'
                    ? 'Focus Mode'
                    : 'ফোকাস মোড'}
                </span>
              </button>
            )}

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
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+T</kbd>{' '}
              {lang === 'en' ? 'Turbo 0.7s / Balanced' : 'টার্বো ০.৭সে. / ব্যালেন্সড'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+M</kbd>{' '}
              {lang === 'en' ? 'Mute Sound & Stop Siren' : 'সাউন্ড মিউট ও সাইরেন বন্ধ'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+N</kbd>{' '}
              {lang === 'en' ? 'Next Profile' : 'পরের প্রোফাইল'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+L</kbd>{' '}
              {lang === 'en' ? 'Multi Sign-In' : 'মাল্টি সাইন-ইন'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+R</kbd>{' '}
              {lang === 'en' ? 'Check Live Server' : 'সার্ভার চেক'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+1/2/3</kbd>{' '}
              {lang === 'en' ? 'Cards / Grid / Split' : 'কার্ড / গ্রিড / স্প্লিট'}
            </span>
            <span>
              <kbd className="font-mono font-bold text-slate-900 dark:text-slate-100">Alt+F</kbd>{' '}
              {lang === 'en' ? 'Drop Focus Mode' : 'ড্রপ ফোকাস মোড'}
            </span>
          </div>
        )}

        {/* Live IVAC Server Latency & Block-Spike Monitor */}
        {(latencyHealth.sampleCount > 0 || latencyHealth.level !== 'healthy') && (
          <div
            className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 transition-colors ${
              latencyHealth.level === 'block_spike'
                ? 'border-rose-500/60 bg-rose-500/12 text-rose-900 dark:text-rose-100'
                : latencyHealth.level === 'high_latency'
                ? 'border-amber-500/55 bg-amber-500/12 text-amber-900 dark:text-amber-100'
                : latencyHealth.level === 'elevated'
                ? 'border-cyan-500/45 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100'
                : 'border-emerald-500/35 bg-emerald-500/[0.06] text-emerald-900 dark:text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                  latencyHealth.level === 'block_spike'
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                    : latencyHealth.level === 'high_latency'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : latencyHealth.level === 'elevated'
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {latencyHealth.level === 'block_spike' || latencyHealth.level === 'high_latency' ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="text-xs font-bold">
                {lang === 'en' ? latencyHealth.labelEn : latencyHealth.labelBn}
              </span>
              {latencyHealth.sparkline.length > 0 && (
                <div
                  className="inline-flex items-end gap-0.5 h-5 px-1.5 py-0.5 rounded bg-slate-950/5 dark:bg-white/5"
                  aria-label="Latency sparkline"
                >
                  {latencyHealth.sparkline.map((ms, idx) => {
                    const maxVal = Math.max(1200, latencyHealth.maxMs || 1200);
                    const pct = Math.max(18, Math.min(100, Math.round((ms / maxVal) * 100)));
                    const barColor =
                      ms >= 2500
                        ? 'bg-rose-500'
                        : ms >= 1200
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';
                    return (
                      <span
                        key={`${idx}-${ms}`}
                        title={`${ms}ms`}
                        className={`w-1.5 rounded-t-xs ${barColor}`}
                        style={{height: `${pct}%`}}
                      />
                    );
                  })}
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums opacity-85">
                {latencyHealth.lastMs !== null && (
                  <span>
                    {lang === 'en' ? 'Last:' : 'শেষ:'} <strong>{latencyHealth.lastMs}ms</strong>
                  </span>
                )}
                {latencyHealth.avgMs !== null && (
                  <span>
                    {lang === 'en' ? 'Avg:' : 'গড়:'} <strong>{latencyHealth.avgMs}ms</strong>
                  </span>
                )}
                {latencyHealth.recentBlockCount > 0 && (
                  <span className="font-bold text-rose-700 dark:text-rose-300">
                    {lang === 'en'
                      ? `Blocks: ${latencyHealth.recentBlockCount}`
                      : `ব্লক: ${latencyHealth.recentBlockCount}`}
                  </span>
                )}
              </div>
            </div>

            {(latencyHealth.level === 'block_spike' || latencyHealth.level === 'high_latency') && (
              <div className="flex items-center gap-1.5 shrink-0">
                {smartRetry.preset !== 'stealth' && (
                  <button
                    type="button"
                    onClick={() => onSelectRetryPreset('stealth')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-900/20 dark:border-white/25 bg-white/85 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-900 dark:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{lang === 'en' ? 'Switch to Stealth' : 'স্টিলথ মোড'}</span>
                  </button>
                )}
                {runningCount > 0 && (
                  <button
                    type="button"
                    onClick={onPauseAllRunning}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <Pause className="h-3 w-3 fill-current" />
                    <span>{lang === 'en' ? `Pause All (${runningCount})` : `সব পজ (${runningCount})`}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Stuck Page URL Recovery Box (New Tab + Copy Cookies) */}
        <StuckUrlRecoveryBar
          lang={lang}
          suggestedUrl={
            paymentRecoverySnapshot?.paymentUrl ||
            liveSlotLockHold?.paymentUrl ||
            paymentUrlsByProfile[profile.id] ||
            ''
          }
          fallbackCookieString={profile.cookieString || ''}
          onCopyFallbackCookies={onCopyPaymentSessionCookies}
          onLog={onLog}
        />

        {/* SMS Sender App -> Chrome Extension Live OTP Arrival Checker */}
        <SmsOtpArrivalChecker
          lang={lang}
          pairingCode={profile.androidPairingCode}
          profileLabel={profile.label}
          simPhone={profile.phone}
          variant="compact"
          onLog={onLog}
        />

        {/* Live 5-Step Automation Debugger, 1-Click Retry, Selector Picker & Mini-HUD Toggle */}
        <IvacStepDebuggerBar
          lang={lang}
          liveTabStages={liveTabStages}
          miniHudMode={miniHudMode}
          onToggleMiniHudMode={toggleMiniHudMode}
          onLog={onLog}
        />

        {/* Cron-Style Scheduling Timer */}
        {!hideSecondaryPanels && (
          <ScheduleTimerBar
            lang={lang}
            schedule={schedule}
            selectedCount={selectedProfileIds.length}
            totalProfiles={profiles.length}
            onScheduleChange={onScheduleChange}
            onWarmUpTabs={handleWarmUpTabsAction}
          />
        )}

        {/* Smart Retry Presets & Adaptive Auto-Cooldown Bar */}
        {!hideSecondaryPanels && (
          <SmartRetryBar
            lang={lang}
            config={smartRetry}
            nowMs={otpTimerNow}
            selectedCount={selectedProfileIds.length}
            onSelectPreset={(preset) => {
              onSelectRetryPreset(preset);
              try {
                const chromeApi = (window as unknown as {chrome?: {storage?: {local?: {set?: (v: Record<string, unknown>) => void}}}}).chrome;
                chromeApi?.storage?.local?.set?.({turboMode: preset === 'turbo'});
              } catch {
                // ignore outside extension
              }
            }}
            onToggleAutoCooldown={onToggleAutoCooldown}
            onCancelCooldown={onCancelCooldown}
          />
        )}

        {/* Express Slot-Lock, Collision Guard & Payment Session Cookie Recovery Bar */}
        {(!hideSecondaryPanels ||
          Boolean(liveSlotLockHold && liveSlotLockHold.expiresAt > otpTimerNow) ||
          Boolean(
            paymentRecoverySnapshot &&
              paymentRecoverySnapshot.status !== 'completed' &&
              paymentRecoverySnapshot.expiresAt > otpTimerNow
          )) &&
          onSlotLockConfigChange && (
            <SlotLockControlBar
              lang={lang}
              config={slotLockConfig}
              activeHold={liveSlotLockHold}
              activeClaimCount={activeClaimCount}
              slotLockClaims={slotLockClaims}
              recoverySnapshot={paymentRecoverySnapshot}
              nowMs={otpTimerNow}
              restoringPayment={restoringPaymentSession}
              onChange={onSlotLockConfigChange}
              onHuntAllNow={onHuntAllNow}
              onFocusPaymentTab={onFocusLockedPaymentTab}
              onRestoreAndRetryPayment={onRestoreAndRetryPayment}
              onCopySessionCookies={onCopyPaymentSessionCookies}
              onClearRecoverySnapshot={onClearPaymentRecoverySnapshot}
            />
          )}

        {/* Turbo Quick-Switch Profile Queue Strip (1-Click Multi-Profile Switching during Peak Drops) */}
        {profiles.length > 1 && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap mr-1">
                <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>{lang === 'en' ? 'Quick Switch:' : 'দ্রুত প্রোফাইল:'}</span>
              </span>
              {profiles.map((p, idx) => {
                const st = profileStates[p.id];
                const isCurrent = p.id === activeProfile.id;
                const isRunning = st?.status === 'running';
                const isConfirmed = st?.stage === 'confirmed' || st?.status === 'completed';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProfile(p.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isCurrent
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1827] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        isConfirmed
                          ? 'bg-emerald-500'
                          : isRunning
                          ? 'bg-sky-500 animate-pulse'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span className="max-w-[115px] truncate">
                      {idx + 1}. {p.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const curIdx = profiles.findIndex((p) => p.id === activeProfile.id);
                const nextProfile = profiles[(curIdx + 1) % profiles.length];
                if (nextProfile) {
                  onSelectProfile(nextProfile.id);
                  onLog(
                    'info',
                    `Quick-switched active profile to "${nextProfile.label}".`,
                    `দ্রুত প্রোফাইল পরিবর্তন হয়েছে: "${nextProfile.label}"।`
                  );
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{lang === 'en' ? 'Next Profile' : 'পরের প্রোফাইল'}</span>
            </button>
          </div>
        )}

        {/* Pre-Drop Readiness Check & Cookie Expiry Warning */}
        {(!hideSecondaryPanels || preStartWarningActive) && (
          <div id="pre-drop-readiness-anchor">
          <PreDropReadinessBar
            lang={lang}
            profiles={profiles}
            selectedProfileIds={selectedProfileIds}
            vaultCredentials={vaultCredentials}
            vaultUnlocked={vaultUnlocked}
            nowMs={otpTimerNow}
            expanded={readinessExpanded}
            triggeredBeforeStart={preStartWarningActive}
            schedule={schedule}
            phoneOnline={phoneOnline}
            audioEnabled={audioEnabled}
            onWarmUpTabs={handleWarmUpTabsAction}
            onToggleAudioMute={onToggleAudioMute}
            onToggleExpanded={() => setReadinessExpanded((prev) => !prev)}
            onStartAnyway={() => {
              setPreStartWarningActive(false);
              setReadinessExpanded(false);
              onStartSelected(true);
            }}
            onDismissPreStart={() => setPreStartWarningActive(false)}
            onEditProfile={onEditProfile}
            onOpenVault={onOpenVault}
            onOpenCookiesSettings={onOpenCookiesSettings}
            onOpenBackup={onOpenBackup}
            onCheckAllSessions={onCheckAllSessions}
          />
          </div>
        )}

        {/* Pre-Drop Session Logout Auto-Warning Banner */}
        {liveSessionLogoutAlert?.active && (
          <div className="rounded-xl border-2 border-rose-500/80 bg-rose-500/12 dark:bg-rose-950/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white shrink-0">
                <LogOut className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-rose-900 dark:text-rose-200 flex flex-wrap items-center gap-1.5">
                  <span>
                    {lang === 'en'
                      ? 'IVAC Session Logged Out Before Drop!'
                      : 'ড্রপের আগে IVAC সেশন লগআউট হয়ে গেছে!'}
                  </span>
                  {liveSessionLogoutAlert.profileLabel && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px]">
                      {liveSessionLogoutAlert.profileLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-rose-800/90 dark:text-rose-300/90">
                  {lang === 'en'
                    ? 'The live IVAC tab returned to /signin. Re-sign-in now before slots open.'
                    : 'লাইভ IVAC ট্যাবটি আবার /signin পেজে চলে এসেছে। স্লট ছাড়ার আগেই দ্রুত পুনরায় সাইন-ইন করুন।'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {liveSessionLogoutAlert.profileId && (
                <button
                  type="button"
                  onClick={() => onHitProfileSignIn(liveSessionLogoutAlert.profileId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Re-Sign-In Now' : 'আবার সাইন-ইন করুন'}</span>
                </button>
              )}
              {liveSessionLogoutAlert.tabId > 0 && onFocusLiveTab && (
                <button
                  type="button"
                  onClick={() => onFocusLiveTab(liveSessionLogoutAlert.tabId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Focus Tab' : 'ট্যাব দেখুন'}</span>
                </button>
              )}
              {onDismissSessionLogoutAlert && (
                <button
                  type="button"
                  onClick={onDismissSessionLogoutAlert}
                  title={lang === 'en' ? 'Dismiss alert' : 'বন্ধ করুন'}
                  className="inline-flex items-center justify-center rounded-lg border border-rose-500/45 p-1.5 text-rose-800 dark:text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Proactive Session Expiry Warning Before Logout Occurs */}
        {showProactiveSessionWarning && (
          <SessionExpiryWarningBar
            lang={lang}
            warnings={sessionExpiryWarnings}
            onReSignIn={(profileId) => onHitProfileSignIn(profileId)}
            onOpenCookiesSettings={onOpenCookiesSettings}
            onFocusTab={(profileId) => {
              const bound = boundTabs[profileId];
              if (bound?.tabId && onFocusLiveTab) {
                onFocusLiveTab(bound.tabId);
              } else {
                const target = profiles.find((p) => p.id === profileId);
                if (target) onLaunchProfileTab(target);
              }
            }}
            onDismiss={() => setSessionWarningDismissedKey(sessionWarningKey)}
          />
        )}

        {/* Distinct Alert Banner When OTP Arrives for a Background (Non-Active) Profile */}
        {backgroundOtpBanner && (
          <div
            role="status"
            className="rounded-lg border border-indigo-500/50 bg-indigo-500/10 dark:bg-indigo-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="min-w-0 text-xs">
                <span className="font-bold text-indigo-900 dark:text-indigo-100">
                  {lang === 'en'
                    ? `OTP received for "${backgroundOtpBanner.profileLabel}"`
                    : `"${backgroundOtpBanner.profileLabel}" প্রোফাইলে OTP এসেছে`}
                </span>
                <span className="ml-2 font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {backgroundOtpBanner.otpCode}
                </span>
                <span className="ml-1.5 text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                  · {backgroundOtpBanner.kind === 'payment'
                    ? lang === 'en'
                      ? 'Payment OTP'
                      : 'পেমেন্ট OTP'
                    : lang === 'en'
                    ? 'Login OTP'
                    : 'লগইন OTP'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onSelectBackgroundOtpProfile && (
                <button
                  type="button"
                  onClick={() => onSelectBackgroundOtpProfile(backgroundOtpBanner.profileId)}
                  className="h-7 rounded-md bg-indigo-600 hover:bg-indigo-500 px-2.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  {lang === 'en' ? 'Open Profile' : 'প্রোফাইল দেখুন'}
                </button>
              )}
              {onDismissBackgroundOtpBanner && (
                <button
                  type="button"
                  onClick={onDismissBackgroundOtpBanner}
                  aria-label={lang === 'en' ? 'Dismiss OTP alert' : 'বন্ধ করুন'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-indigo-500/40 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-500/15 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Concurrent Multi-Profile OTP Queue & SIM-Number Auto Routing Filter */}
        {!hideSecondaryPanels || otpQueue.length > 0 ? (
          onSimFilterChange && onStrictSimOnlyChange ? (
            <OtpQueueStrip
              lang={lang}
              queue={otpQueue}
              simFilter={simFilter}
              strictSimOnly={strictSimOnly}
              knownSimNumbers={knownSimNumbers}
              onSimFilterChange={onSimFilterChange}
              onStrictSimOnlyChange={onStrictSimOnlyChange}
              onResendProfileOtp={onResendProfileOtp}
              onSendDelayedOtpTelegramAlert={onSendDelayedOtpTelegramAlert}
            />
          ) : delayedOtpAlert && delayedOtpAlert.elapsedSec >= 45 ? (
            <div className="rounded-xl border border-amber-500/70 bg-amber-500/12 dark:bg-amber-950/45 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200 flex flex-wrap items-center gap-1.5">
                    <span>
                      {lang === 'en' ? 'SMS OTP Delayed' : 'SMS OTP আসতে দেরি হচ্ছে'}
                    </span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-extrabold tabular-nums">
                      {delayedOtpAlert.elapsedSec}s
                    </span>
                    <span className="text-[11px] font-semibold">· {delayedOtpAlert.profileLabel}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onResendProfileOtp(delayedOtpAlert.profileId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Resend OTP' : 'OTP রিসেন্ড'}</span>
              </button>
            </div>
          ) : null
        ) : null}

        {/* Pulsing Live Captcha Auto-Pause Banner */}
        {liveCaptchaAlert?.active && (
          <div className="rounded-xl border-2 border-amber-500/80 bg-gradient-to-r from-amber-500/18 via-orange-500/12 to-amber-500/18 dark:from-amber-950/65 dark:via-orange-950/50 dark:to-amber-950/65 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950 animate-pulse shrink-0">
                <AlertTriangle className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex flex-wrap items-center gap-1.5">
                  <span>
                    {lang === 'en'
                      ? 'CAPTCHA / Turnstile Detected — Auto-Paused'
                      : 'ক্যাপচা / ক্লাউডফ্লেয়ার এসেছে — অটো-পজ করা হয়েছে'}
                  </span>
                  {liveCaptchaAlert.profileLabel && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px]">
                      {liveCaptchaAlert.profileLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
                  {lang === 'en'
                    ? 'Only this profile is paused — other queued profiles keep running. Solve the checkbox to auto-resume.'
                    : 'শুধুমাত্র এই প্রোফাইলটি পজ আছে — কিউয়ের অন্য প্রোফাইলগুলো চলছে। ক্যাপচা সমাধান করলেই এটি নিজে থেকেই চালু হবে।'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {liveCaptchaAlert.tabId > 0 && onFocusLiveTab && (
                <button
                  type="button"
                  onClick={() => onFocusLiveTab(liveCaptchaAlert.tabId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-xs cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Focus Captcha Tab' : 'ক্যাপচা ট্যাবে যান'}</span>
                </button>
              )}
              {onDismissCaptchaAlert && (
                <button
                  type="button"
                  onClick={onDismissCaptchaAlert}
                  title={lang === 'en' ? 'Dismiss alert' : 'অ্যালার্ট বন্ধ করুন'}
                  className="inline-flex items-center justify-center rounded-lg border border-amber-500/50 p-1.5 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Live Per-Tab Stage Tracker (Real-time IVAC Tab Pipeline) */}
        {(liveTabStages.length > 0 || inExt) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#09121F] px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Radio
                  className={`h-3.5 w-3.5 shrink-0 ${
                    liveTabStages.length > 0
                      ? 'text-emerald-500 animate-pulse'
                      : 'text-slate-400'
                  }`}
                />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Live IVAC Tab Stage Tracker'
                    : 'প্রতিটি লাইভ IVAC ট্যাবের ধাপ ট্র্যাকার'}
                </span>
                <span className="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  {liveTabStages.length} {lang === 'en' ? 'active' : 'ট্যাব চালু'}
                </span>
                {onFocusLiveTab && (() => {
                  const firstCaptcha = liveTabStages.find((t) => t.captchaActive || t.stage === 'captcha');
                  const firstError = liveTabStages.find((t) => Boolean(t.errorCode) || t.stage === 'error_recovery');
                  const firstPay = liveTabStages.find((t) => t.stage === 'payment');
                  const captchaCount = liveTabStages.filter((t) => t.captchaActive || t.stage === 'captcha').length;
                  const errorCount = liveTabStages.filter((t) => Boolean(t.errorCode) || t.stage === 'error_recovery').length;
                  const payCount = liveTabStages.filter((t) => t.stage === 'payment').length;
                  return (
                    <div className="flex flex-wrap items-center gap-1">
                      {firstCaptcha && (
                        <button
                          type="button"
                          onClick={() => onFocusLiveTab(firstCaptcha.tabId)}
                          className="rounded border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
                        >
                          {lang === 'en' ? `Captcha (${captchaCount})` : `ক্যাপচা (${captchaCount})`}
                        </button>
                      )}
                      {firstError && (
                        <button
                          type="button"
                          onClick={() => onFocusLiveTab(firstError.tabId)}
                          className="rounded border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          {lang === 'en' ? `Errors (${errorCount})` : `এরর (${errorCount})`}
                        </button>
                      )}
                      {firstPay && (
                        <button
                          type="button"
                          onClick={() => onFocusLiveTab(firstPay.tabId)}
                          className="rounded border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          {lang === 'en' ? `Pay (${payCount})` : `পেমেন্ট (${payCount})`}
                        </button>
                      )}
                      {tabFreezeReport.frozenTabs.length > 0 && onReloadLiveTab && (
                        <button
                          type="button"
                          onClick={() => {
                            for (const ft of tabFreezeReport.frozenTabs) {
                              lastReloadAtByTabRef.current[ft.tabId] = Date.now();
                              onReloadLiveTab(ft.tabId);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-rose-500/55 bg-rose-500/15 hover:bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>
                            {lang === 'en'
                              ? `Reload Frozen (${tabFreezeReport.frozenTabs.length})`
                              : `ফ্রিজ রিলোড (${tabFreezeReport.frozenTabs.length})`}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onReloadLiveTab && (
                  <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={autoReloadFrozen}
                      onChange={(e) => setAutoReloadFrozen(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span>
                      {lang === 'en' ? 'Auto-reload frozen' : 'ফ্রিজ হলে অটো-রিলোড'}
                    </span>
                  </label>
                )}
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Auto-tracks Login → Notice → PDF → Slot → Pay + fast 408/502/503 recovery'
                    : 'লগইন → নোটিশ → পিডিএফ → স্লট → পেমেন্ট এবং দ্রুত ৪০৮/৫০২/৫০৩ অটো রিকভারি'}
                </span>
              </div>
            </div>

            {onTabWatchdogConfigChange && onTabWatchdogScanNow && onTabWatchdogClearEvents && (
              <TabWatchdogBar
                lang={lang}
                config={effectiveWatchdogConfig}
                state={tabWatchdogState}
                events={tabWatchdogEvents}
                frozenCount={tabFreezeReport.frozenTabs.length}
                onConfigChange={onTabWatchdogConfigChange}
                onScanNow={onTabWatchdogScanNow}
                onClearEvents={onTabWatchdogClearEvents}
              />
            )}

            {liveTabStages.length === 0 ? (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'No appointment.ivacbd.com tab detected yet. Click Multi Sign-In or open an IVAC tab to see live per-tab progress here.'
                  : 'এখনো কোনো appointment.ivacbd.com ট্যাব খোলা নেই। মাল্টি সাইন-ইন বা IVAC ট্যাব খুললেই প্রতিটি ট্যাবের লাইভ ধাপ এখানে দেখাবে।'}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {liveTabStages.map((tab) => {
                  const steps: Array<{key: string; label: string}> = [
                    {key: 'signin', label: lang === 'en' ? 'Login' : 'লগইন'},
                    {key: 'notice', label: lang === 'en' ? 'Notice' : 'নোটিশ'},
                    {key: 'pdf_upload', label: lang === 'en' ? 'PDF' : 'পিডিএফ'},
                    {key: 'slot_check', label: lang === 'en' ? 'Slot' : 'স্লট'},
                    {key: 'payment', label: lang === 'en' ? 'Pay' : 'পেমেন্ট'},
                  ];
                  const stageRank: Record<LiveIvacTabStage, number> = {
                    signin: 0,
                    otp: 0,
                    notice: 1,
                    landing: 1,
                    pdf_upload: 2,
                    form_fill: 2,
                    slot_check: 3,
                    payment: 4,
                    captcha: -1,
                    error_recovery: -1,
                  };
                  const rank = stageRank[tab.stage] ?? 0;
                  const isCaptcha = tab.captchaActive || tab.stage === 'captcha';
                  const isErr = Boolean(tab.errorCode) || tab.stage === 'error_recovery';
                  const isPayment = tab.stage === 'payment';

                  return (
                    <div
                      key={tab.tabId}
                      className={`rounded-lg border px-3 py-2 flex flex-col gap-1.5 ${
                        isCaptcha
                          ? 'border-amber-500/70 bg-amber-500/10'
                          : isErr
                          ? 'border-rose-500/70 bg-rose-500/10'
                          : isPayment
                          ? 'border-emerald-500/65 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1827]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            Tab #{tab.tabId}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {tab.profileLabel || 'IVAC Profile'}
                          </span>
                          {isCaptcha && (
                            <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 animate-pulse shrink-0">
                              CAPTCHA
                            </span>
                          )}
                          {isErr && (
                            <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white shrink-0">
                              {tab.errorCode || 'ERR'} #{tab.retryCount || 1}
                            </span>
                          )}
                          {isPayment && (
                            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 shrink-0">
                              PAYMENT ✓
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {tab.stage === 'slot_check' && (
                            <button
                              type="button"
                              onClick={() => requestExtHuntDateNow(tab.profileId, true)}
                              title={
                                lang === 'en'
                                  ? 'Hunt date & click Continue Booking now'
                                  : 'এখনই ডেট সিলেক্ট ও Continue Booking করুন'
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer shrink-0"
                            >
                              <Zap className="h-3 w-3" />
                              <span>{lang === 'en' ? 'Book' : 'বুক'}</span>
                            </button>
                          )}
                          {(tab.stage === 'notice' || tab.stage === 'pdf_upload') && (
                            <button
                              type="button"
                              onClick={() =>
                                retryExtCurrentStep(
                                  tab.stage === 'pdf_upload' ? 'pdf_upload' : 'confirm_modal'
                                )
                              }
                              title={
                                lang === 'en'
                                  ? 'Retry Confirm / PDF step now'
                                  : 'Confirm / PDF ধাপটি আবার চেষ্টা করুন'
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer shrink-0"
                            >
                              <RefreshCw className="h-2.5 w-2.5" />
                              <span>{lang === 'en' ? 'Retry' : 'রিট্রাই'}</span>
                            </button>
                          )}
                          {onReloadLiveTab && isErr && (
                            <button
                              type="button"
                              onClick={() => onReloadLiveTab(tab.tabId)}
                              title={lang === 'en' ? 'Reload tab' : 'ট্যাব রিলোড করুন'}
                              className="inline-flex items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
                            >
                              <RefreshCw className="h-3 w-3" />
                            </button>
                          )}
                          {onFocusLiveTab && (
                            <button
                              type="button"
                              onClick={() => onFocusLiveTab(tab.tabId)}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer shrink-0"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>{lang === 'en' ? 'Focus' : 'ট্যাব দেখুন'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {steps.map((s, idx) => {
                          const done = rank >= 0 && idx < rank;
                          const current = rank >= 0 && idx === rank;
                          return (
                            <div
                              key={s.key}
                              className={`flex-1 rounded px-1.5 py-0.5 text-center text-[10px] font-bold truncate ${
                                done
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : current
                                  ? 'bg-sky-500 text-white shadow-xs'
                                  : 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {done ? '✓ ' : ''}
                              {s.label}
                            </div>
                          );
                        })}
                      </div>

                      {tab.hint && (
                        <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                          {tab.hint}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {consoleViewMode === 'matrix' ? (
          <ProfileStatusMatrix
            lang={lang}
            profiles={profiles}
            activeProfileId={profile.id}
            profileStates={profileStates}
            selectedProfileIds={selectedProfileIds}
            boundTabs={boundTabs}
            liveTabStages={liveTabStages}
            inCooldown={inCooldown}
            onSelectProfile={onSelectProfile}
            onToggleSelectProfile={onToggleSelectProfile}
            onLaunchProfileTab={onLaunchProfileTab}
            onFocusLiveTab={onFocusLiveTab}
            onReloadLiveTab={onReloadLiveTab}
            onResendProfileOtp={onResendProfileOtp}
            onHitProfileSignIn={onHitProfileSignIn}
            onUpdateProfileOtp={onUpdateProfileOtp}
            onStartProfile={onStartProfile}
            onPauseResumeProfile={onPauseResumeProfile}
            onStopProfile={onStopProfile}
            onConfirmPaymentForProfile={onConfirmPaymentForProfile}
            paymentUrlsByProfile={paymentUrlsByProfile}
            onReopenPaymentLink={onReopenPaymentLink}
            onQuickUpdateMeta={onQuickUpdateMeta}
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
          const renderProfileCard = (p: ProfileSettings, cardIndex: number) => {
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

            const statusTransitionKey = `${p.id}-${pStatus}-${isPaymentConfirmed ? 'paid' : pStage}`;
            const isActivelyGlowing =
              pStatus === 'running' || isPaymentConfirmed || isSlotFoundSuccess || pStatus === 'paused';

            return (
              <motion.div
                key={p.id}
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                onClick={() => onSelectProfile(p.id)}
                transition={{duration: 0.16, ease: 'easeOut'}}
                className={`profile-card-elevate relative overflow-hidden rounded-xl border p-3.5 pb-4 cursor-pointer flex flex-col gap-3 ${cardHighlightClass} ${
                  isActiveView
                    ? isPaymentConfirmed
                      ? 'ring-1 ring-emerald-500/50 dark:ring-emerald-400/45 shadow-md shadow-emerald-900/10 dark:shadow-black/40'
                      : visuals.group === 'payment' || visuals.group === 'paused'
                      ? 'ring-1 ring-amber-400/55 dark:ring-amber-400/45 shadow-md shadow-amber-900/10 dark:shadow-black/40'
                      : visuals.group === 'login'
                      ? 'ring-1 ring-sky-400/50 dark:ring-sky-400/40 shadow-md shadow-sky-900/10 dark:shadow-black/40'
                      : visuals.group === 'slot'
                      ? 'ring-1 ring-teal-400/55 dark:ring-teal-400/45 shadow-md shadow-teal-900/10 dark:shadow-black/40'
                      : 'ring-1 ring-emerald-500/35 dark:ring-emerald-400/35 shadow-md shadow-slate-900/8 dark:shadow-black/40'
                    : ''
                }`}
              >
                {/* Refined 2px top status accent bar with Framer Motion glow pulse when running */}
                {(isActiveView || isPaymentConfirmed || visuals.group !== 'idle') && (
                  <motion.div
                    aria-hidden="true"
                    animate={
                      pStatus === 'running' || isSlotFoundSuccess
                        ? {opacity: [0.65, 1, 0.65]}
                        : {opacity: 0.95}
                    }
                    transition={
                      pStatus === 'running' || isSlotFoundSuccess
                        ? {duration: 1.6, repeat: Infinity, ease: 'easeInOut'}
                        : {duration: 0.25}
                    }
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${
                      isPaymentConfirmed
                        ? 'from-emerald-500 via-green-400 to-teal-400'
                        : visuals.group === 'payment' || visuals.group === 'paused'
                        ? 'from-amber-400 via-orange-400 to-amber-500'
                        : visuals.group === 'stopped'
                        ? 'from-rose-500 via-rose-400 to-orange-400'
                        : visuals.group === 'slot'
                        ? 'from-teal-400 via-cyan-400 to-emerald-400'
                        : visuals.group === 'login'
                        ? 'from-sky-400 via-blue-400 to-cyan-400'
                        : 'from-emerald-500/80 via-teal-400/80 to-cyan-400/80'
                    }`}
                  />
                )}
                {/* Reactive one-shot radial glow sweep whenever round-robin status or stage changes */}
                <AnimatePresence mode="popLayout">
                  {(pStatus !== 'idle' || pStage !== 'idle' || isPaymentConfirmed) && (
                    <motion.span
                      key={statusTransitionKey}
                      aria-hidden="true"
                      initial={{opacity: 0.85, scale: 0.86}}
                      animate={{opacity: 0, scale: 1.12}}
                      exit={{opacity: 0}}
                      transition={{duration: 0.72, ease: [0.16, 1, 0.3, 1]}}
                      className="pointer-events-none absolute inset-0 rounded-xl"
                      style={{
                        background: `radial-gradient(circle at 18% 22%, ${visuals.flashColor}, transparent 74%)`,
                      }}
                    />
                  )}
                </AnimatePresence>
                {/* Continuous subtle ambient corner glow while active round-robin is running or slot-ready */}
                {isActivelyGlowing && (
                  <motion.span
                    aria-hidden="true"
                    animate={{opacity: [0.18, 0.42, 0.18]}}
                    transition={{duration: pStage === 'payment' ? 1.4 : 2.1, repeat: Infinity, ease: 'easeInOut'}}
                    className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full blur-2xl"
                    style={{backgroundColor: visuals.glowColor}}
                  />
                )}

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
                        <motion.span
                          initial={{scale: 0.9, opacity: 0.85}}
                          animate={{scale: [0.95, 2.25], opacity: [0.88, 0]}}
                          transition={{
                            duration: pStage === 'payment' ? 1.2 : 1.55,
                            repeat: Infinity,
                            ease: 'easeOut',
                          }}
                          className={`absolute inline-flex h-full w-full rounded-full ${visuals.pingColor}`}
                        />
                      )}
                      <span
                        className={`relative inline-flex h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#0D1624] transition-all duration-300 ${visuals.dotColor} ${visuals.dotGlowClass}`}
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
                          {!p.isDemo && !evaluateStrictPreUploadIdentity(p, otpTimerNow).passed && (
                            <span
                              title={
                                lang === 'en'
                                  ? 'Blocked: Passport or DOB verification mismatch — fix before upload/start'
                                  : 'ব্লকড: পাসপোর্ট বা জন্মতারিখ গরমিল — আপলোড/স্টার্টের আগে ঠিক করুন'
                              }
                              className="rounded border border-rose-500/50 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase leading-none text-rose-700 dark:text-rose-300 shrink-0"
                            >
                              {lang === 'en' ? 'ID BLOCK' : 'ID ব্লক'}
                            </span>
                          )}
                          {!p.isDemo && pinnedSet.has(p.id) && (
                            <Pin
                              className="h-3 w-3 text-amber-500 fill-amber-500/80 shrink-0"
                              aria-label={lang === 'en' ? 'Pinned profile' : 'পিন করা প্রোফাইল'}
                            />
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
                          <motion.span
                            key={`badge-${statusTransitionKey}`}
                            initial={{scale: 0.84, opacity: 0.55}}
                            animate={{scale: 1, opacity: 1}}
                            transition={{type: 'spring', stiffness: 480, damping: 24}}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase leading-none shrink-0 transition-shadow duration-300 ${statusColor} ${
                              isPaymentConfirmed
                                ? 'slot-success-ring-green'
                                : isSlotFoundSuccess
                                ? 'slot-success-ring-amber'
                                : ''
                            }`}
                          >
                            {(pStatus === 'running' || pStatus === 'paused' || hasSlotSucceeded) && (
                              <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                                {(pStatus === 'running' || isSlotFoundSuccess) && (
                                  <motion.span
                                    animate={{scale: [1, 2.3], opacity: [0.85, 0]}}
                                    transition={{duration: 1.35, repeat: Infinity, ease: 'easeOut'}}
                                    className={`absolute inline-flex h-full w-full rounded-full ${
                                      isPaymentConfirmed
                                        ? 'bg-white dark:bg-slate-950'
                                        : visuals.pingColor
                                    }`}
                                  />
                                )}
                                <span
                                  className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                                    isPaymentConfirmed
                                      ? 'bg-white dark:bg-slate-950'
                                      : visuals.dotColor
                                  }`}
                                />
                              </span>
                            )}
                            {statusLabel}
                          </motion.span>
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
                        {!p.isDemo && (
                          <button
                            type="button"
                            onClick={() => setPinnedIds(togglePinnedProfileId(p.id))}
                            title={
                              pinnedSet.has(p.id)
                                ? lang === 'en'
                                  ? 'Unpin from top'
                                  : 'টপ থেকে আনপিন করুন'
                                : lang === 'en'
                                ? 'Pin to top of queue'
                                : 'কিউর টপে পিন করুন'
                            }
                            aria-label={pinnedSet.has(p.id) ? `Unpin ${p.label}` : `Pin ${p.label}`}
                            className={`p-1 rounded-md border cursor-pointer transition-colors ${
                              pinnedSet.has(p.id)
                                ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25'
                                : 'border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 hover:border-amber-500/40'
                            }`}
                          >
                            <Pin className={`h-3 w-3 ${pinnedSet.has(p.id) ? 'fill-current' : ''}`} />
                          </button>
                        )}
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

                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {pState?.currentDate || p.lastConfirmed?.date || p.preferredDates[0] || '—'}
                        {(pState?.autoHealedCount || 0) > 0
                          ? ` · ${pState?.autoHealedCount} sync`
                          : ''}
                      </span>
                      <div className="inline-flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfileCredentials(p.id, {
                              retryIntervalSec: Math.max(1, (Number(p.retryIntervalSec) || 2) - 1),
                            })
                          }
                          title={lang === 'en' ? 'Faster retry (-1s)' : 'দ্রুত রিট্রাই (-১সে)'}
                          className="h-4 w-4 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-[10px] font-bold leading-none text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="min-w-[22px] text-center text-[10px] font-bold text-slate-700 dark:text-slate-200">
                          {Math.max(1, Number(p.retryIntervalSec) || 2)}s
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfileCredentials(p.id, {
                              retryIntervalSec: Math.min(60, (Number(p.retryIntervalSec) || 2) + 1),
                            })
                          }
                          title={lang === 'en' ? 'Slower retry (+1s)' : 'ধীর রিট্রাই (+১সে)'}
                          className="h-4 w-4 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-[10px] font-bold leading-none text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfileCredentials(p.id, {
                              smartDateRotation: !(p.smartDateRotation !== false),
                            })
                          }
                          title={
                            lang === 'en'
                              ? 'Auto-rotate backup preferred dates when no slot is found'
                              : 'স্লট না পেলে বিকল্প তারিখে অটো-রোটেট চালু/বন্ধ'
                          }
                          className={`ml-0.5 rounded border px-1 py-0.5 text-[9px] font-sans font-bold cursor-pointer ${
                            p.smartDateRotation !== false
                              ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          {lang === 'en' ? 'Rotate' : 'রোটেট'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfileCredentials(p.id, {
                              autoFailoverOnBlock: !(p.autoFailoverOnBlock !== false),
                            })
                          }
                          title={
                            lang === 'en'
                              ? 'Auto-failover to next verified profile on Cloudflare block or empty cycles'
                              : 'ক্লাউডফ্লেয়ার ব্লক বা খালি সাইকেলে পরের ভেরিফায়েড প্রোফাইলে অটো-ফেইলওভার চালু/বন্ধ'
                          }
                          className={`rounded border px-1 py-0.5 text-[9px] font-sans font-bold cursor-pointer ${
                            p.autoFailoverOnBlock !== false
                              ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          {lang === 'en' ? 'Failover' : 'ফেইলওভার'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mini 7-Step Working Stage Strip with Animated Active Pulse Segment */}
                <div className="relative z-10 flex items-center gap-1" title={compactStageText}>
                  {STAGE_ORDER.map((st, idx) => {
                    const done =
                      isPaymentConfirmed || (stageIdx >= 0 && idx < stageIdx);
                    const current = !isPaymentConfirmed && pStage === st;
                    return (
                      <motion.span
                        key={st}
                        title={stageLabelMap[st]}
                        animate={
                          current && pStatus === 'running'
                            ? {opacity: [0.55, 1, 0.55], scaleY: [1, 1.35, 1]}
                            : {opacity: 1, scaleY: 1}
                        }
                        transition={
                          current && pStatus === 'running'
                            ? {duration: 1.2, repeat: Infinity, ease: 'easeInOut'}
                            : {duration: 0.2}
                        }
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          done
                            ? isPaymentConfirmed
                              ? 'bg-green-500'
                              : 'bg-emerald-500'
                            : current
                            ? pStage === 'payment'
                              ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]'
                              : pStage === 'login'
                              ? 'bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.75)]'
                              : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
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

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDownloadSlip(p)}
                        title={
                          lang === 'en'
                            ? `Download Payment Slip (${p.label})`
                            : `${p.label} পেমেন্ট স্লিপ ডাউনলোড`
                        }
                        aria-label={`Download Payment Slip for ${p.label}`}
                        className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 text-[11px] font-bold text-white dark:text-slate-950 shadow-xs shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
                      </button>
                      {onPrintSlip && (
                        <button
                          type="button"
                          onClick={() => onPrintSlip(p)}
                          title={lang === 'en' ? 'Print Payment Slip' : 'পেমেন্ট স্লিপ প্রিন্ট'}
                          aria-label={`Print Payment Slip for ${p.label}`}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors shrink-0"
                        >
                          <Printer className="h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onShareSlip(p)}
                        title={lang === 'en' ? 'Share Payment Slip' : 'পেমেন্ট স্লিপ শেয়ার'}
                        aria-label={`Share Payment Slip for ${p.label}`}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors shrink-0"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'en' ? 'Share' : 'শেয়ার'}</span>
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
                <div className="space-y-3">
                  <div className="relative max-w-md">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={profileSearch}
                      onChange={(e) => setProfileSearch(e.target.value)}
                      placeholder={
                        lang === 'en'
                          ? 'Search profile by name, phone, passport, BGDR, or email...'
                          : 'প্রোফাইল নাম, ফোন, পাসপোর্ট, BGDR বা ইমেইল দিয়ে খুঁজুন...'
                      }
                      aria-label={lang === 'en' ? 'Search profiles' : 'প্রোফাইল খুঁজুন'}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                    {profileSearch && (
                      <button
                        type="button"
                        onClick={() => setProfileSearch('')}
                        aria-label={lang === 'en' ? 'Clear search' : 'সার্চ মুছুন'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {visibleRealProfiles.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? `No profile matched "${profileSearch}".`
                        : `"${profileSearch}"-এর সাথে কোনো প্রোফাইল মেলেনি।`}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      <AnimatePresence mode="popLayout">
                        {visibleRealProfiles.map((p, idx) => renderProfileCard(p, idx))}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()
        )}
      </section>

      {/* Date Server Update Auto-Detect & Self-Heal Full Report Panel */}
      {!hideSecondaryPanels && (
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

        {/* 24-Hour Visual Calendar Heatmap of Per-Date Slot Availability Peaks */}
        <DateAvailabilityHeatmap
          lang={lang}
          serverSync={serverSync}
          slotDropHistory={slotDropHistory}
        />

        {/* Expandable Complete Report History with Diagnostics Filter Tabs */}
        {showFullHealReport && (() => {
          const allEntries =
            serverSync.reportHistory && serverSync.reportHistory.length > 0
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
                ];
          const isHealEntry = (e: (typeof allEntries)[number]) =>
            /heal|update|adapt|resolv|recover|retry/i.test(`${e.status} ${e.noteEn}`);
          const isErrorEntry = (e: (typeof allEntries)[number]) =>
            /err|500|502|503|504|429|timeout|busy|offline|cloudflare|fail/i.test(
              `${e.status} ${e.noteEn}`
            );
          const isOpenEntry = (e: (typeof allEntries)[number]) =>
            e.status === 'dates_open' || /dates?\s+open|server\s+open/i.test(e.noteEn);
          const healCount = allEntries.filter(isHealEntry).length;
          const errCount = allEntries.filter(isErrorEntry).length;
          const openCount = allEntries.filter(isOpenEntry).length;
          const filteredEntries = allEntries.filter((e) => {
            if (healFilter === 'heals') return isHealEntry(e);
            if (healFilter === 'errors') return isErrorEntry(e);
            if (healFilter === 'open') return isOpenEntry(e);
            return true;
          });
          return (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#060C14] p-3 space-y-2 max-h-72 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Pre-Drop Diagnostics & Auto-Heal History'
                    : 'প্রি-ড্রপ ডায়াগনস্টিক ও অটো-সমাধান হিস্ট্রি'}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      {id: 'all', en: `All (${allEntries.length})`, bn: `সব (${allEntries.length})`},
                      {id: 'heals', en: `Heals (${healCount})`, bn: `সমাধান (${healCount})`},
                      {id: 'errors', en: `Errors (${errCount})`, bn: `ইরর (${errCount})`},
                      {id: 'open', en: `Open (${openCount})`, bn: `ওপেন (${openCount})`},
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHealFilter(tab.id)}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                        healFilter === tab.id
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lang === 'en' ? tab.en : tab.bn}
                    </button>
                  ))}
                </div>
              </div>
              {filteredEntries.length === 0 ? (
                <div className="rounded-md border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'No matching diagnostic entries in this filter.'
                    : 'এই ফিল্টারে কোনো ডায়াগনস্টিক রিপোর্ট নেই।'}
                </div>
              ) : (
                filteredEntries.map((entry) => (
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
                              : isErrorEntry(entry)
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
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
                ))
              )}
            </div>
          );
        })()}
      </section>
      )}

      {/* Main Split: Active Profile Control Surface + Live Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className={hideSecondaryPanels ? 'xl:col-span-12 space-y-5' : 'xl:col-span-7 space-y-5'}>
          {/* Slot Found & Payment Gateway Auto-OTP Panel */}
          <AnimatePresence>
            {!profile.isDemo && (state.foundDate || state.stage === 'payment' || state.stage === 'confirmed') && (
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
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (profile.lastConfirmed) {
                          printBookingReceiptIframe(profile.lastConfirmed, lang);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Print Receipt' : 'রিসিট প্রিন্ট'}</span>
                    </button>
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

        {/* Right Column: Live Activity Log */}
        {!hideSecondaryPanels && (
        <aside className="xl:col-span-5 space-y-5">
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

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[140px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder={lang === 'en' ? 'Search logs...' : 'লগে খুঁজুন...'}
                    aria-label={lang === 'en' ? 'Search activity logs' : 'অ্যাক্টিভিটি লগ খুঁজুন'}
                    className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-8 pr-7 py-1 text-[11px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  {logSearch && (
                    <button
                      type="button"
                      onClick={() => setLogSearch('')}
                      aria-label={lang === 'en' ? 'Clear log search' : 'সার্চ মুছুন'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                {logProfileOptions.length > 1 && (
                  <select
                    value={logProfileFilter}
                    onChange={(e) => setLogProfileFilter(e.target.value)}
                    aria-label={lang === 'en' ? 'Filter logs by profile' : 'প্রোফাইল অনুযায়ী লগ ফিল্টার'}
                    className="max-w-[150px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="all">{lang === 'en' ? 'All Profiles' : 'সব প্রোফাইল'}</option>
                    {logProfileOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
                {hasActiveLogFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogFilter('all');
                      setLogProfileFilter('all');
                      setLogSearch('');
                    }}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'en' ? 'Reset' : 'রিসেট'}
                  </button>
                )}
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
        )}
      </div>

      {/* Live Slot Opening History Chart by Center */}
      {!hideSecondaryPanels && onLogManualSlotOpening && onClearSlotDropHistory && (
        <SlotDropHistoryChart
          lang={lang}
          entries={slotDropHistory}
          activeProfile={activeProfile}
          onLogManualOpening={onLogManualSlotOpening}
          onClearHistory={onClearSlotDropHistory}
        />
      )}

      {/* Agency Monthly Revenue & Operator Leaderboard Dashboard */}
      {!hideSecondaryPanels && onSelectActiveOperator && onAddOperator && onRemoveOperator && (
        <AgencyFinanceDashboard
          lang={lang}
          records={bookingHistory}
          operators={operators}
          activeOperator={activeOperator}
          onSelectActiveOperator={onSelectActiveOperator}
          onAddOperator={onAddOperator}
          onRemoveOperator={onRemoveOperator}
          profiles={profiles}
          profileStates={profileStates}
        />
      )}

      {/* Local Booking History & 1-Click Printable Client Receipts */}
      {!hideSecondaryPanels && (
        <BookingHistoryCard
          lang={lang}
          records={bookingHistory}
          onUpdateRecord={onUpdateBookingRecord}
          onDeleteRecord={onDeleteBookingRecord}
          onClearAll={onClearBookingHistory}
          onRetrySlipBackup={onRetrySlipBackup}
          onLog={(level, en, bn) => onLog(level, en, bn)}
        />
      )}
    </div>
  );
}
