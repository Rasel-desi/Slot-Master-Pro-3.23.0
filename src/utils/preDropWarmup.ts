import type {ScheduleConfig} from '../types';
import {formatCountdown, getNextScheduledDate, parseCronExpression} from './cronScheduler';

export type PreDropWindowPhase = 'disabled' | 'idle' | 'warmup_10m' | 'imminent_60s';

export interface PreDropWindowState {
  phase: PreDropWindowPhase;
  nextRunDate: Date | null;
  secondsUntilDrop: number | null;
  countdownLabel: string;
  isWithinWarmup: boolean;
}

export interface PreDropChecklistItem {
  id: 'profiles_ready' | 'vault_unlocked' | 'cookies_fresh' | 'phone_online' | 'audio_unmuted';
  status: 'pass' | 'warn' | 'fail';
  labelEn: string;
  labelBn: string;
  detailEn: string;
  detailBn: string;
}

export const PRE_DROP_WARMUP_SEC = 10 * 60; // 10-minute auto checklist & warm-up window

/**
 * Evaluates how close the next scheduled expected slot drop window is.
 */
export function evaluatePreDropWindow(
  schedule: ScheduleConfig,
  nowDate: Date = new Date(),
  warmupThresholdSec = PRE_DROP_WARMUP_SEC
): PreDropWindowState {
  if (!schedule.enabled) {
    return {
      phase: 'disabled',
      nextRunDate: null,
      secondsUntilDrop: null,
      countdownLabel: '--:--:--',
      isWithinWarmup: false,
    };
  }
  const cronValid =
    schedule.mode === 'daily' || parseCronExpression(schedule.cronExpression) !== null;
  if (!cronValid) {
    return {
      phase: 'disabled',
      nextRunDate: null,
      secondsUntilDrop: null,
      countdownLabel: '--:--:--',
      isWithinWarmup: false,
    };
  }

  const nextRunDate = getNextScheduledDate(schedule, nowDate);
  if (!nextRunDate) {
    return {
      phase: 'idle',
      nextRunDate: null,
      secondsUntilDrop: null,
      countdownLabel: '--:--:--',
      isWithinWarmup: false,
    };
  }

  const secondsUntilDrop = Math.max(0, Math.floor((nextRunDate.getTime() - nowDate.getTime()) / 1000));
  const phase: PreDropWindowPhase =
    secondsUntilDrop <= 60
      ? 'imminent_60s'
      : secondsUntilDrop <= warmupThresholdSec
      ? 'warmup_10m'
      : 'idle';

  return {
    phase,
    nextRunDate,
    secondsUntilDrop,
    countdownLabel: formatCountdown(nextRunDate, nowDate),
    isWithinWarmup: phase === 'warmup_10m' || phase === 'imminent_60s',
  };
}

/**
 * Builds the 5-point operational pre-drop warm-up checklist shown during the 10-min window.
 */
export function buildPreDropChecklist(input: {
  readyCount: number;
  totalCount: number;
  criticalIssueCount: number;
  vaultUnlocked: boolean;
  cookieWarningCount: number;
  phoneOnline: boolean;
  audioEnabled: boolean;
}): PreDropChecklistItem[] {
  const {
    readyCount,
    totalCount,
    criticalIssueCount,
    vaultUnlocked,
    cookieWarningCount,
    phoneOnline,
    audioEnabled,
  } = input;

  return [
    {
      id: 'profiles_ready',
      status: criticalIssueCount === 0 && totalCount > 0 ? 'pass' : totalCount === 0 ? 'warn' : 'fail',
      labelEn: 'Profiles Ready',
      labelBn: 'প্রোফাইল প্রস্তুত',
      detailEn: `${readyCount}/${totalCount}`,
      detailBn: `${readyCount}/${totalCount}`,
    },
    {
      id: 'vault_unlocked',
      status: vaultUnlocked ? 'pass' : 'warn',
      labelEn: 'Vault Unlocked',
      labelBn: 'ভল্ট আনলক',
      detailEn: vaultUnlocked ? 'Ready' : 'Locked',
      detailBn: vaultUnlocked ? 'খোলা' : 'লক',
    },
    {
      id: 'cookies_fresh',
      status: cookieWarningCount === 0 ? 'pass' : 'warn',
      labelEn: 'Cookies Fresh',
      labelBn: 'কুকি সচল',
      detailEn: cookieWarningCount === 0 ? 'OK' : `${cookieWarningCount} warn`,
      detailBn: cookieWarningCount === 0 ? 'ঠিক' : `${cookieWarningCount}টি সতর্কতা`,
    },
    {
      id: 'phone_online',
      status: phoneOnline ? 'pass' : 'warn',
      labelEn: 'Phone Online',
      labelBn: 'ফোন অনলাইন',
      detailEn: phoneOnline ? 'Connected' : 'Offline',
      detailBn: phoneOnline ? 'সংযুক্ত' : 'অফলাইন',
    },
    {
      id: 'audio_unmuted',
      status: audioEnabled ? 'pass' : 'warn',
      labelEn: 'Audio Unmuted',
      labelBn: 'সাউন্ড চালু',
      detailEn: audioEnabled ? 'Active' : 'Muted',
      detailBn: audioEnabled ? 'চালু' : 'মিউট',
    },
  ];
}

