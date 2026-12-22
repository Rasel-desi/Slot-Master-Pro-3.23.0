export const APP_BASE_NAME = 'Slot Master Pro';

/**
 * Initial baseline version before incremental updates began (0 -> 1 -> 2 -> 3 ...).
 */
export const INITIAL_APP_VERSION = '3.26.0';

/**
 * Current compiled build version. Each code release increments the patch digit:
 * 3.26.0 -> 3.26.1 -> 3.26.2 -> 3.26.3 ...
 */
export const BUILD_APP_VERSION = '3.26.1';

export const DEFAULT_RELEASE_NOTE_EN =
  'Version 3.26.1 update: Sequential auto-versioning (0 → 1 → 2 → 3), live update notifications across all panels, and bordered Admin Control Center cards.';

export const DEFAULT_RELEASE_NOTE_BN =
  'ভার্সন 3.26.1 আপডেট: ধারাবাহিক ভার্সন নম্বর সিস্টেম (০ → ১ → ২ → ৩), প্রতিটি প্যানেলে লাইভ আপডেট নোটিফিকেশন এবং অ্যাডমিন কন্ট্রোল সেন্টারের বর্ডার্ড কার্ড যুক্ত হয়েছে।';

const LAST_SEEN_VERSION_KEY = 'smp_last_seen_app_version_v1';
const SEMVER_REGEX = /^\d+\.\d+\.\d+$/;

export function isValidSemver(version: unknown): version is string {
  return typeof version === 'string' && SEMVER_REGEX.test(version.trim());
}

export function sanitizeSemver(version: unknown, fallback = BUILD_APP_VERSION): string {
  if (isValidSemver(version)) {
    return version.trim();
  }
  return fallback;
}

export function parseSemver(version: string): [number, number, number] {
  const clean = sanitizeSemver(version, INITIAL_APP_VERSION);
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

export function compareSemver(a: string, b: string): number {
  const [aMaj, aMin, aPatch] = parseSemver(a);
  const [bMaj, bMin, bPatch] = parseSemver(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPatch !== bPatch) return aPatch > bPatch ? 1 : -1;
  return 0;
}

/**
 * Increments the patch digit sequentially: 3.26.0 -> 3.26.1 -> 3.26.2 -> 3.26.3 ...
 */
export function incrementPatchVersion(version: string): string {
  const [maj, min, patch] = parseSemver(version);
  return `${maj}.${min}.${patch + 1}`;
}

export function resolveHighestVersion(
  ...candidates: Array<string | null | undefined>
): string {
  let highest = BUILD_APP_VERSION;
  for (const candidate of candidates) {
    if (isValidSemver(candidate) && compareSemver(candidate, highest) > 0) {
      highest = candidate.trim();
    }
  }
  return highest;
}

export function formatBrandTitle(version = BUILD_APP_VERSION): string {
  return `${APP_BASE_NAME} ${sanitizeSemver(version)}`;
}

export function getLastSeenAppVersion(): string {
  try {
    const stored = window.localStorage.getItem(LAST_SEEN_VERSION_KEY);
    if (isValidSemver(stored)) {
      return stored.trim();
    }
  } catch {
    // Ignore storage access errors
  }
  // Default to INITIAL_APP_VERSION (3.26.0) so users updating from 3.26.0 see the 3.26.1 notification
  return INITIAL_APP_VERSION;
}

export function saveLastSeenAppVersion(version: string): void {
  try {
    if (isValidSemver(version)) {
      window.localStorage.setItem(LAST_SEEN_VERSION_KEY, version.trim());
    }
  } catch {
    // Ignore storage access errors
  }
}
