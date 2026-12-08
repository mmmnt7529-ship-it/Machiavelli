// Synthesised sound: UI effects, character "voice" blips, the exchange bell, room ambience and a
// small chiptune player in maqam Hijaz over a maqsum darbuka rhythm. No audio files are loaded.

let ac = null, master = null, sfxBus = null, musicBus = null, ambBus = null;
const store = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {} };
let muted = store.getItem('mb.mute') === '1';
let musicOn = store.getItem('mb.music') !== '0';

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master);
    ambBus = ac.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
/** Browsers only allow audio after a user gesture: call from the first click. */
export function unlock() { ctx(); }
export function isMuted() { return muted; }
export function setMuted(m) { muted = m; store.setItem('mb.mute', m ? '1' : '0'); if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ac.currentTime, 0.05); }
export function isMusicOn() { return musicOn; }
export function setMusic(on) { musicOn = on; store.setItem('mb.music', on ? '1' : '0'); if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ac.currentTime, 0.1); }

function tone({ f = 440, type = 'square', dur = 0.08, vol = 0.15, attack = 0.004, slide = 0, at = 0, bus = null, release = null }) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (release ?? dur));
  o.connect(g); g.connect(bus || sfxBus);
  o.start(t); o.stop(t + (release ?? dur) + 0.02);
}
let noiseBuf = null;
function noiseBuffer() {
  const a = ctx();
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}
function noise({ dur = 0.1, vol = 0.2, type = 'lowpass', freq = 1000, q = 1, at = 0, bus = null }) {
  const a = ctx(); if (!a || muted) return;
  const t = a.currentTime + at;
  const s = a.createBufferSource(); s.buffer = noiseBuffer();
  const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; fl.Q.value = q;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(bus || sfxBus);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}

export const sfx = {
  click() { tone({ f: 1100, type: 'square', dur: 0.025, vol: 0.05 }); },
  hover() { tone({ f: 1600, type: 'sine', dur: 0.02, vol: 0.02 }); },
  /** speech blip — every character has a pitch */
  blip(pitch = 300) { tone({ f: pitch * (0.92 + Math.random() * 0.16), type: 'square', dur: 0.04, vol: 0.028 }); },
  msg() { tone({ f: 660, type: 'sine', dur: 0.09, vol: 0.12, slide: 330 }); tone({ f: 990, type: 'sine', dur: 0.12, vol: 0.09, at: 0.08 }); },
  notify() { tone({ f: 880, type: 'triangle', dur: 0.1, vol: 0.12 }); tone({ f: 1320, type: 'triangle', dur: 0.16, vol: 0.1, at: 0.1 }); },
  stamp() { noise({ dur: 0.18, vol: 0.5, freq: 260 }); tone({ f: 90, type: 'sine', dur: 0.22, vol: 0.4, slide: -40 }); },
  paper() { noise({ dur: 0.12, vol: 0.12, type: 'bandpass', freq: 2600, q: 0.7 }); noise({ dur: 0.08, vol: 0.08, type: 'bandpass', freq: 4200, q: 0.7, at: 0.07 }); },
  cash() { [1320, 1760, 2350].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.09, vol: 0.09, at: i * 0.055 })); },
  error() { tone({ f: 180, type: 'square', dur: 0.18, vol: 0.08, slide: -60 }); },
  buy() { tone({ f: 523, type: 'square', dur: 0.06, vol: 0.07 }); tone({ f: 784, type: 'square', dur: 0.09, vol: 0.07, at: 0.06 }); },
  sell() { tone({ f: 784, type: 'square', dur: 0.06, vol: 0.07 }); tone({ f: 523, type: 'square', dur: 0.09, vol: 0.07, at: 0.06 }); },
  door() { noise({ dur: 0.25, vol: 0.15, freq: 500 }); tone({ f: 220, type: 'triangle', dur: 0.12, vol: 0.05, at: 0.05 }); },
  /** the opening / closing bell: inharmonic partials of a struck bell */
  bell() {
    const a = ctx(); if (!a || muted) return;
    [[1, 0.25], [2.76, 0.12], [5.4, 0.06], [8.93, 0.03]].forEach(([m, v]) => tone({ f: 523 * m, type: 'sine', dur: 2.4, vol: v, attack: 0.002 }));
  },
  levelUp() { [523, 659, 784, 1046].forEach((f, i) => tone({ f, type: 'square', dur: 0.12, vol: 0.07, at: i * 0.09 })); },
  ending() { [[293, 0], [370, 0.15], [440, 0.3], [587, 0.45]].forEach(([f, at]) => tone({ f, type: 'triangle', dur: 1.2, vol: 0.12, at })); },
  feed() { tone({ f: 1400, type: 'sine', dur: 0.03, vol: 0.025 }); },
  typeKey() { noise({ dur: 0.02, vol: 0.06, type: 'highpass', freq: 3000 }); },
};

