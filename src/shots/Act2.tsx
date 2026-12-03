import React from 'react';
import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion';
import { C } from '../lib/theme';
import { easeOut, hash, keys, tw, wobble } from '../lib/anim';
import { Defs } from '../components/Defs';
import { Pose, Victim, chestWorld } from '../components/Rig';
import { BTN_EXIT, EXIT_CENTER, Room, RoomClips, SCREEN } from '../components/Room';
import { Camera, Caption, Flash, HUD, Stage } from '../components/Overlay';
import { Brain, Portfolio, Heart } from '../components/Infographics';
import { VHIP, VS, VX, beatFrom, lerpV, stand, tgt } from './common';
import { CalendarShot, VEXIT } from './Act1';
import { Chart } from '../components/Chart';

const V = { x: VX, y: VHIP };

// ---------------------------------------------------------------- SHOT 9 — montage
export const Shot09: React.FC = () => {
  const f = useCurrentFrame();
  const cut = f < 9 ? 0 : f < 18 ? 1 : 2;
  const lf = cut === 0 ? f : cut === 1 ? f - 9 : f - 18;
  const day = Math.min(6, 2 + Math.floor(f / 5));
  const pct = -tw(f, [0, 25], [16, 27], Easing.linear);
  let scene: React.ReactNode;
  if (cut === 0) {
    scene = (
      <Stage bg="#120d0e">
        <Defs />
        <rect width={1080} height={1920} fill="url(#grid)" />
        {[0, 1, 2, 3, 4].map((i) => {
          const y = 300 + i * 260 + lf * 34;
          const x = 180 + i * 170;
          return (
            <g key={i} filter="url(#glowRed)">
              <line x1={x} x2={x} y1={y - 120} y2={y + 520} stroke={C.red} strokeWidth={10} />
              <rect x={x - 55} y={y} width={110} height={420} rx={8} fill={C.red} stroke={C.ink} strokeWidth={10} />
            </g>
          );
        })}
      </Stage>
    );
  } else if (cut === 1) {
    scene = (
      <Camera frame={lf} dur={9} push={0.03} zoom={1.9} origin={`${SCREEN.x + SCREEN.w / 2}px ${SCREEN.y + 400}px`} tx={540 - (SCREEN.x + SCREEN.w / 2)} ty={1000 - (SCREEN.y + 400)}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room frame={f} chart={{ kind: 'fall', reveal: 13 + lf * 0.45 }} glow="red" glowAmt={1} alarm={1} pct={`${pct.toFixed(1).replace('-', '−')}%`} />
        </Stage>
      </Camera>
    );
  } else {
    const y = keys(lf, [0, 4, 8], [-900, 380, 430], Easing.in(Easing.quad));
    scene = (
      <Camera frame={lf} dur={8} push={0} shake={lf >= 4 ? 16 * (1 - (lf - 4) / 5) : 0}>
        <Stage bg="#0e0f11">
          <Defs />
          <rect width={1080} height={1920} fill="url(#grid)" />
          <g filter="url(#glowRed)">
            <line x1={540} x2={540} y1={y - 220} y2={y + 1300} stroke={C.red} strokeWidth={22} />
            <rect x={380} y={y} width={320} height={1100} rx={14} fill={C.red} stroke={C.ink} strokeWidth={14} />
          </g>
          {lf >= 4 && <rect x={0} y={1500} width={1080} height={30} fill={C.red} opacity={0.4 * (1 - (lf - 4) / 5)} />}
        </Stage>
      </Camera>
    );
  }
  return (
    <AbsoluteFill>
      {scene}
      <Flash frame={f} at={0} color={C.red} len={3} max={0.5} />
      <Flash frame={f} at={9} color={C.red} len={3} max={0.5} />
      <Flash frame={f} at={18} color="#fff" len={3} max={0.6} />
      <HUD day={day} pct={pct} frame={f} />
      <Caption text="كل يوم" frame={f} start={1} accent={C.red} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 10
export const Shot10: React.FC = () => {
  const f = useCurrentFrame();
  return <CalendarShot f={f} dur={13} title="اليوم 7" xs={tw(f, [1, 11], [0, 7], Easing.linear)} loss={tw(f, [0, 12], [0.3, 0.6])} depth={1.1} />;
};

// ---------------------------------------------------------------- SHOT 11
export const Shot11: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.04}>
        <Stage bg="#0f1215">
          <Defs />
          <rect width={1080} height={1920} fill="url(#grid)" />
          <Brain frame={f} red={tw(f, [2, 22], [0, 1], Easing.linear)} fear={tw(f, [6, 12], [0, 1])} />
        </Stage>
      </Camera>
      <Caption text="الخوف صاحي" frame={f} start={1} color={C.offWhite} accent={C.yellow} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 12
export const Shot12: React.FC = () => {
  const f = useCurrentFrame();
  const eyeDx = f < 6 ? 9 : f < 7 ? 3 : f < 14 ? 10 : f < 15 ? 15 : f < 20 ? 9 : 5;
  const twitch = (f >= 8 && f <= 9) || (f >= 16 && f <= 17) || f === 22;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={25} push={0.035} zoom={1.12} origin="45% 55%">
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal: tw(f, [0, 24], [14, 16.6], Easing.linear) }}
            glow="red"
            glowAmt={1}
            alarm={0.85}
            pct="−31.0%"
            calendarX={9}
            clockSec={20 + f / 30}
            shadows={<Victim x={V.x - 110} y={V.y - 20} scale={VS * 1.05} silhouette pose={stand()} />}
          />
          <Victim
            x={V.x}
            y={V.y}
            scale={VS}
            pose={stand({
              arms: { l: { a: -5, b: twitch ? 9 : 2 }, r: { a: 5, b: twitch ? -9 : -2 } },
              eyes: { dx: eyeDx, open: 1.15 },
              mouth: 'flat',
              hands: { l: twitch ? 'grip' : 'mitt', r: twitch ? 'mitt' : 'grip' },
            })}
          />
        </Stage>
      </Camera>
      <HUD day={9} pct={-31} frame={f} />
      <Caption text="القرار اتشل" frame={f} start={1} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 13
