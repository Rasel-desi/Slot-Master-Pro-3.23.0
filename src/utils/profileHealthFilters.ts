import type {ProfileSettings} from '../types';
import {analyzeProfileCookies} from './cookieHealth';
import {getPdfSlotAgeDays} from './webfileDiagnostics';

export type ProfileHealthFilterId = 'all' | 'needs_fix' | 'expired_pdf' | 'cookie_issue';

export interface ProfileQuickHealth {
  hasMissingCritical: boolean;
  hasExpiredPdf: boolean;
  hasCookieIssue: boolean;
  needsAttention: boolean;
}

/**
 * Pure health classifier used by ProfilesManager quick filter chips.
 * Never imports PDF.js or React components so it stays fast and Node-testable.
 */
export function evaluateProfileQuickHealth(
  p: ProfileSettings,
  nowMs: number = Date.now()
): ProfileQuickHealth {
  const uploadedSlots = (p.webfiles || []).filter((w) => Boolean(w.fileName || w.fileId));
  const hasMainPdf = Boolean(p.webfiles?.[0]?.fileName || p.webfiles?.[0]?.fileId);

  const hasMissingCritical =
    !hasMainPdf ||
    !p.phone?.trim() ||
    !p.portalPassword?.trim() ||
    !p.preferredDates ||
    p.preferredDates.length === 0;

  let hasExpiredPdf = false;
  for (const slot of uploadedSlots) {
    const age = getPdfSlotAgeDays(
      slot.uploadedAt,
      slot.extractedApplicant?.extractedAt || p.extractedApplicant?.extractedAt,
      nowMs
    );
    if (age !== null && age >= 25) {
      hasExpiredPdf = true;
      break;
    }
  }

  const cookie = analyzeProfileCookies(p, nowMs);
  const hasCookieIssue =
    cookie.status === 'expired' || cookie.status === 'expiring_soon' || cookie.status === 'missing';

  return {
    hasMissingCritical,
    hasExpiredPdf,
    hasCookieIssue,
    needsAttention: hasMissingCritical || hasExpiredPdf || hasCookieIssue,
  };
}
