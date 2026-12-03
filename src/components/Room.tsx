import React from 'react';
import { C, FONT } from '../lib/theme';
import { Chart, SERIES, SeriesKind } from './Chart';

export const GROUND = 1450;
export const SCREEN = { x: 500, y: 400, w: 460, h: 860 };
export const BTN_BUY = { x: 536, y: 1010, w: 186, h: 74 };
export const BTN_EXIT = { x: 740, y: 1010, w: 186, h: 74 };
export const BUY_CENTER = { x: BTN_BUY.x + BTN_BUY.w / 2, y: BTN_BUY.y + BTN_BUY.h / 2 };
export const EXIT_CENTER = { x: BTN_EXIT.x + BTN_EXIT.w / 2, y: BTN_EXIT.y + BTN_EXIT.h / 2 };
export const NOTIF = { x: 524, y: 432, w: 412, h: 118 };

export type Glow = 'green' | 'cyan' | 'red' | 'gold';
const glowCol: Record<Glow, string> = { green: C.green, cyan: C.cyan, red: C.red, gold: C.gold };

export interface RoomProps {
  frame: number;
  chart: { kind: SeriesKind; reveal: number };
  glow?: Glow;
  glowAmt?: number;
  alarm?: number; // red emergency light 0..1
  buyState?: 'idle' | 'hover' | 'pressed';
  exitState?: 'idle' | 'hover' | 'pressed';
  exitGlow?: number;
  calendarX?: number; // number of red X on the wall calendar
  clockSec?: number;
  pct?: string; // percentage on screen header
  pctColor?: string;
  floorCandle?: number; // 0..1 floor turns into a falling red candle
  shadows?: React.ReactNode; // silhouettes cast on the wall
  hideScreenUI?: boolean;
}

const Pipe: React.FC<{ d: string; w?: number }> = ({ d, w = 26 }) => (
  <>
    <path d={d} stroke={C.ink} strokeWidth={w + 12} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke="#3b4046" strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke="#59606a" strokeWidth={w * 0.22} fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(-4 -5)" />
  </>
);

export const Clock: React.FC<{ x: number; y: number; r: number; sec: number }> = ({ x, y, r, sec }) => {
  const sa = (sec / 60) * 360;
  const ma = 300 + sec * 0.1;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.offWhite} stroke={C.ink} strokeWidth={9} />
      {Array.from({ length: 12 }).map((_, i) => (
        <line key={i} x1={0} y1={-r + 8} x2={0} y2={-r + (i % 3 === 0 ? 20 : 14)} stroke={C.ink} strokeWidth={i % 3 === 0 ? 5 : 3} transform={`rotate(${i * 30})`} />
      ))}
      <line x1={0} y1={0} x2={0} y2={-r * 0.5} stroke={C.ink} strokeWidth={6} strokeLinecap="round" transform={`rotate(${ma})`} />
      <line x1={0} y1={6} x2={0} y2={-r * 0.78} stroke={C.red} strokeWidth={3} strokeLinecap="round" transform={`rotate(${sa})`} />
      <circle r={5} fill={C.ink} />
    </g>
  );
};

export const WallCalendar: React.FC<{ x: number; y: number; xs: number }> = ({ x, y, xs }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x={0} y={0} width={190} height={220} rx={6} fill={C.offWhite} stroke={C.ink} strokeWidth={8} />
    <rect x={0} y={0} width={190} height={48} rx={6} fill={C.burgundy} stroke={C.ink} strokeWidth={8} />
    <circle cx={95} cy={-6} r={9} fill={C.red} stroke={C.ink} strokeWidth={5} />
    {Array.from({ length: 30 }).map((_, i) => {
      const cx = 22 + (i % 6) * 29;
      const cy = 72 + Math.floor(i / 6) * 30;
      return (
        <g key={i}>
          <rect x={cx - 10} y={cy - 10} width={20} height={20} fill="none" stroke="#bdb6a4" strokeWidth={2} />
          {i < xs && <path d={`M ${cx - 9} ${cy - 9} L ${cx + 9} ${cy + 9} M ${cx + 9} ${cy - 9} L ${cx - 9} ${cy + 9}`} stroke={C.red} strokeWidth={5} strokeLinecap="round" />}
        </g>
      );
    })}
  </g>
);

