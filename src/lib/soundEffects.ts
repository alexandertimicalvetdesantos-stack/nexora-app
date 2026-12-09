// Web Audio API notification & feedback synthesizer (zero external audio files required)
export type NexoraSoundTone = 'chime' | 'pulse' | 'soft' | 'arcade';

let sharedAudioCtx: AudioContext | null = null;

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

export function playNexoraSound(tone: NexoraSoundTone = 'chime'): void {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
      peakGain: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (tone) {
      case 'pulse':
        scheduleNote(587.33, 0, 0.12, 'triangle', 0.14);
        scheduleNote(880, 0.11, 0.18, 'triangle', 0.14);
        break;
      case 'soft':
        scheduleNote(440, 0, 0.22, 'sine', 0.09);
        scheduleNote(554.37, 0.12, 0.26, 'sine', 0.08);
        break;
      case 'arcade':
        scheduleNote(523.25, 0, 0.08, 'square', 0.07);
        scheduleNote(659.25, 0.07, 0.08, 'square', 0.07);
        scheduleNote(783.99, 0.14, 0.14, 'square', 0.08);
        break;
      case 'chime':
      default:
        scheduleNote(659.25, 0, 0.16, 'sine', 0.12);
        scheduleNote(987.77, 0.1, 0.24, 'sine', 0.12);
        break;
    }
  } catch {
    // Ignore autoplay/WebAudio restrictions
  }
}
