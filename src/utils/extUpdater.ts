import type {Language, ProfileSettings} from '../types';
import {
  getInstalledExtensionBuildId,
  getInstalledExtensionBuiltAt,
  getPublicOrigin,
  isChromeExtension,
} from './extRuntime';
import {BUILD_APP_VERSION} from './appVersion';

export interface ExtensionUpdateInfo {
  ok: boolean;
  appVersion: string;
  currentBuildId: string;
  currentBuiltAt: string;
  latestBuildId: string;
  latestBuiltAt: string;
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
    // Chrome MV3 Side Panel & Toolbar Popup both restrict/dismiss showDirectoryPicker & requestPermission
    return mode !== 'tab' && mode !== 'window';
  } catch {
    return true;
  }
}

let lastWorkingUpdateOrigin = '';

export function getCandidateUpdateOrigins(): string[] {
  const primary = getPublicOrigin().replace(/\/+$/, '');
  const list: string[] = [];
  const pushUnique = (u: string) => {
    const clean = u.trim().replace(/\/+$/, '');
    if (clean && !list.includes(clean)) list.push(clean);
  };
  if (lastWorkingUpdateOrigin) pushUnique(lastWorkingUpdateOrigin);
  pushUnique(primary);
  if (primary.includes('ais-pre-')) {
    pushUnique(primary.replace('ais-pre-', 'ais-dev-'));
  } else if (primary.includes('ais-dev-')) {
    pushUnique(primary.replace('ais-dev-', 'ais-pre-'));
  }
  return list;
}

export function getActiveUpdateOrigin(): string {
  return (lastWorkingUpdateOrigin || getPublicOrigin()).replace(/\/+$/, '');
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
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const finalUrl = String(res.url || '');
  return (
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
    buildId?: string;
    builtAt?: string;
    fileCount?: number;
    dateServer?: ExtensionUpdateInfo['dateServer'];
    error?: string;
  };

  let data: VersionJson | null = null;
  let authRequired = false;
  let lastError = '';

  for (const apiBase of candidateOrigins) {
    const versionUrl = `${apiBase}/api/extension/version?t=${Date.now()}`;
    try {
      const res = await fetch(versionUrl, {
        method: 'GET',
        cache: 'no-store',
        credentials: inExt ? 'include' : 'same-origin',
      });
      if (isHtmlOrCookieGateResponse(res)) {
        authRequired = true;
        lastError = 'Preview session cookie required';
      } else {
        const parsed = (await res.json().catch(() => null)) as VersionJson | null;
        if (res.ok && parsed?.ok && parsed.buildId) {
          data = parsed;
          if (apiBase) lastWorkingUpdateOrigin = apiBase;
          authRequired = false;
          lastError = '';
          break;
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
        },
        30000
      );
      if (bgRes?.ok && bgRes.data?.buildId) {
        data = bgRes.data;
        if (apiBase) lastWorkingUpdateOrigin = apiBase;
        authRequired = false;
        lastError = '';
        break;
      } else if (bgRes?.authRequired) {
        authRequired = true;
        lastError = bgRes.error || lastError;
      } else if (bgRes?.error && bgRes.error !== 'Unknown action') {
        lastError = bgRes.error;
      }
    }
  }

  if (!data || !data.buildId) {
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
      authRequired: authRequired || (inExt && /failed to fetch/i.test(lastError)),
      error: lastError || 'Could not reach update server.',
    };
  }

  const latestBuildId = data.buildId;
  // Inside Chrome Extension: if installed buildId is missing (older ZIP before updater) or differs from server, update is available
  const updateAvailable = inExt ? !currentBuildId || currentBuildId !== latestBuildId : false;

  return {
    ok: true,
    appVersion: data.appVersion || BUILD_APP_VERSION,
    currentBuildId,
    currentBuiltAt,
    latestBuildId,
    latestBuiltAt: data.builtAt || '',
    fileCount: Number(data.fileCount || 0),
    updateAvailable,
    checkedAt,
    dateServer: data.dateServer,
  };
}

