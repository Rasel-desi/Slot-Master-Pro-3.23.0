import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {Language, LiveTabStageInfo} from '../types';
import {
  isChromeExtension,
  readExtStepDebuggerState,
  resetExtCustomSelector,
  retryExtCurrentStep,
  startExtSelectorPicker,
  subscribeExtStepDebugger,
  type CustomSelectorMap,
  type LiveDebugStepKey,
  type LiveStepDebugState,
} from '../utils/extRuntime';

interface IvacStepDebuggerBarProps {
  lang: Language;
  liveTabStages?: LiveTabStageInfo[];
  miniHudMode: boolean;
  onToggleMiniHudMode: () => void;
  onLog?: (level: 'info' | 'success' | 'warn' | 'error', en: string, bn: string) => void;
}

const STEPS: Array<{
  key: LiveDebugStepKey;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
}> = [
  {key: 'signin_otp', labelEn: 'Sign-In / OTP', labelBn: 'সাইন-ইন / OTP', shortEn: 'OTP', shortBn: 'OTP'},
  {key: 'confirm_modal', labelEn: 'Confirm Modal', labelBn: 'Confirm পপআপ', shortEn: 'Confirm', shortBn: 'কনফার্ম'},
  {key: 'pdf_upload', labelEn: 'PDF Upload', labelBn: 'PDF আপলোড', shortEn: 'PDF', shortBn: 'PDF'},
  {key: 'confirm_details_save', labelEn: 'Save & Continue', labelBn: 'Save ও Continue', shortEn: 'Save', shortBn: 'Save'},
  {key: 'date_booking', labelEn: 'Date & Booking', labelBn: 'ডেট ও বুকিং', shortEn: 'Date', shortBn: 'ডেট'},
];

function inferStepKeyFromStage(stage?: string): LiveDebugStepKey {
  if (stage === 'pdf_upload') return 'pdf_upload';
  if (stage === 'slot_check' || stage === 'payment') return 'date_booking';
  if (stage === 'form_fill') return 'confirm_details_save';
  if (stage === 'notice' || stage === 'landing') return 'confirm_modal';
  return 'signin_otp';
}

