import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderSync,
  Loader2,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {Language, ProfileSettings} from '../types';
import {
  checkExtensionUpdate,
  ExtensionUpdateFetchError,
  fetchLatestExtensionZipBlob,
  getActiveUpdateOrigin,
  hasRememberedDirPermission,
  isDirectFolderUpdateSupported,
  loadRememberedExtensionDir,
  needsFullTabForFolderPicker,
  openExtensionUpdaterTab,
  performDirectFolderUpdate,
  type DirectUpdateProgress,
  type ExtensionUpdateInfo,
} from '../utils/extUpdater';
import {
  getInstalledExtensionBuildId,
  isChromeExtension,
  openChromeExtensionsPage,
  openSafeExternalUrl,
  reloadChromeExtension,
  requestExtSyncLiveRules,
  sendExtMessage,
} from '../utils/extRuntime';
import {BUILD_APP_VERSION} from '../utils/appVersion';

interface ExtensionQuickUpdaterModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  profiles?: ProfileSettings[];
  prefs?: Record<string, unknown>;
  initialUpdateInfo?: ExtensionUpdateInfo | null;
  onUpdateInfoChange?: (info: ExtensionUpdateInfo) => void;
  onLog?: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

export function ExtensionQuickUpdaterModal({
  open,
  onClose,
  lang,
  profiles = [],
  prefs,
  initialUpdateInfo = null,
  onUpdateInfoChange,
  onLog,
}: ExtensionQuickUpdaterModalProps) {
  const [updateInfo, setUpdateInfo] = useState<ExtensionUpdateInfo | null>(initialUpdateInfo);
  const [checking, setChecking] = useState(false);
  const [updatingFolder, setUpdatingFolder] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [progress, setProgress] = useState<DirectUpdateProgress | null>(null);
  const [rememberedFolder, setRememberedFolder] = useState<string | null>(null);
  const [needsPortalSession, setNeedsPortalSession] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const inExtension = isChromeExtension();
  const directSupported = isDirectFolderUpdateSupported();
  const installedBuildId = getInstalledExtensionBuildId() || BUILD_APP_VERSION;
  const onUpdateInfoChangeRef = useRef(onUpdateInfoChange);
  onUpdateInfoChangeRef.current = onUpdateInfoChange;

  useEffect(() => {
    if (initialUpdateInfo) {
      setUpdateInfo(initialUpdateInfo);
    }
  }, [initialUpdateInfo]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setStatusMsg(null);
    setNeedsPortalSession(false);
    loadRememberedExtensionDir().then((h) => {
      if (active && h?.name) setRememberedFolder(h.name);
    });
    setChecking(true);
    checkExtensionUpdate()
      .then((info) => {
        if (!active) return;
        setUpdateInfo(info);
        setNeedsPortalSession(Boolean(info.authRequired));
        onUpdateInfoChangeRef.current?.(info);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  // Automatically re-check when returning from the Web Portal tab so session cookie refresh clears instantly
  useEffect(() => {
    if (!open || !needsPortalSession) return;
    let cancelled = false;
    const onFocus = () => {
      checkExtensionUpdate().then((info) => {
        if (cancelled) return;
        setUpdateInfo(info);
        setNeedsPortalSession(Boolean(info.authRequired));
        onUpdateInfoChangeRef.current?.(info);
        if (info.ok) {
          setStatusMsg({
            kind: 'success',
            text:
              lang === 'en'
                ? `Connected! Latest build (${info.latestBuildId}) is ready — click Direct Update below.`
                : `সংযোগ সফল! সর্বশেষ বিল্ড (${info.latestBuildId}) প্রস্তুত — নিচের সরাসরি আপডেট বাটনে ক্লিক করুন।`,
          });
        }
      });
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, [open, needsPortalSession, lang]);

  if (!open) return null;

  const handleCheckNow = async () => {
    setChecking(true);
    setStatusMsg(null);
    try {
      const info = await checkExtensionUpdate();
      setUpdateInfo(info);
      setNeedsPortalSession(Boolean(info.authRequired));
      onUpdateInfoChange?.(info);
      if (!info.ok) {
        setStatusMsg({
          kind: 'error',
          text: info.authRequired
            ? lang === 'en'
              ? 'Chrome needs an active Web Portal session before fetching updates. Click "Open Web Portal" below, wait 2 seconds, then retry.'
              : 'আপডেট আনতে Chrome-এ ওয়েব পোর্টাল সেশন চালু থাকা দরকার। নিচের "ওয়েব পোর্টাল খুলুন" বাটনে ক্লিক করে ২ সেকেন্ড পর আবার চেষ্টা করুন।'
            : info.error ||
              (lang === 'en'
                ? 'Could not reach update server. Check internet connection.'
                : 'আপডেট সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করুন।'),
        });
      } else if (info.updateAvailable) {
        setStatusMsg({
          kind: 'info',
          text:
            lang === 'en'
              ? `New update ready (${info.latestBuildId}). Click "Update & Reload" below — no need to remove the extension.`
              : `নতুন আপডেট প্রস্তুত (${info.latestBuildId})। নিচের "সরাসরি আপডেট ও রিলোড" বাটনে ক্লিক করুন — এক্সটেনশন রিমুভ করতে হবে না।`,
        });
      } else {
        setStatusMsg({
          kind: 'success',
          text:
            lang === 'en'
              ? `You are on the latest build (${info.latestBuildId || installedBuildId}). You can still run Direct Update anytime to refresh files in-place.`
              : `আপনি সর্বশেষ ভার্সনে (${info.latestBuildId || installedBuildId}) আছেন। চাইলে যেকোনো সময় নিচে থেকে সরাসরি রি-আপডেট করতে পারবেন।`,
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDirectFolderUpdate = async (forceRepick = false) => {
    // In Chrome Extension Side Panel or Toolbar Popup, showDirectoryPicker & requestPermission are blocked or dismissed.
    // Automatically open the full extension updater tab whenever a folder pick or permission prompt is required.
    if (inExtension && needsFullTabForFolderPicker()) {
      const permInfo = forceRepick
        ? {saved: false, granted: false, folderName: ''}
        : await hasRememberedDirPermission();
      if (!permInfo.granted) {
        if (openExtensionUpdaterTab()) {
          setStatusMsg({
            kind: 'info',
            text:
              lang === 'en'
                ? 'Opened full extension updater tab — click "1-Click Update" there to choose your folder and auto-reload.'
                : 'ফোল্ডার বাছাই ও অটো-রিলোডের জন্য নতুন ট্যাবে এক্সটেনশন আপডেটার খোলা হয়েছে — ওই ট্যাবে "সরাসরি আপডেট" চাপুন।',
          });
          return;
        }
      }
    }

    setUpdatingFolder(true);
    setStatusMsg(null);
    setProgress({phase: 'picking', written: 0, total: 0});
    try {
      const result = await performDirectFolderUpdate({
        profiles,
        prefs,
        lang,
        forceRepick,
        onProgress: setProgress,
      });
      setRememberedFolder(result.folderName);
      onLog?.(
        'success',
        `Updated ${result.writtenCount} extension files (${result.buildId}) in-place inside "${result.folderName}".`,
        `"${result.folderName}" ফোল্ডারে এক্সটেনশনের ${result.writtenCount}টি ফাইল (${result.buildId}) রিমুভ ছাড়াই আপডেট সম্পন্ন হয়েছে।`
      );

      if (inExtension) {
        setStatusMsg({
          kind: 'success',
          text:
            lang === 'en'
              ? `Updated ${result.writtenCount} files (${result.buildId}) in "${result.folderName}"! Reloading extension & activating new features...`
              : `"${result.folderName}" ফোল্ডারে ${result.writtenCount}টি ফাইল (${result.buildId}) আপডেট সম্পন্ন! এক্সটেনশন অটো-রিলোড হয়ে নতুন ফিচার চালু হচ্ছে...`,
        });
        setProgress({phase: 'reloading', written: result.writtenCount, total: result.writtenCount});
        requestExtSyncLiveRules();
        sendExtMessage({type: 'PREPARE_EXT_RELOAD_AFTER_UPDATE', buildId: result.buildId});
        window.setTimeout(() => {
          reloadChromeExtension();
        }, 700);
      } else {
        setStatusMsg({
          kind: 'success',
          text:
            lang === 'en'
              ? `Updated ${result.writtenCount} files (${result.buildId}) inside "${result.folderName}". Open chrome://extensions and click Reload (↻) — do NOT click Remove.`
              : `"${result.folderName}" ফোল্ডারে ${result.writtenCount}টি ফাইল (${result.buildId}) আপডেট হয়েছে। chrome://extensions থেকে শুধু রিলোড (↻) চাপুন — রিমুভ করবেন না।`,
        });
      }
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if ((errName === 'SecurityError' || errName === 'NotAllowedError') && inExtension && needsFullTabForFolderPicker()) {
        if (openExtensionUpdaterTab()) {
          setStatusMsg({
            kind: 'info',
            text:
              lang === 'en'
                ? 'Chrome Side Panel blocked the folder picker — opened full updater tab automatically. Click Update there.'
                : 'Chrome Side Panel-এ ফোল্ডার বাছাই ব্লক ছিল — নতুন ট্যাবে আপডেটার খোলা হয়েছে। ওই ট্যাবে আপডেট চাপুন।',
          });
          return;
        }
      }
      if (errName === 'AbortError') {
        setStatusMsg({
          kind: 'info',
          text:
            lang === 'en'
              ? 'Folder selection cancelled.'
              : 'ফোল্ডার বাছাই বাতিল করা হয়েছে।',
        });
      } else {
        const isAuthOrFetchErr =
          (err instanceof ExtensionUpdateFetchError &&
            (err.code === 'PREVIEW_AUTH_REQUIRED' || err.code === 'NETWORK_ERROR')) ||
          (err instanceof Error && /failed to fetch/i.test(err.message));
        if (isAuthOrFetchErr) {
          setNeedsPortalSession(true);
        }
        const msg =
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Direct folder update failed.'
            : 'ফোল্ডারে সরাসরি আপডেট ব্যর্থ হয়েছে।';
        setStatusMsg({kind: 'error', text: msg});
        onLog?.('error', msg, msg);
      }
    } finally {
      setUpdatingFolder(false);
      setProgress(null);
    }
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setStatusMsg(null);
    try {
      const {blob, fileName, buildId} = await fetchLatestExtensionZipBlob(profiles, prefs, lang);
      setNeedsPortalSession(false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMsg({
        kind: 'success',
        text:
          lang === 'en'
            ? `Downloaded ${fileName} (${buildId}). Extract & Replace All into your existing extension folder, then click Reload (↻) in chrome://extensions — never click Remove.`
            : `${fileName} (${buildId}) ডাউনলোড হয়েছে। একই পুরোনো এক্সটেনশন ফোল্ডারে Extract (Replace All) করে chrome://extensions থেকে রিলোড (↻) চাপুন — রিমুভ করবেন না।`,
      });
    } catch (err) {
      const isAuthOrFetchErr =
        (err instanceof ExtensionUpdateFetchError &&
          (err.code === 'PREVIEW_AUTH_REQUIRED' || err.code === 'NETWORK_ERROR')) ||
        (err instanceof Error && /failed to fetch/i.test(err.message));
      if (isAuthOrFetchErr) {
        setNeedsPortalSession(true);
      }
      setStatusMsg({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Could not download update ZIP.'
            : 'আপডেট ZIP ডাউনলোড করা যায়নি।',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleOpenWebPortalSession = () => {
    openSafeExternalUrl(getActiveUpdateOrigin());
    setStatusMsg({
      kind: 'info',
      text:
        lang === 'en'
          ? 'Web Portal opened. Wait 2 seconds for it to load, then switch back — update check will refresh automatically.'
          : 'ওয়েব পোর্টাল খোলা হয়েছে। পেজটি ২ সেকেন্ড লোড হওয়ার পর এই ট্যাবে ফিরে আসুন — আপডেট স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।',
    });
  };

  const handleBrowserDirectZipDownload = () => {
    const base = getActiveUpdateOrigin();
    openSafeExternalUrl(`${base}/api/extension/download-zip?t=${Date.now()}`);
    setStatusMsg({
      kind: 'info',
      text:
        lang === 'en'
          ? 'Direct ZIP download started in Chrome tab. Extract & Replace All into your existing folder, then click Reload (↻) in chrome://extensions.'
          : 'Chrome ট্যাবে সরাসরি ZIP ডাউনলোড শুরু হয়েছে। পুরোনো ফোল্ডারে Extract (Replace All) করে chrome://extensions থেকে রিলোড (↻) চাপুন।',
    });
  };

  const handleSyncRules = () => {
    requestExtSyncLiveRules();
    setStatusMsg({
      kind: 'success',
      text:
        lang === 'en'
          ? 'Live IVAC auto-adaptation rules synced! No reload needed.'
          : 'লাইভ IVAC অটো-রুলস সিঙ্ক সম্পন্ন হয়েছে! রিলোড ছাড়াই কাজ করবে।',
    });
    onLog?.(
      'success',
      'Synced latest live IVAC auto-adaptation rules from server.',
      'সার্ভার থেকে সর্বশেষ লাইভ IVAC রুলস সিঙ্ক করা হয়েছে।'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/65 px-3 pt-8 pb-6 sm:px-4 sm:pt-14"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Update Extension Without Removing' : 'রিমুভ ছাড়াই এক্সটেনশন আপডেট'}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1524] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3 bg-slate-50/80 dark:bg-[#08101C]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400">
              <ArrowUpCircle className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                {lang === 'en'
                  ? 'Update Extension (No Removal)'
                  : 'এক্সটেনশন আপডেট (রিমুভ ছাড়াই)'}
              </h3>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'en'
                  ? 'All saved profiles, OTP codes & slips stay 100% safe'
                  : 'আপনার সব সেভ করা প্রোফাইল, OTP ও স্লিপ নিরাপদ থাকবে'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : 'বন্ধ করুন'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body — Action buttons stay anchored in fixed position above feedback slot so clicking Update never shifts layout */}
        <div className="p-4 space-y-3">
          {/* Build Status Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] p-3 flex items-center justify-between gap-2 text-[11px]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'en' ? 'Installed Build:' : 'বর্তমান বিল্ড:'}{' '}
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                  {installedBuildId}
                </span>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'en' ? 'Latest Server:' : 'সর্বশেষ সার্ভার:'}{' '}
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {updateInfo?.latestBuildId
                    ? updateInfo.latestBuildId
                    : checking
                    ? lang === 'en'
                      ? 'Checking...'
                      : 'চেক হচ্ছে...'
                    : `v${BUILD_APP_VERSION}`}
                </span>
              </div>
              <div className="text-[10px] text-cyan-700 dark:text-cyan-300 truncate min-h-[14px]">
                {rememberedFolder ? (
                  <>
                    {lang === 'en' ? 'Saved Folder:' : 'সেভ করা ফোল্ডার:'}{' '}
                    <span className="font-mono font-semibold">{rememberedFolder}</span>
                  </>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500">
                    {lang === 'en' ? 'Folder: Not linked yet' : 'ফোল্ডার: এখনো বাছাই করা হয়নি'}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={checking || updatingFolder}
              onClick={handleCheckNow}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              <span>{lang === 'en' ? 'Check' : 'চেক'}</span>
            </button>
          </div>

          {/* Primary In-Place Update Actions — Fixed position above progress/status so clicks never bounce */}
          <div className="space-y-2">
            {directSupported && (
              <button
                type="button"
                disabled={updatingFolder || downloadingZip}
                onClick={() => void handleDirectFolderUpdate(false)}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 text-xs font-bold text-white shadow-sm cursor-pointer transition-colors"
              >
                {updatingFolder ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                ) : (
                  <FolderSync className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">
                  {rememberedFolder
                    ? lang === 'en'
                      ? `1-Click Update "${rememberedFolder}" & Reload`
                      : `১-ক্লিক আপডেট ও রিলোড (${rememberedFolder})`
                    : lang === 'en'
                    ? 'Direct Folder Update & Auto-Reload (No Removal)'
                    : 'ফোল্ডারে সরাসরি আপডেট ও অটো-রিলোড (রিমুভ ছাড়াই)'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              {directSupported && rememberedFolder && (
                <button
                  type="button"
                  disabled={updatingFolder || downloadingZip}
                  onClick={() => void handleDirectFolderUpdate(true)}
                  className="h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 cursor-pointer disabled:opacity-50"
                >
                  <FolderSync className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? 'Change Folder' : 'ফোল্ডার বদলান'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={updatingFolder || downloadingZip}
                onClick={() => void handleDownloadZip()}
                className={`${
                  directSupported && rememberedFolder ? '' : 'col-span-2'
                } h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50`}
              >
                {downloadingZip ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {lang === 'en' ? 'Download Update ZIP' : 'আপডেট ZIP ডাউনলোড'}
                </span>
              </button>
            </div>
          </div>

          {/* Stable Feedback Area BELOW Buttons (Progress Bar / Status / Session Recovery) */}
          {updatingFolder && progress && (
            <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-cyan-900 dark:text-cyan-200">
                <span className="flex items-center gap-1.5 truncate font-semibold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span className="truncate">
                    {progress.phase === 'picking'
                      ? lang === 'en'
                        ? 'Select your unpacked extension folder...'
                        : 'আপনার এক্সটেনশন ফোল্ডারটি বাছাই করুন...'
                      : progress.phase === 'downloading'
                      ? lang === 'en'
                        ? 'Downloading latest extension build...'
                        : 'নতুন বিল্ড ডাউনলোড হচ্ছে...'
                      : progress.phase === 'writing'
                      ? lang === 'en'
                        ? `Updating files (${progress.written}/${progress.total})...`
                        : `ফাইল আপডেট হচ্ছে (${progress.written}/${progress.total})...`
                      : lang === 'en'
                      ? 'Reloading extension...'
                      : 'এক্সটেনশন রিলোড হচ্ছে...'}
                  </span>
                </span>
                {progress.total > 0 && (
                  <span className="font-mono text-[11px] font-bold tabular-nums shrink-0">
                    {Math.round((progress.written / progress.total) * 100)}%
                  </span>
                )}
              </div>
              {progress.total > 0 && (
                <div className="h-1.5 w-full rounded-full bg-cyan-950/20 dark:bg-cyan-950 overflow-hidden">
                  <div
                    className="h-full bg-cyan-500 transition-all duration-150"
                    style={{width: `${Math.min(100, Math.round((progress.written / progress.total) * 100))}%`}}
                  />
                </div>
              )}
            </div>
          )}

          {statusMsg && (
            <div
              className={`rounded-xl border px-3 py-2.5 text-xs flex items-start gap-2 ${
                statusMsg.kind === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : statusMsg.kind === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              }`}
            >
              {statusMsg.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{statusMsg.text}</span>
            </div>
          )}

          {needsPortalSession && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                {lang === 'en'
                  ? 'Quick Fix for Preview Server Session:'
                  : 'সার্ভার সেশন দ্রুত চালু করার উপায়:'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenWebPortalSession}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-2.5 py-2 text-[11px] font-bold text-white cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? 'Open Web Portal' : 'ওয়েব পোর্টাল খুলুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleBrowserDirectZipDownload}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/50 bg-white dark:bg-[#08101C] hover:bg-amber-50 dark:hover:bg-slate-800 px-2.5 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? 'Browser ZIP Download' : 'ব্রাউজারে ZIP ডাউনলোড'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Extension Quick Tools */}
          {inExtension && (
            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSyncRules}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-1.5 text-[10.5px] font-semibold text-cyan-800 dark:text-cyan-300 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Sync Rules' : 'রুলস সিঙ্ক'}</span>
              </button>
              <button
                type="button"
                onClick={() => reloadChromeExtension()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1.5 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCw className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Reload' : 'রিলোড'}</span>
              </button>
              <button
                type="button"
                onClick={() => openChromeExtensionsPage()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1.5 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span>Extensions</span>
              </button>
            </div>
          )}

          {/* Zero-Removal Reassurance */}
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-[10.5px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              {lang === 'en'
                ? 'Never click Remove in Chrome. Pick your existing extension folder once — future updates take 1 click and keep all profiles, logins & payment slips.'
                : 'Chrome থেকে কখনোই Remove চাপবেন না। প্রথমবার আপনার এক্সটেনশন ফোল্ডারটি বাছাই করলে পরের সব আপডেট ১ ক্লিকেই হবে এবং সব প্রোফাইল ও স্লিপ অক্ষত থাকবে।'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
