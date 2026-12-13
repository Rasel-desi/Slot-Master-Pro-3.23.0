import {Download, Moon, Bell, BellOff, Sun, Volume2, VolumeX, Smartphone, SlidersHorizontal, Webhook} from 'lucide-react';
import {COPY} from '../data/i18n';
import type {ActiveTab, AudioConfig, Language, ProfileSettings, ThemeMode} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useState} from 'react';

interface ExtensionHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  lang: Language;
  onLangChange: (lang: Language) => void;
  theme: ThemeMode;
  onThemeToggle: () => void;
  audio: AudioConfig;
  onAudioChange: (next: AudioConfig) => void;
  onOpenAudioSettings: () => void;
  webhookEnabled: boolean;
  onOpenWebhookSettings: () => void;
  onRequestNotifications: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  profiles: ProfileSettings[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onExportExtension: () => void;
}

export function ExtensionHeader({
  activeTab,
  onTabChange,
  lang,
  onLangChange,
  theme,
  onThemeToggle,
  audio,
  onAudioChange,
  onOpenAudioSettings,
  webhookEnabled,
  onOpenWebhookSettings,
  onRequestNotifications,
  notificationPermission,
  profiles,
  activeProfileId,
  onSelectProfile,
  onExportExtension,
}: ExtensionHeaderProps) {
  const t = COPY[lang];
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const navItems: {id: ActiveTab; label: string}[] = [
    {id: 'run', label: t.navRun},
    {id: 'profiles', label: t.navProfiles},
    {id: 'vault', label: t.navVault},
    {id: 'android', label: t.navAndroid},
    {id: 'extension', label: t.navExtension},
  ];

  return (
    <>
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#070E17]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 md:gap-8 px-4 md:px-6 h-16">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => onTabChange('run')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
          >
            <img
              src="/src/assets/images/ivac_extension_icon_1797159605518.jpg"
              alt="Slot Master Pro 3.26.0"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
            <span className="text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {t.brand}
            </span>
          </button>

          {/* Zone 2: Single-line text navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded ${
                    active
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-emerald-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={onExportExtension}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 py-2 text-xs md:text-sm font-semibold text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{t.exportZip}</span>
          </button>
        </div>

        {/* Mobile compact nav row */}
        <nav className="flex md:hidden items-center gap-1 overflow-x-auto px-3 pb-2 border-t border-slate-100 dark:border-slate-800/70 pt-2">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Workspace Utility Toolbar (below header) */}
      <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-100/70 dark:bg-[#0A1320]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-2.5">
          {/* Active Profile Quick Select */}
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
                  {p.label} — {p.applicantName || p.missionId}
                </option>
              ))}
            </select>
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {profiles.length} {lang === 'en' ? (profiles.length === 1 ? 'profile' : 'profiles') : 'টি প্রোফাইল'}
            </span>
          </div>

          {/* Right Utilities: EN/BN, Theme, Sound + Volume, Alerts, PWA Install */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Sound Toggle & Volume */}
            <div className="flex items-center gap-2 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2.5 py-1">
              <button
                type="button"
                onClick={() => onAudioChange({...audio, enabled: !audio.enabled})}
                className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  audio.enabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                title={audio.enabled ? t.soundOn : t.soundOff}
              >
                {audio.enabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden lg:inline">{audio.enabled ? t.soundOn : t.soundOff}</span>
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.enabled ? audio.volume : 0}
                aria-label={t.volume}
                onChange={(e) => {
                  const vol = parseFloat(e.target.value);
                  onAudioChange({...audio, enabled: vol > 0, volume: vol});
                }}
                className="w-16 md:w-20 accent-emerald-500 cursor-pointer"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-7 text-right">
                {Math.round((audio.enabled ? audio.volume : 0) * 100)}%
              </span>
              <button
                type="button"
                onClick={onOpenAudioSettings}
                className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title={lang === 'en' ? 'Audio Alert Settings' : 'অডিও অ্যালার্ট সেটিংস'}
                aria-label={lang === 'en' ? 'Audio Alert Settings' : 'অডিও অ্যালার্ট সেটিংস'}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Notification Permission Toggle */}
            <button
              type="button"
              onClick={onRequestNotifications}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                audio.browserNotifications && notificationPermission === 'granted'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title={t.notifications}
            >
              {audio.browserNotifications && notificationPermission === 'granted' ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{t.notifications}</span>
            </button>

            {/* Webhook Settings Button (Telegram / Discord) */}
            <button
              type="button"
              onClick={onOpenWebhookSettings}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                webhookEnabled
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title={
                lang === 'en'
                  ? 'Telegram & Discord Webhook Settings'
                  : 'Telegram ও Discord ওয়েবহুক সেটিংস'
              }
            >
              <Webhook className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {lang === 'en' ? 'Webhooks' : 'ওয়েবহুক'}
              </span>
            </button>

            {/* EN / বাংলা Segmented Toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] p-0.5">
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
              <span className="hidden sm:inline">{theme === 'dark' ? t.lightMode : t.darkMode}</span>
            </button>

            {/* In-App PWA Install Button */}
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>{t.installApp}</span>
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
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
        </div>
      </div>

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
