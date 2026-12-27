// Chrome Extension MV3 runtime bridge for Slot Master Pro 3.26.0.
// Completely inert on the normal web app; inside chrome-extension:// it seamlessly:
// 1. Routes relative /api/* fetches to the live relay backend URL
// 2. Seeds initial profiles & preferences from presets/ on first extension install
// 3. Prevents Chrome's toolbar popup from closing when opening OS file pickers (<input type="file">)
// 4. Syncs live automation state (Start/Pause/Stop/Power/Profile/OTP) with background.js & content.js

import type {
  ActiveTab,
  LiveOtpTimerState,
  LiveSessionLogoutAlert,
  LiveTabStageInfo,
  ProfileSettings,
} from '../types';
import {IVAC_MISSIONS} from '../data/ivacCatalog';
import {getPdfFile} from './pdfStore';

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
    paymentWalletNumber: profile.simPhone || profile.phone,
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

interface SyncedExtPdfItem {
  slotIndex: number;
  fileId: string;
  fileName: string;
  bgdrNo: string;
  base64: string;
}

interface SyncedExtProfilePdfBundle {
  profileId: string;
  signature: string;
  files: SyncedExtPdfItem[];
  updatedAt: number;
}

let lastSyncedPdfSignature = '';
let pdfSyncSequence = 0;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

async function buildProfilePdfBundle(profile: ProfileSettings): Promise<SyncedExtProfilePdfBundle> {
  const slots = (profile.webfiles || []).filter((s) => Boolean(s.fileId));
  const sig = `${profile.id}|${slots.map((s) => `${s.slotIndex}:${s.fileId}:${s.fileName || ''}`).join(',')}`;
  const files: SyncedExtPdfItem[] = [];
  for (const slot of slots) {
    if (!slot.fileId) continue;
    try {
      const stored = await getPdfFile(slot.fileId);
      if (!stored?.blob || stored.blob.size > 12 * 1024 * 1024) continue;
      const base64 = await blobToBase64(stored.blob);
      if (!base64) continue;
      files.push({
        slotIndex: slot.slotIndex,
        fileId: slot.fileId,
        fileName: slot.fileName || stored.name || `webfile-${slot.slotIndex + 1}.pdf`,
        bgdrNo: slot.extractedApplicant?.bgdrNo || profile.extractedApplicant?.bgdrNo || '',
        base64,
      });
    } catch {
      // Skip unreadable IndexedDB blob without blocking remaining slots
    }
  }
  return {
    profileId: profile.id,
    signature: sig,
    files,
    updatedAt: Date.now(),
  };
}

