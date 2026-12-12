// Web Audio API notification & looping call ringtone synthesizer + custom audio playback
import type { NotificationCategoryId } from '../types';

export type NexoraSoundTone =
  | 'chime'
  | 'pulse'
  | 'soft'
  | 'arcade'
  | 'friend_bell'
  | 'heart_pop'
  | 'comment_tap'
  | 'mention_ping'
  | 'story_spark'
  | 'system_chime'
  | 'silent';

export type VoiceRingtoneId = 'aurora' | 'classic' | 'crystal' | 'marimba' | 'custom';
export type VideoRingtoneId = 'cinema' | 'neon' | 'spark' | 'bell' | 'custom';
export type OutgoingToneId = 'us_ringback' | 'soft_pulse' | 'radar';

export const MESSAGE_TONE_OPTIONS: Array<{ id: NexoraSoundTone; label: string }> = [
  { id: 'chime', label: 'Chime' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'soft', label: 'Soft' },
  { id: 'arcade', label: 'Arcade' },
];

export const ALL_NOTIFICATION_TONE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'chime', label: 'Crystal Chime' },
  { id: 'pulse', label: 'Nexora Pulse' },
  { id: 'soft', label: 'Soft Breeze' },
  { id: 'arcade', label: 'Arcade Triad' },
  { id: 'friend_bell', label: 'Social Bell' },
  { id: 'heart_pop', label: 'Heart Pop' },
  { id: 'comment_tap', label: 'Comment Tap' },
  { id: 'mention_ping', label: 'Mention Ping' },
  { id: 'story_spark', label: 'Story Spark' },
  { id: 'system_chime', label: 'System Chime' },
  { id: 'custom', label: 'Custom Uploaded Audio' },
  { id: 'silent', label: 'Silent (No Sound)' },
];

export const VOICE_RINGTONE_OPTIONS: Array<{ id: VoiceRingtoneId; label: string }> = [
  { id: 'aurora', label: 'Aurora Harmonics' },
  { id: 'classic', label: 'Classic Dual Ring' },
  { id: 'crystal', label: 'Crystal Harp' },
  { id: 'marimba', label: 'Marimba Breeze' },
  { id: 'custom', label: 'Custom Uploaded Audio' },
];

export const VIDEO_RINGTONE_OPTIONS: Array<{ id: VideoRingtoneId; label: string }> = [
  { id: 'cinema', label: 'Cinema Bloom' },
  { id: 'neon', label: 'Neon Horizon' },
  { id: 'spark', label: 'Prism Spark' },
  { id: 'bell', label: 'Studio Bell' },
  { id: 'custom', label: 'Custom Uploaded Audio' },
];

export const OUTGOING_TONE_OPTIONS: Array<{ id: OutgoingToneId; label: string }> = [
  { id: 'us_ringback', label: 'Warm Ringback (Dual-Tone)' },
  { id: 'soft_pulse', label: 'Soft Ambient Pulse' },
  { id: 'radar', label: 'Clean Radar Ping' },
];

let sharedAudioCtx: AudioContext | null = null;
let activeLoopTimer: number | null = null;
let activeCustomAudio: HTMLAudioElement | null = null;
let unlockBound = false;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function bindCallAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    getAudioCtx();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function triggerVibration(pattern: number | number[] = [90, 40, 90]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration restrictions in unsupported browsers/iframes
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number
) {
  const now = ctx.currentTime;
  const safePeak = Math.max(0.0005, Math.min(0.45, peakGain));
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now + startOffset);
  gain.gain.setValueAtTime(0.0001, now + startOffset);
  gain.gain.exponentialRampToValueAtTime(safePeak, now + startOffset + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now + startOffset);
  osc.stop(now + startOffset + duration + 0.03);
}

