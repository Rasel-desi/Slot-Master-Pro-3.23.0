import {Check, Cookie, Copy} from 'lucide-react';
import {useEffect, useState} from 'react';
import {COPY} from '../data/i18n';
import type {Language, ProfileSettings} from '../types';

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

  useEffect(() => {
    setCookieDraft(activeProfile.cookieString);
    setCookieStatus(null);
    setCopiedCookies(false);
  }, [activeProfile.id, activeProfile.cookieString]);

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

      <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
        <span>
          {t.profile}: <strong className="text-slate-900 dark:text-slate-100">{activeProfile.label}</strong>
        </span>
        <span>·</span>
        <span>
          {lang === 'en' ? 'Format' : 'ফরম্যাট'}:{' '}
          <span className="font-mono uppercase">{activeProfile.cookieFormat}</span>
        </span>
        {activeProfile.cookieUpdatedAt && (
          <>
            <span>·</span>
            <span className="tabular-nums">
              {new Date(activeProfile.cookieUpdatedAt).toLocaleTimeString()}
            </span>
          </>
        )}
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
