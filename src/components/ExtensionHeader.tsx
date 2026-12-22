import {
  ArrowUpCircle,
  Crown,
  Languages,
  LogOut,
  Moon,
  Power,
  Sun,
  Smartphone,
  PlayCircle,
  Users,
  ShieldCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';
import {COPY} from '../data/i18n';
import type {ActiveTab, Language, ProfileSettings, ThemeMode} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useState} from 'react';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';
import {BUILD_APP_VERSION, formatBrandTitle} from '../utils/appVersion';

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
  onSignOut?: () => void;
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
  onSignOut,
}: ExtensionHeaderProps) {
  const t = COPY[lang];
  const liveBrand = formatBrandTitle(appVersion);
  const prefersReducedMotion = useReducedMotion();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const showInstallBtn = !isInstalled && (isInstallable || isIOS);
  const showUtilityBar = activeTab === 'run' || showInstallBtn;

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
      id: 'vault',
      label: t.navVault,
      icon: ShieldCheck,
      idleIconColor: 'text-indigo-600 dark:text-indigo-400',
      activeBg:
        'bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 dark:from-indigo-400 dark:via-sky-400 dark:to-cyan-400',
      activeGlow: 'shadow-md shadow-indigo-600/25 dark:shadow-indigo-500/20',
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
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => onTabChange('run')}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg cursor-pointer touch-manipulation"
          >
            <img
              src={extensionIconUrl}
              alt={liveBrand}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {liveBrand}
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
                  <Icon
                    className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                      active ? 'text-white dark:text-slate-950' : item.idleIconColor
                    }`}
                  />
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

          {/* Zone 3: Update Action (when available) + App ON/OFF Switch + Language (EN/বাং) + Theme Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            {updateAvailable && onOpenExtensionUpdater && (
              <button
                type="button"
                onClick={onOpenExtensionUpdater}
                title={
                  lang === 'en'
                    ? 'New extension update available — click to update'
                    : 'নতুন এক্সটেনশন আপডেট পাওয়া গেছে — আপডেট করতে ক্লিক করুন'
                }
                className="inline-flex h-9 sm:h-8 items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2 text-[11px] font-bold text-amber-700 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
              >
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {lang === 'en' ? 'Update' : 'আপডেট'}
                </span>
              </button>
            )}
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
              className={`group inline-flex h-9 sm:h-8 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                appEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 shadow-xs shadow-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 shadow-xs shadow-rose-500/10'
              }`}
            >
              <Power className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline leading-none">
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

            {/* EN / বাংলা Single Toggle Button */}
            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bn' : 'en')}
              title={
                lang === 'en'
                  ? 'Switch language to বাংলা (BN)'
                  : 'ভাষা English (EN)-এ পরিবর্তন করুন'
              }
              aria-label={
                lang === 'en'
                  ? 'Switch language to Bengali'
                  : 'Switch language to English'
              }
              className="inline-flex h-9 sm:h-8 items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1B2B] px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="inline-flex items-center gap-1 leading-none">
                <span
                  className={
                    lang === 'en'
                      ? 'text-emerald-600 dark:text-emerald-400 font-extrabold'
                      : 'text-slate-400 dark:text-slate-500 font-medium'
                  }
                >
                  EN
                </span>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                <span
                  className={
                    lang === 'bn'
                      ? 'text-emerald-600 dark:text-emerald-400 font-extrabold'
                      : 'text-slate-400 dark:text-slate-500 font-medium'
                  }
                >
                  বাং
                </span>
              </span>
            </button>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onThemeToggle}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="inline-flex h-9 w-9 sm:h-8 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1B2B] sm:px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              )}
              <span className="hidden 2xl:inline leading-none">
                {theme === 'dark' ? t.lightMode : t.darkMode}
              </span>
            </button>

            {/* Fixed Top-Right Logout Button (Always in the same exact spot on every panel) */}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={
                  isExtensionMode
                    ? lang === 'en'
                      ? `Lock Extension (${userEmail || 'Active'})`
                      : `এক্সটেনশন লক করুন (${userEmail || 'চালু'})`
                    : lang === 'en'
                    ? `Sign Out (${userEmail || 'Account'})`
                    : `লগআউট (${userEmail || 'অ্যাকাউন্ট'})`
                }
                aria-label={
                  isExtensionMode
                    ? lang === 'en'
                      ? 'Lock Extension'
                      : 'এক্সটেনশন লক করুন'
                    : lang === 'en'
                    ? 'Sign Out'
                    : 'লগআউট'
                }
                className="inline-flex h-9 sm:h-8 items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline leading-none">
                  {isExtensionMode
                    ? lang === 'en'
                      ? 'Lock'
                      : 'লক'
                    : lang === 'en'
                    ? 'Logout'
                    : 'লগআউট'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile, Tablet & Extension Popup 5-Column Responsive Navigation Dock */}
        <div className="lg:hidden border-t border-slate-100/90 dark:border-slate-800/70">
          <div className="mx-auto max-w-7xl px-2.5 sm:px-4 md:px-6 py-2">
            <nav
              aria-label={lang === 'en' ? 'Navigation menu' : 'নেভিগেশন মেনু'}
              className="grid grid-cols-5 gap-1 sm:gap-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0B1524] p-1 sm:p-1.5 shadow-inner shadow-slate-900/[0.03] dark:shadow-black/30"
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
                    className={`relative group flex min-h-[48px] sm:min-h-[44px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-[10px] px-1 sm:px-2.5 py-1.5 sm:py-2 text-[10.5px] sm:text-[12.5px] whitespace-nowrap cursor-pointer select-none touch-manipulation transition-[color,background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-100 dark:focus-visible:ring-offset-[#0B1524] ${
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
                      <Icon
                        className={`h-[18px] w-[18px] sm:h-4 sm:w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                          active ? 'text-white dark:text-slate-950' : item.idleIconColor
                        }`}
                      />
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

      {/* Workspace Utility Toolbar — only shown when Run profile selector or PWA install is visible */}
      {showUtilityBar && (
        <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-100/70 dark:bg-[#0A1320]">
          <div
            className={`mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 md:px-6 py-2.5 ${
              activeTab === 'run' ? 'justify-between' : 'justify-end'
            }`}
          >
            {/* Active Profile Quick Select — strictly shown only in Run menu */}
            {activeTab === 'run' && (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {t.profile}
                </span>
                <select
                  value={activeProfileId}
                  onChange={(e) => onSelectProfile(e.target.value)}
                  aria-label={t.profile}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] px-3 py-1.5 text-xs md:text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none max-w-[220px] truncate"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.applicantName &&
                      p.label.toLowerCase().includes(p.applicantName.trim().toLowerCase())
                        ? p.label
                        : `${p.label} — ${p.applicantName || p.missionId}`}
                    </option>
                  ))}
                </select>
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  · {profiles.length}{' '}
                  {lang === 'en'
                    ? profiles.length === 1
                      ? 'profile'
                      : 'profiles'
                    : 'টি প্রোফাইল'}
                </span>
              </div>
            )}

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
