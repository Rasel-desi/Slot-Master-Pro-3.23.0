import {useState} from 'react';
import {
  Check,
  Clock,
  Cookie,
  Copy,
  CreditCard,
  ExternalLink,
  Lock,
  RotateCcw,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import type {Language} from '../types';
import {
  formatHoldCountdown,
  getSlotLockHoldRemainingSec,
  type PaymentSessionRecoverySnapshot,
  type PreferredTimeWindow,
  type SlotLockClaim,
  type SlotLockConfig,
} from '../utils/slotLock';

interface SlotLockControlBarProps {
  lang: Language;
  config: SlotLockConfig;
  activeHold?: SlotLockClaim | null;
  activeClaimCount?: number;
  slotLockClaims?: SlotLockClaim[];
  recoverySnapshot?: PaymentSessionRecoverySnapshot | null;
  nowMs: number;
  restoringPayment?: boolean;
  onChange: (next: SlotLockConfig) => void;
  onHuntAllNow?: () => void;
  onFocusPaymentTab?: (tabId: number, paymentUrl?: string) => void;
  onRestoreAndRetryPayment?: () => void;
  onCopySessionCookies?: () => Promise<boolean> | boolean | void;
  onClearRecoverySnapshot?: () => void;
}

const TIME_WINDOWS: {id: PreferredTimeWindow; en: string; bn: string}[] = [
  {id: 'earliest', en: 'Earliest', bn: 'সবার আগে'},
  {id: 'morning', en: 'Morning', bn: 'সকাল'},
  {id: 'midday', en: 'Midday', bn: 'দুপুর'},
  {id: 'afternoon', en: 'Afternoon', bn: 'বিকেল'},
  {id: 'any', en: 'Any', bn: 'যেকোনো'},
];

export function SlotLockControlBar({
  lang,
  config,
  activeHold = null,
  activeClaimCount = 0,
  slotLockClaims = [],
  recoverySnapshot = null,
  nowMs,
  restoringPayment = false,
  onChange,
  onHuntAllNow,
  onFocusPaymentTab,
  onRestoreAndRetryPayment,
  onCopySessionCookies,
  onClearRecoverySnapshot,
}: SlotLockControlBarProps) {
  const [copiedCookies, setCopiedCookies] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);

  const liveClaims = slotLockClaims
    .filter((c) => c && c.expiresAt > nowMs)
    .sort((a, b) => {
      const aPay = a.status === 'payment_locked' ? 0 : 1;
      const bPay = b.status === 'payment_locked' ? 0 : 1;
      if (aPay !== bPay) return aPay - bPay;
      return b.claimedAt - a.claimedAt;
    });
  const effectiveClaimCount = Math.max(activeClaimCount, liveClaims.length);
  const conflictSlotCounts = liveClaims.reduce<Record<string, number>>((acc, c) => {
    const key = (c.date || c.slotKey || '').split('|')[0].trim().toUpperCase();
    if (key) acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const holdRemainingSec = getSlotLockHoldRemainingSec(activeHold, nowMs);
  const recoveryRemainingSec =
    recoverySnapshot && recoverySnapshot.status !== 'completed'
      ? getSlotLockHoldRemainingSec({expiresAt: recoverySnapshot.expiresAt}, nowMs)
      : 0;
  const hasLiveHold = Boolean(activeHold && holdRemainingSec > 0);
  const hasActiveRecovery = Boolean(
    recoverySnapshot && recoverySnapshot.status !== 'completed' && recoveryRemainingSec > 0
  );
  const showBanner = hasLiveHold || hasActiveRecovery;
  const effectiveRemainingSec = hasLiveHold ? holdRemainingSec : recoveryRemainingSec;
  const urgentHold = showBanner && effectiveRemainingSec > 0 && effectiveRemainingSec <= 90;

  const bannerProfile =
    activeHold?.profileLabel || recoverySnapshot?.profileLabel || 'Active Profile';
  const bannerDate = activeHold?.date || recoverySnapshot?.date || '';
  const bannerSlot = activeHold?.timeSlot || recoverySnapshot?.timeSlot || '';
  const bannerUrl = activeHold?.paymentUrl || recoverySnapshot?.paymentUrl || '';
  const bannerTabId = activeHold?.tabId || recoverySnapshot?.tabId || 0;
  const cookieCount = recoverySnapshot?.cookieCount || 0;
  const retryCount = recoverySnapshot?.retryCount || 0;
  const maxRetries = recoverySnapshot?.maxRetries || 5;
  const lastErrorCode = recoverySnapshot?.lastErrorCode || '';

  const handleCopyClick = async () => {
    if (!onCopySessionCookies) return;
    const ok = await onCopySessionCookies();
    if (ok !== false) {
      setCopiedCookies(true);
      window.setTimeout(() => setCopiedCookies(false), 2200);
    }
  };

  return (
    <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/[0.05] dark:bg-emerald-950/15 px-3 py-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChange({...config, enabled: !config.enabled})}
            title={
              lang === 'en'
                ? 'Fast single-flight slot booking & payment handoff mode'
                : 'দ্রুততম সময়ে ফাঁকা স্লট বুক করে লক ও পেমেন্ট পেজে নেওয়ার মোড'
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.enabled
                ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span>
              {config.enabled
                ? lang === 'en'
                  ? 'Express Slot-Lock: ON'
                  : 'দ্রুত স্লট-লক: চালু'
                : lang === 'en'
                ? 'Express Slot-Lock: OFF'
                : 'দ্রুত স্লট-লক: বন্ধ'}
            </span>
          </button>

          {onHuntAllNow && (
            <button
              type="button"
              onClick={onHuntAllNow}
              title={
                lang === 'en'
                  ? 'Immediately lock the earliest open date and dispatch booking confirmation across all live date tabs'
                  : 'সব লাইভ ডেট ট্যাবে সাথে সাথে সর্বপ্রথম ফাঁকা তারিখ লক করে বুকিং কনফার্মেশন পাঠান'
              }
              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/60 bg-cyan-600 hover:bg-cyan-700 text-white px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Zap className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Hunt All Now' : 'সব ট্যাবে হান্ট'}</span>
            </button>
          )}

          {effectiveClaimCount > 0 && (
            <button
              type="button"
              onClick={() => setShowTimeline((prev) => !prev)}
              title={
                lang === 'en'
                  ? 'Toggle per-profile slot lock & conflict timeline'
                  : 'প্রোফাইল অনুযায়ী স্লট লক ও সংঘর্ষ টাইমলাইন দেখুন'
              }
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold whitespace-nowrap cursor-pointer transition-colors ${
                showTimeline
                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                  : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <Lock className="h-2.5 w-2.5 shrink-0" />
              <span>
                {lang === 'en'
                  ? `${effectiveClaimCount} Locked · Timeline`
                  : `${effectiveClaimCount}টি লক · টাইমলাইন`}
              </span>
            </button>
          )}

          <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0A1320] px-1.5 py-0.5">
            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
              {lang === 'en' ? 'Slot:' : 'সময়:'}
            </span>
            {TIME_WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onChange({...config, preferredTimeWindow: w.id})}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  config.preferredTimeWindow === w.id
                    ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {lang === 'en' ? w.en : w.bn}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange({...config, collisionGuard: !config.collisionGuard})}
            title={
              lang === 'en'
                ? 'Prevent two of your own tabs/profiles from hitting the exact same slot'
                : 'নিজের দুটি ট্যাব বা প্রোফাইল যাতে একই স্লটে একসাথে হিট না করে'
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.collisionGuard
                ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-800 dark:text-cyan-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Collision Guard' : 'কলিশন গার্ড'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({...config, autoFocusPaymentTab: !config.autoFocusPaymentTab})}
            title={
              lang === 'en'
                ? 'Automatically bring the payment checkout tab to the front the instant a slot locks'
                : 'স্লট লক হওয়ামাত্র পেমেন্ট ট্যাব অটোমেটিক সামনে আনবে'
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.autoFocusPaymentTab
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <CreditCard className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Auto-Focus Pay' : 'অটো পেমেন্ট ফোকাস'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...config,
                preserveSessionCookieOnLock: !config.preserveSessionCookieOnLock,
              })
            }
            title={
              lang === 'en'
                ? 'Automatically snapshot IVAC & payment gateway session cookies the instant a slot is locked'
                : 'স্লট লক হওয়ার সাথে সাথেই IVAC ও পেমেন্ট সেশন কুকি স্বয়ংক্রিয়ভাবে কপি করে রাখবে'
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.preserveSessionCookieOnLock
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Cookie className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Cookie Backup' : 'কুকি ব্যাকআপ'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({...config, autoRetryPaymentLoad: !config.autoRetryPaymentLoad})}
            title={
              lang === 'en'
                ? 'If the payment page fails to load (500/502/503/timeout), restore saved session cookies and retry automatically'
                : 'পেমেন্ট পেজ লোড না হলে সংরক্ষিত কুকি বসিয়ে অটো-রিট্রাই করবে'
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              config.autoRetryPaymentLoad
                ? 'border-violet-500/45 bg-violet-500/15 text-violet-800 dark:text-violet-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Pay Auto-Retry' : 'পেমেন্ট অটো-রিট্রাই'}</span>
          </button>

          {config.autoRetryPaymentLoad && (
            <div className="inline-flex items-center gap-1 rounded-md border border-violet-500/35 bg-white/85 dark:bg-[#0A1320] px-1.5 py-0.5 text-[10px]">
              <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold">
                <span className="sr-only">Max retries</span>
                <select
                  value={config.paymentAutoRetryMax ?? 3}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      paymentAutoRetryMax: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                    })
                  }
                  aria-label={lang === 'en' ? 'Max payment auto-retries' : 'সর্বোচ্চ অটো-রিট্রাই'}
                  className="bg-transparent font-mono font-bold text-violet-800 dark:text-violet-300 outline-none cursor-pointer"
                >
                  {[1, 2, 3, 5, 8, 10].map((n) => (
                    <option key={n} value={n} className="bg-white dark:bg-[#0B1422] text-slate-900 dark:text-slate-100">
                      {n}x
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-slate-400">·</span>
              <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold">
                <span className="sr-only">Retry delay seconds</span>
                <select
                  value={config.paymentAutoRetryDelaySec ?? 3}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      paymentAutoRetryDelaySec: Math.max(1, Math.min(15, Number(e.target.value) || 3)),
                    })
                  }
                  aria-label={lang === 'en' ? 'Payment auto-retry delay seconds' : 'অটো-রিট্রাই বিরতি (সেকেন্ড)'}
                  className="bg-transparent font-mono font-bold text-violet-800 dark:text-violet-300 outline-none cursor-pointer"
                >
                  {[1, 2, 3, 5, 8, 10, 15].map((s) => (
                    <option key={s} value={s} className="bg-white dark:bg-[#0B1422] text-slate-900 dark:text-slate-100">
                      {s}s
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </div>

      {showBanner && (
        <div
          className={`rounded-md border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
            urgentHold
              ? 'border-rose-500/60 bg-rose-500/15 text-rose-900 dark:text-rose-100'
              : 'border-emerald-500/55 bg-emerald-500/15 text-emerald-900 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-start gap-2 text-xs min-w-0">
            <Lock
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                urgentHold ? 'text-rose-600 animate-pulse' : 'text-emerald-600'
              }`}
            />
            <div className="min-w-0 space-y-0.5">
              <div className="font-bold truncate">
                {lang === 'en'
                  ? `SLOT LOCKED — ${bannerProfile}${bannerDate ? ` (${bannerDate}${bannerSlot ? ` · ${bannerSlot}` : ''})` : ''}`
                  : `স্লট লক হয়েছে — ${bannerProfile}${bannerDate ? ` (${bannerDate}${bannerSlot ? ` · ${bannerSlot}` : ''})` : ''}`}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] opacity-90">
                <span>
                  {lang === 'en'
                    ? 'Complete payment before hold expires.'
                    : 'হোল্ড টাইম শেষ হওয়ার আগেই দ্রুত পেমেন্ট সম্পন্ন করুন।'}
                </span>
                {cookieCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-200">
                    <Cookie className="h-3 w-3 shrink-0" />
                    {lang === 'en'
                      ? `${cookieCount} Session Cookies Saved`
                      : `${cookieCount}টি সেশন কুকি সংরক্ষিত`}
                  </span>
                )}
                {retryCount > 0 && (
                  <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                    {lang === 'en'
                      ? `Retry #${retryCount}/${maxRetries}${lastErrorCode ? ` · ${lastErrorCode}` : ''}`
                      : `রিট্রাই #${retryCount}/${maxRetries}${lastErrorCode ? ` · ${lastErrorCode}` : ''}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span
              className={`rounded-md px-2 py-1 text-xs font-mono font-extrabold tabular-nums ${
                urgentHold
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
              }`}
            >
              {formatHoldCountdown(effectiveRemainingSec)}
            </span>

            {onRestoreAndRetryPayment && (
              <button
                type="button"
                disabled={restoringPayment}
                onClick={onRestoreAndRetryPayment}
                title={
                  lang === 'en'
                    ? 'Re-inject saved session cookies and reload/reopen the locked payment page'
                    : 'সংরক্ষিত সেশন কুকি আবার বসিয়ে লক করা পেমেন্ট পেজ রিট্রাই করুন'
                }
                className="inline-flex items-center gap-1 rounded-md border border-violet-600/50 bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className={`h-3 w-3 shrink-0 ${restoringPayment ? 'animate-spin' : ''}`} />
                <span>
                  {lang === 'en' ? 'Restore & Retry' : 'কুকি দিয়ে রিট্রাই'}
                </span>
              </button>
            )}

            {onCopySessionCookies && (
              <button
                type="button"
                onClick={handleCopyClick}
                title={
                  lang === 'en'
                    ? 'Copy saved payment session cookies to clipboard for backup'
                    : 'ব্যাকআপ হিসেবে সংরক্ষিত পেমেন্ট সেশন কুকি কপি করুন'
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-400/50 dark:border-slate-600 bg-white/90 hover:bg-white dark:bg-slate-900 dark:hover:bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                {copiedCookies ? (
                  <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 shrink-0" />
                )}
                <span>
                  {copiedCookies
                    ? lang === 'en'
                      ? 'Copied!'
                      : 'কপি হয়েছে!'
                    : lang === 'en'
                    ? 'Copy Cookies'
                    : 'কুকি কপি'}
                </span>
              </button>
            )}

            {onFocusPaymentTab && (bannerTabId > 0 || Boolean(bannerUrl)) && (
              <button
                type="button"
                onClick={() => onFocusPaymentTab(bannerTabId, bannerUrl)}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-white dark:text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Pay Now' : 'এখনই পেমেন্ট'}</span>
              </button>
            )}

            {onClearRecoverySnapshot && (
              <button
                type="button"
                onClick={onClearRecoverySnapshot}
                aria-label={lang === 'en' ? 'Dismiss locked slot hold' : 'লক ব্যানার বন্ধ করুন'}
                className="inline-flex items-center justify-center rounded-md p-1 text-current/70 hover:text-current hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Per-Profile Slot Lock & Conflict Timeline */}
      {showTimeline && (
        <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-[#070E17] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-500" />
              {lang === 'en'
                ? 'Per-Profile Slot Lock & Conflict Timeline'
                : 'প্রোফাইল অনুযায়ী স্লট লক ও সংঘর্ষ টাইমলাইন'}
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {liveClaims.length} {lang === 'en' ? 'active' : 'সক্রিয়'}
            </span>
          </div>

          {liveClaims.length === 0 ? (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
              {lang === 'en'
                ? 'No active profile slot locks right now.'
                : 'এই মুহূর্তে কোনো সক্রিয় স্লট লক নেই।'}
            </div>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {liveClaims.map((claim) => {
                const remSec = getSlotLockHoldRemainingSec(claim, nowMs);
                const dateKey = (claim.date || claim.slotKey || '').split('|')[0].trim().toUpperCase();
                const isSharedDate = Boolean(dateKey && (conflictSlotCounts[dateKey] || 0) > 1);
                const isPayLocked = claim.status === 'payment_locked';
                return (
                  <div
                    key={`${claim.profileId}-${claim.slotKey}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] ${
                      isPayLocked
                        ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                        : isSharedDate
                        ? 'border-amber-500/45 bg-amber-500/[0.08]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1624]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isPayLocked ? 'bg-emerald-500 animate-pulse' : isSharedDate ? 'bg-amber-500' : 'bg-cyan-500'
                        }`}
                      />
                      <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
                        {claim.profileLabel || claim.profileId}
                      </span>
                      <span className="font-mono text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                        {claim.date || '—'}
                        {claim.timeSlot ? ` · ${claim.timeSlot}` : ''}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
                          isPayLocked
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : isSharedDate
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                            : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        {isPayLocked
                          ? lang === 'en'
                            ? 'Payment Hold'
                            : 'পেমেন্ট হোল্ড'
                          : isSharedDate
                          ? lang === 'en'
                            ? 'Conflict Guarded'
                            : 'সংঘর্ষ সুরক্ষিত'
                          : lang === 'en'
                          ? 'Claimed'
                          : 'লক করা'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10.5px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {formatHoldCountdown(remSec)}
                      </span>
                      {onFocusPaymentTab && ((claim.tabId ?? 0) > 0 || Boolean(claim.paymentUrl)) && (
                        <button
                          type="button"
                          onClick={() => onFocusPaymentTab(claim.tabId ?? 0, claim.paymentUrl)}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1421] px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-cyan-500 cursor-pointer"
                        >
                          {lang === 'en' ? 'Tab' : 'ট্যাব'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
