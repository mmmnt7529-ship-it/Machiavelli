import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {C, cue, fmt, FONT_BODY, sp} from '../theme';
import {Head, Num} from '../ui';

const X0 = 80, X1 = 920, TOP = 420, BOTTOM = 1220, MIN = 49500, MAX = 52000;
const y = (v: number) => BOTTOM - ((v - MIN) / (MAX - MIN)) * (BOTTOM - TOP);
const DOT_X = 560;

export const S6Levels: React.FC = () => {
  const f = useCurrentFrame();
  const axis = sp(f, 0);
  const dot = sp(f, 0, 12);
  const sup = sp(f, cue('s6_support', 5));
  const res = sp(f, cue('s6_resistance', 5));
  const pulseT = ((f % 30) / 30);
  const ring = interpolate(pulseT, [0, 1], [0, 1], {easing: Easing.out(Easing.cubic)});
  const lbl = (o: number): React.CSSProperties => ({position: 'absolute', opacity: o, direction: 'rtl', whiteSpace: 'nowrap'});
  return (
    <AbsoluteFill>
      <svg width="1080" height="1920" style={{position: 'absolute', left: 0, top: 0}}>
        {[49500, 50000, 50500, 51000, 51500, 52000].map((v) => (
          <line key={v} x1={X0} x2={X1} y1={y(v)} y2={y(v)} stroke="rgba(242,240,234,0.08)" strokeWidth={2} opacity={axis} />
        ))}
        <rect x={X0} width={(X1 - X0) * res} y={y(51700)} height={y(51400) - y(51700)} fill={C.red} fillOpacity={0.18} />
        <line x1={X1} x2={X1 - (X1 - X0) * sup} y1={y(50000)} y2={y(50000)} stroke={C.gold} strokeWidth={5} strokeDasharray="22 14" />
        <circle cx={DOT_X} cy={y(50810)} r={16 + 34 * ring} fill="none" stroke={C.text} strokeWidth={3} opacity={(1 - ring) * dot} />
        <circle cx={DOT_X} cy={y(50810)} r={16 * dot} fill={C.text} />
      </svg>
      {[49500, 50000, 50500, 51000, 51500, 52000].map((v) => (
        <div key={v} style={{position: 'absolute', left: X0, top: y(v) - 38, opacity: axis * 0.55, fontFamily: FONT_BODY, fontSize: 28, color: C.text}}>
          <Num>{fmt(v)}</Num>
        </div>
      ))}
      <div style={{...lbl(sup), right: 1080 - X1, top: y(50000) + 14}}>
        <Head size={52} color={C.gold}>دعم <Num>50,000</Num></Head>
      </div>
      <div style={{...lbl(res), right: 1080 - X1 + 16, top: (y(51700) + y(51400)) / 2 - 33}}>
        <Head size={52} color={C.red}>مقاومة</Head>
      </div>
      <div style={{...lbl(dot), left: DOT_X + 62, top: y(50810) - 36}}>
        <Head size={52}>إحنا هنا</Head>
      </div>
    </AbsoluteFill>
  );
};
