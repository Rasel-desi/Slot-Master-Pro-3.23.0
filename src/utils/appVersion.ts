export const APP_BASE_NAME = 'Slot Master Pro';

/**
 * Initial baseline version before incremental updates began (0 -> 1 -> 2 -> 3 ...).
 */
export const INITIAL_APP_VERSION = '3.26.0';

/**
 * Current compiled build version. Each code release increments the patch digit:
 * 3.26.0 -> 3.26.1 -> 3.26.2 -> 3.26.3 ...
 */
export const BUILD_APP_VERSION = '3.26.6';

export const DEFAULT_RELEASE_NOTE_EN =
  'Version 3.26.6 update: Live logged-in panel status in the main titlebar, jitter-free 1-click Extension Updater with Chrome Side Panel full-tab handoff, automatic build version numbering on every update, plus MAIN-world IVAC Confirm modal click and Auto PDF Upload fixes.';

export const DEFAULT_RELEASE_NOTE_BN =
  'ভার্সন 3.26.6 আপডেট: ড্যাশবোর্ডের মেইন টাইটেলবারে লগইনকৃত প্যানেল স্ট্যাটাস, নড়াচড়ামুক্ত ১-ক্লিক এক্সটেনশন আপডেটার, প্রতি আপডেটে অটো ভার্সন পরিবর্তন এবং IVAC Confirm পপআপ ও অটো PDF আপলোড ফিক্স যুক্ত হয়েছে।';

export interface VersionChangelogEntry {
  version: string;
  titleEn: string;
  titleBn: string;
  itemsEn: string[];
  itemsBn: string[];
}

export const VERSION_CHANGELOGS: VersionChangelogEntry[] = [
  {
    version: '3.26.6',
    titleEn: 'Titlebar Panel Status, Stable Updater & Auto PDF Upload',
    titleBn: 'টাইটেলবার প্যানেল স্ট্যাটাস, স্থির আপডেটার ও অটো PDF আপলোড',
    itemsEn: [
      'Live logged-in panel & account status badge directly in the main dashboard titlebar',
      'Zero-jitter Extension Updater modal with Chrome Side Panel full-tab handoff & dual-origin fallback',
      'Automatic 4-part version number bump on every update across titlebar and Chrome Extensions',
      'MAIN-world IVAC "Confirm to continue" modal click and native Auto PDF Upload support',
    ],
    itemsBn: [
      'ড্যাশবোর্ডের মেইন টাইটেলবারে লগইনকৃত অ্যাডমিন/ইউজার প্যানেল ও অ্যাকাউন্ট স্ট্যাটাস প্রদর্শন',
      'নড়াচড়ামুক্ত এক্সটেনশন আপডেটার ও Chrome Side Panel থেকে অটো ফুল-ট্যাব আপডেট সুবিধা',
      'প্রতিবার আপডেট হলেই টাইটেলবার ও Chrome এক্সটেনশনে স্বয়ংক্রিয় নতুন ভার্সন নম্বর',
      'IVAC Confirm to continue পপআপ ও অটো PDF আপলোড সমস্যার স্থায়ী সমাধান',
    ],
  },
  {
    version: '3.26.5',
    titleEn: 'Encrypted Cloud Vault, Receipts & Speed Controls',
    titleBn: 'এনক্রিপ্টেড ক্লাউড ভল্ট, রিসিট ও দ্রুত কন্ট্রোল',
    itemsEn: [
      'Passphrase-encrypted Multi-PC Cloud Vault Sync for sensitive credentials and cookies',
      'Per-profile live Cloud/Local sync status indicators with 1-click sync and cloud removal',
      'Local Booking History with 1-click printable client receipts and CSV export',
      'Run Console quick Sound Mute toggle, expanded Alt+ shortcuts, and smooth status animations',
      'Dedicated Shortcut Keys sub-menu in Admin Panel and compact header version indicator',
    ],
    itemsBn: [
      'মাস্টার পাসওয়ার্ড দিয়ে এনক্রিপ্টেড মাল্টি-পিসি ক্লাউড ভল্ট সিঙ্ক',
      'প্রতিটি প্রোফাইলে লাইভ ক্লাউড/লোকাল সিঙ্ক স্ট্যাটাস ও ১-ক্লিক সিঙ্ক/রিমুভ কন্ট্রোল',
      'লোকাল বুকিং হিস্ট্রি, ১-ক্লিক প্রিন্ট ক্লায়েন্ট রিসিট ও CSV এক্সপোর্ট',
      'রান কনসোলে দ্রুত সাউন্ড মিউট, নতুন Alt+ শর্টকাট এবং স্মুথ স্ট্যাটাস অ্যানিমেশন',
      'অ্যাডমিন প্যানেলে আলাদা শর্টকাট কী সাব-মেনু ও টাইটেলবারে ভার্সন প্রদর্শন',
    ],
  },
  {
    version: '3.26.4',
    titleEn: 'Multi-PC Cloud Profile Sync',
    titleBn: 'মাল্টি-পিসি ক্লাউড প্রোফাইল সিঙ্ক',
    itemsEn: [
      'Real-time cloud synchronization for applicant profiles across multiple PCs',
      'Automatic conflict-safe profile pull and push controls from the main toolbar',
    ],
    itemsBn: [
      'একাধিক পিসিতে অ্যাপ্লিক্যান্ট প্রোফাইলের রিয়েল-টাইম ক্লাউড সিঙ্ক',
      'মেইন টুলবার থেকেই প্রোফাইল পুশ ও পুল কন্ট্রোল সুবিধা',
    ],
  },
  {
    version: '3.26.3',
    titleEn: 'Extension Live Updater & OTP Relay',
    titleBn: 'এক্সটেনশন লাইভ আপডেটার ও OTP রিলে',
    itemsEn: [
      'Direct unpacked Chrome Extension folder updater with file verification',
      'Universal copyable Android OTP webhook bar across all panels',
    ],
    itemsBn: [
      'আনপ্যাকড ক্রোম এক্সটেনশন ফোল্ডারে সরাসরি আপডেট ও ফাইল ভেরিফিকেশন',
      'সব প্যানেলে ইউনিভার্সাল Android OTP ওয়েবহুক লিংক বার',
    ],
  },
];

export function parseReleaseNotePoints(rawNote: string): string[] {
  const cleaned = rawNote.trim();
  if (!cleaned) return [];
  const lines = cleaned
    .split(/\r?\n|•|;/)
    .map((segment) => segment.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);
  return lines.length > 1 ? lines : [cleaned];
}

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
