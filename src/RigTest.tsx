import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Defs } from './components/Defs';
import { Machiavelli, Victim, HIP_HEIGHT } from './components/Rig';
import { Room, RoomClips, GROUND, BUY_CENTER } from './components/Room';
import { Stage } from './components/Overlay';
import { useFonts } from './lib/fonts';

/** Character model sheet used for consistency checks. */
export const RigTest: React.FC = () => {
  useFonts();
  const vs = 0.9;
  const ms = 0.99;
  const hipV = GROUND - HIP_HEIGHT * vs;
  const hipM = GROUND - HIP_HEIGHT * ms;
  return (
    <AbsoluteFill>
      <Stage>
        <Defs />
        <RoomClips />
        <Room frame={0} chart={{ kind: 'fall', reveal: 9.5 }} glow="green" pct="+18.0%" />
        <Machiavelli x={190} y={hipM} scale={ms} pose={{ arms: { l: { a: 8, b: 0 }, r: { a: -8, b: 0 } } }} />
        <Victim x={420} y={hipV} scale={vs} pose={{ arms: { l: { a: 10, b: 0 }, r: { target: { x: (BUY_CENTER.x - 420) / vs, y: (BUY_CENTER.y - hipV) / vs } } }, eyes: { dx: 8 }, mouth: 'smile', hands: { r: 'point' } }} />
      </Stage>
    </AbsoluteFill>
  );
};