export function playNexoraSound(tone: NexoraSoundTone = 'chime', volume = 0.8): void {
  if (tone === 'silent') return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const scale = Math.max(0, Math.min(1, volume));
    if (scale === 0) return;

    switch (tone) {
      case 'pulse':
        scheduleTone(ctx, 587.33, 0, 0.12, 'triangle', 0.14 * scale);
        scheduleTone(ctx, 880, 0.11, 0.18, 'triangle', 0.14 * scale);
        break;
      case 'soft':
        scheduleTone(ctx, 440, 0, 0.22, 'sine', 0.09 * scale);
        scheduleTone(ctx, 554.37, 0.12, 0.26, 'sine', 0.08 * scale);
        break;
      case 'arcade':
        scheduleTone(ctx, 523.25, 0, 0.08, 'square', 0.07 * scale);
        scheduleTone(ctx, 659.25, 0.07, 0.08, 'square', 0.07 * scale);
        scheduleTone(ctx, 783.99, 0.14, 0.14, 'square', 0.08 * scale);
        break;
      case 'friend_bell':
        scheduleTone(ctx, 523.25, 0, 0.15, 'triangle', 0.13 * scale);
        scheduleTone(ctx, 783.99, 0.09, 0.18, 'triangle', 0.14 * scale);
        scheduleTone(ctx, 1046.5, 0.18, 0.28, 'sine', 0.13 * scale);
        break;
      case 'heart_pop':
        scheduleTone(ctx, 493.88, 0, 0.09, 'sine', 0.1 * scale);
        scheduleTone(ctx, 739.99, 0.06, 0.12, 'sine', 0.11 * scale);
        break;
      case 'comment_tap':
        scheduleTone(ctx, 698.46, 0, 0.08, 'triangle', 0.1 * scale);
        scheduleTone(ctx, 932.33, 0.07, 0.13, 'sine', 0.11 * scale);
        break;
      case 'mention_ping':
        scheduleTone(ctx, 880, 0, 0.11, 'sine', 0.14 * scale);
        scheduleTone(ctx, 1318.51, 0.08, 0.22, 'triangle', 0.13 * scale);
        break;
      case 'story_spark':
        scheduleTone(ctx, 587.33, 0, 0.1, 'sine', 0.1 * scale);
        scheduleTone(ctx, 783.99, 0.07, 0.1, 'sine', 0.11 * scale);
        scheduleTone(ctx, 1174.66, 0.15, 0.22, 'triangle', 0.1 * scale);
        break;
      case 'system_chime':
        scheduleTone(ctx, 554.37, 0, 0.14, 'sine', 0.11 * scale);
        scheduleTone(ctx, 830.61, 0.11, 0.2, 'sine', 0.1 * scale);
        break;
      case 'chime':
      default:
        scheduleTone(ctx, 659.25, 0, 0.16, 'sine', 0.12 * scale);
        scheduleTone(ctx, 987.77, 0.1, 0.24, 'sine', 0.12 * scale);
        break;
    }
  } catch {
    // Ignore autoplay/WebAudio restrictions
  }
}

function playVoicePattern(id: VoiceRingtoneId, volume: number) {
  const ctx = getAudioCtx();
  if (!ctx || volume <= 0) return;
  const v = Math.max(0, Math.min(1, volume));

  if (id === 'classic') {
    [0, 0.45].forEach((offset) => {
      scheduleTone(ctx, 440, offset, 0.34, 'sine', 0.12 * v);
      scheduleTone(ctx, 480, offset, 0.34, 'sine', 0.11 * v);
    });
    return;
  }
  if (id === 'crystal') {
    const notes = [659.25, 880, 1174.66, 1318.51, 987.77];
    notes.forEach((f, i) => scheduleTone(ctx, f, i * 0.13, 0.32, 'triangle', 0.13 * v));
    return;
  }
  if (id === 'marimba') {
    const notes = [523.25, 659.25, 783.99, 659.25, 880, 1046.5];
    notes.forEach((f, i) => scheduleTone(ctx, f, i * 0.11, 0.22, 'sine', 0.15 * v));
    return;
  }
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    scheduleTone(ctx, f, i * 0.14, 0.42, 'sine', 0.14 * v);
    scheduleTone(ctx, f * 1.5, i * 0.14 + 0.04, 0.3, 'triangle', 0.05 * v);
  });
}

