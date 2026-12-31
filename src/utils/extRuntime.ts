// Chrome Extension MV3 runtime bridge for Slot Master Pro 3.26.0.
// Completely inert on the normal web app; inside chrome-extension:// it seamlessly:
// 1. Routes relative /api/* fetches to the live relay backend URL
// 2. Seeds initial profiles & preferences from presets/ on first extension install
// 3. Prevents Chrome's toolbar popup from closing when opening OS file pickers (<input type="file">)
// 4. Syncs live automation state (Start/Pause/Stop/Power/Profile/OTP) with background.js & content.js

import type {
  ActiveTab,
  LiveOtpTimerState,
  LivePaymentLinkAlert,
  LivePaymentSlipCapturedEvent,
  LiveSessionLogoutAlert,
  LiveTabStageInfo,
  ProfileSettings,
  TabWatchdogConfig,
  TabWatchdogEvent,
  TabWatchdogState,
} from '../types';
import {IVAC_MISSIONS} from '../data/ivacCatalog';
import {getPdfFile} from './pdfStore';
import {evaluateStrictPreUploadIdentity, type FailoverReason} from './runnerSafeguards';
import type {
  PaymentSessionRecoverySnapshot,
  SlotLockClaim,
  SlotLockConfig,
} from './slotLock';

export interface LiveIdentityMismatchAlert {
  id: string;
  active: boolean;
  tabId: number;
  profileId: string;
  profileLabel: string;
  source: 'profile_check' | 'live_dom';
  mismatches: string[];
  expectedPassport?: string;
  detectedPassport?: string;
  expectedDob?: string;
  detectedDob?: string;
  url: string;
  ts: number;
}

export interface LiveFailoverEvent {
  id: string;
  at: number;
  tabId: number;
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  reason: FailoverReason;
  detailEn: string;
  detailBn: string;
  skippedForIdentityCount?: number;
  url?: string;
}

interface ChromeWindowBounds {
  id?: number;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  type?: string;
}

interface ChromeWindowCreateOptions {
  url: string;
  type: 'popup' | 'normal';
  width?: number;
  height?: number;
  left?: number;
  top?: number;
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
    query?: (
      queryInfo: Record<string, unknown>
    ) => Promise<Array<{id?: number; url?: string; active?: boolean; title?: string}>>;
  };
  windows?: {
    create?: (
      options: ChromeWindowCreateOptions,
      cb?: (created?: ChromeWindowBounds) => void
    ) => void;
    getCurrent?: (cb: (win?: ChromeWindowBounds) => void) => void;
    getLastFocused?: (
      opts: {windowTypes?: string[]},
      cb: (win?: ChromeWindowBounds) => void
    ) => void;
    update?: (
      windowId: number,
      updateInfo: {left?: number; top?: number; width?: number; height?: number; focused?: boolean},
      cb?: () => void
    ) => void;
  };
}

declare global {
  interface Window {
    __SLOT_MASTER_IS_EXT__?: boolean;
    __SLOT_MASTER_API_BASE__?: string;
    __SLOT_MASTER_UPDATE_ORIGIN__?: string;
    __SLOT_MASTER_BUILD_ID__?: string;
    __SLOT_MASTER_MANIFEST_VERSION__?: string;
    __SLOT_MASTER_BUILT_AT__?: string;
  }
}

const DEFAULT_PUBLIC_API_BASE =
  'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
const DEFAULT_DEV_UPDATE_ORIGIN =
  'https://ais-dev-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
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

const CUSTOM_RELAY_URL_KEY = 'smp_custom_relay_base_url_v1';

export function normalizeRelayBaseUrlInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname) return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getSavedRelayBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(CUSTOM_RELAY_URL_KEY) || '';
    return normalizeRelayBaseUrlInput(raw);
  } catch {
    return '';
  }
}

export function saveCustomRelayBaseUrl(rawUrl: string): string {
  const normalized = normalizeRelayBaseUrlInput(rawUrl);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(CUSTOM_RELAY_URL_KEY, normalized);
      } else {
        window.localStorage.removeItem(CUSTOM_RELAY_URL_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    if (normalized) {
      resolvedApiBase = normalized;
      window.__SLOT_MASTER_API_BASE__ = normalized;
    }
  }
  if (isChromeExtension() && isExtContextValid()) {
    const ch = getChrome();
    const targetUrl = normalized || DEFAULT_PUBLIC_API_BASE;
    try {
      ch?.storage?.local?.set?.({relayBaseUrl: targetUrl});
      sendExtMessage({type: 'SET_RELAY_BASE_URL', relayBaseUrl: targetUrl});
    } catch {
      // Ignore invalidated context
    }
  }
  return normalized;
}

export function getPublicOrigin(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_API_BASE;
  const saved = getSavedRelayBaseUrl();
  if (saved) return saved;
  if (isChromeExtension()) {
    return (window.__SLOT_MASTER_API_BASE__ || resolvedApiBase || DEFAULT_PUBLIC_API_BASE).replace(
      /\/+$/,
      ''
    );
  }
  const origin = window.location.origin.replace(/\/+$/, '');
  return origin.includes('ais-dev-') ? origin.replace('ais-dev-', 'ais-pre-') : origin;
}

export function getActiveApiBaseForBrowserFetch(customRelayUrl?: string): string {
  const explicit = normalizeRelayBaseUrlInput(customRelayUrl || '') || getSavedRelayBaseUrl();
  if (typeof window === 'undefined') return explicit || DEFAULT_PUBLIC_API_BASE;
  if (isChromeExtension()) {
    return explicit || getPublicOrigin();
  }
  const currentOrigin = window.location.origin.replace(/\/+$/, '');
  // On the web app (including ais-dev-*.run.app), always use same-origin relative path unless
  // the user explicitly configured a distinct external relay server (not just ais-dev -> ais-pre).
  if (explicit && explicit !== currentOrigin) {
    const isSiblingPreview =
      currentOrigin.includes('ais-dev-') &&
      explicit === currentOrigin.replace('ais-dev-', 'ais-pre-');
    if (!isSiblingPreview) {
      return explicit;
    }
  }
  return '';
}

export function getPreferredUpdateOrigin(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_API_BASE;
  if (isChromeExtension()) {
    const savedCustom = getSavedRelayBaseUrl();
    if (savedCustom && !savedCustom.includes('ais-dev-')) {
      return savedCustom.replace(/\/+$/, '');
    }
    const explicit = (window.__SLOT_MASTER_UPDATE_ORIGIN__ || '').replace(/\/+$/, '');
    if (explicit) {
      return explicit.includes('ais-dev-')
        ? explicit.replace('ais-dev-', 'ais-pre-')
        : explicit;
    }
    const apiBase = (window.__SLOT_MASTER_API_BASE__ || resolvedApiBase || DEFAULT_PUBLIC_API_BASE).replace(
      /\/+$/,
      ''
    );
    return apiBase.includes('ais-dev-')
      ? apiBase.replace('ais-dev-', 'ais-pre-')
      : apiBase;
  }
  return window.location.origin.replace(/\/+$/, '');
}

export function getInstalledExtensionBuildId(): string {
  if (typeof window === 'undefined') return '';
  return window.__SLOT_MASTER_BUILD_ID__ || '';
}

