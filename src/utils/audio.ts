let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainVal = 0.14,
  delay = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  click() {
    playTone(520, 620, 0.06, 'triangle', 0.08);
  },
  jump() {
    playTone(220, 520, 0.14, 'triangle', 0.12);
  },
  coin() {
    playTone(988, 988, 0.08, 'sine', 0.13, 0);
    playTone(1319, 1319, 0.22, 'sine', 0.14, 0.08);
  },
  correct() {
    playTone(523, 523, 0.1, 'triangle', 0.14, 0);
    playTone(659, 659, 0.1, 'triangle', 0.14, 0.09);
    playTone(784, 784, 0.24, 'triangle', 0.15, 0.18);
  },
  wrong() {
    playTone(280, 180, 0.22, 'sawtooth', 0.1, 0);
    playTone(190, 120, 0.28, 'sawtooth', 0.09, 0.12);
  },
  start() {
    playTone(440, 440, 0.12, 'square', 0.09, 0);
    playTone(440, 440, 0.12, 'square', 0.09, 0.16);
    playTone(880, 880, 0.3, 'triangle', 0.14, 0.32);
  },
  horn() {
    playTone(349, 349, 0.22, 'sawtooth', 0.07, 0);
    playTone(440, 440, 0.22, 'sawtooth', 0.07, 0.02);
  },
  victory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => {
      playTone(f, f, idx === notes.length - 1 ? 0.45 : 0.14, 'triangle', 0.15, idx * 0.11);
    });
  },
  buy() {
    playTone(660, 880, 0.09, 'sine', 0.12, 0);
    playTone(990, 1320, 0.18, 'triangle', 0.12, 0.08);
  },
  alert() {
    playTone(698, 698, 0.12, 'sine', 0.12, 0);
    playTone(932, 932, 0.18, 'sine', 0.12, 0.14);
  },
};
