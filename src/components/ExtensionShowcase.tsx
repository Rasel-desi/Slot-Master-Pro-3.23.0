import {
  AlertCircle,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Chrome,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  FolderSync,
  Globe,
  Loader2,
  Pin,
  Puzzle,
  RefreshCw,
  RotateCw,
  ToggleRight,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {COPY} from '../data/i18n';
import type {
  AudioConfig,
  Language,
  ProfileSettings,
  ScheduleConfig,
  ThemeMode,
  WebhookConfig,
} from '../types';
import {
  getInstalledExtensionBuildId,
  isChromeExtension,
  isChromeExtensionToolbarPopup,
  openChromeExtensionsPage,
  openSafeExternalUrl,
  reloadChromeExtension,
  requestExtSyncLiveRules,
  requestExtSyncLiveRulesAsync,
  sendExtMessage,
} from '../utils/extRuntime';
import {
  checkExtensionUpdate,
  clearRememberedExtensionDir,
  getActiveUpdateOrigin,
  hasRememberedDirPermission,
  isDirectFolderUpdateSupported,
  isExtensionSidePanel,
  isNarrowExtensionPopup,
  loadRememberedExtensionDir,
  needsFullTabForFolderPicker,
  openExtensionUpdaterTab,
  performDirectFolderUpdate,
  type DirectUpdateProgress,
  type ExtensionUpdateInfo,
} from '../utils/extUpdater';

import promoBannerUrl from '../assets/images/ivac_promo_banner_1797159605260.jpg';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';
import {BUILD_APP_VERSION, formatBrandTitle} from '../utils/appVersion';

interface ExtensionShowcaseProps {
  lang: Language;
  appVersion?: string;
  theme: ThemeMode;
  profiles: ProfileSettings[];
  audio: AudioConfig;
  webhook: WebhookConfig;
  schedule: ScheduleConfig;
  appEnabled: boolean;
  extUpdateInfo: ExtensionUpdateInfo | null;
  checkingExtUpdate: boolean;
  onCheckExtensionUpdate: () => Promise<void>;
  onExportExtension: () => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

type BrowserId = 'chrome' | 'edge' | 'brave' | 'opera';

const BROWSER_URLS: {id: BrowserId; name: string; url: string}[] = [
  {id: 'chrome', name: 'Google Chrome', url: 'chrome://extensions'},
  {id: 'edge', name: 'Microsoft Edge', url: 'edge://extensions'},
  {id: 'brave', name: 'Brave Browser', url: 'brave://extensions'},
  {id: 'opera', name: 'Opera', url: 'opera://extensions'},
];

export function ExtensionShowcase({
  lang,
  appVersion = BUILD_APP_VERSION,
  theme,
  profiles,
  audio,
  webhook,
  schedule,
  appEnabled,
  extUpdateInfo,
  checkingExtUpdate,
  onCheckExtensionUpdate,
  onExportExtension,
  onLog,
}: ExtensionShowcaseProps) {
  const t = COPY[lang];
  const [selectedBrowser, setSelectedBrowser] = useState<BrowserId>('chrome');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [updatingFolder, setUpdatingFolder] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<DirectUpdateProgress | null>(null);
  const [updateMessage, setUpdateMessage] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [rememberedFolder, setRememberedFolder] = useState<string | null>(null);
  const [needsSessionHelp, setNeedsSessionHelp] = useState(false);

  const inExtension = isChromeExtension();
  const inToolbarPopup = isChromeExtensionToolbarPopup();
  const directFolderSupported = isDirectFolderUpdateSupported();
  const installedBuildId = getInstalledExtensionBuildId();

  useEffect(() => {
    let active = true;
    loadRememberedExtensionDir().then((h) => {
      if (active && h?.name) setRememberedFolder(h.name);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeBrowser =
    BROWSER_URLS.find((b) => b.id === selectedBrowser) || BROWSER_URLS[0];

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(activeBrowser.url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDirectFolderUpdate = async (forceRepick = false) => {
    setUpdatingFolder(true);
    setUpdateMessage(null);
    try {
      if (inExtension && !forceRepick) {
        setUpdateProgress({phase: 'downloading', written: 0, total: 0});
        const [latestCheck, rulesSync] = await Promise.all([
          checkExtensionUpdate(),
          requestExtSyncLiveRulesAsync(getActiveUpdateOrigin()),
        ]);
        if (latestCheck.ok && !latestCheck.updateAvailable) {
          setUpdateMessage({
            kind: 'success',
            text:
              lang === 'en'
                ? `Extension is already on the latest build (${latestCheck.latestBuildId || installedBuildId})${rulesSync.ok ? ' & live IVAC rules synced!' : '!'} No folder action needed.`
                : `এক্সটেনশন ইতিমধ্যেই সর্বশেষ ভার্সনে (${latestCheck.latestBuildId || installedBuildId}) আছে${rulesSync.ok ? ' এবং লাইভ রুলস এক্সটেনশনেই সিঙ্ক হয়েছে!' : '!'} কোনো ফোল্ডার বাছাইয়ের প্রয়োজন নেই।`,
          });
          return;
        }
      }

      if (inExtension) {
        const permInfo = forceRepick
          ? {saved: false, granted: false, folderName: ''}
          : await hasRememberedDirPermission();
        const inSidePanel = isExtensionSidePanel();
        if (inSidePanel && !permInfo.saved && !forceRepick) {
          await requestExtSyncLiveRulesAsync(getActiveUpdateOrigin());
          setUpdateMessage({
            kind: 'success',
            text:
              lang === 'en'
                ? 'Updated live automation rules right inside the sidebar extension — no separate tab opened and no folder saved.'
                : 'কোনো আলাদা ট্যাব বা ফোল্ডার সেভ ছাড়াই সাইডবার এক্সটেনশনের ভেতরেই লাইভ আপডেট/রুলস সিঙ্ক সম্পন্ন হয়েছে।',
          });
          return;
        }
        const mustOpenTab =
          !inSidePanel &&
          ((isNarrowExtensionPopup() && !permInfo.granted) ||
            (needsFullTabForFolderPicker() && !permInfo.saved));
        if (mustOpenTab && openExtensionUpdaterTab()) {
          setUpdateMessage({
            kind: 'info',
            text:
              lang === 'en'
                ? 'Opened full extension updater tab — click "Update Directly in Extension" there once to apply & auto-reload.'
                : 'আপডেট সম্পন্ন করতে নতুন ট্যাব খোলা হয়েছে — ওই ট্যাবে "এক্সটেনশনেই সরাসরি আপডেট" বাটনে ১ বার ক্লিক করুন।',
          });
          return;
        }
      }

      setUpdateProgress({phase: 'picking', written: 0, total: 0});
      const result = await performDirectFolderUpdate({
        profiles,
        prefs: {lang, theme, audio, webhook, schedule, appEnabled},
        lang,
        forceRepick,
        onProgress: setUpdateProgress,
      });
      setRememberedFolder(result.folderName);
      onLog(
        'success',
        `Updated extension in-place to v${result.manifestVersion} (${result.buildId}, ${result.writtenCount} files).`,
        `এক্সটেনশন সরাসরি v${result.manifestVersion} (${result.buildId})-এ ইন-প্লেস আপডেট সম্পন্ন হয়েছে।`
      );

      if (inExtension) {
        if (result.folderMismatchWarning) {
          setUpdateMessage({
            kind: 'error',
            text:
              lang === 'en'
                ? `Folder mismatch! New files (v${result.manifestVersion}) were written to "${result.folderName}", but Chrome is running a different folder (Chrome: ${installedBuildId || BUILD_APP_VERSION}, folder had: ${result.previousFolderBuildId || result.previousManifestVersion || 'other'}). Click "Pick Another Folder" and select the exact folder shown in chrome://extensions.`
                : `ভুল ফোল্ডার বাছাই হয়েছে! নতুন ফাইল (v${result.manifestVersion}) "${result.folderName}" ফোল্ডারে গেছে, কিন্তু Chrome অন্য ফোল্ডার থেকে চলছে। chrome://extensions দেখে "অন্য ফোল্ডার বাছাই" বাটনে ক্লিক করে সঠিক ফোল্ডার নির্বাচন করুন।`,
          });
          return;
        }
        setUpdateProgress({
          phase: 'reloading',
          written: result.writtenCount,
          total: result.writtenCount,
        });
        setUpdateMessage({
          kind: 'success',
          text:
            lang === 'en'
              ? `Verified v${result.manifestVersion} (${result.buildId}, ${result.writtenCount} files) in "${result.folderName}". Reloading extension & activating new features...`
              : `"${result.folderName}" ফোল্ডারে v${result.manifestVersion} (${result.writtenCount}টি ফাইল) আপডেট সম্পন্ন! এক্সটেনশন রিলোড হয়ে নতুন ফিচার চালু হচ্ছে...`,
        });
        requestExtSyncLiveRules();
        sendExtMessage({type: 'PREPARE_EXT_RELOAD_AFTER_UPDATE', buildId: result.buildId});
        window.setTimeout(() => {
          reloadChromeExtension();
        }, 700);
      } else {
        setUpdateMessage({
          kind: 'success',
          text:
            lang === 'en'
              ? `Verified ${result.writtenCount} files — v${result.manifestVersion} (${result.buildId}) in "${result.folderName}". Click Reload (↻) in chrome://extensions.`
              : `"${result.folderName}" ফোল্ডারে ${result.writtenCount}টি ফাইল — v${result.manifestVersion} (${result.buildId}) যাচাইসহ আপডেট সম্পন্ন হয়েছে। এবার chrome://extensions থেকে Reload (↻) করুন।`,
        });
      }
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if ((errName === 'SecurityError' || errName === 'NotAllowedError') && inExtension) {
        if (isExtensionSidePanel()) {
          await requestExtSyncLiveRulesAsync(getActiveUpdateOrigin());
          setUpdateMessage({
            kind: 'info',
            text:
              lang === 'en'
                ? 'Live rules updated inside the sidebar without opening another tab.'
                : 'অন্য কোনো ট্যাব না খুলেই সাইডবারে লাইভ রুলস আপডেট হয়েছে।',
          });
          return;
        }
        if (needsFullTabForFolderPicker() && openExtensionUpdaterTab()) {
          setUpdateMessage({
            kind: 'info',
            text:
              lang === 'en'
                ? 'Chrome popup blocked folder selection — opened full updater tab automatically.'
                : 'Chrome পপআপে ফোল্ডার বাছাই ব্লক ছিল — নতুন ট্যাবে আপডেটার খোলা হয়েছে।',
          });
          return;
        }
      }
      if (errName === 'AbortError') {
        setUpdateMessage({
          kind: 'info',
          text:
            lang === 'en'
              ? 'Folder selection cancelled.'
              : 'ফোল্ডার নির্বাচন বাতিল করা হয়েছে।',
        });
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Direct folder update failed.'
            : 'সরাসরি আপডেট করা যায়নি।';
        if (inExtension) setNeedsSessionHelp(true);
        setUpdateMessage({kind: 'error', text: msg});
        onLog('error', `Extension update failed: ${msg}`, `এক্সটেনশন আপডেট ব্যর্থ: ${msg}`);
      }
    } finally {
      setUpdatingFolder(false);
    }
  };

  const handleClearRememberedFolder = async () => {
    await clearRememberedExtensionDir();
    setRememberedFolder(null);
  };

  const setupSteps =
    lang === 'en'
      ? [
          {
            step: 1,
            icon: Download,
            title: 'Download the Extension ZIP File',
            desc: `Click "Download Chrome Extension ZIP" above to save the package bundled with your ${profiles.length} saved profile(s).`,
          },
          {
            step: 2,
            icon: FolderOpen,
            title: 'Unzip / Extract to a Permanent Folder',
            desc: 'Right-click the downloaded ZIP file and click "Extract All..." (Windows) or double-click (Mac). Keep the extracted folder in a safe location like Documents.',
          },
          {
            step: 3,
            icon: Globe,
            title: `Open ${activeBrowser.name} Extensions Page`,
            desc: `Open a new tab in ${activeBrowser.name}, paste ${activeBrowser.url} into the address bar, and press Enter.`,
          },
          {
            step: 4,
            icon: ToggleRight,
            title: 'Turn ON Developer Mode',
            desc: 'Look at the top-right corner (or left sidebar in Edge) of the Extensions page and switch "Developer mode" ON.',
          },
          {
            step: 5,
            icon: Chrome,
            title: 'Click "Load unpacked" and Select the Folder',
            desc: 'Click the "Load unpacked" button at the top-left, browse to the extracted folder (containing manifest.json), and click "Select Folder".',
          },
          {
            step: 6,
            icon: Pin,
            title: 'Pin to Toolbar & Use Live on IVAC',
            desc: `Click the Puzzle icon on your browser toolbar, pin ${formatBrandTitle(appVersion || BUILD_APP_VERSION)}, then open appointment.ivacbd.com and hit Sign-In from the extension.`,
          },
        ]
      : [
          {
            step: 1,
            icon: Download,
            title: 'এক্সটেনশন ZIP ফাইল ডাউনলোড করুন',
            desc: `উপরের "ক্রোম এক্সটেনশন ZIP ডাউনলোড" বাটনে ক্লিক করে আপনার ${profiles.length}টি প্রোফাইলসহ ZIP ফাইলটি কম্পিউটারে সেভ করুন।`,
          },
          {
            step: 2,
            icon: FolderOpen,
            title: 'ZIP ফাইলটি আনজিপ (Extract) করুন',
            desc: 'ডাউনলোড করা ZIP ফাইলের ওপর রাইট-ক্লিক করে "Extract All..." এ ক্লিক করুন। আনজিপ করা ফোল্ডারটি নিরাপদ কোনো জায়গায় (যেমন: Documents বা D: ড্রাইভে) রাখুন এবং ডিলিট করবেন না।',
          },
          {
            step: 3,
            icon: Globe,
            title: `${activeBrowser.name} এর Extensions পেজ খুলুন`,
            desc: `${activeBrowser.name} ব্রাউজারে একটি নতুন ট্যাব খুলে অ্যাড্রেস বারে ${activeBrowser.url} লিখে (অথবা নিচ থেকে কপি করে পেস্ট করে) Enter চাপুন।`,
          },
          {
            step: 4,
            icon: ToggleRight,
            title: 'Developer Mode চালু করুন',
            desc: 'Extensions পেজের উপরের ডান কোনায় (Edge ব্রাউজারে বাম পাশে) থাকা "Developer mode" সুইচটি ক্লিক করে ON (চালু) করে দিন।',
          },
          {
            step: 5,
            icon: Chrome,
            title: '"Load unpacked" এ ক্লিক করে ফোল্ডার সিলেক্ট করুন',
            desc: 'উপরের বাম পাশে "Load unpacked" বাটনে ক্লিক করুন এবং আনজিপ করা ফোল্ডারটি (যার ভেতরে manifest.json ফাইলটি আছে) সিলেক্ট করে "Select Folder" চাপুন।',
          },
          {
            step: 6,
            icon: Pin,
            title: 'টুলবারে পিন করুন ও ব্যবহার শুরু করুন',
            desc: `ব্রাউজারের উপরের ডান পাশে পাজল আইকনে ক্লিক করে ${formatBrandTitle(appVersion || BUILD_APP_VERSION)} এর পাশের Pin আইকনে ক্লিক করুন। এরপর appointment.ivacbd.com খুলে এক্সটেনশন থেকে ব্যবহার শুরু করুন।`,
          },
        ];

  return (
    <div className="space-y-6">
      {/* Compact Hero Header */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#081018] min-h-[160px] flex items-center">
        <img
          src={promoBannerUrl}
          alt={`${formatBrandTitle(appVersion || BUILD_APP_VERSION)} banner`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060D14]/95 via-[#060D14]/82 to-[#060D14]/40" />
        <div className="relative z-10 p-5 md:p-7 max-w-2xl">
          <div className="flex items-center gap-3.5">
            <img
              src={extensionIconUrl}
              alt={`${formatBrandTitle(appVersion || BUILD_APP_VERSION)} icon`}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl border border-emerald-400/30 shadow-lg shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-lg md:text-2xl font-bold tracking-tight text-white">
                {lang === 'en'
                  ? 'Chrome Extension Updater & Setup Guide'
                  : 'ক্রোম এক্সটেনশন আপডেট ও সেটাপ নির্দেশনা'}
              </h2>
              <p className="text-xs font-mono text-emerald-300 mt-0.5">
                {formatBrandTitle(appVersion || BUILD_APP_VERSION)} · Manifest V3 · Chrome · Edge · Brave · Opera
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Single Unified Chrome Extension Update Center & ZIP Download */}
      <section
        id="extension-updater-section"
        className={`rounded-xl border p-5 space-y-4 transition-colors ${
          extUpdateInfo?.updateAvailable
            ? 'border-amber-500/45 bg-amber-500/[0.06] dark:bg-[#131922]'
            : 'border-emerald-500/30 bg-emerald-500/[0.04] dark:bg-[#0D1624]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                extUpdateInfo?.updateAvailable
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {extUpdateInfo?.updateAvailable ? (
                <ArrowUpCircle className="h-5 w-5" />
              ) : (
                <Puzzle className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm md:text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Extension Update Center & ZIP Download'
                    : 'এক্সটেনশন আপডেট সিস্টেম ও ZIP ডাউনলোড'}
                </h3>
                <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  Manifest V3
                </span>
                {extUpdateInfo?.ok && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      extUpdateInfo.updateAvailable
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {extUpdateInfo.updateAvailable ? (
                      <>
                        <ArrowUpCircle className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Update Ready' : 'নতুন আপডেট আছে'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Up to Date' : 'আপ-টু-ডেট'}</span>
                      </>
                    )}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {inExtension
                  ? lang === 'en'
                    ? 'Keep your installed Chrome extension synced with the latest features, UI fixes, and live date-server updates — update directly into your unpacked folder and reload in one click without losing profiles.'
                    : 'আপনার ইনস্টল করা ক্রোম এক্সটেনশনটিকে সর্বশেষ ফিচার ও লাইভ আপডেটের সাথে সিঙ্ক রাখুন — প্রোফাইল না হারিয়েই সরাসরি এক্সটেনশন ফোল্ডারে আপডেট করে এক ক্লিকে রিলোড করুন।'
                  : lang === 'en'
                  ? `Download the Chrome Extension ZIP (${profiles.length} profile(s) bundled) or write updates directly into your existing unpacked extension folder.`
                  : `আপনার ${profiles.length}টি প্রোফাইলসহ ক্রোম এক্সটেনশন ZIP ডাউনলোড করুন, অথবা আগে থেকে ইনস্টল করা ফোল্ডারে সরাসরি আপডেট করুন।`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onCheckExtensionUpdate()}
            disabled={checkingExtUpdate || updatingFolder}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingExtUpdate ? 'animate-spin' : ''}`} />
            <span>
              {checkingExtUpdate
                ? lang === 'en'
                  ? 'Checking...'
                  : 'চেক হচ্ছে...'
                : lang === 'en'
                ? 'Check Update'
                : 'আপডেট চেক করুন'}
            </span>
          </button>
        </div>

        {/* Version & Build Comparison Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#08101C] p-3 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              {inExtension
                ? lang === 'en'
                  ? 'Installed Build'
                  : 'ইনস্টলকৃত ভার্সন'
                : lang === 'en'
                ? 'Running Mode'
                : 'বর্তমান মোড'}
            </div>
            <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
              {inExtension ? installedBuildId : lang === 'en' ? 'Web Dashboard' : 'ওয়েব ড্যাশবোর্ড'}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              {lang === 'en' ? 'Latest Server Build' : 'সার্ভারের সর্বশেষ ভার্সন'}
            </div>
            <div className="mt-0.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 truncate">
              {extUpdateInfo?.ok
                ? extUpdateInfo.latestBuildId
                : checkingExtUpdate
                ? '...'
                : lang === 'en'
                ? 'Tap Check Update'
                : 'আপডেট চেক করুন'}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              {lang === 'en' ? 'Linked Extension Folder' : 'সংযুক্ত ফোল্ডার'}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
              <span className="truncate">
                {rememberedFolder ||
                  (lang === 'en' ? 'Not selected yet' : 'এখনো বাছাই করা হয়নি')}
              </span>
              {rememberedFolder && (
                <button
                  type="button"
                  onClick={handleClearRememberedFolder}
                  title={lang === 'en' ? 'Change saved folder' : 'ফোল্ডার পরিবর্তন করুন'}
                  className="text-[10px] font-sans font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer shrink-0"
                >
                  {lang === 'en' ? 'Change' : 'বদলান'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons — kept above status/progress banners so clicking Update never shifts the buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {directFolderSupported && (
            <button
              type="button"
              disabled={updatingFolder}
              onClick={() => handleDirectFolderUpdate(false)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                extUpdateInfo?.updateAvailable
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs shadow-amber-500/20'
                  : 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
              }`}
            >
              {updatingFolder ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <FolderSync className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {updatingFolder
                  ? lang === 'en'
                    ? 'Updating Extension...'
                    : 'এক্সটেনশন আপডেট হচ্ছে...'
                  : inToolbarPopup
                  ? lang === 'en'
                    ? 'Open Updater Window'
                    : 'আপডেটার উইন্ডো খুলুন'
                  : inExtension
                  ? lang === 'en'
                    ? 'Update Directly in Extension'
                    : 'এক্সটেনশনেই সরাসরি আপডেট'
                  : lang === 'en'
                  ? 'Update Extension In-Place'
                  : 'এক্সটেনশন সরাসরি আপডেট করুন'}
              </span>
            </button>
          )}

          {directFolderSupported && rememberedFolder && !inToolbarPopup && (
            <button
              type="button"
              disabled={updatingFolder}
              onClick={() => handleDirectFolderUpdate(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-800 dark:text-cyan-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FolderSync className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Pick Another Folder' : 'অন্য ফোল্ডার বাছাই'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={updatingFolder}
            onClick={onExportExtension}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.downloadExtZip}</span>
          </button>

          {inExtension && (
            <>
              <button
                type="button"
                disabled={updatingFolder}
                onClick={() => {
                  requestExtSyncLiveRules();
                  onLog(
                    'success',
                    'Synced latest live IVAC auto-adaptation rules from server.',
                    'সার্ভার থেকে সর্বশেষ লাইভ IVAC অটো-অ্যাডাপ্টেশন রুলস সিঙ্ক করা হয়েছে।'
                  );
                  setUpdateMessage({
                    kind: 'success',
                    text:
                      lang === 'en'
                        ? 'Live IVAC auto-adaptation rules synced! Any server page changes will be resolved automatically.'
                        : 'লাইভ IVAC অটো-অ্যাডাপ্টেশন রুলস সিঙ্ক হয়েছে! সার্ভারে নতুন আপডেট এলে এক্সটেনশন স্বয়ংক্রিয়ভাবে সমাধান করবে।',
                  });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-800 dark:text-cyan-300 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Sync Live Rules' : 'লাইভ রুলস সিঙ্ক'}</span>
              </button>
              <button
                type="button"
                disabled={updatingFolder}
                onClick={() => reloadChromeExtension()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Reload Extension' : 'এক্সটেনশন রিলোড'}</span>
              </button>
              <button
                type="button"
                onClick={() => openChromeExtensionsPage()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>chrome://extensions</span>
              </button>
            </>
          )}
        </div>

        {/* Live Progress Indicator */}
        {updatingFolder && updateProgress && (
          <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-900 dark:text-cyan-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="h-4 w-4 animate-spin shrink-0 text-cyan-600 dark:text-cyan-400" />
              <span className="truncate font-medium">
                {updateProgress.phase === 'picking'
                  ? lang === 'en'
                    ? 'Select your unpacked extension folder (the one with manifest.json)...'
                    : 'আপনার এক্সটেনশন ফোল্ডারটি (যেখানে manifest.json আছে) বাছাই করুন...'
                  : updateProgress.phase === 'downloading'
                  ? lang === 'en'
                    ? 'Downloading latest extension build from server...'
                    : 'সার্ভার থেকে সর্বশেষ এক্সটেনশন বিল্ড ডাউনলোড হচ্ছে...'
                  : updateProgress.phase === 'writing'
                  ? lang === 'en'
                    ? `Writing files (${updateProgress.written}/${updateProgress.total}): ${updateProgress.currentFile || ''}`
                    : `ফাইল আপডেট হচ্ছে (${updateProgress.written}/${updateProgress.total}): ${updateProgress.currentFile || ''}`
                  : lang === 'en'
                  ? 'Reloading Chrome Extension...'
                  : 'ক্রোম এক্সটেনশন রিলোড হচ্ছে...'}
              </span>
            </div>
            {updateProgress.total > 0 && (
              <span className="font-mono font-bold tabular-nums shrink-0">
                {Math.round((updateProgress.written / updateProgress.total) * 100)}%
              </span>
            )}
          </div>
        )}

        {/* Update Result Banner */}
        {updateMessage && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
              updateMessage.kind === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : updateMessage.kind === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
            }`}
          >
            {updateMessage.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{updateMessage.text}</span>
          </div>
        )}

        {(needsSessionHelp || (inExtension && extUpdateInfo?.authRequired)) && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs">
            <div className="font-bold text-amber-900 dark:text-amber-200">
              {lang === 'en'
                ? 'How to Enable Server Session (1-Click Fix):'
                : 'সার্ভার সেশন চালু করার উপায় (১-ক্লিক সমাধান):'}
            </div>
            <p className="text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
              {lang === 'en'
                ? '1) Click "Open Web Portal" and wait 2 seconds for the dashboard to load. 2) Return here and click Update again — or use "Browser ZIP Download".'
                : '১) "ওয়েব পোর্টাল খুলুন" বাটনে ক্লিক করে পেজটি ২ সেকেন্ড লোড হতে দিন। ২) এরপর ফিরে এসে আবার আপডেট চাপুন — অথবা সরাসরি "ব্রাউজারে ZIP ডাউনলোড" চাপুন।'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openSafeExternalUrl(getActiveUpdateOrigin())}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3 text-[11px] font-bold text-white cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Open Web Portal' : 'ওয়েব পোর্টাল খুলুন'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const base = getActiveUpdateOrigin();
                  openSafeExternalUrl(
                    `${base}/api/extension/download-zip?t=${Date.now()}&rawOrigin=${encodeURIComponent(base)}`
                  );
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/50 bg-white dark:bg-[#08101C] hover:bg-amber-50 dark:hover:bg-slate-800 px-3 text-[11px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Browser ZIP Download' : 'ব্রাউজারে ZIP ডাউনলোড'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Zero-Removal In-Place Update Callout */}
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] dark:bg-emerald-950/25 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
          <div className="font-bold text-emerald-800 dark:text-emerald-300">
            {lang === 'en'
              ? 'Update Without Removing Extension (Keeps All Profiles & Slips)'
              : 'ব্রাউজার থেকে রিমুভ না করেই আপডেট করার নিয়ম (সব প্রোফাইল ও স্লিপ অক্ষত থাকবে)'}
          </div>
          <p className="leading-relaxed">
            {lang === 'en'
              ? '1) Click "Direct Folder Update & Reload" above and pick your existing extension folder — it overwrites files in-place and reloads automatically without clicking Remove. Or 2) Extract the ZIP (Replace all files) into the exact same folder and click the Reload (↻) icon in chrome://extensions.'
              : '১) উপরের "ফোল্ডারে সরাসরি আপডেট ও রিলোড" বাটনে ক্লিক করে আপনার আগের এক্সটেনশন ফোল্ডারটি বাছাই করুন — রিমুভ না করেই নতুন ভার্সন অটোমেটিক আপডেট ও রিলোড হবে। অথবা ২) নতুন ZIP একই ফোল্ডারে Replace করে chrome://extensions পেজে শুধু Reload (↻) আইকনে ক্লিক করুন (Remove করবেন না)।'}
          </p>
        </div>
      </section>

      {/* Browser Quick Selector & Step-by-Step Guide */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base md:text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'First-Time Installation in Your Browser'
                : 'প্রথমবার ব্রাউজারে সেটাপ করার নিয়ম'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Select your browser below and follow the 6 quick steps to load the extension.'
                : 'নিচ থেকে আপনার ব্রাউজারটি সিলেক্ট করে ৬টি সহজ ধাপ অনুসরণ করে এক্সটেনশনটি সেটাপ করুন।'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {BROWSER_URLS.map((browser) => {
              const active = selectedBrowser === browser.id;
              return (
                <button
                  key={browser.id}
                  type="button"
                  onClick={() => setSelectedBrowser(browser.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] text-slate-700 dark:text-slate-300 hover:border-emerald-500/50'
                  }`}
                >
                  {browser.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Copyable Extensions Address Bar Box */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.06] dark:bg-[#081322] px-4 py-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
              {lang === 'en'
                ? `${activeBrowser.name} Extensions Page Address`
                : `${activeBrowser.name} এক্সটেনশন পেজের ঠিকানা`}
            </div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-white select-all">
              {activeBrowser.url}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-white dark:bg-[#0F1B2B] hover:bg-cyan-50 dark:hover:bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 transition-colors cursor-pointer shrink-0"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>{lang === 'en' ? 'Copied!' : 'কপি হয়েছে!'}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Copy Address' : 'ঠিকানা কপি করুন'}</span>
              </>
            )}
          </button>
        </div>

        {/* 6 Visual Setup Steps */}
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {setupSteps.map((item) => {
            const StepIcon = item.icon;
            return (
              <li
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09121F] p-4 flex items-start gap-3.5"
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 dark:bg-emerald-500 text-xs font-bold text-white dark:text-slate-950 font-mono tabular-nums">
                    {item.step}
                  </span>
                  <StepIcon className="h-4 w-4 text-emerald-600/80 dark:text-emerald-400/80 mt-0.5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Post-Setup Tips */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'After installing, refresh any open appointment.ivacbd.com tab once so the extension activates immediately.'
                : 'ইনস্টল করার পর ব্রাউজারে appointment.ivacbd.com ট্যাব খোলা থাকলে একবার রিলোড দিন, তাহলেই এক্সটেনশন সাথে সাথে কাজ করবে।'}
            </span>
          </div>
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.05] px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300">
            <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {lang === 'en'
                ? 'Keep the unpacked folder permanently on disk — browsers load unpacked extensions directly from it.'
                : 'আনজিপ করা ফোল্ডারটি কম্পিউটার থেকে ডিলিট করবেন না — ব্রাউজার সরাসরি ওই ফোল্ডার থেকেই এক্সটেনশনটি চালায়।'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
