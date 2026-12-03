import React from 'react';
import { C, FONT } from '../lib/theme';
import { hash } from '../lib/anim';

export const HEART_PATH = 'M 0 34 C -70 -12 -54 -74 0 -38 C 54 -74 70 -12 0 34 Z';

/** Beating heart. `beat` in 0..1 (1 = systole). */
export const Heart: React.FC<{ x: number; y: number; s: number; beat: number; glow?: boolean }> = ({ x, y, s, beat, glow = true }) => (
  <g transform={`translate(${x} ${y}) scale(${s * (1 + beat * 0.16)})`} filter={glow ? 'url(#glowRed)' : undefined}>
    <path d={HEART_PATH} fill={C.red} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
    <path d="M -30 -30 Q -40 -10 -24 4" stroke="#ff9c9c" strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.8} />
    <path d="M 10 -48 L 10 -66 M 26 -44 L 30 -62" stroke={C.red} strokeWidth={9} strokeLinecap="round" />
  </g>
);

/** heart beat curve from a frame and bpm: sharp lub-dub envelope */
export const beatAt = (frame: number, bpm: number, phase = 0) => {
  const period = (60 / bpm) * 30;
  const t = ((frame + phase) % period) / period;
  const lub = Math.exp(-Math.pow((t - 0.05) / 0.045, 2));
  const dub = 0.6 * Math.exp(-Math.pow((t - 0.28) / 0.05, 2));
  return Math.min(1, lub + dub);
};

/** Briefcase-style portfolio icon. `cracks` 0..1 draws spreading red fracture lines. */
export const Portfolio: React.FC<{ x: number; y: number; s: number; color?: string; cracks?: number; glow?: string; fill?: string }> = ({
  x,
  y,
  s,
  color = C.cyan,
  cracks = 0,
  glow = 'glowCyan',
  fill = '#0f1d22',
}) => {
  const crackPaths = [
    'M 0 -10 L -14 8 L -6 22 L -26 40',
    'M 0 -10 L 18 4 L 12 20 L 34 34',
    'M 0 -10 L 4 -30',
    'M -14 8 L -38 0',
    'M 12 20 L 6 42',
    'M -6 22 L 10 30',
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g filter={glow ? `url(#${glow})` : undefined}>
        <path d="M -20 -40 L -20 -52 Q -20 -58 -14 -58 L 14 -58 Q 20 -58 20 -52 L 20 -40" fill="none" stroke={color} strokeWidth={8} />
        <rect x={-56} y={-40} width={112} height={84} rx={12} fill={fill} stroke={color} strokeWidth={8} />
        <line x1={-56} x2={56} y1={-6} y2={-6} stroke={color} strokeWidth={5} />
        <rect x={-10} y={-14} width={20} height={16} rx={3} fill={color} />
      </g>
      {cracks > 0 &&
        crackPaths.map((d, i) => {
          const len = 60;
          const p = Math.max(0, Math.min(1, cracks * crackPaths.length - i * 0.6));
          return <path key={i} d={d} stroke={C.red} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} filter="url(#glowRed)" />;
        })}
    </g>
  );
};

/** Paper calendar insert (shots 6, 10, 13, 17). */
export const CalendarPage: React.FC<{
  title: string;
  xs: number; // number of X marks fully drawn (fractional = drawing)
  loss: number; // 0..1 how far the loss line has run
  lossDepth: number; // vertical depth of the loss line (0..1+, >1 breaks the paper)
  tear?: number;
}> = ({ title, xs, loss, lossDepth, tear = 0 }) => {
  const px = 140;
  const py = 470;
  const pw = 800;
  const ph = 1000;
  const cells = 35;
  const pts: string[] = [];
  const steps = 40;
  for (let i = 0; i <= steps * loss; i++) {
    const t = i / steps;
    const yy = py + 760 + t * 150 * lossDepth + Math.sin(t * 22) * 14 * (1 - t) + t * t * 160 * lossDepth;
    pts.push(`${px + 60 + t * (pw - 120)},${yy}`);
  }
  return (
    <g>
      <rect x={px + 14} y={py + 22} width={pw} height={ph} rx={10} fill="#000" opacity={0.45} />
      <rect x={px} y={py} width={pw} height={ph} rx={10} fill={C.offWhite} stroke={C.ink} strokeWidth={12} />
      <rect x={px} y={py} width={pw} height={150} rx={10} fill={C.burgundy} stroke={C.ink} strokeWidth={12} />
      <circle cx={px + pw / 2} cy={py - 8} r={22} fill={C.red} stroke={C.ink} strokeWidth={8} />
      <text x={px + pw / 2} y={py + 106} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={92} fill={C.offWhite}>
        {title}
      </text>
      {Array.from({ length: cells }).map((_, i) => {
        // RTL calendar: first day in the top-right cell
        const col = 6 - (i % 7);
        const row = Math.floor(i / 7);
        const cx = px + 70 + col * 110;
        const cy = py + 215 + row * 100;
        const p = Math.max(0, Math.min(1, xs - i));
        const L = 70;
        return (
          <g key={i}>
            <rect x={cx - 42} y={cy - 40} width={84} height={80} rx={6} fill="none" stroke="#c9c2b0" strokeWidth={4} />
            {p > 0 && (
              <g filter={p < 1 ? 'url(#glowRed)' : undefined}>
                <path d={`M ${cx - 28} ${cy - 28} L ${cx + 28} ${cy + 28}`} stroke={C.red} strokeWidth={13} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - Math.min(1, p * 2))} />
                <path d={`M ${cx + 28} ${cy - 28} L ${cx - 28} ${cy + 28}`} stroke={C.red} strokeWidth={13} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - Math.max(0, p * 2 - 1))} />
              </g>
            )}
          </g>
        );
      })}
      {pts.length > 1 && <polyline points={pts.join(' ')} fill="none" stroke={C.red} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" filter="url(#glowRed)" />}
      {tear > 0 && (
        <g>
          <path
            d={`M ${px + pw * 0.55} ${py + ph} l 30 ${-60 * tear} l -24 ${-40 * tear} l 40 ${-50 * tear} l -30 ${-40 * tear}`}
            stroke={C.ink}
            strokeWidth={8}
            fill="none"
          />
          <rect x={px + pw * 0.5} y={py + ph - 4} width={pw * 0.25} height={30 + tear * 200} fill={C.charcoal} />
        </g>
      )}
    </g>
  );
};

