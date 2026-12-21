import type {ProfileSettings} from '../types';

export type CookieHealthStatus = 'missing' | 'fresh' | 'expiring_soon' | 'expired';

export interface CookieHealthReport {
  status: CookieHealthStatus;
  count: number;
  expiresAt: number | null;
  remainingSec: number;
  hasSessionToken: boolean;
  labelEn: string;
  labelBn: string;
}

const DEFAULT_SESSION_FRESH_MS = 30 * 60 * 1000; // 30 min typical IVAC login session window
const EXPIRING_SOON_SEC = 5 * 60; // Warn when < 5 minutes left

export function formatRemainingDuration(sec: number, lang: 'en' | 'bn'): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const remSec = safe % 60;
  if (hrs > 0) {
    return lang === 'bn' ? `${hrs}ঘ ${mins}মি` : `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return lang === 'bn'
      ? `${mins}মি ${String(remSec).padStart(2, '0')}সে`
      : `${mins}m ${String(remSec).padStart(2, '0')}s`;
  }
  return lang === 'bn' ? `${remSec}সে` : `${remSec}s`;
}

export function analyzeProfileCookies(
  profile: Pick<ProfileSettings, 'cookieString' | 'cookieFormat' | 'cookieUpdatedAt'>,
  nowMs: number = Date.now()
): CookieHealthReport {
  const raw = (profile.cookieString || '').trim();
  if (!raw) {
    return {
      status: 'missing',
      count: 0,
      expiresAt: null,
      remainingSec: 0,
      hasSessionToken: false,
      labelEn: 'No session cookies',
      labelBn: 'সেশন কুকি নেই',
    };
  }

  let count = 0;
  let hasSessionToken = false;
  let earliestExplicitExpiryMs: number | null = null;

  const isAuthName = (name: string) =>
    /session|xsrf|csrf|token|auth|ivac|cf_clearance/i.test(name);

  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Object.entries(parsed).map(([name, value]) => ({name, value}));
      count = list.length;
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const name = String((item as {name?: unknown}).name || '');
        if (isAuthName(name)) hasSessionToken = true;
        const expRaw =
          (item as {expirationDate?: unknown; expires?: unknown}).expirationDate ??
          (item as {expires?: unknown}).expires;
        if (typeof expRaw === 'number' && Number.isFinite(expRaw) && expRaw > 0) {
          const expMs = expRaw > 1e12 ? expRaw : expRaw * 1000;
          // Prioritize expiry of session/auth cookies if present
          if (
            isAuthName(name) &&
            (earliestExplicitExpiryMs === null || expMs < earliestExplicitExpiryMs)
          ) {
            earliestExplicitExpiryMs = expMs;
          }
        }
      }
    } catch {
      count = 0;
    }
  } else if (raw.includes('\t')) {
    const lines = raw.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    count = lines.length;
    for (const line of lines) {
      const cols = line.split('\t');
      const name = cols[5] || '';
      if (isAuthName(name)) hasSessionToken = true;
      const expSec = Number(cols[4]);
      if (Number.isFinite(expSec) && expSec > 0 && isAuthName(name)) {
        const expMs = expSec * 1000;
        if (earliestExplicitExpiryMs === null || expMs < earliestExplicitExpiryMs) {
          earliestExplicitExpiryMs = expMs;
        }
      }
    }
  } else {
    const parts = raw.split(';').filter((p) => p.includes('='));
    count = parts.length;
    for (const part of parts) {
      const name = part.split('=')[0]?.trim() || '';
      if (isAuthName(name)) hasSessionToken = true;
    }
  }

  if (count === 0) {
    return {
      status: 'missing',
      count: 0,
      expiresAt: null,
      remainingSec: 0,
      hasSessionToken: false,
      labelEn: 'Invalid cookie format',
      labelBn: 'অবৈধ কুকি ফরম্যাট',
    };
  }

  const updatedMs = profile.cookieUpdatedAt ? Date.parse(profile.cookieUpdatedAt) : NaN;
  const fallbackExpiresAt = Number.isFinite(updatedMs)
    ? updatedMs + DEFAULT_SESSION_FRESH_MS
    : nowMs + DEFAULT_SESSION_FRESH_MS;

  // Use explicit auth-cookie expiry when reasonable (within 24h), else 30-min session window
  const expiresAt =
    earliestExplicitExpiryMs !== null && earliestExplicitExpiryMs < nowMs + 24 * 3600 * 1000
      ? earliestExplicitExpiryMs
      : fallbackExpiresAt;

  const remainingSec = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));

  if (remainingSec <= 0) {
    return {
      status: 'expired',
      count,
      expiresAt,
      remainingSec: 0,
      hasSessionToken,
      labelEn: 'Session expired — re-capture',
      labelBn: 'সেশন এক্সপায়ার — পুনরায় ক্যাপচার করুন',
    };
  }

  if (remainingSec <= EXPIRING_SOON_SEC) {
    return {
      status: 'expiring_soon',
      count,
      expiresAt,
      remainingSec,
      hasSessionToken,
      labelEn: `Expiring in ${formatRemainingDuration(remainingSec, 'en')}`,
      labelBn: `${formatRemainingDuration(remainingSec, 'bn')} বাকি (শীঘ্রই শেষ)`,
    };
  }

  return {
    status: 'fresh',
    count,
    expiresAt,
    remainingSec,
    hasSessionToken,
    labelEn: `Fresh · ${formatRemainingDuration(remainingSec, 'en')} left`,
    labelBn: `সচল · ${formatRemainingDuration(remainingSec, 'bn')} বাকি`,
  };
}
