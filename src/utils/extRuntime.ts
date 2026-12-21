// Chrome Extension MV3 runtime bridge for Slot Master Pro 3.26.0.
// Completely inert on the normal web app; inside chrome-extension:// it seamlessly:
// 1. Routes relative /api/* fetches to the live relay backend URL
// 2. Seeds initial profiles & preferences from presets/ on first extension install
// 3. Prevents Chrome's toolbar popup from closing when opening OS file pickers (<input type="file">)
// 4. Syncs live automation state (Start/Pause/Stop/Power/Profile/OTP) with background.js & content.js

import type {ActiveTab, LiveOtpTimerState, ProfileSettings} from '../types';
import {IVAC_MISSIONS} from '../data/ivacCatalog';

interface ChromeWindowCreateOptions {
  url: string;
  type: 'popup' | 'normal';
  width?: number;
  height?: number;
  focused?: boolean;
}

interface ChromeApi {
  runtime?: {
    id?: string;
    lastError?: {message?: string};
    getURL?: (path: string) => string;
    getManifest?: () => {version?: string; name?: string};
    reload?: () => void;
    sendMessage?: (msg: Record<string, unknown>, cb?: (resp?: unknown) => void) => void;
  };
  storage?: {
    local?: {
      get?: (keys: string[], cb?: (items: Record<string, unknown>) => void) => Promise<Record<string, unknown>> | void;
      set?: (items: Record<string, unknown>, cb?: () => void) => void;
    };
    onChanged?: {
      addListener?: (
        cb: (
          changes: Record<string, {oldValue?: unknown; newValue?: unknown}>,
          areaName: string
        ) => void
      ) => void;
      removeListener?: (
        cb: (
          changes: Record<string, {oldValue?: unknown; newValue?: unknown}>,
          areaName: string
        ) => void
      ) => void;
    };
  };
  tabs?: {
    create?: (options: {url: string; active?: boolean}, cb?: () => void) => void;
  };
  windows?: {
    create?: (options: ChromeWindowCreateOptions, cb?: () => void) => void;
  };
}

declare global {
  interface Window {
    __SLOT_MASTER_IS_EXT__?: boolean;
    __SLOT_MASTER_API_BASE__?: string;
    __SLOT_MASTER_BUILD_ID__?: string;
    __SLOT_MASTER_BUILT_AT__?: string;
  }
}

const DEFAULT_PUBLIC_API_BASE =
  'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
const UI_STATE_KEY = 'ivac_pro_ext_ui_state_v1';
const STORAGE_PROFILES_KEY = 'ivac_pro_profiles_v1';
const STORAGE_PREFS_KEY = 'ivac_pro_prefs_v1';

let resolvedApiBase = DEFAULT_PUBLIC_API_BASE;
let runtimeInitialized = false;

function getChrome(): ChromeApi | undefined {
  return (globalThis as unknown as {chrome?: ChromeApi}).chrome;
}

export function isChromeExtension(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'chrome-extension:' ||
    Boolean(window.__SLOT_MASTER_IS_EXT__) ||
    Boolean(getChrome()?.runtime?.id)
  );
}

