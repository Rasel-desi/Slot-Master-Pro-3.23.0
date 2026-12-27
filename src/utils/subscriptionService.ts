import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_ADMIN_EMAIL,
} from '../firebase';
import {isChromeExtension} from './extRuntime';
import {
  BUILD_APP_VERSION,
  DEFAULT_RELEASE_NOTE_BN,
  DEFAULT_RELEASE_NOTE_EN,
  incrementPatchVersion,
  resolveHighestVersion,
  sanitizeSemver,
} from './appVersion';

export type SubscriptionPlanId = string;
export type SubscriptionStatus = 'active' | 'expired' | 'suspended';
export type RequestPaymentMethod = string;
export type SubscriptionRequestStatus = 'pending' | 'approved' | 'rejected';
export type SubscriptionRequestType = 'payment' | 'login_approval' | 'trial_request';
export type LicenseKeyStatus = 'active' | 'redeemed' | 'revoked';
export type TrialDurationUnit = 'minutes' | 'hours' | 'days';

export interface PaymentMethodConfig {
  id: string;
  kind?: 'mfs' | 'bank';
  nameEn: string;
  nameBn: string;
  accountNumber: string;
  accountType: string;
  bankName?: string;
  branchName?: string;
  accountName?: string;
  routingNumber?: string;
  note: string;
  enabled: boolean;
}

export function isBankPaymentMethod(pm: Partial<PaymentMethodConfig> | null | undefined): boolean {
  if (!pm) return false;
  if (pm.kind === 'bank') return true;
  if (pm.kind === 'mfs') return false;
  const id = String(pm.id || '').toLowerCase();
  return id === 'bank' || id.startsWith('bank_') || Boolean(pm.bankName || pm.routingNumber);
}

export interface SubscriptionPackage {
  id: string;
  nameEn: string;
  nameBn: string;
  durationDays: number;
  priceBdt: number;
  maxBrowsers: number;
  maxTabs: number;
  badgeEn: string;
  badgeBn: string;
  featuresEn: string;
  featuresBn: string;
  enabled: boolean;
}

export interface SubscriptionAppConfig {
  subscriptionRequired: boolean;
  monthlyPriceBdt: number;
  quarterlyPriceBdt: number;
  yearlyPriceBdt: number;
  packages: SubscriptionPackage[];
  paymentMethods: PaymentMethodConfig[];
  bkashNumber: string;
  nagadNumber: string;
  whatsappNumber: string;
  supportNoticeEn: string;
  supportNoticeBn: string;
  androidApkUrl: string;
  androidApkVersion: string;
  trialEnabled: boolean;
  trialDurationValue: number;
  trialDurationUnit: TrialDurationUnit;
  defaultAdminTrialValue: number;
  defaultAdminTrialUnit: TrialDurationUnit;
  appVersion?: string;
  releaseNoteEn?: string;
  releaseNoteBn?: string;
  versionUpdatedAtMs?: number;
  broadcastActive?: boolean;
  broadcastLevel?: 'info' | 'warning' | 'urgent';
  broadcastTitleEn?: string;
  broadcastTitleBn?: string;
  broadcastMessageEn?: string;
  broadcastMessageBn?: string;
  broadcastUpdatedAtMs?: number;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface SubscriberDeviceEntry {
  deviceId: string;
  deviceLabel: string;
  clientMode: 'extension' | 'web';
  seenAtMs: number;
}

export interface UserSubscriptionRecord {
  uid: string;
  email: string;
  displayName: string;
  planId: SubscriptionPlanId;
  planName?: string;
  status: SubscriptionStatus;
  startsAtMs: number;
  expiresAtMs: number;
  allowMultiBrowser?: boolean;
  maxBrowsers?: number;
  allowMultiTab?: boolean;
  maxTabs?: number;
  boundDeviceId?: string;
  boundDeviceLabel?: string;
  activatedBy: string;
  licenseKey: string;
  note: string;
  isTrial?: boolean;
  trialUsed?: boolean;
  durationLabel?: string;
  lastExtVersion?: string;
  lastExtBuildId?: string;
  lastClientMode?: 'extension' | 'web';
  lastVersionSeenAtMs?: number;
  recentDevices?: SubscriberDeviceEntry[];
  forceLogoutAtMs?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubscriptionRequestRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  planId: SubscriptionPlanId;
  planName?: string;
  requestType?: SubscriptionRequestType;
  durationDays?: number;
  maxBrowsers?: number;
  maxTabs?: number;
  amountBdt: number;
  paymentMethod: RequestPaymentMethod;
  transactionId: string;
  note: string;
  status: SubscriptionRequestStatus;
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LicenseKeyRecord {
  keyCode: string;
  planId: SubscriptionPlanId;
  planName?: string;
  durationDays: number;
  durationMinutes?: number;
  isTrial?: boolean;
  maxBrowsers?: number;
  maxTabs?: number;
  status: LicenseKeyStatus;
  assignedEmail: string;
  label: string;
  redeemedByUid: string;
  redeemedByEmail: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VerifiedExtPassInfo {
  token: string;
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'subscriber';
  planId: SubscriptionPlanId;
  expiresAtMs: number;
  allowMultiBrowser?: boolean;
  maxBrowsers?: number;
  allowMultiTab?: boolean;
  maxTabs?: number;
  verifiedAtMs: number;
}

export interface EffectiveAccessQuotas {
  allowMultiBrowser: boolean;
  maxBrowsers: number;
  allowMultiTab: boolean;
  maxTabs: number;
}

export const DEFAULT_SUBSCRIPTION_PACKAGES: SubscriptionPackage[] = [
  {
    id: 'monthly',
    nameEn: 'Monthly Standard',
    nameBn: 'মাসিক স্ট্যান্ডার্ড',
    durationDays: 30,
    priceBdt: 1500,
    maxBrowsers: 1,
    maxTabs: 1,
    badgeEn: '',
    badgeBn: '',
    featuresEn: '1 PC · 1 Browser · 1 Tab · Full Live IVAC Tools & Emergency Siren',
    featuresBn: '১ পিসি · ১ ব্রাউজার · ১ ট্যাব · সব লাইভ টুলস ও ইমারজেন্সি সাইরেন',
    enabled: true,
  },
  {
    id: 'quarterly',
    nameEn: '3-Month Pro',
    nameBn: '৩ মাসের প্রো',
    durationDays: 90,
    priceBdt: 4000,
    maxBrowsers: 1,
    maxTabs: 1,
    badgeEn: 'Popular',
    badgeBn: 'জনপ্রিয়',
    featuresEn: '1 PC · 1 Browser · 1 Tab · Best Value 90-Day Access',
    featuresBn: '১ পিসি · ১ ব্রাউজার · ১ ট্যাব · সাশ্রয়ী ৯০ দিনের অ্যাক্সেস',
    enabled: true,
  },
  {
    id: 'yearly',
    nameEn: 'Yearly VIP',
    nameBn: 'বার্ষিক ভিআইপি',
    durationDays: 365,
    priceBdt: 12000,
    maxBrowsers: 1,
    maxTabs: 1,
    badgeEn: 'VIP',
    badgeBn: 'ভিআইপি',
    featuresEn: '1 PC · 1 Browser · 1 Tab · Priority Support (Multi-Browser via Admin)',
    featuresBn: '১ পিসি · ১ ব্রাউজার · ১ ট্যাব · প্রায়োরিটি সাপোর্ট (মাল্টি-ট্যাব অ্যাডমিন পারমিশনে)',
    enabled: true,
  },
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'bkash',
    kind: 'mfs',
    nameEn: 'bKash',
    nameBn: 'বিকাশ',
    accountNumber: '01740610375',
    accountType: 'Personal (Send Money)',
    note: '',
    enabled: true,
  },
  {
    id: 'nagad',
    kind: 'mfs',
    nameEn: 'Nagad',
    nameBn: 'নগদ',
    accountNumber: '01740610375',
    accountType: 'Personal (Send Money)',
    note: '',
    enabled: true,
  },
  {
    id: 'rocket',
    kind: 'mfs',
    nameEn: 'Rocket',
    nameBn: 'রকেট',
    accountNumber: '',
    accountType: 'Personal',
    note: '',
    enabled: false,
  },
  {
    id: 'bank',
    kind: 'bank',
    nameEn: 'Bank Transfer',
    nameBn: 'ব্যাংক ট্রান্সফার',
    bankName: '',
    branchName: '',
    accountName: '',
    accountNumber: '',
    routingNumber: '',
    accountType: 'Savings',
    note: '',
    enabled: false,
  },
];

export const DEFAULT_SUBSCRIPTION_CONFIG: SubscriptionAppConfig = {
  subscriptionRequired: true,
  monthlyPriceBdt: 1500,
  quarterlyPriceBdt: 4000,
  yearlyPriceBdt: 12000,
  packages: DEFAULT_SUBSCRIPTION_PACKAGES,
  paymentMethods: DEFAULT_PAYMENT_METHODS,
  bkashNumber: '01740610375',
  nagadNumber: '01740610375',
  whatsappNumber: '01740610375',
  supportNoticeEn:
    'Default access works on 1 PC, 1 Browser, and 1 Tab. Send your package fee via any enabled payment method below and submit the TrxID, or message মোঃ মনিরুজ্জামান রাসেল on WhatsApp (01740610375) for Multi-Browser / Multi-Tab permission.',
  supportNoticeBn:
    'সাধারণ সাবস্ক্রিপশনে ১ পিসিতে ১ ব্রাউজারে ১ ট্যাবে কাজ করবে। নিচের যেকোনো চালু পেমেন্ট মাধ্যমে ফি পাঠিয়ে TrxID সাবমিট করুন; একাধিক ব্রাউজার বা ট্যাবের পারমিশনের জন্য হোয়াটসঅ্যাপে (০১৭৪০৬১০৩৭৫) যোগাযোগ করুন।',
  androidApkUrl: '',
  androidApkVersion: BUILD_APP_VERSION,
  trialEnabled: false,
  trialDurationValue: 24,
  trialDurationUnit: 'hours',
  defaultAdminTrialValue: 24,
  defaultAdminTrialUnit: 'hours',
  appVersion: BUILD_APP_VERSION,
  releaseNoteEn: DEFAULT_RELEASE_NOTE_EN,
  releaseNoteBn: DEFAULT_RELEASE_NOTE_BN,
  versionUpdatedAtMs: 0,
  broadcastActive: false,
  broadcastLevel: 'info',
  broadcastTitleEn: '',
  broadcastTitleBn: '',
  broadcastMessageEn: '',
  broadcastMessageBn: '',
  broadcastUpdatedAtMs: 0,
};

export const PLAN_DURATION_DAYS: Record<string, number> = {
  trial: 3,
  monthly: 30,
  quarterly: 90,
  yearly: 365,
  lifetime: 3650,
};

const EXT_PASS_STORAGE_KEY = 'smp_ext_subscription_pass_v1';
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function sanitizeTrialUnit(raw: unknown): TrialDurationUnit {
  if (raw === 'minutes' || raw === 'hours' || raw === 'days') return raw;
  return 'hours';
}

export function durationToMs(value: number, unit: TrialDurationUnit): number {
  const safeVal = clampNumber(value, 1, 3650, 1);
  if (unit === 'minutes') return safeVal * MINUTE_MS;
  if (unit === 'days') return safeVal * DAY_MS;
  return safeVal * HOUR_MS;
}

export function formatDurationLabel(
  value: number,
  unit: TrialDurationUnit,
  lang: 'en' | 'bn'
): string {
  const safeVal = clampNumber(value, 1, 3650, 1);
  if (unit === 'minutes') {
    return lang === 'bn' ? `${safeVal} মিনিট` : `${safeVal} min`;
  }
  if (unit === 'hours') {
    return lang === 'bn' ? `${safeVal} ঘণ্টা` : `${safeVal} ${safeVal === 1 ? 'hour' : 'hours'}`;
  }
  return lang === 'bn' ? `${safeVal} দিন` : `${safeVal} ${safeVal === 1 ? 'day' : 'days'}`;
}

export function formatRemainingTime(
  expiresAtMs: number,
  lang: 'en' | 'bn',
  nowMs = Date.now()
): string {
  const diff = expiresAtMs - nowMs;
  if (!expiresAtMs || diff <= 0) {
    return lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired';
  }
  const totalMinutes = Math.ceil(diff / MINUTE_MS);
  if (totalMinutes < 60) {
    return lang === 'bn' ? `${totalMinutes} মিনিট বাকি` : `${totalMinutes}m left`;
  }
  const totalHours = Math.floor(diff / HOUR_MS);
  const remMinutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  if (totalHours < 24) {
    return lang === 'bn'
      ? `${totalHours} ঘণ্টা ${remMinutes} মিনিট বাকি`
      : `${totalHours}h ${remMinutes}m left`;
  }
  const days = Math.floor(diff / DAY_MS);
  const remHours = Math.floor((diff % DAY_MS) / HOUR_MS);
  if (remHours > 0 && days < 7) {
    return lang === 'bn'
      ? `${days} দিন ${remHours} ঘণ্টা বাকি`
      : `${days}d ${remHours}h left`;
  }
  return lang === 'bn'
    ? `${Math.ceil(diff / DAY_MS)} দিন বাকি`
    : `${Math.ceil(diff / DAY_MS)}d left`;
}

function trimMax(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizePlanId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 64);
  return cleaned || `pkg_${Date.now().toString(36)}`;
}

/**
 * Validates and normalizes an Admin-provided Android APK download URL.
 * Only allows https:// URLs (rejecting javascript:/data:/http:), and converts
 * Google Drive file share links into direct-download links automatically.
 */
export function normalizeDirectApkUrl(raw: unknown): string {
  const trimmed = trimMax(raw, 600);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    // Convert Google Drive /file/d/<ID>/view -> direct download link
    const driveMatch = parsed.href.match(
      /^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/i
    );
    if (driveMatch) {
      return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
    }
    return parsed.href.slice(0, 600);
  } catch {
    return '';
  }
}

