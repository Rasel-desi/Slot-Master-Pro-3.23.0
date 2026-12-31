import {AlertOctagon, GitBranch, Pencil, RefreshCw, X} from 'lucide-react';
import type {Language} from '../types';
import type {LiveIdentityMismatchAlert} from '../utils/extRuntime';

interface LiveIdentityMismatchBannerProps {
  lang: Language;
  alert: LiveIdentityMismatchAlert | null;
  canFixFromPdf: boolean;
  hasFailoverCandidate: boolean;
  onFixFromPdfAndResume: (profileId: string) => void;
  onFailoverNow: () => void;
  onEditProfile: (profileId: string) => void;
  onFocusTab?: (tabId: number) => void;
  onDismiss: () => void;
}

export function LiveIdentityMismatchBanner({
  lang,
  alert,
  canFixFromPdf,
  hasFailoverCandidate,
  onFixFromPdfAndResume,
  onFailoverNow,
  onEditProfile,
  onFocusTab,
  onDismiss,
}: LiveIdentityMismatchBannerProps) {
  if (!alert || !alert.active) return null;

  const primaryReason =
    alert.mismatches?.[0] ||
    (lang === 'en'
      ? 'Passport number or Date of Birth does not match the uploaded Webfile PDF.'
      : 'পাসপোর্ট নম্বর বা জন্মতারিখ আপলোড করা PDF-এর সাথে মিলছে না।');

  return (
    <div
      role="alert"
      className="border-b border-rose-500/70 bg-rose-600 text-white px-4 py-2.5 shadow-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <AlertOctagon className="h-4 w-4 text-rose-100 shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-bold tracking-tight">
                {lang === 'en'
                  ? 'Passport / DOB Mismatch Blocked'
                  : 'পাসপোর্ট / জন্মতারিখ গরমিল ব্লক হয়েছে'}
              </span>
              <span aria-hidden="true" className="opacity-65">
                ·
              </span>
              <span className="font-semibold text-rose-100 truncate">
                {alert.profileLabel || 'IVAC Profile'}
              </span>
              {alert.source === 'live_dom' && (
                <>
                  <span aria-hidden="true" className="opacity-65">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-rose-100">
                    {lang === 'en' ? 'Live Portal Check' : 'লাইভ পোর্টাল যাচাই'}
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-rose-50/95 truncate mt-0.5">
              {primaryReason}
              {alert.expectedPassport && alert.detectedPassport
                ? ` (${alert.detectedPassport} ≠ ${alert.expectedPassport})`
                : alert.expectedDob && alert.detectedDob
                ? ` (${alert.detectedDob} ≠ ${alert.expectedDob})`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {canFixFromPdf && alert.profileId && (
            <button
              type="button"
              onClick={() => onFixFromPdfAndResume(alert.profileId)}
              className="inline-flex items-center gap-1.5 rounded-md bg-white text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3 shrink-0" />
              <span>
                {lang === 'en' ? 'Fix from PDF & Resume' : 'PDF থেকে ঠিক করে চালু করুন'}
              </span>
            </button>
          )}
          {hasFailoverCandidate && (
            <button
              type="button"
              onClick={onFailoverNow}
              className="inline-flex items-center gap-1.5 rounded-md bg-rose-950/55 hover:bg-rose-950/75 border border-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <GitBranch className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Failover Now' : 'ফেইলওভার করুন'}</span>
            </button>
          )}
          {alert.tabId > 0 && onFocusTab && (
            <button
              type="button"
              onClick={() => onFocusTab(alert.tabId)}
              className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? `Tab #${alert.tabId}` : `ট্যাব #${alert.tabId}`}</span>
            </button>
          )}
          {alert.profileId && (
            <button
              type="button"
              onClick={() => onEditProfile(alert.profileId)}
              className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Edit' : 'এডিট'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={lang === 'en' ? 'Dismiss identity mismatch alert' : 'সতর্কতা বন্ধ করুন'}
            className="inline-flex items-center justify-center rounded-md bg-white/15 hover:bg-white/25 p-1.5 text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
