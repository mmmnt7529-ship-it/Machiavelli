import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing} from 'remotion';
import {C, rgba} from '../lib/palette';
import {section, snareEnvelope, kickEnvelope, smoothed, isDrop, barPhase, barIndex, tOf, DROP2, musicClock} from '../lib/audio';

/** Sky: night gradient, sodium haze over the city, neon flash on snares (beats 2 & 4) in drops. */
export const Background: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const sec = section(frame).name;
	const drop = isDrop(frame);
	const accent = tOf(frame) >= DROP2 && sec !== 'outro' ? C.lime : C.magenta;
	const sn = drop ? snareEnvelope(frame) : 0;
	const k = drop ? kickEnvelope(frame) : 0;
	const lowS = smoothed('low', frame, 0.3, 0.04);
	const hazeStrength = sec === 'intro' ? 0.18 : sec === 'break' ? 0.22 : sec === 'outro' ? 0.12 : 0.28 + 0.15 * lowS;
	// slowly wandering glow center (drifts with the music clock)
	const cx = 50 + 18 * Math.sin(musicClock(frame) * 0.07);
	return (
		<AbsoluteFill>
			<AbsoluteFill style={{background: `linear-gradient(180deg, ${C.night0} 0%, ${C.night1} 72%, ${C.night1} 100%)`}} />
			{/* sodium-lit haze on the horizon */}
			<AbsoluteFill
				style={{
					background: `radial-gradient(ellipse 90% 35% at ${cx}% 82%, ${rgba(C.sodium, hazeStrength)} 0%, ${rgba(C.sodium, hazeStrength * 0.3)} 40%, transparent 75%)`,
				}}
			/>
			{/* neon magenta/lime upper glow — breathes with the kick */}
			<AbsoluteFill
				style={{
					background: `radial-gradient(ellipse 70% 45% at ${100 - cx}% 18%, ${rgba(accent, 0.1 + 0.12 * k)} 0%, transparent 70%)`,
				}}
			/>
			{/* snare flash */}
			{sn > 0.01 ? (
				<AbsoluteFill
					style={{
						background: `radial-gradient(ellipse 120% 80% at 50% 40%, ${rgba(accent, 0.42 * sn)} 0%, ${rgba(accent, 0.12 * sn)} 55%, transparent 100%)`,
						mixBlendMode: 'screen',
					}}
				/>
			) : null}
		</AbsoluteFill>
	);
};

/** Headlight streaks sweeping across street level on every bar start during drops. */
export const LightStreaks: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	if (!isDrop(frame)) return null;
	const bar = barIndex(frame);
	const p = barPhase(frame);
	const dir = bar % 2 === 0 ? 1 : -1;
	const e = Easing.inOut(Easing.cubic)(Math.min(1, p / 0.85));
	const len = W * 0.9;
	const x = interpolate(e, [0, 1], dir > 0 ? [-len, W + len * 0.2] : [W + len * 0.2, -len]);
	const y = H * (H > W ? 0.915 : 0.93);
	const fade = interpolate(p, [0, 0.08, 0.8, 1], [0, 1, 1, 0]);
	const second = (bar * 7) % 3 === 0; // some bars send two cars
	const mk = (yy: number, scale: number, delay: number, key: string) => {
		const ee = Easing.inOut(Easing.cubic)(Math.max(0, Math.min(1, (p - delay) / 0.85)));
		const xx = interpolate(ee, [0, 1], dir > 0 ? [-len, W + len * 0.2] : [W + len * 0.2, -len]);
		const head = dir > 0 ? 'to right' : 'to left';
		return (
			<div key={key} style={{position: 'absolute', left: xx, top: yy, width: len * scale, height: 10 * scale, opacity: fade,
				background: `linear-gradient(${head}, transparent 0%, ${rgba(C.magenta, 0.25)} 40%, ${rgba(C.sodium, 0.7)} 80%, ${rgba(C.text, 1)} 100%)`,
				filter: `blur(${3 * scale}px)`, borderRadius: 10, mixBlendMode: 'screen'}} />
		);
	};
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			{mk(y, 1, 0, 'a')}
			{second ? mk(y + 26, 0.7, 0.12, 'b') : null}
			{/* road glow under the car */}
			<div style={{position: 'absolute', left: x + (dir > 0 ? len * 0.6 : 0), top: y - 30, width: len * 0.4, height: 80,
				background: `radial-gradient(ellipse at center, ${rgba(C.sodium, 0.25 * fade)} 0%, transparent 70%)`, mixBlendMode: 'screen'}} />
		</AbsoluteFill>
	);
};
