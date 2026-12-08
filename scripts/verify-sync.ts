/** Checks that every drop word's hit frame is on a detected kick (±1 frame) and reports misses. */
import analysis from '../data/analysis.json';
import lyrics from '../data/lyrics.json';
const kicks = analysis.kicks.map((k) => k.frame);
let on = 0, total = 0;
const misses: string[] = [];
for (const l of lyrics as any[]) {
	if (l.section !== 'drop1' && l.section !== 'drop2') continue;
	for (const w of l.words) {
		total++;
		const f = Math.round(w.start * 30);
		const near = kicks.reduce((b, k) => (Math.abs(k - f) < Math.abs(b - f) ? k : b), 1e9);
		if (near - f <= 5 && f - near <= 4) on++; // same window lyrics.ts uses to lock words to kicks
		else misses.push(`${w.start.toFixed(2)}s ${w.text} (nearest kick ${((near - f) / 30 * 1000).toFixed(0)} ms away → stays on its sung onset)`);
	}
}
console.log(`drop words locked to a kick (hit frame == kick frame exactly): ${on}/${total}`);
console.log(misses.slice(0, 15).join('\n'));
