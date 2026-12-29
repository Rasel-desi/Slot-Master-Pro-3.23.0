import {AlertCircle, AlertTriangle, Clock, Info, RefreshCw, ShieldAlert, Wrench} from 'lucide-react';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import type {Language} from '../types';
import type {WebfileDiagnostic} from '../utils/webfileDiagnostics';

interface WebfileErrorTooltipProps {
  lang: Language;
  diagnostic: WebfileDiagnostic;
  children: ReactNode;
  align?: 'left' | 'right' | 'center';
  placement?: 'top' | 'bottom';
  onRetry?: () => void;
  retryLabel?: string;
}

export function WebfileErrorTooltip({
  lang,
  diagnostic,
  children,
  align = 'left',
  placement = 'top',
  onRetry,
  retryLabel,
}: WebfileErrorTooltipProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pinned) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pinned]);

  const isError = diagnostic.severity === 'error';
  const isWarn = diagnostic.severity === 'warn';

  const HeaderIcon = isError ? AlertCircle : isWarn ? AlertTriangle : Info;

  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  const placementClass = placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2';

  const visible = open || pinned;

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex max-w-full"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={visible}
        aria-label={lang === 'en' ? diagnostic.titleEn : diagnostic.titleBn}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            const next = !prev;
            setOpen(next);
            return next;
          });
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!pinned) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setPinned((prev) => {
              const next = !prev;
              setOpen(next);
              return next;
            });
          } else if (e.key === 'Escape') {
            setPinned(false);
            setOpen(false);
          }
        }}
        className="inline-flex max-w-full items-center cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 rounded"
      >
        {children}
      </div>

      {visible && (
        <div
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-lg border shadow-xl p-3 text-left transition-opacity ${
            isError
              ? 'border-rose-500/45 bg-white dark:bg-[#0E1522] shadow-rose-950/15 dark:shadow-black/50'
              : isWarn
              ? 'border-amber-500/45 bg-white dark:bg-[#0E1522] shadow-amber-950/15 dark:shadow-black/50'
              : 'border-cyan-500/40 bg-white dark:bg-[#0E1522] shadow-black/20 dark:shadow-black/50'
          } absolute ${alignClass} ${placementClass}`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-start gap-1.5 min-w-0">
              <HeaderIcon
                className={`h-4 w-4 mt-0.5 shrink-0 ${
                  isError
                    ? 'text-rose-600 dark:text-rose-400'
                    : isWarn
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-cyan-600 dark:text-cyan-400'
                }`}
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {lang === 'en' ? diagnostic.titleEn : diagnostic.titleBn}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 font-mono text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.2 font-bold uppercase ${
                      isError
                        ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : isWarn
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                    }`}
                  >
                    {diagnostic.code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      diagnostic.retryable
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                    {diagnostic.retryable
                      ? lang === 'en'
                        ? 'Auto-retryable'
                        : 'অটো-রিট্রাইযোগ্য'
                      : lang === 'en'
                      ? 'Manual fix needed'
                      : 'ম্যানুয়াল ঠিক প্রয়োজন'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Body: Cause + Fix + Raw Message */}
          <div className="pt-2 space-y-2 text-[11px] leading-relaxed">
            <div>
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'en' ? 'Likely Cause' : 'সম্ভাব্য কারণ'}
              </p>
              <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                {lang === 'en' ? diagnostic.causeEn : diagnostic.causeBn}
              </p>
            </div>

            <div className="rounded-md bg-slate-50 dark:bg-[#08101C] border border-slate-200 dark:border-slate-800 px-2.5 py-1.5">
              <p className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <Wrench className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Recommended Fix' : 'সমাধান'}</span>
              </p>
              <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                {lang === 'en' ? diagnostic.fixEn : diagnostic.fixBn}
              </p>
            </div>

            {diagnostic.rawError && (
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-words bg-slate-100/80 dark:bg-slate-900/80 rounded px-2 py-1 border border-slate-200/70 dark:border-slate-800">
                {diagnostic.rawError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {diagnostic.suggestedBackoffSec > 0 ? (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-700 dark:text-amber-300 tabular-nums">
                  <Clock className="h-3 w-3 shrink-0" />
                  {lang === 'en'
                    ? `Backoff: ~${diagnostic.suggestedBackoffSec}s`
                    : `বিরতি: ~${diagnostic.suggestedBackoffSec}সে.`}
                </span>
              ) : (
                <span />
              )}

              {onRetry && (
                <button
                  type="button"
                  onClick={() => {
                    setPinned(false);
                    setOpen(false);
                    onRetry();
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-600 hover:bg-amber-500 dark:bg-amber-500 dark:hover:bg-amber-400 px-2 py-1 text-[10px] font-bold text-white dark:text-slate-950 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  <span>{retryLabel || (lang === 'en' ? 'Retry Slot' : 'পুনরায় চেষ্টা')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
