import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {DEMO_PROFILE_ID} from '../data/ivacCatalog';
import {
  selectNextFailoverCandidate,
  type FailoverRotationEvent,
} from '../utils/runnerSafeguards';
import type {
  Language,
  LiveTabStageInfo,
  ProfileSettings,
  RoundRobinState,
  SmartRetryConfig,
} from '../types';

interface FailoverRecoveryBadgeProps {
  lang: Language;
  profiles: ProfileSettings[];
  profileStates: Record<string, RoundRobinState>;
  liveTabStages: LiveTabStageInfo[];
  smartRetry: SmartRetryConfig;
  nowMs: number;
  failoverHistory?: FailoverRotationEvent[];
  onSelectProfile?: (profileId: string) => void;
  onCancelCooldown?: () => void;
  onFocusLiveTab?: (tabId: number) => void;
  onRotateFailoverNow?: () => void;
}

export function FailoverRecoveryBadge({
  lang,
  profiles,
  profileStates,
  liveTabStages,
  smartRetry,
  nowMs,
  failoverHistory = [],
  onSelectProfile,
  onCancelCooldown,
  onFocusLiveTab,
  onRotateFailoverNow,
}: FailoverRecoveryBadgeProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const metrics = useMemo(() => {
    const realProfiles = profiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);

    const runningWithFailover = realProfiles.filter((p) => {
      const st = profileStates[p.id];
      return st?.status === 'running' && p.autoFailoverOnBlock !== false;
    });

    const activeRunningId = runningWithFailover[0]?.id || '';
    const selection = selectNextFailoverCandidate({
      currentProfileId: activeRunningId,
      profiles: realProfiles,
      profileStates,
      demoProfileId: DEMO_PROFILE_ID,
      nowMs,
    });
    const failoverQueue = selection.eligibleQueue;
    const skippedForIdentity = selection.skippedForIdentity;

    const recoveringTabs = liveTabStages.filter(
      (t) => t.stage === 'error_recovery' || Boolean(t.errorCode)
    );

    const blockedTabs = recoveringTabs.filter((t) => (t.retryCount || 0) >= 2);

    const cooldownRemainingSec =
      smartRetry.cooldownUntil && smartRetry.cooldownUntil > nowMs
        ? Math.ceil((smartRetry.cooldownUntil - nowMs) / 1000)
        : 0;

    const inCooldown = cooldownRemainingSec > 0;
    const hasBlockWarning = inCooldown || blockedTabs.length > 0;
    const isRecoveringTabs = recoveringTabs.length > 0;
    const recentlyRecovered =
      !inCooldown &&
      !isRecoveringTabs &&
      smartRetry.lastCooldownSec > 0 &&
      smartRetry.consecutiveBlocks === 0;

    const failoverEnabledCount = realProfiles.filter((p) => p.autoFailoverOnBlock !== false).length;

    return {
      runningWithFailover,
      failoverQueue,
      skippedForIdentity,
      nextCandidate: selection.candidate,
      recoveringTabs,
      blockedTabs,
      cooldownRemainingSec,
      inCooldown,
      hasBlockWarning,
      isRecoveringTabs,
      recentlyRecovered,
      failoverEnabledCount,
      totalReal: realProfiles.length,
    };
  }, [profiles, profileStates, liveTabStages, smartRetry, nowMs]);

  const badgeTone = metrics.inCooldown
    ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/22'
    : metrics.blockedTabs.length > 0
    ? 'border-rose-500/55 bg-rose-500/14 text-rose-700 dark:text-rose-200 hover:bg-rose-500/22'
    : metrics.isRecoveringTabs
    ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
    : metrics.recentlyRecovered
    ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
    : metrics.failoverQueue.length > 0 && metrics.runningWithFailover.length > 0
    ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/20'
    : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800';

  const statusText = metrics.inCooldown
    ? lang === 'en'
      ? `Block Recovery ${metrics.cooldownRemainingSec}s`
      : `ব্লক রিকভারি ${metrics.cooldownRemainingSec}সে.`
    : metrics.blockedTabs.length > 0
    ? lang === 'en'
      ? `Failover Triggered (${metrics.blockedTabs.length})`
      : `ফেইলওভার চালু (${metrics.blockedTabs.length})`
    : metrics.isRecoveringTabs
    ? lang === 'en'
      ? `Recovering (${metrics.recoveringTabs.length} tab)`
      : `রিকভার হচ্ছে (${metrics.recoveringTabs.length} ট্যাব)`
    : metrics.recentlyRecovered
    ? lang === 'en'
      ? `Recovered (${smartRetry.lastCooldownSec}s)`
      : `রিকভার সম্পন্ন (${smartRetry.lastCooldownSec}সে.)`
    : metrics.failoverQueue.length > 0
    ? lang === 'en'
      ? `Failover Q: ${metrics.failoverQueue.length}`
      : `ফেইলওভার কিউ: ${metrics.failoverQueue.length}`
    : lang === 'en'
    ? 'Recovery Armed'
    : 'রিকভারি প্রস্তুত';

  const StatusIcon = metrics.inCooldown
    ? ShieldAlert
    : metrics.blockedTabs.length > 0
    ? AlertTriangle
    : metrics.isRecoveringTabs
    ? RefreshCw
    : metrics.recentlyRecovered
    ? CheckCircle2
    : metrics.failoverQueue.length > 0 && metrics.runningWithFailover.length > 0
    ? GitBranch
    : ShieldCheck;

  return (
    <div ref={wrapRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={
          lang === 'en'
            ? 'Active failover queue and block recovery status'
            : 'ফেইলওভার কিউ ও ব্লক রিকভারি স্ট্যাটাস'
        }
        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${badgeTone}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
            metrics.inCooldown
              ? 'bg-amber-500 animate-ping'
              : metrics.blockedTabs.length > 0
              ? 'bg-rose-500 animate-pulse'
              : metrics.isRecoveringTabs
              ? 'bg-amber-500 animate-pulse'
              : metrics.recentlyRecovered
              ? 'bg-emerald-500'
              : metrics.failoverQueue.length > 0 && metrics.runningWithFailover.length > 0
              ? 'bg-cyan-500 animate-pulse'
              : 'bg-slate-400 dark:bg-slate-500'
          }`}
        />
        <StatusIcon
          className={`h-3 w-3 shrink-0 ${metrics.isRecoveringTabs && !metrics.inCooldown ? 'animate-spin' : ''}`}
        />
        <span>{statusText}</span>
        {metrics.failoverQueue.length > 0 && (metrics.inCooldown || metrics.isRecoveringTabs) && (
          <span className="font-mono text-[10px] opacity-85 border-l border-current/25 pl-1.5">
            Q:{metrics.failoverQueue.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={
            lang === 'en' ? 'Failover Queue & Block Recovery' : 'ফেইলওভার কিউ ও ব্লক রিকভারি'
          }
          className="absolute left-0 top-full mt-2 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] shadow-xl p-3 space-y-3 text-left"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span>
                  {lang === 'en'
                    ? 'Failover Queue & Block Recovery'
                    : 'ফেইলওভার কিউ ও ব্লক রিকভারি'}
                </span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {lang === 'en'
                  ? `Auto-Failover: ${metrics.failoverEnabledCount}/${metrics.totalReal} profiles · Cooldown: ${smartRetry.autoCooldownOnBlock ? 'ON' : 'OFF'}`
                  : `অটো-ফেইলওভার: ${metrics.failoverEnabledCount}/${metrics.totalReal} প্রোফাইল · কুলডাউন: ${smartRetry.autoCooldownOnBlock ? 'চালু' : 'বন্ধ'}`}
              </p>
            </div>
          </div>

          {/* Block Recovery Section */}
          <div
            className={`rounded-md border px-2.5 py-2 text-[11px] space-y-1.5 ${
              metrics.inCooldown
                ? 'border-amber-500/45 bg-amber-500/10'
                : metrics.blockedTabs.length > 0
                ? 'border-rose-500/45 bg-rose-500/10'
                : metrics.recentlyRecovered
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Block Recovery Status' : 'ব্লক রিকভারি অবস্থা'}
              </span>
              {metrics.inCooldown ? (
                <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {metrics.cooldownRemainingSec}s left
                </span>
              ) : metrics.recentlyRecovered ? (
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {lang === 'en' ? 'HEALTHY' : 'স্বাভাবিক'}
                </span>
              ) : (
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'MONITORING' : 'পর্যবেক্ষণে'}
                </span>
              )}
            </div>

            {metrics.inCooldown ? (
              <>
                <p className="text-amber-900 dark:text-amber-200 leading-snug">
                  {lang === 'en'
                    ? smartRetry.cooldownReasonEn ||
                      'Rate limit or Cloudflare block detected — auto-resuming after cooldown.'
                    : smartRetry.cooldownReasonBn ||
                      'রেট লিমিট বা ক্লাউডফ্লেয়ার ব্লক শনাক্ত — কুলডাউন শেষে অটো চালু হবে।'}
                </p>
                {onCancelCooldown && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onCancelCooldown();
                    }}
                    className="inline-flex items-center gap-1 rounded bg-amber-600 hover:bg-amber-500 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    <span>{lang === 'en' ? 'Resume Now' : 'এখনই চালু করুন'}</span>
                  </button>
                )}
              </>
            ) : metrics.recentlyRecovered ? (
              <p className="text-emerald-800 dark:text-emerald-300 leading-snug">
                {lang === 'en'
                  ? `Last server block recovered cleanly after ${smartRetry.lastCooldownSec}s cooldown.`
                  : `সর্বশেষ সার্ভার ব্লক ${smartRetry.lastCooldownSec} সেকেন্ড কুলডাউন শেষে সফলভাবে রিকভার হয়েছে।`}
              </p>
            ) : (
              <p className="text-slate-600 dark:text-slate-400 leading-snug">
                {lang === 'en'
                  ? smartRetry.consecutiveBlocks > 0
                    ? `${smartRetry.consecutiveBlocks} consecutive block signal(s) tracked.`
                    : 'No active 429 / Cloudflare blocks detected.'
                  : smartRetry.consecutiveBlocks > 0
                  ? `${smartRetry.consecutiveBlocks}টি ব্লক সিগন্যাল ট্র্যাক করা হয়েছে।`
                  : 'বর্তমানে কোনো ৪২৯ বা ক্লাউডফ্লেয়ার ব্লক নেই।'}
              </p>
            )}
          </div>

          {/* Active Recovering Tabs */}
          {metrics.recoveringTabs.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? `Recovering Live Tabs (${metrics.recoveringTabs.length})`
                  : `রিকভার হতে থাকা লাইভ ট্যাব (${metrics.recoveringTabs.length})`}
              </p>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {metrics.recoveringTabs.map((tab) => (
                  <button
                    key={tab.tabId}
                    type="button"
                    onClick={() => {
                      if (onFocusLiveTab) {
                        setOpen(false);
                        onFocusLiveTab(tab.tabId);
                      }
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded border border-rose-500/35 bg-rose-500/[0.08] px-2 py-1 text-[11px] hover:bg-rose-500/15 cursor-pointer text-left"
                  >
                    <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      #{tab.tabId} · {tab.profileLabel}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300 shrink-0 tabular-nums">
                      {tab.errorCode || 'ERR'} #{tab.retryCount || 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Failover Queue Standby Profiles */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <span>
                {lang === 'en'
                  ? `Standby Failover Queue (${metrics.failoverQueue.length})`
                  : `স্ট্যান্ডবাই ফেইলওভার কিউ (${metrics.failoverQueue.length})`}
              </span>
              {metrics.runningWithFailover.length > 0 && (
                <span className="text-cyan-700 dark:text-cyan-400 normal-case font-mono">
                  {metrics.runningWithFailover.length} {lang === 'en' ? 'armed' : 'চলমান'}
                </span>
              )}
            </div>

            {metrics.failoverQueue.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
                {lang === 'en'
                  ? 'No standby profiles ready. Add preferred dates to an idle profile to enable auto-failover.'
                  : 'কোনো স্ট্যান্ডবাই প্রোফাইল প্রস্তুত নেই। ফেইলওভারের জন্য অন্য প্রোফাইলে পছন্দের তারিখ যোগ করুন।'}
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {metrics.failoverQueue.slice(0, 6).map((cand, idx) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      if (onSelectProfile) {
                        setOpen(false);
                        onSelectProfile(cand.id);
                      }
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] hover:border-cyan-500/45 px-2 py-1 text-[11px] transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-mono text-[10px] font-bold px-1 rounded shrink-0 ${
                          idx === 0
                            ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {idx === 0 ? 'NEXT' : `#${idx + 1}`}
                      </span>
                      <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                        {cand.applicantName?.trim() || cand.label}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {cand.preferredDates.length}d
                      <ArrowRight className="h-2.5 w-2.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {metrics.skippedForIdentity.length > 0 && (
              <div className="mt-1.5 rounded border border-rose-500/35 bg-rose-500/[0.08] px-2 py-1.5 text-[10.5px] text-rose-800 dark:text-rose-200 space-y-1">
                <div className="font-bold">
                  {lang === 'en'
                    ? `Skipped — Passport/DOB Block (${metrics.skippedForIdentity.length})`
                    : `বাদ দেওয়া হয়েছে — পাসপোর্ট/জন্মতারিখ ত্রুটি (${metrics.skippedForIdentity.length})`}
                </div>
                <div className="flex flex-wrap gap-1">
                  {metrics.skippedForIdentity.slice(0, 4).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        if (onSelectProfile) {
                          setOpen(false);
                          onSelectProfile(sp.id);
                        }
                      }}
                      className="rounded border border-rose-500/40 bg-white/70 dark:bg-[#0D1624] px-1.5 py-0.5 text-[10px] font-semibold hover:bg-rose-500/15 cursor-pointer"
                    >
                      {sp.applicantName?.trim() || sp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {onRotateFailoverNow && metrics.nextCandidate && metrics.runningWithFailover.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onRotateFailoverNow();
                }}
                className="w-full mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <GitBranch className="h-3 w-3" />
                <span>
                  {lang === 'en'
                    ? `Rotate Now → ${metrics.nextCandidate.applicantName?.trim() || metrics.nextCandidate.label}`
                    : `এখনই রোটেট করুন → ${metrics.nextCandidate.applicantName?.trim() || metrics.nextCandidate.label}`}
                </span>
              </button>
            )}
          </div>

          {/* Recent Auto-Failover Rotations */}
          {failoverHistory.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? `Recent Rotations (${failoverHistory.length})`
                  : `সাম্প্রতিক রোটেশন (${failoverHistory.length})`}
              </p>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {failoverHistory.slice(0, 4).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-2 py-1 text-[10px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {ev.fromLabel} → {ev.toLabel}
                      </span>
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                          ev.reason === 'cloudflare_block' || ev.reason === 'identity_mismatch'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : ev.reason === 'tab_error'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        {ev.reason === 'cloudflare_block'
                          ? 'CF Block'
                          : ev.reason === 'identity_mismatch'
                          ? 'ID Block'
                          : ev.reason === 'tab_error'
                          ? 'Tab Err'
                          : 'Empty'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
