import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate} from 'remotion';
import {C, rgba} from '../lib/palette';
import {rng} from '../lib/layout';
import {musicClock, smoothed, section, sectionByName, tOf, kickEnvelope, isDrop} from '../lib/audio';

type P = {x: number; speed: number; size: number; phase: number; sway: number; kind: 'smoke' | 'dust'; seed: number};
const N_SMOKE = 26, N_DUST = 90;
const pool = (() => {
	const r = rng(99);
	const ps: P[] = [];
	for (let i = 0; i < N_SMOKE; i++) ps.push({x: r(), speed: 0.03 + r() * 0.04, size: 0.25 + r() * 0.35, phase: r() * 6.28, sway: 0.02 + r() * 0.04, kind: 'smoke', seed: r()});
	for (let i = 0; i < N_DUST; i++) ps.push({x: r(), speed: 0.05 + r() * 0.12, size: 1 + r() * 3, phase: r() * 6.28, sway: 0.005 + r() * 0.02, kind: 'dust', seed: r()});
	return ps;
})();

/**
 * Smoke + dust drifting upward. Position integrates the music clock (slows in the break),
 * visible density follows the `mid` band; dust sparkles on kicks.
 * In the outro the smoke thickens (everything "dissolves into smoke").
 */
export const Particles: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const clk = musicClock(frame);
	const m = smoothed('mid', frame, 0.15, 0.03);
	const sec = section(frame).name;
	const outro = sectionByName('outro');
	const outroP = Math.max(0, Math.min(1, (tOf(frame) - outro.start) / (outro.end - outro.start)));
	const density = Math.min(1, 0.2 + 0.85 * m + (sec === 'outro' ? 0.6 * outroP : 0));
	const k = isDrop(frame) ? kickEnvelope(frame) : 0;
	const S = Math.max(W, H);
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<svg width={W} height={H}>
				<defs>
					<radialGradient id="smoke">
						<stop offset="0%" stopColor={C.text} stopOpacity={0.5} />
						<stop offset="45%" stopColor={C.text} stopOpacity={0.18} />
						<stop offset="100%" stopColor={C.text} stopOpacity={0} />
					</radialGradient>
				</defs>
				{pool.map((p, i) => {
					const idx = p.kind === 'smoke' ? i / N_SMOKE : (i - N_SMOKE) / N_DUST;
					if (idx > density) return null;
					const travel = H + (p.kind === 'smoke' ? S * 0.6 : 40);
					const y = H + (p.kind === 'smoke' ? S * 0.3 : 20) - ((clk * p.speed * H + p.seed * travel) % travel);
					const x = p.x * W + Math.sin(clk * 0.6 + p.phase) * p.sway * W;
					if (p.kind === 'smoke') {
						const r = p.size * S * (0.6 + (sec === 'outro' ? outroP * 0.6 : 0));
						const op = interpolate(y, [-r, H * 0.3, H], [0, 1, 0.6], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * (0.05 + 0.04 * m + (sec === 'outro' ? 0.12 * outroP : 0));
						return <circle key={i} cx={x} cy={y} r={r} fill="url(#smoke)" opacity={op} />;
					}
					const tw = 0.35 + 0.65 * Math.abs(Math.sin(clk * 2 + p.phase));
					return <circle key={i} cx={x} cy={y} r={p.size * (1 + 0.8 * k)} fill={i % 4 === 0 ? C.sodium : C.text} opacity={(0.25 + 0.5 * k) * tw} />;
				})}
			</svg>
		</AbsoluteFill>
	);
};
