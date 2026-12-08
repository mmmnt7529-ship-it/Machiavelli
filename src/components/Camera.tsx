import React from 'react';
import {AbsoluteFill, useCurrentFrame, interpolate, Easing} from 'remotion';
import {
	isDrop, framesSinceDownbeat, barIndex, hash, sectionByName, tOf, kickEnvelope, frameOf, DROP1, isKickFrame,
} from '../lib/audio';

/** BUILD zoom 1.0 → 1.35 (eased in) across the build. */
export const buildZoom = (frame: number) => {
	const build = sectionByName('build');
	const t = tOf(frame);
	if (t < build.start || t >= build.end) return 1;
	return interpolate(t, [build.start, build.end - 0.1], [1, 1.35], {extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic)});
};

/** Camera: shake 6–10 px on DOWNBEATS ONLY in drops; build zoom 1.0 → 1.35; kick bump. */
export const Camera: React.FC<{children: React.ReactNode}> = ({children}) => {
	const frame = useCurrentFrame();
	const build = sectionByName('build');
	const t = tOf(frame);
	let zoom = buildZoom(frame);
	let sx = 0, sy = 0, rot = 0;
	if (isDrop(frame)) {
		const fsd = framesSinceDownbeat(frame);
		if (fsd >= 0 && fsd < 9) {
			const bar = barIndex(frame);
			const amp = (6 + 4 * hash(bar * 1.7)) * Math.exp(-fsd / 2.6);
			const ang = hash(bar * 3.1) * Math.PI * 2;
			const osc = Math.cos(fsd * 2.4); // shake may be non-eased by design
			sx = amp * Math.cos(ang) * osc;
			sy = amp * Math.sin(ang) * osc;
			rot = (hash(bar * 5.3) - 0.5) * 0.6 * Math.exp(-fsd / 2.6) * osc;
		}
		zoom *= 1 + 0.018 * kickEnvelope(frame);
	}
	return (
		<AbsoluteFill style={{transform: `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${zoom.toFixed(4)})`, transformOrigin: '50% 45%'}}>
			{children}
		</AbsoluteFill>
	);
};

/** 0.1 s of full black on the pre-drop silence (the 3 frames before the drop kick). */
export const PreDropBlack: React.FC = () => {
	const frame = useCurrentFrame();
	const f0 = frameOf(DROP1);
	if (frame >= f0 - 3 && frame < f0) return <AbsoluteFill style={{background: '#000'}} />;
	return null;
};
