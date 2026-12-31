import {Check, ExternalLink, Radio, RefreshCw, Zap} from 'lucide-react';
import type {Language, LiveIvacTabStage, LiveTabStageInfo} from '../types';
import {
  isChromeExtension,
  requestExtHuntDateNow,
  retryExtCurrentStep,
} from '../utils/extRuntime';

interface LiveTabStageTrackerBarProps {
  lang: Language;
  liveTabStages: LiveTabStageInfo[];
  frozenTabIds?: number[];
  autoReloadFrozen?: boolean;
  onToggleAutoReloadFrozen?: (next: boolean) => void;
  onFocusLiveTab?: (tabId: number) => void;
  onReloadLiveTab?: (tabId: number) => void;
  onReloadAllFrozen?: () => void;
}

const STEP_LIST: Array<{
  key: string;
  numEn: string;
  numBn: string;
  labelEn: string;
  labelBn: string;
}> = [
  {key: 'signin', numEn: '1', numBn: '১', labelEn: 'Login', labelBn: 'লগইন'},
  {key: 'notice', numEn: '2', numBn: '২', labelEn: 'Notice', labelBn: 'নোটিশ'},
  {key: 'pdf_upload', numEn: '3', numBn: '৩', labelEn: 'PDF', labelBn: 'পিডিএফ'},
  {key: 'slot_check', numEn: '4', numBn: '৪', labelEn: 'Slot', labelBn: 'স্লট'},
  {key: 'payment', numEn: '5', numBn: '৫', labelEn: 'Payment', labelBn: 'পেমেন্ট'},
];

const STAGE_RANK: Record<LiveIvacTabStage, number> = {
  signin: 0,
  otp: 0,
  notice: 1,
  landing: 1,
  pdf_upload: 2,
  form_fill: 2,
  slot_check: 3,
  payment: 4,
  captcha: -1,
  error_recovery: -1,
};