// ------------------------------------------------------------------ ambience
let amb = null;
export function ambience(kind) {
  const a = ctx(); if (!a) return;
  if (amb?.kind === kind) return;
  if (amb) { amb.stop(); amb = null; }
  if (!kind || kind === 'none') return;
  const s = a.createBufferSource(); s.buffer = noiseBuffer(); s.loop = true;
  const f = a.createBiquadFilter();
  const g = a.createGain(); g.gain.value = 0;
  const preset = { cafe: ['lowpass', 500, 0.05], floor: ['bandpass', 700, 0.07], street: ['lowpass', 380, 0.06], office: ['lowpass', 260, 0.03], bank: ['lowpass', 320, 0.03], studio: ['lowpass', 120, 0.02] }[kind] || ['lowpass', 300, 0.03];
  f.type = preset[0]; f.frequency.value = preset[1];
  s.connect(f); f.connect(g); g.connect(ambBus);
  g.gain.linearRampToValueAtTime(preset[2], a.currentTime + 1.2);
  s.start();
  // occasional room sounds: glasses at the café, phones on the floor, keyboards in offices
  const tick = setInterval(() => {
    if (muted || !musicOn) return;
    if (kind === 'cafe' && Math.random() < 0.35) tone({ f: 2600 + Math.random() * 900, type: 'sine', dur: 0.05, vol: 0.03, bus: ambBus });
    if (kind === 'floor' && Math.random() < 0.3) tone({ f: 1200 + Math.random() * 400, type: 'square', dur: 0.06, vol: 0.012, bus: ambBus });
    if ((kind === 'office' || kind === 'bank') && Math.random() < 0.4) noise({ dur: 0.02, vol: 0.03, type: 'highpass', freq: 3000, bus: ambBus });
  }, 700);
  amb = { kind, stop() { clearInterval(tick); g.gain.setTargetAtTime(0, a.currentTime, 0.2); setTimeout(() => s.stop(), 800); } };
}

// ------------------------------------------------------------------ chiptune in maqam Hijaz
// D Hijaz: D Eb F# G A Bb C D. Rhythm: maqsum (Dum Tek - Tek Dum - Tek -).
const N = (m) => 440 * 2 ** ((m - 69) / 12);
const TRACKS = {
  title: {
    bpm: 84,
    lead: [74, 0, 72, 70, 69, 0, 70, 69, 66, 0, 67, 69, 70, 69, 67, 66, 63, 0, 66, 0, 67, 66, 63, 62, 62, 0, 0, 0, 69, 70, 72, 70,
      69, 0, 66, 67, 69, 0, 70, 72, 74, 0, 72, 70, 69, 67, 66, 63, 62, 0, 63, 66, 67, 0, 66, 63, 62, 0, 0, 0, 0, 0, 0, 0],
    bass: [38, 0, 0, 0, 45, 0, 0, 0, 38, 0, 0, 0, 43, 0, 0, 0],
    drum: 'maqsum', leadType: 'triangle',
  },
  city: {
    bpm: 112,
    lead: [62, 66, 67, 69, 70, 69, 67, 66, 69, 0, 70, 0, 72, 70, 69, 0, 67, 69, 70, 72, 74, 72, 70, 69, 67, 66, 63, 62, 0, 0, 62, 0],
    bass: [38, 0, 38, 0, 45, 0, 43, 0, 38, 0, 38, 0, 36, 0, 45, 0],
    drum: 'maqsum', leadType: 'square',
  },
  tension: {
    bpm: 96,
    lead: [62, 0, 63, 0, 62, 0, 0, 0, 66, 0, 63, 0, 62, 0, 0, 0, 69, 0, 70, 0, 69, 0, 66, 0, 63, 0, 62, 0, 0, 0, 0, 0],
    bass: [38, 38, 0, 38, 39, 0, 38, 0, 38, 38, 0, 38, 36, 0, 37, 0],
    drum: 'slow', leadType: 'triangle',
  },
};
const DRUMS = { maqsum: ['D', 'T', 0, 'T', 'D', 0, 'T', 0], slow: ['D', 0, 0, 'T', 0, 0, 'D', 0] };
let player = null;
export function music(name) {
  const a = ctx(); if (!a) return;
  if (player?.name === name) return;
  if (player) { player.stop(); player = null; }
  const tr = TRACKS[name];
  if (!tr) return;
  const step = 60 / tr.bpm / 2;
  let i = 0, nextT = a.currentTime + 0.1;
  const timer = setInterval(() => {
    if (!musicOn || muted) { nextT = a.currentTime + 0.1; return; }
    while (nextT < a.currentTime + 0.25) {
      const at = nextT - a.currentTime;
      const l = tr.lead[i % tr.lead.length];
      if (l) tone({ f: N(l), type: tr.leadType, dur: step * 0.9, vol: 0.06, at, bus: musicBus, release: step * 1.6 });
      const b = tr.bass[i % tr.bass.length];
      if (b) tone({ f: N(b), type: 'triangle', dur: step * 1.8, vol: 0.1, at, bus: musicBus });
      const dr = DRUMS[tr.drum][i % 8];
      if (dr === 'D') tone({ f: 110, type: 'sine', dur: 0.16, vol: 0.18, slide: -60, at, bus: musicBus });
      if (dr === 'T') noise({ dur: 0.05, vol: 0.07, type: 'highpass', freq: 2500, at, bus: musicBus });
      i++; nextT += step;
    }
  }, 60);
  player = { name, stop() { clearInterval(timer); } };
}
export function stopMusic() { if (player) { player.stop(); player = null; } }
