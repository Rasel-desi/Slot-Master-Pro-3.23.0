import {
  ArrowUpCircle,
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
import {COPY} from '../data/i18n';
import type {ActiveTab, Language, ProfileSettings, ThemeMode} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useState, type WheelEvent} from 'react';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';

interface ExtensionHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  lang: Language;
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
}

export function ExtensionHeader({
  activeTab,
  onTabChange,
  lang,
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
}: ExtensionHeaderProps) {
  const t = COPY[lang];
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const showInstallBtn = !isInstalled && (isInstallable || isIOS);
  const showUtilityBar = activeTab === 'run' || showInstallBtn;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: LucideIcon;
    iconColor: string;
  }[] = [
    {id: 'run', label: t.navRun, icon: PlayCircle, iconColor: 'text-emerald-500 dark:text-emerald-400'},
    {id: 'profiles', label: t.navProfiles, icon: Users, iconColor: 'text-cyan-600 dark:text-cyan-400'},
    {id: 'vault', label: t.navVault, icon: ShieldCheck, iconColor: 'text-sky-600 dark:text-sky-400'},
    {id: 'settings', label: t.navSettings, icon: Settings, iconColor: 'text-teal-600 dark:text-teal-400'},
  ];

  const handleNavWheel = (e: WheelEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    <>
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#070E17]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 md:gap-3 lg:gap-5 px-4 md:px-6 h-16">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => onTabChange('run')}
            className="flex items-center gap-2 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg cursor-pointer"
          >
            <img
              src={extensionIconUrl}
              alt="Slot Master Pro 3.26.0"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {t.brand}
            </span>
          </button>

          {/* Zone 2: Rounded Animated Multi-Color Border Navigation Rail */}
          <nav
            aria-label={lang === 'en' ? 'Primary navigation' : 'প্রধান মেনু'}
            onWheel={handleNavWheel}
            className="hidden lg:flex items-center gap-1.5 min-w-0 max-w-full overflow-x-auto nav-menu-scrollbar rounded-full bg-slate-100/85 dark:bg-[#0B1524]/90 p-1.5 nav-rail-animated shadow-xs"
          >
            {navItems.map((item) => {
              const active =
                activeTab === item.id ||
                (item.id === 'settings' && (activeTab === 'extension' || activeTab === 'android'));
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`nav-item-animated group inline-flex items-center gap-1.5 rounded-full px-3 xl:px-3.5 py-1.5 text-xs xl:text-[13px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    active
                      ? 'nav-item-active bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 dark:from-emerald-400 dark:via-teal-400 dark:to-cyan-400 text-white dark:text-slate-950 font-bold'
                      : 'bg-white/75 dark:bg-[#0B1626]/85 text-slate-700 dark:text-slate-200 font-medium hover:bg-emerald-50 dark:hover:bg-emerald-500/20 hover:text-emerald-950 dark:hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-115 ${
                      active ? 'text-white dark:text-slate-950' : item.iconColor
                    }`}
                  />
                  <span className="leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Update Badge (when available) + App ON/OFF Switch + Language (EN/বাং) + Theme Toggle */}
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
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2 text-[11px] font-bold text-amber-700 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Update' : 'আপডেট'}</span>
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
              className={`group inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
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

            {/* EN / বাংলা Segmented Toggle */}
            <div
              role="group"
              aria-label={lang === 'en' ? 'Language selector' : 'ভাষা নির্বাচন'}
              className="inline-flex h-8 items-center rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1B2B] p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`h-full px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onLangChange('bn')}
                className={`h-full px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'bn'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                বাং
              </button>
            </div>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onThemeToggle}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0F1B2B] px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
          </div>
        </div>

        {/* Compact & Extension Navigation Row with Visible Horizontal Scrollbar */}
        <nav
          aria-label={lang === 'en' ? 'Navigation menu' : 'নেভিগেশন মেনু'}
          onWheel={handleNavWheel}
          className="flex lg:hidden items-center justify-start gap-2 overflow-x-scroll nav-menu-scrollbar px-3 pt-2 pb-2 border-t border-slate-100 dark:border-slate-800/70"
        >
          {navItems.map((item) => {
            const active =
              activeTab === item.id ||
              (item.id === 'settings' && (activeTab === 'extension' || activeTab === 'android'));
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`nav-item-animated inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  active
                    ? 'nav-item-active bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 dark:from-emerald-400 dark:via-teal-400 dark:to-cyan-400 text-white dark:text-slate-950 font-bold'
                    : 'bg-white/80 dark:bg-[#0B1626]/85 text-slate-700 dark:text-slate-200 font-medium hover:bg-emerald-50 dark:hover:bg-emerald-500/20 hover:text-emerald-950 dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-white dark:text-slate-950' : item.iconColor
                  }`}
                />
                <span className="leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Animated multi-color bottom accent line for header */}
        <div className="h-[1.5px] w-full header-border-flow" aria-hidden="true" />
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
