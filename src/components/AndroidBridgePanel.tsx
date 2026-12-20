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
} from 'lucide-react';
import {useState} from 'react';
import {COPY} from '../data/i18n';
import type {AndroidOtpEvent, Language, ProfileSettings} from '../types';
import {getPublicOrigin} from '../utils/extRuntime';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface AndroidBridgePanelProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  otpEvents: AndroidOtpEvent[];
  liveSyncEnabled: boolean;
  onToggleLiveSync: () => void;
  lastSyncStatus: 'connected' | 'polling' | 'error';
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
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  otpEvents,
  liveSyncEnabled,
  onToggleLiveSync,
  lastSyncStatus,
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
  const [pushFeedback, setPushFeedback] = useState<{ok: boolean; text: string} | null>(null);

  const mobileSenderUrl =
    typeof window !== 'undefined'
      ? `${getPublicOrigin()}/?mode=mobile-sender&pair=${encodeURIComponent(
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
            onClick={onOpenMobileSender}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 px-4 py-2 text-sm font-semibold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer"
          >
            <Smartphone className="h-4 w-4" />
            <span>{lang === 'en' ? 'Open Phone Sender' : 'ফোন সেন্ডার খুলুন'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const {exportAndroidKotlinZip} = await import('../utils/bundleExporter');
              await exportAndroidKotlinZip(activeProfile.androidPairingCode);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{t.downloadAndroidZip}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pairing, Live Relay Status & Phone Setup */}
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
                    ? 'Android APK (Kotlin) + Instant Web Sender'
                    : 'এন্ড্রোয়েড APK (Kotlin) ও ইনস্ট্যান্ট ওয়েব সেন্ডার'}
                </p>
              </div>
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

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              {lang === 'en' ? 'Android Studio APK Build (Auto SMS + Notification)' : 'APK বিল্ড করার নিয়ম (অটো SMS ও নোটিফিকেশন)'}
            </p>
            <p>
              {lang === 'en'
                ? '1. Download the Android App ZIP above (pre-configured with this server URL & pairing code). 2. Open in Android Studio -> Build APK. 3. Grant SMS or Notification Access on your phone.'
                : '১. উপরের বাটন থেকে Android App ZIP ডাউনলোড করুন (সার্ভার লিংক ও পেয়ারিং কোড আগে থেকেই সেট করা আছে)। ২. Android Studio-তে খুলে Build APK দিন। ৩. ফোনে SMS ও Notification Access পারমিশন দিন।'}
            </p>
          </div>
        </section>

        {/* Right: Live Relay Tester & Bridged OTP Events */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-6 space-y-5">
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
    </div>
  );
}
