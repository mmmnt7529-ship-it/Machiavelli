import React from 'react';
import { Composition } from 'remotion';
import { MachiavelliRescue } from './MachiavelliRescue';
import { RigTest } from './RigTest';
import { DURATION, FPS, H, W } from './lib/theme';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="MachiavelliRescue" component={MachiavelliRescue} durationInFrames={DURATION} fps={FPS} width={W} height={H} />
    <Composition id="RigTest" component={RigTest} durationInFrames={1} fps={FPS} width={W} height={H} />
  </>
);
