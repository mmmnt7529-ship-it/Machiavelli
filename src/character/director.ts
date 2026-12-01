import { gsap } from 'gsap';
import { SEAT_LINES, SEAT_MOOD, TAP_LINES, type SeatId } from '../content/lines';
import { getState, reducedMotion, setState } from '../lib/store';
import { say } from '../speech/engine';
import { ch } from './state';

/**
 * The director owns Sham'a's position on the page.
 *
 * The character layer is position:absolute in *document* coordinates, so the
 * browser scrolls it natively on the compositor (no JS scroll-tracking jitter
 * on Android). It only moves when flying between reserved seats.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const seats = new Map<SeatId, HTMLElement>();
let layer: HTMLElement | null = null;
let baseW = 240;
let baseH = 343;
const pos = { x: 0, y: 0, s: 1 };
let current: SeatId | null = null;
let target: SeatId | null = null;
let flight: gsap.core.Tween | null = null;
const spoken = new Set<SeatId>();
let sizeListener: ((w: number, h: number) => void) | null = null;

export const ASPECT = 10 / 7; // seat height / width

export function registerSeat(id: SeatId, el: HTMLElement | null): void {
  if (el) seats.set(id, el);
  else seats.delete(id);
}

export function registerLayer(el: HTMLElement | null, onSize?: (w: number, h: number) => void): void {
  layer = el;
  sizeListener = onSize ?? null;
  if (el) {
    measure();
    if (current) dock(current);
  }
}

function seatBox(id: SeatId): Box | null {
  const el = seats.get(id);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0) return null;
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
}

/** Size the layer to the largest seat so it is only ever scaled down. */
export function measure(): void {
  let maxW = 0;
  seats.forEach((el) => {
    maxW = Math.max(maxW, el.getBoundingClientRect().width);
  });
  if (maxW === 0) return;
  const w = Math.round(maxW);
  if (w !== baseW) {
    baseW = w;
    baseH = Math.round(w * ASPECT);
    if (layer) {
      layer.style.width = `${baseW}px`;
      layer.style.height = `${baseH}px`;
    }
    sizeListener?.(baseW, baseH);
  } else if (layer && !layer.style.width) {
    layer.style.width = `${baseW}px`;
    layer.style.height = `${baseH}px`;
    sizeListener?.(baseW, baseH);
  }
}

