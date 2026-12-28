import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../firebase';
import {
  createDefaultProfile,
  DEMO_PROFILE_ID,
  isLegacyDemoOrPresetProfile,
} from '../data/ivacCatalog';
import type {PaymentProvider, ProfileSettings} from '../types';

export interface CloudProfileExtractedSummary {
  fullName?: string;
  bgdrNo?: string;
  mobileNo?: string;
  email?: string;
  passportNo?: string;
  dateOfBirth?: string;
  missionName?: string;
  centerName?: string;
  visaCategory?: string;
}

export interface CloudProfileRecord {
  id: string;
  uid: string;
  label: string;
  applicantName: string;
  dateOfBirth: string;
  email: string;
  phone: string;
  portalUserNote: string;
  missionId: string;
  centerId: string;
  visaCategory: string;
  preferredDates: string[];
  retryIntervalSec: number;
  maxAttemptsPerDate: number;
  autoPdfRetry: boolean;
  maxPdfRetries: number;
  autoSelectMission: boolean;
  autoFillOtp: boolean;
  autoJumpToPayment: boolean;
  paymentProvider: PaymentProvider;
  androidPairingCode: string;
  extractedSummary?: CloudProfileExtractedSummary;
  sourceDeviceLabel: string;
  clientUpdatedAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const VALID_PROVIDERS: ReadonlySet<string> = new Set([
  'bkash',
  'nagad',
  'rocket',
  'upay',
  'card',
]);

function trimMax(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function clampFloat(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeCloudProfileId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `prof_${Date.now().toString(36)}`;
}

export function getReadableDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/Windows/i.test(ua)) os = 'Windows PC';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Linux/i.test(ua)) os = 'Linux PC';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return `${os} · ${browser}`.slice(0, 120);
}

function sanitizePreferredDates(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const s = trimMax(item, 32);
    if (s && !out.includes(s)) {
      out.push(s);
      if (out.length >= 20) break;
    }
  }
  return out;
}

function sanitizePaymentProvider(raw: unknown): PaymentProvider {
  const s = String(raw || '').toLowerCase();
  return VALID_PROVIDERS.has(s) ? (s as PaymentProvider) : 'bkash';
}

function buildExtractedSummary(profile: ProfileSettings): CloudProfileExtractedSummary | undefined {
  const ext = profile.extractedApplicant;
  if (!ext) return undefined;
  const summary: CloudProfileExtractedSummary = {};
  const fullName = trimMax(ext.fullName, 120);
  const bgdrNo = trimMax(ext.bgdrNo, 64);
  const mobileNo = trimMax(ext.mobileNo, 32);
  const email = trimMax(ext.email, 200);
  const passportNo = trimMax(ext.passportNo, 40);
  const dateOfBirth = trimMax(ext.dateOfBirth, 32);
  const missionName = trimMax(ext.missionName, 100);
  const centerName = trimMax(ext.centerName, 100);
  const visaCategory = trimMax(ext.visaCategory, 80);

  if (fullName) summary.fullName = fullName;
  if (bgdrNo) summary.bgdrNo = bgdrNo;
  if (mobileNo) summary.mobileNo = mobileNo;
  if (email) summary.email = email;
  if (passportNo) summary.passportNo = passportNo;
  if (dateOfBirth) summary.dateOfBirth = dateOfBirth;
  if (missionName) summary.missionName = missionName;
  if (centerName) summary.centerName = centerName;
  if (visaCategory) summary.visaCategory = visaCategory;

  return Object.keys(summary).length > 0 ? summary : undefined;
}

