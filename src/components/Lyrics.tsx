import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate, Easing} from 'remotion';
import {measureText} from '@remotion/layout-utils';
import {C, rgba} from '../lib/palette';
import {FONT} from '../lib/fonts';
import {textSafeArea, isVertical, Box} from '../lib/layout';
import {Line, visibleLines, currentWordIndex, Word} from '../lib/lyrics';
import {
	FPS, BEAT, framesSinceKick, kickEnvelope, isDrop, section, sectionByName, smoothed, tOf, musicClock, beatPhase, mid,
} from '../lib/audio';

/*
 * Arabic rules: every word is ONE text node (never split into letters) so the browser shapes
 * ligatures; lines are dir="rtl" lang="ar". Animation happens on whole words or via masks.
 */

const widthCache = new Map<string, number>();
/** Width of text at font-size 100 (fonts are guaranteed loaded by <FontGate>). */
export const w100 = (text: string, fontFamily: string, fontWeight = '400') => {
	const key = `${fontFamily}|${fontWeight}|${text}`;
	let v = widthCache.get(key);
	if (v === undefined) {
		v = measureText({text, fontFamily, fontSize: 100, fontWeight, validateFontIsLoaded: true}).width;
		widthCache.set(key, v);
	}
	return v;
};
export const fitSize = (text: string, family: string, maxW: number, maxSize: number, minSize: number, weight = '400') =>
	Math.max(minSize, Math.min(maxSize, (maxW / Math.max(1, w100(text, family, weight))) * 100));

type Mode = {frame: number; line: Line; box: Box; u: number; tint?: string; isPrev?: boolean; W: number; H: number};

const wordColor = (i: number, cur: number, accent: string) => (i === cur ? C.lime : C.text);
const pastOpacity = (i: number, cur: number) => (i < cur ? 0.5 : 1);

/** Line enter/exit envelope (whole line). */
const lineFade = (frame: number, line: Line, tail = 10) =>
	interpolate(frame, [line.endF, line.endF + tail], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad)});

// ------------------------------------------------------------------ INTRO / PRE-BUILD verses
const introOpen = (frame: number) => {
	// The filter opening: progress through the intro, nudged by the high band as it opens up.
	const intro = sectionByName('intro');
	const p = Math.min(1, tOf(frame) / intro.end);
	return Math.min(1, Easing.inOut(Easing.quad)(p) * 0.85 + 0.25 * smoothed('high', frame, 0.2, 0.05));
};

