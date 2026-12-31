import {useEffect, useRef, useState} from 'react';
import {
  BellRing,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Send,
  Square,
  X,
} from 'lucide-react';
import type {
  DateServerSyncStatus,
  Language,
  LiveOtpTimerState,
  LiveTabStageInfo,
  ProfileSettings,
  RoundRobinState,
} from '../types';
import {isChromeExtension} from '../utils/extRuntime';
import {IvacStepDebuggerBar} from './IvacStepDebuggerBar';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';

interface MiniHudPanelProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  boundTabs: Record<string, {tabId: number; url: string; active: boolean}>;
  serverSync: DateServerSyncStatus;
  liveTabStages: LiveTabStageInfo[];
  liveOtpTimer: LiveOtpTimerState | null;
  otpTimerNow: number;
  onExitMiniHud: () => void;
  onSelectProfile: (id: string) => void;
  onLaunchProfileTab: (profile: ProfileSettings) => void;
  onHitProfileSignIn: (profileId: string) => void;
  onUpdateProfileCredentials: (
    profileId: string,
    patch: {phone?: string; portalPassword?: string; autoFillOtp?: boolean}
  ) => void;
  onUpdateProfileOtp: (profileId: string, otpCode: string, pushToLive?: boolean) => void;
  onResendProfileOtp: (profileId: string) => void;
  onStartProfile: (profileId: string) => void;
  onPauseResumeProfile: (profileId: string) => void;
  onStopProfile: (profileId: string) => void;
  onStartSelected: () => void;
  onCheckLiveDateServer: () => void;
  onLog: (level: 'info' | 'success' | 'warn' | 'error', en: string, bn: string) => void;
}

