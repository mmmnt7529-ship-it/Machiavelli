import React from 'react';
import { C } from '../lib/theme';

/**
 * Shared 2-bone skeleton for both characters.
 *
 * Local space: origin = hip centre, +y down, unscaled units.
 * Angles are in degrees, 0 = pointing straight down, +90 = pointing to screen-right.
 * "l" / "r" always mean screen-left / screen-right.
 */
export type Vec = { x: number; y: number };
export type ArmSpec = { a: number; b: number } | { target: Vec; bend?: 1 | -1 };
export type LegSpec = { a: number; b: number; k?: number };
export type Mouth = 'flat' | 'smile' | 'smirk' | 'frown' | 'o' | 'wobble' | 'grit' | 'open';
export type HandShape = 'mitt' | 'point' | 'grip';

export interface Pose {
  lean?: number;
  headTilt?: number;
  shrug?: number;
  breath?: number; // -1..1 torso inflate
  arms: { l: ArmSpec; r: ArmSpec };
  legs?: { l: LegSpec; r: LegSpec };
  eyes?: { open?: number; dx?: number; dy?: number; brow?: 'none' | 'worry' | 'calm' | 'focus' };
  mouth?: Mouth;
  mouthOpen?: number;
  hands?: { l?: HandShape; r?: HandShape };
  facing?: 'front' | 'back';
}

export const RIG = {
  torso: 290,
  shoulderHalf: 64,
  neck: 26,
  headR: 96,
  upper: 165,
  fore: 160,
  thigh: 190,
  shin: 190,
  hipHalf: 34,
};
/** hip height above the floor (unscaled) */
export const HIP_HEIGHT = RIG.thigh + RIG.shin + 16;

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (deg: number): Vec => ({ x: Math.sin(rad(deg)), y: Math.cos(rad(deg)) });
const add = (a: Vec, b: Vec, s = 1): Vec => ({ x: a.x + b.x * s, y: a.y + b.y * s });
const angOf = (v: Vec) => (Math.atan2(v.x, v.y) * 180) / Math.PI;
const rot = (p: Vec, deg: number): Vec => {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};

export type Joints = {
  shoulderL: Vec; shoulderR: Vec; elbowL: Vec; elbowR: Vec; handL: Vec; handR: Vec;
  kneeL: Vec; kneeR: Vec; ankleL: Vec; ankleR: Vec; hipL: Vec; hipR: Vec; neck: Vec; head: Vec;
  foreAngL: number; foreAngR: number;
};

const solveArm = (S: Vec, spec: ArmSpec, side: -1 | 1): { E: Vec; Hd: Vec; fore: number } => {
  const a = RIG.upper;
  const b = RIG.fore;
  if ('target' in spec) {
    const v = { x: spec.target.x - S.x, y: spec.target.y - S.y };
    let d = Math.hypot(v.x, v.y);
    d = Math.max(Math.abs(a - b) + 2, Math.min(a + b - 0.5, d));
    const base = angOf(v);
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    const off = (Math.acos(Math.max(-1, Math.min(1, cosA))) * 180) / Math.PI;
    const bend = spec.bend ?? ((-side) as 1 | -1);
    const ua = base + off * bend;
    const E = add(S, dir(ua), a);
    const T = add(S, dir(base), d);
    const fa = angOf({ x: T.x - E.x, y: T.y - E.y });
    return { E, Hd: add(E, dir(fa), b), fore: fa };
  }
  const E = add(S, dir(spec.a), a);
  const fa = spec.a + spec.b;
  return { E, Hd: add(E, dir(fa), b), fore: fa };
};

