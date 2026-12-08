import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {C} from '../lib/palette';
import {FONT} from '../lib/fonts';
import {
	FPS, KICKS, SNARES, PERCS, SIXTEENTH, META, section, barIndex, beatInBar, kickEnvelope, isKickFrame, isDownbeat, tOf, MUSICAL_DOWNBEAT,
} from '../lib/audio';
import {LINES} from '../lib/lyrics';

/**
 * Sync test overlay: a ±2 s scrolling timeline with the 1/16 grid, bar lines, detected kicks
 * (lime), snares (magenta), percussion (grey) and every lyric word's hit frame (orange).
 * The playhead is the centre line. A lime box flashes on kick frames.
 */
export const BeatGrid: React.FC = () => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const pxPerFrame = W / 120; // 4 s across the screen
	const x = (f: number) => W / 2 + (f - frame) * pxPerFrame;
	const y0 = H * 0.5 - 150, h = 300;
	const inView = (f: number) => Math.abs(f - frame) < 62;
	const ticks: React.ReactNode[] = [];
	const n0 = Math.floor((tOf(frame - 62) - META.firstDownbeat) / SIXTEENTH), n1 = Math.ceil((tOf(frame + 62) - META.firstDownbeat) / SIXTEENTH);
	for (let n = n0; n <= n1; n++) {
		const t = META.firstDownbeat + n * SIXTEENTH;
		const rel = Math.round((t - MUSICAL_DOWNBEAT) / SIXTEENTH);
		const isBar = ((rel % 16) + 16) % 16 === 0, isBeat = ((rel % 4) + 4) % 4 === 0;
		ticks.push(<line key={'g' + n} x1={x(t * FPS)} x2={x(t * FPS)} y1={y0 + (isBar ? 0 : isBeat ? 40 : 90)} y2={y0 + h - (isBar ? 0 : isBeat ? 40 : 90)}
			stroke={isBar ? C.text : '#4a5590'} strokeWidth={isBar ? 3 : isBeat ? 2 : 1} />);
	}
	const words = LINES.flatMap((l) => l.words.map((w) => ({...w, line: l.id, drop: l.section === 'drop1' || l.section === 'drop2'})));
	const sec = section(frame).name;
	const kickNow = isKickFrame(frame);
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<AbsoluteFill style={{background: 'rgba(0,0,0,0.35)'}} />
			<svg width={W} height={H} style={{position: 'absolute'}}>
				<rect x={0} y={y0} width={W} height={h} fill="rgba(7,9,26,0.85)" />
				{ticks}
				{PERCS.filter((p) => inView(p.frame)).map((p, i) => <rect key={'p' + i} x={x(p.frame) - 3} y={y0 + h - 40} width={6} height={30} fill="#8890b0" />)}
				{SNARES.filter((p) => inView(p.frame)).map((p, i) => <rect key={'s' + i} x={x(p.frame) - 6} y={y0 + h - 80} width={12} height={36} fill={C.magenta} />)}
				{KICKS.filter((k) => inView(k.frame)).map((k, i) => (
					<g key={'k' + i}>
						<circle cx={x(k.frame)} cy={y0 + 40} r={10 + 10 * k.strength} fill={C.lime} />
						<line x1={x(k.rawTime * FPS)} x2={x(k.rawTime * FPS)} y1={y0 + 15} y2={y0 + 65} stroke={C.lime} strokeDasharray="4 4" />
					</g>
				))}
				{words.filter((w) => inView(w.hitF)).map((w, i) => (
					<g key={'w' + i}>
						<rect x={x(w.hitF) - 4} y={y0 + 90} width={8} height={120} fill={C.sodium} />
						{w.hitF !== w.startF ? <line x1={x(w.startF)} x2={x(w.hitF)} y1={y0 + 150} y2={y0 + 150} stroke={C.sodium} strokeWidth={2} strokeDasharray="3 3" /> : null}
						<text x={x(w.hitF) + 8} y={y0 + 120} fill={C.sodium} fontSize={26} fontFamily={FONT.verse} direction="rtl" textAnchor="end">{w.text}</text>
					</g>
				))}
				<line x1={W / 2} x2={W / 2} y1={y0 - 30} y2={y0 + h + 30} stroke="#fff" strokeWidth={3} />
			</svg>
			<div style={{position: 'absolute', left: 30, top: y0 - 140, fontFamily: FONT.label, fontSize: 40, color: C.text, lineHeight: 1.2}}>
				<div>t {tOf(frame).toFixed(3)}s · f {frame} · bar {barIndex(frame) + 1}.{beatInBar(frame) + 1}{isDownbeat(frame) ? ' ⬤' : ''}</div>
				<div style={{color: C.sodium}}>{sec.toUpperCase()} · kickEnv {kickEnvelope(frame).toFixed(2)}</div>
			</div>
			{kickNow ? <div style={{position: 'absolute', right: 30, top: y0 - 140, width: 110, height: 110, background: C.lime, fontFamily: FONT.label, fontSize: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000'}}>KICK</div> : null}
			<div style={{position: 'absolute', left: 30, top: y0 + h + 20, fontFamily: FONT.label, fontSize: 28, color: '#aab', lineHeight: 1.4}}>
				lime ● kick (grid) · dashed = raw onset · magenta = snare 2&4 · grey = perc · orange = word hit (dashed = snapped from sung onset)
			</div>
		</AbsoluteFill>
	);
};
