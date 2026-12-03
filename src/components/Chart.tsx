import React from 'react';
import { C, FONT } from '../lib/theme';
import { hash } from '../lib/anim';

export type Candle = { o: number; c: number; h: number; l: number };
export type SeriesKind = 'fall' | 'mixed';

/** Deterministic, purely illustrative price series (not market data). */
const build = (kind: SeriesKind): Candle[] => {
  const out: Candle[] = [];
  let p = 100;
  const push = (delta: number, wick = 0.35, i = out.length) => {
    const o = p;
    const c = p + delta;
    const span = Math.abs(delta) + 1.2;
    out.push({ o, c, h: Math.max(o, c) + span * wick * (0.4 + hash(i + 3)), l: Math.min(o, c) - span * wick * (0.4 + hash(i + 9)) });
    p = c;
  };
  if (kind === 'fall') {
    [1.2, -0.6, 1.6, 0.8, -0.4, 1.9, 1.1, -0.7, 2.2].forEach((d) => push(d));
    push(16, 0.12); // 9: the "rocket" candle
    push(-12, 0.25); // 10: first drop
    [-2, 1.5, -4.5, -2.5, 1.2, -5, -3, 0.8, -4, -6.5, 1.5, -5.5, -7].forEach((d) => push(d)); // 11-23 grind down
    push(-14, 0.2); // 24: capitulation
    push(-9, 0.3); // 25
  } else {
    [1.5, -1.2, 2.2, -0.8, 1.6, 2.4, -2.6, -1.1, 1.9, 2.8, -1.7, 1.2, -2.2, 2.6, 1.3, -1.4, 2.1, 1.0, -0.9, 1.8].forEach((d) => push(d));
  }
  return out;
};

export const SERIES: Record<SeriesKind, Candle[]> = { fall: build('fall'), mixed: build('mixed') };

export interface ChartProps {
  kind: SeriesKind;
  /** candles revealed; fractional part grows the last candle */
  reveal: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** fixed price window */
  range?: [number, number];
  candleW?: number;
  gap?: number;
  /** optional index window start (scrolls) */
  from?: number;
  highlightLast?: boolean;
  lineColor?: string;
  showLine?: boolean;
}

export const Chart: React.FC<ChartProps> = ({ kind, reveal, x, y, w, h, range, candleW = 22, gap = 10, from = 0, highlightLast, showLine }) => {
  const data = SERIES[kind];
  const lo = range ? range[0] : Math.min(...data.map((d) => d.l)) - 2;
  const hi = range ? range[1] : Math.max(...data.map((d) => d.h)) + 2;
  const py = (v: number) => y + h - ((v - lo) / (hi - lo)) * h;
  const n = Math.min(data.length, Math.floor(reveal));
  const frac = reveal - Math.floor(reveal);
  const items: React.ReactNode[] = [];
  const pts: string[] = [];
  for (let i = from; i <= Math.min(data.length - 1, n); i++) {
    const d = data[i];
    const growing = i === n;
    if (growing && frac <= 0) break;
    const t = growing ? frac : 1;
    const c = d.o + (d.c - d.o) * t;
    const up = c >= d.o;
    const col = up ? C.green : C.red;
    const cx = x + 16 + (i - from) * (candleW + gap) + candleW / 2;
    const top = py(Math.max(d.o, c));
    const bot = py(Math.min(d.o, c));
    const hh = py(Math.max(d.h * t + d.o * (1 - t), Math.max(d.o, c)));
    const ll = py(Math.min(d.l * t + d.o * (1 - t), Math.min(d.o, c)));
    items.push(
      <g key={i} filter={growing || (highlightLast && i === n - 1) ? `url(#${up ? 'glowGreen' : 'glowRed'})` : undefined}>
        <line x1={cx} x2={cx} y1={hh} y2={ll} stroke={col} strokeWidth={4} />
        <rect x={cx - candleW / 2} y={top} width={candleW} height={Math.max(3, bot - top)} fill={col} stroke={C.ink} strokeWidth={3} rx={2} />
      </g>,
    );
    pts.push(`${cx},${py(c)}`);
  }
  return (
    <g>
      {showLine && pts.length > 1 && <polyline points={pts.join(' ')} fill="none" stroke={C.cyan} strokeWidth={3} strokeOpacity={0.55} />}
      {items}
    </g>
  );
};

/** Big glowing price label, illustrative only. */
export const PriceTag: React.FC<{ x: number; y: number; text: string; color: string; size?: number }> = ({ x, y, text, color, size = 40 }) => (
  <text x={x} y={y} fill={color} fontFamily={FONT} fontWeight={900} fontSize={size} textAnchor="middle" direction="ltr">
    {text}
  </text>
);