export function isChromeExtensionToolbarPopup(): boolean {
  if (!isChromeExtension() || typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  return mode !== 'window' && mode !== 'tab' && mode !== 'sidepanel';
}

export function getPublicOrigin(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_API_BASE;
  if (isChromeExtension()) {
    return (window.__SLOT_MASTER_API_BASE__ || resolvedApiBase || DEFAULT_PUBLIC_API_BASE).replace(
      /\/+$/,
      ''
    );
  }
  const origin = window.location.origin.replace(/\/+$/, '');
  return origin.includes('ais-dev-') ? origin.replace('ais-dev-', 'ais-pre-') : origin;
}

export function getInstalledExtensionBuildId(): string {
  if (typeof window === 'undefined') return '';
  return window.__SLOT_MASTER_BUILD_ID__ || '';
}

export function getInstalledExtensionBuiltAt(): string {
  if (typeof window === 'undefined') return '';
  return window.__SLOT_MASTER_BUILT_AT__ || '';
}

function isExtContextValid(): boolean {
  try {
    const ch = getChrome();
    return Boolean(ch?.runtime?.id);
  } catch {
    return false;
  }
}

export function reloadChromeExtension(): boolean {
  try {
    const ch = getChrome();
    if (isChromeExtension() && isExtContextValid() && ch?.runtime?.reload) {
      ch.runtime.reload();
      return true;
    }
  } catch {
    // Ignore invalidated context
  }
  return false;
}

export function openChromeExtensionsPage(): boolean {
  try {
    const ch = getChrome();
    if (isChromeExtension() && isExtContextValid() && ch?.tabs?.create) {
      ch.tabs.create({url: 'chrome://extensions', active: true}, () => {
        void ch.runtime?.lastError;
      });
      return true;
    }
  } catch {
    // Ignore invalidated context
  }
  return false;
}

export function saveExtUiState(activeTab: ActiveTab, activeProfileId: string): void {
  if (!isChromeExtension()) return;
  try {
    localStorage.setItem(
      UI_STATE_KEY,
      JSON.stringify({activeTab, activeProfileId, savedAt: Date.now()})
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadExtUiState(): {activeTab?: ActiveTab; activeProfileId?: string} | null {
  if (!isChromeExtension()) return null;
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      activeTab?: ActiveTab;
      activeProfileId?: string;
      savedAt?: number;
    };
    return parsed;
  } catch {
    return null;
  }
}

export function sendExtMessage(payload: Record<string, unknown>): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) return;
  try {
    ch.runtime.sendMessage(payload, () => {
      try {
        void ch.runtime?.lastError;
      } catch {
        // Ignore
      }
    });
  } catch {
    // Ignore when service worker is cycling or context invalidated
  }
}

export function buildExtProfilePayload(profile: ProfileSettings): Record<string, unknown> {
  const mission = IVAC_MISSIONS.find((m) => m.id === profile.missionId);
  const center = mission?.centers.find((c) => c.id === profile.centerId);
  const additionalBgdrNos = profile.webfiles
    .slice(1)
    .map((slot) => slot.extractedApplicant?.bgdrNo || '')
    .filter(Boolean);
  return {
    id: profile.id,
    label: profile.label,
    missionId: profile.missionId,
    missionName: mission?.nameEn || profile.missionId,
    centerId: profile.centerId,
    centerName: center?.nameEn || profile.centerId,
    visaCategory: profile.visaCategory,
    bgdrNo: profile.extractedApplicant?.bgdrNo || '',
    additionalBgdrNos,
    passportNo: profile.extractedApplicant?.passportNo || '',
    applicantName: profile.applicantName,
    dateOfBirth: profile.dateOfBirth || profile.extractedApplicant?.dateOfBirth || '',
    email: profile.email,
    phone: profile.phone,
    portalPassword: profile.portalPassword || '',
    portalUserNote: profile.portalUserNote || '',
    preferredDates: profile.preferredDates,
    retryIntervalSec: profile.retryIntervalSec,
    paymentProvider: profile.paymentProvider,
    autoSelectMission: profile.autoSelectMission !== false,
    autoFillOtp: profile.autoFillOtp !== false,
    autoJumpToPayment: profile.autoJumpToPayment !== false,
    androidPairingCode: profile.androidPairingCode,
  };
}