export const solve = (pose: Pose, shoulderHalf = RIG.shoulderHalf, torsoLen = RIG.torso): Joints => {
  const lean = pose.lean ?? 0;
  const shrug = pose.shrug ?? 0;
  const sy = -torsoLen + 24 - shrug;
  const shoulderL = rot({ x: -shoulderHalf, y: sy }, lean);
  const shoulderR = rot({ x: shoulderHalf, y: sy }, lean);
  const neck = rot({ x: 0, y: -torsoLen }, lean);
  const head = add(neck, dir(180 - lean - (pose.headTilt ?? 0)), RIG.neck + RIG.headR - 6);
  const L = solveArm(shoulderL, pose.arms.l, -1);
  const R = solveArm(shoulderR, pose.arms.r, 1);
  const legs = pose.legs ?? { l: { a: -3, b: 0 }, r: { a: 3, b: 0 } };
  const hipL = { x: -RIG.hipHalf, y: 0 };
  const hipR = { x: RIG.hipHalf, y: 0 };
  const kneeL = add(hipL, dir(legs.l.a), RIG.thigh);
  const kneeR = add(hipR, dir(legs.r.a), RIG.thigh);
  const ankleL = add(kneeL, dir(legs.l.a + legs.l.b), RIG.shin * (legs.l.k ?? 1));
  const ankleR = add(kneeR, dir(legs.r.a + legs.r.b), RIG.shin * (legs.r.k ?? 1));
  return {
    shoulderL, shoulderR, elbowL: L.E, elbowR: R.E, handL: L.Hd, handR: R.Hd, foreAngL: L.fore, foreAngR: R.fore,
    kneeL, kneeR, ankleL, ankleR, hipL, hipR, neck, head,
  };
};

/** Convert a world point into a character's local (hip-origin, unscaled) space. */
export const toLocal = (p: Vec, at: Vec, scale: number): Vec => ({ x: (p.x - at.x) / scale, y: (p.y - at.y) / scale });
/** Convert a local rig point into world space. */
export const toWorld = (p: Vec, at: Vec, scale: number): Vec => ({ x: at.x + p.x * scale, y: at.y + p.y * scale });

