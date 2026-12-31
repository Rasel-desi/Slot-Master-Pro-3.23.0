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
  Share2,
  ReceiptText,
  ChevronDown,
  ChevronUp,
  Globe,
  LogIn,
  KeyRound,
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
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {COPY} from '../data/i18n';
import {IVAC_MISSIONS, PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import {
  isChromeExtension,
  type ExtLiveCaptchaAlert,
} from '../utils/extRuntime';
import {AgencyFinanceDashboard} from './AgencyFinanceDashboard';
import {AgencyOperatorSwitcher} from './AgencyOperatorSwitcher';
import {BookingHistoryCard, printBookingReceiptIframe} from './BookingHistoryCard';
import {IvacStepDebuggerBar} from './IvacStepDebuggerBar';
import {MiniHudPanel} from './MiniHudPanel';
import {PreDropReadinessBar, evaluateProfilesReadiness} from './PreDropReadinessBar';
import {ProfileStatusMatrix} from './ProfileStatusMatrix';
import {ScheduleTimerBar} from './ScheduleTimerBar';
import {DateAvailabilityHeatmap} from './DateAvailabilityHeatmap';
import {SlotDropHistoryChart} from './SlotDropHistoryChart';
import {SlotLockControlBar} from './SlotLockControlBar';
import {StuckUrlRecoveryBar} from './StuckUrlRecoveryBar';
import {SmsOtpArrivalChecker} from './SmsOtpArrivalChecker';
import {SmartRetryBar} from './SmartRetryBar';
import {FailoverRecoveryBadge} from './FailoverRecoveryBadge';
import {RushCommandCenter} from './RushCommandCenter';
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
import type {FailoverRotationEvent} from '../utils/runnerSafeguards';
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
  staggerApplied?: boolean;
  onApplyAntiBlockStagger?: () => void;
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
  staggerApplied = false,
  onApplyAntiBlockStagger,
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
  const [copiedPaymentField, setCopiedPaymentField] = useState<string | null>(null);
  const [readinessExpanded, setReadinessExpanded] = useState(false);
  const [preStartWarningActive, setPreStartWarningActive] = useState(false);
  const [showHotkeysBar, setShowHotkeysBar] = useState(false);
  const [sessionWarningDismissedKey, setSessionWarningDismissedKey] = useState<string>('');
  const [autoReloadFrozen] = useState<boolean>(() => {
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
  const [showSecondaryTools, setShowSecondaryTools] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('smp_show_extra_run_bars') === '1';
    } catch {
      return false;
    }
  });
  const toggleSecondaryTools = () => {
    setShowSecondaryTools((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('smp_show_extra_run_bars', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const hideSecondaryPanels = Boolean(dropFocusMode || miniHudMode);
  const showExtraUtilityBars = Boolean(!hideSecondaryPanels && showSecondaryTools);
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

  const realProfiles = useMemo(() => profiles.filter((p) => !p.isDemo), [profiles]);
  const vipProfileCount = useMemo(
    () =>
      realProfiles.filter((p) => p.priorityTag === 'urgent' || p.priorityTag === 'medical').length,
    [realProfiles]
  );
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

            <button
              type="button"
              onClick={toggleMiniHudMode}
              title={
                lang === 'en'
                  ? 'Open HUD Panel (Per-profile Login, OTP, Server Open Alerts & Live Step Debugger)'
                  : 'HUD প্যানেল খুলুন (প্রতিটি প্রোফাইলের লগইন, OTP, সার্ভার ওপেন নোটিফিকেশন ও লাইভ স্টেপ ডিবাগার)'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                miniHudMode
                  ? 'border-cyan-500 bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950 shadow-xs'
                  : 'border-cyan-500/45 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>
                {miniHudMode
                  ? lang === 'en'
                    ? 'Exit HUD'
                    : 'HUD বন্ধ'
                  : lang === 'en'
                  ? 'HUD Panel'
                  : 'HUD প্যানেল'}
              </span>
            </button>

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

        {/* 12 PM Rush Command Center: Priority Tab Action Radar + Multi-Tab 403/429 Shield + Focus Toggle */}
        <RushCommandCenter
          lang={lang}
          liveTabStages={liveTabStages}
          smartRetry={smartRetry}
          nowMs={otpTimerNow}
          runningCount={runningCount}
          selectedCount={selectedProfileIds.length}
          dropFocusMode={dropFocusMode}
          showSecondaryTools={showSecondaryTools}
          staggerApplied={staggerApplied}
          onToggleDropFocusMode={onToggleDropFocusMode}
          onToggleSecondaryTools={toggleSecondaryTools}
          onFocusLiveTab={onFocusLiveTab}
          onReloadLiveTab={onReloadLiveTab}
          onSelectShieldPreset={(preset, staggerMs) => {
            onSelectRetryPreset(preset);
            try {
              const chromeApi = (
                window as unknown as {
                  chrome?: {storage?: {local?: {set?: (v: Record<string, unknown>) => void}}};
                }
              ).chrome;
              chromeApi?.storage?.local?.set?.({
                turboMode: preset === 'turbo',
                antiBlockStaggerMs: staggerMs,
              });
            } catch {
              // ignore outside extension
            }
          }}
          onApplyAntiBlockStagger={() => {
            if (onApplyAntiBlockStagger) {
              onApplyAntiBlockStagger();
            } else {
              onSelectRetryPreset('balanced');
            }
          }}
          onCancelCooldown={onCancelCooldown}
          onRotateFailoverNow={onRotateFailoverNow}
        />

        {/* Stuck Page URL Recovery Box (Auto-Populated Live/Stuck URL + Open with Session Cookies) */}
        <StuckUrlRecoveryBar
          lang={lang}
          suggestedUrl={
            paymentRecoverySnapshot?.paymentUrl ||
            liveSlotLockHold?.paymentUrl ||
            paymentUrlsByProfile[profile.id] ||
            ''
          }
          liveTabStages={liveTabStages}
          activeBoundTabUrl={boundTabs[profile.id]?.url || ''}
          fallbackCookieString={profile.cookieString || ''}
          onCopyFallbackCookies={onCopyPaymentSessionCookies}
          onLog={onLog}
        />

        {/* Secondary Utility Bars (Collapsed cleanly during 12 PM Rush; 1-click expandable via Extra Bars) */}
        {showExtraUtilityBars && (
          <>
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
            <ScheduleTimerBar
              lang={lang}
              schedule={schedule}
              selectedCount={selectedProfileIds.length}
              totalProfiles={profiles.length}
              onScheduleChange={onScheduleChange}
              onWarmUpTabs={handleWarmUpTabsAction}
            />

            {/* Smart Retry Presets & Adaptive Auto-Cooldown Bar */}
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
          </>
        )}

        {/* Express Slot-Lock, Collision Guard & Payment Session Cookie Recovery Bar */}
        {(showExtraUtilityBars ||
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
        {(showExtraUtilityBars || preStartWarningActive) && (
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

        {/* Tab Watchdog Recovery Strip (when live tabs or extension active) */}
        {(liveTabStages.length > 0 || inExt) &&
          onTabWatchdogConfigChange &&
          onTabWatchdogScanNow &&
          onTabWatchdogClearEvents && (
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

        {miniHudMode ? (
          <MiniHudPanel
            lang={lang}
            profiles={realProfiles.length > 0 ? realProfiles : profiles}
            activeProfile={profile}
            profileStates={profileStates}
            selectedProfileIds={selectedProfileIds}
            boundTabs={boundTabs}
            serverSync={serverSync}
            liveTabStages={liveTabStages}
            liveOtpTimer={liveOtpTimer}
            otpTimerNow={otpTimerNow}
            onExitMiniHud={toggleMiniHudMode}
            onSelectProfile={onSelectProfile}
            onLaunchProfileTab={onLaunchProfileTab}
            onHitProfileSignIn={onHitProfileSignIn}
            onUpdateProfileCredentials={onUpdateProfileCredentials}
            onUpdateProfileOtp={onUpdateProfileOtp}
            onResendProfileOtp={onResendProfileOtp}
            onStartProfile={onStartProfile}
            onPauseResumeProfile={onPauseResumeProfile}
            onStopProfile={onStopProfile}
            onStartSelected={handleStartSelectedChecked}
            onCheckLiveDateServer={onCheckLiveDateServer}
            onLog={onLog}
          />
        ) : consoleViewMode === 'matrix' ? (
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
        ) : null}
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