export function syncExtActiveProfile(
  profile: ProfileSettings,
  allProfiles?: ProfileSettings[]
): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const payload = buildExtProfilePayload(profile);
  const allPairingCodes = Array.from(
    new Set(
      [
        profile.androidPairingCode,
        ...(allProfiles || []).map((p) => p.androidPairingCode),
      ]
        .map((c) => String(c || '').trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const ch = getChrome();
  try {
    ch?.storage?.local?.set?.({
      activeProfileId: profile.id,
      activeProfile: payload,
      pairingCode: (profile.androidPairingCode || '').trim().toUpperCase(),
      allPairingCodes,
      relayBaseUrl: getPublicOrigin(),
      autoFillOnLoad: true,
      autoAdvanceSteps: true,
      ...(allProfiles ? {profiles: allProfiles.map(buildExtProfilePayload)} : {}),
    });
  } catch {
    // Ignore invalidated context
  }
  sendExtMessage({type: 'SYNC_PROFILE_TO_TABS', profile: payload});
}

export function hitLiveSignIn(profile: ProfileSettings): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const payload = buildExtProfilePayload(profile);
  sendExtMessage({
    type: 'HIT_LIVE_SIGNIN',
    profileId: profile.id,
    profile: payload,
    pairingCode: (profile.androidPairingCode || '').trim().toUpperCase(),
  });
}

export function hitMultiLiveSignIn(profiles: ProfileSettings[]): void {
  if (!isChromeExtension() || !isExtContextValid() || profiles.length === 0) return;
  sendExtMessage({
    type: 'HIT_MULTI_LIVE_SIGNIN',
    items: profiles.map((p) => ({
      profileId: p.id,
      profile: buildExtProfilePayload(p),
      pairingCode: (p.androidPairingCode || '').trim().toUpperCase(),
    })),
  });
}

export function resendLiveOtp(profile: ProfileSettings): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const payload = buildExtProfilePayload(profile);
  sendExtMessage({
    type: 'RESEND_OTP_ACTIVE_TAB',
    profileId: profile.id,
    profile: payload,
  });
}

export function openProfileLiveTab(profile: ProfileSettings, targetUrl?: string): boolean {
  if (!isChromeExtension() || !isExtContextValid()) return false;
  const payload = buildExtProfilePayload(profile);
  sendExtMessage({
    type: 'OPEN_PROFILE_TAB',
    profileId: profile.id,
    profile: payload,
    url: targetUrl || 'https://appointment.ivacbd.com/signin',
  });
  return true;
}

export async function queryBoundProfileTabs(): Promise<
  Record<string, {tabId: number; url: string; active: boolean}>
> {
  if (!isChromeExtension() || !isExtContextValid()) return {};
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) return {};
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.({type: 'GET_BOUND_TABS'}, (resp?: unknown) => {
        try {
          void ch.runtime?.lastError;
        } catch {
          // Ignore
        }
        const data = resp as {ok?: boolean; bindings?: Record<string, {tabId: number; url: string; active: boolean}>} | undefined;
        if (data?.ok && data.bindings && typeof data.bindings === 'object') {
          resolve(data.bindings);
        } else {
          resolve({});
        }
      });
    } catch {
      resolve({});
    }
  });
}

export interface CapturedCookieResult {
  ok: boolean;
  count: number;
  json: string;
  error?: string;
}

export async function captureLiveIvacCookies(): Promise<CapturedCookieResult> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {
      ok: false,
      count: 0,
      json: '',
      error: 'extension_required',
    };
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, count: 0, json: '', error: 'extension_required'};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.({type: 'CAPTURE_IVAC_COOKIES'}, (resp?: unknown) => {
        try {
          void ch.runtime?.lastError;
        } catch {
          // Ignore
        }
        const data = resp as Partial<CapturedCookieResult> | undefined;
        if (data?.ok && typeof data.json === 'string') {
          resolve({ok: true, count: Number(data.count) || 0, json: data.json});
        } else {
          resolve({
            ok: false,
            count: 0,
            json: '',
            error: data?.error || 'no_cookies_found',
          });
        }
      });
    } catch {
      resolve({ok: false, count: 0, json: '', error: 'capture_failed'});
    }
  });
}

export function pushOtpToLiveTab(
  otpCode: string,
  options?: {
    autoSubmit?: boolean;
    forceManual?: boolean;
    source?: 'auto' | 'manual';
    profileId?: string;
  }
): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const clean = String(otpCode || '').replace(/\D/g, '').slice(0, 8);
  if (clean.length < 4) return;
  sendExtMessage({
    type: 'FILL_OTP_ACTIVE_TAB',
    otpCode: clean,
    autoSubmit: options?.autoSubmit !== false,
    forceManual: Boolean(options?.forceManual),
    source: options?.source || (options?.forceManual ? 'manual' : 'auto'),
    profileId: options?.profileId || '',
  });
}

export interface ExtOtpRecord {
  id: string;
  otpCode: string;
  sender?: string;
  kind?: 'login' | 'payment';
  pairingCode?: string;
  receivedAt?: number;
  source?: 'auto' | 'manual' | 'webhook';
  forceManual?: boolean;
}

