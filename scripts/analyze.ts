/**
 * Audio pre-analysis for "ليل وسهر".
 *
 * Decodes the mp3 (ffmpeg → mono float32 PCM), runs an STFT in plain TS and writes
 * data/analysis.json with, per 30 fps frame: rms, low (40–150 Hz), mid (300–3k), high (6k+),
 * plus kick onsets (low-band spectral-flux peaks snapped to the 1/16 grid) and snare onsets.
 *
 * Cached: skipped if analysis.json is newer than the audio file (use --force to recompute).
 */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const AUDIO = path.join(ROOT, 'audio/layl-w-sahar-remix.mp3');
const OUT = path.join(ROOT, 'data/analysis.json');
const PUBLIC_COPY = path.join(ROOT, 'public/analysis.json');

const SR = 44100;
const FPS = 30;
const BPM = 110;
const FIRST_DOWNBEAT = 0.05;
const BEAT = 60 / BPM;
const SIXTEENTH = BEAT / 4;
/** The intro has a 2-beat pickup: musical bar lines fall 2 beats after the 0.050 s grid origin
 * (verified: the 0.1 s pre-drop silence ends exactly at grid beat 38 = 20.777 s). */
const BAR_OFFSET_16 = 8;
const slotOf = (idx: number) => (((idx - BAR_OFFSET_16) % 16) + 16) % 16;

const force = process.argv.includes('--force');
if (!force && fs.existsSync(OUT) && fs.statSync(OUT).mtimeMs > fs.statSync(AUDIO).mtimeMs) {
	console.log('analysis.json is up to date (use --force to recompute)');
	process.exit(0);
}

// ---------- decode ----------
const ff = spawnSync(
	'ffmpeg',
	['-v', 'error', '-i', AUDIO, '-ac', '1', '-ar', String(SR), '-f', 'f32le', 'pipe:1'],
	{maxBuffer: 1024 * 1024 * 1024},
);
if (ff.status !== 0) throw new Error('ffmpeg decode failed: ' + ff.stderr.toString());
const buf = ff.stdout;
const pcm = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const duration = pcm.length / SR;
console.log(`decoded ${duration.toFixed(3)} s`);

// ---------- FFT (radix-2, in place) ----------
function makeFFT(n: number) {
	const levels = Math.log2(n);
	const cos = new Float64Array(n / 2);
	const sin = new Float64Array(n / 2);
	for (let i = 0; i < n / 2; i++) {
		cos[i] = Math.cos((2 * Math.PI * i) / n);
		sin[i] = Math.sin((2 * Math.PI * i) / n);
	}
	const rev = new Uint32Array(n);
	for (let i = 0; i < n; i++) {
		let x = i, r = 0;
		for (let j = 0; j < levels; j++) { r = (r << 1) | (x & 1); x >>>= 1; }
		rev[i] = r;
	}
	const win = new Float64Array(n);
	for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
	const re = new Float64Array(n);
	const im = new Float64Array(n);
	const mag = new Float64Array(n / 2);
	return (center: number): Float64Array => {
		const start = center - n / 2;
		for (let i = 0; i < n; i++) {
			const s = start + i;
			const v = s >= 0 && s < pcm.length ? pcm[s] : 0;
			re[rev[i]] = v * win[i];
			im[rev[i]] = 0;
		}
		for (let size = 2; size <= n; size *= 2) {
			const half = size / 2, step = n / size;
			for (let i = 0; i < n; i += size) {
				for (let j = i, k = 0; j < i + half; j++, k += step) {
					const tre = re[j + half] * cos[k] + im[j + half] * sin[k];
					const tim = -re[j + half] * sin[k] + im[j + half] * cos[k];
					re[j + half] = re[j] - tre; im[j + half] = im[j] - tim;
					re[j] += tre; im[j] += tim;
				}
			}
		}
		for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
		return mag;
	};
}

const bandSum = (mag: Float64Array, n: number, lo: number, hi: number) => {
	const a = Math.max(1, Math.floor((lo * n) / SR));
	const b = Math.min(n / 2 - 1, Math.ceil((hi * n) / SR));
	let s = 0;
	for (let i = a; i <= b; i++) s += mag[i] * mag[i];
	return Math.sqrt(s / (b - a + 1));
};

