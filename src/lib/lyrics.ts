import raw from '../../data/lyrics.json';
import {FPS, KICKS, SectionName, frameOf} from './audio';

export type LyricInput = {
	start: number; end: number; text: string; section: SectionName; hook: boolean;
	words?: {text: string; start: number; end: number}[];
	/** BUILD only: the word that gets stuttered in the grid */
	stutter?: string;
};
export type Word = {text: string; start: number; end: number; startF: number; hitF: number; index: number};
export type Line = Omit<LyricInput, 'words'> & {id: number; startF: number; endF: number; words: Word[]; hookPass: number};

const SNAP_BEFORE = 4, SNAP_AFTER = 5; // frames: a word may lock to a kick up to 4 frames before / 5 after its sung onset

/** Snap a frame to the nearest detected kick within the window (drops only); otherwise keep it. */
const snapToKick = (f: number) => {
	let best: number | null = null;
	for (const k of KICKS) {
		if (k.frame < f - SNAP_AFTER) continue;
		if (k.frame > f + SNAP_BEFORE) break;
		if (best === null || Math.abs(k.frame - f) < Math.abs(best - f)) best = k.frame;
	}
	return best ?? f;
};

const seenHooks = new Map<string, number>();
export const LINES: Line[] = (raw as LyricInput[]).map((l, id) => {
	const tokens = l.words && l.words.length ? l.words : (() => {
		const parts = l.text.split(/\s+/).filter(Boolean);
		const span = Math.max(0.2, (l.end - l.start) * 0.8);
		return parts.map((p, i) => ({text: p, start: l.start + (span * i) / parts.length, end: l.start + (span * (i + 1)) / parts.length}));
	})();
	const drop = l.section === 'drop1' || l.section === 'drop2';
	const words: Word[] = tokens.map((w, i) => {
		const startF = frameOf(w.start);
		return {text: w.text, start: w.start, end: w.end, startF, hitF: drop ? snapToKick(startF) : startF, index: i};
	});
	const key = l.text.trim();
	const pass = l.hook ? (seenHooks.get(key) ?? 0) : 0;
	if (l.hook) seenHooks.set(key, pass + 1);
	return {...l, id, startF: frameOf(l.start), endF: frameOf(l.end), words, hookPass: pass};
});

/** Lines on screen at a frame: at most 2 (current + previous), with fade-in lead and tail. */
export const visibleLines = (frame: number, lead = 6, tail = 10): Line[] => {
	const vis = LINES.filter((l) => frame >= Math.min(l.startF, l.words[0]?.hitF ?? l.startF) - lead && frame < l.endF + tail);
	return vis.slice(-2);
};
export const currentWordIndex = (line: Line, frame: number) => {
	let idx = -1;
	line.words.forEach((w, i) => { if (frame >= w.hitF) idx = i; });
	return idx;
};
export const lineOf = (id: number) => LINES[id];
export {FPS};