export function getInstalledExtensionManifestVersion(): string {
  if (typeof window === 'undefined') return '';
  if (window.__SLOT_MASTER_MANIFEST_VERSION__) return window.__SLOT_MASTER_MANIFEST_VERSION__;
  try {
    const manifestVer = getChrome()?.runtime?.getManifest?.()?.version;
    if (manifestVer) return manifestVer;
  } catch {
    // Ignore
  }
  return '';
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
  const additionalPassports = profile.webfiles
    .slice(1)
    .map((slot) => slot.extractedApplicant?.passportNo || '')
    .filter(Boolean);
  const strictIdentity = evaluateStrictPreUploadIdentity(profile);
  const extractedPassportNo =
    profile.webfiles?.[0]?.extractedApplicant?.passportNo ||
    profile.extractedApplicant?.passportNo ||
    '';
  const extractedDateOfBirth =
    profile.webfiles?.[0]?.extractedApplicant?.dateOfBirth ||
    profile.extractedApplicant?.dateOfBirth ||
    '';
  return {
    id: profile.id,
    label: profile.label,
    priorityTag: profile.priorityTag || 'normal',
    missionId: profile.missionId,
    missionName: mission?.nameEn || profile.missionId,
    centerId: profile.centerId,
    centerName: center?.nameEn || profile.centerId,
    visaCategory: profile.visaCategory,
    bgdrNo: profile.extractedApplicant?.bgdrNo || '',
    additionalBgdrNos,
    additionalPassports,
    passportNo: extractedPassportNo,
    extractedPassportNo,
    applicantName: profile.applicantName,
    dateOfBirth: profile.dateOfBirth || extractedDateOfBirth || '',
    profileDateOfBirth: profile.dateOfBirth || '',
    extractedDateOfBirth,
    identityMismatchBlocked: !profile.isDemo && !strictIdentity.passed,
    identityMismatchReasons: strictIdentity.blockers.map((b) => b.reasonEn),
    identityMismatchReasonsBn: strictIdentity.blockers.map((b) => b.reasonBn),
    email: profile.email,
    phone: profile.phone,
    primaryApplicantPhone: profile.extractedApplicant?.mobileNo || '',
    paymentWalletNumber: profile.simPhone || profile.phone,
    portalPassword: profile.portalPassword || '',
    portalUserNote: profile.portalUserNote || '',
    preferredDates: profile.preferredDates,
    retryIntervalSec: profile.retryIntervalSec,
    maxAttemptsPerDate: Math.max(1, Math.min(10, Number(profile.maxAttemptsPerDate) || 3)),
    smartDateRotation: profile.smartDateRotation !== false,
    autoFailoverOnBlock: profile.autoFailoverOnBlock !== false,
    hasLastConfirmed: Boolean(profile.lastConfirmed),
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
        // Never inherit primary applicant's BGDR onto secondary family-member slots;
        // doing so causes multi-PDF upload to falsely mark PDF #2+ as confirmed after PDF #1 uploads.
        bgdrNo:
          slot.extractedApplicant?.bgdrNo ||
          (slot.slotIndex === 0 ? profile.extractedApplicant?.bgdrNo || '' : ''),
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
  allProfiles?: ProfileSettings[],
  force = false,
  options?: {forceConfirmContinue?: boolean; autoUploadQueue?: boolean}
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
  if (!force && fullSig === lastSyncedPdfSignature) return;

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
  const expectedActiveSlots = (profile.webfiles || []).filter((s) => Boolean(s.fileId)).length;
  const activeFullyLoaded = activeBundle.files.length >= expectedActiveSlots;
  try {
    await new Promise<void>((resolve) => {
      if (!ch?.storage?.local?.set) {
        resolve();
        return;
      }
      ch.storage.local.set({activeProfilePdfs: activeBundle}, () => {
        const err = ch.runtime?.lastError;
        if (!err && activeFullyLoaded) {
          lastSyncedPdfSignature = fullSig;
        }
        resolve();
      });
    });
    // Store full multi-profile map separately so large secondary profiles never block activeProfilePdfs
    ch?.storage?.local?.set?.({profilePdfsMap}, () => {
      try {
        void ch.runtime?.lastError;
      } catch {
        // Ignore
      }
    });
    // Immediately push active profile PDFs directly to live IVAC tabs without waiting for polling
    if (activeBundle.files.length > 0) {
      sendExtMessage({
        type: 'SYNC_PDFS_TO_TABS',
        activeProfilePdfs: activeBundle,
        forceConfirmContinue: Boolean(options?.forceConfirmContinue),
        autoUploadQueue: Boolean(options?.autoUploadQueue),
      });
    }
  } catch {
    // Ignore invalidated context or transient quota error
  }
}

function isDemoProfileRecord(p: ProfileSettings | Record<string, unknown> | null | undefined): boolean {
  if (!p || typeof p !== 'object') return true;
  const rec = p as Record<string, unknown>;
  if (rec.isDemo === true) return true;
  const id = String(rec.id || '').trim().toLowerCase();
  if (id === 'profile-demo-sandbox' || id.startsWith('demo-')) return true;
  const email = String(rec.email || '').trim().toLowerCase();
  if (email === 'demo.test@slotmaster.local' || email.endsWith('@example.com')) return true;
  const phoneDigits = String(rec.phone || '').replace(/\D/g, '');
  if (phoneDigits.length >= 10 && phoneDigits.slice(-10) === '1700000000') return true;
  const label = String(rec.label || '').trim().toLowerCase();
  if (/demo\s*test\s*profile|demo\s*sandbox/.test(label)) return true;
  return false;
}

export function syncExtActiveProfile(
  profile: ProfileSettings,
  allProfiles?: ProfileSettings[]
): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const isTargetDemo = isDemoProfileRecord(profile);
  const realAllProfiles = allProfiles
    ? allProfiles.filter((p) => !isDemoProfileRecord(p))
    : undefined;
  const realPayloads = realAllProfiles ? realAllProfiles.map(buildExtProfilePayload) : undefined;
  const payload = buildExtProfilePayload(profile);
  const allPairingCodes = Array.from(
    new Set(
      [
        ...(isTargetDemo ? [] : [profile.androidPairingCode]),
        ...(realAllProfiles || []).map((p) => p.androidPairingCode),
      ]
        .map((c) => String(c || '').trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const fallbackReal = isTargetDemo && realAllProfiles && realAllProfiles.length > 0
    ? realAllProfiles[0]
    : null;
  const effectiveActive = fallbackReal || (isTargetDemo ? null : profile);
  const effectivePayload = effectiveActive ? buildExtProfilePayload(effectiveActive) : null;
  const ch = getChrome();
  try {
    ch?.storage?.local?.set?.({
      ...(effectiveActive && effectivePayload
        ? {
            activeProfileId: effectiveActive.id,
            activeProfile: effectivePayload,
            pairingCode: (effectiveActive.androidPairingCode || '').trim().toUpperCase(),
          }
        : {}),
      allPairingCodes,
      relayBaseUrl: getPublicOrigin(),
      autoFillOnLoad: true,
      autoAdvanceSteps: true,
      ...(realPayloads
        ? {
            profiles: realPayloads,
            savedProfiles: realPayloads,
          }
        : {}),
    });
  } catch {
    // Ignore invalidated context
  }
  if (effectivePayload) {
    sendExtMessage({type: 'SYNC_PROFILE_TO_TABS', profile: effectivePayload});
    void syncExtProfilePdfs(effectiveActive as ProfileSettings, realAllProfiles);
  } else if (!isTargetDemo) {
    sendExtMessage({type: 'SYNC_PROFILE_TO_TABS', profile: payload});
    void syncExtProfilePdfs(profile, realAllProfiles);
  }
}

export function syncExtensionAudioPrefs(enabled: boolean, volume: number): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const ch = getChrome();
  const safeVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.8));
  try {
    ch?.storage?.local?.set?.({
      soundEnabled: Boolean(enabled),
      soundVolume: safeVolume,
    });
  } catch {
    // Ignore invalidated context
  }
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
  availableSlots?: string[];
  dateSlotCounts?: Record<string, number>;
  openSlotCount?: number;
  missionLabel?: string;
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

export function reloadExtTab(tabId: number): boolean {
  if (!isChromeExtension() || !isExtContextValid() || !Number.isFinite(tabId) || tabId <= 0) {
    return false;
  }
  sendExtMessage({type: 'WATCHDOG_RELOAD_TAB', tabId});
  const ch = getChrome() as unknown as {
    tabs?: {reload?: (id: number, props?: {bypassCache?: boolean}) => void};
  };
  try {
    if (typeof ch?.tabs?.reload === 'function') {
      ch.tabs.reload(tabId, {bypassCache: true});
      return true;
    }
  } catch {
    // Fallback to focusing tab
  }
  return true;
}

export async function readExtTabWatchdogData(): Promise<{
  config: TabWatchdogConfig | null;
  state: TabWatchdogState | null;
  events: TabWatchdogEvent[];
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {config: null, state: null, events: []};
  }
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return {config: null, state: null, events: []};
  try {
    const res = await ch.storage.local.get([
      'tabWatchdogConfig',
      'tabWatchdogState',
      'tabWatchdogEvents',
    ]);
    return {
      config:
        res?.tabWatchdogConfig && typeof res.tabWatchdogConfig === 'object'
          ? (res.tabWatchdogConfig as TabWatchdogConfig)
          : null,
      state:
        res?.tabWatchdogState && typeof res.tabWatchdogState === 'object'
          ? (res.tabWatchdogState as TabWatchdogState)
          : null,
      events: Array.isArray(res?.tabWatchdogEvents)
        ? (res.tabWatchdogEvents as TabWatchdogEvent[])
        : [],
    };
  } catch {
    return {config: null, state: null, events: []};
  }
}

