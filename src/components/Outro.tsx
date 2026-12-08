import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing, spring} from 'remotion';
import {C, rgba} from '../lib/palette';
import {FONT} from '../lib/fonts';
import {textSafeArea, isVertical, rng} from '../lib/layout';
import {LINES} from '../lib/lyrics';
import {sectionByName, tOf, smoothed, FPS, frameOf, musicClock, DURATION_S} from '../lib/audio';
import {fitSize} from './Lyrics';

const ease = Easing.inOut(Easing.cubic);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Reverb-tail clock: where the track's energy dies (measured from rms), so fades follow the reverb. */
const TAIL_END = 115.6;

/**
 * OUTRO: the last sung line dissolves into smoke (turbulent displacement + blur, puffs rising
 * from the words); its LAST word stays and fades with the reverb tail; then the end card.
 */
export const Outro: React.FC<{artist: string}> = ({artist}) => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const outro = sectionByName('outro');
	const t = tOf(frame);
	if (t < outro.start) return null;
	const box = textSafeArea(W, H);
	const u = Math.max(W, H) / 1920;
	const last = [...LINES].reverse().find((l) => l.start < outro.start)!;
	const words = last.words.map((w) => w.text);
	const lastWord = words[words.length - 1];
	const rest = words.slice(0, -1).join(' ');
	const dt = t - outro.start;
	const dissolve = interpolate(dt, [0, 1.8], [0, 1], {...clamp, easing: ease});
	// last word: held by the reverb (smoothed rms with slow release), gone by the tail end
	const rmsHold = Math.min(1, smoothed('rms', frame, 0.3, 0.02) / 0.45);
	const lastOp = Math.min(rmsHold, interpolate(t, [TAIL_END - 2.2, TAIL_END - 0.2], [1, 0], {...clamp, easing: ease}));
	const lastBlur = interpolate(t, [TAIL_END - 2.2, TAIL_END - 0.2], [0, 14], {...clamp, easing: Easing.in(Easing.quad)});
	const size = fitSize(last.text, FONT.punch, box.w * 0.92, 170 * u, 70 * u);
	const centerY = box.y + box.h * (isVertical(W, H) ? 0.4 : 0.45);
	const r = rng(7);
	const puffs = Array.from({length: 14}).map(() => ({x: r(), s: r(), d: r()}));

	// End card
	const cardStart = TAIL_END - 1.0;
	const cardF = frame - frameOf(cardStart);
	const card = cardF < 0 ? 0 : spring({frame: cardF, fps: FPS, config: {damping: 200, mass: 1.2}});
	const titleSize = fitSize('ليل وسهر', FONT.hook, box.w * 0.9, 300 * u, 80 * u);
	const glow = 0.5 + 0.5 * Math.min(1, smoothed('rms', frame, 0.3, 0.02) / 0.4);
	const endFade = interpolate(t, [DURATION_S - 0.6, DURATION_S], [1, 0.85], clamp);

	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<svg width={0} height={0} style={{position: 'absolute'}}>
				<filter id="smokeDissolve" x="-30%" y="-60%" width="160%" height="220%">
					<feTurbulence type="fractalNoise" baseFrequency={0.012 + 0.02 * dissolve} numOctaves={2} seed={3} />
					<feDisplacementMap in="SourceGraphic" scale={10 + 160 * dissolve} xChannelSelector="R" yChannelSelector="G" />
				</filter>
			</svg>
			{/* dissolving words */}
			{dissolve < 1 ? (
				<div dir="rtl" lang="ar" style={{position: 'absolute', left: box.x, width: box.w, top: centerY, transform: `translateY(-50%) translateY(${-60 * u * dissolve}px)`,
					display: 'flex', justifyContent: 'center', gap: `0 ${size * 0.22}px`, fontFamily: FONT.punch, fontSize: size}}>
					<span style={{color: C.text, opacity: 0.5 * (1 - dissolve), filter: `url(#smokeDissolve) blur(${(18 * dissolve).toFixed(2)}px)`}}>{rest}</span>
					<span style={{opacity: 0}}>{lastWord}</span>
				</div>
			) : null}
			{/* the last word stays */}
			<div dir="rtl" lang="ar" style={{position: 'absolute', left: box.x, width: box.w, top: centerY, transform: 'translateY(-50%)',
				display: 'flex', justifyContent: 'center', gap: `0 ${size * 0.22}px`, fontFamily: FONT.punch, fontSize: size}}>
				<span style={{opacity: 0, width: dissolve < 1 ? undefined : 0, overflow: 'hidden'}}>{dissolve < 1 ? rest : ''}</span>
				<span style={{color: C.lime, opacity: lastOp, filter: `blur(${lastBlur.toFixed(2)}px)`, textShadow: `0 0 ${30 * u}px ${rgba(C.lime, 0.6)}`,
					transform: `translateX(${interpolate(dissolve, [0, 1], [0, 0])}px)`}}>{lastWord}</span>
			</div>
			{/* smoke puffs rising off the words */}
			<svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
				<defs>
					<radialGradient id="puff"><stop offset="0%" stopColor={C.text} stopOpacity={0.35} /><stop offset="100%" stopColor={C.text} stopOpacity={0} /></radialGradient>
				</defs>
				{puffs.map((p, i) => {
					const life = (dt - p.d * 1.2) / 2.4;
					if (life <= 0 || life >= 1) return null;
					const y = centerY - life * H * 0.25;
					const x = box.x + box.w * (0.15 + 0.7 * p.x) + Math.sin(musicClock(frame) + i) * 20 * u;
					return <circle key={i} cx={x} cy={y} r={(40 + 140 * life) * u * (0.6 + p.s)} fill="url(#puff)" opacity={Math.sin(Math.PI * life)} />;
				})}
			</svg>
			{/* END CARD */}
			{card > 0.001 ? (
				<div style={{position: 'absolute', left: box.x, width: box.w, top: centerY, transform: `translateY(-50%) scale(${0.92 + 0.08 * card})`,
					opacity: card * endFade, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 * u}}>
					<div dir="rtl" lang="ar" style={{fontFamily: FONT.hook, fontSize: titleSize, lineHeight: 1.1, color: C.text,
						background: `linear-gradient(100deg, ${C.magenta} 0%, ${C.sodium} 45%, ${C.text} 70%, ${C.magenta} 100%)`, backgroundSize: '200% 100%',
						backgroundPosition: `${(musicClock(frame) * 20) % 200}% 0`, WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent',
						filter: `drop-shadow(0 0 ${24 * u * glow}px ${rgba(C.magenta, 0.55)}) blur(${(8 * (1 - card)).toFixed(2)}px)`}}>
						ليل وسهر
					</div>
					<div style={{fontFamily: FONT.label, fontWeight: 700, fontSize: 54 * u, letterSpacing: `${0.28 + 0.1 * (1 - card)}em`, color: C.lime, textTransform: 'uppercase'}}>
						{artist}
					</div>
					<div style={{fontFamily: FONT.label, fontSize: 30 * u, letterSpacing: '0.4em', color: rgba(C.text, 0.6)}}>REMIX · 2027</div>
				</div>
			) : null}
		</AbsoluteFill>
	);
};
