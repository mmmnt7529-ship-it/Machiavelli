import React from 'react';
import {Composition} from 'remotion';
import {Main} from './Main';
import timeline from '../public/timeline.json';

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Main"
    component={Main}
    width={1080}
    height={1920}
    fps={timeline.fps}
    durationInFrames={timeline.durationInFrames}
  />
);
