import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { C } from '../lib/theme';
import { Easing } from 'remotion';
import { easeOut, easeOutBack, keys, tw, wobble } from '../lib/anim';
import { Defs } from '../components/Defs';
import { Victim, chestWorld } from '../components/Rig';
import { BUY_CENTER, EXIT_CENTER, Room, RoomClips, BTN_EXIT } from '../components/Room';
import { Camera, Caption, Flash, HUD, Label, Notification, Stage } from '../components/Overlay';
import { CalendarPage, Heart, Portfolio, Vessel } from '../components/Infographics';
import { REST_L, REST_R, VHIP, VS, VX, beatFrom, lerpV, stand, tgt } from './common';

const V = { x: VX, y: VHIP };

// ---------------------------------------------------------------- SHOT 1
export const Shot01: React.FC = () => {
  const f = useCurrentFrame();
  const reveal = keys(f, [0, 3, 15], [9.0, 9.02, 10.0], Easing.in(Easing.quad));
  // hand: rest -> anticipation (pull back) -> strike BUY ALL -> recoil
  const rest = { x: V.x + 90, y: V.y + 40 };
  const back = { x: V.x + 150, y: V.y - 190 };
  const press = BUY_CENTER;
  const hand =
    f < 10 ? rest : f < 15 ? lerpV(rest, back, tw(f, [10, 15], [0, 1], easeOut)) : f < 19 ? lerpV(back, press, tw(f, [15, 18], [0, 1], Easing.in(Easing.quad))) : lerpV(press, { x: press.x - 40, y: press.y - 50 }, tw(f, [21, 31], [0, 1]));
  const pressed = f >= 18 && f < 24;
  const notifScale = keys(f, [0, 3, 6, 9], [1, 1.07, 0.98, 1]);
  const lean = tw(f, [0, 14], [0, 5]) + tw(f, [15, 19], [0, 6]);
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={32} push={0.02}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal }}
            glow="green"
            glowAmt={0.6 + tw(f, [5, 15], [0, 0.6])}
            buyState={pressed ? 'pressed' : f >= 12 && f < 18 ? 'hover' : 'idle'}
            pct={f < 8 ? '+0.0%' : `+${tw(f, [8, 15], [0, 18]).toFixed(1)}%`}
            pctColor={C.green}
            clockSec={f / 30}
            shadows={<Victim x={V.x - 110} y={V.y - 20} scale={VS * 1.05} silhouette pose={stand({ lean })} />}
          />
          <Victim
            x={V.x}
            y={V.y}
            scale={VS}
            pose={stand({
              lean,
              arms: { l: REST_L, r: tgt(hand, V, VS) },
              eyes: { dx: 9, open: f > 16 && f < 26 ? 1.25 : 1 },
              mouth: f > 18 ? 'open' : 'smile',
              mouthOpen: tw(f, [18, 22], [0, 0.9]),
              hands: { r: f > 12 ? 'point' : 'mitt' },
              breath: Math.sin(f / 6) * 0.4,
            })}
          />
          <Notification scale={notifScale} />
        </Stage>
      </Camera>
      <Flash frame={f} at={18} color={C.green} len={4} max={0.55} />
      <HUD day={1} pct={0} frame={f} />
      <Caption text="دخل بكل السيولة" frame={f} start={9} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 2
