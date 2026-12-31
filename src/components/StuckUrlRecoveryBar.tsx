import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Cookie,
  ExternalLink,
  History,
  KeyRound,
  Link2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {Language, LiveTabStageInfo} from '../types';
import {
  captureExtUrlCookies,
  isChromeExtension,
  openExtUrlNewTab,
  openExtUrlWithCookies,
  readExtActiveLiveTabUrl,
  readExtAutoStuckPage,
  saveExtStuckPageUrl,
  subscribeExtAutoStuckPage,
  type ExtAutoStuckPageInfo,
} from '../utils/extRuntime';

const STORAGE_KEY = 'smp_stuck_page_url_v1';
const HISTORY_STORAGE_KEY = 'smp_stuck_url_history_v1';
const MAX_STUCK_HISTORY = 5;

interface StuckUrlRecoveryBarProps {
  lang: Language;
  suggestedUrl?: string;
  liveTabStages?: LiveTabStageInfo[];
  activeBoundTabUrl?: string;
  fallbackCookieString?: string;
  onCopyFallbackCookies?: () => Promise<boolean> | boolean | void;
  onLog: (level: 'info' | 'success' | 'warn' | 'error', en: string, bn: string) => void;
}

export function normalizeSafeHttpUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function readLocalHistory(): ExtAutoStuckPageInfo[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ExtAutoStuckPageInfo =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as ExtAutoStuckPageInfo).url === 'string' &&
          Boolean(normalizeSafeHttpUrl((item as ExtAutoStuckPageInfo).url))
      )
      .slice(0, MAX_STUCK_HISTORY);
  } catch {
    return [];
  }
}

function writeLocalHistory(list: ExtAutoStuckPageInfo[]): void {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_STUCK_HISTORY))
    );
  } catch {
    // Ignore storage errors
  }
}

function mergeHistoryEntry(
  prev: ExtAutoStuckPageInfo[],
  entry: ExtAutoStuckPageInfo
): ExtAutoStuckPageInfo[] {
  const safe = normalizeSafeHttpUrl(entry.url);
  if (!safe) return prev;
  const normalized: ExtAutoStuckPageInfo = {...entry, url: safe};
  const deduped = prev.filter((item) => normalizeSafeHttpUrl(item.url) !== safe);
  return [normalized, ...deduped].slice(0, MAX_STUCK_HISTORY);
}

function formatHistoryChipLabel(item: ExtAutoStuckPageInfo): string {
  try {
    const u = new URL(item.url);
    const shortHost = u.hostname.replace(/^www\./, '');
    const pathSeg =
      u.pathname && u.pathname !== '/'
        ? u.pathname.slice(0, 18) + (u.pathname.length > 18 ? '…' : '')
        : '';
    return `${shortHost}${pathSeg}`;
  } catch {
    return item.url.slice(0, 26);
  }
}

