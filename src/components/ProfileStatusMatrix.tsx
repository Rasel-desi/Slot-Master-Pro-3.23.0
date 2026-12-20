import {
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  ExternalLink,
  LogIn,
  Pause,
  Pencil,
  Play,
  Send,
  Square,
  Square as UncheckedSquare,
  User,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {AutomationStage, Language, ProfileSettings, RoundRobinState} from '../types';
import {isChromeExtension} from '../utils/extRuntime';

interface ProfileStatusMatrixProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfileId: string;
  profileStates: Record<string, RoundRobinState>;
  selectedProfileIds: string[];
  boundTabs: Record<string, {tabId: number; url: string; active: boolean}>;
  inCooldown: boolean;
  onSelectProfile: (id: string) => void;
  onToggleSelectProfile: (id: string) => void;
  onLaunchProfileTab: (profile: ProfileSettings) => void;
  onHitProfileSignIn: (profileId: string) => void;
  onUpdateProfileOtp: (profileId: string, otpCode: string, pushToLive?: boolean) => void;
  onStartProfile: (profileId: string) => void;
  onPauseResumeProfile: (profileId: string) => void;
  onStopProfile: (profileId: string) => void;
  onConfirmPaymentForProfile: (profileId: string) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onEditProfile: (profileId: string) => void;
}

const STAGE_LABEL_EN: Record<AutomationStage, string> = {
  idle: 'Ready',
  login: 'Login',
  mission: 'Mission',
  upload: 'Upload',
  otp: 'OTP',
  slot: 'Slot Check',
  payment: 'Payment',
  confirmed: 'Paid',
};

const STAGE_LABEL_BN: Record<AutomationStage, string> = {
  idle: 'প্রস্তুত',
  login: 'লগইন',
  mission: 'মিশন',
  upload: 'আপলোড',
  otp: 'OTP',
  slot: 'স্লট চেক',
  payment: 'পেমেন্ট',
  confirmed: 'কনফার্ম',
};

