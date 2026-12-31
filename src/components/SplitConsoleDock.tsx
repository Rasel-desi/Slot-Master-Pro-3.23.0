import {
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Pause,
  Play,
  Send,
  Siren,
  Square,
  Square as UncheckedSquare,
  User,
  VolumeX,
  Zap,
} from 'lucide-react';
import {useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import type {
  Language,
  LiveOtpTimerState,
  ProfileSettings,
  RoundRobinState,
  VaultCredential,
} from '../types';
import {isChromeExtension} from '../utils/extRuntime';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';

interface SplitConsoleDockProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  boundTabs: Record<string, {tabId: number; url: string; active: boolean}>;
  linkedCredential: VaultCredential | null;
  liveOtpTimer: LiveOtpTimerState | null;
  otpTimerNow: number;
  sirenActive: boolean;
  inCooldown: boolean;
  onSelectProfile: (id: string) => void;
  onToggleSelectProfile: (id: string) => void;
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
  onExpressAutoFillPayment: () => void;
  onConfirmPaymentForProfile: (profileId: string) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onStopSiren?: () => void;
}

export function SplitConsoleDock({
  lang,
  profiles,
  activeProfile,
  profileStates,
  selectedProfileIds,
  boundTabs,
  linkedCredential,
  liveOtpTimer,
  otpTimerNow,
  sirenActive,
  inCooldown,
  onSelectProfile,
  onToggleSelectProfile,
  onLaunchProfileTab,
  onHitProfileSignIn,
  onUpdateProfileCredentials,
  onUpdateProfileOtp,
  onResendProfileOtp,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onExpressAutoFillPayment,
  onConfirmPaymentForProfile,
  onDownloadSlip,
  onStopSiren,
}: SplitConsoleDockProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const inExt = isChromeExtension();

  const copyQuick = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  // Profiles that have a captured slot awaiting payment right now
  const urgentPaymentProfiles = profiles.filter((p) => {
    const st = profileStates[p.id];
    const isPaid = st?.status === 'completed' || st?.stage === 'confirmed';
    return !isPaid && (Boolean(st?.foundDate) || st?.stage === 'payment');
  });

  // Focus OTP list: selected or running profiles first (fallback to all real profiles)
  const otpFocusProfiles = profiles.filter(
    (p) =>
      selectedProfileIds.includes(p.id) ||
      profileStates[p.id]?.status === 'running' ||
      Boolean(profileStates[p.id]?.loginOtp) ||
      p.id === activeProfile.id
  );
  const otpList = otpFocusProfiles.length > 0 ? otpFocusProfiles : profiles.slice(0, 6);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left 7 cols: Compact Active Runners */}
      <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1422] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-[#08101C] text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>
            {lang === 'en'
              ? `Active Runners (${profiles.length})`
              : `সক্রিয় রানার (${profiles.length})`}
          </span>
          <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
            {lang === 'en' ? 'Click any row to inspect' : 'বিস্তারিত দেখতে রো ক্লিক করুন'}
          </span>
        </div>

        <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/80">
          <AnimatePresence initial={true}>
          {profiles.map((p, idx) => {
            const st = profileStates[p.id];
            const isSelected = selectedProfileIds.includes(p.id);
            const isActive = p.id === activeProfile.id;
            const pStatus = st?.status || 'idle';
            const pStage = st?.stage || 'idle';
            const isPaid =
              pStatus === 'completed' ||
              pStage === 'confirmed' ||
              (Boolean(p.lastConfirmed) && pStatus === 'idle' && pStage === 'idle');
            const isSlotReady = !isPaid && (Boolean(st?.foundDate) || pStage === 'payment');
            const boundTab = boundTabs[p.id];
            const applicantName =
              p.applicantName?.trim() || p.extractedApplicant?.fullName?.trim() || p.label;
            const photoUrl =
              p.extractedApplicant?.photoDataUrl ||
              p.webfiles?.[0]?.extractedApplicant?.photoDataUrl ||
              null;
            const isRunningRow = pStatus === 'running';
            const rowGlowClass = isPaid
              ? 'runner-pulse-confirmed'
              : isSlotReady
              ? 'runner-pulse-payment'
              : isRunningRow
              ? pStage === 'slot'
                ? 'runner-pulse-slot'
                : 'runner-pulse-login'
              : '';

            return (
              <motion.div
                key={p.id}
                layout
                initial={{opacity: 0, x: -10}}
                animate={{opacity: 1, x: 0}}
                exit={{opacity: 0, x: 10}}
                transition={{
                  opacity: {duration: 0.24, delay: Math.min(idx * 0.04, 0.24)},
                  x: {type: 'spring', stiffness: 380, damping: 30, delay: Math.min(idx * 0.04, 0.24)},
                  layout: {duration: 0.24},
                }}
                onClick={() => onSelectProfile(p.id)}
                className={`relative overflow-hidden flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 transition-colors cursor-pointer ${rowGlowClass} ${
                  isSlotReady
                    ? 'bg-amber-50/70 dark:bg-amber-950/25'
                    : isPaid
                    ? 'bg-emerald-50/55 dark:bg-emerald-950/20'
                    : isRunningRow
                    ? 'bg-sky-50/45 dark:bg-sky-950/20'
                    : isActive
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'hover:bg-slate-50 dark:hover:bg-[#0E1A2C]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelectProfile(p.id);
                    }}
                    className="text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
                    aria-label={`Select ${p.label}`}
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <UncheckedSquare className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                    )}
                  </button>

                  <div className="h-9 w-7 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={applicantName}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <User className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {applicantName}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                        {p.label}
                      </span>
                      {boundTab && (
                        <span className="font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          · Tab #{boundTab.tabId}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{p.phone || p.extractedApplicant?.mobileNo || '—'}</span>
                      <span>·</span>
                      <span
                        className={
                          isPaid
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : isSlotReady
                            ? 'text-amber-700 dark:text-amber-300 font-bold'
                            : pStatus === 'running'
                            ? inCooldown
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-cyan-600 dark:text-cyan-400 font-semibold'
                            : ''
                        }
                      >
                        {isPaid
                          ? lang === 'en'
                            ? 'PAID'
                            : 'কনফার্ম'
                          : isSlotReady
                          ? `${st?.foundDate} (${st?.foundTimeSlot || ''})`
                          : pStatus === 'running'
                          ? inCooldown
                            ? lang === 'en'
                              ? 'COOLDOWN'
                              : 'কুলডাউন'
                            : `${st?.attempts || 0} hits · ${p.retryIntervalSec}s`
                          : lang === 'en'
                          ? `Ready · ${p.retryIntervalSec}s`
                          : `প্রস্তুত · ${p.retryIntervalSec}সে.`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Controls */}
                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {inExt ? (
                    <button
                      type="button"
                      onClick={() => onLaunchProfileTab(p)}
                      title={lang === 'en' ? 'Open / Focus IVAC Tab' : 'IVAC ট্যাব খুলুন'}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onHitProfileSignIn(p.id)}
                    title={lang === 'en' ? 'Hit Sign-In' : 'সাইন-ইন হিট'}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-sky-600 hover:bg-sky-500 px-2 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <LogIn className="h-3 w-3" />
                  </button>

                  {pStatus !== 'running' ? (
                    <button
                      type="button"
                      onClick={() => onStartProfile(p.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>{lang === 'en' ? 'Start' : 'স্টার্ট'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onPauseResumeProfile(p.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                        title={lang === 'en' ? 'Pause' : 'পজ'}
                      >
                        <Pause className="h-3 w-3 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStopProfile(p.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                        title={lang === 'en' ? 'Stop' : 'স্টপ'}
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    </>
                  )}

                  {p.lastConfirmed && (
                    <button
                      type="button"
                      onClick={() => onDownloadSlip(p)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
          </AnimatePresence>
        </div>
      </div>

      {/* Right 5 cols: Sticky Live OTP Hub & Express Slot-to-Payment Dock */}
      <div className="lg:col-span-5 space-y-3">
        {/* Express Fast-Pay Card if ANY profile captured a slot */}
        {urgentPaymentProfiles.length > 0 && (
          <div className="rounded-lg border border-amber-500/60 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                {sirenActive ? (
                  <Siren className="h-4 w-4 text-rose-600 dark:text-rose-400 animate-bounce shrink-0" />
                ) : (
                  <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span>
                  {lang === 'en'
                    ? `Express Fast-Pay (${urgentPaymentProfiles.length} slot ready)`
                    : `দ্রুত পেমেন্ট ডক (${urgentPaymentProfiles.length}টি স্লট প্রস্তুত)`}
                </span>
              </div>
              {sirenActive && onStopSiren && (
                <button
                  type="button"
                  onClick={onStopSiren}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <VolumeX className="h-3 w-3" />
                  <span>{lang === 'en' ? 'Stop Siren' : 'সাইরেন বন্ধ'}</span>
                </button>
              )}
            </div>

            {urgentPaymentProfiles.map((up) => {
              const ust = profileStates[up.id];
              return (
                <div
                  key={up.id}
                  className="rounded-md border border-amber-500/35 bg-white dark:bg-[#0D1624] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {up.label} · {ust?.foundDate}
                    </span>
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 shrink-0">
                      {ust?.foundTimeSlot || '09:30 - 10:30'}
                    </span>
                  </div>

                  {/* 1-Click Quick-Copy Vault Credentials */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {linkedCredential && (
                      <>
                        <button
                          type="button"
                          onClick={() => void copyQuick(`acc-${up.id}`, linkedCredential.accountNumber)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedKey === `acc-${up.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{lang === 'en' ? 'Account' : 'একাউন্ট'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyQuick(`pin-${up.id}`, linkedCredential.secretPin)}
                          className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-mono text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                        >
                          {copiedKey === `pin-${up.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{lang === 'en' ? 'Copy PIN' : 'পিন কপি'}</span>
                        </button>
                      </>
                    )}
                    {ust?.paymentOtp && (
                      <button
                        type="button"
                        onClick={() => void copyQuick(`potp-${up.id}`, ust.paymentOtp)}
                        className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                      >
                        {copiedKey === `potp-${up.id}` ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>OTP: {ust.paymentOtp}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProfile(up.id);
                        onExpressAutoFillPayment();
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-md bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Zap className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Auto-Fill All' : 'অটো-ফিলাপ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmPaymentForProfile(up.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Confirm Paid' : 'পেমেন্ট কনফার্ম'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Live OTP Command Hub */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1422] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-[#08101C] border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-sky-500" />
              <span>
                {lang === 'en'
                  ? 'Live OTP Command Hub'
                  : 'লাইভ OTP কমান্ড হাব'}
              </span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {otpList.length} {lang === 'en' ? 'profiles' : 'প্রোফাইল'}
            </span>
          </div>

          <div className="p-2.5 space-y-2.5 max-h-[430px] overflow-y-auto">
            {otpList.map((p) => {
              const st = profileStates[p.id];
              const isTimerTarget =
                Boolean(liveOtpTimer?.active) &&
                (liveOtpTimer?.profileId
                  ? liveOtpTimer.profileId === p.id
                  : p.id === activeProfile.id);

              return (
                <div
                  key={p.id}
                  className="rounded-md border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-[#08101C] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {p.label}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {p.phone || '—'}
                    </span>
                  </div>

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

                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="tel"
                      value={p.phone || ''}
                      onChange={(e) =>
                        onUpdateProfileCredentials(p.id, {phone: e.target.value})
                      }
                      placeholder={lang === 'en' ? 'Login Mobile' : 'লগইন মোবাইল'}
                      className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-[11px] font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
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
                        className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] pl-2 pr-6 py-1 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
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

                  <div className="flex items-center gap-1.5">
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
                      placeholder={lang === 'en' ? 'Type or auto-receive OTP' : 'OTP লিখুন বা অটো আসবে'}
                      className="flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono font-bold tracking-widest tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={(st?.loginOtp || '').length < 4}
                      onClick={() => onUpdateProfileOtp(p.id, st?.loginOtp || '', true)}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 text-xs font-bold text-white disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Send className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Fill' : 'বসান'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onHitProfileSignIn(p.id)}
                      title={lang === 'en' ? 'Hit Sign-In' : 'সাইন-ইন হিট'}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-sky-600 hover:bg-sky-500 px-2 text-xs font-bold text-white cursor-pointer shrink-0"
                    >
                      <LogIn className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