export const Shot02: React.FC = () => {
  const f = useCurrentFrame();
  const abs = 32 + f;
  const xr = tw(f, [0, 6], [0.2, 1]);
  const beat = beatFrom(abs);
  const chest = chestWorld(stand(), V, VS);
  const warn = f >= 17 ? (f - 17) / 9 : -1;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.04} zoom={2.35} origin={`${chest.x}px ${chest.y}px`} tx={540 - chest.x} ty={1040 - chest.y}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room frame={f} chart={{ kind: 'fall', reveal: 10.0 }} glow="green" glowAmt={0.9} />
          <rect x={0} y={0} width={1080} height={1920} fill={C.charcoal} opacity={0.55 * xr} />
          <Victim
            x={V.x}
            y={V.y}
            scale={VS}
            xray={xr}
            pose={stand({ eyes: { dx: 7 }, mouth: 'smile', breath: Math.sin(f / 4) * 0.6 })}
            chest={
              <g>
                {/* ECG line that becomes the price line in the next shot (match cut) */}
                <Heart x={-14} y={-196} s={0.5} beat={beat} />
                <Portfolio x={10} y={-70} s={0.42} />
                {warn >= 0 && (
                  <circle cx={-14} cy={-196} r={40 + warn * 120} fill="none" stroke={C.red} strokeWidth={8 * (1 - warn) + 1} opacity={1 - warn} filter="url(#glowRed)" />
                )}
              </g>
            }
          />
        </Stage>
      </Camera>
      <Caption text="قالوله مضمون" frame={f} start={2} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 3
export const Shot03: React.FC = () => {
  const f = useCurrentFrame();
  const hitF = 6;
  const candleY = keys(f, [0, hitF, 26], [-700, 640, 900], Easing.in(Easing.quad));
  const after = Math.max(0, f - hitF);
  const lineY = 1040;
  const pts: string[] = [];
  for (let x = 0; x <= 1080; x += 12) {
    const ecg = Math.abs(((x + f * 18) % 360) - 180) < 14 ? -60 * Math.sin((((x + f * 18) % 360) - 166) / 28 * Math.PI) : 0;
    const drop = x > 560 ? Math.min(1, after / 8) * (x - 560) * 0.9 : 0;
    pts.push(`${x},${lineY + ecg * (x < 540 ? 1 : 1 - Math.min(1, after / 6)) + drop}`);
  }
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03} shake={f >= hitF && f < hitF + 10 ? 14 * (1 - (f - hitF) / 10) : 0}>
        <Stage bg="#101316">
          <Defs />
          <rect width={1080} height={1920} fill="url(#grid)" />
          <rect width={1080} height={1920} fill="url(#grid)" transform="scale(2)" opacity={0.6} />
          {/* medical frame ticks */}
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={i} x1={60 + i * 88} x2={60 + i * 88} y1={1560} y2={1590} stroke={C.cyan} strokeWidth={4} opacity={0.5} />
          ))}
          <polyline points={pts.join(' ')} fill="none" stroke={C.cyan} strokeWidth={12} strokeLinejoin="round" filter="url(#glowCyan)" />
          {/* the red candle */}
          <g transform={`translate(560 ${candleY})`} filter="url(#glowRed)">
            <line x1={0} y1={-260} x2={0} y2={560} stroke={C.red} strokeWidth={14} />
            <rect x={-70} y={-180} width={140} height={680} rx={10} fill={C.red} stroke={C.ink} strokeWidth={12} />
          </g>
          {f >= hitF && (
            <g>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const a = (i / 8) * Math.PI * 2;
                const r = 40 + after * 22;
                return <line key={i} x1={560 + Math.cos(a) * r} y1={lineY + Math.sin(a) * r} x2={560 + Math.cos(a) * (r + 40)} y2={lineY + Math.sin(a) * (r + 40)} stroke={C.red} strokeWidth={10} strokeLinecap="round" opacity={Math.max(0, 1 - after / 12)} />;
              })}
            </g>
          )}
        </Stage>
      </Camera>
      <Flash frame={f} at={hitF} color={C.red} len={4} max={0.6} />
      <Caption text="أول نزلة" frame={f} start={hitF} accent={C.red} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 4
