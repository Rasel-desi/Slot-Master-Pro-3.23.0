import type {AlertToneSettings, AudioConfig} from '../types';

export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  enabled: true,
  volume: 0.85,
  browserNotifications: true,
  emergencySirenOnSlotFound: true,
  // Crisp twin high notification pips (clearly OTP)
  otpAlert: {
    frequency: 1046,
    waveform: 'triangle',
    pattern: 'double',
    durationMs: 120,
    repeatGapMs: 85,
  },
  // Urgent rising/falling Emergency Siren (clearly Slot Found — Ready for Payment!)
  slotAlert: {
    frequency: 780,
    waveform: 'sawtooth',
    pattern: 'siren',
    durationMs: 320,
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
    isLegacyDefaultTone(raw.slotAlert, 659, 'sawtooth', 'pulse') ||
    isLegacyDefaultTone(raw.slotAlert, 784, 'sine', 'bell')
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
    emergencySirenOnSlotFound:
      typeof raw.emergencySirenOnSlotFound === 'boolean'
        ? raw.emergencySirenOnSlotFound
        : DEFAULT_AUDIO_CONFIG.emergencySirenOnSlotFound,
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
 * Plays a single urgent rising-and-falling Emergency Siren sweep cycle.
 */
function playSirenCycle(
  baseFreq: number,
  volume: number,
  startDelayMs = 0,
  cycleSec = 0.88
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startDelayMs / 1000;
  const lowFreq = Math.max(480, Math.min(820, baseFreq * 0.78));
  const highFreq = Math.max(1180, Math.min(1850, baseFreq * 1.78));
  const peakGain = Math.max(0.05, Math.min(0.62, volume * 0.56));

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3400, now);
  filter.Q.setValueAtTime(1.6, now);
  filter.connect(ctx.destination);

  // Main urgent sawtooth siren sweep
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(lowFreq, now);
  osc1.frequency.exponentialRampToValueAtTime(highFreq, now + cycleSec * 0.48);
  osc1.frequency.exponentialRampToValueAtTime(lowFreq, now + cycleSec * 0.96);

  gain1.gain.setValueAtTime(0.001, now);
  gain1.gain.linearRampToValueAtTime(peakGain, now + 0.04);
  gain1.gain.setValueAtTime(peakGain, now + cycleSec * 0.86);
  gain1.gain.exponentialRampToValueAtTime(0.001, now + cycleSec);

  osc1.connect(gain1);
  gain1.connect(filter);
  osc1.start(now);
  osc1.stop(now + cycleSec + 0.03);

  // Secondary harmonic siren oscillator for unmistakable emergency alarm presence
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(lowFreq * 1.5, now);
  osc2.frequency.exponentialRampToValueAtTime(highFreq * 1.35, now + cycleSec * 0.48);
  osc2.frequency.exponentialRampToValueAtTime(lowFreq * 1.5, now + cycleSec * 0.96);

  gain2.gain.setValueAtTime(0.001, now);
  gain2.gain.linearRampToValueAtTime(peakGain * 0.48, now + 0.04);
  gain2.gain.setValueAtTime(peakGain * 0.48, now + cycleSec * 0.86);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + cycleSec);

  osc2.connect(gain2);
  gain2.connect(filter);
  osc2.start(now);
  osc2.stop(now + cycleSec + 0.03);
}

// Continuous Emergency Siren loop manager (for Slot Found -> Payment!)
let sirenIntervalId: number | null = null;
let sirenAutoStopId: number | null = null;
let sirenActiveFlag = false;
const sirenListeners = new Set<(active: boolean) => void>();