// ------------------------------------------------------------------ drawing
const OUT = 9;
const Limb: React.FC<{ pts: Vec[]; width: number; fill: string; outline?: string }> = ({ pts, width, fill, outline = C.ink }) => {
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  return (
    <>
      <path d={d} stroke={outline} strokeWidth={width + OUT * 2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={d} stroke={fill} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  );
};

const Hand: React.FC<{ at: Vec; ang: number; shape: HandShape; fill: string; r?: number }> = ({ at, ang, shape, fill, r = 23 }) => {
  // hand drawn in its own frame: +y along the forearm
  const fingerTip = { x: 0, y: r + 26 };
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${-ang})`}>
      {shape === 'point' && (
        <path d={`M ${-3} ${r - 6} L ${fingerTip.x - 3} ${fingerTip.y}`} stroke={C.ink} strokeWidth={13 + OUT * 2 - 4} strokeLinecap="round" />
      )}
      <ellipse cx={0} cy={r * 0.55} rx={r * (shape === 'grip' ? 0.95 : 0.85)} ry={r * (shape === 'grip' ? 0.95 : 1.12)} fill={fill} stroke={C.ink} strokeWidth={OUT} />
      {shape === 'point' && <path d={`M ${-3} ${r - 6} L ${fingerTip.x - 3} ${fingerTip.y}`} stroke={fill} strokeWidth={13} strokeLinecap="round" />}
      {shape === 'mitt' && <path d={`M ${r * 0.55} ${r * 0.1} Q ${r * 1.15} ${r * 0.5} ${r * 0.7} ${r * 0.95}`} fill={fill} stroke={C.ink} strokeWidth={OUT - 2} strokeLinecap="round" />}
      {shape === 'grip' && <path d={`M ${-r * 0.5} ${r * 0.75} Q 0 ${r * 1.05} ${r * 0.5} ${r * 0.75}`} fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />}
    </g>
  );
};

export const Face: React.FC<{ pose: Pose; variant: 'victim' | 'mach' }> = ({ pose, variant }) => {
  const e = pose.eyes ?? {};
  const open = e.open ?? 1;
  const dx = e.dx ?? 0;
  const dy = e.dy ?? 0;
  const mo = pose.mouthOpen ?? 0;
  const ex = 30;
  const ey = -8;
  const eyes =
    variant === 'mach' ? (
      // calm, half-lidded eyes with flat upper lids (identity of the reference)
      [-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * ex + dx} ${ey + dy})`}>
          <path d="M -10 -2 A 10 9 0 0 0 10 -2 Z" fill={C.ink} transform={`scale(1 ${Math.max(0.1, open)})`} />
          <line x1={-12} x2={12} y1={-3 - s * 1.5} y2={-3 + s * 1.5} stroke={C.ink} strokeWidth={4.5} strokeLinecap="round" />
        </g>
      ))
    ) : (
      [-1, 1].map((s) => (
        <ellipse key={s} cx={s * ex + dx} cy={ey + dy} rx={7.5} ry={Math.max(1.2, 10 * open)} fill={C.ink} />
      ))
    );
  const brow =
    e.brow === 'worry'
      ? [-1, 1].map((s) => <line key={s} x1={s * (ex + 14) + dx} y1={-30 + 3} x2={s * (ex - 10) + dx} y2={-30 - 7} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />)
      : e.brow === 'focus'
        ? [-1, 1].map((s) => <line key={s} x1={s * (ex + 13) + dx} y1={-30 - 4} x2={s * (ex - 9) + dx} y2={-30 + 2} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />)
        : null;
  const my = 34;
  let mouth: React.ReactNode = null;
  switch (pose.mouth ?? (variant === 'mach' ? 'smirk' : 'flat')) {
    case 'flat':
      mouth = <line x1={-12} x2={12} y1={my} y2={my} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />;
      break;
    case 'smile':
      mouth = <path d={`M -14 ${my - 3} Q 0 ${my + 9} 14 ${my - 3}`} stroke={C.ink} strokeWidth={5} fill="none" strokeLinecap="round" />;
      break;
    case 'smirk':
      mouth = <path d={`M -13 ${my - 1} Q 2 ${my + 7} 15 ${my - 5}`} stroke={C.ink} strokeWidth={5} fill="none" strokeLinecap="round" />;
      break;
    case 'frown':
      mouth = <path d={`M -13 ${my + 4} Q 0 ${my - 6} 13 ${my + 4}`} stroke={C.ink} strokeWidth={5} fill="none" strokeLinecap="round" />;
      break;
    case 'o':
      mouth = <ellipse cx={0} cy={my + 2} rx={7 + mo * 3} ry={8 + mo * 6} fill={C.ink} />;
      break;
    case 'open':
      mouth = <path d={`M -14 ${my - 2} Q 0 ${my + 4 + mo * 14} 14 ${my - 2} Z`} fill={C.ink} stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />;
      break;
    case 'grit':
      mouth = (
        <g>
          <rect x={-16} y={my - 6} width={32} height={12} rx={4} fill={C.offWhite} stroke={C.ink} strokeWidth={4} />
          <line x1={-16} x2={16} y1={my} y2={my} stroke={C.ink} strokeWidth={2.5} />
        </g>
      );
      break;
    case 'wobble': {
      const a = 3 + mo * 3;
      mouth = <path d={`M -15 ${my} l 7.5 ${-a} l 7.5 ${a * 2} l 7.5 ${-a * 2} l 7.5 ${a}`} stroke={C.ink} strokeWidth={4.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      break;
    }
  }
  return (
    <g>
      {eyes}
      {brow}
      <g transform={`translate(${dx * 0.6} ${dy * 0.4})`}>{mouth}</g>
    </g>
  );
};

// ------------------------------------------------------------------ victim
export interface CharProps {
  x: number;
  y: number; // hip position in world space
  scale: number;
  pose: Pose;
  opacity?: number;
  /** x-ray: translucent body with cyan skeleton */
  xray?: number;
  /** drawn inside the torso frame; chest centre is at (0, -180) */
  chest?: React.ReactNode;
  silhouette?: boolean; // used for cast shadows
  tint?: string;
}