// ---------- per-frame features (30 fps) ----------
const N = 4096;
const fft = makeFFT(N);
const nFrames = Math.ceil(duration * FPS);
const rms: number[] = [], low: number[] = [], mid: number[] = [], high: number[] = [];
for (let f = 0; f < nFrames; f++) {
	const c = Math.round((f / FPS) * SR);
	let s = 0, cnt = 0;
	for (let i = c - 735; i < c + 735; i++) if (i >= 0 && i < pcm.length) { s += pcm[i] * pcm[i]; cnt++; }
	rms.push(Math.sqrt(s / Math.max(1, cnt)));
	const m = fft(c);
	low.push(bandSum(m, N, 40, 150));
	mid.push(bandSum(m, N, 300, 3000));
	high.push(bandSum(m, N, 6000, 16000));
}
const normalizeFn = (arr: number[]) => {
	const sorted = [...arr].sort((a, b) => a - b);
	const p = sorted[Math.floor(sorted.length * 0.99)] || 1;
	return arr.map((v) => +Math.min(1, v / p).toFixed(4));
};

// ---------- onset detection (fine hop) ----------
const HOP = 256; // 5.8 ms
const NO = 2048;
const fftO = makeFFT(NO);
const nHops = Math.floor(pcm.length / HOP);
const binsFor = (lo: number, hi: number) => [Math.max(1, Math.floor((lo * NO) / SR)), Math.ceil((hi * NO) / SR)];
const [kLo, kHi] = binsFor(40, 150);
const [sLo, sHi] = binsFor(1500, 6000);
let prevK = new Float64Array(kHi - kLo + 1);
let prevS = new Float64Array(sHi - sLo + 1);
const fluxK = new Float64Array(nHops);
const fluxS = new Float64Array(nHops);
for (let h = 0; h < nHops; h++) {
	const m = fftO(h * HOP);
	let fk = 0;
	for (let i = kLo; i <= kHi; i++) { const v = Math.log1p(100 * m[i]); const d = v - prevK[i - kLo]; if (d > 0) fk += d; prevK[i - kLo] = v; }
	let fs2 = 0;
	for (let i = sLo; i <= sHi; i++) { const v = Math.log1p(100 * m[i]); const d = v - prevS[i - sLo]; if (d > 0) fs2 += d; prevS[i - sLo] = v; }
	fluxK[h] = fk; fluxS[h] = fs2;
}

/**
 * Grid-aware onset picking: at every 1/16 grid point, look for the strongest spectral-flux
 * peak within ±45 ms. Accept it when it is a local peak, clears an adaptive threshold
 * (local mean + k·sd over ±1 bar) and an absolute floor, and (for kicks) when the low band is
 * actually loud right after the hit (rejects bass notes / vocal plosives in drum-less parts).
 */
const hopT = HOP / SR;
const p995 = (arr: Float64Array) => { const s = Float64Array.from(arr).sort(); return s[Math.floor(s.length * 0.995)] || 1; };
const lowAt = (t: number) => { const f = Math.min(low.length - 1, Math.max(0, Math.round(t * FPS))); return low[f]; };
const lowP99 = [...low].sort((a, b) => a - b)[Math.floor(low.length * 0.99)] || 1;

type Onset = {time: number; rawTime: number; frame: number; sixteenth: number; beatInBar: number; strength: number};
function gridOnsets(flux: Float64Array, k: number, absFloor: number, needLow: boolean): Onset[] {
	const gm = p995(flux);
	const out: Onset[] = [];
	const nSix = Math.floor((duration - FIRST_DOWNBEAT) / SIXTEENTH);
	const barHops = Math.round((4 * BEAT) / hopT);
	for (let idx = 0; idx <= nSix; idx++) {
		const tg = FIRST_DOWNBEAT + idx * SIXTEENTH;
		const c = Math.round(tg / hopT), w = Math.round(0.045 / hopT);
		let bi = -1, bv = 0;
		for (let i = Math.max(2, c - w); i <= Math.min(flux.length - 3, c + w); i++) {
			if (flux[i] > bv && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) { bv = flux[i]; bi = i; }
		}
		if (bi < 0) continue;
		let s = 0, s2 = 0, n = 0;
		for (let j = Math.max(0, bi - barHops); j < Math.min(flux.length, bi + barHops); j++) { s += flux[j]; s2 += flux[j] * flux[j]; n++; }
		const mean = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
		const rel = bv / gm;
		if (bv < mean + k * sd || rel < absFloor) continue;
		const raw = bi * hopT - 0.006; // flux peak lags the transient by ~half a hop + window skew
		if (needLow && lowAt(raw + 0.03) / lowP99 < 0.3) continue;
		out.push({
			time: +tg.toFixed(4), rawTime: +raw.toFixed(4), frame: Math.round(tg * FPS),
			sixteenth: idx, beatInBar: Math.floor(slotOf(idx) / 4) + 1, strength: +Math.min(1, rel).toFixed(3),
		});
	}
	return out;
}

const kickCandidates = gridOnsets(fluxK, 0.3, 0.15, true);