function playVideoPattern(id: VideoRingtoneId, volume: number) {
  const ctx = getAudioCtx();
  if (!ctx || volume <= 0) return;
  const v = Math.max(0, Math.min(1, volume));

  if (id === 'neon') {
    const notes = [440, 554.37, 659.25, 880, 1108.73, 880];
    notes.forEach((f, i) => scheduleTone(ctx, f, i * 0.1, 0.26, 'sawtooth', 0.06 * v));
    return;
  }
  if (id === 'spark') {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((f, i) => scheduleTone(ctx, f, i * 0.09, 0.28, 'triangle', 0.13 * v));
    return;
  }
  if (id === 'bell') {
    scheduleTone(ctx, 783.99, 0, 0.48, 'sine', 0.15 * v);
    scheduleTone(ctx, 1174.66, 0.16, 0.54, 'sine', 0.13 * v);
    scheduleTone(ctx, 1567.98, 0.34, 0.6, 'sine', 0.1 * v);
    return;
  }
  const chordA = [493.88, 659.25, 739.99, 987.77];
  chordA.forEach((f, i) => scheduleTone(ctx, f, i * 0.12, 0.45, 'triangle', 0.12 * v));
  scheduleTone(ctx, 1318.51, 0.56, 0.55, 'sine', 0.14 * v);
}

function playOutgoingPattern(id: OutgoingToneId, volume: number) {
  const ctx = getAudioCtx();
  if (!ctx || volume <= 0) return;
  const v = Math.max(0, Math.min(1, volume));

  if (id === 'soft_pulse') {
    scheduleTone(ctx, 392, 0, 0.5, 'sine', 0.07 * v);
    scheduleTone(ctx, 523.25, 0.15, 0.55, 'sine', 0.06 * v);
    return;
  }
  if (id === 'radar') {
    scheduleTone(ctx, 740, 0, 0.16, 'sine', 0.08 * v);
    scheduleTone(ctx, 740, 0.24, 0.16, 'sine', 0.05 * v);
    return;
  }
  scheduleTone(ctx, 440, 0, 1.0, 'sine', 0.07 * v);
  scheduleTone(ctx, 480, 0, 1.0, 'sine', 0.065 * v);
}