export const EmergencyLight: React.FC<{ x: number; y: number; on: number }> = ({ x, y, on }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x={-40} y={18} width={80} height={16} rx={4} fill="#2f3338" stroke={C.ink} strokeWidth={7} />
    <path d="M -32 20 A 32 34 0 0 1 32 20 Z" fill={on > 0.05 ? C.red : C.burgundy} stroke={C.ink} strokeWidth={7} />
    <path d="M -22 18 L -22 -6 M 0 18 L 0 -14 M 22 18 L 22 -6" stroke={C.ink} strokeWidth={4} />
    {on > 0.05 && <circle r={24} cy={4} fill={C.red} opacity={on} filter="url(#glowRed)" />}
  </g>
);

export const Button: React.FC<{ b: { x: number; y: number; w: number; h: number }; label: string; color: string; state: 'idle' | 'hover' | 'pressed'; glow?: number }> = ({
  b,
  label,
  color,
  state,
  glow = 0,
}) => {
  const press = state === 'pressed' ? 6 : 0;
  return (
    <g>
      <rect x={b.x} y={b.y + 8} width={b.w} height={b.h} rx={16} fill={C.ink} />
      <g transform={`translate(0 ${press})`} filter={glow > 0.01 || state !== 'idle' ? `url(#${color === C.red ? 'glowRed' : 'glowGreen'})` : undefined}>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={16} fill={color} stroke={C.ink} strokeWidth={7} opacity={state === 'idle' ? 0.88 : 1} />
        <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 14} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={38} fill={C.ink} direction="ltr">
          {label}
        </text>
      </g>
    </g>
  );
};