export const Shot13: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <CalendarShot f={f} dur={13} title="اليوم 30" xs={tw(f, [0, 9], [26, 30], Easing.linear)} loss={tw(f, [0, 11], [0.45, 1])} depth={tw(f, [0, 12], [1.2, 2.4])} shake={f > 6 ? 6 : 0} />
  );
};

// ---------------------------------------------------------------- SHOT 14
export const Shot14: React.FC = () => {
  const f = useCurrentFrame();
  const abs = 316 + f;
  const chest = chestWorld(stand(), V, VS);
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.035} zoom={1.55} origin={`${chest.x}px ${chest.y}px`} tx={540 - chest.x} ty={1000 - chest.y}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room frame={f} chart={{ kind: 'fall', reveal: 18 }} glow="red" glowAmt={1.25} alarm={0.7} hideScreenUI calendarX={30} />
          <rect width={1080} height={1920} fill={C.red} opacity={0.1} />
          <Victim
            x={V.x}
            y={V.y}
            scale={VS}
            xray={0.55}
            pose={stand({ eyes: { dx: 8, open: 0.9 }, mouth: 'flat' })}
            chest={
              <g>
                <Heart x={-14} y={-200} s={0.36} beat={beatFrom(abs) * 0.6} glow={false} />
                <Portfolio x={4} y={-100} s={0.95} cracks={tw(f, [3, 24], [0, 1], Easing.linear)} color={C.cyan} />
              </g>
            }
          />
        </Stage>
      </Camera>
      <Caption text="ساكت… بس بيتكسر" frame={f} start={2} size={96} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 15
