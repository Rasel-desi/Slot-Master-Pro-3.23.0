import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Laptop,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import type {Language} from '../types';

export interface CloudProfileSyncStatus {
  enabled: boolean;
  canSync: boolean;
  userEmail: string | null;
  cloudCount: number;
  cloudSyncedIds: string[];
  localRealCount: number;
  busy: boolean;
  lastSyncedAtMs: number | null;
  lastDeviceLabel: string;
  error: string | null;
  onToggleAutoSync: (enabled: boolean) => void;
  onPushAll: () => void;
  onPullNow: () => void;
  onSyncProfile: (profileId: string) => void;
  onRemoveProfileFromCloud: (profileId: string) => void;
}

interface CloudProfileSyncBarProps {
  lang: Language;
  sync: CloudProfileSyncStatus;
}

function formatSyncTime(ms: number | null, lang: Language): string {
  if (!ms) return lang === 'en' ? 'Not synced yet' : 'এখনো সিঙ্ক হয়নি';
  try {
    return new Date(ms).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return new Date(ms).toISOString().slice(11, 19);
  }
}

export function CloudProfileSyncBar({lang, sync}: CloudProfileSyncBarProps) {
  return (
    <section
      className={`rounded-xl border p-4 transition-colors ${
        sync.canSync
          ? 'border-sky-500/35 bg-sky-500/[0.06] dark:bg-sky-500/[0.07]'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1422]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              sync.canSync
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400'
            }`}
          >
            {sync.busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : sync.canSync ? (
              <Cloud className="h-4 w-4" />
            ) : (
              <CloudOff className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Multi-PC Cloud Profile Sync' : 'মাল্টি-পিসি ক্লাউড প্রোফাইল সিঙ্ক'}
              </h3>
              {sync.canSync ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>
                    {lang === 'en'
                      ? `${sync.cloudCount} in Cloud · ${sync.localRealCount} Local`
                      : `ক্লাউডে ${sync.cloudCount}টি · পিসিতে ${sync.localRealCount}টি`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {lang === 'en' ? 'Sign in to Sync' : 'সিঙ্ক করতে লগইন করুন'}
                </span>
              )}
            </div>

            {sync.canSync ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-600 dark:text-slate-400">
                <span className="truncate max-w-[260px]">
                  {lang === 'en' ? 'Account:' : 'অ্যাকাউন্ট:'}{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {sync.userEmail}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <RefreshCw className="h-3 w-3 text-sky-500" />
                  <span>
                    {lang === 'en' ? 'Last sync:' : 'শেষ সিঙ্ক:'}{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatSyncTime(sync.lastSyncedAtMs, lang)}
                    </strong>
                  </span>
                </span>
                {sync.lastDeviceLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Laptop className="h-3 w-3 text-slate-400" />
                    <span>{sync.lastDeviceLabel}</span>
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {lang === 'en'
                  ? 'Sign in with your verified account to automatically sync IVAC applicant profiles, preferred dates, and retry settings across multiple PCs.'
                  : 'একাধিক পিসিতে IVAC প্রোফাইল, পছন্দের তারিখ ও রিট্রাই সেটিংস স্বয়ংক্রিয়ভাবে সিঙ্ক করতে আপনার ভেরিফায়েড অ্যাকাউন্ট দিয়ে লগইন করুন।'}
              </p>
            )}
          </div>
        </div>

        {sync.canSync && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sync.enabled}
                onChange={(e) => sync.onToggleAutoSync(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-500 cursor-pointer"
              />
              <span>{lang === 'en' ? 'Auto-Sync' : 'অটো-সিঙ্ক'}</span>
            </label>

            <button
              type="button"
              disabled={sync.busy}
              onClick={sync.onPullNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/45 bg-white dark:bg-[#0D1624] hover:bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Pull from Cloud' : 'ক্লাউড থেকে আনুন'}</span>
            </button>

            <button
              type="button"
              disabled={sync.busy || sync.localRealCount === 0}
              onClick={sync.onPushAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Push All to Cloud' : 'সব ক্লাউডে পাঠান'}</span>
            </button>
          </div>
        )}
      </div>

      {sync.canSync && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-500/20 pt-2 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="inline-flex items-center gap-1.5">
            <Lock className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              {lang === 'en'
                ? 'Private & secure: IVAC portal passwords, session cookies, and PDF files stay strictly local on your PC.'
                : 'নিরাপদ সিঙ্ক: IVAC পোর্টাল পাসওয়ার্ড, সেশন কুকি এবং PDF ফাইল ক্লাউডে যায় না — শুধুমাত্র আপনার পিসিতেই সুরক্ষিত থাকে।'}
            </span>
          </div>
          {sync.error && (
            <span className="font-semibold text-rose-600 dark:text-rose-400">{sync.error}</span>
          )}
        </div>
      )}
    </section>
  );
}