/** Liquidity particles squeezed between closing walls (shot 5). */
export const Vessel: React.FC<{ frame: number; squeeze: number }> = ({ frame, squeeze }) => {
  const cy = 1000;
  const half = 330 - squeeze * 220;
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < 46; i++) {
    const speed = 9 + hash(i) * 7;
    const xx = ((hash(i + 40) * 1400 + frame * speed * (1 - squeeze * 0.55)) % 1400) - 160;
    const lane = (hash(i + 99) - 0.5) * 2;
    const yy = cy + lane * (half - 40);
    const r = 16 + hash(i + 7) * 10;
    const dim = squeeze > 0.6 && hash(i + 3) > 0.6 ? 0.35 : 1;
    parts.push(
      <g key={i} opacity={dim}>
        <circle cx={xx} cy={yy} r={r} fill={i % 4 === 0 ? C.gold : C.cyan} stroke={C.ink} strokeWidth={5} />
        <text x={xx} y={yy + 8} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={r * 1.05} fill={C.ink} direction="ltr">
          $
        </text>
      </g>,
    );
  }
  const wall = (top: boolean) => {
    const y0 = top ? cy - half : cy + half;
    const sgn = top ? -1 : 1;
    const wave = Array.from({ length: 23 })
      .map((_, i) => `${i * 50 - 10},${y0 + Math.sin(i * 0.9 + frame * 0.35) * 10}`)
      .join(' L ');
    return (
      <path
        d={`M -10 ${y0 + sgn * 900} L ${wave} L 1110 ${y0 + sgn * 900} Z`}
        fill={C.burgundy}
        stroke={C.ink}
        strokeWidth={12}
        strokeLinejoin="round"
      />
    );
  };
  return (
    <g>
      <rect x={0} y={0} width={1080} height={1920} fill="#2a0f13" />
      <g>{parts}</g>
      {wall(true)}
      {wall(false)}
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M ${120 + i * 200} ${cy - half - 60} l 0 -70 M ${120 + i * 200} ${cy + half + 60} l 0 70`} stroke={C.red} strokeWidth={10} strokeLinecap="round" opacity={0.5 + squeeze * 0.5} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={`a${i}`}
          d={`M ${120 + i * 200 - 18} ${cy - half - 52} l 18 22 l 18 -22 M ${120 + i * 200 - 18} ${cy + half + 52} l 18 -22 l 18 22`}
          stroke={C.red}
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.5 + squeeze * 0.5}
        />
      ))}
    </g>
  );
};

/** Neural paths for the brain shot. */
const NEURAL = [
  'M 330 860 C 400 800 470 820 520 760',
  'M 520 760 C 580 700 650 720 700 780',
  'M 700 780 C 760 840 780 900 760 960',
  'M 300 980 C 380 960 420 1000 480 980',
  'M 480 980 C 540 960 590 1000 640 980',
  'M 640 980 C 700 960 740 1010 780 1060',
  'M 360 1100 C 420 1060 470 1080 520 1040',
  'M 520 1040 C 560 1010 600 1040 620 1100',
  'M 420 900 C 450 940 470 960 480 980',
  'M 600 860 C 620 900 630 940 640 980',
  'M 260 920 C 280 980 300 1020 360 1100',
  'M 760 960 C 800 1000 800 1050 780 1060',
];

export const Brain: React.FC<{ frame: number; red: number; fear: number }> = ({ frame, red, fear }) => {
  const cx = 540;
  const cy = 960;
  return (
    <g>
      {/* brain silhouette (side view) */}
      <path
        d={`M ${cx - 330} ${cy + 40}
            C ${cx - 380} ${cy - 120} ${cx - 260} ${cy - 290} ${cx - 90} ${cy - 300}
            C ${cx + 40} ${cy - 360} ${cx + 250} ${cy - 300} ${cx + 310} ${cy - 160}
            C ${cx + 400} ${cy - 60} ${cx + 360} ${cy + 120} ${cx + 270} ${cy + 160}
            C ${cx + 230} ${cy + 240} ${cx + 120} ${cy + 230} ${cx + 60} ${cy + 190}
            C ${cx - 10} ${cy + 250} ${cx - 140} ${cy + 240} ${cx - 200} ${cy + 180}
            C ${cx - 300} ${cy + 190} ${cx - 350} ${cy + 120} ${cx - 330} ${cy + 40} Z`}
        fill={C.cyan}
        fillOpacity={0.1}
        stroke={C.cyan}
        strokeWidth={10}
        filter="url(#glowCyan)"
      />
      {/* gyri */}
      {[
        `M ${cx - 240} ${cy - 160} q 60 -40 120 0 t 120 0`,
        `M ${cx - 60} ${cy - 230} q 70 -30 140 10 t 120 20`,
        `M ${cx - 290} ${cy - 20} q 50 -40 100 -10`,
        `M ${cx + 160} ${cy - 120} q 60 10 90 60`,
        `M ${cx - 20} ${cy - 80} q 40 30 80 0`,
      ].map((d, i) => (
        <path key={i} d={d} stroke={C.cyan} strokeOpacity={0.5} strokeWidth={6} fill="none" strokeLinecap="round" />
      ))}
      {/* brain stem */}
      <path d={`M ${cx + 40} ${cy + 200} C ${cx + 40} ${cy + 300} ${cx + 70} ${cy + 360} ${cx + 60} ${cy + 430}`} stroke={C.cyan} strokeWidth={34} fill="none" strokeLinecap="round" opacity={0.35} />
      {NEURAL.map((d, i) => {
        const turned = red * NEURAL.length > i;
        const col = turned ? C.red : C.cyan;
        return (
          <g key={i} filter={`url(#${turned ? 'glowRed' : 'glowCyan'})`}>
            <path d={d} stroke={col} strokeWidth={turned ? 8 : 5} fill="none" strokeLinecap="round" />
          </g>
        );
      })}
      {NEURAL.map((d, i) => {
        const m = d.match(/M (\d+) (\d+)/);
        if (!m) return null;
        const turned = red * NEURAL.length > i;
        return <circle key={`n${i}`} cx={+m[1]} cy={+m[2]} r={11} fill={turned ? C.red : C.cyan} stroke={C.ink} strokeWidth={4} />;
      })}
      {/* amygdala + fear flicker */}
      <ellipse cx={cx + 10} cy={cy + 110} rx={44} ry={28} fill={C.yellow} opacity={0.35 + fear * 0.65 * (frame % 4 < 2 ? 1 : 0.4)} stroke={C.ink} strokeWidth={5} filter="url(#glowYellow)" />
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + frame * 0.2;
        const r1 = 70 + ((frame * 6 + i * 13) % 50);
        const on = fear > 0.2 && hash(i * 31 + Math.floor(frame / 2)) > 0.35;
        return on ? (
          <path
            key={i}
            d={`M ${cx + 10 + Math.cos(a) * r1} ${cy + 110 + Math.sin(a) * r1 * 0.7} l ${Math.cos(a) * 26} ${Math.sin(a) * 18}`}
            stroke={C.yellow}
            strokeWidth={8}
            strokeLinecap="round"
            filter="url(#glowYellow)"
          />
        ) : null;
      })}
    </g>
  );
};

