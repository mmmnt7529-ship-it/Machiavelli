import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { C, FONT, SAFE } from '../lib/theme';
import { clamp, pop, wobble } from '../lib/anim';
import { interpolate } from 'remotion';
import { NOTIF } from './Room';

/** Heavy centred top caption, always inside the safe zone. */
export const Caption: React.FC<{ text: string; frame: number; start?: number; color?: string; size?: number; accent?: string; y?: number }> = ({
  text,
  frame,
  start = 1,
  color = C.offWhite,
  size = 104,
  accent,
  y = SAFE.top + 40,
}) => {
  const s = pop(frame, start, 6);
  const o = interpolate(frame, [start, start + 2], [0, 1], clamp);
  return (
    <div
      style={{
        position: 'absolute',
        top: y,
        left: SAFE.left,
        width: SAFE.right - SAFE.left,
        display: 'flex',
        justifyContent: 'center',
        transform: `scale(${s})`,
        opacity: o,
        transformOrigin: '50% 50%',
      }}
    >
      <div
        dir="rtl"
        lang="ar"
        style={{
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.25,
          color,
          textAlign: 'center',
          WebkitTextStroke: `14px ${C.ink}`,
          paintOrder: 'stroke fill',
          textShadow: `0 10px 0 ${C.ink}${accent ? `, 0 0 40px ${accent}88` : ''}`,
          padding: '0 10px',
          whiteSpace: 'nowrap',
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Small anchored label in Arabic. */
export const Label: React.FC<{ text: string; x: number; y: number; color?: string; size?: number; bg?: string }> = ({ text, x, y, color = C.ink, size = 40, bg = C.offWhite }) => (
  <div
    dir="rtl"
    style={{
      position: 'absolute',
      left: x,
      top: y,
      transform: 'translate(-50%, -50%)',
      fontFamily: FONT,
      fontWeight: 900,
      fontSize: size,
      color,
      background: bg,
      padding: '2px 22px 6px',
      borderRadius: 14,
      border: `6px solid ${C.ink}`,
      whiteSpace: 'nowrap',
    }}
  >
    {text}
  </div>
);

/** Bottom-left HUD: day counter + illustrative loss percentage. */
export const HUD: React.FC<{ day: number; pct: number; frame: number; color?: string }> = ({ day, pct, frame, color = C.red }) => {
  const shake = pct < -20 ? wobble(frame, 3, 2) * 2 : 0;
  const sign = pct > 0.05 ? '+' : pct < -0.05 ? '−' : '';
  return (
    <div style={{ position: 'absolute', left: SAFE.left - 10, top: 1442, transform: `translate(${shake}px, 0)` }}>
      <div
        style={{
          background: 'rgba(11,12,13,0.88)',
          border: `5px solid ${C.ink}`,
          outline: `2px solid #3a3e44`,
          borderRadius: 18,
          padding: '6px 26px 10px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          minWidth: 250,
        }}
      >
        <div dir="rtl" style={{ fontFamily: FONT, fontWeight: 900, fontSize: 40, color: C.offWhite, lineHeight: 1.2 }}>
          اليوم {String(day).padStart(2, '0')}
        </div>
        <div dir="ltr" style={{ fontFamily: FONT, fontWeight: 900, fontSize: 46, color: Math.abs(pct) < 0.05 ? C.offWhite : color, lineHeight: 1.1 }}>
          {sign}
          {Math.abs(pct).toFixed(1)}%
        </div>
      </div>
    </div>
  );
};

/** Notification card anchored to the top of the trading screen. Identical in shot 1 and shot 24 (loop). */
export const Notification: React.FC<{ scale?: number; opacity?: number }> = ({ scale = 1, opacity = 1 }) => {
  const n = NOTIF;
  return (
    <g transform={`translate(${n.x + n.w / 2} ${n.y + n.h / 2}) scale(${scale}) translate(${-n.w / 2} ${-n.h / 2})`} opacity={opacity}>
      <rect x={4} y={10} width={n.w} height={n.h} rx={26} fill={C.ink} />
      <rect x={0} y={0} width={n.w} height={n.h} rx={26} fill={C.offWhite} stroke={C.ink} strokeWidth={8} />
      <rect x={n.w - 104} y={16} width={86} height={86} rx={20} fill={C.green} stroke={C.ink} strokeWidth={6} />
      <path d={`M ${n.w - 61} 34 L ${n.w - 36} 66 L ${n.w - 52} 66 L ${n.w - 52} 86 L ${n.w - 70} 86 L ${n.w - 70} 66 L ${n.w - 86} 66 Z`} fill={C.offWhite} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <text x={n.w - 124} y={70} textAnchor="end" fontFamily={FONT} fontWeight={900} fontSize={46} fill={C.ink}>
        السهم طاير
      </text>
      <text x={n.w - 126} y={104} textAnchor="end" fontFamily={FONT} fontWeight={800} fontSize={22} fill="#6b6f75">
        تنبيه سوق • الآن
      </text>
      <circle cx={30} cy={30} r={12} fill={C.red} stroke={C.ink} strokeWidth={4} />
    </g>
  );
};

/** Short impact flash (3–5 frames). */
export const Flash: React.FC<{ frame: number; at: number; color?: string; len?: number; max?: number }> = ({ frame, at, color = '#fff', len = 4, max = 0.85 }) => {
  if (frame < at || frame > at + len) return null;
  const o = interpolate(frame, [at, at + len], [max, 0], clamp);
  return <AbsoluteFill style={{ background: color, opacity: o, mixBlendMode: color === '#fff' ? 'screen' : 'normal' }} />;
};

/** Camera: slow push-in (2–4%) plus optional impact shake. */
export const Camera: React.FC<{ frame: number; dur: number; push?: number; shake?: number; origin?: string; children: React.ReactNode; zoom?: number; tx?: number; ty?: number }> = ({
  frame,
  dur,
  push = 0.03,
  shake = 0,
  origin = '50% 50%',
  children,
  zoom = 1,
  tx = 0,
  ty = 0,
}) => {
  const s = zoom * (1 + push * Math.min(1, frame / Math.max(1, dur)));
  const sx = shake ? wobble(frame, 1, 3) * shake : 0;
  const sy = shake ? wobble(frame, 5, 3) * shake : 0;
  return (
    <AbsoluteFill style={{ transform: `translate(${sx + tx}px, ${sy + ty}px) scale(${s})`, transformOrigin: origin }}>
      {children}
    </AbsoluteFill>
  );
};

/** Film grain + vignette for the slightly textured look. */
export const Grain: React.FC<{ frame: number }> = ({ frame }) => {
  const ox = (frame * 37) % 64;
  const oy = (frame * 53) % 64;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <Img src={staticFile('textures/grain.png')} style={{ position: 'absolute', left: -ox, top: -oy, width: 1144, height: 1984, opacity: 0.11, mixBlendMode: 'overlay' }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 75% 62% at 50% 48%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.55) 100%)' }} />
    </AbsoluteFill>
  );
};

/** Full-frame SVG stage. */
export const Stage: React.FC<{ children: React.ReactNode; bg?: string }> = ({ children, bg = C.charcoal }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0, background: bg }}>
    {children}
  </svg>
);
