import timeline from './timeline.json';
import manifest from './vo-manifest.json';
import { HEARTBEATS } from '../shots/common';
import { GRAB_FRAME } from '../lib/theme';

export type Cue = { file: string; from: number; volume: number; frames?: number };

/** Voice-over lines, placed on the storyboard (start frames live in timeline.json). */
export const VO_CUES: Cue[] = manifest.map((m) => ({ file: `audio/vo/${m.id}.wav`, from: m.start, volume: 1, frames: m.frames + 2 }));

/** global SFX trim so voice-over stays on top */
const SFX_GAIN = 0.55;
const sfx = (name: string, from: number, volume = 0.7): Cue => ({ file: `audio/sfx/${name}.wav`, from, volume: volume * SFX_GAIN });

const ticks: Cue[] = [];
for (let fr = 190, i = 0; fr <= 300; fr += 15, i++) ticks.push(sfx(i % 2 ? 'tock' : 'tick', fr, 0.35));

/** Every sound effect, keyed to the storyboard. All sounds are synthesised in scripts/build_audio.py. */
export const SFX_CUES: Cue[] = [
  // SHOT 1 — greed
  sfx('notify', 3, 0.7),
  sfx('whoosh_up', 6, 0.55),
  sfx('click', 18, 0.9),
  // body overlays — heartbeat (same frames drive the visual heart)
  ...HEARTBEATS.map((b) => sfx('heartbeat', b, b > 300 ? 0.45 : 0.75)),
  // SHOT 3 — first drop
  sfx('bass_hit', 64, 1),
  // SHOT 5 — squeeze
  sfx('flood', 110, 0.35),
  // SHOT 6 — first X
  sfx('stamp', 139, 0.6),
  // SHOT 8 — forced breath + clock ticking (denial)
  sfx('breath', 188, 0.6),
  ...ticks,
  // SHOT 9 — montage
  sfx('bass_hit', 213, 0.85),
  sfx('glitch', 222, 0.5),
  sfx('bass_hit', 222, 0.7),
  sfx('bass_hit', 231, 1),
  // SHOT 10 — seven X
  sfx('stamp', 241, 0.5),
  sfx('stamp', 245, 0.5),
  sfx('stamp', 249, 0.5),
  // SHOT 11 — fear
  sfx('glitch', 258, 0.35),
  // SHOT 13 — day 30
  sfx('bass_hit', 303, 0.9),
  // SHOT 14 — cracking inside
  sfx('crack', 320, 0.7),
  // SHOT 15 — flood
  sfx('bass_hit', 342, 0.9),
  sfx('flood', 343, 0.7),
  // SHOT 16 — late decision, floor collapses
  sfx('slam', 375, 1),
  sfx('bass_hit', 376, 0.8),
  sfx('air_rush', 381, 0.85),
  // SHOT 17 — last step
  sfx('bass_hit', 394, 0.9),
  // SHOT 18 — hanging, breathing emphasised (music ducked in the bed)
  sfx('debris', 408, 0.6),
  sfx('breath', 410, 0.85),
  // SHOT 19 — silence, then the catch
  sfx('gold_impact', GRAB_FRAME, 1),
  // SHOT 20 — shield
  sfx('shield', 478, 0.55),
  // SHOT 21 — three rules
  sfx('rule', 498, 0.6),
  sfx('rule', 505, 0.6),
  sfx('rule', 512, 0.6),
  // SHOT 22 — transformation
  sfx('whoosh_up', 520, 0.3),
  // SHOT 24 — new notification
  sfx('notify', 577, 0.7),
];

export const MUSIC: Cue = { file: 'audio/music.wav', from: 0, volume: 0.3 };
export const VOICE = timeline.voice;
