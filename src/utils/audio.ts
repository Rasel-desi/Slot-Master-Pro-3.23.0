import type {AlertToneSettings, AudioConfig} from '../types';

export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  enabled: true,
  volume: 0.78,
  browserNotifications: true,
  // Crisp twin high notification pips (clearly OTP)
  otpAlert: {
    frequency: 1046,
    waveform: 'square',
    pattern: 'double',
    durationMs: 110,
    repeatGapMs: 90,
  },
  // Urgent energetic pulse alarm (clearly Slot Booking)
  slotAlert: {
    frequency: 659,
    waveform: 'sawtooth',
    pattern: 'pulse',
    durationMs: 150,
    repeatGapMs: 110,
  },
  // Warm rising melodic chime (clearly Payment Confirmed)
  paymentAlert: {
    frequency: 523,
    waveform: 'sine',
    pattern: 'chime',
    durationMs: 260,
    repeatGapMs: 130,
  },
};

function isLegacyDefaultTone(
  tone: Partial<AlertToneSettings> | undefined,
  freq: number,
  waveform: string,
  pattern: string
): boolean {
  return Boolean(
    tone &&
      tone.frequency === freq &&
      tone.waveform === waveform &&
      tone.pattern === pattern
  );
}

export function mergeAudioConfig(raw: Partial<AudioConfig> | undefined | null): AudioConfig {
  if (!raw) return {...DEFAULT_AUDIO_CONFIG};
  const otpMerged = isLegacyDefaultTone(raw.otpAlert, 880, 'triangle', 'single')
    ? {...DEFAULT_AUDIO_CONFIG.otpAlert}
    : {...DEFAULT_AUDIO_CONFIG.otpAlert, ...(raw.otpAlert || {})};
  const slotMerged = isLegacyDefaultTone(raw.slotAlert, 784, 'triangle', 'ascending')
    ? {...DEFAULT_AUDIO_CONFIG.slotAlert}
    : {...DEFAULT_AUDIO_CONFIG.slotAlert, ...(raw.slotAlert || {})};
  const payMerged = isLegacyDefaultTone(raw.paymentAlert, 523, 'sine', 'chime')
    ? {...DEFAULT_AUDIO_CONFIG.paymentAlert}
    : {...DEFAULT_AUDIO_CONFIG.paymentAlert, ...(raw.paymentAlert || {})};

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_AUDIO_CONFIG.enabled,
    volume: typeof raw.volume === 'number' ? raw.volume : DEFAULT_AUDIO_CONFIG.volume,
    browserNotifications:
      typeof raw.browserNotifications === 'boolean'
        ? raw.browserNotifications
        : DEFAULT_AUDIO_CONFIG.browserNotifications,
    otpAlert: otpMerged,
    slotAlert: slotMerged,
    paymentAlert: payMerged,
  };
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  volume: number,
  startDelayMs = 0,
  type: OscillatorType = 'sine'
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const clampedFreq = Math.max(120, Math.min(3500, freq));
  const clampedDur = Math.max(60, Math.min(800, durationMs));
  const now = ctx.currentTime + startDelayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(clampedFreq, now);

  // Soften harsher waveforms slightly so square/sawtooth feel pleasant
  const waveFactor = type === 'square' || type === 'sawtooth' ? 0.25 : 0.45;
  const safeGain = Math.max(0.001, Math.min(0.6, volume * waveFactor));
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(safeGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.001, now + clampedDur / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + clampedDur / 1000 + 0.03);
}

/** Play any customized alert tone according to its frequency, waveform, pattern, duration & gap */
export function playAlertTone(tone: AlertToneSettings, config: AudioConfig, forcePreview = false) {
  if (!forcePreview && (!config.enabled || config.volume <= 0)) return;
  const vol = forcePreview ? Math.max(0.25, config.volume) : config.volume;
  const base = tone.frequency;
  const dur = tone.durationMs;
  const step = dur + tone.repeatGapMs;
  const wave = tone.waveform;

  switch (tone.pattern) {
    case 'single':
      playTone(base, dur, vol, 0, wave);
      break;
    case 'double':
      playTone(base, dur, vol, 0, wave);
      playTone(base, dur, vol, step, wave);
      break;
    case 'triple':
      playTone(base, dur, vol, 0, wave);
      playTone(base, dur, vol, step, wave);
      playTone(base, Math.round(dur * 1.25), vol, step * 2, wave);
      break;
    case 'ascending':
      playTone(base, dur, vol, 0, wave);
      playTone(base * 1.26, dur, vol, step, wave);
      playTone(base * 1.68, Math.round(dur * 1.35), vol, step * 2, wave);
      break;
    case 'pulse':
      playTone(base, Math.round(dur * 0.65), vol, 0, wave);
      playTone(base * 1.08, Math.round(dur * 0.65), vol, Math.round(step * 0.72), wave);
      playTone(base, Math.round(dur * 0.65), vol, Math.round(step * 1.44), wave);
      playTone(base * 1.08, Math.round(dur * 0.8), vol, Math.round(step * 2.16), wave);
      break;
    case 'chime':
      playTone(base, dur, vol, 0, wave);
      playTone(base * 1.25, dur, vol, Math.round(tone.repeatGapMs * 0.9), wave);
      playTone(base * 1.5, Math.round(dur * 1.15), vol, Math.round(tone.repeatGapMs * 1.8), wave);
      playTone(base * 2, Math.round(dur * 1.65), vol, Math.round(tone.repeatGapMs * 2.7), wave);
      break;
  }
}

/** Play OTP alert using user's customized tone */
export function playOtpSound(config: AudioConfig) {
  playAlertTone(config.otpAlert, config);
}

/** Play Slot Found alert using user's customized tone */
export function playSlotFoundSound(config: AudioConfig) {
  playAlertTone(config.slotAlert, config);
}

/** Play Payment Confirmed alert using user's customized tone */
export function playPaymentConfirmedSound(config: AudioConfig) {
  playAlertTone(config.paymentAlert, config);
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return Notification.requestPermission();
}

export function triggerNotification(title: string, body: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/icon-128.png',
        badge: '/icon-48.png',
      });
    } catch {
      // Ignore notification errors in restricted iframes
    }
  }
}