function buildMutableCloudFields(
  profile: ProfileSettings,
  deviceLabel: string,
  clientUpdatedAtMs: number
) {
  const summary = buildExtractedSummary(profile);
  const mutable: Record<string, unknown> = {
    label: trimMax(profile.label, 120),
    applicantName: trimMax(profile.applicantName, 120),
    dateOfBirth: trimMax(profile.dateOfBirth || '', 32),
    email: trimMax(profile.email, 200),
    phone: trimMax(profile.phone, 32),
    portalUserNote: trimMax(profile.portalUserNote, 300),
    missionId: trimMax(profile.missionId || 'dhaka', 64) || 'dhaka',
    centerId: trimMax(profile.centerId, 64),
    visaCategory: trimMax(profile.visaCategory, 64),
    preferredDates: sanitizePreferredDates(profile.preferredDates),
    retryIntervalSec: clampFloat(profile.retryIntervalSec, 0.5, 60, 1.5),
    maxAttemptsPerDate: clampInt(profile.maxAttemptsPerDate, 1, 100, 15),
    autoPdfRetry: Boolean(profile.autoPdfRetry),
    maxPdfRetries: clampInt(profile.maxPdfRetries, 0, 20, 3),
    autoSelectMission: Boolean(profile.autoSelectMission),
    autoFillOtp: Boolean(profile.autoFillOtp),
    autoJumpToPayment: Boolean(profile.autoJumpToPayment),
    paymentProvider: sanitizePaymentProvider(profile.paymentProvider),
    androidPairingCode: trimMax(profile.androidPairingCode, 64),
    sourceDeviceLabel: trimMax(deviceLabel, 120),
    clientUpdatedAtMs: Math.max(0, Math.round(clientUpdatedAtMs)),
    updatedAt: serverTimestamp(),
  };
  if (summary) {
    mutable.extractedSummary = summary;
  }
  return mutable;
}

export function computeCloudProfileFingerprint(profile: ProfileSettings): string {
  const ext = profile.extractedApplicant;
  return JSON.stringify([
    profile.id,
    profile.label || '',
    profile.applicantName || '',
    profile.dateOfBirth || '',
    profile.email || '',
    profile.phone || '',
    profile.portalUserNote || '',
    profile.missionId || '',
    profile.centerId || '',
    profile.visaCategory || '',
    profile.preferredDates || [],
    profile.retryIntervalSec,
    profile.maxAttemptsPerDate,
    Boolean(profile.autoPdfRetry),
    profile.maxPdfRetries,
    Boolean(profile.autoSelectMission),
    Boolean(profile.autoFillOtp),
    Boolean(profile.autoJumpToPayment),
    profile.paymentProvider,
    profile.androidPairingCode || '',
    ext?.fullName || '',
    ext?.bgdrNo || '',
    ext?.passportNo || '',
    ext?.mobileNo || '',
    ext?.email || '',
    ext?.dateOfBirth || '',
  ]);
}

function hydrateProfileFromCloud(
  cloud: CloudProfileRecord,
  existingLocal?: ProfileSettings
): ProfileSettings {
  const base = existingLocal || createDefaultProfile(0);
  const summary = cloud.extractedSummary;
  const mergedExtracted = summary
    ? {
        sourceSlotIndex: existingLocal?.extractedApplicant?.sourceSlotIndex ?? 0,
        sourceFileName:
          existingLocal?.extractedApplicant?.sourceFileName ||
          (summary.bgdrNo ? `${summary.bgdrNo}.pdf (Cloud Synced)` : 'Cloud Synced'),
        fullName: summary.fullName || cloud.applicantName || existingLocal?.extractedApplicant?.fullName || '',
        bgdrNo: summary.bgdrNo || existingLocal?.extractedApplicant?.bgdrNo || '',
        mobileNo: summary.mobileNo || cloud.phone || existingLocal?.extractedApplicant?.mobileNo || '',
        email: summary.email || cloud.email || existingLocal?.extractedApplicant?.email || '',
        passportNo: summary.passportNo || existingLocal?.extractedApplicant?.passportNo || '',
        dateOfBirth:
          summary.dateOfBirth || cloud.dateOfBirth || existingLocal?.extractedApplicant?.dateOfBirth || '',
        missionName: summary.missionName || existingLocal?.extractedApplicant?.missionName,
        centerName: summary.centerName || existingLocal?.extractedApplicant?.centerName,
        visaCategory: summary.visaCategory || existingLocal?.extractedApplicant?.visaCategory,
        photoDataUrl: existingLocal?.extractedApplicant?.photoDataUrl ?? null,
        extractedAt:
          existingLocal?.extractedApplicant?.extractedAt ||
          new Date(cloud.clientUpdatedAtMs || Date.now()).toISOString(),
      }
    : existingLocal?.extractedApplicant ?? null;

  return {
    ...base,
    id: cloud.id,
    isDemo: false,
    label: cloud.label || base.label,
    applicantName: cloud.applicantName || '',
    dateOfBirth: cloud.dateOfBirth || '',
    email: cloud.email || '',
    phone: cloud.phone || '',
    portalUserNote: cloud.portalUserNote || '',
    missionId: cloud.missionId || base.missionId,
    centerId: cloud.centerId || base.centerId,
    visaCategory: cloud.visaCategory || base.visaCategory,
    preferredDates:
      Array.isArray(cloud.preferredDates) && cloud.preferredDates.length > 0
        ? [...cloud.preferredDates]
        : base.preferredDates,
    retryIntervalSec: cloud.retryIntervalSec ?? base.retryIntervalSec,
    maxAttemptsPerDate: cloud.maxAttemptsPerDate ?? base.maxAttemptsPerDate,
    autoPdfRetry: typeof cloud.autoPdfRetry === 'boolean' ? cloud.autoPdfRetry : base.autoPdfRetry,
    maxPdfRetries: cloud.maxPdfRetries ?? base.maxPdfRetries,
    autoSelectMission:
      typeof cloud.autoSelectMission === 'boolean'
        ? cloud.autoSelectMission
        : base.autoSelectMission,
    autoFillOtp: typeof cloud.autoFillOtp === 'boolean' ? cloud.autoFillOtp : base.autoFillOtp,
    autoJumpToPayment:
      typeof cloud.autoJumpToPayment === 'boolean'
        ? cloud.autoJumpToPayment
        : base.autoJumpToPayment,
    paymentProvider: sanitizePaymentProvider(cloud.paymentProvider || base.paymentProvider),
    androidPairingCode: cloud.androidPairingCode || base.androidPairingCode,
    extractedApplicant: mergedExtracted,
    // Keep strictly local secrets & binary references intact
    portalPassword: existingLocal?.portalPassword || '',
    cookieString: existingLocal?.cookieString || '',
    cookieFormat: existingLocal?.cookieFormat || 'header',
    cookieUpdatedAt: existingLocal?.cookieUpdatedAt || null,
    vaultCredentialId: existingLocal?.vaultCredentialId ?? null,
    webfiles: existingLocal?.webfiles || base.webfiles,
    lastConfirmed: existingLocal?.lastConfirmed ?? null,
    createdAt: existingLocal?.createdAt || new Date(cloud.clientUpdatedAtMs || Date.now()).toISOString(),
  };
}

