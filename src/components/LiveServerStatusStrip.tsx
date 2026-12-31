import {BellRing, CalendarDays, Clock, Globe, Radio, RefreshCw} from 'lucide-react';
import type {DateServerSyncStatus, Language, LiveIvacTabStage, LiveTabStageInfo} from '../types';

interface LiveServerStatusStripProps {
  lang: Language;
  serverSync: DateServerSyncStatus;
  liveTabStages: LiveTabStageInfo[];
  onCheckLiveDateServer: () => void;
}

function formatTabStageLabel(stage: LiveIvacTabStage, lang: Language): string {
  switch (stage) {
    case 'signin':
      return lang === 'en' ? 'Sign-In Page' : 'সাইন-ইন পেজ';
    case 'otp':
      return lang === 'en' ? 'OTP Verification' : 'OTP যাচাই';
    case 'notice':
      return lang === 'en' ? 'Notice / Confirm' : 'নোটিশ / কনফার্ম';
    case 'landing':
      return lang === 'en' ? 'IVAC Portal Home' : 'IVAC হোম পেজ';
    case 'pdf_upload':
      return lang === 'en' ? 'PDF Upload' : 'পিডিএফ আপলোড';
    case 'form_fill':
      return lang === 'en' ? 'Applicant Details' : 'তথ্য ফিলাপ';
    case 'slot_check':
      return lang === 'en' ? 'Date & Slot Page' : 'ডেট ও স্লট পেজ';
    case 'payment':
      return lang === 'en' ? 'Payment Page' : 'পেমেন্ট পেজ';
    case 'captcha':
      return lang === 'en' ? 'CAPTCHA Active' : 'ক্যাপচা চলছে';
    case 'error_recovery':
      return lang === 'en' ? 'Server Error / Retry' : 'সার্ভার এরর / রিট্রাই';
    default:
      return lang === 'en' ? 'Monitoring' : 'মনিটরিং';
  }
}

