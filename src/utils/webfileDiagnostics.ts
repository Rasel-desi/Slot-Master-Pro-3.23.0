import type {ProfileSettings, WebfileSlot} from '../types';
import {DEMO_PROFILE_ID} from '../data/ivacCatalog';

export function getPdfSlotAgeDays(
  uploadedAt: string | null | undefined,
  extractedAt: string | null | undefined,
  nowMs: number
): number | null {
  const raw = uploadedAt || extractedAt;
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (Number.isNaN(ts) || ts <= 0) return null;
  return Math.max(0, Math.floor((nowMs - ts) / (24 * 60 * 60 * 1000)));
}

export type WebfileErrorCode =
  | 'TIMEOUT'
  | 'RATE_LIMIT_429'
  | 'CLOUDFLARE'
  | 'SERVER_5XX'
  | 'SESSION_EXPIRED'
  | 'FILE_SIZE'
  | 'INVALID_PDF'
  | 'EXPIRED_PDF'
  | 'CONTACT_MISMATCH'
  | 'IDENTITY_MISMATCH'
  | 'APPOINTMENT_NOT_FOUND'
  | 'NETWORK'
  | 'UNKNOWN';

export interface WebfileDiagnostic {
  code: WebfileErrorCode;
  severity: 'error' | 'warn' | 'info';
  titleEn: string;
  titleBn: string;
  causeEn: string;
  causeBn: string;
  fixEn: string;
  fixBn: string;
  retryable: boolean;
  suggestedBackoffSec: number;
  rawError: string;
}

export interface SlotProgressItem {
  slotIndex: number;
  serialNumber: number; // 1..4
  slot: WebfileSlot;
  hasFile: boolean;
  status: WebfileSlot['status'];
  attempts: number;
  maxRetries: number;
  ageDays: number | null;
  diagnostic: WebfileDiagnostic | null;
  progressWeight: number; // 0..100 for this slot
}

export interface ProfileWebfileProgress {
  profileId: string;
  profileLabel: string;
  applicantName: string;
  isDemo: boolean;
  autoPdfRetry: boolean;
  maxPdfRetries: number;
  totalConfigured: number;
  uploadedCount: number;
  uploadingCount: number;
  retryingCount: number;
  queuedCount: number;
  failedCount: number;
  emptyCount: number;
  totalAttempts: number;
  maxRetryBudget: number;
  percent: number; // 0..100
  segments: {
    uploadedPct: number;
    uploadingPct: number;
    retryingPct: number;
    queuedPct: number;
    failedPct: number;
  };
  hasActiveSequence: boolean;
  hasIssues: boolean;
  primaryDiagnostic: WebfileDiagnostic | null;
  slots: SlotProgressItem[];
}

export interface MultiProfileWebfileSummary {
  profilesWithPdfs: number;
  totalPdfs: number;
  uploadedPdfs: number;
  uploadingPdfs: number;
  retryingPdfs: number;
  queuedPdfs: number;
  failedPdfs: number;
  overallPercent: number;
  totalAttempts: number;
  readyProfileIds: string[];
  failedProfileIds: string[];
  items: ProfileWebfileProgress[];
}

