import {useState} from 'react';
import {BellRing, CreditCard, Globe, Play, Radio, RefreshCw, Siren, VolumeX} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {
  ActiveTab,
  DateServerSyncStatus,
  Language,
  ProfileSettings,
  RoundRobinState,
} from '../types';

interface TopSlotOpenBannerProps {
  lang: Language;
  activeTab: ActiveTab;
  serverSync: DateServerSyncStatus;
  profiles: ProfileSettings[];
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  sirenActive?: boolean;
  audioEnabled?: boolean;
  audioVolume?: number;
  onStopSiren?: () => void;
  onCheckLiveDateServer: () => void;
  onStartSelected: () => void;
  onOpenSlotProfile: (profileId: string) => void;
}

const EQ_BARS: Array<{dur: string; sirenDur: string; delay: string}> = [
  {dur: '0.82s', sirenDur: '0.42s', delay: '0s'},
  {dur: '0.68s', sirenDur: '0.38s', delay: '-0.22s'},
  {dur: '0.94s', sirenDur: '0.46s', delay: '-0.45s'},
  {dur: '0.72s', sirenDur: '0.36s', delay: '-0.12s'},
  {dur: '0.88s', sirenDur: '0.44s', delay: '-0.34s'},
  {dur: '0.74s', sirenDur: '0.40s', delay: '-0.56s'},
];

