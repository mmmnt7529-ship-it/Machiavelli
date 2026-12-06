import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C, cue, sp} from '../theme';
import {At, Head, NotEqual} from '../ui';

export const S7NotIndex: React.FC = () => {
  const f = useCurrentFrame();
  const idx = sp(f, 0); // "المؤشر" is the first thing said
  const wal = sp(f, cue('s7_wallet', 6));
  const neq = sp(f, cue('s7_not', 6));
  const pop = (s: number) => ({opacity: s, transform: `scale(${0.85 + 0.15 * s})`});
  return (
    <AbsoluteFill>
      {/* Stacked: one line at 120px would exceed the 840px safe width. Reads top-down: محفظتك ≠ المؤشر */}
      <At y={600} style={{...pop(wal), transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * wal})`}}><Head size={120}>محفظتك</Head></At>
      <At y={790} style={{...pop(neq), transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * neq})`, display: 'flex'}}><NotEqual size={160} color={C.gold} /></At>
      <At y={980} style={{...pop(idx), transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * idx})`}}><Head size={120}>المؤشر</Head></At>
    </AbsoluteFill>
  );
};