function apply(): void {
  if (!layer) return;
  layer.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0) scale(${pos.s.toFixed(4)})`;
}

function boxToPos(b: Box) {
  return { x: b.x, y: b.y, s: b.w / baseW };
}

export function dock(id: SeatId): void {
  const b = seatBox(id);
  if (!b) return;
  Object.assign(pos, boxToPos(b));
  current = id;
  apply();
}

/** Re-dock after layout changes (resize, fonts, content reveals). */
export function relayout(): void {
  measure();
  if (!flight && current) dock(current);
}

export function currentSeat(): SeatId | null {
  return current;
}

export function isFlying(): boolean {
  return !!flight;
}

function arrive(id: SeatId, speak: boolean) {
  current = id;
  flight = null;
  layer?.classList.remove('is-flying');
  const mood = SEAT_MOOD[id];
  if (mood) ch.mood = mood;
  else if (ch.mood === 'serious') ch.mood = 'neutral';
  if (speak && !spoken.has(id)) {
    spoken.add(id);
    // never talk over a reaction the visitor already triggered at this seat
    const st = getState();
    const busy = st.seatLine[id] || (st.speech.speaking && st.speech.seat === id);
    if (!busy) void say(SEAT_LINES[id], id);
  }
}

export function flyTo(id: SeatId, opts: { speak?: boolean; duration?: number } = {}): Promise<void> {
  const speak = opts.speak ?? true;
  if (target === id && (flight || current === id)) return Promise.resolve();
  target = id;
  const to0 = seatBox(id);
  if (!layer || !to0) {
    current = id;
    return Promise.resolve();
  }
  flight?.kill();

  if (reducedMotion()) {
    // crossfade instead of a flight
    return new Promise((resolve) => {
      layer!.classList.add('is-flying');
      gsap.to(layer, {
        opacity: 0,
        duration: 0.18,
        onComplete: () => {
          dock(id);
          gsap.to(layer, { opacity: 1, duration: 0.24 });
          arrive(id, speak);
          resolve();
        },
      });
    });
  }

  const from = { ...pos };
  const dx = to0.x - from.x;
  const dy = to0.y - from.y;
  const dist = Math.hypot(dx, dy);
  const duration = opts.duration ?? Math.min(1, Math.max(0.65, 0.65 + dist / 4000));
  const dir = Math.sign(dx) || 0;
  layer.classList.add('is-flying');

  // anticipation: a small crouch and counter-lean before moving
  gsap.to(ch, { squash: -0.5, lean: dir * 0.06, duration: 0.12, ease: 'power2.out', overwrite: 'auto' });

  const prog = { p: 0 };
  return new Promise((resolve) => {
    flight = gsap.to(prog, {
      p: 1,
      duration,
      delay: 0.1,
      ease: 'power3.inOut',
      onStart: () => {
        gsap.to(ch, { squash: 0.35, lean: -dir * 0.12, duration: duration * 0.4, ease: 'power2.inOut', overwrite: 'auto' });
      },
      onUpdate: () => {
        const to = seatBox(id) ?? to0;
        const tp = boxToPos(to);
        const p = prog.p;
        const arc = Math.sin(Math.PI * p) * Math.min(60, dist * 0.08);
        pos.x = from.x + (tp.x - from.x) * p;
        pos.y = from.y + (tp.y - from.y) * p - arc;
        pos.s = from.s + (tp.s - from.s) * p;
        apply();
        if (p > 0.6 && ch.lean !== 0) {
          // let the body settle as it decelerates
          ch.lean *= 0.9;
        }
      },
      onComplete: () => {
        dock(id);
        // landing: tiny squash, then settle with weight
        gsap
          .timeline()
          .to(ch, { squash: -0.6, lean: 0, duration: 0.11, ease: 'power2.out' })
          .to(ch, { squash: 0, duration: 0.38, ease: 'elastic.out(1, 0.55)' });
        arrive(id, speak);
        resolve();
      },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Expressions                                                         */
/* ------------------------------------------------------------------ */

export function blink(): void {
  if (ch.eyes < 0.9) return;
  gsap.timeline().to(ch, { eyes: 0.05, duration: 0.07, ease: 'power1.in' }).to(ch, { eyes: 1, duration: 0.11, ease: 'power1.out' });
}

let winked = false;
/** One short, deliberate wink (used once, on the honest price maths). */
export function wink(): void {
  if (winked) return;
  winked = true;
  gsap
    .timeline()
    .to(ch, { wink: 1, brow: 0.6, duration: 0.12, ease: 'power2.in' })
    .to(ch, { wink: 0, duration: 0.16, ease: 'power2.out', delay: 0.18 })
    .to(ch, { brow: 0, duration: 0.3 }, '<');
}

/** Fly a clone of the "170" number into Sham'a, who catches it. */
export function catchNumber(source: HTMLElement): Promise<void> {
  if (!layer || reducedMotion()) return Promise.resolve();
  const r = source.getBoundingClientRect();
  const l = layer.getBoundingClientRect();
  const token = source.cloneNode(true) as HTMLElement;
  token.classList.add('catch-token');
  token.setAttribute('aria-hidden', 'true');
  token.style.left = `${r.left + window.scrollX}px`;
  token.style.top = `${r.top + window.scrollY}px`;
  token.style.width = `${r.width}px`;
  document.body.appendChild(token);
  const tx = l.left + l.width * 0.5 - (r.left + r.width / 2);
  const ty = l.top + l.height * 0.42 - (r.top + r.height / 2);
  ch.gazeX = Math.sign(-tx) * 0.6;
  return new Promise((resolve) => {
    gsap
      .timeline({
        onComplete: () => {
          token.remove();
          resolve();
        },
      })
      .to(token, { x: tx * 0.5, y: ty * 0.5 - 70, scale: 1.1, duration: 0.32, ease: 'power2.out' })
      .to(token, { x: tx, y: ty, scale: 0.35, opacity: 0.2, duration: 0.3, ease: 'power2.in' })
      .to(ch, { squash: -0.7, brow: 0.8, duration: 0.1 }, '-=0.04')
      .to(ch, { squash: 0, duration: 0.4, ease: 'elastic.out(1, 0.5)' });
  });
}

/* ------------------------------------------------------------------ */
/* Taps — up to four lines; the fifth rapid tap is the glasses moment  */
/* ------------------------------------------------------------------ */

let tapIndex = 0;
let rapid: number[] = [];
let eggTimer: number | undefined;

export function tap(): void {
  if (flight || getState().intro === 'playing' || !current) return;
  const now = performance.now();
  rapid = rapid.filter((t) => now - t < 2600);
  rapid.push(now);
  const seat = current;

  if (rapid.length >= 5 && !getState().glasses) {
    rapid = [];
    setState({ glasses: true });
    gsap.to(ch, { glasses: 1, duration: reducedMotion() ? 0 : 0.28, ease: 'back.out(1.6)' });
    void say('tapEgg', seat);
    window.clearTimeout(eggTimer);
    eggTimer = window.setTimeout(() => {
      gsap.to(ch, { glasses: 0, duration: reducedMotion() ? 0 : 0.24, ease: 'power2.in' });
      setState({ glasses: false });
    }, 2000);
    return;
  }
  if (getState().glasses) return;
  const line = TAP_LINES[tapIndex % TAP_LINES.length];
  tapIndex++;
  if (!reducedMotion()) {
    gsap.timeline().to(ch, { squash: -0.5, duration: 0.08 }).to(ch, { squash: 0, duration: 0.35, ease: 'elastic.out(1, 0.5)' });
  }
  void say(line, seat);
}

/* ------------------------------------------------------------------ */
/* Idle life: blinking and glances. No endless floating.               */
/* ------------------------------------------------------------------ */

let idleStarted = false;
export function startIdle(): void {
  if (idleStarted) return;
  idleStarted = true;
  const scheduleBlink = () => {
    gsap.delayedCall(2.6 + Math.random() * 3.6, () => {
      if (!document.hidden && ch.awake > 0.9) blink();
      scheduleBlink();
    });
  };
  scheduleBlink();

  const fine = window.matchMedia('(pointer: fine)').matches;
  if (fine) {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!layer || getState().intro === 'playing') return;
        const r = layer.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height * 0.3;
        ch.gazeX = Math.max(-1, Math.min(1, (e.clientX - cx) / (window.innerWidth * 0.5)));
        ch.gazeY = Math.max(-1, Math.min(1, (e.clientY - cy) / (window.innerHeight * 0.5)));
      },
      { passive: true },
    );
  } else {
    // on touch: occasional glances toward the copy (RTL → viewer's right)
    const glance = () => {
      gsap.delayedCall(3.5 + Math.random() * 4, () => {
        if (getState().intro !== 'playing') {
          gsap.to(ch, { gazeX: 0.2 + Math.random() * 0.6, gazeY: -0.3 + Math.random() * 0.5, duration: 0.25 });
        }
        glance();
      });
    };
    glance();
  }
}

/** Reset for intro replay. */
export function resetSpoken(): void {
  spoken.clear();
  target = null;
}

/** Place Sham'a at a seat without a flight and let her speak (returning visitors). */
export function settleAt(id: SeatId): void {
  measure();
  dock(id);
  target = id;
  arrive(id, true);
}
