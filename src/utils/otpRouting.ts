import type {AndroidOtpEvent, ProfileSettings, RoundRobinState} from '../types';

export interface OtpRoutingDecision {
  status: 'matched' | 'fallback_target' | 'blocked_mismatch' | 'blocked_sim_filter';
  targetProfile: ProfileSettings | null;
  reasonEn: string;
  reasonBn: string;
}

export interface ConcurrentOtpQueueItem {
  profileId: string;
  profileLabel: string;
  simPhone: string;
  autoFillOtp: boolean;
  startedAt: number;
  elapsedSec: number;
  resendThresholdSec: number;
  remainingToResendSec: number;
  resendRecommended: boolean;
  hasOtpCode: boolean;
  otpCode?: string;
}

/**
 * Extracts up to the last 10 digits of a phone number for reliable BD/intl SIM matching.
 */
export function extractLast10Digits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function getProfilePrimarySimDigits(p?: ProfileSettings | null): string {
  if (!p) return '';
  return extractLast10Digits(p.simPhone || p.phone || p.extractedApplicant?.mobileNo || '');
}

function getProfileWalletDigits(p?: ProfileSettings | null): string {
  if (!p) return '';
  const withWallet = p as ProfileSettings & {paymentWalletNumber?: string};
  return extractLast10Digits(withWallet.paymentWalletNumber || p.simPhone || '');
}

/**
 * Routes an incoming Android SMS OTP to the matching profile while enforcing:
 * 1) Optional console SIM-number allowlist filter (`simFilter`, e.g., "01712345678")
 * 2) Strict primary-SIM matching (blocks mismatched SIMs targeting a different profile)
 */
