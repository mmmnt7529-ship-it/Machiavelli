import React from 'react';
import {useCurrentFrame, useVideoConfig, staticFile} from 'remotion';
import {useAudioData, visualizeAudio} from '@remotion/media-utils';
import {C} from '../lib/palette';
import {getLayer, layerOffset, groundY} from './Skyline';
import {lastPerc, section, sectionByName, tOf, hash, kickEnvelope, isDrop, DROP2, smoothed} from '../lib/audio';

export const AUDIO_SRC = staticFile('layl-w-sahar-remix.mp3');

type Sign = {kind: 'word' | 'arrow' | 'crescent' | 'eq' | 'frame'; text?: string; color: string; x: number; y: number; s: number; bin: number};
const WORDS = ['كشري', 'قهوة', 'عصير', '٢٤ ساعة', 'حلاق', 'سهر'];
const cache = new Map<string, Sign[]>();

function signsFor(W: number, H: number): Sign[] {
	const key = `${W}x${H}`;
	const hit = cache.get(key);
	if (hit) return hit;
	const geo = getLayer(1, W, H);
	const u = Math.max(W, H) / 1920;
	const out: Sign[] = [];
	const kinds: Sign['kind'][] = ['word', 'eq', 'arrow', 'word', 'crescent', 'word', 'frame', 'eq', 'word'];
	const colors = [C.magenta, C.lime, C.sodium, C.magenta, C.lime];
	let wi = 0;
	geo.roofs.forEach((r, i) => {
		if (i % 3 !== 1 || r.w < 70 * u) return;
		const kind = kinds[out.length % kinds.length];
		out.push({kind, text: kind === 'word' ? WORDS[wi++ % WORDS.length] : undefined, color: colors[out.length % colors.length],
			x: r.x, y: r.y - 30 * u, s: u * (0.9 + hash(i) * 0.5), bin: (out.length * 5) % 24});
	});
	cache.set(key, out);
	return out;
}

/** Neon shop signs on the mid layer roofs. Glow follows the live spectrum (visualizeAudio);
 * signs flicker on OFF-beat percussion hits (16ths not on a beat). */
export const NeonSigns: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H, fps} = useVideoConfig();
	const audio = useAudioData(AUDIO_SRC);
	const signs = signsFor(W, H);
	const spectrum = audio ? visualizeAudio({fps, frame, audioData: audio, numberOfSamples: 32, smoothing: true}) : new Array(32).fill(0.2);
	const t = tOf(frame);
	const pre = sectionByName('prebuild');
	const perc = lastPerc(frame);
	const offBeatHit = perc && frame - perc.frame < 3 && perc.sixteenth % 4 !== 0;
	const sec = section(frame).name;
	const lime = t >= DROP2 && sec !== 'outro';
	const ox = layerOffset(1, frame, W, H);
	const gy = groundY(1, W, H);
	const u = Math.max(W, H) / 1920;
	const k = isDrop(frame) ? kickEnvelope(frame) : 0;

	return (
		<svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
			<defs>
				<filter id="neon" x="-50%" y="-50%" width="200%" height="200%">
					<feGaussianBlur stdDeviation={7 * u} result="b" />
					<feMerge>
						<feMergeNode in="b" />
						<feMergeNode in="b" />
						<feMergeNode in="SourceGraphic" />
					</feMerge>
				</filter>
			</defs>
			<g transform={`translate(${ox.toFixed(2)} ${gy.toFixed(2)})`} filter="url(#neon)">
				{signs.map((s, i) => {
					const sx = s.x + ox;
					if (sx < -300 * u || sx > W + 300 * u) return null;
					// Power-on: signs switch on one by one through the pre-build (each on a percussion hit).
					const onAt = pre.start + (i % 6) * 0.45;
					if (t < onAt) return null;
					let a = 0.55 + 0.9 * (spectrum[s.bin] ?? 0) * 6;
					a = Math.min(1, a) * (sec === 'intro' ? 0.4 : sec === 'outro' ? 0.5 : 1);
					if (offBeatHit && perc && hash(perc.sixteenth * 13 + i) > 0.55) a *= 0.18;
					if (t - onAt < 0.25) a *= hash(frame + i) > 0.5 ? 1 : 0.1; // ignition flicker
					// Drop 2 is lime-led: magenta signs shift to lime.
					const col = lime && s.color === C.magenta ? C.lime : s.color;
					const sw = 3.2 * s.s;
					const common = {stroke: col, strokeWidth: sw, fill: 'none', opacity: a, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
					const g = (children: React.ReactNode) => <g key={i} transform={`translate(${s.x} ${s.y})`}>{children}</g>;
					switch (s.kind) {
						case 'word':
							return g(<>
								<rect x={-70 * s.s} y={-58 * s.s} width={140 * s.s} height={62 * s.s} rx={10 * s.s} {...common} />
								{[-42, -14, 14, 42].map((dx, j) => (
									<path key={j} d={`M${dx * s.s} ${-48 * s.s}l${12 * s.s} ${21 * s.s}l${-12 * s.s} ${21 * s.s}l${-12 * s.s} ${-21 * s.s}z`} {...common} strokeWidth={sw * 0.7}
										stroke={j % 2 ? C.sodium : col} opacity={a * (0.6 + 0.4 * Math.min(1, (spectrum[s.bin + j] ?? 0) * 8))} />
								))}
							</>);
						case 'arrow':
							return g(<path d={`M${-60 * s.s} ${-30 * s.s}h${90 * s.s}l${-20 * s.s} ${-18 * s.s}M${30 * s.s} ${-30 * s.s}l${-20 * s.s} ${18 * s.s}`} {...common} />);
						case 'crescent':
							return g(<path d={`M${12 * s.s} ${-80 * s.s}a${34 * s.s} ${34 * s.s} 0 1 0 0 ${64 * s.s}a${26 * s.s} ${26 * s.s} 0 1 1 0 ${-64 * s.s}z`} {...common} />);
						case 'frame':
							return g(<>
								<circle cx={0} cy={-46 * s.s} r={(34 + 10 * k) * s.s} {...common} />
								<circle cx={0} cy={-46 * s.s} r={(18 + 6 * k) * s.s} {...common} stroke={C.sodium} />
							</>);
						case 'eq': {
							// Live spectrum bars from visualizeAudio
							const n = 10;
							return g(<>
								<rect x={-78 * s.s} y={-96 * s.s} width={156 * s.s} height={100 * s.s} rx={6 * s.s} {...common} strokeWidth={sw * 0.7} />
								{Array.from({length: n}).map((_, j) => {
									const v = Math.min(1, (spectrum[2 + j * 2] ?? 0) * 7);
									const bh = (8 + 78 * v) * s.s;
									return <rect key={j} x={(-68 + j * 14.2) * s.s} y={-6 * s.s - bh} width={9 * s.s} height={bh} fill={j % 3 === 0 ? C.sodium : col} opacity={a} />;
								})}
							</>);
						}
					}
					return null;
				})}
			</g>
		</svg>
	);
};
