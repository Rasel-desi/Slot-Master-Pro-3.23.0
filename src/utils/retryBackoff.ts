import type {RetryPresetId} from '../types';

export const PRESET_JITTER_RATIO: Record<RetryPresetId, number> = {
  turbo: 0.18,
  balanced: 0.25,
  stealth: 0.35,
};

export interface JitterBackoffInput {
  baseIntervalSec: number;
  preset: RetryPresetId;
  consecutiveBlocks?: number;
  cycle?: number;
  maxCapSec?: number;
  rng?: () => number;
}

export interface CooldownJitterInput {
  baseCooldownSec: number;
  consecutiveBlocks: number;
  preset: RetryPresetId;
  maxCapSec?: number;
  rng?: () => number;
}

export function getPresetJitterLabel(preset: RetryPresetId): string {
  const pct = Math.round((PRESET_JITTER_RATIO[preset] ?? 0.25) * 100);
  return `±${pct}%`;
}

/**
 * Computes an anti-thundering-herd retry interval using bounded exponential
 * backoff combined with symmetric random jitter tuned by the active preset.
 * Prevents fixed-cadence polling signatures that trigger Cloudflare 429 limits.
 */
export function computeJitteredBackoffSec({
  baseIntervalSec,
  preset,
  consecutiveBlocks = 0,
  cycle = 1,
  maxCapSec = 60,
  rng = Math.random,
}: JitterBackoffInput): number {
  const safeBase = Math.max(0.7, Math.min(maxCapSec, Number(baseIntervalSec) || 2));
  const blocks = Math.max(0, Math.floor(consecutiveBlocks));
  const jitterRatio = PRESET_JITTER_RATIO[preset] ?? 0.25;

  // Exponential pressure multiplier when consecutive blocks are present
  const expFactor = blocks > 0 ? Math.min(6, 2 ** Math.min(3, blocks)) : 1;
  // Gentle ramp on very long empty cycles (>10 cycles) to stay under WAF velocity thresholds
  const cycleRamp = cycle > 10 ? Math.min(1.5, 1 + (cycle - 10) * 0.03) : 1;

  const target = safeBase * expFactor * cycleRamp;
  const randomOffset = (rng() * 2 - 1) * jitterRatio; // [-jitterRatio, +jitterRatio]
  const jittered = target * (1 + randomOffset);

  const minFloor = Math.max(0.7, Math.min(safeBase, 1));
  return Math.max(minFloor, Math.min(maxCapSec, Math.round(jittered * 10) / 10));
}

/**
 * Computes exponential block cooldown with positive-only random jitter
 * (+0% to +jitterRatio) so multiple tabs or operators never resume in lockstep
 * at the exact millisecond a Cloudflare cooldown expires.
 */
export function computeCooldownJitterSec({
  baseCooldownSec,
  consecutiveBlocks,
  preset,
  maxCapSec = 75,
  rng = Math.random,
}: CooldownJitterInput): number {
  const safeBase = Math.max(5, Number(baseCooldownSec) || 15);
  const blocks = Math.max(1, Math.floor(consecutiveBlocks));
  const jitterRatio = PRESET_JITTER_RATIO[preset] ?? 0.25;

  const expFactor = Math.min(4, 2 ** Math.min(3, blocks - 1));
  const baseTarget = safeBase * expFactor;
  const positiveJitter = rng() * jitterRatio; // [0, +jitterRatio]
  const total = Math.round(baseTarget * (1 + positiveJitter));

  return Math.max(safeBase, Math.min(maxCapSec, total));
}
