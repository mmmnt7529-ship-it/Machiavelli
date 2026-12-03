import React from 'react';
import { C } from '../lib/theme';

/** Shared SVG definitions. Every shot's <svg> includes this once. */
export const Defs: React.FC = () => (
  <defs>
    <filter id="silhouette" x="-30%" y="-30%" width="160%" height="160%">
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" />
      <feGaussianBlur stdDeviation="5" />
    </filter>
    {(
      [
        ['glowCyan', C.cyan],
        ['glowRed', C.red],
        ['glowGold', C.gold],
        ['glowGreen', C.green],
        ['glowYellow', C.yellow],
      ] as const
    ).map(([id, col]) => (
      <filter key={id} id={id} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
        <feFlood floodColor={col} floodOpacity="0.9" />
        <feComposite in2="b" operator="in" result="g" />
        <feMerge>
          <feMergeNode in="g" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    ))}
    <filter id="softBlur">
      <feGaussianBlur stdDeviation="14" />
    </filter>
    <pattern id="bricks" width="180" height="72" patternUnits="userSpaceOnUse">
      <rect width="180" height="72" fill={C.wall} />
      <rect x="3" y="3" width="84" height="30" rx="3" fill="#2a2d32" />
      <rect x="93" y="3" width="84" height="30" rx="3" fill="#282b2f" />
      <rect x="-42" y="39" width="84" height="30" rx="3" fill="#292c30" />
      <rect x="48" y="39" width="84" height="30" rx="3" fill="#2b2e33" />
      <rect x="138" y="39" width="84" height="30" rx="3" fill="#272a2e" />
    </pattern>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#ffffff" strokeOpacity="0.06" strokeWidth="2" />
    </pattern>
    <pattern id="paperLines" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 0 39 L 40 39" stroke="#c9c2b0" strokeWidth="2" />
    </pattern>
    <radialGradient id="vignette" cx="50%" cy="48%" r="75%">
      <stop offset="55%" stopColor="#000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000" stopOpacity="0.75" />
    </radialGradient>
    <linearGradient id="abyss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#1a0b0d" />
      <stop offset="1" stopColor="#020202" />
    </linearGradient>
  </defs>
);
