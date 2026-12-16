import {
  AlertCircle,
  ArrowUpCircle,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileLock2,
  FolderSync,
  Globe,
  Loader2,
  Moon,
  Power,
  Puzzle,
  RefreshCw,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tag,
  Volume2,
  VolumeX,
  Webhook,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {
  AudioConfig,
  Language,
  ProfileSettings,
  ScheduleConfig,
  ThemeMode,
  WebhookConfig,
} from '../types';
import {hasActiveWebhookChannel} from '../utils/webhook';
import {triggerNotification} from '../utils/audio';
import {
  getInstalledExtensionBuildId,
  isChromeExtension,
  isChromeExtensionToolbarPopup,
  openChromeExtensionsPage,
  openPersistentExtensionWindow,
  reloadChromeExtension,
} from '../utils/extRuntime';
import {
  clearRememberedExtensionDir,
  isDirectFolderUpdateSupported,
  loadRememberedExtensionDir,
  performDirectFolderUpdate,
  type DirectUpdateProgress,
  type ExtensionUpdateInfo,
} from '../utils/extUpdater';
import {ScheduleTimerBar} from './ScheduleTimerBar';

interface SettingsPanelProps {
  lang: Language;
  onLangChange: (lang: Language) => void;
  theme: ThemeMode;
  onThemeToggle: () => void;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  selectedCount: number;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  audio: AudioConfig;
  onAudioChange: (next: AudioConfig) => void;
  onOpenAudioSettings: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
  webhook: WebhookConfig;
  onWebhookChange: (next: WebhookConfig) => void;
  onOpenWebhookSettings: () => void;
  onOpenBackup: () => void;
  onExportExtension: () => void;
  onOpenAndroid: () => void;
  schedule: ScheduleConfig;
  onScheduleChange: (next: ScheduleConfig) => void;
  appEnabled: boolean;
  onToggleAppEnabled: () => void;
  extUpdateInfo: ExtensionUpdateInfo | null;
  checkingExtUpdate: boolean;
  onCheckExtensionUpdate: () => Promise<void>;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

function createCryptoPairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${out.slice(0, 3)}-${out.slice(3)}`;
}

export function SettingsPanel({
  lang,
  onLangChange,
  theme,
  onThemeToggle,
  profiles,
  activeProfile,
  selectedCount,
  onSelectProfile,
  onUpdateProfile,
  audio,
  onAudioChange,
  onOpenAudioSettings,
  notificationPermission,
  onRequestNotifications,
  webhook,
  onWebhookChange,
  onOpenWebhookSettings,
  onOpenBackup,
  onExportExtension,
  onOpenAndroid,
  schedule,
  onScheduleChange,
  appEnabled,
  onToggleAppEnabled,
  extUpdateInfo,
  checkingExtUpdate,
  onCheckExtensionUpdate,
  onLog,
}: SettingsPanelProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [updatingFolder, setUpdatingFolder] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<DirectUpdateProgress | null>(null);
  const [updateMessage, setUpdateMessage] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [rememberedFolder, setRememberedFolder] = useState<string | null>(null);
  const inExtension = isChromeExtension();
  const inToolbarPopup = isChromeExtensionToolbarPopup();
  const directFolderSupported = isDirectFolderUpdateSupported();
  const installedBuildId = getInstalledExtensionBuildId();
  const webhookActive = hasActiveWebhookChannel(webhook);
  const tgConfigured = Boolean(webhook.telegram.botToken.trim() && webhook.telegram.chatId.trim());
  const dcConfigured = Boolean(webhook.discord.webhookUrl.trim());
  const alertsActive = audio.browserNotifications && notificationPermission === 'granted';

  useEffect(() => {
    let active = true;
    loadRememberedExtensionDir().then((h) => {
      if (active && h?.name) setRememberedFolder(h.name);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleDirectFolderUpdate = async (forceRepick = false) => {
    // Chrome's toolbar popup closes when a native folder dialog opens; launch persistent window automatically
    if (inToolbarPopup) {
      openPersistentExtensionWindow('action=update');
      return;
    }

    setUpdatingFolder(true);
    setUpdateMessage(null);
    setUpdateProgress({phase: 'picking', written: 0, total: 0});
    try {
      const result = await performDirectFolderUpdate({
        profiles,
        prefs: {lang, theme, audio, webhook, schedule, appEnabled},
        lang,
        forceRepick,
        onProgress: setUpdateProgress,
      });
      setRememberedFolder(result.folderName);
      onLog(
        'success',
        `Updated ${result.writtenCount} extension files (${result.buildId}) directly in "${result.folderName}".`,
        `"${result.folderName}" ফোল্ডারে এক্সটেনশনের ${result.writtenCount}টি ফাইল (${result.buildId}) সরাসরি আপডেট সম্পন্ন হয়েছে।`
      );

      if (inExtension) {
        if (result.folderMismatchWarning) {
          setUpdateMessage({
            kind: 'error',
            text:
              lang === 'en'
                ? `Updated "${result.folderName}" to ${result.buildId}, BUT that folder had a different build (${result.previousFolderBuildId}) than this running extension (${installedBuildId}). Click "Pick Another Folder" and select the exact folder loaded in chrome://extensions, or click Reload.`
                : `"${result.folderName}" ফোল্ডারটি ${result.buildId}-এ আপডেট হয়েছে, তবে এই ফোল্ডারে ভিন্ন বিল্ড (${result.previousFolderBuildId}) ছিল (চলমান এক্সটেনশন: ${installedBuildId})। chrome://extensions-এ লোড করা সঠিক ফোল্ডার বাছাই করতে "অন্য ফোল্ডার বাছাই" ক্লিক করুন, অথবা রিলোড দিন।`,
          });
        } else {
          setUpdateProgress({
            phase: 'reloading',
            written: result.writtenCount,
            total: result.writtenCount,
          });
          setUpdateMessage({
            kind: 'success',
            text:
              lang === 'en'
                ? `Verified ${result.buildId} (${result.writtenCount} files) in "${result.folderName}". Reloading extension...`
                : `"${result.folderName}" ফোল্ডারে ${result.buildId} (${result.writtenCount}টি ফাইল) যাচাইসহ আপডেট সম্পন্ন! এক্সটেনশন রিলোড হচ্ছে...`,
          });
          window.setTimeout(() => {
            reloadChromeExtension();
          }, 700);
        }
      } else {
        setUpdateMessage({
          kind: 'success',
          text:
            lang === 'en'
              ? `Verified ${result.writtenCount} files (${result.buildId}) in "${result.folderName}". Click Reload (↻) in chrome://extensions.`
              : `"${result.folderName}" ফোল্ডারে ${result.writtenCount}টি ফাইল (${result.buildId}) যাচাইসহ আপডেট সম্পন্ন হয়েছে। এবার chrome://extensions থেকে Reload (↻) করুন।`,
        });
      }
    } catch (err) {
      const isAbort =
        err instanceof DOMException && (err.name === 'AbortError' || err.name === 'NotAllowedError');
      if (isAbort) {
        setUpdateMessage({
          kind: 'info',
          text:
            lang === 'en'
              ? 'Folder selection cancelled.'
              : 'ফোল্ডার নির্বাচন বাতিল করা হয়েছে।',
        });
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Direct folder update failed.'
            : 'সরাসরি ফোল্ডার আপডেট করা যায়নি।';
        setUpdateMessage({kind: 'error', text: msg});
        onLog('error', `Extension update failed: ${msg}`, `এক্সটেনশন আপডেট ব্যর্থ: ${msg}`);
      }
    } finally {
      setUpdatingFolder(false);
    }
  };

  const handleClearRememberedFolder = async () => {
    await clearRememberedExtensionDir();
    setRememberedFolder(null);
  };

  const handleCopyPairingCode = async () => {
    try {
      await navigator.clipboard.writeText(activeProfile.androidPairingCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
      onLog(
        'info',
        `Copied pairing code for ${activeProfile.label}.`,
        `${activeProfile.label} এর পেয়ারিং কোড কপি করা হয়েছে।`
      );
    } catch {
      onLog(
        'warn',
        'Clipboard blocked — copy the pairing code manually.',
        'ক্লিপবোর্ড ব্লক হয়েছে — কোডটি ম্যানুয়ালি কপি করুন।'
      );
    }
  };

  const handleRegeneratePairingCode = () => {
    const nextCode = createCryptoPairingCode();
    onUpdateProfile({
      ...activeProfile,
      androidPairingCode: nextCode,
    });
    onLog(
      'success',
      `Generated new pairing code (${nextCode}) for ${activeProfile.label}.`,
      `${activeProfile.label} এর জন্য নতুন পেয়ারিং কোড তৈরি হয়েছে (${nextCode})।`
    );
  };

  const handleToggleBrowserNotifications = () => {
    if (notificationPermission !== 'granted') {
      onRequestNotifications();
      return;
    }
    const next = !audio.browserNotifications;
    onAudioChange({...audio, browserNotifications: next});
    if (next) {
      triggerNotification(
        'Slot Master Pro 3.26.0',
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
            <span>{lang === 'en' ? 'Settings & Preferences' : 'সেটিংস ও পছন্দসমূহ'}</span>
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? 'Control volume & audio alerts, desktop notifications, Telegram/Discord webhooks, encrypted JSON backups, auto-schedule, and pairing codes.'
              : 'ভলিউম ও অডিও অ্যালার্ট, নোটিফিকেশন, ওয়েবহুক, এনক্রিপ্টেড JSON ব্যাকআপ, শিডিউল টাইমার ও পেয়ারিং কোড এখান থেকেই নিয়ন্ত্রণ করুন।'}
          </p>
        </div>
      </div>

      {/* Application Master ON / OFF Switch */}
      <section
        className={`rounded-xl border p-5 transition-colors ${
          appEnabled
            ? 'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-[#0D1624]'
            : 'border-rose-500/40 bg-rose-500/[0.06] dark:bg-[#1A1018]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                appEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              <Power className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en' ? 'Application Master Switch' : 'এ্যাপ্লিকেশন অন / অফ সুইচ'}
                </h3>
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                    appEnabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {appEnabled
                    ? lang === 'en'
                      ? 'ON'
                      : 'চালু'
                    : lang === 'en'
                    ? 'OFF'
                    : 'বন্ধ'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {lang === 'en'
                  ? 'When turned OFF, all running profiles, the auto-schedule timer, and background OTP/date polling pause immediately. Your profiles, PDFs, vault, and settings remain safely saved.'
                  : 'বন্ধ করলে চলমান সব প্রোফাইল, শিডিউল টাইমার এবং ব্যাকগ্রাউন্ড OTP/ডেট সিঙ্ক তাৎক্ষণিকভাবে স্থগিত হবে। আপনার সব প্রোফাইল, PDF, ভল্ট ও সেটিংস সম্পূর্ণ নিরাপদ থাকবে।'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={appEnabled}
            aria-label={
              lang === 'en' ? 'Toggle application power' : 'এ্যাপ্লিকেশন চালু বা বন্ধ করুন'
            }
            onClick={onToggleAppEnabled}
            className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              appEnabled ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                appEnabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Primary Settings Grid: Volume, Notifications, Webhooks, Encrypted JSON Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 1. Volume & Audio Alerts */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                {audio.enabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                <span>{lang === 'en' ? 'Volume & Audio Alerts' : 'ভলিউম ও অডিও অ্যালার্ট'}</span>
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Adjust master volume and customize distinct alert sounds for OTP, slot found, and payment confirmed.'
                : 'মাস্টার ভলিউম নিয়ন্ত্রণ করুন এবং OTP, স্লট ও পেমেন্ট কনফার্মের জন্য আলাদা সাউন্ড সেট করুন।'}
            </p>
            <div className="flex items-center gap-3 pt-1 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-3 py-2">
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
                <span>{lang === 'en' ? 'Desktop Notifications' : 'নোটিফিকেশন'}</span>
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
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
                    'Slot Master Pro 3.26.0',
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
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

      {/* Chrome Extension In-App Update System & ZIP Download */}
      <section
        id="extension-updater-section"
        className={`rounded-xl border p-5 space-y-4 transition-colors ${
          extUpdateInfo?.updateAvailable
            ? 'border-amber-500/45 bg-amber-500/[0.06] dark:bg-[#131922]'
            : 'border-emerald-500/30 bg-emerald-500/[0.04] dark:bg-[#0D1624]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                extUpdateInfo?.updateAvailable
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {extUpdateInfo?.updateAvailable ? (
                <ArrowUpCircle className="h-5 w-5" />
              ) : (
                <Puzzle className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm md:text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Extension Update Center & ZIP Download'
                    : 'এক্সটেনশন আপডেট সিস্টেম ও ZIP ডাউনলোড'}
                </h3>
                <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  Manifest V3
                </span>
                {extUpdateInfo?.ok && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      extUpdateInfo.updateAvailable
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {extUpdateInfo.updateAvailable ? (
                      <>
                        <ArrowUpCircle className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Update Available' : 'নতুন আপডেট আছে'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          {inExtension
                            ? lang === 'en'
                              ? 'Up to Date'
                              : 'আপ-টু-ডেট'
                            : lang === 'en'
                            ? 'Latest Ready'
                            : 'সর্বশেষ ভার্সন প্রস্তুত'}
                        </span>
                      </>
                    )}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {inExtension
                  ? lang === 'en'
                    ? 'Check for new updates right inside the extension, directly overwrite your extension folder with 1 click & auto-reload, or download the updated ZIP.'
                    : 'এক্সটেনশন থেকেই সরাসরি নতুন আপডেট চেক করুন, ১ ক্লিকে এক্সটেনশন ফোল্ডারে ফাইল আপডেট করে অটো-রিলোড করুন অথবা আপডেট ZIP ডাউনলোড করুন।'
                  : lang === 'en'
                  ? `Export or update the ready-to-load Chrome extension bundled with all ${profiles.length} saved profile(s), live 2-second Android OTP auto-fill, and built-in updater.`
                  : `আপনার সেভ করা ${profiles.length}টি প্রোফাইল, ২-সেকেন্ড লাইভ এন্ড্রোয়েড OTP ও ইন-বিল্ট আপডেটারসহ ক্রোম এক্সটেনশন সরাসরি আপডেট বা ZIP ডাউনলোড করুন।`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setUpdateMessage(null);
              void onCheckExtensionUpdate();
            }}
            disabled={checkingExtUpdate || updatingFolder}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingExtUpdate ? 'animate-spin' : ''}`} />
            <span>
              {checkingExtUpdate
                ? lang === 'en'
                  ? 'Checking...'
                  : 'চেক হচ্ছে...'
                : lang === 'en'
                ? 'Check Update'
                : 'আপডেট চেক'}
            </span>
          </button>
        </div>

        {/* Version / Build Info Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#070E17] px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {inExtension
                ? lang === 'en'
                  ? 'Installed Build'
                  : 'ইন্সটল করা বিল্ড'
                : lang === 'en'
                ? 'App Version'
                : 'অ্যাপ ভার্সন'}
            </span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
              {inExtension
                ? installedBuildId || (lang === 'en' ? '3.26.0 (Old)' : '3.26.0 (পুরোনো)')
                : '3.26.0'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#070E17] px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'en' ? 'Server Latest Build' : 'সার্ভারের সর্বশেষ বিল্ড'}
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
              {extUpdateInfo?.ok
                ? extUpdateInfo.latestBuildId
                : checkingExtUpdate
                ? '...'
                : '3.26.0'}
            </span>
          </div>
        </div>

        {/* Live Direct Update Progress Bar */}
        {updatingFolder && updateProgress && (
          <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/[0.06] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span className="truncate">
                  {updateProgress.phase === 'picking'
                    ? lang === 'en'
                      ? 'Select your Slot Master Pro extension folder...'
                      : 'আপনার Slot Master Pro এক্সটেনশন ফোল্ডারটি নির্বাচন করুন...'
                    : updateProgress.phase === 'downloading'
                    ? lang === 'en'
                      ? 'Downloading latest update package from server...'
                      : 'সার্ভার থেকে নতুন আপডেট ফাইল ডাউনলোড হচ্ছে...'
                    : updateProgress.phase === 'extracting'
                    ? lang === 'en'
                      ? 'Preparing updated files...'
                      : 'আপডেট ফাইল প্রস্তুত হচ্ছে...'
                    : updateProgress.phase === 'reloading'
                    ? lang === 'en'
                      ? 'Update complete — reloading extension...'
                      : 'আপডেট সম্পন্ন — এক্সটেনশন রিলোড হচ্ছে...'
                    : lang === 'en'
                    ? `Updating files (${updateProgress.written}/${updateProgress.total})...`
                    : `ফাইল আপডেট হচ্ছে (${updateProgress.written}/${updateProgress.total})...`}
                </span>
              </span>
              {updateProgress.total > 0 && (
                <span className="font-mono tabular-nums shrink-0">
                  {Math.round((updateProgress.written / updateProgress.total) * 100)}%
                </span>
              )}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all duration-150"
                style={{
                  width: `${
                    updateProgress.total > 0
                      ? Math.max(8, Math.round((updateProgress.written / updateProgress.total) * 100))
                      : updateProgress.phase === 'downloading'
                      ? 35
                      : 15
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Status / Result Notice */}
        {updateMessage && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
              updateMessage.kind === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : updateMessage.kind === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
            }`}
          >
            {updateMessage.kind === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{updateMessage.text}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {(directFolderSupported || inToolbarPopup) && (
            <button
              type="button"
              disabled={updatingFolder}
              onClick={() => void handleDirectFolderUpdate(false)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 px-4 text-xs sm:text-sm font-semibold text-white shadow-xs shadow-emerald-600/20 transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {updatingFolder ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              ) : (
                <FolderSync className="h-4 w-4 shrink-0" />
              )}
              <span>
                {inExtension
                  ? lang === 'en'
                    ? 'Direct Folder Update & Reload'
                    : 'ফোল্ডারে সরাসরি আপডেট ও রিলোড'
                  : lang === 'en'
                  ? 'Direct Update to Folder'
                  : 'ফোল্ডারে সরাসরি আপডেট'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={updatingFolder}
            onClick={onExportExtension}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{lang === 'en' ? 'Download Update ZIP' : 'আপডেট ZIP ডাউনলোড'}</span>
          </button>

          {inExtension && (
            <>
              <button
                type="button"
                disabled={updatingFolder}
                onClick={() => reloadChromeExtension()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-3.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
                title={lang === 'en' ? 'Reload extension now' : 'এখনই এক্সটেনশন রিলোড করুন'}
              >
                <RotateCw className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Reload' : 'রিলোড'}</span>
              </button>

              <button
                type="button"
                onClick={() => openChromeExtensionsPage()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'en' ? 'Extensions Page' : 'এক্সটেনশন পেজ'}</span>
              </button>
            </>
          )}
        </div>

        {/* Remembered Extension Folder Info */}
        {rememberedFolder && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-800/70">
            <span>
              {lang === 'en' ? 'Saved extension folder:' : 'সেভ করা এক্সটেনশন ফোল্ডার:'}{' '}
              <strong className="font-mono text-slate-700 dark:text-slate-200">
                {rememberedFolder}
              </strong>
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleDirectFolderUpdate(true)}
                disabled={updatingFolder}
                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {lang === 'en' ? 'Pick Another Folder' : 'অন্য ফোল্ডার বাছাই'}
              </button>
              <button
                type="button"
                onClick={() => void handleClearRememberedFolder()}
                disabled={updatingFolder}
                className="text-slate-500 hover:text-rose-500 cursor-pointer"
              >
                {lang === 'en' ? 'Forget' : 'মুছুন'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Auto-Schedule Timer */}
      <section className="space-y-2">
        <ScheduleTimerBar
          lang={lang}
          schedule={schedule}
          selectedCount={selectedCount}
          totalProfiles={profiles.length}
          onScheduleChange={onScheduleChange}
        />
      </section>

      {/* Secondary Grid: Pairing Code & Language/Appearance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Android Pairing Code */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en'
                  ? 'Android OTP Pairing Code & Label'
                  : 'এন্ড্রোয়েড OTP পেয়ারিং কোড ও লেবেল'}
              </h3>
            </div>
            <select
              value={activeProfile.id}
              onChange={(e) => onSelectProfile(e.target.value)}
              aria-label={lang === 'en' ? 'Select profile for pairing code' : 'পেয়ারিং কোডের প্রোফাইল'}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none max-w-[220px]"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'en' ? 'Profile Label' : 'প্রোফাইল লেবেল'}
              </span>
              <input
                type="text"
                value={activeProfile.label}
                onChange={(e) => onUpdateProfile({...activeProfile, label: e.target.value})}
                placeholder={lang === 'en' ? 'e.g. Dhaka Family 1' : 'যেমন: ঢাকা ফ্যামিলি ১'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'en' ? 'Pairing Code (OTP Link)' : 'পেয়ারিং কোড (OTP সংযোগ)'}
              </span>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/[0.06] dark:bg-[#070E17] px-3 py-2 font-mono text-xs font-bold tracking-[0.16em] text-emerald-700 dark:text-emerald-300 select-all">
                  {activeProfile.androidPairingCode}
                </div>
                <button
                  type="button"
                  onClick={handleCopyPairingCode}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                  title={lang === 'en' ? 'Copy pairing code' : 'কোড কপি করুন'}
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRegeneratePairingCode}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1B2B] hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                  title={lang === 'en' ? 'Generate new code' : 'নতুন কোড তৈরি করুন'}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/25 bg-cyan-500/[0.05] px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-2 min-w-0">
              <Smartphone className="h-4 w-4 text-cyan-500 shrink-0 mt-0.5" />
              <span>
                {lang === 'en'
                  ? 'Routes incoming Login & Payment OTP SMS from your Android phone strictly to this profile.'
                  : 'আপনার এন্ড্রোয়েড ফোনের লগইন ও পেমেন্ট OTP SMS শুধুমাত্র এই প্রোফাইলে অটো-ফিলাপ করে।'}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAndroid}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap cursor-pointer shrink-0"
            >
              {lang === 'en' ? 'Android Bridge →' : 'এন্ড্রোয়েড ব্রিজ →'}
            </button>
          </div>
        </section>

        {/* Language & Appearance */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <Globe className="h-4 w-4 text-indigo-500" />
              <span>{lang === 'en' ? 'Language & Appearance' : 'ভাষা ও থিম'}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Switch between English and বাংলা interface or toggle dark/light workspace theme.'
                : 'ইংরেজি ও বাংলা ভাষা এবং ডার্ক বা লাইট থিম পরিবর্তন করুন।'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] p-0.5">
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'en'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLangChange('bn')}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'bn'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={onThemeToggle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              <span>
                {theme === 'dark'
                  ? lang === 'en'
                    ? 'Switch to Light'
                    : 'লাইট মোড'
                  : lang === 'en'
                  ? 'Switch to Dark'
                  : 'ডার্ক মোড'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