export function ProfileStatusMatrix({
  lang,
  profiles,
  activeProfileId,
  profileStates,
  selectedProfileIds,
  boundTabs,
  inCooldown,
  onSelectProfile,
  onToggleSelectProfile,
  onLaunchProfileTab,
  onHitProfileSignIn,
  onUpdateProfileOtp,
  onStartProfile,
  onPauseResumeProfile,
  onStopProfile,
  onConfirmPaymentForProfile,
  onDownloadSlip,
  onEditProfile,
}: ProfileStatusMatrixProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'slot' | 'confirmed'>('all');
  const inExt = isChromeExtension();

  const filtered = useMemo(() => {
    return profiles.filter((p) => {
      const st = profileStates[p.id];
      const isPaid =
        st?.status === 'completed' || st?.stage === 'confirmed' || Boolean(p.lastConfirmed);
      const hasSlot = !isPaid && (Boolean(st?.foundDate) || st?.stage === 'payment');
      if (statusFilter === 'running') return st?.status === 'running';
      if (statusFilter === 'slot') return hasSlot;
      if (statusFilter === 'confirmed') return isPaid;
      return true;
    });
  }, [profiles, profileStates, statusFilter]);

  return (
    <div className="space-y-2.5">
      {/* Compact Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800">
          {(
            [
              {id: 'all', en: `All (${profiles.length})`, bn: `সব (${profiles.length})`},
              {id: 'running', en: 'Running', bn: 'চলমান'},
              {id: 'slot', en: 'Slot Found', bn: 'স্লট পাওয়া'},
              {id: 'confirmed', en: 'Confirmed', bn: 'কনফার্ম'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === item.id
                  ? 'bg-white dark:bg-[#132238] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {lang === 'en' ? item.en : item.bn}
            </button>
          ))}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {lang === 'en'
            ? `${Object.keys(boundTabs).length} live bound tab(s) · 1-click launch per profile`
            : `${Object.keys(boundTabs).length}টি লাইভ ট্যাব যুক্ত · প্রতি প্রোফাইলে ১-ক্লিক ট্যাব`}
        </div>
      </div>

      {/* High-Density Tabular Grid */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <th className="py-2 pl-3 pr-2 w-8">
                <span className="sr-only">Select</span>
              </th>
              <th className="py-2 px-2">{lang === 'en' ? 'Applicant / Profile' : 'আবেদনকারী / প্রোফাইল'}</th>
              <th className="py-2 px-2">{lang === 'en' ? 'Stage · Tab' : 'ধাপ · ট্যাব'}</th>
              <th className="py-2 px-2 text-right">{lang === 'en' ? 'Hits / Cadence' : 'হিট / গতি'}</th>
              <th className="py-2 px-2">{lang === 'en' ? 'Quick OTP' : 'দ্রুত OTP'}</th>
              <th className="py-2 pl-2 pr-3 text-right">{lang === 'en' ? 'Actions' : 'অ্যাকশন'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 bg-white dark:bg-[#0B1422]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'No profiles match this filter right now.'
                    : 'এই ফিল্টারে কোনো প্রোফাইল পাওয়া যায়নি।'}
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const st = profileStates[p.id];
                const isSelected = selectedProfileIds.includes(p.id);
                const isActive = p.id === activeProfileId;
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

                const statusTextColor = isPaid
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : isSlotReady
                  ? 'text-amber-700 dark:text-amber-300'
                  : pStatus === 'running'
                  ? inCooldown
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-cyan-700 dark:text-cyan-300'
                  : pStatus === 'paused'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400';

                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelectProfile(p.id)}
                    className={`transition-colors cursor-pointer ${
                      isSlotReady
                        ? 'bg-amber-50/60 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                        : isActive
                        ? 'bg-emerald-50/45 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-[#0E1A2C]'
                    }`}
                  >
                    <td
                      className="py-2 pl-3 pr-2 align-middle"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelectProfile(p.id);
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Select ${p.label}`}
                        className="text-emerald-600 dark:text-emerald-400 cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <UncheckedSquare className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                        )}
                      </button>
                    </td>

                    {/* Applicant & Mobile */}
                    <td className="py-2 px-2 align-middle">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <div className="h-8 w-7 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center">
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
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[190px]">
                            {applicantName}
                            {p.isDemo && (
                              <span className="ml-1.5 font-mono text-[10px] text-violet-600 dark:text-violet-400">
                                DEMO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                            {p.label} · {p.phone || p.extractedApplicant?.mobileNo || '—'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Stage & Bound Tab */}
                    <td className="py-2 px-2 align-middle whitespace-nowrap">
                      <div className={`font-semibold ${statusTextColor}`}>
                        {isPaid
                          ? lang === 'en'
                            ? 'Paid Confirmed'
                            : 'পেমেন্ট কনফার্ম'
                          : isSlotReady
                          ? lang === 'en'
                            ? `Slot Found (${st?.foundDate || ''})`
                            : `স্লট পাওয়া গেছে (${st?.foundDate || ''})`
                          : `${lang === 'en' ? STAGE_LABEL_EN[pStage] : STAGE_LABEL_BN[pStage]}${
                              pStatus === 'running'
                                ? inCooldown
                                  ? lang === 'en'
                                    ? ' · Cooldown'
                                    : ' · কুলডাউন'
                                  : lang === 'en'
                                  ? ' · Live'
                                  : ' · চলছে'
                                : ''
                            }`}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {boundTab
                          ? lang === 'en'
                            ? `Tab #${boundTab.tabId} bound`
                            : `ট্যাব #${boundTab.tabId} যুক্ত`
                          : lang === 'en'
                          ? 'No tab bound yet'
                          : 'ট্যাব খোলা নেই'}
                      </div>
                    </td>

                    {/* Hits / Cadence */}
                    <td className="py-2 px-2 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {st?.attempts || 0} {lang === 'en' ? 'hits' : 'হিট'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {Math.max(1, Number(p.retryIntervalSec) || 2)}s ·{' '}
                        {st?.currentDate || p.preferredDates[0] || '—'}
                      </div>
                    </td>

                    {/* Inline Quick OTP */}
                    <td
                      className="py-2 px-2 align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1 min-w-[126px] max-w-[155px]">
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
                          placeholder="OTP"
                          aria-label={`OTP for ${p.label}`}
                          className="w-full min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] px-2 py-1 text-xs font-mono font-bold tracking-wider tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                        {(st?.loginOtp || '').length >= 4 && (
                          <button
                            type="button"
                            onClick={() => onUpdateProfileOtp(p.id, st?.loginOtp || '', true)}
                            title={lang === 'en' ? 'Send OTP to live tab' : 'লাইভ ট্যাবে OTP পাঠান'}
                            className="inline-flex h-7 w-7 items-center justify-center rounded bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>

                    {/* 1-Click Actions */}
                    <td
                      className="py-2 pl-2 pr-3 align-middle text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {/* Per-profile Live Tab Launcher */}
                        {inExt ? (
                          <button
                            type="button"
                            onClick={() => onLaunchProfileTab(p)}
                            title={
                              boundTab
                                ? lang === 'en'
                                  ? `Focus bound IVAC tab #${boundTab.tabId}`
                                  : `ট্যাব #${boundTab.tabId} ফোকাস করুন`
                                : lang === 'en'
                                ? `Open dedicated IVAC tab for ${p.label}`
                                : `${p.label}-এর জন্য আলাদা IVAC ট্যাব খুলুন`
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              boundTab
                                ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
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
                                ? `Open IVAC portal for ${p.label}`
                                : `${p.label}-এর জন্য IVAC পেজ খুলুন`
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span>{lang === 'en' ? 'Tab' : 'ট্যাব'}</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => onHitProfileSignIn(p.id)}
                          title={lang === 'en' ? 'Hit Sign-In on live tab' : 'লাইভ ট্যাবে সাইন-ইন হিট'}
                          className="inline-flex items-center gap-1 rounded-md bg-sky-600 hover:bg-sky-500 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <LogIn className="h-3 w-3 shrink-0" />
                          <span>{lang === 'en' ? 'Sign-In' : 'লগইন'}</span>
                        </button>

                        {pStatus !== 'running' ? (
                          <button
                            type="button"
                            onClick={() => onStartProfile(p.id)}
                            title={lang === 'en' ? 'Start' : 'স্টার্ট'}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                            >
                              <Pause className="h-3 w-3 fill-current" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onStopProfile(p.id)}
                              title={lang === 'en' ? 'Stop' : 'স্টপ'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                            >
                              <Square className="h-3 w-3 fill-current" />
                            </button>
                          </>
                        )}

                        {isSlotReady && (
                          <button
                            type="button"
                            onClick={() => onConfirmPaymentForProfile(p.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-400 px-2 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                          >
                            <CreditCard className="h-3 w-3 shrink-0" />
                            <span>{lang === 'en' ? 'Confirm' : 'পেমেন্ট'}</span>
                          </button>
                        )}

                        {p.lastConfirmed && (
                          <button
                            type="button"
                            onClick={() => onDownloadSlip(p)}
                            title={lang === 'en' ? 'Download Slip' : 'স্লিপ ডাউনলোড'}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <Download className="h-3 w-3 shrink-0" />
                            <span>{lang === 'en' ? 'Slip' : 'স্লিপ'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditProfile(p.id)}
                          title={lang === 'en' ? 'Edit Profile' : 'প্রোফাইল এডিট'}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