export function setExtTabWatchdogConfig(config: TabWatchdogConfig): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'WATCHDOG_SET_CONFIG', config});
}

export function runExtTabWatchdogNow(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'WATCHDOG_RUN_NOW'});
}

export function clearExtTabWatchdogEvents(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'WATCHDOG_CLEAR_EVENTS'});
}

export function setExtSlotLockConfig(config: SlotLockConfig): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'SLOT_LOCK_SET_CONFIG', config});
}

export async function readExtSlotLockState(): Promise<{
  config: SlotLockConfig | null;
  hold: SlotLockClaim | null;
  claims: Record<string, SlotLockClaim>;
  recovery: PaymentSessionRecoverySnapshot | null;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {config: null, hold: null, claims: {}, recovery: null};
  }
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return {config: null, hold: null, claims: {}, recovery: null};
  try {
    const res = await ch.storage.local.get([
      'slotLockConfig',
      'liveSlotLockHold',
      'slotLockClaims',
      'livePaymentRecoverySnapshot',
    ]);
    return {
      config:
        res?.slotLockConfig && typeof res.slotLockConfig === 'object'
          ? (res.slotLockConfig as SlotLockConfig)
          : null,
      hold:
        res?.liveSlotLockHold && typeof res.liveSlotLockHold === 'object'
          ? (res.liveSlotLockHold as SlotLockClaim)
          : null,
      claims:
        res?.slotLockClaims && typeof res.slotLockClaims === 'object'
          ? (res.slotLockClaims as Record<string, SlotLockClaim>)
          : {},
      recovery:
        res?.livePaymentRecoverySnapshot && typeof res.livePaymentRecoverySnapshot === 'object'
          ? (res.livePaymentRecoverySnapshot as PaymentSessionRecoverySnapshot)
          : null,
    };
  } catch {
    return {config: null, hold: null, claims: {}, recovery: null};
  }
}

export async function claimExtSlotLock(params: {
  profileId: string;
  profileLabel: string;
  date: string;
  timeSlot?: string;
  status?: 'locking' | 'payment_locked';
  tabId?: number;
}): Promise<{
  ok: boolean;
  granted: boolean;
  conflictOwner?: string;
  slotKey?: string;
  claim?: SlotLockClaim;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, granted: true};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, granted: true};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.(
        {
          type: 'SLOT_CLAIM',
          profileId: params.profileId,
          profileLabel: params.profileLabel,
          date: params.date,
          timeSlot: params.timeSlot || '',
          status: params.status || 'locking',
          tabId: params.tabId || 0,
        },
        (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // ignore
          }
          const d = resp as
            | {
                ok?: boolean;
                granted?: boolean;
                conflictOwner?: string;
                slotKey?: string;
                claim?: SlotLockClaim;
              }
            | undefined;
          resolve({
            ok: Boolean(d?.ok),
            granted: d?.granted !== false,
            conflictOwner: d?.conflictOwner,
            slotKey: d?.slotKey,
            claim: d?.claim,
          });
        }
      );
    } catch {
      resolve({ok: false, granted: true});
    }
  });
}

export async function restoreExtPaymentSessionAndRetry(opts?: {
  tabId?: number;
  url?: string;
  errorCode?: string;
  manual?: boolean;
}): Promise<{
  ok: boolean;
  restored?: number;
  total?: number;
  snapshot?: PaymentSessionRecoverySnapshot;
  error?: string;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, error: 'extension_required'};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, error: 'extension_required'};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.(
        {
          type: 'RESTORE_PAYMENT_SESSION_AND_RETRY',
          tabId: opts?.tabId || 0,
          url: opts?.url || '',
          errorCode: opts?.errorCode || 'MANUAL_RETRY',
          manual: opts?.manual !== false,
        },
        (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          const data = resp as
            | {
                ok?: boolean;
                restored?: number;
                total?: number;
                snapshot?: PaymentSessionRecoverySnapshot;
                error?: string;
              }
            | undefined;
          if (data?.ok) {
            resolve({
              ok: true,
              restored: Number(data.restored) || 0,
              total: Number(data.total) || 0,
              snapshot: data.snapshot,
            });
          } else {
            resolve({ok: false, error: data?.error || 'restore_failed'});
          }
        }
      );
    } catch {
      resolve({ok: false, error: 'restore_failed'});
    }
  });
}

export async function getExtPaymentRecoveryCookies(): Promise<{
  ok: boolean;
  count: number;
  json: string;
  header: string;
  paymentUrl: string;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, count: 0, json: '', header: '', paymentUrl: ''};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, count: 0, json: '', header: '', paymentUrl: ''};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.({type: 'GET_PAYMENT_RECOVERY_COOKIES'}, (resp?: unknown) => {
        try {
          void ch.runtime?.lastError;
        } catch {
          // Ignore
        }
        const data = resp as
          | {ok?: boolean; count?: number; json?: string; header?: string; paymentUrl?: string}
          | undefined;
        if (data?.ok) {
          resolve({
            ok: true,
            count: Number(data.count) || 0,
            json: String(data.json || ''),
            header: String(data.header || ''),
            paymentUrl: String(data.paymentUrl || ''),
          });
        } else {
          resolve({ok: false, count: 0, json: '', header: '', paymentUrl: ''});
        }
      });
    } catch {
      resolve({ok: false, count: 0, json: '', header: '', paymentUrl: ''});
    }
  });
}

