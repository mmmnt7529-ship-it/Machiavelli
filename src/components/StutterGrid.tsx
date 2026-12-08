import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing} from 'remotion';
import {C, rgba} from '../lib/palette';
import {FONT} from '../lib/fonts';
import {textSafeArea} from '../lib/layout';
import {LINES} from '../lib/lyrics';
import {sectionByName, tOf, BEAT, lastPerc, percEnvelope, frameOf, FPS} from '../lib/audio';
import {fitSize} from './Lyrics';
import {buildZoom} from './Camera';

/**
 * BUILD: the stuttered word repeats in a grid that multiplies with the stutter
 * (2 → 4 → 8 → 16 copies, accelerating like the snare roll), shrinking as it multiplies.
 * Every copy flashes on each percussion hit of the roll. (Zoom 1.0→1.35 + 0.1 s black live in <Camera>.)
 */
export const StutterGrid: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const build = sectionByName('build');
	const t = tOf(frame);
	if (t < build.start || t >= build.end) return null;
	const word = LINES.find((l) => l.section === 'build')?.stutter ?? LINES.find((l) => l.section === 'build')?.text ?? 'الدنيا';
	const beats = (t - build.start) / BEAT; // 0..6
	// Doubling accelerates: 2 copies for 2 beats, 4 for 2, 8 for 1, 16 for the last beat.
	const count = beats < 2 ? 2 : beats < 4 ? 4 : beats < 5 ? 8 : 16;
	const stageStart = count === 2 ? 0 : count === 4 ? 2 : count === 8 ? 4 : 5;
	const stageF = frame - frameOf(build.start + stageStart * BEAT);
	const [cols, rows] = count === 2 ? [1, 2] : count === 4 ? [2, 2] : count === 8 ? [2, 4] : [4, 4];
	const box = textSafeArea(W, H);
	const u = Math.max(W, H) / 1920;
	const cellW = box.w / cols, cellH = (box.h * 0.8) / rows;
	const size = Math.min(fitSize(word, FONT.hook, cellW * 0.84, 400 * u, 20 * u), cellH * 0.8);
	const pe = percEnvelope(frame, 70);
	const perc = lastPerc(frame);
	const hitIdx = perc ? perc.sixteenth : 0;
	// stage entrance: each doubling pops in from scale 1.3 (eased, not linear)
	const pop = interpolate(stageF, [0, 4], [1.3, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(2))});
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<div dir="rtl" lang="ar" style={{position: 'absolute', left: box.x, top: box.y + box.h * 0.1, width: box.w, height: box.h * 0.8,
				display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, transform: `scale(${pop / buildZoom(frame)})`}}>
				{Array.from({length: count}).map((_, i) => {
					// the copy that "speaks" on this hit is lit lime, others pulse magenta/off-white
					const lit = (hitIdx + i) % Math.max(2, count / 2) === 0;
					const shift = ((i % 2 === 0 ? 1 : -1) * pe * 14 * u);
					return (
						<div key={i} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', fontFamily: FONT.hook, fontSize: size,
							color: lit ? C.lime : i % 3 === 0 ? C.magenta : C.text, opacity: 0.55 + 0.45 * (lit ? 1 : pe),
							transform: `translateX(${shift}px) scale(${1 + 0.08 * pe * (lit ? 1 : 0.4)})`,
							textShadow: `0 0 ${20 * u}px ${rgba(lit ? C.lime : C.magenta, 0.6)}`}}>
							{word}
						</div>
					);
				})}
			</div>
		</AbsoluteFill>
	);
};