const Torso: React.FC<{ breath: number; fill: string; fillOpacity?: number }> = ({ breath, fill, fillOpacity = 1 }) => {
  const T = RIG.torso;
  const sw = 80 + breath * 3;
  const ww = 58;
  return (
    <path
      d={`M ${-sw} ${-T + 46} Q ${-sw} ${-T + 8} ${-sw + 34} ${-T + 6} L ${sw - 34} ${-T + 6} Q ${sw} ${-T + 8} ${sw} ${-T + 46}
          L ${ww + 6} ${-20} Q ${ww + 4} ${34} ${ww - 30} ${36} L ${-ww + 30} ${36} Q ${-ww - 4} ${34} ${-ww - 6} ${-20} Z`}
      fill={fill}
      fillOpacity={fillOpacity}
      stroke={C.ink}
      strokeWidth={OUT}
      strokeLinejoin="round"
    />
  );
};

const Skeleton: React.FC<{ o: number }> = ({ o }) => {
  const T = RIG.torso;
  const s = { stroke: C.cyan, strokeWidth: 4, fill: 'none', strokeLinecap: 'round' as const, opacity: o };
  return (
    <g filter="url(#glowCyan)">
      <path d={`M 0 ${-T + 10} L 0 20`} {...s} strokeWidth={6} />
      {[0, 1, 2, 3, 4].map((i) => {
        const y = -T + 56 + i * 30;
        const w = 58 - Math.abs(i - 1.5) * 6;
        return <path key={i} d={`M -4 ${y} Q ${-w} ${y - 4} ${-w + 6} ${y + 22} M 4 ${y} Q ${w} ${y - 4} ${w - 6} ${y + 22}`} {...s} />;
      })}
      <path d={`M -64 ${-T + 32} Q -30 ${-T + 22} -4 ${-T + 30} M 64 ${-T + 32} Q 30 ${-T + 22} 4 ${-T + 30}`} {...s} />
      <path d={`M -48 8 Q -52 -30 -10 -24 Q 0 -10 10 -24 Q 52 -30 48 8`} {...s} />
    </g>
  );
};

export const Victim: React.FC<CharProps> = ({ x, y, scale, pose, opacity = 1, xray = 0, chest, silhouette, tint }) => {
  const J = solve(pose);
  const lean = pose.lean ?? 0;
  const breath = pose.breath ?? 0;
  const body = tint ?? C.offWhite;
  const bodyOpacity = 1 - xray * 0.72;
  const hands = pose.hands ?? {};
  const back = pose.facing === 'back';
  const T = RIG.torso;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity} filter={silhouette ? 'url(#silhouette)' : undefined}>
      {/* legs */}
      {(['L', 'R'] as const).map((s) => {
        const hip = s === 'L' ? J.hipL : J.hipR;
        const knee = s === 'L' ? J.kneeL : J.kneeR;
        const ankle = s === 'L' ? J.ankleL : J.ankleR;
        const fx = s === 'L' ? -1 : 1;
        return (
          <g key={s} opacity={bodyOpacity < 1 ? 0.9 : 1}>
            <Limb pts={[{ x: hip.x, y: hip.y - 20 }, knee, ankle]} width={34} fill={body} />
            <Limb pts={[ankle, { x: ankle.x + fx * 30, y: ankle.y + 6 }]} width={30} fill={body} />
          </g>
        );
      })}
      {/* torso + head (rotate with lean) */}
      <g transform={`rotate(${lean})`}>
        <g transform={`scale(${1 + breath * 0.025} ${1 + breath * 0.035})`} style={{ transformOrigin: '0px 0px' }}>
          <Torso breath={breath} fill={body} fillOpacity={bodyOpacity} />
          {xray > 0 && <Skeleton o={xray} />}
          {chest}
        </g>
      </g>
      {/* neck + head */}
      <Limb pts={[J.neck, add(J.neck, dir(180 - lean - (pose.headTilt ?? 0)), 30)]} width={26} fill={body} />
      <g transform={`translate(${J.head.x} ${J.head.y}) rotate(${lean + (pose.headTilt ?? 0)})`}>
        <circle r={RIG.headR} fill={body} fillOpacity={xray > 0 ? 0.85 : 1} stroke={C.ink} strokeWidth={OUT + 1} />
        {!back && !silhouette && <Face pose={pose} variant="victim" />}
      </g>
      {/* arms */}
      {(['L', 'R'] as const).map((s) => {
        const S = s === 'L' ? J.shoulderL : J.shoulderR;
        const E = s === 'L' ? J.elbowL : J.elbowR;
        const Hd = s === 'L' ? J.handL : J.handR;
        const fa = s === 'L' ? J.foreAngL : J.foreAngR;
        return (
          <g key={s} opacity={xray > 0 ? 0.9 : 1}>
            <Limb pts={[S, E, Hd]} width={30} fill={body} />
            <Hand at={add(Hd, dir(fa), -10)} ang={fa} shape={(s === 'L' ? hands.l : hands.r) ?? 'mitt'} fill={body} />
          </g>
        );
      })}
      {void T}
    </g>
  );
};

