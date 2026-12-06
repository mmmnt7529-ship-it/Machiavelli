import React from 'react';
import {AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {useLocalFonts} from './fonts';
import {Background} from './Background';
import {Captions} from './Captions';
import {END_CARD, SCENES, TOTAL} from './theme';
import {S1Hook} from './scenes/S1Hook';
import {S2Close} from './scenes/S2Close';
import {S3Bars} from './scenes/S3Bars';
import {S4Grid} from './scenes/S4Grid';
import {S5Flows} from './scenes/S5Flows';
import {S6Levels} from './scenes/S6Levels';
import {S7NotIndex} from './scenes/S7NotIndex';
import {S8EndCard} from './scenes/S8EndCard';

const SCENE_COMPONENTS = [S1Hook, S2Close, S3Bars, S4Grid, S5Flows, S6Levels, S7NotIndex, S8EndCard];
const LOOP_TAIL = 5; // last 5 frames = exactly frame 0's background, for a seamless loop

export const Main: React.FC = () => {
  useLocalFonts();
  const frame = useCurrentFrame();
  const tail = frame >= TOTAL - LOOP_TAIL;
  return (
    <AbsoluteFill style={{direction: 'rtl'}}>
      <Background seedFrame={tail ? 0 : frame} />
      {!tail && (
        <>
          {SCENE_COMPONENTS.map((Scene, i) => {
            const from = SCENES[i];
            const to = i + 1 < SCENES.length ? SCENES[i + 1] : TOTAL - LOOP_TAIL;
            return (
              <Sequence key={i} from={from} durationInFrames={to - from} layout="none">
                <Scene />
              </Sequence>
            );
          })}
          {frame < END_CARD && (
            <Img src={staticFile('logo.png')} style={{position: 'absolute', left: 60, top: 80, width: 110, opacity: 0.7}} />
          )}
          <Captions />
        </>
      )}
      <Audio src={staticFile('mix.wav')} />
    </AbsoluteFill>
  );
};
