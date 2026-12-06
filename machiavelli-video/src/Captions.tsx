import React from 'react';
import {useCurrentFrame} from 'remotion';
import captions from '../public/captions.json';
import {C, CX, END_CARD, FONT_BODY, FPS, sp} from './theme';

const HOLD = 0.35; // seconds a chunk may linger after its last word if the next one has not started
// Split a token into Arabic runs and isolated LTR runs (numbers / tickers), so "و51,700" keeps the و on the right.
const runs = (s: string) => s.split(/([0-9A-Za-z][0-9A-Za-z,.%]*)/).filter(Boolean);
const LTR: React.CSSProperties = {direction: 'ltr', unicodeBidi: 'isolate', fontVariantNumeric: 'tabular-nums'};

export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame >= END_CARD) return null; // the end card shows the same words as its title
  const t = frame / FPS;
  const idx = captions.findIndex((c, i) => {
    const next = captions[i + 1];
    const until = next ? Math.min(next.start, c.end + HOLD) : c.end + HOLD;
    return t >= c.start && t < until;
  });
  if (idx < 0) return null;
  const chunk = captions[idx];
  const pop = sp(frame, Math.round(chunk.start * FPS), 8);
  let active = -1;
  chunk.tokens.forEach((tk, i) => {
    if (t >= tk.start) active = i;
  });
  return (
    <div
      style={{
        position: 'absolute', left: CX, top: 1480, transform: `translate(-50%, -50%) scale(${0.96 + 0.04 * pop})`,
        maxWidth: 840, padding: '14px 30px', borderRadius: 16, background: 'rgba(0,0,0,0.35)',
        direction: 'rtl', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16,
        fontFamily: FONT_BODY, fontWeight: 500, fontSize: 54, lineHeight: 1.35, width: 'max-content',
      }}
    >
      {chunk.tokens.map((tk, i) => (
        <span key={i} style={{color: i === active ? C.gold : 'rgba(242,240,234,0.85)'}}>
          {runs(tk.text).map((r, j) => (
            <span key={j} style={/[0-9A-Za-z]/.test(r) ? LTR : undefined}>{r}</span>
          ))}
        </span>
      ))}
    </div>
  );
};
