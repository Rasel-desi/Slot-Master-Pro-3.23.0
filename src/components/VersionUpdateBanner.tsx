import {ArrowUpCircle, BellRing, Check, RefreshCw, X} from 'lucide-react';
import type {Language} from '../types';
import {compareSemver} from '../utils/appVersion';

interface VersionUpdateBannerProps {
  lang: Language;
  previousVersion: string;
  activeVersion: string;
  releaseNoteEn?: string;
  releaseNoteBn?: string;
  extUpdateAvailable?: boolean;
  isExtensionMode?: boolean;
  onAcknowledge: () => void;
  onApplyAndReload?: () => void;
  onOpenExtensionUpdater?: () => void;
}

export function VersionUpdateBanner({
  lang,
  previousVersion,
  activeVersion,
  releaseNoteEn,
  releaseNoteBn,
  extUpdateAvailable = false,
  isExtensionMode = false,
  onAcknowledge,
  onApplyAndReload,
  onOpenExtensionUpdater,
}: VersionUpdateBannerProps) {
  const hasNewerVersion = compareSemver(activeVersion, previousVersion) > 0;
  if (!hasNewerVersion && !extUpdateAvailable) return null;

  const note =
    lang === 'en'
      ? releaseNoteEn?.trim() ||
        `Updated to v${activeVersion}. All panels are now synced with the latest version.`
      : releaseNoteBn?.trim() ||
        `নতুন ভার্সন v${activeVersion} চালু হয়েছে। প্রতিটি প্যানেলে ভার্সন নাম্বার আপডেট করা হয়েছে।`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-500/40 bg-amber-500/[0.11] dark:bg-amber-500/[0.12] px-4 md:px-6 py-2.5"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/20 text-amber-700 dark:text-amber-300">
            <BellRing className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {lang === 'en' ? 'New Version Update' : 'নতুন ভার্সন আপডেট নোটিফিকেশন'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-white/80 dark:bg-[#0D1624] px-2 py-0.5 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                {hasNewerVersion ? (
                  <>
                    <span className="line-through opacity-65">v{previousVersion}</span>
                    <span aria-hidden="true">→</span>
                    <span>v{activeVersion}</span>
                  </>
                ) : (
                  <span>v{activeVersion}</span>
                )}
              </span>
            </div>
            <p className="text-[11.5px] text-amber-900/90 dark:text-amber-100/85 leading-snug">
              {note}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isExtensionMode && extUpdateAvailable && onOpenExtensionUpdater ? (
            <button
              type="button"
              onClick={() => {
                onAcknowledge();
                onOpenExtensionUpdater();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Update Extension' : 'এক্সটেনশন আপডেট করুন'}</span>
            </button>
          ) : onApplyAndReload ? (
            <button
              type="button"
              onClick={onApplyAndReload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Apply Update' : 'আপডেট গ্রহণ করুন'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onAcknowledge}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Got It' : 'ঠিক আছে'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAcknowledge}
            aria-label={lang === 'en' ? 'Dismiss update notice' : 'বন্ধ করুন'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/35 text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
