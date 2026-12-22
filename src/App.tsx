import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Crown, Power, Puzzle, Settings, ShieldCheck, Smartphone} from 'lucide-react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {ExtensionHeader} from './components/ExtensionHeader';
import {OtpReceiveLinkBar} from './components/OtpReceiveLinkBar';
import {RunConsole} from './components/RunConsole';
import {TopSlotOpenBanner} from './components/TopSlotOpenBanner';
import {VersionUpdateBanner} from './components/VersionUpdateBanner';
import {SessionLimitOverlay, type SessionBlockState} from './components/SessionLimitOverlay';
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
  signOutUser,
  subscribeAllSubscriptionRequests,
  subscribeSubscriptionConfig,
  subscribeUserSubscription,
  verifyExtensionAccessPass,
  type SubscriptionAppConfig,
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
const SubscriptionAdminPanel = lazy(() =>
  import('./components/SubscriptionAdminPanel').then((m) => ({
    default: m.SubscriptionAdminPanel,
  }))
);
const SubscriptionGate = lazy(() =>
  import('./components/SubscriptionGate').then((m) => ({
    default: m.SubscriptionGate,
  }))
);
import {COPY} from './data/i18n';
import {
  createDefaultProfile,
  createDemoSandboxProfile,
  DEMO_PROFILE_ID,
  IVAC_MISSIONS,
  TIME_SLOTS,
} from './data/ivacCatalog';
import {useOnlineStatus} from './hooks/usePWAInstall';
import type {
  ActiveTab,
  AndroidOtpEvent,
  AudioConfig,
  ConsoleViewMode,
  DateServerReportEntry,
  DateServerSnapshot,
  DateServerSyncStatus,
  Language,
  LiveOtpTimerState,
  LogEntry,
  PaymentSlipRecord,
  ProfileSettings,
  RetryPresetId,
  RoundRobinState,
  ScheduleConfig,
  SmartRetryConfig,
  ThemeMode,
  VaultCredential,
  WebhookConfig,
} from './types';
import {RETRY_PRESETS} from './components/SmartRetryBar';
import {
  DEFAULT_AUDIO_CONFIG,
  mergeAudioConfig,
  playOtpSound,
  playPaymentConfirmedSound,
  playSlotFoundSound,
  requestNotificationPermission,
  stopPaymentEmergencySiren,
  subscribeEmergencySiren,
  triggerNotification,
  unlockAudioContext,
} from './utils/audio';
import {
  clearEncryptedVault,
  hasEncryptedVault,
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
import {downloadPaymentSlipPng, sharePaymentSlip} from './utils/paymentSlip';
import {
  buildExtProfilePayload,
  hitLiveSignIn,
  hitMultiLiveSignIn,
  isChromeExtension,
  loadExtUiState,
  openProfileLiveTab,
  pushOtpToLiveTab,
  queryBoundProfileTabs,
  readExtLiveDateServerStatus,
  readExtLiveOtpTimerState,
  requestExtLiveDateServerCheck,
  resendLiveOtp,
  saveExtUiState,
  sendExtMessage,
  subscribeExtStorageEvents,
  syncExtActiveProfile,
  type ExtLiveDateServerStatus,
} from './utils/extRuntime';
import {syncProfileLabel} from './utils/profileLabel';
import {checkExtensionUpdate, type ExtensionUpdateInfo} from './utils/extUpdater';

import promoBannerUrl from './assets/images/ivac_promo_banner_1797159605260.jpg';

const BANNER_URL = promoBannerUrl;
const STORAGE_PROFILES_KEY = 'ivac_pro_profiles_v1';
const STORAGE_PREFS_KEY = 'ivac_pro_prefs_v1';

function isUntouchedDummyProfile(p: ProfileSettings): boolean {
  if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
  const hasAnyPdf = p.webfiles.some((w) => Boolean(w.fileName || w.fileId));
  if (hasAnyPdf) return false;
  const isLegacyDummy =
    p.applicantName.trim() === 'MD Rasel Hossain' &&
    p.email.trim().toLowerCase() === 'applicant1@example.com' &&
    p.phone.trim() === '01700000000';
  return isLegacyDummy;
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
        return ensureDemoSandboxProfile(parsed);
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
  const [liveOtpTimer, setLiveOtpTimer] = useState<LiveOtpTimerState | null>(null);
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

  // Non-blocking background update check 1.2s after mount (0ms impact on popup First Paint)
  useEffect(() => {
    if (!isOnline) return;
    const timer = window.setTimeout(() => {
      void handleCheckExtensionUpdate(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isOnline, handleCheckExtensionUpdate]);

  useEffect(() => {
    if (!isChromeExtension()) return;
    sendExtMessage({type: 'TOGGLE_APP_POWER', enabled: appEnabled});
  }, [appEnabled]);

  useEffect(() => {
    if (!isChromeExtension()) return;
    const runningTarget =
      profileStates[activeProfile.id]?.status === 'running'
        ? activeProfile
        : profiles.find((p) => profileStates[p.id]?.status === 'running') || null;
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
      return;
    }
    for (const ids of Object.values(pdfTimersRef.current)) {
      ids.forEach((id) => window.clearTimeout(id));
    }
    pdfTimersRef.current = {};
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
      patch: {phone?: string; portalPassword?: string; autoFillOtp?: boolean}
    ) => {
      setProfiles((prev) => {
        const next = prev.map((p) => (p.id === profileId ? {...p, ...patch} : p));
        if (typeof patch.autoFillOtp === 'boolean' && isChromeExtension()) {
          const updatedTarget = next.find((p) => p.id === profileId);
          if (updatedTarget) {
            syncExtActiveProfile(updatedTarget, next);
          }
        }
        return next;
      });
      if (typeof patch.autoFillOtp === 'boolean') {
        const target = profilesRef.current.find((p) => p.id === profileId);
        addLog(
          'info',
          `OTP mode switched to ${patch.autoFillOtp ? 'AUTO (Android Webhook)' : 'MANUAL (Type/Paste)'} for ${target?.label || 'profile'}.`,
          `${target?.label || 'প্রোফাইল'}-এর OTP মোড ${patch.autoFillOtp ? 'অটো (Android Webhook)' : 'ম্যানুয়াল (হাতে লিখুন)'} করা হয়েছে।`,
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
      const signInPhone = (target.phone || target.extractedApplicant?.mobileNo || '').trim();
      const signInId = signInPhone || (target.email || '').trim();
      if (!signInId) {
        addLog(
          'warn',
          `Enter Mobile Number / Sign-In ID in ${target.label} before hitting Sign-In.`,
          `সাইন-ইন হিট করার আগে ${target.label}-এ মোবাইল নম্বর / সাইন-ইন আইডি দিন।`,
          target
        );
        return;
      }

      lastSignInProfileIdRef.current = target.id;
      setActiveProfileId(target.id);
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

    const prepared = selected
      .map((target) => {
        const signInPhone = (target.phone || target.extractedApplicant?.mobileNo || '').trim();
        const signInId = signInPhone || (target.email || '').trim();
        if (!signInId) return null;
        return signInPhone && !target.phone ? {...target, phone: signInPhone} : target;
      })
      .filter((p): p is ProfileSettings => Boolean(p));

    if (prepared.length === 0) {
      addLog(
        'warn',
        'Selected profile(s) have no Mobile Number or Email configured for Sign-In.',
        'নির্বাচিত প্রোফাইলগুলোতে সাইন-ইনের জন্য কোনো মোবাইল নম্বর বা ইমেইল দেওয়া নেই।'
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

  // PDF Auto-Upload Queue with automatic retry on failure
  const runPdfUploadQueue = useCallback(
    (profileId: string, onlyFailed = false) => {
      const target = profilesRef.current.find((p) => p.id === profileId);
      if (!target) return;

      const slotsToRun = target.webfiles.filter((slot) =>
        onlyFailed ? slot.status === 'failed' : Boolean(slot.fileName) || slot.slotIndex < 4
      );

      if (slotsToRun.length === 0) return;

      addLog(
        'upload',
        `Starting PDF upload queue (${slotsToRun.length} slot(s)) for ${target.label}...`,
        `${target.label} এর জন্য PDF আপলোড কিউ শুরু হচ্ছে...`,
        target
      );

      clearPdfTimers(profileId);
      const timers: number[] = [];

      slotsToRun.forEach((slot, idx) => {
        const delayBase = idx * 650 + 250;

        timers.push(
          window.setTimeout(() => {
            if (!profilesRef.current.some((p) => p.id === profileId)) return;
            setProfiles((prev) =>
              prev.map((p) =>
                p.id !== profileId
                  ? p
                  : {
                      ...p,
                      webfiles: p.webfiles.map((w) =>
                        w.slotIndex === slot.slotIndex
                          ? {
                              ...w,
                              fileName: w.fileName || `webfile_${slot.slotIndex + 1}.pdf`,
                              status: 'uploading',
                              attempts: w.attempts + 1,
                              lastError: null,
                            }
                          : w
                      ),
                    }
              )
            );
          }, delayBase)
        );

        const shouldFailOnce = !onlyFailed && slot.simulateFailOnce && target.autoPdfRetry;

        if (shouldFailOnce) {
          timers.push(
            window.setTimeout(() => {
              if (!profilesRef.current.some((p) => p.id === profileId)) return;
              setProfiles((prev) =>
                prev.map((p) =>
                  p.id !== profileId
                    ? p
                    : {
                        ...p,
                        webfiles: p.webfiles.map((w) =>
                          w.slotIndex === slot.slotIndex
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
                `PDF #${slot.slotIndex + 1} upload failed (timeout). Auto-retrying (2/${target.maxPdfRetries})...`,
                `PDF #${slot.slotIndex + 1} আপলোড ফেইল হয়েছে। স্বয়ংক্রিয়ভাবে পুনরায় আপলোড হচ্ছে (২/${target.maxPdfRetries})...`,
                target
              );
            }, delayBase + 550)
          );

          timers.push(
            window.setTimeout(() => {
              if (!profilesRef.current.some((p) => p.id === profileId)) return;
              setProfiles((prev) =>
                prev.map((p) =>
                  p.id !== profileId
                    ? p
                    : {
                        ...p,
                        webfiles: p.webfiles.map((w) =>
                          w.slotIndex === slot.slotIndex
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
                `PDF #${slot.slotIndex + 1} auto-retry succeeded!`,
                `PDF #${slot.slotIndex + 1} পুনরায় আপলোড সম্পন্ন হয়েছে!`,
                target
              );
            }, delayBase + 1350)
          );
        } else {
          timers.push(
            window.setTimeout(() => {
              if (!profilesRef.current.some((p) => p.id === profileId)) return;
              setProfiles((prev) =>
                prev.map((p) =>
                  p.id !== profileId
                    ? p
                    : {
                        ...p,
                        webfiles: p.webfiles.map((w) =>
                          w.slotIndex === slot.slotIndex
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
                `PDF #${slot.slotIndex + 1} uploaded cleanly.`,
                `PDF #${slot.slotIndex + 1} সফলভাবে আপলোড হয়েছে।`,
                target
              );
            }, delayBase + 500)
          );
        }
      });

      pdfTimersRef.current[profileId] = timers;
    },
    [addLog, clearPdfTimers]
  );

  // Trigger OTP sent/received alert (for active profile)
  const triggerOtpAlert = useCallback(
    (code?: string, kind: 'login' | 'payment' = 'login', targetProfile?: ProfileSettings) => {
      const target = targetProfile || activeProfileRef.current;
      const otp = code || String(Math.floor(100000 + Math.random() * 899999));
      playOtpSound(audioRef.current);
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
      playSlotFoundSound(audioRef.current);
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
    },
    [addLog, sendBookingWebhook, updateProfileState]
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

  // Start a specific profile independently
  const startProfile = useCallback(
    (target: ProfileSettings) => {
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
      if (currentStatus === 'running') return false;

      const safeRetry = Math.max(1, Math.min(60, Number(target.retryIntervalSec) || 2));
      const mission =
        IVAC_MISSIONS.find((m) => m.id === target.missionId) || IVAC_MISSIONS[0];
      const isDemoProfile = Boolean(target.isDemo || target.id === DEMO_PROFILE_ID);
      dateIdxMapRef.current[target.id] = 0;

      const nextState: RoundRobinState = {
        ...createInitialRoundRobin(lastSeenVersionRef.current, safeRetry),
        status: 'running',
        stage: isDemoProfile ? 'login' : 'slot',
        nextInSec: safeRetry,
        currentDate: target.preferredDates[0] || null,
        sessionTokenPreview: isDemoProfile
          ? `demo_${Math.random().toString(36).slice(2, 10)}`
          : 'Live IVAC Tab',
        autoHealedCount: profileStatesRef.current[target.id]?.autoHealedCount || 0,
      };
      profileStatesRef.current = {...profileStatesRef.current, [target.id]: nextState};
      setProfileStates(profileStatesRef.current);

      if (isDemoProfile) {
        addLog(
          'info',
          `Started Demo Hit simulation for ${target.label} (${mission.nameEn}, interval ${safeRetry}s).`,
          `${target.label} (${mission.nameBn}, রিট্রাই ${safeRetry}সে.) এর জন্য ডেমো হিট চালু হয়েছে।`,
          target
        );
        runPdfUploadQueue(target.id, false);
      } else {
        addLog(
          'info',
          `Live Date Hit started for ${target.label} (${mission.nameEn}, interval ${safeRetry}s) — demo booking disabled; waiting for real live IVAC slot.`,
          `${target.label} (${mission.nameBn}, রিট্রাই ${safeRetry}সে.) এর জন্য লাইভ ডেট হিট চালু হয়েছে — অরজিনাল ফাইলে ডেমো বুকিং বন্ধ, আসল লাইভ স্লটের জন্য চেক চলছে।`,
          target
        );
      }
      return true;
    },
    [addLog, runPdfUploadQueue]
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
        addLog('info', `Resumed ${target.label}.`, `${target.label} পুনরায় চালু হয়েছে।`, target);
      } else {
        startProfile(target);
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
  const handleStartSelected = useCallback((overrideIds?: string[]) => {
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
    const ids = overrideIds && overrideIds.length > 0 ? overrideIds : selectedIdsRef.current;
    if (ids.length === 0) return;

    clearBatchStartTimers();
    const rawToStart = profilesRef.current.filter((p) => ids.includes(p.id));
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
        started += 1;
        addLog('info', `Resumed ${p.label} in parallel batch.`, `${p.label} একসঙ্গে পুনরায় চালু হলো।`, p);
      } else if (status !== 'running') {
        if (idx === 0) {
          if (startProfile(p)) started += 1;
        } else {
          const tId = window.setTimeout(() => {
            if (!appEnabledRef.current) return;
            if (profilesRef.current.some((cur) => cur.id === p.id)) {
              startProfile(p);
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
        triggerNotification(
          langRef.current === 'en'
            ? 'Live IVAC Date Server Open!'
            : 'লাইভ ডেট সার্ভার ওপেন হয়েছে!',
          langRef.current === 'en'
            ? `${snapshot.availableDates.length} real date(s) open (${snapshot.endpointRevision}). Click Start to hit slots now.`
            : `${snapshot.availableDates.length}টি আসল তারিখ ওপেন আছে (${snapshot.endpointRevision})। এখনই ডেট হিট শুরু করুন।`,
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

  const applyLiveDateServerStatus = useCallback(
    (status: ExtLiveDateServerStatus) => {
      const checkedStr = new Date(status.checkedAt || Date.now()).toLocaleTimeString();
      const dates = Array.isArray(status.availableDates) ? status.availableDates : [];
      const isOpen = Boolean(status.serverOpen && dates.length > 0);
      const justOpened = !wasServerOpenRef.current && isOpen;
      wasServerOpenRef.current = isOpen;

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
        triggerNotification(
          langRef.current === 'en' ? 'LIVE IVAC Date Server OPEN!' : 'লাইভ ডেট সার্ভার ওপেন হয়েছে!',
          langRef.current === 'en'
            ? `${dates.length} real appointment date(s) released on live IVAC: ${dates.slice(0, 3).join(', ')}`
            : `লাইভ IVAC সার্ভারে ${dates.length}টি আসল ডেট ছেড়েছে: ${dates.slice(0, 3).join(', ')}`,
          audioRef.current.browserNotifications
        );
        addLog(
          'slot',
          `LIVE IVAC Date Server OPEN! ${dates.length} real date(s) detected: ${dates.slice(0, 4).join(', ')}`,
          `লাইভ IVAC ডেট সার্ভার ওপেন হয়েছে! ${dates.length}টি আসল তারিখ শনাক্ত হয়েছে: ${dates.slice(0, 4).join(', ')}`,
          {id: 'server', label: 'Live Date Server'}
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
          const cooldownSec = Math.min(60, spec.baseCooldownSec * Math.min(4, 2 ** (nextBlocks - 1)));
          const reasonEn =
            status.httpStatus === 429
              ? `HTTP 429 rate-limit detected — cooling down ${cooldownSec}s.`
              : `Cloudflare/busy response (HTTP ${status.httpStatus || 'busy'}) — cooling down ${cooldownSec}s.`;
          const reasonBn =
            status.httpStatus === 429
              ? `HTTP 429 রেট-লিমিট ধরা পড়েছে — ${cooldownSec} সেকেন্ড অটো-কুলডাউন চলছে।`
              : `ক্লাউডফ্লেয়ার/সার্ভার ব্যস্ত (HTTP ${status.httpStatus || 'busy'}) — ${cooldownSec} সেকেন্ড অটো-কুলডাউন।`;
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
    },
    [addLog]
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

    if (isChromeExtension()) {
      void readExtLiveDateServerStatus().then((cached) => {
        if (!cancelled && cached) {
          applyLiveDateServerStatus(cached);
        }
      });
      requestExtLiveDateServerCheck();
      const interval = window.setInterval(() => {
        if (typeof document === 'undefined' || !document.hidden) {
          requestExtLiveDateServerCheck();
        }
      }, 10000);
      return () => {
        cancelled = true;
        window.clearInterval(interval);
      };
    }

    const interval = window.setInterval(() => {
      if (!cancelled) void probeRelayDateServer();
    }, 8000);
    void probeRelayDateServer();
    return () => {
      cancelled = true;
      window.clearInterval(interval);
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

  // Parallel 1-second automation coordinator for all running profiles simultaneously
  useEffect(() => {
    if (!appEnabled || !anyProfileRunning) return;

    const timer = window.setInterval(() => {
      const pendingLogs: Array<{
        level: LogEntry['level'];
        en: string;
        bn: string;
        profile: ProfileSettings;
      }> = [];
      let shouldPlayOtp = false;
      let shouldPlaySlot = false;
      const slotNotifications: Array<{label: string; date: string; time: string}> = [];

      const currentProfiles = profilesRef.current;
      const currentStates = profileStatesRef.current;
      const nextStates: Record<string, RoundRobinState> = {...currentStates};
      let changed = false;

      const inActiveCooldown = Boolean(
        smartRetryRef.current.cooldownUntil && smartRetryRef.current.cooldownUntil > Date.now()
      );

      for (const p of currentProfiles) {
        const prev = currentStates[p.id];
        if (!prev || prev.status !== 'running') continue;

        const isDemoProfile = Boolean(p.isDemo || p.id === DEMO_PROFILE_ID);
        // Pause real live date-hit cycles automatically while server-block cooldown is active
        if (!isDemoProfile && inActiveCooldown) continue;

        changed = true;
        const safeRetry = Math.max(1, Math.min(60, Number(p.retryIntervalSec) || 2));
        const clampedNext = Math.min(prev.nextInSec, safeRetry);

        // Respect each profile's own retryIntervalSec countdown on every stage & round-robin tick

        if (isDemoProfile) {
          if (prev.stage === 'login' || prev.stage === 'mission' || prev.stage === 'upload' || prev.stage === 'otp') {
            if (clampedNext > 1) {
              nextStates[p.id] = {...prev, nextInSec: clampedNext - 1};
              continue;
            }
          }

          if (prev.stage === 'login') {
            pendingLogs.push({
              level: 'info',
              en: '[Demo] Session verified. Selecting mission & center...',
              bn: '[ডেমো] সেশন যাচাই হয়েছে। মিশন ও সেন্টার নির্বাচন করা হচ্ছে...',
              profile: p,
            });
            nextStates[p.id] = {...prev, stage: 'mission', nextInSec: safeRetry};
            continue;
          }

          if (prev.stage === 'mission') {
            const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
            pendingLogs.push({
              level: 'success',
              en: `[Demo] Auto-selected ${mission?.nameEn || 'Dhaka'} mission & center.`,
              bn: `[ডেমো] ${mission?.nameBn || 'ঢাকা'} মিশন ও সেন্টার স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে।`,
              profile: p,
            });
            nextStates[p.id] = {...prev, stage: 'upload', nextInSec: safeRetry};
            continue;
          }

          if (prev.stage === 'upload') {
            nextStates[p.id] = {...prev, stage: 'otp', nextInSec: safeRetry};
            continue;
          }

          if (prev.stage === 'otp') {
            const otp = String(Math.floor(100000 + Math.random() * 899999));
            shouldPlayOtp = true;
            pendingLogs.push({
              level: 'otp',
              en: `[Demo] OTP sent & auto-filled (${otp}). Starting demo slot round-robin...`,
              bn: `[ডেমো] OTP পাঠানো হয়েছে ও অটো-ফিলাপ (${otp})। ডেমো স্লট রাউন্ড-রবিন শুরু হচ্ছে...`,
              profile: p,
            });
            nextStates[p.id] = {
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
          const dates = p.preferredDates;
          if (dates.length === 0) {
            nextStates[p.id] = {...prev, status: 'paused'};
            continue;
          }

          if (clampedNext > 1) {
            nextStates[p.id] = {...prev, stage: 'slot', nextInSec: clampedNext - 1};
            continue;
          }

          const nextAttempt = prev.attempts + 1;
          const rawIdx = dateIdxMapRef.current[p.id] || 0;
          const idx = rawIdx % dates.length;
          const date = dates[idx];
          const dateAttempt = Math.min(p.maxAttemptsPerDate, prev.currentDateAttempt + 1);
          const completedCycle = idx === dates.length - 1;
          dateIdxMapRef.current[p.id] = (idx + 1) % dates.length;

          // Demo slot hit & demo booking are strictly restricted to the Demo Sandbox Profile ONLY!
          if (isDemoProfile && nextAttempt >= 6 && prev.attempts < 6) {
            const chosenTime = TIME_SLOTS[idx % TIME_SLOTS.length];
            shouldPlaySlot = true;
            slotNotifications.push({label: p.label, date, time: chosenTime});
            pendingLogs.push({
              level: 'slot',
              en: `[Demo] Slot found on ${date} (${chosenTime})! Paused Demo Sandbox at payment.`,
              bn: `[ডেমো] ${date} (${chosenTime}) তারিখে ডেমো স্লট পাওয়া গেছে! ডেমো প্রোফাইল পেমেন্ট ধাপে প্রস্তুত।`,
              profile: p,
            });
            nextStates[p.id] = {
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

          pendingLogs.push({
            level: 'info',
            en: isDemoProfile
              ? `[Demo] Checking ${date} (attempt ${nextAttempt}, interval ${safeRetry}s) — no slot open yet.`
              : `Live monitoring ${date} on IVAC tab (attempt ${nextAttempt}, interval ${safeRetry}s) — waiting for real open slot.`,
            bn: isDemoProfile
              ? `[ডেমো] ${date} তারিখ চেক করা হচ্ছে (চেষ্টা ${nextAttempt}, রিট্রাই ${safeRetry}সে.) — এখনো খালি নেই।`
              : `লাইভ সার্ভারে ${date} তারিখ চেক চলছে (চেষ্টা ${nextAttempt}, রিট্রাই ${safeRetry}সে.) — আসল স্লট ওপেন হলেই বুকিং ধাপে যাবে।`,
            profile: p,
          });
          nextStates[p.id] = {
            ...prev,
            stage: 'slot',
            attempts: nextAttempt,
            cycle: completedCycle ? prev.cycle + 1 : prev.cycle,
            currentDate: date,
            currentDateAttempt: completedCycle ? 1 : dateAttempt,
            nextInSec: safeRetry,
          };
        }
      }

      if (changed) {
        profileStatesRef.current = nextStates;
        setProfileStates(nextStates);
      }
      if (shouldPlaySlot) {
        playSlotFoundSound(audioRef.current);
      } else if (shouldPlayOtp) {
        playOtpSound(audioRef.current);
      }
      for (const note of slotNotifications) {
        triggerNotification(
          langRef.current === 'en' ? 'Appointment Slot Found!' : 'স্লট পাওয়া গেছে!',
          `${note.label}: ${note.date} (${note.time})`,
          audioRef.current.browserNotifications
        );
      }
      for (const log of pendingLogs) {
        addLog(log.level, log.en, log.bn, log.profile);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [addLog, anyProfileRunning, appEnabled]);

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
      setOtpEvents((prev) => [evt, ...prev.filter((x) => x.id !== evt.id)].slice(0, 30));

      const normalizedCode = (pairingCode || '').trim().toUpperCase();
      const signInTarget = lastSignInProfileIdRef.current
        ? profilesRef.current.find((p) => p.id === lastSignInProfileIdRef.current)
        : undefined;
      const pairingTarget = normalizedCode
        ? profilesRef.current.find(
            (p) => (p.androidPairingCode || '').trim().toUpperCase() === normalizedCode
          )
        : undefined;
      const targetProfile = signInTarget || pairingTarget || activeProfileRef.current;

      const isAutoOtpEnabled = targetProfile ? targetProfile.autoFillOtp !== false : true;
      if (!isAutoOtpEnabled) {
        addLog(
          'info',
          `SMS OTP ${evt.otpCode} received (${evt.sender}) — Manual OTP mode active for ${targetProfile?.label || 'profile'}. Type OTP manually or switch to Auto.`,
          `SMS OTP ${evt.otpCode} এসেছে (${evt.sender}) — ${targetProfile?.label || 'প্রোফাইল'}-এ ম্যানুয়াল OTP চালু আছে। হাতে OTP লিখুন অথবা অটো মোডে নিন।`,
          targetProfile
        );
        return;
      }

      triggerOtpAlert(evt.otpCode, evt.kind, targetProfile);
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

  // Smooth 1-second local countdown tick whenever live IVAC SMS OTP timer OR Auto-Cooldown is active
  useEffect(() => {
    const hasCooldown = Boolean(smartRetry.cooldownUntil);
    if (!liveOtpTimer?.active && !hasCooldown) return;
    setOtpTimerNow(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setOtpTimerNow(now);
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
  }, [addLog, liveOtpTimer?.active, liveOtpTimer?.updatedAt, smartRetry.cooldownUntil]);

  // Inside Chrome Extension: receive real-time OTPs, OTP expiry timer & live IVAC step logs directly from background.js/content.js
  useEffect(() => {
    if (!isChromeExtension()) return;
    void readExtLiveOtpTimerState().then((cached) => {
      if (cached) {
        setLiveOtpTimer(cached);
        setOtpTimerNow(Date.now());
      }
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
          triggerSlotFound(slotEvt.date, target);
        }
      },
      onLiveDateServerStatus: (status) => {
        applyLiveDateServerStatus(status);
      },
      onLiveOtpTimer: (timer) => {
        setLiveOtpTimer(timer);
        setOtpTimerNow(Date.now());
      },
    });
  }, [addLog, applyLiveDateServerStatus, handleIncomingAndroidOtp, triggerSlotFound]);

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
        handleStopEmergencySiren();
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
    handleCheckRealDateServer,
    handleHitSelectedSignIn,
    handlePauseSelected,
    handleStartSelected,
    handleStopEmergencySiren,
  ]);

  const allPairingCodesKey = useMemo(
    () =>
      Array.from(
        new Set(
          profiles
            .map((p) => (p.androidPairingCode || '').trim().toUpperCase())
            .filter(Boolean)
        )
      )
        .sort()
        .join(','),
    [profiles]
  );

  // Real-time Android OTP Relay Polling (/api/otp/latest) across ALL profiles' pairing codes (Web App only; Extension background.js handles relay polling natively)
  useEffect(() => {
    if (isChromeExtension()) return;
    const codes = allPairingCodesKey ? allPairingCodesKey.split(',').filter(Boolean) : [];
    if (!appEnabled || !liveSyncEnabled || mobileSenderMode || codes.length === 0) return;

    for (const code of codes) {
      if (lastOtpTsByCodeRef.current[code] === undefined) {
        lastOtpTsByCodeRef.current[code] = Date.now() - 120_000;
      }
    }

    let cancelled = false;
    const inExt = false;
    const poll = async () => {
      try {
        for (const code of codes) {
          if (cancelled) return;
          const sinceTs = lastOtpTsByCodeRef.current[code] || 0;
          const url = `/api/otp/latest?pairingCode=${encodeURIComponent(
            code
          )}&since=${sinceTs}`;
          const res = await fetch(url, {cache: 'no-store'});
          if (!res.ok) {
            if (!cancelled) setLastSyncStatus('error');
            continue;
          }
          const data = await res.json();
          if (cancelled) return;
          setLastSyncStatus('connected');

          if (data?.ok && Array.isArray(data.messages) && data.messages.length > 0) {
            const fresh = [...data.messages].reverse();
            for (const msg of fresh) {
              if (seenOtpIdsRef.current.has(msg.id)) continue;
              seenOtpIdsRef.current.add(msg.id);
              if (msg.receivedAt > (lastOtpTsByCodeRef.current[code] || 0)) {
                lastOtpTsByCodeRef.current[code] = msg.receivedAt;
              }
              handleIncomingAndroidOtp(
                {
                  id: msg.id,
                  sender: msg.sender || 'Android',
                  rawSms: msg.preview || `OTP ${msg.otpCode}`,
                  otpCode: msg.otpCode,
                  kind: msg.kind === 'payment' ? 'payment' : 'login',
                  receivedAt: new Date(msg.receivedAt).toLocaleTimeString(),
                },
                false,
                code
              );
              // Inside Chrome Extension, background.js owns /api/otp/ack so popup never steals OTP from live tabs
              if (!inExt) {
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
      }
    };

    const timer = window.setInterval(poll, 2000);
    poll();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [allPairingCodesKey, appEnabled, handleIncomingAndroidOtp, liveSyncEnabled, mobileSenderMode]);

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

      setAuthReady(false);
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
        onSignOut={handleGlobalSignOut}
        onOpenExtensionUpdater={() => {
          setActiveTab('settings');
          setSettingsSubTab('extension');
          window.setTimeout(() => {
            document.getElementById('extension-updater-section')?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          }, 120);
        }}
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
          setActiveTab('settings');
          setSettingsSubTab('extension');
          window.setTimeout(() => {
            document.getElementById('extension-updater-section')?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          }, 120);
        }}
      />

      {/* Universal Copyable OTP Receive Webhook Link — Visible on ALL Panels */}
      <OtpReceiveLinkBar
        lang={lang}
        pairingCode={activeProfile.androidPairingCode}
        profileLabel={activeProfile.label}
        latestOtp={otpEvents[0] || null}
        onLog={(level, en, bn) => addLog(level, en, bn)}
      />

      {/* Slot Open & Live Date Server Notification at the VERY TOP */}
      <TopSlotOpenBanner
        lang={lang}
        activeTab={activeTab}
        serverSync={serverSync}
        profiles={profiles}
        profileStates={profileStates}
        selectedProfileIds={selectedProfileIds}
        sirenActive={sirenActive}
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
            onClearSelectedProfiles={handleClearSelectedProfiles}
            onStartSelected={() => handleStartSelected()}
            onPauseSelected={handlePauseSelected}
            onStopSelected={handleStopSelected}
            onPauseAllRunning={handlePauseAllRunning}
            onStopAllRunning={handleStopAllRunning}
            onStartProfile={handleStartProfileById}
            onPauseResumeProfile={handlePauseResumeProfileById}
            onStopProfile={handleStopProfileById}
            onDownloadSlip={handleDownloadSlip}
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
            sirenActive={sirenActive}
            onStopSiren={handleStopEmergencySiren}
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
              onDownloadSlip={handleDownloadSlip}
              onShareSlip={handleShareSlip}
              onLog={(level, en, bn) => addLog(level, en, bn)}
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
                  <Crown className="h-3.5 w-3.5 shrink-0" />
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
            onLog={(level, en, bn) => addLog(level, en, bn)}
          />
        </Suspense>
      )}
    </div>
  );
}
