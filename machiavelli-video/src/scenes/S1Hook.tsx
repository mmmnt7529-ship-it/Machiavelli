import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C, cue, sp} from '../theme';
import {At, Head, Num} from '../ui';

export const S1Hook: React.FC = () => {
  const f = useCurrentFrame();
  const enter = sp(f, 0, 8); // scale 1.15 -> 1 in 8 frames
  const lift = sp(f, cue('s1_wallet', 0)); // on "محفظتك"
  const reveal = sp(f, cue('s1_wallet', 0) + 3);
  const y = 760 + (560 - 760) * lift;
  const scale = (1.15 - 0.15 * enter) * ((260 + (180 - 260) * lift) / 260);
  return (
    <AbsoluteFill>
      <At y={y} style={{transform: `translate(-50%, -50%) scale(${scale})`}}>
        <Head size={260} color={C.red}><Num>-0.19%</Num></Head>
      </At>
      <At y={900 + (1 - reveal) * 40} style={{opacity: reveal}}>
        <Head size={140} color={C.gold}>ومحفظتك؟</Head>
      </At>
    </AbsoluteFill>
  );
};