export function clearExtPaymentRecoverySnapshot(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'CLEAR_PAYMENT_RECOVERY_SNAPSHOT'});
}

export async function captureExtUrlCookies(targetUrl?: string): Promise<{
  ok: boolean;
  count: number;
  json: string;
  header: string;
  url: string;
  error?: string;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, count: 0, json: '', header: '', url: '', error: 'not_extension'};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, count: 0, json: '', header: '', url: '', error: 'no_runtime'};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.(
        {type: 'CAPTURE_URL_COOKIES', url: String(targetUrl || '').trim()},
        (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          const data = resp as
            | {
                ok?: boolean;
                count?: number;
                json?: string;
                header?: string;
                url?: string;
                error?: string;
              }
            | undefined;
          if (data?.ok) {
            resolve({
              ok: true,
              count: Number(data.count) || 0,
              json: String(data.json || ''),
              header: String(data.header || ''),
              url: String(data.url || ''),
            });
          } else {
            resolve({
              ok: false,
              count: 0,
              json: '',
              header: '',
              url: '',
              error: data?.error || 'no_cookies',
            });
          }
        }
      );
    } catch {
      resolve({ok: false, count: 0, json: '', header: '', url: '', error: 'send_failed'});
    }
  });
}

export async function openExtUrlNewTab(targetUrl: string): Promise<{
  ok: boolean;
  tabId?: number;
  url?: string;
  error?: string;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, error: 'not_extension'};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, error: 'no_runtime'};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.(
        {type: 'OPEN_URL_NEW_TAB', url: String(targetUrl || '').trim()},
        (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          const data = resp as
            | {ok?: boolean; tabId?: number; url?: string; error?: string}
            | undefined;
          if (data?.ok) {
            resolve({ok: true, tabId: data.tabId, url: data.url});
          } else {
            resolve({ok: false, error: data?.error || 'open_failed'});
          }
        }
      );
    } catch {
      resolve({ok: false, error: 'send_failed'});
    }
  });
}

export async function openExtUrlWithCookies(
  targetUrl: string,
  fallbackCookieString = ''
): Promise<{
  ok: boolean;
  tabId?: number;
  restoredCookies?: number;
  url?: string;
  error?: string;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {ok: false, error: 'not_extension'};
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return {ok: false, error: 'no_runtime'};
  }
  return new Promise((resolve) => {
    try {
      ch.runtime?.sendMessage?.(
        {
          type: 'OPEN_URL_WITH_COOKIES',
          url: String(targetUrl || '').trim(),
          cookieString: String(fallbackCookieString || '').trim(),
        },
        (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          const data = resp as
            | {ok?: boolean; tabId?: number; restoredCookies?: number; url?: string; error?: string}
            | undefined;
          if (data?.ok) {
            resolve({
              ok: true,
              tabId: data.tabId,
              restoredCookies: Number(data.restoredCookies || 0),
              url: data.url,
            });
          } else {
            resolve({ok: false, error: data?.error || 'open_with_cookies_failed'});
          }
        }
      );
    } catch {
      resolve({ok: false, error: 'send_failed'});
    }
  });
}

export async function readExtActiveLiveTabUrl(): Promise<string> {
  if (!isChromeExtension() || !isExtContextValid()) return '';
  const ch = getChrome();
  if (ch?.runtime?.sendMessage) {
    const fromBg = await new Promise<string>((resolve) => {
      try {
        ch.runtime?.sendMessage?.({type: 'GET_ACTIVE_LIVE_TAB_URL'}, (resp?: unknown) => {
          try {
            void ch.runtime?.lastError;
          } catch {
            // Ignore
          }
          const data = resp as {ok?: boolean; url?: string} | undefined;
          resolve(data?.ok && typeof data.url === 'string' ? data.url : '');
        });
      } catch {
        resolve('');
      }
    });
    if (fromBg) return fromBg;
  }
  try {
    const tabs = await ch?.tabs?.query?.({});
    if (Array.isArray(tabs)) {
      const ivacTab = tabs.find((t) =>
        typeof t.url === 'string' &&
        /ivacbd\.com|sslcommerz|bkash|nagad|shurjopay|upay|rocket/i.test(t.url)
      );
      if (ivacTab?.url) return ivacTab.url;
      const activeHttpTab = tabs.find(
        (t) => t.active && typeof t.url === 'string' && /^https?:\/\//i.test(t.url)
      );
      if (activeHttpTab?.url) return activeHttpTab.url;
    }
  } catch {
    // Ignore tabs query failure
  }
  return '';
}

export interface ExtAutoStuckPageInfo {
  url: string;
  reason: string;
  reasonEn?: string;
  reasonBn?: string;
  tabId?: number;
  profileId?: string;
  profileLabel?: string;
  capturedAt: number;
}

function normalizeStuckHistoryList(raw: unknown): ExtAutoStuckPageInfo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ExtAutoStuckPageInfo =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ExtAutoStuckPageInfo).url === 'string' &&
        (item as ExtAutoStuckPageInfo).url.length > 0
    )
    .slice(0, 5);
}

export async function readExtAutoStuckPage(): Promise<{
  lastUrl: string;
  liveTabUrl: string;
  info: ExtAutoStuckPageInfo | null;
  history: ExtAutoStuckPageInfo[];
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {lastUrl: '', liveTabUrl: '', info: null, history: []};
  }
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return {lastUrl: '', liveTabUrl: '', info: null, history: []};
  try {
    const res = await ch.storage.local.get([
      'lastStuckPageUrl',
      'lastLiveIvacTabUrl',
      'autoStuckPageInfo',
      'stuckUrlHistory',
    ]);
    const rawInfo = res?.autoStuckPageInfo as ExtAutoStuckPageInfo | undefined;
    const validInfo =
      rawInfo &&
      typeof rawInfo === 'object' &&
      typeof rawInfo.url === 'string' &&
      rawInfo.url.length > 0
        ? rawInfo
        : null;
    const liveTabUrl =
      typeof res?.lastLiveIvacTabUrl === 'string' ? res.lastLiveIvacTabUrl : '';
    const lastUrl =
      typeof res?.lastStuckPageUrl === 'string' && res.lastStuckPageUrl
        ? res.lastStuckPageUrl
        : validInfo?.url || liveTabUrl || '';
    const history = normalizeStuckHistoryList(res?.stuckUrlHistory);
    return {lastUrl, liveTabUrl, info: validInfo, history};
  } catch {
    return {lastUrl: '', liveTabUrl: '', info: null, history: []};
  }
}

export function saveExtStuckPageUrl(url: string, clearAutoInfo = false): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  const ch = getChrome();
  try {
    const payload: Record<string, unknown> = {lastStuckPageUrl: String(url || '')};
    if (clearAutoInfo) {
      payload.autoStuckPageInfo = null;
    }
    ch?.storage?.local?.set?.(payload);
  } catch {
    // Ignore invalidated context
  }
}