export interface ExtLiveStepRecord {
  id: string;
  step: string;
  detailEn: string;
  detailBn: string;
  level?: 'info' | 'success' | 'warn' | 'otp' | 'slot' | 'payment';
  ts: number;
}

export interface ExtLiveSlotEvent {
  id: string;
  profileId?: string;
  date: string;
  ts: number;
}

export interface ExtLiveDateServerStatus {
  source: 'live_ivac_tab' | 'live_probe' | 'relay_probe';
  reachable: boolean;
  serverOpen: boolean;
  liveStatus: 'dates_open' | 'no_slots_yet' | 'waiting_login' | 'cloudflare_or_busy' | 'offline' | 'open_ivac_tab';
  availableDates: string[];
  portalUrl: string;
  httpStatus?: number;
  latencyMs?: number;
  checkedAt: number;
  noteEn: string;
  noteBn: string;
}

export async function readExtLiveDateServerStatus(): Promise<ExtLiveDateServerStatus | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['liveDateServerStatus']);
    const val = res?.liveDateServerStatus as ExtLiveDateServerStatus | undefined;
    return val && typeof val === 'object' ? val : null;
  } catch {
    return null;
  }
}

export async function readExtLiveOtpTimerState(): Promise<LiveOtpTimerState | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['liveOtpTimerState']);
    const val = res?.liveOtpTimerState as LiveOtpTimerState | undefined;
    return val && typeof val === 'object' ? val : null;
  } catch {
    return null;
  }
}

export function requestExtLiveDateServerCheck(): void {
  sendExtMessage({type: 'CHECK_LIVE_DATE_SERVER'});
}

export function subscribeExtStorageEvents(handlers: {
  onOtpReceived?: (otp: ExtOtpRecord) => void;
  onLiveStep?: (step: ExtLiveStepRecord) => void;
  onLiveSlotFound?: (slot: ExtLiveSlotEvent) => void;
  onLiveDateServerStatus?: (status: ExtLiveDateServerStatus) => void;
  onLiveOtpTimer?: (timer: LiveOtpTimerState) => void;
}): () => void {
  if (!isChromeExtension() || !isExtContextValid()) return () => {};
  const ch = getChrome();
  if (!ch?.storage?.onChanged?.addListener) return () => {};

  const listener = (
    changes: Record<string, {oldValue?: unknown; newValue?: unknown}>,
    areaName: string
  ) => {
    if (areaName !== 'local') return;
    const otpVal = changes.lastReceivedOtp?.newValue as ExtOtpRecord | undefined;
    if (otpVal && otpVal.otpCode && handlers.onOtpReceived) {
      handlers.onOtpReceived(otpVal);
    }
    const stepVal = changes.liveStepEvent?.newValue as ExtLiveStepRecord | undefined;
    if (stepVal && stepVal.id && handlers.onLiveStep) {
      handlers.onLiveStep(stepVal);
    }
    const slotVal = changes.liveSlotFoundEvent?.newValue as ExtLiveSlotEvent | undefined;
    if (slotVal && slotVal.id && handlers.onLiveSlotFound) {
      handlers.onLiveSlotFound(slotVal);
    }
    const dsVal = changes.liveDateServerStatus?.newValue as ExtLiveDateServerStatus | undefined;
    if (dsVal && typeof dsVal === 'object' && handlers.onLiveDateServerStatus) {
      handlers.onLiveDateServerStatus(dsVal);
    }
    const otpTimerVal = changes.liveOtpTimerState?.newValue as LiveOtpTimerState | undefined;
    if (otpTimerVal && typeof otpTimerVal === 'object' && handlers.onLiveOtpTimer) {
      handlers.onLiveOtpTimer(otpTimerVal);
    }
  };

  try {
    ch.storage.onChanged.addListener(listener);
  } catch {
    return () => {};
  }

  return () => {
    try {
      ch.storage?.onChanged?.removeListener?.(listener);
    } catch {
      // Ignore
    }
  };
}