export function stopCallAudio(): void {
  if (typeof window !== 'undefined' && activeLoopTimer !== null) {
    window.clearInterval(activeLoopTimer);
    activeLoopTimer = null;
  }
  if (activeCustomAudio) {
    try {
      activeCustomAudio.pause();
      activeCustomAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeCustomAudio = null;
  }
}

export function playCategoryNotificationSound(
  category: NotificationCategoryId,
  soundId: string,
  volume = 0.85,
  customUrl?: string
): void {
  if (soundId === 'silent' || volume <= 0) return;
  if (soundId === 'custom' && customUrl) {
    try {
      const audio = new Audio(customUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.play().catch(() => {
        playNexoraSound('chime', volume);
      });
      return;
    } catch {
      // fallback below
    }
  }
  if (
    category === 'voice_calls' ||
    soundId === 'aurora' ||
    soundId === 'classic' ||
    soundId === 'crystal' ||
    soundId === 'marimba'
  ) {
    playVoicePattern((soundId as VoiceRingtoneId) || 'aurora', volume);
    return;
  }
  if (
    category === 'video_calls' ||
    soundId === 'cinema' ||
    soundId === 'neon' ||
    soundId === 'spark' ||
    soundId === 'bell'
  ) {
    playVideoPattern((soundId as VideoRingtoneId) || 'cinema', volume);
    return;
  }
  playNexoraSound((soundId as NexoraSoundTone) || 'chime', volume);
}

export function startIncomingRingtone(
  mode: 'audio' | 'video',
  opts: {
    enabled?: boolean;
    quietMode?: boolean;
    volume?: number;
    voiceRingtone?: string;
    videoRingtone?: string;
    customRingtoneUrl?: string;
  }
): void {
  stopCallAudio();
  if (typeof window === 'undefined') return;
  if (opts.enabled === false || opts.quietMode === true) return;
  const volume = typeof opts.volume === 'number' ? Math.max(0, Math.min(1, opts.volume)) : 0.85;
  if (volume === 0) return;

  const chosen = mode === 'video' ? opts.videoRingtone || 'cinema' : opts.voiceRingtone || 'aurora';
  if (chosen === 'silent') return;
  if (chosen === 'custom' && opts.customRingtoneUrl) {
    try {
      const audio = new Audio(opts.customRingtoneUrl);
      audio.loop = true;
      audio.volume = volume;
      activeCustomAudio = audio;
      audio.play().catch(() => {
        if (activeCustomAudio === audio) activeCustomAudio = null;
        if (mode === 'video') playVideoPattern('cinema', volume);
        else playVoicePattern('aurora', volume);
        activeLoopTimer = window.setInterval(() => {
          if (mode === 'video') playVideoPattern('cinema', volume);
          else playVoicePattern('aurora', volume);
        }, 2300);
      });
      return;
    } catch {
      // Fall through to Web Audio synthesis
    }
  }

  const playOnce = () => {
    if (mode === 'video') {
      playVideoPattern((chosen as VideoRingtoneId) || 'cinema', volume);
    } else {
      playVoicePattern((chosen as VoiceRingtoneId) || 'aurora', volume);
    }
  };
  playOnce();
  activeLoopTimer = window.setInterval(playOnce, 2200);
}

export function startOutgoingRingback(opts: {
  enabled?: boolean;
  quietMode?: boolean;
  volume?: number;
  outgoingTone?: string;
}): void {
  stopCallAudio();
  if (typeof window === 'undefined') return;
  if (opts.enabled === false || opts.quietMode === true) return;
  const volume = typeof opts.volume === 'number' ? Math.max(0, Math.min(1, opts.volume)) : 0.75;
  if (volume === 0) return;

  const toneId = (opts.outgoingTone || 'us_ringback') as OutgoingToneId;
  playOutgoingPattern(toneId, volume);
  activeLoopTimer = window.setInterval(() => {
    playOutgoingPattern(toneId, volume);
  }, 3100);
}

export function previewCallSound(
  kind: 'voice' | 'video' | 'outgoing' | 'message',
  id: string,
  volume = 0.85,
  customUrl?: string
): void {
  stopCallAudio();
  if (id === 'silent') return;
  if (kind === 'message') {
    if (id === 'custom' && customUrl) {
      try {
        const audio = new Audio(customUrl);
        audio.volume = Math.max(0, Math.min(1, volume));
        activeCustomAudio = audio;
        audio.onended = () => {
          if (activeCustomAudio === audio) activeCustomAudio = null;
        };
        audio.play().catch(() => {});
        return;
      } catch {
        // fallback
      }
    }
    playNexoraSound((id as NexoraSoundTone) || 'chime', volume);
    return;
  }
  if ((kind === 'voice' || kind === 'video') && id === 'custom' && customUrl) {
    try {
      const audio = new Audio(customUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      activeCustomAudio = audio;
      audio.onended = () => {
        if (activeCustomAudio === audio) activeCustomAudio = null;
      };
      audio.play().catch(() => {});
      return;
    } catch {
      // fallback
    }
  }
  if (kind === 'video') {
    playVideoPattern((id as VideoRingtoneId) || 'cinema', volume);
  } else if (kind === 'outgoing') {
    playOutgoingPattern((id as OutgoingToneId) || 'us_ringback', volume);
  } else {
    playVoicePattern((id as VoiceRingtoneId) || 'aurora', volume);
  }
}
