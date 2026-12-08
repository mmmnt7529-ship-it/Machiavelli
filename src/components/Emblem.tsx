import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing, spring} from 'remotion';
import {useAudioData, visualizeAudio} from '@remotion/media-utils';
import {C, rgba} from '../lib/palette';
import {textSafeArea, isVertical, rng} from '../lib/layout';
import {AUDIO_SRC} from './NeonSigns';
import {
	FPS, BEAT, KICKS, section, sectionByName, tOf, smoothed, kickEnvelope, framesSinceKick, lastKick, isDrop, isDownbeat,
	barIndex, framesSinceDownbeat, musicClock, mid, frameOf, DROP2,
} from '../lib/audio';

/*
 * No words: the visual "voice" is a neon Cairo emblem — an 8-point khatam star (mashrabiya / mosque
 * geometry) inside a rosette, ringed by a live radial spectrum. It takes over every kinetic rule
 * of the brief: blur-focus intro, kick slams + chromatic split, ping-pong ghosts, stacked slides, smoke.
 */

/** 8-point star (two overlapping squares) as a 16-vertex polygon. */
export const starPath = (R: number, inner = 0.765, rot = 0) => {
	let d = '';
	for (let i = 0; i < 16; i++) {
		const a = rot + (i * Math.PI) / 8 - Math.PI / 2;
		const r = i % 2 === 0 ? R : R * inner;
		d += `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
	}
	return d + 'Z';
};

type StarProps = {R: number; color: string; accent: string; sw: number; draw?: number; fill?: number; spectrum?: number[]; spin?: number; tint?: string};

/** The emblem itself (centred on 0,0). `draw` 0..1 strokes it on; `fill` 0..1 fills the star. */
export const Star: React.FC<StarProps> = ({R, color, accent, sw, draw = 1, fill = 0, spectrum, spin = 0, tint}) => {
	const c = tint ?? color, a = tint ?? accent;
	const dash = (len: number) => ({strokeDasharray: len, strokeDashoffset: len * (1 - draw)});
	const per = R * 2 * Math.PI;
	return (
		<g transform={`rotate(${spin})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
			{fill > 0 ? <path d={starPath(R)} fill={c} opacity={fill * 0.85} stroke="none" /> : null}
			<path d={starPath(R)} stroke={c} strokeWidth={sw} {...dash(R * 13)} />
			<path d={starPath(R * 0.62, 0.765, Math.PI / 8)} stroke={a} strokeWidth={sw * 0.7} {...dash(R * 8)} />
			<circle r={R * 0.34} stroke={c} strokeWidth={sw * 0.6} {...dash(per * 0.34)} />
			<path d={starPath(R * 0.22)} fill={fill > 0 ? C.night0 : 'none'} stroke={a} strokeWidth={sw * 0.5} {...dash(R * 3)} />
			<circle r={R * 1.04} stroke={c} strokeWidth={sw * 0.35} opacity={0.6} {...dash(per * 1.04)} />
			{spectrum
				? spectrum.map((v, i) => {
					const ang = (i / spectrum.length) * 360;
					const len = R * (0.04 + 0.42 * Math.min(1, v * 7));
					return <rect key={i} x={-sw * 0.45} y={-(R * 1.12 + len)} width={sw * 0.9} height={len} rx={sw * 0.45} fill={i % 4 === 0 ? a : c}
						transform={`rotate(${ang})`} opacity={draw} />;
				})
				: null}
		</g>
	);
};

const clampX = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Kick slam: 1.6 → 1.0 in ~4 frames with overshoot, starting on the kick frame. */
const slam = (local: number, from = 1.6) => {
	if (local < 0 || !isFinite(local)) return 1;
	const sp = spring({frame: local, fps: FPS, config: {mass: 0.45, stiffness: 152, damping: 8.3}});
	return interpolate(sp, [0, 1], [from, 1]);
};

/** Rotation that STEPS 22.5° on every downbeat (spring-eased), so the star turns with the bars. */
const barSpin = (frame: number) => {
	const b = barIndex(frame);
	const local = framesSinceDownbeat(frame);
	const sp = spring({frame: Math.max(0, local), fps: FPS, config: {damping: 14, stiffness: 120}});
	return (b - 1 + sp) * 22.5;
};