function isBlankOrLegacyCloudDoc(cloud: CloudProfileRecord): boolean {
  if (!cloud?.id || cloud.id === DEMO_PROFILE_ID) return true;
  if (
    isLegacyDemoOrPresetProfile({
      id: cloud.id,
      applicantName: cloud.applicantName,
      email: cloud.email,
      phone: cloud.phone,
      portalUserNote: cloud.portalUserNote,
      extractedApplicant: cloud.extractedSummary
        ? {
            sourceSlotIndex: 0,
            sourceFileName: '',
            fullName: cloud.extractedSummary.fullName || '',
            bgdrNo: cloud.extractedSummary.bgdrNo || '',
            mobileNo: cloud.extractedSummary.mobileNo || '',
            email: cloud.extractedSummary.email || '',
            passportNo: cloud.extractedSummary.passportNo || '',
            dateOfBirth: cloud.extractedSummary.dateOfBirth || '',
            photoDataUrl: null,
            extractedAt: '',
          }
        : null,
    })
  ) {
    return true;
  }
  const hasAnyData = Boolean(
    (cloud.applicantName || '').trim() ||
      (cloud.email || '').trim() ||
      (cloud.phone || '').trim() ||
      (cloud.portalUserNote || '').trim() ||
      (cloud.extractedSummary?.fullName || '').trim() ||
      (cloud.extractedSummary?.bgdrNo || '').trim() ||
      (cloud.extractedSummary?.passportNo || '').trim()
  );
  return !hasAnyData;
}