export function sanitizePackages(rawList: unknown): SubscriptionPackage[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_SUBSCRIPTION_PACKAGES.map((p) => ({...p}));
  }
  const seen = new Set<string>();
  const result: SubscriptionPackage[] = [];
  for (const item of rawList.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SubscriptionPackage>;
    let id = sanitizePlanId(String(obj.id || obj.nameEn || `pkg_${result.length + 1}`));
    while (seen.has(id)) {
      id = `${id.slice(0, 56)}_${result.length + 1}`;
    }
    seen.add(id);
    result.push({
      id,
      nameEn: trimMax(obj.nameEn || id, 80) || 'Custom Package',
      nameBn: trimMax(obj.nameBn || obj.nameEn || id, 80) || 'কাস্টম প্যাকেজ',
      durationDays: clampNumber(obj.durationDays, 1, 3650, 30),
      priceBdt: clampNumber(obj.priceBdt, 0, 1_000_000, 1500),
      maxBrowsers: clampNumber(obj.maxBrowsers, 1, 20, 1),
      maxTabs: clampNumber(obj.maxTabs, 1, 20, 1),
      badgeEn: trimMax(obj.badgeEn || '', 30),
      badgeBn: trimMax(obj.badgeBn || '', 30),
      featuresEn: trimMax(obj.featuresEn || '', 240),
      featuresBn: trimMax(obj.featuresBn || '', 240),
      enabled: obj.enabled !== false,
    });
  }
  return result.length > 0 ? result : DEFAULT_SUBSCRIPTION_PACKAGES.map((p) => ({...p}));
}

export function sanitizePaymentMethodId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 48);
  return cleaned || `pm_${Date.now().toString(36)}`;
}

export function sanitizePaymentMethods(
  rawList: unknown,
  legacy?: {bkashNumber?: string; nagadNumber?: string}
): PaymentMethodConfig[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    const bkash = trimMax(legacy?.bkashNumber ?? '01740610375', 80);
    const nagad = trimMax(legacy?.nagadNumber ?? '01740610375', 80);
    return DEFAULT_PAYMENT_METHODS.map((pm) => {
      if (pm.id === 'bkash') {
        return {...pm, accountNumber: bkash, enabled: Boolean(bkash)};
      }
      if (pm.id === 'nagad') {
        return {...pm, accountNumber: nagad, enabled: Boolean(nagad)};
      }
      return {...pm};
    });
  }
  const seen = new Set<string>();
  const result: PaymentMethodConfig[] = [];
  for (const item of rawList.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<PaymentMethodConfig>;
    const isBank = isBankPaymentMethod(obj);
    let id = sanitizePaymentMethodId(
      String(obj.id || (isBank ? `bank_${result.length + 1}` : obj.nameEn || `pm_${result.length + 1}`))
    );
    while (seen.has(id)) {
      id = `${id.slice(0, 40)}_${result.length + 1}`;
    }
    seen.add(id);
    const bankName = trimMax(obj.bankName || '', 80);
    const branchName = trimMax(obj.branchName || '', 80);
    const accountName = trimMax(obj.accountName || '', 80);
    const routingNumber = trimMax(obj.routingNumber || '', 40);
    const nameEn =
      trimMax(obj.nameEn || (isBank ? bankName || 'Bank Transfer' : id), 60) ||
      (isBank ? 'Bank Transfer' : 'Payment Method');
    const nameBn =
      trimMax(obj.nameBn || (isBank ? bankName || 'ব্যাংক ট্রান্সফার' : nameEn), 60) || nameEn;
    result.push({
      id,
      kind: isBank ? 'bank' : 'mfs',
      nameEn,
      nameBn,
      accountNumber: trimMax(obj.accountNumber || '', 80),
      accountType: trimMax(obj.accountType || (isBank ? 'Savings' : ''), 60),
      ...(isBank
        ? {
            bankName,
            branchName,
            accountName,
            routingNumber,
          }
        : {}),
      note: trimMax(obj.note || '', 180),
      enabled: obj.enabled !== false,
    });
  }
  return result.length > 0 ? result : DEFAULT_PAYMENT_METHODS.map((pm) => ({...pm}));
}

export function getPaymentMethodLabel(
  methodId: string,
  methods: PaymentMethodConfig[] | undefined,
  lang: 'en' | 'bn'
): string {
  const key = (methodId || '').trim().toLowerCase();
  const match = (methods || []).find(
    (m) => m.id.toLowerCase() === key || m.nameEn.toLowerCase() === key
  );
  if (match) {
    if (isBankPaymentMethod(match)) {
      const bankTitle = match.bankName?.trim();
      const base = lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer';
      return bankTitle ? `${base} · ${bankTitle}` : base;
    }
    return lang === 'bn' ? match.nameBn || match.nameEn : match.nameEn;
  }
  if (key === 'bkash') return lang === 'bn' ? 'বিকাশ' : 'bKash';
  if (key === 'nagad') return lang === 'bn' ? 'নগদ' : 'Nagad';
  if (key === 'rocket') return lang === 'bn' ? 'রকেট' : 'Rocket';
  if (key === 'bank' || key.startsWith('bank_')) return lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer';
  if (key === 'other') return lang === 'bn' ? 'অন্যান্য' : 'Other';
  return methodId ? methodId.toUpperCase() : 'OTHER';
}