export function subscribeExtAutoStuckPage(handlers: {
  onAutoCaptured?: (info: ExtAutoStuckPageInfo | null) => void;
  onManualUrlChange?: (url: string) => void;
  onLiveTabUrlChange?: (url: string) => void;
  onHistoryChange?: (history: ExtAutoStuckPageInfo[]) => void;
}): () => void {
  if (!isChromeExtension() || !isExtContextValid()) return () => {};
  const ch = getChrome();
  if (!ch?.storage?.onChanged?.addListener) return () => {};
  const listener = (
    changes: Record<string, {oldValue?: unknown; newValue?: unknown}>,
    areaName: string
  ) => {
    if (areaName !== 'local') return;
    if (changes.autoStuckPageInfo && handlers.onAutoCaptured) {
      const next = changes.autoStuckPageInfo.newValue;
      const valid =
        next &&
        typeof next === 'object' &&
        typeof (next as ExtAutoStuckPageInfo).url === 'string' &&
        (next as ExtAutoStuckPageInfo).url.length > 0
          ? (next as ExtAutoStuckPageInfo)
          : null;
      handlers.onAutoCaptured(valid);
    } else if (changes.lastStuckPageUrl && handlers.onManualUrlChange) {
      handlers.onManualUrlChange(String(changes.lastStuckPageUrl.newValue || ''));
    }
    if (changes.lastLiveIvacTabUrl && handlers.onLiveTabUrlChange) {
      handlers.onLiveTabUrlChange(String(changes.lastLiveIvacTabUrl.newValue || ''));
    }
    if (changes.stuckUrlHistory && handlers.onHistoryChange) {
      handlers.onHistoryChange(normalizeStuckHistoryList(changes.stuckUrlHistory.newValue));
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
      // Ignore invalidated context
    }
  };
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

export async function readExtLatestOtp(): Promise<ExtOtpRecord | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['lastReceivedOtp']);
    const val = res?.lastReceivedOtp as ExtOtpRecord | undefined;
    if (!val || typeof val !== 'object' || !val.otpCode) return null;
    if (typeof val.receivedAt === 'number' && Date.now() - val.receivedAt > 3 * 60 * 1000) {
      return null;
    }
    return val;
  } catch {
    return null;
  }
}

export function requestExtPollOtpNow(): void {
  sendExtMessage({type: 'POLL_OTP_NOW'});
}

export interface SmsOtpBridgeCheckResult {
  ok: boolean;
  inExtension: boolean;
  pairingCode: string;
  relayBaseUrl?: string;
  relayReachable: boolean;
  relayError?: string;
  latencyMs: number;
  appEnabled: boolean;
  autoSyncEnabled: boolean;
  pairingCodeConfigured: boolean;
  lastOtpPollAt: number;
  smsAppOnline: boolean;
  device: {
    online: boolean;
    deviceName: string;
    simPhone: string;
    batteryLevel: number | null;
    lastSeenMs: number;
    lastSeenSecAgo: number | null;
  };
  serverRecentCount: number;
  serverLatestOtp: {
    id: string;
    otpCode: string;
    sender: string;
    kind: 'login' | 'payment';
    simPhone: string;
    source: string;
    preview: string;
    receivedAt: number;
    ageSec: number;
    consumed: boolean;
  } | null;
  extensionReceived: boolean;
  extLatestOtp: {
    id: string;
    otpCode: string;
    sender: string;
    kind: 'login' | 'payment';
    simPhone: string;
    targetProfileLabel: string;
    routeReason: string;
    receivedAt: number;
    ageSec: number;
    consumed: boolean;
  } | null;
  lastBlockedOtp: {
    id: string;
    otpCode: string;
    sender: string;
    simPhone: string;
    reason: string;
    blockedAt: number;
  } | null;
  checkedAt: number;
  error?: string;
}

