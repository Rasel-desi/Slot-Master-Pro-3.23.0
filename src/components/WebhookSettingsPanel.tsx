import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Send,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import {useState} from 'react';
import type {Language, ProfileSettings, WebhookConfig} from '../types';
import {
  dispatchWebhookNotification,
  isValidDiscordWebhookUrl,
  isValidTelegramChatId,
  isValidTelegramToken,
} from '../utils/webhook';

interface WebhookSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  config: WebhookConfig;
  onConfigChange: (next: WebhookConfig) => void;
  activeProfile: ProfileSettings;
  onLog?: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

export function WebhookSettingsPanel({
  open,
  onClose,
  lang,
  config,
  onConfigChange,
  activeProfile,
  onLog,
}: WebhookSettingsPanelProps) {
  const [showTgToken, setShowTgToken] = useState(false);
  const [showDcUrl, setShowDcUrl] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'telegram' | 'discord' | null>(null);
  const [testFeedback, setTestFeedback] = useState<{
    channel: 'telegram' | 'discord';
    ok: boolean;
    message: string;
  } | null>(null);

  if (!open) return null;

  const tgTokenOk = !config.telegram.botToken.trim() || isValidTelegramToken(config.telegram.botToken);
  const tgChatOk = !config.telegram.chatId.trim() || isValidTelegramChatId(config.telegram.chatId);
  const dcUrlOk =
    !config.discord.webhookUrl.trim() || isValidDiscordWebhookUrl(config.discord.webhookUrl);

  const canTestTelegram =
    isValidTelegramToken(config.telegram.botToken) &&
    isValidTelegramChatId(config.telegram.chatId);
  const canTestDiscord = isValidDiscordWebhookUrl(config.discord.webhookUrl);

  const handleTest = async (channel: 'telegram' | 'discord') => {
    setTestingChannel(channel);
    setTestFeedback(null);
    try {
      const res = await dispatchWebhookNotification(
        config,
        {
          eventType: 'test',
          profileLabel: activeProfile.label,
          applicantName: config.includeApplicantDetails
            ? activeProfile.extractedApplicant?.fullName || activeProfile.applicantName
            : undefined,
          missionName: activeProfile.missionId,
          centerName: activeProfile.centerId,
          visaCategory: activeProfile.visaCategory,
          date: activeProfile.preferredDates[0] || '2026-12-15',
          timeSlot: '09:30 - 10:30',
          paymentProvider: activeProfile.paymentProvider,
          bgdrNo: config.includeApplicantDetails
            ? activeProfile.extractedApplicant?.bgdrNo || undefined
            : undefined,
          passportNo: config.includeApplicantDetails
            ? activeProfile.extractedApplicant?.passportNo || undefined
            : undefined,
          triggeredAt: new Date().toLocaleString(),
        },
        channel
      );

      const channelRes = res.results.find((r) => r.channel === channel);
      if (channelRes?.ok) {
        const msgEn =
          channel === 'telegram'
            ? 'Test alert delivered to Telegram bot.'
            : 'Test alert delivered to Discord webhook.';
        const msgBn =
          channel === 'telegram'
            ? 'Telegram বটে টেস্ট নোটিফিকেশন সফলভাবে পাঠানো হয়েছে।'
            : 'Discord ওয়েবহুকে টেস্ট নোটিফিকেশন সফলভাবে পাঠানো হয়েছে।';
        setTestFeedback({
          channel,
          ok: true,
          message: lang === 'en' ? msgEn : msgBn,
        });
        onLog?.('success', msgEn, msgBn);
      } else {
        const errText = channelRes?.error || res.error || 'Delivery failed.';
        setTestFeedback({
          channel,
          ok: false,
          message: errText,
        });
        onLog?.(
          'error',
          `Webhook test (${channel}) failed: ${errText}`,
          `ওয়েবহুক টেস্ট (${channel}) ব্যর্থ: ${errText}`
        );
      }
    } catch {
      const msg =
        lang === 'en'
          ? 'Network error while sending test webhook.'
          : 'টেস্ট ওয়েবহুক পাঠানোর সময় নেটওয়ার্ক সমস্যা হয়েছে।';
      setTestFeedback({channel, ok: false, message: msg});
    } finally {
      setTestingChannel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="webhook-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1624] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Webhook className="h-5 w-5 text-cyan-500" />
            <div>
              <h2
                id="webhook-settings-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {lang === 'en'
                  ? 'Webhook Notifications (Telegram & Discord)'
                  : 'ওয়েবহুক নোটিফিকেশন (Telegram ও Discord)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'Forward slot booking alerts automatically to your bot or server channel.'
                  : 'স্লট পাওয়া ও বুকিং কনফার্ম হওয়ার সাথে সাথে আপনার বটে বার্তা পাঠান।'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : 'বন্ধ করুন'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Master Enable & Trigger Preferences */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'en' ? 'Enable Webhook Forwarding' : 'ওয়েবহুক ফরওয়ার্ডিং চালু করুন'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Applies across all profiles when a slot is secured or confirmed.'
                    : 'যেকোনো প্রোফাইলে স্লট পাওয়া বা কনফার্ম হলে স্বয়ংক্রিয়ভাবে বার্তা যাবে।'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.enabled}
                onClick={() => onConfigChange({...config, enabled: !config.enabled})}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  config.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    config.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.notifyOnSlotFound}
                  onChange={(e) =>
                    onConfigChange({...config, notifyOnSlotFound: e.target.checked})
                  }
                  className="accent-emerald-500 rounded"
                />
                <span>{lang === 'en' ? 'On Slot Found' : 'স্লট পাওয়া গেলে'}</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.notifyOnConfirmed}
                  onChange={(e) =>
                    onConfigChange({...config, notifyOnConfirmed: e.target.checked})
                  }
                  className="accent-emerald-500 rounded"
                />
                <span>{lang === 'en' ? 'On Confirmed' : 'বুকিং কনফার্ম হলে'}</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeApplicantDetails}
                  onChange={(e) =>
                    onConfigChange({...config, includeApplicantDetails: e.target.checked})
                  }
                  className="accent-emerald-500 rounded"
                />
                <span>{lang === 'en' ? 'Include Applicant' : 'আবেদনকারীর তথ্যসহ'}</span>
              </label>
            </div>
          </div>

          {/* Telegram Bot Section */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.telegram.enabled}
                  onChange={(e) =>
                    onConfigChange({
                      ...config,
                      telegram: {...config.telegram, enabled: e.target.checked},
                    })
                  }
                  className="accent-sky-500 rounded"
                />
                <span>Telegram Bot</span>
              </label>
              <button
                type="button"
                disabled={!canTestTelegram || testingChannel !== null}
                onClick={() => handleTest('telegram')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-45 disabled:cursor-not-allowed px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer"
              >
                {testingChannel === 'telegram' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Send className="h-3 w-3" />
                )}
                <span>{lang === 'en' ? 'Test Telegram' : 'টেস্ট Telegram'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Bot Token (from @BotFather)' : 'বট টোকেন (@BotFather থেকে)'}
                </label>
                <div className="relative">
                  <input
                    type={showTgToken ? 'text' : 'password'}
                    autoComplete="off"
                    value={config.telegram.botToken}
                    onChange={(e) =>
                      onConfigChange({
                        ...config,
                        telegram: {...config.telegram, botToken: e.target.value},
                      })
                    }
                    placeholder="123456789:AAH..."
                    className={`w-full rounded-lg border bg-slate-50 dark:bg-[#070E17] pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none ${
                      tgTokenOk
                        ? 'border-slate-300 dark:border-slate-700 focus:border-sky-500'
                        : 'border-rose-500 focus:border-rose-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowTgToken((prev) => !prev)}
                    aria-label={showTgToken ? 'Hide token' : 'Show token'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showTgToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                {!tgTokenOk && (
                  <p className="text-[10px] text-rose-500">
                    {lang === 'en'
                      ? 'Expected format: 123456789:AAH...'
                      : 'সঠিক ফরম্যাট: 123456789:AAH...'}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Chat ID or @Channel' : 'চ্যাট আইডি বা @চ্যানেল'}
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={config.telegram.chatId}
                  onChange={(e) =>
                    onConfigChange({
                      ...config,
                      telegram: {...config.telegram, chatId: e.target.value},
                    })
                  }
                  placeholder="-1001234567890"
                  className={`w-full rounded-lg border bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none ${
                    tgChatOk
                      ? 'border-slate-300 dark:border-slate-700 focus:border-sky-500'
                      : 'border-rose-500 focus:border-rose-500'
                  }`}
                />
                {!tgChatOk && (
                  <p className="text-[10px] text-rose-500">
                    {lang === 'en'
                      ? 'Use numeric chat ID or @username.'
                      : 'সংখ্যার চ্যাট আইডি বা @username দিন।'}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Discord Webhook Section */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.discord.enabled}
                  onChange={(e) =>
                    onConfigChange({
                      ...config,
                      discord: {...config.discord, enabled: e.target.checked},
                    })
                  }
                  className="accent-indigo-500 rounded"
                />
                <span>Discord Webhook</span>
              </label>
              <button
                type="button"
                disabled={!canTestDiscord || testingChannel !== null}
                onClick={() => handleTest('discord')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-45 disabled:cursor-not-allowed px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
              >
                {testingChannel === 'discord' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Send className="h-3 w-3" />
                )}
                <span>{lang === 'en' ? 'Test Discord' : 'টেস্ট Discord'}</span>
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {lang === 'en' ? 'Discord Webhook URL' : 'Discord ওয়েবহুক URL'}
              </label>
              <div className="relative">
                <input
                  type={showDcUrl ? 'text' : 'password'}
                  autoComplete="off"
                  value={config.discord.webhookUrl}
                  onChange={(e) =>
                    onConfigChange({
                      ...config,
                      discord: {...config.discord, webhookUrl: e.target.value},
                    })
                  }
                  placeholder="https://discord.com/api/webhooks/..."
                  className={`w-full rounded-lg border bg-slate-50 dark:bg-[#070E17] pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none ${
                    dcUrlOk
                      ? 'border-slate-300 dark:border-slate-700 focus:border-indigo-500'
                      : 'border-rose-500 focus:border-rose-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowDcUrl((prev) => !prev)}
                  aria-label={showDcUrl ? 'Hide webhook URL' : 'Show webhook URL'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showDcUrl ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              {!dcUrlOk && (
                <p className="text-[10px] text-rose-500">
                  {lang === 'en'
                    ? 'Must be an official HTTPS Discord webhook URL.'
                    : 'অবশ্যই সঠিক HTTPS Discord ওয়েবহুক URL হতে হবে।'}
                </p>
              )}
            </div>
          </div>

          {/* Delivery Feedback Banner */}
          {testFeedback && (
            <div
              className={`rounded-lg border px-3 py-2 flex items-center gap-2 text-xs ${
                testFeedback.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {testFeedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{testFeedback.message}</span>
            </div>
          )}

          {/* Security Note */}
          <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <p>
              {lang === 'en'
                ? 'Bot tokens and webhook URLs stay saved locally in your browser. Outbound notifications are verified to official Telegram and Discord HTTPS endpoints only.'
                : 'বট টোকেন ও ওয়েবহুক URL আপনার ব্রাউজারেই লোকালি সংরক্ষিত থাকে। নোটিফিকেশন শুধুমাত্র অফিসিয়াল Telegram ও Discord HTTPS ঠিকানায় পাঠানো হয়।'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1320]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
          >
            {lang === 'en' ? 'Done' : 'সম্পন্ন'}
          </button>
        </div>
      </div>
    </div>
  );
}
