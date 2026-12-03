import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { SHOTS, ShotId } from './lib/theme';
import { useFonts } from './lib/fonts';
import { Grain } from './components/Overlay';
import { MUSIC, SFX_CUES, VO_CUES } from './audio/cues';
import { Shot01, Shot02, Shot03, Shot04, Shot05, Shot06, Shot07, Shot08 } from './shots/Act1';
import { Shot09, Shot10, Shot11, Shot12, Shot13, Shot14, Shot15, Shot16, Shot17, Shot18 } from './shots/Act2';
import { Shot19, Shot20, Shot21, Shot22, Shot23, Shot24 } from './shots/Act3';

const SHOT_COMPONENTS: Record<ShotId, React.FC> = {
  s01: Shot01, s02: Shot02, s03: Shot03, s04: Shot04, s05: Shot05, s06: Shot06, s07: Shot07, s08: Shot08,
  s09: Shot09, s10: Shot10, s11: Shot11, s12: Shot12, s13: Shot13, s14: Shot14, s15: Shot15, s16: Shot16,
  s17: Shot17, s18: Shot18, s19: Shot19, s20: Shot20, s21: Shot21, s22: Shot22, s23: Shot23, s24: Shot24,
};

const GrainLayer: React.FC = () => {
  const f = useCurrentFrame();
  return <Grain frame={f} />;
};

export const MachiavelliRescue: React.FC = () => {
  useFonts();
  return (
  <AbsoluteFill style={{ background: '#17191C' }}>
    {(Object.keys(SHOTS) as ShotId[]).map((id) => {
      const [a, b] = SHOTS[id];
      const C = SHOT_COMPONENTS[id];
      return (
        <Sequence key={id} from={a} durationInFrames={b - a + 1} name={id}>
          <C />
        </Sequence>
      );
    })}
    <GrainLayer />
    {/* ---- audio ---- */}
    <Audio src={staticFile(MUSIC.file)} volume={MUSIC.volume} />
    {VO_CUES.map((c) => (
      <Sequence key={c.file} from={c.from} durationInFrames={c.frames} name={`vo ${c.file}`} layout="none">
        <Audio src={staticFile(c.file)} volume={c.volume} />
      </Sequence>
    ))}
    {SFX_CUES.map((c, i) => (
      <Sequence key={`${c.file}${i}`} from={c.from} name={`sfx ${c.file}`} layout="none">
        <Audio src={staticFile(c.file)} volume={c.volume} />
      </Sequence>
    ))}
  </AbsoluteFill>
  );
};