export async function checkExtSmsOtpBridge(
  pairingCode: string,
  relayBaseUrlOverride?: string
): Promise<SmsOtpBridgeCheckResult> {
  const cleanCode = String(pairingCode || '').trim().toUpperCase();
  const cleanOverride = normalizeRelayBaseUrlInput(relayBaseUrlOverride || '');
  const emptyDevice = {
    online: false,
    deviceName: '',
    simPhone: '',
    batteryLevel: null,
    lastSeenMs: 0,
    lastSeenSecAgo: null,
  };

  if (isChromeExtension() && isExtContextValid()) {
    const ch = getChrome();
    if (ch?.runtime?.sendMessage) {
      return new Promise((resolve) => {
        try {
          ch.runtime?.sendMessage?.(
            {
              type: 'CHECK_SMS_OTP_BRIDGE',
              pairingCode: cleanCode,
              ...(cleanOverride ? {relayBaseUrl: cleanOverride} : {}),
            },
            (resp?: unknown) => {
              try {
                void ch.runtime?.lastError;
              } catch {
                // Ignore
              }
              if (resp && typeof resp === 'object') {
                resolve(resp as SmsOtpBridgeCheckResult);
              } else {
                resolve({
                  ok: false,
                  inExtension: true,
                  pairingCode: cleanCode,
                  relayReachable: false,
                  latencyMs: 0,
                  appEnabled: true,
                  autoSyncEnabled: true,
                  pairingCodeConfigured: false,
                  lastOtpPollAt: 0,
                  smsAppOnline: false,
                  device: emptyDevice,
                  serverRecentCount: 0,
                  serverLatestOtp: null,
                  extensionReceived: false,
                  extLatestOtp: null,
                  lastBlockedOtp: null,
                  checkedAt: Date.now(),
                  error: 'Extension background did not respond.',
                });
              }
            }
          );
        } catch {
          resolve({
            ok: false,
            inExtension: true,
            pairingCode: cleanCode,
            relayReachable: false,
            latencyMs: 0,
            appEnabled: true,
            autoSyncEnabled: true,
            pairingCodeConfigured: false,
            lastOtpPollAt: 0,
            smsAppOnline: false,
            device: emptyDevice,
            serverRecentCount: 0,
            serverLatestOtp: null,
            extensionReceived: false,
            extLatestOtp: null,
            lastBlockedOtp: null,
            checkedAt: Date.now(),
            error: 'Could not reach Extension background worker.',
          });
        }
      });
    }
  }

  // Web Dashboard mode: use same-origin relative /api/otp/diagnostic (avoids cross-origin ais-dev -> ais-pre Failed to fetch)
  const apiBase = getActiveApiBaseForBrowserFetch(cleanOverride);
  const displayBase =
    apiBase || (typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : getPublicOrigin());
  const t0 = Date.now();
  try {
    const res = await fetch(
      `${apiBase}/api/otp/diagnostic?pairingCode=${encodeURIComponent(cleanCode)}`,
      {cache: 'no-store'}
    );
    const latencyMs = Math.max(1, Date.now() - t0);
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        inExtension: false,
        pairingCode: cleanCode,
        relayBaseUrl: displayBase,
        relayReachable: false,
        relayError: data?.error || `HTTP ${res.status}`,
        latencyMs,
        appEnabled: true,
        autoSyncEnabled: true,
        pairingCodeConfigured: true,
        lastOtpPollAt: 0,
        smsAppOnline: false,
        device: emptyDevice,
        serverRecentCount: 0,
        serverLatestOtp: null,
        extensionReceived: false,
        extLatestOtp: null,
        lastBlockedOtp: null,
        checkedAt: Date.now(),
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    const serverLatestOtp = data.latestOtp || null;
    const smsAppOnline = Boolean(
      data.device?.online ||
        (serverLatestOtp && Number(serverLatestOtp.ageSec || 9999) <= 180)
    );
    return {
      ok: true,
      inExtension: false,
      pairingCode: data.pairingCode || cleanCode,
      relayBaseUrl: displayBase,
      relayReachable: true,
      latencyMs,
      appEnabled: true,
      autoSyncEnabled: true,
      pairingCodeConfigured: true,
      lastOtpPollAt: 0,
      smsAppOnline,
      device: data.device || emptyDevice,
      serverRecentCount: Number(data.recentCount || 0),
      serverLatestOtp,
      extensionReceived: Boolean(serverLatestOtp?.consumed),
      extLatestOtp: serverLatestOtp?.consumed
        ? {
            id: serverLatestOtp.id,
            otpCode: serverLatestOtp.otpCode,
            sender: serverLatestOtp.sender,
            kind: serverLatestOtp.kind,
            simPhone: serverLatestOtp.simPhone || '',
            targetProfileLabel: '',
            routeReason: 'server_ack',
            receivedAt: serverLatestOtp.receivedAt,
            ageSec: serverLatestOtp.ageSec,
            consumed: true,
          }
        : null,
      lastBlockedOtp: null,
      checkedAt: Date.now(),
    };
  } catch (err) {
    return {
      ok: false,
      inExtension: false,
      pairingCode: cleanCode,
      relayBaseUrl: displayBase,
      relayReachable: false,
      relayError: err instanceof Error ? err.message : 'Network error',
      latencyMs: Math.max(1, Date.now() - t0),
      appEnabled: true,
      autoSyncEnabled: true,
      pairingCodeConfigured: false,
      lastOtpPollAt: 0,
      smsAppOnline: false,
      device: emptyDevice,
      serverRecentCount: 0,
      serverLatestOtp: null,
      extensionReceived: false,
      extLatestOtp: null,
      lastBlockedOtp: null,
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function pushExtTestOtpBridge(params: {
  pairingCode: string;
  otpCode: string;
  simPhone?: string;
  relayBaseUrl?: string;
}): Promise<{ok: boolean; id?: string; otpCode?: string; relayBaseUrl?: string; error?: string}> {
  const cleanCode = String(params.pairingCode || '').trim().toUpperCase();
  const cleanOtp = String(params.otpCode || '').trim();
  const cleanSim = String(params.simPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
  const cleanOverride = normalizeRelayBaseUrlInput(params.relayBaseUrl || '');

  if (isChromeExtension() && isExtContextValid()) {
    const ch = getChrome();
    if (ch?.runtime?.sendMessage) {
      return new Promise((resolve) => {
        try {
          ch.runtime?.sendMessage?.(
            {
              type: 'PUSH_TEST_OTP_BRIDGE',
              pairingCode: cleanCode,
              otpCode: cleanOtp,
              simPhone: cleanSim,
              ...(cleanOverride ? {relayBaseUrl: cleanOverride} : {}),
            },
            (resp?: unknown) => {
              try {
                void ch.runtime?.lastError;
              } catch {
                // Ignore
              }
              const data = resp as
                | {ok?: boolean; id?: string; otpCode?: string; relayBaseUrl?: string; error?: string}
                | undefined;
              if (data?.ok) {
                resolve({
                  ok: true,
                  id: data.id,
                  otpCode: data.otpCode || cleanOtp,
                  relayBaseUrl: data.relayBaseUrl,
                });
              } else {
                resolve({
                  ok: false,
                  error: data?.error || 'Extension test push failed',
                  relayBaseUrl: data?.relayBaseUrl,
                });
              }
            }
          );
        } catch {
          resolve({ok: false, error: 'Could not reach Extension background worker.'});
        }
      });
    }
  }

  const apiBase = getActiveApiBaseForBrowserFetch(cleanOverride);
  try {
    const res = await fetch(`${apiBase}/api/otp/push`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pairingCode: cleanCode,
        sender: 'SMS-CHECK',
        message: `Slot Master SMS-to-Extension live check OTP is ${cleanOtp}.`,
        kind: 'login',
        simPhone: cleanSim,
        deviceName: 'OTP Arrival Checker',
      }),
    });
    const data = await res.json();
    if (res.ok && data?.ok) {
      return {
        ok: true,
        id: String(data.id || ''),
        otpCode: String(data.otpCode || cleanOtp),
        relayBaseUrl: apiBase || window.location.origin,
      };
    }
    return {ok: false, error: data?.error || `HTTP ${res.status}`};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function readExtLivePaymentLinkAlert(): Promise<LivePaymentLinkAlert | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['livePaymentLinkAlert']);
    const val = res?.livePaymentLinkAlert as LivePaymentLinkAlert | undefined;
    if (!val || typeof val !== 'object' || !val.active || !val.url) return null;
    if (typeof val.ts === 'number' && Date.now() - val.ts > 30 * 60 * 1000) return null;
    return val;
  } catch {
    return null;
  }
}

export function clearExtPaymentLinkAlert(): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({type: 'CLEAR_PAYMENT_LINK_ALERT'});
}

export interface LivePaymentFailAlert {
  id: string;
  active: boolean;
  tabId: number;
  profileId: string;
  profileLabel: string;
  provider: string;
  reason: string;
  message: string;
  url: string;
  autoRetrying?: boolean;
  retryAttempt?: number;
  maxRetries?: number;
  ts: number;
}

export function clearExtPaymentFailAlert(): void {
  sendExtMessage({type: 'CLEAR_PAYMENT_FAIL_ALERT'});
}

export async function readExtLivePaymentSlipEvent(): Promise<LivePaymentSlipCapturedEvent | null> {
  if (!isChromeExtension() || !isExtContextValid()) return null;
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return null;
  try {
    const res = await ch.storage.local.get(['livePaymentSlipEvent']);
    const val = res?.livePaymentSlipEvent as LivePaymentSlipCapturedEvent | undefined;
    if (!val || typeof val !== 'object' || !val.id || !val.refId) return null;
    if (typeof val.ts === 'number' && Date.now() - val.ts > 60 * 60 * 1000) return null;
    return val;
  } catch {
    return null;
  }
}

export function requestExtSyncLiveRules(preferredOrigin?: string): void {
  sendExtMessage({type: 'SYNC_LIVE_RULES_NOW', preferredOrigin: preferredOrigin || ''});
}

export function requestExtSyncLiveRulesAsync(
  preferredOrigin?: string
): Promise<{ok: boolean; rulesVersion?: string; appVersion?: string}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return Promise.resolve({ok: false});
  }
  const ch = getChrome();
  if (!ch?.runtime?.sendMessage) {
    return Promise.resolve({ok: false});
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ok: false});
      }
    }, 10000);
    try {
      ch.runtime?.sendMessage?.(
        {type: 'SYNC_LIVE_RULES_NOW', preferredOrigin: preferredOrigin || ''},
        (resp) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (ch.runtime?.lastError) {
            resolve({ok: false});
            return;
          }
          const r = resp as {ok?: boolean; rules?: {rulesVersion?: string; appVersion?: string}} | undefined;
          resolve({
            ok: Boolean(r?.ok),
            rulesVersion: r?.rules?.rulesVersion,
            appVersion: r?.rules?.appVersion,
          });
        }
      );
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve({ok: false});
      }
    }
  });
}