export function openPersistentExtensionWindow(extraQuery = ''): void {
  if (!isExtContextValid()) return;
  try {
    const ch = getChrome();
    const suffix = extraQuery ? `&${extraQuery.replace(/^&+/, '')}` : '';
    const targetUrl = ch?.runtime?.getURL
      ? ch.runtime.getURL(`popup.html?mode=window${suffix}`)
      : `popup.html?mode=window${suffix}`;
    if (ch?.windows?.create) {
      ch.windows.create(
        {
          url: targetUrl,
          type: 'popup',
          width: 520,
          height: 740,
          focused: true,
        },
        () => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          window.close();
        }
      );
    }
  } catch {
    // Ignore invalidated context
  }
}

function patchExtensionFetch(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const apiBase = (
        window.__SLOT_MASTER_API_BASE__ ||
        resolvedApiBase ||
        DEFAULT_PUBLIC_API_BASE
      ).replace(/\/+$/, '');

      if (typeof input === 'string' && input.startsWith('/api/')) {
        return nativeFetch(`${apiBase}${input}`, init);
      }
      if (input instanceof URL && input.protocol === 'chrome-extension:' && input.pathname.startsWith('/api/')) {
        return nativeFetch(`${apiBase}${input.pathname}${input.search}`, init);
      }
    } catch {
      // Fall through to native fetch
    }
    return nativeFetch(input, init);
  };
}

function installPopupFilePickerGuard(): void {
  if (!isChromeExtensionToolbarPopup()) return;
  // In Chrome's toolbar popup, native OS file dialogs close the popup before onChange fires.
  // Opening the exact same UI in a persistent extension window keeps file uploads working 100%.
  document.addEventListener(
    'click',
    (ev) => {
      const target = ev.target as HTMLElement | null;
      if (target instanceof HTMLInputElement && target.type === 'file') {
        ev.preventDefault();
        ev.stopPropagation();
        openPersistentExtensionWindow();
      }
    },
    true
  );
}

export function initExtensionRuntimeSync(): boolean {
  if (runtimeInitialized || !isChromeExtension()) return false;
  runtimeInitialized = true;

  if (window.__SLOT_MASTER_API_BASE__ && /^https?:\/\//i.test(window.__SLOT_MASTER_API_BASE__)) {
    resolvedApiBase = window.__SLOT_MASTER_API_BASE__.replace(/\/+$/, '');
  }

  // Apply standard 460px popup frame ONLY in Chrome's toolbar popup
  if (isChromeExtensionToolbarPopup()) {
    document.documentElement.classList.add('ext-popup-mode');
  } else {
    document.documentElement.classList.remove('ext-popup-mode');
  }

  // Patch relative /api/* fetches immediately (0ms synchronous)
  patchExtensionFetch();

  // Protect file uploads from Chrome's ephemeral toolbar popup focus-loss bug
  installPopupFilePickerGuard();

  // Only need async preset hydration on very first install when localStorage is empty
  try {
    return !localStorage.getItem(STORAGE_PROFILES_KEY);
  } catch {
    return false;
  }
}

export async function seedExtensionPresetsOnce(): Promise<void> {
  if (!isChromeExtension()) return;
  const ch = getChrome();
  const getExtAssetUrl = (rel: string) =>
    ch?.runtime?.getURL ? ch.runtime.getURL(rel) : `./${rel}`;

  await Promise.all([
    (async () => {
      try {
        if (!localStorage.getItem(STORAGE_PROFILES_KEY)) {
          const profRes = await fetch(getExtAssetUrl('presets/profiles.json'));
          if (profRes.ok) {
            const seeded = await profRes.json();
            if (Array.isArray(seeded) && seeded.length > 0) {
              localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(seeded));
            }
          }
        }
      } catch {
        // Ignore preset read errors
      }
    })(),
    (async () => {
      try {
        if (!localStorage.getItem(STORAGE_PREFS_KEY)) {
          const prefsRes = await fetch(getExtAssetUrl('presets/prefs.json'));
          if (prefsRes.ok) {
            const seededPrefs = await prefsRes.json();
            if (seededPrefs && typeof seededPrefs === 'object') {
              localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(seededPrefs));
            }
          }
        }
      } catch {
        // Ignore preset read errors
      }
    })(),
  ]);
}
