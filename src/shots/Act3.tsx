import React from 'react';
import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion';
import { C, FONT, GRAB_FRAME, SAFE } from '../lib/theme';
import { easeOut, easeOutBack, keys, pop, tw, wobble } from '../lib/anim';
import { Defs } from '../components/Defs';
import { HIP_HEIGHT, LegSpec, Machiavelli, Pose, Victim, Vec, handWorld, solve, toWorld } from '../components/Rig';
import { BUY_CENTER, GROUND, Room, RoomClips } from '../components/Room';
import { Camera, Caption, HUD, Notification, Stage } from '../components/Overlay';
import { Logo, Portfolio, Shield } from '../components/Infographics';
import { Chart } from '../components/Chart';
import { MHIP, MS, REST_L, REST_R, VHIP, VS, VX, lerpV, stand, tgt } from './common';
import { Cliff, LEDGE_X, LEDGE_Y, MS2, VS2, hangingVictim } from './Act2';

const mixLeg = (a: LegSpec, b: LegSpec, t: number): LegSpec => ({ a: a.a + (b.a - a.a) * t, b: a.b + (b.b - a.b) * t, k: (a.k ?? 1) + ((b.k ?? 1) - (a.k ?? 1)) * t });
const KNEEL: { l: LegSpec; r: LegSpec } = { l: { a: -80, b: 80, k: 0.8 }, r: { a: 12, b: 0, k: 0.05 } };
const STANDL: LegSpec = { a: -3, b: 0 };
const STANDR: LegSpec = { a: 3, b: 0 };
const MSTAND_HIP = LEDGE_Y - HIP_HEIGHT * MS2;
const MKNEEL_HIP = LEDGE_Y - 200 * MS2;

const walkLegs = (phase: number): { l: LegSpec; r: LegSpec } => ({
  l: { a: -3 + Math.sin(phase) * 22, b: Math.max(0, -Math.sin(phase)) * 34 },
  r: { a: 3 - Math.sin(phase) * 22, b: Math.max(0, Math.sin(phase)) * -34 },
});

// ---------------------------------------------------------------- SHOT 19 — the catch
const GRAB = GRAB_FRAME - 433; // local frame of hand contact

export const rescueState = (f: number) => {
  // victim: left hand slips off the ledge at f13 and is caught at GRAB
  const slip = tw(f, [12, GRAB], [0, 1], Easing.in(Easing.quad));
  const caught = f >= GRAB;
  const ledgeHand = { x: LEDGE_X - 14, y: LEDGE_Y + 8 };
  const fallenHand = { x: LEDGE_X + 12, y: LEDGE_Y + 22 };
  const lHand = lerpV(ledgeHand, fallenHand, slip);
  const drop = tw(f, [12, GRAB], [0, 18], Easing.in(Easing.quad)) + (caught ? keys(f, [GRAB, GRAB + 2, GRAB + 5], [0, 8, 0]) : 0);
  const v = hangingVictim(f + 26, { slipR: 1, lHand: { x: lHand.x, y: lHand.y + (caught ? keys(f, [GRAB, GRAB + 2, GRAB + 5], [0, 8, 0]) : 0) }, drop });
  const vHand = handWorld(v.pose, 'l', v.hip, VS2);

  // Machiavelli: walk in (f2–12), kneel (f11–16), reach (f12–GRAB)
  const mx = keys(f, [2, 12, 16], [-260, 440, 470], Easing.out(Easing.quad));
  const kneel = tw(f, [11, 16], [0, 1], Easing.inOut(Easing.cubic));
  const walking = f < 12;
  const legs = walking ? walkLegs(f * 0.9) : { l: mixLeg(STANDL, KNEEL.l, kneel), r: mixLeg(STANDR, KNEEL.r, kneel) };
  const mHip = { x: mx, y: MSTAND_HIP + (MKNEEL_HIP - MSTAND_HIP) * kneel + (walking ? -Math.abs(Math.sin(f * 0.9)) * 8 : 0) };
  const reach = tw(f, [12, GRAB], [0, 1], Easing.inOut(Easing.cubic));
  const restHand = toWorld({ x: 110, y: 20 }, mHip, MS2);
  // grab the wrist (just above the hand)
  const wrist = { x: vHand.x - 4, y: vHand.y - 14 };
  const mHandTarget = lerpV(restHand, wrist, reach);
  const mPose: Pose = {
    lean: 56 * kneel,
    headTilt: -14 * kneel,
    legs,
    arms: { l: { a: -10, b: 6 }, r: tgt(mHandTarget, mHip, MS2, -1) },
    eyes: { dx: 8 * kneel, dy: 6 * kneel, open: 0.9 },
    mouth: 'flat',
    hands: { r: caught ? 'grip' : 'mitt' },
  };
  return { v, vHand, mHip, mPose, caught, wrist };
};

