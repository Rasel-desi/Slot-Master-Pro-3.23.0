import type {
  LiveTabStageInfo,
  TabWatchdogConfig,
  TabWatchdogReason,
} from '../types';

export interface TabFreezeInfo {
  tabId: number;
  profileId: string;
  profileLabel: string;
  staleSec: number;
  isFrozen: boolean;
  stage: LiveTabStageInfo['stage'];
}

export interface WatchdogEvalInput {
  tabId: number;
  url: string;
  status?: string;
  discarded?: boolean;
  stage?: LiveTabStageInfo['stage'];
  captchaActive?: boolean;
  lastHeartbeatAt?: number;
  loadingSinceAt?: number;
  nowMs: number;
  recentReloadTimestamps: number[];
  config: TabWatchdogConfig;
}

export interface WatchdogDecision {
  shouldReload: boolean;
  reason: TabWatchdogReason | null;
  staleSec: number;
  needsPing: boolean;
  skippedDueTo?: 'disabled' | 'payment_or_captcha' | 'cooldown' | 'max_reloads' | 'healthy';
}

export const DEFAULT_FROZEN_TAB_SEC = 40;
export const AUTO_RELOAD_FROZEN_SEC = 45;
export const WATCHDOG_CONFIG_STORAGE_KEY = 'smp_tab_watchdog_config_v1';

export const DEFAULT_WATCHDOG_CONFIG: TabWatchdogConfig = {
  enabled: true,
  freezeTimeoutSec: 40,
  reloadCooldownSec: 25,
  maxReloadsPerTab: 4,
  bypassCache: true,
};

export function sanitizeWatchdogConfig(raw: unknown): TabWatchdogConfig {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_WATCHDOG_CONFIG};
  const obj = raw as Partial<TabWatchdogConfig>;
  return {
    enabled: obj.enabled !== false,
    freezeTimeoutSec: Math.max(20, Math.min(180, Math.round(Number(obj.freezeTimeoutSec) || 40))),
    reloadCooldownSec: Math.max(10, Math.min(120, Math.round(Number(obj.reloadCooldownSec) || 25))),
    maxReloadsPerTab: Math.max(1, Math.min(10, Math.round(Number(obj.maxReloadsPerTab) || 4))),
    bypassCache: obj.bypassCache !== false,
  };
}

export function isProtectedPaymentUrlOrStage(
  url: string,
  stage?: LiveTabStageInfo['stage'],
  captchaActive?: boolean
): boolean {
  if (stage === 'payment' || stage === 'captcha' || captchaActive) return true;
  const u = String(url || '').toLowerCase();
  return /bkash|nagad|rocket|sslcommerz|shurjopay|checkout|\/payment|\/pay\b|gateway/.test(u);
}

/**
 * Pure policy evaluator mirroring the Chrome Extension background watchdog.
 * Determines whether a tab should be reloaded, pinged first, or left untouched.
 */
export function evaluateWatchdogDecision(input: WatchdogEvalInput): WatchdogDecision {
  const cfg = sanitizeWatchdogConfig(input.config);
  if (!cfg.enabled) {
    return {shouldReload: false, reason: null, staleSec: 0, needsPing: false, skippedDueTo: 'disabled'};
  }

  if (isProtectedPaymentUrlOrStage(input.url, input.stage, input.captchaActive)) {
    return {
      shouldReload: false,
      reason: null,
      staleSec: 0,
      needsPing: false,
      skippedDueTo: 'payment_or_captcha',
    };
  }

  const windowStart = input.nowMs - 10 * 60_000;
  const recentInWindow = input.recentReloadTimestamps.filter((ts) => ts >= windowStart);
  const lastReloadAt = recentInWindow.length > 0 ? Math.max(...recentInWindow) : 0;

  if (lastReloadAt > 0 && input.nowMs - lastReloadAt < cfg.reloadCooldownSec * 1000) {
    return {shouldReload: false, reason: null, staleSec: 0, needsPing: false, skippedDueTo: 'cooldown'};
  }
  if (recentInWindow.length >= cfg.maxReloadsPerTab) {
    return {
      shouldReload: false,
      reason: null,
      staleSec: 0,
      needsPing: false,
      skippedDueTo: 'max_reloads',
    };
  }

  const urlLower = String(input.url || '').toLowerCase();
  if (urlLower.startsWith('chrome-error://') || urlLower.startsWith('chrome://crash')) {
    return {shouldReload: true, reason: 'crashed', staleSec: 0, needsPing: false};
  }
  if (input.discarded) {
    return {shouldReload: true, reason: 'discarded', staleSec: 0, needsPing: false};
  }

  if (input.status === 'loading' && input.loadingSinceAt && input.loadingSinceAt > 0) {
    const loadSec = Math.max(0, Math.floor((input.nowMs - input.loadingSinceAt) / 1000));
    if (loadSec >= cfg.freezeTimeoutSec) {
      return {shouldReload: true, reason: 'stuck_loading', staleSec: loadSec, needsPing: false};
    }
  }

  const hb = Number(input.lastHeartbeatAt) || 0;
  if (hb > 0) {
    const staleSec = Math.max(0, Math.floor((input.nowMs - hb) / 1000));
    if (staleSec >= cfg.freezeTimeoutSec) {
      return {shouldReload: false, reason: 'frozen', staleSec, needsPing: true};
    }
    return {shouldReload: false, reason: null, staleSec, needsPing: false, skippedDueTo: 'healthy'};
  }

  return {shouldReload: false, reason: null, staleSec: 0, needsPing: false, skippedDueTo: 'healthy'};
}

/**
 * Detects live IVAC browser tabs whose heartbeat has stalled (likely frozen, crashed, or hung).
 * Skips tabs intentionally waiting for user action on payment or captcha.
 */
export function detectFrozenLiveTabs(
  tabs: LiveTabStageInfo[],
  nowMs: number,
  staleThresholdSec = DEFAULT_FROZEN_TAB_SEC
): {
  byTabId: Record<number, TabFreezeInfo>;
  frozenTabs: TabFreezeInfo[];
} {
  const byTabId: Record<number, TabFreezeInfo> = {};
  const frozenTabs: TabFreezeInfo[] = [];

  for (const tab of tabs) {
    const lastTs = Number(tab.updatedAt) || 0;
    const staleSec = lastTs > 0 ? Math.max(0, Math.floor((nowMs - lastTs) / 1000)) : 0;
    const exemptFromFreeze = isProtectedPaymentUrlOrStage(tab.url, tab.stage, tab.captchaActive);
    const isFrozen = !exemptFromFreeze && lastTs > 0 && staleSec >= staleThresholdSec;

    const info: TabFreezeInfo = {
      tabId: tab.tabId,
      profileId: tab.profileId,
      profileLabel: tab.profileLabel,
      staleSec,
      isFrozen,
      stage: tab.stage,
    };
    byTabId[tab.tabId] = info;
    if (isFrozen) frozenTabs.push(info);
  }

  frozenTabs.sort((a, b) => b.staleSec - a.staleSec);
  return {byTabId, frozenTabs};
}