export function evaluateSimOtpRouting(
  evt: Pick<AndroidOtpEvent, 'otpCode' | 'simPhone'> & {kind?: string},
  profiles: ProfileSettings[],
  opts: {
    signInProfileId?: string | null;
    pairingCode?: string | null;
    activeProfile?: ProfileSettings | null;
    simFilter?: string | null;
    strictSimOnly?: boolean;
    liveOtpProfileIds?: string[];
    livePaymentProfileIds?: string[];
    otpRequestedAtByProfile?: Record<string, number>;
  } = {}
): OtpRoutingDecision {
  const simDigits = extractLast10Digits(evt.simPhone);
  const hasSimDigits = simDigits.length >= 10;
  const isPaymentOtp = evt.kind === 'payment';
  const liveOtpSet = new Set((opts.liveOtpProfileIds || []).filter(Boolean));
  const livePaySet = new Set((opts.livePaymentProfileIds || []).filter(Boolean));
  const requestedMap = opts.otpRequestedAtByProfile || {};
  const normalizedCode = (opts.pairingCode || '').trim().toUpperCase();

  const pickBestProfile = (
    candidates: ProfileSettings[],
    preferPayment = false
  ): ProfileSettings | undefined => {
    if (candidates.length === 0) return undefined;
    if (candidates.length === 1) return candidates[0];
    return [...candidates].sort((a, b) => {
      if (preferPayment) {
        const aPay = livePaySet.has(a.id) ? 1 : 0;
        const bPay = livePaySet.has(b.id) ? 1 : 0;
        if (aPay !== bPay) return bPay - aPay;
      }
      const aLive = liveOtpSet.has(a.id) ? 1 : 0;
      const bLive = liveOtpSet.has(b.id) ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      const aReq = Number(requestedMap[a.id]) || 0;
      const bReq = Number(requestedMap[b.id]) || 0;
      if (aReq !== bReq) return bReq - aReq;
      const aSign = a.id === opts.signInProfileId ? 1 : 0;
      const bSign = b.id === opts.signInProfileId ? 1 : 0;
      if (aSign !== bSign) return bSign - aSign;
      const aPair =
        normalizedCode && (a.androidPairingCode || '').trim().toUpperCase() === normalizedCode
          ? 1
          : 0;
      const bPair =
        normalizedCode && (b.androidPairingCode || '').trim().toUpperCase() === normalizedCode
          ? 1
          : 0;
      return bPair - aPair;
    })[0];
  };

  // 1) Optional operator SIM routing filter (comma/space-separated phone numbers or last digits)
  const rawFilter = String(opts.simFilter || '').trim();
  if (rawFilter) {
    const allowedTokens = rawFilter
      .split(/[,\s;]+/)
      .map((t) => extractLast10Digits(t))
      .filter((t) => t.length >= 4);

    if (allowedTokens.length > 0) {
      if (!hasSimDigits) {
        if (opts.strictSimOnly) {
          return {
            status: 'blocked_sim_filter',
            targetProfile: null,
            reasonEn: `Blocked OTP ${evt.otpCode}: SIM filter is active and incoming SMS has no SIM number.`,
            reasonBn: `OTP ${evt.otpCode} ব্লক করা হয়েছে: SIM ফিল্টার চালু আছে কিন্তু SMS-এ SIM নম্বর নেই।`,
          };
        }
      } else {
        const isAllowed = allowedTokens.some((tok) => simDigits.endsWith(tok) || tok.endsWith(simDigits));
        if (!isAllowed) {
          return {
            status: 'blocked_sim_filter',
            targetProfile: null,
            reasonEn: `Filtered out OTP ${evt.otpCode} from SIM (${evt.simPhone}) — does not match SIM filter.`,
            reasonBn: `SIM ফিল্টারের সাথে না মেলায় (${evt.simPhone}) থেকে আসা OTP ${evt.otpCode} বাদ দেওয়া হয়েছে।`,
          };
        }
      }
    }
  }

  // 2a) Payment OTP: match wallet / dedicated SIM FIRST so bKash/Nagad OTP hits the exact payment tab
  if (isPaymentOtp && hasSimDigits) {
    const walletMatches = profiles.filter((p) => {
      const pWallet = getProfileWalletDigits(p);
      return pWallet.length >= 10 && pWallet === simDigits;
    });
    const walletTarget = pickBestProfile(walletMatches, true);
    if (walletTarget) {
      return {
        status: 'matched',
        targetProfile: walletTarget,
        reasonEn: `Matched Payment OTP ${evt.otpCode} by wallet SIM (${evt.simPhone}) to ${walletTarget.label}.`,
        reasonBn: `ওয়ালেট SIM (${evt.simPhone}) মিলিয়ে পেমেন্ট OTP ${evt.otpCode} → ${walletTarget.label}-এ পাঠানো হয়েছে।`,
      };
    }
  }

  // 2b) Exact SIM match across profiles (checks simPhone, primary phone, and wallet number fallback).
  // When multiple profiles share a SIM, prefer the one currently waiting on a live OTP / payment tab.
  const simMatches = hasSimDigits
    ? profiles.filter((p) => {
        const pSim = extractLast10Digits(p.simPhone || '');
        const pPhone = extractLast10Digits(p.phone || p.extractedApplicant?.mobileNo || '');
        const pWallet = getProfileWalletDigits(p);
        return (
          (pSim.length >= 10 && pSim === simDigits) ||
          (pPhone.length >= 10 && pPhone === simDigits) ||
          (pWallet.length >= 10 && pWallet === simDigits)
        );
      })
    : [];
  const simTarget = pickBestProfile(simMatches, isPaymentOtp);

  if (simTarget) {
    const disambiguated = simMatches.length > 1;
    return {
      status: 'matched',
      targetProfile: simTarget,
      reasonEn: disambiguated
        ? `Matched OTP ${evt.otpCode} by SIM (${evt.simPhone}) to live waiting tab ${simTarget.label}.`
        : `Matched OTP ${evt.otpCode} by SIM (${evt.simPhone}) to ${simTarget.label}.`,
      reasonBn: disambiguated
        ? `একই SIM (${evt.simPhone}) থাকায় অপেক্ষমাণ ${simTarget.label}-এ OTP ${evt.otpCode} পাঠানো হয়েছে।`
        : `SIM নম্বর (${evt.simPhone}) মিলিয়ে OTP ${evt.otpCode} → ${simTarget.label}-এ পাঠানো হয়েছে।`,
    };
  }

  // 3) Fallback order: live payment tab (for payment OTP) -> live OTP tab -> recent sign-in profile -> pairing code -> active profile
  const livePayCandidates = isPaymentOtp ? profiles.filter((p) => livePaySet.has(p.id)) : [];
  const livePayTarget = pickBestProfile(livePayCandidates, true);
  const liveOtpCandidates = profiles.filter((p) => liveOtpSet.has(p.id));
  const liveOtpTarget = pickBestProfile(liveOtpCandidates, isPaymentOtp);
  const signInTarget = opts.signInProfileId
    ? profiles.find((p) => p.id === opts.signInProfileId)
    : undefined;
  const pairingTarget = normalizedCode
    ? profiles.find((p) => (p.androidPairingCode || '').trim().toUpperCase() === normalizedCode)
    : undefined;
  const candidateProfile =
    livePayTarget || liveOtpTarget || signInTarget || pairingTarget || opts.activeProfile || null;

  // Strict primary-SIM guard: block when incoming SMS reports a known different SIM
  // (also allow candidate's paymentWalletNumber when incoming SMS is a payment OTP)
  const expectedDigits = getProfilePrimarySimDigits(candidateProfile);
  const expectedWalletDigits = getProfileWalletDigits(candidateProfile);
  const matchesExpectedWallet =
    isPaymentOtp && expectedWalletDigits.length >= 10 && simDigits === expectedWalletDigits;
  if (
    hasSimDigits &&
    !matchesExpectedWallet &&
    expectedDigits.length >= 10 &&
    simDigits !== expectedDigits
  ) {
    return {
      status: 'blocked_mismatch',
      targetProfile: candidateProfile,
      reasonEn: `Ignored OTP ${evt.otpCode} from mismatched mobile (${evt.simPhone}) — only ${candidateProfile?.label || 'active profile'}'s SIM/mobile is allowed.`,
      reasonBn: `ভিন্ন মোবাইল নাম্বার (${evt.simPhone}) থেকে আসা OTP ${evt.otpCode} ব্লক করা হয়েছে — শুধুমাত্র ${candidateProfile?.label || 'প্রোফাইল'}-এর নির্ধারিত SIM কাজ করবে।`,
    };
  }

  if (opts.strictSimOnly && !hasSimDigits) {
    return {
      status: 'blocked_sim_filter',
      targetProfile: null,
      reasonEn: `Blocked OTP ${evt.otpCode}: strict SIM-only mode requires a matching SIM number.`,
      reasonBn: `OTP ${evt.otpCode} ব্লক করা হয়েছে: স্ট্রিক্ট SIM মোডে SIM নম্বর থাকা বাধ্যতামূলক।`,
    };
  }

  return {
    status: 'fallback_target',
    targetProfile: candidateProfile,
    reasonEn: `Routed OTP ${evt.otpCode} to ${candidateProfile?.label || 'active profile'}.`,
    reasonBn: `OTP ${evt.otpCode} → ${candidateProfile?.label || 'সক্রিয় প্রোফাইল'}-এ পাঠানো হয়েছে।`,
  };
}

