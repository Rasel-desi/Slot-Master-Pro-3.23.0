import {useState} from 'react';
import {Check, Cookie, ExternalLink, Link2, X} from 'lucide-react';
import type {Language} from '../types';
import {
  captureExtUrlCookies,
  isChromeExtension,
  openExtUrlNewTab,
} from '../utils/extRuntime';

const STORAGE_KEY = 'smp_stuck_page_url_v1';

interface StuckUrlRecoveryBarProps {
  lang: Language;
  suggestedUrl?: string;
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

export function StuckUrlRecoveryBar({
  lang,
  suggestedUrl = '',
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
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');
  const [copiedCount, setCopiedCount] = useState<number>(0);

  const inExt = isChromeExtension();
  const safeUrl = normalizeSafeHttpUrl(urlInput);
  const safeSuggestedUrl = normalizeSafeHttpUrl(suggestedUrl);

  const updateUrl = (val: string) => {
    setUrlInput(val);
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

  const handleOpenInExtensionTab = async () => {
    if (!safeUrl) {
      onLog(
        'warn',
        'Enter a valid http(s) page URL first before opening a new tab.',
        'নতুন ট্যাবে খোলার আগে সঠিক পেজের লিংক (URL) দিন।'
      );
      return;
    }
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

  const handleCopyCookies = async () => {
    if (copyState === 'copying') return;
    setCopyState('copying');
    try {
      // 1. Inside Chrome Extension: capture live browser cookies for this exact URL + IVAC domain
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

      // 2. Fallback to saved payment session recovery cookies callback
      if (onCopyFallbackCookies) {
        const ok = await onCopyFallbackCookies();
        if (ok === true) {
          setCopiedCount(0);
          setCopyState('copied');
          window.setTimeout(() => setCopyState('idle'), 2400);
          return;
        }
      }

      // 3. Fallback to active profile's stored cookieString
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

  return (
    <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/[0.05] dark:bg-[#081524] px-3 py-2">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        {/* Label */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            {lang === 'en' ? 'Stuck Page URL:' : 'আটকে যাওয়া পেজ URL:'}
          </span>
        </div>

        {/* URL Input Box */}
        <div className="relative flex-1 min-w-0">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => updateUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && safeUrl && inExt) {
                e.preventDefault();
                void handleOpenInExtensionTab();
              }
            }}
            placeholder={
              lang === 'en'
                ? 'Paste stuck payment or IVAC page link here (https://...)...'
                : 'পেমেন্ট বা যে কোনো আটকে যাওয়া পেজের লিংক এখানে পেস্ট করুন (https://...)...'
            }
            aria-label={
              lang === 'en' ? 'Stuck page URL' : 'আটকে যাওয়া পেজের লিংক'
            }
            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] pl-2.5 pr-7 py-1.5 font-mono text-[11.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
          />
          {urlInput && (
            <button
              type="button"
              onClick={() => updateUrl('')}
              aria-label={lang === 'en' ? 'Clear URL' : 'লিংক মুছুন'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Action Buttons: Quick Use Last Link (when available) + New Tab + Copy Cookies */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {safeSuggestedUrl && safeSuggestedUrl !== safeUrl && (
            <button
              type="button"
              onClick={() => updateUrl(safeSuggestedUrl)}
              title={safeSuggestedUrl}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-2 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? 'Use Pay URL' : 'পেমেন্ট লিংক'}</span>
            </button>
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
              onClick={() =>
                onLog(
                  'info',
                  `Opened stuck page URL in a new tab: ${safeUrl}`,
                  `আটকে যাওয়া পেজ নতুন ট্যাবে খোলা হয়েছে: ${safeUrl}`
                )
              }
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
    </div>
  );
}
