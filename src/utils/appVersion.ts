export const APP_BASE_NAME = 'Slot Master Pro';

/**
 * Initial baseline version before incremental updates began (0 -> 1 -> 2 -> 3 ...).
 */
export const INITIAL_APP_VERSION = '3.26.0';

/**
 * Current compiled build version. Each code release increments the patch digit:
 * 3.26.0 -> 3.26.1 -> 3.26.2 -> 3.26.3 ...
 */
export const BUILD_APP_VERSION = '3.26.12';

export const DEFAULT_RELEASE_NOTE_EN =
  'Version 3.26.12 update: Unified single version source across Web & Extension, pre-update smoke checks, live 5-step IVAC debugger with 1-click retry & visual button mapper, faster Android OTP polling, and compact Side Panel Mini-HUD mode.';

export const DEFAULT_RELEASE_NOTE_BN =
  'ভার্সন 3.26.12 আপডেট: ওয়েব ও এক্সটেনশনে একক ভার্সন সোর্স, আপডেটের আগে স্বয়ংক্রিয় স্মোক চেক, ৫-ধাপের লাইভ IVAC ডিবাগার ও ১-ক্লিক রিট্রাই, বাটন ম্যাপার পিকার, দ্রুত Android OTP সিঙ্ক এবং সাইড প্যানেলের জন্য কমপ্যাক্ট Mini-HUD মোড যুক্ত করা হয়েছে।';

export interface VersionChangelogEntry {
  version: string;
  titleEn: string;
  titleBn: string;
  itemsEn: string[];
  itemsBn: string[];
}