const Verse: React.FC<Mode> = ({frame, line, box, u, tint, isPrev}) => {
	const family = FONT.verse;
	const size = fitSize(line.text, family, box.w * 0.94, 112 * u, 50 * u, '700');
	const cur = currentWordIndex(line, frame);
	const open = line.section === 'intro' ? introOpen(frame) : 1;
	const residual = 7 * (1 - open);
	return (
		<div dir="rtl" lang="ar" style={{display: 'flex', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.28}px`,
			fontFamily: family, fontWeight: 700, fontSize: size, lineHeight: 1.35, opacity: lineFade(frame, line)}}>
			{line.words.map((w, i) => {
				const local = frame - w.hitF;
				const pe = interpolate(local, [-3, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
				const blur = 20 * (1 - pe) + residual;
				return (
					<span key={i} style={{display: 'inline-block', color: tint ?? (isPrev ? C.text : wordColor(i, cur, C.sodium)),
						opacity: pe * (isPrev ? 1 : pastOpacity(i, cur)), filter: `blur(${blur.toFixed(2)}px)`,
						transform: `translateY(${((1 - pe) * 24 * u).toFixed(2)}px)`,
						textShadow: tint ? 'none' : `0 0 ${18 * u}px ${rgba(C.sodium, 0.45)}`}}>
						{w.text}
					</span>
				);
			})}
		</div>
	);
};

// ------------------------------------------------------------------ DROP 1 punch words
/** Scale 1.6 → 1.0 in ~4 frames with overshoot, starting exactly on the kick frame. */
export const slam = (local: number) => {
	if (local < 0) return {s: 1.6, o: 0};
	const sp = spring({frame: local, fps: FPS, config: {mass: 0.45, stiffness: 152, damping: 8.3}});
	return {s: interpolate(sp, [0, 1], [1.6, 1.0]), o: Math.min(1, local + 0.35)};
};

const Punch: React.FC<Mode> = ({frame, line, box, u, tint, isPrev}) => {
	const family = FONT.punch;
	const size = fitSize(line.text, family, box.w * 0.92, 175 * u, 70 * u);
	const cur = currentWordIndex(line, frame);
	const repunch = 1 + 0.05 * kickEnvelope(frame);
	return (
		<div dir="rtl" lang="ar" style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.22}px`,
			fontFamily: family, fontSize: size, lineHeight: 1.15, opacity: lineFade(frame, line, 8), transform: `scale(${isPrev ? 1 : repunch})`}}>
			{line.words.map((w, i) => {
				const {s, o} = slam(frame - w.hitF);
				return (
					<span key={i} style={{display: 'inline-block', transform: `scale(${s.toFixed(4)})`, opacity: o * (isPrev ? 1 : pastOpacity(i, cur)),
						color: tint ?? (isPrev ? C.text : wordColor(i, cur, C.magenta)),
						textShadow: tint ? 'none' : `0 0 ${24 * u}px ${rgba(C.magenta, 0.75)}, 0 ${6 * u}px 0 ${rgba(C.night0, 0.8)}`}}>
						{w.text}
					</span>
				);
			})}
		</div>
	);
};

