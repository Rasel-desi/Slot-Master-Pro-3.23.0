import {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LogIn,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Printer,
  Search,
  Send,
  Share2,
  Smartphone,
  Square,
  Square as UncheckedSquare,
  User,
  X,
} from 'lucide-react';
import type {
  AutomationStage,
  DateServerSyncStatus,
  Language,
  LiveOtpTimerState,
  ProfileSettings,
  RoundRobinState,
  VaultCredential,
} from '../types';
import {COPY} from '../data/i18n';
import {isChromeExtension} from '../utils/extRuntime';
import {matchProfileFieldsFromApplicant} from '../utils/pdfExtractor';
import {
  loadPinnedProfileIds,
  subscribePinnedProfiles,
  togglePinnedProfileId,
} from '../utils/pinnedProfiles';
import {evaluateStrictPreUploadIdentity} from '../utils/runnerSafeguards';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';

const STAGE_ORDER: AutomationStage[] = [
  'login',
  'mission',
  'upload',
  'otp',
  'slot',
  'payment',
  'confirmed',
];

function getStageVisuals(
  stage: AutomationStage,
  status: RoundRobinState['status'],
  hasPersistedConfirmed = false
) {
  const isLoginGroup =
    stage === 'login' || stage === 'mission' || stage === 'upload' || stage === 'otp';
  const isSlot = stage === 'slot';
  const isPayment = stage === 'payment';
  const isLiveConfirmed = stage === 'confirmed' || status === 'completed';
  const isPersistedConfirmed = hasPersistedConfirmed && status === 'idle' && stage === 'idle';

  if (isLiveConfirmed || isPersistedConfirmed) {
    return {
      group: 'confirmed' as const,
      pulseClass: isLiveConfirmed ? 'runner-pulse-confirmed' : '',
      cardBorder:
        'border-emerald-500/65 dark:border-emerald-400/55 bg-gradient-to-b from-emerald-50/70 via-white to-white dark:from-emerald-950/30 dark:via-[#0C1826] dark:to-[#0B1422] shadow-sm shadow-emerald-900/5 dark:shadow-black/30',
      dotColor: 'bg-emerald-500 dark:bg-emerald-400',
      dotGlowClass: 'status-led-glow-green',
      pingColor: 'bg-emerald-400',
      badgeText: 'text-emerald-700 dark:text-emerald-300',
      barColor: 'from-emerald-500 to-green-400',
      flashColor: 'rgba(16, 185, 129, 0.22)',
      glowColor: 'rgba(16, 185, 129, 0.55)',
      shouldPulse: isLiveConfirmed,
    };
  }
  if (isPayment) {
    return {
      group: 'payment' as const,
      pulseClass: 'runner-pulse-payment',
      cardBorder:
        'border-amber-400/70 dark:border-amber-500/50 bg-gradient-to-b from-amber-50/65 via-white to-white dark:from-amber-950/25 dark:via-[#0D1726] dark:to-[#0B1422]',
      dotColor: 'bg-amber-500 dark:bg-amber-400',
      dotGlowClass: 'status-led-glow-amber',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-orange-400',
      flashColor: 'rgba(245, 158, 11, 0.24)',
      glowColor: 'rgba(245, 158, 11, 0.6)',
      shouldPulse: status !== 'stopped',
    };
  }
  if (status === 'paused') {
    return {
      group: 'paused' as const,
      pulseClass: 'runner-pulse-paused',
      cardBorder:
        'border-amber-400/55 dark:border-amber-500/40 bg-gradient-to-b from-amber-50/45 via-white to-white dark:from-amber-950/20 dark:via-[#0D1726] dark:to-[#0B1422]',
      dotColor: 'bg-amber-400 dark:bg-amber-400',
      dotGlowClass: 'status-led-glow-amber',
      pingColor: 'bg-amber-400',
      badgeText: 'text-amber-700 dark:text-amber-300',
      barColor: 'from-amber-400 to-amber-300',
      flashColor: 'rgba(245, 158, 11, 0.18)',
      glowColor: 'rgba(245, 158, 11, 0.45)',
      shouldPulse: true,
    };
  }
  if (status === 'stopped') {
    return {
      group: 'stopped' as const,
      pulseClass: '',
      cardBorder:
        'border-rose-400/45 dark:border-rose-500/35 bg-gradient-to-b from-rose-50/40 via-white to-white dark:from-rose-950/18 dark:via-[#0C1524] dark:to-[#0B1422]',
      dotColor: 'bg-rose-500 dark:bg-rose-400',
      dotGlowClass: 'status-led-glow-rose',
      pingColor: 'bg-rose-400',
      badgeText: 'text-rose-700 dark:text-rose-300',
      barColor: 'from-rose-500 to-rose-400',
      flashColor: 'rgba(244, 63, 94, 0.18)',
      glowColor: 'rgba(244, 63, 94, 0.45)',
      shouldPulse: false,
    };
  }
  if (isSlot) {
    return {
      group: 'slot' as const,
      pulseClass: 'runner-pulse-slot',
      cardBorder:
        'border-teal-400/70 dark:border-teal-500/50 bg-gradient-to-b from-teal-50/60 via-white to-white dark:from-teal-950/25 dark:via-[#0C1826] dark:to-[#0B1422]',
      dotColor: 'bg-teal-500 dark:bg-teal-400',
      dotGlowClass: 'status-led-glow-teal',
      pingColor: 'bg-teal-400',
      badgeText: 'text-teal-700 dark:text-teal-300',
      barColor: 'from-teal-500 to-cyan-400',
      flashColor: 'rgba(20, 184, 166, 0.22)',
      glowColor: 'rgba(20, 184, 166, 0.58)',
      shouldPulse: status === 'running',
    };
  }
  if (isLoginGroup) {
    return {
      group: 'login' as const,
      pulseClass: 'runner-pulse-login',
      cardBorder:
        'border-sky-400/65 dark:border-sky-500/45 bg-gradient-to-b from-sky-50/60 via-white to-white dark:from-sky-950/25 dark:via-[#0C1726] dark:to-[#0B1422]',
      dotColor: 'bg-sky-500 dark:bg-sky-400',
      dotGlowClass: 'status-led-glow-sky',
      pingColor: 'bg-sky-400',
      badgeText: 'text-sky-700 dark:text-sky-300',
      barColor: 'from-sky-500 to-blue-400',
      flashColor: 'rgba(56, 189, 248, 0.22)',
      glowColor: 'rgba(56, 189, 248, 0.55)',
      shouldPulse: status === 'running',
    };
  }
  return {
    group: 'idle' as const,
    pulseClass: '',
    cardBorder: 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624]',
    dotColor: 'bg-slate-400 dark:bg-slate-500',
    dotGlowClass: '',
    pingColor: 'bg-slate-400',
    badgeText: 'text-slate-600 dark:text-slate-400',
    barColor: 'from-slate-400 to-slate-500',
    flashColor: 'rgba(148, 163, 184, 0.14)',
    glowColor: 'rgba(148, 163, 184, 0.2)',
    shouldPulse: false,
  };
}

