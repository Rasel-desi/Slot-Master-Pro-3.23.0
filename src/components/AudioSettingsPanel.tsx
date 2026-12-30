import {
  Bell,
  Play,
  RotateCcw,
  Siren,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {useState} from 'react';
import type {
  AlertPattern,
  AlertToneSettings,
  AlertWaveform,
  AudioConfig,
  Language,
} from '../types';
import {
  DEFAULT_AUDIO_CONFIG,
  playAlertTone,
  startPaymentEmergencySiren,
  stopPaymentEmergencySiren,
} from '../utils/audio';

type AlertKey = 'otpAlert' | 'slotAlert' | 'paymentAlert';

interface AudioSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  audio: AudioConfig;
  onAudioChange: (next: AudioConfig) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
}

const WAVEFORMS: {id: AlertWaveform; labelEn: string; labelBn: string}[] = [
  {id: 'sine', labelEn: 'Sine', labelBn: 'সাইন'},
  {id: 'triangle', labelEn: 'Triangle', labelBn: 'ট্রায়াঙ্গেল'},
  {id: 'square', labelEn: 'Square', labelBn: 'স্কয়ার'},
  {id: 'sawtooth', labelEn: 'Sawtooth', labelBn: 'স-টুথ'},
];

const PATTERNS: {
  id: AlertPattern;
  labelEn: string;
  labelBn: string;
  bars: number[];
}[] = [
  {id: 'single', labelEn: 'Single', labelBn: '১ বার', bars: [65]},
  {id: 'double', labelEn: 'Double', labelBn: '২ বার', bars: [65, 65]},
  {id: 'triple', labelEn: 'Triple', labelBn: '৩ বার', bars: [60, 60, 82]},
  {id: 'ascending', labelEn: 'Ascending', labelBn: 'উর্ধ্বগামী', bars: [42, 68, 96]},
  {id: 'pulse', labelEn: 'Pulse', labelBn: 'পালস', bars: [55, 78, 55, 86]},
  {id: 'chime', labelEn: 'Chime', labelBn: 'চাইম', bars: [38, 58, 76, 100]},
  {id: 'bell', labelEn: 'Crystal Bell', labelBn: 'ক্রিস্টাল বেল', bars: [48, 66, 82, 100]},
  {id: 'fanfare', labelEn: 'Victory Chime', labelBn: 'রয়্যাল চাইম', bars: [36, 52, 68, 84, 100]},
  {id: 'siren', labelEn: 'Emergency Siren', labelBn: 'ইমারজেন্সি সাইরেন', bars: [45, 95, 45, 95, 45]},
];

const FREQ_PRESETS = [
  {hz: 440, label: '440 Hz'},
  {hz: 660, label: '660 Hz'},
  {hz: 880, label: '880 Hz'},
  {hz: 1175, label: '1175 Hz'},
  {hz: 1320, label: '1320 Hz'},
];

