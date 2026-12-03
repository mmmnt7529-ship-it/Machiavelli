export const W = 1080;
export const H = 1920;
export const FPS = 30;
export const DURATION = 600;

export const C = {
  charcoal: '#17191C',
  offWhite: '#F5F2E9',
  red: '#F04D4D',
  cyan: '#62E5F5',
  gold: '#D5A742',
  burgundy: '#721F2A',
  green: '#45D483',
  ink: '#0B0C0D',
  wall: '#25282C',
  wallDark: '#1C1E21',
  floor: '#121315',
  suit: '#1F2124',
  suitDark: '#151618',
  yellow: '#F5D547',
};

export const FONT = "'Cairo', sans-serif";

/** Vertical-video safe zone (TikTok / Reels / Shorts UI overlays excluded). */
export const SAFE = { top: 230, bottom: 1560, left: 80, right: 960 };

/** Storyboard: inclusive frame ranges. */
export const SHOTS = {
  s01: [0, 31], s02: [32, 57], s03: [58, 83], s04: [84, 108], s05: [109, 134], s06: [135, 160],
  s07: [161, 186], s08: [187, 212], s09: [213, 238], s10: [239, 251], s11: [252, 277], s12: [278, 302],
  s13: [303, 315], s14: [316, 341], s15: [342, 367], s16: [368, 393], s17: [394, 406], s18: [407, 432],
  s19: [433, 458], s20: [459, 495], s21: [496, 521], s22: [522, 547], s23: [548, 573], s24: [574, 599],
} as const;
export type ShotId = keyof typeof SHOTS;

/** Absolute frame of the rescue grab (hand contact). */
export const GRAB_FRAME = 449;
