import React, {useEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {section, sectionProgress, high} from '../lib/audio';

/** Animated film grain (per-frame seeded noise on a half-res canvas), ~7 % opacity. */
export const Grain: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const ref = useRef<HTMLCanvasElement>(null);
	const cw = Math.ceil(W / 2), ch = Math.ceil(H / 2);
	useEffect(() => {
		const ctx = ref.current?.getContext('2d');
		if (!ctx) return;
		const img = ctx.createImageData(cw, ch);
		const d = img.data;
		let s = (frame * 2654435761) >>> 0 || 1;
		for (let i = 0; i < d.length; i += 4) {
			s ^= s << 13; s ^= s >>> 17; s ^= s << 5; // xorshift: deterministic per frame
			const v = (s >>> 24) & 255;
			d[i] = d[i + 1] = d[i + 2] = v;
			d[i + 3] = 255;
		}
		ctx.putImageData(img, 0, 0);
	}, [frame, cw, ch]);
	// grain is not linear-motion-free by design (allowed); subtly denser on hats
	const op = 0.06 + 0.02 * high(frame);
	return (
		<AbsoluteFill style={{pointerEvents: 'none', mixBlendMode: 'overlay', opacity: op}}>
			<canvas ref={ref} width={cw} height={ch} style={{width: W, height: H}} />
		</AbsoluteFill>
	);
};

/** VHS scanlines — INTRO and BREAK only. Roll speed follows the frame (linear allowed for texture). */
export const Scanlines: React.FC = () => {
	const frame = useCurrentFrame();
	const sec = section(frame).name;
	if (sec !== 'intro' && sec !== 'break') return null;
	const p = sectionProgress(frame);
	const fade = Math.min(1, p * 8, (1 - p) * 8);
	return (
		<AbsoluteFill style={{pointerEvents: 'none', opacity: 0.16 * fade, mixBlendMode: 'multiply',
			backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.9) 0px, rgba(0,0,0,0.9) 2px, transparent 2px, transparent 5px)',
			backgroundPosition: `0 ${(frame * 0.7) % 5}px`}}>
			<AbsoluteFill style={{background: `linear-gradient(180deg, transparent ${(frame * 1.3) % 120 - 20}%, rgba(255,255,255,0.25) ${(frame * 1.3) % 120 - 15}%, transparent ${(frame * 1.3) % 120 - 10}%)`, mixBlendMode: 'screen'}} />
		</AbsoluteFill>
	);
};

export const Vignette: React.FC = () => (
	<AbsoluteFill style={{pointerEvents: 'none', background: 'radial-gradient(ellipse 85% 75% at 50% 50%, transparent 55%, rgba(3,4,12,0.55) 85%, rgba(3,4,12,0.85) 100%)'}} />
);