interface QuickSignInOtpCardProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  boundTabs: Record<string, {tabId: number; url: string; active: boolean}>;
  serverSync: DateServerSyncStatus;
  vaultCredentials: VaultCredential[];
  liveOtpTimer: LiveOtpTimerState | null;
  otpTimerNow: number;
  onSelectProfile: (id: string) => void;
  onToggleSelectProfile: (id: string) => void;
  onLaunchProfileTab: (profile: ProfileSettings) => void;
  onEditProfile: (profileId: string) => void;
  onOpenCookiesSettings: (profileId: string) => void;
  onOpenVault: () => void;
  onAddProfile: () => void;
  onUpdateProfileCredentials: (
    profileId: string,
    patch: {
      phone?: string;
      portalPassword?: string;
      autoFillOtp?: boolean;
      retryIntervalSec?: number;
      smartDateRotation?: boolean;
      autoFailoverOnBlock?: boolean;
    }
  ) => void;
  onUpdateProfileOtp: (profileId: string, otpCode: string, pushToLive?: boolean) => void;
  onResendProfileOtp: (profileId: string) => void;
  onHitProfileSignIn: (profileId: string) => void;
  onStartProfile: (profileId: string) => void;
  onPauseResumeProfile: (profileId: string) => void;
  onStopProfile: (profileId: string) => void;
  onConfirmPaymentForProfile: (profileId: string) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onPrintSlip?: (profile: ProfileSettings) => void;
  onShareSlip: (profile: ProfileSettings) => void;
}

