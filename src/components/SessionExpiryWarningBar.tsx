import {AlertTriangle, Cookie, ExternalLink, LogIn, X} from 'lucide-react';
import type {Language} from '../types';
import type {SessionExpiryWarningItem} from '../utils/sessionHealth';

interface SessionExpiryWarningBarProps {
  lang: Language;
  warnings: SessionExpiryWarningItem[];
  onReSignIn: (profileId: string) => void;
  onOpenCookiesSettings: (profileId: string) => void;
  onFocusTab?: (profileId: string) => void;
  onDismiss: () => void;
}

/**
 * Proactive warning banner alerting operators BEFORE an IVAC session logs out during a peak drop.
 */
export function SessionExpiryWarningBar({
  lang,
  warnings,
  onReSignIn,
  onOpenCookiesSettings,
  onFocusTab,
  onDismiss,
}: SessionExpiryWarningBarProps) {
  if (warnings.length === 0) return null;

  const hasExpired = warnings.some((w) => w.severity === 'expired');
  const shown = warnings.slice(0, 3);
  const extraCount = Math.max(0, warnings.length - shown.length);

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
        hasExpired
          ? 'border-rose-500/60 bg-rose-500/10 dark:bg-rose-950/35'
          : 'border-amber-500/55 bg-amber-500/10 dark:bg-amber-950/30'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <AlertTriangle
          className={`h-4 w-4 shrink-0 mt-0.5 ${
            hasExpired
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-amber-600 dark:text-amber-400 animate-pulse'
          }`}
        />
        <div className="min-w-0 space-y-1">
          <div
            className={`text-xs font-extrabold ${
              hasExpired
                ? 'text-rose-900 dark:text-rose-200'
                : 'text-amber-900 dark:text-amber-200'
            }`}
          >
            {hasExpired
              ? lang === 'en'
                ? `Session Expired on ${warnings.length} Profile(s) — Refresh Before Drop`
                : `${warnings.length}টি প্রোফাইলের সেশন শেষ — ড্রপের আগেই রিফ্রেশ করুন`
              : lang === 'en'
              ? `Session Expiring Soon on ${warnings.length} Profile(s)`
              : `${warnings.length}টি প্রোফাইলের সেশন শীঘ্রই লগআউট হতে পারে`}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {shown.map((w) => (
              <div key={w.profileId} className="inline-flex items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {w.profileLabel}:
                </span>
                <span
                  className={
                    w.severity === 'expired'
                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-amber-800 dark:text-amber-300 font-semibold'
                  }
                >
                  {lang === 'en' ? w.labelEn : w.labelBn}
                </span>
                <button
                  type="button"
                  onClick={() => onReSignIn(w.profileId)}
                  className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 px-1.5 py-0.5 text-[10px] font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <LogIn className="h-2.5 w-2.5" />
                  <span>{lang === 'en' ? 'Re-Login' : 'রি-লগইন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCookiesSettings(w.profileId)}
                  className="inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#0D1624] px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Cookie className="h-2.5 w-2.5" />
                  <span>{lang === 'en' ? 'Cookies' : 'কুকি'}</span>
                </button>
                {onFocusTab && (
                  <button
                    type="button"
                    onClick={() => onFocusTab(w.profileId)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                    <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                  </button>
                )}
              </div>
            ))}
            {extraCount > 0 && (
              <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                +{extraCount} {lang === 'en' ? 'more' : 'আরও'}
              </span>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        title={lang === 'en' ? 'Snooze warning' : 'সতর্কবার্তা লুকান'}
        aria-label={lang === 'en' ? 'Dismiss session warning' : 'সেশন সতর্কবার্তা বন্ধ করুন'}
        className="inline-flex items-center justify-center rounded-lg border border-slate-300/80 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
