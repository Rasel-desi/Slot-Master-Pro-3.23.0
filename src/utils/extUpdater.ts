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
  dateServer?: {
    schemaVersion: number;
    endpointRevision: string;
    availableDates: string[];
    recommendedRetrySec: number;
  };
  error?: string;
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

export async function checkExtensionUpdate(): Promise<ExtensionUpdateInfo> {
  const currentBuildId = getInstalledExtensionBuildId();
  const currentBuiltAt = getInstalledExtensionBuiltAt();
  const checkedAt = new Date().toISOString();

  try {
    const apiBase = isChromeExtension() ? getPublicOrigin() : '';
    const res = await fetch(`${apiBase}/api/extension/version?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      appVersion?: string;
      buildId?: string;
      builtAt?: string;
      fileCount?: number;
      dateServer?: ExtensionUpdateInfo['dateServer'];
      error?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.buildId) {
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
        error: data?.error || `HTTP ${res.status}`,
      };
    }

    const latestBuildId = data.buildId;
    // Inside Chrome Extension: if installed buildId is missing (older ZIP before updater) or differs from server, update is available
    const updateAvailable = isChromeExtension()
      ? !currentBuildId || currentBuildId !== latestBuildId
      : false;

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
  } catch (err) {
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
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function fetchLatestExtensionZipBlob(
  profiles: ProfileSettings[],
  prefs?: Record<string, unknown>
): Promise<{blob: Blob; buildId: string; fileName: string}> {
  const relayOrigin = getPublicOrigin();
  const rawOrigin =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin.replace(/\/+$/, '')
      : relayOrigin;

  const apiBase = isChromeExtension() ? getPublicOrigin() : '';
  const response = await fetch(`${apiBase}/api/extension/build-zip?t=${Date.now()}`, {
    method: 'POST',
    cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      profiles,
      prefs,
      relayOrigin,
      rawOrigin,
    }),
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => null)) as {error?: string} | null;
    throw new Error(errPayload?.error || `Update server returned HTTP ${response.status}`);
  }

  const buildId = response.headers.get('X-Extension-Build-Id') || BUILD_APP_VERSION;
  const blob = await response.blob();
  return {
    blob,
    buildId,
    fileName: 'Slot-Master-Pro-Extension.zip',
  };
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
  const {blob, buildId: headerBuildId} = await fetchLatestExtensionZipBlob(profiles, prefs);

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