export function MiniHudPanel({
  lang,
  profiles,
  activeProfile,
  profileStates,
  selectedProfileIds,
  boundTabs,
  serverSync,
  liveTabStages,
  liveOtpTimer,
  otpTimerNow,
  onExitMiniHud,
  onSelectProfile,
  onLaunchProfileTab,
  onHitProfileSignIn,
  onUpdateProfileCredentials,
  onUpdateProfileOtp,
  onResendProfileOtp,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onStartSelected,
  onCheckLiveDateServer,
  onLog,
}: MiniHudPanelProps) {
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [dismissedOpenSig, setDismissedOpenSig] = useState<string>('');
  const prevServerOpenRef = useRef<boolean>(false);
  const inExt = isChromeExtension();

  const availableDates = Array.isArray(serverSync.availableDates)
    ? serverSync.availableDates
    : [];
  const isServerOpen = Boolean(serverSync.serverOpen && availableDates.length > 0);
  const openSlotCount =
    typeof serverSync.openSlotCount === 'number' && serverSync.openSlotCount > 0
      ? serverSync.openSlotCount
      : serverSync.dateSlotCounts
      ? Object.values(serverSync.dateSlotCounts).reduce(
          (sum, n) => sum + (typeof n === 'number' && n > 0 ? n : 0),
          0
        )
      : (serverSync.availableSlots || []).length;
  const openSig = isServerOpen
    ? `${availableDates.slice(0, 4).join(',')}|${openSlotCount}`
    : '';

  // Trigger a live HUD notification when the IVAC date server transitions from closed -> open
  useEffect(() => {
    const wasOpen = prevServerOpenRef.current;
    prevServerOpenRef.current = isServerOpen;
    if (!wasOpen && isServerOpen) {
      setDismissedOpenSig('');
      onLog(
        'success',
        `HUD Alert: IVAC Server OPEN! ${availableDates.length} date(s), ${openSlotCount} slot(s) available.`,
        `HUD নোটিফিকেশন: IVAC সার্ভার ওপেন হয়েছে! ${availableDates.length}টি ডেট ও ${openSlotCount}টি স্লট পাওয়া গেছে।`
      );
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(
            lang === 'en' ? 'IVAC Server OPEN!' : 'IVAC সার্ভার ওপেন হয়েছে!',
            {
              body:
                lang === 'en'
                  ? `${availableDates.length} date(s) & ${openSlotCount} slot(s) available: ${availableDates.slice(0, 3).join(', ')}`
                  : `${availableDates.length}টি ডেট ও ${openSlotCount}টি স্লট পাওয়া গেছে: ${availableDates.slice(0, 3).join(', ')}`,
            }
          );
        }
      } catch {
        // Ignore browser notification restrictions
      }
    }
  }, [isServerOpen, availableDates, openSlotCount, lang, onLog]);

  return (
    <div className="rounded-xl border border-cyan-500/45 bg-slate-50/90 dark:bg-[#08121E] p-3.5 space-y-3">
      {/* HUD Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <KeyRound className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {lang === 'en'
              ? 'HUD Cockpit · Per-Profile Login, OTP & Live Debugger'
              : 'HUD প্যানেল · প্রতিটি প্রোফাইলের লগইন, OTP ও লাইভ ডিবাগার'}
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            · {profiles.length} {lang === 'en' ? 'profiles' : 'প্রোফাইল'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCheckLiveDateServer}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/22 px-2.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Check Server' : 'সার্ভার চেক'}</span>
          </button>
          <button
            type="button"
            onClick={onExitMiniHud}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:border-cyan-500/60 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="h-3 w-3 shrink-0" />
            <span>{lang === 'en' ? 'Full Console' : 'ফুল কনসোল'}</span>
          </button>
        </div>
      </div>

      {/* HUD Server Open Live Notification Banner */}
      {isServerOpen && dismissedOpenSig !== openSig && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/55 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="slot-alert-badge-pulse inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
              <BellRing className="h-4 w-4 motion-safe:animate-pulse" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                {lang === 'en'
                  ? `SERVER OPEN NOTIFICATION! ${availableDates.length} Dates · ${openSlotCount} Slots`
                  : `সার্ভার ওপেন নোটিফিকেশন! ${availableDates.length}টি ডেট · ${openSlotCount}টি স্লট পাওয়া গেছে`}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                {availableDates.slice(0, 6).map((d) => {
                  const cnt = serverSync.dateSlotCounts?.[d];
                  return (
                    <span
                      key={d}
                      className="rounded border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] px-1.5 py-0.5 font-bold"
                    >
                      {d}
                      {typeof cnt === 'number' && cnt > 0 ? ` (${cnt})` : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onStartSelected}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 text-xs font-extrabold text-white cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {lang === 'en'
                  ? `Start (${selectedProfileIds.length || 1})`
                  : `এখনই স্টার্ট (${selectedProfileIds.length || 1})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedOpenSig(openSig)}
              aria-label={lang === 'en' ? 'Dismiss notification' : 'নোটিফিকেশন বন্ধ করুন'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Live Step Debugger Card inside HUD Panel */}
      <IvacStepDebuggerBar
        lang={lang}
        liveTabStages={liveTabStages}
        miniHudMode
        onToggleMiniHudMode={onExitMiniHud}
        onLog={onLog}
      />

      {/* Every Profile Card with Login Fields (Mobile + Password + Sign-In) & OTP Field */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {profiles.map((p) => {
          const st = profileStates[p.id];
          const pStatus = st?.status || 'idle';
          const isActive = p.id === activeProfile.id;
          const boundTab = boundTabs[p.id];
          const isTimerTarget =
            Boolean(liveOtpTimer?.active) &&
            (liveOtpTimer?.profileId
              ? liveOtpTimer.profileId === p.id
              : p.id === activeProfile.id);

          return (
            <div
              key={p.id}
              onClick={() => onSelectProfile(p.id)}
              className={`rounded-xl border p-3 space-y-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-emerald-500/65 bg-white dark:bg-[#0D1827]'
                  : 'border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1523] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Profile Header + Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {p.label}
                    </span>
                    {boundTab && (
                      <span className="font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                        · Tab #{boundTab.tabId}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {p.applicantName || p.extractedApplicant?.fullName || p.missionId}
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {inExt ? (
                    <button
                      type="button"
                      onClick={() => onLaunchProfileTab(p)}
                      title={lang === 'en' ? 'Open / Focus IVAC Tab' : 'IVAC ট্যাব খুলুন'}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                    </button>
                  ) : (
                    <a
                      href="https://appointment.ivacbd.com/signin"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onLaunchProfileTab(p)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                    </a>
                  )}

                  {pStatus !== 'running' ? (
                    <button
                      type="button"
                      onClick={() => onStartProfile(p.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 text-[10.5px] font-bold text-white cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>{lang === 'en' ? 'Start' : 'স্টার্ট'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onPauseResumeProfile(p.id)}
                        title={lang === 'en' ? 'Pause' : 'পজ'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                      >
                        <Pause className="h-3 w-3 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStopProfile(p.id)}
                        title={lang === 'en' ? 'Stop' : 'স্টপ'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Per-Profile OTP Mode & Countdown Bar */}
              <div onClick={(e) => e.stopPropagation()}>
                <ProfileOtpTimerBar
                  lang={lang}
                  profileLabel={p.label}
                  autoFillOtp={p.autoFillOtp !== false}
                  isTimerTarget={isTimerTarget}
                  liveOtpTimer={liveOtpTimer}
                  otpTimerNow={otpTimerNow}
                  onToggleOtpMode={(nextAuto) =>
                    onUpdateProfileCredentials(p.id, {autoFillOtp: nextAuto})
                  }
                  onResendOtp={() => onResendProfileOtp(p.id)}
                  compact
                />
              </div>

              {/* Login Fields: Mobile + Password */}
              <div
                className="grid grid-cols-2 gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="tel"
                  value={p.phone || ''}
                  onChange={(e) =>
                    onUpdateProfileCredentials(p.id, {phone: e.target.value})
                  }
                  placeholder={lang === 'en' ? 'Login Mobile' : 'লগইন মোবাইল'}
                  aria-label={`HUD Login Mobile for ${p.label}`}
                  className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070F1A] px-2 py-1.5 text-[11px] font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />
                <div className="relative flex items-center">
                  <input
                    type={visiblePasswords[p.id] ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={p.portalPassword || ''}
                    onChange={(e) =>
                      onUpdateProfileCredentials(p.id, {
                        portalPassword: e.target.value,
                      })
                    }
                    placeholder={lang === 'en' ? 'Password' : 'পাসওয়ার্ড'}
                    aria-label={`HUD Password for ${p.label}`}
                    className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070F1A] pl-2 pr-6 py-1.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setVisiblePasswords((prev) => ({
                        ...prev,
                        [p.id]: !prev[p.id],
                      }))
                    }
                    aria-label="Toggle password visibility"
                    className="absolute right-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {visiblePasswords[p.id] ? (
                      <EyeOff className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>

              {/* OTP Input + Fill + Hit Sign-In */}
              <div
                className="flex items-center gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={st?.loginOtp || ''}
                    onChange={(e) => onUpdateProfileOtp(p.id, e.target.value, false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (st?.loginOtp || '').length >= 4) {
                        e.preventDefault();
                        onUpdateProfileOtp(p.id, st?.loginOtp || '', true);
                      }
                    }}
                    placeholder={
                      lang === 'en'
                        ? 'OTP (Auto / Manual)'
                        : 'OTP (অটো / ম্যানুয়াল)'
                    }
                    aria-label={`HUD OTP for ${p.label}`}
                    className={`w-full min-w-0 rounded-md border px-2 py-1.5 pr-7 text-[11px] font-mono font-bold tracking-widest tabular-nums focus:outline-none ${
                      st?.loginOtp
                        ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070F1A] text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500'
                    }`}
                  />
                  {(st?.loginOtp || '').length >= 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProfileOtp(p.id, st?.loginOtp || '', true)
                      }
                      title={lang === 'en' ? 'Fill OTP now' : 'এখনই OTP বসান'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onHitProfileSignIn(p.id)}
                  className="inline-flex h-[30px] items-center gap-1 rounded-md bg-sky-600 hover:bg-sky-500 px-2.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogIn className="h-3 w-3 shrink-0" />
                  <span>{lang === 'en' ? 'Sign-In' : 'সাইন-ইন'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
