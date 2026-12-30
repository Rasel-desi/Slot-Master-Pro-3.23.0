import {
  Download,
  MessageSquare,
  Send,
  Smartphone,
  CheckCircle2,
  Copy,
  Check,
  Wifi,
  ExternalLink,
  Radio,
  RefreshCw,
  MessageCircle,
  Settings,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import {useState} from 'react';
import {AdminBrandLogo} from './AdminBrandLogo';
import {COPY} from '../data/i18n';
import {BUILD_APP_VERSION} from '../utils/appVersion';
import type {AndroidDeviceHeartbeat, AndroidOtpEvent, Language, ProfileSettings} from '../types';
import {getPublicOrigin} from '../utils/extRuntime';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {normalizeDirectApkUrl} from '../utils/subscriptionService';
import {SmsOtpArrivalChecker} from './SmsOtpArrivalChecker';
import {AndroidSetupWizardModal} from './AndroidSetupWizardModal';

interface AndroidBridgePanelProps {
  lang: Language;
  isAdmin?: boolean;
  androidApkUrl?: string;
  androidApkVersion?: string;
  whatsappNumber?: string;
  onOpenAdminApkSettings?: () => void;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  otpEvents: AndroidOtpEvent[];
  liveSyncEnabled: boolean;
  onToggleLiveSync: () => void;
  lastSyncStatus: 'connected' | 'polling' | 'error';
  deviceHeartbeats?: AndroidDeviceHeartbeat[];
  onRefreshHeartbeats?: () => void;
  onIncomingOtp: (event: AndroidOtpEvent) => void;
  onOpenMobileSender: () => void;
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

function parseSmsOtp(sender: string, rawSms: string): {otpCode: string; kind: 'login' | 'payment'} | null {
  const bn = '০১২৩৪৫৬৭৮৯';
  const normalized = rawSms.replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
  const match = normalized.match(/\b(\d{4,8})\b/);
  if (!match) return null;
  const lower = `${sender} ${rawSms}`.toLowerCase();
  const isPayment =
    lower.includes('bkash') ||
    lower.includes('nagad') ||
    lower.includes('rocket') ||
    lower.includes('upay') ||
    lower.includes('payment') ||
    lower.includes('pin') ||
    lower.includes('বিকাশ') ||
    lower.includes('নগদ') ||
    lower.includes('রকেট');
  return {
    otpCode: match[1],
    kind: isPayment ? 'payment' : 'login',
  };
}

export function AndroidBridgePanel({
  lang,
  isAdmin = false,
  androidApkUrl = '',
  androidApkVersion = BUILD_APP_VERSION,
  whatsappNumber = '01740610375',
  onOpenAdminApkSettings,
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  otpEvents,
  liveSyncEnabled,
  onToggleLiveSync,
  lastSyncStatus,
  deviceHeartbeats = [],
  onRefreshHeartbeats,
  onIncomingOtp,
  onOpenMobileSender,
  onLog,
}: AndroidBridgePanelProps) {
  const t = COPY[lang];
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [sender, setSender] = useState('IVAC-BD');
  const [smsText, setSmsText] = useState('Your IVAC verification OTP is 482913. Do not share this code.');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  const safeApkUrl = normalizeDirectApkUrl(androidApkUrl);
  const displayApkVersion = (androidApkVersion || BUILD_APP_VERSION).trim();
  const waDigits = (whatsappNumber || '01740610375').replace(/[^\d]/g, '');
  const waIntl = waDigits.startsWith('88') ? waDigits : `88${waDigits}`;
  const waApkText = encodeURIComponent(
    lang === 'en'
      ? 'Hello Admin, please share the latest Slot Master OTP Bridge Android APK download link.'
      : 'আসসালামু আলাইকুম অ্যাডমিন, Slot Master OTP Bridge এন্ড্রোয়েড অ্যাপের (APK) ডাউনলোড লিংক দিন।'
  );

  const mobileSenderUrl =
    typeof window !== 'undefined'
      ? `${getPublicOrigin()}/?mode=mobile-sender&pair=${encodeURIComponent(
          activeProfile.androidPairingCode
        )}`
      : '';

  const universalOtpWebhookUrl =
    typeof window !== 'undefined'
      ? `${getPublicOrigin()}/api/otp/receive/${encodeURIComponent(
          activeProfile.androidPairingCode
        )}`
      : '';

  const handleRealRelayTest = async (overrideSender?: string, overrideText?: string) => {
    const s = overrideSender ?? sender;
    const text = overrideText ?? smsText;
    const parsed = parseSmsOtp(s, text);
    if (!parsed) {
      setPushFeedback({
        ok: false,
        text:
          lang === 'en'
            ? 'No 4–8 digit OTP found in the SMS text.'
            : 'SMS টেক্সটে কোনো ৪–৮ সংখ্যার OTP পাওয়া যায়নি।',
      });
      return;
    }

    setPushFeedback(null);
    try {
      const res = await fetch('/api/otp/push', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pairingCode: activeProfile.androidPairingCode,
          sender: s,
          message: text,
          kind: parsed.kind,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPushFeedback({
          ok: true,
          text:
            lang === 'en'
              ? `Pushed OTP ${data.otpCode} through live relay server!`
              : `OTP ${data.otpCode} লাইভ সার্ভারের মাধ্যমে পাঠানো হয়েছে!`,
        });
        if (!liveSyncEnabled) {
          onIncomingOtp({
            id: data.id || `otp-${Date.now()}`,
            sender: s,
            rawSms: text,
            otpCode: data.otpCode,
            kind: data.kind,
            receivedAt: new Date().toLocaleTimeString(),
          });
        }
        return;
      }
      setPushFeedback({
        ok: false,
        text: data.error || (lang === 'en' ? 'Relay server rejected request.' : 'সার্ভার অনুরোধ গ্রহণ করেনি।'),
      });
      return;
    } catch {
      // Fallback to direct local event if offline
    }

    onIncomingOtp({
      id: `otp-${Date.now()}`,
      sender: s,
      rawSms: text,
      otpCode: parsed.otpCode,
      kind: parsed.kind,
      receivedAt: new Date().toLocaleTimeString(),
    });
    setPushFeedback({
      ok: true,
      text:
        lang === 'en'
          ? `Delivered OTP ${parsed.otpCode} locally (server offline).`
          : `OTP ${parsed.otpCode} লোকালি ফিলাপ হয়েছে (সার্ভার অফলাইন)।`,
    });
  };

  const copyPairing = async () => {
    try {
      await navigator.clipboard.writeText(activeProfile.androidPairingCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setPushFeedback({
        ok: false,
        text: lang === 'en' ? 'Clipboard blocked — copy pairing code manually.' : 'ক্লিপবোর্ড ব্লক হয়েছে — কোডটি ম্যানুয়ালি কপি করুন।',
      });
    }
  };

  const copyMobileUrl = async () => {
    if (!mobileSenderUrl) return;
    try {
      await navigator.clipboard.writeText(mobileSenderUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setPushFeedback({
        ok: false,
        text: lang === 'en' ? 'Clipboard blocked — copy the link manually.' : 'ক্লিপবোর্ড ব্লক হয়েছে — লিংকটি ম্যানুয়ালি কপি করুন।',
      });
    }
  };

  const copyWebhookUrl = async () => {
    if (!universalOtpWebhookUrl) return;
    try {
      await navigator.clipboard.writeText(universalOtpWebhookUrl);
      setCopiedWebhookUrl(true);
      setTimeout(() => setCopiedWebhookUrl(false), 1800);
    } catch {
      setPushFeedback({
        ok: false,
        text: lang === 'en' ? 'Clipboard blocked — copy the link manually.' : 'ক্লিপবোর্ড ব্লক হয়েছে — লিংকটি ম্যানুয়ালি কপি করুন।',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {t.androidTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.androidSubtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
          >
            <Wand2 className="h-4 w-4" />
            <span>{lang === 'en' ? 'Setup Wizard' : 'সেটআপ উইজার্ড'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobileSender}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 px-4 py-2 text-sm font-semibold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer"
          >
            <Smartphone className="h-4 w-4" />
            <span>{lang === 'en' ? 'Open Phone App' : 'ফোন অ্যাপ খুলুন'}</span>
          </button>

          {safeApkUrl ? (
            <a
              href={safeApkUrl}
              download
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                onLog(
                  'success',
                  `Started direct Android APK download (v${displayApkVersion}).`,
                  `এন্ড্রোয়েড অ্যাপ (APK v${displayApkVersion}) ডাউনলোড শুরু হয়েছে।`
                )
              }
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>
                {lang === 'en'
                  ? `Download Android App (.apk) v${displayApkVersion}`
                  : `এন্ড্রোয়েড অ্যাপ ডাউনলোড (.apk) v${displayApkVersion}`}
              </span>
            </a>
          ) : !isInstalled && isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{lang === 'en' ? 'Install Android App' : 'এন্ড্রোয়েড অ্যাপ ইনস্টল করুন'}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pairing, Live Relay Status & Direct App Download */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="Slot Master OTP Bridge"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-2xl border border-slate-200 dark:border-slate-700"
              />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Slot Master OTP Bridge
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? `Direct Android App (v${displayApkVersion}) & Instant Mobile Sync`
                    : `সরাসরি এন্ড্রোয়েড অ্যাপ (v${displayApkVersion}) ও ইনস্ট্যান্ট মোবাইল সিঙ্ক`}
                </p>
              </div>
            </div>
          </div>

          {/* Live Android Phone Heartbeat & SIM Auto-Routing Monitor */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#070E17] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Wifi className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>
                  {lang === 'en'
                    ? 'Paired Phone Online Health & SIM Routing'
                    : 'সংযুক্ত ফোনের অনলাইন স্ট্যাটাস ও সিম রাউটিং'}
                </span>
              </div>
              {onRefreshHeartbeats && (
                <button
                  type="button"
                  onClick={onRefreshHeartbeats}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{lang === 'en' ? 'Check' : 'চেক'}</span>
                </button>
              )}
            </div>

            {deviceHeartbeats.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'Open Phone App on your Android device — it pings every 20s so you know before drop time if the phone is online.'
                  : 'আপনার অ্যান্ড্রয়েড ফোনে "ফোন অ্যাপ" চালু রাখলে প্রতি ২০ সেকেন্ডে হার্টবিট পাঠাবে এবং ড্রপের আগেই ফোনের অনলাইন/অফলাইন অবস্থা দেখা যাবে।'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {deviceHeartbeats.map((hb) => {
                  const ageSec = hb.lastSeenMs > 0 ? Math.max(0, Math.floor((Date.now() - hb.lastSeenMs) / 1000)) : null;
                  return (
                    <div
                      key={hb.pairingCode}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                          {hb.pairingCode}
                          {hb.deviceName ? (
                            <span className="font-sans font-medium text-slate-500 dark:text-slate-400 ml-1.5">
                              · {hb.deviceName}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {hb.simPhone
                            ? `SIM: ${hb.simPhone}`
                            : lang === 'en'
                            ? 'SIM not set on phone'
                            : 'ফোনে সিম নাম্বার দেওয়া নেই'}
                          {ageSec !== null
                            ? ` · ${ageSec < 60 ? `${ageSec}s` : `${Math.floor(ageSec / 60)}m`} ago`
                            : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap ${
                          hb.online
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {hb.online
                          ? lang === 'en'
                            ? 'Online'
                            : 'অনলাইন'
                          : lang === 'en'
                          ? 'Offline'
                          : 'অফলাইন'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'en'
                  ? `Active Profile SIM (${activeProfile.label}):`
                  : `এই প্রোফাইলের সিম নাম্বার (${activeProfile.label}):`}
              </label>
              <input
                type="tel"
                value={activeProfile.simPhone ?? activeProfile.phone ?? ''}
                onChange={(e) =>
                  onUpdateProfile({
                    ...activeProfile,
                    simPhone: e.target.value.replace(/[^\d+]/g, '').slice(0, 20),
                  })
                }
                placeholder="017XXXXXXXX"
                className="w-40 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Live Sync Toggle */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <Radio
                className={`h-4 w-4 ${
                  liveSyncEnabled && lastSyncStatus !== 'error'
                    ? 'text-emerald-500'
                    : 'text-slate-400'
                }`}
              />
              <span>
                {liveSyncEnabled
                  ? lastSyncStatus === 'error'
                    ? lang === 'en'
                      ? 'Relay unreachable'
                      : 'সার্ভার সংযোগ নেই'
                    : lang === 'en'
                    ? 'Live Android OTP Sync ON'
                    : 'লাইভ এন্ড্রোয়েড OTP সিঙ্ক চালু'
                  : lang === 'en'
                  ? 'Live Sync Paused'
                  : 'লাইভ সিঙ্ক বন্ধ'}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleLiveSync}
              className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                liveSyncEnabled
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {liveSyncEnabled ? (lang === 'en' ? 'ON' : 'চালু') : lang === 'en' ? 'OFF' : 'বন্ধ'}
            </button>
          </div>

          {/* Pairing Code with Profile Selector & Regenerate */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'en' ? 'Active Profile Pairing Code' : 'প্রোফাইল পেয়ারিং কোড'}
              </div>
              {profiles.length > 1 && (
                <select
                  value={activeProfile.id}
                  onChange={(e) => onSelectProfile(e.target.value)}
                  aria-label={lang === 'en' ? 'Select profile for pairing code' : 'প্রোফাইল নির্বাচন করুন'}
                  className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 max-w-[180px] truncate"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-2xl font-bold font-mono tracking-widest text-emerald-600 dark:text-emerald-400 tabular-nums">
                {activeProfile.androidPairingCode}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyPairing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? (lang === 'en' ? 'Copied' : 'কপি') : lang === 'en' ? 'Copy' : 'কপি'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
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
                  }}
                  title={lang === 'en' ? 'Generate new pairing code' : 'নতুন পেয়ারিং কোড তৈরি করুন'}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'New' : 'নতুন'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Universal SMS / OTP Forwarder Webhook URL */}
          <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.05] p-3.5">
            <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                {lang === 'en'
                  ? 'Universal OTP Forwarder Webhook Link (Any App)'
                  : 'যেকোনো OTP Forward অ্যাপের ওয়েব লিংক'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Paste this URL in any SMS/OTP Forwarder app (GET or POST — JSON, Form, or Plain Text) to receive OTP directly in the extension.'
                : 'এই লিংকটি কপি করে যেকোনো SMS/OTP Forward অ্যাপে বসিয়ে দিলে (GET বা POST) সাথে সাথে OTP এক্সটেনশনে চলে আসবে।'}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={universalOtpWebhookUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-200 truncate"
              />
              <button
                type="button"
                onClick={copyWebhookUrl}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
                title="Copy Webhook URL"
              >
                {copiedWebhookUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedWebhookUrl
                    ? lang === 'en'
                      ? 'Copied'
                      : 'কপি হয়েছে'
                    : lang === 'en'
                    ? 'Copy'
                    : 'কপি'}
                </span>
              </button>
            </div>
          </div>

          {/* Direct Phone Sender URL */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Wifi className="h-3.5 w-3.5 text-cyan-500" />
              <span>
                {lang === 'en' ? 'Open This Link on Your Android Phone' : 'আপনার এন্ড্রোয়েড ফোনে এই লিংকটি খুলুন'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={mobileSenderUrl}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate"
              />
              <button
                type="button"
                onClick={copyMobileUrl}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                title="Copy URL"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onOpenMobileSender}
                className="rounded-lg border border-cyan-500/40 px-2.5 py-2 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 cursor-pointer shrink-0"
                title={lang === 'en' ? 'Preview mobile sender' : 'মোবাইল সেন্ডার প্রিভিউ'}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 px-4 py-2.5 text-sm font-semibold text-cyan-800 dark:text-cyan-200 cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              <span>{t.installApp}</span>
            </button>
          )}

          {/* Customer Direct Android App Download & Install Guide */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>
                  {lang === 'en'
                    ? 'Direct Android App Download (.APK)'
                    : 'সরাসরি এন্ড্রোয়েড অ্যাপ ডাউনলোড (.APK)'}
                </span>
              </p>
              {safeApkUrl && (
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  v{displayApkVersion}
                </span>
              )}
            </div>

            {safeApkUrl ? (
              <div className="space-y-2.5">
                <a
                  href={safeApkUrl}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2.5 text-xs font-bold text-white dark:text-slate-950 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {lang === 'en'
                      ? `Download Ready-to-Install APK (v${displayApkVersion})`
                      : `সরাসরি ইনস্টলযোগ্য APK ডাউনলোড করুন (v${displayApkVersion})`}
                  </span>
                </a>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {lang === 'en'
                    ? '1. Download and install the APK on your Android phone. 2. Open the app and enter the Pairing Code above. 3. Allow SMS / Notification access for instant auto-OTP fill.'
                    : '১. আপনার এন্ড্রোয়েড ফোনে APK ফাইলটি ডাউনলোড করে ইনস্টল করুন। ২. অ্যাপটি খুলে উপরের পেয়ারিং কোডটি বসান। ৩. অটো-OTP ফিলাপের জন্য SMS ও Notification পারমিশন দিন।'}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3.5 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? 'Open the Phone App link above in your Android Chrome browser and tap "Add to Home Screen / Install App" to use the companion app immediately without waiting for the APK file.'
                    : 'আপনার এন্ড্রোয়েড ফোনের Chrome ব্রাউজারে উপরের লিংকটি খুলে "Install App / Add to Home Screen" চাপলেই সরাসরি অ্যাপ হিসেবে ব্যবহার করতে পারবেন।'}
                </p>
                {!isAdmin && (
                  <a
                    href={`https://wa.me/${waIntl}?text=${waApkText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'en'
                        ? 'Request Direct APK Link from Admin'
                        : 'অ্যাডমিনের কাছে সরাসরি APK লিংক চান'}
                    </span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Admin-Only Source Export & APK Publishing Box (Never Visible to Customers) */}
          {isAdmin && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.07] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                  <AdminBrandLogo size="xs" />
                  <span>
                    {lang === 'en'
                      ? 'Admin Only · APK Build & Distribution'
                      : 'শুধু অ্যাডমিনের জন্য · APK বিল্ড ও পাবলিশ'}
                  </span>
                </span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                  {lang === 'en' ? 'Hidden from Users' : 'কাস্টমার দেখবে না'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'en'
                  ? 'Customers only see the direct APK download button — never your source code. Export the source privately, compile the APK once, upload to Google Drive / GitHub, and paste the link in Admin Dashboard.'
                  : 'কাস্টমাররা কখনোই সোর্স কোড দেখবে না—শুধু সরাসরি APK ডাউনলোড বাটন দেখবে। এখান থেকে সোর্স নিয়ে APK বিল্ড করে Google Drive বা GitHub-এ আপলোড করে অ্যাডমিন ড্যাশবোর্ডে লিংক সেভ করুন।'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    const {exportAndroidKotlinZip} = await import('../utils/bundleExporter');
                    await exportAndroidKotlinZip(activeProfile.androidPairingCode);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'en' ? 'Export Source ZIP (Admin)' : 'সোর্স কোড ZIP (অ্যাডমিন)'}
                  </span>
                </button>
                {onOpenAdminApkSettings && (
                  <button
                    type="button"
                    onClick={onOpenAdminApkSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>
                      {safeApkUrl
                        ? lang === 'en'
                          ? 'Update Direct APK Link'
                          : 'APK লিংক আপডেট করুন'
                        : lang === 'en'
                        ? 'Set Direct APK Link'
                        : 'ডিরেক্ট APK লিংক সেট করুন'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: SMS Sender -> Extension Checker + Live Relay Tester & Bridged OTP Events */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6 space-y-5">
          <SmsOtpArrivalChecker
            lang={lang}
            pairingCode={activeProfile.androidPairingCode}
            profileLabel={activeProfile.label}
            simPhone={activeProfile.phone}
            variant="full"
            onOpenSetupWizard={() => setWizardOpen(true)}
            onLog={onLog}
          />

          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-cyan-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'Live Relay & SMS OTP Auto-Fill Tester' : 'লাইভ রিলে ও SMS OTP অটো-ফিলাপ টেস্টার'}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="Sender (IVAC-BD)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="SMS message with OTP"
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleRealRelayTest()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Push OTP via Live Server' : 'লাইভ সার্ভারে OTP পাঠান'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const code = String(Math.floor(100000 + Math.random() * 899999));
                setSender('bKash');
                const msg = `Your bKash payment verification OTP is ${code}. Valid for 2 minutes.`;
                setSmsText(msg);
                handleRealRelayTest('bKash', msg);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {lang === 'en' ? 'Test bKash Payment OTP' : 'বিকাশ পেমেন্ট OTP টেস্ট'}
            </button>
          </div>

          {pushFeedback && (
            <p
              className={`text-xs font-medium ${
                pushFeedback.ok
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {pushFeedback.text}
            </p>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'en' ? 'Recent Received OTPs (Auto-Filled)' : 'প্রাপ্ত OTP তালিকা (অটো-ফিলাপ হয়েছে)'}
            </div>
            {otpEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                {lang === 'en'
                  ? 'No OTP messages received yet. Send one from your Android phone or tap Push OTP above.'
                  : 'এখনো কোনো OTP আসেনি। আপনার এন্ড্রোয়েড ফোন থেকে পাঠান অথবা উপরের বাটনে ক্লিক করে টেস্ট করুন।'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {otpEvents.slice(0, 8).map((evt) => (
                  <div key={evt.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span>{evt.sender}</span>
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          · {evt.kind === 'payment' ? (lang === 'en' ? 'Payment OTP' : 'পেমেন্ট OTP') : lang === 'en' ? 'Login OTP' : 'লগিন OTP'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {evt.rawSms}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {evt.otpCode}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {evt.receivedAt}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <AndroidSetupWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        lang={lang}
        profiles={profiles}
        activeProfile={activeProfile}
        onSelectProfile={onSelectProfile}
        onUpdateProfile={onUpdateProfile}
        liveSyncEnabled={liveSyncEnabled}
        onToggleLiveSync={onToggleLiveSync}
        onOpenMobileSender={onOpenMobileSender}
        onLog={onLog}
      />
    </div>
  );
}
