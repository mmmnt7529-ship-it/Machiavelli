/**
 * Audio-reactive engine. Everything that moves reads from here.
 * Data comes from data/analysis.json (produced by scripts/analyze.ts, cached).
 */
import analysis from '../../data/analysis.json';

export const FPS = 30;
export const META = analysis.meta;
export const DURATION_S = META.duration;
export const DURATION_FRAMES = Math.ceil(DURATION_S * FPS);
export const BEAT = META.beat; // 0.5455 s
export const SIXTEENTH = META.sixteenth;
export const BAR = BEAT * 4;
/** Musical bar lines (the intro has a 2-beat pickup before the 0.050 s grid origin reaches beat 1). */
export const MUSICAL_DOWNBEAT = META.musicalDownbeat;

export type SectionName = 'intro' | 'prebuild' | 'build' | 'drop1' | 'break' | 'drop2' | 'outro';
export type Section = {name: SectionName; start: number; end: number};
export const SECTIONS = META.sections as Section[];
export const sectionByName = (n: SectionName) => SECTIONS.find((s) => s.name === n)!;
/** 0.1 s silence before the drop. */
export const DROP1 = sectionByName('drop1').start;
export const DROP2 = sectionByName('drop2').start;
export const PRE_DROP_SILENCE: [number, number] = [DROP1 - 0.1, DROP1];

export type Onset = {time: number; rawTime: number; frame: number; sixteenth: number; beatInBar: number; strength: number};
export const KICKS = analysis.kicks as Onset[];
export const SNARES = analysis.snares as Onset[];
export const PERCS = analysis.percs as Onset[];

const F = analysis.frames;
const at = (arr: number[], frame: number) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(frame)))] ?? 0;
export const rms = (f: number) => at(F.rms, f);
export const low = (f: number) => at(F.low, f);
export const mid = (f: number) => at(F.mid, f);
export const high = (f: number) => at(F.high, f);

/** One-pole smoothed band (precomputed once per band/coef). */
const smoothCache = new Map<string, Float32Array>();
export const smoothed = (band: 'rms' | 'low' | 'mid' | 'high', f: number, attack = 0.5, release = 0.08) => {
	const key = `${band}:${attack}:${release}`;
	let arr = smoothCache.get(key);
	if (!arr) {
		const src = F[band];
		arr = new Float32Array(src.length);
		let y = 0;
		for (let i = 0; i < src.length; i++) {
			const c = src[i] > y ? attack : release;
			y += (src[i] - y) * c;
			arr[i] = y;
		}
		smoothCache.set(key, arr);
	}
	return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(f)))];
};

// ---------- grid ----------
export const tOf = (frame: number) => frame / FPS;
export const frameOf = (t: number) => Math.round(t * FPS);
/** Beats since the musical downbeat (float). */
export const beatPos = (frame: number) => (tOf(frame) - MUSICAL_DOWNBEAT) / BEAT;
/** 0..1 position inside the current beat. */
export const beatPhase = (frame: number) => {
	const b = beatPos(frame);
	return b - Math.floor(b);
};
export const beatIndex = (frame: number) => Math.floor(beatPos(frame) + 1e-6);
export const beatInBar = (frame: number) => ((beatIndex(frame) % 4) + 4) % 4; // 0..3
export const barIndex = (frame: number) => Math.floor(beatPos(frame) / 4 + 1e-6);
export const barPhase = (frame: number) => {
	const b = beatPos(frame) / 4;
	return b - Math.floor(b);
};
/** Frame of the start of bar n. */
export const barFrame = (n: number) => frameOf(MUSICAL_DOWNBEAT + n * BAR);
export const isDownbeat = (frame: number) => frameOf(MUSICAL_DOWNBEAT + barIndex(frame) * BAR) === Math.round(frame);
/** Frames since the most recent downbeat. */
export const framesSinceDownbeat = (frame: number) => Math.round(frame) - barFrame(barIndex(frame));

