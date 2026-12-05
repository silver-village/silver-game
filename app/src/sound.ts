/**
 * Gentle, offline procedural tabletop sounds built with Web Audio.
 * No audio files to fetch or cache; silently no-ops when muted or unavailable.
 */

let enabled = true;
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function getNoise(c: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = c.sampleRate;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  /* gently pink-tinted noise so cardstock slides sound silky rather than harsh */
  let b0 = 0; let b1 = 0; let b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.950 * b2 + w * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
  }
  noiseBuf = buf;
  return buf;
}

function noiseBurst(c: AudioContext, at: number, dur: number, fStart: number, fEnd: number, q: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
  const src = c.createBufferSource();
  src.buffer = getNoise(c);
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.Q.setValueAtTime(q, at);
  filter.frequency.setValueAtTime(fStart, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), at + dur);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(vol, at + Math.min(0.015, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(at, Math.random() * 0.5, dur + 0.02);
}

function tone(c: AudioContext, at: number, dur: number, freq: number, vol: number, type: OscillatorType = 'sine', endFreq?: number): void {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), at + dur);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(vol, at + Math.min(0.012, dur * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function chime(c: AudioContext, at: number, freq: number, dur: number, vol: number): void {
  tone(c, at, dur, freq, vol, 'sine');
  tone(c, at, dur * 0.65, freq * 2, vol * 0.22, 'sine');
  tone(c, at, dur * 0.4, freq * 3, vol * 0.07, 'triangle');
}

export const sfx = {
  /** Soft card deal swoosh for round start. */
  deal(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 5; i++) {
      noiseBurst(c, t + i * 0.055, 0.06, 1100 + i * 110, 2200 + i * 90, 1.8, 0.065);
    }
  },
  /** Drawing a card from the deck or taking a card from piles. */
  draw(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    noiseBurst(c, t, 0.085, 850, 2100, 1.6, 0.1);
    tone(c, t + 0.01, 0.06, 260, 0.028, 'triangle', 190);
  },
  /** Flipping or peeking a card. */
  flip(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    noiseBurst(c, t, 0.075, 1600, 3200, 2.0, 0.09);
    tone(c, t + 0.015, 0.07, 420, 0.032, 'triangle', 290);
  },
  /** Placing or exchanging a card onto the table. */
  place(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.085, 155, 0.09, 'sine', 72);
    noiseBurst(c, t + 0.008, 0.07, 1300, 650, 1.4, 0.065);
  },
  /** Selecting a card in hand or village. */
  select(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.055, 620, 0.04, 'triangle', 760);
  },
  /** Unselecting a card. */
  deselect(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.05, 500, 0.032, 'triangle', 390);
  },
  /** Subtle UI tap. */
  tap(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.035, 520, 0.022, 'sine', 440);
  },
  /** Burning a card onto the discard pile. */
  burn(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    noiseBurst(c, t, 0.17, 1300, 280, 1.2, 0.11, 'lowpass');
    tone(c, t + 0.01, 0.12, 220, 0.045, 'triangle', 110);
  },
  /** A matching multi-card set succeeds. */
  setMatch(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(c, t + i * 0.065, f, 0.34, 0.065));
  },
  /** A multi-card set did not match. */
  setMiss(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.13, 210, 0.08, 'triangle', 155);
    tone(c, t + 0.12, 0.16, 165, 0.08, 'triangle', 118);
  },
  /** Card ability activated (Seer, Beholder, Robber, Witch, etc.). */
  magic(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    chime(c, t, 740, 0.34, 0.055);
    chime(c, t + 0.075, 1108.73, 0.42, 0.05);
  },
  /** Placing or moving a Bodyguard. */
  guard(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.16, 480, 0.06, 'triangle', 520);
    tone(c, t + 0.02, 0.2, 960, 0.038, 'sine');
    tone(c, t + 0.02, 0.12, 1480, 0.02, 'sine');
  },
  /** Locking a card with the Silver Amulet. */
  amulet(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    [293.66, 440, 587.33, 880].forEach((f, i) => chime(c, t + i * 0.055, f, 0.56, 0.055));
  },
  /** Calling for a vote (سرشماری). */
  callVote(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    /* warm moonlit silver bell */
    tone(c, t, 0.72, 392, 0.085, 'sine');
    tone(c, t, 0.55, 784, 0.04, 'sine');
    tone(c, t, 0.38, 1188, 0.018, 'sine');
    chime(c, t + 0.14, 587.33, 0.56, 0.065);
  },
  /** Quiet chime announcing it's your turn. */
  yourTurn(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    chime(c, t, 587.33, 0.22, 0.045);
    chime(c, t + 0.09, 880, 0.28, 0.045);
  },
  /** Round ended. */
  roundEnd(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    [440, 554.37, 659.25].forEach((f, i) => chime(c, t + i * 0.09, f, 0.45, 0.06));
  },
  /** Player won the game! */
  win(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => chime(c, t + i * 0.085, f, 0.65, 0.07));
  },
  /** Illegal action / note warning. */
  error(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    tone(c, t, 0.09, 150, 0.065, 'triangle', 115);
  },
};
