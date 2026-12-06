import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C} from './theme';

/** #0B0F14 + 4% animated grain + vignette (edges 25% darker). seedFrame lets the loop tail reuse frame 0 exactly. */
export const Background: React.FC<{seedFrame: number}> = ({seedFrame}) => (
  <AbsoluteFill style={{backgroundColor: C.bg}}>
    <svg width="1080" height="1920" style={{position: 'absolute', opacity: 0.04}}>
      <filter id={`g${seedFrame}`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={(seedFrame % 24) + 1} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="1080" height="1920" filter={`url(#g${seedFrame})`} />
    </svg>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse 75% 60% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.25) 100%)'}} />
  </AbsoluteFill>
);
