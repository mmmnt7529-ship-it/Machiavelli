import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C, CX, cue, sp} from '../theme';
import {Arrow, At, Head} from '../ui';

const ROWS = [
  {name: 'العرب', dir: 'down' as const, color: C.red, label: 'صافي بيع', y: 620, cue: 's5_arabs' as const},
  {name: 'المصريين', dir: 'up' as const, color: C.green, label: 'صافي شرا', y: 820, cue: 's5_egyptians' as const},
  {name: 'الأجانب', dir: 'up' as const, color: C.green, label: 'صافي شرا', y: 1020, cue: 's5_foreigners' as const},
];

export const S5Flows: React.FC = () => {
  const f = useCurrentFrame();
  const head = sp(f, 0);
  return (
    <AbsoluteFill>
      <At y={420} style={{opacity: head}}>
        <Head size={72}>مين اللي باع؟</Head>
      </At>
      {ROWS.map((r) => {
        const s = sp(f, cue(r.cue, 4));
        return (
          <div
            key={r.name}
            style={{
              position: 'absolute', left: CX - 420, width: 840, top: r.y, transform: `translateY(-50%) translateX(${(1 - s) * -40}px)`,
              opacity: s, direction: 'rtl', display: 'grid', gridTemplateColumns: '354px 96px 390px', whiteSpace: 'nowrap', alignItems: 'center',
            }}
          >
            <Head size={84} style={{textAlign: 'right'}}>{r.name}</Head>
            <div style={{display: 'flex', justifyContent: 'center'}}>
              <Arrow dir={r.dir} color={r.color} size={90} />
            </div>
            <Head size={84} color={r.color} style={{textAlign: 'left'}}>{r.label}</Head>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