export const Shot19: React.FC = () => {
  const f = useCurrentFrame();
  const { v, mHip, mPose, caught, wrist } = rescueState(f);
  const shadowO = tw(f, [0, 8], [0, 0.95]);
  const sx = keys(f, [0, 12], [-120, 260]);
  const ring = caught ? (f - GRAB) / 10 : -1;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03} origin="55% 55%" shake={caught && f < GRAB + 4 ? 6 : 0}>
        <Stage>
          <Defs />
          <Cliff
            frame={f}
            alarm={1 - tw(f, [GRAB, GRAB + 8], [0, 1])}
            calm={tw(f, [GRAB, GRAB + 10], [0, 0.6])}
            shadow={
              <g opacity={shadowO}>
                <Machiavelli x={sx} y={LEDGE_Y - HIP_HEIGHT * 1.6 - 30} scale={1.6} silhouette pose={{ ...mPose, lean: mPose.lean, legs: f < 12 ? mPose.legs : undefined }} />
              </g>
            }
          >
            <Victim x={v.hip.x} y={v.hip.y} scale={VS2} pose={{ ...v.pose, eyes: { dy: -10, dx: -6, open: 1.3, brow: 'worry' } }} />
            <Machiavelli x={mHip.x} y={mHip.y} scale={MS2} pose={mPose} />
            {ring >= 0 && ring <= 1 && (
              <g filter="url(#glowGold)">
                <circle cx={wrist.x} cy={wrist.y} r={30 + ring * 300} fill="none" stroke={C.gold} strokeWidth={18 * (1 - ring) + 2} opacity={1 - ring} />
                <circle cx={wrist.x} cy={wrist.y} r={18 + ring * 120} fill="none" stroke="#fff3cc" strokeWidth={6 * (1 - ring)} opacity={1 - ring} />
              </g>
            )}
          </Cliff>
        </Stage>
      </Camera>
      {caught && f < GRAB + 3 && <AbsoluteFill style={{ background: C.gold, opacity: 0.45 * (1 - (f - GRAB) / 3) }} />}
      {caught && (
        <div style={{ position: 'absolute', left: 120, top: 1270, width: 360, textAlign: 'center', transform: `scale(${pop(f, GRAB, 6)})` }}>
          <span dir="rtl" style={{ fontFamily: FONT, fontWeight: 900, fontSize: 210, color: C.gold, WebkitTextStroke: `16px ${C.ink}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${C.ink}, 0 0 60px ${C.gold}aa` }}>
            قف
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 20 — pull up + shield
export const Shot20: React.FC = () => {
  const f = useCurrentFrame();
  const start = rescueState(25);
  const G0 = start.wrist;
  const G1 = { x: LEDGE_X - 70, y: LEDGE_Y - 150 };
  const pull = tw(f, [0, 11], [0, 1], Easing.inOut(Easing.cubic));
  const G = lerpV(G0, G1, pull);
  const gripped = f < 15;

  // victim body path: hanging -> lifted -> lands on the slab with a settle
  const hangHip = start.v.hip;
  const liftHip = { x: LEDGE_X - 10, y: LEDGE_Y - 120 };
  const vStandY = LEDGE_Y - HIP_HEIGHT * VS2;
  const landHip = { x: 520, y: vStandY };
  let vHip: Vec;
  if (f < 11) vHip = lerpV(hangHip, liftHip, tw(f, [0, 11], [0, 1], Easing.inOut(Easing.cubic)));
  else vHip = lerpV(liftHip, landHip, tw(f, [11, 16], [0, 1], Easing.out(Easing.quad)));
  const squash = keys(f, [15, 17, 21, 25], [0, 1, -0.2, 0]);
  vHip = { x: vHip.x, y: Math.min(vHip.y, f >= 15 ? vStandY + squash * 26 : vHip.y) + (f >= 15 ? squash * 26 * 0 : 0) };
  const vLegs: { l: LegSpec; r: LegSpec } =
    f < 11
      ? { l: { a: -10 + Math.sin(f / 3) * 10, b: 20 }, r: { a: 14 - Math.sin(f / 3) * 10, b: -18 } }
      : f < 15
        ? { l: { a: -40, b: 70 }, r: { a: 40, b: -70 } }
        : { l: { a: -3 - squash * 20, b: squash * 40 }, r: { a: 3 + squash * 20, b: -squash * 40 } };
  const relief = tw(f, [18, 30], [0, 1]);
  const vPose: Pose = {
    lean: f < 15 ? -10 : -4 * (1 - relief),
    breath: f > 16 ? Math.sin(f / 5) * 0.8 : 0,
    shrug: f > 16 ? 6 * (1 - relief) : 4,
    legs: vLegs,
    arms: {
      l: gripped ? tgt(G, vHip, VS2, 1) : { a: -8, b: 4 },
      r: f < 15 ? { a: 120 + wobble(f, 2, 2) * 20, b: 30 } : { a: 8, b: -3 },
    },
    eyes: { dx: f > 18 ? -9 : -4, dy: f < 15 ? -6 : 0, open: f > 18 ? 1 : 1.3, brow: f > 22 ? 'none' : 'worry' },
    mouth: f > 22 ? 'flat' : 'o',
    mouthOpen: 0.3,
    hands: { l: gripped ? 'grip' : 'mitt' },
  };

  // Machiavelli: rises from the kneel while stepping back, then checks the victim's shoulder
  const rise = tw(f, [1, 13], [0, 1], Easing.inOut(Easing.cubic));
  const mHip = { x: start.mHip.x - 150 * rise, y: MKNEEL_HIP + (MSTAND_HIP - MKNEEL_HIP) * rise };
  const mLegs = { l: mixLeg(KNEEL.l, STANDL, rise), r: mixLeg(KNEEL.r, STANDR, rise) };
  const vShoulder = toWorld(solve(vPose).shoulderL, vHip, VS2);
  const check = tw(f, [18, 26], [0, 1], Easing.inOut(Easing.cubic));
  const restM = toWorld({ x: 110, y: 20 }, mHip, MS2);
  const mHand = gripped ? G : lerpV(lerpV(G, restM, tw(f, [15, 18], [0, 1])), { x: vShoulder.x - 2, y: vShoulder.y + 4 }, check);
  const mPose: Pose = {
    lean: 56 * (1 - rise) + 3 * check,
    headTilt: -14 * (1 - rise) + 8 * check,
    legs: mLegs,
    arms: { l: { a: -10, b: 6 }, r: tgt(mHand, mHip, MS2, -1) },
    eyes: { dx: 9, dy: 3, open: 0.9 },
    mouth: check > 0.5 ? 'smirk' : 'flat',
    hands: { r: gripped ? 'grip' : 'mitt' },
  };
  const shieldP = tw(f, [18, 32], [0, 1], Easing.out(Easing.cubic));
  const portfolioCol = shieldP > 0.5 ? C.gold : C.cyan;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={37} push={0.025} origin="50% 60%">
        <Stage>
          <Defs />
          <Cliff frame={f + 26} alarm={0} calm={0.6 + 0.4 * shieldP}>
            <Victim
              x={vHip.x}
              y={vHip.y}
              scale={VS2}
              pose={vPose}
              chest={
                <g>
                  <Portfolio x={0} y={-150} s={0.6} color={portfolioCol} glow={shieldP > 0.5 ? 'glowGold' : 'glowCyan'} />
                  <Shield x={0} y={-156} r={92} p={shieldP} frame={f} />
                </g>
              }
            />
            <Machiavelli x={mHip.x} y={mHip.y} scale={MS2} pose={mPose} />
          </Cliff>
        </Stage>
      </Camera>
      <Caption text="رأس المال الأول" frame={f} start={17} color={C.offWhite} accent={C.gold} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 21 — the plan
const RuleIcon: React.FC<{ kind: 0 | 1 | 2; p: number }> = ({ kind, p }) => {
  if (kind === 0) {
    // divided portfolio: pie split in 5, one small slice active
    const r = 74;
    return (
      <g filter="url(#glowGold)">
        <circle r={r} fill={C.charcoal} stroke={C.gold} strokeWidth={9} />
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          return <line key={i} x1={0} y1={0} x2={Math.cos(a) * r} y2={Math.sin(a) * r} stroke={C.gold} strokeWidth={6} />;
        })}
        <path d={`M 0 0 L 0 ${-r} A ${r} ${r} 0 0 1 ${Math.cos(-Math.PI / 2 + (Math.PI * 2) / 5) * r} ${Math.sin(-Math.PI / 2 + (Math.PI * 2) / 5) * r} Z`} fill={C.gold} transform={`translate(${8 * p} ${-8 * p})`} stroke={C.ink} strokeWidth={5} />
      </g>
    );
  }
  if (kind === 1) {
    // exit marker on a price line
    return (
      <g filter="url(#glowGold)">
        <polyline points="-80,-30 -40,-50 -10,-10 20,-30 40,30 70,60" fill="none" stroke={C.offWhite} strokeWidth={8} strokeLinejoin="round" opacity={0.7} />
        <line x1={-90} x2={90} y1={20} y2={20} stroke={C.gold} strokeWidth={7} strokeDasharray="16 10" />
        <g transform={`translate(30 20) scale(${0.6 + 0.4 * p})`}>
          <circle r={20} fill={C.gold} stroke={C.ink} strokeWidth={6} />
          <line x1={0} y1={-20} x2={0} y2={-70} stroke={C.gold} strokeWidth={7} />
          <path d="M 0 -70 L 40 -58 L 0 -46 Z" fill={C.gold} stroke={C.ink} strokeWidth={4} />
        </g>
      </g>
    );
  }
  // reserve cash: stack + arrow (liquidity that moves)
  return (
    <g filter="url(#glowGold)">
      {[0, 1, 2].map((i) => (
        <rect key={i} x={-70} y={10 - i * 26} width={110} height={30} rx={6} fill={C.charcoal} stroke={C.gold} strokeWidth={7} />
      ))}
      <path d={`M 50 -10 Q 80 -60 ${60 + 20 * p} -80`} fill="none" stroke={C.gold} strokeWidth={8} strokeLinecap="round" />
      <path d={`M ${42 + 20 * p} -88 L ${64 + 20 * p} -82 L ${54 + 20 * p} -60`} fill="none" stroke={C.gold} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
};

export const Shot21: React.FC = () => {
  const f = useCurrentFrame();
  const rules = ['حجم صفقة', 'نقطة خروج', 'سيولة تتحرك'];
  const starts = [2, 9, 16];
  return (
    <AbsoluteFill style={{ background: C.charcoal }}>
      <Camera frame={f} dur={26} push={0.02}>
        <Stage bg={C.charcoal}>
          <Defs />
          <rect width={1080} height={1920} fill="url(#grid)" />
          <ellipse cx={540} cy={1000} rx={560} ry={700} fill={C.gold} opacity={0.07} filter="url(#softBlur)" />
          {rules.map((_, i) => {
            const p = tw(f, [starts[i], starts[i] + 6], [0, 1], easeOutBack);
            const y = 620 + i * 330;
            return (
              <g key={i} opacity={Math.min(1, p * 1.5)} transform={`translate(${(1 - p) * 80} 0)`}>
                <rect x={110} y={y - 120} width={860} height={240} rx={34} fill="#1f2226" stroke={C.gold} strokeWidth={6} />
                <rect x={110} y={y - 120} width={860} height={240} rx={34} fill="none" stroke={C.ink} strokeWidth={14} transform="translate(0 10)" opacity={0.5} />
                <g transform={`translate(845 ${y})`}>
                  <RuleIcon kind={i as 0 | 1 | 2} p={p} />
                </g>
                <circle cx={160} cy={y - 120} r={34} fill={C.gold} stroke={C.ink} strokeWidth={7} />
                <text x={160} y={y - 106} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={44} fill={C.ink}>
                  {['١', '٢', '٣'][i]}
                </text>
              </g>
            );
          })}
        </Stage>
        {rules.map((r, i) => {
          const p = tw(f, [starts[i], starts[i] + 6], [0, 1], easeOutBack);
          const y = 620 + i * 330;
          return (
            <div
              key={r}
              dir="rtl"
              style={{
                position: 'absolute',
                right: 1080 - 720,
                top: y - 70,
                width: 560,
                textAlign: 'right',
                fontFamily: FONT,
                fontWeight: 900,
                fontSize: 96,
                lineHeight: '130px',
                color: C.offWhite,
                opacity: Math.min(1, p * 1.5),
                transform: `translateX(${(1 - p) * 80}px)`,
                whiteSpace: 'nowrap',
              }}
            >
              {r}
            </div>
          );
        })}
      </Camera>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 22 — same market, new mind (split)
const Journal: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-60} y={-80} width={120} height={150} rx={8} fill={C.burgundy} stroke={C.ink} strokeWidth={8} />
    <rect x={-44} y={-60} width={88} height={34} rx={4} fill={C.offWhite} stroke={C.ink} strokeWidth={4} />
    <line x1={-34} x2={34} y1={-43} y2={-43} stroke={C.ink} strokeWidth={4} />
    <rect x={44} y={-80} width={14} height={150} fill={C.gold} stroke={C.ink} strokeWidth={4} />
  </g>
);

export const Shot22: React.FC = () => {
  const f = useCurrentFrame();
  const g = 1440;
  const s = 0.82;
  const hip = g - HIP_HEIGHT * s;
  const ghost = { x: 270, y: hip };
  const now = { x: 760, y: hip };
  const mach = { x: 930, y: g - 60 - HIP_HEIGHT * 0.86 };
  const tr = wobble(f, 5, 4) * 6;
  const reveal = tw(f, [0, 8], [0, 1], easeOut);
  const journal = { x: now.x + 2, y: now.y - 150 * s };
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03}>
        <Stage>
          <Defs />
          <rect x={0} y={0} width={540} height={1920} fill="#2a1417" />
          <rect x={0} y={0} width={540} height={1920} fill="url(#bricks)" opacity={0.25} />
          <rect x={540} y={0} width={540} height={1920} fill="url(#bricks)" />
          <rect x={540} y={0} width={540} height={1920} fill={C.charcoal} opacity={0.3} />
          <ellipse cx={800} cy={900} rx={420} ry={620} fill={C.gold} opacity={0.12} filter="url(#softBlur)" />
          <rect x={0} y={g} width={1080} height={480} fill={C.floor} />
          <line x1={0} y1={g} x2={1080} y2={g} stroke={C.ink} strokeWidth={8} />
          {/* ghost of the old, terrified self */}
          <g opacity={0.38 * reveal}>
            <Victim
              x={ghost.x + tr}
              y={ghost.y}
              scale={s}
              tint="#9fb7c4"
              pose={stand({
                lean: -6,
                shrug: 16,
                arms: { l: { a: -150, b: -40 }, r: { a: 150, b: 40 } },
                eyes: { open: 1.4, brow: 'worry' },
                mouth: 'o',
                mouthOpen: 1,
              })}
            />
          </g>
          {/* Machiavelli slightly behind */}
          <Machiavelli x={mach.x} y={mach.y} scale={0.86} pose={{ arms: { l: { a: -6, b: 4 }, r: { a: 6, b: -4 } }, eyes: { dx: -9, open: 0.9 }, mouth: 'smirk' }} />
          {/* the new, calm self holding a trading journal */}
          <Victim
            x={now.x}
            y={now.y}
            scale={s}
            pose={stand({
              breath: Math.sin(f / 9) * 0.3,
              arms: { l: tgt({ x: journal.x - 44, y: journal.y + 30 }, now, s, -1), r: tgt({ x: journal.x + 44, y: journal.y + 30 }, now, s, 1) },
              eyes: { dx: -4, open: 0.95 },
              mouth: 'smile',
            })}
          />
          <Journal x={journal.x} y={journal.y} s={0.85} />
          <line x1={540} y1={0} x2={540} y2={1920} stroke={C.ink} strokeWidth={16} />
          <line x1={540} y1={0} x2={540} y2={1920} stroke={C.gold} strokeWidth={4} opacity={0.8} />
        </Stage>
      </Camera>
      <Caption text="نفس السوق" frame={f} start={2} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 23 — hero (back view)
export const Shot23: React.FC = () => {
  const f = useCurrentFrame();
  const g = 1700;
  const sx = 170;
  const sy = 520;
  const sw = 740;
  const sh = 760;
  const vs = 1.05;
  const ms = vs * 1.1;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.035} origin="50% 40%">
        <Stage>
          <Defs />
          <rect width={1080} height={g} fill="url(#bricks)" />
          <rect width={1080} height={g} fill={C.charcoal} opacity={0.3} />
          <ellipse cx={540} cy={900} rx={640} ry={700} fill={C.cyan} opacity={0.1} filter="url(#softBlur)" />
          <rect x={sx - 14} y={sy - 14} width={sw + 28} height={sh + 28} rx={28} fill="#0a0b0d" stroke={C.ink} strokeWidth={12} />
          <rect x={sx + 6} y={sy + 6} width={sw - 12} height={sh - 12} rx={18} fill="#0e1216" />
          <rect x={sx + 6} y={sy + 6} width={sw - 12} height={sh - 12} rx={18} fill="url(#grid)" />
          <Chart kind="mixed" reveal={tw(f, [0, 25], [12, 20], Easing.linear)} x={sx + 20} y={sy + 120} w={sw - 60} h={sh - 240} range={[94, 128]} candleW={26} gap={9} />
          <rect x={0} y={g} width={1080} height={1920 - g} fill={C.floor} />
          <line x1={0} y1={g} x2={1080} y2={g} stroke={C.ink} strokeWidth={8} />
          <Machiavelli x={330} y={g - HIP_HEIGHT * ms + 40} scale={ms} pose={{ facing: 'back', arms: { l: { a: -5, b: 3 }, r: { a: 5, b: -3 } }, breath: Math.sin(f / 10) * 0.3 }} />
          <Victim x={720} y={g - HIP_HEIGHT * vs + 40} scale={vs} pose={stand({ facing: 'back', breath: Math.sin(f / 10 + 1) * 0.3 })} />
        </Stage>
      </Camera>
      <Caption text="بس بعقل جديد" frame={f} start={2} accent={C.gold} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 24 — the loop
export const Shot24: React.FC = () => {
  const f = useCurrentFrame();
  const V = { x: VX, y: VHIP };
  const M = { x: 185, y: MHIP };
  const notif = keys(f, [0, 2, 5, 8], [0, 0, 1.08, 1], Easing.out(Easing.cubic));
  const rest = { x: V.x + 90, y: V.y + 40 };
  const hover = { x: BUY_CENTER.x - 40, y: BUY_CENTER.y - 44 };
  const reach = tw(f, [4, 11], [0, 1], Easing.inOut(Easing.cubic));
  const lower = tw(f, [16, 24], [0, 1], Easing.inOut(Easing.cubic));
  const lowered = { x: V.x + 70, y: V.y + 20 };
  const vHandT = lerpV(lerpV(rest, hover, reach), lowered, lower);
  const look = tw(f, [11, 15], [0, 1], Easing.inOut(Easing.cubic));
  const vPose = stand({
    lean: 4 * reach * (1 - lower),
    headTilt: -9 * look * (1 - lower * 0.6),
    arms: { l: REST_L, r: tgt(vHandT, V, VS) },
    eyes: { dx: 9 - 21 * look, dy: -2 * look },
    mouth: look > 0.5 ? 'flat' : 'smile',
    hands: { r: lower > 0.3 ? 'mitt' : 'point' },
  });
  // Machiavelli's hand rests on the victim's forearm and calmly lowers it
  const vSolve = solve(vPose);
  const forearm = toWorld(lerpV(vSolve.elbowR, vSolve.handR, 0.55), V, VS);
  const mRest = toWorld({ x: 110, y: 20 }, M, MS);
  const mReach = tw(f, [12, 17], [0, 1], Easing.inOut(Easing.cubic));
  const mRelease = tw(f, [24, 26], [0, 0.0]);
  const mHand = lerpV(mRest, { x: forearm.x, y: forearm.y - 16 }, mReach * (1 - mRelease));
  const mPose: Pose = {
    lean: 4 * mReach,
    headTilt: 6 * mReach,
    arms: { l: { a: -6, b: 4 }, r: tgt(mHand, M, MS, -1) },
    eyes: { dx: 8, dy: 4 * mReach, open: 0.9 },
    mouth: 'smirk',
  };
  const brand = tw(f, [8, 16], [0, 1]);
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.0}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal: 9.0 }}
            glow="green"
            glowAmt={0.6}
            buyState={reach > 0.6 && lower < 0.4 ? 'hover' : 'idle'}
            pct="+0.0%"
            pctColor={C.green}
            clockSec={0}
            shadows={
              <>
                <Machiavelli x={M.x - 110} y={M.y - 20} scale={MS * 1.05} silhouette pose={{ arms: { l: { a: -6, b: 4 }, r: { a: 6, b: -4 } } }} />
                <Victim x={V.x - 110} y={V.y - 20} scale={VS * 1.05} silhouette pose={stand()} />
              </>
            }
          />
          <Victim x={V.x} y={V.y} scale={VS} pose={vPose} />
          <Machiavelli x={M.x} y={M.y} scale={MS} pose={mPose} />
          <Notification scale={notif} opacity={Math.min(1, notif * 2)} />
        </Stage>
      </Camera>
      <HUD day={1} pct={0} frame={f} />
      <div style={{ position: 'absolute', left: 0, top: SAFE.top + 10, width: 1080, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: brand }}>
        <svg width={560} height={90} viewBox="-370 -45 560 90">
          <Logo x={-20} y={0} s={1} />
        </svg>
        <div
          dir="rtl"
          style={{ marginTop: 6, fontFamily: FONT, fontWeight: 800, fontSize: 30, color: C.offWhite, background: 'rgba(11,12,13,0.82)', padding: '2px 20px 6px', borderRadius: 12, border: '3px solid #3a3e44' }}
        >
          محتوى توعوي — ليس توصية شراء أو بيع
        </div>
      </div>
    </AbsoluteFill>
  );
};

export { GROUND, REST_R };
