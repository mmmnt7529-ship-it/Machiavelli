import { Easing, interpolate } from 'remotion';

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Clamped interpolate with optional easing. */
export const tw = (f: number, r: [number, number], v: [number, number], easing: (t: number) => number = Easing.inOut(Easing.cubic)) =>
  interpolate(f, r, v, { ...clamp, easing });

/** Multi-key clamped interpolate. */
export const keys = (f: number, r: number[], v: number[], easing: (t: number) => number = Easing.inOut(Easing.cubic)) =>
  interpolate(f, r, v, { ...clamp, easing });

export const easeOutBack = Easing.out(Easing.back(1.8));
export const easeOut = Easing.out(Easing.cubic);
export const easeIn = Easing.in(Easing.cubic);

/** Pop-in scale with anticipation-free overshoot then settle. */
export const pop = (f: number, start: number, dur = 6) => interpolate(f, [start, start + dur * 0.6, start + dur], [0.6, 1.12, 1], clamp);

/** Deterministic smooth pseudo-noise in [-1, 1]. */
export const wobble = (f: number, seed = 0, speed = 1) =>
  Math.sin(f * 0.9 * speed + seed * 12.9898) * 0.55 + Math.sin(f * 2.3 * speed + seed * 4.1414) * 0.3 + Math.sin(f * 5.1 * speed + seed * 7.77) * 0.15;

/** Deterministic hash noise in [0, 1). */
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