function SlotAudioVisualizer({
  lang,
  variant,
  audioEnabled,
  audioVolume,
  sirenActive,
}: {
  lang: Language;
  variant: 'emerald' | 'amber' | 'rose' | 'white';
  audioEnabled: boolean;
  audioVolume: number;
  sirenActive?: boolean;
}) {
  const isMuted = !sirenActive && (!audioEnabled || audioVolume <= 0);
  const barColor =
    variant === 'white'
      ? 'bg-white'
      : variant === 'rose'
      ? 'bg-rose-600 dark:bg-rose-400'
      : variant === 'amber'
      ? 'bg-amber-600 dark:bg-amber-400'
      : 'bg-emerald-600 dark:bg-emerald-400';

  const containerClass =
    variant === 'white'
      ? 'border-white/35 bg-white/15 text-white'
      : variant === 'rose'
      ? 'border-rose-500/40 bg-rose-500/12 text-rose-800 dark:text-rose-200'
      : variant === 'amber'
      ? 'border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200'
      : 'border-emerald-500/40 bg-white/75 dark:bg-[#081A18]/80 text-emerald-800 dark:text-emerald-200';

  const volumePct = Math.round(Math.max(0, Math.min(1, audioVolume)) * 100);

  return (
    <span
      role="status"
      aria-label={
        isMuted
          ? lang === 'en'
            ? 'Slot audio alert muted'
            : 'স্লট অডিও অ্যালার্ট মিউট'
          : sirenActive
          ? lang === 'en'
            ? 'Emergency siren audio active'
            : 'ইমারজেন্সি সাইরেন অডিও চালু'
          : lang === 'en'
          ? `Slot audio alert active (${volumePct}%)`
          : `স্লট অডিও অ্যালার্ট চালু (${volumePct}%)`
      }
      title={
        isMuted
          ? lang === 'en'
            ? 'Audio muted in Settings — visual glow remains active'
            : 'সেটিংসে অডিও মিউট করা — ভিজ্যুয়াল গ্লো চালু আছে'
          : sirenActive
          ? lang === 'en'
            ? 'Siren alert playing'
            : 'সাইরেন অ্যালার্ট বাজছে'
          : lang === 'en'
          ? `Audio feedback ready · Volume ${volumePct}%`
          : `অডিও অ্যালার্ট প্রস্তুত · ভলিউম ${volumePct}%`
      }
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase leading-none whitespace-nowrap shrink-0 ${containerClass}`}
    >
      <span className="inline-flex h-3.5 items-end gap-[2px]" aria-hidden="true">
        {EQ_BARS.map((bar, idx) => (
          <span
            key={idx}
            className={`w-[2.5px] h-3.5 rounded-full ${barColor} ${
              isMuted
                ? 'slot-eq-bar-muted'
                : sirenActive
                ? 'slot-eq-bar-siren'
                : 'slot-eq-bar'
            }`}
            style={{
              ['--eq-dur' as string]: sirenActive ? bar.sirenDur : bar.dur,
              ['--eq-delay' as string]: bar.delay,
              height: isMuted ? '100%' : `${Math.max(58, Math.round(55 + audioVolume * 45))}%`,
            }}
          />
        ))}
      </span>
      <span>
        {isMuted
          ? lang === 'en'
            ? 'MUTED'
            : 'মিউট'
          : sirenActive
          ? lang === 'en'
            ? 'SIREN'
            : 'সাইরেন'
          : lang === 'en'
          ? 'AUDIO'
          : 'অডিও'}
      </span>
    </span>
  );
}

export function TopSlotOpenBanner({
  lang,
  activeTab,
  serverSync,
  profiles,
  profileStates,
  selectedProfileIds,
  sirenActive = false,
  audioEnabled = true,
  audioVolume = 0.85,
  onStopSiren,
  onCheckLiveDateServer,
  onStartSelected,
  onOpenSlotProfile,
}: TopSlotOpenBannerProps) {
  const [showAllOpenDates, setShowAllOpenDates] = useState(false);
  const runningCount = profiles.filter(
    (p) => profileStates[p.id]?.status === 'running'
  ).length;

  const capturedSlotProfiles = profiles.filter((p) => {
    const st = profileStates[p.id];
    return Boolean(st && st.foundDate && st.stage === 'payment');
  });

  const isDateServerOpen = Boolean(
    serverSync.serverOpen && serverSync.availableDates.length > 0
  );

  const showMonitoringStrip = activeTab === 'run' && !isDateServerOpen;

  if (
    !sirenActive &&
    capturedSlotProfiles.length === 0 &&
    !isDateServerOpen &&
    !showMonitoringStrip
  ) {
    return null;
  }

  return (
    <div className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#08101C]/95 backdrop-blur-xs">
      <div className="mx-auto max-w-7xl px-4 md:px-6 py-2.5 space-y-2">
        {/* Standalone Stop Siren strip if siren was triggered via Test Siren without a captured slot */}
        <AnimatePresence>
          {sirenActive && capturedSlotProfiles.length === 0 && (
            <motion.div
              key="top-standalone-siren-alert"
              initial={{opacity: 0, y: -6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -6}}
              transition={{duration: 0.2}}
              role="alert"
              aria-live="assertive"
              className="slot-siren-banner-glow relative overflow-hidden rounded-xl border-2 border-rose-500 bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 px-3.5 py-2 text-white flex flex-wrap items-center justify-between gap-2.5"
            >
              <span className="slot-glow-sweep" aria-hidden="true" />
              <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-extrabold">
                <Siren className="h-4 w-4 animate-bounce shrink-0" />
                <span>
                  {lang === 'en'
                    ? 'EMERGENCY PAYMENT SIREN ACTIVE!'
                    : 'পেমেন্ট ইমারজেন্সি সাইরেন বাজছে!'}
                </span>
                <SlotAudioVisualizer
                  lang={lang}
                  variant="white"
                  audioEnabled={audioEnabled}
                  audioVolume={audioVolume}
                  sirenActive
                />
              </div>
              {onStopSiren && (
                <button
                  type="button"
                  onClick={onStopSiren}
                  className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-rose-50 px-3.5 py-1 text-xs font-extrabold text-rose-700 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Stop Siren' : 'সাইরেন বন্ধ করুন'}</span>
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Priority 1: Captured / Found Slot Ready for Payment Notification (with Emergency Siren Alert) */}
        <AnimatePresence>
          {capturedSlotProfiles.length > 0 && (
            <motion.div
              key="top-captured-slot-alert"
              initial={{opacity: 0, y: -6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -6}}
              transition={{duration: 0.22}}
              role="alert"
              aria-live="assertive"
              className={`relative overflow-hidden rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
                sirenActive
                  ? 'slot-siren-banner-glow border-2 border-rose-500 dark:border-rose-400 bg-gradient-to-r from-rose-50 via-amber-50 to-rose-50 dark:from-rose-950/75 dark:via-amber-950/55 dark:to-rose-950/65'
                  : 'slot-captured-banner-glow border border-amber-500/65 dark:border-amber-400/60 bg-gradient-to-r from-amber-50 via-yellow-50/85 to-emerald-50/75 dark:from-amber-950/60 dark:via-amber-950/40 dark:to-emerald-950/40'
              }`}
            >
              <span className="slot-glow-sweep" aria-hidden="true" />
              <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 relative ${
                    sirenActive
                      ? 'bg-rose-500/20 border-rose-500/60'
                      : 'bg-amber-500/20 border-amber-500/40'
                  }`}
                >
                  {sirenActive ? (
                    <Siren className="h-4 w-4 text-rose-600 dark:text-rose-300 animate-bounce" />
                  ) : (
                    <CreditCard className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                  )}
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5" aria-hidden="true">
                    <span
                      className={`stage-dot-ping absolute inline-flex h-full w-full rounded-full ${
                        sirenActive ? 'bg-rose-500' : 'bg-amber-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                        sirenActive ? 'bg-rose-600' : 'bg-amber-500'
                      }`}
                    />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs sm:text-sm font-extrabold ${
                        sirenActive
                          ? 'text-rose-900 dark:text-rose-200'
                          : 'text-amber-950 dark:text-amber-200'
                      }`}
                    >
                      {sirenActive
                        ? lang === 'en'
                          ? 'EMERGENCY SIREN · SLOT CAPTURED! Pay Immediately'
                          : 'ইমারজেন্সি সাইরেন · স্লট পাওয়া গেছে! এখনই পেমেন্ট করুন'
                        : lang === 'en'
                        ? 'SLOT OPEN & CAPTURED! Ready for Payment'
                        : 'স্লট ওপেন ও পাওয়া গেছে! এখনই পেমেন্ট করুন'}
                    </span>
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-950 whitespace-nowrap">
                      {capturedSlotProfiles.length}{' '}
                      {lang === 'en' ? 'READY' : 'টি প্রস্তুত'}
                    </span>
                    <SlotAudioVisualizer
                      lang={lang}
                      variant={sirenActive ? 'rose' : 'amber'}
                      audioEnabled={audioEnabled}
                      audioVolume={audioVolume}
                      sirenActive={sirenActive}
                    />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-900 dark:text-amber-200/90">
                    {capturedSlotProfiles.slice(0, 3).map((p) => {
                      const st = profileStates[p.id];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onOpenSlotProfile(p.id)}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-white/85 dark:bg-[#0D1624] px-2 py-0.5 text-[10.5px] font-bold hover:border-amber-500 cursor-pointer"
                        >
                          <span>{p.label}</span>
                          <span>· {st?.foundDate}</span>
                          {st?.foundTimeSlot && <span>({st.foundTimeSlot})</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
                {sirenActive && onStopSiren && (
                  <button
                    type="button"
                    onClick={onStopSiren}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-500 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm shadow-rose-600/30 animate-pulse cursor-pointer whitespace-nowrap"
                  >
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Stop Siren' : 'সাইরেন বন্ধ করুন'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenSlotProfile(capturedSlotProfiles[0].id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Go to Payment' : 'পেমেন্টে যান'}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Priority 2: Real Live IVAC Date Server Open Notification / Top Live Monitoring Bar */}
        <AnimatePresence mode="wait">
          {isDateServerOpen ? (
            <motion.div
              key="top-server-open-signal"
              initial={{opacity: 0, y: -6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -4}}
              transition={{duration: 0.25}}
              role="status"
              aria-live="polite"
              className="slot-open-banner-glow relative overflow-hidden rounded-xl border border-emerald-500/65 dark:border-emerald-400/60 bg-gradient-to-r from-emerald-50 via-teal-50/85 to-emerald-50/75 dark:from-emerald-950/65 dark:via-teal-950/45 dark:to-[#0C1E28] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="slot-open-pulse-aura" aria-hidden="true" />
              <span className="slot-glow-sweep" aria-hidden="true" />
              <div className="relative z-10 flex items-start gap-2.5 min-w-0 flex-1">
                <div className="mt-0.5 flex items-center justify-center h-8 w-8 rounded-lg bg-emerald-500/18 dark:bg-emerald-400/18 border border-emerald-500/45 shrink-0 relative slot-success-ring-green">
                  <span className="slot-radar-ring" aria-hidden="true" />
                  <span className="slot-radar-ring slot-radar-ring-delayed" aria-hidden="true" />
                  <Radio className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                  <span className="absolute -top-1 -right-1 flex h-3 w-3" aria-hidden="true">
                    <span className="stage-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500 status-led-glow-green ring-2 ring-white dark:ring-[#0D1624]" />
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                      {lang === 'en'
                        ? 'SLOT OPEN! Live IVAC Date Server Released Dates'
                        : 'স্লট ওপেন হয়েছে! লাইভ ডেট সার্ভারে ডেট পাওয়া গেছে'}
                    </span>
                    <span className="slot-alert-badge-pulse inline-flex items-center gap-1 rounded-full border border-emerald-500/55 bg-emerald-600 dark:bg-emerald-500 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-white dark:text-slate-950 whitespace-nowrap">
                      <BellRing className="h-2.5 w-2.5 shrink-0 motion-safe:animate-pulse" />
                      <span>
                        {lang === 'en'
                          ? `LIVE · ${serverSync.availableDates.length} DATES${
                              serverSync.openSlotCount && serverSync.openSlotCount > 0
                                ? ` · ${serverSync.openSlotCount} SLOTS`
                                : ''
                            }`
                          : `লাইভ · ${serverSync.availableDates.length}টি তারিখ${
                              serverSync.openSlotCount && serverSync.openSlotCount > 0
                                ? ` · ${serverSync.openSlotCount}টি স্লট`
                                : ''
                            }`}
                      </span>
                    </span>
                    <SlotAudioVisualizer
                      lang={lang}
                      variant="emerald"
                      audioEnabled={audioEnabled}
                      audioVolume={audioVolume}
                      sirenActive={sirenActive}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-emerald-800/90 dark:text-emerald-200/85">
                    {(showAllOpenDates
                      ? serverSync.availableDates
                      : serverSync.availableDates.slice(0, 6)
                    ).map((d) => {
                      const count = serverSync.dateSlotCounts?.[d];
                      return (
                        <span
                          key={d}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-white/90 dark:bg-[#0B1726]/90 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 tabular-nums"
                        >
                          <span>{d}</span>
                          {typeof count === 'number' && count > 0 && (
                            <span className="rounded bg-emerald-600 dark:bg-emerald-500 px-1 py-0 text-[9px] font-bold text-white dark:text-slate-950">
                              {lang === 'en' ? `${count}` : `${count}টি`}
                            </span>
                          )}
                        </span>
                      );
                    })}
                    {serverSync.availableDates.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllOpenDates((prev) => !prev)}
                        className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                      >
                        {showAllOpenDates
                          ? lang === 'en'
                            ? 'Show less'
                            : 'কম দেখুন'
                          : `+${serverSync.availableDates.length - 6} ${
                              lang === 'en' ? 'more' : 'আরও'
                            }`}
                      </button>
                    )}
                    {Array.isArray(serverSync.availableSlots) &&
                      serverSync.availableSlots.slice(0, 4).map((slot) => (
                        <span
                          key={slot}
                          className="rounded border border-teal-500/35 bg-teal-50/90 dark:bg-teal-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-200 tabular-nums"
                        >
                          {slot}
                        </span>
                      ))}
                    <span className="text-[10px] text-slate-600 dark:text-slate-400">
                      · {serverSync.missionLabel ? `${serverSync.missionLabel} · ` : ''}
                      {serverSync.source === 'live_ivac_tab' ? 'Live IVAC Tab' : serverSync.endpointRevision}
                      {serverSync.latencyMs ? ` · ${serverSync.latencyMs}ms` : ''}
                      {serverSync.lastCheckedAt ? ` · ${serverSync.lastCheckedAt}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onCheckLiveDateServer}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-white/90 dark:bg-[#0C1826] hover:bg-emerald-50 dark:hover:bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{lang === 'en' ? 'Re-check' : 'রি-চেক'}</span>
                </button>
                {runningCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/45 bg-white/90 dark:bg-[#0C1826] px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 slot-dot-breathe" />
                    <span>
                      {lang === 'en'
                        ? `Hitting (${runningCount})`
                        : `হিট চলছে (${runningCount})`}
                    </span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onStartSelected}
                    disabled={selectedProfileIds.length === 0}
                    className="ctrl-btn-spin ctrl-btn-start inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 px-3.5 py-1.5 text-xs font-bold text-white dark:text-slate-950 shadow-sm shadow-emerald-600/25 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {lang === 'en'
                        ? `Start Now (${selectedProfileIds.length})`
                        : `এখনই স্টার্ট করুন (${selectedProfileIds.length})`}
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          ) : showMonitoringStrip ? (
            <motion.div
              key="top-server-monitoring-signal"
              initial={{opacity: 0, y: -4}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0}}
              transition={{duration: 0.2}}
              className="rounded-xl border border-amber-400/45 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                    <span className="stage-dot-ping absolute inline-flex h-full w-full rounded-full bg-amber-400" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
                  </span>
                  <span className="font-bold text-amber-950 dark:text-amber-200 truncate">
                    {serverSync.liveStatus === 'waiting_login'
                      ? lang === 'en'
                        ? 'Slot Monitor · Live IVAC Sign-In Connected — Waiting for Date Page'
                        : 'স্লট মনিটর · লাইভ IVAC সাইন-ইন যুক্ত আছে — সাইন-ইন করে ডেট পেজে যান'
                      : serverSync.liveStatus === 'no_slots_yet'
                      ? lang === 'en'
                        ? 'Slot Monitor · Real Live IVAC Checked — No Dates Released Yet'
                        : 'স্লট মনিটর · রিয়াল লাইভ IVAC চেক হয়েছে — এখনো ডেট ছাড়েনি'
                      : serverSync.liveStatus === 'cloudflare_or_busy'
                      ? lang === 'en'
                        ? 'Slot Monitor · Live IVAC Server Protected / Busy (Cloudflare)'
                        : 'স্লট মনিটর · লাইভ IVAC সার্ভার ব্যস্ত / Cloudflare সুরক্ষা সক্রিয়'
                      : serverSync.liveStatus === 'offline'
                      ? lang === 'en'
                        ? 'Slot Monitor · Live IVAC Server Unreachable — Retrying'
                        : 'স্লট মনিটর · লাইভ IVAC সার্ভারে সংযোগ পাওয়া যাচ্ছে না — আবার চেষ্টা চলছে'
                      : lang === 'en'
                      ? 'Slot Monitor · Watching Real IVAC Server for Date Open Signal'
                      : 'স্লট মনিটর · রিয়াল IVAC সার্ভার মনিটরিং চলছে — স্লট ওপেন হলেই উপরে সিগনাল আসবে'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-white/80 dark:bg-[#0D1624] px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                    <Globe className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      {serverSync.httpStatus ? `HTTP ${serverSync.httpStatus}` : 'LIVE'}
                      {serverSync.latencyMs ? ` · ${serverSync.latencyMs}ms` : ''}
                      {serverSync.lastCheckedAt ? ` · ${serverSync.lastCheckedAt}` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onCheckLiveDateServer}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-bold text-amber-950 dark:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{lang === 'en' ? 'Check Live' : 'রিয়াল চেক'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