export const Shot15: React.FC = () => {
  const f = useCurrentFrame();
  const s = 5.4;
  const bx = 540 - 56 * s;
  const by = 1010 - 40 * s;
  const bw = 112 * s;
  const bh = 84 * s;
  const level = tw(f, [0, 20], [0.05, 0.92], Easing.out(Easing.quad));
  const top = by + bh * (1 - level);
  const wave = Array.from({ length: 30 })
    .map((_, i) => `${bx + (i / 29) * bw},${top + Math.sin(i * 0.8 + f * 0.7) * 16}`)
    .join(' L ');
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03} shake={f < 10 ? 8 * (1 - f / 10) : 2}>
        <Stage bg="#121416">
          <Defs />
          <defs>
            <clipPath id="caseClip">
              <rect x={bx} y={by} width={bw} height={bh} rx={12 * s} />
            </clipPath>
          </defs>
          <rect width={1080} height={1920} fill="url(#grid)" />
          <g clipPath="url(#caseClip)">
            <rect x={bx} y={by} width={bw} height={bh} fill="#0f1d22" />
            <path d={`M ${bx} ${by + bh} L ${wave} L ${bx + bw} ${by + bh} Z`} fill={C.red} />
            {Array.from({ length: 14 }).map((_, i) => {
              const yy = by + 30 + hash(i) * (bh - 60);
              const len = 120 + hash(i + 5) * 220;
              const xx = ((hash(i + 9) * 1400 + f * (40 + hash(i) * 40)) % (bw + 600)) + bx - 300;
              return <line key={i} x1={xx} x2={xx + len} y1={yy} y2={yy} stroke={yy > top ? '#ff9a9a' : C.red} strokeWidth={10} strokeLinecap="round" opacity={0.85} />;
            })}
          </g>
          <Portfolio x={540} y={1010} s={s} color={f > 6 ? C.red : C.cyan} glow={f > 6 ? 'glowRed' : 'glowCyan'} fill="none" />
          {/* current arrows entering the portfolio */}
          {[0, 1, 2].map((i) => {
            const xx = ((f * 50 + i * 360) % 1080) - 100;
            return <path key={i} d={`M ${xx} 1540 l 80 0 l -24 -24 m 24 24 l -24 24`} stroke={C.red} strokeWidth={12} fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#glowRed)" />;
          })}
        </Stage>
      </Camera>
      <Flash frame={f} at={0} color={C.red} len={4} max={0.6} />
      <Caption text="الخسارة كبرت" frame={f} start={1} accent={C.red} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 16
export const Shot16: React.FC = () => {
  const f = useCurrentFrame();
  const P0 = VEXIT;
  const up = { x: P0.x + 210, y: P0.y - 470 };
  const hit = { x: EXIT_CENTER.x - 4, y: BTN_EXIT.y - 6 };
  const raise = tw(f, [0, 4], [0, 1], easeOut);
  const slam = tw(f, [4, 7], [0, 1], Easing.in(Easing.quad));
  const fc = tw(f, [9, 25], [0, 1], Easing.linear);
  const drop = Math.max(0, fc - 0.35) / 0.65;
  const fall = drop * drop * 520;
  const off = f >= 12;
  const flail = off ? wobble(f, 6, 3) : 0;
  const rest = { x: P0.x + 70, y: P0.y + 30 };
  const hand = slam > 0 ? lerpV(up, hit, slam) : lerpV(rest, up, raise);
  const P = { x: P0.x - (off ? tw(f, [12, 25], [0, 40]) : 0), y: P0.y + fall + (off ? -tw(f, [12, 16], [0, 30], easeOut) : 0) };
  const pose: Pose = off
    ? stand({
        lean: -14 + flail * 16,
        arms: { l: { a: -150 + flail * 25, b: -20 }, r: { a: 140 - flail * 25, b: 25 } },
        legs: { l: { a: -18 + flail * 10, b: 20 }, r: { a: 22 - flail * 10, b: -25 } },
        eyes: { open: 1.4, dy: 4 },
        mouth: 'o',
        mouthOpen: 1,
      })
    : stand({
        lean: tw(f, [0, 7], [0, 8]),
        arms: { l: { a: -12, b: 4 }, r: tgt(hand, P, VS) },
        eyes: { dx: 10, dy: 6, open: 1.2, brow: 'focus' },
        mouth: 'grit',
        hands: { r: 'grip' },
      });
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03} zoom={1.18} origin="700px 1150px" shake={f >= 7 && f < 14 ? 12 : fc > 0.3 ? 6 : 0}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal: tw(f, [0, 25], [22, 24.6]) }}
            glow="red"
            glowAmt={1.3}
            alarm={1}
            exitState={f >= 7 ? 'pressed' : 'hover'}
            exitGlow={1}
            pct="−48.0%"
            calendarX={30}
            clockSec={40}
            floorCandle={fc}
          />
          <Victim x={P.x} y={P.y} scale={VS} pose={pose} />
        </Stage>
      </Camera>
      <Flash frame={f} at={7} color={C.red} len={5} max={0.75} />
      <HUD day={30} pct={-48} frame={f} />
      <Caption text="قرار متأخر" frame={f} start={9} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 17