export const Emblem: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H, fps} = useVideoConfig();
	const audio = useAudioData(AUDIO_SRC);
	const box = textSafeArea(W, H);
	const u = Math.max(W, H) / 1920;
	const vertical = isVertical(W, H);
	const cx = box.x + box.w / 2;
	const cy = box.y + box.h * (vertical ? 0.4 : 0.47);
	const R = Math.min(box.w, box.h) * (vertical ? 0.3 : 0.27);
	const sw = 7 * u;
	const sec = section(frame).name;
	const t = tOf(frame);
	const raw = audio ? visualizeAudio({fps, frame, audioData: audio, numberOfSamples: 64, smoothing: true}) : new Array(64).fill(0.05);
	const spectrum = raw.slice(0, 48);
	const glowId = 'emglow';
	const defs = (
		<defs>
			<filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
				<feGaussianBlur stdDeviation={9 * u} result="b" />
				<feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
			</filter>
		</defs>
	);
	const svg = (children: React.ReactNode, style?: React.CSSProperties) => (
		<AbsoluteFill style={{pointerEvents: 'none', ...style}}>
			<svg width={W} height={H}>{defs}<g filter={`url(#${glowId})`}>{children}</g></svg>
		</AbsoluteFill>
	);

	// ---------------- INTRO / PRE-BUILD: drawn on, out of focus → sharp with the filter opening
	if (sec === 'intro' || sec === 'prebuild') {
		const intro = sectionByName('intro'), pre = sectionByName('prebuild');
		const p = Math.min(1, t / intro.end);
		const open = Math.min(1, Easing.inOut(Easing.quad)(p) * 0.85 + 0.25 * smoothed('high', frame, 0.2, 0.05));
		const draw = interpolate(t, [0.6, pre.end - 0.4], [0, 1], {...clampX, easing: Easing.inOut(Easing.cubic)});
		const blur = sec === 'intro' ? 20 * (1 - open) : 0;
		const breathe = 1 + 0.03 * smoothed('mid', frame, 0.2, 0.05);
		const spin = musicClock(frame) * 4;
		return svg(
			<g transform={`translate(${cx} ${cy}) scale(${breathe})`} opacity={0.35 + 0.65 * open}>
				<Star R={R} color={C.sodium} accent={C.text} sw={sw} draw={draw} spin={spin} spectrum={sec === 'prebuild' ? spectrum : undefined} />
			</g>,
			{filter: `blur(${blur.toFixed(2)}px)`},
		);
	}

	// ---------------- BUILD: the emblem multiplies with the stutter 2 → 4 → 8 → 16
	if (sec === 'build') {
		const build = sectionByName('build');
		const beats = (t - build.start) / BEAT;
		const count = beats < 2 ? 2 : beats < 4 ? 4 : beats < 5 ? 8 : 16;
		const stageStart = count === 2 ? 0 : count === 4 ? 2 : count === 8 ? 4 : 5;
		const stageF = frame - frameOf(build.start + stageStart * BEAT);
		const [cols, rows] = count === 2 ? [1, 2] : count === 4 ? [2, 2] : count === 8 ? [2, 4] : [4, 4];
		const zoom = interpolate(t, [build.start, build.end - 0.1], [1, 1.35], {extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic)});
		const gw = box.w / zoom, gh = (box.h * 0.8) / zoom;
		const cw = gw / cols, ch = gh / rows;
		const r = Math.min(cw, ch) * 0.38;
		const pop = interpolate(stageF, [0, 4], [1.3, 1], {...clampX, easing: Easing.out(Easing.back(2))});
		const k = framesSinceKick(frame);
		return svg(
			<g transform={`translate(${cx - gw / 2} ${cy - gh / 2})`}>
				{Array.from({length: count}).map((_, i) => {
					const col = i % cols, row = Math.floor(i / cols);
					const lit = (stageF + i) % 3 === 0;
					return (
						<g key={i} transform={`translate(${cw * (col + 0.5)} ${ch * (row + 0.5)}) scale(${pop})`}>
							<Star R={r} color={lit ? C.lime : i % 2 ? C.magenta : C.text} accent={C.sodium} sw={Math.max(2, sw * (r / R))}
								spin={(stageF * 9 + i * 22.5) * (i % 2 ? 1 : -1)} />
						</g>
					);
				})}
			</g>,
		);
	}

	// ---------------- OUTRO: dissolves into smoke, the core stays and fades with the reverb
	if (sec === 'outro') {
		const outro = sectionByName('outro');
		const dt = t - outro.start;
		const dissolve = interpolate(dt, [0, 2.2], [0, 1], {...clampX, easing: Easing.inOut(Easing.cubic)});
		const tailEnd = 115.6;
		const core = Math.min(1, smoothed('rms', frame, 0.3, 0.02) / 0.45) * interpolate(t, [tailEnd - 2.2, tailEnd - 0.2], [1, 0], {...clampX, easing: Easing.inOut(Easing.cubic)});
		// after the reverb dies: the emblem re-draws itself quietly as the final card
		const card = interpolate(t, [tailEnd - 0.6, tailEnd + 1.2], [0, 1], {...clampX, easing: Easing.inOut(Easing.cubic)});
		const r = rng(11);
		const puffs = Array.from({length: 16}).map(() => ({a: r() * Math.PI * 2, d: r(), s: r()}));
		return (
			<AbsoluteFill style={{pointerEvents: 'none'}}>
				<svg width={W} height={H}>
					{defs}
					<filter id="emSmoke" x="-50%" y="-50%" width="200%" height="200%">
						<feTurbulence type="fractalNoise" baseFrequency={0.01 + 0.02 * dissolve} numOctaves={2} seed={5} />
						<feDisplacementMap in="SourceGraphic" scale={10 + 200 * dissolve} xChannelSelector="R" yChannelSelector="G" />
						<feGaussianBlur stdDeviation={18 * dissolve} />
					</filter>
					<radialGradient id="empuff"><stop offset="0%" stopColor={C.text} stopOpacity={0.35} /><stop offset="100%" stopColor={C.text} stopOpacity={0} /></radialGradient>
					{dissolve < 1 ? (
						<g transform={`translate(${cx} ${cy - 50 * u * dissolve})`} filter="url(#emSmoke)" opacity={1 - dissolve}>
							<Star R={R} color={C.lime} accent={C.sodium} sw={sw} spin={barSpin(frame)} />
						</g>
					) : null}
					{puffs.map((p, i) => {
						const life = (dt - p.d * 1.4) / 2.6;
						if (life <= 0 || life >= 1) return null;
						const x = cx + Math.cos(p.a) * R * (0.4 + life * 0.8);
						const y = cy + Math.sin(p.a) * R * 0.6 - life * H * 0.22;
						return <circle key={i} cx={x} cy={y} r={(50 + 150 * life) * u * (0.6 + p.s)} fill="url(#empuff)" opacity={Math.sin(Math.PI * life)} />;
					})}
					<g filter={`url(#${glowId})`}>
						<g transform={`translate(${cx} ${cy})`} opacity={core}>
							<path d={starPath(R * 0.22)} fill="none" stroke={C.lime} strokeWidth={sw * 0.9} />
						</g>
						{card > 0 ? (
							<g transform={`translate(${cx} ${cy}) scale(${0.85 + 0.15 * card})`} opacity={card * 0.9}>
								<Star R={R * 0.8} color={C.magenta} accent={C.sodium} sw={sw * 0.8} draw={card} spin={22.5 * card} />
							</g>
						) : null}
					</g>
				</svg>
			</AbsoluteFill>
		);
	}

	// ---------------- BREAK: slow motion + 3 ping-pong ghosts (0.4 / 0.2 / 0.1)
	if (sec === 'break') {
		const D = Math.round((BEAT / 2) * FPS);
		const spread = (40 + 60 * mid(frame)) * u;
		const body = (f: number, tint?: string) => (
			<Star R={R} color={C.magenta} accent={C.sodium} sw={sw} spin={musicClock(f) * 6} tint={tint}
				spectrum={tint ? undefined : spectrum} />
		);
		const float = Math.sin(musicClock(frame) * 0.8) * 10 * u;
		return svg(
			<>
				{[0.4, 0.2, 0.1].map((op, gi) => {
					const i = gi + 1, side = i % 2 ? 1 : -1;
					return <g key={gi} transform={`translate(${cx + side * spread * i} ${cy + float})`} opacity={op}>{body(frame - i * D, i % 2 ? C.magenta : C.sodium)}</g>;
				})}
				<g transform={`translate(${cx} ${cy + float})`}>{body(frame)}</g>
			</>,
		);
	}

	// ---------------- DROPS
	const drop2 = t >= DROP2;
	const k = lastKick(frame);
	const fsk = framesSinceKick(frame);
	const down = k ? isDownbeat(k.frame) : false;
	const chroma = fsk < 3 ? (12 - fsk * 4) * u : 0;

	if (!drop2) {
		// DROP 1 — magenta-led; slam on every kick, bigger on the downbeat kick; outlined first half, filled second half
		const d1 = sectionByName('drop1');
		const filled = t > (d1.start + d1.end) / 2 ? 0.25 + 0.35 * kickEnvelope(frame) : 0;
		const s = slam(fsk, down ? 1.6 : 1.3);
		const spin = barSpin(frame);
		const render = (tint?: string) => (
			<g transform={`translate(${cx} ${cy}) scale(${s.toFixed(4)})`}>
				<Star R={R} color={C.magenta} accent={C.lime} sw={sw} spin={spin} fill={tint ? 0 : filled} spectrum={tint ? undefined : spectrum} tint={tint} />
			</g>
		);
		return svg(
			<>
				{chroma > 0 ? <g transform={`translate(${-chroma} 0)`} opacity={0.85} style={{mixBlendMode: 'screen'}}>{render(C.magenta)}</g> : null}
				{chroma > 0 ? <g transform={`translate(${chroma} 0)`} opacity={0.85} style={{mixBlendMode: 'screen'}}>{render(C.lime)}</g> : null}
				{render()}
			</>,
		);
	}

	// DROP 2 — lime-led; three emblems stacked vertically, each kick slides the next one in from alternating sides
	const d2Kicks = KICKS.filter((kk) => kk.time >= DROP2);
	const idx = k ? d2Kicks.indexOf(k) : -1;
	const slots = 3;
	const rr = Math.min(R * 0.62, (box.h * 0.8) / slots / 2.5);
	const gap = rr * 2.5;
	const items = Array.from({length: slots}).map((_, slot) => {
		// most recent kick that targeted this slot
		let last = -1;
		for (let j = idx; j >= 0 && j > idx - slots * 2; j--) if (j % slots === slot) { last = j; break; }
		return last;
	});
	return svg(
		<>
			{items.map((kickIdx, slot) => {
				const yy = cy + (slot - 1) * gap;
				const kk = kickIdx >= 0 ? d2Kicks[kickIdx] : null;
				const local = kk ? frame - kk.frame : 999;
				const side = kickIdx % 2 === 0 ? 1 : -1;
				const sp = kk ? spring({frame: local, fps: FPS, config: {mass: 0.55, stiffness: 220, damping: 12}}) : 1;
				const x = cx + side * (1 - sp) * W * 0.7;
				const isActive = kickIdx === idx;
				const s = isActive ? slam(local, 1.4) : 1;
				return (
					<g key={slot} transform={`translate(${x} ${yy}) scale(${s})`} opacity={kickIdx < 0 ? 0.25 : isActive ? 1 : 0.5}>
						<Star R={rr} color={isActive ? C.lime : C.text} accent={C.sodium} sw={sw * 0.8} spin={barSpin(frame) * (slot % 2 ? -1 : 1)}
							fill={isActive ? 0.2 + 0.4 * kickEnvelope(frame) : 0} spectrum={slot === 1 ? spectrum.slice(0, 32) : undefined} />
					</g>
				);
			})}
			{chroma > 0 ? (
				<g style={{mixBlendMode: 'screen'}} opacity={0.7}>
					<g transform={`translate(${cx - chroma} ${cy})`}><Star R={rr} color={C.magenta} accent={C.magenta} sw={sw * 0.6} tint={C.magenta} spin={barSpin(frame) * -1} /></g>
					<g transform={`translate(${cx + chroma} ${cy})`}><Star R={rr} color={C.lime} accent={C.lime} sw={sw * 0.6} tint={C.lime} spin={barSpin(frame) * -1} /></g>
				</g>
			) : null}
		</>,
	);
};
