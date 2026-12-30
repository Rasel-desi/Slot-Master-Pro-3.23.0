import type {
  LiveTabStageInfo,
  ProfilePriorityTag,
  ProfileSettings,
  RoundRobinState,
  SmartRetryConfig,
} from '../types';

export interface StrictIdentityIssue {
  field: 'dob' | 'passport';
  profileValue: string;
  pdfValue: string;
  reasonEn: string;
  reasonBn: string;
  canAutoSyncFromPdf: boolean;
}

export interface StrictIdentityResult {
  passed: boolean;
  hasPdf: boolean;
  passport: string | null;
  dob: string | null;
  blockers: StrictIdentityIssue[];
}

export type FailoverReason =
  | 'cloudflare_block'
  | 'tab_error'
  | 'empty_cycles'
  | 'identity_mismatch';

export interface FailoverEvaluation {
  shouldFailover: boolean;
  reason: FailoverReason | null;
  detailEn: string;
  detailBn: string;
}

export interface FailoverRotationEvent {
  id: string;
  at: number;
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  reason: FailoverReason;
  detailEn: string;
  detailBn: string;
}

const PRIORITY_RANK: Record<ProfilePriorityTag, number> = {
  urgent: 0,
  medical: 1,
  family: 2,
  tourist: 3,
  normal: 4,
};

const DUMMY_PASSPORTS = new Set([
  '000000',
  '0000000',
  '00000000',
  '000000000',
  '123456',
  '1234567',
  '12345678',
  'ABCDEF',
  'AAAAAA',
  'XXXXXX',
  'SAMPLE',
  'TEST123',
  'TEST1234',
  'UNKNOWN',
  'PENDING',
  'MISSING',
]);

export function normalizePassportCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isValidPassportFormat(code: string): boolean {
  if (!/^[A-Z0-9]{6,15}$/.test(code)) return false;
  if (!/\d/.test(code)) return false; // real passport numbers contain digits
  if (DUMMY_PASSPORTS.has(code)) return false;
  if (/^([A-Z0-9])\1{5,}$/.test(code)) return false; // repeated single char e.g. AAAAAAA
  return true;
}