// ------------------------------------------------------------------ Machiavelli
const MPin: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M -8 7 L -8 -7 L 0 3 L 8 -7 L 8 7" fill="none" stroke={C.gold} strokeWidth={3.6} strokeLinejoin="round" strokeLinecap="round" />
  </g>
);

const Jacket: React.FC<{ back: boolean; breath: number }> = ({ back, breath }) => {
  const T = RIG.torso;
  const sw = 92 + breath * 2;
  const ww = 64;
  const hem = 78;
  const jacket = `M ${-sw} ${-T + 50} Q ${-sw} ${-T + 4} ${-sw + 40} ${-T + 2} L ${sw - 40} ${-T + 2} Q ${sw} ${-T + 4} ${sw} ${-T + 50}
     L ${ww} ${-70} Q ${ww + 12} ${10} ${ww + 6} ${hem} L ${-ww - 6} ${hem} Q ${-ww - 12} ${10} ${-ww} ${-70} Z`;
  if (back) {
    return (
      <g>
        <path d={jacket} fill={C.suit} stroke={C.ink} strokeWidth={OUT} strokeLinejoin="round" />
        <path d={`M -26 ${-T + 4} Q 0 ${-T + 22} 26 ${-T + 4}`} fill={C.offWhite} stroke={C.ink} strokeWidth={5} />
        <line x1={0} y1={-10} x2={0} y2={hem} stroke={C.ink} strokeWidth={4} />
        <path d={`M -54 ${-T + 70} Q 0 ${-T + 90} 54 ${-T + 70}`} stroke="#2a2d31" strokeWidth={4} fill="none" />
      </g>
    );
  }
  return (
    <g>
      <path d={jacket} fill={C.suit} stroke={C.ink} strokeWidth={OUT} strokeLinejoin="round" />
      {/* shirt V */}
      <path d={`M -30 ${-T + 2} L 30 ${-T + 2} L 6 ${-T + 128} L -6 ${-T + 128} Z`} fill={C.offWhite} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      {/* collar points */}
      <path d={`M -30 ${-T + 2} L -4 ${-T + 30} L -20 ${-T + 40} Z M 30 ${-T + 2} L 4 ${-T + 30} L 20 ${-T + 40} Z`} fill={C.offWhite} stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
      {/* tie */}
      <path d={`M -9 ${-T + 28} L 9 ${-T + 28} L 6 ${-T + 44} L -6 ${-T + 44} Z`} fill={C.burgundy} stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
      <path d={`M -6 ${-T + 44} L 6 ${-T + 44} L 12 ${-T + 130} L 0 ${-T + 146} L -12 ${-T + 130} Z`} fill={C.burgundy} stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
      {/* peak lapels (double-breasted) */}
      <path d={`M -32 ${-T + 2} L -60 ${-T + 52} L -86 ${-T + 40} L -66 ${-T + 82} L 8 ${-T + 176} L 22 ${-T + 160} L -8 ${-T + 130} Z`} fill={C.suit} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M 32 ${-T + 2} L 60 ${-T + 52} L 86 ${-T + 40} L 66 ${-T + 82} L 4 ${-T + 150} L -8 ${-T + 132} Z`} fill={C.suit} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      {/* overlap line of the double-breasted front */}
      <path d={`M 8 ${-T + 176} Q 20 ${-40} 34 ${hem}`} stroke={C.ink} strokeWidth={4.5} fill="none" />
      {/* six buttons */}
      {[-104, -66, -28].map((yy) =>
        [-24, 34].map((xx) => <circle key={`${yy}${xx}`} cx={xx} cy={yy} r={6} fill={C.ink} stroke="#3a3d42" strokeWidth={1.5} />),
      )}
      {/* pocket flaps */}
      <rect x={-62} y={20} width={38} height={10} rx={2} fill={C.suitDark} stroke={C.ink} strokeWidth={4} />
      <rect x={30} y={20} width={38} height={10} rx={2} fill={C.suitDark} stroke={C.ink} strokeWidth={4} />
      <MPin x={56} y={-T + 82} />
    </g>
  );
};

export const MACH_SHOULDER = 80;
export const Machiavelli: React.FC<CharProps> = ({ x, y, scale, pose, opacity = 1, chest, silhouette }) => {
  const J = solve(pose, MACH_SHOULDER);
  const lean = pose.lean ?? 0;
  const breath = pose.breath ?? 0;
  const hands = pose.hands ?? {};
  const back = pose.facing === 'back';
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity} filter={silhouette ? 'url(#silhouette)' : undefined}>
      {/* trousers + shoes */}
      {(['L', 'R'] as const).map((s) => {
        const hip = s === 'L' ? J.hipL : J.hipR;
        const knee = s === 'L' ? J.kneeL : J.kneeR;
        const ankle = s === 'L' ? J.ankleL : J.ankleR;
        const fx = s === 'L' ? -1 : 1;
        return (
          <g key={s}>
            <Limb pts={[{ x: hip.x, y: hip.y - 20 }, knee, ankle]} width={44} fill={C.suit} />
            <ellipse cx={ankle.x + fx * 16} cy={ankle.y + 12} rx={36} ry={16} fill="#0d0e10" stroke={C.ink} strokeWidth={6} />
            <ellipse cx={ankle.x + fx * 26} cy={ankle.y + 6} rx={9} ry={3.5} fill="#5d636b" />
          </g>
        );
      })}
      <g transform={`rotate(${lean})`}>
        <g transform={`scale(${1 + breath * 0.02} ${1 + breath * 0.02})`}>
          <Jacket back={back} breath={breath} />
          {chest}
        </g>
      </g>
      <Limb pts={[J.neck, add(J.neck, dir(180 - lean - (pose.headTilt ?? 0)), 30)]} width={24} fill={C.offWhite} />
      <g transform={`translate(${J.head.x} ${J.head.y}) rotate(${lean + (pose.headTilt ?? 0)})`}>
        <circle r={RIG.headR} fill={C.offWhite} stroke={C.ink} strokeWidth={OUT + 1} />
        {!back && !silhouette && <Face pose={pose} variant="mach" />}
      </g>
      {(['L', 'R'] as const).map((s) => {
        const S = s === 'L' ? J.shoulderL : J.shoulderR;
        const E = s === 'L' ? J.elbowL : J.elbowR;
        const Hd = s === 'L' ? J.handL : J.handR;
        const fa = s === 'L' ? J.foreAngL : J.foreAngR;
        const cuffA = add(Hd, dir(fa), -30);
        const cuffB = add(Hd, dir(fa), -14);
        return (
          <g key={s}>
            <Limb pts={[S, E, cuffA]} width={42} fill={C.suit} />
            <Limb pts={[cuffA, cuffB]} width={30} fill={C.offWhite} />
            <Hand at={add(Hd, dir(fa), -10)} ang={fa} shape={(s === 'L' ? hands.l : hands.r) ?? 'mitt'} fill={C.offWhite} r={24} />
          </g>
        );
      })}
    </g>
  );
};

/** world-space position of a hand, for anchoring contact effects */
export const handWorld = (pose: Pose, side: 'l' | 'r', at: Vec, scale: number, mach = false): Vec => {
  const J = solve(pose, mach ? MACH_SHOULDER : RIG.shoulderHalf);
  const h = side === 'l' ? J.handL : J.handR;
  return toWorld(h, at, scale);
};
export const chestWorld = (pose: Pose, at: Vec, scale: number): Vec => toWorld(rot({ x: 0, y: -180 }, pose.lean ?? 0), at, scale);