/**
 * The low band also carries a sustained 808 bass on 16ths, so raw flux over-triggers.
 * Learn each drum section's kick pattern: mean flux per 16th slot over the section. Slots whose
 * mean is ≥ 55 % of the strongest slot are "pattern" slots. Keep a candidate when it sits on a
 * pattern slot and reaches ≥ 50 % of that slot's mean, or when it is off-pattern but very strong
 * (≥ 1.25× the strongest slot mean: fills/pickups).
 */
// Section boundaries: the brief's times, snapped to the grid beat where the energy change
// actually happens (measured from the low/high band envelopes and the pre-drop silences).
const bt = (b: number) => +(FIRST_DOWNBEAT + b * BEAT).toFixed(4);
const SECTIONS: [string, number, number][] = [
	['intro', 0, bt(26)], ['prebuild', bt(26), bt(32)], ['build', bt(32), bt(38)], ['drop1', bt(38), bt(102)],
	['break', bt(102), bt(118)], ['drop2', bt(118), bt(202)], ['outro', bt(202), 1e9],
];
const fluxAtGrid = (idx: number) => {
	const c = Math.round((FIRST_DOWNBEAT + idx * SIXTEENTH) / hopT), w = Math.round(0.045 / hopT);
	let m = 0;
	for (let i = Math.max(0, c - w); i <= Math.min(fluxK.length - 1, c + w); i++) m = Math.max(m, fluxK[i]);
	return m;
};
const kickPatterns: Record<string, number[]> = {};
const kicks: Onset[] = [];
for (const [name, a, b] of SECTIONS) {
	const i0 = Math.ceil((a - FIRST_DOWNBEAT) / SIXTEENTH), i1 = Math.floor((Math.min(b, duration) - FIRST_DOWNBEAT) / SIXTEENTH);
	const sum = new Array(16).fill(0), cnt = new Array(16).fill(0);
	for (let i = Math.max(0, i0); i < i1; i++) { sum[slotOf(i)] += fluxAtGrid(i); cnt[slotOf(i)]++; }
	const mean = sum.map((v, i) => v / Math.max(1, cnt[i]));
	const top = Math.max(...mean);
	const pattern = mean.map((m, i) => (m >= 0.55 * top ? i : -1)).filter((i) => i >= 0);
	const cands = kickCandidates.filter((k) => k.time >= a && k.time < b);
	if (cands.length < 8) continue; // no drums in this section
	kickPatterns[name] = pattern;
	for (const k of cands) {
		const slot = slotOf(k.sixteenth), v = fluxAtGrid(k.sixteenth);
		if ((pattern.includes(slot) && v >= 0.5 * mean[slot]) || v >= 1.25 * top) kicks.push(k);
	}
}
const percs = gridOnsets(fluxS, 1.0, 0.35, false);
// Backbeat snares: percussive hits on beats 2 & 4 of the musical bar, in drum sections only.
const drumSecs = () => SECTIONS.filter(([n]) => n === 'drop1' || n === 'drop2' || n === 'prebuild' || n === 'build');
const snares = percs.filter((p) => (slotOf(p.sixteenth) === 4 || slotOf(p.sixteenth) === 12) &&
	drumSecs().some(([, a, b]) => p.time >= a && p.time < b));

const result = {
	meta: {
		file: path.basename(AUDIO), duration: +duration.toFixed(4), fps: FPS, frames: nFrames,
		bpm: BPM, firstDownbeat: FIRST_DOWNBEAT, beat: BEAT, sixteenth: SIXTEENTH,
		barOffsetSixteenths: BAR_OFFSET_16, musicalDownbeat: +(FIRST_DOWNBEAT + 2 * BEAT).toFixed(4),
		sections: SECTIONS.map(([name, start, end]) => ({name, start, end: Math.min(end, +duration.toFixed(4))})),
		bands: {low: [40, 150], mid: [300, 3000], high: [6000, 16000]},
	},
	frames: {rms: normalizeFn(rms), low: normalizeFn(low), mid: normalizeFn(mid), high: normalizeFn(high)},
	kickPatterns,
	kicks,
	snares,
	percs,
};
fs.mkdirSync(path.dirname(OUT), {recursive: true});
fs.writeFileSync(OUT, JSON.stringify(result));
fs.writeFileSync(PUBLIC_COPY, JSON.stringify(result));
console.log(`frames=${nFrames} kicks=${kicks.length} snares=${snares.length} percs=${percs.length}`);
console.log('patterns', JSON.stringify(kickPatterns));
const sec = (a: number, b: number) => kicks.filter((k) => k.time >= a && k.time < b).length;
console.log(`kicks per section: ${SECTIONS.map(([n, a, b]) => n + ' ' + sec(a, b)).join(', ')}`);
const offs = kicks.map((k) => Math.abs(k.time - k.rawTime) * 1000);
console.log(`mean |raw-snapped| = ${(offs.reduce((a, b) => a + b, 0) / offs.length).toFixed(1)} ms`);
