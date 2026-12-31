import {
  AlertTriangle,
  CreditCard,
  ExternalLink,
  Flame,
  Focus,
  Gauge,
  GitBranch,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {useMemo} from 'react';
import type {
  Language,
  LiveTabStageInfo,
  RetryPresetId,
  SmartRetryConfig,
} from '../types';

export type RateLimitShieldMode = 'turbo' | 'balanced' | 'stealth';

interface RushCommandCenterProps {
  lang: Language;
  liveTabStages: LiveTabStageInfo[];
  smartRetry: SmartRetryConfig;
  nowMs: number;
  runningCount: number;
  selectedCount: number;
  dropFocusMode: boolean;
  showSecondaryTools: boolean;
  staggerApplied: boolean;
  onToggleDropFocusMode?: () => void;
  onToggleSecondaryTools: () => void;
  onFocusLiveTab?: (tabId: number) => void;
  onReloadLiveTab?: (tabId: number) => void;
  onSelectShieldPreset: (preset: RetryPresetId, staggerMs: number) => void;
  onApplyAntiBlockStagger: () => void;
  onCancelCooldown: () => void;
  onRotateFailoverNow?: () => void;
}

interface PriorityTabAction {
  tab: LiveTabStageInfo;
  kind: 'payment' | 'captcha' | 'otp' | 'block';
  priority: number;
  actionLabelEn: string;
  actionLabelBn: string;
  statusEn: string;
  statusBn: string;
}

export function RushCommandCenter({
  lang,
  liveTabStages,
  smartRetry,
  nowMs,
  runningCount,
  selectedCount,
  dropFocusMode,
  showSecondaryTools,
  staggerApplied,
  onToggleDropFocusMode,
  onToggleSecondaryTools,
  onFocusLiveTab,
  onReloadLiveTab,
  onSelectShieldPreset,
  onApplyAntiBlockStagger,
  onCancelCooldown,
  onRotateFailoverNow,
}: RushCommandCenterProps) {
  const {urgentTabs, counts, rateBlockTabs} = useMemo(() => {
    const actions: PriorityTabAction[] = [];
    let payment = 0;
    let captcha = 0;
    let otp = 0;
    let block = 0;
    const rateBlocks: LiveTabStageInfo[] = [];

    for (const tab of liveTabStages) {
      const code = String(tab.errorCode || '').toUpperCase();
      const isPay = tab.stage === 'payment';
      const isCap = Boolean(tab.captchaActive) || tab.stage === 'captcha';
      const isOtp = tab.stage === 'otp';
      const isRateOrErr =
        tab.stage === 'error_recovery' ||
        /(403|429|503|502|504|CF|BLOCK|RATE|MAINT|BLANK)/.test(code);

      if (isRateOrErr) {
        rateBlocks.push(tab);
      }

      if (isPay) {
        payment += 1;
        actions.push({
          tab,
          kind: 'payment',
          priority: 0,
          actionLabelEn: 'Open Pay Tab',
          actionLabelBn: 'পেমেন্ট ট্যাবে যান',
          statusEn: 'Payment Ready',
          statusBn: 'পেমেন্ট প্রস্তুত',
        });
      } else if (isCap) {
        captcha += 1;
        actions.push({
          tab,
          kind: 'captcha',
          priority: 1,
          actionLabelEn: 'Solve Captcha',
          actionLabelBn: 'ক্যাপচা সলভ করুন',
          statusEn: 'Captcha Waiting',
          statusBn: 'ক্যাপচা অপেক্ষায়',
        });
      } else if (isOtp) {
        otp += 1;
        actions.push({
          tab,
          kind: 'otp',
          priority: 2,
          actionLabelEn: 'Focus OTP Tab',
          actionLabelBn: 'OTP ট্যাবে যান',
          statusEn: 'OTP Input Open',
          statusBn: 'OTP বক্স খোলা',
        });
      } else if (isRateOrErr) {
        block += 1;
        actions.push({
          tab,
          kind: 'block',
          priority: 3,
          actionLabelEn: 'Inspect Tab',
          actionLabelBn: 'ট্যাব দেখুন',
          statusEn: code ? `Blocked (${code})` : 'Server Recovery',
          statusBn: code ? `ব্লক (${code})` : 'সার্ভার রিকভারি',
        });
      }
    }

    actions.sort((a, b) => a.priority - b.priority || b.tab.updatedAt - a.tab.updatedAt);
    return {
      urgentTabs: actions,
      counts: {payment, captcha, otp, block},
      rateBlockTabs: rateBlocks,
    };
  }, [liveTabStages]);

  const cooldownSec =
    smartRetry.cooldownUntil && smartRetry.cooldownUntil > nowMs
      ? Math.ceil((smartRetry.cooldownUntil - nowMs) / 1000)
      : 0;
  const blockHeat =
    cooldownSec > 0 || rateBlockTabs.length >= 2 || smartRetry.consecutiveBlocks >= 2
      ? 'hot'
      : rateBlockTabs.length === 1 || smartRetry.consecutiveBlocks === 1
      ? 'watch'
      : 'clear';

  return (
    <section
      aria-label={lang === 'en' ? '12 PM Rush Command Center' : '১২টা ড্রপ কমান্ড সেন্টার'}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] overflow-hidden"
    >
      {/* Top Row: Live Tab Attention Summary + Rate-Limit Shield + Focus/Drawer Controls */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {lang === 'en' ? 'Live Tab Command' : 'লাইভ ট্যাব কমান্ড'}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>
              {liveTabStages.length} {lang === 'en' ? 'tabs' : 'ট্যাব'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={counts.payment > 0 ? 'font-bold text-emerald-600 dark:text-emerald-400' : ''}>
              {lang === 'en' ? `Pay ${counts.payment}` : `পেমেন্ট ${counts.payment}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className={counts.captcha > 0 ? 'font-bold text-amber-600 dark:text-amber-400' : ''}>
              {lang === 'en' ? `Captcha ${counts.captcha}` : `ক্যাপচা ${counts.captcha}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className={counts.otp > 0 ? 'font-bold text-sky-600 dark:text-sky-400' : ''}>
              {lang === 'en' ? `OTP ${counts.otp}` : `OTP ${counts.otp}`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                blockHeat === 'hot'
                  ? 'font-bold text-rose-600 dark:text-rose-400'
                  : blockHeat === 'watch'
                  ? 'font-bold text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }
            >
              {blockHeat === 'hot'
                ? lang === 'en'
                  ? `403/429 Hot (${rateBlockTabs.length || smartRetry.consecutiveBlocks})`
                  : `৪০৩/৪২৯ ব্লক (${rateBlockTabs.length || smartRetry.consecutiveBlocks})`
                : blockHeat === 'watch'
                ? lang === 'en'
                  ? '403/429 Watch'
                  : '৪০৩/৪২৯ সতর্কতা'
                : lang === 'en'
                ? 'Shield Clear'
                : 'শিল্ড নিরাপদ'}
            </span>
          </div>
        </div>

        {/* Right Controls: Anti-429 Pacing Segmented Selector + Stagger + Focus Mode + More Tools */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label={lang === 'en' ? 'Rate-limit shield pacing preset' : 'রেট-লিমিট শিল্ড প্রিসেট'}
          >
            {(
              [
                {
                  id: 'stealth' as RetryPresetId,
                  staggerMs: 1200,
                  en: 'Shield 4s',
                  bn: 'শিল্ড ৪সে.',
                  Icon: ShieldCheck,
                },
                {
                  id: 'balanced' as RetryPresetId,
                  staggerMs: 650,
                  en: 'Safe 2s',
                  bn: 'সেফ ২সে.',
                  Icon: Gauge,
                },
                {
                  id: 'turbo' as RetryPresetId,
                  staggerMs: 250,
                  en: 'Turbo 0.7s',
                  bn: 'টার্বো ০.৭সে.',
                  Icon: Flame,
                },
              ] as const
            ).map(({id, staggerMs, en, bn, Icon}) => {
              const active = smartRetry.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectShieldPreset(id, staggerMs)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? id === 'stealth'
                        ? 'bg-sky-600 text-white'
                        : id === 'balanced'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{lang === 'en' ? en : bn}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onApplyAntiBlockStagger}
            title={
              lang === 'en'
                ? 'Offset retry timing across multiple profiles so tabs never hit IVAC simultaneously (reduces 403/429 blocks)'
                : 'একাধিক প্রোফাইলের রিট্রাই টাইম আলাদা করে দেয় যাতে একসাথে হিট হয়ে ৪০৩/৪২৯ ব্লক না হয়'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              staggerApplied
                ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1827] text-slate-700 dark:text-slate-200 hover:border-sky-500/50'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              {staggerApplied
                ? lang === 'en'
                  ? 'Stagger Active'
                  : 'স্ট্যাগার চালু'
                : lang === 'en'
                ? 'Anti-429 Stagger'
                : 'অ্যান্টি-৪২৯ স্ট্যাগার'}
            </span>
          </button>

          {onToggleDropFocusMode && (
            <button
              type="button"
              onClick={onToggleDropFocusMode}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                dropFocusMode
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1827] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Focus className="h-3.5 w-3.5 shrink-0" />
              <span>
                {dropFocusMode
                  ? lang === 'en'
                    ? 'Rush Focus: ON'
                    : 'রাশ ফোকাস: চালু'
                  : lang === 'en'
                  ? 'Rush Focus'
                  : 'রাশ ফোকাস'}
              </span>
            </button>
          )}

          {!dropFocusMode && (
            <button
              type="button"
              onClick={onToggleSecondaryTools}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1827] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>
                {showSecondaryTools
                  ? lang === 'en'
                    ? 'Hide Extra Bars'
                    : 'অতিরিক্ত বার লুকান'
                  : lang === 'en'
                  ? 'Extra Bars'
                  : 'অতিরিক্ত বার'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Cooldown / 429 Shield Alert Strip when active */}
      {cooldownSec > 0 && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold">
              {lang === 'en'
                ? `403/429 Shield Cooldown: ${cooldownSec}s remaining`
                : `৪০৩/৪২৯ শিল্ড কুলডাউন: ${cooldownSec}সে. বাকি`}
            </span>
            <span className="text-[11px] opacity-85 truncate">
              ·{' '}
              {lang === 'en'
                ? smartRetry.cooldownReasonEn || 'Pacing tabs automatically to clear rate limit'
                : smartRetry.cooldownReasonBn || 'রেট লিমিট এড়াতে ট্যাবগুলো স্বয়ংক্রিয়ভাবে বিরতিতে আছে'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRotateFailoverNow && runningCount > 0 && (
              <button
                type="button"
                onClick={onRotateFailoverNow}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/50 bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                <GitBranch className="h-3 w-3" />
                <span>{lang === 'en' ? 'Failover Profile' : 'ফেইলওভার করুন'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelCooldown}
              className="inline-flex items-center gap-1 rounded-md bg-amber-600 hover:bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              <span>{lang === 'en' ? 'Resume Now' : 'এখনই চালু'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Priority Action Radar: Only tabs needing immediate operator attention (Pay -> Captcha -> OTP -> 403/429 Block) */}
      {urgentTabs.length > 0 ? (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {urgentTabs.map((item) => {
            const ageSec = Math.max(0, Math.floor((nowMs - (item.tab.updatedAt || nowMs)) / 1000));
            const Icon =
              item.kind === 'payment'
                ? CreditCard
                : item.kind === 'captcha'
                ? AlertTriangle
                : item.kind === 'otp'
                ? KeyRound
                : ShieldAlert;
            const toneText =
              item.kind === 'payment'
                ? 'text-emerald-700 dark:text-emerald-300'
                : item.kind === 'captcha'
                ? 'text-amber-700 dark:text-amber-300'
                : item.kind === 'otp'
                ? 'text-sky-700 dark:text-sky-300'
                : 'text-rose-700 dark:text-rose-300';
            const btnClass =
              item.kind === 'payment'
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : item.kind === 'captcha'
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : item.kind === 'otp'
                ? 'bg-sky-600 hover:bg-sky-500 text-white'
                : 'bg-rose-600 hover:bg-rose-500 text-white';

            return (
              <div
                key={`${item.kind}-${item.tab.tabId}`}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/50 dark:bg-[#08101C]/70"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <Icon className={`h-4 w-4 shrink-0 ${toneText}`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className={`font-bold ${toneText}`}>
                        {lang === 'en' ? item.statusEn : item.statusBn}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.tab.profileLabel || 'IVAC Profile'}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Tab #{item.tab.tabId} · {ageSec}s
                      </span>
                    </div>
                    {item.tab.hint && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.tab.hint}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onFocusLiveTab && (
                    <button
                      type="button"
                      onClick={() => onFocusLiveTab(item.tab.tabId)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${btnClass}`}
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span>{lang === 'en' ? item.actionLabelEn : item.actionLabelBn}</span>
                    </button>
                  )}
                  {item.kind === 'block' && onReloadLiveTab && (
                    <button
                      type="button"
                      onClick={() => onReloadLiveTab(item.tab.tabId)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1827] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3 shrink-0" />
                      <span>{lang === 'en' ? 'Reload' : 'রিলোড'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            {liveTabStages.length > 0
              ? lang === 'en'
                ? 'All live IVAC tabs are running smoothly — Captcha, OTP, Payment, or 403/429 alerts will pin here immediately.'
                : 'সব লাইভ IVAC ট্যাব স্বাভাবিকভাবে চলছে — ক্যাপচা, OTP, পেমেন্ট বা ৪০৩/৪২৯ ব্লক এলেই এখানে সাথে সাথে দেখাবে।'
              : lang === 'en'
              ? `Ready for 12 PM rush · ${selectedCount} profile(s) selected · Open live IVAC tabs to track Pay, Captcha, OTP, and 403/429 status here.`
              : `১২টা ড্রপের জন্য প্রস্তুত · ${selectedCount}টি প্রোফাইল নির্বাচিত · পেমেন্ট, ক্যাপচা, OTP ও ৪০৩/৪২৯ ট্র্যাক করতে IVAC ট্যাব খুলুন।`}
          </span>
          {runningCount > 1 && !staggerApplied && (
            <button
              type="button"
              onClick={onApplyAntiBlockStagger}
              className="text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer whitespace-nowrap"
            >
              {lang === 'en'
                ? `Stagger ${runningCount} running tabs to prevent 429`
                : `৪২৯ এড়াতে ${runningCount}টি ট্যাবের টাইম আলাদা করুন`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
