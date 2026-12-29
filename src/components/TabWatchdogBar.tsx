import {useState} from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  Language,
  TabWatchdogConfig,
  TabWatchdogEvent,
  TabWatchdogReason,
  TabWatchdogState,
} from '../types';

interface TabWatchdogBarProps {
  lang: Language;
  config: TabWatchdogConfig;
  state: TabWatchdogState | null;
  events: TabWatchdogEvent[];
  frozenCount: number;
  onConfigChange: (next: TabWatchdogConfig) => void;
  onScanNow: () => void;
  onClearEvents: () => void;
}

const REASON_LABELS: Record<TabWatchdogReason, {en: string; bn: string; cls: string}> = {
  crashed: {
    en: 'Crashed',
    bn: 'ক্র্যাশ',
    cls: 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  discarded: {
    en: 'Discarded',
    bn: 'ডিসকার্ড',
    cls: 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  frozen: {
    en: 'Frozen',
    bn: 'ফ্রিজ',
    cls: 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  stuck_loading: {
    en: 'Stuck Load',
    bn: 'লোড আটকে',
    cls: 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  manual: {
    en: 'Manual',
    bn: 'ম্যানুয়াল',
    cls: 'border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
};

export function TabWatchdogBar({
  lang,
  config,
  state,
  events,
  frozenCount,
  onConfigChange,
  onScanNow,
  onClearEvents,
}: TabWatchdogBarProps) {
  const [logOpen, setLogOpen] = useState(false);
  const totalRecoveries = state?.totalRecoveries ?? events.filter((e) => e.ok).length;

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-[#0B1422] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
              !config.enabled
                ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500'
                : frozenCount > 0
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {config.enabled ? (
              frozenCount > 0 ? (
                <ShieldAlert className="h-3 w-3 shrink-0 animate-pulse" />
              ) : (
                <ShieldCheck className="h-3 w-3 shrink-0" />
              )
            ) : (
              <Activity className="h-3 w-3 shrink-0" />
            )}
            <span>
              {!config.enabled
                ? lang === 'en'
                  ? 'Watchdog Off'
                  : 'ওয়াচডগ বন্ধ'
                : frozenCount > 0
                ? lang === 'en'
                  ? `Watchdog: ${frozenCount} Stalled`
                  : `ওয়াচডগ: ${frozenCount}টি ফ্রিজ`
                : lang === 'en'
                ? 'Tab Watchdog Active'
                : 'ট্যাব ওয়াচডগ চালু'}
            </span>
          </span>

          <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
            {lang === 'en'
              ? `Recovered: ${totalRecoveries}`
              : `রিকভার: ${totalRecoveries}`}
          </span>

          {state?.lastScanAt ? (
            <span className="hidden sm:inline font-mono text-[10px] text-slate-400 dark:text-slate-500">
              · {lang === 'en' ? 'Scanned' : 'স্ক্যান'}{' '}
              {new Date(state.lastScanAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <select
            value={config.freezeTimeoutSec}
            onChange={(e) =>
              onConfigChange({...config, freezeTimeoutSec: Number(e.target.value) || 40})
            }
            aria-label={lang === 'en' ? 'Freeze detection timeout' : 'ফ্রিজ শনাক্তকরণ সময়'}
            className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value={25}>25s</option>
            <option value={40}>40s</option>
            <option value={60}>60s</option>
            <option value={90}>90s</option>
          </select>

          <button
            type="button"
            onClick={onScanNow}
            className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-2.5 w-2.5 shrink-0" />
            <span>{lang === 'en' ? 'Scan Now' : 'স্ক্যান করুন'}</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            aria-label={lang === 'en' ? 'Toggle tab recovery watchdog' : 'ট্যাব ওয়াচডগ চালু/বন্ধ'}
            onClick={() => onConfigChange({...config, enabled: !config.enabled})}
            className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              config.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                config.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </button>

          {events.length > 0 && (
            <button
              type="button"
              onClick={() => setLogOpen((v) => !v)}
              className="inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'en' ? `Log (${events.length})` : `লগ (${events.length})`}</span>
              {logOpen ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
            </button>
          )}
        </div>
      </div>

      {logOpen && events.length > 0 && (
        <div className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#08101C] px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span>
              {lang === 'en'
                ? 'Recent Automatic Tab Recoveries (Payment & Captcha tabs protected)'
                : 'সাম্প্রতিক অটো-রিকভারি রেকর্ড (পেমেন্ট ও ক্যাপচা ট্যাব সুরক্ষিত)'}
            </span>
            <button
              type="button"
              onClick={onClearEvents}
              className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <Trash2 className="h-2.5 w-2.5" />
              <span>{lang === 'en' ? 'Clear' : 'মুছুন'}</span>
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
            {events.slice(0, 10).map((evt) => {
              const meta = REASON_LABELS[evt.reason] || REASON_LABELS.frozen;
              return (
                <div
                  key={evt.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-1 text-[10px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`rounded border px-1 py-0.5 font-bold ${meta.cls}`}>
                      {lang === 'en' ? meta.en : meta.bn}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {evt.profileLabel || `Tab #${evt.tabId}`}
                    </span>
                    <span className="font-mono text-slate-500">#{evt.tabId}</span>
                    {evt.staleSec > 0 && (
                      <span className="font-mono text-amber-700 dark:text-amber-300">
                        {evt.staleSec}s
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">
                    {new Date(evt.ts).toLocaleTimeString()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