export function openSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const ch = getChrome();
    if (isChromeExtension() && ch?.tabs?.create) {
      ch.tabs.create({url: parsed.toString(), active: true});
      return true;
    }
    const a = document.createElement('a');
    a.href = parsed.toString();
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

export function requestExtLiveDateServerCheck(): void {
  sendExtMessage({type: 'CHECK_LIVE_DATE_SERVER'});
}

export function requestExtHuntDateNow(profileId?: string, forceBook = true): void {
  if (!isChromeExtension() || !isExtContextValid()) return;
  sendExtMessage({
    type: 'HUNT_DATE_NOW',
    profileId: profileId || '',
    forceBook: Boolean(forceBook),
  });
}

export type LiveDebugStepKey =
  | 'signin_otp'
  | 'confirm_modal'
  | 'pdf_upload'
  | 'confirm_details_save'
  | 'date_booking';

export interface LiveStepDebugState {
  stepKey: LiveDebugStepKey;
  status: 'idle' | 'running' | 'waiting' | 'ok' | 'stuck';
  hintEn: string;
  hintBn: string;
  retryCount: number;
  url?: string;
  tabId?: number;
  customMapped?: boolean;
  ts: number;
}

export type CustomSelectorMap = Partial<Record<LiveDebugStepKey, string>>;

export async function readExtStepDebuggerState(): Promise<{
  debug: LiveStepDebugState | null;
  selectors: CustomSelectorMap;
}> {
  if (!isChromeExtension() || !isExtContextValid()) {
    return {debug: null, selectors: {}};
  }
  const ch = getChrome();
  if (!ch?.storage?.local?.get) return {debug: null, selectors: {}};
  try {
    const res = await ch.storage.local.get(['liveStepDebug', 'customSelectorMap']);
    const debug =
      res?.liveStepDebug && typeof res.liveStepDebug === 'object'
        ? (res.liveStepDebug as LiveStepDebugState)
        : null;
    const selectors =
      res?.customSelectorMap && typeof res.customSelectorMap === 'object'
        ? (res.customSelectorMap as CustomSelectorMap)
        : {};
    return {debug, selectors};
  } catch {
    return {debug: null, selectors: {}};
  }
}

export function retryExtCurrentStep(stepKey?: LiveDebugStepKey): void {
  sendExtMessage({type: 'RETRY_CURRENT_STEP', stepKey: stepKey || ''});
}

export function startExtSelectorPicker(stepKey: LiveDebugStepKey): void {
  sendExtMessage({type: 'START_SELECTOR_PICKER', stepKey});
}

export function resetExtCustomSelector(stepKey?: LiveDebugStepKey): void {
  sendExtMessage({type: 'RESET_CUSTOM_SELECTOR', stepKey: stepKey || ''});
}