export const Shot04: React.FC = () => {
  const f = useCurrentFrame();
  const abs = 84 + f;
  const beat = beatFrom(abs);
  const chestW = chestWorld(stand(), V, VS);
  const grab = tw(f, [0, 5], [0, 1], easeOutBack);
  const tremble = wobble(f, 2, 3) * 3;
  const handL = lerpV({ x: V.x - 70, y: V.y + 40 }, { x: chestW.x + 8, y: chestW.y - 10 }, grab);
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={25} push={0.03} zoom={1.12} origin="50% 55%" shake={beat * 4}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal: tw(f, [0, 20], [10.05, 11.0]) }}
            glow="red"
            glowAmt={0.9}
            alarm={0.5}
            pct={`−${tw(f, [0, 20], [3, 9]).toFixed(1)}%`}
            clockSec={3 + f / 30}
            shadows={<Victim x={V.x - 110} y={V.y - 20} scale={VS * 1.05} silhouette pose={stand({ lean: -4 })} />}
          />
          <Victim
            x={V.x + tremble}
            y={V.y}
            scale={VS}
            pose={stand({
              lean: -4 + tw(f, [0, 5], [0, -3]),
              shrug: 8 + beat * 6,
              arms: { l: tgt(handL, V, VS, -1), r: { a: 14, b: 6 } },
              eyes: { dx: 11, dy: 2, open: 1.3, brow: 'worry' },
              mouth: 'o',
              mouthOpen: 0.3 + beat * 0.4,
              hands: { l: 'grip' },
              breath: beat,
            })}
            chest={<Heart x={-14} y={-196} s={0.8 + beat * 0.1} beat={beat} />}
          />
        </Stage>
      </Camera>
      <HUD day={1} pct={-tw(f, [0, 20], [3, 9])} frame={f} />
      <Caption text="القلب جري" frame={f} start={1} accent={C.red} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 5
export const Shot05: React.FC = () => {
  const f = useCurrentFrame();
  const sq = tw(f, [0, 22], [0, 1], Easing.inOut(Easing.quad));
  const half = 330 - sq * 220;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03}>
        <Stage>
          <Defs />
          <Vessel frame={f} squeeze={sq} />
        </Stage>
        <Label text="المحفظة" x={540} y={1000 - half - 150} size={46} bg={C.offWhite} />
      </Camera>
      <Caption text="السيولة بتتعصر" frame={f} start={1} accent={C.red} />
    </AbsoluteFill>
  );
};
// ---------------------------------------------------------------- SHOT 6
export const CalendarShot: React.FC<{
  f: number;
  dur: number;
  title: string;
  xs: number;
  loss: number;
  depth: number;
  tear?: number;
  shake?: number;
  sway?: number;
}> = ({ f, dur, title, xs, loss, depth, tear = 0, shake = 0, sway = 1 }) => {
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={dur} push={0.035} shake={shake}>
        <Stage>
          <Defs />
          <rect width={1080} height={1920} fill="url(#bricks)" />
          <rect width={1080} height={1920} fill={C.charcoal} opacity={0.4} />
          <ellipse cx={540} cy={960} rx={620} ry={760} fill={C.red} opacity={0.08} filter="url(#softBlur)" />
          <g transform={`rotate(${Math.sin(f / 7) * 0.8 * sway} 540 460)`}>
            <CalendarPage title={title} xs={xs} loss={loss} lossDepth={depth} tear={tear} />
          </g>
        </Stage>
      </Camera>
    </AbsoluteFill>
  );
};

export const Shot06: React.FC = () => {
  const f = useCurrentFrame();
  return <CalendarShot f={f} dur={26} title="اليوم 1" xs={tw(f, [4, 12], [0, 1], Easing.linear)} loss={tw(f, [8, 25], [0, 1], Easing.linear)} depth={0.6} />;
};