export type BstDropWindowPhase =
  | 'outside'
  | 'pre_drop_warmup'
  | 'golden_rush'
  | 'open_window';

export interface BstDropWindowState {
  phase: BstDropWindowPhase;
  bstClockLabel: string;
  targetCountdownLabel: string;
  secondsToNextOpen: number;
  secondsLeftInRush: number;
  secondsLeftInWindow: number;
  isRushActive: boolean;
  isWindowOpen: boolean;
}

const BST_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_SEC = 24 * 60 * 60;
const WARMUP_START_SEC = 11 * 3600 + 50 * 60; // 11:50:00 BST
const WINDOW_OPEN_SEC = 12 * 3600; // 12:00:00 BST
const RUSH_END_SEC = 12 * 3600 + 20 * 60; // 12:20:00 BST
const WINDOW_CLOSE_SEC = 14 * 3600 + 30 * 60; // 14:30:00 BST

function formatSecHms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Evaluates the IVAC 12:00–14:30 BST (UTC+6) 15-day drop window regardless of local PC timezone.
 */
export function evaluateBstDropWindow(nowDate: Date = new Date()): BstDropWindowState {
  const bstNow = new Date(nowDate.getTime() + BST_OFFSET_MS);
  const h = bstNow.getUTCHours();
  const m = bstNow.getUTCMinutes();
  const s = bstNow.getUTCSeconds();
  const secOfDay = h * 3600 + m * 60 + s;
  const bstClockLabel = formatSecHms(secOfDay);

  if (secOfDay >= WINDOW_OPEN_SEC && secOfDay <= RUSH_END_SEC) {
    const leftRush = Math.max(0, RUSH_END_SEC - secOfDay);
    const leftWin = Math.max(0, WINDOW_CLOSE_SEC - secOfDay);
    return {
      phase: 'golden_rush',
      bstClockLabel,
      targetCountdownLabel: formatSecHms(leftRush),
      secondsToNextOpen: 0,
      secondsLeftInRush: leftRush,
      secondsLeftInWindow: leftWin,
      isRushActive: true,
      isWindowOpen: true,
    };
  }

  if (secOfDay > RUSH_END_SEC && secOfDay <= WINDOW_CLOSE_SEC) {
    const leftWin = Math.max(0, WINDOW_CLOSE_SEC - secOfDay);
    return {
      phase: 'open_window',
      bstClockLabel,
      targetCountdownLabel: formatSecHms(leftWin),
      secondsToNextOpen: 0,
      secondsLeftInRush: 0,
      secondsLeftInWindow: leftWin,
      isRushActive: false,
      isWindowOpen: true,
    };
  }

  const secondsToNextOpen =
    secOfDay < WINDOW_OPEN_SEC
      ? WINDOW_OPEN_SEC - secOfDay
      : DAY_SEC - secOfDay + WINDOW_OPEN_SEC;

  const phase: BstDropWindowPhase =
    secOfDay >= WARMUP_START_SEC && secOfDay < WINDOW_OPEN_SEC
      ? 'pre_drop_warmup'
      : 'outside';

  return {
    phase,
    bstClockLabel,
    targetCountdownLabel: formatSecHms(secondsToNextOpen),
    secondsToNextOpen,
    secondsLeftInRush: 0,
    secondsLeftInWindow: 0,
    isRushActive: false,
    isWindowOpen: false,
  };
}