export function parseStrictIsoDate(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  let year = 0;
  let month = 0;
  let day = 0;

  let m = /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/.exec(s);
  if (m) {
    year = Number(m[1]);
    month = Number(m[2]);
    day = Number(m[3]);
  } else {
    m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s);
    if (m) {
      day = Number(m[1]);
      month = Number(m[2]);
      year = Number(m[3]);
    } else {
      return '';
    }
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return '';
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return '';
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isPlausibleDob(isoDate: string, nowMs: number = Date.now()): boolean {
  if (!isoDate) return false;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return false;
  const dtMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  if (dtMs > nowMs) return false; // future date cannot be DOB
  const ageYears = (nowMs - dtMs) / (365.25 * 24 * 60 * 60 * 1000);
  return ageYears >= 0 && ageYears <= 120;
}

/**
 * Pure strict pre-upload Passport & DOB verification guard.
 * Flags any missing/invalid/mismatched/duplicate identity field before upload or live runner start.
 */
export function evaluateStrictPreUploadIdentity(
  profile: ProfileSettings,
  nowMs: number = Date.now()
): StrictIdentityResult {
  if (profile.isDemo) {
    return {passed: true, hasPdf: false, passport: null, dob: null, blockers: []};
  }

  const webfiles = profile.webfiles || [];
  const mainSlot = webfiles[0];
  const hasMainPdf = Boolean(mainSlot?.fileName || mainSlot?.fileId);
  const mainApplicant = mainSlot?.extractedApplicant || profile.extractedApplicant || null;

  const blockers: StrictIdentityIssue[] = [];

  const rawProfDob = (profile.dateOfBirth || '').trim();
  const profDob = parseStrictIsoDate(rawProfDob);
  const rawPdfDob = (mainApplicant?.dateOfBirth || '').trim();
  const pdfDob = parseStrictIsoDate(rawPdfDob);
  const slot1Passport = normalizePassportCode(mainSlot?.extractedApplicant?.passportNo);
  const profExtractedPassport = normalizePassportCode(profile.extractedApplicant?.passportNo);
  const mainPassport = slot1Passport || profExtractedPassport;

  // Validate profile DOB syntax/plausibility even if PDF metadata wasn't parsed
  if (rawProfDob && !profDob) {
    blockers.push({
      field: 'dob',
      profileValue: rawProfDob,
      pdfValue: pdfDob || '—',
      reasonEn: `Invalid Date of Birth format (${rawProfDob}). Use YYYY-MM-DD.`,
      reasonBn: `জন্মতারিখের ফরম্যাট সঠিক নয় (${rawProfDob})। YYYY-MM-DD দিন।`,
      canAutoSyncFromPdf: Boolean(pdfDob && isPlausibleDob(pdfDob, nowMs)),
    });
  } else if (profDob && !isPlausibleDob(profDob, nowMs)) {
    blockers.push({
      field: 'dob',
      profileValue: profDob,
      pdfValue: pdfDob || '—',
      reasonEn: `Implausible Date of Birth (${profDob}) — cannot be in the future or over 120 years ago.`,
      reasonBn: `অসম্ভব জন্মতারিখ (${profDob}) — ভবিষ্যতের তারিখ বা ১২০ বছরের বেশি হতে পারবে না।`,
      canAutoSyncFromPdf: Boolean(pdfDob && isPlausibleDob(pdfDob, nowMs)),
    });
  }

  if (hasMainPdf && mainApplicant) {
    // 1. DOB cross-check against PDF #1
    if (pdfDob) {
      if (!isPlausibleDob(pdfDob, nowMs)) {
        blockers.push({
          field: 'dob',
          profileValue: profDob || '—',
          pdfValue: pdfDob,
          reasonEn: `PDF #1 Date of Birth (${pdfDob}) is invalid or in the future.`,
          reasonBn: `PDF #1-এর জন্মতারিখ (${pdfDob}) অবৈধ বা ভবিষ্যতের তারিখ।`,
          canAutoSyncFromPdf: false,
        });
      } else if (!profDob) {
        blockers.push({
          field: 'dob',
          profileValue: rawProfDob || '—',
          pdfValue: pdfDob,
          reasonEn: `Profile Date of Birth is missing while PDF #1 shows ${pdfDob}.`,
          reasonBn: `প্রোফাইলের জন্মতারিখ খালি, কিন্তু PDF #1-এ ${pdfDob} আছে।`,
          canAutoSyncFromPdf: true,
        });
      } else if (profDob !== pdfDob) {
        blockers.push({
          field: 'dob',
          profileValue: profDob,
          pdfValue: pdfDob,
          reasonEn: `Date of Birth mismatch: Profile has ${profDob} vs PDF #1 has ${pdfDob}.`,
          reasonBn: `জন্মতারিখ গরমিল: প্রোফাইলে ${profDob} কিন্তু PDF #1-এ ${pdfDob}।`,
          canAutoSyncFromPdf: true,
        });
      }
    }

    // 1b. Cross-check profile-level extractedApplicant DOB vs PDF #1 slot DOB
    const slot1Dob = parseStrictIsoDate(mainSlot?.extractedApplicant?.dateOfBirth);
    const topDob = parseStrictIsoDate(profile.extractedApplicant?.dateOfBirth);
    if (slot1Dob && topDob && slot1Dob !== topDob) {
      blockers.push({
        field: 'dob',
        profileValue: topDob,
        pdfValue: slot1Dob,
        reasonEn: `Stored applicant DOB (${topDob}) conflicts with PDF #1 (${slot1Dob}).`,
        reasonBn: `সংরক্ষিত আবেদনকারীর জন্মতারিখ (${topDob}) PDF #1-এর (${slot1Dob}) সাথে মিলছে না।`,
        canAutoSyncFromPdf: true,
      });
    }

    // 2. Passport strict validation & cross-checks
    const notePassMatch = (profile.portalUserNote || '').match(
      /passport(?:\s*(?:no\.?|number|#))?\s*[:#\-]\s*([A-Za-z0-9\-]{6,15})\b/i
    ) || (profile.portalUserNote || '').match(
      /\bpassport\s+([A-Za-z]{1,3}\d{6,9})\b/i
    );
    const rawNotePassport = notePassMatch ? normalizePassportCode(notePassMatch[1]) : '';
    const notePassport = isValidPassportFormat(rawNotePassport) ? rawNotePassport : '';

    if (mainPassport && !isValidPassportFormat(mainPassport)) {
      blockers.push({
        field: 'passport',
        profileValue: notePassport || '—',
        pdfValue: mainPassport,
        reasonEn: `PDF #1 passport number "${mainPassport}" failed strict format verification.`,
        reasonBn: `PDF #1-এর পাসপোর্ট নম্বর "${mainPassport}" সঠিক ফরম্যাটে নেই (৬–১৫ অক্ষর ও সংখ্যা)।`,
        canAutoSyncFromPdf: false,
      });
    } else if (mainPassport && notePassport && notePassport !== mainPassport) {
      blockers.push({
        field: 'passport',
        profileValue: notePassport,
        pdfValue: mainPassport,
        reasonEn: `Passport mismatch: Profile note has ${notePassport} vs PDF #1 has ${mainPassport}.`,
        reasonBn: `পাসপোর্ট গরমিল: প্রোফাইলের নোটে ${notePassport} কিন্তু PDF #1-এ ${mainPassport}।`,
        canAutoSyncFromPdf: true,
      });
    }

    // 2b. Cross-check profile-level extractedApplicant passport vs slot #1 passport
    if (slot1Passport && profExtractedPassport && slot1Passport !== profExtractedPassport) {
      blockers.push({
        field: 'passport',
        profileValue: profExtractedPassport,
        pdfValue: slot1Passport,
        reasonEn: `Stored passport (${profExtractedPassport}) conflicts with PDF #1 (${slot1Passport}).`,
        reasonBn: `সংরক্ষিত পাসপোর্ট (${profExtractedPassport}) PDF #1-এর (${slot1Passport}) সাথে মিলছে না।`,
        canAutoSyncFromPdf: true,
      });
    }
  }

  // 3. Family/additional PDF slots: strict passport format & duplicate-within-profile check
  const seenPassports = new Map<string, number>();
  if (mainPassport && isValidPassportFormat(mainPassport)) {
    seenPassports.set(mainPassport, 1);
  }
  for (const slot of webfiles.slice(1)) {
    if (!slot?.fileName && !slot?.fileId) continue;
    const extraPass = normalizePassportCode(slot.extractedApplicant?.passportNo);
    if (!extraPass) continue;
    const slotNum = slot.slotIndex + 1;
    if (!isValidPassportFormat(extraPass)) {
      blockers.push({
        field: 'passport',
        profileValue: `PDF #${slotNum}`,
        pdfValue: extraPass,
        reasonEn: `PDF #${slotNum} passport "${extraPass}" is invalid/malformed.`,
        reasonBn: `PDF #${slotNum}-এর পাসপোর্ট নম্বর "${extraPass}" সঠিক নয়।`,
        canAutoSyncFromPdf: false,
      });
      continue;
    }
    const existingSlotNum = seenPassports.get(extraPass);
    if (existingSlotNum !== undefined) {
      blockers.push({
        field: 'passport',
        profileValue: `PDF #${existingSlotNum}`,
        pdfValue: `${extraPass} (PDF #${slotNum})`,
        reasonEn: `Duplicate passport ${extraPass} detected in both PDF #${existingSlotNum} and PDF #${slotNum}.`,
        reasonBn: `একই পাসপোর্ট ${extraPass} PDF #${existingSlotNum} এবং PDF #${slotNum}-এ দুবার যুক্ত হয়েছে।`,
        canAutoSyncFromPdf: false,
      });
    } else {
      seenPassports.set(extraPass, slotNum);
    }
  }

  return {
    passed: blockers.length === 0,
    hasPdf: hasMainPdf,
    passport: mainPassport || null,
    dob: pdfDob || profDob || null,
    blockers,
  };
}

export function evaluateFailoverTrigger(params: {
  profile: ProfileSettings;
  liveTabStages: LiveTabStageInfo[];
  boundTabId?: number | null;
  smartRetry: SmartRetryConfig;
  serverHttpStatus?: number | null;
  serverLiveStatus?: string | null;
  completedCycle: boolean;
  nextCycle: number;
  nowMs?: number;
}): FailoverEvaluation {
  const {
    profile,
    liveTabStages,
    boundTabId,
    smartRetry,
    serverHttpStatus,
    serverLiveStatus,
    completedCycle,
    nextCycle,
    nowMs = Date.now(),
  } = params;

  if (profile.isDemo || profile.autoFailoverOnBlock === false) {
    return {shouldFailover: false, reason: null, detailEn: '', detailBn: ''};
  }

  // 1. Cloudflare / HTTP 403 / 429 / 503 block detection
  const blockHttp =
    serverHttpStatus === 403 || serverHttpStatus === 429 || serverHttpStatus === 503;
  const cfBusy = serverLiveStatus === 'cloudflare_or_busy';
  const cooldownActive = Boolean(smartRetry.cooldownUntil && smartRetry.cooldownUntil > nowMs);
  const blockSpike = (smartRetry.consecutiveBlocks || 0) >= 2;

  const matchingTab =
    typeof boundTabId === 'number'
      ? liveTabStages.find((t) => t.tabId === boundTabId)
      : liveTabStages.find((t) => t.profileId === profile.id);
  const tabScope = matchingTab ? [matchingTab] : liveTabStages;
  const cfBlockedTab = tabScope.find((st) => {
    const code = String(st.errorCode || '').toUpperCase();
    return (
      /(403|429|503|CF|CLOUDFLARE|BLOCK|RATE)/.test(code) ||
      (st.stage === 'error_recovery' && (st.retryCount || 0) >= 2)
    );
  });

  if (blockHttp || cfBusy || (cooldownActive && blockSpike) || cfBlockedTab) {
    if (cfBlockedTab && !/(403|429|503|CF|CLOUDFLARE|BLOCK|RATE)/i.test(String(cfBlockedTab.errorCode || '')) && !blockHttp && !cfBusy) {
      return {
        shouldFailover: true,
        reason: 'tab_error',
        detailEn: `Repeated tab errors (${cfBlockedTab.retryCount || 2}x${cfBlockedTab.errorCode ? `, ${cfBlockedTab.errorCode}` : ''})`,
        detailBn: `ট্যাবে বারবার ত্রুটি (${cfBlockedTab.retryCount || 2} বার${cfBlockedTab.errorCode ? `, ${cfBlockedTab.errorCode}` : ''})`,
      };
    }
    const label = serverHttpStatus
      ? `HTTP ${serverHttpStatus}`
      : cfBlockedTab?.errorCode || (cfBusy ? 'Cloudflare/Busy' : `${smartRetry.consecutiveBlocks}x block`);
    return {
      shouldFailover: true,
      reason: 'cloudflare_block',
      detailEn: `Cloudflare / rate-limit block (${label})`,
      detailBn: `ক্লাউডফ্লেয়ার / রেট-লিমিট ব্লক (${label})`,
    };
  }

  // 2. Empty cycles exhausted
  const maxCyclesBeforeFailover = Math.max(2, Math.min(8, Number(profile.maxAttemptsPerDate) || 3));
  if (completedCycle && nextCycle >= maxCyclesBeforeFailover) {
    return {
      shouldFailover: true,
      reason: 'empty_cycles',
      detailEn: `Completed ${nextCycle} empty date cycles`,
      detailBn: `${nextCycle} বার খালি ডেট চেক সাইকেল শেষ`,
    };
  }

  return {shouldFailover: false, reason: null, detailEn: '', detailBn: ''};
}

function getPriorityRank(profile: ProfileSettings): number {
  const tag = profile.priorityTag;
  if (tag && tag in PRIORITY_RANK) return PRIORITY_RANK[tag];
  const vc = String(profile.visaCategory || '').toLowerCase();
  if (vc.includes('medical')) return PRIORITY_RANK.medical;
  if (vc.includes('tourist')) return PRIORITY_RANK.tourist;
  return PRIORITY_RANK.normal;
}

export function selectNextFailoverCandidate(params: {
  currentProfileId: string;
  profiles: ProfileSettings[];
  profileStates: Record<string, RoundRobinState>;
  demoProfileId: string;
  recentFailoverCooldowns?: Record<string, number>;
  nowMs?: number;
  strictIdentityCheck?: (profile: ProfileSettings) => boolean;
}): {
  candidate: ProfileSettings | null;
  skippedForIdentity: ProfileSettings[];
  eligibleQueue: ProfileSettings[];
} {
  const {
    currentProfileId,
    profiles,
    profileStates,
    demoProfileId,
    recentFailoverCooldowns = {},
    nowMs = Date.now(),
    strictIdentityCheck = (p) => evaluateStrictPreUploadIdentity(p, nowMs).passed,
  } = params;

  const baseCandidates = profiles.filter((cand) => {
    if (cand.id === currentProfileId) return false;
    if (cand.isDemo || cand.id === demoProfileId) return false;
    if (!cand.preferredDates || cand.preferredDates.length === 0) return false;
    if (cand.lastConfirmed) return false;
    const st = profileStates[cand.id];
    if (st?.status === 'running' || st?.status === 'completed') return false;
    return true;
  });

  const skippedForIdentity: ProfileSettings[] = [];
  const verified: ProfileSettings[] = [];
  for (const cand of baseCandidates) {
    if (strictIdentityCheck(cand)) {
      verified.push(cand);
    } else {
      skippedForIdentity.push(cand);
    }
  }

  // Sort by priority tag (urgent -> medical -> family -> tourist -> normal), preserving list order inside same tier
  const sorted = [...verified].sort((a, b) => getPriorityRank(a) - getPriorityRank(b));

  // Prefer profiles NOT currently in recent-failover cooldown (avoids rapid ping-pong during blocks)
  const cooledDownFiltered = sorted.filter(
    (cand) => (recentFailoverCooldowns[cand.id] || 0) <= nowMs
  );
  const eligibleQueue = cooledDownFiltered.length > 0 ? cooledDownFiltered : sorted;

  return {
    candidate: eligibleQueue[0] || null,
    skippedForIdentity,
    eligibleQueue,
  };
}