export function subscribeExtStepDebugger(handlers: {
  onDebugChange?: (debug: LiveStepDebugState | null) => void;
  onSelectorsChange?: (selectors: CustomSelectorMap) => void;
}): () => void {
  if (!isChromeExtension() || !isExtContextValid()) return () => {};
  const ch = getChrome();
  if (!ch?.storage?.onChanged?.addListener) return () => {};
  const listener = (
    changes: Record<string, {oldValue?: unknown; newValue?: unknown}>,
    areaName: string
  ) => {
    if (areaName !== 'local') return;
    if (changes.liveStepDebug && handlers.onDebugChange) {
      const next = changes.liveStepDebug.newValue;
      handlers.onDebugChange(
        next && typeof next === 'object' ? (next as LiveStepDebugState) : null
      );
    }
    if (changes.customSelectorMap && handlers.onSelectorsChange) {
      const next = changes.customSelectorMap.newValue;
      handlers.onSelectorsChange(
        next && typeof next === 'object' ? (next as CustomSelectorMap) : {}
      );
    }
  };
  ch.storage.onChanged.addListener(listener);
  return () => {
    try {
      ch.storage?.onChanged?.removeListener?.(listener);
    } catch {
      // Ignore invalidated context
    }
  };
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
  onLivePaymentLinkAlert?: (alert: LivePaymentLinkAlert) => void;
  onStopPaymentAlarm?: () => void;
  onLivePaymentFailAlert?: (alert: LivePaymentFailAlert) => void;
  onLivePaymentSlipCaptured?: (slip: LivePaymentSlipCapturedEvent) => void;
  onTabWatchdogState?: (state: TabWatchdogState) => void;
  onTabWatchdogEvents?: (events: TabWatchdogEvent[]) => void;
  onLiveSlotLockHold?: (hold: SlotLockClaim | null) => void;
  onSlotLockClaims?: (claims: Record<string, SlotLockClaim>) => void;
  onLivePaymentRecoverySnapshot?: (snap: PaymentSessionRecoverySnapshot | null) => void;
  onLiveIdentityMismatchBlock?: (alert: LiveIdentityMismatchAlert) => void;
  onLiveFailoverEvent?: (evt: LiveFailoverEvent) => void;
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
    const payLinkVal = changes.livePaymentLinkAlert?.newValue as LivePaymentLinkAlert | undefined;
    if (payLinkVal && typeof payLinkVal === 'object' && handlers.onLivePaymentLinkAlert) {
      handlers.onLivePaymentLinkAlert(payLinkVal);
    }
    if (changes.stopPaymentAlarmNonce?.newValue && handlers.onStopPaymentAlarm) {
      handlers.onStopPaymentAlarm();
    }
    const payFailVal = changes.livePaymentFailAlert?.newValue as LivePaymentFailAlert | undefined;
    if (payFailVal && typeof payFailVal === 'object' && handlers.onLivePaymentFailAlert) {
      handlers.onLivePaymentFailAlert(payFailVal);
    }
    const paySlipVal = changes.livePaymentSlipEvent?.newValue as LivePaymentSlipCapturedEvent | undefined;
    if (paySlipVal && typeof paySlipVal === 'object' && paySlipVal.id && handlers.onLivePaymentSlipCaptured) {
      handlers.onLivePaymentSlipCaptured(paySlipVal);
    }
    const wdStateVal = changes.tabWatchdogState?.newValue as TabWatchdogState | undefined;
    if (wdStateVal && typeof wdStateVal === 'object' && handlers.onTabWatchdogState) {
      handlers.onTabWatchdogState(wdStateVal);
    }
    if ('tabWatchdogEvents' in changes && handlers.onTabWatchdogEvents) {
      const evts = changes.tabWatchdogEvents?.newValue;
      handlers.onTabWatchdogEvents(Array.isArray(evts) ? (evts as TabWatchdogEvent[]) : []);
    }
    if ('liveSlotLockHold' in changes && handlers.onLiveSlotLockHold) {
      const holdVal = changes.liveSlotLockHold?.newValue;
      handlers.onLiveSlotLockHold(
        holdVal && typeof holdVal === 'object' ? (holdVal as SlotLockClaim) : null
      );
    }
    if ('slotLockClaims' in changes && handlers.onSlotLockClaims) {
      const claimsVal = changes.slotLockClaims?.newValue;
      handlers.onSlotLockClaims(
        claimsVal && typeof claimsVal === 'object'
          ? (claimsVal as Record<string, SlotLockClaim>)
          : {}
      );
    }
    if ('livePaymentRecoverySnapshot' in changes && handlers.onLivePaymentRecoverySnapshot) {
      const snapVal = changes.livePaymentRecoverySnapshot?.newValue;
      handlers.onLivePaymentRecoverySnapshot(
        snapVal && typeof snapVal === 'object'
          ? (snapVal as PaymentSessionRecoverySnapshot)
          : null
      );
    }
    const mismatchVal = changes.liveIdentityMismatchAlert?.newValue as
      | LiveIdentityMismatchAlert
      | undefined;
    if (mismatchVal && typeof mismatchVal === 'object' && mismatchVal.id && handlers.onLiveIdentityMismatchBlock) {
      handlers.onLiveIdentityMismatchBlock(mismatchVal);
    }
    const failoverVal = changes.liveFailoverEvent?.newValue as LiveFailoverEvent | undefined;
    if (failoverVal && typeof failoverVal === 'object' && failoverVal.id && handlers.onLiveFailoverEvent) {
      handlers.onLiveFailoverEvent(failoverVal);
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
    if (!ch?.windows?.create) return;

    const winWidth = 468;
    const winHeight = 680;

    const launchAnchoredRight = (anchorWin?: ChromeWindowBounds) => {
      const scr = window.screen as (Screen & { availLeft?: number; availTop?: number }) | undefined;
      const availLeft = typeof scr?.availLeft === 'number' ? scr.availLeft : 0;
      const availTop = typeof scr?.availTop === 'number' ? scr.availTop : 0;
      const availWidth =
        typeof window.screen?.availWidth === 'number' && window.screen.availWidth > 0
          ? window.screen.availWidth
          : 1280;
      const availHeight =
        typeof window.screen?.availHeight === 'number' && window.screen.availHeight > 0
          ? window.screen.availHeight
          : 800;

      const parentRight =
        typeof anchorWin?.left === 'number' &&
        typeof anchorWin?.width === 'number' &&
        anchorWin.width > 300
          ? anchorWin.left + anchorWin.width
          : availLeft + availWidth;
      const parentTop =
        typeof anchorWin?.top === 'number' ? anchorWin.top : availTop;

      const maxLeft = availLeft + Math.max(0, availWidth - winWidth);
      const rightAlignedLeft = Math.max(
        availLeft,
        Math.min(maxLeft, Math.round(parentRight - winWidth - 16))
      );
      const alignedTop = Math.max(
        availTop,
        Math.min(availTop + Math.max(0, availHeight - winHeight), Math.round(parentTop + 76))
      );

      ch.windows?.create?.(
        {
          url: targetUrl,
          type: 'popup',
          width: winWidth,
          height: winHeight,
          left: rightAlignedLeft,
          top: alignedTop,
          focused: true,
        },
        (createdWin) => {
          try {
            void ch.runtime?.lastError;
            if (createdWin?.id && ch.windows?.update) {
              ch.windows.update(
                createdWin.id,
                {left: rightAlignedLeft, top: alignedTop, focused: true},
                () => {
                  try {
                    void ch.runtime?.lastError;
                  } catch {
                    // Ignore
                  }
                  window.close();
                }
              );
              return;
            }
          } catch {
            // Ignore
          }
          window.close();
        }
      );
    };

    if (ch.windows.getLastFocused) {
      ch.windows.getLastFocused({windowTypes: ['normal']}, (normalWin) => {
        try {
          void ch.runtime?.lastError;
        } catch {
          // Ignore
        }
        if (normalWin && typeof normalWin.left === 'number' && typeof normalWin.width === 'number') {
          launchAnchoredRight(normalWin);
        } else if (ch.windows?.getCurrent) {
          ch.windows.getCurrent((curWin) => {
            try {
              void ch.runtime?.lastError;
            } catch {
              // Ignore
            }
            launchAnchoredRight(curWin);
          });
        } else {
          launchAnchoredRight(undefined);
        }
      });
    } else if (ch.windows.getCurrent) {
      ch.windows.getCurrent((curWin) => {
        try {
          void ch.runtime?.lastError;
        } catch {
          // Ignore
        }
        launchAnchoredRight(curWin);
      });
    } else {
      launchAnchoredRight(undefined);
    }
  } catch {
    // Ignore invalidated context
  }
}

function patchExtensionFetch(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const nativeFetch = window.fetch.bind(window);
  const fetchWithoutAuthBridgeCors = (targetUrl: string, init?: RequestInit): Promise<Response> => {
    const mergedInit: RequestInit = {
      ...init,
      credentials: init?.credentials ?? 'include',
      redirect: init?.redirect ?? 'manual',
    };
    return nativeFetch(targetUrl, mergedInit).then((resp) => {
      if (resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400)) {
        return new Response(
          JSON.stringify({
            ok: false,
            authRequired: true,
            error: 'Server session required — open Web Portal once to refresh session.',
          }),
          {
            status: 401,
            headers: {'Content-Type': 'application/json'},
          }
        );
      }
      return resp;
    });
  };
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const apiBase = (
        window.__SLOT_MASTER_API_BASE__ ||
        resolvedApiBase ||
        DEFAULT_PUBLIC_API_BASE
      ).replace(/\/+$/, '');

      if (typeof input === 'string' && input.startsWith('/api/')) {
        return fetchWithoutAuthBridgeCors(`${apiBase}${input}`, init);
      }
      if (input instanceof URL && input.protocol === 'chrome-extension:' && input.pathname.startsWith('/api/')) {
        return fetchWithoutAuthBridgeCors(`${apiBase}${input.pathname}${input.search}`, init);
      }
    } catch {
      // Fall through to native fetch
    }
    return nativeFetch(input, init);
  };
}

export function initExtensionRuntimeSync(): boolean {
  if (runtimeInitialized || !isChromeExtension()) return false;
  runtimeInitialized = true;

  if (window.__SLOT_MASTER_API_BASE__ && /^https?:\/\//i.test(window.__SLOT_MASTER_API_BASE__)) {
    resolvedApiBase = window.__SLOT_MASTER_API_BASE__.replace(/\/+$/, '');
  }

  // Always tag ext-mode so Chrome extension views stay rock-solid with zero typing/hover shift
  document.documentElement.classList.add('ext-mode');

  // Apply standard 460px popup frame ONLY if explicitly rendered as a narrow toolbar popup
  if (isChromeExtensionToolbarPopup()) {
    document.documentElement.classList.add('ext-popup-mode');
  } else {
    document.documentElement.classList.remove('ext-popup-mode');
  }

  // Patch relative /api/* fetches immediately (0ms synchronous)
  patchExtensionFetch();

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
              const cleaned = seeded.filter((p: Record<string, unknown>) => {
                if (isDemoProfileRecord(p)) return false;
                const email = String(p.email || '').trim().toLowerCase();
                const hasRealData = Boolean(
                  String(p.applicantName || '').trim() ||
                    String(p.phone || '').trim() ||
                    email ||
                    String(p.portalUserNote || '').trim()
                );
                return hasRealData;
              });
              if (cleaned.length > 0) {
                localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(cleaned));
              }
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
