import {
  AlertTriangle,
  Check,
  Clock,
  Cookie,
  Copy,
  DownloadCloud,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {COPY} from '../data/i18n';
import type {Language, ProfileSettings} from '../types';
import {analyzeProfileCookies} from '../utils/cookieHealth';
import {captureLiveIvacCookies, isChromeExtension} from '../utils/extRuntime';

interface SessionCookiesCardProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error' | 'payment',
    en: string,
    bn: string
  ) => void;
}

export function SessionCookiesCard({
  lang,
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  onLog,
}: SessionCookiesCardProps) {
  const t = COPY[lang];
  const [cookieDraft, setCookieDraft] = useState(activeProfile.cookieString);
  const [cookieStatus, setCookieStatus] = useState<{ok: boolean; text: string} | null>(null);
  const [copiedCookies, setCopiedCookies] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inExt = isChromeExtension();

  useEffect(() => {
    setCookieDraft(activeProfile.cookieString);
    setCookieStatus(null);
    setCopiedCookies(false);
  }, [activeProfile.id, activeProfile.cookieString]);

  // Adaptive tick for cookie expiry countdown while saved cookies exist (skips hidden tabs)
  useEffect(() => {
    if (!activeProfile.cookieString.trim()) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowMs(Date.now());
    }, 5000);
    const onVis = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setNowMs(Date.now());
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      window.clearInterval(id);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [activeProfile.cookieString, activeProfile.cookieUpdatedAt]);

  const health = useMemo(
    () => analyzeProfileCookies(activeProfile, nowMs),
    [activeProfile, nowMs]
  );

  const validateAndSaveCookies = () => {
    const trimmed = cookieDraft.trim();
    if (!trimmed) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'Cookie input is empty.' : 'কুকি বক্স খালি আছে।',
      });
      return;
    }

    let detectedFormat: 'json' | 'header' | 'netscape' = 'header';
    let count = 0;

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        detectedFormat = 'json';
        count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
      } catch {
        setCookieStatus({
          ok: false,
          text: lang === 'en' ? 'Invalid JSON cookie format.' : 'অবৈধ JSON কুকি ফরম্যাট।',
        });
        return;
      }
    } else if (trimmed.includes('\t')) {
      detectedFormat = 'netscape';
      count = trimmed.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length;
    } else {
      detectedFormat = 'header';
      count = trimmed.split(';').filter((p) => p.includes('=')).length;
    }

    if (count === 0) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'No valid cookie entries detected.' : 'কোনো বৈধ কুকি পাওয়া যায়নি।',
      });
      return;
    }

    onUpdateProfile({
      ...activeProfile,
      cookieString: trimmed,
      cookieFormat: detectedFormat,
      cookieUpdatedAt: new Date().toISOString(),
    });
    const msg =
      lang === 'en'
        ? `Saved ${count} session cookie(s) (${detectedFormat.toUpperCase()}).`
        : `${count} টি সেশন কুকি (${detectedFormat.toUpperCase()}) সংরক্ষিত হয়েছে।`;
    setCookieStatus({ok: true, text: msg});
    onLog('success', msg, msg);
  };

  const handleCaptureLiveCookies = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const res = await captureLiveIvacCookies();
      if (res.ok && res.json) {
        setCookieDraft(res.json);
        onUpdateProfile({
          ...activeProfile,
          cookieString: res.json,
          cookieFormat: 'json',
          cookieUpdatedAt: new Date().toISOString(),
        });
        const msgEn = `Captured & saved ${res.count} live IVAC session cookie(s) for ${activeProfile.label}.`;
        const msgBn = `${activeProfile.label}-এর জন্য লাইভ IVAC ট্যাব থেকে ${res.count}টি সেশন কুকি ক্যাপচার ও সেভ হয়েছে।`;
        setCookieStatus({ok: true, text: lang === 'en' ? msgEn : msgBn});
        onLog('success', msgEn, msgBn);
      } else {
        const msgEn =
          res.error === 'extension_required'
            ? 'Open Slot Master Pro inside the Chrome Extension (with an IVAC tab logged in) to auto-capture live cookies, or paste them manually below.'
            : 'No active ivacbd.com cookies found in Chrome yet. Sign in to appointment.ivacbd.com first, then click Capture.';
        const msgBn =
          res.error === 'extension_required'
            ? 'অটো কুকি ক্যাপচারের জন্য ক্রোম এক্সটেনশন থেকে ওপেন করুন (লাইভ IVAC লগইন থাকতে হবে), অথবা নিচে ম্যানুয়ালি পেস্ট করুন।'
            : 'ক্রোমে কোনো সক্রিয় ivacbd.com কুকি পাওয়া যায়নি। আগে appointment.ivacbd.com-এ সাইন-ইন করে তারপর ক্যাপচার ক্লিক করুন।';
        setCookieStatus({ok: false, text: lang === 'en' ? msgEn : msgBn});
        onLog('warn', msgEn, msgBn);
      }
    } finally {
      setCapturing(false);
    }
  };

  const handleCopyCookies = async () => {
    const data = activeProfile.cookieString || cookieDraft;
    if (!data.trim()) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'Nothing to copy yet.' : 'কপি করার মতো কোনো কুকি নেই।',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(data);
      setCopiedCookies(true);
      setTimeout(() => setCopiedCookies(false), 1800);
      onLog(
        'info',
        `Session cookies copied to clipboard for ${activeProfile.label}.`,
        `${activeProfile.label} এর সেশন কুকি ক্লিপবোর্ডে কপি হয়েছে।`
      );
    } catch {
      setCookieStatus({
        ok: false,
        text:
          lang === 'en'
            ? 'Clipboard blocked by browser. Select and copy manually.'
            : 'ব্রাউজার ক্লিপবোর্ড ব্লক করেছে। ম্যানুয়ালি সিলেক্ট করে কপি করুন।',
      });
    }
  };

  return (
    <section
      id="session-cookies-section"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base md:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Cookie className="h-5 w-5 text-cyan-500 shrink-0" />
            <span>{t.cookieTitle}</span>
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.cookieSubtitle}
          </p>
        </div>

        {profiles.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.profile}:
            </span>
            <select
              value={activeProfile.id}
              onChange={(e) => onSelectProfile(e.target.value)}
              aria-label={lang === 'en' ? 'Select profile for cookies' : 'কুকির জন্য প্রোফাইল'}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 max-w-[210px] truncate"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Live Session Freshness & Expiry Status Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
          health.status === 'fresh'
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
            : health.status === 'expiring_soon'
            ? 'border-amber-500/45 bg-amber-500/12 text-amber-900 dark:text-amber-200'
            : health.status === 'expired'
            ? 'border-rose-500/45 bg-rose-500/12 text-rose-900 dark:text-rose-200'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] text-slate-600 dark:text-slate-400'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {health.status === 'fresh' ? (
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : health.status === 'expiring_soon' || health.status === 'expired' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 text-slate-400 shrink-0" />
          )}
          <span className="font-bold">
            {lang === 'en' ? health.labelEn : health.labelBn}
          </span>
          {health.count > 0 && (
            <span className="font-mono tabular-nums opacity-85">
              · {health.count} {lang === 'en' ? 'cookies' : 'কুকি'} ·{' '}
              <span className="uppercase">{activeProfile.cookieFormat}</span>
            </span>
          )}
          {activeProfile.cookieUpdatedAt && (
            <span className="font-mono tabular-nums opacity-75">
              · {new Date(activeProfile.cookieUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleCaptureLiveCookies()}
          disabled={capturing}
          title={
            inExt
              ? lang === 'en'
                ? 'Auto-read live ivacbd.com cookies from your Chrome browser'
                : 'ক্রোম ব্রাউজার থেকে লাইভ ivacbd.com কুকি সরাসরি ক্যাপচার করুন'
              : lang === 'en'
              ? 'Works automatically inside the installed Chrome Extension'
              : 'ইনস্টল করা ক্রোম এক্সটেনশনের ভেতর থেকে ১-ক্লিকে কাজ করে'
          }
          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {capturing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <DownloadCloud className="h-3.5 w-3.5" />
          )}
          <span>
            {lang === 'en' ? 'Capture Live IVAC Cookies' : 'লাইভ IVAC কুকি ক্যাপচার'}
          </span>
        </button>
      </div>

      <textarea
        rows={8}
        value={cookieDraft}
        onChange={(e) => setCookieDraft(e.target.value)}
        placeholder={
          lang === 'en'
            ? 'Paste session cookies in JSON array, Cookie header (a=1; b=2), or Netscape tab-separated format...'
            : 'JSON, Cookie হেডার (a=1; b=2), অথবা Netscape ফরম্যাটে সেশন কুকি এখানে পেস্ট করুন...'
        }
        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] p-3.5 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
      />

      {cookieStatus && (
        <p
          className={`text-xs font-medium ${
            cookieStatus.ok
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {cookieStatus.text}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={validateAndSaveCookies}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{t.pasteApply}</span>
        </button>
        <button
          type="button"
          onClick={handleCopyCookies}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {copiedCookies ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          <span>{copiedCookies ? (lang === 'en' ? 'Copied' : 'কপি হয়েছে') : t.copyCookies}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const sample = JSON.stringify(
              [
                {name: 'SESSION_ID', value: 'demo-session-token-example', domain: '.ivacbd.com'},
                {name: 'XSRF_TOKEN', value: 'demo-xsrf-placeholder', domain: '.ivacbd.com'},
              ],
              null,
              2
            );
            setCookieDraft(sample);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
        >
          {lang === 'en' ? 'Load Sample JSON' : 'নমুনা JSON'}
        </button>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
        {lang === 'en'
          ? 'Security tip: Never share live session cookies publicly or inside screenshots. Cookies stay locally in this browser profile.'
          : 'নিরাপত্তা পরামর্শ: আপনার লাইভ সেশন কুকি কখনো কারো সাথে শেয়ার করবেন না। কুকি শুধু এই ব্রাউজারেই সংরক্ষিত থাকে।'}
      </p>
    </section>
  );
}
