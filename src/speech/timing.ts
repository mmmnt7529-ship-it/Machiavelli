/**
 * Timing model shared by the runtime and scripts/generate-timings.mjs.
 *
 * When real recordings are added, regenerate the JSON with a forced aligner
 * (e.g. Montreal Forced Aligner / WhisperX) using this same shape.
 */
export type Viseme = 'rest' | 'A' | 'O' | 'E' | 'M';

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface VisemeKey {
  t: number;
  v: Viseme;
}

export interface LineTiming {
  id: string;
  text: string;
  duration: number;
  words: WordTiming[];
  visemes: VisemeKey[];
  /** true when produced by the estimator rather than aligned against audio */
  estimated?: boolean;
  /** loudness envelope of the recording (0..1) sampled at envRate Hz */
  env?: number[];
  envRate?: number;
}

const LETTER = /[ء-ي0-9A-Za-z]/g;

function pauseAfter(word: string): number {
  if (/…$/.test(word)) return 0.42;
  if (/[.؟!]$/.test(word)) return 0.3;
  if (/[،,—]$/.test(word)) return 0.2;
  return 0.06;
}

function vowelFor(chunk: string): Viseme {
  if (/[وُ]/.test(chunk)) return 'O';
  if (/[يِى]/.test(chunk)) return 'E';
  if (/[بمف]/.test(chunk) && chunk.length < 2) return 'M';
  return 'A';
}

/** Estimate word and viseme timing for a medium-fast Egyptian delivery. */
export function estimateTiming(id: string, text: string): LineTiming {
  const tokens = text.split(/\s+/).filter(Boolean);
  const words: WordTiming[] = [];
  const visemes: VisemeKey[] = [{ t: 0, v: 'rest' }];
  let t = 0.08;
  for (const token of tokens) {
    const letters = (token.match(LETTER) ?? []).length;
    const dur = letters === 0 ? 0.1 : 0.1 + letters * 0.055;
    const start = t;
    const end = t + dur;
    words.push({ text: token, start: round(start), end: round(end) });

    if (letters > 0) {
      const clean = token.replace(/[^ء-ي0-9A-Za-z]/g, '');
      const syllables = Math.max(1, Math.round(letters / 2.2));
      const step = dur / syllables;
      for (let s = 0; s < syllables; s++) {
        const chunk = clean.slice(Math.floor((s * clean.length) / syllables), Math.floor(((s + 1) * clean.length) / syllables));
        visemes.push({ t: round(start + s * step), v: vowelFor(chunk) });
        visemes.push({ t: round(start + s * step + step * 0.62), v: s === syllables - 1 ? 'M' : 'rest' });
      }
    }
    t = end + pauseAfter(token);
  }
  visemes.push({ t: round(t), v: 'rest' });
  return { id, text, duration: round(t + 0.1), words, visemes, estimated: true };
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Mouth openness/width for each viseme (0..1). */
export const VISEME_SHAPE: Record<Viseme, { open: number; wide: number }> = {
  rest: { open: 0.05, wide: 0.5 },
  A: { open: 0.85, wide: 0.6 },
  O: { open: 0.6, wide: 0.15 },
  E: { open: 0.4, wide: 0.95 },
  M: { open: 0.0, wide: 0.45 },
};

export function visemeAt(timing: LineTiming, t: number): Viseme {
  let v: Viseme = 'rest';
  for (const k of timing.visemes) {
    if (k.t <= t) v = k.v;
    else break;
  }
  return v;
}

/** Recorded loudness at time t, or null when the line has no measured envelope. */
export function envAt(timing: LineTiming, t: number): number | null {
  if (!timing.env || !timing.envRate) return null;
  const i = Math.floor(t * timing.envRate);
  return timing.env[Math.min(timing.env.length - 1, Math.max(0, i))] ?? 0;
}

export function wordIndexAt(timing: LineTiming, t: number): number {
  let idx = -1;
  for (let i = 0; i < timing.words.length; i++) {
    if (timing.words[i].start <= t) idx = i;
    else break;
  }
  return idx;
}
