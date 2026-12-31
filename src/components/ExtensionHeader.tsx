import {
  ArrowUpCircle,
  BarChart3,
  Crown,
  FlaskConical,
  LogOut,
  Minus,
  Moon,
  Plus,
  Power,
  Puzzle,
  SlidersHorizontal,
  Sun,
  Smartphone,
  PlayCircle,
  Users,
  ShieldCheck,
  Settings,
  Volume1,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';
import {COPY} from '../data/i18n';
import {DEMO_PROFILE_ID} from '../data/ivacCatalog';
import type {ActiveTab, AudioConfig, Language, ProfileSettings, ThemeMode} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';
import {APP_BASE_NAME, BUILD_APP_VERSION, formatBrandTitle, sanitizeSemver} from '../utils/appVersion';
import {playAlertTone, unlockAudioContext} from '../utils/audio';
import {getInstalledExtensionManifestVersion} from '../utils/extRuntime';
import {AdminBrandLogo} from './AdminBrandLogo';

interface ExtensionHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  lang: Language;
  appVersion?: string;
  onLangChange: (lang: Language) => void;
  theme: ThemeMode;
  onThemeToggle: () => void;
  profiles: ProfileSettings[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  appEnabled: boolean;
  onToggleAppEnabled: () => void;
  updateAvailable?: boolean;
  onOpenExtensionUpdater?: () => void;
  isAdmin?: boolean;
  isExtensionMode?: boolean;
  pendingRequestCount?: number;
  userEmail?: string;
  panelStatusLabelEn?: string;
  panelStatusLabelBn?: string;
  panelStatusDetailEn?: string;
  panelStatusDetailBn?: string;
  panelStatusTone?: 'admin' | 'active' | 'pending' | 'expired' | 'demo';
  onSignOut?: () => void;
  audio?: AudioConfig;
  onAudioChange?: (next: AudioConfig) => void;
  onOpenAudioSettings?: () => void;
  aboveProfileBar?: ReactNode;
}

interface NavItemSpec {
  id: ActiveTab;
  label: string;
  compactLabel?: string;
  icon: LucideIcon;
  idleIconColor: string;
  activeBg: string;
  activeGlow: string;
}

export function ExtensionHeader({
  activeTab,
  onTabChange,
  lang,
  appVersion = BUILD_APP_VERSION,
  onLangChange,
  theme,
  onThemeToggle,
  profiles,
  activeProfileId,
  onSelectProfile,
  appEnabled,
  onToggleAppEnabled,
  updateAvailable = false,
  onOpenExtensionUpdater,
  isAdmin = false,
  isExtensionMode = false,
  pendingRequestCount = 0,
  userEmail = '',
  panelStatusLabelEn,
  panelStatusLabelBn,
  panelStatusDetailEn,
  panelStatusDetailBn,
  panelStatusTone,
  onSignOut,
  audio,
  onAudioChange,
  onOpenAudioSettings,
  aboveProfileBar,
}: ExtensionHeaderProps) {
  const t = COPY[lang];
  const cleanVersion = sanitizeSemver(appVersion, BUILD_APP_VERSION);
  const installedExtVersion = isExtensionMode ? getInstalledExtensionManifestVersion() : '';
  const displayVersion = installedExtVersion || cleanVersion;
  const liveBrand = formatBrandTitle(cleanVersion);
  const resolvedPanelTone = panelStatusTone || (isAdmin ? 'admin' : 'active');
  const resolvedPanelLabel =
    lang === 'en'
      ? panelStatusLabelEn || (isAdmin ? 'Admin Panel' : 'User Panel')
      : panelStatusLabelBn || (isAdmin ? 'অ্যাডমিন প্যানেল' : 'ইউজার প্যানেল');
  const resolvedPanelDetail =
    lang === 'en'
      ? panelStatusDetailEn || (isAdmin ? 'Active' : 'Logged In')
      : panelStatusDetailBn || (isAdmin ? 'সক্রিয়' : 'লগইন চালু');
  const prefersReducedMotion = useReducedMotion();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const soundMenuRef = useRef<HTMLDivElement | null>(null);
  const showInstallBtn = !isInstalled && (isInstallable || isIOS);
  const showUtilityBar = activeTab === 'run' || showInstallBtn;

  useEffect(() => {
    if (!soundMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (soundMenuRef.current && !soundMenuRef.current.contains(e.target as Node)) {
        setSoundMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSoundMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [soundMenuOpen]);

  const soundPct = audio ? Math.round(Math.max(0, Math.min(1, audio.volume)) * 100) : 80;
  const soundActive = Boolean(audio?.enabled && soundPct > 0);
  const SoundIcon = !soundActive ? VolumeX : soundPct < 50 ? Volume1 : Volume2;

  const setVolumePct = (pct: number) => {
    if (!audio || !onAudioChange) return;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    unlockAudioContext();
    onAudioChange({
      ...audio,
      enabled: clamped > 0,
      volume: clamped / 100,
    });
  };

  const toggleMasterSound = () => {
    if (!audio || !onAudioChange) return;
    unlockAudioContext();
    const nextEnabled = !soundActive;
    onAudioChange({
      ...audio,
      enabled: nextEnabled,
      volume: nextEnabled && audio.volume <= 0 ? 0.75 : audio.volume,
    });
  };

  const navIndicatorTransition = prefersReducedMotion
    ? {duration: 0.12}
    : {type: 'spring' as const, stiffness: 460, damping: 34};

  const navItems: NavItemSpec[] = [
    {
      id: 'subscription',
      label: isAdmin
        ? lang === 'en'
          ? 'Admin Dashboard'
          : 'অ্যাডমিন ড্যাশবোর্ড'
        : lang === 'en'
        ? 'My Subscription'
        : 'আমার সাবস্ক্রিপশন',
      compactLabel: isAdmin
        ? lang === 'en'
          ? 'Admin'
          : 'অ্যাডমিন'
        : lang === 'en'
        ? 'Plan'
        : 'সাবস্ক্রাইব',
      icon: Crown,
      idleIconColor: 'text-amber-600 dark:text-amber-400',
      activeBg:
        'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 dark:from-amber-400 dark:via-yellow-400 dark:to-orange-400',
      activeGlow: 'shadow-md shadow-amber-500/25 dark:shadow-amber-400/20',
    },
    {
      id: 'run',
      label: t.navRun,
      icon: PlayCircle,
      idleIconColor: 'text-emerald-600 dark:text-emerald-400',
      activeBg:
        'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-500 dark:via-teal-400 dark:to-emerald-400',
      activeGlow: 'shadow-md shadow-emerald-600/25 dark:shadow-emerald-500/20',
    },
    {
      id: 'profiles',
      label: t.navProfiles,
      icon: Users,
      idleIconColor: 'text-cyan-600 dark:text-cyan-400',
      activeBg:
        'bg-gradient-to-r from-cyan-600 via-sky-500 to-blue-500 dark:from-cyan-400 dark:via-sky-400 dark:to-blue-400',
      activeGlow: 'shadow-md shadow-cyan-600/25 dark:shadow-cyan-500/20',
    },
    {
      id: 'demo',
      label: t.navDemo,
      compactLabel: lang === 'en' ? 'Demo' : 'ডেমো',
      icon: FlaskConical,
      idleIconColor: 'text-violet-600 dark:text-violet-400',
      activeBg:
        'bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 dark:from-violet-400 dark:via-purple-400 dark:to-indigo-400',
      activeGlow: 'shadow-md shadow-violet-600/25 dark:shadow-violet-500/20',
    },
    {
      id: 'vault',
      label: t.navVault,
      icon: ShieldCheck,
      idleIconColor: 'text-indigo-600 dark:text-indigo-400',
      activeBg:
        'bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 dark:from-indigo-400 dark:via-sky-400 dark:to-cyan-400',
      activeGlow: 'shadow-md shadow-indigo-600/25 dark:shadow-indigo-500/20',
    },
    {
      id: 'analytics',
      label: t.navCharts,
      compactLabel: t.navCharts,
      icon: BarChart3,
      idleIconColor: 'text-sky-600 dark:text-sky-400',
      activeBg:
        'bg-gradient-to-r from-sky-600 via-cyan-600 to-emerald-500 dark:from-sky-400 dark:via-cyan-400 dark:to-emerald-400',
      activeGlow: 'shadow-md shadow-sky-600/25 dark:shadow-sky-500/20',
    },
    {
      id: 'settings',
      label: t.navSettings,
      icon: Settings,
      idleIconColor: 'text-teal-600 dark:text-teal-400',
      activeBg:
        'bg-gradient-to-r from-slate-800 via-slate-700 to-teal-700 dark:from-teal-400 dark:via-emerald-400 dark:to-cyan-400',
      activeGlow: 'shadow-md shadow-slate-700/20 dark:shadow-teal-500/20',
    },
  ];

  const isNavItemActive = (id: ActiveTab) =>
    activeTab === id ||
    (id === 'settings' && (activeTab === 'extension' || activeTab === 'android'));

  return (
    <>
      {/* 3-Zone Top Bar */}
      <header
        className={`sticky top-0 z-30 ${
          isExtensionMode
            ? 'bg-white dark:bg-[#070E17]'
            : 'bg-white/95 dark:bg-[#070E17]/95 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-3 md:gap-4 lg:gap-6 px-3 sm:px-4 md:px-6 h-14 lg:h-16">
          {/* Zone 1: Brand Title + Always-Visible Version Badge */}
          <button
            type="button"
            onClick={() => onTabChange('run')}
            title={liveBrand}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg cursor-pointer touch-manipulation"
          >
            <img
              src={extensionIconUrl}
              alt={liveBrand}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {APP_BASE_NAME}
            </span>
            <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums leading-none shrink-0">
              v{displayVersion}
            </span>
          </button>

          {/* Zone 2: Desktop 5-Menu Dock with Nested Radius Geometry & Spring Active Indicator */}
          <nav
            aria-label={lang === 'en' ? 'Primary navigation' : 'প্রধান মেনু'}
            className="hidden lg:flex items-center gap-1 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0B1524] p-1.5 shadow-inner shadow-slate-900/[0.03] dark:shadow-black/30"
          >
            {navItems.map((item) => {
              const active = isNavItemActive(item.id);
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative group inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] px-3 xl:px-3.5 py-2 text-[12.5px] xl:text-[13px] whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation transition-[color,background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-100 dark:focus-visible:ring-offset-[#0B1524] ${
                    active
                      ? 'text-white dark:text-slate-950 font-bold'
                      : 'text-slate-600 dark:text-slate-300 font-semibold hover:text-slate-950 dark:hover:text-white hover:bg-white/80 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="header-active-nav-desktop"
                      transition={navIndicatorTransition}
                      className={`absolute inset-0 rounded-[10px] ring-1 ring-inset ring-white/25 dark:ring-white/15 ${item.activeBg} ${item.activeGlow}`}
                    />
                  )}
                  {item.id === 'subscription' && isAdmin ? (
                    <AdminBrandLogo
                      size="xs"
                      className="relative z-10 transition-transform duration-150 group-hover:scale-105"
                    />
                  ) : (
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                        active ? 'text-white dark:text-slate-950' : item.idleIconColor
                      }`}
                    />
                  )}
                  <span className="relative z-10 leading-none">{item.label}</span>
                  {item.id === 'subscription' && isAdmin && pendingRequestCount > 0 && (
                    <span
                      className={`relative z-10 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${
                        active
                          ? 'bg-rose-600 text-white'
                          : 'bg-rose-500 text-white shadow-xs'
                      }`}
                    >
                      {pendingRequestCount > 99 ? '99+' : pendingRequestCount}
                    </span>
                  )}
                  {item.id === 'settings' && updateAvailable && (
                    <span
                      className={`relative z-10 h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-amber-200 dark:bg-slate-950' : 'bg-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3 (Title Bar Right): Logged-in Panel Status + Master Power Switch */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTabChange('subscription')}
              title={`${resolvedPanelLabel} · ${resolvedPanelDetail}${userEmail ? ` (${userEmail})` : ''}`}
              aria-label={`${resolvedPanelLabel}: ${resolvedPanelDetail}`}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 text-[10.5px] sm:text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 max-w-[148px] sm:max-w-[230px] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                resolvedPanelTone === 'admin'
                  ? 'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
                  : resolvedPanelTone === 'pending'
                  ? 'border-sky-500/45 bg-sky-500/12 text-sky-800 dark:text-sky-300 hover:bg-sky-500/20'
                  : resolvedPanelTone === 'expired'
                  ? 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-300 hover:bg-rose-500/20'
                  : resolvedPanelTone === 'demo'
                  ? 'border-violet-500/45 bg-violet-500/12 text-violet-800 dark:text-violet-300 hover:bg-violet-500/20'
                  : 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  resolvedPanelTone === 'admin'
                    ? 'bg-amber-500'
                    : resolvedPanelTone === 'pending'
                    ? 'bg-sky-500'
                    : resolvedPanelTone === 'expired'
                    ? 'bg-rose-500'
                    : resolvedPanelTone === 'demo'
                    ? 'bg-violet-500'
                    : 'bg-emerald-500'
                }`}
                aria-hidden="true"
              />
              <span className="truncate leading-none">{resolvedPanelLabel}</span>
              <span className="hidden sm:inline text-[10px] font-semibold opacity-80 truncate">
                · {resolvedPanelDetail}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={appEnabled}
              aria-label={
                lang === 'en'
                  ? 'Application master power switch'
                  : 'এ্যাপ্লিকেশন অন/অফ সুইচ'
              }
              onClick={onToggleAppEnabled}
              title={
                appEnabled
                  ? lang === 'en'
                    ? 'Application is ON — click to turn OFF'
                    : 'এ্যাপ্লিকেশন চালু আছে — বন্ধ করতে ক্লিক করুন'
                  : lang === 'en'
                  ? 'Application is OFF — click to turn ON'
                  : 'এ্যাপ্লিকেশন বন্ধ আছে — চালু করতে ক্লিক করুন'
              }
              className={`group inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                appEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 shadow-xs shadow-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 shadow-xs shadow-rose-500/10'
              }`}
            >
              <Power className="h-3 w-3 shrink-0" />
              <span className="leading-none">
                {appEnabled
                  ? lang === 'en'
                    ? 'ON'
                    : 'চালু'
                  : lang === 'en'
                  ? 'OFF'
                  : 'বন্ধ'}
              </span>
              <span
                className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors duration-200 ${
                  appEnabled ? 'bg-emerald-500' : 'bg-rose-500/70 dark:bg-rose-500/60'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    appEnabled ? 'translate-x-3' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* Dedicated Second Utility Action Bar (Update · Sound · Language · Theme · Logout) */}
        <div className="border-t border-slate-100/90 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0A1320]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between lg:justify-end gap-1.5 px-2.5 sm:px-4 md:px-6 py-1.5">
            {/* 1a. Direct Chrome Extension Button */}
            <button
              type="button"
              onClick={() => onTabChange('extension')}
              title={
                lang === 'en'
                  ? 'Open Chrome Extension download, setup & live updater'
                  : 'ক্রোম এক্সটেনশন ডাউনলোড, সেটাপ ও আপডেট সেন্টার খুলুন'
              }
              className={`relative inline-flex h-8 flex-1 sm:flex-initial items-center justify-center gap-1 rounded-lg border px-2 sm:px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
                activeTab === 'extension'
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/22 text-amber-800 dark:text-amber-300'
              }`}
            >
              <Puzzle className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'en' ? 'Extension' : 'এক্সটেনশন'}</span>
            </button>

            {/* 1b. Update Button */}
            {onOpenExtensionUpdater && (
              <button
                type="button"
                onClick={onOpenExtensionUpdater}
                title={
                  updateAvailable
                    ? lang === 'en'
                      ? 'New extension update available — click to update without removing'
                      : 'নতুন এক্সটেনশন আপডেট পাওয়া গেছে — রিমুভ ছাড়াই আপডেট করতে ক্লিক করুন'
                    : lang === 'en'
                    ? 'Update extension without removing from Chrome'
                    : 'রিমুভ না করেই এক্সটেনশন আপডেট করুন'
                }
                className={`relative inline-flex h-8 flex-1 sm:flex-initial items-center justify-center gap-1 rounded-lg border px-2 sm:px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
                  updateAvailable
                    ? 'border-amber-500/60 bg-amber-500/18 hover:bg-amber-500/28 text-amber-700 dark:text-amber-300'
                    : 'border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Update' : 'আপডেট'}</span>
                {updateAvailable && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}

            {/* 2. Sound ON/OFF & Volume Control Button + Popover */}
            {audio && onAudioChange && (
              <div ref={soundMenuRef} className="relative flex-1 sm:flex-initial shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setSoundMenuOpen((v) => !v);
                  }}
                  aria-expanded={soundMenuOpen}
                  aria-haspopup="dialog"
                  aria-label={
                    lang === 'en'
                      ? `Sound control (${soundActive ? `${soundPct}%` : 'Muted'})`
                      : `সাউন্ড কন্ট্রোল (${soundActive ? `${soundPct}%` : 'বন্ধ'})`
                  }
                  title={
                    lang === 'en'
                      ? `Sound ${soundActive ? `ON (${soundPct}%)` : 'OFF'} — click to adjust volume`
                      : `সাউন্ড ${soundActive ? `চালু (${soundPct}%)` : 'বন্ধ'} — সাউন্ড অন/অফ ও কমাতে-বাড়াতে ক্লিক করুন`
                  }
                  className={`inline-flex h-8 w-full sm:w-auto items-center justify-center gap-1 rounded-lg border px-2 sm:px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                    soundActive
                      ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <SoundIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums leading-none">
                    {soundActive ? `${soundPct}%` : lang === 'en' ? 'Off' : 'অফ'}
                  </span>
                </button>

                {soundMenuOpen && (
                  <div
                    role="dialog"
                    aria-label={lang === 'en' ? 'Sound Controls' : 'সাউন্ড কন্ট্রোল'}
                    className="absolute left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0 top-full mt-1.5 z-50 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1726] p-3 shadow-2xl shadow-slate-950/30"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <SoundIcon
                          className={`h-4 w-4 shrink-0 ${
                            soundActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-rose-500'
                          }`}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {lang === 'en' ? 'Sound Control' : 'সাউন্ড কন্ট্রোল'}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={soundActive}
                        onClick={toggleMasterSound}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          soundActive
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        <span>
                          {soundActive
                            ? lang === 'en'
                              ? 'ON'
                              : 'চালু'
                            : lang === 'en'
                            ? 'OFF'
                            : 'বন্ধ'}
                        </span>
                        <span
                          className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                            soundActive ? 'bg-emerald-500' : 'bg-rose-500/70'
                          }`}
                        >
                          <span
                            className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform ${
                              soundActive ? 'translate-x-3' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    <div className="mt-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {lang === 'en' ? 'Volume' : 'ভলিউম'}
                        </span>
                        <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                          {soundActive ? `${soundPct}%` : '0%'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVolumePct(soundActive ? soundPct - 10 : 0)}
                          aria-label={lang === 'en' ? 'Decrease volume' : 'সাউন্ড কমান'}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={soundActive ? soundPct : 0}
                          onChange={(e) => setVolumePct(Number(e.target.value))}
                          aria-label={lang === 'en' ? 'Volume slider' : 'ভলিউম স্লাইডার'}
                          className="w-full accent-cyan-500 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setVolumePct(soundActive ? soundPct + 10 : 25)}
                          aria-label={lang === 'en' ? 'Increase volume' : 'সাউন্ড বাড়ান'}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-5 gap-1 pt-0.5">
                        {[0, 25, 50, 75, 100].map((preset) => {
                          const isCurrent = (soundActive ? soundPct : 0) === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setVolumePct(preset)}
                              className={`rounded-md border py-1 text-[10px] font-bold tabular-nums transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'border-cyan-500 bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                                  : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {preset === 0 ? (lang === 'en' ? 'Off' : 'বন্ধ') : `${preset}%`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudioContext();
                          playAlertTone(
                            audio.slotAlert,
                            {...audio, enabled: true, volume: Math.max(0.1, audio.volume || 0.75)},
                            true
                          );
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{lang === 'en' ? 'Test Sound' : 'টেস্ট সাউন্ড'}</span>
                      </button>
                      {onOpenAudioSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            setSoundMenuOpen(false);
                            onOpenAudioSettings();
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>{lang === 'en' ? 'More' : 'আরও'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. Language (EN / বাং) Button */}
            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bn' : 'en')}
              title={
                lang === 'en'
                  ? 'Switch to বাংলা (BN)'
                  : 'Switch to English (EN)'
              }
              aria-label={
                lang === 'en'
                  ? 'Switch language to Bengali'
                  : 'Switch language to English'
              }
              className="inline-flex h-8 flex-1 sm:flex-initial min-w-[44px] items-center justify-center rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span className="leading-none">{lang === 'en' ? 'EN' : 'বাং'}</span>
            </button>

            {/* 4. Theme (Dark / Light) Button */}
            <button
              type="button"
              onClick={onThemeToggle}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="inline-flex h-8 flex-1 sm:flex-initial items-center justify-center gap-1 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2 sm:px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              )}
              <span className="leading-none">
                {theme === 'dark'
                  ? lang === 'en'
                    ? 'Light'
                    : 'লাইট'
                  : lang === 'en'
                  ? 'Dark'
                  : 'ডার্ক'}
              </span>
            </button>

            {/* 5. Logout / Lock Button */}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={
                  isExtensionMode
                    ? lang === 'en'
                      ? `Lock / Logout (${userEmail || 'Active'})`
                      : `লগআউট / লক (${userEmail || 'চালু'})`
                    : lang === 'en'
                    ? `Sign Out (${userEmail || 'Account'})`
                    : `লগআউট (${userEmail || 'অ্যাকাউন্ট'})`
                }
                aria-label={lang === 'en' ? 'Logout' : 'লগআউট'}
                className="inline-flex h-8 flex-1 sm:flex-initial items-center justify-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/10 hover:bg-rose-500/20 px-2 sm:px-2.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="leading-none">
                  {lang === 'en' ? 'Logout' : 'লগআউট'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile, Tablet & Extension Popup 7-Column Responsive Navigation Dock */}
        <div className="lg:hidden border-t border-slate-100/90 dark:border-slate-800/70">
          <div className="mx-auto max-w-7xl px-2 sm:px-4 md:px-6 py-2">
            <nav
              aria-label={lang === 'en' ? 'Navigation menu' : 'নেভিগেশন মেনু'}
              className="grid grid-cols-7 gap-0.5 sm:gap-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0B1524] p-1 sm:p-1.5 shadow-inner shadow-slate-900/[0.03] dark:shadow-black/30"
            >
              {navItems.map((item) => {
                const active = isNavItemActive(item.id);
                const Icon = item.icon;
                const hasUpdateDot = item.id === 'settings' && updateAvailable;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative group flex min-h-[48px] sm:min-h-[44px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-[10px] px-0.5 sm:px-2 py-1.5 sm:py-2 text-[10px] sm:text-[12px] whitespace-nowrap cursor-pointer select-none touch-manipulation transition-[color,background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-100 dark:focus-visible:ring-offset-[#0B1524] ${
                      active
                        ? 'text-white dark:text-slate-950 font-bold'
                        : 'text-slate-600 dark:text-slate-300 font-semibold hover:text-slate-950 dark:hover:text-white hover:bg-white/80 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="header-active-nav-mobile"
                        transition={navIndicatorTransition}
                        className={`absolute inset-0 rounded-[10px] ring-1 ring-inset ring-white/25 dark:ring-white/15 ${item.activeBg} ${item.activeGlow}`}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center justify-center shrink-0">
                      {item.id === 'subscription' && isAdmin ? (
                        <AdminBrandLogo
                          size="xs"
                          className="h-[18px] w-[18px] sm:h-4 sm:w-4 transition-transform duration-150 group-hover:scale-105"
                        />
                      ) : (
                        <Icon
                          className={`h-[18px] w-[18px] sm:h-4 sm:w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                            active ? 'text-white dark:text-slate-950' : item.idleIconColor
                          }`}
                        />
                      )}
                      {item.id === 'subscription' && isAdmin && pendingRequestCount > 0 && (
                        <span
                          className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] h-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white ring-2 ring-slate-100 dark:ring-[#0B1524] tabular-nums"
                        >
                          {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                        </span>
                      )}
                      {hasUpdateDot && (
                        <span
                          className={`sm:hidden absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full ring-2 ${
                            active
                              ? 'bg-amber-200 ring-slate-800/40 dark:bg-slate-950 dark:ring-teal-300/60'
                              : 'bg-amber-500 ring-slate-100 dark:ring-[#0B1524]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="relative z-10 leading-tight tracking-[0.01em] truncate max-w-full">
                      {item.compactLabel ? (
                        <>
                          <span className="sm:hidden">{item.compactLabel}</span>
                          <span className="hidden sm:inline">{item.label}</span>
                        </>
                      ) : (
                        item.label
                      )}
                    </span>
                    {hasUpdateDot && (
                      <span
                        className={`hidden sm:inline-block relative z-10 h-1.5 w-1.5 rounded-full shrink-0 ${
                          active ? 'bg-amber-200 dark:bg-slate-950' : 'bg-amber-500'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Crisp Subtle Hairline Divider */}
        <div
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-300/80 dark:via-slate-700/80 to-transparent"
          aria-hidden="true"
        />
      </header>

      {/* Live IVAC Tab Step-by-Step Tracker directly ABOVE the Profile Dropdown Tab bar */}
      {aboveProfileBar}

      {/* Workspace Utility Toolbar — only shown when Run profile selector or PWA install is visible */}
      {showUtilityBar && (
        <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-100/70 dark:bg-[#0A1320]">
          <div
            className={`mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 md:px-6 py-2.5 ${
              activeTab === 'run' ? 'justify-between' : 'justify-end'
            }`}
          >
            {/* Active Profile Quick Select — strictly real profiles only in Run menu */}
            {activeTab === 'run' && (() => {
              const realHeaderProfiles = profiles.filter(
                (p) => !p.isDemo && p.id !== DEMO_PROFILE_ID
              );
              if (realHeaderProfiles.length === 0) {
                return (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {lang === 'en'
                        ? 'No real profiles yet — add one in Profiles tab'
                        : 'কোনো প্রোফাইল নেই — প্রোফাইল মেনু থেকে যোগ করুন'}
                    </span>
                  </div>
                );
              }
              const currentHeaderValue = realHeaderProfiles.some((p) => p.id === activeProfileId)
                ? activeProfileId
                : realHeaderProfiles[0].id;
              return (
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {t.profile}
                  </span>
                  <select
                    value={currentHeaderValue}
                    onChange={(e) => onSelectProfile(e.target.value)}
                    aria-label={t.profile}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] px-3 py-1.5 text-xs md:text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none max-w-[220px] truncate"
                  >
                    {realHeaderProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.applicantName &&
                        p.label.toLowerCase().includes(p.applicantName.trim().toLowerCase())
                          ? p.label
                          : `${p.label} — ${p.applicantName || p.missionId}`}
                      </option>
                    ))}
                  </select>
                  <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    · {realHeaderProfiles.length}{' '}
                    {lang === 'en'
                      ? realHeaderProfiles.length === 1
                        ? 'profile'
                        : 'profiles'
                      : 'টি প্রোফাইল'}
                  </span>
                </div>
              );
            })()}

            {/* In-App PWA Install Button */}
            {showInstallBtn && (
              <div className="flex items-center gap-2">
                {isInstallable && (
                  <button
                    type="button"
                    onClick={install}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>{t.installApp}</span>
                  </button>
                )}
                {!isInstallable && isIOS && (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>{t.installApp}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'Install on iPhone / iPad' : 'iPhone / iPad এ ইনস্টল করুন'}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'en'
                ? '1. Tap the Share button in Safari toolbar. 2. Scroll down and tap Add to Home Screen.'
                : '১. Safari টুলবারে Share বাটনে ট্যাপ করুন। ২. নিচে স্ক্রোল করে Add to Home Screen নির্বাচন করুন।'}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-500 cursor-pointer"
            >
              {lang === 'en' ? 'Close' : 'বন্ধ করুন'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