export function LiveTabStageTrackerBar({
  lang,
  liveTabStages,
  frozenTabIds = [],
  autoReloadFrozen = false,
  onToggleAutoReloadFrozen,
  onFocusLiveTab,
  onReloadLiveTab,
  onReloadAllFrozen,
}: LiveTabStageTrackerBarProps) {
  const inExt = isChromeExtension();
  const firstCaptcha = liveTabStages.find((t) => t.captchaActive || t.stage === 'captcha');
  const firstError = liveTabStages.find((t) => Boolean(t.errorCode) || t.stage === 'error_recovery');
  const firstPay = liveTabStages.find((t) => t.stage === 'payment');
  const captchaCount = liveTabStages.filter((t) => t.captchaActive || t.stage === 'captcha').length;
  const errorCount = liveTabStages.filter((t) => Boolean(t.errorCode) || t.stage === 'error_recovery').length;
  const payCount = liveTabStages.filter((t) => t.stage === 'payment').length;

  return (
    <div className="border-b border-slate-200/90 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#08101C]">
      <div className="mx-auto max-w-7xl px-4 md:px-6 py-2.5 space-y-2">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Radio
              className={`h-3.5 w-3.5 shrink-0 ${
                liveTabStages.length > 0
                  ? 'text-emerald-500 motion-safe:animate-pulse'
                  : 'text-slate-400'
              }`}
            />
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'Live IVAC Tab Step-by-Step Tracker'
                : 'প্রতিটি লাইভ IVAC ট্যাবের ধাপ ট্র্যাকার'}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              · {liveTabStages.length} {lang === 'en' ? 'active' : 'ট্যাব চালু'}
            </span>

            {onFocusLiveTab && (
              <div className="flex flex-wrap items-center gap-1">
                {firstCaptcha && (
                  <button
                    type="button"
                    onClick={() => onFocusLiveTab(firstCaptcha.tabId)}
                    className="rounded border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'en' ? `Captcha (${captchaCount})` : `ক্যাপচা (${captchaCount})`}
                  </button>
                )}
                {firstError && (
                  <button
                    type="button"
                    onClick={() => onFocusLiveTab(firstError.tabId)}
                    className="rounded border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'en' ? `Errors (${errorCount})` : `এরর (${errorCount})`}
                  </button>
                )}
                {firstPay && (
                  <button
                    type="button"
                    onClick={() => onFocusLiveTab(firstPay.tabId)}
                    className="rounded border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'en' ? `Pay (${payCount})` : `পেমেন্ট (${payCount})`}
                  </button>
                )}
                {frozenTabIds.length > 0 && onReloadAllFrozen && (
                  <button
                    type="button"
                    onClick={onReloadAllFrozen}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/55 bg-rose-500/15 hover:bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-mono font-bold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    <span>
                      {lang === 'en'
                        ? `Reload Frozen (${frozenTabIds.length})`
                        : `ফ্রিজ রিলোড (${frozenTabIds.length})`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onToggleAutoReloadFrozen && (
              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={autoReloadFrozen}
                  onChange={(e) => onToggleAutoReloadFrozen(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                <span>
                  {lang === 'en' ? 'Auto-reload frozen' : 'ফ্রিজ হলে অটো-রিলোড'}
                </span>
              </label>
            )}
            <span className="hidden md:inline text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Step-by-step: Login → Notice → PDF → Slot → Payment'
                : 'ধাপে ধাপে: লগইন → নোটিশ → পিডিএফ → স্লট → পেমেন্ট'}
            </span>
          </div>
        </div>

        {/* Step-by-Step Pipeline Cards */}
        {liveTabStages.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-5 gap-1.5 flex-1">
              {STEP_LIST.map((step, idx) => (
                <div
                  key={step.key}
                  className="flex items-center gap-1.5 rounded-md border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#09121F] px-2 py-1 text-[10.5px] text-slate-500 dark:text-slate-400 min-w-0"
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 text-[9.5px] font-mono font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                    {lang === 'en' ? step.numEn : step.numBn}
                  </span>
                  <span className="truncate font-semibold">
                    {lang === 'en' ? step.labelEn : step.labelBn}
                  </span>
                  {idx < STEP_LIST.length - 1 && (
                    <span className="ml-auto hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                      →
                    </span>
                  )}
                </div>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              {inExt
                ? lang === 'en'
                  ? 'Open an IVAC tab to track live steps'
                  : 'IVAC ট্যাব খুললেই লাইভ ধাপ দেখাবে'
                : lang === 'en'
                ? 'Live step sync activates in Chrome Extension'
                : 'ক্রোম এক্সটেনশনে IVAC ট্যাব খুললে লাইভ ধাপ দেখাবে'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {liveTabStages.map((tab) => {
              const rank = STAGE_RANK[tab.stage] ?? 0;
              const isCaptcha = tab.captchaActive || tab.stage === 'captcha';
              const isErr = Boolean(tab.errorCode) || tab.stage === 'error_recovery';
              const isPayment = tab.stage === 'payment';
              const isFrozen = frozenTabIds.includes(tab.tabId);

              return (
                <div
                  key={tab.tabId}
                  className={`rounded-lg border px-3 py-2 flex flex-col gap-2 ${
                    isCaptcha
                      ? 'border-amber-500/70 bg-amber-50/80 dark:bg-amber-950/30'
                      : isErr || isFrozen
                      ? 'border-rose-500/70 bg-rose-50/80 dark:bg-rose-950/30'
                      : isPayment
                      ? 'border-emerald-500/65 bg-emerald-50/80 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624]'
                  }`}
                >
                  {/* Tab Title & Quick Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[10.5px] font-bold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                        #{tab.tabId}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {tab.profileLabel || 'IVAC Profile'}
                      </span>
                      {isCaptcha && (
                        <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[9.5px] font-extrabold text-slate-950 motion-safe:animate-pulse shrink-0">
                          CAPTCHA
                        </span>
                      )}
                      {isErr && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white shrink-0">
                          {tab.errorCode || 'ERR'} #{tab.retryCount || 1}
                        </span>
                      )}
                      {isFrozen && !isErr && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white shrink-0">
                          {lang === 'en' ? 'FROZEN' : 'ফ্রিজ'}
                        </span>
                      )}
                      {isPayment && (
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white shrink-0">
                          {lang === 'en' ? 'PAYMENT ✓' : 'পেমেন্ট ✓'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {tab.stage === 'slot_check' && (
                        <button
                          type="button"
                          onClick={() => requestExtHuntDateNow(tab.profileId, true)}
                          title={
                            lang === 'en'
                              ? 'Hunt date & click Continue Booking now'
                              : 'এখনই ডেট সিলেক্ট ও Continue Booking করুন'
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Zap className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Book' : 'বুক'}</span>
                        </button>
                      )}
                      {(tab.stage === 'notice' || tab.stage === 'pdf_upload') && (
                        <button
                          type="button"
                          onClick={() =>
                            retryExtCurrentStep(
                              tab.stage === 'pdf_upload' ? 'pdf_upload' : 'confirm_modal'
                            )
                          }
                          title={
                            lang === 'en'
                              ? 'Retry Confirm / PDF step now'
                              : 'Confirm / PDF ধাপটি আবার চেষ্টা করুন'
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>{lang === 'en' ? 'Retry' : 'রিট্রাই'}</span>
                        </button>
                      )}
                      {onReloadLiveTab && (isErr || isFrozen) && (
                        <button
                          type="button"
                          onClick={() => onReloadLiveTab(tab.tabId)}
                          title={lang === 'en' ? 'Reload tab' : 'ট্যাব রিলোড করুন'}
                          className="inline-flex items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      )}
                      {onFocusLiveTab && (
                        <button
                          type="button"
                          onClick={() => onFocusLiveTab(tab.tabId)}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Focus' : 'ট্যাব দেখুন'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step-by-Step Numbered Progress Rail */}
                  <div className="grid grid-cols-5 gap-1">
                    {STEP_LIST.map((step, idx) => {
                      const done = rank >= 0 && idx < rank;
                      const current = rank >= 0 && idx === rank;
                      const isBlockedStep = (isCaptcha || isErr) && idx === Math.max(0, rank);
                      return (
                        <div
                          key={step.key}
                          className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold transition-colors min-w-0 ${
                            isBlockedStep
                              ? 'border-amber-500 bg-amber-500/20 text-amber-900 dark:text-amber-200'
                              : done
                              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                              : current
                              ? 'border-sky-500 bg-sky-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8.5px] font-mono font-extrabold shrink-0 ${
                              done
                                ? 'bg-emerald-600 text-white'
                                : current
                                ? 'bg-white/25 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {done ? <Check className="h-2.5 w-2.5" /> : lang === 'en' ? step.numEn : step.numBn}
                          </span>
                          <span className="truncate">
                            {lang === 'en' ? step.labelEn : step.labelBn}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {tab.hint && (
                    <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate">
                      {tab.hint}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
