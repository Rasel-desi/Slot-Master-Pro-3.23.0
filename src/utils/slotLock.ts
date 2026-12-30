export type PreferredTimeWindow = 'earliest' | 'morning' | 'midday' | 'afternoon' | 'any';

export interface SlotLockConfig {
  enabled: boolean;
  preferredTimeWindow: PreferredTimeWindow;
  collisionGuard: boolean;
  autoFocusPaymentTab: boolean;
  preserveSessionCookieOnLock: boolean;
  autoRetryPaymentLoad: boolean;
  paymentAutoRetryMax?: number;
  paymentAutoRetryDelaySec?: number;
  holdDurationSec: number;
}

export interface SlotLockClaim {
  slotKey: string;
  profileId: string;
  profileLabel: string;
  date: string;
  timeSlot: string;
  status: 'locking' | 'payment_locked';
  tabId?: number;
  paymentUrl?: string;
  claimedAt: number;
  expiresAt: number;
}

export interface SerializedSessionCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: string;
  expirationDate?: number;
}

export interface PaymentSessionRecoverySnapshot {
  id: string;
  profileId: string;
  profileLabel: string;
  date: string;
  timeSlot: string;
  provider: string;
  paymentUrl: string;
  tabId?: number;
  cookieCount: number;
  domains: string[];
  retryCount: number;
  maxRetries: number;
  lastErrorCode?: string;
  status: 'ready' | 'retrying' | 'completed';
  capturedAt: number;
  expiresAt: number;
  lastRetryAt?: number;
}

export const DEFAULT_SLOT_LOCK_CONFIG: SlotLockConfig = {
  enabled: true,
  preferredTimeWindow: 'earliest',
  collisionGuard: true,
  autoFocusPaymentTab: true,
  preserveSessionCookieOnLock: true,
  autoRetryPaymentLoad: true,
  paymentAutoRetryMax: 3,
  paymentAutoRetryDelaySec: 3,
  holdDurationSec: 300,
};

export function sanitizeSlotLockConfig(raw?: Partial<SlotLockConfig> | null): SlotLockConfig {
  const win = raw?.preferredTimeWindow;
  const validWin: PreferredTimeWindow =
    win === 'earliest' || win === 'morning' || win === 'midday' || win === 'afternoon' || win === 'any'
      ? win
      : 'earliest';
  const holdRaw = Number(raw?.holdDurationSec);
  const holdDurationSec = Number.isFinite(holdRaw)
    ? Math.max(60, Math.min(900, Math.round(holdRaw)))
    : DEFAULT_SLOT_LOCK_CONFIG.holdDurationSec;
  const retryMaxRaw = Number(raw?.paymentAutoRetryMax);
  const paymentAutoRetryMax = Number.isFinite(retryMaxRaw)
    ? Math.max(1, Math.min(10, Math.round(retryMaxRaw)))
    : 3;
  const retryDelayRaw = Number(raw?.paymentAutoRetryDelaySec);
  const paymentAutoRetryDelaySec = Number.isFinite(retryDelayRaw)
    ? Math.max(1, Math.min(15, Math.round(retryDelayRaw)))
    : 3;
  return {
    enabled: raw?.enabled !== false,
    preferredTimeWindow: validWin,
    collisionGuard: raw?.collisionGuard !== false,
    autoFocusPaymentTab: raw?.autoFocusPaymentTab !== false,
    preserveSessionCookieOnLock: raw?.preserveSessionCookieOnLock !== false,
    autoRetryPaymentLoad: raw?.autoRetryPaymentLoad !== false,
    paymentAutoRetryMax,
    paymentAutoRetryDelaySec,
    holdDurationSec,
  };
}

