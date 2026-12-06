import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C, cue, sp} from '../theme';
import {At, Head, Num} from '../ui';

const BASE = 600;
const W = 260;
const R = {x: 560, h: 90}; // EGX30 (right)
const L = {x: 180, h: 410}; // EGX70 (left)
const SHAKE = [6, -6, 5, -4, 3, -1];

export const S3Bars: React.FC = () => {
  const f = useCurrentFrame();
  const start70 = cue('s3_egx70', 2);
  const stop = start70 + 36;
  const g30 = sp(f, 0, 14);
  const g70 = sp(f, start70, 36);
  const shake = f >= stop && f < stop + 6 ? SHAKE[f - stop] : 0;
  const x45 = sp(f, stop + 6);
  const lab = (d: number) => sp(f, d);
  return (
    <AbsoluteFill style={{transform: `translateX(${shake}px)`}}>
      <div style={{position: 'absolute', left: 150, width: 700, top: BASE - 2, height: 4, background: 'rgba(242,240,234,0.35)', borderRadius: 2}} />
      {[{...R, g: g30, name: 'EGX30', pct: '-0.19%', o: lab(0), color: 'rgba(229,72,77,0.55)'}, {...L, g: g70, name: 'EGX70', pct: '-0.86%', o: lab(start70 - 6), color: C.red}].map((b) => (
        <React.Fragment key={b.name}>
          <At x={b.x + W / 2} y={BASE - 56} style={{opacity: b.o}}>
            <Head size={60}><Num>{b.name}</Num></Head>
          </At>
          <div
            style={{
              position: 'absolute', left: b.x, top: BASE + 2, width: W, height: b.h * b.g, background: b.color,
              borderRadius: '0 0 14px 14px', overflow: 'hidden', display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
            }}
          >
            <Head size={48} style={{marginBottom: 14, opacity: b.g > 0.9 ? 1 : 0}}>
              <Num>{b.pct}</Num>
            </Head>
          </div>
        </React.Fragment>
      ))}
      <At y={1150} style={{opacity: x45, transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * x45})`}}>
        <Head size={120} color={C.gold}><Num>× 4.5</Num></Head>
      </At>
    </AbsoluteFill>
  );
};