export const Room: React.FC<RoomProps> = ({
  frame,
  chart,
  glow = 'cyan',
  glowAmt = 0.6,
  alarm = 0,
  buyState = 'idle',
  exitState = 'idle',
  exitGlow = 0,
  calendarX = 0,
  clockSec = 0,
  pct,
  pctColor = C.red,
  floorCandle = 0,
  shadows,
  hideScreenUI,
}) => {
  const gc = glowCol[glow];
  const alarmPulse = alarm * (0.55 + 0.45 * Math.sin(frame * 0.5));
  const s = SCREEN;
  const visible = 15;
  const from = Math.max(0, Math.floor(chart.reveal) - visible + 1);
  const data = SERIES[chart.kind];
  const last = Math.min(data.length - 1, Math.floor(chart.reveal));
  const win = data.slice(from, last + 1);
  const wlo = Math.min(...win.map((d) => d.l));
  const whi = Math.max(...win.map((d) => d.h));
  const pad = Math.max(4, (whi - wlo) * 0.12);
  const range: [number, number] = [wlo - pad, whi + pad];
  return (
    <g>
      {/* wall */}
      <rect x={0} y={0} width={1080} height={GROUND} fill="url(#bricks)" />
      <rect x={0} y={0} width={1080} height={GROUND} fill={C.charcoal} opacity={0.35} />
      {/* light from the screen */}
      <ellipse cx={s.x + s.w / 2} cy={s.y + s.h / 2} rx={620} ry={760} fill={gc} opacity={0.1 * glowAmt} filter="url(#softBlur)" />
      <ellipse cx={s.x + s.w / 2} cy={s.y + s.h / 2} rx={360} ry={560} fill={gc} opacity={0.13 * glowAmt} filter="url(#softBlur)" />
      {alarm > 0 && <ellipse cx={140} cy={400} rx={520} ry={460} fill={C.red} opacity={0.22 * alarmPulse} filter="url(#softBlur)" />}
      {/* cast shadows on the wall */}
      <g clipPath="url(#wallClip)">{shadows}</g>
      {/* pipes and cables */}
      <Pipe d="M -20 300 L 1010 300 L 1010 1480" />
      <Pipe d="M -20 1380 L 160 1380 L 160 1480" w={18} />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M ${s.x + 90 + i * 140} ${s.y} C ${s.x + 90 + i * 140} ${s.y - 60}, ${s.x + 60 + i * 150} ${330}, ${s.x + 40 + i * 170} 312`} stroke={C.ink} strokeWidth={9} fill="none" />
      ))}
      <path d={`M ${s.x + s.w} ${s.y + 180} C 990 ${s.y + 220}, 1000 ${s.y + 160}, 1000 ${s.y + 100}`} stroke={C.ink} strokeWidth={9} fill="none" />
      <EmergencyLight x={150} y={392} on={alarmPulse} />
      <Clock x={300} y={470} r={52} sec={clockSec} />
      <WallCalendar x={70} y={640} xs={calendarX} />
      {/* trading screen */}
      <rect x={s.x - 10} y={s.y - 10} width={s.w + 20} height={s.h + 20} rx={24} fill="#0a0b0d" stroke={C.ink} strokeWidth={10} />
      <rect x={s.x + 8} y={s.y + 8} width={s.w - 16} height={s.h - 16} rx={14} fill="#0e1216" />
      <rect x={s.x + 8} y={s.y + 8} width={s.w - 16} height={s.h - 16} rx={14} fill="url(#grid)" />
      <rect x={s.x + 8} y={s.y + 8} width={s.w - 16} height={s.h - 16} rx={14} fill={gc} opacity={0.06 * glowAmt} />
      {!hideScreenUI && (
        <>
          <text x={s.x + s.w - 30} y={s.y + 140} textAnchor="end" fontFamily={FONT} fontWeight={800} fontSize={24} fill="#7d8792">
            السهم
          </text>
          {pct && (
            <text x={s.x + 34} y={s.y + 140} textAnchor="start" fontFamily={FONT} fontWeight={900} fontSize={34} fill={pctColor} direction="ltr">
              {pct}
            </text>
          )}
        </>
      )}
      <g clipPath="url(#screenClip)">
        <Chart kind={chart.kind} reveal={chart.reveal} x={s.x + 14} y={s.y + 180} w={s.w - 40} h={400} range={range} candleW={20} gap={7} from={from} />
      </g>
      {!hideScreenUI && (
        <>
          <Button b={BTN_BUY} label="BUY ALL" color={C.green} state={buyState} />
          <Button b={BTN_EXIT} label="EXIT" color={C.red} state={exitState} glow={exitGlow} />
        </>
      )}
      {/* volume bars (decorative) */}
      {Array.from({ length: 15 }).map((_, i) => {
        const idx = from + i;
        if (idx > Math.floor(chart.reveal) || idx >= data.length) return null;
        const d = data[idx];
        const hgt = 20 + Math.min(110, Math.abs(d.c - d.o) * 7);
        return <rect key={i} x={s.x + 30 + i * 27} y={s.y + s.h - 30 - hgt} width={20} height={hgt} fill={d.c >= d.o ? C.green : C.red} opacity={0.45} />;
      })}
      {/* screen glass sheen */}
      <path d={`M ${s.x + 20} ${s.y + 20} L ${s.x + 140} ${s.y + 20} L ${s.x + 20} ${s.y + 190} Z`} fill="#fff" opacity={0.05} />
      {/* floor */}
      <rect x={0} y={GROUND} width={1080} height={1920 - GROUND} fill={C.floor} />
      <rect x={0} y={GROUND} width={1080} height={12} fill="#2c3035" />
      <line x1={0} y1={GROUND} x2={1080} y2={GROUND} stroke={C.ink} strokeWidth={8} />
      <ellipse cx={730} cy={GROUND + 60} rx={420} ry={70} fill={gc} opacity={0.08 * glowAmt} filter="url(#softBlur)" />
      {floorCandle > 0 && <FloorCandle p={floorCandle} frame={frame} />}
    </g>
  );
};

/** The floor turning into a giant red candle that drops away. */
export const FloorCandle: React.FC<{ p: number; frame: number }> = ({ p, frame }) => {
  const red = Math.min(1, p * 3);
  const drop = Math.max(0, p - 0.35) / 0.65;
  return (
    <g>
      <rect x={0} y={GROUND} width={1080} height={480} fill="#050505" opacity={Math.min(1, drop * 3)} />
      <g transform={`translate(0 ${drop * drop * 520})`}>
        <rect x={150} y={GROUND - 4} width={780} height={900} fill={C.red} stroke={C.ink} strokeWidth={10} opacity={red} />
        <line x1={540} y1={GROUND + 880} x2={540} y2={GROUND + 1200} stroke={C.red} strokeWidth={18} opacity={red} />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M ${300 + i * 150} ${GROUND} l ${18 + (i % 2) * 20} 90 l -24 70 l 30 110`} stroke={C.ink} strokeWidth={6} fill="none" opacity={red} />
        ))}
      </g>
      {void frame}
    </g>
  );
};

export const RoomClips: React.FC = () => (
  <defs>
    <clipPath id="wallClip">
      <rect x={0} y={0} width={1080} height={GROUND} />
    </clipPath>
    <clipPath id="screenClip">
      <rect x={SCREEN.x + 8} y={SCREEN.y + 8} width={SCREEN.w - 16} height={SCREEN.h - 16} rx={14} />
    </clipPath>
  </defs>
);