export function StuckUrlRecoveryBar({
  lang,
  suggestedUrl = '',
  liveTabStages = [],
  activeBoundTabUrl = '',
  fallbackCookieString = '',
  onCopyFallbackCookies,
  onLog,
}: StuckUrlRecoveryBarProps) {
  const [urlInput, setUrlInput] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [history, setHistory] = useState<ExtAutoStuckPageInfo[]>(() => readLocalHistory());
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');
  const [copiedCount, setCopiedCount] = useState<number>(0);
  const [openCookiesBusy, setOpenCookiesBusy] = useState<boolean>(false);
  const [grabbingTab, setGrabbingTab] = useState<boolean>(false);
  const [autoCapturedInfo, setAutoCapturedInfo] = useState<ExtAutoStuckPageInfo | null>(null);
  const lastAutoCapturedAtRef = useRef<number>(0);
  const lastAppliedSuggestedRef = useRef<string>('');
  const lastAppliedLiveTabRef = useRef<string>('');
  const userEditedManuallyRef = useRef<boolean>(false);
  const onLogRef = useRef(onLog);
  onLogRef.current = onLog;

  const inExt = isChromeExtension();
  const safeUrl = normalizeSafeHttpUrl(urlInput);
  const safeSuggestedUrl = normalizeSafeHttpUrl(suggestedUrl);

  // Determine the highest-priority live tab candidate (Error/Stuck > Payment > Captcha > Active Bound Tab > First Live Tab)
  const liveTabCandidate = useMemo<{
    url: string;
    reason: string;
    reasonEn: string;
    reasonBn: string;
    urgent: boolean;
  } | null>(() => {
    const errTab = liveTabStages.find(
      (t) =>
        (Boolean(t.errorCode) || t.stage === 'error_recovery') &&
        Boolean(normalizeSafeHttpUrl(t.url || ''))
    );
    if (errTab && errTab.url) {
      const safe = normalizeSafeHttpUrl(errTab.url);
      if (safe) {
        return {
          url: safe,
          reason: 'error_recovery',
          reasonEn: errTab.errorCode ? `HTTP ${errTab.errorCode}` : 'Error Page',
          reasonBn: errTab.errorCode ? `এরর ${errTab.errorCode}` : 'এরর পেজ',
          urgent: true,
        };
      }
    }
    const payTab = liveTabStages.find(
      (t) => t.stage === 'payment' && Boolean(normalizeSafeHttpUrl(t.url || ''))
    );
    if (payTab && payTab.url) {
      const safe = normalizeSafeHttpUrl(payTab.url);
      if (safe) {
        return {
          url: safe,
          reason: 'payment_page',
          reasonEn: 'Live Payment Page',
          reasonBn: 'লাইভ পেমেন্ট পেজ',
          urgent: true,
        };
      }
    }
    const capTab = liveTabStages.find(
      (t) =>
        (t.captchaActive || t.stage === 'captcha') &&
        Boolean(normalizeSafeHttpUrl(t.url || ''))
    );
    if (capTab && capTab.url) {
      const safe = normalizeSafeHttpUrl(capTab.url);
      if (safe) {
        return {
          url: safe,
          reason: 'captcha',
          reasonEn: 'Captcha Page',
          reasonBn: 'ক্যাপচা পেজ',
          urgent: true,
        };
      }
    }
    const safeBound = normalizeSafeHttpUrl(activeBoundTabUrl);
    if (safeBound) {
      return {
        url: safeBound,
        reason: 'live_tab',
        reasonEn: 'Live IVAC Tab',
        reasonBn: 'লাইভ IVAC ট্যাব',
        urgent: false,
      };
    }
    const firstLive = liveTabStages.find((t) => Boolean(normalizeSafeHttpUrl(t.url || '')));
    if (firstLive && firstLive.url) {
      const safe = normalizeSafeHttpUrl(firstLive.url);
      if (safe) {
        return {
          url: safe,
          reason: 'live_tab',
          reasonEn: 'Live IVAC Tab',
          reasonBn: 'লাইভ IVAC ট্যাব',
          urgent: false,
        };
      }
    }
    return null;
  }, [liveTabStages, activeBoundTabUrl]);

  const pushHistory = (entry: ExtAutoStuckPageInfo) => {
    setHistory((prev) => {
      const next = mergeHistoryEntry(prev, entry);
      writeLocalHistory(next);
      return next;
    });
  };

  const persistLocalUrl = (val: string) => {
    try {
      if (val.trim()) {
        window.localStorage.setItem(STORAGE_KEY, val);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const updateUrl = (val: string, syncToExt = true, markManual = true) => {
    userEditedManuallyRef.current = markManual && Boolean(val.trim());
    setUrlInput(val);
    persistLocalUrl(val);
    if (!val.trim()) {
      setAutoCapturedInfo(null);
      userEditedManuallyRef.current = false;
    }
    if (syncToExt && inExt) {
      saveExtStuckPageUrl(val, !val.trim());
    }
  };

  // Auto-hydrate & subscribe to extension's auto-detected stuck page URLs + live IVAC tab URL + last 5 history
  useEffect(() => {
    if (!inExt) return;
    let active = true;

    const applyAutoInfo = (info: ExtAutoStuckPageInfo | null, logEvent: boolean) => {
      if (!active) return;
      if (!info) {
        setAutoCapturedInfo(null);
        return;
      }
      const safeAuto = normalizeSafeHttpUrl(info.url);
      if (!safeAuto) return;
      const isFresh = Date.now() - Number(info.capturedAt || 0) < 30 * 60 * 1000;
      if (!isFresh) return;
      setAutoCapturedInfo(info);
      pushHistory({...info, url: safeAuto});
      if (info.capturedAt > lastAutoCapturedAtRef.current) {
        lastAutoCapturedAtRef.current = info.capturedAt;
        userEditedManuallyRef.current = false;
        setUrlInput(safeAuto);
        persistLocalUrl(safeAuto);
        if (logEvent) {
          const reasonEn = info.reasonEn || 'Stuck page detected';
          const reasonBn = info.reasonBn || 'আটকে যাওয়া পেজ ধরা পড়েছে';
          onLogRef.current(
            'warn',
            `Auto-captured stuck URL (${reasonEn}): ${safeAuto}`,
            `আটকে যাওয়া পেজের লিংক অটো URL বক্সে আনা হয়েছে (${reasonBn}): ${safeAuto}`
          );
        }
      }
    };

    const applyLiveTabUrl = (rawLiveUrl: string) => {
      if (!active || userEditedManuallyRef.current) return;
      const safeLive = normalizeSafeHttpUrl(rawLiveUrl);
      if (!safeLive) return;
      const entry: ExtAutoStuckPageInfo = {
        url: safeLive,
        reason: 'live_tab',
        reasonEn: 'Live Tab',
        reasonBn: 'লাইভ ট্যাব',
        capturedAt: Date.now(),
      };
      setUrlInput(safeLive);
      persistLocalUrl(safeLive);
      setAutoCapturedInfo((prev) => (prev && prev.url === safeLive ? prev : entry));
      pushHistory(entry);
    };

    void readExtAutoStuckPage().then(async ({lastUrl, liveTabUrl, info, history: extHistory}) => {
      if (!active) return;
      if (extHistory.length > 0) {
        const sanitized = extHistory
          .filter((item) => Boolean(normalizeSafeHttpUrl(item.url)))
          .slice(0, MAX_STUCK_HISTORY);
        setHistory(sanitized);
        writeLocalHistory(sanitized);
      }
      if (info) {
        applyAutoInfo(info, false);
        return;
      }
      const fallbackUrl = normalizeSafeHttpUrl(liveTabUrl || lastUrl);
      if (fallbackUrl) {
        applyLiveTabUrl(fallbackUrl);
        return;
      }
      const activeTabUrl = await readExtActiveLiveTabUrl();
      if (active && activeTabUrl) {
        applyLiveTabUrl(activeTabUrl);
      }
    });

    const unsub = subscribeExtAutoStuckPage({
      onAutoCaptured: (info) => applyAutoInfo(info, true),
      onManualUrlChange: (nextUrl) => {
        if (!active) return;
        setUrlInput(nextUrl);
        persistLocalUrl(nextUrl);
        if (!nextUrl.trim()) {
          setAutoCapturedInfo(null);
          userEditedManuallyRef.current = false;
        }
      },
      onLiveTabUrlChange: (nextLiveUrl) => {
        applyLiveTabUrl(nextLiveUrl);
      },
      onHistoryChange: (nextHistory) => {
        if (!active) return;
        const sanitized = nextHistory
          .filter((item) => Boolean(normalizeSafeHttpUrl(item.url)))
          .slice(0, MAX_STUCK_HISTORY);
        setHistory(sanitized);
        writeLocalHistory(sanitized);
      },
    });

    return () => {
      active = false;
      unsub();
    };
  }, [inExt]);

  // Auto-populate immediately from liveTabStages / activeBoundTabUrl whenever an IVAC tab updates or hits error/payment/captcha
  useEffect(() => {
    if (!liveTabCandidate) return;
    const candidateSig = `${liveTabCandidate.url}|${liveTabCandidate.reason}`;
    if (candidateSig === lastAppliedLiveTabRef.current) return;
    if (userEditedManuallyRef.current && !liveTabCandidate.urgent) return;
    lastAppliedLiveTabRef.current = candidateSig;
    if (liveTabCandidate.urgent) {
      userEditedManuallyRef.current = false;
    }
    setUrlInput(liveTabCandidate.url);
    persistLocalUrl(liveTabCandidate.url);
    const entry: ExtAutoStuckPageInfo = {
      url: liveTabCandidate.url,
      reason: liveTabCandidate.reason,
      reasonEn: liveTabCandidate.reasonEn,
      reasonBn: liveTabCandidate.reasonBn,
      capturedAt: Date.now(),
    };
    setAutoCapturedInfo(entry);
    pushHistory(entry);
    if (inExt) {
      saveExtStuckPageUrl(liveTabCandidate.url, false);
    }
  }, [liveTabCandidate, inExt]);

  // Also auto-fill when a fresh payment recovery / slot-lock payment URL arrives
  useEffect(() => {
    if (!safeSuggestedUrl) return;
    if (safeSuggestedUrl === lastAppliedSuggestedRef.current) return;
    lastAppliedSuggestedRef.current = safeSuggestedUrl;
    userEditedManuallyRef.current = false;
    setUrlInput(safeSuggestedUrl);
    persistLocalUrl(safeSuggestedUrl);
    const entry: ExtAutoStuckPageInfo = {
      url: safeSuggestedUrl,
      reason: 'payment_page',
      reasonEn: 'Payment Page',
      reasonBn: 'পেমেন্ট পেজ',
      capturedAt: Date.now(),
    };
    pushHistory(entry);
    setAutoCapturedInfo((prev) => (prev && prev.url === safeSuggestedUrl ? prev : entry));
  }, [safeSuggestedUrl]);

  const handleGrabLiveTabUrl = async () => {
    if (grabbingTab) return;
    setGrabbingTab(true);
    try {
      let grabbed = liveTabCandidate?.url || '';
      if (!grabbed && inExt) {
        const fromExt = await readExtActiveLiveTabUrl();
        grabbed = normalizeSafeHttpUrl(fromExt) || '';
      }
      if (!grabbed && safeSuggestedUrl) {
        grabbed = safeSuggestedUrl;
      }
      if (grabbed) {
        userEditedManuallyRef.current = false;
        setUrlInput(grabbed);
        persistLocalUrl(grabbed);
        if (inExt) saveExtStuckPageUrl(grabbed, false);
        const entry: ExtAutoStuckPageInfo = {
          url: grabbed,
          reason: 'live_tab',
          reasonEn: 'Live Tab',
          reasonBn: 'লাইভ ট্যাব',
          capturedAt: Date.now(),
        };
        setAutoCapturedInfo(entry);
        pushHistory(entry);
        onLog(
          'success',
          `Auto-filled live tab URL: ${grabbed}`,
          `লাইভ ট্যাবের লিংক URL বক্সে আনা হয়েছে: ${grabbed}`
        );
      } else {
        onLog(
          'warn',
          'No active IVAC or payment tab detected yet. Open an IVAC tab first.',
          'কোনো চালু IVAC বা পেমেন্ট ট্যাব পাওয়া যায়নি। আগে একটি IVAC ট্যাব খুলুন।'
        );
      }
    } finally {
      setGrabbingTab(false);
    }
  };

  const handleOpenInExtensionTab = async () => {
    if (!safeUrl) {
      onLog(
        'warn',
        'Enter a valid http(s) page URL first before opening a new tab.',
        'নতুন ট্যাবে খোলার আগে সঠিক পেজের লিংক (URL) দিন।'
      );
      return;
    }
    pushHistory({
      url: safeUrl,
      reason: 'manual_open',
      reasonEn: 'Manual',
      reasonBn: 'ম্যানুয়াল',
      capturedAt: Date.now(),
    });
    const res = await openExtUrlNewTab(safeUrl);
    if (res.ok) {
      onLog(
        'success',
        `Opened stuck page URL in a new tab: ${safeUrl}`,
        `আটকে যাওয়া পেজ নতুন ট্যাবে খোলা হয়েছে: ${safeUrl}`
      );
    } else {
      onLog(
        'error',
        `Could not open new tab (${res.error || 'unknown error'}).`,
        'নতুন ট্যাব খোলা যায়নি, লিংকটি যাচাই করুন।'
      );
    }
  };

  const handleOpenWithCookies = async () => {
    if (openCookiesBusy) return;
    if (!safeUrl) {
      onLog(
        'warn',
        'Enter a valid http(s) page URL first before opening with cookies.',
        'সেশন কুকিসহ ওপেন করার আগে সঠিক পেজের লিংক (URL) দিন।'
      );
      return;
    }
    pushHistory({
      url: safeUrl,
      reason: 'cookie_open',
      reasonEn: 'Cookie Open',
      reasonBn: 'কুকিসহ ওপেন',
      capturedAt: Date.now(),
    });
    if (!inExt) {
      // In Web Preview mode, copy cookies so user has them ready while opening the link in a new tab
      if (fallbackCookieString.trim()) {
        try {
          await navigator.clipboard.writeText(fallbackCookieString.trim());
        } catch {
          // Ignore clipboard denial
        }
      } else if (onCopyFallbackCookies) {
        await onCopyFallbackCookies();
      }
      onLog(
        'info',
        `Session cookies copied — opening stuck page in a new tab: ${safeUrl}`,
        `সেশন কুকি কপি করে নতুন ট্যাবে আটকে যাওয়া পেজ খোলা হচ্ছে (অটো কুকি ইনজেক্ট ক্রোম এক্সটেনশনে সক্রিয়): ${safeUrl}`
      );
      return;
    }
    setOpenCookiesBusy(true);
    try {
      const res = await openExtUrlWithCookies(safeUrl, fallbackCookieString);
      if (res.ok) {
        const count = Number(res.restoredCookies || 0);
        onLog(
          'success',
          `Injected ${count} session cookie(s) and opened stuck page in a new tab: ${safeUrl}`,
          `${count}টি সেশন কুকি অটো-বসিয়ে আটকে যাওয়া পেজ নতুন ট্যাবে ওপেন হয়েছে: ${safeUrl}`
        );
      } else {
        onLog(
          'error',
          `Could not open with cookies (${res.error || 'unknown error'}).`,
          'সেশন কুকিসহ নতুন ট্যাব ওপেন করা যায়নি, লিংকটি যাচাই করুন।'
        );
      }
    } finally {
      setOpenCookiesBusy(false);
    }
  };

  const handleCopyCookies = async () => {
    if (copyState === 'copying') return;
    setCopyState('copying');
    try {
      if (inExt) {
        const res = await captureExtUrlCookies(safeUrl || '');
        const textToCopy = res.json || res.header;
        if (res.ok && textToCopy) {
          await navigator.clipboard.writeText(textToCopy);
          setCopiedCount(res.count);
          setCopyState('copied');
          onLog(
            'success',
            `Copied ${res.count} session cookie(s)${safeUrl ? ` for ${new URL(safeUrl).hostname}` : ''} to clipboard.`,
            `${res.count}টি সেশন কুকি ক্লিপবোর্ডে কপি করা হয়েছে — এখন নতুন ট্যাবে ব্যবহার করতে পারবেন।`
          );
          window.setTimeout(() => setCopyState('idle'), 2400);
          return;
        }
      }

      if (onCopyFallbackCookies) {
        const ok = await onCopyFallbackCookies();
        if (ok === true) {
          setCopiedCount(0);
          setCopyState('copied');
          window.setTimeout(() => setCopyState('idle'), 2400);
          return;
        }
      }

      const rawCookie = fallbackCookieString.trim();
      if (rawCookie) {
        await navigator.clipboard.writeText(rawCookie);
        setCopiedCount(0);
        setCopyState('copied');
        onLog(
          'success',
          'Copied active profile session cookies to clipboard.',
          'সক্রিয় প্রোফাইলের সংরক্ষিত সেশন কুকি ক্লিপবোর্ডে কপি হয়েছে।'
        );
        window.setTimeout(() => setCopyState('idle'), 2400);
        return;
      }

      setCopyState('idle');
      onLog(
        'warn',
        'No live cookies found for this URL yet. Open the page in Chrome Extension or save session cookies in Profile first.',
        'এই লিংকের কোনো সেশন কুকি পাওয়া যায়নি। ক্রোম এক্সটেনশনে পেজটি খোলা রাখুন অথবা প্রোফাইলে কুকি সেভ করুন।'
      );
    } catch {
      setCopyState('idle');
      onLog(
        'error',
        'Clipboard copy failed — please allow clipboard permission in your browser.',
        'ক্লিপবোর্ডে কুকি কপি করা যায়নি — ব্রাউজারের কপি পারমিশন চেক করুন।'
      );
    }
  };

  const hasFreshAutoBadge =
    Boolean(autoCapturedInfo) &&
    Boolean(safeUrl) &&
    normalizeSafeHttpUrl(autoCapturedInfo?.url || '') === safeUrl;

  return (
    <div
      className={`rounded-lg border px-3 py-2 transition-colors ${
        hasFreshAutoBadge
          ? 'border-amber-500/60 bg-amber-500/[0.06] dark:bg-[#171209]'
          : 'border-cyan-500/35 bg-cyan-500/[0.05] dark:bg-[#081524]'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        {/* Label + Auto-Captured Indicator */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            {lang === 'en' ? 'Stuck Page URL:' : 'আটকে যাওয়া পেজ URL:'}
          </span>
          {hasFreshAutoBadge && (
            <span
              title={
                lang === 'en'
                  ? 'Automatically captured from live IVAC / payment tab'
                  : 'লাইভ IVAC / পেমেন্ট ট্যাব থেকে অটো লিংক আনা হয়েছে'
              }
              className="inline-flex items-center gap-1 rounded bg-amber-500/18 border border-amber-500/45 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap"
            >
              <Sparkles className="h-2.5 w-2.5 shrink-0" />
              <span>
                {lang === 'en'
                  ? `Auto · ${autoCapturedInfo?.reasonEn || 'Live'}`
                  : `অটো · ${autoCapturedInfo?.reasonBn || 'ধরা পড়েছে'}`}
              </span>
            </span>
          )}
        </div>

        {/* URL Input Box */}
        <div className="relative flex-1 min-w-0">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => updateUrl(e.target.value, true, true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && safeUrl && inExt) {
                e.preventDefault();
                void handleOpenWithCookies();
              }
            }}
            placeholder={
              lang === 'en'
                ? 'Auto-fills live/stuck IVAC or payment URL (or paste https://...)...'
                : 'আটকে যাওয়া বা লাইভ পেজের লিংক অটো আসবে (অথবা পেস্ট করুন)...'
            }
            aria-label={
              lang === 'en' ? 'Stuck page URL' : 'আটকে যাওয়া পেজের লিংক'
            }
            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] pl-2.5 pr-7 py-1.5 font-mono text-[11.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
          />
          {urlInput && (
            <button
              type="button"
              onClick={() => updateUrl('', true, false)}
              aria-label={lang === 'en' ? 'Clear URL' : 'লিংক মুছুন'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Action Buttons: Grab Live Tab + Open New Tab with Session Cookies + New Tab + Copy Cookies */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={grabbingTab}
            onClick={() => {
              void handleGrabLiveTabUrl();
            }}
            title={
              lang === 'en'
                ? 'Auto-fetch URL from the active live IVAC or payment tab right now'
                : 'চালু থাকা লাইভ IVAC বা পেমেন্ট ট্যাব থেকে লিংক অটো আনুন'
            }
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/45 bg-sky-500/12 hover:bg-sky-500/22 px-2 py-1.5 text-[11px] font-bold text-sky-800 dark:text-sky-300 cursor-pointer whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`h-3 w-3 shrink-0 ${grabbingTab ? 'animate-spin' : ''}`} />
            <span>{lang === 'en' ? 'Auto URL' : 'লিংক আনুন'}</span>
          </button>

          {inExt || !safeUrl ? (
            <button
              type="button"
              disabled={!safeUrl || openCookiesBusy}
              onClick={() => {
                void handleOpenWithCookies();
              }}
              title={
                lang === 'en'
                  ? 'Auto-inject live & saved session cookies and open this stuck page in a new tab'
                  : 'সেশন কুকি অটো-বসিয়ে আটকে যাওয়া পেজটি নতুন ট্যাবে ওপেন করুন'
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/70 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 cursor-pointer whitespace-nowrap transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>
                {openCookiesBusy
                  ? lang === 'en'
                    ? 'Opening...'
                    : 'খুলছে...'
                  : lang === 'en'
                  ? 'Open New Tab + Session Cookies'
                  : 'সেশন কুকি সহ নতুন ট্যাবে ওপেন'}
              </span>
            </button>
          ) : (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void handleOpenWithCookies();
              }}
              title={
                lang === 'en'
                  ? 'Copy session cookies and open stuck page in a new tab (auto-injects inside Chrome Extension)'
                  : 'সেশন কুকিসহ আটকে যাওয়া পেজ নতুন ট্যাবে ওপেন করুন (ক্রোম এক্সটেনশনে অটো কুকি বসে যাবে)'
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/70 bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 whitespace-nowrap transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'en'
                  ? 'Open New Tab + Session Cookies'
                  : 'সেশন কুকি সহ নতুন ট্যাবে ওপেন'}
              </span>
            </a>
          )}

          {inExt || !safeUrl ? (
            <button
              type="button"
              disabled={!safeUrl}
              onClick={() => {
                void handleOpenInExtensionTab();
              }}
              title={
                lang === 'en'
                  ? 'Open this URL in a new browser tab'
                  : 'এই লিংকটি নতুন ট্যাবে ওপেন করুন'
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-600/60 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 disabled:cursor-not-allowed px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'en' ? 'New Tab' : 'নিউ ট্যাব'}</span>
            </button>
          ) : (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                pushHistory({
                  url: safeUrl,
                  reason: 'manual_open',
                  reasonEn: 'Manual',
                  reasonBn: 'ম্যানুয়াল',
                  capturedAt: Date.now(),
                });
                onLog(
                  'info',
                  `Opened stuck page URL in a new tab: ${safeUrl}`,
                  `আটকে যাওয়া পেজ নতুন ট্যাবে খোলা হয়েছে: ${safeUrl}`
                );
              }}
              title={
                lang === 'en'
                  ? 'Open this URL in a new browser tab'
                  : 'এই লিংকটি নতুন ট্যাবে ওপেন করুন'
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-600/60 bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-white whitespace-nowrap transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'en' ? 'New Tab' : 'নিউ ট্যাব'}</span>
            </a>
          )}

          <button
            type="button"
            disabled={copyState === 'copying'}
            onClick={() => {
              void handleCopyCookies();
            }}
            title={
              lang === 'en'
                ? 'Copy session cookies for this page so you can reopen it manually in another tab'
                : 'এই পেজের সেশন কুকি কপি করুন যাতে অন্য ট্যাবে ম্যানুয়ালি ওপেন করতে পারেন'
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
              copyState === 'copied'
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-emerald-500/50 bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {copyState === 'copied' ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Cookie className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {copyState === 'copied'
                ? lang === 'en'
                  ? copiedCount > 0
                    ? `Copied (${copiedCount})`
                    : 'Copied!'
                  : copiedCount > 0
                  ? `কপি হয়েছে (${copiedCount})`
                  : 'কপি হয়েছে!'
                : lang === 'en'
                ? 'Copy Cookies'
                : 'কুকি কপি'}
            </span>
          </button>
        </div>
      </div>

      {/* Last 5 Stuck URLs History Strip */}
      {history.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 dark:border-slate-800/80 pt-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <History className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Recent (5):' : 'শেষ ৫টি:'}</span>
          </span>
          {history.slice(0, MAX_STUCK_HISTORY).map((item, idx) => {
            const isSelected = normalizeSafeHttpUrl(item.url) === safeUrl;
            const reasonTag =
              lang === 'en'
                ? item.reasonEn || item.reason || ''
                : item.reasonBn || item.reasonEn || '';
            return (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => {
                  updateUrl(item.url, true, true);
                  setAutoCapturedInfo(item);
                }}
                title={`${item.url}${reasonTag ? ` (${reasonTag})` : ''}`}
                className={`inline-flex items-center gap-1 max-w-[200px] truncate rounded border px-2 py-0.5 font-mono text-[10px] font-medium cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-cyan-500 bg-cyan-500/18 text-cyan-900 dark:text-cyan-200'
                    : 'border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#0C1829] text-slate-700 dark:text-slate-300 hover:border-cyan-500/60'
                }`}
              >
                <span className="truncate">{formatHistoryChipLabel(item)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
