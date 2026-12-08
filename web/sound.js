// Synthesised sound: UI effects, character "voice" blips, the exchange bell, room ambience and a
// small chiptune player in maqam Hijaz over a maqsum darbuka rhythm, and an original tarab-style
// piece for the café (plucked oud and qanun in Bayati and Rast). No audio files are loaded.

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
  // café radio: original pieces in Egyptian street styles (no real songs)
  shaabi: {
    bpm: 128,
    lead: [69, 70, 73, 74, 73, 70, 69, 0, 69, 70, 73, 0, 74, 76, 74, 73, 70, 69, 67, 69, 70, 0, 69, 0, 67, 66, 67, 69, 70, 69, 67, 0,
      74, 0, 74, 73, 74, 76, 77, 76, 74, 73, 70, 69, 70, 73, 74, 0, 73, 70, 69, 67, 66, 67, 69, 70, 69, 0, 0, 0, 62, 0, 0, 0],
    bass: [38, 0, 50, 0, 38, 38, 50, 0, 43, 0, 55, 0, 45, 0, 57, 0],
    drum: 'saidi', leadType: 'sawtooth',
  },
  oldies: {
    bpm: 76,
    lead: [62, 0, 64, 65, 67, 0, 69, 0, 70, 69, 67, 65, 64, 0, 62, 0, 65, 0, 67, 69, 70, 72, 70, 69, 67, 0, 65, 64, 62, 0, 0, 0,
      69, 70, 72, 0, 74, 72, 70, 69, 70, 0, 69, 67, 65, 0, 64, 0, 62, 64, 65, 67, 65, 64, 62, 60, 62, 0, 0, 0, 0, 0, 0, 0],
    bass: [38, 0, 45, 0, 41, 0, 45, 0, 43, 0, 46, 0, 45, 0, 40, 0],
    drum: 'malfuf', leadType: 'triangle',
  },
  // old-cinema overture (original): bright waltz-like theme in Nahawand
  film: {
    bpm: 104,
    lead: [67, 0, 70, 74, 72, 70, 69, 0, 67, 69, 70, 0, 72, 70, 69, 67, 66, 0, 69, 72, 70, 69, 67, 66, 67, 0, 0, 0, 62, 0, 0, 0,
      74, 0, 75, 74, 72, 0, 70, 72, 74, 72, 70, 69, 70, 0, 67, 0, 69, 70, 72, 70, 69, 67, 66, 69, 67, 0, 0, 0, 55, 0, 0, 0],
    bass: [43, 0, 50, 0, 46, 0, 50, 0, 38, 0, 45, 0, 43, 0, 50, 0],
    drum: 'malfuf', leadType: 'triangle',
  },
  // comic monologue (original): bouncy, playful
  monolog: {
    bpm: 132,
    lead: [72, 0, 72, 74, 76, 0, 72, 0, 77, 76, 74, 72, 74, 0, 0, 0, 72, 0, 72, 74, 76, 0, 79, 0, 77, 0, 76, 74, 72, 0, 0, 0,
      79, 77, 76, 0, 77, 76, 74, 0, 76, 74, 72, 0, 71, 72, 74, 0, 72, 0, 76, 0, 74, 0, 71, 0, 72, 0, 0, 0, 60, 0, 0, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 53, 0, 60, 0, 55, 0, 43, 0],
    drum: 'maqsum', leadType: 'square',
  },
  tension: {
    bpm: 96,
    lead: [62, 0, 63, 0, 62, 0, 0, 0, 66, 0, 63, 0, 62, 0, 0, 0, 69, 0, 70, 0, 69, 0, 66, 0, 63, 0, 62, 0, 0, 0, 0, 0],
    bass: [38, 38, 0, 38, 39, 0, 38, 0, 38, 38, 0, 38, 36, 0, 37, 0],
    drum: 'slow', leadType: 'triangle',
  },
};
// ------------------------------------------------------------------ "tarab" for the café
// An ORIGINAL composition in the classical Egyptian style (not a recording or melody of any real
// song): a free oud taqsim in maqam Bayati, then the ensemble (qanun lead, oud bass, riq/darbuka in
// maqsum), a modulation to Rast through the shared half-flat E, and the return. Quarter tones are
// fractional MIDI numbers (63.5 = E half-flat). Instruments are plucked strings (Karplus–Strong).
const ksCache = new Map();
function ksBuffer(f, bright) {
  const a = ctx(); const key = `${Math.round(f * 4)}:${bright}`;
  if (ksCache.has(key)) return ksCache.get(key);
  const sr = a.sampleRate, len = Math.floor(sr * (bright ? 1.8 : 1.5)), N = Math.max(2, Math.round(sr / f));
  const buf = a.createBuffer(1, len, sr), y = buf.getChannelData(0);
  const decay = bright ? 0.9985 : 0.9965;
  for (let i = 0; i < N; i++) y[i] = Math.random() * 2 - 1;
  for (let i = N; i < len; i++) y[i] = decay * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i])); for (let i = 0; i < len; i++) y[i] /= pk || 1;
  ksCache.set(key, buf);
  return buf;
}
function pluck({ m, at, vol = 0.12, inst = 'oud', dur = 1 }) {
  const a = ctx(); if (!a || muted) return;
  const f = N(m), t = a.currentTime + at;
  const src = a.createBufferSource(); src.buffer = ksBuffer(f, inst === 'qanun');
  const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = inst === 'qanun' ? 5200 : 1900; fl.Q.value = 0.7;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0.0001, t + Math.max(0.15, dur), 0.25);
  src.connect(fl); fl.connect(g); g.connect(musicBus);
  src.start(t); src.stop(t + Math.max(0.3, dur) + 1.2);
}
function buildTarab() {
  const ev = []; let t = 0;
  const seq = (notes, inst, { vol = 0.13, tremolo = false, bass = null } = {}) => {
    for (const [m, d] of notes) {
      if (m) {
        if (tremolo && d >= 1) for (let k = 0; k < d / 0.125; k++) ev.push({ t: t + k * 0.125, m, inst, vol: vol * (k ? 0.45 : 1), dur: 0.2 });
        else ev.push({ t, m, inst, vol, dur: d });
      }
      t += d;
    }
  };
  const bar = (notes, tonic) => { const t0 = t; seq(notes, 'qanun', { vol: 0.1, tremolo: true }); const t1 = t; t = t0; seq(notes.map(([m, d]) => [m ? m - 12 : 0, d]), 'oud', { vol: 0.07 }); t = t1; ev.push({ t: t0, m: tonic, inst: 'oud', vol: 0.13, dur: 1.5 }, { t: t0 + 2, m: tonic + 7, inst: 'oud', vol: 0.1, dur: 1.5 }); for (let b = 0; b < 4; b++) ev.push({ t: t0 + b, drum: ['D', 'T', 'T', 'D'][b] }, ...(b % 2 ? [{ t: t0 + b + 0.5, drum: 'T' }] : [])); };
  // 1) taqsim — free, oud alone over a soft drone
  const tq0 = t;
  seq([[62, 1.5], [63.5, 0.5], [65, 1], [63.5, 0.5], [62, 2], [0, 0.5], [65, 0.5], [67, 0.5], [69, 1.5], [67, 0.5], [65, 0.5], [63.5, 0.5], [65, 1], [63.5, 0.5], [62, 2.5], [0, 1],
    [69, 0.5], [70, 0.5], [72, 1], [70, 0.5], [69, 0.5], [67, 1.5], [65, 0.5], [67, 0.5], [69, 2], [0, 0.5], [74, 0.75], [72, 0.25], [70, 0.5], [69, 0.5], [67, 0.25], [65, 0.25], [63.5, 0.5], [62, 0.5], [60, 0.5], [62, 3], [0, 1]], 'oud', { vol: 0.16 });
  ev.push({ t: tq0, drone: 50, dur: t - tq0 });
  // 2) ensemble in Bayati
  const A = [[[62, 0.5], [62, 0.5], [63.5, 0.5], [65, 0.5], [67, 1], [65, 0.5], [63.5, 0.5]], [[65, 0.5], [67, 0.5], [69, 1], [67, 0.5], [65, 0.5], [63.5, 1]], [[69, 0.5], [70, 0.5], [72, 0.5], [70, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [67, 0.5]], [[65, 0.5], [63.5, 0.5], [62, 2], [0, 1]]];
  const A2 = [A[0], A[1], [[74, 0.5], [72, 0.5], [70, 0.5], [69, 0.5], [67, 1], [69, 1]], [[67, 0.5], [65, 0.5], [63.5, 0.5], [65, 0.5], [62, 2]]];
  for (const b of [...A, ...A2]) bar(b, 50);
  // 3) modulation to Rast (C), through the shared E half-flat
  const R = [[[60, 0.5], [62, 0.5], [63.5, 0.5], [65, 0.5], [67, 1], [69, 0.5], [70.5, 0.5]], [[72, 1], [70.5, 0.5], [69, 0.5], [67, 1], [65, 0.5], [63.5, 0.5]], [[65, 0.5], [67, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [63.5, 0.5], [62, 0.5], [60, 0.5]], [[62, 0.5], [63.5, 0.5], [62, 2], [0, 1]]];
  for (const [i, b] of R.entries()) bar(b, i === 3 ? 50 : 48);
  // 4) the return (qafla) to Bayati
  for (const b of A) bar(b, 50);
  return { events: ev.sort((x, y) => x.t - y.t), beats: t + 2 };
}
let tarabCache = null;
function playTarab(bpm = 70) {
  const a = ctx();
  const tr = tarabCache || (tarabCache = buildTarab());
  const spb = 60 / bpm;
  let idx = 0, loop0 = a.currentTime + 0.2;
  const drones = [];
  const timer = setInterval(() => {
    if (!musicOn || muted) { loop0 = a.currentTime + 0.2 - (tr.events[idx]?.t || 0) * spb; return; }
    const horizon = a.currentTime + 0.3;
    for (;;) {
      if (idx >= tr.events.length) { idx = 0; loop0 += tr.beats * spb; }
      const e = tr.events[idx], at = loop0 + e.t * spb;
      if (at > horizon) break;
      const rel = Math.max(0, at - a.currentTime);
      if (e.m) pluck({ m: e.m, at: rel, vol: e.vol, inst: e.inst, dur: e.dur * spb });
      else if (e.drum === 'D') tone({ f: 95, type: 'sine', dur: 0.2, vol: 0.14, slide: -45, at: rel, bus: musicBus });
      else if (e.drum === 'T') noise({ dur: 0.04, vol: 0.05, type: 'highpass', freq: 3200, at: rel, bus: musicBus });
      else if (e.drone) { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = N(e.drone); g.gain.setValueAtTime(0, a.currentTime + rel); g.gain.linearRampToValueAtTime(0.035, a.currentTime + rel + 2); g.gain.linearRampToValueAtTime(0, a.currentTime + rel + e.dur * spb); o.connect(g); g.connect(musicBus); o.start(a.currentTime + rel); o.stop(a.currentTime + rel + e.dur * spb + 0.1); drones.push(o); }
      idx++;
    }
  }, 80);
  return { name: 'tarab', stop() { clearInterval(timer); for (const o of drones) { try { o.stop(); } catch { /* already stopped */ } } } };
}

const DRUMS = { maqsum: ['D', 'T', 0, 'T', 'D', 0, 'T', 0], slow: ['D', 0, 0, 'T', 0, 0, 'D', 0], saidi: ['D', 'T', 0, 'D', 'D', 0, 'T', 0], malfuf: ['D', 0, 0, 'T', 0, 0, 'T', 0] };
let player = null;
export function music(name) {
  const a = ctx(); if (!a) return;
  if (player?.name === name) return;
  if (player) { player.stop(); player = null; }
  if (name === 'tarab') { player = playTarab(); return; }
  const tr = TRACKS[name];
  if (!tr) return;
  const step = 60 / tr.bpm / 2;
  let i = 0, nextT = a.currentTime + 0.1;
  const timer = setInterval(() => {
    if (!musicOn || muted) { nextT = a.currentTime + 0.1; return; }
    while (nextT < a.currentTime + 0.25) {
      const at = nextT - a.currentTime;
      const l = tr.lead[i % tr.lead.length];
      if (l) tone({ f: N(l), type: tr.leadType, dur: step * 0.9, vol: tr.leadType === 'sawtooth' ? 0.035 : 0.06, at, bus: musicBus, release: step * 1.6 });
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

// pause all audio when the app goes to the background (phone lock, home button, another tab)
if (typeof document !== 'undefined') {
  const sleep = () => { try { if (ac && ac.state === 'running') ac.suspend(); } catch { /* ignore */ } };
  const wake = () => { try { if (ac && ac.state === 'suspended' && document.visibilityState === 'visible') ac.resume(); } catch { /* ignore */ } };
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));
  window.addEventListener('mb-pause', sleep);
  window.addEventListener('pagehide', sleep);
}
