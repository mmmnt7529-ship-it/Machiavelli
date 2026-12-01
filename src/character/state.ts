import type { Mood } from '../content/lines';

/**
 * Mutable character pose. The director, the intro timeline and the speech
 * engine write here (usually via GSAP tweens); both renderers (WebGL and the
 * SVG fallback) read it every frame and smooth toward it.
 */
export const ch = {
  mood: 'neutral' as Mood,
  /** mouth openness 0..1 and width 0..1 */
  mouthOpen: 0.05,
  mouthWide: 0.5,
  /** waveform amplitude inside the body 0..1 (speaking) */
  speak: 0,
  /** gaze −1..1 (x: viewer's right is positive) */
  gazeX: 0.35,
  gazeY: -0.05,
  /** eyelids: 1 open, 0 closed */
  eyes: 1,
  /** wink: closes one eye 0..1 */
  wink: 0,
  /** upper-wick eyebrow −1 (serious) .. 1 (raised) */
  brow: 0,
  /** body yaw (radians) and lean (z, radians) */
  rotY: 0,
  lean: 0,
  /** vertical lift in body units (intro pull-free) */
  lift: 0,
  /** squash/stretch −1..1 — kept tiny by the renderers */
  squash: 0,
  glasses: 0,
  /** idle micro-motion allowed */
  idle: true,
  /** 0 → only a flat chart candle (intro), 1 → full character */
  awake: 1,
};

export type CharacterState = typeof ch;

export const MOOD_RIM: Record<Mood, { color: string; strength: number; pulse: number }> = {
  neutral: { color: '#DDE2E8', strength: 0.32, pulse: 0 },
  bull: { color: '#00C77B', strength: 1.15, pulse: 0 },
  bear: { color: '#FF5367', strength: 1.1, pulse: 0 },
  warn: { color: '#E8A33A', strength: 0.85, pulse: 1 },
  serious: { color: '#C9CED6', strength: 0.18, pulse: 0 },
};
