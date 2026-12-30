import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileUp,
  Layers,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {Language, ProfileSettings} from '../types';
import {
  computeMultiProfileWebfileSummary,
  computeWebfileProgress,
} from '../utils/webfileDiagnostics';
import {WebfileErrorTooltip} from './WebfileErrorTooltip';

interface WebfileRetryProgressPanelProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  nowMs?: number;
  uploadBlocked?: boolean;
  onSelectProfile: (profileId: string) => void;
  onRunSingleProfileQueue: (profileId: string, onlyFailed?: boolean) => void;
  onRunBatchQueue?: (profileIds: string[], onlyFailed?: boolean) => void;
}

export function WebfileRetryProgressPanel({
  lang,
  profiles,
  activeProfile,
  nowMs = Date.now(),
  uploadBlocked = false,
  onSelectProfile,
  onRunSingleProfileQueue,
  onRunBatchQueue,
}: WebfileRetryProgressPanelProps) {
  const [showQueueBreakdown, setShowQueueBreakdown] = useState(false);

  const activeProgress = useMemo(
    () => computeWebfileProgress(activeProfile, nowMs),
    [activeProfile, nowMs]
  );

  const multiSummary = useMemo(
    () => computeMultiProfileWebfileSummary(profiles, nowMs),
    [profiles, nowMs]
  );

  const handleBatchUploadReady = () => {
    const ids = multiSummary.readyProfileIds;
    if (ids.length === 0) return;
    if (onRunBatchQueue) {
      onRunBatchQueue(ids, false);
    } else {
      ids.forEach((id) => onRunSingleProfileQueue(id, false));
    }
  };

  const handleBatchRetryFailed = () => {
    const ids = multiSummary.failedProfileIds;
    if (ids.length === 0) return;
    if (onRunBatchQueue) {
      onRunBatchQueue(ids, true);
    } else {
      ids.forEach((id) => onRunSingleProfileQueue(id, true));
    }
  };

  const hasMultiProfiles = multiSummary.profilesWithPdfs > 1;
  const shouldShowQueue = showQueueBreakdown || multiSummary.failedPdfs > 0 || multiSummary.retryingPdfs > 0;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-[#08101C] p-3.5 space-y-3">
      {/* Header Row: Active Profile Auto-Retry Sequence Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeProgress.hasActiveSequence ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-500 shrink-0" />
          ) : activeProgress.failedCount > 0 ? (
            <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
          ) : activeProgress.totalConfigured > 0 &&
            activeProgress.uploadedCount === activeProgress.totalConfigured ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 text-slate-400 shrink-0" />
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en'
                  ? 'Auto-Retry Sequence Breakdown'
                  : 'অটো-রিট্রাই প্রগ্রেস ব্রেকডাউন'}
              </span>
              <span className="font-mono text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {activeProgress.percent}%
              </span>
              <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                {activeProgress.autoPdfRetry
                  ? lang === 'en'
                    ? `Auto-retry ON (max ${activeProgress.maxPdfRetries}/slot)`
                    : `অটো-রিট্রাই চালু (সর্বোচ্চ ${activeProgress.maxPdfRetries}/স্লট)`
                  : lang === 'en'
                  ? 'Auto-retry OFF'
                  : 'অটো-রিট্রাই বন্ধ'}
              </span>
              {activeProgress.totalConfigured > 1 && (
                <span className="font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-400">
                  · {lang === 'en' ? 'Sequential + Auto-Confirm' : 'সিরিয়াল + অটো-কনফার্ম'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Compact Metric Counters */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {activeProgress.uploadedCount}/{activeProgress.totalConfigured || 4}{' '}
            {lang === 'en' ? 'Uploaded' : 'আপলোড'}
          </span>
          {activeProgress.uploadingCount > 0 && (
            <span className="text-cyan-700 dark:text-cyan-400 font-semibold">
              {activeProgress.uploadingCount} {lang === 'en' ? 'Sending' : 'চলছে'}
            </span>
          )}
          {activeProgress.retryingCount > 0 && (
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              {activeProgress.retryingCount} {lang === 'en' ? 'Retrying' : 'রিট্রাই'}
            </span>
          )}
          {activeProgress.failedCount > 0 && (
            <span className="text-rose-700 dark:text-rose-400 font-semibold">
              {activeProgress.failedCount} {lang === 'en' ? 'Failed' : 'ব্যর্থ'}
            </span>
          )}
          {activeProgress.totalAttempts > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'en' ? 'Tries' : 'চেষ্টা'} {activeProgress.totalAttempts}/
              {activeProgress.maxRetryBudget}
            </span>
          )}
        </div>
      </div>

      {/* Segmented Visual Progress Bar */}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800/90 flex"
        role="progressbar"
        aria-valuenow={activeProgress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={lang === 'en' ? 'Webfile upload progress' : 'Webfile আপলোড প্রগ্রেস'}
      >
        {activeProgress.segments.uploadedPct > 0 && (
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{width: `${activeProgress.segments.uploadedPct}%`}}
            title={lang === 'en' ? 'Uploaded' : 'আপলোড সম্পন্ন'}
          />
        )}
        {activeProgress.segments.uploadingPct > 0 && (
          <div
            className="h-full bg-cyan-500 animate-pulse transition-all duration-300"
            style={{width: `${activeProgress.segments.uploadingPct}%`}}
            title={lang === 'en' ? 'Uploading' : 'আপলোড হচ্ছে'}
          />
        )}
        {activeProgress.segments.retryingPct > 0 && (
          <div
            className="h-full bg-amber-500 animate-pulse transition-all duration-300"
            style={{width: `${activeProgress.segments.retryingPct}%`}}
            title={lang === 'en' ? 'Retrying automatically' : 'অটো-রিট্রাই চলছে'}
          />
        )}
        {activeProgress.segments.queuedPct > 0 && (
          <div
            className="h-full bg-slate-400/70 dark:bg-slate-600 transition-all duration-300"
            style={{width: `${activeProgress.segments.queuedPct}%`}}
            title={lang === 'en' ? 'Queued' : 'অপেক্ষমান'}
          />
        )}
        {activeProgress.segments.failedPct > 0 && (
          <div
            className="h-full bg-rose-500 transition-all duration-300"
            style={{width: `${activeProgress.segments.failedPct}%`}}
            title={lang === 'en' ? 'Failed — hover slot below for diagnostic' : 'ব্যর্থ — ডায়াগনস্টিক দেখতে নিচে হোভার করুন'}
          />
        )}
      </div>

      {/* Slot-by-Slot Retry Sequence Rail (PDF #1 - #4) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {activeProgress.slots.map((item, idx) => {
          const isUploaded = item.status === 'uploaded';
          const isUploading = item.status === 'uploading';
          const isRetrying = item.status === 'retrying';
          const isFailed = item.status === 'failed';
          const isQueued = item.status === 'queued';
          const hasDiag = Boolean(item.diagnostic);

          const statusLabel = isUploaded
            ? lang === 'en'
              ? 'Uploaded'
              : 'সম্পন্ন'
            : isUploading
            ? lang === 'en'
              ? 'Uploading...'
              : 'আপলোড...'
            : isRetrying
            ? lang === 'en'
              ? `Retry ${item.attempts}/${item.maxRetries}`
              : `রিট্রাই ${item.attempts}/${item.maxRetries}`
            : isFailed
            ? lang === 'en'
              ? 'Failed'
              : 'ব্যর্থ'
            : isQueued
            ? lang === 'en'
              ? 'Queued'
              : 'অপেক্ষমান'
            : lang === 'en'
            ? 'Empty'
            : 'খালি';

          const cardClass = isUploaded
            ? 'border-emerald-500/40 bg-emerald-500/[0.07]'
            : isRetrying
            ? 'border-amber-500/50 bg-amber-500/[0.09]'
            : isUploading
            ? 'border-cyan-500/45 bg-cyan-500/[0.08]'
            : isFailed
            ? 'border-rose-500/50 bg-rose-500/[0.09]'
            : isQueued
            ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1422]'
            : 'border-dashed border-slate-300/80 dark:border-slate-800 bg-transparent opacity-70';

          const content = (
            <div
              className={`w-full rounded-md border px-2.5 py-2 transition-colors ${cardClass}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100">
                  #{item.serialNumber}
                </span>
                <div className="flex items-center gap-1">
                  {isUploaded && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                  {(isUploading || isRetrying) && (
                    <Loader2
                      className={`h-3.5 w-3.5 animate-spin shrink-0 ${
                        isRetrying ? 'text-amber-500' : 'text-cyan-500'
                      }`}
                    />
                  )}
                  {isFailed && <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
                  {!isFailed && hasDiag && item.diagnostic?.severity === 'warn' && (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  )}
                  {!isFailed && !isUploaded && !isUploading && !isRetrying && item.diagnostic?.severity === 'error' && (
                    <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                  )}
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] font-semibold truncate ${
                    isUploaded
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : isRetrying
                      ? 'text-amber-700 dark:text-amber-300'
                      : isUploading
                      ? 'text-cyan-700 dark:text-cyan-300'
                      : isFailed
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {statusLabel}
                </span>
                {item.attempts > 0 && !isRetrying && (
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.attempts}/{item.maxRetries}
                  </span>
                )}
              </div>

              {hasDiag && (
                <p className="mt-1 truncate text-[10px] font-mono text-rose-600 dark:text-rose-300">
                  {item.diagnostic?.code} · {lang === 'en' ? 'Hover fix' : 'কারণ দেখুন'}
                </p>
              )}
              {!hasDiag && item.hasFile && (
                <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  {item.slot.fileName}
                </p>
              )}
            </div>
          );

          if (item.diagnostic) {
            return (
              <WebfileErrorTooltip
                key={item.slotIndex}
                lang={lang}
                diagnostic={item.diagnostic}
                align={idx >= 2 ? 'right' : 'left'}
                placement="top"
                onRetry={
                  isFailed && !uploadBlocked
                    ? () => onRunSingleProfileQueue(activeProfile.id, true)
                    : undefined
                }
                retryLabel={lang === 'en' ? 'Retry Failed' : 'পুনরায় চেষ্টা'}
              >
                {content}
              </WebfileErrorTooltip>
            );
          }

          return <div key={item.slotIndex}>{content}</div>;
        })}
      </div>

      {/* Multi-Profile Queue Summary Strip (shown when multiple profiles have PDFs or errors) */}
      {(hasMultiProfiles || multiSummary.failedPdfs > 0 || multiSummary.retryingPdfs > 0) && (
        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowQueueBreakdown((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>
                {lang === 'en'
                  ? `All Profiles Queue (${multiSummary.profilesWithPdfs})`
                  : `সব প্রোফাইলের আপলোড কিউ (${multiSummary.profilesWithPdfs})`}
              </span>
              <span className="font-mono text-[10px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {multiSummary.uploadedPdfs}/{multiSummary.totalPdfs} PDF ({multiSummary.overallPercent}%)
              </span>
              {multiSummary.failedPdfs > 0 && (
                <span className="font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  · {multiSummary.failedPdfs} {lang === 'en' ? 'err' : 'এরর'}
                </span>
              )}
              {shouldShowQueue ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              {multiSummary.failedProfileIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchRetryFailed}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>
                    {lang === 'en'
                      ? `Retry All Failed (${multiSummary.failedProfileIds.length})`
                      : `সব ব্যর্থ রিট্রাই (${multiSummary.failedProfileIds.length})`}
                  </span>
                </button>
              )}
              {multiSummary.readyProfileIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchUploadReady}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2 py-1 text-[10px] font-bold text-white dark:text-slate-950 cursor-pointer"
                >
                  <FileUp className="h-3 w-3" />
                  <span>
                    {lang === 'en'
                      ? `Upload All (${multiSummary.readyProfileIds.length})`
                      : `সব আপলোড (${multiSummary.readyProfileIds.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {shouldShowQueue && (
            <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1422]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#070E17] text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pl-2.5 pr-2">{lang === 'en' ? 'Profile' : 'প্রোফাইল'}</th>
                    <th className="py-1.5 px-2 w-36">{lang === 'en' ? 'Progress' : 'প্রগ্রেস'}</th>
                    <th className="py-1.5 px-2 text-right">{lang === 'en' ? 'PDFs / Tries' : 'PDF / চেষ্টা'}</th>
                    <th className="py-1.5 pl-2 pr-2.5 text-right">{lang === 'en' ? 'Status / Fix' : 'অবস্থা / সমাধান'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {multiSummary.items.map((item) => {
                    const isCurrent = item.profileId === activeProfile.id;
                    return (
                      <tr
                        key={item.profileId}
                        onClick={() => onSelectProfile(item.profileId)}
                        className={`cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-emerald-50/55 dark:bg-emerald-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-[#0E1A2C]'
                        }`}
                      >
                        <td className="py-1.5 pl-2.5 pr-2 max-w-[160px]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.applicantName}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                            {item.profileLabel}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex items-center gap-1.5">
                            <div className="h-1.5 flex-1 min-w-[72px] rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                              {item.segments.uploadedPct > 0 && (
                                <div
                                  className="h-full bg-emerald-500"
                                  style={{width: `${item.segments.uploadedPct}%`}}
                                />
                              )}
                              {item.segments.uploadingPct > 0 && (
                                <div
                                  className="h-full bg-cyan-500 animate-pulse"
                                  style={{width: `${item.segments.uploadingPct}%`}}
                                />
                              )}
                              {item.segments.retryingPct > 0 && (
                                <div
                                  className="h-full bg-amber-500 animate-pulse"
                                  style={{width: `${item.segments.retryingPct}%`}}
                                />
                              )}
                              {item.segments.failedPct > 0 && (
                                <div
                                  className="h-full bg-rose-500"
                                  style={{width: `${item.segments.failedPct}%`}}
                                />
                              )}
                            </div>
                            <span className="font-mono text-[10px] font-bold tabular-nums text-slate-700 dark:text-slate-300 w-7 text-right">
                              {item.percent}%
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {item.uploadedCount}/{item.totalConfigured}
                          {item.totalAttempts > 0 && (
                            <span className="text-slate-400 ml-1">
                              ({item.totalAttempts}x)
                            </span>
                          )}
                        </td>
                        <td
                          className="py-1.5 pl-2 pr-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.primaryDiagnostic ? (
                            <WebfileErrorTooltip
                              lang={lang}
                              diagnostic={item.primaryDiagnostic}
                              align="right"
                              placement="top"
                              onRetry={
                                item.failedCount > 0
                                  ? () => onRunSingleProfileQueue(item.profileId, true)
                                  : undefined
                              }
                            >
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold ${
                                  item.primaryDiagnostic.severity === 'error'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {item.primaryDiagnostic.severity === 'error' ? (
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                )}
                                <span>{item.primaryDiagnostic.code}</span>
                              </span>
                            </WebfileErrorTooltip>
                          ) : item.uploadedCount === item.totalConfigured ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              {lang === 'en' ? 'READY' : 'সম্পন্ন'}
                            </span>
                          ) : item.hasActiveSequence ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-400">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {lang === 'en' ? 'ACTIVE' : 'চলছে'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRunSingleProfileQueue(item.profileId, false)}
                              className="font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                            >
                              {lang === 'en' ? 'UPLOAD' : 'আপলোড'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
