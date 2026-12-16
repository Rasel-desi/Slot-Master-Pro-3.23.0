import type {AlertToneSettings, AudioConfig} from '../types';

export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  enabled: true,
  volume: 0.82,
  browserNotifications: true,
  // Crisp twin high notification pips (clearly OTP)
  otpAlert: {
    frequency: 1046,
    waveform: 'triangle',
    pattern: 'double',
    durationMs: 120,
    repeatGapMs: 85,
  },
  // Bright uplifting crystal marimba-bell cascade (clearly Slot Confirmed)
  slotAlert: {
    frequency: 784,
    waveform: 'sine',
    pattern: 'bell',
    durationMs: 220,
    repeatGapMs: 100,
  },
  // Warm celebratory victory harp & major-9th chord chime (clearly Payment Confirmed)
  paymentAlert: {
    frequency: 523,
    waveform: 'sine',
    pattern: 'fanfare',
    durationMs: 280,
    repeatGapMs: 110,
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
  const otpMerged =
    isLegacyDefaultTone(raw.otpAlert, 880, 'triangle', 'single') ||
    isLegacyDefaultTone(raw.otpAlert, 1046, 'square', 'double')
      ? {...DEFAULT_AUDIO_CONFIG.otpAlert}
      : {...DEFAULT_AUDIO_CONFIG.otpAlert, ...(raw.otpAlert || {})};

  const slotMerged =
    isLegacyDefaultTone(raw.slotAlert, 784, 'triangle', 'ascending') ||
    isLegacyDefaultTone(raw.slotAlert, 659, 'sawtooth', 'pulse')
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

export function unlockAudioContext(): void {
  try {
    getAudioContext();
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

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

/**
 * Plays a warm, polished single tone through a soft low-pass filter so even
 * sawtooth/square waveforms sound refined rather than harsh or buzzy.
 */
function playTone(
  freq: number,
  durationMs: number,
  volume: number,
  startDelayMs = 0,
  type: OscillatorType = 'sine',
  shimmerRatio = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const clampedFreq = Math.max(120, Math.min(4200, freq));
  const clampedDur = Math.max(60, Math.min(1400, durationMs));
  const durSec = clampedDur / 1000;
  const now = ctx.currentTime + startDelayMs / 1000;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(
    type === 'sawtooth' || type === 'square' ? Math.min(3200, clampedFreq * 3.2) : 5800,
    now
  );
  filter.Q.setValueAtTime(0.8, now);
  filter.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(clampedFreq, now);

  const waveFactor = type === 'square' || type === 'sawtooth' ? 0.22 : 0.44;
  const peak = Math.max(0.001, Math.min(0.55, volume * waveFactor));
  gain.gain.setValueAtTime(0.0008, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0008, peak * 0.32), now + durSec * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + durSec);

  osc.connect(gain);
  gain.connect(filter);
  osc.start(now);
  osc.stop(now + durSec + 0.04);

  // Optional crystal bell overtone (adds musical brilliance without harshness)
  if (shimmerRatio > 0) {
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(Math.min(4800, clampedFreq * 2), now);
    const overPeak = Math.max(0.0008, peak * shimmerRatio);
    overGain.gain.setValueAtTime(0.0008, now);
    overGain.gain.linearRampToValueAtTime(overPeak, now + 0.008);
    overGain.gain.exponentialRampToValueAtTime(0.0008, now + durSec * 0.72);
    overtone.connect(overGain);
    overGain.connect(filter);
    overtone.start(now);
    overtone.stop(now + durSec * 0.75 + 0.02);
  }
}

/**
 * Plays a lush crystal bell note with warm fundamental + octave shimmer + gentle third-harmonic sparkle.
 */
function playCrystalBellNote(
  freq: number,
  durationMs: number,
  volume: number,
  startDelayMs: number,
  wave: OscillatorType
) {
  // Primary warm tone + octave shimmer
  playTone(freq, durationMs, volume, startDelayMs, wave === 'sawtooth' ? 'triangle' : wave, 0.34);
  // Delicate crystalline upper-fifth sparkle (3x partial at very low gain)
  playTone(freq * 3, Math.round(durationMs * 0.38), volume * 0.14, startDelayMs, 'sine', 0);
}

/** Play any customized alert tone according to its frequency, waveform, pattern, duration & gap */
export function playAlertTone(tone: AlertToneSettings, config: AudioConfig, forcePreview = false) {
  if (!forcePreview && (!config.enabled || config.volume <= 0)) return;
  const vol = forcePreview ? Math.max(0.3, config.volume) : config.volume;
  const base = tone.frequency;
  const dur = tone.durationMs;
  const step = dur + tone.repeatGapMs;
  const wave = tone.waveform;

  switch (tone.pattern) {
    case 'single':
      playTone(base, dur, vol, 0, wave, 0.18);
      break;
    case 'double':
      playTone(base, dur, vol, 0, wave, 0.22);
      playTone(base * 1.122, Math.round(dur * 1.15), vol, step, wave, 0.25);
      break;
    case 'triple':
      playTone(base, dur, vol, 0, wave, 0.2);
      playTone(base * 1.122, dur, vol, step, wave, 0.22);
      playTone(base * 1.26, Math.round(dur * 1.3), vol, step * 2, wave, 0.28);
      break;
    case 'ascending':
      playCrystalBellNote(base, dur, vol, 0, wave);
      playCrystalBellNote(base * 1.25, dur, vol, Math.round(step * 0.75), wave);
      playCrystalBellNote(base * 1.5, Math.round(dur * 1.2), vol, Math.round(step * 1.5), wave);
      playCrystalBellNote(base * 2, Math.round(dur * 1.6), vol, Math.round(step * 2.25), wave);
      break;
    case 'pulse':
      playTone(base, Math.round(dur * 0.7), vol, 0, wave, 0.2);
      playTone(base * 1.25, Math.round(dur * 0.7), vol, Math.round(step * 0.65), wave, 0.22);
      playTone(base * 1.5, Math.round(dur * 0.75), vol, Math.round(step * 1.3), wave, 0.25);
      playTone(base * 1.25, Math.round(dur * 0.95), vol, Math.round(step * 1.95), wave, 0.25);
      break;
    case 'chime': {
      const gap = Math.max(70, Math.round(tone.repeatGapMs * 0.85));
      playCrystalBellNote(base, Math.round(dur * 1.15), vol, 0, wave);
      playCrystalBellNote(base * 1.25, Math.round(dur * 1.15), vol, gap, wave);
      playCrystalBellNote(base * 1.5, Math.round(dur * 1.3), vol, gap * 2, wave);
      playCrystalBellNote(base * 2, Math.round(dur * 1.85), vol, gap * 3, wave);
      break;
    }
    case 'bell': {
      // Slot Confirmed default: Bright, uplifting 2-phrase crystal marimba-bell alert (G5-B5-D6-G6)
      const g = Math.max(65, Math.round(tone.repeatGapMs * 0.85));
      const noteDur = Math.max(220, Math.round(dur * 1.35));
      // Phrase 1: crisp rising triad
      playCrystalBellNote(base, noteDur, vol, 0, wave);
      playCrystalBellNote(base * 1.25, noteDur, vol, g, wave);
      playCrystalBellNote(base * 1.5, Math.round(noteDur * 1.25), vol, g * 2, wave);
      // Phrase 2: sparkling high octave resolve + warm fifth harmony
      playCrystalBellNote(base * 2, Math.round(noteDur * 2.1), vol * 1.05, g * 3 + 25, wave);
      playTone(base * 1.5, Math.round(noteDur * 1.9), vol * 0.55, g * 3 + 25, 'sine', 0.15);
      break;
    }
    case 'fanfare': {
      // Payment Confirmed default: Celebratory warm harp arpeggio + glowing major-9th success chord
      const g = Math.max(75, Math.round(tone.repeatGapMs * 0.82));
      const noteDur = Math.max(260, Math.round(dur * 1.4));
      // Warm ascending major-9th harp sweep (C5 - E5 - G5 - B5 - D6 - C6)
      playCrystalBellNote(base, noteDur, vol * 0.92, 0, wave);
      playCrystalBellNote(base * 1.25, noteDur, vol * 0.95, g, wave);
      playCrystalBellNote(base * 1.5, Math.round(noteDur * 1.15), vol, g * 2, wave);
      playCrystalBellNote(base * 1.875, Math.round(noteDur * 1.2), vol * 0.9, g * 3, wave);
      // Final celebratory chord bloom (octave root + fifth + tenth shimmer)
      const chordAt = g * 4 + 20;
      const chordDur = Math.max(680, Math.round(dur * 2.7));
      playCrystalBellNote(base * 2, chordDur, vol * 1.05, chordAt, wave);
      playTone(base * 1.5, Math.round(chordDur * 0.92), vol * 0.58, chordAt + 12, 'sine', 0.12);
      playTone(base * 1.25, Math.round(chordDur * 0.88), vol * 0.48, chordAt + 24, 'triangle', 0);
      playTone(base * 2.5, Math.round(chordDur * 0.7), vol * 0.32, chordAt + 40, 'sine', 0);
      break;
    }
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
