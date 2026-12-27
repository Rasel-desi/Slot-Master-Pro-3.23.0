import {Check, Copy, HelpCircle, Link2, Send} from 'lucide-react';
import {useState} from 'react';
import type {AndroidOtpEvent, Language} from '../types';
import {getPublicOrigin, requestExtPollOtpNow} from '../utils/extRuntime';

interface OtpReceiveLinkBarProps {
  lang: Language;
  pairingCode: string;
  profileLabel?: string;
  latestOtp?: AndroidOtpEvent | null;
  onLog?: (
    level: 'info' | 'success' | 'warn' | 'error',
    en: string,
    bn: string
  ) => void;
}

export function OtpReceiveLinkBar({
  lang,
  pairingCode,
  profileLabel,
  latestOtp,
  onLog,
}: OtpReceiveLinkBarProps) {
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ok: boolean; text: string} | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const cleanCode = (pairingCode || '').trim().toUpperCase();
  if (!cleanCode) return null;

  const webhookUrl = `${getPublicOrigin()}/api/otp/receive/${encodeURIComponent(cleanCode)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      onLog?.(
        'info',
        `Copied OTP Receive Webhook Link (${cleanCode}).`,
        `OTP রিসিভ ওয়েব লিংক কপি হয়েছে (${cleanCode})।`
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setTestResult({
        ok: false,
        text:
          lang === 'en'
            ? 'Clipboard blocked — select and copy the URL manually.'
            : 'ক্লিপবোর্ড ব্লক হয়েছে — লিংকটি ম্যানুয়ালি সিলেক্ট করে কপি করুন।',
      });
    }
  };

  const handleTestWebhook = async () => {
    setTesting(true);
    setTestResult(null);
    const sampleOtp = String(Math.floor(100000 + Math.random() * 900000));
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          sender: 'OTP Forwarder Test',
          message: `Your IVAC verification OTP is ${sampleOtp}`,
        }),
      });
      const data = (await res.json()) as {ok?: boolean; otpCode?: string; error?: string};
      if (res.ok && data.ok) {
        requestExtPollOtpNow();
        setTestResult({
          ok: true,
          text:
            lang === 'en'
              ? `Test OTP ${data.otpCode || sampleOtp} sent to extension!`
              : `টেস্ট OTP ${data.otpCode || sampleOtp} এক্সটেনশনে পাঠানো হয়েছে!`,
        });
        window.setTimeout(() => setTestResult(null), 4000);
      } else {
        setTestResult({
          ok: false,
          text: data.error || (lang === 'en' ? 'Webhook test failed.' : 'লিংক টেস্ট ব্যর্থ হয়েছে।'),
        });
      }
    } catch {
      setTestResult({
        ok: false,
        text:
          lang === 'en'
            ? 'Could not reach OTP relay server.'
            : 'OTP রিলে সার্ভারে সংযোগ পাওয়া যায়নি।',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="border-b border-slate-200 dark:border-slate-800/90 bg-slate-50/90 dark:bg-[#091220]">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 md:px-6 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Label & Active Pairing Code */}
          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {lang === 'en' ? 'OTP Receive Link' : 'OTP রিসিভ লিংক'}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap"
              title={profileLabel || cleanCode}
            >
              {cleanCode}
            </span>
            {latestOtp && (
              <>
                <span className="hidden md:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
                  {lang === 'en' ? 'Last OTP:' : 'সর্বশেষ OTP:'}{' '}
                  <strong className="text-cyan-700 dark:text-cyan-300">{latestOtp.otpCode}</strong>
                </span>
              </>
            )}
          </div>

          {/* Copyable Universal Webhook URL */}
          <div className="flex flex-1 min-w-[200px] items-center gap-1.5">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={
                lang === 'en'
                  ? 'Universal OTP Receive Webhook URL'
                  : 'OTP রিসিভ ওয়েব লিংক (যেকোনো OTP ফরওয়ার্ড অ্যাপের জন্য)'
              }
              title={webhookUrl}
              className="flex-1 min-w-0 rounded-lg border border-slate-300/90 dark:border-slate-700/90 bg-white dark:bg-[#060D17] px-2.5 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 text-[11px] font-bold text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>
                {copied
                  ? lang === 'en'
                    ? 'Copied'
                    : 'কপি হয়েছে'
                  : lang === 'en'
                  ? 'Copy Link'
                  : 'লিংক কপি'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={testing}
              title={
                lang === 'en'
                  ? 'Send a live test OTP through this link'
                  : 'এই লিংক দিয়ে একটি টেস্ট OTP পাঠিয়ে পরীক্ষা করুন'
              }
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1727] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-3 w-3 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">
                {testing
                  ? lang === 'en'
                    ? 'Testing...'
                    : 'টেস্ট...'
                  : lang === 'en'
                  ? 'Test'
                  : 'টেস্ট'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              aria-expanded={showGuide}
              title={
                lang === 'en'
                  ? 'How to use in any SMS / OTP Forwarder app'
                  : 'যেকোনো OTP Forward অ্যাপে ব্যবহারের নিয়ম'
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1727] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shrink-0 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`mt-1.5 text-[11px] font-semibold ${
              testResult.ok
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {testResult.text}
          </div>
        )}

        {showGuide && (
          <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed flex flex-wrap items-center justify-between gap-2">
            <span>
              {lang === 'en'
                ? 'Paste this URL into any Android/iOS SMS Forwarder app (SMS Forwarder, Forward SMS, MacroDroid, Tasker, AutoForward). Supports POST (JSON / Form / Plain Text) and GET (?message=...). Any 4–8 digit OTP is auto-extracted and filled directly into your extension.'
                : 'এই লিংকটি কপি করে যেকোনো SMS / OTP Forward অ্যাপে (যেমন: SMS Forwarder, Forward SMS, MacroDroid, Tasker) Webhook URL হিসেবে বসিয়ে দিন। GET বা POST (JSON / Form / Text) — সব ফরম্যাটেই ৪–৮ ডিজিটের OTP অটো-ডিটেক্ট হয়ে সরাসরি এক্সটেনশনে চলে আসবে।'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