export function QuickSignInOtpCard({
  lang,
  profiles,
  activeProfile,
  profileStates,
  selectedProfileIds,
  boundTabs,
  serverSync,
  vaultCredentials,
  liveOtpTimer,
  otpTimerNow,
  onSelectProfile,
  onToggleSelectProfile,
  onLaunchProfileTab,
  onEditProfile,
  onOpenCookiesSettings,
  onOpenVault,
  onAddProfile,
  onUpdateProfileCredentials,
  onUpdateProfileOtp,
  onResendProfileOtp,
  onHitProfileSignIn,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onConfirmPaymentForProfile,
  onDownloadSlip,
  onPrintSlip,
  onShareSlip,
}: QuickSignInOtpCardProps) {
  const t = COPY[lang];
  const inExt = isChromeExtension();
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [profileSearch, setProfileSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedProfileIds());
  useEffect(() => subscribePinnedProfiles(setPinnedIds), []);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const realProfiles = useMemo(() => profiles.filter((p) => !p.isDemo), [profiles]);
  const visibleRealProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    const filtered = !q
      ? realProfiles
      : realProfiles.filter((p) => {
          const hay = [
            p.label,
            p.applicantName,
            p.phone,
            p.email,
            p.extractedApplicant?.fullName || '',
            p.extractedApplicant?.passportNo || '',
            p.extractedApplicant?.bgdrNo || '',
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
    if (pinnedSet.size === 0) return filtered;
    const pinned = filtered.filter((p) => pinnedSet.has(p.id));
    const rest = filtered.filter((p) => !pinnedSet.has(p.id));
    return [...pinned, ...rest];
  }, [realProfiles, profileSearch, pinnedSet]);

  const activeRealProfile =
    activeProfile.isDemo && realProfiles.length > 0 ? realProfiles[0] : activeProfile;

  const stageLabelMap: Record<AutomationStage, string> = {
    idle: t.stageIdle,
    login: t.stageLogin,
    mission: t.stageMission,
    upload: t.stageUpload,
    otp: t.stageOtp,
    slot: t.stageSlot,
    payment: t.stagePayment,
    confirmed: t.stageConfirmed,
  };

  const renderProfileCard = (p: ProfileSettings) => {
    const pState = profileStates[p.id];
    const isSelected = selectedProfileIds.includes(p.id);
    const isActiveView = p.id === activeRealProfile.id;
    const pStatus = pState?.status || 'idle';
    const pStage = pState?.stage || 'idle';
    const isPaymentConfirmed =
      pStatus === 'completed' ||
      pStage === 'confirmed' ||
      (Boolean(p.lastConfirmed) && pStatus === 'idle' && pStage === 'idle');
    const visuals = getStageVisuals(pStage, pStatus, Boolean(p.lastConfirmed));
    const stageIdx = STAGE_ORDER.indexOf(pStage);
    const stagePct = isPaymentConfirmed
      ? 100
      : stageIdx >= 0
      ? Math.round(((stageIdx + 1) / STAGE_ORDER.length) * 100)
      : 0;
    const statusColor = isPaymentConfirmed
      ? 'text-white dark:text-slate-950 bg-green-600 dark:bg-green-500 border-green-500 shadow-xs shadow-green-500/30'
      : pStatus === 'running'
      ? 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/12 border-cyan-500/35'
      : pStatus === 'paused'
      ? 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/35'
      : pStatus === 'stopped'
      ? 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/35'
      : 'text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800/80 border-slate-300/70 dark:border-slate-700';

    const statusLabel = isPaymentConfirmed
      ? lang === 'en'
        ? 'PAID ✓'
        : 'কনফার্ম ✓'
      : pStatus === 'running'
      ? lang === 'en'
        ? 'RUNNING'
        : 'চলছে'
      : pStatus === 'paused'
      ? lang === 'en'
        ? 'PAUSED'
        : 'পজ'
      : pStatus === 'stopped'
      ? lang === 'en'
        ? 'STOPPED'
        : 'বন্ধ'
      : lang === 'en'
      ? 'READY'
      : 'প্রস্তুত';

    const mainApplicantName =
      p.applicantName?.trim() ||
      p.extractedApplicant?.fullName?.trim() ||
      p.webfiles?.[0]?.extractedApplicant?.fullName?.trim() ||
      '';

    const applicantPhotoUrl =
      p.extractedApplicant?.photoDataUrl ||
      p.webfiles?.[0]?.extractedApplicant?.photoDataUrl ||
      p.webfiles.find((w) => Boolean(w.extractedApplicant?.photoDataUrl))
        ?.extractedApplicant?.photoDataUrl ||
      null;

    const compactStageText = isPaymentConfirmed
      ? lang === 'en'
        ? 'Slot & Payment Confirmed'
        : 'স্লট ও পেমেন্ট কনফার্ম হয়েছে'
      : pStage === 'payment'
      ? lang === 'en'
        ? 'Slot Found · Payment Ready'
        : 'স্লট পাওয়া গেছে · পেমেন্ট করুন'
      : pStage === 'slot'
      ? lang === 'en'
        ? 'Slot check'
        : 'স্লট চেক চলছে'
      : pStage === 'idle'
      ? lang === 'en'
        ? 'Ready to start'
        : 'শুরুর জন্য প্রস্তুত'
      : stageLabelMap[pStage];

    const isSlotFoundSuccess =
      !isPaymentConfirmed && (Boolean(pState?.foundDate) || pStage === 'payment');
    const hasSlotSucceeded = isPaymentConfirmed || isSlotFoundSuccess;

    const cardHighlightClass = isPaymentConfirmed
      ? `${visuals.cardBorder} ${visuals.pulseClass}`
      : visuals.shouldPulse
      ? `${visuals.cardBorder} ${visuals.pulseClass}`
      : p.isDemo
      ? isActiveView
        ? 'border-violet-500 dark:border-violet-400 bg-gradient-to-b from-violet-50/80 to-white dark:from-[#171636] dark:to-[#0C1626]'
        : 'border-violet-500/45 dark:border-violet-400/40 bg-white dark:bg-[#0D1624]'
      : isActiveView
      ? 'border-emerald-500/65 dark:border-emerald-400/55 bg-gradient-to-b from-slate-50/90 to-white dark:from-[#101F34] dark:to-[#0C1626]'
      : visuals.cardBorder;

    const statusTransitionKey = `${p.id}-${pStatus}-${isPaymentConfirmed ? 'paid' : pStage}`;
    const isActivelyGlowing =
      pStatus === 'running' || isPaymentConfirmed || isSlotFoundSuccess || pStatus === 'paused';

    return (
      <motion.div
        key={p.id}
        initial={{opacity: 0}}
        animate={{opacity: 1}}
        exit={{opacity: 0}}
        onClick={() => onSelectProfile(p.id)}
        transition={{duration: 0.16, ease: 'easeOut'}}
        className={`profile-card-elevate relative overflow-hidden rounded-xl border p-3.5 pb-4 cursor-pointer flex flex-col gap-3 ${cardHighlightClass} ${
          isActiveView
            ? isPaymentConfirmed
              ? 'ring-1 ring-emerald-500/50 dark:ring-emerald-400/45 shadow-md shadow-emerald-900/10 dark:shadow-black/40'
              : visuals.group === 'payment' || visuals.group === 'paused'
              ? 'ring-1 ring-amber-400/55 dark:ring-amber-400/45 shadow-md shadow-amber-900/10 dark:shadow-black/40'
              : visuals.group === 'login'
              ? 'ring-1 ring-sky-400/50 dark:ring-sky-400/40 shadow-md shadow-sky-900/10 dark:shadow-black/40'
              : visuals.group === 'slot'
              ? 'ring-1 ring-teal-400/55 dark:ring-teal-400/45 shadow-md shadow-teal-900/10 dark:shadow-black/40'
              : 'ring-1 ring-emerald-500/35 dark:ring-emerald-400/35 shadow-md shadow-slate-900/8 dark:shadow-black/40'
            : ''
        }`}
      >
        {(isActiveView || isPaymentConfirmed || visuals.group !== 'idle') && (
          <motion.div
            aria-hidden="true"
            animate={
              pStatus === 'running' || isSlotFoundSuccess
                ? {opacity: [0.65, 1, 0.65]}
                : {opacity: 0.95}
            }
            transition={
              pStatus === 'running' || isSlotFoundSuccess
                ? {duration: 1.6, repeat: Infinity, ease: 'easeInOut'}
                : {duration: 0.25}
            }
            className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${
              isPaymentConfirmed
                ? 'from-emerald-500 via-green-400 to-teal-400'
                : visuals.group === 'payment' || visuals.group === 'paused'
                ? 'from-amber-400 via-orange-400 to-amber-500'
                : visuals.group === 'stopped'
                ? 'from-rose-500 via-rose-400 to-orange-400'
                : visuals.group === 'slot'
                ? 'from-teal-400 via-cyan-400 to-emerald-400'
                : visuals.group === 'login'
                ? 'from-sky-400 via-blue-400 to-cyan-400'
                : 'from-emerald-500/80 via-teal-400/80 to-cyan-400/80'
            }`}
          />
        )}

        <AnimatePresence mode="popLayout">
          {(pStatus !== 'idle' || pStage !== 'idle' || isPaymentConfirmed) && (
            <motion.span
              key={statusTransitionKey}
              aria-hidden="true"
              initial={{opacity: 0.85, scale: 0.86}}
              animate={{opacity: 0, scale: 1.12}}
              exit={{opacity: 0}}
              transition={{duration: 0.72, ease: [0.16, 1, 0.3, 1]}}
              className="pointer-events-none absolute inset-0 rounded-xl"
              style={{
                background: `radial-gradient(circle at 18% 22%, ${visuals.flashColor}, transparent 74%)`,
              }}
            />
          )}
        </AnimatePresence>

        {isActivelyGlowing && (
          <motion.span
            aria-hidden="true"
            animate={{opacity: [0.18, 0.42, 0.18]}}
            transition={{
              duration: pStage === 'payment' ? 1.4 : 2.1,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full blur-2xl"
            style={{backgroundColor: visuals.glowColor}}
          />
        )}

        {/* Top Row: Selection Checkbox + PDF Person Photo + Main Profile & Applicant Name + Pin / Tab / Edit + Rotate / Failover */}
        <div className="relative z-10 flex items-start gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelectProfile(p.id);
            }}
            aria-label={`Select ${p.label}`}
            className="mt-1 text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
          >
            {isSelected ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <UncheckedSquare className="h-4 w-4 text-slate-400 dark:text-slate-600" />
            )}
          </button>

          {/* Applicant Photo from Uploaded PDF with Glowing Success Status Ring */}
          <div
            className={`relative h-14 w-12 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 dark:bg-[#0B1524] flex items-center justify-center transition-shadow duration-300 ${
              isPaymentConfirmed
                ? 'border-emerald-500 dark:border-emerald-400 slot-success-ring-green'
                : isSlotFoundSuccess
                ? 'border-amber-500 dark:border-amber-400 slot-success-ring-amber'
                : 'border-slate-200 dark:border-slate-700 shadow-xs'
            }`}
          >
            {applicantPhotoUrl ? (
              <img
                src={applicantPhotoUrl}
                alt={mainApplicantName || p.label}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <User className="h-6 w-6 text-slate-400 dark:text-slate-600" />
            )}
            <span className="absolute bottom-1 right-1 flex h-3 w-3" aria-hidden="true">
              {(visuals.shouldPulse || hasSlotSucceeded) && (
                <motion.span
                  initial={{scale: 0.9, opacity: 0.85}}
                  animate={{scale: [0.95, 2.25], opacity: [0.88, 0]}}
                  transition={{
                    duration: pStage === 'payment' ? 1.2 : 1.55,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                  className={`absolute inline-flex h-full w-full rounded-full ${visuals.pingColor}`}
                />
              )}
              <span
                className={`relative inline-flex h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#0D1624] transition-all duration-300 ${visuals.dotColor} ${visuals.dotGlowClass}`}
              />
            </span>
          </div>

          {/* Main Profile Name + Applicant Name + Status + Tab + Edit + Rotate + Failover */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {!p.isDemo && !evaluateStrictPreUploadIdentity(p, otpTimerNow).passed && (
                    <span
                      title={
                        lang === 'en'
                          ? 'Blocked: Passport or DOB verification mismatch — fix before upload/start'
                          : 'ব্লকড: পাসপোর্ট বা জন্মতারিখ গরমিল — আপলোড/স্টার্টের আগে ঠিক করুন'
                      }
                      className="rounded border border-rose-500/50 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase leading-none text-rose-700 dark:text-rose-300 shrink-0"
                    >
                      {lang === 'en' ? 'ID BLOCK' : 'ID ব্লক'}
                    </span>
                  )}
                  {!p.isDemo && pinnedSet.has(p.id) && (
                    <Pin
                      className="h-3 w-3 text-amber-500 fill-amber-500/80 shrink-0"
                      aria-label={lang === 'en' ? 'Pinned profile' : 'পিন করা প্রোফাইল'}
                    />
                  )}
                  <span
                    className={`text-[11px] font-bold truncate ${
                      isPaymentConfirmed
                        ? 'text-green-700 dark:text-green-300'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {p.label}
                  </span>
                  <motion.span
                    key={`badge-${statusTransitionKey}`}
                    initial={{scale: 0.84, opacity: 0.55}}
                    animate={{scale: 1, opacity: 1}}
                    transition={{type: 'spring', stiffness: 480, damping: 24}}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase leading-none shrink-0 transition-shadow duration-300 ${statusColor} ${
                      isPaymentConfirmed
                        ? 'slot-success-ring-green'
                        : isSlotFoundSuccess
                        ? 'slot-success-ring-amber'
                        : ''
                    }`}
                  >
                    {(pStatus === 'running' || pStatus === 'paused' || hasSlotSucceeded) && (
                      <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                        {(pStatus === 'running' || isSlotFoundSuccess) && (
                          <motion.span
                            animate={{scale: [1, 2.3], opacity: [0.85, 0]}}
                            transition={{duration: 1.35, repeat: Infinity, ease: 'easeOut'}}
                            className={`absolute inline-flex h-full w-full rounded-full ${
                              isPaymentConfirmed
                                ? 'bg-white dark:bg-slate-950'
                                : visuals.pingColor
                            }`}
                          />
                        )}
                        <span
                          className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                            isPaymentConfirmed
                              ? 'bg-white dark:bg-slate-950'
                              : visuals.dotColor
                          }`}
                        />
                      </span>
                    )}
                    {statusLabel}
                  </motion.span>
                </div>
                <div
                  className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-50 truncate"
                  title={mainApplicantName || p.label}
                >
                  {mainApplicantName ||
                    (lang === 'en' ? 'Unnamed Applicant' : 'আবেদনকারীর নাম নেই')}
                </div>
                <div
                  className="mt-0.5 flex items-center gap-1 text-[11px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300 truncate"
                  title={
                    (p.phone || p.extractedApplicant?.mobileNo || '').trim() ||
                    (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')
                  }
                >
                  <Smartphone className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span className="truncate font-semibold">
                    {(p.phone || p.extractedApplicant?.mobileNo || '').trim() ||
                      (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')}
                  </span>
                </div>
                {(() => {
                  const mainInfo =
                    p.webfiles?.[0]?.extractedApplicant ||
                    (p.extractedApplicant?.sourceSlotIndex === 0 ? p.extractedApplicant : null);
                  if (!mainInfo) return null;
                  const matchedMainVisa = matchProfileFieldsFromApplicant(mainInfo);
                  const mainVisaText = mainInfo.visaCategory
                    ? lang === 'bn' && matchedMainVisa?.visaLabelBn
                      ? matchedMainVisa.visaLabelBn
                      : matchedMainVisa?.visaLabelEn || mainInfo.visaCategory
                    : null;
                  if (!mainVisaText && !mainInfo.bgdrNo && !mainInfo.passportNo) return null;
                  return (
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px]">
                      {mainVisaText && (
                        <span className="rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 leading-none">
                          {mainVisaText}
                        </span>
                      )}
                      {mainInfo.bgdrNo && (
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {mainInfo.bgdrNo}
                        </span>
                      )}
                      {mainInfo.passportNo && (
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          PP: {mainInfo.passportNo}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                {!p.isDemo && (
                  <button
                    type="button"
                    onClick={() => setPinnedIds(togglePinnedProfileId(p.id))}
                    title={
                      pinnedSet.has(p.id)
                        ? lang === 'en'
                          ? 'Unpin from top'
                          : 'টপ থেকে আনপিন করুন'
                        : lang === 'en'
                        ? 'Pin to top of queue'
                        : 'কিউর টপে পিন করুন'
                    }
                    aria-label={pinnedSet.has(p.id) ? `Unpin ${p.label}` : `Pin ${p.label}`}
                    className={`p-1 rounded-md border cursor-pointer transition-colors ${
                      pinnedSet.has(p.id)
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25'
                        : 'border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 hover:border-amber-500/40'
                    }`}
                  >
                    <Pin className={`h-3 w-3 ${pinnedSet.has(p.id) ? 'fill-current' : ''}`} />
                  </button>
                )}
                {inExt ? (
                  <button
                    type="button"
                    onClick={() => onLaunchProfileTab(p)}
                    title={
                      boundTabs[p.id]
                        ? lang === 'en'
                          ? `Focus bound IVAC tab #${boundTabs[p.id].tabId}`
                          : `ট্যাব #${boundTabs[p.id].tabId} ফোকাস করুন`
                        : lang === 'en'
                        ? `Open live IVAC tab for ${p.label}`
                        : `${p.label}-এর লাইভ IVAC ট্যাব খুলুন`
                    }
                    aria-label={`Open IVAC tab for ${p.label}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                      boundTabs[p.id]
                        ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] text-slate-600 dark:text-slate-300 hover:border-emerald-500/60'
                    }`}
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
                    title={
                      lang === 'en'
                        ? `Open live IVAC portal for ${p.label}`
                        : `${p.label}-এর জন্য IVAC পেজ খুলুন`
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onEditProfile(p.id)}
                  title={lang === 'en' ? `Edit ${p.label}` : `${p.label} এডিট করুন`}
                  aria-label={`Edit ${p.label}`}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-[#0F1B2B] hover:border-cyan-500/60 hover:text-cyan-700 dark:hover:text-cyan-300 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{lang === 'en' ? 'Edit' : 'এডিট'}</span>
                </button>
              </div>
            </div>

            {/* Stage & Attempts Info */}
            <div className="mt-1 flex items-center justify-between gap-2 min-h-[16px]">
              <AnimatePresence mode="wait">
                <motion.span
                  key={isPaymentConfirmed ? 'confirmed' : pStage}
                  initial={{opacity: 0, y: 4}}
                  animate={{opacity: 1, y: 0}}
                  exit={{opacity: 0, y: -4}}
                  transition={{duration: 0.22, ease: 'easeOut'}}
                  className={`text-[11px] font-bold truncate transition-colors duration-300 ${visuals.badgeText}`}
                >
                  {compactStageText}
                </motion.span>
              </AnimatePresence>
              <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                {pState?.attempts || 0} {lang === 'en' ? 'hits' : 'হিট'} ·{' '}
                {isPaymentConfirmed
                  ? `${STAGE_ORDER.length}/${STAGE_ORDER.length}`
                  : stageIdx >= 0
                  ? `${stageIdx + 1}/${STAGE_ORDER.length}`
                  : `0/${STAGE_ORDER.length}`}
              </span>
            </div>

            {/* Date + Retry Speed + Rotate + Failover */}
            <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span className="truncate">
                {pState?.currentDate || p.lastConfirmed?.date || p.preferredDates[0] || '—'}
                {(pState?.autoHealedCount || 0) > 0
                  ? ` · ${pState?.autoHealedCount} sync`
                  : ''}
              </span>
              <div
                className="inline-flex items-center gap-1 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfileCredentials(p.id, {
                      retryIntervalSec: Math.max(1, (Number(p.retryIntervalSec) || 2) - 1),
                    })
                  }
                  title={lang === 'en' ? 'Faster retry (-1s)' : 'দ্রুত রিট্রাই (-১সে)'}
                  className="h-4 w-4 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-[10px] font-bold leading-none text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  -
                </button>
                <span className="min-w-[22px] text-center text-[10px] font-bold text-slate-700 dark:text-slate-200">
                  {Math.max(1, Number(p.retryIntervalSec) || 2)}s
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfileCredentials(p.id, {
                      retryIntervalSec: Math.min(60, (Number(p.retryIntervalSec) || 2) + 1),
                    })
                  }
                  title={lang === 'en' ? 'Slower retry (+1s)' : 'ধীর রিট্রাই (+১সে)'}
                  className="h-4 w-4 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-[10px] font-bold leading-none text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfileCredentials(p.id, {
                      smartDateRotation: !(p.smartDateRotation !== false),
                    })
                  }
                  title={
                    lang === 'en'
                      ? 'Auto-rotate backup preferred dates when no slot is found'
                      : 'স্লট না পেলে বিকল্প তারিখে অটো-রোটেট চালু/বন্ধ'
                  }
                  className={`ml-0.5 rounded border px-1 py-0.5 text-[9px] font-sans font-bold cursor-pointer ${
                    p.smartDateRotation !== false
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {lang === 'en' ? 'Rotate' : 'রোটেট'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfileCredentials(p.id, {
                      autoFailoverOnBlock: !(p.autoFailoverOnBlock !== false),
                    })
                  }
                  title={
                    lang === 'en'
                      ? 'Auto-failover to next verified profile on Cloudflare block or empty cycles'
                      : 'ক্লাউডফ্লেয়ার ব্লক বা খালি সাইকেলে পরের ভেরিফায়েড প্রোফাইলে অটো-ফেইলওভার চালু/বন্ধ'
                  }
                  className={`rounded border px-1 py-0.5 text-[9px] font-sans font-bold cursor-pointer ${
                    p.autoFailoverOnBlock !== false
                      ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {lang === 'en' ? 'Failover' : 'ফেইলওভার'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mini 7-Step Working Stage Strip with Animated Active Pulse Segment */}
        <div className="relative z-10 flex items-center gap-1" title={compactStageText}>
          {STAGE_ORDER.map((st, idx) => {
            const done = isPaymentConfirmed || (stageIdx >= 0 && idx < stageIdx);
            const current = !isPaymentConfirmed && pStage === st;
            return (
              <motion.span
                key={st}
                title={stageLabelMap[st]}
                animate={
                  current && pStatus === 'running'
                    ? {opacity: [0.55, 1, 0.55], scaleY: [1, 1.35, 1]}
                    : {opacity: 1, scaleY: 1}
                }
                transition={
                  current && pStatus === 'running'
                    ? {duration: 1.2, repeat: Infinity, ease: 'easeInOut'}
                    : {duration: 0.2}
                }
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  done
                    ? isPaymentConfirmed
                      ? 'bg-green-500'
                      : 'bg-emerald-500'
                    : current
                    ? pStage === 'payment'
                      ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]'
                      : pStage === 'login'
                      ? 'bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.75)]'
                      : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            );
          })}
        </div>

        {/* Compact Single-Row Readiness Strip per Profile (PDF · ID · Cookie · OTP · Pay) */}
        {!p.isDemo &&
          (() => {
            const hasMainPdf = Boolean(p.webfiles?.[0]?.fileName || p.webfiles?.[0]?.fileId);
            const idCheck = evaluateStrictPreUploadIdentity(p, otpTimerNow);
            const hasCookie = Boolean((p.cookieString || '').trim());
            const hasOtpRoute = Boolean(
              (p.androidPairingCode || '').trim() || (p.phone || '').trim()
            );
            const hasVaultPay = Boolean(
              p.vaultCredentialId &&
                vaultCredentials.some((c) => c.id === p.vaultCredentialId)
            );
            return (
              <div
                className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onEditProfile(p.id)}
                  className={`cursor-pointer hover:underline ${
                    hasMainPdf
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'font-bold text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {hasMainPdf ? 'PDF ✓' : 'PDF ✗'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onEditProfile(p.id)}
                  title={
                    idCheck.passed
                      ? lang === 'en'
                        ? 'Passport & DOB verified'
                        : 'পাসপোর্ট ও জন্মতারিখ ঠিক আছে'
                      : idCheck.blockers[0]?.reasonEn
                  }
                  className={`cursor-pointer hover:underline ${
                    idCheck.passed
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'font-bold text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {idCheck.passed ? 'ID ✓' : lang === 'en' ? 'ID Mismatch' : 'ID গরমিল'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenCookiesSettings(p.id)}
                  className={`cursor-pointer hover:underline ${
                    hasCookie
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {hasCookie
                    ? lang === 'en'
                      ? 'Cookie ✓'
                      : 'কুকি ✓'
                    : lang === 'en'
                    ? 'No Cookie'
                    : 'কুকি নেই'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onEditProfile(p.id)}
                  className={`cursor-pointer hover:underline ${
                    hasOtpRoute
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {hasOtpRoute ? 'OTP ✓' : 'OTP —'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenVault}
                  className={`cursor-pointer hover:underline ${
                    hasVaultPay
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {hasVaultPay
                    ? `${(p.paymentProvider || 'pay').toUpperCase()} ✓`
                    : `${(p.paymentProvider || 'pay').toUpperCase()} —`}
                </button>
              </div>
            );
          })()}

        {/* Additional Uploaded PDFs (#2-#4) */}
        {(() => {
          const extraSlots = p.webfiles.filter((w) => w.slotIndex > 0 && Boolean(w.fileName));
          if (extraSlots.length === 0) return null;
          return (
            <div className="relative z-10 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-[#07111E] p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3 shrink-0" />
                  <span>
                    {lang === 'en'
                      ? `Additional PDFs (+${extraSlots.length})`
                      : `অতিরিক্ত PDF (+${extraSlots.length})`}
                  </span>
                </span>
              </div>
              <div className="space-y-1">
                {extraSlots.map((w) => {
                  const info =
                    w.extractedApplicant ||
                    (p.extractedApplicant?.sourceSlotIndex === w.slotIndex
                      ? p.extractedApplicant
                      : null);
                  const matchedVisa = info ? matchProfileFieldsFromApplicant(info) : null;
                  const visaText = info?.visaCategory
                    ? lang === 'bn' && matchedVisa?.visaLabelBn
                      ? matchedVisa.visaLabelBn
                      : matchedVisa?.visaLabelEn || info.visaCategory
                    : null;
                  return (
                    <div
                      key={w.slotIndex}
                      className="flex items-start gap-2 rounded-md border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#0B1524] px-2 py-1.5 text-[10px]"
                    >
                      <div className="w-8 h-10 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center">
                        {info?.photoDataUrl ? (
                          <img
                            src={info.photoDataUrl}
                            alt={info.fullName || w.fileName || `PDF #${w.slotIndex + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <User className="h-3.5 w-3.5 text-slate-400 dark:text-slate-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                              #{w.slotIndex + 1}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {info?.fullName || w.fileName}
                            </span>
                          </div>
                          {visaText && (
                            <span className="shrink-0 rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 leading-none">
                              {visaText}
                            </span>
                          )}
                        </div>
                        {info && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                            {info.bgdrNo && <span>{info.bgdrNo}</span>}
                            {info.passportNo && <span>PP: {info.passportNo}</span>}
                            {info.mobileNo && <span>{info.mobileNo}</span>}
                            {info.email && (
                              <span className="truncate max-w-[160px]">{info.email}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Per-Profile Manual Sign-In, Password & Auto-Webhook OTP Box */}
        <div
          className="relative z-10 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/85 dark:bg-[#070F1A]/90 p-2.5 space-y-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              <KeyRound className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>
                {lang === 'en' ? 'Sign-In · Password · OTP' : 'সাইন-ইন · পাসওয়ার্ড · OTP'}
              </span>
            </div>
            {pState?.loginOtp ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {lang === 'en' ? 'OTP SYNCED' : 'OTP এসেছে'}
              </span>
            ) : (
              <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400">
                {p.autoFillOtp === false
                  ? lang === 'en'
                    ? 'Manual OTP · Auto Sign-In'
                    : 'ম্যানুয়াল OTP · অটো সাইন-ইন'
                  : lang === 'en'
                  ? 'Auto OTP · Auto Sign-In'
                  : 'অটো OTP · অটো সাইন-ইন'}
              </span>
            )}
          </div>

          <ProfileOtpTimerBar
            lang={lang}
            profileLabel={p.label}
            autoFillOtp={p.autoFillOtp !== false}
            isTimerTarget={
              Boolean(liveOtpTimer?.active) &&
              (liveOtpTimer?.profileId
                ? liveOtpTimer.profileId === p.id
                : p.id === activeRealProfile.id)
            }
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
              onChange={(e) => onUpdateProfileCredentials(p.id, {phone: e.target.value})}
              placeholder={lang === 'en' ? 'Sign-In Mobile' : 'সাইন-ইন মোবাইল'}
              aria-label={`Sign-In Mobile for ${p.label}`}
              className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1.5 text-[11px] font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
            />
            <div className="relative flex items-center">
              <input
                type={visiblePasswords[p.id] ? 'text' : 'password'}
                autoComplete="new-password"
                value={p.portalPassword || ''}
                onChange={(e) =>
                  onUpdateProfileCredentials(p.id, {portalPassword: e.target.value})
                }
                placeholder={lang === 'en' ? 'Password' : 'পাসওয়ার্ড'}
                aria-label={`Sign-In Password for ${p.label}`}
                className="w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] pl-2 pr-6 py-1.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setVisiblePasswords((prev) => ({...prev, [p.id]: !prev[p.id]}))
                }
                title={visiblePasswords[p.id] ? 'Hide' : 'Show'}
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
            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                inputMode="numeric"
                value={pState?.loginOtp || ''}
                onChange={(e) => onUpdateProfileOtp(p.id, e.target.value, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (pState?.loginOtp || '').length >= 4) {
                    e.preventDefault();
                    onUpdateProfileOtp(p.id, pState?.loginOtp || '', true);
                  }
                }}
                placeholder={
                  p.autoFillOtp === false
                    ? lang === 'en'
                      ? 'Type OTP (Auto Sign-In)'
                      : 'OTP লিখুন (অটো সাইন-ইন)'
                    : lang === 'en'
                    ? 'OTP (Auto Webhook / Manual)'
                    : 'OTP (অটো ওয়েবহুক / ম্যানুয়াল)'
                }
                aria-label={`OTP for ${p.label}`}
                className={`w-full min-w-0 rounded-md border px-2 py-1.5 pr-7 text-[11px] font-mono font-bold tracking-widest tabular-nums focus:outline-none ${
                  pState?.loginOtp
                    ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500'
                }`}
              />
              {(pState?.loginOtp || '').length >= 4 && (
                <button
                  type="button"
                  onClick={() => onUpdateProfileOtp(p.id, pState?.loginOtp || '', true)}
                  title={
                    lang === 'en'
                      ? 'Fill OTP & Sign-In on live IVAC server now'
                      : 'এই OTP লাইভ সার্ভারে ফিলাপ করে এখনই সাইন-ইন করুন'
                  }
                  aria-label={`Send OTP to live server for ${p.label}`}
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                >
                  <Send className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onHitProfileSignIn(p.id)}
              title={
                lang === 'en'
                  ? `Manually hit Sign-In on live IVAC server for ${p.label}`
                  : `${p.label}-এর জন্য লাইভ সার্ভারে ম্যানুয়ালি সাইন-ইন হিট করুন`
              }
              aria-label={`Hit Sign-In for ${p.label}`}
              className="inline-flex h-[30px] items-center justify-center gap-1 rounded-md bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 dark:from-sky-500 dark:to-indigo-500 dark:hover:from-sky-400 dark:hover:to-indigo-400 px-2.5 text-[11px] font-bold text-white shadow-xs active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 transition-all"
            >
              <LogIn className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Hit Sign-In' : 'সাইন-ইন হিট'}</span>
            </button>
          </div>
        </div>

        {/* Per-Profile Start / Pause / Stop Bar */}
        <div className="relative z-10 grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onStartProfile(p.id)}
            disabled={pStatus === 'running'}
            title={lang === 'en' ? `Start ${p.label}` : `${p.label} শুরু করুন`}
            aria-label={`Start ${p.label}`}
            className="ctrl-btn-spin ctrl-btn-start inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-emerald-400 dark:to-teal-400 text-white dark:text-slate-950 font-bold text-xs shadow-sm shadow-emerald-600/25 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 fill-current shrink-0" />
            <span>{lang === 'en' ? 'Start' : 'স্টার্ট'}</span>
          </button>

          <button
            type="button"
            onClick={() => onPauseResumeProfile(p.id)}
            disabled={pStatus !== 'running' && pStatus !== 'paused'}
            title={
              pStatus === 'paused'
                ? lang === 'en'
                  ? `Resume ${p.label}`
                  : `${p.label} পুনরায় চালু করুন`
                : lang === 'en'
                ? `Pause ${p.label}`
                : `${p.label} পজ করুন`
            }
            aria-label={pStatus === 'paused' ? `Resume ${p.label}` : `Pause ${p.label}`}
            className={`ctrl-btn-spin inline-flex h-10 items-center justify-center gap-1.5 rounded-full font-bold text-xs shadow-sm active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap ${
              pStatus === 'paused'
                ? 'ctrl-btn-resume bg-gradient-to-r from-sky-500 to-cyan-500 text-white dark:text-slate-950 shadow-sky-500/25'
                : 'ctrl-btn-pause bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200'
            }`}
          >
            {pStatus === 'paused' ? (
              <>
                <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                <span>{lang === 'en' ? 'Resume' : 'চালু'}</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 fill-current shrink-0" />
                <span>{lang === 'en' ? 'Pause' : 'পজ'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onStopProfile(p.id)}
            disabled={pStatus !== 'running' && pStatus !== 'paused'}
            title={lang === 'en' ? `Stop ${p.label}` : `${p.label} স্টপ করুন`}
            aria-label={`Stop ${p.label}`}
            className="ctrl-btn-spin ctrl-btn-stop inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-200 font-bold text-xs shadow-sm active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Square className="h-3.5 w-3.5 fill-current shrink-0" />
            <span>{lang === 'en' ? 'Stop' : 'স্টপ'}</span>
          </button>
        </div>

        {/* Live Date Server Open Signal inside each ready real profile card */}
        {serverSync.serverOpen && !p.isDemo && !isPaymentConfirmed && (
          <div
            className="relative z-10 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-950/35 px-2.5 py-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <span className="stage-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 status-led-glow-green" />
              </span>
              <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 truncate">
                {lang === 'en'
                  ? 'Date Server Open · Signal Active'
                  : 'ডেট সার্ভার ওপেন · সিগনাল সক্রিয়'}
              </span>
            </div>
            <span className="slot-alert-badge-pulse rounded-full bg-emerald-600 dark:bg-emerald-500 px-2 py-0.5 text-[10px] font-mono font-bold text-white dark:text-slate-950 shrink-0 tabular-nums">
              {(() => {
                const matchCount = p.preferredDates.filter((d) =>
                  serverSync.availableDates.includes(d)
                ).length;
                if (matchCount > 0) {
                  return lang === 'en' ? `${matchCount} match` : `${matchCount}টি ম্যাচ`;
                }
                return lang === 'en'
                  ? `${serverSync.availableDates.length} open`
                  : `${serverSync.availableDates.length}টি ওপেন`;
              })()}
            </span>
          </div>
        )}

        {/* Quick 1-Click Confirm Payment button when this specific profile hits a slot */}
        {pStage === 'payment' && !isPaymentConfirmed && (
          <div className="relative z-10" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => onConfirmPaymentForProfile(p.id)}
              className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs transition-all active:scale-[0.98] cursor-pointer"
            >
              <CreditCard className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'en'
                  ? 'Confirm Slot Payment Now'
                  : 'এই প্রোফাইলের পেমেন্ট কনফার্ম করুন'}
              </span>
            </button>
          </div>
        )}

        {/* Green Payment Confirmed Signal + Prominent Per-Profile Payment Slip Download */}
        {p.lastConfirmed && (
          <div
            className="relative z-10 rounded-lg border border-emerald-500/35 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-950/35 p-2.5 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full bg-green-500 shrink-0 shadow-xs shadow-green-500/70" />
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {lang === 'en' ? 'Payment Confirmed' : 'পেমেন্ট কনফার্ম হয়েছে'}
                </span>
              </div>
              <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                {p.lastConfirmed.refId}
              </span>
            </div>

            <div className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-emerald-200/75 truncate">
              {p.lastConfirmed.date} · {p.lastConfirmed.timeSlot} ·{' '}
              {p.lastConfirmed.paymentProvider.toUpperCase()}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDownloadSlip(p)}
                title={
                  lang === 'en'
                    ? `Download Payment Slip (${p.label})`
                    : `${p.label} পেমেন্ট স্লিপ ডাউনলোড`
                }
                aria-label={`Download Payment Slip for ${p.label}`}
                className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 text-[11px] font-bold text-white dark:text-slate-950 shadow-xs shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
              </button>
              {onPrintSlip && (
                <button
                  type="button"
                  onClick={() => onPrintSlip(p)}
                  title={lang === 'en' ? 'Print Payment Slip' : 'পেমেন্ট স্লিপ প্রিন্ট'}
                  aria-label={`Print Payment Slip for ${p.label}`}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors shrink-0"
                >
                  <Printer className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onShareSlip(p)}
                title={lang === 'en' ? 'Share Payment Slip' : 'পেমেন্ট স্লিপ শেয়ার'}
                aria-label={`Share Payment Slip for ${p.label}`}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors shrink-0"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Share' : 'শেয়ার'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Smooth bottom stage progress track */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-slate-200/70 dark:bg-slate-800/80">
          <motion.div
            initial={false}
            animate={{width: `${stagePct}%`}}
            transition={{duration: 0.45, ease: 'easeOut'}}
            className={`h-full bg-gradient-to-r ${visuals.barColor}`}
          />
        </div>
      </motion.div>
    );
  };

  return (
    <div className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#08101C]">
      <div className="mx-auto max-w-7xl px-4 md:px-6 py-3 space-y-3">
        {realProfiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#08101C]/70 p-6 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'en'
                ? 'No applicant profile uploaded yet'
                : 'এখনো কোনো প্রোফাইল আপলোড করা হয়নি'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {lang === 'en'
                ? 'Add a new profile or upload applicant PDF files from the Profiles tab to start live date booking.'
                : 'লাইভ ডেট হিট শুরু করতে নতুন প্রোফাইল যোগ করুন অথবা প্রোফাইল ট্যাব থেকে আবেদনকারীর PDF আপলোড করুন।'}
            </p>
            <button
              type="button"
              onClick={onAddProfile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-white dark:text-slate-950 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Add New Profile' : 'নতুন প্রোফাইল যোগ করুন'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {realProfiles.length > 1 && (
              <div className="relative max-w-md">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Search profile by name, phone, passport, BGDR, or email...'
                      : 'প্রোফাইল নাম, ফোন, পাসপোর্ট, BGDR বা ইমেইল দিয়ে খুঁজুন...'
                  }
                  aria-label={lang === 'en' ? 'Search profiles' : 'প্রোফাইল খুঁজুন'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
                {profileSearch && (
                  <button
                    type="button"
                    onClick={() => setProfileSearch('')}
                    aria-label={lang === 'en' ? 'Clear search' : 'সার্চ মুছুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {visibleRealProfiles.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? `No profile matched "${profileSearch}".`
                  : `"${profileSearch}"-এর সাথে কোনো প্রোফাইল মেলেনি।`}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                <AnimatePresence mode="popLayout">
                  {visibleRealProfiles.map((p) => renderProfileCard(p))}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
