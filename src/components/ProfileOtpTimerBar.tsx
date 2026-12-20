import {Clock, RotateCcw, Sparkles, Keyboard} from 'lucide-react';
import type {Language, LiveOtpTimerState} from '../types';

interface ProfileOtpTimerBarProps {
  lang: Language;
  profileLabel: string;
  autoFillOtp: boolean;
  isTimerTarget: boolean;
  liveOtpTimer: LiveOtpTimerState | null;
  otpTimerNow: number;
  onToggleOtpMode: (autoFill: boolean) => void;
  onResendOtp?: () => void;
  compact?: boolean;
}

export function formatOtpMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ProfileOtpTimerBar({
  lang,
  profileLabel,
  autoFillOtp,
  isTimerTarget,
  liveOtpTimer,
  otpTimerNow,
  onToggleOtpMode,
  onResendOtp,
  compact = false,
}: ProfileOtpTimerBarProps) {
  const activeTimer = isTimerTarget && liveOtpTimer?.active ? liveOtpTimer : null;
  const liveRemainingSec = activeTimer
    ? activeTimer.expiresAt
      ? Math.max(0, Math.ceil((activeTimer.expiresAt - otpTimerNow) / 1000))
      : Math.max(0, activeTimer.remainingSec)
    : 0;

  const isCountingDown = Boolean(activeTimer && liveRemainingSec > 0 && !activeTimer.expired);
  const isExpired = Boolean(activeTimer && (activeTimer.expired || liveRemainingSec <= 0));
  const canResend = Boolean(
    onResendOtp && activeTimer && (activeTimer.resendAvailable || isExpired)
  );

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {/* Auto / Manual OTP Mode Selector */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`${
            compact ? 'text-[9.5px]' : 'text-[11px]'
          } font-semibold text-slate-600 dark:text-slate-400`}
        >
          {lang === 'en' ? 'OTP Fill Mode:' : 'OTP ফিলাপ মোড:'}
        </span>
        <div
          className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1422] p-0.5"
          role="group"
          aria-label={`OTP mode for ${profileLabel}`}
        >
          <button
            type="button"
            onClick={() => onToggleOtpMode(true)}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition-colors cursor-pointer ${
              compact ? 'text-[9.5px]' : 'text-[11px]'
            } ${
              autoFillOtp
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Sparkles className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
            <span>{lang === 'en' ? 'Auto' : 'অটো'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOtpMode(false)}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition-colors cursor-pointer ${
              compact ? 'text-[9.5px]' : 'text-[11px]'
            } ${
              !autoFillOtp
                ? 'bg-amber-500 text-slate-950 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Keyboard className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
            <span>{lang === 'en' ? 'Manual' : 'ম্যানুয়াল'}</span>
          </button>
        </div>
      </div>

      {/* Live IVAC SMS OTP Expiry Countdown + Synced Resend OTP Button */}
      <div
        className={`flex items-center justify-between gap-2 rounded-md border px-2 ${
          compact ? 'py-1' : 'py-1.5'
        } ${
          isExpired
            ? 'border-rose-500/40 bg-rose-500/[0.08] dark:bg-rose-950/30'
            : isCountingDown
            ? liveRemainingSec <= 20
              ? 'border-amber-500/45 bg-amber-500/[0.09] dark:bg-amber-950/30'
              : 'border-sky-500/35 bg-sky-500/[0.07] dark:bg-sky-950/25'
            : 'border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-[#0A1320]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock
            className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} shrink-0 ${
              isExpired
                ? 'text-rose-600 dark:text-rose-400'
                : isCountingDown
                ? liveRemainingSec <= 20
                  ? 'text-amber-600 dark:text-amber-400 animate-pulse'
                  : 'text-sky-600 dark:text-sky-400'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
          {isCountingDown ? (
            <span
              className={`font-mono font-bold tabular-nums truncate ${
                compact ? 'text-[10px]' : 'text-xs'
              } ${
                liveRemainingSec <= 20
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-sky-700 dark:text-sky-300'
              }`}
            >
              {lang === 'en'
                ? `SMS Expiry: ${formatOtpMmSs(liveRemainingSec)}`
                : `SMS মেয়াদ বাকি: ${formatOtpMmSs(liveRemainingSec)}`}
            </span>
          ) : isExpired ? (
            <span
              className={`font-mono font-bold tabular-nums truncate ${
                compact ? 'text-[10px]' : 'text-xs'
              } text-rose-700 dark:text-rose-300`}
            >
              {lang === 'en' ? 'OTP Expired (00:00)' : 'মেয়াদ শেষ (00:00)'}
            </span>
          ) : (
            <span
              className={`font-mono truncate ${
                compact ? 'text-[9.5px]' : 'text-[11px]'
              } text-slate-500 dark:text-slate-400`}
            >
              {lang === 'en'
                ? 'SMS Expiry: Syncs after Sign-In'
                : 'SMS মেয়াদ: সাইন-ইনের পর শো করবে'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onResendOtp?.()}
          disabled={!canResend}
          title={
            canResend
              ? lang === 'en'
                ? 'Click Resend OTP on live IVAC server'
                : 'লাইভ IVAC সার্ভারে রিসেন্ড OTP বাটনে ক্লিক করুন'
              : isCountingDown
              ? lang === 'en'
                ? `Resend unlocks when timer reaches 00:00 (${formatOtpMmSs(liveRemainingSec)} left)`
                : `সময় শেষ হলে রিসেন্ড চালু হবে (${formatOtpMmSs(liveRemainingSec)} বাকি)`
              : lang === 'en'
              ? 'Available once OTP expires on live IVAC page'
              : 'লাইভ পেজে OTP মেয়াদ শেষ হলে চালু হবে'
          }
          aria-label={`Resend OTP for ${profileLabel}`}
          className={`inline-flex items-center gap-1 rounded px-2 font-bold whitespace-nowrap shrink-0 transition-all ${
            compact ? 'py-0.5 text-[9.5px]' : 'py-1 text-[11px]'
          } ${
            canResend
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-2xs active:scale-[0.97] cursor-pointer'
              : 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 cursor-not-allowed'
          }`}
        >
          <RotateCcw className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
          <span>
            {isCountingDown && !canResend
              ? lang === 'en'
                ? `Resend (${formatOtpMmSs(liveRemainingSec)})`
                : `রিসেন্ড (${formatOtpMmSs(liveRemainingSec)})`
              : lang === 'en'
              ? 'Resend OTP'
              : 'রিসেন্ড OTP'}
          </span>
        </button>
      </div>
    </div>
  );
}
