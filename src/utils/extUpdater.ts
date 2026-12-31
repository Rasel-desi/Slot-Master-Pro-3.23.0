import type {Language, ProfileSettings} from '../types';
import {
  getInstalledExtensionBuildId,
  getInstalledExtensionBuiltAt,
  getInstalledExtensionManifestVersion,
  getPreferredUpdateOrigin,
  getPublicOrigin,
  isChromeExtension,
} from './extRuntime';
import {BUILD_APP_VERSION} from './appVersion';

export interface ExtensionUpdateInfo {
  ok: boolean;
  appVersion: string;
  manifestVersion?: string;
  currentBuildId: string;
  currentBuiltAt: string;
  latestBuildId: string;
  latestBuiltAt: string;
  sourceOrigin?: string;
  fileCount: number;
  updateAvailable: boolean;
  checkedAt: string;
  authRequired?: boolean;
  dateServer?: {
    schemaVersion: number;
    endpointRevision: string;
    availableDates: string[];
    recommendedRetrySec: number;
  };
  smokeCheck?: {
    ok: boolean;
    checks: Array<{name: string; ok: boolean; detail?: string}>;
  };
  error?: string;
}

export type ExtensionUpdateErrorCode =
  | 'PREVIEW_AUTH_REQUIRED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

export class ExtensionUpdateFetchError extends Error {
  code: ExtensionUpdateErrorCode;
  constructor(code: ExtensionUpdateErrorCode, message: string) {
    super(message);
    this.name = 'ExtensionUpdateFetchError';
    this.code = code;
  }
}

export interface DirectUpdateProgress {
  phase: 'picking' | 'downloading' | 'extracting' | 'writing' | 'reloading' | 'done';
  written: number;
  total: number;
  currentFile?: string;
}

interface DirectoryHandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (desc: {mode: 'read' | 'readwrite'}) => Promise<PermissionState>;
  requestPermission?: (desc: {mode: 'read' | 'readwrite'}) => Promise<PermissionState>;
}

const UPDATER_DB_NAME = 'slot_master_ext_updater_db';
const UPDATER_STORE_NAME = 'handles';
const EXT_DIR_KEY = 'extension_dir_handle';

function openUpdaterDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(UPDATER_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(UPDATER_STORE_NAME)) {
        db.createObjectStore(UPDATER_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

export async function saveRememberedExtensionDir(
  handle: FileSystemDirectoryHandle
): Promise<void> {
  try {
    const db = await openUpdaterDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(UPDATER_STORE_NAME, 'readwrite');
      tx.objectStore(UPDATER_STORE_NAME).put(handle, EXT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors
  }
}

export async function loadRememberedExtensionDir(): Promise<DirectoryHandleWithPermissions | null> {
  try {
    const db = await openUpdaterDb();
    const result = await new Promise<DirectoryHandleWithPermissions | null>((resolve) => {
      const tx = db.transaction(UPDATER_STORE_NAME, 'readonly');
      const req = tx.objectStore(UPDATER_STORE_NAME).get(EXT_DIR_KEY);
      req.onsuccess = () => resolve((req.result as DirectoryHandleWithPermissions) || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearRememberedExtensionDir(): Promise<void> {
  try {
    const db = await openUpdaterDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(UPDATER_STORE_NAME, 'readwrite');
      tx.objectStore(UPDATER_STORE_NAME).delete(EXT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore
  }
}

export function isDirectFolderUpdateSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as {showDirectoryPicker?: unknown}).showDirectoryPicker === 'function';
}

export function isExtensionSidePanel(): boolean {
  if (!isChromeExtension() || typeof window === 'undefined') return false;
  try {
    const mode = new URLSearchParams(window.location.search).get('mode') || '';
    return mode === 'sidepanel';
  } catch {
    return false;
  }
}

export function isNarrowExtensionPopup(): boolean {
  if (!isChromeExtension() || typeof window === 'undefined') return false;
  try {
    const mode = new URLSearchParams(window.location.search).get('mode') || '';
    return mode !== 'sidepanel' && mode !== 'tab' && mode !== 'window';
  } catch {
    return false;
  }
}

export function needsFullTabForFolderPicker(): boolean {
  if (!isChromeExtension() || typeof window === 'undefined') return false;
  try {
    const mode = new URLSearchParams(window.location.search).get('mode') || '';
    // Only the narrow toolbar popup auto-closes on dialogs; keep Side Panel in-place!
    return mode !== 'sidepanel' && mode !== 'tab' && mode !== 'window';
  } catch {
    return true;
  }
}

let lastWorkingUpdateOrigin = '';
let lastOriginCheckedAtMs = 0;

function parseNumericVersionTuple(raw?: string): number[] {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  const match = clean.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return [0, 0, 0, 0];
  return [
    Number(match[1] || 0),
    Number(match[2] || 0),
    Number(match[3] || 0),
    Number(match[4] || 0),
  ];
}

function compareVersionTuples(a: string | undefined, b: string | undefined): number {
  const ta = parseNumericVersionTuple(a);
  const tb = parseNumericVersionTuple(b);
  for (let i = 0; i < 4; i += 1) {
    if (ta[i] !== tb[i]) return ta[i] > tb[i] ? 1 : -1;
  }
  return 0;
}

function compareServerBuildFreshness(
  a: {appVersion?: string; manifestVersion?: string; buildId?: string; builtAt?: string},
  b: {appVersion?: string; manifestVersion?: string; buildId?: string; builtAt?: string}
): number {
  // 1. Compare base 3-part appVersion first (e.g. 3.26.7 > 3.26.6 > 3.26.5)
  const appCmp = compareVersionTuples(a.appVersion || a.buildId, b.appVersion || b.buildId);
  if (appCmp !== 0) return appCmp;
  // 2. Compare builtAt timestamp (newer build always wins over older snapshot)
  const aTime = a.builtAt ? Date.parse(a.builtAt) : 0;
  const bTime = b.builtAt ? Date.parse(b.builtAt) : 0;
  if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
    return aTime > bTime ? 1 : -1;
  }
  // 3. Compare 4-part manifestVersion / buildId
  return compareVersionTuples(a.manifestVersion || a.buildId, b.manifestVersion || b.buildId);
}

function isAuthGatedOrigin(origin: string): boolean {
  return origin.includes('ais-dev-');
}

export function getCandidateUpdateOrigins(): string[] {
  const preferred = getPreferredUpdateOrigin().replace(/\/+$/, '');
  const publicOrigin = getPublicOrigin().replace(/\/+$/, '');
  const publicList: string[] = [];
  const devList: string[] = [];
  const pushUnique = (u: string) => {
    const clean = u.trim().replace(/\/+$/, '');
    if (!clean) return;
    const target = isAuthGatedOrigin(clean) ? devList : publicList;
    if (!target.includes(clean)) target.push(clean);
  };
  // Always prioritize public zero-login origins (ais-pre-* or custom server) FIRST so updates NEVER require Web Portal login
  if (lastWorkingUpdateOrigin) pushUnique(lastWorkingUpdateOrigin);
  if (publicOrigin) {
    if (publicOrigin.includes('ais-dev-')) {
      pushUnique(publicOrigin.replace('ais-dev-', 'ais-pre-'));
    }
    pushUnique(publicOrigin);
    if (publicOrigin.includes('ais-pre-')) {
      pushUnique(publicOrigin.replace('ais-pre-', 'ais-dev-'));
    }
  }
  if (preferred) {
    if (preferred.includes('ais-dev-')) {
      pushUnique(preferred.replace('ais-dev-', 'ais-pre-'));
    }
    pushUnique(preferred);
    if (preferred.includes('ais-pre-')) {
      pushUnique(preferred.replace('ais-pre-', 'ais-dev-'));
    }
  }
  return [...publicList, ...devList];
}

export function getActiveUpdateOrigin(): string {
  if (lastWorkingUpdateOrigin) return lastWorkingUpdateOrigin.replace(/\/+$/, '');
  const candidates = getCandidateUpdateOrigins();
  return (candidates[0] || getPreferredUpdateOrigin()).replace(/\/+$/, '');
}

export async function hasRememberedDirPermission(): Promise<{
  saved: boolean;
  granted: boolean;
  folderName: string;
}> {
  const handle = await loadRememberedExtensionDir();
  if (!handle) return {saved: false, granted: false, folderName: ''};
  try {
    const perm = await handle.queryPermission?.({mode: 'readwrite'});
    return {
      saved: true,
      granted: perm === 'granted',
      folderName: handle.name || '',
    };
  } catch {
    return {saved: true, granted: false, folderName: handle.name || ''};
  }
}

export function openExtensionUpdaterTab(): boolean {
  if (!isChromeExtension()) return false;
  try {
    const ch = (globalThis as unknown as {
      chrome?: {
        runtime?: {getURL?: (path: string) => string; lastError?: unknown};
        tabs?: {create?: (opts: {url: string; active?: boolean}, cb?: () => void) => void};
      };
    }).chrome;
    const url = ch?.runtime?.getURL?.('popup.html?mode=tab&autoUpdate=1');
    if (url && typeof ch?.tabs?.create === 'function') {
      ch.tabs.create({url, active: true}, () => {
        void ch.runtime?.lastError;
      });
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

interface BgRuntimeApi {
  runtime?: {
    id?: string;
    lastError?: {message?: string};
    sendMessage?: (msg: Record<string, unknown>, cb?: (resp?: unknown) => void) => void;
  };
}

function sendBgUpdaterRequest<T>(
  payload: Record<string, unknown>,
  timeoutMs = 25000
): Promise<T | null> {
  if (!isChromeExtension()) return Promise.resolve(null);
  const ch = (globalThis as unknown as {chrome?: BgRuntimeApi}).chrome;
  if (!ch?.runtime?.id || typeof ch.runtime.sendMessage !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);
    try {
      ch.runtime?.sendMessage?.(payload, (resp) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (ch.runtime?.lastError) {
          resolve(null);
          return;
        }
        resolve((resp as T) || null);
      });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

function isHtmlOrCookieGateResponse(res: Response): boolean {
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    return true;
  }
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const finalUrl = String(res.url || '');
  return (
    finalUrl.includes('applet-auth-bridge') ||
    finalUrl.includes('__cookie_check') ||
    finalUrl.includes('accounts.google.com') ||
    ct.includes('text/html')
  );
}

function isZipBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 4) return false;
  const view = new Uint8Array(buf, 0, 4);
  return view[0] === 0x50 && view[1] === 0x4b; // 'PK'
}

function decodeBase64ToZipBlob(base64: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], {type: 'application/zip'});
}

function sanitizeProfilesForUpdateZip(profiles: ProfileSettings[]): Record<string, unknown>[] {
  if (!Array.isArray(profiles) || profiles.length === 0) return [];
  const realOnly = profiles.filter((p) => {
    if (!p || p.isDemo || p.id === 'profile-demo-sandbox') return false;
    const id = String(p.id || '').trim().toLowerCase();
    if (id.startsWith('demo-')) return false;
    const email = String(p.email || '').trim().toLowerCase();
    if (email === 'demo.test@slotmaster.local' || email.endsWith('@example.com')) return false;
    const phoneDigits = String(p.phone || '').replace(/\D/g, '');
    if (phoneDigits.length >= 10 && phoneDigits.slice(-10) === '1700000000') return false;
    const label = String(p.label || '').trim().toLowerCase();
    if (/demo\s*test\s*profile|demo\s*sandbox/.test(label)) return false;
    return true;
  });
  return realOnly.slice(0, 12).map((p) => {
    const raw = p as unknown as Record<string, unknown>;
    const copy: Record<string, unknown> = {...raw};
    // Strip heavy base64 blobs/PDF slips so the update request stays tiny (<8 KB)
    delete copy.photoDataUrl;
    delete copy.paymentSlips;
    delete copy.extractedRawText;
    if (copy.extractedApplicant && typeof copy.extractedApplicant === 'object') {
      const appCopy = {...(copy.extractedApplicant as Record<string, unknown>)};
      delete appCopy.rawText;
      delete appCopy.photoDataUrl;
      copy.extractedApplicant = appCopy;
    }
    if (Array.isArray(copy.webfiles)) {
      copy.webfiles = (copy.webfiles as Record<string, unknown>[]).map((slot, idx) => ({
        slotIndex: typeof slot.slotIndex === 'number' ? slot.slotIndex : idx,
        maxRetries: typeof slot.maxRetries === 'number' ? slot.maxRetries : 3,
      }));
    }
    return copy;
  });
}

export async function checkExtensionUpdate(): Promise<ExtensionUpdateInfo> {
  const currentBuildId = getInstalledExtensionBuildId();
  const currentBuiltAt = getInstalledExtensionBuiltAt();
  const checkedAt = new Date().toISOString();
  const inExt = isChromeExtension();
  const candidateOrigins = inExt ? getCandidateUpdateOrigins() : [''];

  type VersionJson = {
    ok?: boolean;
    appVersion?: string;
    manifestVersion?: string;
    buildId?: string;
    builtAt?: string;
    fileCount?: number;
    dateServer?: ExtensionUpdateInfo['dateServer'];
    smokeCheck?: ExtensionUpdateInfo['smokeCheck'];
    error?: string;
  };

  type OriginProbeResult = {
    apiBase: string;
    data: VersionJson | null;
    authRequired: boolean;
    error: string;
  };

  const probeOrigin = async (apiBase: string): Promise<OriginProbeResult> => {
    const versionUrl = `${apiBase}/api/extension/version?t=${Date.now()}`;
    const isPublicOrigin = !isAuthGatedOrigin(apiBase);
    let data: VersionJson | null = null;
    let authRequired = false;
    let lastError = '';

    try {
      const res = await fetch(versionUrl, {
        method: 'GET',
        cache: 'no-store',
        credentials: inExt ? (isPublicOrigin ? 'omit' : 'include') : 'same-origin',
        redirect: inExt ? (isPublicOrigin ? 'follow' : 'manual') : 'follow',
      });
      if (isHtmlOrCookieGateResponse(res)) {
        authRequired = true;
        lastError = 'Preview session cookie required';
      } else {
        const parsed = (await res.json().catch(() => null)) as VersionJson | null;
        if (res.ok && parsed?.ok && parsed.buildId) {
          data = parsed;
          authRequired = false;
          lastError = '';
        } else {
          lastError = parsed?.error || `HTTP ${res.status}`;
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }

    // Fallback to MV3 background service worker (bypasses CORS inside Chrome Extension)
    if (!data && inExt) {
      const bgRes = await sendBgUpdaterRequest<{
        ok?: boolean;
        authRequired?: boolean;
        data?: VersionJson;
        error?: string;
      }>(
        {
          type: 'BG_CHECK_EXTENSION_VERSION',
          url: versionUrl,
          publicNoAuth: isPublicOrigin,
        },
        30000
      );
      if (bgRes?.ok && bgRes.data?.buildId) {
        data = bgRes.data;
        authRequired = false;
        lastError = '';
      } else if (bgRes?.authRequired) {
        authRequired = true;
        lastError = bgRes.error || lastError;
      } else if (bgRes?.error && bgRes.error !== 'Unknown action') {
        lastError = bgRes.error;
      }
    }

    return {apiBase, data, authRequired, error: lastError};
  };

  // Probe ALL candidate origins (e.g. ais-dev- AND ais-pre-) in parallel and ALWAYS select the NEWEST build
  const probeResults = await Promise.all(candidateOrigins.map((origin) => probeOrigin(origin)));

  let best: OriginProbeResult | null = null;
  let anyAuthRequired = false;
  let firstError = '';

  for (const res of probeResults) {
    if (res.authRequired) anyAuthRequired = true;
    if (!firstError && res.error) firstError = res.error;
    if (res.data?.buildId) {
      if (!best || !best.data) {
        best = res;
      } else if (compareServerBuildFreshness(res.data, best.data) > 0) {
        best = res;
      }
    }
  }

  if (!best || !best.data || !best.data.buildId) {
    return {
      ok: false,
      appVersion: BUILD_APP_VERSION,
      currentBuildId,
      currentBuiltAt,
      latestBuildId: '',
      latestBuiltAt: '',
      fileCount: 0,
      updateAvailable: false,
      checkedAt,
      authRequired: anyAuthRequired || (inExt && /failed to fetch/i.test(firstError)),
      error: firstError || 'Could not reach update server.',
    };
  }

  if (best.apiBase) {
    lastWorkingUpdateOrigin = best.apiBase;
    lastOriginCheckedAtMs = Date.now();
  }

  const data = best.data;
  const latestBuildId = data.buildId || '';
  const latestManifestVer = data.manifestVersion || '';
  const installedManifestVer = getInstalledExtensionManifestVersion();
  const isNewerThanInstalled =
    !currentBuildId ||
    currentBuildId !== latestBuildId ||
    (Boolean(latestManifestVer) && latestManifestVer !== installedManifestVer);

  // If the only reachable origin returned an OLDER version while the live ais-dev- origin needed auth, flag authRequired
  const installedBaseApp = BUILD_APP_VERSION;
  const serverIsOlderThanInstalled =
    inExt && compareVersionTuples(data.appVersion || latestBuildId, installedBaseApp) < 0;

  // Inside Chrome Extension: if installed buildId is missing (older ZIP before updater) or differs from server (and not older), update is available
  const updateAvailable = inExt ? isNewerThanInstalled && !serverIsOlderThanInstalled : false;

  return {
    ok: true,
    appVersion: data.appVersion || BUILD_APP_VERSION,
    manifestVersion: latestManifestVer || undefined,
    currentBuildId,
    currentBuiltAt,
    latestBuildId,
    latestBuiltAt: data.builtAt || '',
    sourceOrigin: best.apiBase || (typeof window !== 'undefined' ? window.location.origin : ''),
    fileCount: Number(data.fileCount || 0),
    updateAvailable,
    authRequired: serverIsOlderThanInstalled && anyAuthRequired,
    checkedAt,
    dateServer: data.dateServer,
    smokeCheck: data.smokeCheck,
  };
}

export async function fetchLatestExtensionZipBlob(
  profiles: ProfileSettings[],
  prefs?: Record<string, unknown>,
  lang: Language = 'bn'
): Promise<{blob: Blob; buildId: string; manifestVersion: string; sourceOrigin: string; fileName: string}> {
  const inExt = isChromeExtension();

  // Always refresh the newest available update origin before downloading when inside the extension
  if (inExt && (!lastWorkingUpdateOrigin || Date.now() - lastOriginCheckedAtMs > 15_000)) {
    await checkExtensionUpdate().catch(() => null);
  }

  const relayOrigin = getPublicOrigin();
  const preferredOrigin = getPreferredUpdateOrigin();
  const candidateOrigins = inExt ? getCandidateUpdateOrigins() : [''];
  const ts = Date.now();
  const sanitizedProfiles = sanitizeProfilesForUpdateZip(profiles);
  const safePrefs = prefs && typeof prefs === 'object' ? prefs : undefined;

  let sawAuthGate = false;
  let lastErrorMsg = '';

  const tryDirectFetch = async (
    url: string,
    init: RequestInit
  ): Promise<{blob: Blob; buildId: string; manifestVersion: string} | null> => {
    try {
      const response = await fetch(url, init);
      if (isHtmlOrCookieGateResponse(response)) {
        sawAuthGate = true;
        return null;
      }
      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {error?: string} | null;
        lastErrorMsg = errPayload?.error || `HTTP ${response.status}`;
        return null;
      }
      const buf = await response.arrayBuffer();
      if (!isZipBuffer(buf)) {
        sawAuthGate = true;
        return null;
      }
      return {
        blob: new Blob([buf], {type: 'application/zip'}),
        buildId: response.headers.get('X-Extension-Build-Id') || BUILD_APP_VERSION,
        manifestVersion: response.headers.get('X-Extension-Manifest-Version') || '',
      };
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Network error';
      return null;
    }
  };

  for (const apiBase of candidateOrigins) {
    const isPublicOrigin = !isAuthGatedOrigin(apiBase);
    const resolvedRawOrigin =
      apiBase ||
      (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
        ? window.location.origin.replace(/\/+$/, '')
        : preferredOrigin);

    const slimPayload = JSON.stringify({
      profiles: sanitizedProfiles,
      prefs: safePrefs,
      relayOrigin,
      rawOrigin: resolvedRawOrigin,
    });

    const postUrl = `${apiBase}/api/extension/build-zip?t=${ts}`;
    const getUrl = `${apiBase}/api/extension/download-zip?t=${ts}&relayOrigin=${encodeURIComponent(
      relayOrigin
    )}&rawOrigin=${encodeURIComponent(resolvedRawOrigin)}`;
    const directZipUrl = `${apiBase}/Slot-Master-Pro-Extension.zip?t=${ts}`;

    const fetchCreds: RequestCredentials = inExt
      ? isPublicOrigin
        ? 'omit'
        : 'include'
      : 'same-origin';
    const fetchRedirect: RequestRedirect = inExt
      ? isPublicOrigin
        ? 'follow'
        : 'manual'
      : 'follow';

    // Tier 1: Preflight-free POST using text/plain (zero login on public origin!)
    const tier1 = await tryDirectFetch(postUrl, {
      method: 'POST',
      cache: 'no-store',
      credentials: fetchCreds,
      redirect: fetchRedirect,
      headers: {'Content-Type': 'text/plain;charset=UTF-8'},
      body: slimPayload,
    });
    if (tier1) {
      if (apiBase) {
        lastWorkingUpdateOrigin = apiBase;
        lastOriginCheckedAtMs = Date.now();
      }
      return {...tier1, sourceOrigin: resolvedRawOrigin, fileName: 'Slot-Master-Pro-Extension.zip'};
    }

    // Tier 2: Preflight-free GET download endpoint (zero request body, zero login on public origin)
    const tier2 = await tryDirectFetch(getUrl, {
      method: 'GET',
      cache: 'no-store',
      credentials: fetchCreds,
      redirect: fetchRedirect,
    });
    if (tier2) {
      if (apiBase) {
        lastWorkingUpdateOrigin = apiBase;
        lastOriginCheckedAtMs = Date.now();
      }
      return {...tier2, sourceOrigin: resolvedRawOrigin, fileName: 'Slot-Master-Pro-Extension.zip'};
    }

    // Tier 2.5: Direct public /Slot-Master-Pro-Extension.zip route (zero login)
    const tier25 = await tryDirectFetch(directZipUrl, {
      method: 'GET',
      cache: 'no-store',
      credentials: fetchCreds,
      redirect: fetchRedirect,
    });
    if (tier25) {
      if (apiBase) {
        lastWorkingUpdateOrigin = apiBase;
        lastOriginCheckedAtMs = Date.now();
      }
      return {...tier25, sourceOrigin: resolvedRawOrigin, fileName: 'Slot-Master-Pro-Extension.zip'};
    }

    // Tier 3: Inside Chrome Extension, proxy through MV3 background service worker (host_permissions bypasses CORS)
    if (inExt) {
      const bgAttempts: Array<{url: string; method: 'POST' | 'GET'; body?: string}> = [
        {url: postUrl, method: 'POST', body: slimPayload},
        {url: getUrl, method: 'GET'},
        {url: directZipUrl, method: 'GET'},
      ];
      for (const attempt of bgAttempts) {
        const bgRes = await sendBgUpdaterRequest<{
          ok?: boolean;
          authRequired?: boolean;
          base64?: string;
          buildId?: string;
          manifestVersion?: string;
          error?: string;
        }>(
          {
            type: 'BG_FETCH_EXTENSION_ZIP',
            url: attempt.url,
            method: attempt.method,
            body: attempt.body,
            publicNoAuth: isPublicOrigin,
          },
          90000
        );
        if (bgRes?.ok && bgRes.base64) {
          if (apiBase) {
            lastWorkingUpdateOrigin = apiBase;
            lastOriginCheckedAtMs = Date.now();
          }
          return {
            blob: decodeBase64ToZipBlob(bgRes.base64),
            buildId: bgRes.buildId || BUILD_APP_VERSION,
            manifestVersion: bgRes.manifestVersion || '',
            sourceOrigin: resolvedRawOrigin,
            fileName: 'Slot-Master-Pro-Extension.zip',
          };
        }
        if (bgRes?.authRequired) {
          sawAuthGate = true;
        } else if (bgRes?.error && bgRes.error !== 'Unknown action') {
          lastErrorMsg = bgRes.error;
        }
      }
    }
  }

  // Only surface auth guidance if literally every public zero-login origin was unreachable
  if (sawAuthGate && !lastWorkingUpdateOrigin) {
    throw new ExtensionUpdateFetchError(
      'PREVIEW_AUTH_REQUIRED',
      lang === 'en'
        ? 'Could not reach public update server directly. Please check your internet connection and retry — or use "Browser Direct ZIP Download".'
        : 'পাবলিক আপডেট সার্ভারের সাথে সরাসরি সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন — অথবা "ব্রাউজারে সরাসরি ZIP ডাউনলোড" চাপুন।'
    );
  }

  throw new ExtensionUpdateFetchError(
    'NETWORK_ERROR',
    lang === 'en'
      ? `Could not download latest update (${lastErrorMsg || 'network error'}). Please check your internet connection and retry.`
      : `নতুন আপডেট ডাউনলোড করা যায়নি (${lastErrorMsg || 'নেটওয়ার্ক সমস্যা'})। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।`
  );
}

function extractBuildIdFromBootJs(content: string): string {
  const match = content.match(/__SLOT_MASTER_BUILD_ID__\s*=\s*["']([^"']+)["']/);
  return match ? match[1] : '';
}

function extractManifestVersionFromJson(content: string): string {
  try {
    const parsed = JSON.parse(content) as {version?: string};
    return typeof parsed?.version === 'string' ? parsed.version.trim() : '';
  } catch {
    return '';
  }
}

async function readFolderBuildId(dirHandle: FileSystemDirectoryHandle): Promise<string> {
  try {
    const bootHandle = await dirHandle.getFileHandle('ext-boot.js');
    const file = await bootHandle.getFile();
    const text = await file.text();
    return extractBuildIdFromBootJs(text);
  } catch {
    return '';
  }
}

async function readFolderManifestVersion(dirHandle: FileSystemDirectoryHandle): Promise<string> {
  try {
    const manifestHandle = await dirHandle.getFileHandle('manifest.json');
    const file = await manifestHandle.getFile();
    const text = await file.text();
    return extractManifestVersionFromJson(text);
  } catch {
    return '';
  }
}

async function verifyValidExtensionFolder(
  dirHandle: DirectoryHandleWithPermissions,
  lang: Language
): Promise<void> {
  // Accept if folder already has manifest.json OR if it is completely empty
  try {
    await dirHandle.getFileHandle('manifest.json');
    return;
  } catch {
    // Check if directory is empty
    let hasAnyEntry = false;
    if (typeof dirHandle.entries === 'function') {
      for await (const _entry of dirHandle.entries()) {
        hasAnyEntry = true;
        break;
      }
    }
    if (!hasAnyEntry) return;
    throw new Error(
      lang === 'en'
        ? 'Wrong folder selected. Please pick your Slot Master Pro extension folder (the folder containing manifest.json).'
        : 'ভুল ফোল্ডার নির্বাচন করা হয়েছে। অনুগ্রহ করে Slot Master Pro এক্সটেনশন ফোল্ডার (যেখানে manifest.json আছে) নির্বাচন করুন।'
    );
  }
}

async function ensureSubDir(
  root: FileSystemDirectoryHandle,
  segments: string[]
): Promise<FileSystemDirectoryHandle> {
  let current = root;
  for (const seg of segments) {
    if (!seg) continue;
    current = await current.getDirectoryHandle(seg, {create: true});
  }
  return current;
}

export async function performDirectFolderUpdate(options: {
  profiles: ProfileSettings[];
  prefs?: Record<string, unknown>;
  lang: Language;
  forceRepick?: boolean;
  onProgress?: (p: DirectUpdateProgress) => void;
}): Promise<{
  buildId: string;
  manifestVersion: string;
  sourceOrigin: string;
  writtenCount: number;
  folderName: string;
  previousFolderBuildId: string;
  previousManifestVersion: string;
  folderMismatchWarning: boolean;
}> {
  const {profiles, prefs, lang, forceRepick = false, onProgress} = options;
  const pickerFn = (
    window as unknown as {
      showDirectoryPicker?: (opts?: {
        id?: string;
        mode?: 'read' | 'readwrite';
        startIn?: string;
      }) => Promise<DirectoryHandleWithPermissions>;
    }
  ).showDirectoryPicker;

  if (typeof pickerFn !== 'function') {
    throw new Error(
      lang === 'en'
        ? 'Direct folder update is not supported in this window. Use Download Update ZIP instead.'
        : 'এই উইন্ডোতে সরাসরি ফোল্ডার আপডেট সাপোর্ট নেই। অনুগ্রহ করে আপডেট ZIP ডাউনলোড ব্যবহার করুন।'
    );
  }

  onProgress?.({phase: 'picking', written: 0, total: 0});

  let dirHandle: DirectoryHandleWithPermissions | null = null;
  if (!forceRepick) {
    const saved = await loadRememberedExtensionDir();
    if (saved) {
      try {
        const currentPerm = await saved.queryPermission?.({mode: 'readwrite'});
        if (currentPerm === 'granted') {
          dirHandle = saved;
        } else if (saved.requestPermission) {
          const requested = await saved.requestPermission({mode: 'readwrite'});
          if (requested === 'granted') {
            dirHandle = saved;
          } else {
            throw new DOMException('Permission denied for linked extension folder.', 'AbortError');
          }
        }
      } catch (permErr) {
        const name = permErr instanceof DOMException ? permErr.name : '';
        if (name === 'SecurityError' || name === 'NotAllowedError' || name === 'AbortError') {
          throw permErr;
        }
        dirHandle = null;
      }
    }
  }

  if (!dirHandle) {
    dirHandle = await pickerFn({
      id: 'slot-master-pro-ext-folder',
      mode: 'readwrite',
    });
  }

  await verifyValidExtensionFolder(dirHandle, lang);
  await saveRememberedExtensionDir(dirHandle);

  // Inspect previous build ID & manifest version in the chosen folder to detect if user selected a different folder than Chrome loaded
  const previousFolderBuildId = await readFolderBuildId(dirHandle);
  const previousManifestVersion = await readFolderManifestVersion(dirHandle);
  const installedBuildId = getInstalledExtensionBuildId();
  const installedManifestVersion = getInstalledExtensionManifestVersion();
  const folderMismatchWarning = Boolean(
    isChromeExtension() &&
      ((installedBuildId && previousFolderBuildId && previousFolderBuildId !== installedBuildId) ||
        (installedManifestVersion &&
          previousManifestVersion &&
          previousManifestVersion !== installedManifestVersion))
  );

  onProgress?.({phase: 'downloading', written: 0, total: 0});
  const {
    blob,
    buildId: headerBuildId,
    manifestVersion: headerManifestVersion,
    sourceOrigin,
  } = await fetchLatestExtensionZipBlob(profiles, prefs, lang);

  onProgress?.({phase: 'extracting', written: 0, total: 0});
  const {default: JSZip} = await import('jszip');
  const zip = await JSZip.loadAsync(blob);

  // Resolve exact buildId & manifest version directly from ZIP contents as primary source of truth
  let resolvedBuildId = headerBuildId;
  const zipBootEntry = zip.file('ext-boot.js');
  if (zipBootEntry) {
    const zipBootText = await zipBootEntry.async('string');
    const parsedFromZip = extractBuildIdFromBootJs(zipBootText);
    if (parsedFromZip) {
      resolvedBuildId = parsedFromZip;
    }
  }

  let resolvedManifestVersion = headerManifestVersion;
  const zipManifestEntry = zip.file('manifest.json');
  if (zipManifestEntry) {
    const zipManifestText = await zipManifestEntry.async('string');
    const parsedVer = extractManifestVersionFromJson(zipManifestText);
    if (parsedVer) {
      resolvedManifestVersion = parsedVer;
    }
  }

  // Anti-downgrade guard: never silently overwrite a newer installed extension with an older shared/stale snapshot
  const installedBaseVersion = BUILD_APP_VERSION;
  const zipBaseVersion = (resolvedManifestVersion || resolvedBuildId || '')
    .split('.')
    .slice(0, 3)
    .join('.');
  if (
    isChromeExtension() &&
    zipBaseVersion &&
    compareVersionTuples(zipBaseVersion, installedBaseVersion) < 0
  ) {
    throw new ExtensionUpdateFetchError(
      'PREVIEW_AUTH_REQUIRED',
      lang === 'en'
        ? `Update blocked to prevent downgrade: server returned older v${resolvedManifestVersion || resolvedBuildId} while you already have v${installedBaseVersion}. Click "Open Web Portal" to sign in to the live server, then retry.`
        : `পুরোনো ভার্সনে ডাউনগ্রেড আটকে দেওয়া হয়েছে: সার্ভার থেকে পুরোনো v${resolvedManifestVersion || resolvedBuildId} এসেছে, কিন্তু আপনার কাছে ইতিমধ্যেই v${installedBaseVersion} আছে। নিচের "ওয়েব পোর্টাল খুলুন" ক্লিক করে লাইভ সার্ভার সেশন চালু করুন এবং আবার চেষ্টা করুন।`
    );
  }

  const fileEntries = Object.values(zip.files).filter((f) => !f.dir);
  const total = fileEntries.length;

  // Clean stale old hashed assets/* chunks before writing fresh ones
  try {
    const assetsDir = (await dirHandle.getDirectoryHandle('assets')) as DirectoryHandleWithPermissions;
    if (typeof assetsDir.entries === 'function') {
      const oldNames: string[] = [];
      for await (const [entryName] of assetsDir.entries()) {
        oldNames.push(entryName);
      }
      for (const oldName of oldNames) {
        await assetsDir.removeEntry(oldName, {recursive: true}).catch(() => {});
      }
    }
  } catch {
    // assets/ may not exist yet in an empty folder
  }

  // Remove stale legacy popup files that are not part of the React MV3 bundle
  const entryNameSet = new Set(fileEntries.map((f) => f.name));
  for (const legacyFile of ['popup.js', 'popup.css', 'pdfParser.js']) {
    if (!entryNameSet.has(legacyFile)) {
      await dirHandle.removeEntry(legacyFile).catch(() => {});
    }
  }

  let written = 0;
  for (const entry of fileEntries) {
    const rawParts = entry.name.split('/').filter(Boolean);
    if (
      rawParts.length === 0 ||
      rawParts.some((seg) => seg === '.' || seg === '..' || seg.includes('\\') || seg.includes('\0'))
    ) {
      continue;
    }
    const parts = [...rawParts];
    const fileName = parts.pop();
    if (!fileName) continue;
    const parentDir = parts.length > 0 ? await ensureSubDir(dirHandle, parts) : dirHandle;
    const fileHandle = await parentDir.getFileHandle(fileName, {create: true});
    const writable = await fileHandle.createWritable();
    const bytes = await entry.async('uint8array');
    await writable.write(bytes as unknown as BufferSource);
    await writable.close();

    written += 1;
    onProgress?.({
      phase: 'writing',
      written,
      total,
      currentFile: entry.name,
    });
  }

  // Post-write verification: read back ext-boot.js & manifest.json from disk to confirm the new build landed properly
  const verifiedBuildId = await readFolderBuildId(dirHandle);
  const verifiedManifestVersion = await readFolderManifestVersion(dirHandle);
  if (resolvedBuildId && resolvedBuildId !== BUILD_APP_VERSION && verifiedBuildId !== resolvedBuildId) {
    throw new Error(
      lang === 'en'
        ? `Disk write verification failed (expected ${resolvedBuildId}, found ${verifiedBuildId || 'none'}). Please pick your extension folder again.`
        : `ডিস্কে ফাইল যাচাই ব্যর্থ হয়েছে (প্রত্যাশিত ${resolvedBuildId}, পাওয়া গেছে ${verifiedBuildId || 'কিছুই না'})। অনুগ্রহ করে ফোল্ডারটি আবার বাছাই করুন।`
    );
  }
  if (resolvedManifestVersion && verifiedManifestVersion && verifiedManifestVersion !== resolvedManifestVersion) {
    throw new Error(
      lang === 'en'
        ? `manifest.json verification failed (expected ${resolvedManifestVersion}, found ${verifiedManifestVersion}). Please pick your extension folder again.`
        : `manifest.json যাচাই ব্যর্থ হয়েছে (প্রত্যাশিত ${resolvedManifestVersion}, পাওয়া গেছে ${verifiedManifestVersion})। অনুগ্রহ করে ফোল্ডারটি আবার বাছাই করুন।`
    );
  }

  // Clear any extension-origin Cache Storage entries so Chrome loads fresh UI assets on reload
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore cache clear failures
  }

  onProgress?.({phase: 'done', written, total});
  return {
    buildId: resolvedBuildId,
    manifestVersion: resolvedManifestVersion || verifiedManifestVersion || BUILD_APP_VERSION,
    sourceOrigin,
    writtenCount: written,
    folderName: dirHandle.name,
    previousFolderBuildId,
    previousManifestVersion,
    folderMismatchWarning,
  };
}