export function mergeCloudProfilesIntoLocal(
  localProfiles: ProfileSettings[],
  cloudDocs: CloudProfileRecord[],
  deletedIds?: ReadonlySet<string>
): {
  mergedProfiles: ProfileSettings[];
  addedCount: number;
  updatedCount: number;
  changed: boolean;
} {
  if (!cloudDocs || cloudDocs.length === 0) {
    return {mergedProfiles: localProfiles, addedCount: 0, updatedCount: 0, changed: false};
  }

  const localById = new Map<string, ProfileSettings>();
  for (const p of localProfiles) {
    localById.set(p.id, p);
  }

  const nextList: ProfileSettings[] = [...localProfiles];
  let addedCount = 0;
  let updatedCount = 0;

  for (const cloud of cloudDocs) {
    if (isBlankOrLegacyCloudDoc(cloud)) continue;
    if (deletedIds && deletedIds.has(cloud.id)) continue;
    const existing = localById.get(cloud.id);
    if (!existing) {
      const hydrated = hydrateProfileFromCloud(cloud);
      nextList.push(hydrated);
      localById.set(cloud.id, hydrated);
      addedCount += 1;
    } else {
      if (existing.isDemo || existing.id === DEMO_PROFILE_ID) continue;
      const hydrated = hydrateProfileFromCloud(cloud, existing);
      if (computeCloudProfileFingerprint(hydrated) !== computeCloudProfileFingerprint(existing)) {
        const idx = nextList.findIndex((item) => item.id === cloud.id);
        if (idx >= 0) {
          nextList[idx] = hydrated;
          updatedCount += 1;
        }
      }
    }
  }

  return {
    mergedProfiles: nextList,
    addedCount,
    updatedCount,
    changed: addedCount > 0 || updatedCount > 0,
  };
}

