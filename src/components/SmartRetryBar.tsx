import {Flame, Gauge, PauseCircle, Play, ShieldAlert, ShieldCheck} from 'lucide-react';
import type {Language, RetryPresetId, SmartRetryConfig} from '../types';
import {getPresetJitterLabel} from '../utils/retryBackoff';

export interface RetryPresetSpec {
  id: RetryPresetId;
  labelEn: string;
  labelBn: string;
  retryIntervalSec: number;
  maxAttemptsPerDate: number;
  baseCooldownSec: number;
  hintEn: string;
  hintBn: string;
}

export const RETRY_PRESETS: Record<RetryPresetId, RetryPresetSpec> = {
  turbo: {
    id: 'turbo',
    labelEn: 'Turbo · 0.7s',
    labelBn: 'টার্বো · ০.৭সে.',
    retryIntervalSec: 0.7,
    maxAttemptsPerDate: 36,
    baseCooldownSec: 10,
    hintEn: 'Ultra-fast peak slot drop speed (0.7s hits + 900ms OTP sync, 10s block cooldown)',
    hintBn: 'সর্বোচ্চ টার্বো গতি (০.৭ সেকেন্ড হিট + দ্রুত OTP সিঙ্ক, ব্লক হলে ১০সে. কুলডাউন)',
  },
  balanced: {
    id: 'balanced',
    labelEn: 'Balanced · 2s',
    labelBn: 'ব্যালান্সড · ২সে.',
    retryIntervalSec: 2,
    maxAttemptsPerDate: 16,
    baseCooldownSec: 20,
    hintEn: 'Steady speed with low block risk (2s hits, 20s cooldown)',
    hintBn: 'স্থিতিশীল গতি ও কম ব্লক ঝুঁকি (২ সেকেন্ড হিট, ২০সে. কুলডাউন)',
  },
  stealth: {
    id: 'stealth',
    labelEn: 'Stealth · 4s',
    labelBn: 'সেফ · ৪সে.',
    retryIntervalSec: 4,
    maxAttemptsPerDate: 10,
    baseCooldownSec: 35,
    hintEn: 'Cloudflare-safe cadence (4s hits, 35s cooldown)',
    hintBn: 'ক্লাউডফ্লেয়ার সেফ মোড (৪ সেকেন্ড হিট, ৩৫সে. কুলডাউন)',
  },
};

interface SmartRetryBarProps {
  lang: Language;
  config: SmartRetryConfig;
  nowMs: number;
  selectedCount: number;
  onSelectPreset: (preset: RetryPresetId) => void;
  onToggleAutoCooldown: (enabled: boolean) => void;
  onCancelCooldown: () => void;
}

export function SmartRetryBar({
  lang,
  config,
  nowMs,
  selectedCount,
  onSelectPreset,
  onToggleAutoCooldown,
  onCancelCooldown,
}: SmartRetryBarProps) {
  const remainingSec =
    config.cooldownUntil && config.cooldownUntil > nowMs
      ? Math.ceil((config.cooldownUntil - nowMs) / 1000)
      : 0;
  const inCooldown = remainingSec > 0;
  const activeSpec = RETRY_PRESETS[config.preset] || RETRY_PRESETS.balanced;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#08101C] px-3 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
            {lang === 'en' ? 'Retry Preset' : 'রিট্রাই প্রিসেট'}
          </span>

          {/* Segmented Preset Control */}
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-slate-200/75 dark:bg-slate-900 p-0.5 border border-slate-300/70 dark:border-slate-800"
            role="group"
            aria-label={lang === 'en' ? 'Smart retry speed preset' : 'রিট্রাই স্পিড প্রিসেট'}
          >
            {(['turbo', 'balanced', 'stealth'] as RetryPresetId[]).map((id) => {
              const spec = RETRY_PRESETS[id];
              const active = config.preset === id;
              const Icon = id === 'turbo' ? Flame : id === 'balanced' ? Gauge : ShieldCheck;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectPreset(id)}
                  title={lang === 'en' ? spec.hintEn : spec.hintBn}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? id === 'turbo'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : id === 'balanced'
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-xs'
                        : 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? spec.labelEn : spec.labelBn}</span>
                </button>
              );
            })}
          </div>

          <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {lang === 'en' ? activeSpec.hintEn : activeSpec.hintBn}
            <span className="ml-1 font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
              · {getPresetJitterLabel(config.preset)}{' '}
              {lang === 'en' ? 'jitter' : 'জিটার'}
            </span>
            {selectedCount > 0 && (
              <span className="ml-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                · {selectedCount} {lang === 'en' ? 'selected' : 'নির্বাচিত'}
              </span>
            )}
          </span>
        </div>

        {/* Auto-Cooldown Switch */}
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={config.autoCooldownOnBlock}
            onChange={(e) => onToggleAutoCooldown(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-emerald-600 cursor-pointer"
          />
          <span>
            {lang === 'en'
              ? 'Auto-Cooldown on 429 / Cloudflare'
              : '৪২৯ / ক্লাউডফ্লেয়ার ব্লকে অটো-কুলডাউন'}
          </span>
          {config.consecutiveBlocks > 0 && !inCooldown && (
            <span className="font-mono text-[11px] tabular-nums text-amber-700 dark:text-amber-300">
              · {config.consecutiveBlocks}x
            </span>
          )}
        </label>
      </div>

      {/* Active Server-Block Cooldown Strip */}
      {inCooldown && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold">
              {lang === 'en'
                ? 'Auto-Cooldown Active'
                : 'অটো-কুলডাউন চালু আছে'}
            </span>
            <span className="font-mono font-bold tabular-nums text-amber-800 dark:text-amber-300">
              {remainingSec}s
            </span>
            <span className="text-amber-800/90 dark:text-amber-200/85 truncate">
              ·{' '}
              {lang === 'en'
                ? config.cooldownReasonEn ||
                  'IVAC rate limit or Cloudflare challenge detected — auto-resuming when timer finishes.'
                : config.cooldownReasonBn ||
                  'সার্ভার রেট লিমিট বা ক্লাউডফ্লেয়ার শনাক্ত হয়েছে — টাইমার শেষ হলে অটো চালু হবে।'}
            </span>
          </div>

          <button
            type="button"
            onClick={onCancelCooldown}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 hover:bg-amber-500 dark:bg-amber-500 dark:hover:bg-amber-400 px-3 py-1 text-xs font-bold text-white dark:text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{lang === 'en' ? 'Resume Now' : 'এখনই চালু করুন'}</span>
          </button>
        </div>
      )}

      {!inCooldown && config.autoCooldownOnBlock && config.lastCooldownSec > 0 && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <PauseCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            {lang === 'en'
              ? `Last block recovered cleanly after ${config.lastCooldownSec}s jittered backoff cooldown.`
              : `সর্বশেষ ব্লক ${config.lastCooldownSec} সেকেন্ড জিটার ব্যাকঅফ কুলডাউন শেষে সফলভাবে রিকভার হয়েছে।`}
          </span>
        </div>
      )}
    </div>
  );
}