// ---------------------------------------------------------------- SHOT 7
/** Victim stands closer to the screen for the EXIT beats (shots 7 and 16). */
export const VEXIT = { x: 690, y: VHIP };
export const Shot07: React.FC = () => {
  const f = useCurrentFrame();
  const P = VEXIT;
  const rest = { x: P.x + 70, y: P.y + 30 };
  // fingertip stops ~1 cm (15px) above the button: hand anchor kept above the top edge
  const stop = { x: EXIT_CENTER.x - 8, y: BTN_EXIT.y - 58 };
  const reach = keys(f, [0, 9, 10.5], [0, 1.03, 1], Easing.out(Easing.cubic));
  const withdraw = tw(f, [14, 24], [0, 1], Easing.inOut(Easing.cubic));
  const near = lerpV(rest, stop, reach);
  const hand = lerpV(near, { x: P.x + 20, y: P.y - 170 }, withdraw);
  const tremble = f > 9 && f < 15 ? wobble(f, 4, 4) * 3 : 0;
  const talk = f >= 12 && f <= 22 ? Math.abs(Math.sin((f - 12) * 0.9)) : 0;
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.03} zoom={1.55} origin="760px 900px" tx={0} ty={60}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room
            frame={f}
            chart={{ kind: 'fall', reveal: tw(f, [0, 25], [12.0, 12.8]) }}
            glow="red"
            glowAmt={0.85}
            alarm={0.6}
            exitState={f < 9 ? 'idle' : 'hover'}
            exitGlow={0.5 + 0.5 * Math.sin(f * 0.8)}
            pct="−12.4%"
            clockSec={6 + f / 30}
          />
          <Victim
            x={P.x}
            y={P.y}
            scale={VS}
            pose={stand({
              lean: tw(f, [0, 9], [0, 7]) - tw(f, [14, 24], [0, 9]),
              headTilt: f >= 13 && f <= 22 ? Math.sin((f - 13) * 0.9) * 7 : 0,
              arms: { l: { a: -10, b: 4 }, r: tgt({ x: hand.x + tremble, y: hand.y }, P, VS, 1) },
              eyes: { dx: 10, dy: 6, open: 1.2, brow: 'worry' },
              mouth: talk > 0 ? 'open' : 'wobble',
              mouthOpen: talk * 0.7,
              hands: { r: withdraw > 0.6 ? 'grip' : 'point' },
            })}
          />
        </Stage>
      </Camera>
      <HUD day={1} pct={-12.4} frame={f} />
      <Caption text="مش هبيع" frame={f} start={12} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- SHOT 8
export const Shot08: React.FC = () => {
  const f = useCurrentFrame();
  const br = Math.sin((f / 26) * Math.PI * 2 - Math.PI / 2); // one forced breath
  const shake = wobble(f, 8, 5) * 5;
  const head = { x: V.x, y: V.y - 470 };
  return (
    <AbsoluteFill>
      <Camera frame={f} dur={26} push={0.04} zoom={1.9} origin={`${head.x}px ${head.y}px`} tx={540 - head.x} ty={1030 - head.y}>
        <Stage>
          <Defs />
          <RoomClips />
          <Room frame={f} chart={{ kind: 'fall', reveal: 13 }} glow="red" glowAmt={0.7} alarm={0.4} clockSec={10 + Math.floor(f / 15)} hideScreenUI />
          <Victim
            x={V.x + shake * 0.4}
            y={V.y}
            scale={VS}
            pose={stand({
              breath: br * 1.4,
              shrug: 10 + br * 14 + shake,
              lean: shake * 0.3,
              arms: { l: { a: -16 - br * 4, b: 18 }, r: { a: 16 + br * 4, b: -18 } },
              eyes: { open: br > 0.3 ? 0.15 : 0.8, dx: 2, brow: 'worry' },
              mouth: br > 0 ? 'o' : 'flat',
              mouthOpen: Math.max(0, br) * 0.6,
              hands: { l: 'grip', r: 'grip' },
            })}
          />
        </Stage>
      </Camera>
      <HUD day={1} pct={-14.1} frame={f} />
      <Caption text="هترجع" frame={f} start={2} />
    </AbsoluteFill>
  );
};