export function IvacStepDebuggerBar({
  lang,
  liveTabStages = [],
  miniHudMode,
  onToggleMiniHudMode,
  onLog,
}: IvacStepDebuggerBarProps) {
  const inExt = isChromeExtension();
  const [debugState, setDebugState] = useState<LiveStepDebugState | null>(null);
  const [selectors, setSelectors] = useState<CustomSelectorMap>({});
  const [selectedStep, setSelectedStep] = useState<LiveDebugStepKey>('confirm_modal');
  const [pickingNotice, setPickingNotice] = useState(false);

  useEffect(() => {
    if (!inExt) return;
    let active = true;
    readExtStepDebuggerState().then(({debug, selectors: saved}) => {
      if (!active) return;
      if (debug) {
        setDebugState(debug);
        setSelectedStep(debug.stepKey);
      }
      setSelectors(saved || {});
    });
    const unsub = subscribeExtStepDebugger({
      onDebugChange: (next) => {
        if (!active) return;
        setDebugState(next);
        if (next?.stepKey) setSelectedStep(next.stepKey);
        if (next?.status === 'ok') setPickingNotice(false);
      },
      onSelectorsChange: (next) => {
        if (!active) return;
        setSelectors(next || {});
        setPickingNotice(false);
      },
    });
    return () => {
      active = false;
      unsub();
    };
  }, [inExt]);

  const activeStage = liveTabStages[0]?.stage;
  const activeKey: LiveDebugStepKey = debugState?.stepKey || inferStepKeyFromStage(activeStage);
  const activeIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.key === activeKey)
  );
  const selectedMeta = STEPS.find((s) => s.key === selectedStep) || STEPS[1];
  const isStuck = debugState?.status === 'stuck';
  const mappedCount = Object.keys(selectors).length;
  const hasSelectedMapping = Boolean(selectors[selectedStep]);

  const handleRetry = () => {
    retryExtCurrentStep(selectedStep);
    onLog?.(
      'info',
      `Retrying IVAC step: ${selectedMeta.labelEn}.`,
      `IVAC ধাপ পুনরায় চেষ্টা করা হচ্ছে: ${selectedMeta.labelBn}।`
    );
  };

  const handleStartPicker = () => {
    startExtSelectorPicker(selectedStep);
    setPickingNotice(true);
    onLog?.(
      'info',
      `Element picker started for "${selectedMeta.labelEn}". Click the button on the IVAC tab (Esc to cancel).`,
      `"${selectedMeta.labelBn}" এর জন্য পিকার চালু হয়েছে — IVAC ট্যাবে গিয়ে বাটনটিতে ক্লিক করুন (বাতিল করতে Esc)।`
    );
  };

  const handleResetMapping = () => {
    resetExtCustomSelector(selectedStep);
    setPickingNotice(false);
    onLog?.(
      'info',
      `Removed custom mapped selector for "${selectedMeta.labelEn}".`,
      `"${selectedMeta.labelBn}" এর ম্যাপ করা বাটন সরিয়ে ডিফল্ট চালু করা হয়েছে।`
    );
  };

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 space-y-2 transition-colors ${
        isStuck
          ? 'border-rose-500/60 bg-rose-500/10'
          : 'border-cyan-500/35 bg-cyan-500/[0.06] dark:bg-[#0B1726]'
      }`}
    >
      {/* Header row: status + Mini-HUD toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isStuck ? (
            <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 animate-pulse" />
          ) : debugState?.status === 'running' ? (
            <Loader2 className="h-4 w-4 text-cyan-500 animate-spin shrink-0" />
          ) : debugState?.status === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          ) : (
            <Sparkles className="h-4 w-4 text-cyan-500 shrink-0" />
          )}
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
            {lang === 'en' ? 'Live Step Debugger' : 'লাইভ স্টেপ ডিবাগার'}
          </span>
          {isStuck && (
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
              {lang === 'en' ? 'Stuck — Action Needed' : 'আটকে গেছে'}
            </span>
          )}
          {mappedCount > 0 && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {mappedCount} {lang === 'en' ? 'Mapped' : 'ম্যাপড'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMiniHudMode}
          title={
            lang === 'en'
              ? 'Toggle compact Mini-HUD cockpit for Chrome Side Panel'
              : 'সাইড প্যানেলের জন্য ছোট Mini-HUD মোড চালু/বন্ধ করুন'
          }
          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            miniHudMode
              ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1A2B] text-slate-700 dark:text-slate-200 hover:border-cyan-500/50'
          }`}
        >
          {miniHudMode ? (
            <Maximize2 className="h-3 w-3 shrink-0" />
          ) : (
            <Minimize2 className="h-3 w-3 shrink-0" />
          )}
          <span>
            {miniHudMode
              ? lang === 'en'
                ? 'Full Console'
                : 'ফুল কনসোল'
              : lang === 'en'
              ? 'Mini-HUD'
              : 'মিনি-HUD'}
          </span>
        </button>
      </div>

      {/* 5-step interactive pipeline */}
      <div className="grid grid-cols-5 gap-1">
        {STEPS.map((st, idx) => {
          const isSelected = selectedStep === st.key;
          const isCurrent = activeKey === st.key && Boolean(debugState || activeStage);
          const isDone = Boolean(debugState || activeStage) && idx < activeIdx;
          const isStepStuck = isCurrent && debugState?.status === 'stuck';
          const isMapped = Boolean(selectors[st.key]);
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setSelectedStep(st.key)}
              title={lang === 'en' ? st.labelEn : st.labelBn}
              className={`relative rounded-lg border px-1 py-1.5 text-center text-[10px] font-bold leading-tight transition-colors cursor-pointer ${
                isStepStuck
                  ? 'border-rose-500 bg-rose-500/20 text-rose-800 dark:text-rose-200'
                  : isSelected
                  ? 'border-cyan-500 bg-cyan-500/20 text-cyan-900 dark:text-cyan-200'
                  : isDone
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-[#0D1A2B]/80 text-slate-600 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              <div className="truncate">{lang === 'en' ? st.shortEn : st.shortBn}</div>
              {isMapped && (
                <span
                  className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0B1726]"
                  aria-label="Custom mapped"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Live status hint */}
      {(debugState?.hintEn || pickingNotice) && (
        <div
          className={`text-[11px] leading-snug ${
            pickingNotice
              ? 'font-semibold text-amber-700 dark:text-amber-300'
              : isStuck
              ? 'font-semibold text-rose-700 dark:text-rose-300'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {pickingNotice
            ? lang === 'en'
              ? `Picker active for "${selectedMeta.labelEn}" — switch to your IVAC tab and click the target button once (press Esc to cancel).`
              : `"${selectedMeta.labelBn}" এর জন্য পিকার চালু হয়েছে — IVAC ট্যাবে গিয়ে বাটনটিতে একবার ক্লিক করুন (বাতিল করতে Esc)।`
            : lang === 'en'
            ? debugState?.hintEn
            : debugState?.hintBn}
          {!pickingNotice && (debugState?.retryCount || 0) > 1 && (
            <span className="ml-1.5 font-mono text-[10px] opacity-80">
              (#{debugState?.retryCount})
            </span>
          )}
        </div>
      )}

      {/* Action buttons for selected step */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleRetry}
          disabled={!inExt}
          title={
            inExt
              ? lang === 'en'
                ? 'Reset cooldowns and immediately retry this step on the active IVAC tab'
                : 'সাথে সাথে এই ধাপটি IVAC ট্যাবে আবার চেষ্টা করুন'
              : lang === 'en'
              ? 'Active inside Chrome Extension'
              : 'ক্রোম এক্সটেনশনে কাজ করে'
          }
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-2.5 text-[11px] font-bold text-white cursor-pointer transition-colors whitespace-nowrap"
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          <span>
            {lang === 'en' ? `Retry ${selectedMeta.shortEn}` : `${selectedMeta.shortBn} রিট্রাই`}
          </span>
        </button>

        <button
          type="button"
          onClick={handleStartPicker}
          disabled={!inExt}
          title={
            inExt
              ? lang === 'en'
                ? 'Click a button on IVAC to remember it for this step'
                : 'IVAC পেজের বাটনে ক্লিক করে এই ধাপের জন্য সেভ করুন'
              : lang === 'en'
              ? 'Active inside Chrome Extension'
              : 'ক্রোম এক্সটেনশনে কাজ করে'
          }
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-500/50 bg-cyan-500/12 hover:bg-cyan-500/22 disabled:opacity-45 px-2.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Crosshair className="h-3 w-3 shrink-0" />
          <span>{lang === 'en' ? 'Map Button' : 'বাটন ম্যাপ করুন'}</span>
        </button>

        {hasSelectedMapping && (
          <button
            type="button"
            onClick={handleResetMapping}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2 text-[10.5px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Reset' : 'রিসেট'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
