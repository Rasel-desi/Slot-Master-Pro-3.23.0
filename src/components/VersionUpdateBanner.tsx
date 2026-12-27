import {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  ArrowUpCircle,
  BellRing,
  Check,
  ChevronDown,
  History,
  Info,
  RefreshCw,
  X,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import type {Language} from '../types';
import {
  compareSemver,
  DEFAULT_RELEASE_NOTE_BN,
  DEFAULT_RELEASE_NOTE_EN,
  parseReleaseNotePoints,
  VERSION_CHANGELOGS,
} from '../utils/appVersion';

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
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const popoverAnchorRef = useRef<HTMLDivElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!popoverOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPopoverOpen(false);
        triggerBtnRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverAnchorRef.current && !popoverAnchorRef.current.contains(target)) {
        setPopoverOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, {passive: true});
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [popoverOpen]);

  const hasNewerVersion = compareSemver(activeVersion, previousVersion) > 0;

  const {activeEntry, previousEntries, customNotePoints} = useMemo(() => {
    const matched = VERSION_CHANGELOGS.find((entry) => entry.version === activeVersion) || null;
    const older = VERSION_CHANGELOGS.filter((entry) => entry.version !== activeVersion);

    const rawNote = (lang === 'en' ? releaseNoteEn : releaseNoteBn)?.trim() || '';
    const defaultNote = lang === 'en' ? DEFAULT_RELEASE_NOTE_EN : DEFAULT_RELEASE_NOTE_BN;
    // Only show custom note block separately when it differs from the default note already broken into structured bullets
    const isCustomAdminNote = Boolean(rawNote && (!matched || rawNote !== defaultNote));
    const parsedCustom = isCustomAdminNote
      ? parseReleaseNotePoints(rawNote)
      : !matched
        ? parseReleaseNotePoints(
            rawNote ||
              (lang === 'en'
                ? `Updated to v${activeVersion}. All panels are now synced with the latest version.`
                : `নতুন ভার্সন v${activeVersion} চালু হয়েছে। প্রতিটি প্যানেলে ভার্সন নাম্বার আপডেট করা হয়েছে।`)
          )
        : [];

    return {
      activeEntry: matched,
      previousEntries: older,
      customNotePoints: parsedCustom,
    };
  }, [activeVersion, lang, releaseNoteBn, releaseNoteEn]);

  if (!hasNewerVersion && !extUpdateAvailable) return null;

  const activeItems = activeEntry
    ? lang === 'en'
      ? activeEntry.itemsEn
      : activeEntry.itemsBn
    : [];

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative z-40 border-b border-amber-500/35 bg-amber-500/[0.09] dark:bg-amber-500/[0.11] px-3 sm:px-6 py-1.5"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
        {/* Compact Left Summary + Expandable 'I' Info Popover Trigger */}
        <div ref={popoverAnchorRef} className="sm:relative flex items-center gap-2 min-w-0">
          <BellRing
            className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />

          <span className="text-xs font-semibold text-amber-950 dark:text-amber-100 truncate">
            {lang === 'en' ? 'Update Available' : 'নতুন আপডেট'}
          </span>

          <span
            className="text-amber-600/60 dark:text-amber-400/50 text-xs select-none"
            aria-hidden="true"
          >
            ·
          </span>

          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-900 dark:text-amber-200 tabular-nums whitespace-nowrap shrink-0">
            {hasNewerVersion ? (
              <>
                <span className="line-through opacity-55">v{previousVersion}</span>
                <span aria-hidden="true">→</span>
                <span>v{activeVersion}</span>
              </>
            ) : (
              <span>v{activeVersion}</span>
            )}
          </span>

          <button
            ref={triggerBtnRef}
            type="button"
            onClick={() => setPopoverOpen((prev) => !prev)}
            aria-expanded={popoverOpen}
            aria-haspopup="dialog"
            aria-controls={popoverId}
            aria-label={
              lang === 'en'
                ? `View detailed changelog for v${activeVersion}`
                : `ভার্সন v${activeVersion}-এর বিস্তারিত পরিবর্তন দেখুন`
            }
            title={lang === 'en' ? 'Changelog details' : 'আপডেটের বিস্তারিত'}
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              popoverOpen
                ? 'border-amber-600 bg-amber-500 text-slate-950 shadow-xs'
                : 'border-amber-500/55 bg-white/90 dark:bg-[#0D1624] text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
          </button>

          {/* Floating Changelog Popover */}
          <AnimatePresence>
            {popoverOpen && (
              <motion.div
                id={popoverId}
                role="dialog"
                aria-label={
                  lang === 'en'
                    ? `Changelog for version ${activeVersion}`
                    : `ভার্সন ${activeVersion}-এর বিস্তারিত তালিকা`
                }
                initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.97}}
                animate={{opacity: 1, y: 0, scale: 1}}
                exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -4, scale: 0.98}}
                transition={{duration: prefersReducedMotion ? 0.08 : 0.16, ease: [0.16, 1, 0.3, 1]}}
                className="absolute left-3 right-3 sm:left-0 sm:right-auto top-full mt-2 z-50 sm:w-[26rem] rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#0B1422] shadow-xl ring-1 ring-slate-950/5 dark:ring-white/5 overflow-hidden"
              >
                {/* Popover Header */}
                <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1A2B]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                      <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="truncate">
                        {lang === 'en'
                          ? `Release v${activeVersion} Changelog`
                          : `ভার্সন v${activeVersion} আপডেট বিস্তারিত`}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {activeEntry ? (
                        <span className="truncate">
                          {lang === 'en' ? activeEntry.titleEn : activeEntry.titleBn}
                        </span>
                      ) : (
                        <span>
                          {lang === 'en'
                            ? 'Synced across all panels'
                            : 'সব প্যানেলে সিঙ্ক করা হয়েছে'}
                        </span>
                      )}
                      {hasNewerVersion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono shrink-0">
                            v{previousVersion} → v{activeVersion}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    aria-label={lang === 'en' ? 'Close changelog' : 'বিস্তারিত বন্ধ করুন'}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Scrollable Changelog Content */}
                <div className="max-h-[60vh] overflow-y-auto px-4 py-3 space-y-3 text-xs text-slate-700 dark:text-slate-200">
                  {customNotePoints.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1.5 marker:text-slate-400 dark:marker:text-slate-500">
                      {customNotePoints.map((point, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {point}
                        </li>
                      ))}
                    </ul>
                  )}

                  {activeItems.length > 0 && (
                    <div
                      className={
                        customNotePoints.length > 0
                          ? 'pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5'
                          : 'space-y-1.5'
                      }
                    >
                      {customNotePoints.length > 0 && (
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {lang === 'en'
                            ? `Included in v${activeVersion}`
                            : `v${activeVersion}-এ যুক্ত ফিচারসমূহ`}
                        </div>
                      )}
                      <ul className="list-disc pl-4 space-y-1.5 marker:text-slate-400 dark:marker:text-slate-500">
                        {activeItems.map((item, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Collapsible Earlier Versions */}
                  {previousEntries.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setShowHistory((prev) => !prev)}
                        aria-expanded={showHistory}
                        className="flex w-full items-center justify-between gap-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'en'
                              ? `Previous Releases (${previousEntries.length})`
                              : `পূর্ববর্তী ভার্সনসমূহ (${previousEntries.length})`}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-150 ${
                            showHistory ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {showHistory && (
                        <div className="mt-2 space-y-3 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
                          {previousEntries.map((entry) => {
                            const items = lang === 'en' ? entry.itemsEn : entry.itemsBn;
                            return (
                              <div key={entry.version} className="space-y-1">
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                  <span className="font-mono text-amber-700 dark:text-amber-300">
                                    v{entry.version}
                                  </span>
                                  <span className="text-slate-400" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="truncate">
                                    {lang === 'en' ? entry.titleEn : entry.titleBn}
                                  </span>
                                </div>
                                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-400 marker:text-slate-400 dark:marker:text-slate-600">
                                  {items.map((item, idx) => (
                                    <li key={idx} className="leading-relaxed">
                                      {item}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Compact Right Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isExtensionMode && extUpdateAvailable && onOpenExtensionUpdater ? (
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false);
                onAcknowledge();
                onOpenExtensionUpdater();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Update Extension' : 'এক্সটেনশন আপডেট'}</span>
            </button>
          ) : onApplyAndReload ? (
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false);
                onApplyAndReload();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Apply Update' : 'আপডেট গ্রহণ করুন'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPopoverOpen(false);
                onAcknowledge();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Got It' : 'ঠিক আছে'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPopoverOpen(false);
              onAcknowledge();
            }}
            aria-label={lang === 'en' ? 'Dismiss update notice' : 'বন্ধ করুন'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-500/35 text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
