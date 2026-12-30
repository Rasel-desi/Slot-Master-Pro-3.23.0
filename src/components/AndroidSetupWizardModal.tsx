import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Puzzle,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Square,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {Language, ProfileSettings} from '../types';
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

interface AndroidSetupWizardModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  liveSyncEnabled: boolean;
  onToggleLiveSync: () => void;
  onOpenMobileSender: () => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

type WizardStep = 1 | 2 | 3 | 4;
type CompanionMode = 'forwarder' | 'apk' | 'mobile_web';

function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${out.slice(0, 3)}-${out.slice(3)}`;
}

function formatPairingCodeInput(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  return cleaned;
}

function normalizeFinalPairingCode(raw: string): string {
  const stripped = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (stripped.length === 6) {
    return `${stripped.slice(0, 3)}-${stripped.slice(3)}`;
  }
  return stripped.slice(0, 12);
}

export function AndroidSetupWizardModal({
  open,
  onClose,
  lang,
  profiles,
  activeProfile,
  onSelectProfile,
  onUpdateProfile,
  liveSyncEnabled,
  onToggleLiveSync,
  onOpenMobileSender,
  onLog,
}: AndroidSetupWizardModalProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [pairingDraft, setPairingDraft] = useState<string>(activeProfile.androidPairingCode || '');
  const [simDraft, setSimDraft] = useState<string>(
    activeProfile.simPhone ?? activeProfile.phone ?? ''
  );
  const [relayUrlDraft, setRelayUrlDraft] = useState<string>(
    () => getSavedRelayBaseUrl() || getPublicOrigin()
  );
  const [companionMode, setCompanionMode] = useState<CompanionMode>('forwarder');
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [step1Saved, setStep1Saved] = useState(false);
  const [relaySaving, setRelaySaving] = useState(false);
  const [relayCheckStatus, setRelayCheckStatus] = useState<{
    ok: boolean;
    latencyMs?: number;
    text: string;
  } | null>(null);

  // Step 4 verification states
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [e2eBusy, setE2eBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [listenSecLeft, setListenSecLeft] = useState(0);
  const [verifyResult, setVerifyResult] = useState<SmsOtpBridgeCheckResult | null>(null);
  const [verifyBanner, setVerifyBanner] = useState<{
    tone: 'success' | 'warn' | 'error' | 'info';
    text: string;
  } | null>(null);

  const listenTickRef = useRef<number | null>(null);
  const listenPollRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const inExt = isChromeExtension();

  const stopListening = () => {
    if (listenTickRef.current !== null) {
      window.clearInterval(listenTickRef.current);
      listenTickRef.current = null;
    }
    if (listenPollRef.current !== null) {
      window.clearInterval(listenPollRef.current);
      listenPollRef.current = null;
    }
    setListening(false);
    setListenSecLeft(0);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopListening();
    };
  }, []);

  // Re-sync drafts whenever modal opens or user switches profile in Step 1
  useEffect(() => {
    if (!open) {
      stopListening();
      return;
    }
    setPairingDraft(activeProfile.androidPairingCode || '');
    setSimDraft(activeProfile.simPhone ?? activeProfile.phone ?? '');
    setRelayUrlDraft(getSavedRelayBaseUrl() || getPublicOrigin());
    setStep1Saved(false);
  }, [open, activeProfile.id, activeProfile.androidPairingCode, activeProfile.simPhone, activeProfile.phone]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopListening();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const cleanPairing = normalizeFinalPairingCode(pairingDraft || activeProfile.androidPairingCode);
  const pairingValid = cleanPairing.replace(/[^A-Z0-9]/g, '').length >= 4;
  const cleanSim = simDraft.replace(/[^\d+]/g, '').slice(0, 20);
  const normalizedRelay = normalizeRelayBaseUrlInput(relayUrlDraft);
  const effectiveOrigin = normalizedRelay || getSavedRelayBaseUrl() || getPublicOrigin();

  const webhookUrl = `${effectiveOrigin}/api/otp/receive/${encodeURIComponent(cleanPairing || 'ABC-123')}`;
  const pushApiUrl = `${effectiveOrigin}/api/otp/push`;
  const healthUrl = `${effectiveOrigin}/api/otp/health`;
  const heartbeatUrl = `${effectiveOrigin}/api/otp/heartbeat`;
  const mobileSenderUrl = `${effectiveOrigin}/?mode=mobile-sender&pair=${encodeURIComponent(cleanPairing || 'ABC-123')}`;
  const sampleJsonPayload = JSON.stringify(
    {
      pairingCode: cleanPairing || 'ABC-123',
      sender: '%from%',
      message: '%text%',
      simPhone: cleanSim || '017XXXXXXXX',
    },
    null,
    2
  );

  const getCustomRelayOverride = (): string | undefined => {
    const saved = getSavedRelayBaseUrl();
    if (saved) return saved;
    if (normalizedRelay && normalizedRelay !== getPublicOrigin()) {
      return normalizedRelay;
    }
    return undefined;
  };

  const copyField = async (key: string, value: string, labelEn: string, labelBn: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        if (mountedRef.current) setCopiedKey((cur) => (cur === key ? '' : cur));
      }, 1800);
      onLog('success', `Copied ${labelEn} from Setup Wizard.`, `সেটআপ উইজার্ড থেকে ${labelBn} কপি হয়েছে।`);
    } catch {
      onLog('error', 'Clipboard permission blocked.', 'ক্লিপবোর্ডে কপি করা যায়নি।');
    }
  };

  const persistStep1 = (): boolean => {
    if (!pairingValid) return false;
    const changed =
      cleanPairing !== activeProfile.androidPairingCode ||
      cleanSim !== (activeProfile.simPhone ?? activeProfile.phone ?? '');
    if (changed) {
      onUpdateProfile({
        ...activeProfile,
        androidPairingCode: cleanPairing,
        simPhone: cleanSim,
      });
      onLog(
        'success',
        `Saved Android pairing code (${cleanPairing}) and SIM (${cleanSim || 'not set'}) for ${activeProfile.label}.`,
        `${activeProfile.label} প্রোফাইলের পেয়ারিং কোড (${cleanPairing}) ও সিম (${cleanSim || 'দেওয়া হয়নি'}) সেভ হয়েছে।`
      );
    }
    setPairingDraft(cleanPairing);
    setStep1Saved(true);
    return true;
  };

  const handleSaveAndTestRelay = async () => {
    setRelaySaving(true);
    setRelayCheckStatus(null);
    try {
      const defaultOrigin = getPublicOrigin();
      if (normalizedRelay && normalizedRelay !== defaultOrigin) {
        saveCustomRelayBaseUrl(normalizedRelay);
        setRelayUrlDraft(normalizedRelay);
      } else if (!relayUrlDraft.trim()) {
        saveCustomRelayBaseUrl('');
        setRelayUrlDraft(defaultOrigin);
      } else if (!normalizedRelay) {
        setRelayCheckStatus({
          ok: false,
          text:
            lang === 'en'
              ? 'Please enter a valid http:// or https:// relay server URL.'
              : 'সঠিক http:// বা https:// রিলে সার্ভার লিংক দিন।',
        });
        return;
      }

      const res = await checkExtSmsOtpBridge(cleanPairing || 'ABC-123', getCustomRelayOverride());
      if (!mountedRef.current) return;
      if (res.relayReachable) {
        setRelayCheckStatus({
          ok: true,
          latencyMs: res.latencyMs,
          text:
            lang === 'en'
              ? `Relay server connected cleanly (${res.latencyMs}ms). Endpoints are ready!`
              : `রিলে সার্ভারে সংযোগ সফল হয়েছে (${res.latencyMs}ms)। ওয়েবহুক লিংক প্রস্তুত!`,
        });
        onLog(
          'success',
          `Verified relay server connectivity (${res.latencyMs}ms) in Setup Wizard.`,
          `সেটআপ উইজার্ডে রিলে সার্ভার সংযোগ সফল হয়েছে (${res.latencyMs}ms)।`
        );
      } else {
        setRelayCheckStatus({
          ok: false,
          text:
            lang === 'en'
              ? `Could not reach relay server: ${res.relayError || res.error || 'Network error'}`
              : `রিলে সার্ভারে সংযোগ পাওয়া যায়নি: ${res.relayError || res.error || 'নেটওয়ার্ক সমস্যা'}`,
        });
      }
    } finally {
      if (mountedRef.current) setRelaySaving(false);
    }
  };

  const handleResetRelayDefault = () => {
    saveCustomRelayBaseUrl('');
    const defOrigin = getPublicOrigin();
    setRelayUrlDraft(defOrigin);
    setRelayCheckStatus({
      ok: true,
      text:
        lang === 'en'
          ? `Reset to default relay server: ${defOrigin}`
          : `ডিফল্ট রিলে সার্ভারে রিসেট করা হয়েছে: ${defOrigin}`,
    });
  };

  const handleCheckStatusNow = async () => {
    if (!pairingValid || verifyBusy) return;
    setVerifyBusy(true);
    try {
      const res = await checkExtSmsOtpBridge(cleanPairing, getCustomRelayOverride());
      if (!mountedRef.current) return;
      setVerifyResult(res);
      if (!res.relayReachable) {
        setVerifyBanner({
          tone: 'error',
          text:
            lang === 'en'
              ? `Relay server unreachable (${res.relayError || res.error || 'error'}). Go back to Step 2 to check the URL.`
              : `রিলে সার্ভারে সংযোগ নেই (${res.relayError || res.error || 'সমস্যা'})। ধাপ ২-এ গিয়ে সার্ভার লিংক চেক করুন।`,
        });
      } else if (res.extensionReceived && res.extLatestOtp) {
        setVerifyBanner({
          tone: 'success',
          text:
            lang === 'en'
              ? `Verified! OTP ${res.extLatestOtp.otpCode} (${res.extLatestOtp.sender}) arrived in Extension ${res.extLatestOtp.ageSec}s ago.`
              : `নিশ্চিত! OTP ${res.extLatestOtp.otpCode} (${res.extLatestOtp.sender}) ${res.extLatestOtp.ageSec} সেকেন্ড আগে এক্সটেনশনে পৌঁছেছে।`,
        });
      } else if (res.lastBlockedOtp) {
        setVerifyBanner({
          tone: 'warn',
          text:
            lang === 'en'
              ? `OTP ${res.lastBlockedOtp.otpCode} reached Extension but was blocked (${res.lastBlockedOtp.reason}). Check SIM in Step 1.`
              : `OTP (${res.lastBlockedOtp.otpCode}) এক্সটেনশনে এলেও ব্লক হয়েছে (${res.lastBlockedOtp.reason})। ধাপ ১-এ সিম নাম্বার মিলিয়ে নিন।`,
        });
      } else if (res.smsAppOnline) {
        setVerifyBanner({
          tone: 'info',
          text:
            lang === 'en'
              ? `Phone is ONLINE (${res.device.deviceName || 'Android'}) & relay is fast (${res.latencyMs}ms). Run End-to-End Test or send a real SMS!`
              : `ফোন অনলাইন (${res.device.deviceName || 'Android'}) ও সার্ভার চালু (${res.latencyMs}ms)। এখন এন্ড-টু-এন্ড টেস্ট বা রিয়েল SMS পাঠিয়ে দেখুন!`,
        });
      } else {
        setVerifyBanner({
          tone: 'info',
          text:
            lang === 'en'
              ? `Relay Server OK (${res.latencyMs}ms). Waiting for your phone app or tap 1-Click End-to-End Test.`
              : `রিলে সার্ভার চালু (${res.latencyMs}ms)। ফোনের অ্যাপ থেকে SMS পাঠান অথবা নিচে ১-ক্লিক এন্ড-টু-এন্ড টেস্ট চাপুন।`,
        });
      }
    } finally {
      if (mountedRef.current) setVerifyBusy(false);
    }
  };

  const handleRunE2eTest = async () => {
    if (!pairingValid || e2eBusy) return;
    stopListening();
    setE2eBusy(true);
    const testOtp = String(Math.floor(100000 + Math.random() * 899999));
    const relayOverride = getCustomRelayOverride();
    const t0 = Date.now();
    setVerifyBanner({
      tone: 'info',
      text:
        lang === 'en'
          ? `Pushing live test OTP ${testOtp} through relay server and verifying pickup...`
          : `লাইভ টেস্ট OTP ${testOtp} রিলে সার্ভারে পাঠিয়ে যাচাই করা হচ্ছে...`,
    });

    try {
      const pushed = await pushExtTestOtpBridge({
        pairingCode: cleanPairing,
        otpCode: testOtp,
        simPhone: cleanSim,
        relayBaseUrl: relayOverride,
      });
      if (!mountedRef.current) return;
      if (!pushed.ok) {
        setVerifyBanner({
          tone: 'error',
          text:
            lang === 'en'
              ? `Test OTP push failed (${pushed.error || 'network error'}).`
              : `টেস্ট OTP পাঠানো যায়নি (${pushed.error || 'নেটওয়ার্ক সমস্যা'})।`,
        });
        return;
      }

      const pushedId = String(pushed.id || '');
      let latestSnap: SmsOtpBridgeCheckResult | null = null;
      let confirmed = false;

      for (let i = 0; i < 5; i++) {
        if (i > 0) await new Promise((r) => window.setTimeout(r, 800));
        const snap = await checkExtSmsOtpBridge(cleanPairing, relayOverride);
        if (!mountedRef.current) return;
        latestSnap = snap;
        setVerifyResult(snap);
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

      const ms = Math.max(1, Date.now() - t0);
      if (confirmed) {
        const msgEn = `Setup verified! Test OTP ${testOtp} delivered end-to-end in ${ms}ms.`;
        const msgBn = `সেটআপ সফল! টেস্ট OTP ${testOtp} মাত্র ${ms}ms-এ এক্সটেনশনে পৌঁছেছে।`;
        setVerifyBanner({tone: 'success', text: lang === 'en' ? msgEn : msgBn});
        onLog('success', msgEn, msgBn);
      } else if (latestSnap?.lastBlockedOtp) {
        setVerifyBanner({
          tone: 'warn',
          text:
            lang === 'en'
              ? `Server OK, but Extension blocked OTP ${testOtp} (${latestSnap.lastBlockedOtp.reason}). Check SIM in Step 1.`
              : `সার্ভার ঠিক আছে, তবে এক্সটেনশন OTP (${testOtp}) ব্লক করেছে (${latestSnap.lastBlockedOtp.reason})। ধাপ ১-এ সিম চেক করুন।`,
        });
      } else {
        setVerifyBanner({
          tone: 'success',
          text: inExt
            ? lang === 'en'
              ? `Test OTP ${testOtp} reached Relay Server, waiting for Extension Auto Sync. Make sure Extension Power & Auto Sync are ON.`
              : `টেস্ট OTP ${testOtp} সার্ভারে পৌঁছেছে। এক্সটেনশন ON ও Auto Sync চালু আছে কিনা নিশ্চিত করুন।`
            : lang === 'en'
            ? `Relay Server verified (${latestSnap?.latencyMs || 0}ms)! Test OTP ${testOtp} is ready for Chrome Extension pickup with Pairing Code ${cleanPairing}.`
            : `রিলে সার্ভার সফলভাবে যাচাই হয়েছে (${latestSnap?.latencyMs || 0}ms)! পেয়ারিং কোড ${cleanPairing}-এ টেস্ট OTP ${testOtp} প্রস্তুত আছে।`,
        });
      }
    } finally {
      if (mountedRef.current) setE2eBusy(false);
    }
  };

  const handleToggleRealSmsListen = async () => {
    if (!pairingValid) return;
    if (listening) {
      stopListening();
      return;
    }
    const relayOverride = getCustomRelayOverride();
    const baseline = await checkExtSmsOtpBridge(cleanPairing, relayOverride);
    if (!mountedRef.current) return;
    setVerifyResult(baseline);
    if (!baseline.relayReachable) {
      setVerifyBanner({
        tone: 'error',
        text:
          lang === 'en'
            ? 'Relay server unreachable. Check Step 2 first.'
            : 'রিলে সার্ভারে সংযোগ নেই। আগে ধাপ ২ চেক করুন।',
      });
      return;
    }

    const baseServerId = baseline.serverLatestOtp?.id || '';
    const baseExtId = baseline.extLatestOtp?.id || '';
    const startedAt = Date.now();
    const totalSec = 30;
    setListening(true);
    setListenSecLeft(totalSec);
    setVerifyBanner({
      tone: 'info',
      text:
        lang === 'en'
          ? `Listening for 30s — send a real SMS/OTP from your Android app using code ${cleanPairing}...`
          : `৩০ সেকেন্ড লাইভ লিসেন চলছে — এখন ফোনের অ্যাপ থেকে ${cleanPairing} কোডে একটি রিয়েল SMS পাঠান...`,
    });

    listenTickRef.current = window.setInterval(() => {
      const left = Math.max(0, totalSec - Math.floor((Date.now() - startedAt) / 1000));
      if (!mountedRef.current) return;
      setListenSecLeft(left);
      if (left <= 0) {
        stopListening();
        setVerifyBanner({
          tone: 'warn',
          text:
            lang === 'en'
              ? 'No real SMS arrived within 30s. Double-check the webhook URL and SMS permission in your Android app.'
              : '৩০ সেকেন্ডে ফোন থেকে কোনো SMS আসেনি। ফোনের অ্যাপে ওয়েবহুক লিংক ও SMS পারমিশন পুনরায় চেক করুন।',
        });
      }
    }, 500);

    listenPollRef.current = window.setInterval(() => {
      void (async () => {
        const snap = await checkExtSmsOtpBridge(cleanPairing, relayOverride);
        if (!mountedRef.current) return;
        setVerifyResult(snap);
        const newExt =
          snap.extLatestOtp && snap.extLatestOtp.id && snap.extLatestOtp.id !== baseExtId
            ? snap.extLatestOtp
            : null;
        const newSrv =
          snap.serverLatestOtp &&
          snap.serverLatestOtp.id &&
          snap.serverLatestOtp.id !== baseServerId
            ? snap.serverLatestOtp
            : null;

        if (newExt) {
          stopListening();
          const msgEn = `Live SMS verified! OTP ${newExt.otpCode} (${newExt.sender}) reached Chrome Extension!`;
          const msgBn = `রিয়েল SMS সফল! ফোন থেকে OTP ${newExt.otpCode} (${newExt.sender}) এক্সটেনশনে পৌঁছেছে!`;
          setVerifyBanner({tone: 'success', text: lang === 'en' ? msgEn : msgBn});
          onLog('success', msgEn, msgBn);
        } else if (newSrv) {
          if (newSrv.consumed || !snap.inExtension) {
            stopListening();
            const msgEn = `Live SMS received on Relay Server! OTP ${newSrv.otpCode} (${newSrv.sender}).`;
            const msgBn = `রিয়েল SMS রিসিভ হয়েছে! OTP ${newSrv.otpCode} (${newSrv.sender})।`;
            setVerifyBanner({tone: 'success', text: lang === 'en' ? msgEn : msgBn});
            onLog('success', msgEn, msgBn);
          }
        }
      })();
    }, 1500);
  };

  const handleNext = () => {
    if (step === 1) {
      if (!persistStep1()) return;
      setStep(2);
    } else if (step === 2) {
      if (normalizedRelay && normalizedRelay !== getPublicOrigin()) {
        saveCustomRelayBaseUrl(normalizedRelay);
      }
      setStep(3);
    } else if (step === 3) {
      setStep(4);
      void handleCheckStatusNow();
    }
  };

  const handleFinish = () => {
    stopListening();
    persistStep1();
    onLog(
      'success',
      `Completed Android Companion & Relay Webhook Setup Wizard (${cleanPairing}).`,
      `Android Companion ও Relay Webhook সেটআপ উইজার্ড সম্পন্ন হয়েছে (${cleanPairing})।`
    );
    onClose();
  };

  const stepsMeta: {id: WizardStep; labelEn: string; labelBn: string}[] = [
    {id: 1, labelEn: '1. Pairing & SIM', labelBn: '১. পেয়ারিং ও সিম'},
    {id: 2, labelEn: '2. Relay Server', labelBn: '২. রিলে সার্ভার'},
    {id: 3, labelEn: '3. Webhook Links', labelBn: '৩. ওয়েবহুক লিংক'},
    {id: 4, labelEn: '4. Live Verify', labelBn: '৪. লাইভ যাচাই'},
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'en'
          ? 'Android Companion & Relay Webhook Configuration Wizard'
          : 'Android Companion ও Relay Webhook সেটআপ উইজার্ড'
      }
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#0B1422] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 bg-slate-50/90 dark:bg-[#08101C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
              <Wand2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                {lang === 'en'
                  ? 'Android Companion & Webhook Setup Wizard'
                  : 'Android অ্যাপ পেয়ারিং ও ওয়েবহুক সেটআপ উইজার্ড'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'en'
                  ? 'Guided 4-step setup for pairing code, relay server URL, webhook endpoints, and live verification'
                  : '৪টি সহজ ধাপে পেয়ারিং কোড, রিলে সার্ভার, ওয়েবহুক লিংক ও লাইভ OTP সংযোগ সেট করুন'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopListening();
              onClose();
            }}
            aria-label={lang === 'en' ? 'Close wizard' : 'বন্ধ করুন'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-4 gap-1.5 border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-white dark:bg-[#0B1422]">
          {stepsMeta.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id > 1 && !persistStep1()) return;
                  stopListening();
                  setStep(s.id);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                    : isDone
                    ? 'border-emerald-500/35 bg-emerald-500/[0.05] text-emerald-700 dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                <span className="truncate">{lang === 'en' ? s.labelEn : s.labelBn}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {/* STEP 1: Profile, Pairing Code & SIM */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Step 1: Choose Profile, Pairing Code & SIM Number'
                    : 'ধাপ ১: প্রোফাইল, পেয়ারিং কোড ও সিম নাম্বার সেট করুন'}
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Each profile can have its own unique Pairing Code and SIM number so multi-profile OTPs never mix up.'
                    : 'প্রতিটি প্রোফাইলের আলাদা পেয়ারিং কোড ও সিম নাম্বার সেট করলে একাধিক প্রোফাইলের OTP কখনোই মিশবে না।'}
                </p>
              </div>

              {profiles.length > 1 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'en' ? 'Target Profile' : 'টার্গেট প্রোফাইল'}
                  </label>
                  <select
                    value={activeProfile.id}
                    onChange={(e) => onSelectProfile(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.androidPairingCode || 'No Code'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {lang === 'en' ? 'Android Pairing Code (4–12 chars)' : 'এন্ড্রোয়েড পেয়ারিং কোড (৪–১২ অক্ষর)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = generatePairingCode();
                      setPairingDraft(next);
                      setStep1Saved(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{lang === 'en' ? 'Generate Secure Code' : 'নতুন কোড তৈরি করুন'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pairingDraft}
                    onChange={(e) => {
                      setPairingDraft(formatPairingCodeInput(e.target.value));
                      setStep1Saved(false);
                    }}
                    placeholder="ABC-123"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] px-3.5 py-2.5 font-mono text-lg font-bold tracking-widest text-emerald-600 dark:text-emerald-400 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!pairingValid}
                    onClick={() =>
                      void copyField('pair', cleanPairing, 'Pairing Code', 'পেয়ারিং কোড')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-45"
                  >
                    {copiedKey === 'pair' ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>{copiedKey === 'pair' ? (lang === 'en' ? 'Copied' : 'কপি') : lang === 'en' ? 'Copy' : 'কপি'}</span>
                  </button>
                </div>

                {!pairingValid && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {lang === 'en'
                      ? 'Pairing code must be at least 4 alphanumeric characters (e.g. ABC-123).'
                      : 'পেয়ারিং কোড কমপক্ষে ৪ অক্ষরের হতে হবে (যেমন: ABC-123)।'}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17] p-4 space-y-2">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-cyan-500" />
                  <span>
                    {lang === 'en'
                      ? 'Profile SIM Phone Number (For Strict Multi-SIM Routing)'
                      : 'প্রোফাইলের সিম নাম্বার (মাল্টি-সিম অটো রাউটিংয়ের জন্য)'}
                  </span>
                </label>
                <input
                  type="tel"
                  value={simDraft}
                  onChange={(e) => {
                    setSimDraft(e.target.value.replace(/[^\d+]/g, '').slice(0, 20));
                    setStep1Saved(false);
                  }}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Enter the exact SIM number that receives IVAC / bKash OTPs for this applicant.'
                    : 'এই আবেদনকারীর IVAC বা বিকাশ OTP যে সিম নাম্বারে আসে সেই নাম্বারটি এখানে দিন।'}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!pairingValid}
                  onClick={() => persistStep1()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 disabled:opacity-45 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                >
                  {step1Saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                  <span>
                    {step1Saved
                      ? lang === 'en'
                        ? 'Saved to Profile'
                        : 'প্রোফাইলে সেভ হয়েছে'
                      : lang === 'en'
                      ? 'Save Pairing & SIM'
                      : 'পেয়ারিং ও সিম সেভ করুন'}
                  </span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Also auto-saves when clicking Next.'
                    : 'পরবর্তী ধাপে গেলেও স্বয়ংক্রিয়ভাবে সেভ হবে।'}
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: Relay Server URL */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Step 2: Configure & Test Relay Server URL'
                    : 'ধাপ ২: রিলে সার্ভার লিংক সেট ও কানেকশন টেস্ট করুন'}
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Your Android phone sends SMS OTPs to this relay server, and the Chrome Extension polls it every 2 seconds.'
                    : 'আপনার এন্ড্রোয়েড ফোন এই রিলে সার্ভারে OTP পাঠাবে এবং ক্রোম এক্সটেনশন প্রতি ২ সেকেন্ডে সেটি সংগ্রহ করবে।'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17] p-4 space-y-3">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{lang === 'en' ? 'Relay Server Origin URL' : 'রিলে সার্ভার মূল লিংক (Origin URL)'}</span>
                </label>

                <input
                  type="url"
                  value={relayUrlDraft}
                  onChange={(e) => {
                    setRelayUrlDraft(e.target.value);
                    setRelayCheckStatus(null);
                  }}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={relaySaving}
                    onClick={() => void handleSaveAndTestRelay()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
                  >
                    {relaySaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {lang === 'en' ? 'Save & Test Connection' : 'সেভ ও কানেকশন টেস্ট করুন'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetRelayDefault}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Use Default Server' : 'ডিফল্ট সার্ভার ব্যবহার করুন'}</span>
                  </button>
                </div>

                {relayCheckStatus && (
                  <div
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                      relayCheckStatus.ok
                        ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                        : 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {relayCheckStatus.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                    )}
                    <span>{relayCheckStatus.text}</span>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-[#070E17]/60 p-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'en' ? 'Active Endpoints Preview:' : 'সক্রিয় এন্ডপয়েন্ট প্রিভিউ:'}
                </div>
                <div className="font-mono truncate">Webhook: {webhookUrl}</div>
                <div className="font-mono truncate">Push API: {pushApiUrl}</div>
              </div>
            </div>
          )}

          {/* STEP 3: Companion Mode & Ready-to-Paste Webhook Endpoints */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en'
                    ? 'Step 3: Pick Your Android App & Copy Webhook Endpoints'
                    : 'ধাপ ৩: আপনার ফোনের অ্যাপ বেছে নিন ও ওয়েবহুক লিংক কপি করুন'}
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Select how your Android phone forwards SMS OTPs to get the exact endpoint URLs and payload template.'
                    : 'আপনি যে অ্যাপ দিয়ে ফোন থেকে OTP পাঠাবেন সেটি সিলেক্ট করে নিচের লিংক কপি করে অ্যাপে বসান।'}
                </p>
              </div>

              {/* Companion Mode Tabs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'forwarder' as const,
                      titleEn: 'SMS Forwarder App',
                      titleBn: 'SMS Forwarder অ্যাপ',
                      subEn: 'Webhook GET / POST',
                      subBn: 'যেকোনো Forwarder অ্যাপ',
                    },
                    {
                      id: 'apk' as const,
                      titleEn: 'Slot Master APK',
                      titleBn: 'Slot Master APK',
                      subEn: 'POST /api/otp/push',
                      subBn: 'অফিশিয়াল APK অ্যাপ',
                    },
                    {
                      id: 'mobile_web' as const,
                      titleEn: 'Phone Web Sender',
                      titleBn: 'মোবাইল ওয়েব সেন্ডার',
                      subEn: 'No APK needed',
                      subBn: 'অ্যাপ ইনস্টল ছাড়াই',
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setCompanionMode(mode.id)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      companionMode === mode.id
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      {lang === 'en' ? mode.titleEn : mode.titleBn}
                    </div>
                    <div className="text-[10.5px] opacity-75 mt-0.5">
                      {lang === 'en' ? mode.subEn : mode.subBn}
                    </div>
                  </button>
                ))}
              </div>

              {/* Mode 1: Universal SMS Forwarder */}
              {companionMode === 'forwarder' && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] dark:bg-[#071514] p-4 space-y-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Link2 className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'en'
                          ? 'Universal Webhook URL (GET or POST)'
                          : 'ইউনিভার্সাল ওয়েবহুক লিংক (GET বা POST)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={webhookUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1726] px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void copyField('wiz_webhook', webhookUrl, 'Webhook URL', 'ওয়েবহুক লিংক')
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
                      >
                        {copiedKey === 'wiz_webhook' ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedKey === 'wiz_webhook'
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

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'en'
                          ? 'Optional JSON Body Template (if your app asks for POST body):'
                          : 'POST বডি টেমপ্লেট (যদি আপনার অ্যাপে JSON বডি চায়):'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyField(
                            'wiz_json',
                            sampleJsonPayload,
                            'JSON Template',
                            'JSON টেমপ্লেট'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedKey === 'wiz_json' ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{lang === 'en' ? 'Copy JSON' : 'JSON কপি'}</span>
                      </button>
                    </div>
                    <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1726] p-2.5 font-mono text-[10.5px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                      {sampleJsonPayload}
                    </pre>
                  </div>

                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <li>
                      {lang === 'en'
                        ? 'Open your Android SMS Forwarder app and create a Webhook rule.'
                        : 'আপনার ফোনের SMS Forwarder অ্যাপে নতুন একটি Webhook রুল তৈরি করুন।'}
                    </li>
                    <li>
                      {lang === 'en'
                        ? 'Paste the Universal Webhook URL above (works with JSON, Form, or Plain Text).'
                        : 'উপরের ওয়েবহুক লিংকটি পেস্ট করুন (JSON, Form বা সাধারণ টেক্সট সব ফরম্যাটেই কাজ করবে)।'}
                    </li>
                    <li>
                      {lang === 'en'
                        ? 'Enable SMS permission and filter by IVAC / bKash / Nagad or all OTP SMS.'
                        : 'SMS পারমিশন চালু রাখুন এবং IVAC / বিকাশ / নগদ অথবা সব OTP মেসেজ ফরওয়ার্ড চালু করুন।'}
                    </li>
                  </ol>
                </div>
              )}

              {/* Mode 2: Slot Master Android APK */}
              {companionMode === 'apk' && (
                <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/[0.05] dark:bg-[#071320] p-4 space-y-3">
                  {[
                    {
                      key: 'wiz_apk_code',
                      labelEn: 'Pairing Code',
                      labelBn: 'পেয়ারিং কোড',
                      val: cleanPairing,
                    },
                    {
                      key: 'wiz_apk_push',
                      labelEn: 'Push OTP Endpoint (POST)',
                      labelBn: 'Push OTP লিংক (POST)',
                      val: pushApiUrl,
                    },
                    {
                      key: 'wiz_apk_health',
                      labelEn: 'Health Check Endpoint (GET)',
                      labelBn: 'হেলথ চেক লিংক (GET)',
                      val: healthUrl,
                    },
                    {
                      key: 'wiz_apk_hb',
                      labelEn: 'Device Heartbeat Endpoint (POST)',
                      labelBn: 'ডিভাইস হার্টবিট লিংক (POST)',
                      val: heartbeatUrl,
                    },
                  ].map((item) => (
                    <div key={item.key} className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'en' ? item.labelEn : item.labelBn}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={item.val}
                          onFocus={(e) => e.currentTarget.select()}
                          className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1726] px-2.5 py-1.5 font-mono text-[11px] text-cyan-700 dark:text-cyan-300"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void copyField(item.key, item.val, item.labelEn, item.labelBn)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 cursor-pointer shrink-0"
                        >
                          {copiedKey === item.key ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedKey === item.key
                              ? lang === 'en'
                                ? 'Copied'
                                : 'কপি'
                              : lang === 'en'
                              ? 'Copy'
                              : 'কপি'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Mode 3: Mobile Web Sender */}
              {companionMode === 'mobile_web' && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.05] dark:bg-[#171209] p-4 space-y-3">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    {lang === 'en'
                      ? 'Direct Mobile Browser Sender URL (Paired Automatically)'
                      : 'সরাসরি মোবাইল ব্রাউজার সেন্ডার লিংক (অটো-পেয়ার করা)'}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={mobileSenderUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1726] px-3 py-2 font-mono text-[11px] text-amber-700 dark:text-amber-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void copyField(
                          'wiz_mob',
                          mobileSenderUrl,
                          'Mobile Sender Link',
                          'মোবাইল সেন্ডার লিংক'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'wiz_mob' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{lang === 'en' ? 'Copy' : 'কপি'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {lang === 'en'
                      ? 'Open this URL on your Android Chrome browser and tap "Add to Home Screen" to use the phone bridge immediately without installing any APK.'
                      : 'এই লিংকটি ফোনের Chrome ব্রাউজারে খুলে "Add to Home Screen" করলেই কোনো APK ছাড়াই সরাসরি OTP পাঠাতে পারবেন।'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMobileSender();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Preview Phone Sender Now' : 'ফোন সেন্ডার প্রিভিউ দেখুন'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: Live Verification */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'en'
                      ? 'Step 4: Live End-to-End OTP Verification'
                      : 'ধাপ ৪: লাইভ এন্ড-টু-এন্ড OTP সংযোগ যাচাই করুন'}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'en'
                      ? `Confirm that OTPs for Pairing Code ${cleanPairing} flow cleanly from Android App → Relay Server → Chrome Extension.`
                      : `পেয়ারিং কোড ${cleanPairing}-এর জন্য ফোনের অ্যাপ → রিলে সার্ভার → ক্রোম এক্সটেনশন সংযোগ ঠিক আছে কিনা এখনই টেস্ট করুন।`}
                  </p>
                </div>
                {!liveSyncEnabled && (
                  <button
                    type="button"
                    onClick={onToggleLiveSync}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Enable Live Sync' : 'লাইভ সিঙ্ক চালু করুন'}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={e2eBusy || listening}
                  onClick={() => void handleRunE2eTest()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {e2eBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {lang === 'en' ? '1-Click End-to-End Test' : '১-ক্লিক এন্ড-টু-এন্ড টেস্ট'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={e2eBusy}
                  onClick={() => void handleToggleRealSmsListen()}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold cursor-pointer ${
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
                        ? `Stop Listening (${listenSecLeft}s)`
                        : `বন্ধ করুন (${listenSecLeft}সে.)`
                      : lang === 'en'
                      ? 'Listen for Real Phone SMS (30s)'
                      : 'ফোন থেকে রিয়েল SMS চেক (৩০সে.)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleCheckStatusNow()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {verifyBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>{lang === 'en' ? 'Refresh Status' : 'রিফ্রেশ'}</span>
                </button>
              </div>

              {verifyBanner && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                    verifyBanner.tone === 'success'
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                      : verifyBanner.tone === 'warn'
                      ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                      : verifyBanner.tone === 'error'
                      ? 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-200'
                      : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-900 dark:text-cyan-200'
                  }`}
                >
                  {verifyBanner.tone === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                  ) : verifyBanner.tone === 'warn' || verifyBanner.tone === 'error' ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 text-cyan-500 mt-0.5" />
                  )}
                  <span>{verifyBanner.text}</span>
                </div>
              )}

              {verifyResult && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <Smartphone className="h-3.5 w-3.5 text-cyan-500" />
                        <span>{lang === 'en' ? '1. Android App' : '১. ফোন অ্যাপ'}</span>
                      </span>
                      <span
                        className={
                          verifyResult.smsAppOnline
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {verifyResult.smsAppOnline
                          ? lang === 'en'
                            ? 'ONLINE'
                            : 'অনলাইন'
                          : lang === 'en'
                          ? 'READY'
                          : 'অপেক্ষায়'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {verifyResult.serverLatestOtp
                        ? `OTP: ${verifyResult.serverLatestOtp.otpCode} (${verifyResult.serverLatestOtp.ageSec}s)`
                        : lang === 'en'
                        ? 'No recent SMS yet'
                        : 'এখনো SMS আসেনি'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <Server className="h-3.5 w-3.5 text-indigo-500" />
                        <span>{lang === 'en' ? '2. Relay Server' : '২. রিলে সার্ভার'}</span>
                      </span>
                      <span
                        className={
                          verifyResult.relayReachable
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {verifyResult.relayReachable ? `${verifyResult.latencyMs}ms` : 'ERR'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {verifyResult.pairingCode}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <Puzzle className="h-3.5 w-3.5 text-emerald-500" />
                        <span>{lang === 'en' ? '3. Extension' : '৩. এক্সটেনশন'}</span>
                      </span>
                      <span
                        className={
                          verifyResult.extensionReceived
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500'
                        }
                      >
                        {verifyResult.extensionReceived
                          ? lang === 'en'
                            ? 'RECEIVED'
                            : 'পৌঁছেছে'
                          : lang === 'en'
                          ? 'STANDBY'
                          : 'প্রস্তুত'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {verifyResult.extLatestOtp
                        ? `OTP: ${verifyResult.extLatestOtp.otpCode}`
                        : verifyResult.inExtension
                        ? verifyResult.autoSyncEnabled
                          ? 'Auto Sync ON'
                          : 'Auto Sync OFF'
                        : 'Server ACK mode'}
                    </div>
                  </div>
                </div>
              )}

              {/* Summary Recap */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] p-3 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'en' ? 'Active Configuration Summary' : 'সক্রিয় কনফিগারেশন সারাংশ'}
                </div>
                <div>
                  <span className="text-slate-500">{lang === 'en' ? 'Profile:' : 'প্রোফাইল:'}</span>{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{activeProfile.label}</strong>{' '}
                  · <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{cleanPairing}</span>
                  {cleanSim ? ` · SIM ${cleanSim}` : ''}
                </div>
                <div className="font-mono text-[10.5px] truncate text-slate-500 dark:text-slate-400">
                  {webhookUrl}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/85 dark:bg-[#08101C]">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              stopListening();
              setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : 1));
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1829] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Back' : 'পেছনে'}</span>
          </button>

          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'en' ? `Step ${step} of 4` : `ধাপ ${step} / ৪`}
          </div>

          {step < 4 ? (
            <button
              type="button"
              disabled={step === 1 && !pairingValid}
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-4 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
            >
              <span>{lang === 'en' ? 'Next Step' : 'পরবর্তী ধাপ'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Finish Setup' : 'সেটআপ সম্পন্ন'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