export function getEffectiveQuotas(
  sub: UserSubscriptionRecord | null,
  isAdmin: boolean,
  extPass: VerifiedExtPassInfo | null
): EffectiveAccessQuotas {
  if (isAdmin || extPass?.role === 'admin') {
    return {
      allowMultiBrowser: true,
      maxBrowsers: 20,
      allowMultiTab: true,
      maxTabs: 20,
    };
  }
  const src = sub || extPass;
  const rawBrowsers = clampNumber(src?.maxBrowsers, 1, 20, 1);
  const rawTabs = clampNumber(src?.maxTabs, 1, 20, 1);
  const allowMultiBrowser = Boolean(src?.allowMultiBrowser) && rawBrowsers > 1;
  const allowMultiTab = Boolean(src?.allowMultiTab) && rawTabs > 1;
  return {
    allowMultiBrowser,
    maxBrowsers: allowMultiBrowser ? rawBrowsers : 1,
    allowMultiTab,
    maxTabs: allowMultiTab ? rawTabs : 1,
  };
}

export function normalizeLicenseKeyInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 64);
}

export function isValidLicenseKeyFormat(keyCode: string): boolean {
  return /^[A-Z0-9-]{8,64}$/.test(keyCode);
}

export function generateRandomLicenseKey(prefix = 'SMP'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${prefix}-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function isSubscriptionCurrentlyActive(
  sub: UserSubscriptionRecord | null,
  nowMs = Date.now()
): boolean {
  if (!sub) return false;
  return sub.status === 'active' && sub.expiresAtMs > nowMs;
}

export function getRemainingDays(expiresAtMs: number, nowMs = Date.now()): number {
  if (!expiresAtMs || expiresAtMs <= nowMs) return 0;
  return Math.ceil((expiresAtMs - nowMs) / DAY_MS);
}

export function formatShortDate(ms: number, lang: 'en' | 'bn'): string {
  try {
    return new Date(ms).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export function formatFirebaseAuthError(err: unknown, lang: 'en' | 'bn'): string {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${rawCode} ${msg}`.toLowerCase();

  if (combined.includes('operation-not-allowed')) {
    return lang === 'en'
      ? 'Email/Password sign-in is not enabled yet in Firebase Console. Admin: go to Firebase Console → Authentication → Sign-in method → Enable Email/Password.'
      : 'Firebase Console-এ এখনো Email/Password লগইন চালু করা হয়নি। অ্যাডমিন: Firebase Console → Authentication → Sign-in method → Email/Password চালু (Enable) করে Save দিন।';
  }
  if (combined.includes('email-already-in-use')) {
    return lang === 'en'
      ? 'This email already has an account. Switch to the Login tab to sign in.'
      : 'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট তৈরি করা আছে। লগইন ট্যাবে গিয়ে সাইন ইন করুন।';
  }
  if (
    combined.includes('invalid-credential') ||
    combined.includes('wrong-password') ||
    combined.includes('user-not-found') ||
    combined.includes('invalid-login-credentials')
  ) {
    return lang === 'en'
      ? 'Invalid email or password. Please double-check and try again.'
      : 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। আবার যাচাই করে চেষ্টা করুন।';
  }
  if (combined.includes('weak-password')) {
    return lang === 'en'
      ? 'Password is too weak. Please use at least 8 characters.'
      : 'পাসওয়ার্ডটি দুর্বল। কমপক্ষে ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।';
  }
  if (combined.includes('invalid-email')) {
    return lang === 'en'
      ? 'Please enter a valid email address.'
      : 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।';
  }
  if (combined.includes('too-many-requests')) {
    return lang === 'en'
      ? 'Too many attempts. Please wait a few minutes before trying again.'
      : 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে কয়েক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।';
  }
  if (combined.includes('network-request-failed')) {
    return lang === 'en'
      ? 'Network error. Please check your internet connection and try again.'
      : 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।';
  }
  if (combined.includes('user-disabled')) {
    return lang === 'en'
      ? 'This account has been disabled. Please contact Admin.'
      : 'এই অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  return lang === 'en'
    ? 'Authentication could not be completed. Please try again.'
    : 'লগইন বা রেজিস্ট্রেশন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
}

export async function signUpWithEmailPassword(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{user: User; verificationSent: boolean}> {
  const cleanName = trimMax(params.displayName, 80);
  const cleanEmail = trimMax(params.email, 160).toLowerCase();
  const cleanPassword = params.password;

  if (!cleanName || cleanName.length < 2) {
    throw new Error('INVALID_NAME');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  if (cleanPassword.length < 8) {
    throw new Error('auth/weak-password');
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
  try {
    await updateProfile(cred.user, {displayName: cleanName});
  } catch {
    // non-fatal displayName update error
  }

  let verificationSent = false;
  try {
    await sendEmailVerification(cred.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }

  return {user: cred.user, verificationSent};
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const cleanEmail = trimMax(email, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  if (!password) {
    throw new Error('auth/invalid-credential');
  }
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  try {
    await reload(cred.user);
    if (cred.user.emailVerified) {
      await cred.user.getIdToken(true);
    }
  } catch {
    // keep signed-in user even if reload fails
  }
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('NOT_SIGNED_IN');
  }
  await sendEmailVerification(current);
}

export async function refreshCurrentAuthUser(): Promise<{
  user: User | null;
  emailVerified: boolean;
}> {
  const current = auth.currentUser;
  if (!current) {
    return {user: null, emailVerified: false};
  }
  await reload(current);
  if (current.emailVerified) {
    await current.getIdToken(true);
  }
  return {user: current, emailVerified: Boolean(current.emailVerified)};
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = trimMax(email, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

function parseSubscriptionConfigData(data: Partial<SubscriptionAppConfig>): SubscriptionAppConfig {
  const legacyFallbackPackages = DEFAULT_SUBSCRIPTION_PACKAGES.map((pkg) => {
    if (pkg.id === 'monthly' && typeof data.monthlyPriceBdt === 'number') {
      return {...pkg, priceBdt: data.monthlyPriceBdt};
    }
    if (pkg.id === 'quarterly' && typeof data.quarterlyPriceBdt === 'number') {
      return {...pkg, priceBdt: data.quarterlyPriceBdt};
    }
    if (pkg.id === 'yearly' && typeof data.yearlyPriceBdt === 'number') {
      return {...pkg, priceBdt: data.yearlyPriceBdt};
    }
    return {...pkg};
  });
  const packages =
    Array.isArray(data.packages) && data.packages.length > 0
      ? sanitizePackages(data.packages)
      : legacyFallbackPackages;
  const paymentMethods = sanitizePaymentMethods(data.paymentMethods, {
    bkashNumber: data.bkashNumber,
    nagadNumber: data.nagadNumber,
  });
  return {
    ...DEFAULT_SUBSCRIPTION_CONFIG,
    ...data,
    packages,
    paymentMethods,
    // Always enforce Admin approval / active subscription for non-admin accounts
    subscriptionRequired: true,
    trialEnabled: Boolean(data.trialEnabled),
    trialDurationValue: clampNumber(data.trialDurationValue, 1, 3650, 24),
    trialDurationUnit: sanitizeTrialUnit(data.trialDurationUnit),
    defaultAdminTrialValue: clampNumber(data.defaultAdminTrialValue, 1, 3650, 24),
    defaultAdminTrialUnit: sanitizeTrialUnit(data.defaultAdminTrialUnit),
    appVersion: resolveHighestVersion(BUILD_APP_VERSION, data.appVersion),
    releaseNoteEn:
      typeof data.releaseNoteEn === 'string' && data.releaseNoteEn.trim()
        ? trimMax(data.releaseNoteEn, 300)
        : DEFAULT_RELEASE_NOTE_EN,
    releaseNoteBn:
      typeof data.releaseNoteBn === 'string' && data.releaseNoteBn.trim()
        ? trimMax(data.releaseNoteBn, 300)
        : DEFAULT_RELEASE_NOTE_BN,
    versionUpdatedAtMs:
      typeof data.versionUpdatedAtMs === 'number' && Number.isFinite(data.versionUpdatedAtMs)
        ? Math.max(0, Math.round(data.versionUpdatedAtMs))
        : 0,
    broadcastActive: Boolean(data.broadcastActive),
    broadcastLevel:
      data.broadcastLevel === 'warning' || data.broadcastLevel === 'urgent'
        ? data.broadcastLevel
        : 'info',
    broadcastTitleEn: trimMax(data.broadcastTitleEn || '', 120),
    broadcastTitleBn: trimMax(data.broadcastTitleBn || '', 120),
    broadcastMessageEn: trimMax(data.broadcastMessageEn || '', 400),
    broadcastMessageBn: trimMax(data.broadcastMessageBn || '', 400),
    broadcastUpdatedAtMs:
      typeof data.broadcastUpdatedAtMs === 'number' && Number.isFinite(data.broadcastUpdatedAtMs)
        ? Math.max(0, Math.round(data.broadcastUpdatedAtMs))
        : 0,
  };
}

export async function fetchSubscriptionConfig(): Promise<SubscriptionAppConfig> {
  if (!auth.currentUser) return DEFAULT_SUBSCRIPTION_CONFIG;
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'subscriptionSettings'));
    if (!snap.exists()) return DEFAULT_SUBSCRIPTION_CONFIG;
    return parseSubscriptionConfigData(snap.data() as Partial<SubscriptionAppConfig>);
  } catch (err) {
    console.warn('Could not fetch subscriptionSettings, using defaults:', err);
    return DEFAULT_SUBSCRIPTION_CONFIG;
  }
}

export function subscribeSubscriptionConfig(
  onData: (cfg: SubscriptionAppConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appConfig', 'subscriptionSettings'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SUBSCRIPTION_CONFIG);
        return;
      }
      onData(parseSubscriptionConfigData(snap.data() as Partial<SubscriptionAppConfig>));
    },
    () => {
      onData(DEFAULT_SUBSCRIPTION_CONFIG);
    }
  );
}

export async function saveSubscriptionConfig(
  cfg: SubscriptionAppConfig,
  adminUid: string
): Promise<SubscriptionAppConfig> {
  const path = 'appConfig/subscriptionSettings';
  const cleanPackages = sanitizePackages(cfg.packages);
  const cleanPaymentMethods = sanitizePaymentMethods(cfg.paymentMethods, {
    bkashNumber: cfg.bkashNumber,
    nagadNumber: cfg.nagadNumber,
  });
  const bkashMethod = cleanPaymentMethods.find((m) => m.id === 'bkash' && m.enabled);
  const nagadMethod = cleanPaymentMethods.find((m) => m.id === 'nagad' && m.enabled);
  const monthlyPkg = cleanPackages.find((p) => p.id === 'monthly') || cleanPackages[0];
  const quarterlyPkg = cleanPackages.find((p) => p.id === 'quarterly') || cleanPackages[1] || monthlyPkg;
  const yearlyPkg = cleanPackages.find((p) => p.id === 'yearly') || cleanPackages[2] || quarterlyPkg;

  const payload = {
    subscriptionRequired: true,
    monthlyPriceBdt: clampNumber(monthlyPkg?.priceBdt ?? cfg.monthlyPriceBdt, 0, 1_000_000, 1500),
    quarterlyPriceBdt: clampNumber(
      quarterlyPkg?.priceBdt ?? cfg.quarterlyPriceBdt,
      0,
      1_000_000,
      4000
    ),
    yearlyPriceBdt: clampNumber(yearlyPkg?.priceBdt ?? cfg.yearlyPriceBdt, 0, 1_000_000, 12000),
    packages: cleanPackages,
    paymentMethods: cleanPaymentMethods,
    bkashNumber: trimMax(bkashMethod ? bkashMethod.accountNumber : '', 40),
    nagadNumber: trimMax(nagadMethod ? nagadMethod.accountNumber : '', 40),
    whatsappNumber: trimMax(cfg.whatsappNumber, 40),
    supportNoticeEn: trimMax(cfg.supportNoticeEn, 400),
    supportNoticeBn: trimMax(cfg.supportNoticeBn, 400),
    androidApkUrl: normalizeDirectApkUrl(cfg.androidApkUrl),
    androidApkVersion: trimMax(cfg.androidApkVersion || BUILD_APP_VERSION, 40),
    trialEnabled: Boolean(cfg.trialEnabled),
    trialDurationValue: clampNumber(cfg.trialDurationValue, 1, 3650, 24),
    trialDurationUnit: sanitizeTrialUnit(cfg.trialDurationUnit),
    defaultAdminTrialValue: clampNumber(cfg.defaultAdminTrialValue, 1, 3650, 24),
    defaultAdminTrialUnit: sanitizeTrialUnit(cfg.defaultAdminTrialUnit),
    appVersion: sanitizeSemver(
      resolveHighestVersion(BUILD_APP_VERSION, cfg.appVersion),
      BUILD_APP_VERSION
    ),
    releaseNoteEn: trimMax(cfg.releaseNoteEn || '', 300),
    releaseNoteBn: trimMax(cfg.releaseNoteBn || '', 300),
    versionUpdatedAtMs:
      typeof cfg.versionUpdatedAtMs === 'number' && Number.isFinite(cfg.versionUpdatedAtMs)
        ? Math.max(0, Math.round(cfg.versionUpdatedAtMs))
        : Date.now(),
    broadcastActive: Boolean(cfg.broadcastActive),
    broadcastLevel:
      cfg.broadcastLevel === 'warning' || cfg.broadcastLevel === 'urgent'
        ? cfg.broadcastLevel
        : ('info' as const),
    broadcastTitleEn: trimMax(cfg.broadcastTitleEn || '', 120),
    broadcastTitleBn: trimMax(cfg.broadcastTitleBn || '', 120),
    broadcastMessageEn: trimMax(cfg.broadcastMessageEn || '', 400),
    broadcastMessageBn: trimMax(cfg.broadcastMessageBn || '', 400),
    broadcastUpdatedAtMs:
      typeof cfg.broadcastUpdatedAtMs === 'number' && Number.isFinite(cfg.broadcastUpdatedAtMs)
        ? Math.max(0, Math.round(cfg.broadcastUpdatedAtMs))
        : 0,
    updatedAt: serverTimestamp(),
    updatedBy: trimMax(adminUid, 128),
  };

  try {
    await setDoc(doc(db, 'appConfig', 'subscriptionSettings'), payload);
    return {
      ...cfg,
      subscriptionRequired: true,
      monthlyPriceBdt: payload.monthlyPriceBdt,
      quarterlyPriceBdt: payload.quarterlyPriceBdt,
      yearlyPriceBdt: payload.yearlyPriceBdt,
      packages: cleanPackages,
      paymentMethods: cleanPaymentMethods,
      bkashNumber: payload.bkashNumber,
      nagadNumber: payload.nagadNumber,
      whatsappNumber: payload.whatsappNumber,
      supportNoticeEn: payload.supportNoticeEn,
      supportNoticeBn: payload.supportNoticeBn,
      androidApkUrl: payload.androidApkUrl,
      androidApkVersion: payload.androidApkVersion,
      trialEnabled: payload.trialEnabled,
      trialDurationValue: payload.trialDurationValue,
      trialDurationUnit: payload.trialDurationUnit,
      defaultAdminTrialValue: payload.defaultAdminTrialValue,
      defaultAdminTrialUnit: payload.defaultAdminTrialUnit,
      appVersion: payload.appVersion,
      releaseNoteEn: payload.releaseNoteEn,
      releaseNoteBn: payload.releaseNoteBn,
      versionUpdatedAtMs: payload.versionUpdatedAtMs,
      broadcastActive: payload.broadcastActive,
      broadcastLevel: payload.broadcastLevel,
      broadcastTitleEn: payload.broadcastTitleEn,
      broadcastTitleBn: payload.broadcastTitleBn,
      broadcastMessageEn: payload.broadcastMessageEn,
      broadcastMessageBn: payload.broadcastMessageBn,
      broadcastUpdatedAtMs: payload.broadcastUpdatedAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminPublishBroadcastNotice(
  currentConfig: SubscriptionAppConfig,
  adminUid: string,
  notice: {
    active: boolean;
    level: 'info' | 'warning' | 'urgent';
    titleEn: string;
    titleBn: string;
    messageEn: string;
    messageBn: string;
  }
): Promise<SubscriptionAppConfig> {
  return saveSubscriptionConfig(
    {
      ...currentConfig,
      broadcastActive: Boolean(notice.active),
      broadcastLevel: notice.level,
      broadcastTitleEn: trimMax(notice.titleEn, 120),
      broadcastTitleBn: trimMax(notice.titleBn, 120),
      broadcastMessageEn: trimMax(notice.messageEn, 400),
      broadcastMessageBn: trimMax(notice.messageBn, 400),
      broadcastUpdatedAtMs: Date.now(),
    },
    adminUid
  );
}

export async function adminPublishVersionUpdate(
  currentConfig: SubscriptionAppConfig,
  adminUid: string,
  options?: {
    releaseNoteEn?: string;
    releaseNoteBn?: string;
    syncApkVersion?: boolean;
  }
): Promise<{config: SubscriptionAppConfig; previousVersion: string; nextVersion: string}> {
  const previousVersion = resolveHighestVersion(BUILD_APP_VERSION, currentConfig.appVersion);
  const nextVersion = incrementPatchVersion(previousVersion);
  const noteEn = trimMax(
    options?.releaseNoteEn?.trim() ||
      `Version ${nextVersion} is now live with performance and reliability improvements.`,
    300
  );
  const noteBn = trimMax(
    options?.releaseNoteBn?.trim() ||
      `নতুন ভার্সন ${nextVersion} প্রকাশ হয়েছে — সিস্টেমের গতি ও স্থায়িত্ব আরও উন্নত করা হয়েছে।`,
    300
  );
  const updated = await saveSubscriptionConfig(
    {
      ...currentConfig,
      appVersion: nextVersion,
      androidApkVersion:
        options?.syncApkVersion !== false ? nextVersion : currentConfig.androidApkVersion,
      releaseNoteEn: noteEn,
      releaseNoteBn: noteBn,
      versionUpdatedAtMs: Date.now(),
    },
    adminUid
  );
  return {
    config: updated,
    previousVersion,
    nextVersion,
  };
}

export function subscribeUserSubscription(
  uid: string,
  onData: (sub: UserSubscriptionRecord | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `subscriptions/${uid}`;
  return onSnapshot(
    doc(db, 'subscriptions', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as UserSubscriptionRecord);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function bindFirstDeviceToSubscription(
  uid: string,
  deviceId: string,
  deviceLabel: string
): Promise<void> {
  const path = `subscriptions/${uid}`;
  try {
    await updateDoc(doc(db, 'subscriptions', uid), {
      boundDeviceId: trimMax(deviceId, 128),
      boundDeviceLabel: trimMax(deviceLabel, 120),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Already bound or non-owner — server session guard handles authoritative check
  }
}

export async function reportSubscriberClientVersion(
  uid: string,
  info: {
    version: string;
    buildId: string;
    mode: 'extension' | 'web';
    deviceId?: string;
    deviceLabel?: string;
    existingDevices?: SubscriberDeviceEntry[];
  }
): Promise<void> {
  if (!uid) return;
  try {
    const nowMs = Date.now();
    const clientMode: 'extension' | 'web' = info.mode === 'extension' ? 'extension' : 'web';
    const payload: Record<string, unknown> = {
      lastExtVersion: trimMax(info.version || BUILD_APP_VERSION, 32),
      lastExtBuildId: trimMax(info.buildId || '', 64),
      lastClientMode: clientMode,
      lastVersionSeenAtMs: nowMs,
      updatedAt: serverTimestamp(),
    };

    const cleanDeviceId = trimMax(info.deviceId || '', 128);
    if (cleanDeviceId) {
      const cleanLabel = trimMax(info.deviceLabel || 'Browser', 120) || 'Browser';
      const prior = Array.isArray(info.existingDevices) ? info.existingDevices : [];
      const sanitizedPrior: SubscriberDeviceEntry[] = prior
        .filter((d) => d && typeof d.deviceId === 'string' && d.deviceId.trim() && d.deviceId !== cleanDeviceId)
        .map((d) => ({
          deviceId: trimMax(d.deviceId, 128),
          deviceLabel: trimMax(d.deviceLabel || 'Browser', 120),
          clientMode: d.clientMode === 'extension' ? 'extension' : 'web',
          seenAtMs: typeof d.seenAtMs === 'number' && Number.isFinite(d.seenAtMs) ? Math.max(0, Math.round(d.seenAtMs)) : 0,
        }));
      const merged: SubscriberDeviceEntry[] = [
        {
          deviceId: cleanDeviceId,
          deviceLabel: cleanLabel,
          clientMode,
          seenAtMs: nowMs,
        },
        ...sanitizedPrior,
      ]
        .sort((a, b) => b.seenAtMs - a.seenAtMs)
        .slice(0, 8);
      payload.recentDevices = merged;
    }

    await updateDoc(doc(db, 'subscriptions', uid), payload);
  } catch {
    // Best-effort telemetry; ignore if doc does not exist yet or user is suspended
  }
}

export async function submitSubscriptionRequest(
  user: User,
  input: {
    phone: string;
    pkg: SubscriptionPackage;
    paymentMethod: RequestPaymentMethod;
    transactionId: string;
    note: string;
  }
): Promise<SubscriptionRequestRecord> {
  const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `subscriptionRequests/${requestId}`;
  const phone = trimMax(input.phone, 30);
  const transactionId = trimMax(input.transactionId, 80);
  if (phone.length < 6) {
    throw new Error('Please enter a valid phone number (at least 6 characters).');
  }
  if (transactionId.length < 3) {
    throw new Error('Please enter a valid Transaction ID (at least 3 characters).');
  }

  const payload = {
    id: requestId,
    uid: trimMax(user.uid, 128),
    email: trimMax(user.email || '', 200),
    displayName: trimMax(user.displayName || user.email?.split('@')[0] || 'User', 120),
    phone,
    planId: sanitizePlanId(input.pkg.id),
    planName: trimMax(input.pkg.nameEn, 120),
    requestType: 'payment' as const,
    durationDays: clampNumber(input.pkg.durationDays, 1, 3650, 30),
    maxBrowsers: clampNumber(input.pkg.maxBrowsers, 1, 20, 1),
    maxTabs: clampNumber(input.pkg.maxTabs, 1, 20, 1),
    amountBdt: clampNumber(input.pkg.priceBdt, 0, 1_000_000, 0),
    paymentMethod: sanitizePaymentMethodId(input.paymentMethod || 'other'),
    transactionId,
    note: trimMax(input.note, 300),
    status: 'pending' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'subscriptionRequests', requestId), payload);
    return {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Automatically creates a pending Admin approval request whenever a new/unapproved
 * Google user signs in, so Admin immediately sees the login request in real time.
 * Uses list query first (safe when no document exists yet) and generates a fresh ID
 * if a previous login request was already approved/rejected.
 */
export async function ensureLoginApprovalRequest(user: User): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  const safeUid = user.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (!safeUid) return false;
  const deterministicId = `login_${safeUid}`;
  let requestId = deterministicId;
  const path = 'subscriptionRequests';

  try {
    const myReqs = await fetchMySubscriptionRequests(user.uid);
    if (myReqs.some((r) => r.status === 'pending')) {
      return true;
    }
    if (myReqs.some((r) => r.id === deterministicId)) {
      requestId = `login_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    const reqRef = doc(db, path, requestId);
    await setDoc(reqRef, {
      id: requestId,
      uid: trimMax(user.uid, 128),
      email: trimMax(user.email, 200),
      displayName: trimMax(user.displayName || user.email.split('@')[0] || 'User', 120),
      phone: '',
      planId: 'approval_request',
      planName: 'New Login · Awaiting Admin Approval',
      requestType: 'login_approval',
      durationDays: 0,
      maxBrowsers: 1,
      maxTabs: 1,
      amountBdt: 0,
      paymentMethod: 'other',
      transactionId: 'LOGIN_APPROVAL',
      note: 'Signed in with Google and waiting for Admin approval or Trial access.',
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.error('[SlotMasterPro] Failed to create login approval request:', error);
    throw error;
  }
}

export async function submitTrialAccessRequest(
  user: User,
  input: {phone?: string; note?: string}
): Promise<SubscriptionRequestRecord> {
  const requestId = `trial_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `subscriptionRequests/${requestId}`;
  const payload = {
    id: requestId,
    uid: trimMax(user.uid, 128),
    email: trimMax(user.email || '', 200),
    displayName: trimMax(user.displayName || user.email?.split('@')[0] || 'User', 120),
    phone: trimMax(input.phone || '', 30),
    planId: 'trial',
    planName: 'Experimental Trial Access Request',
    requestType: 'trial_request' as const,
    durationDays: 1,
    maxBrowsers: 1,
    maxTabs: 1,
    amountBdt: 0,
    paymentMethod: 'other' as const,
    transactionId: 'TRIAL_REQUEST',
    note: trimMax(
      input.note || 'Requesting temporary experimental trial access to test all features.',
      300
    ),
    status: 'pending' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'subscriptionRequests', requestId), payload);
    return {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function claimSelfServiceTrial(
  user: User,
  cfg: SubscriptionAppConfig
): Promise<{expiresAtMs: number; durationLabel: string}> {
  if (!cfg.trialEnabled) {
    throw new Error('TRIAL_DISABLED');
  }
  const nowMs = Date.now();
  const ms = durationToMs(cfg.trialDurationValue, cfg.trialDurationUnit);
  const expiresAtMs = nowMs + ms;
  const durationLabel = `${formatDurationLabel(cfg.trialDurationValue, cfg.trialDurationUnit, 'en')} Trial`;
  const subRef = doc(db, 'subscriptions', user.uid);
  const path = `subscriptions/${user.uid}`;

  try {
    const existingSnap = await getDoc(subRef);
    if (existingSnap.exists()) {
      throw new Error('TRIAL_ALREADY_USED');
    }
    await setDoc(subRef, {
      uid: trimMax(user.uid, 128),
      email: trimMax(user.email || '', 200),
      displayName: trimMax(user.displayName || user.email?.split('@')[0] || 'Trial User', 120),
      planId: 'trial',
      planName: `Experimental Trial (${formatDurationLabel(cfg.trialDurationValue, cfg.trialDurationUnit, 'en')})`,
      status: 'active',
      startsAtMs: nowMs,
      expiresAtMs,
      allowMultiBrowser: false,
      maxBrowsers: 1,
      allowMultiTab: false,
      maxTabs: 1,
      boundDeviceId: '',
      boundDeviceLabel: '',
      activatedBy: 'self_trial',
      licenseKey: '',
      note: trimMax(`Self-claimed ${durationLabel}`, 300),
      isTrial: true,
      trialUsed: true,
      durationLabel: trimMax(durationLabel, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {expiresAtMs, durationLabel};
  } catch (error) {
    if (error instanceof Error && (error.message === 'TRIAL_DISABLED' || error.message === 'TRIAL_ALREADY_USED')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMySubscriptionRequests(
  uid: string
): Promise<SubscriptionRequestRecord[]> {
  const path = 'subscriptionRequests';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SubscriptionRequestRecord)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeMySubscriptionRequests(
  uid: string,
  onData: (list: SubscriptionRequestRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'subscriptionRequests';
  const q = query(collection(db, path), where('uid', '==', uid), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SubscriptionRequestRecord)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => {
      console.error('[SlotMasterPro] subscribeMySubscriptionRequests error:', error);
      if (onError) onError(error);
    }
  );
}

export async function redeemLicenseKey(
  user: User,
  rawKey: string,
  existingSub: UserSubscriptionRecord | null
): Promise<{
  planId: SubscriptionPlanId;
  durationDays: number;
  expiresAtMs: number;
  maxBrowsers: number;
  maxTabs: number;
}> {
  const keyCode = normalizeLicenseKeyInput(rawKey);
  if (!isValidLicenseKeyFormat(keyCode)) {
    throw new Error('INVALID_KEY_FORMAT');
  }

  if (existingSub?.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const keyRef = doc(db, 'licenseKeys', keyCode);
  let keySnap;
  try {
    keySnap = await getDoc(keyRef);
  } catch {
    throw new Error('KEY_UNAVAILABLE');
  }

  if (!keySnap.exists()) {
    throw new Error('KEY_NOT_FOUND');
  }

  const keyData = keySnap.data() as LicenseKeyRecord;
  if (keyData.status !== 'active') {
    throw new Error('KEY_ALREADY_USED');
  }
  if (
    keyData.assignedEmail &&
    keyData.assignedEmail.toLowerCase() !== (user.email || '').toLowerCase()
  ) {
    throw new Error('KEY_EMAIL_MISMATCH');
  }

  const nowMs = Date.now();
  const durationMinutes =
    typeof keyData.durationMinutes === 'number' && keyData.durationMinutes > 0
      ? clampNumber(keyData.durationMinutes, 1, 5_256_000, 60)
      : 0;
  const durationDays = durationMinutes
    ? Math.max(0, Math.round(durationMinutes / 1440))
    : clampNumber(keyData.durationDays, 1, 3650, 30);
  const grantMs = durationMinutes ? durationMinutes * MINUTE_MS : durationDays * DAY_MS;
  const isTrialKey = Boolean(keyData.isTrial || keyData.planId === 'trial');
  const durationLabel = durationMinutes
    ? durationMinutes >= 1440
      ? `${Math.round(durationMinutes / 1440)}d${isTrialKey ? ' Trial' : ''}`
      : durationMinutes >= 60
      ? `${Math.round(durationMinutes / 60)}h${isTrialKey ? ' Trial' : ''}`
      : `${durationMinutes}m${isTrialKey ? ' Trial' : ''}`
    : `${durationDays}d${isTrialKey ? ' Trial' : ''}`;
  const maxBrowsers = clampNumber(keyData.maxBrowsers, 1, 20, 1);
  const maxTabs = clampNumber(keyData.maxTabs, 1, 20, 1);
  const allowMultiBrowser = maxBrowsers > 1;
  const allowMultiTab = maxTabs > 1;
  const expiresAtMs = nowMs + grantMs;

  const subRef = doc(db, 'subscriptions', user.uid);
  const batch = writeBatch(db);

  batch.update(keyRef, {
    status: 'redeemed',
    redeemedByUid: trimMax(user.uid, 128),
    redeemedByEmail: trimMax(user.email || '', 200),
    updatedAt: serverTimestamp(),
  });

  if (existingSub) {
    batch.update(subRef, {
      email: trimMax(user.email || existingSub.email, 200),
      displayName: trimMax(user.displayName || existingSub.displayName || '', 120),
      planId: sanitizePlanId(keyData.planId),
      planName: trimMax(keyData.planName || keyData.planId, 120),
      status: 'active',
      startsAtMs: nowMs,
      expiresAtMs,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      activatedBy: 'license_key',
      licenseKey: keyCode,
      note: trimMax(keyData.label ? `Key: ${keyData.label}` : 'Activated via license key', 300),
      isTrial: isTrialKey,
      trialUsed: Boolean(existingSub.trialUsed || isTrialKey),
      durationLabel: trimMax(durationLabel, 60),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(subRef, {
      uid: trimMax(user.uid, 128),
      email: trimMax(user.email || '', 200),
      displayName: trimMax(user.displayName || user.email?.split('@')[0] || 'Subscriber', 120),
      planId: sanitizePlanId(keyData.planId),
      planName: trimMax(keyData.planName || keyData.planId, 120),
      status: 'active',
      startsAtMs: nowMs,
      expiresAtMs,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      boundDeviceId: '',
      boundDeviceLabel: '',
      activatedBy: 'license_key',
      licenseKey: keyCode,
      note: trimMax(keyData.label ? `Key: ${keyData.label}` : 'Activated via license key', 300),
      isTrial: isTrialKey,
      trialUsed: isTrialKey,
      durationLabel: trimMax(durationLabel, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {planId: keyData.planId, durationDays, expiresAtMs, maxBrowsers, maxTabs};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${user.uid}`);
  }
}

// ---- Admin Management Operations & Real-Time Listeners ----

export function subscribeAllSubscriptions(
  onData: (list: UserSubscriptionRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'subscriptions';
  return onSnapshot(
    query(collection(db, path), limit(200)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as UserSubscriptionRecord)
        .sort((a, b) => b.expiresAtMs - a.expiresAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeAllSubscriptionRequests(
  onData: (list: SubscriptionRequestRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'subscriptionRequests';
  return onSnapshot(
    query(collection(db, path), limit(200)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SubscriptionRequestRecord)
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeAllLicenseKeys(
  onData: (list: LicenseKeyRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'licenseKeys';
  return onSnapshot(
    query(collection(db, path), limit(200)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as LicenseKeyRecord)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function fetchAllSubscriptions(): Promise<UserSubscriptionRecord[]> {
  const path = 'subscriptions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserSubscriptionRecord)
      .sort((a, b) => b.expiresAtMs - a.expiresAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSubscriptionRequests(): Promise<SubscriptionRequestRecord[]> {
  const path = 'subscriptionRequests';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => d.data() as SubscriptionRequestRecord)
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllLicenseKeys(): Promise<LicenseKeyRecord[]> {
  const path = 'licenseKeys';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => d.data() as LicenseKeyRecord)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Approves a pending request with exact minute/hour/day duration (supports both
 * timed Experimental Trial access and full Package activation).
 */
export async function adminApproveWithDuration(
  reqItem: SubscriptionRequestRecord,
  adminUid: string,
  durationValue: number,
  durationUnit: TrialDurationUnit,
  opts: {
    isTrial?: boolean;
    adminNote?: string;
    maxBrowsers?: number;
    maxTabs?: number;
    planId?: string;
    planName?: string;
  } = {}
): Promise<{expiresAtMs: number; durationLabel: string}> {
  const grantMs = durationToMs(durationValue, durationUnit);
  const labelEn = formatDurationLabel(durationValue, durationUnit, 'en');
  const isTrial = Boolean(opts.isTrial);
  const durationLabel = isTrial ? `${labelEn} Trial` : labelEn;
  const maxBrowsers = clampNumber(opts.maxBrowsers ?? reqItem.maxBrowsers, 1, 20, 1);
  const maxTabs = clampNumber(opts.maxTabs ?? reqItem.maxTabs, 1, 20, 1);
  const allowMultiBrowser = maxBrowsers > 1;
  const allowMultiTab = maxTabs > 1;
  const planId = sanitizePlanId(
    isTrial ? 'trial' : opts.planId || (reqItem.planId === 'approval_request' ? 'monthly' : reqItem.planId)
  );
  const planName = trimMax(
    isTrial
      ? `Experimental Trial (${labelEn})`
      : opts.planName || reqItem.planName || planId,
    120
  );

  const subRef = doc(db, 'subscriptions', reqItem.uid);
  const reqRef = doc(db, 'subscriptionRequests', reqItem.id);

  try {
    const existingSnap = await getDoc(subRef);
    const nowMs = Date.now();
    const existing = existingSnap.exists() ? (existingSnap.data() as UserSubscriptionRecord) : null;
    const baseStart =
      !isTrial && existing && existing.status === 'active' && existing.expiresAtMs > nowMs
        ? existing.expiresAtMs
        : nowMs;
    const expiresAtMs = baseStart + grantMs;

    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: 'approved',
      adminNote: trimMax(
        opts.adminNote ||
          `${isTrial ? 'Trial Granted' : 'Approved'} (${durationLabel} · ${maxBrowsers}B/${maxTabs}T)`,
        300
      ),
      updatedAt: serverTimestamp(),
    });

    const subData = {
      email: trimMax(reqItem.email || existing?.email || '', 200),
      displayName: trimMax(reqItem.displayName || existing?.displayName || '', 120),
      planId,
      planName,
      status: 'active' as const,
      startsAtMs:
        !isTrial && existing && existing.status === 'active' && existing.expiresAtMs > nowMs
          ? existing.startsAtMs
          : nowMs,
      expiresAtMs,
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      activatedBy: trimMax(adminUid, 128),
      note: trimMax(
        opts.adminNote ||
          (isTrial
            ? `Admin granted ${durationLabel}`
            : `Approved ${reqItem.paymentMethod.toUpperCase()} TrxID: ${reqItem.transactionId || 'ADMIN'}`),
        300
      ),
      isTrial,
      trialUsed: Boolean(existing?.trialUsed || isTrial),
      durationLabel: trimMax(durationLabel, 60),
      updatedAt: serverTimestamp(),
    };

    if (existing) {
      batch.update(subRef, subData);
    } else {
      batch.set(subRef, {
        uid: trimMax(reqItem.uid, 128),
        boundDeviceId: '',
        boundDeviceLabel: '',
        licenseKey: '',
        ...subData,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    void notifyServerRevocationState(reqItem.uid, false);
    void notifyServerQuotaOverride(reqItem.uid, {
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      resetDeviceBinding: false,
    });
    return {expiresAtMs, durationLabel};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptionRequests/${reqItem.id}`);
  }
}

export async function adminApproveRequest(
  reqItem: SubscriptionRequestRecord,
  adminUid: string,
  durationDays: number,
  adminNote: string,
  quotaOverride?: {maxBrowsers?: number; maxTabs?: number}
): Promise<{expiresAtMs: number; durationLabel: string}> {
  return adminApproveWithDuration(reqItem, adminUid, durationDays, 'days', {
    isTrial: reqItem.planId === 'trial' || reqItem.requestType === 'trial_request',
    adminNote,
    maxBrowsers: quotaOverride?.maxBrowsers,
    maxTabs: quotaOverride?.maxTabs,
  });
}
export async function adminRejectRequest(
  reqItem: SubscriptionRequestRecord,
  adminNote: string
): Promise<void> {
  const path = `subscriptionRequests/${reqItem.id}`;
  try {
    await updateDoc(doc(db, 'subscriptionRequests', reqItem.id), {
      status: 'rejected',
      adminNote: trimMax(adminNote || 'Payment verification failed', 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminExtendSubscriptionByDuration(
  sub: UserSubscriptionRecord,
  value: number,
  unit: TrialDurationUnit,
  adminUid: string,
  opts: {replaceFromNow?: boolean; isTrial?: boolean} = {}
): Promise<void> {
  const path = `subscriptions/${sub.uid}`;
  const nowMs = Date.now();
  const addMs = durationToMs(value, unit);
  const baseMs = opts.replaceFromNow ? nowMs : sub.expiresAtMs > nowMs ? sub.expiresAtMs : nowMs;
  const nextExpiresAtMs = baseMs + addMs;
  const labelEn = formatDurationLabel(value, unit, 'en');
  const isTrial = typeof opts.isTrial === 'boolean' ? opts.isTrial : Boolean(sub.isTrial);

  try {
    await updateDoc(doc(db, 'subscriptions', sub.uid), {
      status: 'active',
      startsAtMs: opts.replaceFromNow ? nowMs : sub.startsAtMs,
      expiresAtMs: nextExpiresAtMs,
      isTrial,
      trialUsed: Boolean(sub.trialUsed || isTrial),
      durationLabel: trimMax(isTrial ? `${labelEn} Trial` : labelEn, 60),
      activatedBy: trimMax(adminUid, 128),
      updatedAt: serverTimestamp(),
    });
    void notifyServerRevocationState(sub.uid, false);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminExtendSubscription(
  sub: UserSubscriptionRecord,
  extraDays: number,
  adminUid: string
): Promise<void> {
  return adminExtendSubscriptionByDuration(sub, extraDays, 'days', adminUid, {
    replaceFromNow: false,
    isTrial: false,
  });
}

export async function adminUpdateSubscriberPermissions(
  sub: UserSubscriptionRecord,
  opts: {
    allowMultiBrowser: boolean;
    maxBrowsers: number;
    allowMultiTab: boolean;
    maxTabs: number;
    resetDeviceBinding?: boolean;
  },
  adminUid: string
): Promise<void> {
  const path = `subscriptions/${sub.uid}`;
  const allowMultiBrowser = Boolean(opts.allowMultiBrowser);
  const maxBrowsers = allowMultiBrowser ? clampNumber(opts.maxBrowsers, 2, 20, 2) : 1;
  const allowMultiTab = Boolean(opts.allowMultiTab);
  const maxTabs = allowMultiTab ? clampNumber(opts.maxTabs, 2, 20, 2) : 1;

  const updatePayload: Record<string, unknown> = {
    allowMultiBrowser,
    maxBrowsers,
    allowMultiTab,
    maxTabs,
    activatedBy: trimMax(adminUid, 128),
    updatedAt: serverTimestamp(),
  };
  if (opts.resetDeviceBinding) {
    updatePayload.boundDeviceId = '';
    updatePayload.boundDeviceLabel = '';
  }

  try {
    await updateDoc(doc(db, 'subscriptions', sub.uid), updatePayload);
    void notifyServerQuotaOverride(sub.uid, {
      allowMultiBrowser,
      maxBrowsers,
      allowMultiTab,
      maxTabs,
      resetDeviceBinding: Boolean(opts.resetDeviceBinding),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetSubscriptionStatus(
  uid: string,
  status: SubscriptionStatus,
  adminUid: string,
  note?: string
): Promise<void> {
  const path = `subscriptions/${uid}`;
  try {
    const updateData: Record<string, unknown> = {
      status,
      activatedBy: trimMax(adminUid, 128),
      updatedAt: serverTimestamp(),
    };
    if (typeof note === 'string') {
      updateData.note = trimMax(note, 300);
    }
    await updateDoc(doc(db, 'subscriptions', uid), updateData);
    void notifyServerRevocationState(uid, status !== 'active');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteSubscription(uid: string): Promise<void> {
  const path = `subscriptions/${uid}`;
  try {
    await deleteDoc(doc(db, 'subscriptions', uid));
    void notifyServerRevocationState(uid, true);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminForceRemoteLogout(
  sub: UserSubscriptionRecord,
  adminUid: string,
  opts?: {resetDeviceBinding?: boolean}
): Promise<number> {
  const path = `subscriptions/${sub.uid}`;
  const nowMs = Date.now();
  const updatePayload: Record<string, unknown> = {
    forceLogoutAtMs: nowMs,
    activatedBy: trimMax(adminUid, 128),
    updatedAt: serverTimestamp(),
  };
  if (opts?.resetDeviceBinding) {
    updatePayload.boundDeviceId = '';
    updatePayload.boundDeviceLabel = '';
  }

  try {
    await updateDoc(doc(db, 'subscriptions', sub.uid), updatePayload);
    void notifyServerForceLogout(sub.uid);
    return nowMs;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateLicenseKey(
  adminUid: string,
  opts: {
    planId: SubscriptionPlanId;
    planName?: string;
    durationDays: number;
    durationMinutes?: number;
    isTrial?: boolean;
    maxBrowsers?: number;
    maxTabs?: number;
    assignedEmail?: string;
    label?: string;
  }
): Promise<LicenseKeyRecord> {
  const keyCode = generateRandomLicenseKey('SMP');
  const path = `licenseKeys/${keyCode}`;
  const hasMinutes = typeof opts.durationMinutes === 'number' && opts.durationMinutes > 0;
  const durationMinutes = hasMinutes ? clampNumber(opts.durationMinutes, 1, 5_256_000, 60) : undefined;
  const durationDays = hasMinutes
    ? Math.max(0, Math.round((durationMinutes || 60) / 1440))
    : clampNumber(opts.durationDays, 1, 3650, PLAN_DURATION_DAYS[opts.planId] || 30);
  const payload: Record<string, unknown> = {
    keyCode,
    planId: sanitizePlanId(opts.planId),
    planName: trimMax(opts.planName || opts.planId, 120),
    durationDays,
    isTrial: Boolean(opts.isTrial || opts.planId === 'trial'),
    maxBrowsers: clampNumber(opts.maxBrowsers, 1, 20, 1),
    maxTabs: clampNumber(opts.maxTabs, 1, 20, 1),
    status: 'active' as const,
    assignedEmail: trimMax(opts.assignedEmail || '', 200).toLowerCase(),
    label: trimMax(opts.label || '', 120),
    redeemedByUid: '',
    redeemedByEmail: '',
    createdBy: trimMax(adminUid, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (durationMinutes !== undefined) {
    payload.durationMinutes = durationMinutes;
  }

  try {
    await setDoc(doc(db, 'licenseKeys', keyCode), payload);
    return {
      ...(payload as unknown as LicenseKeyRecord),
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminCreateBulkLicenseKeys(
  adminUid: string,
  opts: {
    planId: SubscriptionPlanId;
    planName?: string;
    durationDays: number;
    durationMinutes?: number;
    isTrial?: boolean;
    maxBrowsers?: number;
    maxTabs?: number;
    assignedEmail?: string;
    label?: string;
  },
  quantity: number
): Promise<LicenseKeyRecord[]> {
  const safeCount = clampNumber(quantity, 1, 50, 1);
  if (safeCount === 1) {
    const single = await adminCreateLicenseKey(adminUid, opts);
    return [single];
  }

  const hasMinutes = typeof opts.durationMinutes === 'number' && opts.durationMinutes > 0;
  const durationMinutes = hasMinutes ? clampNumber(opts.durationMinutes, 1, 5_256_000, 60) : undefined;
  const durationDays = hasMinutes
    ? Math.max(0, Math.round((durationMinutes || 60) / 1440))
    : clampNumber(opts.durationDays, 1, 3650, PLAN_DURATION_DAYS[opts.planId] || 30);

  const batch = writeBatch(db);
  const created: LicenseKeyRecord[] = [];
  const usedCodes = new Set<string>();

  for (let i = 0; i < safeCount; i += 1) {
    let keyCode = generateRandomLicenseKey('SMP');
    while (usedCodes.has(keyCode)) {
      keyCode = generateRandomLicenseKey('SMP');
    }
    usedCodes.add(keyCode);

    const payload: Record<string, unknown> = {
      keyCode,
      planId: sanitizePlanId(opts.planId),
      planName: trimMax(opts.planName || opts.planId, 120),
      durationDays,
      isTrial: Boolean(opts.isTrial || opts.planId === 'trial'),
      maxBrowsers: clampNumber(opts.maxBrowsers, 1, 20, 1),
      maxTabs: clampNumber(opts.maxTabs, 1, 20, 1),
      status: 'active' as const,
      assignedEmail: '',
      label: trimMax(
        opts.label ? `${opts.label} #${i + 1}` : `Batch #${i + 1}/${safeCount}`,
        120
      ),
      redeemedByUid: '',
      redeemedByEmail: '',
      createdBy: trimMax(adminUid, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (durationMinutes !== undefined) {
      payload.durationMinutes = durationMinutes;
    }

    batch.set(doc(db, 'licenseKeys', keyCode), payload);
    created.push({
      ...(payload as unknown as LicenseKeyRecord),
      createdAt: undefined,
      updatedAt: undefined,
    });
  }

  try {
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'licenseKeys');
  }
}

export async function adminRevokeLicenseKey(keyCode: string): Promise<void> {
  const path = `licenseKeys/${keyCode}`;
  try {
    await updateDoc(doc(db, 'licenseKeys', keyCode), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Chrome Extension Signed Access Pass & Live Session Guard API ----

export function resolveSubscriptionApiBase(): string {
  if (typeof window === 'undefined') return '';
  if (!isChromeExtension()) {
    return '';
  }
  try {
    const w = window as unknown as {
      __SLOT_MASTER_API_BASE__?: string;
      __SMP_RELAY_ORIGIN__?: string;
    };
    const extRelay = w.__SLOT_MASTER_API_BASE__ || w.__SMP_RELAY_ORIGIN__;
    if (extRelay) return extRelay.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  return 'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
}

export function getWebPortalUrl(): string {
  const base = resolveSubscriptionApiBase();
  if (base) return base;
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return 'https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app';
}

export async function issueExtensionAccessPass(
  user: User,
  opts: {
    role: 'admin' | 'subscriber';
    planId: SubscriptionPlanId;
    expiresAtMs: number;
  }
): Promise<string> {
  const idToken = await user.getIdToken(true);
  const res = await fetch(`${resolveSubscriptionApiBase()}/api/subscription/issue-ext-pass`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      role: opts.role,
      planId: opts.planId,
      expiresAtMs: opts.expiresAtMs,
    }),
  });
  const data = (await res.json()) as {ok?: boolean; passToken?: string; error?: string};
  if (!res.ok || !data.ok || !data.passToken) {
    throw new Error(data.error || 'Could not generate extension pass.');
  }
  return data.passToken;
}

export async function verifyExtensionAccessPass(
  passToken: string
): Promise<VerifiedExtPassInfo> {
  const clean = passToken.trim();
  const res = await fetch(`${resolveSubscriptionApiBase()}/api/subscription/verify-ext-pass`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({passToken: clean}),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    payload?: {
      uid: string;
      email: string;
      displayName: string;
      role: 'admin' | 'subscriber';
      planId: SubscriptionPlanId;
      expiresAtMs: number;
      allowMultiBrowser?: boolean;
      maxBrowsers?: number;
      allowMultiTab?: boolean;
      maxTabs?: number;
    };
  };
  if (!res.ok || !data.ok || !data.payload) {
    throw new Error(data.error || 'Invalid or expired Extension Access Pass.');
  }
  const info: VerifiedExtPassInfo = {
    token: clean,
    ...data.payload,
    verifiedAtMs: Date.now(),
  };
  saveStoredExtPass(info);
  return info;
}

export interface SessionClaimResult {
  ok: boolean;
  code?:
    | 'BROWSER_LOCKED_OTHER_DEVICE'
    | 'BROWSER_LIMIT_EXCEEDED'
    | 'TAB_LIMIT_EXCEEDED'
    | 'SUBSCRIPTION_INACTIVE'
    | 'PASS_INVALID';
  error?: string;
  boundDeviceLabel?: string;
  maxBrowsers?: number;
  maxTabs?: number;
  activeBrowsers?: number;
  activeTabs?: number;
  allowMultiBrowser?: boolean;
  allowMultiTab?: boolean;
}

export async function claimActiveSessionLease(params: {
  user: User | null;
  passToken?: string | null;
  deviceId: string;
  deviceLabel: string;
  tabSessionId: string;
  forceTakeover?: boolean;
}): Promise<SessionClaimResult> {
  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  if (params.user) {
    const idToken = await params.user.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${resolveSubscriptionApiBase()}/api/subscription/session-claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      deviceId: params.deviceId,
      deviceLabel: params.deviceLabel,
      tabSessionId: params.tabSessionId,
      forceTakeover: Boolean(params.forceTakeover),
      passToken: params.passToken || undefined,
    }),
  });
  return (await res.json()) as SessionClaimResult;
}

export function releaseActiveSessionLease(uid: string, tabSessionId: string): void {
  if (!uid || !tabSessionId) return;
  const url = `${resolveSubscriptionApiBase()}/api/subscription/session-release`;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([JSON.stringify({uid, tabSessionId})], {type: 'application/json'});
      navigator.sendBeacon(url, blob);
      return;
    }
    void fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({uid, tabSessionId}),
      keepalive: true,
    });
  } catch {
    // ignore unload failure
  }
}

async function notifyServerQuotaOverride(
  uid: string,
  opts: {
    allowMultiBrowser: boolean;
    maxBrowsers: number;
    allowMultiTab: boolean;
    maxTabs: number;
    resetDeviceBinding: boolean;
  }
): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch(`${resolveSubscriptionApiBase()}/api/subscription/admin-sync-quota`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({uid, ...opts}),
    });
  } catch {
    // Non-blocking sync
  }
}

async function notifyServerRevocationState(uid: string, revoked: boolean): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch(`${resolveSubscriptionApiBase()}/api/subscription/revoke-uid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({uid, revoked}),
    });
  } catch {
    // Non-blocking sync to extension relay
  }
}

async function notifyServerForceLogout(uid: string): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch(`${resolveSubscriptionApiBase()}/api/subscription/force-logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({uid}),
    });
  } catch {
    // Non-blocking sync to server lease store
  }
}

export interface ApprovalEmailSendResult {
  ok: boolean;
  sent: boolean;
  configured: boolean;
  provider?: 'smtp' | 'resend';
  subject?: string;
  plainText?: string;
  error?: string;
}

export async function sendPaymentConfirmationEmail(params: {
  toEmail: string;
  displayName?: string;
  planName: string;
  durationLabel: string;
  amountBdt?: number;
  paymentMethod?: string;
  transactionId?: string;
  expiresAtMs?: number;
  maxBrowsers?: number;
  maxTabs?: number;
  isTrial?: boolean;
}): Promise<ApprovalEmailSendResult> {
  try {
    const user = auth.currentUser;
    if (!user || !params.toEmail) {
      return {ok: false, sent: false, configured: false, error: 'Missing admin session or user email.'};
    }
    const idToken = await user.getIdToken();
    const res = await fetch(`${resolveSubscriptionApiBase()}/api/subscription/send-approval-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as Partial<ApprovalEmailSendResult>;
    return {
      ok: Boolean(data?.ok),
      sent: Boolean(data?.sent),
      configured: Boolean(data?.configured),
      provider: data?.provider,
      subject: data?.subject,
      plainText: data?.plainText,
      error: data?.error,
    };
  } catch (err) {
    return {
      ok: false,
      sent: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Email notification request failed.',
    };
  }
}

export function loadStoredExtPass(): VerifiedExtPassInfo | null {
  try {
    const raw = localStorage.getItem(EXT_PASS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerifiedExtPassInfo;
    if (!parsed || !parsed.token || !parsed.expiresAtMs) return null;
    if (parsed.expiresAtMs <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredExtPass(info: VerifiedExtPassInfo): void {
  try {
    localStorage.setItem(EXT_PASS_STORAGE_KEY, JSON.stringify(info));
  } catch {
    // ignore storage errors
  }
}

export function clearStoredExtPass(): void {
  try {
    localStorage.removeItem(EXT_PASS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export type AdminAuditAction =
  | 'activate_subscription'
  | 'approve_request'
  | 'reject_request'
  | 'grant_trial'
  | 'suspend_user'
  | 'reactivate_user'
  | 'reset_device'
  | 'force_logout'
  | 'create_license_key'
  | 'bulk_license_keys'
  | 'revoke_license_key'
  | 'publish_version'
  | 'publish_broadcast'
  | 'update_config';

export interface AdminAuditLogRecord {
  id: string;
  action: AdminAuditAction;
  actorUid: string;
  actorEmail: string;
  targetId: string;
  targetLabel: string;
  summary: string;
  createdAt?: Timestamp;
}

export async function recordAdminAuditLog(params: {
  action: AdminAuditAction;
  actorUid: string;
  actorEmail: string;
  targetId?: string;
  targetLabel?: string;
  summary: string;
}): Promise<void> {
  const safeUid = trimMax(params.actorUid, 128).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeEmail = trimMax(params.actorEmail, 200);
  const safeSummary = trimMax(params.summary, 400);
  if (!safeUid || safeEmail.length < 3 || !safeSummary) return;

  const logId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'adminAuditLogs', logId), {
      id: logId,
      action: params.action,
      actorUid: safeUid,
      actorEmail: safeEmail,
      targetId: trimMax(params.targetId || '', 128),
      targetLabel: trimMax(params.targetLabel || '', 200),
      summary: safeSummary,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[SlotMasterPro] Non-blocking audit log write warning:', err);
  }
}

export async function fetchAdminAuditLogs(maxItems = 50): Promise<AdminAuditLogRecord[]> {
  const path = 'adminAuditLogs';
  try {
    const q = query(collection(db, path), limit(clampNumber(maxItems, 1, 100, 50)));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AdminAuditLogRecord)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
