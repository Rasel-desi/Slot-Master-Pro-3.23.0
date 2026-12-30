import {useEffect, useRef, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Link2,
  Loader2,
  Puzzle,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Smartphone,
  Square,
  Wand2,
  Zap,
} from 'lucide-react';
import type {Language} from '../types';
import {
  checkExtSmsOtpBridge,
  getPublicOrigin,
  getSavedRelayBaseUrl,
  isChromeExtension,
  normalizeRelayBaseUrlInput,
  pushExtTestOtpBridge,
  saveCustomRelayBaseUrl,
  type SmsOtpBridgeCheckResult,
} from '../utils/extRuntime';

interface SmsOtpArrivalCheckerProps {
  lang: Language;
  pairingCode: string;
  profileLabel?: string;
  simPhone?: string;
  variant?: 'full' | 'compact';
  onOpenSetupWizard?: () => void;
  onLog?: (level: 'info' | 'success' | 'warn' | 'error', en: string, bn: string) => void;
}

type CheckVerdict =
  | {
      tone: 'success' | 'warn' | 'error' | 'info';
      en: string;
      bn: string;
    }
  | null;

export function SmsOtpArrivalChecker({
  lang,
  pairingCode,
  profileLabel = '',
  simPhone = '',
  variant = 'full',
  onOpenSetupWizard,
  onLog,
}: SmsOtpArrivalCheckerProps) {
  const [checking, setChecking] = useState(false);
  const [e2eTesting, setE2eTesting] = useState(false);
  const [listening, setListening] = useState(false);
  const [listenRemainingSec, setListenRemainingSec] = useState(0);
  const [expanded, setExpanded] = useState(variant === 'full');
  const [showLinksPanel, setShowLinksPanel] = useState(variant === 'full');
  const [result, setResult] = useState<SmsOtpBridgeCheckResult | null>(null);
  const [verdict, setVerdict] = useState<CheckVerdict>(null);
  const [relayInput, setRelayInput] = useState<string>(() => getSavedRelayBaseUrl() || getPublicOrigin());
  const [relaySavedFeedback, setRelaySavedFeedback] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string>('');

  const listenTimerRef = useRef<number | null>(null);
  const listenPollRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const onLogRef = useRef(onLog);
  onLogRef.current = onLog;

  const inExt = isChromeExtension();
  const cleanCode = String(pairingCode || '').trim().toUpperCase();

  // Compute the display origin for SMS Sender App links (always valid https://...)
  const normalizedInputOrigin = normalizeRelayBaseUrlInput(relayInput);
  const activeOrigin = normalizedInputOrigin || result?.relayBaseUrl || getPublicOrigin();
  const webhookLink = cleanCode
    ? `${activeOrigin}/api/otp/receive/${encodeURIComponent(cleanCode)}`
    : `${activeOrigin}/api/otp/receive/YOUR-CODE`;
  const pushApiLink = `${activeOrigin}/api/otp/push`;
  const mobileSenderLink = cleanCode
    ? `${activeOrigin}/?mode=mobile-sender&pair=${encodeURIComponent(cleanCode)}`
    : `${activeOrigin}/?mode=mobile-sender`;

  // Only pass an explicit override when user actually customized the URL (so web mode stays same-origin)
  const getCustomRelayOverride = (): string | undefined => {
    const saved = getSavedRelayBaseUrl();
    if (saved) return saved;
    if (normalizedInputOrigin && normalizedInputOrigin !== getPublicOrigin()) {
      return normalizedInputOrigin;
    }
    return undefined;
  };

  const stopListening = () => {
    if (listenTimerRef.current !== null) {
      window.clearInterval(listenTimerRef.current);
      listenTimerRef.current = null;
    }
    if (listenPollRef.current !== null) {
      window.clearInterval(listenPollRef.current);
      listenPollRef.current = null;
    }
    setListening(false);
    setListenRemainingSec(0);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopListening();
    };
  }, []);

  const copyText = async (key: string, text: string, labelEn: string, labelBn: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        if (mountedRef.current) setCopiedKey((cur) => (cur === key ? '' : cur));
      }, 1800);
      onLogRef.current?.('success', `Copied ${labelEn}: ${text}`, `${labelBn} কপি করা হয়েছে: ${text}`);
    } catch {
      onLogRef.current?.('error', 'Clipboard copy failed.', 'ক্লিপবোর্ডে কপি করা যায়নি।');
    }
  };

  const handleSaveRelayUrl = () => {
    const saved = saveCustomRelayBaseUrl(relayInput);
    if (!saved) {
      setVerdict({
        tone: 'warn',
        en: 'Enter a valid http:// or https:// Relay Server URL (e.g. https://...run.app).',
        bn: 'সঠিক http:// বা https:// রিলে সার্ভার লিংক দিন (যেমন: https://...run.app)।',
      });
      return;
    }
    setRelayInput(saved);
    setRelaySavedFeedback(true);
    window.setTimeout(() => {
      if (mountedRef.current) setRelaySavedFeedback(false);
    }, 2000);
    onLogRef.current?.(
      'success',
      `Saved Relay Server URL for SMS Sender & Extension: ${saved}`,
      `SMS Sender ও এক্সটেনশনের জন্য রিলে সার্ভার লিংক সেভ হয়েছে: ${saved}`
    );
  };

  const handleResetRelayUrl = () => {
    saveCustomRelayBaseUrl('');
    const defOrigin = getPublicOrigin();
    setRelayInput(defOrigin);
    onLogRef.current?.(
      'info',
      `Reset Relay Server URL to default: ${defOrigin}`,
      `রিলে সার্ভার লিংক ডিফল্টে রিসেট হয়েছে: ${defOrigin}`
    );
  };

  const buildVerdictFromResult = (res: SmsOtpBridgeCheckResult): CheckVerdict => {
    if (!res.relayReachable) {
      return {
        tone: 'error',
        en: `Relay server unreachable (${res.relayError || res.error || 'network error'}). Check the Relay Server URL below or open the Web Portal once.`,
        bn: `রিলে সার্ভারে সংযোগ পাওয়া যায়নি (${res.relayError || res.error || 'নেটওয়ার্ক সমস্যা'})। নিচের রিলে সার্ভার লিংক যাচাই করে সেভ করুন অথবা পোর্টাল ওপেন করে পুনরায় চেক করুন।`,
      };
    }
    if (res.inExtension && !res.appEnabled) {
      return {
        tone: 'warn',
        en: 'Extension power is OFF. Turn ON the extension to receive OTPs.',
        bn: 'এক্সটেনশন বন্ধ (OFF) আছে। OTP পেতে এক্সটেনশন চালু (ON) করুন।',
      };
    }
    if (res.inExtension && !res.autoSyncEnabled) {
      return {
        tone: 'warn',
        en: 'Auto OTP Sync is turned OFF in Extension. Enable Auto Sync so SMS Sender OTPs arrive automatically.',
        bn: 'এক্সটেনশনে Auto OTP Sync বন্ধ আছে। SMS Sender থেকে অটো OTP পেতে Auto Sync চালু করুন।',
      };
    }
    if (res.inExtension && !res.pairingCodeConfigured) {
      return {
        tone: 'warn',
        en: `Pairing code ${res.pairingCode} is not saved in Extension yet. Save profile / pairing code first.`,
        bn: `পেয়ারিং কোড ${res.pairingCode} এক্সটেনশনে সেভ নেই। আগে প্রোফাইল/পেয়ারিং কোড সেভ করুন।`,
      };
    }
    if (res.lastBlockedOtp) {
      return {
        tone: 'warn',
        en: `OTP ${res.lastBlockedOtp.otpCode} arrived from SMS Sender App, but Extension blocked it (${res.lastBlockedOtp.reason}). Match profile SIM number!`,
        bn: `SMS Sender App থেকে OTP (${res.lastBlockedOtp.otpCode}) এসেছে কিন্তু এক্সটেনশন ব্লক করেছে (${res.lastBlockedOtp.reason})। প্রোফাইলের সিম নাম্বার মিলিয়ে নিন!`,
      };
    }
    if (res.extensionReceived && res.extLatestOtp) {
      return {
        tone: 'success',
        en: `Confirmed! OTP ${res.extLatestOtp.otpCode} (${res.extLatestOtp.sender}) arrived in Extension ${res.extLatestOtp.ageSec}s ago.`,
        bn: `নিশ্চিত! SMS Sender থেকে OTP ${res.extLatestOtp.otpCode} (${res.extLatestOtp.sender}) ${res.extLatestOtp.ageSec} সেকেন্ড আগে এক্সটেনশনে এসেছে।`,
      };
    }
    if (res.serverLatestOtp && !res.extensionReceived) {
      return {
        tone: 'warn',
        en: `OTP ${res.serverLatestOtp.otpCode} reached Relay Server (${res.serverLatestOtp.ageSec}s ago) from SMS App, but has not been confirmed in Extension yet.`,
        bn: `SMS Sender App থেকে OTP (${res.serverLatestOtp.otpCode}) সার্ভারে এসেছে (${res.serverLatestOtp.ageSec}সে. আগে), তবে এক্সটেনশনে এখনো কনফার্ম হয়নি।`,
      };
    }
    if (res.smsAppOnline) {
      return {
        tone: 'info',
        en: `SMS Sender App is ONLINE (${res.device.deviceName || 'Android Phone'}) & Extension is ready (${res.latencyMs}ms). Send a test SMS or tap Live Listen!`,
        bn: `SMS Sender App অনলাইন (${res.device.deviceName || 'Android Phone'}) এবং এক্সটেনশন প্রস্তুত (${res.latencyMs}ms)। রিয়েল SMS চেক করতে ফোন SMS চেক চাপুন!`,
      };
    }
    return {
      tone: 'info',
      en: `Relay Server OK (${res.latencyMs}ms), but no recent SMS/heartbeat received from SMS Sender App for ${res.pairingCode} yet. Paste the App Link below into your phone's SMS Sender App.`,
      bn: `সার্ভার সংযুক্ত (${res.latencyMs}ms), তবে ${res.pairingCode} কোডে SMS Sender App থেকে এখনো কোনো SMS বা হার্টবিট আসেনি। নিচের অ্যাপ লিংকটি আপনার ফোনের SMS Sender App-এ সেট করুন।`,
    };
  };

  const handleCheckNow = async () => {
    if (!cleanCode || checking) return;
    setExpanded(true);
    setChecking(true);
    try {
      const res = await checkExtSmsOtpBridge(cleanCode, getCustomRelayOverride());
      if (!mountedRef.current) return;
      setResult(res);
      if (res.relayBaseUrl && !getSavedRelayBaseUrl()) {
        setRelayInput(res.relayBaseUrl);
      }
      if (!res.relayReachable) {
        setShowLinksPanel(true);
      }
      const nextVerdict = buildVerdictFromResult(res);
      setVerdict(nextVerdict);
      if (nextVerdict) {
        onLogRef.current?.(
          nextVerdict.tone === 'error'
            ? 'error'
            : nextVerdict.tone === 'warn'
            ? 'warn'
            : nextVerdict.tone === 'success'
            ? 'success'
            : 'info',
          `[SMS→Ext Check] ${nextVerdict.en}`,
          `[SMS→এক্সটেনশন চেক] ${nextVerdict.bn}`
        );
      }
    } finally {
      if (mountedRef.current) setChecking(false);
    }
  };

  const handleLiveListenRealSms = async () => {
    if (!cleanCode) return;
    if (listening) {
      stopListening();
      return;
    }
    setExpanded(true);
    setChecking(true);
    const relayOverride = getCustomRelayOverride();
    const baseline = await checkExtSmsOtpBridge(cleanCode, relayOverride);
    if (!mountedRef.current) return;
    setChecking(false);
    setResult(baseline);

    if (!baseline.relayReachable) {
      setShowLinksPanel(true);
      setVerdict(buildVerdictFromResult(baseline));
      return;
    }

    const baseServerId = baseline.serverLatestOtp?.id || '';
    const baseExtId = baseline.extLatestOtp?.id || '';
    const baseBlockedId = baseline.lastBlockedOtp?.id || '';
    const startedAt = Date.now();
    const durationSec = 30;

    setListening(true);
    setListenRemainingSec(durationSec);
    setVerdict({
      tone: 'info',
      en: `Listening for 30s — now send any SMS/OTP from your phone's SMS Sender App (Pairing: ${cleanCode})...`,
      bn: `৩০ সেকেন্ড লাইভ চেক চলছে — এখনই আপনার ফোনের SMS Sender App থেকে একটি SMS/OTP পাঠান (কোড: ${cleanCode})...`,
    });

    listenTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, durationSec - Math.floor((Date.now() - startedAt) / 1000));
      if (!mountedRef.current) return;
      setListenRemainingSec(left);
      if (left <= 0) {
        stopListening();
        setShowLinksPanel(true);
        setVerdict({
          tone: 'warn',
          en: `30s elapsed — no new SMS arrived from SMS Sender App for ${cleanCode}. Copy the App Link below into your phone's SMS Sender App and check SMS permission.`,
          bn: `৩০ সেকেন্ডে ${cleanCode} কোডে SMS Sender App থেকে নতুন কোনো OTP আসেনি। নিচের অ্যাপ লিংকটি ফোনের SMS Sender App-এ সেট করে আবার চেষ্টা করুন।`,
        });
      }
    }, 500);

    listenPollRef.current = window.setInterval(() => {
      void (async () => {
        const snap = await checkExtSmsOtpBridge(cleanCode, relayOverride);
        if (!mountedRef.current) return;
        setResult(snap);

        const newExtOtp =
          snap.extLatestOtp && snap.extLatestOtp.id && snap.extLatestOtp.id !== baseExtId
            ? snap.extLatestOtp
            : null;
        const newBlockedOtp =
          snap.lastBlockedOtp &&
          snap.lastBlockedOtp.id &&
          snap.lastBlockedOtp.id !== baseBlockedId
            ? snap.lastBlockedOtp
            : null;
        const newServerOtp =
          snap.serverLatestOtp &&
          snap.serverLatestOtp.id &&
          snap.serverLatestOtp.id !== baseServerId
            ? snap.serverLatestOtp
            : null;

        if (newExtOtp) {
          stopListening();
          const msgEn = `Verified! Real OTP ${newExtOtp.otpCode} from "${newExtOtp.sender}" arrived in Chrome Extension!`;
          const msgBn = `সফল! SMS Sender App থেকে রিয়েল OTP ${newExtOtp.otpCode} (${newExtOtp.sender}) এক্সটেনশনে পৌঁছেছে!`;
          setVerdict({tone: 'success', en: msgEn, bn: msgBn});
          onLogRef.current?.('success', msgEn, msgBn);
          return;
        }

        if (newBlockedOtp) {
          stopListening();
          const msgEn = `SMS reached Extension (${newBlockedOtp.otpCode}) but was BLOCKED: ${newBlockedOtp.reason}. Check SIM number!`;
          const msgBn = `ফোন থেকে OTP (${newBlockedOtp.otpCode}) এসেছে কিন্তু এক্সটেনশনে ব্লক হয়েছে: ${newBlockedOtp.reason}। সিম নাম্বার চেক করুন!`;
          setVerdict({tone: 'warn', en: msgEn, bn: msgBn});
          onLogRef.current?.('warn', msgEn, msgBn);
          return;
        }

        if (newServerOtp && !snap.inExtension) {
          if (newServerOtp.consumed) {
            stopListening();
            const msgEn = `Verified! Real OTP ${newServerOtp.otpCode} from "${newServerOtp.sender}" was received & acknowledged by Extension!`;
            const msgBn = `সফল! ফোন থেকে রিয়েল OTP ${newServerOtp.otpCode} (${newServerOtp.sender}) এক্সটেনশনে সফলভাবে পৌঁছেছে!`;
            setVerdict({tone: 'success', en: msgEn, bn: msgBn});
            onLogRef.current?.('success', msgEn, msgBn);
          } else {
            setVerdict({
              tone: 'info',
              en: `OTP ${newServerOtp.otpCode} arrived on Relay Server — waiting for Chrome Extension to pull it...`,
              bn: `ফোন থেকে OTP ${newServerOtp.otpCode} সার্ভারে এসেছে — এক্সটেনশন রিসিভ করার জন্য অপেক্ষা করছে...`,
            });
          }
        }
      })();
    }, 1500);
  };

  const handleEndToEndPingTest = async () => {
    if (!cleanCode || e2eTesting) return;
    stopListening();
    setExpanded(true);
    setE2eTesting(true);
    const testOtp = String(Math.floor(100000 + Math.random() * 899999));
    const relayOverride = getCustomRelayOverride();
    const t0 = Date.now();
    setVerdict({
      tone: 'info',
      en: `Sending live test OTP (${testOtp}) via Relay Server and verifying Chrome Extension receives it...`,
      bn: `লাইভ টেস্ট OTP (${testOtp}) পাঠিয়ে এক্সটেনশনে পৌঁছাচ্ছে কিনা যাচাই হচ্ছে...`,
    });

    try {
      const pushData = await pushExtTestOtpBridge({
        pairingCode: cleanCode,
        otpCode: testOtp,
        simPhone,
        relayBaseUrl: relayOverride,
      });
      if (!mountedRef.current) return;
      if (!pushData.ok) {
        setShowLinksPanel(true);
        setVerdict({
          tone: 'error',
          en: `Test push failed (${pushData.error || 'network error'}). Check the Relay Server URL below and try again.`,
          bn: `টেস্ট OTP পাঠানো যায়নি (${pushData.error || 'নেটওয়ার্ক সমস্যা'})। নিচের রিলে সার্ভার লিংক চেক করে আবার চেষ্টা করুন।`,
        });
        return;
      }

      const pushedId = String(pushData.id || '');
      let latestSnap: SmsOtpBridgeCheckResult | null = null;
      let confirmed = false;

      for (let attempt = 0; attempt < 5; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => window.setTimeout(r, 850));
        }
        const snap = await checkExtSmsOtpBridge(cleanCode, relayOverride);
        if (!mountedRef.current) return;
        latestSnap = snap;
        setResult(snap);

        if (
          (snap.extLatestOtp &&
            (snap.extLatestOtp.id === pushedId || snap.extLatestOtp.otpCode === testOtp)) ||
          (snap.serverLatestOtp &&
            snap.serverLatestOtp.id === pushedId &&
            snap.serverLatestOtp.consumed)
        ) {
          confirmed = true;
          break;
        }
        if (
          snap.lastBlockedOtp &&
          (snap.lastBlockedOtp.id === pushedId || snap.lastBlockedOtp.otpCode === testOtp)
        ) {
          break;
        }
      }

      const elapsedMs = Math.max(1, Date.now() - t0);
      if (confirmed) {
        const msgEn = `End-to-End PASS! Test OTP ${testOtp} arrived in Chrome Extension in ${elapsedMs}ms.`;
        const msgBn = `এন্ড-টু-এন্ড সফল! টেস্ট OTP ${testOtp} মাত্র ${elapsedMs}ms-এ এক্সটেনশনে পৌঁছেছে।`;
        setVerdict({tone: 'success', en: msgEn, bn: msgBn});
        onLogRef.current?.('success', msgEn, msgBn);
      } else if (latestSnap?.lastBlockedOtp) {
        const msgEn = `Relay Server OK, but Extension blocked test OTP ${testOtp}: ${latestSnap.lastBlockedOtp.reason}.`;
        const msgBn = `সার্ভার ঠিক আছে, তবে এক্সটেনশন টেস্ট OTP (${testOtp}) ব্লক করেছে: ${latestSnap.lastBlockedOtp.reason}।`;
        setVerdict({tone: 'warn', en: msgEn, bn: msgBn});
        onLogRef.current?.('warn', msgEn, msgBn);
      } else {
        const msgEn = inExt
          ? `Test OTP ${testOtp} reached Relay Server, but Extension did not receive it yet. Ensure Extension is ON and Auto Sync is enabled.`
          : `Test OTP ${testOtp} reached Relay Server (${latestSnap?.latencyMs || 0}ms)! Make sure Chrome Extension is installed with Pairing Code ${cleanCode} to receive it.`;
        const msgBn = inExt
          ? `টেস্ট OTP ${testOtp} সার্ভারে পৌঁছেছে, তবে এক্সটেনশন রিসিভ করেনি। এক্সটেনশন ON ও Auto Sync চালু আছে কিনা দেখুন।`
          : `টেস্ট OTP ${testOtp} সার্ভারে সফলভাবে পৌঁছেছে (${latestSnap?.latencyMs || 0}ms)! এক্সটেনশনে (${cleanCode} কোডে) অটো রিসিভ হচ্ছে কিনা চেক করুন।`;
        setVerdict({tone: 'warn', en: msgEn, bn: msgBn});
        onLogRef.current?.('warn', msgEn, msgBn);
      }
    } catch {
      setShowLinksPanel(true);
      setVerdict({
        tone: 'error',
        en: 'Network error while running end-to-end OTP test. Verify Relay Server URL below.',
        bn: 'এন্ড-টু-এন্ড OTP টেস্ট করার সময় নেটওয়ার্ক সমস্যা হয়েছে। নিচের রিলে সার্ভার লিংক যাচাই করুন।',
      });
    } finally {
      if (mountedRef.current) setE2eTesting(false);
    }
  };

  const linksSetupBox = showLinksPanel && (
    <div className="rounded-lg border border-cyan-500/35 bg-white/85 dark:bg-[#06101B] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">
          <Link2 className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
          <span>
            {lang === 'en'
              ? 'SMS Sender App Links & Relay Server Setup'
              : 'SMS Sender App-এ বসানোর লিংক ও রিলে সার্ভার সেটআপ'}
          </span>
        </span>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">
          {lang === 'en'
            ? 'Copy & paste into your Android SMS Sender / Forwarder App'
            : 'কপি করে আপনার ফোনের SMS Sender / Forwarder অ্যাপে বসান'}
        </span>
      </div>

      {/* 1. SMS Forwarder Universal Webhook Link */}
      <div className="space-y-1">
        <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          {lang === 'en'
            ? '1. Universal SMS Forwarder Webhook Link (GET / POST — Recommended):'
            : '১. SMS Forwarder / Webhook লিংক (GET / POST — সবচেয়ে সহজ):'}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            readOnly
            value={webhookLink}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1726] px-2 py-1 font-mono text-[10.5px] text-emerald-700 dark:text-emerald-300"
          />
          <button
            type="button"
            onClick={() => void copyText('webhook', webhookLink, 'SMS Webhook Link', 'SMS Webhook লিংক')}
            className="inline-flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/22 px-2 py-1 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer shrink-0"
          >
            {copiedKey === 'webhook' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedKey === 'webhook' ? (lang === 'en' ? 'Copied' : 'কপি হয়েছে') : lang === 'en' ? 'Copy' : 'কপি'}</span>
          </button>
        </div>
      </div>

      {/* 2. Slot Master Android APK Push API Link */}
      <div className="space-y-1">
        <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          {lang === 'en'
            ? '2. Slot Master Android SMS Sender App Push API Link (POST):'
            : '২. SMS Sender APK-এর Push API লিংক (POST):'}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            readOnly
            value={pushApiLink}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1726] px-2 py-1 font-mono text-[10.5px] text-cyan-700 dark:text-cyan-300"
          />
          <button
            type="button"
            onClick={() => void copyText('push', pushApiLink, 'Push API Link', 'Push API লিংক')}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/22 px-2 py-1 text-[10.5px] font-bold text-cyan-800 dark:text-cyan-300 cursor-pointer shrink-0"
          >
            {copiedKey === 'push' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedKey === 'push' ? (lang === 'en' ? 'Copied' : 'কপি হয়েছে') : lang === 'en' ? 'Copy' : 'কপি'}</span>
          </button>
        </div>
      </div>

      {/* 3. Mobile Browser Sender Link */}
      <div className="space-y-1">
        <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          {lang === 'en'
            ? '3. Mobile Browser Quick OTP Sender Link:'
            : '৩. মোবাইলের ব্রাউজার থেকে দ্রুত OTP পাঠানোর লিংক:'}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            readOnly
            value={mobileSenderLink}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1726] px-2 py-1 font-mono text-[10.5px] text-amber-700 dark:text-amber-300"
          />
          <button
            type="button"
            onClick={() =>
              void copyText('mobile', mobileSenderLink, 'Mobile Sender Link', 'মোবাইল সেন্ডার লিংক')
            }
            className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/22 px-2 py-1 text-[10.5px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer shrink-0"
          >
            {copiedKey === 'mobile' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedKey === 'mobile' ? (lang === 'en' ? 'Copied' : 'কপি হয়েছে') : lang === 'en' ? 'Copy' : 'কপি'}</span>
          </button>
        </div>
      </div>

      {/* Custom Relay Server URL Override */}
      <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800 space-y-1">
        <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          {lang === 'en'
            ? 'Relay Server Base URL (Optional — edit if using a custom server URL):'
            : 'রিলে সার্ভার মূল লিংক (কাস্টম সার্ভার ব্যবহার করলে এখানে সেট করে সেভ করুন):'}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="url"
            value={relayInput}
            onChange={(e) => setRelayInput(e.target.value)}
            placeholder="https://..."
            className="flex-1 min-w-[200px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1726] px-2 py-1 font-mono text-[10.5px] text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveRelayUrl}
            className="inline-flex items-center gap-1 rounded bg-cyan-600 hover:bg-cyan-500 px-2.5 py-1 text-[10.5px] font-bold text-white cursor-pointer"
          >
            {relaySavedFeedback ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
            <span>
              {relaySavedFeedback
                ? lang === 'en'
                  ? 'Saved'
                  : 'সেভ হয়েছে'
                : lang === 'en'
                ? 'Save URL'
                : 'লিংক সেভ'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleResetRelayUrl}
            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{lang === 'en' ? 'Default' : 'ডিফল্ট'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  const pipelineDetails = result && (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
      {/* Stage 1: SMS Sender App */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#070E17] p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
            <Smartphone className="h-3 w-3 text-cyan-500 shrink-0" />
            <span>{lang === 'en' ? '1. SMS Sender App' : '১. SMS Sender App'}</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
              result.smsAppOnline
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            {result.smsAppOnline
              ? lang === 'en'
                ? 'ONLINE'
                : 'অনলাইন'
              : lang === 'en'
              ? 'NO SIGNAL'
              : 'সিগন্যাল নেই'}
          </span>
        </div>
        <div className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-snug">
          {result.device.deviceName ? (
            <div className="truncate font-medium text-slate-800 dark:text-slate-200">
              {result.device.deviceName}
              {result.device.simPhone ? ` · ${result.device.simPhone}` : ''}
            </div>
          ) : (
            <div>
              {lang === 'en' ? 'Waiting for phone heartbeat/SMS' : 'ফোন অ্যাপের সিগন্যালের অপেক্ষায়'}
            </div>
          )}
          {result.serverLatestOtp && (
            <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
              {lang === 'en' ? 'Last OTP:' : 'শেষ OTP:'} {result.serverLatestOtp.otpCode} (
              {result.serverLatestOtp.ageSec}s)
            </div>
          )}
        </div>
      </div>

      {/* Stage 2: Relay Server */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#070E17] p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
            <Server className="h-3 w-3 text-indigo-500 shrink-0" />
            <span>{lang === 'en' ? '2. Relay Server' : '২. রিলে সার্ভার'}</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
              result.relayReachable
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {result.relayReachable ? `${result.latencyMs}ms` : lang === 'en' ? 'ERROR' : 'সমস্যা'}
          </span>
        </div>
        <div className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-snug">
          {result.relayReachable ? (
            <>
              <div className="font-mono text-slate-800 dark:text-slate-200">
                {lang === 'en' ? 'Code:' : 'কোড:'} {result.pairingCode}
              </div>
              <div className="text-[10px]">
                {lang === 'en'
                  ? `${result.serverRecentCount} OTP(s) in last 3m`
                  : `গত ৩ মিনিটে ${result.serverRecentCount}টি OTP`}
              </div>
            </>
          ) : (
            <div className="text-rose-600 dark:text-rose-400 truncate">
              {result.relayError || result.error || 'Unreachable'}
            </div>
          )}
        </div>
      </div>

      {/* Stage 3: Chrome Extension */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#070E17] p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
            <Puzzle className="h-3 w-3 text-emerald-500 shrink-0" />
            <span>{lang === 'en' ? '3. Chrome Extension' : '৩. ক্রোম এক্সটেনশন'}</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
              result.lastBlockedOtp
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : result.extensionReceived
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {result.lastBlockedOtp
              ? lang === 'en'
                ? 'BLOCKED'
                : 'ব্লকড'
              : result.extensionReceived
              ? lang === 'en'
                ? 'RECEIVED'
                : 'পৌঁছেছে'
              : lang === 'en'
              ? 'WAITING'
              : 'অপেক্ষায়'}
          </span>
        </div>
        <div className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-snug">
          {result.extLatestOtp ? (
            <>
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                OTP: {result.extLatestOtp.otpCode}{' '}
                <span className="font-normal text-slate-500">({result.extLatestOtp.ageSec}s)</span>
              </div>
              <div className="text-[10px] truncate">
                {result.extLatestOtp.targetProfileLabel || result.extLatestOtp.sender}
              </div>
            </>
          ) : result.lastBlockedOtp ? (
            <div className="text-rose-600 dark:text-rose-400 text-[10px]">
              {result.lastBlockedOtp.otpCode} · {result.lastBlockedOtp.reason}
            </div>
          ) : (
            <div>
              {result.inExtension
                ? result.autoSyncEnabled
                  ? lang === 'en'
                    ? 'Auto Sync ON · Ready'
                    : 'Auto Sync চালু · প্রস্তুত'
                  : lang === 'en'
                  ? 'Auto Sync is OFF'
                  : 'Auto Sync বন্ধ আছে'
                : lang === 'en'
                ? 'Web view · checks server ACK'
                : 'ওয়েব ভিউ · সার্ভার ACK চেক'}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const verdictBanner = verdict && (
    <div
      className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium leading-snug ${
        verdict.tone === 'success'
          ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
          : verdict.tone === 'warn'
          ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-200'
          : verdict.tone === 'error'
          ? 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-200'
          : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-900 dark:text-cyan-200'
      }`}
    >
      {verdict.tone === 'success' ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-500" />
      ) : verdict.tone === 'warn' || verdict.tone === 'error' ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-cyan-500" />
      )}
      <span>{lang === 'en' ? verdict.en : verdict.bn}</span>
    </div>
  );

  if (variant === 'compact') {
    return (
      <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-[#081917] px-3 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {lang === 'en'
                ? 'SMS Sender → Extension OTP Check:'
                : 'SMS Sender → এক্সটেনশন OTP চেক:'}
            </span>
            <span className="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              {cleanCode || '---'}
            </span>
            {profileLabel && (
              <span className="hidden md:inline text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                ({profileLabel})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!cleanCode || checking}
              onClick={() => void handleCheckNow()}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-600/50 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              {checking ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>{lang === 'en' ? 'Check OTP' : 'এখনই চেক'}</span>
            </button>

            <button
              type="button"
              disabled={!cleanCode || e2eTesting}
              onClick={() => void handleLiveListenRealSms()}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                listening
                  ? 'border-rose-500 bg-rose-600 hover:bg-rose-500 text-white'
                  : 'border-cyan-500/50 bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
              }`}
            >
              {listening ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <Radio className="h-3 w-3" />
              )}
              <span>
                {listening
                  ? lang === 'en'
                    ? `Listening (${listenRemainingSec}s)`
                    : `শুনছে (${listenRemainingSec}সে.)`
                  : lang === 'en'
                  ? 'Live Phone SMS Test'
                  : 'ফোন SMS চেক'}
              </span>
            </button>

            <button
              type="button"
              disabled={!cleanCode || e2eTesting || listening}
              onClick={() => void handleEndToEndPingTest()}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/12 hover:bg-amber-500/22 disabled:opacity-45 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap transition-colors"
            >
              {e2eTesting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Zap className="h-3 w-3" />
              )}
              <span>{lang === 'en' ? 'E2E Test' : 'টেস্ট পিং'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setShowLinksPanel((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                showLinksPanel
                  ? 'border-cyan-500 bg-cyan-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#0B1726] text-slate-700 dark:text-slate-200 hover:border-cyan-500/60'
              }`}
            >
              <Link2 className="h-3 w-3" />
              <span>{lang === 'en' ? 'App Links' : 'অ্যাপ লিংক'}</span>
            </button>

            {(result || verdict || showLinksPanel) && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Collapse' : 'Expand'}
                className="rounded p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {expanded && (verdict || result || showLinksPanel) && (
          <div className="space-y-2 pt-1 border-t border-emerald-500/20">
            {verdictBanner}
            {pipelineDetails}
            {linksSetupBox}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/[0.04] dark:bg-[#081716] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500 shrink-0" />
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'SMS Sender App → Chrome Extension OTP Checker'
                : 'SMS Sender App থেকে এক্সটেনশনে OTP আসছে কিনা চেক করুন'}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? `Verify live delivery from your Android SMS Sender App to Extension for Pairing Code ${cleanCode || '---'}.`
                : `পেয়ারিং কোড ${cleanCode || '---'}-এ ফোনের SMS Sender App থেকে এক্সটেনশনে OTP পৌঁছাচ্ছে কিনা লাইভ যাচাই করুন।`}
            </p>
          </div>
        </div>
        <span className="rounded bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          {cleanCode || '---'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!cleanCode || checking}
          onClick={() => void handleCheckNow()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-3 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>{lang === 'en' ? 'Check OTP Arrival Now' : 'এখনই OTP চেক করুন'}</span>
        </button>

        <button
          type="button"
          disabled={!cleanCode || e2eTesting}
          onClick={() => void handleLiveListenRealSms()}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
            listening
              ? 'border-rose-500 bg-rose-600 hover:bg-rose-500 text-white'
              : 'border-cyan-500/50 bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
          }`}
        >
          {listening ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Radio className="h-3.5 w-3.5" />
          )}
          <span>
            {listening
              ? lang === 'en'
                ? `Stop Listening (${listenRemainingSec}s)`
                : `বন্ধ করুন (${listenRemainingSec}সে. বাকি)`
              : lang === 'en'
              ? 'Listen for Real Phone SMS (30s)'
              : 'ফোন থেকে রিয়েল SMS চেক (৩০সে.)'}
          </span>
        </button>

        <button
          type="button"
          disabled={!cleanCode || e2eTesting || listening}
          onClick={() => void handleEndToEndPingTest()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/12 hover:bg-amber-500/22 disabled:opacity-45 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer transition-colors"
        >
          {e2eTesting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Zap className="h-3.5 w-3.5" />
          )}
          <span>{lang === 'en' ? '1-Click End-to-End Test' : '১-ক্লিক এন্ড-টু-এন্ড টেস্ট'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLinksPanel((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
            showLinksPanel
              ? 'border-cyan-500 bg-cyan-600 text-white'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1726] text-slate-700 dark:text-slate-200'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{lang === 'en' ? 'SMS App Links' : 'অ্যাপ লিংক দেখুন'}</span>
        </button>

        {onOpenSetupWizard && (
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/50 bg-indigo-500/12 hover:bg-indigo-500/20 px-3 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer transition-colors"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Setup Wizard' : 'সেটআপ উইজার্ড'}</span>
          </button>
        )}
      </div>

      {verdictBanner}
      {pipelineDetails}
      {linksSetupBox}
    </div>
  );
}
