import {
  Bell,
  BellOff,
  FileLock2,
  Settings,
  Siren,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Webhook,
} from 'lucide-react';
import type {
  AudioConfig,
  Language,
  ProfileSettings,
  WebhookConfig,
} from '../types';
import {hasActiveWebhookChannel} from '../utils/webhook';
import {
  startPaymentEmergencySiren,
  stopPaymentEmergencySiren,
  triggerNotification,
} from '../utils/audio';
import {SessionCookiesCard} from './SessionCookiesCard';
import {BUILD_APP_VERSION, formatBrandTitle} from '../utils/appVersion';

interface SettingsPanelProps {
  lang: Language;
  appVersion?: string;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  audio: AudioConfig;
  onAudioChange: (next: AudioConfig) => void;
  sirenActive: boolean;
  onStopSiren: () => void;
  onOpenAudioSettings: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
  webhook: WebhookConfig;
  onWebhookChange: (next: WebhookConfig) => void;
  onOpenWebhookSettings: () => void;
  onOpenBackup: () => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error' | 'payment',
    en: string,
    bn: string
  ) => void;
}

export function SettingsPanel({
  lang,
  appVersion = BUILD_APP_VERSION,
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  audio,
  onAudioChange,
  sirenActive,
  onStopSiren,
  onOpenAudioSettings,
  notificationPermission,
  onRequestNotifications,
  webhook,
  onWebhookChange,
  onOpenWebhookSettings,
  onOpenBackup,
  onLog,
}: SettingsPanelProps) {
  const liveBrand = formatBrandTitle(appVersion);
  const webhookActive = hasActiveWebhookChannel(webhook);
  const tgConfigured = Boolean(webhook.telegram.botToken.trim() && webhook.telegram.chatId.trim());
  const dcConfigured = Boolean(webhook.discord.webhookUrl.trim());
  const alertsActive = audio.browserNotifications && notificationPermission === 'granted';
  const emergencySirenOn = audio.emergencySirenOnSlotFound !== false;

  const handleToggleBrowserNotifications = () => {
    if (notificationPermission !== 'granted') {
      onRequestNotifications();
      return;
    }
    const next = !audio.browserNotifications;
    onAudioChange({...audio, browserNotifications: next});
    if (next) {
      triggerNotification(
        liveBrand,
        lang === 'en' ? 'Desktop notifications enabled!' : 'ডেস্কটপ নোটিফিকেশন চালু হয়েছে!',
        true
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
            <Settings className="h-6 w-6 text-emerald-500" />
            <span>{lang === 'en' ? 'General Settings & Alerts' : 'জেনারেল সেটিংস ও অ্যালার্ট'}</span>
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? 'Manage audio alerts & payment emergency siren, desktop notifications, webhooks, encrypted backups, and session cookies.'
              : 'ভলিউম ও পেমেন্ট ইমারজেন্সি সাইরেন, ডেস্কটপ নোটিফিকেশন, ওয়েবহুক, এনক্রিপ্টেড ব্যাকআপ এবং সেশন কুকি এখান থেকেই নিয়ন্ত্রণ করুন।'}
          </p>
        </div>
      </div>

      {/* Symmetrical 2x2 Primary Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 1. Volume, Audio Alerts & Payment Emergency Siren */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                {audio.enabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                <span>{lang === 'en' ? 'Volume & Emergency Siren' : 'ভলিউম ও ইমারজেন্সি সাইরেন'}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audio.enabled}
                aria-label={lang === 'en' ? 'Toggle sound' : 'সাউন্ড চালু বা বন্ধ করুন'}
                onClick={() => onAudioChange({...audio, enabled: !audio.enabled})}
                className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  audio.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    audio.enabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Plays a continuous loud Emergency Siren when an appointment slot is found so you can pay immediately.'
                : 'স্লট পাওয়া মাত্রই পেমেন্ট করার জন্য টানা উচ্চ শব্দে ইমারজেন্সি সাইরেন বাজবে যাতে দ্রুত পেমেন্ট করতে পারেন।'}
            </p>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-3 py-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
                {lang === 'en' ? 'Volume' : 'ভলিউম'}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.enabled ? audio.volume : 0}
                aria-label={lang === 'en' ? 'Alert volume' : 'ভলিউম'}
                onChange={(e) => {
                  const vol = parseFloat(e.target.value);
                  onAudioChange({...audio, enabled: vol > 0, volume: vol});
                }}
                className="flex-1 accent-emerald-500 cursor-pointer"
              />
              <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 w-9 text-right">
                {Math.round((audio.enabled ? audio.volume : 0) * 100)}%
              </span>
            </div>

            {/* Emergency Siren on Slot Found Toggle */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] dark:bg-rose-950/25 px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-200 min-w-0">
                <Siren className={`h-4 w-4 shrink-0 text-rose-500 ${sirenActive ? 'animate-pulse' : ''}`} />
                <span className="truncate">
                  {lang === 'en'
                    ? 'Payment Emergency Siren on Slot Found'
                    : 'স্লট পেলে পেমেন্ট ইমারজেন্সি সাইরেন'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emergencySirenOn}
                onClick={() =>
                  onAudioChange({
                    ...audio,
                    emergencySirenOnSlotFound: !emergencySirenOn,
                  })
                }
                className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  emergencySirenOn ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    emergencySirenOn ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenAudioSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Customize Alert Tones' : 'অ্যালার্ট সাউন্ড সেটিংস'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (sirenActive) {
                  stopPaymentEmergencySiren();
                  onStopSiren();
                } else {
                  startPaymentEmergencySiren(audio, true, 12_000);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                sirenActive
                  ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse'
                  : 'border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300'
              }`}
            >
              <Siren className="h-3.5 w-3.5" />
              <span>
                {sirenActive
                  ? lang === 'en'
                    ? 'Stop Siren'
                    : 'সাইরেন বন্ধ করুন'
                  : lang === 'en'
                  ? 'Test Siren'
                  : 'সাইরেন টেস্ট'}
              </span>
            </button>
          </div>
        </section>

        {/* 2. Desktop Notifications */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                {alertsActive ? (
                  <Bell className="h-4 w-4 text-emerald-500" />
                ) : (
                  <BellOff className="h-4 w-4 text-slate-400" />
                )}
                <span>{lang === 'en' ? 'Desktop Notifications' : 'ডেস্কটপ নোটিফিকেশন'}</span>
              </div>
              <span
                className={`text-[11px] font-semibold ${
                  alertsActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : notificationPermission === 'denied'
                    ? 'text-rose-500'
                    : 'text-slate-400'
                }`}
              >
                {alertsActive
                  ? lang === 'en'
                    ? 'Enabled'
                    : 'চালু'
                  : notificationPermission === 'denied'
                  ? lang === 'en'
                    ? 'Blocked'
                    : 'ব্লক করা'
                  : lang === 'en'
                  ? 'Off'
                  : 'বন্ধ'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Receive instant browser popup alerts even when working in another tab as soon as an OTP arrives or a slot is secured.'
                : 'অন্য ট্যাবে কাজ করার সময়ও OTP এলে বা স্লট পাওয়ার সাথে সাথে ব্রাউজারে তাৎক্ষণিক পপআপ নোটিফিকেশন পান।'}
            </p>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 pt-0.5">
              {lang === 'en' ? 'Browser Permission:' : 'ব্রাউজার পারমিশন:'}{' '}
              <span className="font-semibold uppercase">{notificationPermission}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleToggleBrowserNotifications}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                alertsActive
                  ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
              }`}
            >
              {alertsActive ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              <span>
                {alertsActive
                  ? lang === 'en'
                    ? 'Disable Alerts'
                    : 'নোটিফিকেশন বন্ধ করুন'
                  : lang === 'en'
                  ? 'Enable Desktop Alerts'
                  : 'নোটিফিকেশন চালু করুন'}
              </span>
            </button>
            {alertsActive && (
              <button
                type="button"
                onClick={() =>
                  triggerNotification(
                    liveBrand,
                    lang === 'en'
                      ? 'Test notification delivered successfully!'
                      : 'টেস্ট নোটিফিকেশন সফলভাবে কাজ করছে!',
                    true
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span>{lang === 'en' ? 'Test Alert' : 'টেস্ট করুন'}</span>
              </button>
            )}
          </div>
        </section>

        {/* 3. Notification Webhooks (Telegram & Discord) */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                <Webhook className="h-4 w-4 text-cyan-500" />
                <span>
                  {lang === 'en'
                    ? 'Notification Hooks (Telegram & Discord)'
                    : 'নোটিফিকেশন হুক (Telegram ও Discord)'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={webhook.enabled}
                aria-label={lang === 'en' ? 'Toggle webhooks' : 'ওয়েবহুক চালু বা বন্ধ করুন'}
                onClick={() => onWebhookChange({...webhook, enabled: !webhook.enabled})}
                className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  webhook.enabled ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    webhook.enabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Automatically forward slot found and booking confirmed alerts to your Telegram bot or Discord channel.'
                : 'স্লট পাওয়া ও বুকিং কনফার্ম হওয়ার সাথে সাথে Telegram বট বা Discord চ্যানেলে অটো-নোটিফিকেশন পাঠান।'}
            </p>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 space-y-1 pt-1">
              <div>
                Status:{' '}
                <span
                  className={
                    webhookActive
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }
                >
                  {webhookActive
                    ? lang === 'en'
                      ? 'Active'
                      : 'চালু'
                    : lang === 'en'
                    ? 'Inactive'
                    : 'বন্ধ'}
                </span>
              </div>
              <div>
                Telegram:{' '}
                {tgConfigured
                  ? webhook.telegram.enabled
                    ? 'Enabled'
                    : 'Paused'
                  : 'Not configured'}{' '}
                · Discord:{' '}
                {dcConfigured
                  ? webhook.discord.enabled
                    ? 'Enabled'
                    : 'Paused'
                  : 'Not configured'}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenWebhookSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
            >
              <Webhook className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Configure Webhooks' : 'ওয়েবহুক সেটিংস'}</span>
            </button>
          </div>
        </section>

        {/* 4. Encrypted JSON Backup */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                <FileLock2 className="h-4 w-4 text-emerald-500" />
                <span>{lang === 'en' ? 'Encrypted JSON Backup' : 'এনক্রিপ্টেড JSON ব্যাকআপ'}</span>
              </div>
              <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                AES-256-GCM
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Export all profile settings, credentials metadata, webhooks, and preferences into a password-protected encrypted JSON file or verify existing backups.'
                : 'সব প্রোফাইল সেটিংস, ক্রেডেনশিয়াল মেটাডেটা, ওয়েবহুক ও অ্যাপ সেটিংস পাসওয়ার্ড-সুরক্ষিত এনক্রিপ্টেড JSON ফাইলে এক্সপোর্ট বা যাচাই করুন।'}
            </p>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 pt-0.5">
              {lang === 'en'
                ? `Ready to protect ${profiles.length} profile(s), webhooks & preferences`
                : `${profiles.length}টি প্রোফাইল, ওয়েবহুক ও সেটিংস ব্যাকআপের জন্য প্রস্তুত`}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onOpenBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <FileLock2 className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Export / Verify Backup' : 'ব্যাকআপ এক্সপোর্ট / যাচাই'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Session Cookies Panel (moved cleanly from Vault into Settings) */}
      <SessionCookiesCard
        lang={lang}
        profiles={profiles}
        activeProfile={activeProfile}
        onSelectProfile={onSelectProfile}
        onUpdateProfile={onUpdateProfile}
        onLog={onLog}
      />
    </div>
  );
}
