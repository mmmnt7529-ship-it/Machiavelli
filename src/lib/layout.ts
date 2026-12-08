/** Safe text area. 9:16 respects TikTok UI: no text in top 220, bottom 420, right 140 px. */
export type Box = {x: number; y: number; w: number; h: number};

export const isVertical = (w: number, h: number) => h > w;

export const textSafeArea = (w: number, h: number): Box => {
	if (isVertical(w, h)) {
		const left = 70, right = 140, top = 220, bottom = 420;
		return {x: left, y: top, w: w - left - right, h: h - top - bottom};
	}
	const mx = 140, my = 90;
	return {x: mx, y: my, w: w - 2 * mx, h: h - 2 * my};
};

/** Seeded PRNG (mulberry32) — geometry is generated once and is identical every render. */
export const rng = (seed: number) => () => {
	seed |= 0;
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
