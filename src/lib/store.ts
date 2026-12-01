import { useSyncExternalStore } from 'react';
import type { PlanId } from '../config/business';
import type { LineId, SeatId } from '../content/lines';
import { readLocal, readSession, writeLocal, writeSession } from './storage';

export const INTRO_KEY = 'shama:intro:v1';
const MOTION_KEY = 'shama:reduce-motion';
const PLAN_KEY = 'shama:plan';

export interface SpeechState {
  lineId: LineId | null;
  seat: SeatId | 'checkout' | null;
  /** index of the last word reached, -1 before the first */
  word: number;
  speaking: boolean;
  /** recording expected but missing → show the development placeholder */
  missingAudio: string | null;
}

export interface AppState {
  plan: PlanId | null;
  checkoutOpen: boolean;
  /** voice is on by default; the visitor can mute */
  voiceOn: boolean;
  /** the browser is holding sound until the first touch/key press */
  voiceBlocked: boolean;
  userReducedMotion: boolean;
  systemReducedMotion: boolean;
  intro: 'pending' | 'playing' | 'done';
  activeSeat: SeatId;
  speech: SpeechState;
  /** last line said at each seat — keeps reactions visible after speech ends */
  seatLine: Partial<Record<SeatId | 'checkout', LineId>>;
  glasses: boolean;
  webgl: 'loading' | 'ready' | 'failed';
}

type Listener = () => void;

function initialPlan(): PlanId | null {
  const v = readSession(PLAN_KEY);
  return v === 'monthly' || v === 'twoMonths' ? v : null;
}

const systemRM =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

let state: AppState = {
  plan: typeof window !== 'undefined' ? initialPlan() : null,
  checkoutOpen: false,
  voiceOn: true,
  voiceBlocked: false,
  userReducedMotion: typeof window !== 'undefined' && readLocal(MOTION_KEY) === '1',
  systemReducedMotion: !!systemRM?.matches,
  intro: 'pending',
  activeSeat: 'hero',
  speech: { lineId: null, seat: null, word: -1, speaking: false, missingAudio: null },
  seatLine: {},
  glasses: false,
  webgl: 'loading',
};

const listeners = new Set<Listener>();

export function getState(): AppState {
  return state;
}

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)): void {
  const p = typeof patch === 'function' ? patch(state) : patch;
  let changed = false;
  for (const k in p) {
    if ((p as Record<string, unknown>)[k] !== (state as unknown as Record<string, unknown>)[k]) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  state = { ...state, ...p };
  if ('plan' in p) writeSession(PLAN_KEY, state.plan);
  if ('userReducedMotion' in p) writeLocal(MOTION_KEY, state.userReducedMotion ? '1' : null);
  listeners.forEach((l) => l());
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export function reducedMotion(s: AppState = state): boolean {
  return s.userReducedMotion || s.systemReducedMotion;
}

systemRM?.addEventListener?.('change', (e) => setState({ systemReducedMotion: e.matches }));
