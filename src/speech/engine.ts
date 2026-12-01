import { LINES, SEAT_LINES, SEAT_MOOD, type LineId, type SeatId } from '../content/lines';
import { ch } from '../character/state';
import { getState, setState } from '../lib/store';
import { estimateTiming, VISEME_SHAPE, visemeAt, wordIndexAt, type LineTiming } from './timing';

type Seat = SeatId | 'checkout';

/** Base-relative so the site also works when hosted under a sub-path. */
const AUDIO_DIR = `${import.meta.env.BASE_URL}audio/shamaa/`;

const timingCache = new Map<string, Promise<LineTiming>>();
const missingFiles = new Set<string>();

function loadTiming(lineId: LineId): Promise<LineTiming> {
  const line = LINES[lineId];
  const key = lineId;
  let p = timingCache.get(key);
  if (!p) {
    const audio = 'audio' in line ? line.audio : undefined;
    p = audio
      ? fetch(`${AUDIO_DIR}${audio}.json`)
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no timing'))))
          .then((j: LineTiming) => (j.text === line.text ? j : estimateTiming(lineId, line.text)))
          .catch(() => estimateTiming(lineId, line.text))
      : Promise.resolve(estimateTiming(lineId, line.text));
    timingCache.set(key, p);
  }
  return p;
}

/** Preload only the first voice line's timing (and nothing else). */
export function preloadFirstLine(): void {
  void loadTiming('intro');
}

let token = 0;
let raf = 0;
let audioEl: HTMLAudioElement | null = null;

function stopAudio() {
  if (audioEl) {
    audioEl.pause();
    audioEl.src = '';
    audioEl = null;
  }
}

function rest() {
  ch.mouthOpen = 0.05;
  ch.mouthWide = 0.5;
  ch.speak = 0;
}

export function stopSpeech(): void {
  token++;
  cancelAnimationFrame(raf);
  stopAudio();
  rest();
  const s = getState().speech;
  if (s.speaking) setState({ speech: { ...s, speaking: false, word: Number.MAX_SAFE_INTEGER } });
}

async function startAudio(file: string, my: number): Promise<HTMLAudioElement | null> {
  if (missingFiles.has(file)) return null;
  const el = new Audio(`${AUDIO_DIR}${file}.mp3`);
  el.preload = 'auto';
  try {
    await el.play();
    if (my !== token) {
      el.pause();
      return null;
    }
    return el;
  } catch {
    missingFiles.add(file);
    return null;
  }
}

/**
 * Make Sham'a say a line. Subtitles, mouth shapes and the waveform are always
 * driven by the timing data; audio plays only if the visitor enabled voice.
 */
export async function say(lineId: LineId, seat: Seat): Promise<void> {
  const my = ++token;
  cancelAnimationFrame(raf);
  stopAudio();
  const line = LINES[lineId];
  const mood = ('mood' in line && line.mood) || (seat !== 'checkout' && SEAT_MOOD[seat]) || 'neutral';
  ch.mood = mood;
  setState((s) => ({
    seatLine: { ...s.seatLine, [seat]: lineId },
    speech: { lineId, seat, word: -1, speaking: true, missingAudio: null },
  }));

  const timing = await loadTiming(lineId);
  if (my !== token) return;

  const file = 'audio' in line ? line.audio : undefined;
  let audio: HTMLAudioElement | null = null;
  if (getState().voiceOn && file) {
    audio = await startAudio(file, my);
    if (my !== token) return;
    if (!audio) setState((s) => ({ speech: { ...s.speech, missingAudio: `${file}.mp3` } }));
  }
  audioEl = audio;

  const t0 = performance.now();
  let lastWord = -2;
  let jitter = 0;

  return new Promise<void>((resolve) => {
    const tick = () => {
      if (my !== token) return resolve();
      const t = audio && !audio.paused ? audio.currentTime : (performance.now() - t0) / 1000;
      const done = audio ? audio.ended || t >= Math.max(timing.duration, audio.duration || 0) : t >= timing.duration;
      if (done) {
        rest();
        setState((s) => ({ speech: { ...s.speech, speaking: false, word: timing.words.length } }));
        audioEl = null;
        return resolve();
      }
      const w = wordIndexAt(timing, t);
      if (w !== lastWord) {
        lastWord = w;
        setState((s) => ({ speech: { ...s.speech, word: w } }));
      }
      const shape = VISEME_SHAPE[visemeAt(timing, t)];
      ch.mouthOpen = shape.open;
      ch.mouthWide = shape.wide;
      jitter += (Math.random() - 0.5) * 0.3;
      jitter *= 0.85;
      ch.speak = shape.open > 0.1 ? Math.min(1, 0.35 + shape.open * 0.65 + jitter * 0.2) : 0.12;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

export function setVoice(on: boolean): void {
  setState({ voiceOn: on });
  if (!on) {
    stopAudio();
    return;
  }
  // replay the line for the seat the visitor is looking at, now with voice
  const s = getState();
  const seat: Seat = s.checkoutOpen ? 'checkout' : s.intro === 'playing' ? 'intro' : s.activeSeat;
  const last = s.seatLine[seat];
  const lineId: LineId =
    last && 'audio' in LINES[last] ? last : seat === 'checkout' ? 'checkout' : SEAT_LINES[seat];
  void say(lineId, seat);
}
