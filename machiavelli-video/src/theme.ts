import {spring, SpringConfig} from 'remotion';
import timeline from '../public/timeline.json';

export const C = {
  bg: '#0B0F14',
  gold: '#C9A227',
  red: '#E5484D',
  green: '#30A46C',
  text: '#F2F0EA',
  cell: '#2A2F36',
};
export const FONT_HEAD = "'Cairo', sans-serif"; // Cairo ExtraBold (800)
export const FONT_BODY = "'Plex', sans-serif"; // IBM Plex Sans Arabic Medium (500)

// Safe zone: x 80..920, y 220..1600 -> horizontal centre of all content is x=500
export const CX = 500;
export const SAFE = {x0: 80, x1: 920, y0: 220, y1: 1600};

export const T = timeline;
export const FPS = timeline.fps;
export const SCENES = timeline.sceneStarts; // absolute frame each scene starts
export const END_CARD = SCENES[7];
export const TOTAL = timeline.durationInFrames;
// cue relative to the start of scene n (0-based)
export const cue = (name: keyof typeof timeline.cues, scene: number) => timeline.cues[name] - SCENES[scene];

const CFG: Partial<SpringConfig> = {damping: 18, stiffness: 120};
/** The one motion curve of the film: spring(damping 18, stiffness 120). */
export const sp = (frame: number, delay = 0, durationInFrames?: number) =>
  spring({frame: frame - delay, fps: FPS, config: CFG, durationInFrames});

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