export const Shot17: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <CalendarShot f={f} dur={13} title="آخر خطوة" xs={30} loss={1} depth={tw(f, [0, 10], [2.4, 4.2], Easing.in(Easing.quad))} tear={tw(f, [3, 11], [0, 1])} shake={10} sway={3} />
  );
};

// ---------------------------------------------------------------- CLIFF (18–20)
export const LEDGE_Y = 1150;
export const LEDGE_X = 620;
export const VS2 = 0.75;
export const MS2 = 0.825;

export const Cliff: React.FC<{ frame: number; shadow?: React.ReactNode; alarm?: number; children?: React.ReactNode; calm?: number }> = ({ frame, shadow, alarm = 1, children, calm = 0 }) => {
  const pulse = alarm * (0.55 + 0.45 * Math.sin(frame * 0.5));
  return (
    <g>
      <defs>
        <clipPath id="cliffWall">
          <rect x={0} y={0} width={1080} height={LEDGE_Y} />
        </clipPath>
      </defs>
      <rect width={1080} height={1920} fill="url(#abyss)" />
      {/* far candles in the abyss */}
      {Array.from({ length: 9 }).map((_, i) => {
        const x = 80 + i * 120;
        const y = LEDGE_Y + 150 + hash(i) * 420 - frame * (1 + hash(i + 2)) * 3;
        const h = 160 + hash(i + 4) * 300;
        return (
          <g key={i} opacity={0.18 + hash(i + 8) * 0.15}>
            <line x1={x} x2={x} y1={y - 60} y2={y + h + 60} stroke={C.red} strokeWidth={6} />
            <rect x={x - 26} y={y} width={52} height={h} fill={C.red} />
          </g>
        );
      })}
      {/* wall above the ledge */}
      <rect x={0} y={0} width={1080} height={LEDGE_Y} fill="url(#bricks)" />
      <rect x={0} y={0} width={1080} height={LEDGE_Y} fill={C.charcoal} opacity={0.35} />
      <ellipse cx={300} cy={500} rx={600} ry={520} fill={C.red} opacity={0.14 * pulse * (1 - calm)} filter="url(#softBlur)" />
      <ellipse cx={300} cy={700} rx={600} ry={520} fill={C.gold} opacity={0.12 * calm} filter="url(#softBlur)" />
      <g clipPath="url(#cliffWall)">{shadow}</g>
      <path d="M -20 300 L 1010 300 L 1010 1100" stroke={C.ink} strokeWidth={38} fill="none" />
      <path d="M -20 300 L 1010 300 L 1010 1100" stroke="#3b4046" strokeWidth={26} fill="none" />
      <g transform="translate(150 392)">
        <rect x={-40} y={18} width={80} height={16} rx={4} fill="#2f3338" stroke={C.ink} strokeWidth={7} />
        <path d="M -32 20 A 32 34 0 0 1 32 20 Z" fill={C.red} stroke={C.ink} strokeWidth={7} />
        <circle r={24} cy={4} fill={C.red} opacity={pulse * (1 - calm)} filter="url(#glowRed)" />
      </g>
      {/* the abyss opening below the right part of the wall */}
      <rect x={LEDGE_X} y={LEDGE_Y} width={1080 - LEDGE_X} height={1920 - LEDGE_Y} fill="url(#abyss)" />
      {/* giant red candle under the remaining floor */}
      <line x1={330} x2={330} y1={LEDGE_Y + 700} y2={1960} stroke={C.red} strokeWidth={22} />
      <rect x={40} y={LEDGE_Y + 30} width={LEDGE_X - 60} height={900} fill={C.red} stroke={C.ink} strokeWidth={12} />
      <rect x={40} y={LEDGE_Y + 30} width={LEDGE_X - 60} height={900} fill="#000" opacity={0.15} />
      {/* solid concrete slab = the ledge */}
      <rect x={-20} y={LEDGE_Y} width={LEDGE_X + 20} height={44} fill="#3a3e44" stroke={C.ink} strokeWidth={10} />
      <rect x={-20} y={LEDGE_Y + 4} width={LEDGE_X + 16} height={8} fill="#575d65" />
      {children}
    </g>
  );
};