/** Sections are resolved on the frame grid (same rounding as kick frames), so the drop's first frame IS the kick frame. */
export const section = (frame: number): Section => {
	const f = Math.round(frame);
	return SECTIONS.find((s) => f >= Math.round(s.start * FPS) && f < Math.round(s.end * FPS)) ?? SECTIONS[SECTIONS.length - 1];
};
export const sectionProgress = (frame: number) => {
	const s = section(frame);
	return Math.min(1, Math.max(0, (tOf(frame) - s.start) / (s.end - s.start)));
};
export const isDrop = (frame: number) => {
	const n = section(frame).name;
	return n === 'drop1' || n === 'drop2';
};

// ---------- onset envelopes ----------
/** Sorted onset frames → index of last onset at or before frame (binary search). */
const lastIndex = (frames: number[], f: number) => {
	let lo = 0, hi = frames.length - 1, ans = -1;
	while (lo <= hi) {
		const m = (lo + hi) >> 1;
		if (frames[m] <= f) { ans = m; lo = m + 1; } else hi = m - 1;
	}
	return ans;
};
const KICK_FRAMES = KICKS.map((k) => k.frame);
const SNARE_FRAMES = SNARES.map((k) => k.frame);
const PERC_FRAMES = PERCS.map((k) => k.frame);

export const lastKick = (f: number) => { const i = lastIndex(KICK_FRAMES, Math.round(f)); return i < 0 ? null : KICKS[i]; };
export const nextKick = (f: number) => { const i = lastIndex(KICK_FRAMES, Math.round(f) - 1) + 1; return KICKS[i] ?? null; };
export const lastSnare = (f: number) => { const i = lastIndex(SNARE_FRAMES, Math.round(f)); return i < 0 ? null : SNARES[i]; };
export const lastPerc = (f: number) => { const i = lastIndex(PERC_FRAMES, Math.round(f)); return i < 0 ? null : PERCS[i]; };
export const isKickFrame = (f: number) => lastKick(f)?.frame === Math.round(f);
export const framesSinceKick = (f: number) => { const k = lastKick(f); return k ? Math.round(f) - k.frame : Infinity; };

/** Instant attack, exponential decay (default 120 ms) from each detected kick. */
export const kickEnvelope = (f: number, decayMs = 120) => {
	const k = lastKick(f);
	if (!k) return 0;
	const dt = (f - k.frame) / FPS;
	return dt < 0 ? 0 : Math.exp(-dt / (decayMs / 1000)) * (0.55 + 0.45 * k.strength);
};
export const snareEnvelope = (f: number, decayMs = 140) => {
	const s = lastSnare(f);
	if (!s) return 0;
	const dt = (f - s.frame) / FPS;
	return dt < 0 ? 0 : Math.exp(-dt / (decayMs / 1000));
};
export const percEnvelope = (f: number, decayMs = 90) => {
	const s = lastPerc(f);
	if (!s) return 0;
	const dt = (f - s.frame) / FPS;
	return dt < 0 ? 0 : Math.exp(-dt / (decayMs / 1000)) * s.strength;
};
export const kicksBetween = (a: number, b: number) => KICKS.filter((k) => k.frame >= a && k.frame < b);

/**
 * Integrated "music clock": advances faster when the track is loud and slows in the break.
 * Used for drift (particles, parallax) so motion speed follows the music instead of wall time.
 */
let clock: Float32Array | null = null;
export const musicClock = (f: number) => {
	if (!clock) {
		clock = new Float32Array(DURATION_FRAMES + 2);
		let acc = 0;
		for (let i = 0; i < clock.length; i++) {
			const s = section(i).name;
			const sectionSpeed = s === 'break' ? 0.35 : s === 'intro' ? 0.6 : s === 'outro' ? 0.45 : s === 'build' ? 1.3 : 1;
			const energy = 0.5 + smoothed('rms', i, 0.2, 0.05);
			acc += (sectionSpeed * energy) / FPS;
			clock[i] = acc;
		}
	}
	return clock[Math.max(0, Math.min(clock.length - 1, Math.floor(f)))];
};

/** Deterministic hash → [0,1). */
export const hash = (n: number) => {
	const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
	return x - Math.floor(x);
};
