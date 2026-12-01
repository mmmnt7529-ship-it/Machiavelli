import { LINES, SEAT_LINES, SEAT_MOOD, type LineId, type SeatId } from '../content/lines';
import { ch } from '../character/state';
import { getState, setState } from '../lib/store';
import { envAt, estimateTiming, VISEME_SHAPE, visemeAt, wordIndexAt, type LineTiming } from './timing';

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

/** where the recording was when it was stopped — lets the subtitles carry on seamlessly */
let stoppedAt = 0;

/** One preloaded element per recording, so a line starts instantly (no network wait). */
const VOICE_FILES = ['intro', 'problem', 'system', 'price', 'checkout', 'final'] as const;
const pool = new Map<string, HTMLAudioElement>();
function voiceElement(file: string): HTMLAudioElement {
  let el = pool.get(file);
  if (!el) {
    el = new Audio(`${AUDIO_DIR}${file}.mp3`);
    el.preload = 'auto';
    pool.set(file, el);
  }
  return el;
}
export function preloadVoice(): void {
  for (const f of VOICE_FILES) voiceElement(f).load();
}

/**
 * Time between the audio clock and the sound reaching the ear (speaker,
 * Bluetooth). Visuals are shifted by this so mouth and subtitles land on the
 * sound, not ahead of it.
 */
let outputLatency = 0.1;
function measureLatency(): void {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    const l = (ac.outputLatency || 0) + (ac.baseLatency || 0);
    if (l > 0) outputLatency = Math.min(0.35, Math.max(0.03, l));
    void ac.close();
  } catch {
    /* keep the default */
  }
}

function stopAudio() {
  if (audioEl) {
    stoppedAt = Math.max(0, audioEl.currentTime - outputLatency);
    audioEl.pause();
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

async function startAudio(file: string, my: number): Promise<HTMLAudioElement | 'blocked' | null> {
  if (missingFiles.has(file)) return null;
  const el = voiceElement(file);
  try {
    el.currentTime = 0;
  } catch {
    /* not seekable yet — it starts at 0 anyway */
  }
  try {
    await el.play();
    if (my !== token) {
      el.pause();
      return null;
    }
    return el;
  } catch (err) {
    // Browsers hold sound until the visitor's first interaction. That is not a
    // missing file: remember it and start the voice on the first touch/key.
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      setState({ voiceBlocked: true });
      return 'blocked';
    }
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
    const started = await startAudio(file, my);
    if (my !== token) return;
    if (started === null) setState((s) => ({ speech: { ...s.speech, missingAudio: `${file}.mp3` } }));
    audio = started === 'blocked' ? null : started;
  }
  audioEl = audio;

  // Clock: the recording when it plays, otherwise wall time. If the visitor
  // mutes mid-line, the clock continues from where the audio was — no jump.
  let t0 = performance.now();
  let lastWord = -2;
  let jitter = 0;
  const clock = () => {
    if (audio && audioEl === audio && !audio.paused) return Math.max(0, audio.currentTime - outputLatency);
    if (audio && audioEl !== audio) {
      t0 = performance.now() - stoppedAt * 1000;
      audio = null;
    }
    return (performance.now() - t0) / 1000;
  };
  if (audio) t0 = performance.now() - Math.max(0, audio.currentTime - outputLatency) * 1000;

  return new Promise<void>((resolve) => {
    const tick = () => {
      if (my !== token) return resolve();
      const t = clock();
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
      const level = envAt(timing, t);
      if (level !== null) {
        // the waveform follows the recording's real loudness
        ch.speak = Math.max(0.08, level);
      } else {
        jitter += (Math.random() - 0.5) * 0.3;
        jitter *= 0.85;
        ch.speak = shape.open > 0.1 ? Math.min(1, 0.35 + shape.open * 0.65 + jitter * 0.2) : 0.12;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

/**
 * Called on the visitor's first touch / key press: the browser now allows
 * sound, so Sham'a starts the current line with her voice.
 */
export function unlockVoice(): void {
  const s = getState();
  if (!s.voiceBlocked) return;
  setState({ voiceBlocked: false });
  measureLatency();
  if (!s.voiceOn) return;
  const seat: Seat = s.checkoutOpen ? 'checkout' : s.intro === 'playing' ? 'intro' : s.activeSeat;
  const lineId = s.seatLine[seat] ?? (seat === 'checkout' ? 'checkout' : SEAT_LINES[seat]);
  // only replay lines that have a recording; never restart a silent reaction
  if ('audio' in LINES[lineId]) void say(lineId, seat);
}

let unlockArmed = false;
/** Listen (once per page) for the first interaction that lets audio play. */
export function armVoiceUnlock(): void {
  if (unlockArmed) return;
  unlockArmed = true;
  const onGesture = (e: Event) => {
    // the voice button handles its own press (it would otherwise mute)
    if ((e.target as Element | null)?.closest?.('.voice-toggle')) return;
    unlockVoice();
  };
  for (const type of ['pointerup', 'keydown', 'touchend', 'click']) {
    window.addEventListener(type, onGesture, { capture: true, passive: true });
  }
}

export function setVoice(on: boolean): void {
  setState({ voiceOn: on, voiceBlocked: false });
  if (on) measureLatency();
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
