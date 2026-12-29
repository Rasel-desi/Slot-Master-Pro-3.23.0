import type {ProfileSettings, RoundRobinState} from '../types';
import {analyzeProfileCookies, formatRemainingDuration} from './cookieHealth';

export type SessionWarningSeverity = 'expired' | 'expiring_soon' | 'missing_active';

export interface SessionExpiryWarningItem {
  profileId: string;
  profileLabel: string;
  severity: SessionWarningSeverity;
  remainingSec: number;
  hasSessionToken: boolean;
  labelEn: string;
  labelBn: string;
}

const DEFAULT_PROACTIVE_WARN_SEC = 10 * 60; // Warn proactively 10 minutes before typical session expiry

/**
 * Evaluates all selected or active-running profiles and returns proactive session expiry warnings
 * BEFORE an actual logout occurs during a peak slot drop.
 */
export function evaluateSessionExpiryWarnings(
  profiles: ProfileSettings[],
  selectedProfileIds: string[],
  profileStates: Record<string, RoundRobinState | undefined>,
  nowMs: number,
  warnBeforeSec = DEFAULT_PROACTIVE_WARN_SEC
): SessionExpiryWarningItem[] {
  const realProfiles = profiles.filter((p) => !p.isDemo);
  const targets =
    selectedProfileIds.length > 0
      ? realProfiles.filter(
          (p) => selectedProfileIds.includes(p.id) || profileStates[p.id]?.status === 'running'
        )
      : realProfiles;

  const warnings: SessionExpiryWarningItem[] = [];

  for (const p of targets) {
    const isRunning = profileStates[p.id]?.status === 'running';
    const health = analyzeProfileCookies(p, nowMs);

    if (health.status === 'expired') {
      warnings.push({
        profileId: p.id,
        profileLabel: p.label,
        severity: 'expired',
        remainingSec: 0,
        hasSessionToken: health.hasSessionToken,
        labelEn: 'Session cookie expired — refresh before drop',
        labelBn: 'সেশন কুকির মেয়াদ শেষ — ড্রপের আগে রিফ্রেশ করুন',
      });
    } else if (
      (health.status === 'expiring_soon' ||
        (health.status === 'fresh' && health.remainingSec <= warnBeforeSec)) &&
      health.remainingSec > 0
    ) {
      warnings.push({
        profileId: p.id,
        profileLabel: p.label,
        severity: 'expiring_soon',
        remainingSec: health.remainingSec,
        hasSessionToken: health.hasSessionToken,
        labelEn: `Expiring in ${formatRemainingDuration(health.remainingSec, 'en')} — re-login early`,
        labelBn: `${formatRemainingDuration(health.remainingSec, 'bn')} পরে লগআউট হতে পারে — আগেই রি-লগইন করুন`,
      });
    } else if (health.status === 'missing' && isRunning) {
      warnings.push({
        profileId: p.id,
        profileLabel: p.label,
        severity: 'missing_active',
        remainingSec: 0,
        hasSessionToken: false,
        labelEn: 'Running without saved session cookie',
        labelBn: 'সেভ করা সেশন কুকি ছাড়াই রান হচ্ছে',
      });
    }
  }

  const order: Record<SessionWarningSeverity, number> = {
    expired: 0,
    expiring_soon: 1,
    missing_active: 2,
  };
  return warnings.sort((a, b) => {
    const sevDiff = order[a.severity] - order[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return a.remainingSec - b.remainingSec;
  });
}
