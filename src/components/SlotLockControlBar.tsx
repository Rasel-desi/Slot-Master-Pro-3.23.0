import {Clock, CreditCard, ExternalLink, Lock, ShieldCheck, Zap} from 'lucide-react';
import type {Language} from '../types';
import {
  formatHoldCountdown,
  getSlotLockHoldRemainingSec,
  type PreferredTimeWindow,
  type SlotLockClaim,
  type SlotLockConfig,
} from '../utils/slotLock';

interface SlotLockControlBarProps {
  lang: Language;
  config: SlotLockConfig;
  activeHold?: SlotLockClaim | null;
  nowMs: number;
  onChange: (next: SlotLockConfig) => void;
  onFocusPaymentTab?: (tabId: number, paymentUrl?: string) => void;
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
  nowMs,
  onChange,
  onFocusPaymentTab,
}: SlotLockControlBarProps) {
  const remainingSec = getSlotLockHoldRemainingSec(activeHold, nowMs);
  const hasLiveHold = Boolean(activeHold && remainingSec > 0);
  const urgentHold = hasLiveHold && remainingSec <= 90;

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
        </div>
      </div>

      {hasLiveHold && activeHold && (
        <div
          className={`rounded-md border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
            urgentHold
              ? 'border-rose-500/60 bg-rose-500/15 text-rose-900 dark:text-rose-100'
              : 'border-emerald-500/55 bg-emerald-500/15 text-emerald-900 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-2 text-xs min-w-0">
            <Lock className={`h-4 w-4 shrink-0 ${urgentHold ? 'text-rose-600 animate-pulse' : 'text-emerald-600'}`} />
            <div className="min-w-0">
              <div className="font-bold truncate">
                {lang === 'en'
                  ? `SLOT LOCKED — ${activeHold.profileLabel} (${activeHold.date} · ${activeHold.timeSlot})`
                  : `স্লট লক হয়েছে — ${activeHold.profileLabel} (${activeHold.date} · ${activeHold.timeSlot})`}
              </div>
              <div className="text-[10.5px] opacity-85">
                {lang === 'en'
                  ? 'Complete payment before the hold timer expires.'
                  : 'হোল্ড টাইম শেষ হওয়ার আগেই দ্রুত পেমেন্ট সম্পন্ন করুন।'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`rounded-md px-2 py-1 text-xs font-mono font-extrabold tabular-nums ${
                urgentHold
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
              }`}
            >
              {formatHoldCountdown(remainingSec)}
            </span>
            {onFocusPaymentTab && (typeof activeHold.tabId === 'number' || activeHold.paymentUrl) && (
              <button
                type="button"
                onClick={() => onFocusPaymentTab(activeHold.tabId || 0, activeHold.paymentUrl)}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-white dark:text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Pay Now' : 'এখনই পেমেন্ট'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