export function diagnoseWebfileError(
  rawError: string | null | undefined,
  context?: {ageDays?: number | null; attempts?: number; maxRetries?: number}
): WebfileDiagnostic | null {
  const trimmed = String(rawError || '').trim();
  const ageDays = context?.ageDays ?? null;

  if (!trimmed) {
    if (ageDays !== null && ageDays > 30) {
      return {
        code: 'EXPIRED_PDF',
        severity: 'error',
        titleEn: `PDF Older Than 30 Days (${ageDays}d)`,
        titleBn: `PDF-এর মেয়াদ ৩০ দিনের বেশি (${ageDays}দিন)`,
        causeEn:
          'IVAC automatically rejects webfile PDFs issued more than 30 days ago.',
        causeBn:
          '৩০ দিনের পুরোনো Webfile PDF আইভ্যাক সার্ভার স্বয়ংক্রিয়ভাবে বাতিল করে দেয়।',
        fixEn:
          'Generate a fresh webfile PDF on the IVAC portal and replace this slot.',
        fixBn:
          'আইভ্যাক পোর্টাল থেকে নতুন Webfile PDF তৈরি করে এই স্লটে পরিবর্তন করুন।',
        retryable: false,
        suggestedBackoffSec: 0,
        rawError: `File age: ${ageDays} days (limit: 30 days)`,
      };
    }
    if (ageDays !== null && ageDays >= 25) {
      return {
        code: 'EXPIRED_PDF',
        severity: 'warn',
        titleEn: `PDF Expiring Soon (${ageDays}d)`,
        titleBn: `PDF মেয়াদ শেষ হওয়ার কাছাকাছি (${ageDays}দিন)`,
        causeEn:
          'This webfile PDF is close to the 30-day IVAC validity threshold.',
        causeBn:
          'এই Webfile PDF ৩০ দিনের আইভ্যাক মেয়াদসীমার কাছাকাছি চলে এসেছে।',
        fixEn:
          'Keep a freshly generated backup ready before the next slot drop.',
        fixBn:
          'পরবর্তী স্লট ড্রপের আগে একটি নতুন PDF প্রস্তুত করে রাখুন।',
        retryable: true,
        suggestedBackoffSec: 0,
        rawError: `File age: ${ageDays} days (warning threshold: 25 days)`,
      };
    }
    return null;
  }

  const lower = trimmed.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('too many request') ||
    lower.includes('rate limit') ||
    lower.includes('slow down')
  ) {
    return {
      code: 'RATE_LIMIT_429',
      severity: 'warn',
      titleEn: 'Rate Limit (HTTP 429)',
      titleBn: 'রেট লিমিট (HTTP 429)',
      causeEn:
        'Too many upload requests hit the IVAC server in a short window.',
      causeBn:
        'খুব অল্প সময়ের মধ্যে আইভ্যাক সার্ভারে অতিরিক্ত আপলোড রিকোয়েস্ট গেছে।',
      fixEn:
        'Pause briefly and allow exponential backoff retry (10–20s cooldown).',
      fixBn:
        'কিছুক্ষণ অপেক্ষা করে অটো-রিট্রাই চলতে দিন (১০–২০ সেকেন্ড কুলডাউন)।',
      retryable: true,
      suggestedBackoffSec: 12,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('cloudflare') ||
    lower.includes('turnstile') ||
    lower.includes('captcha') ||
    lower.includes('challenge') ||
    lower.includes('access denied') ||
    lower.includes('403')
  ) {
    return {
      code: 'CLOUDFLARE',
      severity: 'warn',
      titleEn: 'Security / Cloudflare Challenge',
      titleBn: 'সিকিউরিটি / ক্লাউডফ্লেয়ার যাচাই',
      causeEn:
        'The server requested a Turnstile verification or temporarily blocked automated upload.',
      causeBn:
        'সার্ভার Turnstile যাচাই চাইছে অথবা সাময়িকভাবে অটো-আপলোড আটকে দিয়েছে।',
      fixEn:
        'Complete the challenge in the live IVAC tab, then trigger Retry Failed.',
      fixBn:
        'লাইভ আইভ্যাক ট্যাবে ক্যাপচা/যাচাই শেষ করে পুনরায় Retry Failed দিন।',
      retryable: true,
      suggestedBackoffSec: 15,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    lower.includes('504') ||
    lower.includes('408')
  ) {
    return {
      code: 'TIMEOUT',
      severity: 'warn',
      titleEn: 'Server Upload Timeout',
      titleBn: 'সার্ভার আপলোড টাইমআউট',
      causeEn:
        'IVAC took too long to respond while validating the webfile PDF under peak traffic.',
      causeBn:
        'অতিরিক্ত ট্রাফিকের কারণে Webfile PDF যাচাই করতে সার্ভারের বেশি সময় লেগেছে।',
      fixEn:
        'Auto-retry handles this automatically using short backoff intervals.',
      fixBn:
        'ছোট বিরতিতে অটো-রিট্রাই এটি নিজে থেকেই পুনরায় চেষ্টা করে সমাধান করবে।',
      retryable: true,
      suggestedBackoffSec: 2.5,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('bad gateway') ||
    lower.includes('service unavailable') ||
    lower.includes('internal server') ||
    lower.includes('something went wrong')
  ) {
    return {
      code: 'SERVER_5XX',
      severity: 'warn',
      titleEn: 'Portal Server Error (5xx)',
      titleBn: 'পোর্টাল সার্ভার এরর (5xx)',
      causeEn:
        'Temporary backend instability or overload on the IVAC upload endpoint.',
      causeBn:
        'আইভ্যাক আপলোড সার্ভারে সাময়িক সমস্যা বা অতিরিক্ত চাপ রয়েছে।',
      fixEn:
        'Keep auto-retry enabled; retry in 3–5s without refreshing the whole session.',
      fixBn:
        'অটো-রিট্রাই চালু রাখুন; পেজ রিলোড না করে ৩–৫ সেকেন্ড পর আবার চেষ্টা করুন।',
      retryable: true,
      suggestedBackoffSec: 4,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('session') ||
    lower.includes('unauth') ||
    lower.includes('401') ||
    lower.includes('log in') ||
    lower.includes('login again') ||
    lower.includes('expired token')
  ) {
    return {
      code: 'SESSION_EXPIRED',
      severity: 'error',
      titleEn: 'Session Expired (Re-login)',
      titleBn: 'সেশন শেষ (পুনরায় লগইন করুন)',
      causeEn:
        'The IVAC authentication cookie expired before this PDF could be accepted.',
      causeBn:
        'PDF আপলোড শেষ হওয়ার আগেই আইভ্যাক লগইন সেশনের মেয়াদ শেষ হয়ে গেছে।',
      fixEn:
        'Sign back in on the bound IVAC tab and click Retry Failed to continue.',
      fixBn:
        'লাইভ আইভ্যাক ট্যাবে আবার লগইন করে Retry Failed বাটনে ক্লিক করুন।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('size') ||
    lower.includes('too large') ||
    lower.includes('413') ||
    lower.includes('exceed') ||
    lower.includes('mb limit')
  ) {
    return {
      code: 'FILE_SIZE',
      severity: 'error',
      titleEn: 'File Size Too Large',
      titleBn: 'PDF ফাইলের সাইজ বেশি',
      causeEn:
        'The selected webfile PDF exceeds the portal upload size limit.',
      causeBn:
        'নির্বাচিত Webfile PDF-এর সাইজ আইভ্যাক পোর্টালের নির্ধারিত সীমার চেয়ে বেশি।',
      fixEn:
        'Compress or re-download the original lightweight PDF from IVAC and replace it.',
      fixBn:
        'ফাইলটি কমপ্রেস করুন অথবা আইভ্যাক থেকে মূল ছোট PDF আবার ডাউনলোড করে বসান।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('invalid pdf') ||
    lower.includes('corrupt') ||
    lower.includes('unsupported') ||
    lower.includes('invalid file') ||
    lower.includes('format') ||
    lower.includes('cannot read')
  ) {
    return {
      code: 'INVALID_PDF',
      severity: 'error',
      titleEn: 'Invalid or Unreadable PDF',
      titleBn: 'ত্রুটিপূর্ণ বা অকার্যকর PDF',
      causeEn:
        'The file header or format was rejected by the IVAC PDF parser.',
      causeBn:
        'ফাইলের ফরম্যাট বা হেডার আইভ্যাক সার্ভার গ্রহণ করেনি।',
      fixEn:
        'Re-upload the original unmodified `.pdf` downloaded from the Indian Visa portal.',
      fixBn:
        'ইন্ডিয়ান ভিসা পোর্টাল থেকে ডাউনলোড করা মূল `.pdf` ফাইলটি পুনরায় আপলোড করুন।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (lower.includes('appointment not found') || lower.includes('bgdr') || lower.includes('webfile not found')) {
    return {
      code: 'APPOINTMENT_NOT_FOUND',
      severity: 'error',
      titleEn: 'Webfile / Appointment Not Found',
      titleBn: 'Webfile / অ্যাপয়েন্টমেন্ট পাওয়া যায়নি',
      causeEn:
        'The BGDR number inside this PDF was not matched to the active mission or center.',
      causeBn:
        'এই PDF-এর BGDR নাম্বারটি নির্বাচিত মিশন বা সেন্টারের সাথে মেলেনি।',
      fixEn:
        'Verify Mission/Center matches PDF #1 and check the webfile expiry date.',
      fixBn:
        'মিশন ও সেন্টার PDF #1-এর সাথে মিলছে কিনা এবং মেয়াদ আছে কিনা যাচাই করুন।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('mismatch') &&
    (lower.includes('mobile') || lower.includes('email') || lower.includes('contact'))
  ) {
    return {
      code: 'CONTACT_MISMATCH',
      severity: 'error',
      titleEn: 'Contact Mismatch vs Main PDF',
      titleBn: 'মেইন PDF-এর সাথে যোগাযোগ গরমিল',
      causeEn:
        'Mobile number or email in this PDF does not match Main PDF (#1).',
      causeBn:
        'এই PDF-এর মোবাইল নাম্বার বা ইমেইল মেইন PDF (#1)-এর সাথে মিলছে না।',
      fixEn:
        'Move this applicant into their own profile or use a PDF with matching contact info.',
      fixBn:
        'এই আবেদনকারীকে আলাদা প্রোফাইলে রাখুন অথবা মিল থাকা PDF আপলোড করুন।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (lower.includes('passport') || lower.includes('dob') || lower.includes('birth')) {
    return {
      code: 'IDENTITY_MISMATCH',
      severity: 'error',
      titleEn: 'Identity Verification Blocked',
      titleBn: 'পরিচয় গরমিলের কারণে ব্লক',
      causeEn:
        'Passport number or Date of Birth in the profile form differs from PDF #1.',
      causeBn:
        'প্রোফাইলের পাসপোর্ট নাম্বার বা জন্মতারিখ মেইন PDF (#1)-এর সাথে মেলেনি।',
      fixEn:
        'Fix the Passport / DOB mismatch in the applicant details above before uploading.',
      fixBn:
        'আপলোড শুরুর আগে উপরের পাসপোর্ট বা জন্মতারিখের গরমিল ঠিক করুন।',
      retryable: false,
      suggestedBackoffSec: 0,
      rawError: trimmed,
    };
  }

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('connection') ||
    lower.includes('offline') ||
    lower.includes('reset')
  ) {
    return {
      code: 'NETWORK',
      severity: 'warn',
      titleEn: 'Network Drop During Upload',
      titleBn: 'আপলোডের সময় নেটওয়ার্ক বিচ্ছিন্ন',
      causeEn:
        'The connection dropped mid-request while transmitting PDF bytes.',
      causeBn:
        'PDF পাঠানোর সময় ইন্টারনেট সংযোগ সাময়িকভাবে বিচ্ছিন্ন হয়েছিল।',
      fixEn:
        'Retry automatically once connection stabilizes (2–3s backoff).',
      fixBn:
        'সংযোগ স্বাভাবিক হলে ২–৩ সেকেন্ডের মধ্যে অটো-রিট্রাই হবে।',
      retryable: true,
      suggestedBackoffSec: 3,
      rawError: trimmed,
    };
  }

  const attempts = context?.attempts ?? 0;
  const maxRetries = context?.maxRetries ?? 3;
  return {
    code: 'UNKNOWN',
    severity: attempts >= maxRetries ? 'error' : 'warn',
    titleEn: 'Upload Error Detected',
    titleBn: 'আপলোড এরর শনাক্ত হয়েছে',
    causeEn:
      'The upload request did not complete as expected on the last attempt.',
    causeBn:
      'সর্বশেষ চেষ্টায় PDF আপলোড প্রক্রিয়াটি স্বাভাবিকভাবে শেষ হয়নি।',
    fixEn:
      attempts >= maxRetries
        ? 'Retry limit reached. Check the raw error details below and trigger a manual retry.'
        : 'Retry automatically or click Retry to re-attempt this slot.',
    fixBn:
      attempts >= maxRetries
        ? 'রিট্রাই সীমা শেষ হয়েছে। নিচের এরর দেখে ম্যানুয়ালি Retry করুন।'
        : 'অটো-রিট্রাই চলবে অথবা Retry বাটনে ক্লিক করে আবার চেষ্টা করুন।',
    retryable: true,
    suggestedBackoffSec: 3,
    rawError: trimmed,
  };
}

export function computeWebfileProgress(
  profile: ProfileSettings,
  nowMs = Date.now()
): ProfileWebfileProgress {
  const maxPdfRetries = Math.max(1, Number(profile.maxPdfRetries) || 3);
  const slots: SlotProgressItem[] = (profile.webfiles || []).slice(0, 4).map((slot, idx) => {
    const hasFile = Boolean(slot.fileName || slot.fileId);
    const ageDays = hasFile
      ? getPdfSlotAgeDays(
          slot.uploadedAt,
          slot.extractedApplicant?.extractedAt || profile.extractedApplicant?.extractedAt,
          nowMs
        )
      : null;
    const effectiveMax = Math.max(1, slot.maxRetries || maxPdfRetries);
    const diagnostic = hasFile || slot.lastError
      ? diagnoseWebfileError(slot.lastError, {
          ageDays,
          attempts: slot.attempts,
          maxRetries: effectiveMax,
        })
      : null;

    let progressWeight = 0;
    if (slot.status === 'uploaded') progressWeight = 100;
    else if (slot.status === 'retrying') progressWeight = 55;
    else if (slot.status === 'uploading') progressWeight = 40;
    else if (slot.status === 'queued') progressWeight = 12;
    else if (slot.status === 'failed') progressWeight = 0;

    return {
      slotIndex: slot.slotIndex ?? idx,
      serialNumber: (slot.slotIndex ?? idx) + 1,
      slot,
      hasFile,
      status: slot.status,
      attempts: slot.attempts || 0,
      maxRetries: effectiveMax,
      ageDays,
      diagnostic,
      progressWeight,
    };
  });

  const configuredSlots = slots.filter((s) => s.hasFile);
  const totalConfigured = configuredSlots.length;
  const uploadedCount = configuredSlots.filter((s) => s.status === 'uploaded').length;
  const uploadingCount = configuredSlots.filter((s) => s.status === 'uploading').length;
  const retryingCount = configuredSlots.filter((s) => s.status === 'retrying').length;
  const queuedCount = configuredSlots.filter((s) => s.status === 'queued').length;
  const failedCount = configuredSlots.filter((s) => s.status === 'failed').length;
  const emptyCount = Math.max(0, 4 - totalConfigured);

  const totalAttempts = configuredSlots.reduce((sum, s) => sum + s.attempts, 0);
  const maxRetryBudget = configuredSlots.reduce((sum, s) => sum + s.maxRetries, 0);

  const percent =
    totalConfigured === 0
      ? 0
      : Math.round(
          configuredSlots.reduce((sum, s) => sum + s.progressWeight, 0) / totalConfigured
        );

  const denom = Math.max(1, totalConfigured);
  const segments =
    totalConfigured === 0
      ? {uploadedPct: 0, uploadingPct: 0, retryingPct: 0, queuedPct: 0, failedPct: 0}
      : {
          uploadedPct: (uploadedCount / denom) * 100,
          uploadingPct: (uploadingCount / denom) * 100,
          retryingPct: (retryingCount / denom) * 100,
          queuedPct: (queuedCount / denom) * 100,
          failedPct: (failedCount / denom) * 100,
        };

  const primaryDiagnostic =
    slots.find((s) => s.diagnostic?.severity === 'error')?.diagnostic ||
    slots.find((s) => s.diagnostic?.severity === 'warn')?.diagnostic ||
    null;

  return {
    profileId: profile.id,
    profileLabel: profile.label,
    applicantName:
      profile.applicantName?.trim() ||
      profile.extractedApplicant?.fullName?.trim() ||
      profile.label,
    isDemo: Boolean(profile.isDemo || profile.id === DEMO_PROFILE_ID),
    autoPdfRetry: profile.autoPdfRetry !== false,
    maxPdfRetries,
    totalConfigured,
    uploadedCount,
    uploadingCount,
    retryingCount,
    queuedCount,
    failedCount,
    emptyCount,
    totalAttempts,
    maxRetryBudget,
    percent,
    segments,
    hasActiveSequence: uploadingCount > 0 || retryingCount > 0,
    hasIssues: failedCount > 0 || retryingCount > 0 || Boolean(primaryDiagnostic),
    primaryDiagnostic,
    slots,
  };
}

export function computeMultiProfileWebfileSummary(
  profiles: ProfileSettings[],
  nowMs = Date.now()
): MultiProfileWebfileSummary {
  const realProfiles = profiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
  const items = realProfiles
    .map((p) => computeWebfileProgress(p, nowMs))
    .filter((item) => item.totalConfigured > 0 || item.failedCount > 0);

  const totalPdfs = items.reduce((sum, i) => sum + i.totalConfigured, 0);
  const uploadedPdfs = items.reduce((sum, i) => sum + i.uploadedCount, 0);
  const uploadingPdfs = items.reduce((sum, i) => sum + i.uploadingCount, 0);
  const retryingPdfs = items.reduce((sum, i) => sum + i.retryingCount, 0);
  const queuedPdfs = items.reduce((sum, i) => sum + i.queuedCount, 0);
  const failedPdfs = items.reduce((sum, i) => sum + i.failedCount, 0);
  const totalAttempts = items.reduce((sum, i) => sum + i.totalAttempts, 0);

  const overallPercent =
    totalPdfs === 0
      ? 0
      : Math.round(
          items.reduce((sum, i) => sum + i.percent * i.totalConfigured, 0) / totalPdfs
        );

  const readyProfileIds = items
    .filter(
      (i) =>
        i.totalConfigured > 0 &&
        i.uploadedCount < i.totalConfigured &&
        !i.hasActiveSequence
    )
    .map((i) => i.profileId);

  const failedProfileIds = items
    .filter((i) => i.failedCount > 0)
    .map((i) => i.profileId);

  return {
    profilesWithPdfs: items.length,
    totalPdfs,
    uploadedPdfs,
    uploadingPdfs,
    retryingPdfs,
    queuedPdfs,
    failedPdfs,
    overallPercent,
    totalAttempts,
    readyProfileIds,
    failedProfileIds,
    items,
  };
}
