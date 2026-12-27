import React from 'react';
import {AlertTriangle, Clock, RefreshCw} from 'lucide-react';
import type {Language} from '../types';
import {
  formatRemainingTime,
  formatShortDate,
  type UserSubscriptionRecord,
} from '../utils/subscriptionService';

interface ExpiryRenewalBannerProps {
  lang: Language;
  subscription: UserSubscriptionRecord | null;
  isAdmin: boolean;
  nowMs: number;
  hasPendingRenewal: boolean;
  onOpenRenewModal: () => void;
}

const THREE_DAYS_MS = 72 * 3600_000;

export const ExpiryRenewalBanner: React.FC<ExpiryRenewalBannerProps> = ({
  lang,
  subscription,
  isAdmin,
  nowMs,
  hasPendingRenewal,
  onOpenRenewModal,
}) => {
  if (isAdmin || !subscription || subscription.status !== 'active') {
    return null;
  }

  const remainingMs = subscription.expiresAtMs - nowMs;
  if (remainingMs <= 0 || remainingMs > THREE_DAYS_MS) {
    return null;
  }

  const isBn = lang === 'bn';
  const isUrgent = remainingMs <= 24 * 3600_000;
  const remainingLabel = formatRemainingTime(subscription.expiresAtMs, lang, nowMs);
  const expiryDateLabel = formatShortDate(subscription.expiresAtMs, lang);

  return (
    <div
      role="status"
      className={`border-b px-4 py-2.5 ${
        isUrgent
          ? 'border-rose-500/35 bg-rose-50/90 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200'
          : 'border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
      }`}
    >
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {isUrgent ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <div className="text-xs leading-snug">
            <span className="font-bold">
              {isBn
                ? 'সাবস্ক্রিপশন মেয়াদ শীঘ্রই শেষ হচ্ছে:'
                : 'Subscription Expiring Soon:'}
            </span>{' '}
            <span className="font-mono font-bold tabular-nums">{remainingLabel}</span>{' '}
            <span className="opacity-85">
              ({isBn ? `মেয়াদ: ${expiryDateLabel}` : `Expires: ${expiryDateLabel}`})
            </span>
            {hasPendingRenewal && (
              <span className="ml-2 inline-block font-semibold text-emerald-700 dark:text-emerald-300">
                · {isBn ? 'রিনিউয়াল রিকোয়েস্ট পেন্ডিং আছে' : 'Renewal request pending approval'}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenRenewModal}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
            isUrgent
              ? 'bg-rose-600 hover:bg-rose-700 text-white'
              : 'bg-amber-600 hover:bg-amber-700 text-white'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>
            {hasPendingRenewal
              ? isBn
                ? 'রিনিউয়াল স্ট্যাটাস দেখুন'
                : 'View Renewal Status'
              : isBn
              ? 'এখনই রিনিউ করুন (bKash / Nagad)'
              : 'Renew Now (bKash / Nagad)'}
          </span>
        </button>
      </div>
    </div>
  );
};
