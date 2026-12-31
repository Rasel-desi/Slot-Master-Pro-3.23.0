import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Copy, CreditCard, ExternalLink, Power, Puzzle, RotateCcw, Settings, ShieldCheck, Smartphone, X} from 'lucide-react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {AdminBrandLogo} from './components/AdminBrandLogo';
import {ExtensionHeader} from './components/ExtensionHeader';
import {OtpReceiveLinkBar} from './components/OtpReceiveLinkBar';
import {RunConsole} from './components/RunConsole';
import {TopSlotOpenBanner} from './components/TopSlotOpenBanner';
import {LiveIdentityMismatchBanner} from './components/LiveIdentityMismatchBanner';
import {LiveTabStageTrackerBar} from './components/LiveTabStageTrackerBar';
import {LiveServerStatusStrip} from './components/LiveServerStatusStrip';
import {QuickSignInOtpCard} from './components/QuickSignInOtpCard';
import {VersionUpdateBanner} from './components/VersionUpdateBanner';
import {LiveBroadcastBanner} from './components/LiveBroadcastBanner';
import {ExpiryRenewalBanner} from './components/ExpiryRenewalBanner';
import {SelfRenewalModal} from './components/SelfRenewalModal';
import {findProfileIdentityMismatches} from './components/PreDropReadinessBar';
import {
  computeAdaptivePollDelayMs,
  computeCooldownJitterSec,
  computeJitteredBackoffSec,
} from './utils/retryBackoff';
import {
  evaluateFailoverTrigger,
  evaluateStrictPreUploadIdentity,
  selectNextFailoverCandidate,
  type FailoverRotationEvent,
} from './utils/runnerSafeguards';
import {SessionLimitOverlay, type SessionBlockState} from './components/SessionLimitOverlay';
import {
  computeCloudProfileFingerprint,
  deleteCloudProfileById,
  deleteUserCloudVault,
  fetchUserCloudProfiles,
  fetchUserCloudVault,
  mergeCloudProfilesIntoLocal,
  pushAllProfilesToCloud,
  pushEncryptedVaultToCloud,
  subscribeUserCloudProfiles,
  syncSingleProfileToCloud,
  type CloudProfileRecord,
  type CloudVaultRecord,
} from './utils/cloudProfileSync';
import {auth} from './firebase';
import {
  BUILD_APP_VERSION,
  compareSemver,
  formatBrandTitle,
  getLastSeenAppVersion,
  resolveHighestVersion,
  saveLastSeenAppVersion,
} from './utils/appVersion';
import {
  bindFirstDeviceToSubscription,
  checkIsAdminUser,
  claimActiveSessionLease,
  clearStoredExtPass,
  DEFAULT_SUBSCRIPTION_CONFIG,
  ensureLoginApprovalRequest,
  fetchSubscriptionConfig,
  getEffectiveQuotas,
  isSubscriptionCurrentlyActive,
  loadStoredExtPass,
  releaseActiveSessionLease,
  reportSubscriberClientVersion,
  signOutUser,
  subscribeAllSubscriptionRequests,
  subscribeMySubscriptionRequests,
  subscribeSubscriptionConfig,
  subscribeUserSubscription,
  verifyExtensionAccessPass,
  type SubscriptionAppConfig,
  type SubscriptionRequestRecord,
  type UserSubscriptionRecord,
  type VerifiedExtPassInfo,
} from './utils/subscriptionService';
import {
  getBrowserDeviceLabel,
  getOrCreateBrowserDeviceId,
  getOrCreateTabSessionId,
  startLocalTabGuard,
  type LocalTabGuardHandle,
} from './utils/sessionGuard';

const ProfilesManager = lazy(() =>
  import('./components/ProfilesManager').then((m) => ({default: m.ProfilesManager}))
);
const VaultAndCookies = lazy(() =>
  import('./components/VaultAndCookies').then((m) => ({default: m.VaultAndCookies}))
);
const AndroidBridgePanel = lazy(() =>
  import('./components/AndroidBridgePanel').then((m) => ({default: m.AndroidBridgePanel}))
);
const ExtensionShowcase = lazy(() =>
  import('./components/ExtensionShowcase').then((m) => ({default: m.ExtensionShowcase}))
);
const MobileOtpSender = lazy(() =>
  import('./components/MobileOtpSender').then((m) => ({default: m.MobileOtpSender}))
);
const AudioSettingsPanel = lazy(() =>
  import('./components/AudioSettingsPanel').then((m) => ({default: m.AudioSettingsPanel}))
);
const WebhookSettingsPanel = lazy(() =>
  import('./components/WebhookSettingsPanel').then((m) => ({default: m.WebhookSettingsPanel}))
);
const EncryptedBackupModal = lazy(() =>
  import('./components/EncryptedBackupModal').then((m) => ({default: m.EncryptedBackupModal}))
);
const SettingsPanel = lazy(() =>
  import('./components/SettingsPanel').then((m) => ({default: m.SettingsPanel}))
);
const DemoServicesPanel = lazy(() =>
  import('./components/DemoServicesPanel').then((m) => ({default: m.DemoServicesPanel}))
);
const OtpAnalyticsTab = lazy(() =>
  import('./components/OtpAnalyticsTab').then((m) => ({default: m.OtpAnalyticsTab}))
);
import {
  appendOtpDeliveryMetric,
  clearOtpDeliveryMetrics,
  detectMobileOperator,
  loadOtpDeliveryMetrics,
  type MobileOperator,
  type OtpDeliveryMetric,
} from './utils/otpAnalytics';
import {SubscriptionAdminPanel} from './components/SubscriptionAdminPanel';
import {SubscriptionGate} from './components/SubscriptionGate';
import {ExtensionQuickUpdaterModal} from './components/ExtensionQuickUpdaterModal';
import {COPY} from './data/i18n';
import {
  createDefaultProfile,
  createDemoSandboxProfile,
  DEMO_PROFILE_ID,
  isLegacyDemoOrPresetProfile,
  IVAC_MISSIONS,
  TIME_SLOTS,
} from './data/ivacCatalog';
import {useOnlineStatus} from './hooks/usePWAInstall';
import type {
  ActiveTab,
  AndroidDeviceHeartbeat,
  AndroidOtpEvent,
  AudioConfig,
  ConsoleViewMode,
  DateServerReportEntry,
  DateServerSnapshot,
  DateServerSyncStatus,
  Language,
  LiveOtpTimerState,
  LivePaymentLinkAlert,
  LivePaymentSlipCapturedEvent,
  LiveSessionLogoutAlert,
  LiveTabStageInfo,
  LogEntry,
  PaymentProvider,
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
  ThemeMode,
  VaultCredential,
  WebhookConfig,
} from './types';
import {RETRY_PRESETS} from './components/SmartRetryBar';
import {
  DEFAULT_AUDIO_CONFIG,
  mergeAudioConfig,
  playBackgroundProfileOtpSound,
  playCaptchaAlertSound,
  playOtpSlowWarningSound,
  playOtpSound,
  playPaymentConfirmedSound,
  playPaymentFailSound,
  playPaymentPageReachedAlarm,
  playSlotFoundSound,
  requestNotificationPermission,
  stopPaymentEmergencySiren,
  subscribeEmergencySiren,
  triggerNotification,
  unlockAudioContext,
} from './utils/audio';
import {
  clearEncryptedVault,
  getRawEncryptedVaultBlob,
  hasEncryptedVault,
  restoreRawEncryptedVaultBlob,
  saveEncryptedVault,
  unlockEncryptedVault,
} from './utils/cryptoVault';
import {deletePdfFile} from './utils/pdfStore';
import {
  DEFAULT_WEBHOOK_CONFIG,
  dispatchWebhookNotification,
  hasActiveWebhookChannel,
  mergeWebhookConfig,
} from './utils/webhook';
import {
  DEFAULT_SCHEDULE_CONFIG,
  getTriggerKey,
  mergeScheduleConfig,
} from './utils/cronScheduler';
import {
  buildConcurrentOtpQueue,
  evaluateSimOtpRouting,
} from './utils/otpRouting';
import {extractPaymentRefFromUrl} from './utils/agencyTargets';
import {analyzeProfileCookies} from './utils/cookieHealth';
import {
  DEFAULT_WATCHDOG_CONFIG,
  sanitizeWatchdogConfig,
  WATCHDOG_CONFIG_STORAGE_KEY,
} from './utils/tabHealth';
import {
  buildSlotLockKey,
  DEFAULT_SLOT_LOCK_CONFIG,
  findConflictingSlotClaim,
  rankTimeSlotLabels,
  releaseProfileSlotClaims,
  sanitizeSlotLockConfig,
  type PaymentSessionRecoverySnapshot,
  type SlotLockClaim,
  type SlotLockConfig,
} from './utils/slotLock';
import {downloadPaymentSlipPng, printPaymentSlip, sharePaymentSlip} from './utils/paymentSlip';
import {
  buildExtProfilePayload,
  claimExtSlotLock,
  clearExtCaptchaAlert,
  clearExtPaymentFailAlert,
  clearExtPaymentLinkAlert,
  clearExtPaymentRecoverySnapshot,
  clearExtSessionLogoutAlert,
  type LiveIdentityMismatchAlert,
  type LivePaymentFailAlert,
  focusExtTab,
  getExtPaymentRecoveryCookies,
  getInstalledExtensionBuildId,
  hitLiveSignIn,
  hitMultiLiveSignIn,
  isChromeExtension,
  loadExtUiState,
  openProfileLiveTab,
  openSafeExternalUrl,
  pushOtpToLiveTab,
  queryBoundProfileTabs,
  readExtLatestOtp,
  readExtLiveCaptchaAlert,
  readExtLiveDateServerStatus,
  readExtLiveOtpTimerState,
  readExtLivePaymentLinkAlert,
  readExtLivePaymentSlipEvent,
  readExtLiveSessionLogoutAlert,
  readExtSlotLockState,
  readExtTabWatchdogData,
  reloadExtTab,
  readExtLiveTabStages,
  requestExtHuntDateNow,
  requestExtLiveDateServerCheck,
  requestExtPollOtpNow,
  restoreExtPaymentSessionAndRetry,
  runExtTabWatchdogNow,
  setExtSlotLockConfig,
  setExtTabWatchdogConfig,
  clearExtTabWatchdogEvents,
  resendLiveOtp,
  saveExtUiState,
  sendExtMessage,
  subscribeExtStorageEvents,
  syncExtActiveProfile,
  syncExtProfilePdfs,
  syncExtensionAudioPrefs,
  type ExtLiveCaptchaAlert,
  type ExtLiveDateServerStatus,
} from './utils/extRuntime';
import {syncProfileLabel} from './utils/profileLabel';
import {checkExtensionUpdate, type ExtensionUpdateInfo} from './utils/extUpdater';

import promoBannerUrl from './assets/images/ivac_promo_banner_1797159605260.jpg';

const BANNER_URL = promoBannerUrl;
const STORAGE_PROFILES_KEY = 'ivac_pro_profiles_v1';
const STORAGE_DELETED_PROFILE_IDS_KEY = 'smp_deleted_profile_ids_v1';
const STORAGE_PREFS_KEY = 'ivac_pro_prefs_v1';
const STORAGE_BOOKING_HISTORY_KEY = 'smp_local_booking_history_v1';
const STORAGE_SLOT_DROP_HISTORY_KEY = 'smp_slot_drop_history_v1';
const STORAGE_SLOT_LOCK_CONFIG_KEY = 'smp_slot_lock_config_v1';

const ISO_DATE_EXTRACT_RE = /\b(\d{4}-\d{2}-\d{2})\b/;

function sortAvailableIsoDates(rawDates: ReadonlyArray<string>, todayIso?: string): string[] {
  if (!Array.isArray(rawDates) || rawDates.length === 0) return [];
  const unique = new Set<string>();
  for (let i = 0; i < rawDates.length; i += 1) {
    const match = ISO_DATE_EXTRACT_RE.exec(String(rawDates[i] || ''));
    if (match) unique.add(match[1]);
  }
  if (unique.size === 0) return [];
  const sorted = Array.from(unique).sort((a, b) => a.localeCompare(b));
  const refToday = todayIso || new Date().toISOString().slice(0, 10);
  const upcoming = sorted.filter((d) => d >= refToday);
  return upcoming.length > 0 ? upcoming : sorted;
}

function pickEarliestAvailableDate(rawDates: ReadonlyArray<string>, todayIso?: string): string | null {
  const sorted = sortAvailableIsoDates(rawDates, todayIso);
  return sorted.length > 0 ? sorted[0] : null;
}

function loadDeletedProfileIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_DELETED_PROFILE_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0));
      }
    }
  } catch {
    // Ignore storage read error
  }
  return new Set<string>();
}

function saveDeletedProfileIds(ids: ReadonlySet<string>): void {
  try {
    localStorage.setItem(STORAGE_DELETED_PROFILE_IDS_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // Ignore storage write error
  }
}

function isUntouchedDummyProfile(p: ProfileSettings): boolean {
  if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
  return isLegacyDemoOrPresetProfile(p);
}

function isCompletelyEmptyRealProfile(p: ProfileSettings): boolean {
  if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
  const hasAnyPdf = p.webfiles.some((w) => Boolean(w.fileName || w.fileId));
  if (hasAnyPdf) return false;
  if (isUntouchedDummyProfile(p)) return true;
  return (
    !p.applicantName.trim() &&
    !p.phone.trim() &&
    !p.email.trim() &&
    !(p.portalPassword || '').trim() &&
    !p.portalUserNote.trim() &&
    !p.extractedApplicant
  );
}

function ensureDemoSandboxProfile(list: ProfileSettings[]): ProfileSettings[] {
  const realProfiles: ProfileSettings[] = [];
  let existingDemo: ProfileSettings | null = null;
  for (const raw of list) {
    if (raw.isDemo || raw.id === DEMO_PROFILE_ID) {
      if (!existingDemo) {
        existingDemo = {
          ...raw,
          id: DEMO_PROFILE_ID,
          isDemo: true,
        };
      }
    } else if (!isUntouchedDummyProfile(raw)) {
      realProfiles.push(syncProfileLabel(raw));
    }
  }
  const demo = existingDemo || createDemoSandboxProfile();
  return [...realProfiles, demo];
}

function loadInitialProfiles(): ProfileSettings[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProfileSettings[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const deletedIds = loadDeletedProfileIds();
        const cleaned = parsed.filter((item) => {
          if (item.isDemo || item.id === DEMO_PROFILE_ID) return true;
          if (deletedIds.has(item.id)) return false;
          if (isUntouchedDummyProfile(item)) return false;
          if (isCompletelyEmptyRealProfile(item)) return false;
          return true;
        });
        return ensureDemoSandboxProfile(cleaned);
      }
    }
  } catch {
    // Fallback to clean empty state (Demo Sandbox only)
  }
  return ensureDemoSandboxProfile([]);
}

function loadInitialPrefs(): {
  lang: Language;
  theme: ThemeMode;
  audio: AudioConfig;
  webhook: WebhookConfig;
  schedule: ScheduleConfig;
  appEnabled: boolean;
} {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        lang: parsed.lang === 'bn' ? 'bn' : 'en',
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        audio: mergeAudioConfig(parsed.audio),
        webhook: mergeWebhookConfig(parsed.webhook),
        schedule: mergeScheduleConfig(parsed.schedule),
        appEnabled: parsed.appEnabled !== false,
      };
    }
  } catch {
    // Default dark to match reference screenshot
  }
  return {
    lang: 'en',
    theme: 'dark',
    audio: {...DEFAULT_AUDIO_CONFIG},
    webhook: mergeWebhookConfig(DEFAULT_WEBHOOK_CONFIG),
    schedule: mergeScheduleConfig(DEFAULT_SCHEDULE_CONFIG),
    appEnabled: true,
  };
}

function createInitialRoundRobin(serverVersion = 1, retryIntervalSec = 2): RoundRobinState {
  return {
    stage: 'idle',
    status: 'idle',
    attempts: 0,
    cycle: 1,
    nextInSec: retryIntervalSec,
    currentDate: null,
    currentDateAttempt: 0,
    foundDate: null,
    foundTimeSlot: null,
    loginOtp: '',
    paymentOtp: '',
    turnstileStatus: 'waiting',
    sessionTokenPreview: 'Manual check ready',
    paymentStep: 'idle',
    lastError: null,
    serverVersion,
    autoHealedCount: 0,
  };
}

function buildInitialProfileStates(profiles: ProfileSettings[]): Record<string, RoundRobinState> {
  const map: Record<string, RoundRobinState> = {};
  for (const p of profiles) {
    map[p.id] = createInitialRoundRobin(1, p.retryIntervalSec);
  }
  return map;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialPrefs = useMemo(() => loadInitialPrefs(), []);
  const initialProfiles = useMemo(() => loadInitialProfiles(), []);

  const isExtMode = useMemo(() => isChromeExtension(), []);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [userSubscription, setUserSubscription] = useState<UserSubscriptionRecord | null>(null);
  const [subConfig, setSubConfig] = useState<SubscriptionAppConfig>(DEFAULT_SUBSCRIPTION_CONFIG);
  const [extPassInfo, setExtPassInfo] = useState<VerifiedExtPassInfo | null>(() =>
    isChromeExtension() ? loadStoredExtPass() : null
  );
  const [subRefreshNonce, setSubRefreshNonce] = useState(0);
  const [sessionCheckNonce, setSessionCheckNonce] = useState(0);
  const [sessionBlock, setSessionBlock] = useState<SessionBlockState | null>(null);
  const localTabGuardRef = useRef<LocalTabGuardHandle | null>(null);
  const browserDeviceId = useMemo(() => getOrCreateBrowserDeviceId(), []);
  const browserDeviceLabel = useMemo(() => getBrowserDeviceLabel(), []);
  const tabSessionId = useMemo(() => getOrCreateTabSessionId(), []);
  const [accessClockMs, setAccessClockMs] = useState<number>(() => Date.now());
  const isAdminUser =
    isFirebaseAdmin ||
    Boolean(isExtMode && extPassInfo?.role === 'admin' && extPassInfo.expiresAtMs > accessClockMs);
  const effectiveQuotas = useMemo(
    () => getEffectiveQuotas(userSubscription, isAdminUser, extPassInfo),
    [userSubscription, isAdminUser, extPassInfo]
  );
  const effectiveQuotasRef = useRef(effectiveQuotas);
  effectiveQuotasRef.current = effectiveQuotas;
  const isAdminUserRef = useRef(isAdminUser);
  isAdminUserRef.current = isAdminUser;
  const initialAdminRoutedRef = useRef(false);
  const autoRequestedUidRef = useRef<string | null>(null);
  const [adminPendingRequestCount, setAdminPendingRequestCount] = useState(0);

  const initialExtUi = useMemo(() => loadExtUiState(), []);
  const [settingsSubTab, setSettingsSubTab] = useState<
    'general' | 'extension' | 'android' | 'subscription'
  >(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('action') === 'update') {
      return 'extension';
    }
    if (initialExtUi?.activeTab === 'extension') return 'extension';
    if (initialExtUi?.activeTab === 'android') return 'android';
    return 'general';
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('action') === 'update') {
      return 'settings';
    }
    const saved = initialExtUi?.activeTab;
    if (saved === 'extension' || saved === 'android') return 'settings';
    return saved || 'run';
  });

  const handleNavigateTab = useCallback((tab: ActiveTab) => {
    if (tab === 'extension') {
      setActiveTab('settings');
      setSettingsSubTab('extension');
      return;
    }
    if (tab === 'android') {
      setActiveTab('settings');
      setSettingsSubTab('android');
      return;
    }
    setActiveTab(tab);
  }, []);
  const [lang, setLang] = useState<Language>(initialPrefs.lang);
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [audio, setAudio] = useState<AudioConfig>(initialPrefs.audio);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [webhook, setWebhook] = useState<WebhookConfig>(initialPrefs.webhook);
  const [webhookPanelOpen, setWebhookPanelOpen] = useState(false);
  const [backupPanelOpen, setBackupPanelOpen] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleConfig>(initialPrefs.schedule);
  const [appEnabled, setAppEnabled] = useState<boolean>(initialPrefs.appEnabled);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const [profiles, setProfiles] = useState<ProfileSettings[]>(initialProfiles);
  const [cloudAutoSync, setCloudAutoSync] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('smp_cloud_profile_autosync_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [cloudProfiles, setCloudProfiles] = useState<CloudProfileRecord[]>([]);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudLastSyncedAtMs, setCloudLastSyncedAtMs] = useState<number | null>(null);
  const [cloudLastDeviceLabel, setCloudLastDeviceLabel] = useState('');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const cloudSyncedFingerprintsRef = useRef<Map<string, string>>(new Map());
  const deletedProfileIdsRef = useRef<Set<string>>(loadDeletedProfileIds());
  const cloudInitializedUidRef = useRef<string | null>(null);
  const [cloudVaultMeta, setCloudVaultMeta] = useState<CloudVaultRecord | null>(null);
  const [cloudVaultBusy, setCloudVaultBusy] = useState(false);
  const [cloudVaultFeedback, setCloudVaultFeedback] = useState<{ok: boolean; text: string} | null>(
    null
  );
  const [bookingHistory, setBookingHistory] = useState<PaymentSlipRecord[]>(() => {
    const map = new Map<string, PaymentSlipRecord>();
    try {
      const raw = window.localStorage.getItem(STORAGE_BOOKING_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const rec of parsed) {
            if (rec && typeof rec.refId === 'string' && rec.refId) {
              map.set(rec.refId, rec as PaymentSlipRecord);
            }
          }
        }
      }
    } catch {
      // Ignore malformed local history
    }
    for (const p of initialProfiles) {
      if (p.lastConfirmed?.refId && !map.has(p.lastConfirmed.refId)) {
        map.set(p.lastConfirmed.refId, p.lastConfirmed);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => (b.confirmedAt || '').localeCompare(a.confirmedAt || ''))
      .slice(0, 200);
  });

  // Agency Shift Operator / Staff Attribution (localStorage-persisted)
  const [operators, setOperators] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('smp_agency_operators_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed
            .map((v) => String(v || '').trim())
            .filter(Boolean);
          if (cleaned.length > 0) return Array.from(new Set(cleaned));
        }
      }
    } catch {
      // ignore storage errors
    }
    return ['Main Operator'];
  });
  const [activeOperator, setActiveOperator] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('smp_active_operator_v1');
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
    return 'Main Operator';
  });
  const activeOperatorRef = useRef(activeOperator);
  activeOperatorRef.current = activeOperator;

  useEffect(() => {
    try {
      window.localStorage.setItem('smp_agency_operators_v1', JSON.stringify(operators));
    } catch {
      // ignore
    }
  }, [operators]);

  useEffect(() => {
    try {
      window.localStorage.setItem('smp_active_operator_v1', activeOperator);
    } catch {
      // ignore
    }
  }, [activeOperator]);

  const handleAddOperator = useCallback((name: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    setOperators((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
  }, []);

  const handleRemoveOperator = useCallback((name: string) => {
    setOperators((prev) => {
      const next = prev.filter((item) => item !== name);
      if (next.length === 0) return prev;
      setActiveOperator((curr) => (curr === name ? next[0] : curr));
      return next;
    });
  }, []);

  const [mySubscriptionRequests, setMySubscriptionRequests] = useState<
    SubscriptionRequestRecord[]
  >([]);
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [remoteLogoutNotice, setRemoteLogoutNotice] = useState<string | null>(null);
  const firstRealInitial =
    initialProfiles.find((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID) || null;
  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    const saved = initialExtUi?.activeProfileId;
    if (saved && initialProfiles.some((p) => p.id === saved)) return saved;
    return firstRealInitial?.id || initialProfiles[0].id;
  });
  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>(() =>
    firstRealInitial ? [firstRealInitial.id] : []
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId]
  );

  const demoProfile = useMemo(
    () =>
      profiles.find((p) => p.isDemo || p.id === DEMO_PROFILE_ID) ||
      createDemoSandboxProfile(),
    [profiles]
  );

  const [profileStates, setProfileStates] = useState<Record<string, RoundRobinState>>(() =>
    buildInitialProfileStates(initialProfiles)
  );

  const [serverSync, setServerSync] = useState<DateServerSyncStatus>({
    state: 'synced',
    serverOpen: false,
    availableDates: [],
    serverOpenedAt: null,
    lastChangeType: 'initial',
    source: isChromeExtension() ? 'live_probe' : 'relay_probe',
    portalUrl: 'https://appointment.ivacbd.com/signin',
    liveStatus: 'open_ivac_tab',
    schemaVersion: 1,
    endpointRevision: 'live-ivac',
    recommendedRetrySec: 2,
    totalAutoHeals: 0,
    lastCheckedAt: null,
    lastNoteEn: 'Checking real live IVAC server (appointment.ivacbd.com)...',
    lastNoteBn: 'রিয়াল লাইভ IVAC সার্ভার (appointment.ivacbd.com) যাচাই করা হচ্ছে...',
    reportHistory: [],
  });

  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init-log',
      timestamp: new Date().toLocaleTimeString(),
      profileId: 'system',
      profileLabel: 'System',
      level: 'info',
      messageEn:
        `${formatBrandTitle(BUILD_APP_VERSION)} initialized. Parallel runner and date server auto-heal active.`,
      messageBn:
        `${formatBrandTitle(BUILD_APP_VERSION)} প্রস্তুত। একসঙ্গে একাধিক প্রোফাইল রানার ও ডেট সার্ভার অটো-সমাধান সচল রয়েছে।`,
    },
  ]);

  const [otpEvents, setOtpEvents] = useState<AndroidOtpEvent[]>([]);
  const [deviceHeartbeats, setDeviceHeartbeats] = useState<AndroidDeviceHeartbeat[]>([]);
  const [liveOtpTimer, setLiveOtpTimer] = useState<LiveOtpTimerState | null>(null);
  const [liveTabStages, setLiveTabStages] = useState<LiveTabStageInfo[]>([]);
  const serverSyncRef = useRef(serverSync);
  serverSyncRef.current = serverSync;
  const liveTabStagesRef = useRef(liveTabStages);
  liveTabStagesRef.current = liveTabStages;
  const lastInstantDateNudgeAtRef = useRef<Record<string, number>>({});
  const [liveCaptchaAlert, setLiveCaptchaAlert] = useState<ExtLiveCaptchaAlert | null>(null);
  const [liveSessionLogoutAlert, setLiveSessionLogoutAlert] =
    useState<LiveSessionLogoutAlert | null>(null);
  const [livePaymentLinkAlert, setLivePaymentLinkAlert] =
    useState<LivePaymentLinkAlert | null>(null);
  const [tabWatchdogConfig, setTabWatchdogConfig] = useState<TabWatchdogConfig>(() => {
    try {
      const raw = window.localStorage.getItem(WATCHDOG_CONFIG_STORAGE_KEY);
      if (raw) return sanitizeWatchdogConfig(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return {...DEFAULT_WATCHDOG_CONFIG};
  });
  const [tabWatchdogState, setTabWatchdogState] = useState<TabWatchdogState | null>(null);
  const [tabWatchdogEvents, setTabWatchdogEvents] = useState<TabWatchdogEvent[]>([]);
  const [slotLockConfig, setSlotLockConfig] = useState<SlotLockConfig>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_SLOT_LOCK_CONFIG_KEY);
      if (raw) return sanitizeSlotLockConfig(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return {...DEFAULT_SLOT_LOCK_CONFIG};
  });
  const slotLockConfigRef = useRef(slotLockConfig);
  slotLockConfigRef.current = slotLockConfig;
  const [liveSlotLockHold, setLiveSlotLockHold] = useState<SlotLockClaim | null>(null);
  const liveSlotLockHoldRef = useRef<SlotLockClaim | null>(liveSlotLockHold);
  liveSlotLockHoldRef.current = liveSlotLockHold;
  const [slotLockClaims, setSlotLockClaims] = useState<Record<string, SlotLockClaim>>({});
  const slotLockClaimsRef = useRef<Record<string, SlotLockClaim>>(slotLockClaims);
  slotLockClaimsRef.current = slotLockClaims;
  const instantLockedDateDispatchRef = useRef<Map<string, {date: string; at: number}>>(new Map());
  const [paymentRecoverySnapshot, setPaymentRecoverySnapshot] =
    useState<PaymentSessionRecoverySnapshot | null>(null);
  const [livePaymentFailAlert, setLivePaymentFailAlert] =
    useState<LivePaymentFailAlert | null>(null);
  const [paymentUrlsByProfile, setPaymentUrlsByProfile] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('smp_saved_payment_urls_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const clean: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string' && /^https?:\/\//i.test(v)) {
              clean[k] = v;
            }
          }
          return clean;
        }
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const persistProfilePaymentUrl = useCallback((profileId: string, url: string) => {
    if (!profileId || !url || !/^https?:\/\//i.test(url)) return;
    setPaymentUrlsByProfile((prev) => {
      if (prev[profileId] === url) return prev;
      const next = {...prev, [profileId]: url};
      try {
        window.localStorage.setItem('smp_saved_payment_urls_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);
  const handleReopenPaymentLink = useCallback(
    (profileId: string) => {
      const savedUrl =
        paymentUrlsByProfile[profileId] ||
        (livePaymentLinkAlert?.profileId === profileId ? livePaymentLinkAlert.url : '') ||
        (paymentRecoverySnapshot?.profileId === profileId ? paymentRecoverySnapshot.paymentUrl : '');
      if (!savedUrl || !/^https?:\/\//i.test(savedUrl)) return;
      const matchingLiveTab = liveTabStagesRef.current.find(
        (t) => t.profileId === profileId && t.stage === 'payment' && t.tabId > 0
      );
      if (matchingLiveTab) {
        focusExtTab(matchingLiveTab.tabId);
      } else {
        openSafeExternalUrl(savedUrl);
      }
      const pLabel = profilesRef.current.find((p) => p.id === profileId)?.label || 'Profile';
      addLog(
        'payment',
        `Re-opened saved payment link for "${pLabel}".`,
        `"${pLabel}"-এর সেভ করা পেমেন্ট লিংক পুনরায় খোলা হয়েছে।`,
        {id: profileId, label: pLabel}
      );
    },
    [livePaymentLinkAlert, paymentRecoverySnapshot, paymentUrlsByProfile]
  );
  const [restoringPaymentSession, setRestoringPaymentSession] = useState(false);
  const [copiedPayLink, setCopiedPayLink] = useState(false);
  const [copiedPayRef, setCopiedPayRef] = useState(false);
  const [dropFocusMode, setDropFocusMode] = useState(false);
  const [juniorStaffMode, setJuniorStaffMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('smp_junior_staff_mode_v1') === '1';
    } catch {
      return false;
    }
  });
  const handleToggleJuniorStaffMode = useCallback(() => {
    setJuniorStaffMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('smp_junior_staff_mode_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const [otpRequestedAtByProfile, setOtpRequestedAtByProfile] = useState<Record<string, number>>(
    {}
  );
  const otpRequestedAtRef = useRef<Record<string, number>>({});
  useEffect(() => {
    otpRequestedAtRef.current = otpRequestedAtByProfile;
  }, [otpRequestedAtByProfile]);
  const [otpMetrics, setOtpMetrics] = useState<OtpDeliveryMetric[]>(() =>
    loadOtpDeliveryMetrics()
  );
  const [simFilter, setSimFilter] = useState<string>(() => {
    try {
      return window.localStorage.getItem('smp_otp_sim_filter') || '';
    } catch {
      return '';
    }
  });
  const [strictSimOnly, setStrictSimOnly] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('smp_otp_strict_sim') === '1';
    } catch {
      return false;
    }
  });
  const simFilterRef = useRef(simFilter);
  simFilterRef.current = simFilter;
  const strictSimOnlyRef = useRef(strictSimOnly);
  strictSimOnlyRef.current = strictSimOnly;
  useEffect(() => {
    try {
      window.localStorage.setItem('smp_otp_sim_filter', simFilter);
    } catch {
      // ignore storage errors
    }
  }, [simFilter]);
  useEffect(() => {
    try {
      window.localStorage.setItem('smp_otp_strict_sim', strictSimOnly ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [strictSimOnly]);
  const [slotDropHistory, setSlotDropHistory] = useState<SlotDropHistoryEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_SLOT_DROP_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return (parsed as SlotDropHistoryEntry[])
            .filter((x) => x && typeof x.timestamp === 'number')
            .slice(0, 300);
        }
      }
    } catch {
      // Ignore malformed drop history
    }
    return [];
  });
  const lastCaptchaAlertIdRef = useRef<string>('');
  const captchaAutoPausedProfileIdsRef = useRef<Set<string>>(new Set());
  const slipRetryTimersRef = useRef<Record<string, number>>({});
  const otpSlowAlertLastAtRef = useRef<number>(0);
  const [backgroundOtpBanner, setBackgroundOtpBanner] = useState<{
    profileId: string;
    profileLabel: string;
    otpCode: string;
    kind: 'login' | 'payment';
    ts: number;
  } | null>(null);
  const lastLogoutAlertIdRef = useRef<string>('');
  const lastPayLinkAlertIdRef = useRef<string>('');
  const lastPayFailAlertIdRef = useRef<string>('');
  const lastCapturedSlipIdRef = useRef<string>('');
  const reportedClientVersionKeyRef = useRef<string>('');
  const [otpTimerNow, setOtpTimerNow] = useState<number>(() => Date.now());
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);
  const [lastSyncStatus, setLastSyncStatus] = useState<'connected' | 'polling' | 'error'>('connected');
  const [mobileSenderMode, setMobileSenderMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'mobile-sender';
  });
  const [urlPairingCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('pair') || '';
  });

  const [extUpdateInfo, setExtUpdateInfo] = useState<ExtensionUpdateInfo | null>(null);
  const [quickUpdaterOpen, setQuickUpdaterOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autoUpdate') === '1';
  });
  const [lastSeenAppVersion, setLastSeenAppVersion] = useState<string>(() =>
    getLastSeenAppVersion()
  );
  const notifiedVersionRef = useRef<string>('');
  const [checkingExtUpdate, setCheckingExtUpdate] = useState(false);
  const [sirenActive, setSirenActive] = useState(false);
  const [consoleViewMode, setConsoleViewMode] = useState<ConsoleViewMode>(() => {
    try {
      const saved = localStorage.getItem('ivac_pro_console_view_v1');
      if (saved === 'cards' || saved === 'matrix' || saved === 'split') return saved;
    } catch {
      // Ignore storage read errors
    }
    return 'cards';
  });
  const [smartRetry, setSmartRetry] = useState<SmartRetryConfig>(() => {
    try {
      const raw = localStorage.getItem('ivac_pro_smart_retry_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SmartRetryConfig>;
        const preset: RetryPresetId =
          parsed.preset === 'turbo' || parsed.preset === 'balanced' || parsed.preset === 'stealth'
            ? parsed.preset
            : 'balanced';
        return {
          preset,
          autoCooldownOnBlock: parsed.autoCooldownOnBlock !== false,
          cooldownUntil: null,
          cooldownReasonEn: null,
          cooldownReasonBn: null,
          consecutiveBlocks: 0,
          lastCooldownSec: 0,
        };
      }
    } catch {
      // Ignore
    }
    return {
      preset: 'balanced',
      autoCooldownOnBlock: true,
      cooldownUntil: null,
      cooldownReasonEn: null,
      cooldownReasonBn: null,
      consecutiveBlocks: 0,
      lastCooldownSec: 0,
    };
  });
  const [boundTabs, setBoundTabs] = useState<
    Record<string, {tabId: number; url: string; active: boolean}>
  >({});
  const boundTabsRef = useRef(boundTabs);
  boundTabsRef.current = boundTabs;
  const [failoverHistory, setFailoverHistory] = useState<FailoverRotationEvent[]>([]);
  const failoverCooldownByProfileRef = useRef<Record<string, number>>({});
  const lastLiveIdentityMismatchIdRef = useRef<string>('');
  const lastLiveFailoverEventIdRef = useRef<string>('');
  const [liveIdentityMismatchAlert, setLiveIdentityMismatchAlert] =
    useState<LiveIdentityMismatchAlert | null>(null);
  const [antiBlockStaggerApplied, setAntiBlockStaggerApplied] = useState<boolean>(false);

  // Encrypted local Vault state (passphrase kept only in memory while unlocked)
  const [vaultInitialized, setVaultInitialized] = useState<boolean>(() => hasEncryptedVault());
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultPassphrase, setVaultPassphrase] = useState<string | null>(null);
  const [vaultCredentials, setVaultCredentials] = useState<VaultCredential[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);

  // Refs for stable timers & avoiding stale closures
  const profilesRef = useRef<ProfileSettings[]>(profiles);
  const profileStatesRef = useRef<Record<string, RoundRobinState>>(profileStates);
  const selectedIdsRef = useRef<string[]>(selectedProfileIds);
  const audioRef = useRef<AudioConfig>(audio);
  const webhookRef = useRef<WebhookConfig>(webhook);
  const scheduleRef = useRef<ScheduleConfig>(schedule);
  const langRef = useRef<Language>(lang);
  const appEnabledRef = useRef<boolean>(appEnabled);
  const activeProfileRef = useRef<ProfileSettings>(activeProfile);
  const smartRetryRef = useRef<SmartRetryConfig>(smartRetry);
  const lastSignInProfileIdRef = useRef<string | null>(null);
  const dateIdxMapRef = useRef<Record<string, number>>({});
  const seenOtpIdsRef = useRef<Set<string>>(new Set());
  const lastOtpTsByCodeRef = useRef<Record<string, number>>({});
  const lastSeenVersionRef = useRef<number>(1);
  const serverInitializedRef = useRef<boolean>(false);
  const wasServerOpenRef = useRef<boolean>(false);
  const healTimersRef = useRef<number[]>([]);
  const batchStartTimersRef = useRef<number[]>([]);
  const pdfTimersRef = useRef<Record<string, number[]>>({});
  const pdfQueueRunTokenRef = useRef<Record<string, number>>({});
  const batchPdfQueueTokenRef = useRef<number>(0);

  useEffect(() => {
    profilesRef.current = profiles;
  }, [profiles]);
  useEffect(() => {
    profileStatesRef.current = profileStates;
  }, [profileStates]);
  useEffect(() => {
    smartRetryRef.current = smartRetry;
    try {
      localStorage.setItem(
        'ivac_pro_smart_retry_v1',
        JSON.stringify({
          preset: smartRetry.preset,
          autoCooldownOnBlock: smartRetry.autoCooldownOnBlock,
        })
      );
    } catch {
      // Ignore
    }
  }, [smartRetry]);
  useEffect(() => {
    try {
      localStorage.setItem('ivac_pro_console_view_v1', consoleViewMode);
    } catch {
      // Ignore
    }
  }, [consoleViewMode]);

  // Poll bound Chrome IVAC tabs when running inside Chrome Extension (skip when hidden & avoid no-op re-renders)
  useEffect(() => {
    if (!isChromeExtension()) return;
    let active = true;
    let lastSig = '';
    const refresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void queryBoundProfileTabs().then((map) => {
        if (!active) return;
        const sig = JSON.stringify(map);
        if (sig !== lastSig) {
          lastSig = sig;
          setBoundTabs(map);
        }
      });
    };
    refresh();
    const id = window.setInterval(refresh, 8000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // Keep emergency payment siren status synchronized with Web Audio engine
  useEffect(() => {
    const unsubscribe = subscribeEmergencySiren(setSirenActive);
    return () => {
      unsubscribe();
      stopPaymentEmergencySiren();
    };
  }, []);

  useEffect(() => {
    if (!audio.enabled) {
      stopPaymentEmergencySiren();
    }
  }, [audio.enabled]);

  // Chrome Extension live bridge (no-op on normal web app)
  const activeRunStatus = profileStates[activeProfile.id]?.status || 'idle';
  useEffect(() => {
    if (!isChromeExtension()) return;
    saveExtUiState(activeTab, activeProfileId);
  }, [activeTab, activeProfileId]);

  useEffect(() => {
    if (!isChromeExtension()) return;
    const timer = window.setTimeout(() => {
      syncExtActiveProfile(activeProfile, profiles);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [activeProfile, profiles]);

  useEffect(() => {
    if (!isChromeExtension()) return;
    syncExtensionAudioPrefs(audio.enabled, audio.volume);
  }, [audio.enabled, audio.volume]);

  const handleCheckExtensionUpdate = useCallback(
    async (silent = false) => {
      setCheckingExtUpdate(true);
      try {
        const info = await checkExtensionUpdate();
        setExtUpdateInfo(info);
        if (!silent) {
          if (!info.ok) {
            addLog(
              'warn',
              `Update check could not reach server: ${info.error || 'Offline'}`,
              `আপডেট সার্ভারে সংযোগ করা যায়নি: ${info.error || 'অফলাইন'}`
            );
          } else if (info.updateAvailable) {
            addLog(
              'info',
              `New extension update available (${info.latestBuildId}). Open Settings to update directly.`,
              `নতুন এক্সটেনশন আপডেট পাওয়া গেছে (${info.latestBuildId})। সেটিংস থেকে সরাসরি আপডেট করুন।`
            );
          } else {
            addLog(
              'success',
              `Extension is up to date (${info.latestBuildId}).`,
              `এক্সটেনশনটি সর্বশেষ ভার্সনে আপ-টু-ডেট আছে (${info.latestBuildId})।`
            );
          }
        }
      } finally {
        setCheckingExtUpdate(false);
      }
    },
    []
  );

  // Non-blocking background update check 1.2s after mount + every 3 minutes in extension mode
  useEffect(() => {
    if (!isOnline) return;
    const timer = window.setTimeout(() => {
      void handleCheckExtensionUpdate(true);
    }, 1200);
    const interval = isChromeExtension()
      ? window.setInterval(() => {
          void handleCheckExtensionUpdate(true);
        }, 180_000)
      : null;
    return () => {
      window.clearTimeout(timer);
      if (interval !== null) window.clearInterval(interval);
    };
  }, [isOnline, handleCheckExtensionUpdate]);

  const lastExtAssistantSyncRef = useRef<string>('');

  useEffect(() => {
    if (!isChromeExtension()) return;
    if (!appEnabled) {
      lastExtAssistantSyncRef.current = 'off';
    }
    sendExtMessage({type: 'TOGGLE_APP_POWER', enabled: appEnabled});
  }, [appEnabled]);

  useEffect(() => {
    if (!isChromeExtension()) return;
    const runningTarget =
      profileStates[activeProfile.id]?.status === 'running'
        ? activeProfile
        : profiles.find((p) => profileStates[p.id]?.status === 'running') || null;
    const nextSyncKey = runningTarget
      ? `running:${runningTarget.id}:${runningTarget.androidPairingCode || ''}`
      : activeRunStatus === 'paused'
        ? 'paused'
        : activeRunStatus === 'stopped'
          ? 'stopped'
          : 'idle';

    if (nextSyncKey === lastExtAssistantSyncRef.current) return;
    lastExtAssistantSyncRef.current = nextSyncKey;

    if (runningTarget) {
      sendExtMessage({
        type: 'START_ASSISTANT',
        profileId: runningTarget.id,
        profile: buildExtProfilePayload(runningTarget),
        pairingCode: runningTarget.androidPairingCode,
      });
    } else if (activeRunStatus === 'paused') {
      sendExtMessage({type: 'PAUSE_ASSISTANT'});
    } else if (activeRunStatus === 'stopped') {
      sendExtMessage({type: 'STOP_ASSISTANT'});
    }
  }, [activeRunStatus, activeProfile, profiles, profileStates]);
  useEffect(() => {
    selectedIdsRef.current = selectedProfileIds;
  }, [selectedProfileIds]);
  useEffect(() => {
    audioRef.current = audio;
  }, [audio]);
  useEffect(() => {
    webhookRef.current = webhook;
  }, [webhook]);
  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    appEnabledRef.current = appEnabled;
  }, [appEnabled]);
  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  const clearBatchStartTimers = useCallback(() => {
    batchStartTimersRef.current.forEach((id) => window.clearTimeout(id));
    batchStartTimersRef.current = [];
  }, []);

  const clearPdfTimers = useCallback((profileId?: string) => {
    if (profileId) {
      (pdfTimersRef.current[profileId] || []).forEach((id) => window.clearTimeout(id));
      delete pdfTimersRef.current[profileId];
      pdfQueueRunTokenRef.current[profileId] = (pdfQueueRunTokenRef.current[profileId] || 0) + 1;
      return;
    }
    for (const ids of Object.values(pdfTimersRef.current)) {
      ids.forEach((id) => window.clearTimeout(id));
    }
    pdfTimersRef.current = {};
    batchPdfQueueTokenRef.current += 1;
    for (const pid of Object.keys(pdfQueueRunTokenRef.current)) {
      pdfQueueRunTokenRef.current[pid] = (pdfQueueRunTokenRef.current[pid] || 0) + 1;
    }
  }, []);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      healTimersRef.current.forEach((id) => window.clearTimeout(id));
      healTimersRef.current = [];
      clearBatchStartTimers();
      clearPdfTimers();
    };
  }, [clearBatchStartTimers, clearPdfTimers]);

  // Persist dark/light mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Persist preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({lang, theme, audio, webhook, schedule, appEnabled})
      );
    } catch {
      // ignore storage quota errors
    }
  }, [lang, theme, audio, webhook, schedule, appEnabled]);

  // Persist profiles (with graceful QuotaExceeded fallback so profile edits never silently fail)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      try {
        const compacted = profiles.map((p) => ({
          ...p,
          webfiles: p.webfiles.map((w) =>
            w.slotIndex > 0 && w.extractedApplicant?.photoDataUrl
              ? {...w, extractedApplicant: {...w.extractedApplicant, photoDataUrl: null}}
              : w
          ),
        }));
        localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(compacted));
      } catch {
        // Ignore if storage is completely full or disabled
      }
    }
  }, [profiles]);

  // Persist local booking history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOOKING_HISTORY_KEY, JSON.stringify(bookingHistory.slice(0, 200)));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookingHistory]);

  // Persist live slot opening history chart entries (max 300)
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_SLOT_DROP_HISTORY_KEY,
        JSON.stringify(slotDropHistory.slice(0, 300))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [slotDropHistory]);

  const recordSlotDropHistory = useCallback(
    (
      missionName: string,
      centerName: string,
      dates: string[],
      source: SlotDropHistoryEntry['source'],
      explicitCount?: number
    ) => {
      const now = Date.now();
      const cur = activeProfileRef.current;
      setSlotDropHistory((prev) => {
        // Deduplicate automatic server probes within 15 minutes for the same center
        if (source !== 'manual') {
          const recentSame = prev.find(
            (e) => e.centerName === centerName && now - e.timestamp < 15 * 60 * 1000
          );
          if (recentSame) return prev;
        }
        const entry: SlotDropHistoryEntry = {
          id: `drop-${now}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: now,
          missionId: cur?.missionId || '',
          missionName: missionName || 'IVAC',
          centerId: cur?.centerId || '',
          centerName: centerName || 'Center',
          visaCategory: cur?.visaCategory || 'General',
          datesCount: explicitCount ?? Math.max(1, dates.length),
          sampleDate: dates[0] || '',
          source,
        };
        return [entry, ...prev].slice(0, 300);
      });
    },
    []
  );

  const addLog = useCallback(
    (
      level: LogEntry['level'],
      messageEn: string,
      messageBn: string,
      targetProfile?: ProfileSettings | {id: string; label: string}
    ) => {
      const p = targetProfile || activeProfileRef.current;
      const entry: LogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString(),
        profileId: p?.id || 'system',
        profileLabel: p?.label || 'System',
        level,
        messageEn,
        messageBn,
      };
      setLogs((prev) => [entry, ...prev].slice(0, 250));
    },
    []
  );

  // Global Application Master ON / OFF toggle
  const handleSetAppEnabled = useCallback(
    (next: boolean) => {
      appEnabledRef.current = next;
      setAppEnabled(next);

      if (!next) {
        stopPaymentEmergencySiren();
        clearBatchStartTimers();
        clearPdfTimers();
        const current = profileStatesRef.current;
        let pausedCount = 0;
        const updated = {...current};
        for (const id of Object.keys(updated)) {
          if (updated[id]?.status === 'running') {
            updated[id] = {...updated[id], status: 'paused'};
            pausedCount += 1;
          }
        }
        if (pausedCount > 0) {
          profileStatesRef.current = updated;
          setProfileStates(updated);
        }
        addLog(
          'warn',
          pausedCount > 0
            ? `Application switched OFF — paused ${pausedCount} running profile(s), scheduler, and live polling.`
            : 'Application switched OFF — automation, scheduler, and live polling paused.',
          pausedCount > 0
            ? `এ্যাপ্লিকেশন বন্ধ করা হয়েছে — চলমান ${pausedCount}টি প্রোফাইল, শিডিউল টাইমার ও লাইভ সিঙ্ক স্থগিত করা হয়েছে।`
            : 'এ্যাপ্লিকেশন বন্ধ করা হয়েছে — অটোমেশন, শিডিউল টাইমার ও লাইভ সিঙ্ক স্থগিত আছে।',
          {id: 'system', label: 'System'}
        );
      } else {
        unlockAudioContext();
        addLog(
          'success',
          'Application switched ON — automation, scheduler, and live sync are ready.',
          'এ্যাপ্লিকেশন চালু করা হয়েছে — অটোমেশন, শিডিউল টাইমার ও লাইভ সিঙ্ক প্রস্তুত।',
          {id: 'system', label: 'System'}
        );
      }
    },
    [addLog, clearBatchStartTimers, clearPdfTimers]
  );

  const updateProfileState = useCallback(
    (profileId: string, updater: (prev: RoundRobinState) => RoundRobinState) => {
      const targetProfile = profilesRef.current.find((p) => p.id === profileId);
      const current =
        profileStatesRef.current[profileId] ||
        createInitialRoundRobin(
          lastSeenVersionRef.current,
          targetProfile?.retryIntervalSec || 2
        );
      const next = updater(current);
      profileStatesRef.current = {...profileStatesRef.current, [profileId]: next};
      setProfileStates(profileStatesRef.current);
    },
    []
  );

  const updateProfile = useCallback((updated: ProfileSettings) => {
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  const handleUpdateProfileCredentials = useCallback(
    (
      profileId: string,
      patch: {
        phone?: string;
        portalPassword?: string;
        autoFillOtp?: boolean;
        retryIntervalSec?: number;
        smartDateRotation?: boolean;
        autoFailoverOnBlock?: boolean;
      }
    ) => {
      const safePatch =
        typeof patch.retryIntervalSec === 'number'
          ? {
              ...patch,
              retryIntervalSec: Math.max(1, Math.min(60, Math.round(patch.retryIntervalSec))),
            }
          : patch;
      setProfiles((prev) => {
        const next = prev.map((p) => (p.id === profileId ? {...p, ...safePatch} : p));
        if (typeof safePatch.autoFillOtp === 'boolean' && isChromeExtension()) {
          const updatedTarget = next.find((p) => p.id === profileId);
          if (updatedTarget) {
            syncExtActiveProfile(updatedTarget, next);
          }
        }
        return next;
      });
      if (typeof safePatch.retryIntervalSec === 'number') {
        const target = profilesRef.current.find((p) => p.id === profileId);
        addLog(
          'info',
          `Retry speed for ${target?.label || 'profile'} overridden to ${safePatch.retryIntervalSec}s.`,
          `${target?.label || 'প্রোফাইল'}-এর রিট্রাই স্পিড ${safePatch.retryIntervalSec} সেকেন্ড করা হয়েছে।`,
          target
        );
      }
      if (typeof safePatch.smartDateRotation === 'boolean') {
        const target = profilesRef.current.find((p) => p.id === profileId);
        addLog(
          'info',
          `Backup date auto-rotation ${safePatch.smartDateRotation ? 'enabled' : 'disabled'} for ${target?.label || 'profile'}.`,
          `${target?.label || 'প্রোফাইল'}-এ বিকল্প তারিখে অটো-রোটেট ${safePatch.smartDateRotation ? 'চালু' : 'বন্ধ'} করা হয়েছে।`,
          target
        );
      }
      if (typeof safePatch.autoFailoverOnBlock === 'boolean') {
        const target = profilesRef.current.find((p) => p.id === profileId);
        addLog(
          'info',
          `Auto-failover rotation ${safePatch.autoFailoverOnBlock ? 'enabled' : 'disabled'} for ${target?.label || 'profile'}.`,
          `${target?.label || 'প্রোফাইল'}-এ অটো-ফেইলওভার রোটেশন ${safePatch.autoFailoverOnBlock ? 'চালু' : 'বন্ধ'} করা হয়েছে।`,
          target
        );
      }
      if (typeof safePatch.autoFillOtp === 'boolean') {
        const target = profilesRef.current.find((p) => p.id === profileId);
        addLog(
          'info',
          `OTP mode switched to ${safePatch.autoFillOtp ? 'AUTO (Android Webhook)' : 'MANUAL (Type/Paste)'} for ${target?.label || 'profile'}.`,
          `${target?.label || 'প্রোফাইল'}-এর OTP মোড ${safePatch.autoFillOtp ? 'অটো (Android Webhook)' : 'ম্যানুয়াল (হাতে লিখুন)'} করা হয়েছে।`,
          target
        );
      }
    },
    [addLog]
  );

  const handleUpdateProfileOtp = useCallback(
    (profileId: string, otpCode: string, pushToLive = false) => {
      const clean = otpCode.replace(/\D/g, '').slice(0, 8);
      const target = profilesRef.current.find((p) => p.id === profileId);
      const prevOtp = profileStatesRef.current[profileId]?.loginOtp || '';

      updateProfileState(profileId, (prev) => ({
        ...prev,
        loginOtp: clean,
      }));

      // Auto-push & auto-sign-in on live IVAC server when:
      // 1. User clicks Send / presses Enter with 4-8 digits (pushToLive === true), OR
      // 2. User types/pastes a complete 6-digit OTP manually
      const shouldAutoPush =
        (pushToLive && clean.length >= 4) ||
        (!pushToLive && clean.length === 6 && clean !== prevOtp && clean.length > prevOtp.length);

      if (shouldAutoPush) {
        setOtpRequestedAtByProfile((prev) => {
          if (!(profileId in prev)) return prev;
          const next = {...prev};
          delete next[profileId];
          return next;
        });
        if (target && isChromeExtension()) {
          syncExtActiveProfile(target, profilesRef.current);
          pushOtpToLiveTab(clean, {
            autoSubmit: true,
            forceManual: true,
            source: 'manual',
            profileId: target.id,
          });
        }
        addLog(
          'otp',
          `OTP ${clean} sent to live IVAC server — auto-filling & signing in for ${target?.label || 'profile'}.`,
          `${target?.label || 'প্রোফাইল'}-এর OTP ${clean} লাইভ সার্ভারে অটো ফিলাপ ও সাইন-ইন করা হচ্ছে।`,
          target
        );
      }
    },
    [addLog, updateProfileState]
  );

  const handleHitProfileSignIn = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      const enteredPhone = (target.phone || '').trim();
      const pdfPrimaryPhone = (target.extractedApplicant?.mobileNo || '').trim();
      const enteredLast10 = enteredPhone.replace(/\D/g, '').slice(-10);
      const pdfLast10 = pdfPrimaryPhone.replace(/\D/g, '').slice(-10);
      if (pdfLast10.length >= 10 && enteredLast10.length >= 10 && pdfLast10 !== enteredLast10) {
        addLog(
          'warn',
          `Blocked OTP Send (${target.label}): Entered mobile (${enteredPhone}) does not match this profile's primary mobile number (${pdfPrimaryPhone}).`,
          `OTP পাঠানো ব্লক করা হয়েছে (${target.label}): প্রোফাইলের মূল মোবাইল নাম্বার (${pdfPrimaryPhone}) ছাড়া অন্য নাম্বারে (${enteredPhone}) OTP পাঠানো যাবে না।`,
          target
        );
        return;
      }
      const signInPhone = enteredPhone || pdfPrimaryPhone;
      if (!signInPhone || signInPhone.replace(/\D/g, '').length < 10) {
        addLog(
          'warn',
          `Enter this profile's primary Mobile Number in ${target.label} before sending OTP.`,
          `OTP পাঠানোর আগে ${target.label}-এর মূল মোবাইল নম্বর সঠিকভাবে দিন।`,
          target
        );
        return;
      }
      const signInId = signInPhone;

      lastSignInProfileIdRef.current = target.id;
      setActiveProfileId(target.id);
      const now = Date.now();
      setOtpTimerNow(now);
      setOtpRequestedAtByProfile((prev) => ({...prev, [target.id]: now}));
      setLiveSessionLogoutAlert((prev) =>
        prev && (!prev.profileId || prev.profileId === target.id) ? null : prev
      );
      if (isChromeExtension()) {
        clearExtSessionLogoutAlert();
      }
      updateProfileState(target.id, (prev) => ({
        ...prev,
        stage: 'login',
        loginOtp: '',
      }));

      const targetWithPhone = signInPhone && !target.phone ? {...target, phone: signInPhone} : target;
      if (isChromeExtension()) {
        syncExtActiveProfile(targetWithPhone, profilesRef.current);
        hitLiveSignIn(targetWithPhone);
      }

      addLog(
        'info',
        `Manual Sign-In HIT sent to live IVAC server (${signInId}). Live SMS expiry timer & ${target.autoFillOtp === false ? 'Manual' : 'Auto'} OTP ready.`,
        `লাইভ সার্ভারে সাইন-ইন হিট করা হয়েছে (${signInId})। SMS মেয়াদ টাইমার ও ${target.autoFillOtp === false ? 'ম্যানুয়াল' : 'অটো'} OTP প্রস্তুত।`,
        target
      );
    },
    [addLog, updateProfileState]
  );

  const handleResendProfileOtp = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      lastSignInProfileIdRef.current = target.id;
      setActiveProfileId(target.id);
      const now = Date.now();
      setOtpTimerNow(now);
      setOtpRequestedAtByProfile((prev) => ({...prev, [target.id]: now}));
      updateProfileState(target.id, (prev) => ({
        ...prev,
        loginOtp: '',
      }));
      if (isChromeExtension()) {
        syncExtActiveProfile(target, profilesRef.current);
        resendLiveOtp(target);
      }
      addLog(
        'otp',
        `Resend OTP requested on live IVAC server for ${target.label}. Waiting for new SMS OTP...`,
        `${target.label}-এর জন্য লাইভ IVAC সার্ভারে রিসেন্ড OTP পাঠানো হয়েছে। নতুন SMS OTP-এর অপেক্ষায়...`,
        target
      );
    },
    [addLog, updateProfileState]
  );

  const handleHitSelectedSignIn = useCallback(() => {
    const selected = profilesRef.current.filter((p) => selectedIdsRef.current.includes(p.id));
    if (selected.length === 0) return;

    const mismatchedLabels: string[] = [];
    const prepared = selected
      .map((target) => {
        const enteredPhone = (target.phone || '').trim();
        const pdfPrimaryPhone = (target.extractedApplicant?.mobileNo || '').trim();
        const enteredLast10 = enteredPhone.replace(/\D/g, '').slice(-10);
        const pdfLast10 = pdfPrimaryPhone.replace(/\D/g, '').slice(-10);
        if (pdfLast10.length >= 10 && enteredLast10.length >= 10 && pdfLast10 !== enteredLast10) {
          mismatchedLabels.push(`${target.label} (${enteredPhone} ≠ ${pdfPrimaryPhone})`);
          return null;
        }
        const signInPhone = enteredPhone || pdfPrimaryPhone;
        if (!signInPhone || signInPhone.replace(/\D/g, '').length < 10) return null;
        return signInPhone && !target.phone ? {...target, phone: signInPhone} : target;
      })
      .filter((p): p is ProfileSettings => Boolean(p));

    if (mismatchedLabels.length > 0) {
      addLog(
        'warn',
        `Skipped profile(s) with non-matching mobile number: ${mismatchedLabels.join(', ')}.`,
        `মূল মোবাইল নাম্বার না মেলায় OTP ব্লক করা হয়েছে: ${mismatchedLabels.join(', ')}।`
      );
    }

    if (prepared.length === 0) {
      addLog(
        'warn',
        'Selected profile(s) have no valid primary Mobile Number configured for OTP Sign-In.',
        'নির্বাচিত প্রোফাইলগুলোতে OTP সাইন-ইনের জন্য সঠিক মূল মোবাইল নম্বর দেওয়া নেই।'
      );
      return;
    }

    const maxAllowedTabs = effectiveQuotasRef.current.maxTabs;
    const allowedPrepared =
      !isAdminUserRef.current && prepared.length > maxAllowedTabs
        ? prepared.slice(0, maxAllowedTabs)
        : prepared;
    if (!isAdminUserRef.current && prepared.length > maxAllowedTabs) {
      addLog(
        'warn',
        `Single-Tab Limit (${maxAllowedTabs} tab): Only launching ${allowedPrepared.length} profile tab. Admin permission is required for Multi-Tab.`,
        `এক-ট্যাব সীমা (সর্বোচ্চ ${maxAllowedTabs}টি ট্যাব): শুধুমাত্র ${allowedPrepared.length}টি প্রোফাইল ট্যাব চালু হচ্ছে। একাধিক ট্যাবে কাজ করতে অ্যাডমিনের পারমিশন লাগবে।`
      );
    }

    lastSignInProfileIdRef.current = allowedPrepared[0].id;
    setActiveProfileId(allowedPrepared[0].id);

    const now = Date.now();
    setOtpTimerNow(now);
    setOtpRequestedAtByProfile((prev) => {
      const next = {...prev};
      for (const target of allowedPrepared) {
        next[target.id] = now;
      }
      return next;
    });

    for (const target of allowedPrepared) {
      updateProfileState(target.id, (prev) => ({
        ...prev,
        stage: 'login',
        loginOtp: '',
      }));
    }

    if (isChromeExtension()) {
      syncExtActiveProfile(allowedPrepared[0], profilesRef.current);
      hitMultiLiveSignIn(allowedPrepared);
    }

    addLog(
      'success',
      `Live Sign-In HIT dispatched across ${allowedPrepared.length} IVAC tab(s) (${allowedPrepared.map((p) => p.label).join(', ')}).`,
      `${allowedPrepared.length}টি লাইভ IVAC ট্যাবে সাইন-ইন হিট পাঠানো হয়েছে (${allowedPrepared.map((p) => p.label).join(', ')})।`
    );
  }, [addLog, updateProfileState]);

  const handleAddProfile = useCallback(() => {
    const realCount = profilesRef.current.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID).length;
    const next = createDefaultProfile(realCount + 1);
    setProfiles((prev) => ensureDemoSandboxProfile([...prev.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID), next, ...prev.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID)]));
    setProfileStates((prev) => ({
      ...prev,
      [next.id]: createInitialRoundRobin(lastSeenVersionRef.current, next.retryIntervalSec),
    }));
    setSelectedProfileIds((prev) => (prev.includes(next.id) ? prev : [...prev, next.id]));
    setActiveProfileId(next.id);
    addLog(
      'info',
      `Created new profile: ${next.label}.`,
      `নতুন প্রোফাইল তৈরি হয়েছে: ${next.label}।`,
      next
    );
  }, [addLog]);

  const handleDuplicateProfile = (id: string) => {
    const source = profilesRef.current.find((p) => p.id === id);
    if (!source || source.isDemo || source.id === DEMO_PROFILE_ID) return;
    const copy: ProfileSettings = {
      ...source,
      id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isDemo: false,
      label: `${source.label} Copy`,
      createdAt: new Date().toISOString(),
    };
    setProfiles((prev) => ensureDemoSandboxProfile([...prev.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID), copy, ...prev.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID)]));
    setProfileStates((prev) => ({
      ...prev,
      [copy.id]: createInitialRoundRobin(lastSeenVersionRef.current, copy.retryIntervalSec),
    }));
    setSelectedProfileIds((prev) => (prev.includes(copy.id) ? prev : [...prev, copy.id]));
    setActiveProfileId(copy.id);
    addLog(
      'info',
      `Duplicated profile: ${copy.label}.`,
      `প্রোফাইল ডুপ্লিকেট করা হয়েছে: ${copy.label}।`,
      copy
    );
  };

  const handleDeleteProfile = (id: string) => {
    const victim = profilesRef.current.find((p) => p.id === id);
    if (!victim || victim.isDemo || id === DEMO_PROFILE_ID) return;
    clearPdfTimers(id);
    let clearedPdfs = 0;
    for (const slot of victim.webfiles) {
      if (slot.fileId) {
        clearedPdfs += 1;
        deletePdfFile(slot.fileId).catch(() => {});
      }
    }
    const remaining = ensureDemoSandboxProfile(profilesRef.current.filter((p) => p.id !== id));
    const fallbackReal = remaining.find((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID) || null;
    const fallbackActive = fallbackReal || remaining[0];
    setProfiles(remaining);
    setSelectedProfileIds((prev) => {
      const filtered = prev.filter((item) => item !== id);
      if (filtered.length > 0) return filtered;
      return fallbackReal ? [fallbackReal.id] : [];
    });
    const nextStates = {...profileStatesRef.current};
    delete nextStates[id];
    profileStatesRef.current = nextStates;
    setProfileStates(nextStates);
    delete dateIdxMapRef.current[id];
    if (activeProfileId === id && fallbackActive) {
      setActiveProfileId(fallbackActive.id);
    }
    deletedProfileIdsRef.current.add(id);
    saveDeletedProfileIds(deletedProfileIdsRef.current);
    cloudSyncedFingerprintsRef.current.delete(id);
    if (authUser?.uid && authUser.emailVerified) {
      void deleteCloudProfileById(authUser.uid, id).catch(() => {});
    }
    addLog(
      'warn',
      `Profile deleted${clearedPdfs > 0 ? ` (${clearedPdfs} attached PDF(s) cleared from storage)` : ''}.`,
      `প্রোফাইল ডিলিট করা হয়েছে${clearedPdfs > 0 ? ` (সংযুক্ত ${clearedPdfs}টি PDF মুছে ফেলা হয়েছে)` : ''}।`,
      {id: 'system', label: 'System'}
    );
  };

  const handleImportProfiles = useCallback(
    (imported: ProfileSettings[]) => {
      const cleanImported = imported.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
      if (cleanImported.length === 0) return;
      setProfiles((prev) =>
        ensureDemoSandboxProfile([
          ...prev.filter(
            (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID && !isCompletelyEmptyRealProfile(p)
          ),
          ...cleanImported,
          ...prev.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID),
        ])
      );
      setProfileStates((prev) => {
        const next = {...prev};
        for (const p of cleanImported) {
          next[p.id] = createInitialRoundRobin(
            lastSeenVersionRef.current,
            Math.max(1, Math.min(60, Number(p.retryIntervalSec) || 2))
          );
        }
        profileStatesRef.current = next;
        return next;
      });
      setSelectedProfileIds((prev) =>
        Array.from(new Set([...prev, ...cleanImported.map((p) => p.id)]))
      );
      setActiveProfileId(cleanImported[0].id);
    },
    []
  );

  const handleBulkCreateOrMergeProfiles = useCallback(
    ({
      newProfiles,
      updatedProfiles,
    }: {
      newProfiles: ProfileSettings[];
      updatedProfiles: ProfileSettings[];
    }) => {
      const updatedMap = new Map(updatedProfiles.map((p) => [p.id, p]));
      const hasIncoming = newProfiles.length > 0 || updatedProfiles.length > 0;
      setProfiles((prev) => {
        const mergedExisting = prev
          .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
          .map((p) => updatedMap.get(p.id) || p)
          .filter((p) => !hasIncoming || updatedMap.has(p.id) || !isCompletelyEmptyRealProfile(p));
        const demoList = prev.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID);
        return ensureDemoSandboxProfile([...mergedExisting, ...newProfiles, ...demoList]);
      });
      if (newProfiles.length > 0) {
        setProfileStates((prev) => {
          const next = {...prev};
          for (const p of newProfiles) {
            next[p.id] = createInitialRoundRobin(
              lastSeenVersionRef.current,
              Math.max(1, Math.min(60, Number(p.retryIntervalSec) || 2))
            );
          }
          profileStatesRef.current = next;
          return next;
        });
      }
      const affectedIds = [...newProfiles.map((p) => p.id), ...updatedProfiles.map((p) => p.id)];
      if (affectedIds.length > 0) {
        setSelectedProfileIds((prev) => Array.from(new Set([...prev, ...affectedIds])));
        setActiveProfileId(affectedIds[0]);
      }
    },
    []
  );

  const handleSelectRetryPreset = useCallback(
    (preset: RetryPresetId) => {
      const spec = RETRY_PRESETS[preset];
      if (!spec) return;
      setSmartRetry((prev) => ({...prev, preset}));
      const targetIds = new Set(
        selectedIdsRef.current.length > 0
          ? selectedIdsRef.current
          : profilesRef.current
              .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
              .map((p) => p.id)
      );
      setProfiles((prev) =>
        prev.map((p) =>
          targetIds.has(p.id)
            ? {
                ...p,
                retryIntervalSec: spec.retryIntervalSec,
                maxAttemptsPerDate: spec.maxAttemptsPerDate,
              }
            : p
        )
      );
      addLog(
        'info',
        `Smart Retry Preset set to ${spec.labelEn} across ${targetIds.size} profile(s).`,
        `${targetIds.size}টি প্রোফাইলে স্মার্ট রিট্রাই প্রিসেট (${spec.labelBn}) সেট করা হয়েছে।`,
        {id: 'system', label: 'Retry Engine'}
      );
    },
    [addLog]
  );

  const handleToggleAutoCooldown = useCallback(
    (enabled: boolean) => {
      setSmartRetry((prev) => ({
        ...prev,
        autoCooldownOnBlock: enabled,
        ...(enabled ? {} : {cooldownUntil: null, cooldownReasonEn: null, cooldownReasonBn: null}),
      }));
      addLog(
        'info',
        enabled
          ? 'Adaptive auto-cooldown on 429 / Cloudflare blocks enabled.'
          : 'Adaptive auto-cooldown disabled.',
        enabled
          ? '৪২৯ / ক্লাউডফ্লেয়ার ব্লকে অটো-কুলডাউন চালু করা হয়েছে।'
          : 'অটো-কুলডাউন বন্ধ করা হয়েছে।',
        {id: 'system', label: 'Retry Engine'}
      );
    },
    [addLog]
  );

  const handleCancelCooldown = useCallback(() => {
    setSmartRetry((prev) => ({
      ...prev,
      cooldownUntil: null,
      cooldownReasonEn: null,
      cooldownReasonBn: null,
    }));
    addLog(
      'success',
      'Cooldown overridden manually — live runners resumed immediately.',
      'কুলডাউন ম্যানুয়ালি বাতিল করে লাইভ রানার পুনরায় চালু করা হয়েছে।',
      {id: 'system', label: 'Retry Engine'}
    );
  }, [addLog]);

  const handleLaunchProfileTab = useCallback(
    (target: ProfileSettings) => {
      if (!isAdminUserRef.current && !target.isDemo && target.id !== DEMO_PROFILE_ID) {
        const activeBound = boundTabsRef.current;
        const maxAllowedTabs = effectiveQuotasRef.current.maxTabs;
        if (!activeBound[target.id] && Object.keys(activeBound).length >= maxAllowedTabs) {
          addLog(
            'warn',
            `Tab limit reached (${maxAllowedTabs} live tab allowed). Close an existing IVAC tab or ask Admin for Multi-Tab permission.`,
            `ট্যাব লিমিট পূর্ণ হয়েছে (সর্বোচ্চ ${maxAllowedTabs}টি লাইভ ট্যাব অনুমোদিত)। আগের IVAC ট্যাব বন্ধ করুন অথবা একাধিক ট্যাবের জন্য অ্যাডমিনের পারমিশন নিন।`,
            target
          );
          return;
        }
      }
      setActiveProfileId(target.id);
      const handledByExt = openProfileLiveTab(target);
      if (handledByExt) {
        window.setTimeout(() => {
          void queryBoundProfileTabs().then((map) => setBoundTabs(map));
        }, 700);
      }
      addLog(
        'info',
        handledByExt
          ? `Opened/focused bound live IVAC tab for ${target.label}.`
          : `Opened live IVAC portal tab for ${target.label}.`,
        handledByExt
          ? `${target.label}-এর নির্ধারিত লাইভ IVAC ট্যাব খোলা/ফোকাস করা হয়েছে।`
          : `${target.label}-এর জন্য লাইভ IVAC পোর্টাল খোলা হয়েছে।`,
        target
      );
    },
    [addLog]
  );

  const handleEditProfile = useCallback((profileId: string) => {
    setActiveProfileId(profileId);
    setActiveTab('profiles');
  }, []);

  // Multi-profile selection controls (Select All picks real date-hitting profiles only, keeping Demo Sandbox isolated)
  const handleToggleSelectProfile = useCallback((id: string) => {
    setSelectedProfileIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAllProfiles = useCallback(() => {
    setSelectedProfileIds(
      profilesRef.current
        .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
        .map((p) => p.id)
    );
  }, []);

  const handleClearSelectedProfiles = useCallback(() => {
    setSelectedProfileIds([]);
  }, []);

  // Notification permission toggle
  const handleRequestNotifications = async () => {
    const perm = await requestNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setAudio((prev) => ({...prev, browserNotifications: true}));
      triggerNotification(
        formatBrandTitle(activeAppVersion),
        lang === 'en' ? 'Desktop alerts enabled!' : 'নোটিফিকেশন চালু হয়েছে!',
        true
      );
    } else {
      addLog(
        'warn',
        'Browser notification permission not granted.',
        'ব্রাউজার নোটিফিকেশন পারমিশন দেওয়া হয়নি।'
      );
    }
  };

  // PDF Auto-Upload Queue — strictly sequential per slot with auto "Confirm to Continue" for multi-webfile profiles
  const runPdfUploadQueue = useCallback(
    (profileId: string, onlyFailed = false, onComplete?: () => void) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) {
        onComplete?.();
        return;
      }

      const isDemoProfile = Boolean(target.isDemo || target.id === DEMO_PROFILE_ID);

      // Hard pre-upload safeguard: block upload when Passport or DOB fails strict verification
      if (!isDemoProfile) {
        const idCheck = evaluateStrictPreUploadIdentity(target);
        if (!idCheck.passed) {
          const summaryEn = idCheck.blockers.map((m) => m.reasonEn).join(' | ');
          const summaryBn = idCheck.blockers.map((m) => m.reasonBn).join(' | ');
          addLog(
            'error',
            `Strict Identity Block — Upload halted for ${target.label}: ${summaryEn}`,
            `কঠোর পরিচয় যাচাই ব্লক — ${target.label}-এর আপলোড বন্ধ রাখা হয়েছে: ${summaryBn}`,
            target
          );
          onComplete?.();
          return;
        }
      }

      const hasRealFile = (slot: ProfileSettings['webfiles'][number]) =>
        Boolean(slot.fileName || slot.fileId);
      const realSlots = target.webfiles
        .filter((slot) =>
          onlyFailed ? hasRealFile(slot) && slot.status === 'failed' : hasRealFile(slot)
        )
        .sort((a, b) => a.slotIndex - b.slotIndex);

      // Only fabricate placeholder slots inside the isolated Demo Sandbox when no real files exist
      const slotsToRun =
        realSlots.length > 0
          ? realSlots
          : isDemoProfile && !onlyFailed
          ? [...target.webfiles]
              .filter((slot) => slot.slotIndex < 4)
              .sort((a, b) => a.slotIndex - b.slotIndex)
          : [];

      if (slotsToRun.length === 0) {
        if (!isDemoProfile) {
          addLog(
            'warn',
            onlyFailed
              ? `No failed PDFs to retry for ${target.label}.`
              : `No webfile PDFs attached for ${target.label}. Add PDFs first.`,
            onlyFailed
              ? `${target.label}-এ রিট্রাই করার মতো কোনো ব্যর্থ PDF নেই।`
              : `${target.label}-এ কোনো Webfile PDF যুক্ত নেই। আগে PDF যুক্ত করুন।`,
            target
          );
        }
        onComplete?.();
        return;
      }

      clearPdfTimers(profileId);
      const runToken = (pdfQueueRunTokenRef.current[profileId] || 0) + 1;
      pdfQueueRunTokenRef.current[profileId] = runToken;
      const timers: number[] = [];
      pdfTimersRef.current[profileId] = timers;

      const isActiveRun = () =>
        pdfQueueRunTokenRef.current[profileId] === runToken &&
        profilesRef.current.some((p) => p.id === profileId);

      const scheduleStep = (fn: () => void, ms: number) => {
        const tid = window.setTimeout(() => {
          if (!isActiveRun()) return;
          fn();
        }, ms);
        timers.push(tid);
      };

      const hasMultipleWebfiles = slotsToRun.length > 1;

      // Sync real PDFs & force "Confirm to Continue" + clean retry state on live IVAC tabs
      if (!isDemoProfile && isChromeExtension()) {
        void syncExtProfilePdfs(target, profilesRef.current, true, {
          forceConfirmContinue: true,
          autoUploadQueue: true,
        });
      }

      addLog(
        'upload',
        hasMultipleWebfiles
          ? `Starting sequential PDF upload queue (${slotsToRun.length} webfiles) for ${target.label} — auto-triggering "Confirm to Continue"...`
          : `Starting PDF upload queue (${slotsToRun.length} slot) for ${target.label}...`,
        hasMultipleWebfiles
          ? `${target.label}-এর জন্য সিরিয়াল PDF আপলোড কিউ শুরু হচ্ছে (${slotsToRun.length}টি ওয়েবফাইল) — "Confirm to Continue" স্বয়ংক্রিয়ভাবে ট্রিগার হচ্ছে...`
          : `${target.label} এর জন্য PDF আপলোড কিউ শুরু হচ্ছে...`,
        target
      );

      const processSlotAt = (idx: number) => {
        if (!isActiveRun()) return;
        const latestProfile = profilesRef.current.find((p) => p.id === profileId);
        if (!latestProfile) {
          onComplete?.();
          return;
        }

        if (idx >= slotsToRun.length) {
          if (hasMultipleWebfiles) {
            addLog(
              'success',
              `All ${slotsToRun.length}/${slotsToRun.length} webfiles uploaded sequentially for ${latestProfile.label}. Confirmed to continue.`,
              `${latestProfile.label}-এর সব ${slotsToRun.length}/${slotsToRun.length}টি ওয়েবফাইল সিরিয়ালি আপলোড সম্পন্ন হয়েছে। পরবর্তী ধাপে অগ্রসর হওয়ার জন্য নিশ্চিত করা হয়েছে।`,
              latestProfile
            );
          }
          delete pdfTimersRef.current[profileId];
          onComplete?.();
          return;
        }

        const slotDef = slotsToRun[idx];
        const liveSlot =
          latestProfile.webfiles.find((w) => w.slotIndex === slotDef.slotIndex) || slotDef;

        // Mark current slot as uploading
        setProfiles((prev) =>
          prev.map((p) =>
            p.id !== profileId
              ? p
              : {
                  ...p,
                  webfiles: p.webfiles.map((w) =>
                    w.slotIndex === liveSlot.slotIndex
                      ? {
                          ...w,
                          fileName:
                            w.fileName ||
                            (isDemoProfile ? `webfile_${liveSlot.slotIndex + 1}.pdf` : null),
                          status: 'uploading',
                          attempts: w.attempts + 1,
                          lastError: null,
                        }
                      : w
                  ),
                }
          )
        );

        const shouldFailOnce = !onlyFailed && liveSlot.simulateFailOnce && latestProfile.autoPdfRetry;

        if (shouldFailOnce) {
          scheduleStep(() => {
            setProfiles((prev) =>
              prev.map((p) =>
                p.id !== profileId
                  ? p
                  : {
                      ...p,
                      webfiles: p.webfiles.map((w) =>
                        w.slotIndex === liveSlot.slotIndex
                          ? {
                              ...w,
                              status: 'retrying',
                              lastError: 'Server timeout — retrying automatically',
                              simulateFailOnce: false,
                            }
                          : w
                      ),
                    }
              )
            );
            addLog(
              'warn',
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) upload failed (timeout). Auto-retrying (2/${latestProfile.maxPdfRetries})...`,
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) আপলোড ফেইল হয়েছে। স্বয়ংক্রিয়ভাবে পুনরায় আপলোড হচ্ছে (২/${latestProfile.maxPdfRetries})...`,
              latestProfile
            );
          }, 550);

          scheduleStep(() => {
            setProfiles((prev) =>
              prev.map((p) =>
                p.id !== profileId
                  ? p
                  : {
                      ...p,
                      webfiles: p.webfiles.map((w) =>
                        w.slotIndex === liveSlot.slotIndex
                          ? {
                              ...w,
                              status: 'uploaded',
                              attempts: Math.max(2, w.attempts + 1),
                              uploadedAt: new Date().toISOString(),
                              lastError: null,
                            }
                          : w
                      ),
                    }
              )
            );
            addLog(
              'upload',
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) auto-retry succeeded!${idx + 1 < slotsToRun.length ? ' Advancing to next webfile...' : ''}`,
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) পুনরায় আপলোড সম্পন্ন হয়েছে!${idx + 1 < slotsToRun.length ? ' পরবর্তী ওয়েবফাইল শুরু হচ্ছে...' : ''}`,
              latestProfile
            );
            // Only advance to the next webfile AFTER this slot's retry completes cleanly
            scheduleStep(() => processSlotAt(idx + 1), 90);
          }, 520);
        } else {
          scheduleStep(() => {
            setProfiles((prev) =>
              prev.map((p) =>
                p.id !== profileId
                  ? p
                  : {
                      ...p,
                      webfiles: p.webfiles.map((w) =>
                        w.slotIndex === liveSlot.slotIndex
                          ? {
                              ...w,
                              status: 'uploaded',
                              uploadedAt: new Date().toISOString(),
                              lastError: null,
                            }
                          : w
                      ),
                    }
              )
            );
            addLog(
              'upload',
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) uploaded cleanly.${idx + 1 < slotsToRun.length ? ' Advancing to next webfile...' : ''}`,
              `PDF #${liveSlot.slotIndex + 1} (${idx + 1}/${slotsToRun.length}) সফলভাবে আপলোড হয়েছে।${idx + 1 < slotsToRun.length ? ' পরবর্তী ওয়েবফাইল শুরু হচ্ছে...' : ''}`,
              latestProfile
            );
            // Wait a minimal settle gap before starting the next webfile sequentially
            scheduleStep(() => processSlotAt(idx + 1), 90);
          }, 180);
        }
      };

      // Give multi-webfile profiles a rapid pre-upload "Confirm to Continue" step before uploading #1
      if (hasMultipleWebfiles) {
        scheduleStep(() => {
          const latestProfile = profilesRef.current.find((p) => p.id === profileId) || target;
          addLog(
            'success',
            `Auto-triggered "Confirm to Continue" for ${latestProfile.label} (${slotsToRun.length} webfiles) — uploading sequentially.`,
            `${latestProfile.label}-এর জন্য "Confirm to Continue" স্বয়ংক্রিয়ভাবে সম্পন্ন হয়েছে (${slotsToRun.length}টি ওয়েবফাইল) — একটির পর একটি আপলোড শুরু হচ্ছে।`,
            latestProfile
          );
          processSlotAt(0);
        }, 120);
      } else {
        scheduleStep(() => processSlotAt(0), 80);
      }
    },
    [addLog, clearPdfTimers]
  );

  // Strictly sequential multi-profile PDF upload / retry queue runner with Passport/DOB gate
  const runBatchPdfUploadQueue = useCallback(
    (profileIds: string[], onlyFailed = false) => {
      const uniqueIds = Array.from(new Set(profileIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;

      const allowedIds: string[] = [];
      const blockedLabels: string[] = [];
      for (const pid of uniqueIds) {
        const prof = profilesRef.current.find((p) => p.id === pid);
        if (!prof) continue;
        const hasEligible = prof.webfiles.some((s) => {
          const hasFile = Boolean(s.fileName || s.fileId);
          return onlyFailed ? hasFile && s.status === 'failed' : hasFile;
        });
        if (!hasEligible) continue;
        const idCheck = evaluateStrictPreUploadIdentity(prof);
        if (!idCheck.passed) {
          blockedLabels.push(prof.label);
          addLog(
            'error',
            `Batch upload blocked for ${prof.label}: ${idCheck.blockers.map((b) => b.reasonEn).join(' | ')}`,
            `ব্যাচ আপলোড ব্লক (${prof.label}): ${idCheck.blockers.map((b) => b.reasonBn).join(' | ')}`,
            prof
          );
          continue;
        }
        allowedIds.push(pid);
      }

      if (allowedIds.length === 0) {
        addLog(
          'warn',
          blockedLabels.length > 0
            ? `Batch upload aborted — all ${blockedLabels.length} profile(s) failed Passport/DOB verification.`
            : onlyFailed
            ? 'No failed PDFs found across selected profiles.'
            : 'No ready webfile PDFs found across selected profiles.',
          blockedLabels.length > 0
            ? `ব্যাচ আপলোড স্থগিত — ${blockedLabels.length}টি প্রোফাইলের পাসপোর্ট/জন্মতারিখ যাচাই ব্যর্থ।`
            : onlyFailed
            ? 'নির্বাচিত প্রোফাইলগুলোতে রিট্রাই করার মতো কোনো ব্যর্থ PDF নেই।'
            : 'নির্বাচিত প্রোফাইলগুলোতে আপলোড করার মতো কোনো Webfile PDF পাওয়া যায়নি।'
        );
        return;
      }

      const batchToken = ++batchPdfQueueTokenRef.current;
      addLog(
        'upload',
        `${onlyFailed ? 'Retrying failed PDFs sequentially' : 'Starting sequential multi-profile PDF upload'} across ${allowedIds.length} verified profile(s)${blockedLabels.length > 0 ? ` (${blockedLabels.length} blocked for Passport/DOB)` : ''}...`,
        `${allowedIds.length}টি ভেরিফায়েড প্রোফাইলে ${onlyFailed ? 'ব্যর্থ PDF সিরিয়াল রিট্রাই' : 'সিরিয়াল মাল্টি-প্রোফাইল PDF আপলোড'} শুরু হচ্ছে${blockedLabels.length > 0 ? ` (${blockedLabels.length}টি পাসপোর্ট/জন্মতারিখ ত্রুটিতে ব্লকড)` : ''}...`
      );

      const runNextProfile = (idx: number) => {
        if (batchPdfQueueTokenRef.current !== batchToken) return;
        if (idx >= allowedIds.length) {
          addLog(
            'success',
            `Sequential batch PDF queue finished for all ${allowedIds.length} verified profile(s).`,
            `সব ${allowedIds.length}টি ভেরিফায়েড প্রোফাইলের সিরিয়াল PDF আপলোড কিউ সম্পন্ন হয়েছে।`
          );
          return;
        }
        const pid = allowedIds[idx];
        if (!profilesRef.current.some((p) => p.id === pid)) {
          runNextProfile(idx + 1);
          return;
        }
        runPdfUploadQueue(pid, onlyFailed, () => {
          window.setTimeout(() => runNextProfile(idx + 1), 250);
        });
      };

      runNextProfile(0);
    },
    [addLog, runPdfUploadQueue]
  );

  // Trigger OTP sent/received alert (distinct chime + banner when OTP arrives for a background profile)
  const triggerOtpAlert = useCallback(
    (code?: string, kind: 'login' | 'payment' = 'login', targetProfile?: ProfileSettings) => {
      const target = targetProfile || activeProfileRef.current;
      const otp = code || String(Math.floor(100000 + Math.random() * 899999));
      const isBackgroundProfile = Boolean(
        activeProfileRef.current?.id && target.id !== activeProfileRef.current.id
      );
      if (isBackgroundProfile) {
        playBackgroundProfileOtpSound(audioRef.current);
        setBackgroundOtpBanner({
          profileId: target.id,
          profileLabel: target.label,
          otpCode: otp,
          kind,
          ts: Date.now(),
        });
      } else {
        playOtpSound(audioRef.current);
      }
      if (kind === 'login') {
        updateProfileState(target.id, (prev) => ({...prev, loginOtp: otp}));
        addLog(
          'otp',
          `OTP sent & auto-filled via Android Bridge: ${otp}.`,
          `এন্ড্রোয়েড অ্যাপের মাধ্যমে OTP ফিলাপ হয়েছে: ${otp}।`,
          target
        );
      } else {
        updateProfileState(target.id, (prev) => ({
          ...prev,
          paymentOtp: otp,
          paymentStep: 'confirming',
        }));
        addLog(
          'payment',
          `Payment OTP received & auto-filled: ${otp}.`,
          `পেমেন্ট OTP পাওয়া গেছে ও অটো-ফিলাপ হয়েছে: ${otp}।`,
          target
        );
      }
      triggerNotification(
        kind === 'login' ? 'OTP Received' : 'Payment OTP Received',
        `Code ${otp} synced for ${target.label}.`,
        audioRef.current.browserNotifications
      );
    },
    [addLog, updateProfileState]
  );

  // Forward successful booking / slot alerts to configured Telegram or Discord bots
  const sendBookingWebhook = useCallback(
    (
      eventType: 'slot_found' | 'booking_confirmed',
      target: ProfileSettings,
      date: string,
      timeSlot: string
    ) => {
      const cfg = webhookRef.current;
      if (!hasActiveWebhookChannel(cfg)) return;
      if (eventType === 'slot_found' && !cfg.notifyOnSlotFound) return;
      if (eventType === 'booking_confirmed' && !cfg.notifyOnConfirmed) return;

      const mission = IVAC_MISSIONS.find((m) => m.id === target.missionId);
      const center = mission?.centers.find((c) => c.id === target.centerId);

      dispatchWebhookNotification(cfg, {
        eventType,
        profileLabel: target.label,
        applicantName: cfg.includeApplicantDetails
          ? target.extractedApplicant?.fullName || target.applicantName || undefined
          : undefined,
        missionName: mission?.nameEn || target.missionId,
        centerName: center?.nameEn || target.centerId,
        visaCategory: target.visaCategory,
        date,
        timeSlot,
        paymentProvider: target.paymentProvider,
        bgdrNo: cfg.includeApplicantDetails
          ? target.extractedApplicant?.bgdrNo || undefined
          : undefined,
        passportNo: cfg.includeApplicantDetails
          ? target.extractedApplicant?.passportNo || undefined
          : undefined,
        triggeredAt: new Date().toLocaleString(),
      })
        .then((res) => {
          const delivered = res.results.filter((r) => r.ok).map((r) => r.channel);
          const failed = res.results.filter((r) => !r.ok);
          if (delivered.length > 0) {
            addLog(
              'info',
              `Forwarded ${eventType.replace('_', ' ')} alert to ${delivered.join(', ')}.`,
              `${delivered.join(', ')} এ বুকিং নোটিফিকেশন সফলভাবে পাঠানো হয়েছে।`,
              target
            );
          }
          if (failed.length > 0) {
            const summary = failed.map((f) => `${f.channel}: ${f.error || 'failed'}`).join('; ');
            addLog(
              'warn',
              `Webhook delivery issue (${summary}).`,
              `ওয়েবহুক পাঠাতে সমস্যা (${summary})।`,
              target
            );
          }
        })
        .catch(() => {
          addLog(
            'warn',
            'Could not reach webhook notification relay.',
            'ওয়েবহুক নোটিফিকেশন সার্ভারে সংযোগ করা যায়নি।',
            target
          );
        });
    },
    [addLog]
  );

  const handleStopEmergencySiren = useCallback(() => {
    stopPaymentEmergencySiren();
    addLog(
      'info',
      'Emergency payment siren stopped.',
      'পেমেন্টের ইমারজেন্সি সাইরেন বন্ধ করা হয়েছে।',
      {id: 'system', label: 'System'}
    );
  }, [addLog]);

  // Trigger Slot Found alert (for active profile)
  const triggerSlotFound = useCallback(
    (dateOverride?: string, targetProfile?: ProfileSettings, timeSlotOverride?: string) => {
      const target = targetProfile || activeProfileRef.current;
      const chosenDate = dateOverride || target.preferredDates[0] || '2026-12-15';
      const chosenTime =
        timeSlotOverride || TIME_SLOTS[Math.floor(Math.random() * TIME_SLOTS.length)];
      if (target.autoJumpToPayment) {
        playPaymentPageReachedAlarm(audioRef.current);
      }
      updateProfileState(target.id, (prev) => ({
        ...prev,
        status: 'paused',
        stage: target.autoJumpToPayment ? 'payment' : 'slot',
        foundDate: chosenDate,
        foundTimeSlot: chosenTime,
        paymentStep: 'awaiting_method',
      }));
      triggerNotification(
        langRef.current === 'en' ? 'URGENT: Appointment Slot Found!' : 'জরুরি: স্লট পাওয়া গেছে!',
        `${target.label}: ${chosenDate} (${chosenTime}) — ${
          langRef.current === 'en'
            ? 'Emergency Siren active! Complete payment now.'
            : 'ইমারজেন্সি সাইরেন বাজছে! দ্রুত পেমেন্ট সম্পন্ন করুন।'
        }`,
        audioRef.current.browserNotifications
      );
      addLog(
        'slot',
        `Slot found on ${chosenDate} (${chosenTime})! Emergency payment siren ringing & opened Payment checkout.`,
        `${chosenDate} (${chosenTime}) তারিখে স্লট পাওয়া গেছে! পেমেন্টের জন্য ইমারজেন্সি সাইরেন বাজছে ও পেমেন্ট পেজ খোলা হয়েছে।`,
        target
      );
      sendBookingWebhook('slot_found', target, chosenDate, chosenTime);
      if (!target.isDemo && target.id !== DEMO_PROFILE_ID) {
        const mission = IVAC_MISSIONS.find((m) => m.id === target.missionId);
        const center = mission?.centers.find((c) => c.id === target.centerId);
        recordSlotDropHistory(
          mission?.nameEn || target.missionId,
          center?.nameEn || target.centerId,
          [chosenDate],
          'live_tab'
        );
      }
    },
    [addLog, recordSlotDropHistory, sendBookingWebhook, updateProfileState]
  );

  const handleSendDelayedOtpTelegramAlert = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId) || activeProfileRef.current;
      const cfg = webhookRef.current;
      if (!hasActiveWebhookChannel(cfg)) {
        addLog(
          'warn',
          'Configure Telegram or Discord webhook in Settings to receive delayed OTP alerts.',
          'বিলম্বিত OTP অ্যালার্ট পেতে সেটিংস থেকে Telegram বা Discord ওয়েবহুক যুক্ত করুন।',
          target
        );
        return;
      }
      const mission = IVAC_MISSIONS.find((m) => m.id === target.missionId);
      const center = mission?.centers.find((c) => c.id === target.centerId);
      dispatchWebhookNotification(cfg, {
        eventType: 'otp_delayed',
        profileLabel: target.label,
        applicantName: target.extractedApplicant?.fullName || target.applicantName || undefined,
        missionName: mission?.nameEn || target.missionId,
        centerName: center?.nameEn || target.centerId,
        visaCategory: target.visaCategory,
        date: target.preferredDates[0] || 'Pending OTP',
        timeSlot: target.simPhone || target.phone || 'Check SIM SMS',
        paymentProvider: target.paymentProvider,
        triggeredAt: new Date().toLocaleString(),
      })
        .then((res) => {
          const okChannels = res.results.filter((r) => r.ok).map((r) => r.channel);
          if (okChannels.length > 0) {
            addLog(
              'otp',
              `Delayed OTP fallback alert sent via ${okChannels.join(', ')} for ${target.label}.`,
              `${target.label}-এর বিলম্বিত OTP সতর্কবার্তা ${okChannels.join(', ')}-এ পাঠানো হয়েছে।`,
              target
            );
          } else {
            addLog(
              'warn',
              'Failed to deliver delayed OTP webhook alert. Check Bot Token / Chat ID.',
              'বিলম্বিত OTP ওয়েবহুক অ্যালার্ট পাঠানো যায়নি। Bot Token / Chat ID যাচাই করুন।',
              target
            );
          }
        })
        .catch(() => {
          addLog(
            'warn',
            'Could not reach Telegram/Discord webhook server.',
            'টেলিগ্রাম/ডিসকর্ড ওয়েবহুক সার্ভারে সংযোগ করা যায়নি।',
            target
          );
        });
    },
    [addLog]
  );

  const handleConfirmPayment = useCallback((profileIdOverride?: string) => {
    const target =
      (profileIdOverride
        ? profilesRef.current.find((p) => p.id === profileIdOverride)
        : undefined) || activeProfileRef.current;
    const prevState = profileStatesRef.current[target.id];
    const bookedDate = prevState?.foundDate || target.preferredDates[0] || '2026-12-15';
    const bookedTime = prevState?.foundTimeSlot || '09:30 - 10:30';
    const mission = IVAC_MISSIONS.find((m) => m.id === target.missionId);
    const center = mission?.centers.find((c) => c.id === target.centerId);
    const refId = `SMP-${Date.now().toString(36).toUpperCase().slice(-6)}-${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`;

    const slipRecord: PaymentSlipRecord = {
      refId,
      date: bookedDate,
      timeSlot: bookedTime,
      paymentProvider: target.paymentProvider,
      missionName: mission?.nameEn || target.missionId,
      centerName: center?.nameEn || target.centerId,
      visaCategory: target.visaCategory,
      applicantName:
        target.extractedApplicant?.fullName || target.applicantName || target.label,
      bgdrNo: target.extractedApplicant?.bgdrNo || undefined,
      passportNo: target.extractedApplicant?.passportNo || undefined,
      mobileNo: target.extractedApplicant?.mobileNo || target.phone || undefined,
      email: target.extractedApplicant?.email || target.email || undefined,
      confirmedAt: new Date().toISOString(),
      serviceFeeBdt: target.serviceFeeBdt,
      paidAmountBdt: target.paidAmountBdt,
      billingNote: target.billingNote,
      operatorName: target.assignedOperator?.trim() || activeOperatorRef.current || undefined,
    };

    playPaymentConfirmedSound(audioRef.current);
    updateProfileState(target.id, (prev) => ({
      ...prev,
      status: 'completed',
      stage: 'confirmed',
      paymentStep: 'paid',
      foundDate: bookedDate,
      foundTimeSlot: bookedTime,
    }));
    updateProfile({...target, lastConfirmed: slipRecord});
    setBookingHistory((prev) =>
      [slipRecord, ...prev.filter((r) => r.refId !== slipRecord.refId)].slice(0, 200)
    );
    triggerNotification(
      langRef.current === 'en' ? 'Payment Confirmed!' : 'পেমেন্ট কনফার্ম হয়েছে!',
      `${target.label} — ${bookedDate} (${bookedTime}) · Ref: ${refId}`,
      audioRef.current.browserNotifications
    );
    addLog(
      'payment',
      `Payment confirmed via ${target.paymentProvider.toUpperCase()}! Slip ${refId} ready to download or share.`,
      `${target.paymentProvider.toUpperCase()} এর মাধ্যমে পেমেন্ট কনফার্ম হয়েছে! স্লিপ ${refId} ডাউনলোড বা শেয়ারের জন্য প্রস্তুত।`,
      target
    );
    sendBookingWebhook('booking_confirmed', target, bookedDate, bookedTime);
  }, [addLog, sendBookingWebhook, updateProfile, updateProfileState]);

  const handleUpdateBookingRecord = useCallback(
    (refId: string, patch: Partial<PaymentSlipRecord>) => {
      setBookingHistory((prev) =>
        prev.map((r) => (r.refId === refId ? {...r, ...patch} : r))
      );
      setProfiles((prev) =>
        prev.map((p) =>
          p.lastConfirmed?.refId === refId
            ? {
                ...p,
                serviceFeeBdt:
                  patch.serviceFeeBdt !== undefined ? patch.serviceFeeBdt : p.serviceFeeBdt,
                paidAmountBdt:
                  patch.paidAmountBdt !== undefined ? patch.paidAmountBdt : p.paidAmountBdt,
                billingNote:
                  patch.billingNote !== undefined ? patch.billingNote : p.billingNote,
                lastConfirmed: {...p.lastConfirmed, ...patch},
              }
            : p
        )
      );
    },
    []
  );

  const handleDeleteBookingRecord = useCallback((refId: string) => {
    setBookingHistory((prev) => prev.filter((r) => r.refId !== refId));
  }, []);

  const handleClearBookingHistory = useCallback(() => {
    setBookingHistory([]);
    addLog(
      'info',
      'Cleared local booking history ledger.',
      'লোকাল বুকিং হিস্ট্রি তালিকা মুছে ফেলা হয়েছে।',
      {id: 'system', label: 'Booking Ledger'}
    );
  }, [addLog]);

  const handleDownloadSlip = useCallback(
    async (target: ProfileSettings) => {
      if (!target.lastConfirmed) return;
      try {
        await downloadPaymentSlipPng(target, target.lastConfirmed);
        addLog(
          'success',
          `Downloaded payment slip (${target.lastConfirmed.refId}).`,
          `পেমেন্ট স্লিপ ডাউনলোড হয়েছে (${target.lastConfirmed.refId})।`,
          target
        );
      } catch {
        addLog(
          'error',
          'Could not generate payment slip image.',
          'পেমেন্ট স্লিপ তৈরি করা যায়নি।',
          target
        );
      }
    },
    [addLog]
  );

  const handlePrintSlip = useCallback(
    async (target: ProfileSettings) => {
      if (!target.lastConfirmed) return;
      const ok = await printPaymentSlip(target, target.lastConfirmed);
      if (ok) {
        addLog(
          'success',
          `Opened print dialog for payment slip (${target.lastConfirmed.refId}).`,
          `পেমেন্ট স্লিপ প্রিন্টের জন্য প্রস্তুত করা হয়েছে (${target.lastConfirmed.refId})।`,
          target
        );
      } else {
        addLog(
          'warn',
          'Could not open print dialog — please download the payment slip and print.',
          'প্রিন্ট ডায়ালগ খোলা যায়নি — অনুগ্রহ করে স্লিপটি ডাউনলোড করে প্রিন্ট করুন।',
          target
        );
      }
    },
    [addLog]
  );

  const downloadSlipJsonBackup = useCallback(
    (slipRecord: PaymentSlipRecord) => {
      try {
        const safeRef = (slipRecord.bgdrNo || slipRecord.refId || 'booking').replace(
          /[^A-Za-z0-9_-]/g,
          ''
        );
        const payload = JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            app: 'Slot Master Pro',
            receipt: slipRecord,
          },
          null,
          2
        );
        const blob = new Blob([payload], {type: 'application/json;charset=utf-8;'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `IVAC-Slip-Backup-${safeRef}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const attemptSlipDownloadWithRetry = useCallback(
    (target: ProfileSettings, slipRecord: PaymentSlipRecord, startAttempt = 1) => {
      const refId = slipRecord.refId;
      const existingTimer = slipRetryTimersRef.current[refId];
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        delete slipRetryTimersRef.current[refId];
      }

      const maxAttempts = 3;
      const runAttempt = async (attempt: number) => {
        try {
          await downloadPaymentSlipPng(target, slipRecord);
          const doneIso = new Date().toISOString();
          handleUpdateBookingRecord(refId, {
            autoDownloadedAt: doneIso,
            slipDownloadStatus: 'downloaded',
            slipDownloadAttempts: attempt,
          });
          if (attempt > 1) {
            addLog(
              'success',
              `Payment slip auto-retry succeeded (${refId}, attempt ${attempt}).`,
              `পেমেন্ট স্লিপ অটো-রিট্রাই সফল হয়েছে (${refId}, চেষ্টা ${attempt})।`,
              target
            );
          }
        } catch {
          if (attempt < maxAttempts) {
            handleUpdateBookingRecord(refId, {
              slipDownloadStatus: 'pending_retry',
              slipDownloadAttempts: attempt,
            });
            const delayMs = attempt === 1 ? 2000 : 5000;
            slipRetryTimersRef.current[refId] = window.setTimeout(() => {
              void runAttempt(attempt + 1);
            }, delayMs);
          } else {
            const backupSaved = downloadSlipJsonBackup(slipRecord);
            handleUpdateBookingRecord(refId, {
              slipDownloadStatus: 'failed',
              slipDownloadAttempts: attempt,
            });
            addLog(
              'warn',
              backupSaved
                ? `Slip PNG auto-download failed after ${maxAttempts} tries (${refId}) — saved local JSON backup. Use Retry Slip in History.`
                : `Slip auto-download failed after ${maxAttempts} tries (${refId}) — use Retry Slip / Save Backup in Booking History.`,
              backupSaved
                ? `${maxAttempts} বার চেষ্টার পর স্লিপ PNG ডাউনলোড হয়নি (${refId}) — লোকাল JSON ব্যাকআপ সেভ হয়েছে। হিস্ট্রি থেকে Retry Slip চাপুন।`
                : `${maxAttempts} বার চেষ্টার পর স্লিপ ডাউনলোড হয়নি (${refId}) — বুকিং হিস্ট্রি থেকে Retry Slip / Save Backup ব্যবহার করুন।`,
              target
            );
          }
        }
      };

      void runAttempt(startAttempt);
    },
    [addLog, downloadSlipJsonBackup, handleUpdateBookingRecord]
  );

  const handleRetrySlipBackup = useCallback(
    async (record: PaymentSlipRecord) => {
      const target =
        profilesRef.current.find(
          (p) =>
            p.lastConfirmed?.refId === record.refId ||
            (record.bgdrNo &&
              String(p.extractedApplicant?.bgdrNo || '').trim().toUpperCase() ===
                record.bgdrNo.trim().toUpperCase())
        ) || activeProfileRef.current;

      const nextAttempts = (record.slipDownloadAttempts || 0) + 1;
      try {
        await downloadPaymentSlipPng(target, record);
        handleUpdateBookingRecord(record.refId, {
          autoDownloadedAt: new Date().toISOString(),
          slipDownloadStatus: 'downloaded',
          slipDownloadAttempts: nextAttempts,
        });
        addLog(
          'success',
          `Retried & saved payment slip (${record.refId}).`,
          `পেমেন্ট স্লিপ পুনরায় ডাউনলোড ও সেভ হয়েছে (${record.refId})।`,
          target
        );
      } catch {
        const backupSaved = downloadSlipJsonBackup(record);
        handleUpdateBookingRecord(record.refId, {
          slipDownloadStatus: backupSaved ? 'failed' : 'pending_retry',
          slipDownloadAttempts: nextAttempts,
        });
        addLog(
          backupSaved ? 'warn' : 'error',
          backupSaved
            ? `PNG failed — saved local JSON backup for ${record.refId}.`
            : `Could not download slip or backup for ${record.refId}.`,
          backupSaved
            ? `PNG তৈরি করা যায়নি — ${record.refId}-এর লোকাল JSON ব্যাকআপ সেভ হয়েছে।`
            : `${record.refId}-এর স্লিপ বা ব্যাকআপ ডাউনলোড করা যায়নি।`,
          target
        );
      }
    },
    [addLog, downloadSlipJsonBackup, handleUpdateBookingRecord]
  );

  useEffect(() => {
    const timersRef = slipRetryTimersRef;
    return () => {
      Object.values(timersRef.current).forEach((t) => window.clearTimeout(t));
      timersRef.current = {};
    };
  }, []);

  const handleCapturedLivePaymentSlip = useCallback(
    (evt: LivePaymentSlipCapturedEvent) => {
      if (!evt || !evt.id || evt.id === lastCapturedSlipIdRef.current) return;
      lastCapturedSlipIdRef.current = evt.id;

      const normalizedBgdr = String(evt.bgdrNo || '').trim().toUpperCase();
      const target =
        (evt.profileId ? profilesRef.current.find((p) => p.id === evt.profileId) : undefined) ||
        (normalizedBgdr
          ? profilesRef.current.find(
              (p) =>
                String(p.extractedApplicant?.bgdrNo || '').trim().toUpperCase() === normalizedBgdr
            )
          : undefined) ||
        activeProfileRef.current;

      if (!target) return;

      const mission = IVAC_MISSIONS.find((m) => m.id === target.missionId);
      const center = mission?.centers.find((c) => c.id === target.centerId);
      const validProviders: PaymentProvider[] = ['bkash', 'nagad', 'rocket', 'upay', 'card'];
      const provider: PaymentProvider = validProviders.includes(evt.paymentProvider as PaymentProvider)
        ? (evt.paymentProvider as PaymentProvider)
        : target.paymentProvider || 'bkash';

      const nowIso = new Date().toISOString();
      const slipRecord: PaymentSlipRecord = {
        refId: evt.refId,
        date: evt.date || target.preferredDates[0] || nowIso.slice(0, 10),
        timeSlot: evt.timeSlot || 'Confirmed (See Invoice)',
        paymentProvider: provider,
        missionName: evt.missionName || mission?.nameEn || target.missionId,
        centerName: evt.centerName || center?.nameEn || target.centerId,
        visaCategory: evt.visaCategory || target.visaCategory,
        applicantName:
          evt.applicantName ||
          target.extractedApplicant?.fullName ||
          target.applicantName ||
          target.label,
        bgdrNo: evt.bgdrNo || target.extractedApplicant?.bgdrNo || undefined,
        passportNo: evt.passportNo || target.extractedApplicant?.passportNo || undefined,
        mobileNo: evt.mobileNo || target.extractedApplicant?.mobileNo || target.phone || undefined,
        email: evt.email || target.extractedApplicant?.email || target.email || undefined,
        serviceFeeBdt: target.serviceFeeBdt,
        paidAmountBdt: target.paidAmountBdt,
        billingNote: target.billingNote,
        operatorName: target.assignedOperator || undefined,
        downloadedSlipDataUrl: evt.slipDataUrl || undefined,
        downloadedSlipMime: evt.slipMime || undefined,
        downloadedSlipFileName: evt.slipFileName || undefined,
        downloadedSlipSourceUrl: evt.slipUrl || undefined,
        autoDownloadedAt: evt.autoDownloaded ? nowIso : undefined,
        slipDownloadStatus: evt.autoDownloaded ? 'downloaded' : 'pending_retry',
        slipDownloadAttempts: evt.autoDownloaded ? 1 : 0,
        confirmedAt: nowIso,
      };

      const updatedTarget: ProfileSettings = {...target, lastConfirmed: slipRecord};
      updateProfile(updatedTarget);
      setBookingHistory((prev) => {
        const filtered = prev.filter((item) => item.refId !== slipRecord.refId);
        return [slipRecord, ...filtered].slice(0, 200);
      });
      updateProfileState(target.id, (prev) => ({
        ...prev,
        stage: 'confirmed',
        status: 'completed',
        paymentStep: 'paid',
        foundDate: slipRecord.date,
        foundTimeSlot: slipRecord.timeSlot,
      }));
      setLivePaymentLinkAlert(null);

      if (audioRef.current.enabled) {
        playPaymentConfirmedSound(audioRef.current);
      }
      if (audioRef.current.browserNotifications) {
        triggerNotification(
          langRef.current === 'en'
            ? 'Payment Completed & Slip Saved!'
            : 'পেমেন্ট সম্পন্ন ও স্লিপ সেভ হয়েছে!',
          `${slipRecord.applicantName} (${slipRecord.refId}) — Download, Print & Share ready on Profile.`,
          true
        );
      }
      addLog(
        'payment',
        `Payment completed on live server (${slipRecord.refId}) — ${
          evt.autoDownloaded
            ? 'slip auto-downloaded and attached'
            : 'queued automatic slip retry & backup'
        } for "${target.label}".`,
        `লাইভ সার্ভারে পেমেন্ট সম্পন্ন (${slipRecord.refId}) — "${target.label}" প্রোফাইলে ${
          evt.autoDownloaded
            ? 'পেমেন্ট স্লিপ অটো-ডাউনলোড হয়ে যুক্ত হয়েছে।'
            : 'স্লিপ অটো-রিট্রাই ও ব্যাকআপ চালু করা হয়েছে।'
        }`,
        target
      );

      // If browser didn't already download the server file directly, auto-retry PNG download (up to 3 tries) + JSON backup
      if (!evt.autoDownloaded) {
        attemptSlipDownloadWithRetry(updatedTarget, slipRecord, 1);
      }
    },
    [addLog, attemptSlipDownloadWithRetry, triggerNotification, updateProfile, updateProfileState]
  );

  const handleShareSlip = useCallback(
    async (target: ProfileSettings) => {
      if (!target.lastConfirmed) return;
      const result = await sharePaymentSlip(target, target.lastConfirmed, langRef.current);
      if (result === 'shared') {
        addLog(
          'success',
          `Shared payment slip (${target.lastConfirmed.refId}).`,
          `পেমেন্ট স্লিপ শেয়ার করা হয়েছে (${target.lastConfirmed.refId})।`,
          target
        );
      } else if (result === 'copied') {
        addLog(
          'success',
          `Payment slip details copied to clipboard (${target.lastConfirmed.refId}).`,
          `পেমেন্ট স্লিপের তথ্য ক্লিপবোর্ডে কপি হয়েছে (${target.lastConfirmed.refId})।`,
          target
        );
      } else {
        addLog(
          'warn',
          'Could not share or copy slip — please use Download PNG instead.',
          'শেয়ার বা কপি করা যায়নি — অনুগ্রহ করে ডাউনলোড বাটন ব্যবহার করুন।',
          target
        );
      }
    },
    [addLog]
  );

  const identityWarnedProfileRef = useRef<{id: string; at: number}>({id: '', at: 0});

  // Start a specific profile independently
  const startProfile = useCallback(
    (target: ProfileSettings, options?: {bypassIdentityGuard?: boolean}) => {
      if (!appEnabledRef.current) {
        addLog(
          'warn',
          'Application is currently OFF. Turn ON the master switch to start automation.',
          'এ্যাপ্লিকেশন এখন বন্ধ আছে। অটোমেশন শুরু করতে উপরের অন/অফ সুইচটি চালু করুন।',
          target
        );
        return false;
      }
      unlockAudioContext();
      const currentStatus = profileStatesRef.current[target.id]?.status;
      if (currentStatus === 'running') {
        if (isChromeExtension()) {
          void syncExtProfilePdfs(target, profilesRef.current, true);
          sendExtMessage({
            type: 'START_ASSISTANT',
            profileId: target.id,
            profile: buildExtProfilePayload(target),
            pairingCode: target.androidPairingCode,
          });
        }
        return true;
      }

      const isDemoProfile = Boolean(target.isDemo || target.id === DEMO_PROFILE_ID);
      let effectiveTarget = target;
      if (!isDemoProfile) {
        let idCheck = evaluateStrictPreUploadIdentity(effectiveTarget);
        if (!idCheck.passed && idCheck.blockers.some((b) => b.canAutoSyncFromPdf)) {
          const slot1Applicant =
            effectiveTarget.webfiles?.[0]?.extractedApplicant ||
            effectiveTarget.extractedApplicant;
          if (slot1Applicant) {
            const nextDob =
              slot1Applicant.dateOfBirth?.trim() || effectiveTarget.dateOfBirth || '';
            const synced: ProfileSettings = {
              ...effectiveTarget,
              dateOfBirth: nextDob,
              extractedApplicant: {
                ...(effectiveTarget.extractedApplicant || slot1Applicant),
                ...slot1Applicant,
                passportNo:
                  slot1Applicant.passportNo ||
                  effectiveTarget.extractedApplicant?.passportNo ||
                  '',
                dateOfBirth:
                  slot1Applicant.dateOfBirth ||
                  effectiveTarget.extractedApplicant?.dateOfBirth ||
                  '',
              },
            };
            effectiveTarget = synced;
            updateProfile(synced);
            idCheck = evaluateStrictPreUploadIdentity(effectiveTarget);
            if (idCheck.passed) {
              addLog(
                'info',
                `Auto-synced DOB/Passport from PDF #1 for ${effectiveTarget.label} before starting.`,
                `স্টার্ট করার আগে ${effectiveTarget.label}-এর জন্মতারিখ/পাসপোর্ট PDF #1 থেকে অটো-সিঙ্ক করা হয়েছে।`,
                effectiveTarget
              );
            }
          }
        }
        if (!idCheck.passed) {
          if (!options?.bypassIdentityGuard) {
            addLog(
              'warn',
              `Identity check warning for ${effectiveTarget.label}: ${idCheck.blockers.map((b) => b.reasonEn).join(' | ')} — click Start again to override.`,
              `${effectiveTarget.label}-এর পাসপোর্ট/জন্মতারিখ সতর্কতা: ${idCheck.blockers.map((b) => b.reasonBn).join(' | ')} — তবুও চালাতে আবার স্টার্ট ক্লিক করুন।`,
              effectiveTarget
            );
            return false;
          }
          addLog(
            'warn',
            `Starting ${effectiveTarget.label} with override despite identity warning: ${idCheck.blockers.map((b) => b.reasonEn).join(' | ')}`,
            `সতর্কতা উপেক্ষা করে ${effectiveTarget.label} চালু করা হলো: ${idCheck.blockers.map((b) => b.reasonBn).join(' | ')}`,
            effectiveTarget
          );
        }
      }
      const safeRetry = Math.max(1, Math.min(60, Number(effectiveTarget.retryIntervalSec) || 2));
      const mission =
        IVAC_MISSIONS.find((m) => m.id === effectiveTarget.missionId) || IVAC_MISSIONS[0];
      dateIdxMapRef.current[effectiveTarget.id] = 0;

      const nextState: RoundRobinState = {
        ...createInitialRoundRobin(lastSeenVersionRef.current, safeRetry),
        status: 'running',
        stage: isDemoProfile ? 'login' : 'slot',
        nextInSec: safeRetry,
        currentDate: effectiveTarget.preferredDates[0] || null,
        sessionTokenPreview: isDemoProfile
          ? `demo_${Math.random().toString(36).slice(2, 10)}`
          : 'Live IVAC Tab',
        autoHealedCount: profileStatesRef.current[effectiveTarget.id]?.autoHealedCount || 0,
      };
      profileStatesRef.current = {...profileStatesRef.current, [effectiveTarget.id]: nextState};
      setProfileStates(profileStatesRef.current);

      if (!isDemoProfile && isChromeExtension()) {
        void syncExtProfilePdfs(effectiveTarget, profilesRef.current, true);
        sendExtMessage({
          type: 'START_ASSISTANT',
          profileId: effectiveTarget.id,
          profile: buildExtProfilePayload(effectiveTarget),
          pairingCode: effectiveTarget.androidPairingCode,
        });
      }

      if (isDemoProfile) {
        addLog(
          'info',
          `Started Demo Hit simulation for ${effectiveTarget.label} (${mission.nameEn}, interval ${safeRetry}s).`,
          `${effectiveTarget.label} (${mission.nameBn}, রিট্রাই ${safeRetry}সে.) এর জন্য ডেমো হিট চালু হয়েছে।`,
          effectiveTarget
        );
        runPdfUploadQueue(effectiveTarget.id, false);
      } else {
        addLog(
          'info',
          `Live Date Hit started for ${effectiveTarget.label} (${mission.nameEn}, interval ${safeRetry}s) — demo booking disabled; waiting for real live IVAC slot.`,
          `${effectiveTarget.label} (${mission.nameBn}, রিট্রাই ${safeRetry}সে.) এর জন্য লাইভ ডেট হিট চালু হয়েছে — অরজিনাল ফাইলে ডেমো বুকিং বন্ধ, আসল লাইভ স্লটের জন্য চেক চলছে।`,
          effectiveTarget
        );
      }
      return true;
    },
    [addLog, runPdfUploadQueue, updateProfile]
  );

  // Per-profile direct controls (usable directly from every parallel profile card)
  const handleStartProfileById = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      if (!appEnabledRef.current) {
        addLog(
          'warn',
          'Application is currently OFF. Turn ON the master switch to start.',
          'এ্যাপ্লিকেশন এখন বন্ধ আছে। চালু করতে উপরের অন/অফ সুইচটি অন করুন।',
          target
        );
        return;
      }
      const isDemoTarget = Boolean(target.isDemo || target.id === DEMO_PROFILE_ID);
      if (!isAdminUserRef.current && !isDemoTarget) {
        const runningOtherReal = profilesRef.current.filter(
          (p) =>
            p.id !== target.id &&
            !p.isDemo &&
            p.id !== DEMO_PROFILE_ID &&
            profileStatesRef.current[p.id]?.status === 'running'
        ).length;
        const maxAllowedTabs = effectiveQuotasRef.current.maxTabs;
        if (runningOtherReal >= maxAllowedTabs) {
          addLog(
            'warn',
            `Tab Limit (${maxAllowedTabs} active live profile/tab allowed). Stop the running profile first or request Multi-Tab permission from Admin.`,
            `ট্যাব লিমিট (সর্বোচ্চ ${maxAllowedTabs}টি লাইভ প্রোফাইল/ট্যাব): আগে চালু থাকা প্রোফাইলটি বন্ধ করুন অথবা একাধিক ট্যাবে চালাতে অ্যাডমিনের পারমিশন নিন।`,
            target
          );
          return;
        }
      }
      unlockAudioContext();
      const status = profileStatesRef.current[target.id]?.status;
      if (status === 'paused') {
        updateProfileState(target.id, (prev) => ({...prev, status: 'running'}));
        if (!isDemoTarget && isChromeExtension()) {
          void syncExtProfilePdfs(target, profilesRef.current, true);
          sendExtMessage({
            type: 'START_ASSISTANT',
            profileId: target.id,
            profile: buildExtProfilePayload(target),
            pairingCode: target.androidPairingCode,
          });
        }
        addLog('info', `Resumed ${target.label}.`, `${target.label} পুনরায় চালু হয়েছে।`, target);
      } else {
        const now = Date.now();
        const isSecondClick =
          identityWarnedProfileRef.current.id === target.id &&
          now - identityWarnedProfileRef.current.at < 20_000;
        const ok = startProfile(target, {bypassIdentityGuard: isSecondClick});
        if (!ok) {
          identityWarnedProfileRef.current = {id: target.id, at: now};
        } else {
          identityWarnedProfileRef.current = {id: '', at: 0};
        }
      }
    },
    [addLog, startProfile, updateProfileState]
  );

  const handlePauseResumeProfileById = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      const status = profileStatesRef.current[target.id]?.status;
      if (status === 'running') {
        updateProfileState(target.id, (prev) => ({...prev, status: 'paused'}));
        addLog('warn', `Paused ${target.label}.`, `${target.label} পজ করা হয়েছে।`, target);
      } else if (status === 'paused') {
        if (!appEnabledRef.current) {
          addLog(
            'warn',
            'Application is currently OFF. Turn ON the master switch to resume.',
            'এ্যাপ্লিকেশন এখন বন্ধ আছে। রিজিউম করতে উপরের অন/অফ সুইচটি অন করুন।',
            target
          );
          return;
        }
        unlockAudioContext();
        updateProfileState(target.id, (prev) => ({...prev, status: 'running'}));
        if (!target.isDemo && target.id !== DEMO_PROFILE_ID && isChromeExtension()) {
          void syncExtProfilePdfs(target, profilesRef.current, true);
          sendExtMessage({
            type: 'START_ASSISTANT',
            profileId: target.id,
            profile: buildExtProfilePayload(target),
            pairingCode: target.androidPairingCode,
          });
        }
        addLog('info', `Resumed ${target.label}.`, `${target.label} পুনরায় চালু হয়েছে।`, target);
      }
    },
    [addLog, updateProfileState]
  );

  const handleStopProfileById = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      clearPdfTimers(target.id);
      updateProfileState(target.id, (prev) => ({
        ...prev,
        status: 'stopped',
        nextInSec: Math.max(1, Math.min(60, Number(target.retryIntervalSec) || 2)),
      }));
      addLog('error', `Stopped ${target.label}.`, `${target.label} বন্ধ করা হয়েছে।`, target);
    },
    [addLog, clearPdfTimers, updateProfileState]
  );

  // Parallel Multi-Profile Batch Controls
  const handleStartSelected = useCallback((overrideIds?: string[], bypassIdentityGuard = false) => {
    if (!appEnabledRef.current) {
      addLog(
        'warn',
        'Application is currently OFF. Turn ON the master switch to launch selected profiles.',
        'এ্যাপ্লিকেশন এখন বন্ধ আছে। একসঙ্গে প্রোফাইল চালু করতে উপরের অন/অফ সুইচটি অন করুন।',
        {id: 'system', label: 'Batch Runner'}
      );
      return;
    }
    unlockAudioContext();
    const rawIds = overrideIds && overrideIds.length > 0 ? overrideIds : selectedIdsRef.current;
    const ids =
      rawIds.length > 0
        ? rawIds
        : activeProfileRef.current?.id
        ? [activeProfileRef.current.id]
        : [];
    if (ids.length === 0) return;

    clearBatchStartTimers();
    const priorityRank = (tag?: string) =>
      tag === 'urgent' ? 0 : tag === 'medical' ? 1 : tag === 'family' ? 2 : tag === 'tourist' ? 3 : 4;
    const rawToStart = profilesRef.current
      .filter((p) => ids.includes(p.id))
      .sort((a, b) => priorityRank(a.priorityTag) - priorityRank(b.priorityTag));
    const vipCount = rawToStart.filter(
      (p) => p.priorityTag === 'urgent' || p.priorityTag === 'medical'
    ).length;
    if (vipCount > 0 && rawToStart.length > 1) {
      addLog(
        'info',
        `VIP priority queue active — launching ${vipCount} urgent/medical profile(s) first.`,
        `VIP প্রায়োরিটি কিউ চালু — ${vipCount}টি জরুরি/মেডিকেল প্রোফাইল সবার আগে চালু হচ্ছে।`,
        {id: 'system', label: 'VIP Queue'}
      );
    }
    let toStart = rawToStart;
    if (!isAdminUserRef.current) {
      const maxAllowedTabs = effectiveQuotasRef.current.maxTabs;
      const realCandidates = rawToStart.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
      const demoCandidates = rawToStart.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID);
      if (realCandidates.length > maxAllowedTabs) {
        toStart = [...realCandidates.slice(0, maxAllowedTabs), ...demoCandidates];
        addLog(
          'warn',
          `Tab Limit (${maxAllowedTabs} tab): Only starting ${maxAllowedTabs} live profile at a time. Request Multi-Tab permission from Admin to run more.`,
          `ট্যাব লিমিট (সর্বোচ্চ ${maxAllowedTabs}টি ট্যাব): একসাথে সর্বোচ্চ ${maxAllowedTabs}টি লাইভ প্রোফাইল চালু করা যাবে। একাধিক ট্যাবে চালাতে অ্যাডমিনের পারমিশন লাগবে।`,
          {id: 'system', label: 'Batch Runner'}
        );
      }
    }
    let started = 0;
    toStart.forEach((p, idx) => {
      const status = profileStatesRef.current[p.id]?.status;
      if (status === 'paused') {
        updateProfileState(p.id, (prev) => ({...prev, status: 'running'}));
        if (!p.isDemo && p.id !== DEMO_PROFILE_ID && isChromeExtension()) {
          void syncExtProfilePdfs(p, profilesRef.current, true);
          sendExtMessage({
            type: 'START_ASSISTANT',
            profileId: p.id,
            profile: buildExtProfilePayload(p),
            pairingCode: p.androidPairingCode,
          });
        }
        started += 1;
        addLog('info', `Resumed ${p.label} in parallel batch.`, `${p.label} একসঙ্গে পুনরায় চালু হলো।`, p);
      } else {
        if (idx === 0) {
          if (startProfile(p, {bypassIdentityGuard})) started += 1;
        } else {
          const tId = window.setTimeout(() => {
            if (!appEnabledRef.current) return;
            const cur = profilesRef.current.find((item) => item.id === p.id);
            if (cur) {
              startProfile(cur, {bypassIdentityGuard});
            }
          }, idx * 120);
          batchStartTimersRef.current.push(tId);
          started += 1;
        }
      }
    });

    if (started > 0) {
      addLog(
        'success',
        `Parallel runner launched ${started} profile(s) simultaneously.`,
        `একসঙ্গে ${started}টি প্রোফাইল ডেট হিটের জন্য চালু হয়েছে।`,
        {id: 'system', label: 'Batch Runner'}
      );
    }
  }, [addLog, clearBatchStartTimers, startProfile, updateProfileState]);

  const handleRotateFailoverNow = useCallback(() => {
    const running = profilesRef.current.find(
      (p) =>
        !p.isDemo &&
        p.id !== DEMO_PROFILE_ID &&
        profileStatesRef.current[p.id]?.status === 'running'
    );
    if (!running) {
      addLog(
        'warn',
        'No active running profile to rotate from.',
        'রোটেট করার জন্য কোনো সক্রিয় চলমান প্রোফাইল নেই।'
      );
      return;
    }
    const nowMs = Date.now();
    const {candidate, skippedForIdentity} = selectNextFailoverCandidate({
      currentProfileId: running.id,
      profiles: profilesRef.current,
      profileStates: profileStatesRef.current,
      demoProfileId: DEMO_PROFILE_ID,
      recentFailoverCooldowns: failoverCooldownByProfileRef.current,
      nowMs,
    });
    if (!candidate) {
      addLog(
        'warn',
        skippedForIdentity.length > 0
          ? `No verified standby profile available (${skippedForIdentity.length} blocked for Passport/DOB mismatch).`
          : 'No standby active profile available for failover rotation.',
        skippedForIdentity.length > 0
          ? `কোনো ভেরিফায়েড স্ট্যান্ডবাই প্রোফাইল পাওয়া যায়নি (${skippedForIdentity.length}টি পাসপোর্ট/জন্মতারিখ ত্রুটিতে ব্লকড)।`
          : 'ফেইলওভার রোটেশনের জন্য কোনো স্ট্যান্ডবাই প্রোফাইল প্রস্তুত নেই।',
        running
      );
      return;
    }

    failoverCooldownByProfileRef.current[running.id] = nowMs + 90_000;
    const prevRunningState = profileStatesRef.current[running.id];
    const candPrev =
      profileStatesRef.current[candidate.id] ||
      buildInitialProfileStates([candidate])[candidate.id];

    const nextStates = {
      ...profileStatesRef.current,
      [running.id]: {
        ...prevRunningState,
        status: 'paused' as const,
      },
      [candidate.id]: {
        ...candPrev,
        status: 'running' as const,
        stage: 'slot' as const,
        currentDate: candidate.preferredDates[0] || candPrev.currentDate,
        currentDateAttempt: 1,
        nextInSec: 1,
      },
    };
    profileStatesRef.current = nextStates;
    setProfileStates(nextStates);
    setActiveProfileId(candidate.id);
    syncExtActiveProfile(candidate, profilesRef.current);

    const rotEvent: FailoverRotationEvent = {
      id: `rot_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      at: nowMs,
      fromId: running.id,
      fromLabel: running.label,
      toId: candidate.id,
      toLabel: candidate.label,
      reason: 'empty_cycles',
      detailEn: 'Manual failover rotation triggered',
      detailBn: 'ম্যানুয়াল ফেইলওভার রোটেশন চালু হয়েছে',
    };
    setFailoverHistory((prev) => [rotEvent, ...prev].slice(0, 8));
    addLog(
      'warn',
      `Failover Rotated: paused ${running.label} and activated ${candidate.label}.`,
      `ফেইলওভার রোটেশন: ${running.label} পজ করে ${candidate.label} চালু করা হয়েছে।`,
      candidate
    );
  }, [addLog]);

  const handleFixIdentityFromPdfAndResume = useCallback(
    (profileId: string) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;
      const slot1Applicant =
        target.webfiles?.[0]?.extractedApplicant || target.extractedApplicant;
      if (!slot1Applicant) {
        setActiveProfileId(target.id);
        setActiveTab('profiles');
        return;
      }
      const nextDob = slot1Applicant.dateOfBirth?.trim() || target.dateOfBirth || '';
      const synced: ProfileSettings = {
        ...target,
        dateOfBirth: nextDob,
        extractedApplicant: {
          ...(target.extractedApplicant || slot1Applicant),
          ...slot1Applicant,
          passportNo:
            slot1Applicant.passportNo || target.extractedApplicant?.passportNo || '',
          dateOfBirth:
            slot1Applicant.dateOfBirth || target.extractedApplicant?.dateOfBirth || '',
        },
      };
      updateProfile(synced);
      syncExtActiveProfile(synced, profilesRef.current.map((p) => (p.id === synced.id ? synced : p)));
      setLiveIdentityMismatchAlert(null);
      if (isChromeExtension()) {
        sendExtMessage({
          type: 'CLEAR_LIVE_IDENTITY_MISMATCH',
          profileId: synced.id,
          profileLabel: synced.label,
        });
      }
      updateProfileState(synced.id, (prev) => ({...prev, status: 'running'}));
      addLog(
        'success',
        `Synced Passport/DOB from PDF #1 for ${synced.label} and resumed live automation.`,
        `${synced.label}-এর পাসপোর্ট/জন্মতারিখ PDF #1 থেকে সিঙ্ক করে অটোমেশন পুনরায় চালু করা হয়েছে।`,
        synced
      );
    },
    [addLog, updateProfile, updateProfileState]
  );

  const handleApplyAntiBlockStagger = useCallback(() => {
    const real = profilesRef.current.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
    const baseSec = smartRetry.preset === 'stealth' ? 4 : smartRetry.preset === 'turbo' ? 1 : 2;
    const staggerMs = smartRetry.preset === 'stealth' ? 1200 : smartRetry.preset === 'turbo' ? 350 : 650;
    const updatedList = profilesRef.current.map((p) => {
      if (p.isDemo || p.id === DEMO_PROFILE_ID) return p;
      const idx = real.findIndex((r) => r.id === p.id);
      const offsetSec = idx >= 0 ? idx % 3 : 0;
      return {
        ...p,
        retryIntervalSec: Math.max(1, Math.min(12, baseSec + offsetSec)),
      };
    });
    setProfiles(updatedList);
    profilesRef.current = updatedList;
    setSmartRetry((prev) => ({...prev, autoCooldownOnBlock: true}));
    setAntiBlockStaggerApplied(true);
    try {
      const ch = (
        window as unknown as {
          chrome?: {storage?: {local?: {set?: (v: Record<string, unknown>) => void}}};
        }
      ).chrome;
      ch?.storage?.local?.set?.({antiBlockStaggerMs: staggerMs});
    } catch {
      // ignore outside extension
    }
    const activeUpdated =
      updatedList.find((p) => p.id === activeProfileRef.current?.id) || updatedList[0];
    if (activeUpdated) {
      syncExtActiveProfile(activeUpdated, updatedList);
    }
    addLog(
      'success',
      `Anti-429 Stagger applied across ${real.length} profile(s) (${baseSec}s–${baseSec + 2}s offset + ${staggerMs}ms tab jitter, Auto-Cooldown ON).`,
      `${real.length}টি প্রোফাইলে অ্যান্টি-৪২৯ স্ট্যাগার চালু হয়েছে (${baseSec}–${baseSec + 2}সে. অফসেট + ${staggerMs}ms ট্যাব জিটার, অটো-কুলডাউন চালু)।`
    );
  }, [addLog, smartRetry.preset]);

  // Cron-style auto-scheduler polling loop (only runs when scheduler is enabled -> 0 CPU when off)
  useEffect(() => {
    if (!appEnabled || !schedule.enabled) return;
    const intervalId = window.setInterval(() => {
      const cfg = scheduleRef.current;
      if (!appEnabledRef.current || !cfg.enabled) return;

      const now = new Date();
      const triggerKey = getTriggerKey(cfg, now);
      if (!triggerKey || cfg.lastTriggeredKey === triggerKey) return;

      const targetIds =
        cfg.target === 'all'
          ? profilesRef.current
              .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
              .map((p) => p.id)
          : selectedIdsRef.current;

      const firedLabel = now.toLocaleString();
      const nextCfg: ScheduleConfig = {
        ...cfg,
        enabled: cfg.repeat ? true : false,
        lastTriggeredAt: firedLabel,
        lastTriggeredKey: triggerKey,
      };
      scheduleRef.current = nextCfg;
      setSchedule(nextCfg);

      if (targetIds.length === 0) {
        addLog(
          'warn',
          'Scheduled run skipped — no profiles selected.',
          'শিডিউলড রান বাদ পড়েছে — কোনো প্রোফাইল নির্বাচন করা ছিল না।',
          {id: 'system', label: 'Scheduler'}
        );
        return;
      }

      addLog(
        'sync',
        `Schedule timer fired (${cfg.mode === 'daily' ? cfg.timeOfDay : cfg.cronExpression}). Launching ${targetIds.length} profile(s).`,
        `শিডিউল টাইমার চালু হয়েছে (${cfg.mode === 'daily' ? cfg.timeOfDay : cfg.cronExpression})। ${targetIds.length}টি প্রোফাইল একসঙ্গে স্টার্ট হচ্ছে।`,
        {id: 'system', label: 'Scheduler'}
      );
      triggerNotification(
        langRef.current === 'en' ? 'Scheduled Run Started' : 'শিডিউলড রান চালু হয়েছে',
        `${targetIds.length} ${
          langRef.current === 'en' ? 'profile(s) launched automatically.' : 'টি প্রোফাইল স্বয়ংক্রিয়ভাবে চালু হয়েছে।'
        }`,
        audioRef.current.browserNotifications
      );
      handleStartSelected(targetIds);
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [addLog, appEnabled, handleStartSelected, schedule.enabled]);

  const handlePauseSelected = useCallback(() => {
    clearBatchStartTimers();
    const ids = new Set(selectedIdsRef.current);
    let count = 0;
    const next = {...profileStatesRef.current};
    for (const id of ids) {
      if (next[id]?.status === 'running') {
        next[id] = {...next[id], status: 'paused'};
        count += 1;
      }
    }
    if (count > 0) {
      profileStatesRef.current = next;
      setProfileStates(next);
      addLog(
        'warn',
        `Paused ${count} selected profile(s).`,
        `নির্বাচিত ${count}টি প্রোফাইল পজ করা হয়েছে।`,
        {id: 'system', label: 'Batch Runner'}
      );
    }
  }, [addLog, clearBatchStartTimers]);

  const handleStopSelected = useCallback(() => {
    clearBatchStartTimers();
    const ids = new Set(selectedIdsRef.current);
    let count = 0;
    const next = {...profileStatesRef.current};
    for (const p of profilesRef.current) {
      if (!ids.has(p.id)) continue;
      clearPdfTimers(p.id);
      const st = next[p.id];
      if (st && (st.status === 'running' || st.status === 'paused')) {
        next[p.id] = {...st, status: 'stopped', nextInSec: p.retryIntervalSec};
        count += 1;
      }
    }
    if (count > 0) {
      profileStatesRef.current = next;
      setProfileStates(next);
      addLog(
        'error',
        `Stopped ${count} selected profile(s).`,
        `নির্বাচিত ${count}টি প্রোফাইল বন্ধ করা হয়েছে।`,
        {id: 'system', label: 'Batch Runner'}
      );
    }
  }, [addLog, clearBatchStartTimers, clearPdfTimers]);

  const handlePauseAllRunning = useCallback(() => {
    clearBatchStartTimers();
    let count = 0;
    const next = {...profileStatesRef.current};
    for (const id of Object.keys(next)) {
      if (next[id].status === 'running') {
        next[id] = {...next[id], status: 'paused'};
        count += 1;
      }
    }
    if (count > 0) {
      profileStatesRef.current = next;
      setProfileStates(next);
      addLog(
        'warn',
        `Paused ${count} running profile(s).`,
        `${count}টি চলমান প্রোফাইল পজ করা হয়েছে।`,
        {id: 'system', label: 'Batch Runner'}
      );
    }
  }, [addLog, clearBatchStartTimers]);

  const handleRetryAllStuckProfiles = useCallback(() => {
    if (!appEnabledRef.current) {
      addLog(
        'warn',
        'Application is currently OFF. Turn ON the master switch to retry stuck profiles.',
        'এ্যাপ্লিকেশন এখন বন্ধ আছে। রিট্রাই করতে উপরের অন/অফ সুইচটি অন করুন।',
        {id: 'system', label: 'Batch Runner'}
      );
      return;
    }
    const priorityRank = (tag?: string) =>
      tag === 'urgent' ? 0 : tag === 'medical' ? 1 : tag === 'family' ? 2 : tag === 'tourist' ? 3 : 4;
    const stuck = profilesRef.current
      .filter((p) => {
        if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
        const st = profileStatesRef.current[p.id]?.status;
        return st === 'paused' || st === 'stopped';
      })
      .sort((a, b) => priorityRank(a.priorityTag) - priorityRank(b.priorityTag));
    if (stuck.length === 0) return;

    unlockAudioContext();
    stuck.forEach((p, idx) => {
      window.setTimeout(() => {
        if (!appEnabledRef.current) return;
        updateProfileState(p.id, (prev) => ({...prev, status: 'running'}));
        if (isChromeExtension()) {
          void syncExtProfilePdfs(p, profilesRef.current, true);
          sendExtMessage({
            type: 'START_ASSISTANT',
            profileId: p.id,
            profile: buildExtProfilePayload(p),
            pairingCode: p.androidPairingCode,
          });
        }
      }, idx * 120);
    });
    addLog(
      'success',
      `Retrying ${stuck.length} paused/stuck profile(s) in VIP priority order.`,
      `পজ/আটকে থাকা ${stuck.length}টি প্রোফাইল প্রায়োরিটি অনুযায়ী পুনরায় চালু হচ্ছে।`,
      {id: 'system', label: 'Batch Runner'}
    );
  }, [addLog, updateProfileState]);

  const handleStopAllRunning = useCallback(() => {
    clearBatchStartTimers();
    clearPdfTimers();
    let count = 0;
    const next = {...profileStatesRef.current};
    for (const p of profilesRef.current) {
      const st = next[p.id];
      if (st && (st.status === 'running' || st.status === 'paused')) {
        next[p.id] = {...st, status: 'stopped', nextInSec: p.retryIntervalSec};
        count += 1;
      }
    }
    profileStatesRef.current = next;
    setProfileStates(next);
    addLog(
      'error',
      count > 0
        ? `Stopped ${count} active profile(s).`
        : 'All profiles are already stopped.',
      count > 0
        ? `${count}টি সক্রিয় প্রোফাইল বন্ধ করা হয়েছে।`
        : 'সব প্রোফাইল ইতিমধ্যে বন্ধ আছে।',
      {id: 'system', label: 'Batch Runner'}
    );
  }, [addLog, clearBatchStartTimers, clearPdfTimers]);

  // Apply Date Server Update: auto-detect, resolve without stopping, advance next step
  const applyServerUpdate = useCallback(
    (snapshot: DateServerSnapshot, demoOnly = false) => {
      if (!snapshot || typeof snapshot.schemaVersion !== 'number') return;
      if (snapshot.schemaVersion <= lastSeenVersionRef.current) return;

      lastSeenVersionRef.current = snapshot.schemaVersion;
      const checkedTime = new Date().toLocaleTimeString();

      // Clear any previous transient heal timers
      healTimersRef.current.forEach((id) => window.clearTimeout(id));
      healTimersRef.current = [];

      // Step 1: Update detected
      const isOpenNow =
        snapshot.serverOpen !== false &&
        Array.isArray(snapshot.availableDates) &&
        snapshot.availableDates.length > 0;
      const appendReportEntry = (
        prevList: DateServerReportEntry[] | undefined,
        entry: DateServerReportEntry
      ): DateServerReportEntry[] => {
        const list = Array.isArray(prevList) ? prevList : [];
        const latest = list[0];
        if (latest && latest.noteEn === entry.noteEn && latest.status === entry.status) {
          return [{...latest, time: entry.time}, ...list.slice(1)];
        }
        return [entry, ...list].slice(0, 20);
      };

      const shouldAlertOpen =
        !demoOnly &&
        isOpenNow &&
        (!wasServerOpenRef.current ||
          snapshot.lastChangeType === 'slot_opened' ||
          snapshot.lastChangeType === 'dates_updated');
      if (!demoOnly) {
        wasServerOpenRef.current = isOpenNow;
      }

      setServerSync((prev) => ({
        ...prev,
        state: 'update_detected',
        serverOpen: demoOnly ? prev.serverOpen : isOpenNow,
        availableDates: demoOnly
          ? prev.availableDates
          : Array.isArray(snapshot.availableDates)
          ? snapshot.availableDates
          : prev.availableDates,
        availableSlots: demoOnly
          ? prev.availableSlots
          : Array.isArray(snapshot.availableSlots)
          ? snapshot.availableSlots
          : prev.availableSlots,
        dateSlotCounts: demoOnly
          ? prev.dateSlotCounts
          : snapshot.dateSlotCounts && typeof snapshot.dateSlotCounts === 'object'
          ? snapshot.dateSlotCounts
          : prev.dateSlotCounts,
        openSlotCount: demoOnly
          ? prev.openSlotCount
          : typeof snapshot.openSlotCount === 'number'
          ? snapshot.openSlotCount
          : snapshot.availableDates?.length || prev.openSlotCount,
        missionLabel: demoOnly ? prev.missionLabel : snapshot.missionLabel || prev.missionLabel,
        serverOpenedAt: demoOnly
          ? prev.serverOpenedAt
          : isOpenNow
          ? prev.serverOpenedAt || checkedTime
          : null,
        lastChangeType: snapshot.lastChangeType,
        source: demoOnly ? prev.source : snapshot.source || prev.source,
        schemaVersion: snapshot.schemaVersion,
        endpointRevision: snapshot.endpointRevision,
        recommendedRetrySec: snapshot.recommendedRetrySec,
        lastCheckedAt: checkedTime,
        lastNoteEn: demoOnly ? `[Demo Test] ${snapshot.noteEn}` : snapshot.noteEn,
        lastNoteBn: demoOnly ? `[ডেমো টেস্ট] ${snapshot.noteBn}` : snapshot.noteBn,
        reportHistory: appendReportEntry(prev.reportHistory, {
          id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: checkedTime,
          revision: snapshot.endpointRevision,
          status: demoOnly ? 'demo_test' : snapshot.liveStatus || snapshot.lastChangeType,
          source: demoOnly ? 'demo_sim' : snapshot.source || 'relay_probe',
          noteEn: demoOnly ? `[Demo Test] ${snapshot.noteEn}` : snapshot.noteEn,
          noteBn: demoOnly ? `[ডেমো টেস্ট] ${snapshot.noteBn}` : snapshot.noteBn,
        }),
      }));

      if (shouldAlertOpen && appEnabledRef.current) {
        playSlotFoundSound(audioRef.current);
        const snapDates = Array.isArray(snapshot.availableDates) ? snapshot.availableDates : [];
        const snapSlots = Array.isArray(snapshot.availableSlots) ? snapshot.availableSlots : [];
        const missionPartEn = snapshot.missionLabel ? `${snapshot.missionLabel} · ` : '';
        const missionPartBn = snapshot.missionLabel ? `${snapshot.missionLabel} · ` : '';
        const dateListStr = snapDates.length > 0 ? snapDates.slice(0, 5).join(', ') : '';
        const slotListStr = snapSlots.length > 0 ? ` | Slots: ${snapSlots.slice(0, 4).join(', ')}` : '';
        const slotListBn = snapSlots.length > 0 ? ` | স্লট: ${snapSlots.slice(0, 4).join(', ')}` : '';
        triggerNotification(
          langRef.current === 'en'
            ? 'Live IVAC Date Server Open!'
            : 'লাইভ ডেট সার্ভার ওপেন হয়েছে!',
          langRef.current === 'en'
            ? `${missionPartEn}${snapDates.length} open date(s)${dateListStr ? ': ' + dateListStr : ''}${slotListStr}. Click Start to hit slots now.`
            : `${missionPartBn}${snapDates.length}টি তারিখ ওপেন আছে${dateListStr ? ': ' + dateListStr : ''}${slotListBn}। এখনই ডেট হিট শুরু করুন।`,
          audioRef.current.browserNotifications
        );
      }

      addLog(
        'sync',
        `Date server update detected (${snapshot.endpointRevision}, ${snapshot.lastChangeType}): ${snapshot.noteEn}`,
        `ডেট সার্ভারে আপডেট ধরা পড়েছে (${snapshot.endpointRevision}): ${snapshot.noteBn}`,
        {id: 'server', label: demoOnly ? 'Demo Server Sync' : 'Server Sync'}
      );

      // Step 2: Auto-resolve & adapt smoothly (strictly Demo Sandbox only when triggered by demo simulation!)
      const adaptTimer = window.setTimeout(() => {
        setServerSync((prev) => ({...prev, state: 'adapting'}));

        const activeIds = new Set(selectedIdsRef.current);
        const affectedProfiles = demoOnly
          ? profilesRef.current.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID)
          : profilesRef.current.filter(
              (p) =>
                !p.isDemo &&
                p.id !== DEMO_PROFILE_ID &&
                (activeIds.has(p.id) ||
                  profileStatesRef.current[p.id]?.status === 'running' ||
                  profileStatesRef.current[p.id]?.status === 'paused')
            );

        // Merge newly published server dates & adjust retry cadence
        if (snapshot.availableDates.length > 0 || snapshot.recommendedRetrySec > 0) {
          setProfiles((prev) =>
            prev.map((p) => {
              if (!affectedProfiles.some((ap) => ap.id === p.id)) return p;
              const mergedDates =
                snapshot.lastChangeType === 'dates_updated' ||
                snapshot.lastChangeType === 'slot_opened'
                  ? Array.from(new Set([...p.preferredDates, ...snapshot.availableDates])).sort()
                  : p.preferredDates;
              const nextRetry =
                snapshot.lastChangeType === 'endpoint_shifted'
                  ? snapshot.recommendedRetrySec
                  : p.retryIntervalSec;
              return {
                ...p,
                preferredDates: mergedDates,
                retryIntervalSec: nextRetry,
              };
            })
          );
        }

        // Heal profile states & advance to the next step automatically
        const nextStageMap: Record<RoundRobinState['stage'], RoundRobinState['stage']> = {
          idle: 'idle',
          login: 'mission',
          mission: 'upload',
          upload: 'otp',
          otp: 'slot',
          slot: 'slot',
          payment: 'payment',
          confirmed: 'confirmed',
        };

        setProfileStates((prev) => {
          const updated = {...prev};
          for (const p of affectedProfiles) {
            const st =
              updated[p.id] ||
              createInitialRoundRobin(snapshot.schemaVersion, snapshot.recommendedRetrySec);

            // Reset stale round-robin cursor cleanly
            dateIdxMapRef.current[p.id] = 0;

            const shouldAdvance =
              st.status === 'running' &&
              (st.stage === 'login' ||
                st.stage === 'mission' ||
                st.stage === 'upload' ||
                st.stage === 'otp');

            const nextStage = shouldAdvance ? nextStageMap[st.stage] : st.stage;
            const refreshedToken =
              snapshot.lastChangeType === 'session_refresh' ||
              snapshot.lastChangeType === 'endpoint_shifted'
                ? `healed_${snapshot.endpointRevision}_${Math.random().toString(36).slice(2, 6)}`
                : st.sessionTokenPreview;

            const latestServerDate =
              snapshot.availableDates[snapshot.availableDates.length - 1] || null;
            const nextCurrentDate =
              (snapshot.lastChangeType === 'slot_opened' ||
                snapshot.lastChangeType === 'dates_updated') &&
              latestServerDate
                ? latestServerDate
                : st.currentDate || latestServerDate || p.preferredDates[0] || null;

            updated[p.id] = {
              ...st,
              stage: nextStage,
              serverVersion: snapshot.schemaVersion,
              autoHealedCount: st.autoHealedCount + 1,
              sessionTokenPreview: refreshedToken,
              currentDate: nextCurrentDate,
              nextInSec: snapshot.recommendedRetrySec,
              lastError: null,
            };
          }
          return updated;
        });

        setServerSync((prev) => ({
          ...prev,
          totalAutoHeals: prev.totalAutoHeals + 1,
        }));

        addLog(
          'sync',
          `Auto-resolved ${affectedProfiles.length} profile(s) to ${snapshot.endpointRevision}. Resumed seamlessly to next step.`,
          `${affectedProfiles.length}টি প্রোফাইল স্বয়ংক্রিয়ভাবে সমাধান হয়ে ${snapshot.endpointRevision} এর পরবর্তী ধাপে এগিয়ে গেছে।`,
          {id: 'server', label: 'Auto-Heal'}
        );
      }, 420);

      // Step 3: Mark resolved then settle back to synced
      const resolvedTimer = window.setTimeout(() => {
        setServerSync((prev) => ({...prev, state: 'resolved'}));
      }, 1350);

      const syncedTimer = window.setTimeout(() => {
        setServerSync((prev) => ({...prev, state: 'synced'}));
      }, 3200);

      healTimersRef.current.push(adaptTimer, resolvedTimer, syncedTimer);
    },
    [addLog]
  );

  const lockEarliestDateAndDispatchBooking = useCallback(
    (
      targetProfileId: string | undefined,
      candidateDates: ReadonlyArray<string>,
      opts?: {
        preferredTimeSlots?: string[];
        tabId?: number;
        source?: 'slot_event' | 'server_status' | 'poll_tick';
        forceBypassThrottle?: boolean;
      }
    ): string | null => {
      if (!appEnabledRef.current) return null;
      if (slotLockConfigRef.current.enabled === false) return null;
      if (!Array.isArray(candidateDates) || candidateDates.length === 0) return null;

      const target =
        (targetProfileId
          ? profilesRef.current.find((p) => p.id === targetProfileId)
          : undefined) ||
        profilesRef.current.find(
          (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID && profileStatesRef.current[p.id]?.status === 'running'
        ) ||
        activeProfileRef.current;

      if (!target || target.isDemo || target.id === DEMO_PROFILE_ID) return null;

      const nowMs = Date.now();
      const todayIso = new Date(nowMs).toISOString().slice(0, 10);
      const sortedDates = sortAvailableIsoDates(candidateDates, todayIso);
      if (sortedDates.length === 0) return null;

      const rankedSlots = rankTimeSlotLabels(
        Array.isArray(opts?.preferredTimeSlots) ? opts.preferredTimeSlots : [],
        slotLockConfigRef.current.preferredTimeWindow
      );
      const chosenSlot = rankedSlots[0] || 'Earliest Open Slot';

      const currentHold = liveSlotLockHoldRef.current;
      const collisionGuardOn = slotLockConfigRef.current.collisionGuard !== false;
      const combinedClaims: Record<string, SlotLockClaim> = {...slotLockClaimsRef.current};
      if (currentHold && currentHold.slotKey && currentHold.expiresAt > nowMs) {
        combinedClaims[currentHold.slotKey] = currentHold;
      }

      let selectedDate = pickEarliestAvailableDate(sortedDates, todayIso);
      if (collisionGuardOn) {
        const nonColliding = sortedDates.find(
          (d) =>
            !findConflictingSlotClaim(combinedClaims, {
              profileId: target.id,
              date: d,
              timeSlot: chosenSlot,
              nowMs,
            })
        );
        if (!nonColliding) return null;
        selectedDate = nonColliding;
      }
      if (!selectedDate) return null;

      const dispatchMap = instantLockedDateDispatchRef.current;
      const lastDispatch = dispatchMap.get(target.id);
      const isDuplicateBurst = Boolean(
        !opts?.forceBypassThrottle &&
          lastDispatch &&
          lastDispatch.date === selectedDate &&
          nowMs - lastDispatch.at < 1200
      );
      if (isDuplicateBurst) return selectedDate;

      dispatchMap.set(target.id, {date: selectedDate, at: nowMs});
      if (dispatchMap.size > 64) {
        const cutoff = nowMs - 5 * 60_000;
        for (const [k, v] of dispatchMap.entries()) {
          if (v.at < cutoff) dispatchMap.delete(k);
        }
      }

      const holdMs =
        Math.max(60, Math.min(900, slotLockConfigRef.current.holdDurationSec || 300)) * 1000;
      const slotKey = buildSlotLockKey(selectedDate, chosenSlot);
      const keepExistingPayLock = Boolean(
        currentHold &&
          currentHold.status === 'payment_locked' &&
          currentHold.profileId === target.id &&
          currentHold.expiresAt > nowMs
      );
      if (!keepExistingPayLock) {
        const nextHold: SlotLockClaim = {
          slotKey,
          profileId: target.id,
          profileLabel: target.label || target.id,
          date: selectedDate,
          timeSlot: chosenSlot,
          status: 'locking',
          tabId: opts?.tabId ?? currentHold?.tabId,
          claimedAt:
            currentHold && currentHold.profileId === target.id && currentHold.date === selectedDate
              ? currentHold.claimedAt
              : nowMs,
          expiresAt: nowMs + holdMs,
        };
        liveSlotLockHoldRef.current = nextHold;
        setLiveSlotLockHold(nextHold);
        const updatedClaims = {...combinedClaims, [slotKey]: nextHold};
        slotLockClaimsRef.current = updatedClaims;
        setSlotLockClaims(updatedClaims);
        if (isChromeExtension()) {
          void claimExtSlotLock({
            profileId: target.id,
            profileLabel: target.label || target.id,
            date: selectedDate,
            timeSlot: chosenSlot,
            status: 'locking',
            tabId: opts?.tabId,
          }).then((res) => {
            if (!res.granted && res.conflictOwner) {
              addLog(
                'warn',
                `Collision Guard prevented "${target.label}" from overlapping ${selectedDate} (already held by "${res.conflictOwner}").`,
                `কলিশন গার্ড "${target.label}"-কে ${selectedDate} তারিখে সংঘর্ষ থেকে বিরত রেখেছে (ইতোমধ্যে "${res.conflictOwner}" ধরে রেখেছে)।`,
                target
              );
            }
          });
        }
      }

      const prevSt = profileStatesRef.current[target.id];
      if (prevSt && prevSt.stage !== 'confirmed' && prevSt.paymentStep !== 'paid') {
        const nextSt: RoundRobinState = {
          ...prevSt,
          currentDate: selectedDate,
          foundDate: selectedDate,
          foundTimeSlot: chosenSlot,
          stage: target.autoJumpToPayment ? 'payment' : 'slot',
          paymentStep: prevSt.paymentStep === 'idle' ? 'awaiting_method' : prevSt.paymentStep,
        };
        profileStatesRef.current = {...profileStatesRef.current, [target.id]: nextSt};
        setProfileStates((prev) => {
          const cur = prev[target.id];
          if (!cur || cur.stage === 'confirmed' || cur.paymentStep === 'paid') return prev;
          return {
            ...prev,
            [target.id]: {
              ...cur,
              currentDate: selectedDate,
              foundDate: selectedDate,
              foundTimeSlot: chosenSlot,
              stage: target.autoJumpToPayment ? 'payment' : 'slot',
              paymentStep: cur.paymentStep === 'idle' ? 'awaiting_method' : cur.paymentStep,
            },
          };
        });
      }

      // Immediately dispatch booking confirmation with zero secondary-loop wait
      lastInstantDateNudgeAtRef.current[`${target.id}#${opts?.tabId || 0}`] = nowMs;
      requestExtHuntDateNow(target.id, true);

      if (!lastDispatch || lastDispatch.date !== selectedDate || nowMs - lastDispatch.at >= 4000) {
        addLog(
          'slot',
          `Auto-locked earliest date ${selectedDate} (${chosenSlot}) and dispatched instant booking confirmation.`,
          `সর্বপ্রথম ফাঁকা তারিখ ${selectedDate} (${chosenSlot}) অটো-লক করে সাথে সাথে বুকিং কনফার্মেশন পাঠানো হয়েছে।`,
          target
        );
      }

      return selectedDate;
    },
    [addLog]
  );

  const applyLiveDateServerStatus = useCallback(
    (status: ExtLiveDateServerStatus) => {
      const checkedStr = new Date(status.checkedAt || Date.now()).toLocaleTimeString();
      const dates = Array.isArray(status.availableDates) ? status.availableDates : [];
      const openSlots = Array.isArray(status.availableSlots) ? status.availableSlots : [];
      const rawCounts =
        status.dateSlotCounts && typeof status.dateSlotCounts === 'object'
          ? status.dateSlotCounts
          : {};
      const dateSlotCounts: Record<string, number> = {};
      let summedCounts = 0;
      for (const d of dates) {
        const val = Number(rawCounts[d]);
        if (Number.isFinite(val) && val > 0) {
          const clean = Math.min(999, Math.round(val));
          dateSlotCounts[d] = clean;
          summedCounts += clean;
        }
      }
      const isOpen = Boolean(status.serverOpen && dates.length > 0);
      const justOpened = !wasServerOpenRef.current && isOpen;
      wasServerOpenRef.current = isOpen;

      const curProf = activeProfileRef.current;
      const mObj = IVAC_MISSIONS.find((m) => m.id === curProf?.missionId) || IVAC_MISSIONS[0];
      const cObj =
        mObj?.centers.find((c) => c.id === curProf?.centerId) || mObj?.centers[0];
      const resolvedMissionLabel =
        status.missionLabel ||
        (cObj?.nameEn ? cObj.nameEn : mObj?.nameEn || '');
      const openSlotCount =
        summedCounts > 0
          ? summedCounts
          : typeof status.openSlotCount === 'number' && status.openSlotCount > 0
          ? status.openSlotCount
          : openSlots.length > 0
          ? openSlots.length
          : dates.length;

      const revLabel =
        status.source === 'live_ivac_tab'
          ? 'live-ivac-tab'
          : status.source === 'live_probe'
          ? `live-http-${status.httpStatus || 0}`
          : `relay-http-${status.httpStatus || 0}`;

      setServerSync((prev) => {
        const list = Array.isArray(prev.reportHistory) ? prev.reportHistory : [];
        const latest = list[0];
        const nextEntry: DateServerReportEntry = {
          id: `live-${status.checkedAt || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: checkedStr,
          revision: revLabel,
          status: status.liveStatus,
          source: status.source,
          noteEn: status.noteEn,
          noteBn: status.noteBn,
        };
        const nextHistory =
          latest && latest.noteEn === nextEntry.noteEn && latest.status === nextEntry.status
            ? [{...latest, time: checkedStr}, ...list.slice(1)]
            : [nextEntry, ...list].slice(0, 20);

        return {
          ...prev,
          serverOpen: isOpen,
          availableDates: dates,
          availableSlots: openSlots,
          dateSlotCounts: isOpen ? dateSlotCounts : {},
          openSlotCount: isOpen ? openSlotCount : 0,
          missionLabel: resolvedMissionLabel,
          serverOpenedAt: isOpen ? prev.serverOpenedAt || checkedStr : null,
          source: status.source,
          portalUrl: status.portalUrl || prev.portalUrl,
          httpStatus: status.httpStatus,
          latencyMs: status.latencyMs,
          liveStatus: status.liveStatus,
          endpointRevision: revLabel,
          lastCheckedAt: checkedStr,
          lastNoteEn: status.noteEn,
          lastNoteBn: status.noteBn,
          reportHistory: nextHistory,
        };
      });

      if (justOpened && appEnabledRef.current) {
        playSlotFoundSound(audioRef.current);
        const dateText = dates
          .slice(0, 5)
          .map((d) => (dateSlotCounts[d] ? `${d} (${dateSlotCounts[d]})` : d))
          .join(', ');
        const extraDates = dates.length > 5 ? ` +${dates.length - 5}` : '';
        const slotTextEn =
          openSlots.length > 0 ? ` · Open Slots (${openSlots.length}): ${openSlots.slice(0, 4).join(', ')}` : '';
        const slotTextBn =
          openSlots.length > 0 ? ` · ফাঁকা স্লট (${openSlots.length}টি): ${openSlots.slice(0, 4).join(', ')}` : '';
        const centerPrefix = resolvedMissionLabel ? `${resolvedMissionLabel} · ` : '';

        triggerNotification(
          langRef.current === 'en' ? 'LIVE IVAC Date Server OPEN!' : 'লাইভ ডেট সার্ভার ওপেন হয়েছে!',
          langRef.current === 'en'
            ? `${centerPrefix}${dates.length} open date(s): ${dateText}${extraDates}${slotTextEn}`
            : `${centerPrefix}${dates.length}টি তারিখ ওপেন: ${dateText}${extraDates}${slotTextBn}`,
          audioRef.current.browserNotifications
        );
        addLog(
          'slot',
          `LIVE IVAC Date Server OPEN! ${centerPrefix}${dates.length} open date(s): ${dateText}${extraDates}${slotTextEn}`,
          `লাইভ IVAC ডেট সার্ভার ওপেন হয়েছে! ${centerPrefix}${dates.length}টি তারিখ শনাক্ত হয়েছে: ${dateText}${extraDates}${slotTextBn}`,
          {id: 'server', label: 'Live Date Server'}
        );
        recordSlotDropHistory(
          mObj?.nameEn || 'IVAC',
          cObj?.nameEn || 'Center',
          dates,
          status.source === 'live_ivac_tab' ? 'live_tab' : 'server_probe'
        );
      }

      // Adaptive Auto-Cooldown on HTTP 429 / 503 / Cloudflare blocks
      const isServerBlocked =
        status.liveStatus === 'cloudflare_or_busy' ||
        status.httpStatus === 429 ||
        status.httpStatus === 503;

      if (isServerBlocked && smartRetryRef.current.autoCooldownOnBlock) {
        const now = Date.now();
        if (!smartRetryRef.current.cooldownUntil || smartRetryRef.current.cooldownUntil <= now) {
          const spec = RETRY_PRESETS[smartRetryRef.current.preset] || RETRY_PRESETS.balanced;
          const nextBlocks = smartRetryRef.current.consecutiveBlocks + 1;
          const cooldownSec = computeCooldownJitterSec({
            baseCooldownSec: spec.baseCooldownSec,
            consecutiveBlocks: nextBlocks,
            preset: smartRetryRef.current.preset,
          });
          const reasonEn =
            status.httpStatus === 429
              ? `HTTP 429 rate-limit detected — jittered cooldown ${cooldownSec}s.`
              : `Cloudflare/busy response (HTTP ${status.httpStatus || 'busy'}) — jittered cooldown ${cooldownSec}s.`;
          const reasonBn =
            status.httpStatus === 429
              ? `HTTP 429 রেট-লিমিট ধরা পড়েছে — ${cooldownSec} সেকেন্ড জিটার অটো-কুলডাউন চলছে।`
              : `ক্লাউডফ্লেয়ার/সার্ভার ব্যস্ত (HTTP ${status.httpStatus || 'busy'}) — ${cooldownSec} সেকেন্ড জিটার অটো-কুলডাউন।`;
          setSmartRetry((prev) => ({
            ...prev,
            cooldownUntil: now + cooldownSec * 1000,
            cooldownReasonEn: reasonEn,
            cooldownReasonBn: reasonBn,
            consecutiveBlocks: nextBlocks,
            lastCooldownSec: cooldownSec,
          }));
          setOtpTimerNow(now);
          addLog('warn', reasonEn, reasonBn, {id: 'server', label: 'Auto-Cooldown'});
        }
      } else if (!isServerBlocked && smartRetryRef.current.consecutiveBlocks > 0) {
        setSmartRetry((prev) => ({...prev, consecutiveBlocks: 0}));
      }
      if (isOpen && dates.length > 0 && appEnabledRef.current) {
        const runningTarget =
          profilesRef.current.find(
            (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID && profileStatesRef.current[p.id]?.status === 'running'
          ) || activeProfileRef.current;
        if (runningTarget && !runningTarget.isDemo && runningTarget.id !== DEMO_PROFILE_ID) {
          lockEarliestDateAndDispatchBooking(runningTarget.id, dates, {
            preferredTimeSlots: openSlots,
            source: 'server_status',
          });
        }
      }
    },
    [addLog, lockEarliestDateAndDispatchBooking, recordSlotDropHistory]
  );

  const probeRelayDateServer = useCallback(async () => {
    try {
      const res = await fetch('/api/dates/status', {cache: 'no-store'});
      if (!res.ok) {
        wasServerOpenRef.current = false;
        const checkedStr = new Date().toLocaleTimeString();
        setServerSync((prev) => ({
          ...prev,
          serverOpen: false,
          availableDates: [],
          liveStatus: 'offline',
          lastCheckedAt: checkedStr,
          lastNoteEn: `Date server relay probe returned HTTP ${res.status}.`,
          lastNoteBn: `ডেট সার্ভার চেক HTTP ${res.status} স্ট্যাটাস দিয়েছে।`,
        }));
        return;
      }
      const data = (await res.json()) as {ok?: boolean} & DateServerSnapshot;
      if (!data?.ok) return;

      const dates = Array.isArray(data.availableDates) ? data.availableDates : [];
      const isOpen = Boolean(data.serverOpen && dates.length > 0);
      applyLiveDateServerStatus({
        source: data.source === 'live_ivac_tab' || data.source === 'live_probe' ? data.source : 'relay_probe',
        reachable: data.liveStatus !== 'offline',
        serverOpen: isOpen,
        liveStatus: data.liveStatus || (isOpen ? 'dates_open' : 'open_ivac_tab'),
        availableDates: dates,
        availableSlots: Array.isArray(data.availableSlots) ? data.availableSlots : [],
        dateSlotCounts:
          data.dateSlotCounts && typeof data.dateSlotCounts === 'object'
            ? data.dateSlotCounts
            : {},
        openSlotCount: typeof data.openSlotCount === 'number' ? data.openSlotCount : dates.length,
        missionLabel: data.missionLabel,
        portalUrl: data.portalUrl || 'https://appointment.ivacbd.com/signin',
        httpStatus: data.httpStatus,
        latencyMs: data.latencyMs,
        checkedAt: data.updatedAt || Date.now(),
        noteEn: data.noteEn,
        noteBn: data.noteBn,
      });
    } catch {
      wasServerOpenRef.current = false;
      const checkedStr = new Date().toLocaleTimeString();
      setServerSync((prev) => ({
        ...prev,
        serverOpen: false,
        availableDates: [],
        liveStatus: 'offline',
        lastCheckedAt: checkedStr,
        lastNoteEn: 'Could not reach live IVAC date server checker. Check internet connection.',
        lastNoteBn: 'লাইভ IVAC ডেট সার্ভার চেক করা যায়নি। ইন্টারনেট সংযোগ যাচাই করুন।',
      }));
    }
  }, [applyLiveDateServerStatus]);

  const handleCheckRealDateServer = useCallback(() => {
    if (isChromeExtension()) {
      requestExtLiveDateServerCheck();
      void readExtLiveDateServerStatus().then((cached) => {
        if (cached) applyLiveDateServerStatus(cached);
      });
      addLog(
        'sync',
        'Checking real live IVAC server (appointment.ivacbd.com) from Chrome Extension...',
        'ক্রোম এক্সটেনশন থেকে রিয়াল লাইভ IVAC সার্ভার (appointment.ivacbd.com) চেক করা হচ্ছে...',
        {id: 'server', label: 'Live Date Server'}
      );
    } else {
      void probeRelayDateServer();
      addLog(
        'sync',
        'Probing real live IVAC server (appointment.ivacbd.com)...',
        'রিয়াল লাইভ IVAC সার্ভার (appointment.ivacbd.com) চেক করা হচ্ছে...',
        {id: 'server', label: 'Live Date Server'}
      );
    }
  }, [addLog, applyLiveDateServerStatus, probeRelayDateServer]);

  // Real Live IVAC Date Server Monitoring (NEVER shows fake dates!)
  // - Inside Chrome Extension: checks live appointment.ivacbd.com / payment.ivacbd.com tab DOM or probes directly from Chrome
  // - On Web App: probes real live IVAC server via /api/dates/status
  useEffect(() => {
    if (mobileSenderMode || !appEnabled) return;
    let cancelled = false;
    let timerId: number | null = null;
    let inFlight = false;

    if (isChromeExtension()) {
      void readExtLiveDateServerStatus().then((cached) => {
        if (!cancelled && cached) {
          applyLiveDateServerStatus(cached);
        }
      });
      requestExtLiveDateServerCheck();
      const scheduleExtCheck = () => {
        if (cancelled) return;
        const inCooldown = Boolean(
          smartRetryRef.current.cooldownUntil && smartRetryRef.current.cooldownUntil > Date.now()
        );
        const delayMs = inCooldown ? 15_000 : 10_000;
        if (timerId !== null) window.clearTimeout(timerId);
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          if (typeof document === 'undefined' || !document.hidden) {
            requestExtLiveDateServerCheck();
          }
          scheduleExtCheck();
        }, delayMs);
      };
      const handleExtVis = () => {
        if (cancelled || typeof document === 'undefined' || document.hidden) return;
        requestExtLiveDateServerCheck();
      };
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleExtVis);
      }
      scheduleExtCheck();
      return () => {
        cancelled = true;
        if (timerId !== null) window.clearTimeout(timerId);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleExtVis);
        }
      };
    }

    const getRelayProbeDelayMs = (): number => {
      if (typeof document !== 'undefined' && document.hidden) return 25_000;
      const inCooldown = Boolean(
        smartRetryRef.current.cooldownUntil && smartRetryRef.current.cooldownUntil > Date.now()
      );
      if (inCooldown) return 15_000;
      return 8_000;
    };

    const scheduleProbe = () => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        void runProbe();
      }, getRelayProbeDelayMs());
    };

    const runProbe = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        await probeRelayDateServer();
      } finally {
        inFlight = false;
        scheduleProbe();
      }
    };

    const handleVisibilityChange = () => {
      if (cancelled || typeof document === 'undefined' || document.hidden || inFlight) return;
      if (timerId !== null) window.clearTimeout(timerId);
      void runProbe();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    void runProbe();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [appEnabled, applyLiveDateServerStatus, mobileSenderMode, probeRelayDateServer]);

  const handleSimulateServerUpdate = useCallback(async () => {
    try {
      const res = await fetch('/api/dates/simulate-update', {method: 'POST'});
      if (!res.ok) {
        addLog(
          'error',
          'Could not trigger server update check.',
          'সার্ভার আপডেট টেস্ট করা যায়নি।',
          {id: 'server', label: 'Server Sync'}
        );
        return;
      }
      const data = (await res.json()) as {ok?: boolean} & DateServerSnapshot;
      if (data?.ok) {
        serverInitializedRef.current = true;
        applyServerUpdate(data, true);
      }
    } catch {
      addLog(
        'error',
        'Date server unreachable. Will auto-retry.',
        'ডেট সার্ভারে সংযোগ পাওয়া যায়নি। স্বয়ংক্রিয়ভাবে আবার চেষ্টা করা হবে।',
        {id: 'server', label: 'Server Sync'}
      );
    }
  }, [addLog, applyServerUpdate]);

  const anyProfileRunning = useMemo(
    () => Object.values(profileStates).some((st) => st.status === 'running'),
    [profileStates]
  );

  const isLiveDatePageTab = useCallback((tab: LiveTabStageInfo | null | undefined): boolean => {
    if (!tab) return false;
    if (tab.stage === 'slot_check') return true;
    const rawUrl = tab.url;
    if (!rawUrl) return false;
    return /time-slot|appointment[-_]?date|select[-_]?date|booking[-_]?date|schedule|\bslots?\b/i.test(rawUrl);
  }, []);

  const triggerInstantDateHunt = useCallback(
    (profileId?: string, tabId?: number, minGapMs = 450): boolean => {
      if (!appEnabledRef.current) return false;
      const key = `${profileId || 'any'}#${tabId || 0}`;
      const nowMs = Date.now();
      const nudgeMap = lastInstantDateNudgeAtRef.current;
      const prevAt = nudgeMap[key] || 0;
      if (nowMs - prevAt < minGapMs) return false;
      nudgeMap[key] = nowMs;
      // Lazily prune stale entries so long peak-hour sessions keep bounded memory
      const keys = Object.keys(nudgeMap);
      if (keys.length > 48) {
        const cutoff = nowMs - 10 * 60_000;
        for (const k of keys) {
          if ((nudgeMap[k] || 0) < cutoff) delete nudgeMap[k];
        }
      }
      requestExtHuntDateNow(profileId, true);
      return true;
    },
    []
  );

  // Adaptive parallel automation coordinator for all running profiles simultaneously.
  // Scales polling cadence with adaptive backoff jitter, memoizes hot per-tick structures
  // for minimal CPU/GC overhead during peak drops, and still bursts instantly on live date pages.
  useEffect(() => {
    if (!appEnabled || !anyProfileRunning) return;

    let cancelled = false;
    let timerId: number | null = null;
    let lastTickMs = Date.now();
    let tickActive = false;

    // Effect-scoped memory caches (rebuilt only when source references/buckets change)
    let cachedDayBucket = -1;
    let cachedTodayIso = '';
    let cachedTimeSec = -1;
    let cachedBatchTime = '';
    let cachedAvailRef: string[] | undefined;
    let cachedAvailLen = -1;
    let cachedAvailSig = '';
    let cachedAvailSet: Set<string> | null = null;
    let cachedLiveStagesRef: LiveTabStageInfo[] | null = null;
    let cachedDatePageTabs: LiveTabStageInfo[] = [];
    let cachedDateTabByProfile = new Map<string, LiveTabStageInfo>();
    let cachedDateTabByTabId = new Map<number, LiveTabStageInfo>();
    const cachedDatePools = new Map<
      string,
      {datesRef: string[]; smartRot: boolean; todayIso: string; availSig: string; pool: string[]}
    >();
    const missionById = new Map(IVAC_MISSIONS.map((m) => [m.id, m]));
    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;

    const getCachedTodayIso = (nowMs: number): string => {
      const bucket = Math.floor(nowMs / 60_000);
      if (bucket !== cachedDayBucket || !cachedTodayIso) {
        cachedDayBucket = bucket;
        cachedTodayIso = new Date(nowMs).toISOString().slice(0, 10);
      }
      return cachedTodayIso;
    };

    const getCachedBatchTime = (nowMs: number): string => {
      const sec = Math.floor(nowMs / 1000);
      if (sec !== cachedTimeSec || !cachedBatchTime) {
        cachedTimeSec = sec;
        cachedBatchTime = new Date(nowMs).toLocaleTimeString();
      }
      return cachedBatchTime;
    };

    const getCachedAvailableSet = (rawDates: string[] | undefined): {set: Set<string> | null; sig: string} => {
      const len = rawDates ? rawDates.length : 0;
      const edgeSig = len > 0 ? `${len}:${rawDates![0]}:${rawDates![len - 1]}` : '0';
      if (rawDates === cachedAvailRef && len === cachedAvailLen && edgeSig === cachedAvailSig) {
        return {set: cachedAvailSet, sig: cachedAvailSig};
      }
      cachedAvailRef = rawDates;
      cachedAvailLen = len;
      cachedAvailSig = edgeSig;
      cachedAvailSet = len > 0 ? new Set(rawDates) : null;
      return {set: cachedAvailSet, sig: cachedAvailSig};
    };

    const refreshDateTabCache = (stages: LiveTabStageInfo[]): void => {
      if (stages === cachedLiveStagesRef) return;
      cachedLiveStagesRef = stages;
      const nextDateTabs: LiveTabStageInfo[] = [];
      const nextByProfile = new Map<string, LiveTabStageInfo>();
      const nextByTabId = new Map<number, LiveTabStageInfo>();
      for (let i = 0; i < stages.length; i += 1) {
        const tab = stages[i];
        if (!isLiveDatePageTab(tab)) continue;
        nextDateTabs.push(tab);
        nextByTabId.set(tab.tabId, tab);
        if (tab.profileId && !nextByProfile.has(tab.profileId)) {
          nextByProfile.set(tab.profileId, tab);
        }
      }
      cachedDatePageTabs = nextDateTabs;
      cachedDateTabByProfile = nextByProfile;
      cachedDateTabByTabId = nextByTabId;
    };

    const getAdaptiveDelayMs = (
      runningCount: number,
      isHidden: boolean,
      hasActiveDatePageTab: boolean
    ): number =>
      computeAdaptivePollDelayMs({
        runningCount,
        isHidden,
        hasActiveDatePageTab,
        preset: smartRetryRef.current.preset,
        consecutiveBlocks: smartRetryRef.current.consecutiveBlocks,
      });

    const findMatchingDatePageTab = (profileId: string): LiveTabStageInfo | undefined => {
      if (cachedDatePageTabs.length === 0) return undefined;
      const byProfile = cachedDateTabByProfile.get(profileId);
      if (byProfile) return byProfile;
      const boundTabId = boundTabsRef.current[profileId]?.tabId;
      return typeof boundTabId === 'number' ? cachedDateTabByTabId.get(boundTabId) : undefined;
    };

    const getCachedPreferredPool = (
      profile: ProfileSettings,
      todayIso: string,
      availSet: Set<string> | null,
      availSig: string
    ): string[] => {
      const smartRot = profile.smartDateRotation !== false;
      const rawDates = profile.preferredDates;
      if (!smartRot || rawDates.length === 0) return rawDates;
      const hit = cachedDatePools.get(profile.id);
      if (
        hit &&
        hit.datesRef === rawDates &&
        hit.smartRot === smartRot &&
        hit.todayIso === todayIso &&
        hit.availSig === availSig
      ) {
        return hit.pool;
      }
      const futureOrToday = rawDates.filter((d) => !isoDateRe.test(d) || d >= todayIso);
      const activePool = futureOrToday.length > 0 ? futureOrToday : rawDates;
      let pool = activePool;
      if (availSet) {
        const boosted: string[] = [];
        const rest: string[] = [];
        for (let i = 0; i < activePool.length; i += 1) {
          const d = activePool[i];
          if (availSet.has(d)) boosted.push(d);
          else rest.push(d);
        }
        pool = boosted.length > 0 ? [...boosted, ...rest] : activePool;
      }
      if (cachedDatePools.size > 80) {
        cachedDatePools.clear();
      }
      cachedDatePools.set(profile.id, {datesRef: rawDates, smartRot, todayIso, availSig, pool});
      return pool;
    };

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(runTick, delayMs);
    };

    const runTick = () => {
      if (cancelled || tickActive) return;
      tickActive = true;
      try {
        const nowMs = Date.now();
        const isHidden = typeof document !== 'undefined' && document.hidden;
        const currentProfiles = profilesRef.current;
        const currentStates = profileStatesRef.current;
        refreshDateTabCache(liveTabStagesRef.current);
        const datePageTabs = cachedDatePageTabs;
        const hasActiveDatePageTab = datePageTabs.length > 0;

        let runningCount = 0;
        let hasRunningDemo = false;
        for (let i = 0; i < currentProfiles.length; i += 1) {
          const p = currentProfiles[i];
          const prev = currentStates[p.id];
          if (prev && prev.status === 'running') {
            runningCount += 1;
            if (p.isDemo || p.id === DEMO_PROFILE_ID) {
              hasRunningDemo = true;
            }
          }
        }

        if (runningCount === 0) {
          lastTickMs = nowMs;
          return;
        }

        const cooldownUntil = smartRetryRef.current.cooldownUntil || 0;
        const inActiveCooldown = cooldownUntil > nowMs;

        // Skip the full profile loop during server-block cooldown when no demo sandbox or live date page is active
        if (inActiveCooldown && !hasRunningDemo && !hasActiveDatePageTab) {
          lastTickMs = nowMs;
          const remainingMs = cooldownUntil - nowMs;
          scheduleNext(Math.max(1000, Math.min(5000, remainingMs)));
          return;
        }

        const rawElapsedSec = Math.floor((nowMs - lastTickMs) / 1000);
        const stepSec = Math.max(1, Math.min(15, rawElapsedSec || 1));
        if (rawElapsedSec >= 1) {
          lastTickMs = nowMs;
        }

        // Reuse cached per-minute day string and reference-keyed open-date Set
        const todayIso = getCachedTodayIso(nowMs);
        const {set: liveAvailableSet, sig: liveAvailableSig} = getCachedAvailableSet(
          serverSyncRef.current.availableDates
        );

        // Lazy-allocate transient tick buffers only when at least one profile emits an event
        type TickPendingLog = {
          level: LogEntry['level'];
          en: string;
          bn: string;
          profile: ProfileSettings;
        };
        type TickSlotNote = {label: string; date: string; time: string};
        const tickBuffers: {logs: TickPendingLog[] | null; notes: TickSlotNote[] | null} = {
          logs: null,
          notes: null,
        };
        const pushLog = (entry: TickPendingLog) => {
          if (!tickBuffers.logs) tickBuffers.logs = [];
          tickBuffers.logs.push(entry);
        };
        let shouldPlayOtp = false;
        let shouldPlaySlot = false;
        const pushSlotNotification = (note: TickSlotNote) => {
          if (!tickBuffers.notes) tickBuffers.notes = [];
          tickBuffers.notes.push(note);
        };

        // Lazy-clone state map only when at least one profile mutates on this tick
        let nextStates: Record<string, RoundRobinState> | null = null;
        const ensureNextStates = (): Record<string, RoundRobinState> => {
          if (!nextStates) nextStates = {...currentStates};
          return nextStates;
        };
        let changed = false;

        for (let pi = 0; pi < currentProfiles.length; pi += 1) {
          const p = currentProfiles[pi];
          const prev = currentStates[p.id];
          if (!prev || prev.status !== 'running') continue;

          const isDemoProfile = Boolean(p.isDemo || p.id === DEMO_PROFILE_ID);
          const matchingDateTab = !isDemoProfile
            ? findMatchingDatePageTab(p.id)
            : undefined;
          const isOnDatePage = Boolean(matchingDateTab);

          // Immediately nudge live IVAC tabs already sitting on an appointment date page
          // so date selection and 'Continue Booking' fire right away without waiting for countdown ticks.
          if (matchingDateTab && !matchingDateTab.captchaActive) {
            triggerInstantDateHunt(p.id, matchingDateTab.tabId, 300);
          }

          // Pause real live date-hit cycles automatically while server-block cooldown is active,
          // except for tabs already sitting on the appointment date page with a live slot ready.
          if (!isDemoProfile && inActiveCooldown && !isOnDatePage) continue;

          // On fast sub-second date-page burst ticks, only advance wall-clock countdowns once >= 1s has elapsed
          if (rawElapsedSec < 1 && !isOnDatePage) continue;

          changed = true;
          const safeRetry = Math.max(1, Math.min(60, Number(p.retryIntervalSec) || 2));
          const maxJitteredCeil = Math.min(60, Math.max(safeRetry * 1.4, safeRetry + 2));
          const clampedNext = Math.min(prev.nextInSec, maxJitteredCeil);

          // Respect each profile's own retryIntervalSec with dynamic jitter backoff on every tick

          if (isDemoProfile) {
            if (prev.stage === 'login' || prev.stage === 'mission' || prev.stage === 'upload' || prev.stage === 'otp') {
              if (clampedNext > stepSec) {
                ensureNextStates()[p.id] = {...prev, nextInSec: clampedNext - stepSec};
                continue;
              }
            }

            if (prev.stage === 'login') {
              pushLog({
                level: 'info',
                en: '[Demo] Session verified. Selecting mission & center...',
                bn: '[ডেমো] সেশন যাচাই হয়েছে। মিশন ও সেন্টার নির্বাচন করা হচ্ছে...',
                profile: p,
              });
              ensureNextStates()[p.id] = {...prev, stage: 'mission', nextInSec: safeRetry};
              continue;
            }

            if (prev.stage === 'mission') {
              const mission = missionById.get(p.missionId);
              pushLog({
                level: 'success',
                en: `[Demo] Auto-selected ${mission?.nameEn || 'Dhaka'} mission & center.`,
                bn: `[ডেমো] ${mission?.nameBn || 'ঢাকা'} মিশন ও সেন্টার স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে।`,
                profile: p,
              });
              ensureNextStates()[p.id] = {...prev, stage: 'upload', nextInSec: safeRetry};
              continue;
            }

            if (prev.stage === 'upload') {
              ensureNextStates()[p.id] = {...prev, stage: 'otp', nextInSec: safeRetry};
              continue;
            }

            if (prev.stage === 'otp') {
              const otp = String(Math.floor(100000 + Math.random() * 899999));
              shouldPlayOtp = true;
              pushLog({
                level: 'otp',
                en: `[Demo] OTP sent & auto-filled (${otp}). Starting demo slot round-robin...`,
                bn: `[ডেমো] OTP পাঠানো হয়েছে ও অটো-ফিলাপ (${otp})। ডেমো স্লট রাউন্ড-রবিন শুরু হচ্ছে...`,
                profile: p,
              });
              ensureNextStates()[p.id] = {
                ...prev,
                stage: 'slot',
                loginOtp: otp,
                currentDate: p.preferredDates[0] || '2026-12-14',
                currentDateAttempt: 1,
                attempts: prev.attempts + 1,
                nextInSec: safeRetry,
              };
              continue;
            }
          }

          if (prev.stage === 'slot' || !isDemoProfile) {
            if (p.preferredDates.length === 0) {
              ensureNextStates()[p.id] = {...prev, status: 'paused'};
              continue;
            }

            // Smart Preferred-Date Auto-Rotation with per-profile memoized pool caching
            const dates = getCachedPreferredPool(p, todayIso, liveAvailableSet, liveAvailableSig);

            // Instantly lock the earliest live open date and dispatch booking confirmation
            // without waiting for secondary countdown/polling ticks.
            let lockedDate: string | null = null;
            if (!isDemoProfile && liveAvailableSet && liveAvailableSet.size > 0) {
              lockedDate = lockEarliestDateAndDispatchBooking(p.id, serverSyncRef.current.availableDates, {
                preferredTimeSlots: serverSyncRef.current.availableSlots,
                tabId: matchingDateTab?.tabId,
                source: 'poll_tick',
              });
            }
            const latestPrev = lockedDate ? profileStatesRef.current[p.id] || prev : prev;

            if (clampedNext > stepSec || rawElapsedSec < 1) {
              if (rawElapsedSec >= 1) {
                ensureNextStates()[p.id] = {
                  ...latestPrev,
                  stage: lockedDate ? latestPrev.stage : 'slot',
                  nextInSec: clampedNext - stepSec,
                };
              }
              continue;
            }

            const nextAttempt = prev.attempts + 1;
            const rawIdx = dateIdxMapRef.current[p.id] || 0;
            const idx = rawIdx % dates.length;
            const date = dates[idx];
            const dateAttempt = Math.min(p.maxAttemptsPerDate, prev.currentDateAttempt + 1);
            const completedCycle = idx === dates.length - 1;
            const nextCycle = completedCycle ? prev.cycle + 1 : prev.cycle;
            dateIdxMapRef.current[p.id] = (idx + 1) % dates.length;

            // Demo slot hit & demo booking are strictly restricted to the Demo Sandbox Profile ONLY!
            if (isDemoProfile && nextAttempt >= 6 && prev.attempts < 6) {
              const chosenTime = TIME_SLOTS[idx % TIME_SLOTS.length];
              shouldPlaySlot = true;
              pushSlotNotification({label: p.label, date, time: chosenTime});
              pushLog({
                level: 'slot',
                en: `[Demo] Slot found on ${date} (${chosenTime})! Paused Demo Sandbox at payment.`,
                bn: `[ডেমো] ${date} (${chosenTime}) তারিখে ডেমো স্লট পাওয়া গেছে! ডেমো প্রোফাইল পেমেন্ট ধাপে প্রস্তুত।`,
                profile: p,
              });
              ensureNextStates()[p.id] = {
                ...prev,
                attempts: nextAttempt,
                currentDate: date,
                currentDateAttempt: dateAttempt,
                status: 'paused',
                stage: p.autoJumpToPayment ? 'payment' : 'slot',
                foundDate: date,
                foundTimeSlot: chosenTime,
                paymentStep: 'awaiting_method',
                nextInSec: safeRetry,
              };
              continue;
            }

            // Auto-Failover to Next Verified Active Profile on Cloudflare Block / Tab Error / Empty Cycles
            if (!isDemoProfile && p.autoFailoverOnBlock !== false) {
              const failoverEval = evaluateFailoverTrigger({
                profile: p,
                liveTabStages: liveTabStagesRef.current,
                boundTabId: boundTabsRef.current[p.id]?.tabId ?? null,
                smartRetry: smartRetryRef.current,
                serverHttpStatus: serverSyncRef.current.httpStatus ?? null,
                serverLiveStatus: serverSyncRef.current.liveStatus ?? null,
                completedCycle,
                nextCycle,
                nowMs,
              });
              if (failoverEval.shouldFailover && failoverEval.reason) {
                const workingStates = ensureNextStates();
                const {candidate: nextCandidate, skippedForIdentity} = selectNextFailoverCandidate({
                  currentProfileId: p.id,
                  profiles: currentProfiles,
                  profileStates: workingStates,
                  demoProfileId: DEMO_PROFILE_ID,
                  recentFailoverCooldowns: failoverCooldownByProfileRef.current,
                  nowMs,
                });
                if (nextCandidate) {
                  failoverCooldownByProfileRef.current[p.id] = nowMs + 90_000;
                  workingStates[p.id] = {
                    ...prev,
                    status: 'paused',
                    attempts: nextAttempt,
                    cycle: nextCycle,
                    currentDate: date,
                    nextInSec: safeRetry,
                  };
                  const candPrev =
                    workingStates[nextCandidate.id] ||
                    buildInitialProfileStates([nextCandidate])[nextCandidate.id];
                  workingStates[nextCandidate.id] = {
                    ...candPrev,
                    status: 'running',
                    stage: 'slot',
                    currentDate: nextCandidate.preferredDates[0] || date,
                    currentDateAttempt: 1,
                    nextInSec: 1,
                  };
                  const rotEvent: FailoverRotationEvent = {
                    id: `rot_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
                    at: nowMs,
                    fromId: p.id,
                    fromLabel: p.label,
                    toId: nextCandidate.id,
                    toLabel: nextCandidate.label,
                    reason: failoverEval.reason,
                    detailEn: failoverEval.detailEn,
                    detailBn: failoverEval.detailBn,
                  };
                  setFailoverHistory((old) => [rotEvent, ...old].slice(0, 8));
                  pushLog({
                    level: 'warn',
                    en: `Auto-Failover: ${p.label} — ${failoverEval.detailEn}. Rotated to verified profile ${nextCandidate.label}${skippedForIdentity.length > 0 ? ` (${skippedForIdentity.length} skipped for Passport/DOB)` : ''}.`,
                    bn: `অটো-ফেইলওভার: ${p.label} — ${failoverEval.detailBn}। ভেরিফায়েড প্রোফাইল ${nextCandidate.label}-এ অটো-রোটেট করা হয়েছে${skippedForIdentity.length > 0 ? ` (${skippedForIdentity.length}টি পাসপোর্ট/জন্মতারিখ ত্রুটিতে বাদ)` : ''}।`,
                    profile: nextCandidate,
                  });
                  setActiveProfileId(nextCandidate.id);
                  syncExtActiveProfile(nextCandidate, currentProfiles);
                  continue;
                }
              }
            }

            const nextJitterSec = computeJitteredBackoffSec({
              baseIntervalSec: safeRetry,
              preset: smartRetryRef.current.preset,
              consecutiveBlocks: smartRetryRef.current.consecutiveBlocks,
              cycle: nextCycle,
            });
            pushLog({
              level: 'info',
              en: isDemoProfile
                ? `[Demo] Checking ${date} (attempt ${nextAttempt}, next ~${nextJitterSec}s w/ jitter) — no slot open yet.`
                : `Live monitoring ${date} on IVAC tab (attempt ${nextAttempt}, next ~${nextJitterSec}s w/ jitter) — waiting for real open slot.`,
              bn: isDemoProfile
                ? `[ডেমো] ${date} তারিখ চেক করা হচ্ছে (চেষ্টা ${nextAttempt}, পরের হিট ~${nextJitterSec}সে. জিটারসহ) — এখনো খালি নেই।`
                : `লাইভ সার্ভারে ${date} তারিখ চেক চলছে (চেষ্টা ${nextAttempt}, পরের হিট ~${nextJitterSec}সে. জিটারসহ) — আসল স্লট ওপেন হলেই বুকিং ধাপে যাবে।`,
              profile: p,
            });
            ensureNextStates()[p.id] = {
              ...latestPrev,
              stage: lockedDate ? latestPrev.stage : 'slot',
              attempts: nextAttempt,
              cycle: nextCycle,
              currentDate: lockedDate || date,
              currentDateAttempt: completedCycle ? 1 : dateAttempt,
              nextInSec: nextJitterSec,
            };
          }
        }

        const logsList = tickBuffers.logs;
        const notesList = tickBuffers.notes;
        const logsCount = logsList ? logsList.length : 0;
        const notesCount = notesList ? notesList.length : 0;
        if (changed && nextStates) {
          profileStatesRef.current = nextStates;
          const hasActionableEvent =
            logsCount > 0 || shouldPlaySlot || shouldPlayOtp || notesCount > 0;
          if (!isHidden || hasActionableEvent) {
            setProfileStates(nextStates);
          }
        }
        if (shouldPlaySlot) {
          playSlotFoundSound(audioRef.current);
        } else if (shouldPlayOtp) {
          playOtpSound(audioRef.current);
        }
        if (notesList) {
          for (let ni = 0; ni < notesList.length; ni += 1) {
            const note = notesList[ni];
            triggerNotification(
              langRef.current === 'en' ? 'Appointment Slot Found!' : 'স্লট পাওয়া গেছে!',
              `${note.label}: ${note.date} (${note.time})`,
              audioRef.current.browserNotifications
            );
          }
        }
        if (logsList && logsList.length > 0) {
          const batchTime = getCachedBatchTime(nowMs);
          const newEntries: LogEntry[] = [];
          for (let i = logsList.length - 1; i >= 0; i -= 1) {
            const log = logsList[i];
            newEntries.push({
              id: `log-${nowMs}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: batchTime,
              profileId: log.profile.id || 'system',
              profileLabel: log.profile.label || 'System',
              level: log.level,
              messageEn: log.en,
              messageBn: log.bn,
            });
          }
          setLogs((prev) => [...newEntries, ...prev].slice(0, 250));
        }

        if (hasActiveDatePageTab) {
          // Fallback broadcast nudge if a date-page tab isn't yet mapped to a specific running profile ID
          for (const dt of datePageTabs) {
            if (!dt.captchaActive && !dt.profileId) {
              triggerInstantDateHunt(activeProfileRef.current?.id, dt.tabId, 550);
            }
          }
        }

        scheduleNext(getAdaptiveDelayMs(runningCount, isHidden, hasActiveDatePageTab));
      } finally {
        tickActive = false;
      }
    };

    const handleVisibilityChange = () => {
      if (cancelled || typeof document === 'undefined' || document.hidden) return;
      // Flush any countdown updates accumulated in profileStatesRef while the tab was hidden
      setProfileStates({...profileStatesRef.current});
      const activeDateTabs = liveTabStagesRef.current.filter((t) => isLiveDatePageTab(t));
      for (const dt of activeDateTabs) {
        if (!dt.captchaActive) {
          triggerInstantDateHunt(dt.profileId || activeProfileRef.current?.id, dt.tabId, 250);
        }
      }
      const minWakeGap = activeDateTabs.length > 0 ? 250 : 750;
      if (Date.now() - lastTickMs >= minWakeGap) {
        if (timerId !== null) window.clearTimeout(timerId);
        runTick();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    const initDatePageActive = liveTabStagesRef.current.some((t) => isLiveDatePageTab(t));
    scheduleNext(
      getAdaptiveDelayMs(
        Object.values(profileStatesRef.current).filter((s) => s.status === 'running').length,
        typeof document !== 'undefined' && document.hidden,
        initDatePageActive
      )
    );

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [anyProfileRunning, appEnabled, isLiveDatePageTab, lockEarliestDateAndDispatchBooking, triggerInstantDateHunt]);

  // Encrypted Vault handlers
  const handleCreateVault = async (pass: string): Promise<boolean> => {
    try {
      await saveEncryptedVault(pass, []);
      setVaultPassphrase(pass);
      setVaultInitialized(true);
      setVaultUnlocked(true);
      setVaultCredentials([]);
      setVaultError(null);
      addLog(
        'success',
        'Encrypted payment vault initialized (AES-GCM).',
        'এনক্রিপ্টেড পেমেন্ট ভল্ট তৈরি হয়েছে (AES-GCM)।'
      );
      return true;
    } catch {
      setVaultError(lang === 'en' ? 'Failed to create vault.' : 'ভল্ট তৈরি করা যায়নি।');
      return false;
    }
  };

  const handleUnlockVault = async (pass: string): Promise<boolean> => {
    try {
      const creds = await unlockEncryptedVault(pass);
      setVaultPassphrase(pass);
      setVaultCredentials(creds);
      setVaultUnlocked(true);
      setVaultError(null);
      addLog('success', 'Payment vault unlocked locally.', 'পেমেন্ট ভল্ট আনলক করা হয়েছে।');
      return true;
    } catch {
      setVaultError(lang === 'en' ? 'Incorrect master passphrase.' : 'ভুল মাস্টার পাসওয়ার্ড।');
      return false;
    }
  };

  const handleLockVault = () => {
    setVaultUnlocked(false);
    setVaultPassphrase(null);
    setVaultCredentials([]);
  };

  const handleResetVault = () => {
    clearEncryptedVault();
    setVaultInitialized(false);
    setVaultUnlocked(false);
    setVaultPassphrase(null);
    setVaultCredentials([]);
    setVaultError(null);
    setProfiles((prev) =>
      prev.map((p) => (p.vaultCredentialId ? {...p, vaultCredentialId: null} : p))
    );
    addLog(
      'warn',
      'Encrypted payment vault was reset. You can now create a new master passphrase.',
      'এনক্রিপ্টেড পেমেন্ট ভল্ট রিসেট করা হয়েছে। এখন নতুন মাস্টার পাসওয়ার্ড সেট করতে পারবেন।',
      {id: 'system', label: 'Vault'}
    );
  };

  const handleSaveCredential = async (cred: Omit<VaultCredential, 'id' | 'updatedAt'>) => {
    if (!vaultPassphrase) return;
    const item: VaultCredential = {
      ...cred,
      id: `cred-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...vaultCredentials];
    await saveEncryptedVault(vaultPassphrase, next);
    setVaultCredentials(next);
    if (!activeProfile.vaultCredentialId) {
      updateProfile({...activeProfile, paymentProvider: item.provider, vaultCredentialId: item.id});
    }
    addLog(
      'payment',
      `Saved encrypted ${item.provider.toUpperCase()} credential: ${item.label}.`,
      `${item.provider.toUpperCase()} পিন এনক্রিপ্টেড ভল্টে সেভ হয়েছে: ${item.label}।`
    );
  };

  const handleDeleteCredential = async (id: string) => {
    if (!vaultPassphrase) return;
    const next = vaultCredentials.filter((c) => c.id !== id);
    await saveEncryptedVault(vaultPassphrase, next);
    setVaultCredentials(next);
    if (activeProfile.vaultCredentialId === id) {
      updateProfile({...activeProfile, vaultCredentialId: null});
    }
  };

  const handleIncomingAndroidOtp = useCallback(
    (evt: AndroidOtpEvent, fromExtStorage = false, pairingCode?: string) => {
      const liveOtpProfileIds = liveTabStagesRef.current
        .filter((t) => t.stage === 'otp' && Boolean(t.profileId))
        .map((t) => t.profileId);
      const livePaymentProfileIds = liveTabStagesRef.current
        .filter((t) => t.stage === 'payment' && Boolean(t.profileId))
        .map((t) => t.profileId);
      const routing = evaluateSimOtpRouting(evt, profilesRef.current, {
        signInProfileId: lastSignInProfileIdRef.current,
        pairingCode,
        activeProfile: activeProfileRef.current,
        simFilter: simFilterRef.current,
        strictSimOnly: strictSimOnlyRef.current,
        liveOtpProfileIds,
        livePaymentProfileIds,
        otpRequestedAtByProfile: otpRequestedAtRef.current,
      });

      if (routing.status === 'blocked_mismatch' || routing.status === 'blocked_sim_filter') {
        addLog('warn', routing.reasonEn, routing.reasonBn, routing.targetProfile || undefined);
        return;
      }

      setOtpEvents((prev) => [evt, ...prev.filter((x) => x.id !== evt.id)].slice(0, 30));
      const targetProfile = routing.targetProfile;

      // Record real OTP delivery latency & operator success metric
      const receivedMs = Date.now();
      const parsedReceivedMs = Date.parse(evt.receivedAt || '');
      const requestedMs = targetProfile ? otpRequestedAtRef.current[targetProfile.id] : undefined;
      const measuredLatencyMs = requestedMs
        ? Math.max(100, receivedMs - requestedMs)
        : Number.isFinite(parsedReceivedMs) && parsedReceivedMs > 0
        ? Math.max(100, Math.min(240_000, receivedMs - parsedReceivedMs))
        : 0;
      const detectedOp = detectMobileOperator(
        evt.simPhone || targetProfile?.phone || '',
        evt.sender || ''
      );
      setOtpMetrics((prev) =>
        appendOtpDeliveryMetric(prev, {
          id: `sms-${evt.id}`,
          ts: receivedMs,
          operator: detectedOp,
          kind: evt.kind === 'payment' ? 'payment' : 'login',
          latencyMs: measuredLatencyMs,
          status: 'delivered',
          source: 'android_sms',
          sender: evt.sender,
          simPhone: evt.simPhone || targetProfile?.phone,
          pairingCode: pairingCode || targetProfile?.androidPairingCode,
          profileLabel: targetProfile?.label,
        })
      );

      // Instant slow OTP warning chime + browser notification (30s cooldown)
      if (measuredLatencyMs > 10_000 && receivedMs - otpSlowAlertLastAtRef.current > 30_000) {
        otpSlowAlertLastAtRef.current = receivedMs;
        playOtpSlowWarningSound(audioRef.current);
        if (audioRef.current.browserNotifications) {
          triggerNotification(
            langRef.current === 'en' ? 'Slow OTP Delivery Alert' : 'OTP আসতে দেরি হচ্ছে',
            `${targetProfile?.label || 'Profile'} · ${(measuredLatencyMs / 1000).toFixed(1)}s`,
            true
          );
        }
        addLog(
          'warn',
          `Slow OTP delivery detected (${(measuredLatencyMs / 1000).toFixed(1)}s) on ${targetProfile?.label || 'profile'}. Check operator signal.`,
          `${targetProfile?.label || 'প্রোফাইল'}-এ OTP আসতে দেরি হয়েছে (${(measuredLatencyMs / 1000).toFixed(1)} সে.) — অপারেটর সিগন্যাল চেক করুন।`,
          targetProfile ?? undefined
        );
      }

      if (targetProfile) {
        setOtpRequestedAtByProfile((prev) => {
          if (!(targetProfile.id in prev)) return prev;
          const next = {...prev};
          delete next[targetProfile.id];
          return next;
        });
      }

      const isAutoOtpEnabled = targetProfile ? targetProfile.autoFillOtp !== false : true;
      if (!isAutoOtpEnabled) {
        addLog(
          'info',
          `SMS OTP ${evt.otpCode} received (${evt.sender}) — Manual OTP mode active for ${targetProfile?.label || 'profile'}. Type OTP manually or switch to Auto.`,
          `SMS OTP ${evt.otpCode} এসেছে (${evt.sender}) — ${targetProfile?.label || 'প্রোফাইল'}-এ ম্যানুয়াল OTP চালু আছে। হাতে OTP লিখুন অথবা অটো মোডে নিন।`,
          targetProfile ?? undefined
        );
        return;
      }

      triggerOtpAlert(evt.otpCode, evt.kind, targetProfile ?? undefined);
      if (isChromeExtension() && evt.otpCode && !fromExtStorage) {
        pushOtpToLiveTab(evt.otpCode, {
          autoSubmit: true,
          forceManual: false,
          source: 'auto',
          profileId: targetProfile?.id || '',
        });
      }
    },
    [addLog, triggerOtpAlert]
  );

  // Smooth 1-second local countdown tick whenever live IVAC SMS OTP timer, delayed OTP watchdog, OR Auto-Cooldown is active
  const pendingOtpRequestCount = Object.keys(otpRequestedAtByProfile).length;
  useEffect(() => {
    const hasCooldown = Boolean(smartRetry.cooldownUntil);
    if (!liveOtpTimer?.active && !hasCooldown && pendingOtpRequestCount === 0) return;
    setOtpTimerNow(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      const isHidden = typeof document !== 'undefined' && document.hidden;
      // Avoid redundant 1Hz UI clock updates while the tab is hidden
      if (!isHidden) {
        setOtpTimerNow(now);
      }
      if (
        liveOtpTimer?.active &&
        liveOtpTimer.updatedAt &&
        now - liveOtpTimer.updatedAt > 20000
      ) {
        setLiveOtpTimer(null);
      }
      // Pre-check before dispatching state update so steady ticks allocate zero objects
      const pendingMap = otpRequestedAtRef.current;
      let hasExpiredOtpWatch = false;
      for (const ts of Object.values(pendingMap)) {
        if (now - ts >= 240_000) {
          hasExpiredOtpWatch = true;
          break;
        }
      }
      // Expire stale pending OTP watches after 4 minutes and record real timeout metric
      if (hasExpiredOtpWatch) {
        setOtpRequestedAtByProfile((prev) => {
          let changed = false;
          const next: Record<string, number> = {};
          const timedOutIds: Array<{pid: string; startedAt: number}> = [];
          for (const [pid, ts] of Object.entries(prev)) {
            if (now - ts < 240_000) {
              next[pid] = ts;
            } else {
              changed = true;
              timedOutIds.push({pid, startedAt: ts});
            }
          }
          if (timedOutIds.length > 0) {
            setOtpMetrics((prevMetrics) => {
              let updated = prevMetrics;
              for (const item of timedOutIds) {
                const prof = profilesRef.current.find((p) => p.id === item.pid);
                updated = appendOtpDeliveryMetric(updated, {
                  id: `timeout-${item.pid}-${item.startedAt}`,
                  ts: now,
                  operator: detectMobileOperator(prof?.phone || ''),
                  kind: 'login',
                  latencyMs: now - item.startedAt,
                  status: 'timeout',
                  source: 'android_sms',
                  simPhone: prof?.phone,
                  pairingCode: prof?.androidPairingCode,
                  profileLabel: prof?.label,
                });
              }
              return updated;
            });
            if (now - otpSlowAlertLastAtRef.current > 30_000) {
              otpSlowAlertLastAtRef.current = now;
              playOtpSlowWarningSound(audioRef.current);
              if (audioRef.current.browserNotifications) {
                triggerNotification(
                  langRef.current === 'en' ? 'OTP Timeout Alert' : 'OTP টাইমআউট সতর্কতা',
                  langRef.current === 'en'
                    ? `${timedOutIds.length} profile(s) timed out waiting for OTP.`
                    : `${timedOutIds.length}টি প্রোফাইলে OTP টাইমআউট হয়েছে।`,
                  true
                );
              }
            }
          }
          return changed ? next : prev;
        });
      }
      if (smartRetryRef.current.cooldownUntil && now >= smartRetryRef.current.cooldownUntil) {
        setSmartRetry((prev) => ({
          ...prev,
          cooldownUntil: null,
          cooldownReasonEn: null,
          cooldownReasonBn: null,
        }));
        addLog(
          'success',
          'Server block cooldown finished — live date runners resumed automatically.',
          'সার্ভার ব্লক কুলডাউন শেষ হয়েছে — লাইভ ডেট রানার স্বয়ংক্রিয়ভাবে পুনরায় চালু হয়েছে।',
          {id: 'server', label: 'Auto-Cooldown'}
        );
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    addLog,
    liveOtpTimer?.active,
    liveOtpTimer?.updatedAt,
    pendingOtpRequestCount,
    smartRetry.cooldownUntil,
  ]);

  const otpQueue = useMemo(
    () =>
      buildConcurrentOtpQueue(
        otpRequestedAtByProfile,
        profiles,
        profileStates,
        otpTimerNow,
        45
      ),
    [otpRequestedAtByProfile, otpTimerNow, profileStates, profiles]
  );

  const delayedOtpAlert = useMemo(() => {
    const first = otpQueue.find((q) => q.resendRecommended);
    if (!first) return null;
    return {
      profileId: first.profileId,
      profileLabel: first.profileLabel,
      elapsedSec: first.elapsedSec,
      phone: first.simPhone || undefined,
    };
  }, [otpQueue]);

  // Inside Chrome Extension: receive real-time OTPs, OTP expiry timer, per-tab stage tracker, Captcha & Session Logout alerts from background.js/content.js
  useEffect(() => {
    if (!isChromeExtension()) return;
    void readExtLatestOtp().then((cachedOtp) => {
      if (cachedOtp?.otpCode && cachedOtp.source !== 'manual') {
        const dedupId = cachedOtp.id || `ext-${cachedOtp.otpCode}-${cachedOtp.receivedAt || 0}`;
        if (!seenOtpIdsRef.current.has(dedupId)) {
          seenOtpIdsRef.current.add(dedupId);
          handleIncomingAndroidOtp(
            {
              id: dedupId,
              sender: cachedOtp.sender || 'Android',
              rawSms: `OTP ${cachedOtp.otpCode} (Synced via OTP Receive Link)`,
              otpCode: cachedOtp.otpCode,
              kind: cachedOtp.kind === 'payment' ? 'payment' : 'login',
              receivedAt: new Date(cachedOtp.receivedAt || Date.now()).toLocaleTimeString(),
            },
            true,
            cachedOtp.pairingCode
          );
        }
      }
    });
    void readExtLiveOtpTimerState().then((cached) => {
      if (cached) {
        setLiveOtpTimer(cached);
        setOtpTimerNow(Date.now());
      }
    });
    void readExtLiveTabStages().then((tabs) => {
      setLiveTabStages(tabs);
      if (appEnabledRef.current) {
        for (const tab of tabs) {
          if (!isLiveDatePageTab(tab) || tab.captchaActive) continue;
          const targetId = tab.profileId || activeProfileRef.current?.id || '';
          const isRunningOrActive =
            (targetId && profileStatesRef.current[targetId]?.status === 'running') ||
            (targetId && targetId === activeProfileRef.current?.id && !activeProfileRef.current?.isDemo);
          if (isRunningOrActive) {
            triggerInstantDateHunt(targetId, tab.tabId, 450);
          }
        }
      }
    });
    void readExtTabWatchdogData().then((wd) => {
      if (wd.config) setTabWatchdogConfig(sanitizeWatchdogConfig(wd.config));
      if (wd.state) setTabWatchdogState(wd.state);
      if (wd.events.length > 0) setTabWatchdogEvents(wd.events);
    });
    void readExtLiveCaptchaAlert().then((alert) => {
      if (alert?.active) {
        lastCaptchaAlertIdRef.current = alert.id;
        setLiveCaptchaAlert(alert);
      }
    });
    void readExtLiveSessionLogoutAlert().then((alert) => {
      if (alert?.active) {
        lastLogoutAlertIdRef.current = alert.id;
        setLiveSessionLogoutAlert(alert);
      }
    });
    void readExtLivePaymentLinkAlert().then((alert) => {
      if (alert?.active) {
        lastPayLinkAlertIdRef.current = alert.id;
        setLivePaymentLinkAlert(alert);
      }
    });
    void readExtLivePaymentSlipEvent().then((evt) => {
      if (evt?.id) {
        handleCapturedLivePaymentSlip(evt);
      }
    });
    void readExtSlotLockState().then((sl) => {
      if (sl.config) {
        setSlotLockConfig(sanitizeSlotLockConfig(sl.config));
      } else {
        setExtSlotLockConfig(slotLockConfigRef.current);
      }
      if (sl.hold) setLiveSlotLockHold(sl.hold);
      if (sl.claims && typeof sl.claims === 'object') {
        slotLockClaimsRef.current = sl.claims;
        setSlotLockClaims(sl.claims);
      }
      if (sl.recovery) setPaymentRecoverySnapshot(sl.recovery);
    });
    return subscribeExtStorageEvents({
      onOtpReceived: (otpRec) => {
        if (!otpRec.otpCode) return;
        // Ignore our own manual push echo so it doesn't duplicate logs
        if (otpRec.source === 'manual') return;
        const dedupId = otpRec.id || `ext-${otpRec.otpCode}-${otpRec.receivedAt || 0}`;
        if (seenOtpIdsRef.current.has(dedupId)) return;
        seenOtpIdsRef.current.add(dedupId);
        handleIncomingAndroidOtp(
          {
            id: dedupId,
            sender: otpRec.sender || 'Android',
            rawSms: `OTP ${otpRec.otpCode} (Auto-synced to live IVAC tab)`,
            otpCode: otpRec.otpCode,
            kind: otpRec.kind === 'payment' ? 'payment' : 'login',
            receivedAt: new Date(otpRec.receivedAt || Date.now()).toLocaleTimeString(),
          },
          true,
          otpRec.pairingCode
        );
      },
      onLiveStep: (stepRec) => {
        if (stepRec.step === 'otp_submit') {
          setLiveOtpTimer(null);
        }
        if (
          stepRec.step === 'error_recovery' ||
          stepRec.step === 'server_update_heal' ||
          stepRec.step === 'server_toast_heal'
        ) {
          const checkedStr = new Date(stepRec.ts || Date.now()).toLocaleTimeString();
          setServerSync((prev) => ({
            ...prev,
            state:
              stepRec.step === 'server_update_heal'
                ? 'update_detected'
                : stepRec.step === 'server_toast_heal'
                ? 'resolved'
                : 'adapting',
            totalAutoHeals: (prev.totalAutoHeals || 0) + 1,
            lastCheckedAt: checkedStr,
            lastNoteEn: stepRec.detailEn || prev.lastNoteEn,
            lastNoteBn: stepRec.detailBn || prev.lastNoteBn,
          }));
        }
        if (!stepRec.detailEn && !stepRec.detailBn) return;
        addLog(
          stepRec.level || 'info',
          stepRec.detailEn,
          stepRec.detailBn,
          {id: 'live-ivac', label: 'Live IVAC'}
        );
      },
      onLiveSlotFound: (slotEvt) => {
        if (!slotEvt.date) return;
        const target =
          (slotEvt.profileId
            ? profilesRef.current.find((p) => p.id === slotEvt.profileId)
            : undefined) ||
          profilesRef.current.find(
            (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID && profileStatesRef.current[p.id]?.status === 'running'
          ) ||
          activeProfileRef.current;
        if (target) {
          const lockedDate =
            lockEarliestDateAndDispatchBooking(target.id, [slotEvt.date], {
              preferredTimeSlots: serverSyncRef.current.availableSlots,
              source: 'slot_event',
              forceBypassThrottle: true,
            }) || slotEvt.date;
          triggerSlotFound(lockedDate, target);
        }
      },
      onLiveDateServerStatus: (status) => {
        applyLiveDateServerStatus(status);
      },
      onLiveOtpTimer: (timer) => {
        setLiveOtpTimer(timer);
        setOtpTimerNow(Date.now());
      },
      onLiveTabStages: (tabs) => {
        setLiveTabStages(tabs);
        // Per-tab isolated CAPTCHA pause & independent auto-resume
        for (const tab of tabs) {
          const tPid = tab.profileId || '';
          if (!tPid || tPid === DEMO_PROFILE_ID) continue;
          const tProfile = profilesRef.current.find((p) => p.id === tPid);
          if (tProfile?.isDemo) continue;
          if (tab.captchaActive) {
            if (appEnabledRef.current && profileStatesRef.current[tPid]?.status === 'running') {
              captchaAutoPausedProfileIdsRef.current.add(tPid);
              updateProfileState(tPid, (prev) => ({...prev, status: 'paused'}));
            }
          } else if (captchaAutoPausedProfileIdsRef.current.has(tPid)) {
            const stillHasCaptcha = tabs.some(
              (other) => other.profileId === tPid && other.captchaActive
            );
            if (!stillHasCaptcha) {
              captchaAutoPausedProfileIdsRef.current.delete(tPid);
              if (profileStatesRef.current[tPid]?.status === 'paused' && appEnabledRef.current) {
                updateProfileState(tPid, (prev) => ({...prev, status: 'running'}));
                addLog(
                  'success',
                  `CAPTCHA cleared on "${tProfile?.label || tab.profileLabel || 'IVAC Tab'}" — resumed this profile automatically.`,
                  `"${tProfile?.label || tab.profileLabel || 'IVAC ট্যাব'}"-এ ক্যাপচা সমাধান হয়েছে — এই প্রোফাইলটি আবার চালু হয়েছে।`,
                  {id: tPid, label: tProfile?.label || tab.profileLabel || 'Live IVAC'}
                );
              }
            }
          }
        }
        if (appEnabledRef.current) {
          for (const tab of tabs) {
            if (!isLiveDatePageTab(tab) || tab.captchaActive) continue;
            const targetId = tab.profileId || activeProfileRef.current?.id || '';
            const targetProfile = profilesRef.current.find((p) => p.id === targetId);
            if (targetProfile?.isDemo || targetProfile?.id === DEMO_PROFILE_ID) continue;
            const isRunningOrActive =
              (targetId && profileStatesRef.current[targetId]?.status === 'running') ||
              (targetId && targetId === activeProfileRef.current?.id);
            if (isRunningOrActive) {
              triggerInstantDateHunt(targetId, tab.tabId, 180);
            }
          }
        }
      },
      onTabWatchdogState: (state) => {
        setTabWatchdogState(state);
      },
      onTabWatchdogEvents: (events) => {
        setTabWatchdogEvents(events);
      },
      onLiveCaptchaAlert: (alert) => {
        if (!alert.active) {
          const clearedId = alert.profileId || '';
          const pausedSet = captchaAutoPausedProfileIdsRef.current;
          const idsToResume: string[] = [];
          if (clearedId) {
            if (pausedSet.has(clearedId)) {
              pausedSet.delete(clearedId);
              idsToResume.push(clearedId);
            }
          } else if (pausedSet.size > 0) {
            idsToResume.push(...Array.from(pausedSet));
            pausedSet.clear();
          }
          setLiveCaptchaAlert((prev) => {
            if (!clearedId || !prev || !prev.profileId || prev.profileId === clearedId) {
              return null;
            }
            return prev;
          });
          for (const resumeId of idsToResume) {
            if (profileStatesRef.current[resumeId]?.status === 'paused' && appEnabledRef.current) {
              const target = profilesRef.current.find((p) => p.id === resumeId);
              updateProfileState(resumeId, (prev) => ({...prev, status: 'running'}));
              addLog(
                'success',
                `CAPTCHA cleared on "${target?.label || alert.profileLabel || 'IVAC Tab'}" — resumed this profile automatically.`,
                `"${target?.label || alert.profileLabel || 'IVAC ট্যাব'}"-এ ক্যাপচা সমাধান হয়েছে — এই প্রোফাইলটি আবার চালু হয়েছে।`,
                {id: resumeId, label: target?.label || alert.profileLabel || 'Live IVAC'}
              );
            }
          }
          return;
        }
        setLiveCaptchaAlert(alert);
        if (alert.id && alert.id !== lastCaptchaAlertIdRef.current) {
          lastCaptchaAlertIdRef.current = alert.id;
          // Isolate pause ONLY to the profile hit by CAPTCHA; keep other running profiles active
          const targetId = alert.profileId || '';
          const otherRunningCount = profilesRef.current.filter(
            (p) =>
              p.id !== targetId &&
              !p.isDemo &&
              p.id !== DEMO_PROFILE_ID &&
              profileStatesRef.current[p.id]?.status === 'running'
          ).length;
          if (targetId && profileStatesRef.current[targetId]?.status === 'running') {
            captchaAutoPausedProfileIdsRef.current.add(targetId);
            updateProfileState(targetId, (prev) => ({...prev, status: 'paused'}));
          }
          if (audioRef.current.enabled) {
            playCaptchaAlertSound(audioRef.current);
          }
          const othersNoteEn =
            otherRunningCount > 0
              ? ` ${otherRunningCount} other profile(s) keep running.`
              : '';
          const othersNoteBn =
            otherRunningCount > 0
              ? ` অন্য ${otherRunningCount}টি প্রোফাইল স্বাভাবিকভাবে চলছে।`
              : '';
          addLog(
            'warn',
            `CAPTCHA detected on "${alert.profileLabel || 'IVAC Tab'}" — only this profile paused until solved.${othersNoteEn}`,
            `"${alert.profileLabel || 'IVAC ট্যাব'}"-এ ক্যাপচা এসেছে — শুধুমাত্র এই প্রোফাইলটি অটো-পজ করা হয়েছে।${othersNoteBn}`,
            {id: targetId || 'live-ivac', label: alert.profileLabel || 'Live IVAC'}
          );
          if (audioRef.current.browserNotifications) {
            triggerNotification(
              'CAPTCHA / Turnstile Alert',
              `${alert.profileLabel || 'IVAC Tab'} paused for manual captcha solve.${othersNoteEn}`,
              true
            );
          }
        }
      },
      onLiveSessionLogoutAlert: (alert) => {
        if (!alert.active) {
          setLiveSessionLogoutAlert(null);
          return;
        }
        setLiveSessionLogoutAlert(alert);
        if (alert.id && alert.id !== lastLogoutAlertIdRef.current) {
          lastLogoutAlertIdRef.current = alert.id;
          if (audioRef.current.enabled) {
            playPaymentFailSound(audioRef.current);
          }
          addLog(
            'warn',
            `Session logged out on "${alert.profileLabel || 'IVAC Tab'}" — re-sign-in before drop!`,
            `"${alert.profileLabel || 'IVAC ট্যাব'}"-এর সেশন লগআউট হয়ে গেছে — স্লট ছাড়ার আগেই আবার সাইন-ইন করুন!`,
            {id: alert.profileId || 'live-ivac', label: alert.profileLabel || 'Live IVAC'}
          );
          if (audioRef.current.browserNotifications) {
            triggerNotification(
              langRef.current === 'en' ? 'IVAC Session Logged Out!' : 'IVAC সেশন লগআউট হয়েছে!',
              `${alert.profileLabel || 'IVAC Tab'} returned to /signin. Re-sign-in now.`,
              true
            );
          }
        }
      },
      onLivePaymentLinkAlert: (alert) => {
        if (!alert.active || !alert.url) {
          setLivePaymentLinkAlert(null);
          return;
        }
        setLivePaymentLinkAlert(alert);
        if (alert.profileId && alert.url) {
          persistProfilePaymentUrl(alert.profileId, alert.url);
        }
        setLiveSlotLockHold((prev) => {
          if (prev && prev.paymentUrl === alert.url && prev.expiresAt > Date.now()) {
            return prev;
          }
          const now = Date.now();
          const holdMs =
            Math.max(60, Math.min(900, slotLockConfigRef.current.holdDurationSec || 300)) * 1000;
          return {
            slotKey: `PAY|${alert.profileId || alert.tabId || 'LIVE'}`,
            profileId: alert.profileId || '',
            profileLabel: alert.applicantName || alert.profileLabel || 'Active Profile',
            date: new Date(now).toISOString().slice(0, 10),
            timeSlot: alert.provider || 'Payment Checkout',
            status: 'payment_locked',
            tabId: alert.tabId || undefined,
            paymentUrl: alert.url,
            claimedAt: now,
            expiresAt: now + holdMs,
          };
        });
        if (alert.id && alert.id !== lastPayLinkAlertIdRef.current) {
          lastPayLinkAlertIdRef.current = alert.id;
          if (audioRef.current.enabled) {
            playPaymentPageReachedAlarm(audioRef.current);
          }
          addLog(
            'payment',
            `Payment Link Found (${alert.provider}) for "${alert.applicantName || alert.profileLabel}" — open now!`,
            `"${alert.applicantName || alert.profileLabel}"-এর পেমেন্ট লিংক পাওয়া গেছে (${alert.provider}) — এখনই পেমেন্ট করুন!`,
            {id: alert.profileId || 'live-ivac', label: alert.profileLabel || 'Live IVAC'}
          );
          if (audioRef.current.browserNotifications) {
            triggerNotification(
              langRef.current === 'en'
                ? `Payment Link Ready (${alert.provider})!`
                : `পেমেন্ট লিংক পাওয়া গেছে (${alert.provider})!`,
              `${alert.applicantName || alert.profileLabel} — Click to complete payment now.`,
              true
            );
          }
        }
      },
      onStopPaymentAlarm: () => {
        stopPaymentEmergencySiren();
      },
      onLivePaymentFailAlert: (alert) => {
        if (!alert.active) {
          setLivePaymentFailAlert(null);
          return;
        }
        setLivePaymentFailAlert(alert);
        if (alert.profileId && alert.url) {
          persistProfilePaymentUrl(alert.profileId, alert.url);
        }
        if (alert.id && alert.id !== lastPayFailAlertIdRef.current) {
          lastPayFailAlertIdRef.current = alert.id;
          if (audioRef.current.enabled) {
            playPaymentFailSound(audioRef.current);
          }
          addLog(
            'error',
            `Payment ${alert.reason || 'failed'} (${alert.provider}) on "${alert.profileLabel || 'IVAC Tab'}": ${alert.message}`,
            `"${alert.profileLabel || 'IVAC ট্যাব'}"-এ পেমেন্ট ${alert.reason === 'timeout' ? 'টাইমআউট' : 'ফেইল'} (${alert.provider}): ${alert.message}`,
            {id: alert.profileId || 'live-ivac', label: alert.profileLabel || 'Live IVAC'}
          );
          if (audioRef.current.browserNotifications) {
            triggerNotification(
              langRef.current === 'en'
                ? `Payment ${alert.reason === 'timeout' ? 'Timed Out' : 'Failed'} (${alert.provider})`
                : `পেমেন্ট ${alert.reason === 'timeout' ? 'টাইমআউট' : 'ফেইল হয়েছে'} (${alert.provider})`,
              `${alert.profileLabel || 'IVAC Tab'} — ${alert.message}`,
              true
            );
          }
        }
      },
      onLiveSlotLockHold: (hold) => {
        liveSlotLockHoldRef.current = hold;
        setLiveSlotLockHold(hold);
      },
      onSlotLockClaims: (claims) => {
        slotLockClaimsRef.current = claims;
        setSlotLockClaims(claims);
      },
      onLivePaymentRecoverySnapshot: (snap) => {
        setPaymentRecoverySnapshot(snap);
        if (snap?.profileId && snap.paymentUrl) {
          persistProfilePaymentUrl(snap.profileId, snap.paymentUrl);
        }
      },
      onLivePaymentSlipCaptured: (evt) => {
        liveSlotLockHoldRef.current = null;
        setLiveSlotLockHold(null);
        if (evt.profileId) {
          const released = releaseProfileSlotClaims(slotLockClaimsRef.current, evt.profileId);
          slotLockClaimsRef.current = released;
          setSlotLockClaims(released);
        }
        setPaymentRecoverySnapshot((prev) => (prev ? {...prev, status: 'completed'} : null));
        handleCapturedLivePaymentSlip(evt);
      },
      onLiveIdentityMismatchBlock: (alert) => {
        if (!alert?.id) return;
        if (!alert.active) {
          setLiveIdentityMismatchAlert(null);
          return;
        }
        if (lastLiveIdentityMismatchIdRef.current === alert.id) return;
        lastLiveIdentityMismatchIdRef.current = alert.id;
        setLiveIdentityMismatchAlert(alert);
        if (alert.profileId) {
          updateProfileState(alert.profileId, (prev) => ({...prev, status: 'paused'}));
        }
        const summary = alert.mismatches?.[0] || 'Passport or Date of Birth mismatch detected';
        addLog(
          'error',
          `Live IVAC Blocked (${alert.profileLabel || 'Profile'}): ${summary}. Auto-upload & confirmation halted.`,
          `লাইভ IVAC ব্লক (${alert.profileLabel || 'প্রোফাইল'}): ${summary}। অটো-আপলোড ও কনফার্মেশন থামানো হয়েছে।`,
          {id: alert.profileId || 'live-ivac', label: alert.profileLabel || 'Live IVAC'}
        );
      },
      onLiveFailoverEvent: (evt) => {
        if (!evt?.id || !evt.toId) return;
        if (lastLiveFailoverEventIdRef.current === evt.id) return;
        lastLiveFailoverEventIdRef.current = evt.id;

        const nowMs = Number(evt.at) || Date.now();
        if (evt.fromId) {
          failoverCooldownByProfileRef.current[evt.fromId] = nowMs + 90_000;
        }
        const nextCandidate = profilesRef.current.find((p) => p.id === evt.toId);
        if (nextCandidate) {
          const prevFrom = evt.fromId ? profileStatesRef.current[evt.fromId] : undefined;
          const prevTo =
            profileStatesRef.current[evt.toId] ||
            buildInitialProfileStates([nextCandidate])[evt.toId];
          const nextStates = {
            ...profileStatesRef.current,
            ...(evt.fromId && prevFrom
              ? {
                  [evt.fromId]: {
                    ...prevFrom,
                    status: 'paused' as const,
                  },
                }
              : {}),
            [evt.toId]: {
              ...prevTo,
              status: 'running' as const,
              stage: 'slot' as const,
              currentDate: nextCandidate.preferredDates[0] || prevTo.currentDate,
              currentDateAttempt: 1,
              nextInSec: 1,
            },
          };
          profileStatesRef.current = nextStates;
          setProfileStates(nextStates);
          setActiveProfileId(nextCandidate.id);
        }

        const rotEvent: FailoverRotationEvent = {
          id: evt.id,
          at: nowMs,
          fromId: evt.fromId,
          fromLabel: evt.fromLabel,
          toId: evt.toId,
          toLabel: evt.toLabel,
          reason: evt.reason,
          detailEn: evt.detailEn,
          detailBn: evt.detailBn,
        };
        setFailoverHistory((prev) =>
          prev.some((x) => x.id === rotEvent.id) ? prev : [rotEvent, ...prev].slice(0, 8)
        );
        addLog(
          'warn',
          `Live Auto-Failover: switched ${evt.fromLabel} → ${evt.toLabel} (${evt.detailEn}).`,
          `লাইভ অটো-ফেইলওভার: ${evt.fromLabel} → ${evt.toLabel} সুইচ করা হয়েছে (${evt.detailBn})।`,
          nextCandidate || {id: evt.toId, label: evt.toLabel}
        );
      },
    });
  }, [addLog, applyLiveDateServerStatus, handleCapturedLivePaymentSlip, handleIncomingAndroidOtp, lockEarliestDateAndDispatchBooking, triggerNotification, triggerSlotFound, updateProfileState]);

  const handleSlotLockConfigChange = useCallback((next: SlotLockConfig) => {
    const safe = sanitizeSlotLockConfig(next);
    setSlotLockConfig(safe);
    try {
      window.localStorage.setItem(STORAGE_SLOT_LOCK_CONFIG_KEY, JSON.stringify(safe));
    } catch {
      // ignore storage errors
    }
    setExtSlotLockConfig(safe);
  }, []);

  const handleHuntAllNow = useCallback(() => {
    const openDates = serverSyncRef.current.availableDates;
    const openSlots = serverSyncRef.current.availableSlots;
    const targets = profilesRef.current.filter(
      (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID && profileStatesRef.current[p.id]?.status === 'running'
    );
    const dispatchTargets =
      targets.length > 0
        ? targets
        : activeProfileRef.current && !activeProfileRef.current.isDemo && activeProfileRef.current.id !== DEMO_PROFILE_ID
        ? [activeProfileRef.current]
        : [];
    let lockedCount = 0;
    for (const p of dispatchTargets) {
      if (openDates.length > 0) {
        const d = lockEarliestDateAndDispatchBooking(p.id, openDates, {
          preferredTimeSlots: openSlots,
          source: 'poll_tick',
          forceBypassThrottle: true,
        });
        if (d) lockedCount += 1;
      } else {
        requestExtHuntDateNow(p.id, true);
      }
    }
    requestExtHuntDateNow('', true);
    addLog(
      'slot',
      `Instant Hunt triggered across all live date tabs${lockedCount > 0 ? ` — locked earliest slot for ${lockedCount} profile(s)` : ''}.`,
      `সব লাইভ ডেট ট্যাবে তাৎক্ষণিক হান্ট চালু করা হয়েছে${lockedCount > 0 ? ` — ${lockedCount}টি প্রোফাইলে সর্বপ্রথম স্লট লক হয়েছে` : ''}।`
    );
  }, [addLog, lockEarliestDateAndDispatchBooking]);

  const handleFocusLockedPaymentTab = useCallback((tabId: number, paymentUrl?: string) => {
    if (tabId > 0 && isChromeExtension()) {
      focusExtTab(tabId);
      return;
    }
    if (paymentUrl) {
      openSafeExternalUrl(paymentUrl);
    }
  }, []);

  const handleRestoreAndRetryPayment = useCallback(async () => {
    const targetUrl =
      paymentRecoverySnapshot?.paymentUrl ||
      liveSlotLockHold?.paymentUrl ||
      livePaymentLinkAlert?.url ||
      '';
    const targetTabId =
      paymentRecoverySnapshot?.tabId ||
      liveSlotLockHold?.tabId ||
      livePaymentLinkAlert?.tabId ||
      0;

    setRestoringPaymentSession(true);
    try {
      if (isChromeExtension()) {
        const res = await restoreExtPaymentSessionAndRetry({
          tabId: targetTabId,
          url: targetUrl,
          errorCode: 'MANUAL_RETRY',
          manual: true,
        });
        if (res.ok) {
          if (res.snapshot) setPaymentRecoverySnapshot(res.snapshot);
          addLog(
            'payment',
            `Restored ${res.restored || 0}/${res.total || 0} saved session cookie(s) and retried locked payment page.`,
            `সংরক্ষিত ${res.restored || 0}/${res.total || 0}টি সেশন কুকি আবার বসিয়ে লক করা পেমেন্ট পেজ রিট্রাই করা হয়েছে।`
          );
        } else {
          if (targetUrl) openSafeExternalUrl(targetUrl);
          addLog(
            'warn',
            'No saved extension cookie snapshot found yet — reopened payment URL directly.',
            'কোনো সংরক্ষিত এক্সটেনশন কুকি স্ন্যাপশট পাওয়া যায়নি — সরাসরি পেমেন্ট লিংক খোলা হয়েছে।'
          );
        }
      } else {
        if (activeProfile.cookieString?.trim()) {
          try {
            await navigator.clipboard.writeText(activeProfile.cookieString.trim());
          } catch {
            // ignore clipboard errors
          }
        }
        if (targetUrl) {
          openSafeExternalUrl(targetUrl);
        }
        addLog(
          'payment',
          'Reopened locked payment URL (install/reload the Chrome extension for automatic cookie injection).',
          'লক করা পেমেন্ট লিংক পুনরায় খোলা হয়েছে (অটো কুকি ইনজেকশনের জন্য ক্রোম এক্সটেনশন রিলোড রাখুন)।'
        );
      }
    } finally {
      setRestoringPaymentSession(false);
    }
  }, [activeProfile.cookieString, addLog, livePaymentLinkAlert, liveSlotLockHold, paymentRecoverySnapshot]);

  const handleCopyPaymentSessionCookies = useCallback(async (): Promise<boolean> => {
    try {
      if (isChromeExtension()) {
        const res = await getExtPaymentRecoveryCookies();
        const textToCopy = res.json || res.header;
        if (res.ok && textToCopy) {
          await navigator.clipboard.writeText(textToCopy);
          addLog(
            'info',
            `Copied ${res.count} saved payment session cookie(s) to clipboard.`,
            `সংরক্ষিত ${res.count}টি পেমেন্ট সেশন কুকি ক্লিপবোর্ডে কপি করা হয়েছে।`
          );
          return true;
        }
      }
      const fallbackCookie = activeProfile.cookieString?.trim();
      if (fallbackCookie) {
        await navigator.clipboard.writeText(fallbackCookie);
        addLog(
          'info',
          'Copied saved profile session cookies to clipboard.',
          'প্রোফাইলের সংরক্ষিত সেশন কুকি ক্লিপবোর্ডে কপি করা হয়েছে।'
        );
        return true;
      }
      addLog(
        'warn',
        'No saved payment session cookies available to copy yet.',
        'কপি করার মতো কোনো সংরক্ষিত পেমেন্ট সেশন কুকি এখনো নেই।'
      );
      return false;
    } catch {
      return false;
    }
  }, [activeProfile.cookieString, addLog]);

  const handleClearPaymentRecoverySnapshot = useCallback(() => {
    setLiveSlotLockHold(null);
    setPaymentRecoverySnapshot(null);
    clearExtPaymentRecoverySnapshot();
  }, []);

  const handleToggleQuickAudioMute = useCallback(() => {
    const nextEnabled = !audioRef.current.enabled;
    setAudio((prev) => ({...prev, enabled: nextEnabled}));
    if (!nextEnabled) {
      handleStopEmergencySiren();
      addLog(
        'info',
        'Sound alerts muted & emergency siren silenced (Alt+M).',
        'সব অ্যালার্ট সাউন্ড মিউট এবং সাইরেন বন্ধ করা হয়েছে (Alt+M)।',
        {id: 'system', label: 'Audio'}
      );
    } else {
      unlockAudioContext();
      addLog(
        'success',
        'Sound alerts unmuted and ready (Alt+M).',
        'অ্যালার্ট সাউন্ড পুনরায় চালু করা হয়েছে (Alt+M)।',
        {id: 'system', label: 'Audio'}
      );
    }
  }, [addLog, handleStopEmergencySiren]);

  // Global non-intrusive keyboard hotkeys for live slot drops (never fires inside input/textarea/select)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        handleToggleQuickAudioMute();
      } else if (key === 'f') {
        e.preventDefault();
        setDropFocusMode((prev) => !prev);
      } else if (key === 't') {
        e.preventDefault();
        const nextPreset: RetryPresetId =
          smartRetryRef.current.preset === 'turbo' ? 'balanced' : 'turbo';
        handleSelectRetryPreset(nextPreset);
      } else if (key === 'n') {
        e.preventDefault();
        const list = profilesRef.current;
        if (list.length > 1) {
          const curIdx = list.findIndex((p) => p.id === activeProfileRef.current.id);
          const nextProfile = list[(curIdx + 1) % list.length];
          if (nextProfile) {
            setActiveProfileId(nextProfile.id);
            addLog(
              'info',
              `Switched active profile to "${nextProfile.label}" (Alt+N).`,
              `প্রোফাইল পরিবর্তন হয়েছে: "${nextProfile.label}" (Alt+N)।`,
              nextProfile
            );
          }
        }
      } else if (key === '1') {
        e.preventDefault();
        setConsoleViewMode('cards');
      } else if (key === '2') {
        e.preventDefault();
        setConsoleViewMode('matrix');
      } else if (key === '3') {
        e.preventDefault();
        setConsoleViewMode('split');
      } else if (key === 'r' && appEnabledRef.current) {
        e.preventDefault();
        void handleCheckRealDateServer();
      } else if (key === 'l' && appEnabledRef.current) {
        e.preventDefault();
        handleHitSelectedSignIn();
      } else if (key === 'p' && appEnabledRef.current) {
        e.preventDefault();
        handlePauseAllRunning();
      } else if (key === 'y' && appEnabledRef.current) {
        e.preventDefault();
        handleRetryAllStuckProfiles();
      } else if (key === 's' && appEnabledRef.current) {
        e.preventDefault();
        const selected = selectedIdsRef.current;
        const anySelRunning = selected.some(
          (id) => profileStatesRef.current[id]?.status === 'running'
        );
        if (anySelRunning) {
          handlePauseSelected();
        } else {
          handleStartSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addLog,
    handleCheckRealDateServer,
    handleHitSelectedSignIn,
    handlePauseAllRunning,
    handlePauseSelected,
    handleRetryAllStuckProfiles,
    handleSelectRetryPreset,
    handleStartSelected,
    handleToggleQuickAudioMute,
  ]);

  const hasRealOtpAccess = useMemo(() => {
    if (isExtMode && extPassInfo && extPassInfo.expiresAtMs > accessClockMs) return true;
    if (!authUser || !authUser.emailVerified) return false;
    if (isAdminUser) return true;
    return isSubscriptionCurrentlyActive(userSubscription, accessClockMs);
  }, [accessClockMs, authUser, extPassInfo, isAdminUser, isExtMode, userSubscription]);

  const allPairingCodesKey = useMemo(
    () =>
      Array.from(
        new Set(
          profiles
            .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
            .map((p) => (p.androidPairingCode || '').trim().toUpperCase())
            .filter((code) => Boolean(code) && code !== 'DEM-000')
        )
      )
        .sort()
        .join(','),
    [profiles]
  );

  // Live Android OTP Sender phone heartbeat monitor (every 15s)
  const refreshDeviceHeartbeats = useCallback(async () => {
    if (!hasRealOtpAccess || !allPairingCodesKey) {
      setDeviceHeartbeats([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/otp/heartbeats?codes=${encodeURIComponent(allPairingCodesKey)}`,
        {cache: 'no-store'}
      );
      if (!res.ok) return;
      const data = (await res.json()) as {ok?: boolean; devices?: AndroidDeviceHeartbeat[]};
      if (data?.ok && Array.isArray(data.devices)) {
        setDeviceHeartbeats(data.devices);
      }
    } catch {
      // Non-fatal heartbeat poll error
    }
  }, [allPairingCodesKey, hasRealOtpAccess]);

  useEffect(() => {
    if (!appEnabled || mobileSenderMode || !hasRealOtpAccess || !allPairingCodesKey) return;
    void refreshDeviceHeartbeats();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void refreshDeviceHeartbeats();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [allPairingCodesKey, appEnabled, hasRealOtpAccess, mobileSenderMode, refreshDeviceHeartbeats]);

  // Real-time Android OTP Relay Polling (/api/otp/latest) across ALL real profiles' pairing codes.
  // Runs in BOTH Web App and Chrome Extension once access is active (never polls demo DEM-000).
  useEffect(() => {
    const codes = allPairingCodesKey
      ? allPairingCodesKey.split(',').filter((c) => Boolean(c) && c !== 'DEM-000')
      : [];
    if (!appEnabled || !liveSyncEnabled || mobileSenderMode || !hasRealOtpAccess || codes.length === 0) return;

    const inExt = isChromeExtension();
    let cancelled = false;
    let inFlight = false;
    let timerId: number | null = null;

    const getOtpPollDelayMs = (): number => {
      const isHidden = typeof document !== 'undefined' && document.hidden;
      const hasActiveOtpWait = Object.keys(otpRequestedAtRef.current).length > 0;
      if (isHidden) {
        return hasActiveOtpWait ? 2500 : 5000;
      }
      return hasActiveOtpWait ? 1400 : 2200;
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(poll, getOtpPollDelayMs());
    };

    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        if (inExt) {
          requestExtPollOtpNow();
        }
        for (const code of codes) {
          if (cancelled) return;
          // Use server-side last timestamp (0 on first poll) so client PC clock skew never hides fresh OTPs
          const sinceTs = lastOtpTsByCodeRef.current[code] || 0;
          const boundProfiles = profilesRef.current.filter(
            (p) => (p.androidPairingCode || '').trim().toUpperCase() === code
          );
          const uniquePrimaryPhones = Array.from(
            new Set(
              boundProfiles
                .map((p) => (p.phone || p.extractedApplicant?.mobileNo || '').replace(/\D/g, '').slice(-10))
                .filter((d) => d.length >= 10)
            )
          );
          const expectedPhoneParam =
            uniquePrimaryPhones.length === 1
              ? `&expectedPhone=${encodeURIComponent(uniquePrimaryPhones[0])}`
              : '';
          const url = `/api/otp/latest?pairingCode=${encodeURIComponent(code)}&since=${sinceTs}${expectedPhoneParam}`;
          const res = await fetch(url, {cache: 'no-store'});
          if (!res.ok) {
            if (!cancelled) setLastSyncStatus('error');
            continue;
          }
          const data = await res.json();
          if (cancelled) return;
          setLastSyncStatus('connected');

          const serverNow = Number(data?.serverTime || Date.now());
          if (data?.ok && Array.isArray(data.messages) && data.messages.length > 0) {
            const fresh = [...data.messages].reverse();
            for (const msg of fresh) {
              if (!msg || !msg.otpCode) continue;
              const msgId = msg.id || `srv-${msg.otpCode}-${msg.receivedAt || 0}`;
              if (seenOtpIdsRef.current.has(msgId)) continue;
              // Ignore stale messages older than 2.5 minutes relative to server clock
              const serverAgeMs = serverNow - Number(msg.receivedAt || serverNow);
              if (serverAgeMs > 150_000) {
                seenOtpIdsRef.current.add(msgId);
                continue;
              }
              seenOtpIdsRef.current.add(msgId);
              if (Number(msg.receivedAt || 0) > (lastOtpTsByCodeRef.current[code] || 0)) {
                lastOtpTsByCodeRef.current[code] = Number(msg.receivedAt || 0);
              }
              handleIncomingAndroidOtp(
                {
                  id: msgId,
                  sender: msg.sender || 'OTP Forwarder',
                  rawSms: msg.preview || `OTP ${msg.otpCode}`,
                  otpCode: String(msg.otpCode).trim(),
                  kind: msg.kind === 'payment' ? 'payment' : 'login',
                  receivedAt: new Date().toLocaleTimeString(),
                  simPhone: msg.simPhone || undefined,
                },
                false,
                code
              );
              // Only ack from web app; inside extension, background.js also tracks & acks cleanly
              if (!inExt && msg.id) {
                fetch('/api/otp/ack', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({pairingCode: code, id: msg.id}),
                }).catch(() => {});
              }
            }
          }
        }
      } catch {
        if (!cancelled) setLastSyncStatus('error');
      } finally {
        inFlight = false;
        scheduleNext();
      }
    };

    const handleVisibilityChange = () => {
      if (cancelled || typeof document === 'undefined' || document.hidden || inFlight) return;
      if (timerId !== null) window.clearTimeout(timerId);
      void poll();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    void poll();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [allPairingCodesKey, appEnabled, handleIncomingAndroidOtp, hasRealOtpAccess, liveSyncEnabled, mobileSenderMode]);

  const linkedCredential = useMemo(
    () => vaultCredentials.find((c) => c.id === activeProfile.vaultCredentialId) || null,
    [vaultCredentials, activeProfile.vaultCredentialId]
  );

  const t = COPY[lang];

  const handleExportChromeExtension = useCallback(async () => {
    const {exportChromeExtensionZip} = await import('./utils/bundleExporter');
    await exportChromeExtensionZip(profilesRef.current, BANNER_URL);
  }, []);

  const tabFallback = (
    <div className="py-12 flex items-center justify-center text-xs text-slate-400">
      {lang === 'en' ? 'Loading…' : 'লোড হচ্ছে…'}
    </div>
  );

  // ---- Subscription Access & Firebase Auth Lifecycle (Unified for Web & Chrome Extension) ----
  useEffect(() => {
    if (isExtMode) {
      const stored = loadStoredExtPass();
      setExtPassInfo(stored);
      if (stored?.token) {
        void verifyExtensionAccessPass(stored.token)
          .then((verified) => {
            setExtPassInfo(verified);
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('invalid') || msg.includes('expired') || msg.includes('revoked')) {
              clearStoredExtPass();
              setExtPassInfo(null);
            }
          });
      }
    }

    let unsubSubDoc: (() => void) | null = null;
    let unsubCfgDoc: (() => void) | null = null;
    let unsubPendingReqs: (() => void) | null = null;
    const authReadyGuardTimer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => {
            setAuthReady(true);
          }, 4000)
        : null;
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      if (unsubSubDoc) {
        unsubSubDoc();
        unsubSubDoc = null;
      }
      if (unsubCfgDoc) {
        unsubCfgDoc();
        unsubCfgDoc = null;
      }
      if (unsubPendingReqs) {
        unsubPendingReqs();
        unsubPendingReqs = null;
      }
      setAuthUser(nextUser);
      if (!nextUser) {
        setIsFirebaseAdmin(false);
        setUserSubscription(null);
        setAdminPendingRequestCount(0);
        initialAdminRoutedRef.current = false;
        autoRequestedUidRef.current = null;
        setAuthReady(true);
        return;
      }

      // Firestore rules strictly require verified email; pause Firestore reads until user verifies email
      if (!nextUser.emailVerified) {
        setIsFirebaseAdmin(false);
        setUserSubscription(null);
        setAdminPendingRequestCount(0);
        setAuthReady(true);
        return;
      }

      void Promise.all([checkIsAdminUser(nextUser), fetchSubscriptionConfig()])
        .then(([adminFlag, cfg]) => {
          setIsFirebaseAdmin(adminFlag);
          setSubConfig(cfg);
          unsubCfgDoc = subscribeSubscriptionConfig((liveCfg) => {
            setSubConfig(liveCfg);
          });
          const isUpdateParam =
            typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('action') === 'update';
          if (adminFlag) {
            if (!initialAdminRoutedRef.current && !isUpdateParam && !isExtMode) {
              initialAdminRoutedRef.current = true;
              setActiveTab('subscription');
            }
            unsubPendingReqs = subscribeAllSubscriptionRequests(
              (list) => {
                setAdminPendingRequestCount(list.filter((r) => r.status === 'pending').length);
              },
              () => {
                // ignore non-fatal count error
              }
            );
          } else {
            setAdminPendingRequestCount(0);
          }
          unsubSubDoc = subscribeUserSubscription(
            nextUser.uid,
            (subDoc) => {
              setUserSubscription(subDoc);
              setAccessClockMs(Date.now());
              setAuthReady(true);
            },
            () => {
              setAuthReady(true);
            }
          );
        })
        .catch(() => {
          setAuthReady(true);
        });
    });

    return () => {
      if (authReadyGuardTimer !== null) window.clearTimeout(authReadyGuardTimer);
      unsubAuth();
      if (unsubSubDoc) unsubSubDoc();
      if (unsubCfgDoc) unsubCfgDoc();
      if (unsubPendingReqs) unsubPendingReqs();
    };
  }, [isExtMode, subRefreshNonce]);

  const hasVerifiedAuthUser = Boolean(authUser && authUser.emailVerified);
  const hasValidExtPass = Boolean(isExtMode && extPassInfo && extPassInfo.expiresAtMs > accessClockMs);

  // Live expiry ticker so timed trials (minutes/hours/days) automatically lock the exact second they expire
  useEffect(() => {
    if (isAdminUser) return;
    const expiryMs = hasVerifiedAuthUser
      ? userSubscription?.expiresAtMs || extPassInfo?.expiresAtMs || 0
      : extPassInfo?.expiresAtMs || 0;
    if (!expiryMs) return;
    const remaining = expiryMs - Date.now();
    if (remaining <= 0) {
      setAccessClockMs(Date.now());
      return;
    }
    const intervalMs = remaining <= 5 * 60_000 ? 1000 : 10_000;
    const timer = window.setInterval(() => {
      setAccessClockMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isAdminUser, hasVerifiedAuthUser, extPassInfo?.expiresAtMs, userSubscription?.expiresAtMs]);

  // Automatically register a pending Admin approval request whenever a verified non-admin user signs in (Web OR Extension) without active access
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || isAdminUser || hasValidExtPass) return;
    if (isSubscriptionCurrentlyActive(userSubscription, accessClockMs)) return;
    if (userSubscription?.status === 'suspended') return;
    if (autoRequestedUidRef.current === authUser.uid) return;
    autoRequestedUidRef.current = authUser.uid;
    void ensureLoginApprovalRequest(authUser).catch((err) => {
      console.error('[SlotMasterPro] Auto login approval request failed:', err);
      if (autoRequestedUidRef.current === authUser.uid) {
        autoRequestedUidRef.current = null;
      }
    });
  }, [authReady, authUser, isAdminUser, hasValidExtPass, userSubscription, accessClockMs]);

  const hasSubscriptionAccess = useMemo(() => {
    if (hasValidExtPass) return true;
    if (!hasVerifiedAuthUser) return false;
    if (isAdminUser) return true;
    // STRICT: Every non-admin account MUST have an active Admin-approved subscription or active Trial
    return isSubscriptionCurrentlyActive(userSubscription, accessClockMs);
  }, [hasValidExtPass, hasVerifiedAuthUser, isAdminUser, userSubscription, accessClockMs]);

  const activeIdentityUid = hasVerifiedAuthUser ? authUser!.uid : extPassInfo?.uid || '';
  const activeIdentityEmail = hasVerifiedAuthUser
    ? authUser!.email || userSubscription?.email || ''
    : extPassInfo?.email || '';

  const handleGlobalSignOut = useCallback(() => {
    if (activeIdentityUid) {
      releaseActiveSessionLease(activeIdentityUid, tabSessionId);
    }
    setSessionBlock(null);
    if (isExtMode) {
      clearStoredExtPass();
      setExtPassInfo(null);
    }
    if (auth.currentUser) {
      void signOutUser();
    }
    setIsFirebaseAdmin(false);
  }, [activeIdentityUid, isExtMode, tabSessionId]);

  // ---- 1-PC / 1-Browser / 1-Tab Session Enforcement (Non-Admin Subscribers) ----
  useEffect(() => {
    if (mobileSenderMode || !hasSubscriptionAccess || isAdminUser) {
      setSessionBlock(null);
      localTabGuardRef.current?.cleanup();
      localTabGuardRef.current = null;
      return;
    }

    const sessionUid = activeIdentityUid;
    if (!sessionUid) return;

    let cancelled = false;
    let localTabBlocked = false;

    // 1. Firestore one-time device binding & immediate cross-PC/browser check (when signed in with Firebase Auth)
    if (hasVerifiedAuthUser && authUser && userSubscription && !effectiveQuotas.allowMultiBrowser) {
      if (!userSubscription.boundDeviceId) {
        void bindFirstDeviceToSubscription(authUser.uid, browserDeviceId, browserDeviceLabel);
      } else if (userSubscription.boundDeviceId !== browserDeviceId) {
        setSessionBlock({
          reason: 'BROWSER_LOCKED_OTHER_DEVICE',
          boundDeviceLabel: userSubscription.boundDeviceLabel || undefined,
          maxBrowsers: effectiveQuotas.maxBrowsers,
          maxTabs: effectiveQuotas.maxTabs,
        });
      }
    }

    // 2. Same-browser instant BroadcastChannel + localStorage tab guard
    localTabGuardRef.current?.cleanup();
    const guard = startLocalTabGuard({
      uid: sessionUid,
      tabId: tabSessionId,
      maxTabs: effectiveQuotas.maxTabs,
      onConflictChange: (blocked, activeCount) => {
        if (cancelled) return;
        localTabBlocked = blocked;
        if (blocked) {
          setSessionBlock((prev) =>
            prev &&
            (prev.reason === 'BROWSER_LOCKED_OTHER_DEVICE' ||
              prev.reason === 'BROWSER_LIMIT_EXCEEDED')
              ? prev
              : {
                  reason: 'TAB_LIMIT_EXCEEDED',
                  activeTabs: activeCount,
                  maxBrowsers: effectiveQuotas.maxBrowsers,
                  maxTabs: effectiveQuotas.maxTabs,
                }
          );
        } else {
          setSessionBlock((prev) => (prev?.reason === 'TAB_LIMIT_EXCEEDED' ? null : prev));
        }
      },
    });
    localTabGuardRef.current = guard;

    // 3. Server-authoritative session lease heartbeat (cross-PC / cross-browser / cross-tab)
    const runServerClaim = async () => {
      try {
        const res = await claimActiveSessionLease({
          user: hasVerifiedAuthUser ? authUser : null,
          passToken: !hasVerifiedAuthUser && isExtMode ? extPassInfo?.token || null : null,
          deviceId: browserDeviceId,
          deviceLabel: browserDeviceLabel,
          tabSessionId,
        });
        if (cancelled) return;

        if (!res.ok) {
          if (
            res.code === 'BROWSER_LOCKED_OTHER_DEVICE' ||
            res.code === 'BROWSER_LIMIT_EXCEEDED' ||
            res.code === 'TAB_LIMIT_EXCEEDED'
          ) {
            setSessionBlock({
              reason: res.code,
              boundDeviceLabel: res.boundDeviceLabel,
              activeBrowsers: res.activeBrowsers,
              maxBrowsers: res.maxBrowsers ?? effectiveQuotas.maxBrowsers,
              activeTabs: res.activeTabs,
              maxTabs: res.maxTabs ?? effectiveQuotas.maxTabs,
            });
          } else if (res.code === 'PASS_INVALID' && isExtMode && !hasVerifiedAuthUser) {
            clearStoredExtPass();
            setExtPassInfo(null);
          }
          return;
        }

        // Sync live Admin quota overrides back to Extension Pass state if changed
        if (
          isExtMode &&
          !hasVerifiedAuthUser &&
          extPassInfo &&
          (res.maxBrowsers !== undefined || res.maxTabs !== undefined)
        ) {
          const nextMaxB = res.maxBrowsers ?? extPassInfo.maxBrowsers ?? 1;
          const nextMaxT = res.maxTabs ?? extPassInfo.maxTabs ?? 1;
          const nextAllowB = Boolean(res.allowMultiBrowser ?? nextMaxB > 1);
          const nextAllowT = Boolean(res.allowMultiTab ?? nextMaxT > 1);
          if (
            extPassInfo.maxBrowsers !== nextMaxB ||
            extPassInfo.maxTabs !== nextMaxT ||
            Boolean(extPassInfo.allowMultiBrowser) !== nextAllowB ||
            Boolean(extPassInfo.allowMultiTab) !== nextAllowT
          ) {
            setExtPassInfo((prev) =>
              prev
                ? {
                    ...prev,
                    allowMultiBrowser: nextAllowB,
                    maxBrowsers: nextMaxB,
                    allowMultiTab: nextAllowT,
                    maxTabs: nextMaxT,
                  }
                : prev
            );
          }
        }

        if (!localTabBlocked) {
          // Only clear if Firestore device binding also allows this browser
          const blockedByFirestoreBind =
            hasVerifiedAuthUser &&
            Boolean(userSubscription?.boundDeviceId) &&
            userSubscription?.boundDeviceId !== browserDeviceId &&
            !effectiveQuotas.allowMultiBrowser;
          if (!blockedByFirestoreBind) {
            setSessionBlock(null);
          }
        }
      } catch {
        // Network hiccup: keep local tab guard & Firestore binding active
      }
    };

    void runServerClaim();
    const heartbeatTimer = window.setInterval(() => {
      void runServerClaim();
    }, 25_000);

    const handleUnload = () => {
      releaseActiveSessionLease(sessionUid, tabSessionId);
      guard.cleanup();
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      guard.cleanup();
      if (localTabGuardRef.current === guard) {
        localTabGuardRef.current = null;
      }
      releaseActiveSessionLease(sessionUid, tabSessionId);
    };
  }, [
    activeIdentityUid,
    authUser,
    browserDeviceId,
    browserDeviceLabel,
    effectiveQuotas.allowMultiBrowser,
    effectiveQuotas.maxBrowsers,
    effectiveQuotas.maxTabs,
    extPassInfo?.token,
    extPassInfo?.uid,
    hasSubscriptionAccess,
    hasVerifiedAuthUser,
    isAdminUser,
    isExtMode,
    mobileSenderMode,
    sessionCheckNonce,
    tabSessionId,
    userSubscription?.boundDeviceId,
    userSubscription?.boundDeviceLabel,
  ]);

  const activeAppVersion = resolveHighestVersion(
    BUILD_APP_VERSION,
    subConfig.appVersion,
    extUpdateInfo?.appVersion
  );
  const hasAppVersionUpdate = compareSemver(activeAppVersion, lastSeenAppVersion) > 0;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = formatBrandTitle(activeAppVersion);
    }
  }, [activeAppVersion]);

  // Report installed extension/web version + login device history once per session
  useEffect(() => {
    if (!authReady || !hasVerifiedAuthUser || !authUser?.uid || !userSubscription) return;
    if (userSubscription.status === 'suspended') return;
    const mode: 'extension' | 'web' = isExtMode ? 'extension' : 'web';
    const installedVer = BUILD_APP_VERSION;
    const buildId = getInstalledExtensionBuildId() || BUILD_APP_VERSION;
    const key = `${authUser.uid}:${mode}:${installedVer}:${buildId}:${browserDeviceId}`;
    if (reportedClientVersionKeyRef.current === key) return;
    reportedClientVersionKeyRef.current = key;
    void reportSubscriberClientVersion(authUser.uid, {
      version: installedVer,
      buildId,
      mode,
      deviceId: browserDeviceId,
      deviceLabel: browserDeviceLabel,
      existingDevices: userSubscription.recentDevices,
    });
  }, [
    authReady,
    hasVerifiedAuthUser,
    authUser?.uid,
    userSubscription,
    isExtMode,
    browserDeviceId,
    browserDeviceLabel,
  ]);

  // Track local sign-in timestamp & enforce Admin 1-Click Remote Logout in real time
  useEffect(() => {
    if (!authReady || !hasVerifiedAuthUser || !authUser?.uid || isAdminUser) return;
    const key = `smp_local_signin_at_${authUser.uid}`;
    let localSignInAtMs = 0;
    try {
      const existing = Number(window.localStorage.getItem(key) || '0');
      if (existing > 0) {
        localSignInAtMs = existing;
      } else {
        localSignInAtMs = Date.now();
        window.localStorage.setItem(key, String(localSignInAtMs));
      }
    } catch {
      localSignInAtMs = Date.now();
    }

    const forcedAt = Number(userSubscription?.forceLogoutAtMs || 0);
    if (forcedAt > 0 && forcedAt > localSignInAtMs) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
      setRemoteLogoutNotice(
        langRef.current === 'bn'
          ? 'নিরাপত্তার কারণে অ্যাডমিন আপনার সেশন রিমোটলি লগআউট করেছেন। পুনরায় লগইন করুন।'
          : 'Your session was remotely logged out by Admin for security. Please sign in again.'
      );
      handleGlobalSignOut();
    }
  }, [
    authReady,
    hasVerifiedAuthUser,
    authUser?.uid,
    isAdminUser,
    userSubscription?.forceLogoutAtMs,
    handleGlobalSignOut,
  ]);

  // Subscribe to current user's own renewal/payment requests so we can show pending status in banner/modal
  useEffect(() => {
    if (!authReady || !hasVerifiedAuthUser || !authUser?.uid || isAdminUser) {
      setMySubscriptionRequests([]);
      return;
    }
    const unsub = subscribeMySubscriptionRequests(
      authUser.uid,
      (list) => setMySubscriptionRequests(list),
      () => {
        // ignore non-fatal listener error
      }
    );
    return () => unsub();
  }, [authReady, hasVerifiedAuthUser, authUser?.uid, isAdminUser]);

  useEffect(() => {
    if (!hasAppVersionUpdate) return;
    if (notifiedVersionRef.current === activeAppVersion) return;
    notifiedVersionRef.current = activeAppVersion;
    addLog(
      'info',
      `Version updated: v${lastSeenAppVersion} → v${activeAppVersion}. All panels now show v${activeAppVersion}.`,
      `নতুন ভার্সন আপডেট হয়েছে: v${lastSeenAppVersion} → v${activeAppVersion}। প্রতিটি প্যানেলে ভার্সন নাম্বার পরিবর্তন হয়েছে।`
    );
    if (audio.browserNotifications && notificationPermission === 'granted') {
      triggerNotification(
        formatBrandTitle(activeAppVersion),
        lang === 'en'
          ? `New update v${activeAppVersion} is now active across all panels.`
          : `নতুন ভার্সন v${activeAppVersion} আপডেট হয়েছে এবং প্রতিটি প্যানেলে যুক্ত হয়েছে।`,
        true
      );
    }
  }, [
    activeAppVersion,
    addLog,
    audio.browserNotifications,
    hasAppVersionUpdate,
    lang,
    lastSeenAppVersion,
    notificationPermission,
  ]);

  const canUseCloudProfileSync = Boolean(
    authReady && hasVerifiedAuthUser && authUser?.uid && hasSubscriptionAccess && !mobileSenderMode
  );
  const cloudSyncUid = canUseCloudProfileSync ? authUser?.uid || null : null;

  const handleToggleCloudAutoSync = useCallback((next: boolean) => {
    setCloudAutoSync(next);
    try {
      window.localStorage.setItem('smp_cloud_profile_autosync_v1', next ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }, []);

  // Real-time Multi-PC Cloud Profile Sync listener (strictly gated on verified auth; never writes inside onSnapshot)
  useEffect(() => {
    if (!cloudSyncUid) {
      setCloudProfiles([]);
      cloudInitializedUidRef.current = null;
      return;
    }
    const unsub = subscribeUserCloudProfiles(
      cloudSyncUid,
      (docs) => {
        setCloudProfiles(docs);
        setCloudSyncError(null);
        if (docs.length > 0) {
          const newest = docs[0];
          setCloudLastSyncedAtMs(newest.clientUpdatedAtMs || Date.now());
          if (newest.sourceDeviceLabel) {
            setCloudLastDeviceLabel(newest.sourceDeviceLabel);
          }
        }
        cloudInitializedUidRef.current = cloudSyncUid;

        if (!cloudAutoSync) return;
        const merged = mergeCloudProfilesIntoLocal(
          profilesRef.current,
          docs,
          deletedProfileIdsRef.current
        );
        if (merged.changed) {
          for (const p of merged.mergedProfiles) {
            if (!p.isDemo && p.id !== DEMO_PROFILE_ID) {
              cloudSyncedFingerprintsRef.current.set(p.id, computeCloudProfileFingerprint(p));
            }
          }
          setProfiles(ensureDemoSandboxProfile(merged.mergedProfiles));
          addLog(
            'sync',
            `Cloud Sync: merged ${merged.addedCount} new & ${merged.updatedCount} updated profile(s) from another PC.`,
            `ক্লাউড সিঙ্ক: অন্য পিসি থেকে ${merged.addedCount}টি নতুন এবং ${merged.updatedCount}টি আপডেট প্রোফাইল যুক্ত হয়েছে।`,
            {id: 'system', label: 'Cloud Sync'}
          );
        } else {
          for (const docItem of docs) {
            const localMatch = profilesRef.current.find((p) => p.id === docItem.id);
            if (localMatch) {
              cloudSyncedFingerprintsRef.current.set(
                localMatch.id,
                computeCloudProfileFingerprint(localMatch)
              );
            }
          }
        }
      },
      (err) => {
        console.warn('[SlotMasterPro] Cloud profile sync listener warning:', err);
        setCloudSyncError(
          lang === 'en' ? 'Cloud sync temporarily unavailable.' : 'ক্লাউড সিঙ্ক সাময়িকভাবে বিচ্ছিন্ন আছে।'
        );
      }
    );
    return () => unsub();
  }, [addLog, cloudAutoSync, cloudSyncUid, lang]);

  // Debounced Auto-Push of dirty local profiles (skipping no-op, empty, and legacy demo writes to conserve Firestore quota)
  useEffect(() => {
    if (!cloudSyncUid || !cloudAutoSync) return;
    if (cloudInitializedUidRef.current !== cloudSyncUid) return;

    const realLocal = profiles.filter(
      (p) =>
        !p.isDemo &&
        p.id !== DEMO_PROFILE_ID &&
        !isCompletelyEmptyRealProfile(p) &&
        !isLegacyDemoOrPresetProfile(p)
    );
    const dirty = realLocal.filter(
      (p) => cloudSyncedFingerprintsRef.current.get(p.id) !== computeCloudProfileFingerprint(p)
    );
    if (dirty.length === 0) return;

    const timer = window.setTimeout(async () => {
      try {
        setCloudSyncBusy(true);
        if (dirty.length === 1) {
          const res = await syncSingleProfileToCloud(cloudSyncUid, dirty[0]);
          cloudSyncedFingerprintsRef.current.set(
            dirty[0].id,
            computeCloudProfileFingerprint(dirty[0])
          );
          setCloudLastSyncedAtMs(res.syncedAtMs);
          setCloudLastDeviceLabel(res.deviceLabel);
        } else {
          const res = await pushAllProfilesToCloud(cloudSyncUid, dirty);
          for (const p of dirty) {
            cloudSyncedFingerprintsRef.current.set(p.id, computeCloudProfileFingerprint(p));
          }
          setCloudLastSyncedAtMs(res.syncedAtMs);
          setCloudLastDeviceLabel(res.deviceLabel);
        }
        setCloudSyncError(null);
      } catch (err) {
        console.warn('[SlotMasterPro] Auto cloud profile push failed:', err);
        setCloudSyncError(
          lang === 'en' ? 'Auto-sync failed — click Push All to retry.' : 'অটো-সিঙ্ক ব্যর্থ — আবার চেষ্টা করুন।'
        );
      } finally {
        setCloudSyncBusy(false);
      }
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [cloudAutoSync, cloudSyncUid, lang, profiles]);

  const handlePushAllProfilesToCloud = useCallback(async () => {
    if (!cloudSyncUid) return;
    setCloudSyncBusy(true);
    setCloudSyncError(null);
    try {
      const realLocal = profilesRef.current.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
      const res = await pushAllProfilesToCloud(cloudSyncUid, realLocal);
      for (const p of realLocal) {
        cloudSyncedFingerprintsRef.current.set(p.id, computeCloudProfileFingerprint(p));
      }
      setCloudLastSyncedAtMs(res.syncedAtMs);
      setCloudLastDeviceLabel(res.deviceLabel);
      addLog(
        'sync',
        `Cloud Sync: pushed ${res.syncedCount} profile(s) from ${res.deviceLabel}.`,
        `ক্লাউড সিঙ্ক: ${res.syncedCount}টি প্রোফাইল ক্লাউডে সংরক্ষণ করা হয়েছে (${res.deviceLabel})।`,
        {id: 'system', label: 'Cloud Sync'}
      );
    } catch (err) {
      console.error('[SlotMasterPro] Push all profiles failed:', err);
      setCloudSyncError(
        lang === 'en' ? 'Could not push profiles to cloud.' : 'প্রোফাইল ক্লাউডে পাঠানো যায়নি।'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [addLog, cloudSyncUid, lang]);

  const handlePullProfilesFromCloud = useCallback(async () => {
    if (!cloudSyncUid) return;
    setCloudSyncBusy(true);
    setCloudSyncError(null);
    try {
      const docs = await fetchUserCloudProfiles(cloudSyncUid);
      setCloudProfiles(docs);
      const merged = mergeCloudProfilesIntoLocal(
        profilesRef.current,
        docs,
        deletedProfileIdsRef.current
      );
      if (merged.changed) {
        for (const p of merged.mergedProfiles) {
          if (!p.isDemo && p.id !== DEMO_PROFILE_ID) {
            cloudSyncedFingerprintsRef.current.set(p.id, computeCloudProfileFingerprint(p));
          }
        }
        setProfiles(ensureDemoSandboxProfile(merged.mergedProfiles));
      }
      setCloudLastSyncedAtMs(Date.now());
      if (docs[0]?.sourceDeviceLabel) {
        setCloudLastDeviceLabel(docs[0].sourceDeviceLabel);
      }
      addLog(
        'sync',
        merged.changed
          ? `Cloud Sync: pulled ${merged.addedCount} new & ${merged.updatedCount} updated profile(s).`
          : `Cloud Sync: already up to date (${docs.length} cloud profile(s)).`,
        merged.changed
          ? `ক্লাউড সিঙ্ক: ${merged.addedCount}টি নতুন এবং ${merged.updatedCount}টি আপডেট প্রোফাইল আনা হয়েছে।`
          : `ক্লাউড সিঙ্ক: সব প্রোফাইল ইতিমধ্যেই আপ-টু-ডেট আছে (ক্লাউডে ${docs.length}টি)।`,
        {id: 'system', label: 'Cloud Sync'}
      );
    } catch (err) {
      console.error('[SlotMasterPro] Pull profiles failed:', err);
      setCloudSyncError(
        lang === 'en' ? 'Could not pull profiles from cloud.' : 'ক্লাউড থেকে প্রোফাইল আনা যায়নি।'
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [addLog, cloudSyncUid, lang]);

  // One-time quota-friendly fetch of encrypted Cloud Vault metadata when signed in
  useEffect(() => {
    if (!cloudSyncUid) {
      setCloudVaultMeta(null);
      return;
    }
    let cancelled = false;
    void fetchUserCloudVault(cloudSyncUid)
      .then((rec) => {
        if (!cancelled) setCloudVaultMeta(rec);
      })
      .catch(() => {
        // Silent fallback if vault does not exist yet
      });
    return () => {
      cancelled = true;
    };
  }, [cloudSyncUid]);

  const handleSyncSingleProfileToCloud = useCallback(
    async (profileId: string) => {
      if (!cloudSyncUid) return;
      const target = profilesRef.current.find(
        (p) => p.id === profileId && !p.isDemo && p.id !== DEMO_PROFILE_ID
      );
      if (!target) return;
      setCloudSyncBusy(true);
      setCloudSyncError(null);
      try {
        const res = await syncSingleProfileToCloud(cloudSyncUid, target);
        cloudSyncedFingerprintsRef.current.set(
          target.id,
          computeCloudProfileFingerprint(target)
        );
        setCloudLastSyncedAtMs(res.syncedAtMs);
        setCloudLastDeviceLabel(res.deviceLabel);
        addLog(
          'sync',
          `Cloud Sync: uploaded "${target.label}" to your private cloud.`,
          `ক্লাউড সিঙ্ক: "${target.label}" প্রোফাইলটি ক্লাউডে সংরক্ষণ করা হয়েছে।`,
          target
        );
      } catch (err) {
        console.error('[SlotMasterPro] Single profile cloud sync failed:', err);
        setCloudSyncError(
          lang === 'en' ? 'Could not sync profile to cloud.' : 'প্রোফাইল ক্লাউডে পাঠানো যায়নি।'
        );
      } finally {
        setCloudSyncBusy(false);
      }
    },
    [addLog, cloudSyncUid, lang]
  );

  const handleRemoveProfileFromCloud = useCallback(
    async (profileId: string) => {
      if (!cloudSyncUid) return;
      const target = profilesRef.current.find((p) => p.id === profileId);
      setCloudSyncBusy(true);
      setCloudSyncError(null);
      try {
        await deleteCloudProfileById(cloudSyncUid, profileId);
        // Keep current fingerprint cached so auto-sync does not immediately re-upload unless edited
        if (target && !target.isDemo && target.id !== DEMO_PROFILE_ID) {
          cloudSyncedFingerprintsRef.current.set(
            target.id,
            computeCloudProfileFingerprint(target)
          );
        }
        addLog(
          'sync',
          `Cloud Sync: removed "${target?.label || profileId}" from Cloud (kept locally on this PC).`,
          `ক্লাউড সিঙ্ক: "${target?.label || profileId}" ক্লাউড থেকে সরানো হয়েছে (এই পিসিতে সংরক্ষিত আছে)।`,
          target || {id: 'system', label: 'Cloud Sync'}
        );
      } catch (err) {
        console.error('[SlotMasterPro] Remove profile from cloud failed:', err);
        setCloudSyncError(
          lang === 'en' ? 'Could not remove profile from cloud.' : 'ক্লাউড থেকে প্রোফাইল সরানো যায়নি।'
        );
      } finally {
        setCloudSyncBusy(false);
      }
    },
    [addLog, cloudSyncUid, lang]
  );

  const handlePushEncryptedVaultToCloud = useCallback(async () => {
    if (!cloudSyncUid) return;
    const rawBlob = getRawEncryptedVaultBlob();
    if (!rawBlob) {
      setCloudVaultFeedback({
        ok: false,
        text:
          lang === 'en'
            ? 'Create or unlock your local vault first before pushing.'
            : 'ক্লাউডে পাঠানোর আগে লোকাল ভল্ট তৈরি বা আনলক করুন।',
      });
      return;
    }
    setCloudVaultBusy(true);
    setCloudVaultFeedback(null);
    try {
      const saved = await pushEncryptedVaultToCloud(
        cloudSyncUid,
        rawBlob,
        vaultCredentials.length
      );
      setCloudVaultMeta(saved);
      setCloudVaultFeedback({
        ok: true,
        text:
          lang === 'en'
            ? `Encrypted vault synced from ${saved.sourceDeviceLabel} (zero plaintext uploaded).`
            : `এনক্রিপ্টেড ভল্ট ক্লাউডে সেভ হয়েছে (${saved.sourceDeviceLabel}) — কোনো পিন প্লেইনটেক্সটে যায়নি।`,
      });
      addLog(
        'sync',
        `Encrypted Cloud Vault pushed (${vaultCredentials.length} credential(s), AES-256-GCM ciphertext only).`,
        `এনক্রিপ্টেড ক্লাউড ভল্ট সেভ হয়েছে (${vaultCredentials.length}টি পিন/কার্ড, সম্পূর্ণ এনক্রিপ্টেড)।`,
        {id: 'system', label: 'Cloud Vault'}
      );
    } catch (err) {
      console.error('[SlotMasterPro] Push encrypted cloud vault failed:', err);
      setCloudVaultFeedback({
        ok: false,
        text:
          lang === 'en'
            ? 'Failed to upload encrypted vault to cloud.'
            : 'এনক্রিপ্টেড ভল্ট ক্লাউডে আপলোড করা যায়নি।',
      });
    } finally {
      setCloudVaultBusy(false);
    }
  }, [addLog, cloudSyncUid, lang, vaultCredentials.length]);

  const handlePullEncryptedVaultFromCloud = useCallback(async () => {
    if (!cloudSyncUid) return;
    setCloudVaultBusy(true);
    setCloudVaultFeedback(null);
    try {
      const rec = await fetchUserCloudVault(cloudSyncUid);
      setCloudVaultMeta(rec);
      if (!rec) {
        setCloudVaultFeedback({
          ok: false,
          text:
            lang === 'en'
              ? 'No encrypted vault found in your cloud yet.'
              : 'আপনার ক্লাউডে এখনো কোনো এনক্রিপ্টেড ভল্ট নেই।',
        });
        return;
      }
      restoreRawEncryptedVaultBlob({
        salt: rec.salt,
        iv: rec.iv,
        ciphertext: rec.ciphertext,
        updatedAt: new Date(rec.clientUpdatedAtMs || Date.now()).toISOString(),
      });
      setVaultInitialized(true);
      setVaultUnlocked(false);
      setVaultPassphrase(null);
      setVaultCredentials([]);
      setVaultError(null);
      setCloudVaultFeedback({
        ok: true,
        text:
          lang === 'en'
            ? `Encrypted vault pulled (${rec.credentialCount} item(s)). Enter your Master Passphrase below to unlock.`
            : `ক্লাউড থেকে এনক্রিপ্টেড ভল্ট আনা হয়েছে (${rec.credentialCount}টি পিন/কার্ড)। আনলক করতে নিচে মাস্টার পাসওয়ার্ড দিন।`,
      });
      addLog(
        'sync',
        `Pulled encrypted Cloud Vault from ${rec.sourceDeviceLabel || 'Cloud'} — ready to unlock locally with your passphrase.`,
        `${rec.sourceDeviceLabel || 'ক্লাউড'} থেকে এনক্রিপ্টেড ভল্ট আনা হয়েছে — এখন মাস্টার পাসওয়ার্ড দিয়ে আনলক করুন।`,
        {id: 'system', label: 'Cloud Vault'}
      );
    } catch (err) {
      console.error('[SlotMasterPro] Pull encrypted cloud vault failed:', err);
      setCloudVaultFeedback({
        ok: false,
        text:
          lang === 'en'
            ? 'Could not pull encrypted vault from cloud.'
            : 'ক্লাউড থেকে এনক্রিপ্টেড ভল্ট আনা যায়নি।',
      });
    } finally {
      setCloudVaultBusy(false);
    }
  }, [addLog, cloudSyncUid, lang]);

  const handleDeleteEncryptedCloudVault = useCallback(async () => {
    if (!cloudSyncUid) return;
    setCloudVaultBusy(true);
    setCloudVaultFeedback(null);
    try {
      await deleteUserCloudVault(cloudSyncUid);
      setCloudVaultMeta(null);
      setCloudVaultFeedback({
        ok: true,
        text:
          lang === 'en'
            ? 'Cloud Vault deleted permanently (local PC vault untouched).'
            : 'ক্লাউড ভল্ট মুছে ফেলা হয়েছে (এই পিসির ভল্ট অক্ষত আছে)।',
      });
      addLog(
        'warn',
        'Deleted encrypted Cloud Vault copy (local vault kept intact).',
        'ক্লাউডে থাকা এনক্রিপ্টেড ভল্ট মুছে ফেলা হয়েছে (লোকাল ভল্ট সুরক্ষিত আছে)।',
        {id: 'system', label: 'Cloud Vault'}
      );
    } catch (err) {
      console.error('[SlotMasterPro] Delete encrypted cloud vault failed:', err);
      setCloudVaultFeedback({
        ok: false,
        text:
          lang === 'en'
            ? 'Could not delete cloud vault.'
            : 'ক্লাউড ভল্ট মুছে ফেলা যায়নি।',
      });
    } finally {
      setCloudVaultBusy(false);
    }
  }, [addLog, cloudSyncUid, lang]);

  const localRealProfilesCount = useMemo(
    () => profiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID).length,
    [profiles]
  );

  const cloudSyncedIds = useMemo(
    () => cloudProfiles.map((c) => c.id),
    [cloudProfiles]
  );

  const cloudSyncProps = useMemo(
    () => ({
      enabled: cloudAutoSync,
      canSync: canUseCloudProfileSync,
      userEmail: authUser?.email || null,
      cloudCount: cloudProfiles.length,
      localRealCount: localRealProfilesCount,
      cloudSyncedIds,
      busy: cloudSyncBusy,
      lastSyncedAtMs: cloudLastSyncedAtMs,
      lastDeviceLabel: cloudLastDeviceLabel,
      error: cloudSyncError,
      onToggleAutoSync: handleToggleCloudAutoSync,
      onPushAll: () => {
        void handlePushAllProfilesToCloud();
      },
      onPullNow: () => {
        void handlePullProfilesFromCloud();
      },
      onSyncProfile: (profileId: string) => {
        void handleSyncSingleProfileToCloud(profileId);
      },
      onRemoveProfileFromCloud: (profileId: string) => {
        void handleRemoveProfileFromCloud(profileId);
      },
    }),
    [
      authUser?.email,
      canUseCloudProfileSync,
      cloudAutoSync,
      cloudLastDeviceLabel,
      cloudLastSyncedAtMs,
      cloudProfiles.length,
      cloudSyncBusy,
      cloudSyncError,
      cloudSyncedIds,
      handlePullProfilesFromCloud,
      handlePushAllProfilesToCloud,
      handleRemoveProfileFromCloud,
      handleSyncSingleProfileToCloud,
      handleToggleCloudAutoSync,
      localRealProfilesCount,
    ]
  );

  const vaultCloudSyncProps = useMemo(
    () => ({
      canSync: canUseCloudProfileSync,
      userEmail: authUser?.email || null,
      hasCloudVault: Boolean(cloudVaultMeta),
      cloudCredentialCount: cloudVaultMeta?.credentialCount ?? 0,
      cloudUpdatedAtMs: cloudVaultMeta?.clientUpdatedAtMs ?? null,
      cloudDeviceLabel: cloudVaultMeta?.sourceDeviceLabel || '',
      busy: cloudVaultBusy,
      feedback: cloudVaultFeedback,
      onPushVault: () => {
        void handlePushEncryptedVaultToCloud();
      },
      onPullVault: () => {
        void handlePullEncryptedVaultFromCloud();
      },
      onDeleteCloudVault: () => {
        void handleDeleteEncryptedCloudVault();
      },
    }),
    [
      authUser?.email,
      canUseCloudProfileSync,
      cloudVaultBusy,
      cloudVaultFeedback,
      cloudVaultMeta,
      handleDeleteEncryptedCloudVault,
      handlePullEncryptedVaultFromCloud,
      handlePushEncryptedVaultToCloud,
    ]
  );

  const handleAcknowledgeAppVersion = useCallback(() => {
    saveLastSeenAppVersion(activeAppVersion);
    setLastSeenAppVersion(activeAppVersion);
  }, [activeAppVersion]);

  const handleApplyVersionUpdate = useCallback(() => {
    saveLastSeenAppVersion(activeAppVersion);
    setLastSeenAppVersion(activeAppVersion);
    if (typeof window !== 'undefined' && !isExtMode) {
      window.location.reload();
    }
  }, [activeAppVersion, isExtMode]);

  if (mobileSenderMode) {
    return (
      <Suspense fallback={tabFallback}>
        <MobileOtpSender
          initialPairingCode={urlPairingCode || activeProfile.androidPairingCode}
          lang={lang}
          appVersion={activeAppVersion}
          onExit={() => {
            setMobileSenderMode(false);
            if (typeof window !== 'undefined' && window.location.search.includes('mode=mobile-sender')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
      </Suspense>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#060C16] text-slate-700 dark:text-slate-200 p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-9 w-9 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <p className="text-xs font-semibold">
            {lang === 'en'
              ? 'Verifying subscription access...'
              : 'সাবস্ক্রিপশন অ্যাক্সেস যাচাই হচ্ছে...'}
          </p>
        </div>
      </div>
    );
  }

  if (!hasSubscriptionAccess) {
    return (
      <Suspense fallback={tabFallback}>
        <SubscriptionGate
          lang={lang}
          appVersion={activeAppVersion}
          lastSeenVersion={lastSeenAppVersion}
          onAcknowledgeVersion={handleAcknowledgeAppVersion}
          onLangChange={setLang}
          theme={theme}
          onThemeToggle={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          isExtensionMode={isExtMode}
          user={authUser}
          subscription={userSubscription}
          config={subConfig}
          onRefreshStatus={() => setSubRefreshNonce((n) => n + 1)}
          onExtPassVerified={(verified) => {
            setExtPassInfo(verified);
          }}
        />
      </Suspense>
    );
  }

  if (sessionBlock && !isAdminUser) {
    return (
      <SessionLimitOverlay
        lang={lang}
        appVersion={activeAppVersion}
        block={sessionBlock}
        userEmail={activeIdentityEmail}
        whatsappNumber={subConfig.whatsappNumber}
        onTakeOverTab={() => {
          localTabGuardRef.current?.claimTakeover();
          void claimActiveSessionLease({
            user: hasVerifiedAuthUser ? authUser : null,
            passToken: !hasVerifiedAuthUser && isExtMode ? extPassInfo?.token || null : null,
            deviceId: browserDeviceId,
            deviceLabel: browserDeviceLabel,
            tabSessionId,
            forceTakeover: true,
          })
            .then((res) => {
              if (res.ok) {
                setSessionBlock(null);
                setSessionCheckNonce((n) => n + 1);
              } else if (
                res.code === 'BROWSER_LOCKED_OTHER_DEVICE' ||
                res.code === 'BROWSER_LIMIT_EXCEEDED' ||
                res.code === 'TAB_LIMIT_EXCEEDED'
              ) {
                setSessionBlock({
                  reason: res.code,
                  boundDeviceLabel: res.boundDeviceLabel,
                  activeBrowsers: res.activeBrowsers,
                  maxBrowsers: res.maxBrowsers ?? effectiveQuotas.maxBrowsers,
                  activeTabs: res.activeTabs,
                  maxTabs: res.maxTabs ?? effectiveQuotas.maxTabs,
                });
              }
            })
            .catch(() => {
              setSessionBlock(null);
            });
        }}
        onRetryCheck={() => {
          setSubRefreshNonce((n) => n + 1);
          setSessionCheckNonce((n) => n + 1);
        }}
        onSignOut={handleGlobalSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070E17] dark:text-slate-100 transition-colors duration-200">
      <ExtensionHeader
        activeTab={activeTab}
        onTabChange={handleNavigateTab}
        lang={lang}
        appVersion={activeAppVersion}
        onLangChange={setLang}
        theme={theme}
        onThemeToggle={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        onSelectProfile={setActiveProfileId}
        appEnabled={appEnabled}
        onToggleAppEnabled={() => handleSetAppEnabled(!appEnabled)}
        updateAvailable={Boolean(extUpdateInfo?.updateAvailable || hasAppVersionUpdate)}
        isAdmin={isAdminUser}
        isExtensionMode={isExtMode}
        pendingRequestCount={adminPendingRequestCount}
        userEmail={activeIdentityEmail}
        {...(() => {
          if (isAdminUser) {
            return {
              panelStatusTone: 'admin' as const,
              panelStatusLabelEn: 'Admin Panel',
              panelStatusLabelBn: 'অ্যাডমিন প্যানেল',
              panelStatusDetailEn: 'Active',
              panelStatusDetailBn: 'সক্রিয়',
            };
          }
          const expMs = Number(userSubscription?.expiresAtMs || extPassInfo?.expiresAtMs || 0);
          const daysLeft = expMs > accessClockMs ? Math.ceil((expMs - accessClockMs) / 86_400_000) : 0;
          if (hasValidExtPass && !hasVerifiedAuthUser) {
            return {
              panelStatusTone: 'active' as const,
              panelStatusLabelEn: 'Ext Pass Panel',
              panelStatusLabelBn: 'এক্সটেনশন পাস',
              panelStatusDetailEn: daysLeft > 0 ? `Active (${daysLeft}d)` : 'Active',
              panelStatusDetailBn: daysLeft > 0 ? `সক্রিয় (${daysLeft} দিন)` : 'সক্রিয়',
            };
          }
          if (
            userSubscription?.status === 'suspended' ||
            userSubscription?.status === 'expired' ||
            (expMs > 0 && expMs <= accessClockMs)
          ) {
            return {
              panelStatusTone: 'expired' as const,
              panelStatusLabelEn: 'User Panel',
              panelStatusLabelBn: 'ইউজার প্যানেল',
              panelStatusDetailEn: userSubscription?.status === 'suspended' ? 'Suspended' : 'Expired',
              panelStatusDetailBn: userSubscription?.status === 'suspended' ? 'স্থগিত' : 'মেয়াদ শেষ',
            };
          }
          if (hasVerifiedAuthUser && !hasSubscriptionAccess) {
            return {
              panelStatusTone: 'pending' as const,
              panelStatusLabelEn: 'User Panel',
              panelStatusLabelBn: 'ইউজার প্যানেল',
              panelStatusDetailEn: 'Pending',
              panelStatusDetailBn: 'অনুমোদনের অপেক্ষায়',
            };
          }
          if (hasSubscriptionAccess) {
            return {
              panelStatusTone: 'active' as const,
              panelStatusLabelEn: 'User Panel',
              panelStatusLabelBn: 'ইউজার প্যানেল',
              panelStatusDetailEn: daysLeft > 0 ? `Active (${daysLeft}d)` : 'Active',
              panelStatusDetailBn: daysLeft > 0 ? `সক্রিয় (${daysLeft} দিন)` : 'সক্রিয়',
            };
          }
          return {
            panelStatusTone: 'demo' as const,
            panelStatusLabelEn: 'Demo Panel',
            panelStatusLabelBn: 'ডেমো প্যানেল',
            panelStatusDetailEn: 'Active',
            panelStatusDetailBn: 'চালু',
          };
        })()}
        onSignOut={handleGlobalSignOut}
        audio={audio}
        onAudioChange={setAudio}
        onOpenAudioSettings={() => setAudioPanelOpen(true)}
        onOpenExtensionUpdater={() => {
          setQuickUpdaterOpen(true);
        }}
        aboveProfileBar={
          activeTab === 'run' ? (
            <>
              <LiveTabStageTrackerBar
                lang={lang}
                liveTabStages={liveTabStages}
                onFocusLiveTab={(tabId) => focusExtTab(tabId)}
                onReloadLiveTab={(tabId) => {
                  const ok = reloadExtTab(tabId);
                  if (ok) {
                    addLog(
                      'info',
                      `Reloaded frozen/stale IVAC tab #${tabId} for recovery.`,
                      `ফ্রিজ হওয়া IVAC ট্যাব #${tabId} রিকভারির জন্য রিলোড করা হয়েছে।`
                    );
                  }
                }}
              />
              <div className="border-b border-slate-200/90 dark:border-slate-800/80 bg-white/95 dark:bg-[#08101C]">
                <div className="mx-auto max-w-7xl px-4 md:px-6 py-2">
                  <LiveServerStatusStrip
                    lang={lang}
                    serverSync={serverSync}
                    liveTabStages={liveTabStages}
                    onCheckLiveDateServer={handleCheckRealDateServer}
                  />
                </div>
              </div>
            </>
          ) : undefined
        }
      />

      {/* Global Version Update Notification Banner — Visible on ALL Panels */}
      <VersionUpdateBanner
        lang={lang}
        previousVersion={lastSeenAppVersion}
        activeVersion={activeAppVersion}
        releaseNoteEn={subConfig.releaseNoteEn}
        releaseNoteBn={subConfig.releaseNoteBn}
        extUpdateAvailable={Boolean(extUpdateInfo?.updateAvailable)}
        isExtensionMode={isExtMode}
        onAcknowledge={handleAcknowledgeAppVersion}
        onApplyAndReload={handleApplyVersionUpdate}
        onOpenExtensionUpdater={() => {
          setQuickUpdaterOpen(true);
        }}
      />

      {/* Global Live Admin Broadcast Notice Banner */}
      <LiveBroadcastBanner
        lang={lang}
        active={Boolean(subConfig.broadcastActive)}
        level={subConfig.broadcastLevel || 'info'}
        titleEn={subConfig.broadcastTitleEn || ''}
        titleBn={subConfig.broadcastTitleBn || ''}
        messageEn={subConfig.broadcastMessageEn || ''}
        messageBn={subConfig.broadcastMessageBn || ''}
        updatedAtMs={subConfig.broadcastUpdatedAtMs || 0}
      />

      {/* Remote Logout Notice Banner (if triggered) */}
      {remoteLogoutNotice && (
        <div className="bg-rose-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{remoteLogoutNotice}</span>
          <button
            type="button"
            onClick={() => setRemoteLogoutNotice(null)}
            className="underline cursor-pointer shrink-0"
          >
            {lang === 'en' ? 'Dismiss' : 'বন্ধ করুন'}
          </button>
        </div>
      )}

      {/* 3-Day Auto-Expiry Renewal Reminder Banner */}
      {hasSubscriptionAccess && !isAdminUser && (
        <ExpiryRenewalBanner
          lang={lang}
          subscription={userSubscription}
          isAdmin={isAdminUser}
          nowMs={accessClockMs}
          hasPendingRenewal={mySubscriptionRequests.some(
            (r) =>
              r.status === 'pending' &&
              (!r.requestType || r.requestType === 'payment')
          )}
          onOpenRenewModal={() => setRenewalModalOpen(true)}
        />
      )}

      {/* Universal Copyable OTP Receive Webhook Link — Visible on ALL Panels */}
      <OtpReceiveLinkBar
        lang={lang}
        pairingCode={activeProfile.androidPairingCode}
        profileLabel={activeProfile.label}
        latestOtp={otpEvents[0] || null}
        onLog={(level, en, bn) => addLog(level, en, bn)}
      />

      {/* Run Menu: Full Profile Cards (Photo, Tab, Edit, Rotate, Failover, Sign-In · Password · OTP) directly ABOVE Slot Monitor banner */}
      {activeTab === 'run' && (
        <QuickSignInOtpCard
          lang={lang}
          profiles={profiles}
          activeProfile={activeProfile}
          profileStates={profileStates}
          selectedProfileIds={selectedProfileIds}
          boundTabs={boundTabs}
          serverSync={serverSync}
          vaultCredentials={vaultCredentials}
          liveOtpTimer={liveOtpTimer}
          otpTimerNow={otpTimerNow}
          onSelectProfile={setActiveProfileId}
          onToggleSelectProfile={handleToggleSelectProfile}
          onLaunchProfileTab={handleLaunchProfileTab}
          onEditProfile={handleEditProfile}
          onOpenCookiesSettings={(profileId) => {
            setActiveProfileId(profileId);
            setActiveTab('settings');
            setSettingsSubTab('general');
            window.setTimeout(() => {
              document.getElementById('session-cookies-section')?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              });
            }, 140);
          }}
          onOpenVault={() => setActiveTab('vault')}
          onAddProfile={handleAddProfile}
          onUpdateProfileCredentials={handleUpdateProfileCredentials}
          onUpdateProfileOtp={handleUpdateProfileOtp}
          onResendProfileOtp={handleResendProfileOtp}
          onHitProfileSignIn={handleHitProfileSignIn}
          onStartProfile={handleStartProfileById}
          onPauseResumeProfile={handlePauseResumeProfileById}
          onStopProfile={handleStopProfileById}
          onConfirmPaymentForProfile={(profileId) => handleConfirmPayment(profileId)}
          onDownloadSlip={handleDownloadSlip}
          onPrintSlip={handlePrintSlip}
          onShareSlip={handleShareSlip}
        />
      )}

      {/* Slot Open & Live Date Server Notification at the VERY TOP */}
      <TopSlotOpenBanner
        lang={lang}
        activeTab={activeTab}
        serverSync={serverSync}
        profiles={profiles}
        profileStates={profileStates}
        selectedProfileIds={selectedProfileIds}
        sirenActive={sirenActive}
        audioEnabled={audio.enabled}
        audioVolume={audio.volume}
        onStopSiren={handleStopEmergencySiren}
        onCheckLiveDateServer={handleCheckRealDateServer}
        onStartSelected={() => handleStartSelected()}
        onOpenSlotProfile={(profileId) => {
          setActiveProfileId(profileId);
          setActiveTab('run');
          window.setTimeout(() => {
            document.getElementById('slot-payment-panel')?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            });
          }, 120);
        }}
      />

      {/* Live Passport / DOB Mismatch Top Blocker Banner — 1-Click Fix from PDF or Failover */}
      <LiveIdentityMismatchBanner
        lang={lang}
        alert={liveIdentityMismatchAlert}
        canFixFromPdf={Boolean(
          liveIdentityMismatchAlert?.profileId &&
            (() => {
              const p = profiles.find((x) => x.id === liveIdentityMismatchAlert.profileId);
              return Boolean(p && (p.webfiles?.[0]?.extractedApplicant || p.extractedApplicant));
            })()
        )}
        hasFailoverCandidate={
          profiles.filter(
            (p) =>
              !p.isDemo &&
              p.id !== DEMO_PROFILE_ID &&
              p.id !== liveIdentityMismatchAlert?.profileId &&
              p.preferredDates.length > 0 &&
              !p.lastConfirmed
          ).length > 0
        }
        onFixFromPdfAndResume={handleFixIdentityFromPdfAndResume}
        onFailoverNow={() => {
          setLiveIdentityMismatchAlert(null);
          handleRotateFailoverNow();
        }}
        onEditProfile={(pid) => {
          setActiveProfileId(pid);
          setActiveTab('profiles');
        }}
        onFocusTab={(tabId) => focusExtTab(tabId)}
        onDismiss={() => setLiveIdentityMismatchAlert(null)}
      />

      {/* Instant Payment Fail / Timeout Alert Banner — Visible on ALL Tabs */}
      {livePaymentFailAlert?.active && (
        <div
          role="alert"
          className="border-b-2 border-rose-500 bg-rose-600 text-white px-4 py-2.5 shadow-md"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 shrink-0 font-black">
                !
              </span>
              <div className="min-w-0">
                <div className="font-extrabold tracking-tight flex flex-wrap items-center gap-1.5">
                  <span>
                    {lang === 'en'
                      ? `Payment ${livePaymentFailAlert.reason === 'timeout' ? 'Timed Out' : 'Failed'} (${livePaymentFailAlert.provider})`
                      : `পেমেন্ট ${livePaymentFailAlert.reason === 'timeout' ? 'টাইমআউট' : 'ফেইল হয়েছে'} (${livePaymentFailAlert.provider})`}
                  </span>
                  {livePaymentFailAlert.profileLabel && (
                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                      {livePaymentFailAlert.profileLabel}
                    </span>
                  )}
                  {livePaymentFailAlert.autoRetrying && (
                    <span className="rounded bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-black">
                      {lang === 'en'
                        ? `Auto-retrying ${livePaymentFailAlert.retryAttempt || 1}/${livePaymentFailAlert.maxRetries || 3}`
                        : `অটো-রিট্রাই ${livePaymentFailAlert.retryAttempt || 1}/${livePaymentFailAlert.maxRetries || 3}`}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-rose-100 truncate">
                  {livePaymentFailAlert.message}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (livePaymentFailAlert.tabId > 0) {
                    focusExtTab(livePaymentFailAlert.tabId);
                  }
                  if (livePaymentFailAlert.profileId && paymentUrlsByProfile[livePaymentFailAlert.profileId]) {
                    handleReopenPaymentLink(livePaymentFailAlert.profileId);
                  } else if (livePaymentFailAlert.url) {
                    openSafeExternalUrl(livePaymentFailAlert.url);
                  } else {
                    void handleRestoreAndRetryPayment();
                  }
                }}
                className="rounded-md bg-white text-rose-700 hover:bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
              >
                {lang === 'en' ? 'Retry Payment' : 'আবার পেমেন্ট'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLivePaymentFailAlert(null);
                  clearExtPaymentFailAlert();
                }}
                className="rounded-md bg-rose-700 hover:bg-rose-800 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
              >
                {lang === 'en' ? 'Dismiss' : 'বন্ধ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Instant Payment Link Found Notification Banner — Visible on ALL Tabs */}
      {livePaymentLinkAlert?.active && livePaymentLinkAlert.url && (
        <div
          role="alert"
          className="border-b-2 border-emerald-500 bg-emerald-600 text-white px-4 py-2.5 shadow-md"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 shrink-0 animate-pulse">
                <CreditCard className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="font-extrabold flex flex-wrap items-center gap-1.5">
                  <span>
                    {lang === 'en'
                      ? `Payment Link Found (${livePaymentLinkAlert.provider})!`
                      : `পেমেন্ট লিংক পাওয়া গেছে (${livePaymentLinkAlert.provider})!`}
                  </span>
                  {(livePaymentLinkAlert.applicantName || livePaymentLinkAlert.profileLabel) && (
                    <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[11px]">
                      {livePaymentLinkAlert.applicantName || livePaymentLinkAlert.profileLabel}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-emerald-100 font-mono truncate max-w-[380px] sm:max-w-[540px]">
                  {livePaymentLinkAlert.url}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (livePaymentLinkAlert.tabId > 0) {
                    focusExtTab(livePaymentLinkAlert.tabId);
                  } else {
                    openSafeExternalUrl(livePaymentLinkAlert.url);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-emerald-900 hover:bg-emerald-50 px-3 py-1.5 text-xs font-extrabold cursor-pointer shadow-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Open Payment' : 'পেমেন্ট খুলুন'}</span>
              </button>
              <button
                type="button"
                disabled={restoringPaymentSession}
                onClick={() => {
                  void handleRestoreAndRetryPayment();
                }}
                title={
                  lang === 'en'
                    ? 'Restore saved session cookies and retry payment page if loading failed'
                    : 'পেমেন্ট লোড না হলে সংরক্ষিত কুকি বসিয়ে আবার রিট্রাই করুন'
                }
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 px-2.5 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer shadow-xs"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${restoringPaymentSession ? 'animate-spin' : ''}`} />
                <span>
                  {lang === 'en' ? 'Restore Cookies & Retry' : 'কুকি দিয়ে রিট্রাই'}
                </span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(livePaymentLinkAlert.url);
                    setCopiedPayLink(true);
                    window.setTimeout(() => setCopiedPayLink(false), 1800);
                  } catch {
                    // ignore clipboard errors
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>
                  {copiedPayLink
                    ? lang === 'en'
                      ? 'Copied!'
                      : 'কপি হয়েছে!'
                    : lang === 'en'
                    ? 'Copy Link'
                    : 'লিংক কপি'}
                </span>
              </button>
              {(() => {
                const matchedProf = profiles.find(
                  (p) => p.id === livePaymentLinkAlert.profileId
                );
                const refOrTrx = extractPaymentRefFromUrl(
                  livePaymentLinkAlert.url,
                  matchedProf?.lastConfirmed?.refId ||
                    matchedProf?.extractedApplicant?.bgdrNo ||
                    ''
                );
                if (!refOrTrx) return null;
                return (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(refOrTrx);
                        setCopiedPayRef(true);
                        window.setTimeout(() => setCopiedPayRef(false), 1800);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    title={refOrTrx}
                    className="inline-flex items-center gap-1 rounded-lg bg-black/20 hover:bg-black/30 px-2.5 py-1.5 text-xs font-mono font-bold text-white cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {copiedPayRef
                        ? lang === 'en'
                          ? 'Ref Copied!'
                          : 'ID কপি!'
                        : lang === 'en'
                        ? `Ref: ${refOrTrx.slice(0, 12)}`
                        : `ID: ${refOrTrx.slice(0, 12)}`}
                    </span>
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => {
                  setLivePaymentLinkAlert(null);
                  clearExtPaymentLinkAlert();
                }}
                aria-label={lang === 'en' ? 'Dismiss payment link alert' : 'বন্ধ করুন'}
                className="inline-flex items-center justify-center rounded-lg bg-black/20 hover:bg-black/35 p-1.5 text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Master App OFF Status Banner */}
      {!appEnabled && (
        <div className="bg-rose-500/12 border-b border-rose-500/30 px-4 py-2.5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-medium text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2">
              <Power className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>
                {lang === 'en'
                  ? 'Application is switched OFF. Automation, schedule timer, and live OTP/date polling are paused. All saved data remains safe.'
                  : 'এ্যাপ্লিকেশন বন্ধ আছে। অটোমেশন, শিডিউল টাইমার ও লাইভ OTP/ডেট সিঙ্ক স্থগিত রাখা হয়েছে। আপনার সব সেভ করা তথ্য নিরাপদ আছে।'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleSetAppEnabled(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Power className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Turn ON' : 'চালু করুন'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Offline Banner when disconnected */}
      {!isOnline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
          {t.offlineNotice}
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 md:px-6 py-6 md:py-8">
        {activeTab === 'subscription' && (
          <Suspense fallback={tabFallback}>
            <SubscriptionAdminPanel
              lang={lang}
              appVersion={activeAppVersion}
              isExtensionMode={isExtMode}
              user={authUser}
              isAdmin={isAdminUser}
              subscription={userSubscription}
              extPassInfo={extPassInfo}
              config={subConfig}
              onConfigUpdated={setSubConfig}
              onRefreshStatus={() => setSubRefreshNonce((n) => n + 1)}
              onClearExtPass={() => {
                setExtPassInfo(null);
              }}
              onLog={(level, en, bn) => addLog(level, en, bn)}
            />
          </Suspense>
        )}

        {activeTab === 'run' && (
          <RunConsole
            lang={lang}
            profiles={profiles}
            activeProfile={activeProfile}
            demoProfile={demoProfile}
            profileStates={profileStates}
            selectedProfileIds={selectedProfileIds}
            serverSync={serverSync}
            logs={logs}
            linkedCredential={linkedCredential}
            onSelectProfile={setActiveProfileId}
            onToggleSelectProfile={handleToggleSelectProfile}
            onSelectAllProfiles={handleSelectAllProfiles}
            onSelectVipProfiles={() => {
              const vipIds = profiles
                .filter(
                  (p) =>
                    !p.isDemo &&
                    p.id !== DEMO_PROFILE_ID &&
                    (p.priorityTag === 'urgent' || p.priorityTag === 'medical')
                )
                .map((p) => p.id);
              if (vipIds.length === 0) return;
              setSelectedProfileIds(vipIds);
              addLog(
                'info',
                `Selected ${vipIds.length} VIP/medical profile(s).`,
                `${vipIds.length}টি VIP/মেডিকেল প্রোফাইল নির্বাচন করা হয়েছে।`,
                {id: 'system', label: 'VIP Queue'}
              );
            }}
            onClearSelectedProfiles={handleClearSelectedProfiles}
            onStartSelected={(bypass?: boolean, overrideIds?: string[]) =>
              handleStartSelected(overrideIds, Boolean(bypass))
            }
            onPauseSelected={handlePauseSelected}
            onStopSelected={handleStopSelected}
            onPauseAllRunning={handlePauseAllRunning}
            onRetryAllStuck={handleRetryAllStuckProfiles}
            stuckProfileCount={
              profiles.filter((p) => {
                if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
                const st = profileStates[p.id]?.status;
                return st === 'paused' || st === 'stopped';
              }).length
            }
            backgroundOtpBanner={backgroundOtpBanner}
            onDismissBackgroundOtpBanner={() => setBackgroundOtpBanner(null)}
            onSelectBackgroundOtpProfile={(pid) => {
              setActiveProfileId(pid);
              setBackgroundOtpBanner(null);
            }}
            onStopAllRunning={handleStopAllRunning}
            onStartProfile={handleStartProfileById}
            onPauseResumeProfile={handlePauseResumeProfileById}
            onStopProfile={handleStopProfileById}
            onDownloadSlip={handleDownloadSlip}
            onPrintSlip={handlePrintSlip}
            onShareSlip={handleShareSlip}
            onAddProfile={handleAddProfile}
            onSimulateServerUpdate={handleSimulateServerUpdate}
            onCheckLiveDateServer={handleCheckRealDateServer}
            onUpdateProfileCredentials={handleUpdateProfileCredentials}
            onUpdateProfileOtp={handleUpdateProfileOtp}
            onHitProfileSignIn={handleHitProfileSignIn}
            onHitSelectedSignIn={handleHitSelectedSignIn}
            onResendProfileOtp={handleResendProfileOtp}
            liveOtpTimer={liveOtpTimer}
            otpTimerNow={otpTimerNow}
            onTriggerOtpAlert={() => {
              triggerOtpAlert(undefined, 'login', demoProfile);
              setActiveProfileId(demoProfile.id);
            }}
            onTriggerSlotFound={(dateOverride, timeSlotOverride) => {
              triggerSlotFound(dateOverride, demoProfile, timeSlotOverride);
              setActiveProfileId(demoProfile.id);
            }}
            onTestConfirmPayment={() => {
              handleConfirmPayment(demoProfile.id);
              setActiveProfileId(demoProfile.id);
            }}
            onProceedToPayment={() => {
              updateProfileState(activeProfile.id, (prev) => ({
                ...prev,
                stage: 'payment',
                paymentStep: 'awaiting_method',
              }));
              addLog(
                'payment',
                'Opened payment gateway checkout step.',
                'পেমেন্ট গেটওয়ে চেকআউট ধাপে যাওয়া হয়েছে।'
              );
            }}
            onAutoFillPaymentPin={() => {
              updateProfileState(activeProfile.id, (prev) => ({
                ...prev,
                paymentStep: 'pin_filled',
              }));
              addLog(
                'payment',
                linkedCredential
                  ? `Auto-filled masked PIN from vault (${linkedCredential.label}).`
                  : 'Simulated PIN auto-fill (link a saved credential in Vault for live use).',
                linkedCredential
                  ? `ভল্ট থেকে সেভ করা পিন অটো-ফিলাপ হয়েছে (${linkedCredential.label})।`
                  : 'পিন অটো-ফিলাপ হয়েছে (বাস্তব ব্যবহারের জন্য ভল্টে পিন সেভ করুন)।'
              );
            }}
            onAutoFillPaymentOtp={() => {
              if (activeProfile.isDemo || activeProfile.id === DEMO_PROFILE_ID) {
                triggerOtpAlert(undefined, 'payment', demoProfile);
              } else {
                addLog(
                  'info',
                  'Waiting for real payment SMS OTP from Android Bridge (demo OTP disabled for original profiles).',
                  'অরজিনাল প্রোফাইলে ডেমো OTP বন্ধ — Android Bridge থেকে আসল পেমেন্ট SMS OTP আসার সাথে সাথে অটো বসবে।',
                  activeProfile
                );
              }
            }}
            onConfirmPayment={() => handleConfirmPayment()}
            onConfirmPaymentForProfile={(profileId) => handleConfirmPayment(profileId)}
            onExpressAutoFillPayment={() => {
              const target = activeProfileRef.current;
              updateProfileState(target.id, (prev) => ({
                ...prev,
                stage: 'payment',
                paymentStep: 'pin_filled',
              }));
              if (target.isDemo || target.id === DEMO_PROFILE_ID) {
                triggerOtpAlert(undefined, 'payment', demoProfile);
              }
              addLog(
                'payment',
                linkedCredential
                  ? `Express Fast-Pay ready: opened checkout & auto-filled PIN (${linkedCredential.label}).`
                  : 'Express Fast-Pay ready: opened checkout & waiting for live payment OTP.',
                linkedCredential
                  ? `এক্সপ্রেস ফাস্ট-পে প্রস্তুত: চেকআউট ওপেন ও ভল্ট পিন (${linkedCredential.label}) অটো-ফিলাপ হয়েছে।`
                  : 'এক্সপ্রেস ফাস্ট-পে প্রস্তুত: চেকআউট ওপেন হয়েছে, পেমেন্ট OTP-এর জন্য অপেক্ষা করছে।',
                target
              );
            }}
            onClearLogs={() => setLogs([])}
            onEditProfile={handleEditProfile}
            onOpenVault={() => setActiveTab('vault')}
            consoleViewMode={consoleViewMode}
            onConsoleViewModeChange={setConsoleViewMode}
            smartRetry={smartRetry}
            onSelectRetryPreset={handleSelectRetryPreset}
            onToggleAutoCooldown={handleToggleAutoCooldown}
            onCancelCooldown={handleCancelCooldown}
            boundTabs={boundTabs}
            onLaunchProfileTab={handleLaunchProfileTab}
            vaultCredentials={vaultCredentials}
            vaultUnlocked={vaultUnlocked}
            onOpenCookiesSettings={(profileId) => {
              setActiveProfileId(profileId);
              setActiveTab('settings');
              setSettingsSubTab('general');
              window.setTimeout(() => {
                document.getElementById('session-cookies-section')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }, 140);
            }}
            schedule={schedule}
            onScheduleChange={setSchedule}
            audioEnabled={audio.enabled}
            onToggleAudioMute={handleToggleQuickAudioMute}
            bookingHistory={bookingHistory}
            onUpdateBookingRecord={handleUpdateBookingRecord}
            onDeleteBookingRecord={handleDeleteBookingRecord}
            onClearBookingHistory={handleClearBookingHistory}
            onRetrySlipBackup={handleRetrySlipBackup}
            onOpenBackup={() => setBackupPanelOpen(true)}
            sirenActive={sirenActive}
            onStopSiren={handleStopEmergencySiren}
            liveTabStages={liveTabStages}
            liveCaptchaAlert={liveCaptchaAlert}
            liveSessionLogoutAlert={liveSessionLogoutAlert}
            onFocusLiveTab={(tabId) => focusExtTab(tabId)}
            onReloadLiveTab={(tabId) => {
              const ok = reloadExtTab(tabId);
              if (ok) {
                addLog(
                  'info',
                  `Reloaded frozen/stale IVAC tab #${tabId} for recovery.`,
                  `ফ্রিজ হওয়া IVAC ট্যাব #${tabId} রিকভারির জন্য রিলোড করা হয়েছে।`
                );
              }
            }}
            tabWatchdogConfig={tabWatchdogConfig}
            tabWatchdogState={tabWatchdogState}
            tabWatchdogEvents={tabWatchdogEvents}
            onTabWatchdogConfigChange={(next) => {
              const safe = sanitizeWatchdogConfig(next);
              setTabWatchdogConfig(safe);
              try {
                window.localStorage.setItem(WATCHDOG_CONFIG_STORAGE_KEY, JSON.stringify(safe));
              } catch {
                // ignore storage errors
              }
              setExtTabWatchdogConfig(safe);
            }}
            onTabWatchdogScanNow={() => {
              runExtTabWatchdogNow();
              addLog(
                'info',
                'Triggered immediate browser tab recovery watchdog scan.',
                'ফ্রিজ/ক্র্যাশ হওয়া ট্যাব শনাক্ত করতে তাৎক্ষণিক ওয়াচডগ স্ক্যান চালু হয়েছে।'
              );
            }}
            onTabWatchdogClearEvents={() => {
              setTabWatchdogEvents([]);
              clearExtTabWatchdogEvents();
            }}
            onDismissCaptchaAlert={() => {
              setLiveCaptchaAlert(null);
              clearExtCaptchaAlert();
            }}
            onDismissSessionLogoutAlert={() => {
              setLiveSessionLogoutAlert(null);
              clearExtSessionLogoutAlert();
            }}
            dropFocusMode={dropFocusMode}
            onToggleDropFocusMode={() => setDropFocusMode((prev) => !prev)}
            staggerApplied={antiBlockStaggerApplied}
            onApplyAntiBlockStagger={handleApplyAntiBlockStagger}
            deviceHeartbeats={deviceHeartbeats}
            delayedOtpAlert={delayedOtpAlert}
            otpQueue={otpQueue}
            simFilter={simFilter}
            strictSimOnly={strictSimOnly}
            onSimFilterChange={setSimFilter}
            onStrictSimOnlyChange={setStrictSimOnly}
            onWarmUpTabs={() => {
              const selected = profiles.filter((p) => !p.isDemo && selectedProfileIds.includes(p.id));
              const targets = selected.length > 0 ? selected : profiles.filter((p) => !p.isDemo).slice(0, 4);
              for (const target of targets) {
                handleLaunchProfileTab(target);
              }
              addLog(
                'info',
                `Warmed up ${targets.length} IVAC tab(s) ahead of slot drop.`,
                `স্লট ড্রপের আগে ${targets.length}টি IVAC ট্যাব ওয়ার্ম-আপ করা হয়েছে।`
              );
            }}
            onSendDelayedOtpTelegramAlert={handleSendDelayedOtpTelegramAlert}
            slotDropHistory={slotDropHistory}
            onLogManualSlotOpening={(missionName, centerName, dateCount) => {
              recordSlotDropHistory(missionName, centerName, [], 'manual', dateCount);
              addLog(
                'slot',
                `Logged manual slot opening for ${centerName} (${missionName}).`,
                `${centerName} (${missionName})-এ ম্যানুয়াল স্লট ওপেন রেকর্ড করা হয়েছে।`
              );
            }}
            onClearSlotDropHistory={() => setSlotDropHistory([])}
            operators={operators}
            activeOperator={activeOperator}
            onSelectActiveOperator={setActiveOperator}
            onAddOperator={handleAddOperator}
            onRemoveOperator={handleRemoveOperator}
            failoverHistory={failoverHistory}
            onRotateFailoverNow={handleRotateFailoverNow}
            slotLockConfig={slotLockConfig}
            liveSlotLockHold={liveSlotLockHold}
            paymentRecoverySnapshot={paymentRecoverySnapshot}
            paymentUrlsByProfile={paymentUrlsByProfile}
            onReopenPaymentLink={handleReopenPaymentLink}
            onQuickUpdateMeta={(profileId, patch) => {
              const target = profilesRef.current.find((p) => p.id === profileId);
              if (!target) return;
              updateProfile({
                ...target,
                assignedOperator: patch.assignedOperator ?? target.assignedOperator,
                portalUserNote: patch.portalUserNote ?? target.portalUserNote,
              });
              addLog(
                'info',
                `Updated tag/note for "${target.label}".`,
                `"${target.label}"-এর এজেন্ট ট্যাগ/নোট সেভ করা হয়েছে।`,
                {id: target.id, label: target.label}
              );
            }}
            onCheckAllSessions={() => {
              const runAudit = (tabs: typeof liveTabStagesRef.current) => {
                const nowMs = Date.now();
                const real = profilesRef.current.filter((p) => !p.isDemo);
                let okCount = 0;
                let expiringCount = 0;
                let expiredOrMissing: string[] = [];
                let loggedOutTabs: string[] = [];
                for (const p of real) {
                  const ch = analyzeProfileCookies(p, nowMs);
                  if (ch.status === 'fresh') okCount += 1;
                  else if (ch.status === 'expiring_soon') expiringCount += 1;
                  else expiredOrMissing.push(p.label);
                  const liveTab = tabs.find((t) => t.profileId === p.id);
                  if (liveTab && liveTab.stage === 'signin') {
                    loggedOutTabs.push(p.label);
                  }
                }
                const summaryEn = `Session check (${real.length} profile(s)): ${okCount} fresh, ${expiringCount} expiring soon, ${expiredOrMissing.length} expired/missing cookie${loggedOutTabs.length ? `, ${loggedOutTabs.length} tab(s) on Sign-In (${loggedOutTabs.join(', ')})` : ''}.`;
                const summaryBn = `সেশন চেক (${real.length}টি প্রোফাইল): ${okCount}টি ভালো, ${expiringCount}টি মেয়াদ প্রায় শেষ, ${expiredOrMissing.length}টি কুকি নেই/এক্সপায়ার${loggedOutTabs.length ? `, ${loggedOutTabs.length}টি ট্যাব সাইন-ইনে (${loggedOutTabs.join(', ')})` : ''}।`;
                addLog(
                  expiredOrMissing.length > 0 || loggedOutTabs.length > 0 ? 'warn' : 'success',
                  summaryEn,
                  summaryBn
                );
              };
              if (isChromeExtension()) {
                void readExtLiveTabStages().then((tabs) => {
                  setLiveTabStages(tabs);
                  runAudit(tabs);
                });
              } else {
                runAudit(liveTabStagesRef.current);
              }
            }}
            restoringPaymentSession={restoringPaymentSession}
            activeClaimCount={
              Object.values(slotLockClaims).filter((c) => c && c.expiresAt > otpTimerNow).length
            }
            slotLockClaims={Object.values(slotLockClaims).filter(
              (c) => c && c.expiresAt > otpTimerNow
            )}
            onHuntAllNow={handleHuntAllNow}
            onSlotLockConfigChange={handleSlotLockConfigChange}
            onFocusLockedPaymentTab={handleFocusLockedPaymentTab}
            onRestoreAndRetryPayment={() => {
              void handleRestoreAndRetryPayment();
            }}
            onCopyPaymentSessionCookies={handleCopyPaymentSessionCookies}
            onClearPaymentRecoverySnapshot={handleClearPaymentRecoverySnapshot}
            onLog={(level, en, bn) => addLog(level, en, bn)}
          />
        )}

        {activeTab === 'profiles' && (
          <Suspense fallback={tabFallback}>
            <ProfilesManager
              lang={lang}
              profiles={profiles}
              activeProfile={activeProfile}
              activeProfileState={profileStates[activeProfile.id]}
              liveOtpTimer={liveOtpTimer}
              otpTimerNow={otpTimerNow}
              vaultCredentials={vaultCredentials}
              onSelectProfile={setActiveProfileId}
              onAddProfile={handleAddProfile}
              onDuplicateProfile={handleDuplicateProfile}
              onDeleteProfile={handleDeleteProfile}
              onUpdateProfile={updateProfile}
              onUpdateProfileOtp={handleUpdateProfileOtp}
              onHitProfileSignIn={handleHitProfileSignIn}
              onResendProfileOtp={handleResendProfileOtp}
              onImportProfiles={handleImportProfiles}
              onBulkCreateOrMergeProfiles={handleBulkCreateOrMergeProfiles}
              onRunPdfUploadQueue={runPdfUploadQueue}
              onRunBatchPdfUploadQueue={runBatchPdfUploadQueue}
              onDownloadSlip={handleDownloadSlip}
              onPrintSlip={handlePrintSlip}
              onShareSlip={handleShareSlip}
              cloudSync={cloudSyncProps}
              onLog={(level, en, bn) => addLog(level, en, bn)}
            />
          </Suspense>
        )}

        {activeTab === 'demo' && (
          <Suspense fallback={tabFallback}>
            <DemoServicesPanel
              lang={lang}
              demoProfile={demoProfile}
              demoState={
                profileStates[demoProfile.id] ||
                createInitialRoundRobin(serverSync.schemaVersion, demoProfile.retryIntervalSec)
              }
              serverSync={serverSync}
              logs={logs}
              onUpdateDemoProfile={updateProfile}
              onStartDemo={() => handleStartProfileById(demoProfile.id)}
              onPauseResumeDemo={() => handlePauseResumeProfileById(demoProfile.id)}
              onStopDemo={() => handleStopProfileById(demoProfile.id)}
              onTriggerOtpAlert={() => triggerOtpAlert(undefined, 'login', demoProfile)}
              onTriggerSlotFound={(dateOverride, timeSlotOverride) =>
                triggerSlotFound(dateOverride, demoProfile, timeSlotOverride)
              }
              onTestConfirmPayment={() => handleConfirmPayment(demoProfile.id)}
              onSimulateServerUpdate={handleSimulateServerUpdate}
              onDownloadDemoSlip={handleDownloadSlip}
              onPrintDemoSlip={handlePrintSlip}
              onClearDemoLogs={() =>
                setLogs((prev) =>
                  prev.filter(
                    (entry) =>
                      entry.profileId !== demoProfile.id &&
                      !(entry.profileLabel || '').toLowerCase().includes('demo')
                  )
                )
              }
              onLog={(level, en, bn) => addLog(level, en, bn, demoProfile)}
            />
          </Suspense>
        )}

        {activeTab === 'vault' && (
          <Suspense fallback={tabFallback}>
            <VaultAndCookies
              lang={lang}
              activeProfile={activeProfile}
              vaultInitialized={vaultInitialized}
              vaultUnlocked={vaultUnlocked}
              vaultCredentials={vaultCredentials}
              vaultError={vaultError}
              onUnlockVault={handleUnlockVault}
              onCreateVault={handleCreateVault}
              onLockVault={handleLockVault}
              onResetVault={handleResetVault}
              onSaveCredential={handleSaveCredential}
              onDeleteCredential={handleDeleteCredential}
              onUpdateProfile={updateProfile}
              vaultCloudSync={vaultCloudSyncProps}
              juniorStaffMode={juniorStaffMode}
              onToggleJuniorStaffMode={handleToggleJuniorStaffMode}
            />
          </Suspense>
        )}

        {activeTab === 'analytics' && (
          <Suspense fallback={tabFallback}>
            <OtpAnalyticsTab
              lang={lang}
              theme={theme}
              metrics={otpMetrics}
              onClearMetrics={() => setOtpMetrics(clearOtpDeliveryMetrics())}
              onOpenAndroidBridge={() => {
                setActiveTab('settings');
                setSettingsSubTab('android');
              }}
              onRunRelayPingTest={async (operator: MobileOperator) => {
                const start = performance.now();
                try {
                  const res = await fetch('/api/otp/health', {cache: 'no-store'});
                  const latencyMs = Math.max(1, Math.round(performance.now() - start));
                  const ok = res.ok;
                  setOtpMetrics((prev) =>
                    appendOtpDeliveryMetric(prev, {
                      ts: Date.now(),
                      operator,
                      kind: 'login',
                      latencyMs,
                      status: ok ? 'delivered' : 'failed',
                      source: 'relay_probe',
                      sender: 'OTP Relay Health',
                    })
                  );
                  return {ok, latencyMs, error: ok ? undefined : `HTTP ${res.status}`};
                } catch (err) {
                  const latencyMs = Math.max(1, Math.round(performance.now() - start));
                  const message = err instanceof Error ? err.message : 'Network error';
                  setOtpMetrics((prev) =>
                    appendOtpDeliveryMetric(prev, {
                      ts: Date.now(),
                      operator,
                      kind: 'login',
                      latencyMs,
                      status: 'failed',
                      source: 'relay_probe',
                      sender: 'OTP Relay Health',
                    })
                  );
                  return {ok: false, latencyMs, error: message};
                }
              }}
            />
          </Suspense>
        )}

        {(activeTab === 'settings' || activeTab === 'extension' || activeTab === 'android') && (
          <div className="space-y-5">
            {/* Settings Sub-Menu: General Settings · Extension · Android */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('general');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  settingsSubTab === 'general'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Settings className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'General Settings' : 'জেনারেল সেটিংস'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('extension');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  settingsSubTab === 'extension'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Puzzle className="h-3.5 w-3.5 shrink-0" />
                <span>{t.navExtension}</span>
                {extUpdateInfo?.updateAvailable && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      settingsSubTab === 'extension' ? 'bg-slate-950' : 'bg-amber-500'
                    }`}
                    aria-label={lang === 'en' ? 'Update available' : 'আপডেট আছে'}
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('android');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  settingsSubTab === 'android'
                    ? 'bg-violet-600 text-white dark:bg-violet-500 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>{t.navAndroid}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('subscription');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  settingsSubTab === 'subscription'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isAdminUser ? (
                  <AdminBrandLogo size="xs" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {isAdminUser
                    ? lang === 'en'
                      ? 'Subscriptions (Admin)'
                      : 'সাবস্ক্রিপশন (অ্যাডমিন)'
                    : lang === 'en'
                    ? 'Subscription'
                    : 'সাবস্ক্রিপশন'}
                </span>
              </button>
            </div>

            {settingsSubTab === 'general' && (
              <Suspense fallback={tabFallback}>
                <SettingsPanel
                  lang={lang}
                  appVersion={activeAppVersion}
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={setActiveProfileId}
                  onUpdateProfile={updateProfile}
                  audio={audio}
                  onAudioChange={setAudio}
                  onOpenAudioSettings={() => setAudioPanelOpen(true)}
                  sirenActive={sirenActive}
                  onStopSiren={handleStopEmergencySiren}
                  notificationPermission={notificationPermission}
                  onRequestNotifications={handleRequestNotifications}
                  webhook={webhook}
                  onWebhookChange={setWebhook}
                  onOpenWebhookSettings={() => setWebhookPanelOpen(true)}
                  onOpenBackup={() => setBackupPanelOpen(true)}
                  onLog={(level, en, bn) => addLog(level, en, bn)}
                />
              </Suspense>
            )}

            {settingsSubTab === 'extension' && (
              <Suspense fallback={tabFallback}>
                <ExtensionShowcase
                  lang={lang}
                  appVersion={activeAppVersion}
                  theme={theme}
                  profiles={profiles}
                  audio={audio}
                  webhook={webhook}
                  schedule={schedule}
                  appEnabled={appEnabled}
                  extUpdateInfo={extUpdateInfo}
                  checkingExtUpdate={checkingExtUpdate}
                  onCheckExtensionUpdate={() => handleCheckExtensionUpdate(false)}
                  onExportExtension={handleExportChromeExtension}
                  onLog={(level, en, bn) => addLog(level, en, bn)}
                />
              </Suspense>
            )}

            {settingsSubTab === 'android' && (
              <Suspense fallback={tabFallback}>
                <AndroidBridgePanel
                  lang={lang}
                  isAdmin={isAdminUser}
                  androidApkUrl={subConfig.androidApkUrl}
                  androidApkVersion={subConfig.androidApkVersion || activeAppVersion}
                  whatsappNumber={subConfig.whatsappNumber}
                  onOpenAdminApkSettings={
                    isAdminUser
                      ? () => {
                          setActiveTab('subscription');
                        }
                      : undefined
                  }
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={setActiveProfileId}
                  onUpdateProfile={updateProfile}
                  otpEvents={otpEvents}
                  deviceHeartbeats={deviceHeartbeats}
                  onRefreshHeartbeats={() => void refreshDeviceHeartbeats()}
                  liveSyncEnabled={liveSyncEnabled}
                  onToggleLiveSync={() => setLiveSyncEnabled((prev) => !prev)}
                  lastSyncStatus={lastSyncStatus}
                  onIncomingOtp={handleIncomingAndroidOtp}
                  onOpenMobileSender={() => setMobileSenderMode(true)}
                  onLog={(level, en, bn) => addLog(level, en, bn)}
                />
              </Suspense>
            )}

            {settingsSubTab === 'subscription' && (
              <Suspense fallback={tabFallback}>
                <SubscriptionAdminPanel
                  lang={lang}
                  appVersion={activeAppVersion}
                  isExtensionMode={isExtMode}
                  user={authUser}
                  isAdmin={isAdminUser}
                  subscription={userSubscription}
                  extPassInfo={extPassInfo}
                  config={subConfig}
                  onConfigUpdated={setSubConfig}
                  onRefreshStatus={() => setSubRefreshNonce((n) => n + 1)}
                  onClearExtPass={() => {
                    setExtPassInfo(null);
                  }}
                  onLog={(level, en, bn) => addLog(level, en, bn)}
                />
              </Suspense>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-5 px-4 md:px-6 mt-8">
        <div className="mx-auto max-w-7xl flex flex-col gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <p>{t.safetyNotice}</p>
            <span className="font-mono whitespace-nowrap shrink-0">
              {formatBrandTitle(activeAppVersion)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/60">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {lang === 'en' ? 'Developer:' : 'ডেভেলপার:'} মোঃ মনিরুজ্জামান রাসেল
            </span>
            <span aria-hidden="true">·</span>
            <a
              href="mailto:017rasel@gmail.com"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors font-mono"
            >
              017rasel@gmail.com
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://wa.me/8801740610375"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors tabular-nums"
            >
              {lang === 'en' ? 'WhatsApp: 01740610375' : 'হোয়াটসঅ্যাপ: ০১৭৪০৬১০৩৭৫'}
            </a>
          </div>
        </div>
      </footer>

      {audioPanelOpen && (
        <Suspense fallback={null}>
          <AudioSettingsPanel
            open={audioPanelOpen}
            onClose={() => setAudioPanelOpen(false)}
            lang={lang}
            audio={audio}
            onAudioChange={setAudio}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
          />
        </Suspense>
      )}

      {webhookPanelOpen && (
        <Suspense fallback={null}>
          <WebhookSettingsPanel
            open={webhookPanelOpen}
            onClose={() => setWebhookPanelOpen(false)}
            lang={lang}
            config={webhook}
            onConfigChange={setWebhook}
            activeProfile={activeProfile}
            onLog={(level, en, bn) => addLog(level, en, bn)}
          />
        </Suspense>
      )}

      {backupPanelOpen && (
        <Suspense fallback={null}>
          <EncryptedBackupModal
            open={backupPanelOpen}
            onClose={() => setBackupPanelOpen(false)}
            lang={lang}
            profiles={profiles}
            vaultUnlocked={vaultUnlocked}
            vaultCredentials={vaultCredentials}
            webhook={webhook}
            theme={theme}
            audio={audio}
            schedule={schedule}
            onRestoreBackup={(payload, sel) => {
              const restoredPartsEn: string[] = [];
              const restoredPartsBn: string[] = [];

              if (sel.restoreProfiles && Array.isArray(payload.profiles) && payload.profiles.length > 0) {
                setProfiles((prev) => {
                  if (sel.replaceExistingProfiles) {
                    const demoKeep = prev.filter((p) => p.isDemo || p.id === DEMO_PROFILE_ID);
                    const incoming = payload.profiles!.filter((p) => p && typeof p.id === 'string');
                    const hasDemo = incoming.some((p) => p.isDemo || p.id === DEMO_PROFILE_ID);
                    return hasDemo ? incoming : [...incoming, ...demoKeep];
                  }
                  const map = new Map(prev.map((p) => [p.id, p]));
                  for (const incoming of payload.profiles!) {
                    if (incoming && typeof incoming.id === 'string') {
                      map.set(incoming.id, incoming);
                    }
                  }
                  return Array.from(map.values());
                });
                restoredPartsEn.push(`${payload.profiles.length} profile(s)`);
                restoredPartsBn.push(`${payload.profiles.length}টি প্রোফাইল`);
              }

              if (sel.restoreVaultBlob && payload.credentialsMetadata?.encryptedVaultBlob) {
                restoreRawEncryptedVaultBlob(payload.credentialsMetadata.encryptedVaultBlob);
                setVaultInitialized(true);
                setVaultUnlocked(false);
                setVaultPassphrase(null);
                setVaultCredentials([]);
                setVaultError(null);
                restoredPartsEn.push('encrypted vault blob');
                restoredPartsBn.push('এনক্রিপ্টেড ভল্ট');
              }

              if (sel.restoreWebhooks && payload.webhooks) {
                setWebhook(payload.webhooks);
                restoredPartsEn.push('webhooks');
                restoredPartsBn.push('ওয়েবহুক');
              }

              if (sel.restorePreferences && payload.preferences) {
                if (payload.preferences.lang === 'en' || payload.preferences.lang === 'bn') {
                  setLang(payload.preferences.lang);
                }
                if (payload.preferences.theme === 'dark' || payload.preferences.theme === 'light') {
                  setTheme(payload.preferences.theme);
                }
                if (payload.preferences.audio) {
                  setAudio(payload.preferences.audio);
                }
                if (payload.preferences.schedule) {
                  setSchedule(payload.preferences.schedule);
                }
                restoredPartsEn.push('preferences');
                restoredPartsBn.push('সেটিংস');
              }

              addLog(
                'success',
                `Restored from encrypted backup: ${restoredPartsEn.join(', ') || 'nothing'}.`,
                `এনক্রিপ্টেড ব্যাকআপ থেকে রিস্টোর হয়েছে: ${restoredPartsBn.join(', ') || 'কিছুই না'}।`
              );
            }}
            onLog={(level, en, bn) => addLog(level, en, bn)}
          />
        </Suspense>
      )}

      <SelfRenewalModal
        open={renewalModalOpen}
        lang={lang}
        user={authUser}
        config={subConfig}
        subscription={userSubscription}
        myRequests={mySubscriptionRequests}
        onClose={() => setRenewalModalOpen(false)}
        onSubmitted={(req) => {
          addLog(
            'payment',
            `Submitted renewal request (${req.planName || req.planId} · TrxID: ${req.transactionId}).`,
            `রিনিউয়াল রিকোয়েস্ট পাঠানো হয়েছে (${req.planName || req.planId} · TrxID: ${req.transactionId})।`
          );
        }}
      />

      <ExtensionQuickUpdaterModal
        open={quickUpdaterOpen}
        onClose={() => setQuickUpdaterOpen(false)}
        lang={lang}
        profiles={profiles}
        prefs={{lang, theme, audio, webhook, schedule, appEnabled}}
        initialUpdateInfo={extUpdateInfo}
        onUpdateInfoChange={setExtUpdateInfo}
        onLog={addLog}
      />
    </div>
  );
}