export const VERSION_CHANGELOGS: VersionChangelogEntry[] = [
  {
    version: '3.26.12',
    titleEn: 'Live Step Debugger, Visual Button Mapper, Mini-HUD & Unified Versioning',
    titleBn: 'লাইভ স্টেপ ডিবাগার, বাটন ম্যাপার, Mini-HUD ও একক ভার্সন সোর্স',
    itemsEn: [
      'Unified version source across extension manifest, popup, options, background, content script, PWA manifest & Android project',
      'Added server-side pre-update smoke checks verifying manifest, boot origin & JS syntax before every extension update',
      'Added 5-step live IVAC debugger with stuck-step sound alert, 1-click Retry Step & visual click-to-map button picker',
      'Hardened Confirm modal, Save & Continue, Date/Slot continue, and sped up Android OTP polling (1100ms / 650ms turbo)',
      'Added 1-click Mini-HUD compact cockpit mode inside Run Console for side-by-side Chrome Side Panel usage',
    ],
    itemsBn: [
      'ম্যানিফেস্ট, পপআপ, ব্যাকগ্রাউন্ড, কনটেন্ট স্ক্রিপ্ট, PWA ও Android প্রজেক্টে একক ভার্সন সোর্স চালু',
      'প্রতিটি আপডেটের আগে স্বয়ংক্রিয় স্মোক চেক (manifest, boot origin ও JS সিনট্যাক্স যাচাই)',
      '৫-ধাপের লাইভ IVAC ডিবাগার, আটকে গেলে সাউন্ড অ্যালার্ট, ১-ক্লিক রিট্রাই ও ভিজ্যুয়াল বাটন ম্যাপার পিকার',
      'Confirm পপআপ, Save & Continue, Date/Slot ক্লিক ও দ্রুত Android OTP পোলিং (1100ms / 650ms টার্বো)',
      'Chrome Side Panel-এর জন্য Run Console-এ ১-ক্লিক কমপ্যাক্ট Mini-HUD মোড',
    ],
  },
  {
    version: '3.26.11',
    titleEn: 'Zero-Error Chrome Extension Load (CORS Redirect Fix)',
    titleBn: 'এক্সটেনশন লোড CORS এরর স্থায়ী সমাধান',
    itemsEn: [
      'Switched all extension background & UI API fetches to redirect: manual so auth-bridge redirects never trigger CORS policy errors in chrome://extensions',
      'Cleanly converts proxy auth redirects into silent authRequired states with zero red console errors',
    ],
    itemsBn: [
      'এক্সটেনশনের ব্যাকগ্রাউন্ড ও UI-এর সব API কল redirect: manual করা হয়েছে যাতে chrome://extensions এ কোনো CORS এরর না আসে',
      'প্রক্সি সেশন না থাকলে এরর না দেখিয়ে নীরবে authRequired হ্যান্ডেল করে',
    ],
  },
  {
    version: '3.26.10',
    titleEn: 'Preview Reliability & Direct Extension Access',
    titleBn: 'Preview স্থায়িত্ব ও সরাসরি এক্সটেনশন অ্যাক্সেস',
    itemsEn: [
      'Disabled dev-mode service worker caching and auto-cleared stale dev workers so Preview always loads cleanly',
      'Added a 4-second auth safety guard so iframe Preview never hangs on the verification spinner',
      'Added always-visible Extension & Update buttons on both the Subscription/Login header and main dashboard toolbar',
    ],
    itemsBn: [
      'ডেভ Preview-তে পুরোনো সার্ভিস ওয়ার্কার ক্যাশ বন্ধ ও অটো-ক্লিয়ার করা হয়েছে যাতে Preview কখনো ফাঁকা না থাকে',
      'অথ ভেরিফিকেশন স্পিনার আটকে না থাকার জন্য ৪ সেকেন্ডের সেফটি গার্ড যুক্ত হয়েছে',
      'লগইন/সাবস্ক্রিপশন পেজ এবং ড্যাশবোর্ডের টপ বারে সরাসরি ১-ক্লিক "এক্সটেনশন" ও "আপডেট" বাটন দেখানো হয়েছে',
    ],
  },
  {
    version: '3.26.8',
    titleEn: 'Direct In-Extension 1-Click Update (Zero Save-to-Folder)',
    titleBn: 'এক্সটেনশনের ভেতরেই সরাসরি ১-ক্লিক আপডেট',
    itemsEn: [
      'Instant zero-folder live sync updates IVAC automation rules, date server & selectors directly inside Chrome Extension',
      'In-place engine updates attempt direct permission inside the extension without forcing folder browsing or ZIP downloads',
      'Dual-origin live rules sync (Live Dev + Shared) ensures the newest rules and features always apply immediately',
    ],
    itemsBn: [
      'ফোল্ডার বা ডাউনলোড ছাড়াই এক্সটেনশনের ভেতরে তাৎক্ষণিক লাইভ IVAC রুলস ও ডেট-সার্ভার আপডেট',
      'নতুন ভার্সন আলাদা ফোল্ডারে সেভ না হয়ে লিংক করা এক্সটেনশনেই ১-ক্লিকে ইন-প্লেস আপডেট ও অটো-রিলোড',
      'Live Dev ও Shared দুই সার্ভার থেকে সর্বশেষ রুলস ও ফিচার স্বয়ংক্রিয়ভাবে সিঙ্ক হয়',
    ],
  },
  {
    version: '3.26.7',
    titleEn: 'Guaranteed New-Feature Delivery & Anti-Downgrade Updater',
    titleBn: 'নতুন ফিচার নিশ্চিতকারী স্মার্ট ও অ্যান্টি-ডাউনগ্রেড আপডেটার',
    itemsEn: [
      'Updater now checks both live Dev and Shared servers simultaneously and always downloads the newest version',
      'Blocks accidental downgrades from stale preview snapshots and verifies manifest.json + ext-boot.js on disk',
      'Detects Chrome unpacked folder mismatch before reloading so you never reload an untouched old folder',
    ],
    itemsBn: [
      'আপডেটার এখন লাইভ Dev ও Shared দুই সার্ভার একসাথে চেক করে সবসময় সর্বশেষ নতুন ভার্সন ডাউনলোড করবে',
      'পুরোনো স্ন্যাপশট থেকে ভুলক্রমে ডাউনগ্রেড হওয়া আটকায় এবং ডিস্কে নতুন ফাইল ও manifest.json যাচাই করে',
      'Chrome অন্য ফোল্ডার থেকে লোড করা থাকলে রিলোডের আগেই সতর্কবার্তা দেখায় যাতে পুরোনো ফিচার না থেকে যায়',
    ],
  },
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