export async function syncExtProfilePdfs(
  profile: ProfileSettings,
  allProfiles?: ProfileSettings[]
): Promise<void> {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const targets =
    allProfiles && allProfiles.length > 0
      ? [profile, ...allProfiles.filter((p) => p.id !== profile.id)]
      : [profile];
  const combinedSig = targets
    .map(
      (p) =>
        `${p.id}:${(p.webfiles || [])
          .filter((s) => s.fileId)
          .map((s) => `${s.slotIndex}=${s.fileId}`)
          .join(',')}`
    )
    .join('||');
  const fullSig = `${profile.id}##${combinedSig}`;
  if (fullSig === lastSyncedPdfSignature) return;

  const seq = ++pdfSyncSequence;
  const activeBundle = await buildProfilePdfBundle(profile);
  if (seq !== pdfSyncSequence || !isExtContextValid()) return;

  const profilePdfsMap: Record<string, SyncedExtProfilePdfBundle> = {
    [profile.id]: activeBundle,
  };
  let totalBytes = activeBundle.files.reduce((acc, f) => acc + f.base64.length, 0);
  const MAX_TOTAL_B64 = 45 * 1024 * 1024;

  for (const other of targets.slice(1)) {
    const hasFiles = (other.webfiles || []).some((s) => Boolean(s.fileId));
    if (!hasFiles) {
      profilePdfsMap[other.id] = {
        profileId: other.id,
        signature: `${other.id}|`,
        files: [],
        updatedAt: Date.now(),
      };
      continue;
    }
    if (totalBytes >= MAX_TOTAL_B64) break;
    const bundle = await buildProfilePdfBundle(other);
    if (seq !== pdfSyncSequence || !isExtContextValid()) return;
    totalBytes += bundle.files.reduce((acc, f) => acc + f.base64.length, 0);
    profilePdfsMap[other.id] = bundle;
  }

  const ch = getChrome();
  try {
    ch?.storage?.local?.set?.({
      activeProfilePdfs: activeBundle,
      profilePdfsMap,
    });
    lastSyncedPdfSignature = fullSig;
  } catch {
    // Ignore invalidated context or transient quota error
  }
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
  void syncExtProfilePdfs(profile, allProfiles);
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

export interface ExtLiveCaptchaAlert {
  id: string;
  active: boolean;
  tabId: number;
  profileId: string;
  profileLabel: string;
  url: string;
  ts: number;
}

function normalizeLiveTabStages(raw: unknown): LiveTabStageInfo[] {
  if (!raw || typeof raw !== 'object') return [];
  const now = Date.now();
  const entries = Object.values(raw as Record<string, unknown>);
  return entries
    .filter((item): item is LiveTabStageInfo => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Partial<LiveTabStageInfo>;
      if (typeof obj.tabId !== 'number' || typeof obj.stage !== 'string') return false;
      if (typeof obj.updatedAt === 'number' && now - obj.updatedAt > 15 * 60 * 1000) return false;
      return true;
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function readExtLiveTabStages(): Promise<LiveTabStageInfo[]> {
  if (!isChromeExtension() || !isExtContextValid()) return [];
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return [];
  try {
    const res = await ch.storage.local.get(['liveTabStages']);
    return normalizeLiveTabStages(res?.liveTabStages);
  } catch {
    return [];
  }
}

export async function readExtLiveCaptchaAlert(): Promise<ExtLiveCaptchaAlert | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['liveCaptchaAlert']);
    const val = res?.liveCaptchaAlert as ExtLiveCaptchaAlert | undefined;
    if (!val || typeof val !== 'object' || !val.active) return null;
    if (typeof val.ts === 'number' && Date.now() - val.ts > 10 * 60 * 1000) return null;
    return val;
  } catch {
    return null;
  }
}

export function focusExtTab(tabId: number): void {
  if (!isChromeExtension() || !isExtContextValid() || !Number.isFinite(tabId)) return;
  sendExtMessage({type: 'FOCUS_TAB', tabId});
}

export function clearExtCaptchaAlert(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const ch = getChrome();
  try {
    ch?.storage?.local?.set?.({
      liveCaptchaAlert: {
        id: 'cleared-' + Date.now(),
        active: false,
        tabId: 0,
        profileId: '',
        profileLabel: '',
        url: '',
        ts: Date.now(),
      },
    });
  } catch {
    // Ignore invalidated context
  }
}

export async function readExtLiveSessionLogoutAlert(): Promise<LiveSessionLogoutAlert | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['liveSessionLogoutAlert']);
    const val = res?.liveSessionLogoutAlert as LiveSessionLogoutAlert | undefined;
    if (!val || typeof val !== 'object' || !val.active) return null;
    if (typeof val.ts === 'number' && Date.now() - val.ts > 15 * 60 * 1000) return null;
    return val;
  } catch {
    return null;
  }
}

export function clearExtSessionLogoutAlert(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'CLEAR_SESSION_LOGOUT_ALERT'});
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
  onLiveTabStages?: (tabs: LiveTabStageInfo[]) => void;
  onLiveCaptchaAlert?: (alert: ExtLiveCaptchaAlert) => void;
  onLiveSessionLogoutAlert?: (alert: LiveSessionLogoutAlert) => void;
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
    if ('liveTabStages' in changes && handlers.onLiveTabStages) {
      handlers.onLiveTabStages(normalizeLiveTabStages(changes.liveTabStages?.newValue));
    }
    const capVal = changes.liveCaptchaAlert?.newValue as ExtLiveCaptchaAlert | undefined;
    if (capVal && typeof capVal === 'object' && handlers.onLiveCaptchaAlert) {
      handlers.onLiveCaptchaAlert(capVal);
    }
    const logoutVal = changes.liveSessionLogoutAlert?.newValue as LiveSessionLogoutAlert | undefined;
    if (logoutVal && typeof logoutVal === 'object' && handlers.onLiveSessionLogoutAlert) {
      handlers.onLiveSessionLogoutAlert(logoutVal);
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