export function parseSlotStartMinutes(label: string): number {
  const m = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(String(label || ''));
  if (!m) return 24 * 60;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const mer = (m[3] || '').toLowerCase();
  if (mer === 'pm' && hh < 12) hh += 12;
  if (mer === 'am' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return 24 * 60;
  return hh * 60 + mm;
}

function isMinutesInWindow(mins: number, windowPref: PreferredTimeWindow): boolean {
  if (mins >= 24 * 60) return false;
  if (windowPref === 'morning') return mins >= 6 * 60 && mins < 12 * 60;
  if (windowPref === 'midday') return mins >= 12 * 60 && mins < 15 * 60;
  if (windowPref === 'afternoon') return mins >= 15 * 60 && mins <= 21 * 60;
  return true;
}

export function rankTimeSlotLabels(
  slots: string[],
  windowPref: PreferredTimeWindow = 'earliest'
): string[] {
  return slots
    .map((label, idx) => {
      const mins = parseSlotStartMinutes(label);
      const matchesWindow = isMinutesInWindow(mins, windowPref);
      return {label, idx, mins, matchesWindow};
    })
    .sort((a, b) => {
      if (windowPref !== 'any' && windowPref !== 'earliest') {
        if (a.matchesWindow !== b.matchesWindow) return a.matchesWindow ? -1 : 1;
      }
      if (a.mins !== b.mins) return a.mins - b.mins;
      return a.idx - b.idx;
    })
    .map((x) => x.label);
}

export function buildSlotLockKey(date: string, timeSlot?: string | null): string {
  const cleanDate = String(date || '').trim().toUpperCase().replace(/[^0-9A-Z\-]/g, '');
  const mins = parseSlotStartMinutes(String(timeSlot || ''));
  const cleanSlot = mins < 24 * 60 ? String(mins) : 'ANY';
  return `${cleanDate}|${cleanSlot}`;
}

export function pruneExpiredSlotLocks(
  claims: Record<string, SlotLockClaim>,
  nowMs: number = Date.now()
): Record<string, SlotLockClaim> {
  const next: Record<string, SlotLockClaim> = {};
  for (const [k, v] of Object.entries(claims || {})) {
    if (v && v.expiresAt > nowMs) {
      next[k] = v;
    }
  }
  return next;
}

/**
 * Atomic client-side single-flight slot claim to prevent two agency profiles/tabs
 * from colliding on the exact same date+time slot during concurrent slot drops.
 */
export function claimSlotLock(
  claims: Record<string, SlotLockClaim>,
  params: {
    profileId: string;
    profileLabel: string;
    date: string;
    timeSlot?: string;
    status?: 'locking' | 'payment_locked';
    tabId?: number;
    paymentUrl?: string;
    holdDurationSec?: number;
    collisionGuard?: boolean;
    nowMs?: number;
  }
): {
  granted: boolean;
  slotKey: string;
  claim: SlotLockClaim | null;
  conflictOwner: string | null;
  claims: Record<string, SlotLockClaim>;
} {
  const nowMs = params.nowMs ?? Date.now();
  const pruned = pruneExpiredSlotLocks(claims, nowMs);
  const slotKey = buildSlotLockKey(params.date, params.timeSlot);
  const existing = pruned[slotKey];

  if (
    params.collisionGuard !== false &&
    existing &&
    existing.profileId &&
    existing.profileId !== params.profileId
  ) {
    return {
      granted: false,
      slotKey,
      claim: existing,
      conflictOwner: existing.profileLabel || existing.profileId,
      claims: pruned,
    };
  }

  const ttlMs =
    params.status === 'payment_locked'
      ? Math.max(60, Math.min(900, Math.round(params.holdDurationSec || 300))) * 1000
      : 15_000;

  const claim: SlotLockClaim = {
    slotKey,
    profileId: params.profileId,
    profileLabel: params.profileLabel || params.profileId,
    date: params.date,
    timeSlot: params.timeSlot || 'Any Open Slot',
    status: params.status || 'locking',
    tabId: params.tabId ?? existing?.tabId,
    paymentUrl: params.paymentUrl || existing?.paymentUrl,
    claimedAt: existing && existing.profileId === params.profileId ? existing.claimedAt : nowMs,
    expiresAt: nowMs + ttlMs,
  };

  return {
    granted: true,
    slotKey,
    claim,
    conflictOwner: null,
    claims: {...pruned, [slotKey]: claim},
  };
}

function normalizeClaimDateKey(date: string): string {
  return String(date || '')
    .split('(')[0]
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z\-]/g, '');
}

/**
 * Checks whether any active claim across the user's own profiles/tabs already locks
 * the same date+time slot (or holds a wildcard ANY / payment_locked hold on that date).
 */
export function findConflictingSlotClaim(
  claims: Record<string, SlotLockClaim> | null | undefined,
  params: {
    profileId: string;
    date: string;
    timeSlot?: string;
    nowMs?: number;
  }
): SlotLockClaim | null {
  if (!claims || typeof claims !== 'object') return null;
  const nowMs = params.nowMs ?? Date.now();
  const targetProfileId = String(params.profileId || '');
  const targetDate = normalizeClaimDateKey(params.date);
  if (!targetDate) return null;
  const targetKey = buildSlotLockKey(targetDate, params.timeSlot);
  const targetIsWildcard = targetKey.endsWith('|ANY') || targetKey.endsWith('|PAY');

  for (const [k, c] of Object.entries(claims)) {
    if (!c || Number(c.expiresAt) <= nowMs) continue;
    if (!c.profileId || c.profileId === targetProfileId) continue;

    const claimKey = String(c.slotKey || k || '').toUpperCase();
    const claimDate = normalizeClaimDateKey(c.date || claimKey.split('|')[0] || '');
    if (claimKey === targetKey) return c;
    if (claimDate && claimDate === targetDate) {
      if (
        c.status === 'payment_locked' ||
        targetIsWildcard ||
        claimKey.endsWith('|ANY') ||
        claimKey.endsWith('|PAY')
      ) {
        return c;
      }
    }
  }
  return null;
}

export function releaseProfileSlotClaims(
  claims: Record<string, SlotLockClaim> | null | undefined,
  profileId: string,
  nowMs: number = Date.now()
): Record<string, SlotLockClaim> {
  const next: Record<string, SlotLockClaim> = {};
  const pid = String(profileId || '');
  for (const [k, v] of Object.entries(claims || {})) {
    if (!v || Number(v.expiresAt) <= nowMs) continue;
    if (pid && v.profileId === pid) continue;
    next[k] = v;
  }
  return next;
}