function notifySirenListeners(active: boolean) {
  sirenActiveFlag = active;
  sirenListeners.forEach((fn) => {
    try {
      fn(active);
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeEmergencySiren(listener: (active: boolean) => void): () => void {
  sirenListeners.add(listener);
  listener(sirenActiveFlag);
  return () => {
    sirenListeners.delete(listener);
  };
}

export function isPaymentEmergencySirenPlaying(): boolean {
  return sirenActiveFlag;
}

export function stopPaymentEmergencySiren(): void {
  if (typeof window !== 'undefined') {
    if (sirenIntervalId !== null) {
      window.clearInterval(sirenIntervalId);
      sirenIntervalId = null;
    }
    if (sirenAutoStopId !== null) {
      window.clearTimeout(sirenAutoStopId);
      sirenAutoStopId = null;
    }
  }
  if (sirenActiveFlag) {
    notifySirenListeners(false);
  }
}

/**
 * Starts a continuous Emergency Siren alarm when an appointment slot is found
 * so the user immediately hears it and completes payment in time.
 * Keeps sounding until stopped manually, payment is confirmed, or 90s elapses.
 */
export function startPaymentEmergencySiren(
  config: AudioConfig,
  forcePreview = false,
  maxDurationMs = 90_000
): boolean {
  if (typeof window === 'undefined') return false;
  if (!forcePreview && (!config.enabled || config.volume <= 0)) return false;
  if (!forcePreview && config.emergencySirenOnSlotFound === false) return false;

  stopPaymentEmergencySiren();

  const vol = forcePreview ? Math.max(0.55, config.volume) : Math.max(0.45, config.volume);
  const baseFreq = config.slotAlert?.frequency || 780;

  // Immediate urgent siren wail
  playSirenCycle(baseFreq, vol, 0, 0.88);
  notifySirenListeners(true);

  sirenIntervalId = window.setInterval(() => {
    playSirenCycle(baseFreq, vol, 0, 0.88);
  }, 940);

  sirenAutoStopId = window.setTimeout(() => {
    stopPaymentEmergencySiren();
  }, Math.max(3000, maxDurationMs));

  return true;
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
  playTone(freq, durationMs, volume, startDelayMs, wave === 'sawtooth' ? 'triangle' : wave, 0.34);
  playTone(freq * 3, Math.round(durationMs * 0.38), volume * 0.14, startDelayMs, 'sine', 0);
}

/** Play any customized alert tone according to its frequency, waveform, pattern, duration & gap */
export function playAlertTone(tone: AlertToneSettings, config: AudioConfig, forcePreview = false) {
  if (!forcePreview && (!config.enabled || config.volume <= 0)) return;
  const vol = forcePreview ? Math.max(0.35, config.volume) : config.volume;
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
      const g = Math.max(65, Math.round(tone.repeatGapMs * 0.85));
      const noteDur = Math.max(220, Math.round(dur * 1.35));
      playCrystalBellNote(base, noteDur, vol, 0, wave);
      playCrystalBellNote(base * 1.25, noteDur, vol, g, wave);
      playCrystalBellNote(base * 1.5, Math.round(noteDur * 1.25), vol, g * 2, wave);
      playCrystalBellNote(base * 2, Math.round(noteDur * 2.1), vol * 1.05, g * 3 + 25, wave);
      playTone(base * 1.5, Math.round(noteDur * 1.9), vol * 0.55, g * 3 + 25, 'sine', 0.15);
      break;
    }
    case 'fanfare': {
      const g = Math.max(75, Math.round(tone.repeatGapMs * 0.82));
      const noteDur = Math.max(260, Math.round(dur * 1.4));
      playCrystalBellNote(base, noteDur, vol * 0.92, 0, wave);
      playCrystalBellNote(base * 1.25, noteDur, vol * 0.95, g, wave);
      playCrystalBellNote(base * 1.5, Math.round(noteDur * 1.15), vol, g * 2, wave);
      playCrystalBellNote(base * 1.875, Math.round(noteDur * 1.2), vol * 0.9, g * 3, wave);
      const chordAt = g * 4 + 20;
      const chordDur = Math.max(680, Math.round(dur * 2.7));
      playCrystalBellNote(base * 2, chordDur, vol * 1.05, chordAt, wave);
      playTone(base * 1.5, Math.round(chordDur * 0.92), vol * 0.58, chordAt + 12, 'sine', 0.12);
      playTone(base * 1.25, Math.round(chordDur * 0.88), vol * 0.48, chordAt + 24, 'triangle', 0);
      playTone(base * 2.5, Math.round(chordDur * 0.7), vol * 0.32, chordAt + 40, 'sine', 0);
      break;
    }
    case 'siren': {
      // 2-cycle unmistakable urgent emergency siren burst for previews & alerts
      playSirenCycle(base, vol, 0, 0.85);
      playSirenCycle(base, vol, 900, 0.85);
      break;
    }
  }
}

/** Play OTP alert using user's customized tone */
export function playOtpSound(config: AudioConfig) {
  playAlertTone(config.otpAlert, config);
}

/** Play Slot Found alert (starts continuous Emergency Siren if enabled, otherwise plays custom tone) */
export function playSlotFoundSound(config: AudioConfig) {
  if (config.emergencySirenOnSlotFound !== false) {
    startPaymentEmergencySiren(config, false);
    return;
  }
  playAlertTone(config.slotAlert, config);
}

/** Play Payment Confirmed alert using user's customized tone (and stop any active siren) */
export function playPaymentConfirmedSound(config: AudioConfig) {
  stopPaymentEmergencySiren();
  playAlertTone(config.paymentAlert, config);
}

/** Distinct chime when an OTP arrives for a background (non-active) profile */
export function playBackgroundProfileOtpSound(config: AudioConfig) {
  if (!config.enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const gainLevel = Math.max(0.05, Math.min(0.45, (config.volume ?? 0.7) * 0.35));
    const notes = [659.25, 880, 1174.66]; // E5 -> A5 -> D6 distinct ascending chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      gain.gain.setValueAtTime(0.0001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + i * 0.085 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.21);
    });
  } catch {
    // Ignore audio context restriction errors
  }
}

/** Distinct amber double-pulse tone when OTP delivery is slow (>10s) or times out */
export function playOtpSlowWarningSound(config: AudioConfig) {
  if (!config.enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const gainLevel = Math.max(0.05, Math.min(0.4, (config.volume ?? 0.7) * 0.3));
    [392, 329.63].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.16);
    });
  } catch {
    // Ignore audio context restriction errors
  }
}

/** Distinct sharp high-low alert triad for CAPTCHA / Turnstile pauses */
export function playCaptchaAlertSound(config: AudioConfig) {
  if (!config.enabled || config.volume <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const vol = Math.max(0.08, Math.min(0.5, config.volume * 0.42));
    // Distinct C6 -> G5 -> C6 attention motif (never confused with slot siren or OTP chime)
    playTone(1046.5, 130, vol, 0, 'triangle', 0.2);
    playTone(783.99, 130, vol, 145, 'square', 0.1);
    playTone(1046.5, 220, vol, 290, 'triangle', 0.22);
  } catch {
    // Ignore audio context restriction errors
  }
}

/** Distinct descending warning tone for payment fail, timeout, or forced logout */
export function playPaymentFailSound(config: AudioConfig) {
  if (!config.enabled || config.volume <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const vol = Math.max(0.1, Math.min(0.52, config.volume * 0.45));
    // Descending F4 -> D4 -> B3 urgent warning (clearly indicates failure / timeout)
    playTone(349.23, 180, vol, 0, 'sawtooth', 0);
    playTone(293.66, 180, vol, 195, 'sawtooth', 0);
    playTone(246.94, 340, vol, 390, 'sawtooth', 0);
  } catch {
    // Ignore audio context restriction errors
  }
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
