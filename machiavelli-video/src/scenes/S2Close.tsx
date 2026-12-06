import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {C, fmt, sp} from '../theme';
import {At, Head, Num} from '../ui';

export const COUNTER_START = 6; // frames into the scene; 40-frame count (ticks every 5 frames, see scripts/mix.py)
const DRAW_START = 50;
// 4 closes, each lower than the one before: 3 losing sessions (illustrative shape, no axis values)
const PTS: [number, number][] = [[120, 960], [373, 1015], [627, 1080], [880, 1150]];

export const S2Close: React.FC = () => {
  const f = useCurrentFrame();
  const t = interpolate(f, [COUNTER_START, COUNTER_START + 40], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic),
  });
  const value = 50000 + 810 * t;
  const draw = sp(f, DRAW_START, 30);
  const segLen = PTS.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - PTS[i][0], p[1] - PTS[i][1]), 0);
  const label = sp(f, DRAW_START + 24);
  const head = sp(f, 0);
  return (
    <AbsoluteFill>
      <At y={420} style={{opacity: head}}>
        <Head size={72}><Num>EGX30</Num></Head>
      </At>
      <At y={720}>
        <Head size={190}><Num>{fmt(value)}</Num></Head>
      </At>
      <svg width="1080" height="1920" style={{position: 'absolute', left: 0, top: 0}}>
        <polyline
          points={PTS.map((p) => p.join(',')).join(' ')}
          fill="none" stroke={C.red} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={segLen} strokeDashoffset={segLen * (1 - draw)}
        />
        {PTS.map((p, i) => {
          const s = sp(f, DRAW_START + (i / 3) * 26, 10);
          return <circle key={i} cx={p[0]} cy={p[1]} r={11 * s} fill={i === 0 ? C.text : C.red} />;
        })}
      </svg>
      <At y={1235} style={{opacity: label, transform: `translate(-50%, -50%) translateY(${(1 - label) * 20}px)`}}>
        <Head size={44} color={C.text} style={{fontWeight: 800}}>
          <Num>3</Num> جلسات نزول
        </Head>
      </At>
    </AbsoluteFill>
  );
};
