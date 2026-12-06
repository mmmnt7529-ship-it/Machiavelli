import React from 'react';
import {AbsoluteFill, interpolateColors, useCurrentFrame} from 'remotion';
import {C, cue, sp} from '../theme';
import {At, Head, Num} from '../ui';

const COLS = 18, TOTAL_CELLS = 222, RED = 128, CELL = 38, GAP = 6, TOP = 520;
export const FLIP_START = 4; // flips run over 60 frames (counter ticks every 5 frames, see scripts/mix.py)
const GRID_W = COLS * CELL + (COLS - 1) * GAP;
const LEFT = 500 - GRID_W / 2;

// mulberry32, seed = 7: fixed random order
const rng = (() => {
  let a = 7;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
const order = Array.from({length: TOTAL_CELLS}, (_, i) => i);
for (let i = order.length - 1; i > 0; i--) {
  const j = Math.floor(rng() * (i + 1));
  [order[i], order[j]] = [order[j], order[i]];
}
const flipAt = new Map<number, number>(order.slice(0, RED).map((cell, k) => [cell, FLIP_START + (k * 60) / RED]));

export const S4Grid: React.FC = () => {
  const f = useCurrentFrame();
  const count = [...flipAt.values()].filter((t) => f >= t).length;
  const bn = cue('s4_17bn', 3);
  const dim = sp(f, bn);
  const big = sp(f, bn + 2);
  return (
    <AbsoluteFill>
      <At y={430}>
        <Head size={96}>
          <Num style={{minWidth: '1.65em', textAlign: 'left'}}>{count}</Num> شركة
        </Head>
      </At>
      <div style={{opacity: 1 - 0.7 * dim}}>
        {Array.from({length: TOTAL_CELLS}, (_, i) => {
          const row = Math.floor(i / COLS), col = i % COLS;
          const x = LEFT + GRID_W - CELL - col * (CELL + GAP); // fill right-to-left
          const t = flipAt.get(i);
          const p = t === undefined ? 0 : sp(f, t, 8);
          return (
            <div
              key={i}
              style={{
                position: 'absolute', left: x, top: TOP + row * (CELL + GAP), width: CELL, height: CELL, borderRadius: 6,
                background: interpolateColors(p, [0, 1], [C.cell, C.red]), transform: `scale(${1 + 0.18 * p * (1 - p) * 4})`,
              }}
            />
          );
        })}
      </div>
      <At y={803} style={{opacity: big, transform: `translate(-50%, -50%) scale(${0.88 + 0.12 * big})`}}>
        <Head size={130} color={C.gold}>
          <Num>-17</Num> مليار جنيه
        </Head>
      </At>
    </AbsoluteFill>
  );
};
