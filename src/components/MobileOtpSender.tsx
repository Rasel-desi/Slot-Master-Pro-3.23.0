import {CheckCircle2, Send, Smartphone, ArrowLeft, Wifi, AlertCircle} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {Language} from '../types';
import {BUILD_APP_VERSION, formatBrandTitle} from '../utils/appVersion';

interface MobileOtpSenderProps {
  initialPairingCode: string;
  lang: Language;
  appVersion?: string;
  onExit?: () => void;
}

export function MobileOtpSender({
  initialPairingCode,
  lang,
  appVersion = BUILD_APP_VERSION,
  onExit,
}: MobileOtpSenderProps) {
  const [pairingCode, setPairingCode] = useState(initialPairingCode);
  const [deviceName, setDeviceName] = useState(() => {
    try {
      return window.localStorage.getItem('smp_mobile_device_name_v1') || 'Office Phone 1';
    } catch {
      return 'Office Phone 1';
    }
  });
  const [simPhone, setSimPhone] = useState(() => {
    try {
      return window.localStorage.getItem('smp_mobile_sim_phone_v1') || '';
    } catch {
      return '';
    }
  });
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<number>(0);
  const [sender, setSender] = useState('IVAC-BD');
  const [kind, setKind] = useState<'login' | 'payment'>('login');
  const [messageOrOtp, setMessageOrOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [onlineOk, setOnlineOk] = useState<boolean | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [sentHistory, setSentHistory] = useState<{otp: string; kind: string; time: string}[]>([]);

  useEffect(() => {
    fetch('/api/otp/health')
      .then((r) => r.json())
      .then((d) => setOnlineOk(Boolean(d?.ok)))
      .catch(() => setOnlineOk(false));
  }, []);

  useEffect(() => {
    const cleanCode = pairingCode.trim().toUpperCase();
    if (cleanCode.length < 4) return;
    let cancelled = false;
    const ping = async () => {
      try {
        const res = await fetch('/api/otp/heartbeat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            pairingCode: cleanCode,
            deviceName: deviceName.trim() || 'Android Phone',
            simPhone: simPhone.replace(/[^\d+]/g, '').slice(0, 20),
          }),
        });
        if (!cancelled && res.ok) {
          setOnlineOk(true);
          setLastHeartbeatAt(Date.now());
        }
      } catch {
        if (!cancelled) setOnlineOk(false);
      }
    };
    void ping();
    const id = window.setInterval(() => void ping(), 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [pairingCode, deviceName, simPhone]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingCode.trim() || !messageOrOtp.trim()) return;
    setSending(true);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/otp/push', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pairingCode: pairingCode.trim(),
          sender: sender.trim() || (kind === 'payment' ? 'bKash' : 'IVAC-BD'),
          message: messageOrOtp.trim(),
          kind,
          simPhone: simPhone.replace(/[^\d+]/g, '').slice(0, 20),
          deviceName: deviceName.trim() || 'Android Phone',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatusMsg({
          ok: false,
          text: data.error || (lang === 'en' ? 'Failed to send OTP.' : 'OTP পাঠানো যায়নি।'),
        });
      } else {
        setStatusMsg({
          ok: true,
          text:
            lang === 'en'
              ? `Sent OTP ${data.otpCode} to paired PC/Extension!`
              : `OTP ${data.otpCode} আপনার কম্পিউটার ও এক্সটেনশনে পাঠানো হয়েছে!`,
        });
        setSentHistory((prev) =>
          [{otp: data.otpCode, kind: data.kind, time: new Date().toLocaleTimeString()}, ...prev].slice(0, 8)
        );
        setMessageOrOtp('');
      }
    } catch {
      setStatusMsg({
        ok: false,
        text: lang === 'en' ? 'Network error. Check connection.' : 'নেটওয়ার্ক সমস্যা। ইন্টারনেট চেক করুন।',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070E17] text-slate-100 flex flex-col px-4 py-6 max-w-md mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Slot Master OTP Bridge"
            className="h-10 w-10 rounded-xl border border-slate-700"
          />
          <div>
            <h1 className="text-base font-bold leading-tight">Slot Master OTP Bridge</h1>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
              <Wifi
                className={`h-3 w-3 ${
                  onlineOk === true
                    ? 'text-emerald-400'
                    : onlineOk === false
                    ? 'text-rose-400'
                    : 'text-amber-400'
                }`}
              />
              <span>
                {onlineOk === true
                  ? lang === 'en'
                    ? 'Relay connected'
                    : 'সার্ভার সংযুক্ত'
                  : onlineOk === false
                  ? lang === 'en'
                    ? 'Relay unreachable'
                    : 'সার্ভারে সংযোগ নেই'
                  : lang === 'en'
                  ? 'Checking connection...'
                  : 'সংযোগ যাচাই হচ্ছে...'}
              </span>
            </p>
          </div>
        </div>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Back' : 'ফিরে যান'}</span>
          </button>
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="rounded-2xl border border-slate-800 bg-[#0D1624] p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400">
            {lang === 'en' ? 'Pairing Code (from PC)' : 'পেয়ারিং কোড (কম্পিউটার থেকে)'}
          </label>
            <input
              type="text"
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
              placeholder="ABC-123"
              className="w-full rounded-xl border border-slate-700 bg-[#070E17] px-4 py-3 text-center text-2xl font-mono font-bold tracking-widest text-emerald-400 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">
                {lang === 'en' ? 'Phone Label' : 'ফোনের নাম'}
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => {
                  const next = e.target.value;
                  setDeviceName(next);
                  try {
                    window.localStorage.setItem('smp_mobile_device_name_v1', next);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="Office Phone 1"
                className="w-full rounded-lg border border-slate-700 bg-[#070E17] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">
                {lang === 'en' ? 'SIM Phone (Auto-Route)' : 'সিম নাম্বার (অটো রাউট)'}
              </label>
              <input
                type="tel"
                value={simPhone}
                onChange={(e) => {
                  const next = e.target.value;
                  setSimPhone(next);
                  try {
                    window.localStorage.setItem('smp_mobile_sim_phone_v1', next);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="017XXXXXXXX"
                className="w-full rounded-lg border border-slate-700 bg-[#070E17] px-3 py-2 text-xs font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {lastHeartbeatAt > 0 && (
            <div className="flex items-center justify-between text-[11px] text-emerald-400/90 font-mono tabular-nums">
              <span>
                {lang === 'en' ? 'Live Phone Heartbeat Active (20s)' : 'লাইভ ফোন হার্টবিট চালু (২০সে.)'}
              </span>
              <span>{new Date(lastHeartbeatAt).toLocaleTimeString()}</span>
            </div>
          )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setKind('login');
              setSender('IVAC-BD');
            }}
            className={`rounded-xl border py-2.5 text-xs font-bold transition-colors cursor-pointer ${
              kind === 'login'
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {lang === 'en' ? 'Login / Slot OTP' : 'লগিন / স্লট OTP'}
          </button>
          <button
            type="button"
            onClick={() => {
              setKind('payment');
              setSender('bKash');
            }}
            className={`rounded-xl border py-2.5 text-xs font-bold transition-colors cursor-pointer ${
              kind === 'payment'
                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {lang === 'en' ? 'Payment OTP' : 'পেমেন্ট OTP'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400">
            {lang === 'en' ? 'Paste Full SMS or 4–8 Digit OTP' : 'পুরো SMS পেস্ট করুন অথবা শুধু OTP লিখুন'}
          </label>
          <textarea
            rows={3}
            value={messageOrOtp}
            onChange={(e) => setMessageOrOtp(e.target.value)}
            placeholder={
              lang === 'en'
                ? 'Paste SMS here (e.g. Your OTP is 482913) or just type 482913'
                : 'SMS পেস্ট করুন অথবা শুধু কোড লিখুন (যেমন: 482913)'
            }
            className="w-full rounded-xl border border-slate-700 bg-[#070E17] p-3.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            required
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-3.5 text-sm font-bold text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          <span>
            {sending
              ? lang === 'en'
                ? 'Sending...'
                : 'পাঠানো হচ্ছে...'
              : lang === 'en'
              ? 'Send OTP to PC & Extension'
              : 'কম্পিউটার ও এক্সটেনশনে OTP পাঠান'}
          </span>
        </button>

        {statusMsg && (
          <div
            className={`flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
              statusMsg.ok
                ? 'bg-emerald-500/12 text-emerald-300'
                : 'bg-rose-500/12 text-rose-300'
            }`}
          >
            {statusMsg.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </form>

      {sentHistory.length > 0 && (
        <div className="mt-5 rounded-2xl border border-slate-800 bg-[#0D1624] p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === 'en' ? 'Sent from This Phone' : 'এই ফোন থেকে পাঠানো OTP'}</span>
          </div>
          <div className="divide-y divide-slate-800">
            {sentHistory.map((item, idx) => (
              <div key={idx} className="py-2 flex items-center justify-between text-xs font-mono">
                <span className="font-bold text-emerald-400">{item.otp}</span>
                <span className="text-slate-400 uppercase">{item.kind}</span>
                <span className="text-slate-500 tabular-nums">{item.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-center text-[11px] text-slate-500 leading-relaxed">
        {lang === 'en'
          ? `${formatBrandTitle(appVersion || BUILD_APP_VERSION)} · OTP expires automatically after 3 minutes.`
          : `${formatBrandTitle(appVersion || BUILD_APP_VERSION)} · OTP ৩ মিনিট পর স্বয়ংক্রিয়ভাবে মুছে যায়।`}
      </p>
    </div>
  );
}
