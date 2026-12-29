import {useState} from 'react';
import {
  Clock,
  Filter,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {Language} from '../types';
import type {ConcurrentOtpQueueItem} from '../utils/otpRouting';

interface OtpQueueStripProps {
  lang: Language;
  queue: ConcurrentOtpQueueItem[];
  simFilter: string;
  strictSimOnly: boolean;
  knownSimNumbers: {label: string; phone: string}[];
  onSimFilterChange: (value: string) => void;
  onStrictSimOnlyChange: (value: boolean) => void;
  onResendProfileOtp: (profileId: string) => void;
  onSendDelayedOtpTelegramAlert?: (profileId: string) => void;
}

/**
 * Compact concurrent multi-profile OTP queue with auto-resend alerts AND
 * live SIM-number-based auto OTP routing filter.
 */
export function OtpQueueStrip({
  lang,
  queue,
  simFilter,
  strictSimOnly,
  knownSimNumbers,
  onSimFilterChange,
  onStrictSimOnlyChange,
  onResendProfileOtp,
  onSendDelayedOtpTelegramAlert,
}: OtpQueueStripProps) {
  const [filterOpen, setFilterOpen] = useState(Boolean(simFilter.trim() || strictSimOnly));
  const hasFilter = Boolean(simFilter.trim() || strictSimOnly);
  const delayedCount = queue.filter((q) => q.resendRecommended).length;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] overflow-hidden">
      {/* Compact Header with SIM Filter Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#08101C]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Smartphone
            className={`h-3.5 w-3.5 shrink-0 ${
              delayedCount > 0
                ? 'text-amber-500 animate-pulse'
                : queue.length > 0
                ? 'text-sky-500'
                : 'text-slate-400'
            }`}
          />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            {lang === 'en' ? 'OTP Queue & SIM Router' : 'OTP কিউ ও SIM রাউটার'}
          </span>
          {queue.length > 0 && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums ${
                delayedCount > 0
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                  : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35'
              }`}
            >
              {lang === 'en'
                ? `${queue.length} waiting${delayedCount > 0 ? ` · ${delayedCount} resend` : ''}`
                : `${queue.length}টি অপেক্ষমাণ${delayedCount > 0 ? ` · ${delayedCount}টি রিসেন্ড` : ''}`}
            </span>
          )}
          {hasFilter && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span>
                {simFilter.trim()
                  ? lang === 'en'
                    ? `SIM: ${simFilter.trim()}`
                    : `SIM: ${simFilter.trim()}`
                  : lang === 'en'
                  ? 'Strict SIM Only'
                  : 'শুধু নির্ধারিত SIM'}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setFilterOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            hasFilter
              ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Filter className="h-3 w-3 shrink-0" />
          <span>{lang === 'en' ? 'SIM Filter' : 'SIM ফিল্টার'}</span>
        </button>
      </div>

      {/* Expandable SIM-Number Auto OTP Routing Filter */}
      {filterOpen && (
        <div className="px-3 py-2.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-50/40 dark:bg-[#070E17] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                value={simFilter}
                onChange={(e) => onSimFilterChange(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Allow only SIM numbers (e.g. 01712345678, 018... or last 4 digits)'
                    : 'শুধু অনুমোদিত SIM নম্বর লিখুন (যেমন: 01712345678 বা শেষ ৪ ডিজিট)'
                }
                aria-label={lang === 'en' ? 'SIM number routing filter' : 'SIM নম্বর রাউটিং ফিল্টার'}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] pl-2.5 pr-7 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
              {simFilter && (
                <button
                  type="button"
                  onClick={() => onSimFilterChange('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Clear SIM filter"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={strictSimOnly}
                onChange={(e) => onStrictSimOnlyChange(e.target.checked)}
                className="accent-emerald-500 rounded"
              />
              <span>
                {lang === 'en' ? 'Strict SIM match only' : 'শুধু ম্যাচ করা SIM গ্রহণ'}
              </span>
            </label>
          </div>

          {knownSimNumbers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'en' ? 'Quick pick SIM:' : 'দ্রুত SIM বাছাই:'}
              </span>
              {knownSimNumbers.slice(0, 6).map((entry) => {
                const digits = entry.phone.replace(/\D/g, '').slice(-10);
                const active = simFilter.replace(/\D/g, '').includes(digits) && digits.length >= 6;
                return (
                  <button
                    key={`${entry.label}-${entry.phone}`}
                    type="button"
                    onClick={() => {
                      const currentTokens = simFilter
                        .split(/[,\s;]+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const exists = currentTokens.some(
                        (tok) => tok.replace(/\D/g, '').slice(-10) === digits
                      );
                      const next = exists
                        ? currentTokens.filter((tok) => tok.replace(/\D/g, '').slice(-10) !== digits)
                        : [...currentTokens, entry.phone];
                      onSimFilterChange(next.join(', '));
                    }}
                    className={`rounded border px-2 py-0.5 text-[10px] font-mono cursor-pointer transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {entry.label}: {entry.phone}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Concurrent Multi-Profile OTP Queue Rows */}
      {queue.length > 0 && (
        <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
          {queue.map((item) => (
            <div
              key={item.profileId}
              className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs ${
                item.resendRecommended
                  ? 'bg-amber-500/10 dark:bg-amber-950/35'
                  : 'bg-sky-500/[0.04] dark:bg-sky-950/15'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Clock
                  className={`h-3.5 w-3.5 shrink-0 ${
                    item.resendRecommended
                      ? 'text-amber-600 dark:text-amber-400 animate-pulse'
                      : 'text-sky-600 dark:text-sky-400'
                  }`}
                />
                <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[160px]">
                  {item.profileLabel}
                </span>
                {item.simPhone && (
                  <span className="rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1624] px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                    {item.simPhone}
                  </span>
                )}
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums ${
                    item.resendRecommended
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {item.elapsedSec}s
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  {item.resendRecommended
                    ? lang === 'en'
                      ? 'Delayed — resend recommended'
                      : 'দেরি হচ্ছে — রিসেন্ড করুন'
                    : lang === 'en'
                    ? `Resend alert in ${item.remainingToResendSec}s`
                    : `${item.remainingToResendSec}সে পর রিসেন্ড অ্যালার্ট`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onResendProfileOtp(item.profileId)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                    item.resendRecommended
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'border border-sky-500/40 bg-sky-500/12 hover:bg-sky-500/20 text-sky-800 dark:text-sky-200'
                  }`}
                >
                  <RefreshCw className="h-3 w-3 shrink-0" />
                  <span>{lang === 'en' ? 'Resend OTP' : 'রিসেন্ড OTP'}</span>
                </button>
                {item.resendRecommended && onSendDelayedOtpTelegramAlert && (
                  <button
                    type="button"
                    onClick={() => onSendDelayedOtpTelegramAlert(item.profileId)}
                    className="inline-flex items-center gap-1 rounded-md border border-sky-500/45 bg-sky-500/12 hover:bg-sky-500/20 px-2 py-1 text-[11px] font-bold text-sky-800 dark:text-sky-200 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="h-3 w-3 shrink-0" />
                    <span>{lang === 'en' ? 'Alert' : 'অ্যালার্ট'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