export function AudioSettingsPanel({
  open,
  onClose,
  lang,
  audio,
  onAudioChange,
  notificationPermission,
  onRequestNotifications,
}: AudioSettingsPanelProps) {
  const [selectedAlert, setSelectedAlert] = useState<AlertKey>('slotAlert');

  if (!open) return null;

  const alertTabs: {id: AlertKey; labelEn: string; labelBn: string; descEn: string; descBn: string}[] = [
    {
      id: 'otpAlert',
      labelEn: 'OTP Confirmed',
      labelBn: 'OTP কনফার্ম',
      descEn: 'Sharp double high beep when login or payment OTP is received and confirmed.',
      descBn: 'লগইন বা পেমেন্ট OTP কনফার্ম হলে তীক্ষ্ণ ডাবল বিপ সাউন্ড বাজবে।',
    },
    {
      id: 'slotAlert',
      labelEn: 'Slot Found (Payment)',
      labelBn: 'স্লট পাওয়া (পেমেন্ট)',
      descEn: 'Urgent Emergency Siren alarm when a slot is captured so you can complete payment right away.',
      descBn: 'স্লট পাওয়া মাত্রই পেমেন্ট করার জন্য জরুরি ইমারজেন্সি সাইরেন বাজবে।',
    },
    {
      id: 'paymentAlert',
      labelEn: 'Payment Confirmed',
      labelBn: 'পেমেন্ট কনফার্ম',
      descEn: 'Warm celebratory victory chord chime when payment checkout is confirmed.',
      descBn: 'পেমেন্ট কনফার্ম সম্পন্ন হলে সুরেলা রয়্যাল ভিক্টরি চাইম সাউন্ড বাজবে।',
    },
  ];

  const activeTabMeta = alertTabs.find((t) => t.id === selectedAlert) || alertTabs[0];
  const tone = audio[selectedAlert];

  const updateTone = <K extends keyof AlertToneSettings>(key: K, value: AlertToneSettings[K]) => {
    onAudioChange({
      ...audio,
      [selectedAlert]: {
        ...tone,
        [key]: value,
      },
    });
  };

  const handleReset = () => {
    onAudioChange({
      ...DEFAULT_AUDIO_CONFIG,
      browserNotifications: audio.browserNotifications,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1624] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-emerald-500" />
            <div>
              <h2
                id="audio-settings-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {lang === 'en' ? 'Audio Alert Settings' : 'অডিও অ্যালার্ট সেটিংস'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'Customize frequency, waveform, and pattern for each alert.'
                  : 'প্রতিটি অ্যালার্টের ফ্রিকোয়েন্সি, ওয়েভফর্ম ও প্যাটার্ন পরিবর্তন করুন।'}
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
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Payment-Page-Only Sound Mode Notice */}
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5">
            <Siren className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed font-medium text-amber-900 dark:text-amber-200">
              {lang === 'en'
                ? 'Payment-Page-Only Alarm Mode: Alarm rings ONLY when a slot is confirmed and the payment page opens. All other automatic sounds (OTP, Captcha, Date Open, Errors) are muted.'
                : 'শুধু পেমেন্ট পেজ অ্যালার্ম মোড: স্লট কনফার্ম হয়ে পেমেন্ট পেজে গেলেই কেবল অ্যালার্ম বাজবে। অন্য সব সাউন্ড (OTP, ক্যাপচা, ডেট ওপেন, এরর) বন্ধ রাখা হয়েছে।'}
            </p>
          </div>

          {/* Master Sound & Volume */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onAudioChange({...audio, enabled: !audio.enabled})}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  audio.enabled
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {audio.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                <span>
                  {audio.enabled
                    ? lang === 'en'
                      ? 'Master Sound On'
                      : 'সাউন্ড চালু'
                    : lang === 'en'
                    ? 'Master Sound Muted'
                    : 'সাউন্ড মিউট'}
                </span>
              </button>

              <button
                type="button"
                onClick={onRequestNotifications}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  audio.browserNotifications && notificationPermission === 'granted'
                    ? 'border-cyan-500/40 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>
                  {notificationPermission === 'granted'
                    ? lang === 'en'
                      ? 'Desktop Alerts Enabled'
                      : 'নোটিফিকেশন চালু'
                    : lang === 'en'
                    ? 'Enable Desktop Alerts'
                    : 'নোটিফিকেশন চালু করুন'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 w-16">
                {lang === 'en' ? 'Volume' : 'ভলিউম'}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.enabled ? audio.volume : 0}
                onChange={(e) => {
                  const vol = parseFloat(e.target.value);
                  onAudioChange({...audio, enabled: vol > 0, volume: vol});
                }}
                className="flex-1 accent-emerald-500 cursor-pointer"
              />
              <span className="text-xs font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 w-10 text-right">
                {Math.round((audio.enabled ? audio.volume : 0) * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={audio.emergencySirenOnSlotFound !== false}
                  onChange={(e) =>
                    onAudioChange({
                      ...audio,
                      emergencySirenOnSlotFound: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded accent-rose-600"
                />
                <Siren className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                <span>
                  {lang === 'en'
                    ? 'Continuous Payment Emergency Siren when Slot Found'
                    : 'স্লট পাওয়া গেলে টানা পেমেন্ট ইমারজেন্সি সাইরেন বাজবে'}
                </span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startPaymentEmergencySiren(audio, true, 10_000)}
                  className="rounded-md border border-rose-500/40 bg-rose-500/12 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  {lang === 'en' ? 'Test Siren' : 'সাইরেন টেস্ট'}
                </button>
                <button
                  type="button"
                  onClick={() => stopPaymentEmergencySiren()}
                  className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {lang === 'en' ? 'Stop' : 'বন্ধ'}
                </button>
              </div>
            </div>
          </div>

          {/* Alert Selector Tabs */}
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#070E17] border border-slate-200 dark:border-slate-800">
              {alertTabs.map((tab) => {
                const active = selectedAlert === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedAlert(tab.id)}
                    className={`px-2 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#132236] text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'en' ? tab.labelEn : tab.labelBn}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
              {lang === 'en' ? activeTabMeta.descEn : activeTabMeta.descBn}
            </p>
          </div>

          {/* Frequency Control */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'en' ? 'Base Frequency' : 'ফ্রিকোয়েন্সি (Hz)'}
              </label>
              <span className="text-xs font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {tone.frequency} Hz
              </span>
            </div>
            <input
              type="range"
              min={220}
              max={2000}
              step={10}
              value={tone.frequency}
              onChange={(e) => updateTone('frequency', Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="flex flex-wrap gap-1.5">
              {FREQ_PRESETS.map((preset) => (
                <button
                  key={preset.hz}
                  type="button"
                  onClick={() => updateTone('frequency', preset.hz)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                    tone.frequency === preset.hz
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pattern Selector with Visual Rhythm Bars */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {lang === 'en' ? 'Alert Pattern' : 'অ্যালার্ট প্যাটার্ন'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PATTERNS.map((pat) => {
                const active = tone.pattern === pat.id;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => {
                      const nextTone = {...tone, pattern: pat.id};
                      updateTone('pattern', pat.id);
                      playAlertTone(nextTone, audio, true);
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-end gap-1 h-6">
                      {pat.bars.map((height, idx) => (
                        <span
                          key={idx}
                          className={`w-2 rounded-xs transition-colors ${
                            active
                              ? 'bg-emerald-500'
                              : 'bg-slate-400/60 dark:bg-slate-600'
                          }`}
                          style={{height: `${height}%`}}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'en' ? pat.labelEn : pat.labelBn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Waveform Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {lang === 'en' ? 'Tone Waveform' : 'সাউন্ড ওয়েভফর্ম'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {WAVEFORMS.map((wf) => {
                const active = tone.waveform === wf.id;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => updateTone('waveform', wf.id)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {lang === 'en' ? wf.labelEn : wf.labelBn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration & Repeat Gap */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'en' ? 'Tone Duration' : 'টোন স্থায়িত্ব'}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {tone.durationMs} ms
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={500}
                step={20}
                value={tone.durationMs}
                onChange={(e) => updateTone('durationMs', Number(e.target.value))}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'en' ? 'Gap Between Beeps' : 'বিপের বিরতি'}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {tone.repeatGapMs} ms
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={400}
                step={20}
                value={tone.repeatGapMs}
                onChange={(e) => updateTone('repeatGapMs', Number(e.target.value))}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1320]">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Reset Defaults' : 'ডিফল্ট রিসেট'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => playAlertTone(tone, audio, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Preview Tone' : 'সাউন্ড শুনুন'}</span>
            </button>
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
    </div>
  );
}