/** hanging victim pose; `slipR` 0..1 the right hand slides off, `holdL` keeps the left hand on the ledge */
export const hangingVictim = (f: number, opts: { slipR: number; lHand?: { x: number; y: number }; drop?: number }) => {
  const sway = Math.sin(f / 7) * 8;
  const hip = { x: LEDGE_X + 58 + sway, y: LEDGE_Y + 6 + (304 + 266) * VS2 + (opts.drop ?? 0) };
  const lHand = opts.lHand ?? { x: LEDGE_X - 14, y: LEDGE_Y + 8 };
  const rHold = { x: LEDGE_X + 2, y: LEDGE_Y + 10 };
  const rFlail = { x: LEDGE_X + 170 + wobble(f, 3, 2) * 30, y: LEDGE_Y + 70 + wobble(f, 9, 2) * 40 };
  const rHand = lerpV(rHold, rFlail, opts.slipR);
  const pose: Pose = {
    lean: sway * -0.3,
    arms: { l: tgt(lHand, hip, VS2, 1), r: tgt(rHand, hip, VS2, -1) },
    legs: { l: { a: -6 + Math.sin(f / 5) * 8, b: 10 }, r: { a: 8 - Math.sin(f / 5 + 1) * 8, b: -6 } },
    eyes: { dy: -6, open: 1.3, brow: 'worry' },
    mouth: 'o',
    mouthOpen: 0.5 + 0.5 * Math.abs(Math.sin(f / 4)),
    breath: Math.sin(f / 4),
    hands: { l: 'grip', r: opts.slipR > 0.5 ? 'mitt' : 'grip' },
  };
  return { hip, pose };
};

export const Shot18: React.FC = () => {
  const f = useCurrentFrame();
  const slip = keys(f, [0, 8, 12, 14], [0, 0.15, 0.3, 1], Easing.inOut(Easing.quad));
  const { hip, pose } = hangingVictim(f, { slipR: slip, drop: f >= 14 ? tw(f, [14, 17], [0, 14], easeOut) : 0 });
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.04} origin="60% 60%">
        <Stage>
          <Defs />
          <Cliff frame={f}>
            {Array.from({ length: 7 }).map((_, i) => {
              const t0 = i * 3.5;
              const t = f - t0;
              if (t < 0) return null;
              const x = LEDGE_X - 30 + hash(i) * 60 + t * (hash(i + 3) - 0.3) * 4;
              const y = LEDGE_Y + 20 + t * t * 2.2;
              const r = 6 + hash(i + 1) * 10;
              return <rect key={i} x={x} y={y} width={r} height={r} fill={i % 2 ? '#3a3e44' : C.red} stroke={C.ink} strokeWidth={3} transform={`rotate(${t * 20} ${x} ${y})`} />;
            })}
            <Victim x={hip.x} y={hip.y} scale={VS2} pose={pose} />
          </Cliff>
        </Stage>
      </Camera>
      <Caption text="من غير خطة" frame={f} start={2} />
    </AbsoluteFill>
  );
};

export { Chart };
