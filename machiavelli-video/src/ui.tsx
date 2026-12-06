import React from 'react';
import {C, CX, FONT_HEAD} from './theme';

/** Absolutely positioned text block whose centre sits at (x, y). */
export const At: React.FC<{y: number; x?: number; style?: React.CSSProperties; children: React.ReactNode}> = ({
  y, x = CX, style, children,
}) => (
  <div
    style={{
      position: 'absolute', left: x, top: y, transform: 'translate(-50%, -50%)',
      whiteSpace: 'nowrap', direction: 'rtl', ...style,
    }}
  >
    {children}
  </div>
);

export const Head: React.FC<{size: number; color?: string; style?: React.CSSProperties; children: React.ReactNode}> = ({
  size, color = C.text, style, children,
}) => (
  <span style={{fontFamily: FONT_HEAD, fontWeight: 800, fontSize: size, color, lineHeight: 1.15, ...style}}>{children}</span>
);

/** Latin numbers / tickers inside RTL text: isolated LTR run, tabular digits. */
export const Num: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => (
  <span style={{direction: 'ltr', unicodeBidi: 'isolate', fontVariantNumeric: 'tabular-nums', display: 'inline-block', ...style}}>
    {children}
  </span>
);

export const Arrow: React.FC<{dir: 'up' | 'down'; color: string; size: number}> = ({dir, color, size}) => (
  <svg width={size * 0.8} height={size} viewBox="0 0 80 100" style={{transform: dir === 'up' ? undefined : 'rotate(180deg)'}}>
    <path d="M40 4 L76 46 L52 46 L52 96 L28 96 L28 46 L4 46 Z" fill={color} />
  </svg>
);

export const NotEqual: React.FC<{size: number; color: string}> = ({size, color}) => (
  <svg width={size * 0.8} height={size} viewBox="0 0 80 100">
    <rect x="6" y="32" width="68" height="11" rx="3" fill={color} />
    <rect x="6" y="58" width="68" height="11" rx="3" fill={color} />
    <rect x="35" y="8" width="11" height="84" rx="3" fill={color} transform="rotate(28 40 50)" />
  </svg>
);