export async function fetchLatestExtensionZipBlob(
  profiles: ProfileSettings[],
  prefs?: Record<string, unknown>,
  lang: Language = 'bn'
): Promise<{blob: Blob; buildId: string; fileName: string}> {
  const relayOrigin = getPublicOrigin();
  const rawOrigin =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin.replace(/\/+$/, '')
      : relayOrigin;

  const inExt = isChromeExtension();
  const candidateOrigins = inExt ? getCandidateUpdateOrigins() : [''];
  const ts = Date.now();

  const slimPayload = JSON.stringify({
    profiles: sanitizeProfilesForUpdateZip(profiles),
    prefs: prefs && typeof prefs === 'object' ? prefs : undefined,
    relayOrigin,
    rawOrigin,
  });

  let sawAuthGate = false;
  let lastErrorMsg = '';

  const tryDirectFetch = async (
    url: string,
    init: RequestInit
  ): Promise<{blob: Blob; buildId: string} | null> => {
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
      };
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Network error';
      return null;
    }
  };

  for (const apiBase of candidateOrigins) {
    const postUrl = `${apiBase}/api/extension/build-zip?t=${ts}`;
    const getUrl = `${apiBase}/api/extension/download-zip?t=${ts}&relayOrigin=${encodeURIComponent(
      relayOrigin
    )}`;

    // Tier 1: Preflight-free POST using text/plain (no OPTIONS preflight!) with slim payload + credentials
    const tier1 = await tryDirectFetch(postUrl, {
      method: 'POST',
      cache: 'no-store',
      credentials: inExt ? 'include' : 'same-origin',
      headers: {'Content-Type': 'text/plain;charset=UTF-8'},
      body: slimPayload,
    });
    if (tier1) {
      if (apiBase) lastWorkingUpdateOrigin = apiBase;
      return {...tier1, fileName: 'Slot-Master-Pro-Extension.zip'};
    }

    // Tier 2: Preflight-free GET download endpoint (zero request body, works across strict proxies)
    const tier2 = await tryDirectFetch(getUrl, {
      method: 'GET',
      cache: 'no-store',
      credentials: inExt ? 'include' : 'same-origin',
    });
    if (tier2) {
      if (apiBase) lastWorkingUpdateOrigin = apiBase;
      return {...tier2, fileName: 'Slot-Master-Pro-Extension.zip'};
    }

    // Tier 3: Inside Chrome Extension, proxy through MV3 background service worker (host_permissions bypasses CORS)
    if (inExt) {
      const bgAttempts: Array<{url: string; method: 'POST' | 'GET'; body?: string}> = [
        {url: postUrl, method: 'POST', body: slimPayload},
        {url: getUrl, method: 'GET'},
      ];
      for (const attempt of bgAttempts) {
        const bgRes = await sendBgUpdaterRequest<{
          ok?: boolean;
          authRequired?: boolean;
          base64?: string;
          buildId?: string;
          error?: string;
        }>(
          {
            type: 'BG_FETCH_EXTENSION_ZIP',
            url: attempt.url,
            method: attempt.method,
            body: attempt.body,
          },
          90000
        );
        if (bgRes?.ok && bgRes.base64) {
          if (apiBase) lastWorkingUpdateOrigin = apiBase;
          return {
            blob: decodeBase64ToZipBlob(bgRes.base64),
            buildId: bgRes.buildId || BUILD_APP_VERSION,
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

  // If preview session cookie is missing or Chrome blocked cross-origin fetch due to cookie redirect, show clear recovery error
  if (sawAuthGate || (inExt && /failed to fetch/i.test(lastErrorMsg))) {
    throw new ExtensionUpdateFetchError(
      'PREVIEW_AUTH_REQUIRED',
      lang === 'en'
        ? 'Server session refresh needed in Chrome. Click "Open Web Portal" below (wait 2 seconds), then click Direct Update again — or use "Browser Direct ZIP Download".'
        : 'Chrome-এ আপডেট সার্ভারের সেশন চালু করতে হবে। নিচের "ওয়েব পোর্টাল খুলুন" বাটনে ক্লিক করে ২ সেকেন্ড পর আবার চেষ্টা করুন — অথবা "ব্রাউজারে সরাসরি ZIP ডাউনলোড" চাপুন।'
    );
  }

  throw new ExtensionUpdateFetchError(
    'NETWORK_ERROR',
    lang === 'en'
      ? `Could not download latest update (${lastErrorMsg || 'network error'}). Please try "Browser Direct ZIP Download" below.`
      : `নতুন আপডেট ডাউনলোড করা যায়নি (${lastErrorMsg || 'নেটওয়ার্ক সমস্যা'})। অনুগ্রহ করে নিচের "ব্রাউজারে সরাসরি ZIP ডাউনলোড" বাটন ব্যবহার করুন।`
  );
}

function extractBuildIdFromBootJs(content: string): string {
  const match = content.match(/__SLOT_MASTER_BUILD_ID__\s*=\s*["']([^"']+)["']/);
  return match ? match[1] : '';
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
  writtenCount: number;
  folderName: string;
  previousFolderBuildId: string;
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
        const perm =
          (await saved.queryPermission?.({mode: 'readwrite'})) ||
          (await saved.requestPermission?.({mode: 'readwrite'}));
        if (perm === 'granted') {
          dirHandle = saved;
        } else if (saved.requestPermission) {
          const requested = await saved.requestPermission({mode: 'readwrite'});
          if (requested === 'granted') dirHandle = saved;
        }
      } catch {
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

  // Inspect previous build ID in the chosen folder to detect if user selected a different folder than Chrome loaded
  const previousFolderBuildId = await readFolderBuildId(dirHandle);
  const installedBuildId = getInstalledExtensionBuildId();
  const folderMismatchWarning = Boolean(
    isChromeExtension() &&
      installedBuildId &&
      previousFolderBuildId &&
      previousFolderBuildId !== installedBuildId
  );

  onProgress?.({phase: 'downloading', written: 0, total: 0});
  const {blob, buildId: headerBuildId} = await fetchLatestExtensionZipBlob(profiles, prefs, lang);

  onProgress?.({phase: 'extracting', written: 0, total: 0});
  const {default: JSZip} = await import('jszip');
  const zip = await JSZip.loadAsync(blob);

  // Resolve exact buildId directly from ZIP's ext-boot.js as primary source of truth
  let resolvedBuildId = headerBuildId;
  const zipBootEntry = zip.file('ext-boot.js');
  if (zipBootEntry) {
    const zipBootText = await zipBootEntry.async('string');
    const parsedFromZip = extractBuildIdFromBootJs(zipBootText);
    if (parsedFromZip) {
      resolvedBuildId = parsedFromZip;
    }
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

  // Post-write verification: read back ext-boot.js from disk to confirm the new build landed properly
  const verifiedBuildId = await readFolderBuildId(dirHandle);
  if (resolvedBuildId && resolvedBuildId !== BUILD_APP_VERSION && verifiedBuildId !== resolvedBuildId) {
    throw new Error(
      lang === 'en'
        ? `Disk write verification failed (expected ${resolvedBuildId}, found ${verifiedBuildId || 'none'}). Please pick your extension folder again.`
        : `ডিস্কে ফাইল যাচাই ব্যর্থ হয়েছে (প্রত্যাশিত ${resolvedBuildId}, পাওয়া গেছে ${verifiedBuildId || 'কিছুই না'})। অনুগ্রহ করে ফোল্ডারটি আবার বাছাই করুন।`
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
    writtenCount: written,
    folderName: dirHandle.name,
    previousFolderBuildId,
    folderMismatchWarning,
  };
}