export function subscribeUserCloudProfiles(
  uid: string,
  onData: (docs: CloudProfileRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `userCloudProfiles/${uid}/profiles`;
  const q = query(collection(db, 'userCloudProfiles', uid, 'profiles'), where('uid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CloudProfileRecord)
        .sort((a, b) => (b.clientUpdatedAtMs || 0) - (a.clientUpdatedAtMs || 0));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function fetchUserCloudProfiles(uid: string): Promise<CloudProfileRecord[]> {
  const path = `userCloudProfiles/${uid}/profiles`;
  try {
    const q = query(
      collection(db, 'userCloudProfiles', uid, 'profiles'),
      where('uid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CloudProfileRecord)
      .sort((a, b) => (b.clientUpdatedAtMs || 0) - (a.clientUpdatedAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function pushAllProfilesToCloud(
  uid: string,
  profiles: ProfileSettings[]
): Promise<{syncedCount: number; deviceLabel: string; syncedAtMs: number}> {
  const path = `userCloudProfiles/${uid}/profiles`;
  const realProfiles = profiles
    .filter((p) => {
      if (p.isDemo || p.id === DEMO_PROFILE_ID) return false;
      if (isLegacyDemoOrPresetProfile(p)) return false;
      const hasAnyPdf = p.webfiles.some((w) => Boolean(w.fileName || w.fileId));
      const hasAnyField = Boolean(
        p.applicantName.trim() ||
          p.phone.trim() ||
          p.email.trim() ||
          p.portalUserNote.trim() ||
          p.extractedApplicant
      );
      return hasAnyPdf || hasAnyField;
    })
    .slice(0, 50);
  const deviceLabel = getReadableDeviceLabel();
  const nowMs = Date.now();

  if (realProfiles.length === 0) {
    return {syncedCount: 0, deviceLabel, syncedAtMs: nowMs};
  }

  try {
    const existingDocs = await fetchUserCloudProfiles(uid);
    const existingIds = new Set(existingDocs.map((d) => d.id));
    const batch = writeBatch(db);

    for (const prof of realProfiles) {
      const safeId = sanitizeCloudProfileId(prof.id);
      const ref = doc(db, 'userCloudProfiles', uid, 'profiles', safeId);
      const mutable = buildMutableCloudFields(prof, deviceLabel, nowMs);
      if (existingIds.has(safeId)) {
        batch.update(ref, mutable);
      } else {
        batch.set(ref, {
          id: safeId,
          uid: trimMax(uid, 128),
          ...mutable,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return {syncedCount: realProfiles.length, deviceLabel, syncedAtMs: nowMs};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as {code?: unknown})?.code;
  if (code === 'permission-denied') return true;
  const msg = error instanceof Error ? error.message : String(error || '');
  return msg.toLowerCase().includes('missing or insufficient permissions');
}

export async function syncSingleProfileToCloud(
  uid: string,
  profile: ProfileSettings
): Promise<{syncedAtMs: number; deviceLabel: string}> {
  if (profile.isDemo || profile.id === DEMO_PROFILE_ID) {
    return {syncedAtMs: Date.now(), deviceLabel: getReadableDeviceLabel()};
  }
  const safeId = sanitizeCloudProfileId(profile.id);
  const path = `userCloudProfiles/${uid}/profiles/${safeId}`;
  const ref = doc(db, 'userCloudProfiles', uid, 'profiles', safeId);
  const deviceLabel = getReadableDeviceLabel();
  const nowMs = Date.now();
  const mutable = buildMutableCloudFields(profile, deviceLabel, nowMs);
  const createPayload = {
    id: safeId,
    uid: trimMax(uid, 128),
    ...mutable,
    createdAt: serverTimestamp(),
  };

  let opType: OperationType = OperationType.GET;
  const attemptSync = async (useServerRead: boolean) => {
    opType = OperationType.GET;
    const snap = useServerRead ? await getDocFromServer(ref) : await getDoc(ref);
    if (snap.exists()) {
      opType = OperationType.UPDATE;
      await updateDoc(ref, mutable);
    } else {
      opType = OperationType.CREATE;
      try {
        await setDoc(ref, createPayload);
      } catch (createErr) {
        if (!isPermissionDeniedError(createErr)) throw createErr;
        // Handle race where doc was created remotely after local cache check
        opType = OperationType.GET;
        const serverSnap = await getDocFromServer(ref);
        if (serverSnap.exists()) {
          opType = OperationType.UPDATE;
          await updateDoc(ref, mutable);
        } else {
          throw createErr;
        }
      }
    }
  };

  try {
    try {
      await attemptSync(false);
    } catch (firstErr) {
      if (isPermissionDeniedError(firstErr) && auth.currentUser?.emailVerified) {
        // Refresh ID token once in case email_verified claim was stale
        await auth.currentUser.getIdToken(true);
        await attemptSync(true);
      } else {
        throw firstErr;
      }
    }
    return {syncedAtMs: nowMs, deviceLabel};
  } catch (error) {
    handleFirestoreError(error, opType, path);
  }
}

export async function deleteCloudProfileById(uid: string, profileId: string): Promise<void> {
  if (!profileId || profileId === DEMO_PROFILE_ID) return;
  const safeId = sanitizeCloudProfileId(profileId);
  const path = `userCloudProfiles/${uid}/profiles/${safeId}`;
  try {
    await deleteDoc(doc(db, 'userCloudProfiles', uid, 'profiles', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudVaultRecord {
  uid: string;
  salt: string;
  iv: string;
  ciphertext: string;
  credentialCount: number;
  sourceDeviceLabel: string;
  clientUpdatedAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function fetchUserCloudVault(uid: string): Promise<CloudVaultRecord | null> {
  const safeUid = trimMax(uid, 128);
  const path = `userCloudVault/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'userCloudVault', safeUid));
    if (!snap.exists()) return null;
    return snap.data() as CloudVaultRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function pushEncryptedVaultToCloud(
  uid: string,
  blob: {salt: string; iv: string; ciphertext: string},
  credentialCount: number
): Promise<CloudVaultRecord> {
  const safeUid = trimMax(uid, 128);
  const salt = trimMax(blob.salt, 128);
  const iv = trimMax(blob.iv, 128);
  const ciphertext = String(blob.ciphertext || '').trim();
  if (!salt || !iv || !ciphertext) {
    throw new Error('Encrypted vault blob is incomplete.');
  }
  if (ciphertext.length > 100_000) {
    throw new Error('Encrypted vault exceeds 100KB cloud sync limit.');
  }

  const deviceLabel = getReadableDeviceLabel();
  const nowMs = Date.now();
  const safeCount = clampInt(credentialCount, 0, 200, 0);
  const path = `userCloudVault/${safeUid}`;
  const ref = doc(db, 'userCloudVault', safeUid);

  try {
    const existing = await getDoc(ref);
    const mutable = {
      salt,
      iv,
      ciphertext,
      credentialCount: safeCount,
      sourceDeviceLabel: deviceLabel,
      clientUpdatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        uid: safeUid,
        ...mutable,
        createdAt: serverTimestamp(),
      });
    }
    return {
      uid: safeUid,
      salt,
      iv,
      ciphertext,
      credentialCount: safeCount,
      sourceDeviceLabel: deviceLabel,
      clientUpdatedAtMs: nowMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserCloudVault(uid: string): Promise<void> {
  const safeUid = trimMax(uid, 128);
  const path = `userCloudVault/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'userCloudVault', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