// ------------------------------------------------------------------ HOOK (giant, outlined → filled, moving gradient mask)
const Hook: React.FC<Mode> = ({frame, line, box, u, tint, isPrev}) => {
	const family = FONT.hook;
	const space = w100(' ', family) * 0.9;
	const widths = line.words.map((w) => w100(w.text, family));
	const total = widths.reduce((a, b) => a + b, 0) + space * (widths.length - 1);
	const size = Math.min(box.w / (total / 100), 330 * u);
	const scale = size / 100;
	const lineW = total * scale;
	const svgH = size * 1.5;
	const cur = currentWordIndex(line, frame);
	const filled = line.hookPass >= 1;
	const drop = line.section === 'drop1' || line.section === 'drop2';
	const lime = line.section === 'drop2';
	const stops = lime ? [C.lime, C.text, C.sodium, C.lime] : line.section === 'intro' || line.section === 'prebuild' ? [C.sodium, C.text, C.magenta, C.sodium] : [C.magenta, C.sodium, C.text, C.magenta];
	// "video-like" moving gradient: slides with the music clock, jolts forward on each beat.
	const shift = (musicClock(frame) * 0.35 + Easing.out(Easing.cubic)(beatPhase(frame)) * 0.12) % 1;
	// RTL manual layout: first word at the right edge.
	let xCursor = (box.w + lineW) / 2;
	const gid = `hookgrad-${line.id}-${isPrev ? 'p' : 'c'}-${tint ? tint.slice(1) : 'n'}`;
	const open = line.section === 'intro' ? introOpen(frame) : 1;
	return (
		<svg width={box.w} height={svgH} style={{overflow: 'visible', opacity: lineFade(frame, line, 8)}}>
			<defs>
				<linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={box.w} y2={svgH * 0.4} spreadMethod="repeat"
					gradientTransform={`translate(${(shift * box.w).toFixed(1)} 0)`}>
					{stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />)}
				</linearGradient>
			</defs>
			{line.words.map((w, i) => {
				const ww = widths[i] * scale;
				const cx = xCursor - ww / 2;
				xCursor -= ww + space * scale;
				const local = frame - w.hitF;
				let s = 1, o = 1, blur = 0;
				if (drop) ({s, o} = slam(local));
				else {
					const pe = interpolate(local, [-3, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
					o = pe; s = 1.12 - 0.12 * pe; blur = 20 * (1 - pe) + 7 * (1 - open);
				}
				const isCur = i === cur && !isPrev;
				const paint = tint ?? (isCur ? C.lime : `url(#${gid})`);
				const cy = svgH * 0.68;
				return (
					<text key={i} x={cx} y={cy} textAnchor="middle" direction="rtl" fontFamily={family} fontSize={size}
						transform={`translate(${cx} ${cy - size * 0.3}) scale(${s.toFixed(4)}) translate(${-cx} ${-(cy - size * 0.3)})`}
						fill={filled || tint ? paint : 'none'} stroke={paint} strokeWidth={filled ? 0 : Math.max(2, size * 0.022)}
						strokeLinejoin="round" opacity={o * pastOpacity(i, isPrev ? 99 : cur)}
						style={{filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined}}>
						{w.text}
					</text>
				);
			})}
		</svg>
	);
};

// ------------------------------------------------------------------ BREAK: Aref Ruqaa + ping-pong ghost trails
const RuqaaBody: React.FC<Mode & {f: number}> = ({f, line, box, u, tint}) => {
	const family = FONT.ruqaa;
	const size = fitSize(line.text, family, box.w * 0.92, 150 * u, 64 * u, '700');
	const cur = currentWordIndex(line, f);
	return (
		<div dir="rtl" lang="ar" style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.25}px`,
			fontFamily: family, fontWeight: 700, fontSize: size, lineHeight: 1.5, opacity: lineFade(f, line, 18)}}>
			{line.words.map((w, i) => {
				// slow motion: long, soft entries
				const pe = interpolate(f - w.hitF, [-6, 26], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.sin)});
				return (
					<span key={i} style={{display: 'inline-block', opacity: pe * pastOpacity(i, cur), color: tint ?? wordColor(i, cur, C.magenta),
						filter: `blur(${(10 * (1 - pe)).toFixed(2)}px)`, transform: `translateY(${((1 - pe) * 30 * u).toFixed(2)}px)`,
						textShadow: tint ? 'none' : `0 0 ${26 * u}px ${rgba(C.magenta, 0.5)}`}}>
						{w.text}
					</span>
				);
			})}
		</div>
	);
};

const Ruqaa: React.FC<Mode> = (p) => {
	const D = Math.round((BEAT / 2) * FPS); // eighth-note ping-pong delay
	const ghosts = [0.4, 0.2, 0.1];
	const spread = (34 + 40 * mid(p.frame)) * p.u;
	const drift = Math.sin(musicClock(p.frame) * 0.8) * 6 * p.u;
	return (
		<div style={{position: 'relative', transform: `translateY(${drift}px)`}}>
			{ghosts.map((op, gi) => {
				const i = gi + 1;
				const side = i % 2 === 1 ? 1 : -1; // L / R / L
				return (
					<div key={gi} style={{position: 'absolute', inset: 0, opacity: op, transform: `translateX(${side * spread * i}px)`, filter: `blur(${1.5 * i}px)`}}>
						<RuqaaBody {...p} f={p.frame - i * D} tint={i % 2 ? C.magenta : C.sodium} />
					</div>
				);
			})}
			<div style={{position: 'relative'}}><RuqaaBody {...p} f={p.frame} /></div>
		</div>
	);
};

// ------------------------------------------------------------------ DROP 2: vertical stack, alternating slides, lime-led
const Stack: React.FC<Mode> = ({frame, line, box, u, tint, W}) => {
	const family = FONT.punch;
	const n = line.words.length;
	const rowH = Math.min(box.h * 0.62 / n, 230 * u);
	const cur = currentWordIndex(line, frame);
	const repunch = 1 + 0.05 * kickEnvelope(frame);
	return (
		<div dir="rtl" lang="ar" style={{display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: family, opacity: lineFade(frame, line, 8), transform: `scale(${repunch})`}}>
			{line.words.map((w, i) => {
				const size = Math.min(fitSize(w.text, family, box.w * 0.9, 240 * u, 60 * u), rowH / 1.02);
				const local = frame - w.hitF;
				const side = i % 2 === 0 ? 1 : -1; // first word from the right (reading side), then alternate
				const sp = local < 0 ? 0 : spring({frame: local, fps: FPS, config: {mass: 0.55, stiffness: 220, damping: 12}});
				const x = side * (1 - sp) * W * 0.75;
				const skew = side * (1 - sp) * -18;
				return (
					<div key={i} style={{fontSize: size, lineHeight: 1.02, height: rowH, display: 'flex', alignItems: 'center',
						transform: `translateX(${x.toFixed(2)}px) skewX(${skew.toFixed(2)}deg)`, opacity: (local < 0 ? 0 : 1) * pastOpacity(i, cur),
						color: tint ?? (i === cur ? C.lime : C.text),
						textShadow: tint ? 'none' : `0 0 ${26 * u}px ${rgba(C.lime, i === cur ? 0.8 : 0.35)}, 0 ${6 * u}px 0 ${rgba(C.night0, 0.8)}`}}>
						{w.text}
					</div>
				);
			})}
		</div>
	);
};

// ------------------------------------------------------------------ layer
const pick = (line: Line): React.FC<Mode> => {
	if (line.hook) return Hook;
	switch (line.section) {
		case 'drop1': return Punch;
		case 'drop2': return Stack;
		case 'break': return Ruqaa;
		default: return Verse;
	}
};

/** Chromatic split (magenta / lime) for 3 frames on every kick in the drops. */
const Chroma: React.FC<{frame: number; u: number; render: (tint?: string) => React.ReactNode}> = ({frame, u, render}) => {
	const fsk = framesSinceKick(frame);
	const on = isDrop(frame) && fsk < 3;
	const d = on ? (12 - fsk * 4) * u : 0;
	return (
		<div style={{position: 'relative'}}>
			{on ? (
				<>
					<div style={{position: 'absolute', inset: 0, transform: `translateX(${-d}px)`, mixBlendMode: 'screen', opacity: 0.9}}>{render(C.magenta)}</div>
					<div style={{position: 'absolute', inset: 0, transform: `translateX(${d}px)`, mixBlendMode: 'screen', opacity: 0.9}}>{render(C.lime)}</div>
				</>
			) : null}
			<div style={{position: 'relative'}}>{render(undefined)}</div>
		</div>
	);
};

export const Lyrics: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const box = textSafeArea(W, H);
	const u = Math.max(W, H) / 1920;
	const sec = section(frame).name;
	if (sec === 'build' || sec === 'outro') return null; // StutterGrid / Outro own these
	const lines = visibleLines(frame).filter((l) => l.section !== 'build');
	if (!lines.length) return null;
	const cur = lines[lines.length - 1];
	// Drop 2 stacks use the full column; the hook uses the full width → show only the current line there.
	const prev = lines.length > 1 && !(cur.section === 'drop2' && !cur.hook) && !cur.hook ? lines[0] : null;
	const Cur = pick(cur);
	const vertical = isVertical(W, H);
	const centerY = box.y + box.h * (vertical ? 0.4 : 0.45);
	const prevFade = prev ? Math.min(1, (cur.startF - frame + 14) / 14) : 0; // previous line yields as the new one starts
	const P = prev ? pick(prev) : null;
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			{prev && P ? (
				<div style={{position: 'absolute', left: box.x, width: box.w, top: box.y, height: centerY - box.y - 40 * u, display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>
					<div style={{transform: 'scale(0.55)', transformOrigin: '50% 100%', opacity: 0.5 * Math.max(0.35, prevFade), width: box.w}}>
						<P frame={frame} line={prev} box={box} u={u} isPrev W={W} H={H} />
					</div>
				</div>
			) : null}
			<div style={{position: 'absolute', left: box.x, width: box.w, top: centerY, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center'}}>
				<div style={{width: box.w}}>
					<Chroma frame={frame} u={u} render={(tint) => <Cur frame={frame} line={cur} box={box} u={u} tint={tint} W={W} H={H} />} />
				</div>
			</div>
		</AbsoluteFill>
	);
};