export function LiveServerStatusStrip({
  lang,
  serverSync,
  liveTabStages,
  onCheckLiveDateServer,
}: LiveServerStatusStripProps) {
  const availableDates = Array.isArray(serverSync.availableDates)
    ? serverSync.availableDates
    : [];
  const availableSlots = Array.isArray(serverSync.availableSlots)
    ? serverSync.availableSlots
    : [];
  const dateCount = availableDates.length;
  const computedSlotCount =
    typeof serverSync.openSlotCount === 'number' && serverSync.openSlotCount > 0
      ? serverSync.openSlotCount
      : serverSync.dateSlotCounts
      ? Object.values(serverSync.dateSlotCounts).reduce(
          (sum, n) => sum + (typeof n === 'number' && n > 0 ? n : 0),
          0
        )
      : availableSlots.length;
  const isOpen = Boolean(serverSync.serverOpen && dateCount > 0);
  const primaryTab = liveTabStages[0] || null;

  const statusHeadline = isOpen
    ? lang === 'en'
      ? 'SERVER OPEN · Dates & Slots Available'
      : 'সার্ভার ওপেন হয়েছে · ডেট ও স্লট পাওয়া গেছে'
    : serverSync.liveStatus === 'waiting_login'
    ? lang === 'en'
      ? 'SERVER CLOSED / Waiting Sign-In on Live Page'
      : 'সার্ভার বন্ধ · লাইভ পেজে সাইন-ইন অপেক্ষায়'
    : serverSync.liveStatus === 'cloudflare_or_busy'
    ? lang === 'en'
      ? 'SERVER BUSY · Cloudflare / High Traffic'
      : 'সার্ভার ব্যস্ত · ক্লাউডফ্লেয়ার সুরক্ষা সক্রিয়'
    : serverSync.liveStatus === 'offline'
    ? lang === 'en'
      ? 'SERVER UNREACHABLE · Retrying Connection'
      : 'সার্ভারে সংযোগ নেই · পুনরায় চেষ্টা চলছে'
    : lang === 'en'
    ? 'SERVER CLOSED · No Dates Released Yet'
    : 'সার্ভার বন্ধ · এখনো ডেট ছাড়েনি';

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 space-y-2 transition-colors ${
        isOpen
          ? 'border-emerald-500/65 bg-emerald-50/85 dark:bg-emerald-950/35'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-[#091321]'
      }`}
    >
      {/* Top Row: Live Status + Date/Slot Counters + Re-Check */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
              isOpen
                ? 'slot-alert-badge-pulse border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isOpen ? (
              <BellRing className="h-3 w-3 shrink-0 motion-safe:animate-pulse" />
            ) : (
              <Radio className="h-3 w-3 shrink-0" />
            )}
            <span>{isOpen ? (lang === 'en' ? 'OPEN' : 'সার্ভার ওপেন') : lang === 'en' ? 'CLOSED' : 'সার্ভার বন্ধ'}</span>
          </span>

          <span
            className={`text-xs font-bold truncate ${
              isOpen
                ? 'text-emerald-900 dark:text-emerald-200'
                : 'text-slate-800 dark:text-slate-100'
            }`}
          >
            {statusHeadline}
          </span>

          {primaryTab && (
            <span className="text-[11px] font-mono text-sky-700 dark:text-sky-300 whitespace-nowrap">
              · {lang === 'en' ? 'Live Page:' : 'লাইভ পেজ:'}{' '}
              <strong>{formatTabStageLabel(primaryTab.stage, lang)}</strong>
              {liveTabStages.length > 1 ? ` (+${liveTabStages.length - 1})` : ''}
            </span>
          )}
        </div>

        {/* Crisp Tabular Counters: Dates + Slots + HTTP/Latency + Check Button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1 text-[11px] font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
              <CalendarDays className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{lang === 'en' ? 'Dates:' : 'ডেট:'}</span>
              <strong
                className={
                  dateCount > 0
                    ? 'text-emerald-700 dark:text-emerald-300 font-extrabold'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {dateCount}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              |
            </span>
            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
              <Clock className="h-3 w-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>{lang === 'en' ? 'Slots:' : 'স্লট:'}</span>
              <strong
                className={
                  computedSlotCount > 0
                    ? 'text-emerald-700 dark:text-emerald-300 font-extrabold'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {computedSlotCount}
              </strong>
            </span>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <Globe className="h-3 w-3 shrink-0" />
            <span>
              {serverSync.httpStatus ? `HTTP ${serverSync.httpStatus}` : 'LIVE'}
              {serverSync.latencyMs ? ` · ${serverSync.latencyMs}ms` : ''}
              {serverSync.lastCheckedAt ? ` · ${serverSync.lastCheckedAt}` : ''}
            </span>
          </span>

          <button
            type="button"
            onClick={onCheckLiveDateServer}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/22 px-2.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer whitespace-nowrap transition-colors"
          >
            <RefreshCw className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Check Live' : 'রিয়াল চেক'}</span>
          </button>
        </div>
      </div>

      {/* Live Available Dates & Slots Breakdown when Server is Open */}
      {isOpen && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-emerald-500/25 pt-2 text-[11px] font-mono tabular-nums">
          {availableDates.slice(0, 8).map((d) => {
            const count = serverSync.dateSlotCounts?.[d];
            return (
              <span
                key={d}
                className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-white dark:bg-[#0D1624] px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-200"
              >
                <span>{d}</span>
                {typeof count === 'number' && count > 0 && (
                  <span className="rounded bg-emerald-600 dark:bg-emerald-500 px-1 text-[9.5px] font-bold text-white dark:text-slate-950">
                    {lang === 'en' ? `${count} slots` : `${count} স্লট`}
                  </span>
                )}
              </span>
            );
          })}
          {availableDates.length > 8 && (
            <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
              +{availableDates.length - 8} {lang === 'en' ? 'more dates' : 'আরও ডেট'}
            </span>
          )}
          {availableSlots.slice(0, 4).map((slot) => (
            <span
              key={slot}
              className="rounded border border-cyan-500/35 bg-cyan-50 dark:bg-cyan-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800 dark:text-cyan-200"
            >
              {slot}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