export function getSlotLockHoldRemainingSec(
  claim: Pick<SlotLockClaim, 'expiresAt'> | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!claim || !claim.expiresAt) return 0;
  return Math.max(0, Math.ceil((claim.expiresAt - nowMs) / 1000));
}

export function formatHoldCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function sanitizeSessionCookiesForBackup(
  rawCookies: Array<Partial<SerializedSessionCookie>>
): SerializedSessionCookie[] {
  const seen = new Set<string>();
  const out: SerializedSessionCookie[] = [];
  for (const c of rawCookies || []) {
    const name = String(c?.name || '').trim();
    const domain = String(c?.domain || '').trim();
    if (!name || !domain) continue;
    const path = String(c?.path || '/').trim() || '/';
    const key = `${domain.toLowerCase()}|${path}|${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name,
      value: String(c?.value ?? ''),
      domain,
      path,
      secure: c?.secure !== false,
      httpOnly: Boolean(c?.httpOnly),
      ...(c?.sameSite ? {sameSite: String(c.sameSite)} : {}),
      ...(typeof c?.expirationDate === 'number' && Number.isFinite(c.expirationDate)
        ? {expirationDate: c.expirationDate}
        : {}),
    });
  }
  return out;
}

export function formatCookiesAsHeader(cookies: SerializedSessionCookie[]): string {
  return cookies
    .filter((c) => c && c.name)
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

export function evaluatePaymentLoadRecovery(
  snapshot: PaymentSessionRecoverySnapshot | null | undefined,
  errorCode: string,
  nowMs: number = Date.now(),
  jitterFactor = 1
): {
  shouldRetry: boolean;
  nextRetryCount: number;
  delayMs: number;
  reasonEn: string;
  reasonBn: string;
} {
  if (!snapshot) {
    return {
      shouldRetry: false,
      nextRetryCount: 0,
      delayMs: 0,
      reasonEn: 'No saved payment session snapshot.',
      reasonBn: 'কোনো সংরক্ষিত পেমেন্ট সেশন কুকি নেই।',
    };
  }
  if (snapshot.status === 'completed') {
    return {
      shouldRetry: false,
      nextRetryCount: snapshot.retryCount,
      delayMs: 0,
      reasonEn: 'Payment already completed.',
      reasonBn: 'পেমেন্ট ইতোমধ্যে সম্পন্ন হয়েছে।',
    };
  }
  if (snapshot.expiresAt <= nowMs) {
    return {
      shouldRetry: false,
      nextRetryCount: snapshot.retryCount,
      delayMs: 0,
      reasonEn: 'Locked slot hold window has expired.',
      reasonBn: 'লক করা স্লটের হোল্ড সময় শেষ হয়ে গেছে।',
    };
  }
  const maxRetries = Math.max(1, snapshot.maxRetries || 5);
  if (snapshot.retryCount >= maxRetries) {
    return {
      shouldRetry: false,
      nextRetryCount: snapshot.retryCount,
      delayMs: 0,
      reasonEn: `Reached max ${maxRetries} payment session recovery retries — click Restore & Retry manually.`,
      reasonBn: `সর্বোচ্চ ${maxRetries} বার অটো-রিট্রাই শেষ — ম্যানুয়ালি কুকি রিস্টোর ও রিট্রাই বাটনে ক্লিক করুন।`,
    };
  }
  if (snapshot.lastRetryAt && nowMs - snapshot.lastRetryAt < 1800) {
    return {
      shouldRetry: false,
      nextRetryCount: snapshot.retryCount,
      delayMs: 1800,
      reasonEn: 'Waiting briefly before next payment recovery retry.',
      reasonBn: 'পরবর্তী পেমেন্ট রিকভারি রিট্রাইয়ের আগে অপেক্ষা করা হচ্ছে।',
    };
  }

  const nextRetryCount = snapshot.retryCount + 1;
  const baseMs = Math.min(4500, 1100 + (nextRetryCount - 1) * 750);
  const clampedJitter = Math.max(0.8, Math.min(1.25, jitterFactor));
  const delayMs = Math.round(baseMs * clampedJitter);
  const cleanCode = String(errorCode || 'LOAD_ERR').toUpperCase();

  return {
    shouldRetry: true,
    nextRetryCount,
    delayMs,
    reasonEn: `Payment page load error (${cleanCode}) — restoring ${snapshot.cookieCount} saved session cookie(s) and retrying #${nextRetryCount}/${maxRetries}.`,
    reasonBn: `পেমেন্ট পেজ লোড ত্রুটি (${cleanCode}) — সংরক্ষিত ${snapshot.cookieCount}টি সেশন কুকি রিস্টোর করে রিট্রাই #${nextRetryCount}/${maxRetries} চালানো হচ্ছে।`,
  };
}
