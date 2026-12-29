export interface LatencySample {
  ts: number;
  ms: number;
  blocked: boolean;
}

export type ServerHealthLevel = 'healthy' | 'elevated' | 'high_latency' | 'block_spike';

export interface LatencyHealthReport {
  sampleCount: number;
  lastMs: number | null;
  avgMs: number | null;
  maxMs: number | null;
  recentBlockCount: number;
  level: ServerHealthLevel;
  labelEn: string;
  labelBn: string;
  sparkline: number[]; // last 12 latency values (ms)
}

const MAX_SAMPLES = 30;
const WINDOW_MS = 10 * 60_000; // 10 min rolling latency window
const BLOCK_SPIKE_WINDOW_MS = 3 * 60_000; // 3 min spike window

export function appendLatencySample(
  prev: LatencySample[],
  ms: number,
  blocked: boolean,
  nowMs: number = Date.now()
): LatencySample[] {
  const safeMs = Math.max(0, Math.round(Number(ms) || 0));
  const cutoff = nowMs - WINDOW_MS;
  const pruned = prev.filter((s) => s.ts >= cutoff);
  return [...pruned, {ts: nowMs, ms: safeMs, blocked: Boolean(blocked)}].slice(-MAX_SAMPLES);
}

export function evaluateLatencyHealth(
  samples: LatencySample[],
  nowMs: number = Date.now(),
  externalRecentBlocks = 0
): LatencyHealthReport {
  const recent = samples.filter((s) => s.ts >= nowMs - WINDOW_MS);
  const blockCutoff = nowMs - BLOCK_SPIKE_WINDOW_MS;
  const sampleBlocks = recent.filter((s) => s.blocked && s.ts >= blockCutoff).length;
  const recentBlockCount = Math.max(sampleBlocks, Math.max(0, Math.round(externalRecentBlocks || 0)));

  if (recent.length === 0) {
    if (recentBlockCount >= 2) {
      return {
        sampleCount: 0,
        lastMs: null,
        avgMs: null,
        maxMs: null,
        recentBlockCount,
        level: 'block_spike',
        labelEn: `Block Spike Detected (${recentBlockCount} blocks)`,
        labelBn: `ব্লক স্পাইক শনাক্ত (${recentBlockCount}টি ব্লক)`,
        sparkline: [],
      };
    }
    return {
      sampleCount: 0,
      lastMs: null,
      avgMs: null,
      maxMs: null,
      recentBlockCount,
      level: 'healthy',
      labelEn: 'Waiting for latency samples',
      labelBn: 'লেটেন্সি ডেটার অপেক্ষায়',
      sparkline: [],
    };
  }

  const msValues = recent.map((s) => s.ms).filter((v) => v > 0);
  const lastMs = recent[recent.length - 1].ms;
  const avgMs =
    msValues.length > 0
      ? Math.round(msValues.reduce((acc, v) => acc + v, 0) / msValues.length)
      : lastMs;
  const maxMs = msValues.length > 0 ? Math.max(...msValues) : lastMs;
  const sparkline = recent.slice(-12).map((s) => s.ms);

  if (recentBlockCount >= 2) {
    return {
      sampleCount: recent.length,
      lastMs,
      avgMs,
      maxMs,
      recentBlockCount,
      level: 'block_spike',
      labelEn: `Block Spike (${recentBlockCount} in 3m) — Switch to Stealth or Pause`,
      labelBn: `ব্লক স্পাইক (${recentBlockCount}টি/৩মি) — স্টিলথ মোড বা পজ করুন`,
      sparkline,
    };
  }

  if (lastMs >= 2500 || avgMs >= 2200) {
    return {
      sampleCount: recent.length,
      lastMs,
      avgMs,
      maxMs,
      recentBlockCount,
      level: 'high_latency',
      labelEn: `High IVAC Latency (${lastMs}ms) — Expect Slow Responses`,
      labelBn: `উচ্চ সার্ভার লেটেন্সি (${lastMs}ms) — ধীর রেসপন্স`,
      sparkline,
    };
  }

  if (lastMs >= 1200 || avgMs >= 1100 || recentBlockCount === 1) {
    return {
      sampleCount: recent.length,
      lastMs,
      avgMs,
      maxMs,
      recentBlockCount,
      level: 'elevated',
      labelEn: `Elevated Latency (${avgMs}ms avg)`,
      labelBn: `মাঝারি লেটেন্সি (গড় ${avgMs}ms)`,
      sparkline,
    };
  }

  return {
    sampleCount: recent.length,
    lastMs,
    avgMs,
    maxMs,
    recentBlockCount,
    level: 'healthy',
    labelEn: `Server Fast (${avgMs}ms avg)`,
    labelBn: `সার্ভার ফাস্ট (গড় ${avgMs}ms)`,
    sparkline,
  };
}