/** Gold protective shield (hexagonal dome) around the portfolio. */
export const Shield: React.FC<{ x: number; y: number; r: number; p: number; frame: number }> = ({ x, y, r, p, frame }) => {
  if (p <= 0) return null;
  const pts = Array.from({ length: 6 })
    .map((_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${x + Math.cos(a) * r},${y + Math.sin(a) * r}`;
    })
    .join(' ');
  const L = r * 6.2;
  return (
    <g filter="url(#glowGold)">
      <polygon points={pts} fill={C.gold} fillOpacity={0.12 * p} stroke={C.gold} strokeWidth={8} strokeDasharray={L} strokeDashoffset={L * (1 - p)} strokeLinejoin="round" />
      <polygon points={pts} fill="none" stroke="#fff3cc" strokeWidth={2} opacity={0.4 + 0.3 * Math.sin(frame * 0.3)} transform={`translate(${x} ${y}) scale(0.82) translate(${-x} ${-y})`} />
    </g>
  );
};

/** Brand mark: gold M in a ring + wordmark. */
export const Logo: React.FC<{ x: number; y: number; s?: number; opacity?: number }> = ({ x, y, s = 1, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
    <circle cx={150} cy={0} r={34} fill={C.charcoal} stroke={C.gold} strokeWidth={5} />
    <path d="M 134 14 L 134 -14 L 150 6 L 166 -14 L 166 14" fill="none" stroke={C.gold} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
    <text x={100} y={14} textAnchor="end" fontFamily={FONT} fontWeight={900} fontSize={42} fill={C.offWhite}>
      ميكافيلي البورصة
    </text>
  </g>
);