/**
 * Builds an ordered concurrent queue of all profiles currently waiting for SMS OTP.
 */
export function buildConcurrentOtpQueue(
  otpRequestedAtByProfile: Record<string, number>,
  profiles: ProfileSettings[],
  profileStates: Record<string, RoundRobinState | undefined>,
  nowMs: number,
  resendThresholdSec = 45
): ConcurrentOtpQueueItem[] {
  const items: ConcurrentOtpQueueItem[] = [];

  for (const [profileId, startedAt] of Object.entries(otpRequestedAtByProfile)) {
    const prof = profiles.find((p) => p.id === profileId);
    if (!prof || !Number.isFinite(startedAt)) continue;
    const st = profileStates[profileId];
    const otpCode = st?.loginOtp?.trim() || '';
    const hasOtpCode = otpCode.length >= 4;
    if (hasOtpCode) continue;

    const elapsedSec = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
    const remainingToResendSec = Math.max(0, resendThresholdSec - elapsedSec);
    items.push({
      profileId,
      profileLabel: prof.label,
      simPhone: prof.simPhone || prof.phone || '',
      autoFillOtp: prof.autoFillOtp !== false,
      startedAt,
      elapsedSec,
      resendThresholdSec,
      remainingToResendSec,
      resendRecommended: elapsedSec >= resendThresholdSec,
      hasOtpCode,
    });
  }

  // Oldest waiting request first so operators resend the most urgent OTP right away
  return items.sort((a, b) => b.elapsedSec - a.elapsedSec);
}
