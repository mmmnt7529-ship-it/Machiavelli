import { forwardRef } from 'react';

/**
 * Static/2D Sham'a. Shown instantly (before WebGL loads) and as the permanent
 * fallback when WebGL is unavailable. Parts are animated by ShamaLayer.
 */
export const ShamaSvg = forwardRef<SVGSVGElement>(function ShamaSvg(_props, ref) {
  return (
    <svg ref={ref} className="shama-svg" viewBox="0 0 140 200" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sh-chrome" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#1a1d22" />
          <stop offset="0.18" stopColor="#5d646e" />
          <stop offset="0.32" stopColor="#2b2f36" />
          <stop offset="0.62" stopColor="#15171b" />
          <stop offset="0.82" stopColor="#4e545d" />
          <stop offset="1" stopColor="#1b1e23" />
        </linearGradient>
        <linearGradient id="sh-sheen" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F1F3F5" stopOpacity="0.35" />
          <stop offset="0.25" stopColor="#F1F3F5" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="sh-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#00C77B" stopOpacity="0.28" />
          <stop offset="1" stopColor="#00C77B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="sh-root">
        <g className="sh-brow">
          <rect x="68" y="8" width="4" height="34" rx="2" fill="#A5ABB3" />
        </g>
        <rect x="68" y="156" width="4" height="34" rx="2" fill="#A5ABB3" />
        <rect className="sh-body" x="30" y="38" width="80" height="122" rx="13" fill="url(#sh-chrome)" />
        <rect x="30" y="38" width="80" height="122" rx="13" fill="url(#sh-sheen)" />
        <rect className="sh-rim" x="30.75" y="38.75" width="78.5" height="120.5" rx="12.5" fill="none" stroke="#DDE2E8" strokeOpacity="0.35" strokeWidth="1.5" />
        <g className="sh-face">
          {[53, 87].map((cx, i) => (
            <g key={cx}>
              <ellipse cx={cx} cy="72" rx="9.6" ry="11.8" fill="none" stroke="#7B828C" strokeWidth="1" />
              <g className={`sh-eye sh-eye-${i}`} style={{ transformOrigin: `${cx}px 72px` }}>
                <ellipse cx={cx} cy="72" rx="8.4" ry="10.6" fill="#050506" />
                <circle className="sh-glint" cx={cx + 2.2} cy="68.5" r="1.5" fill="#fff" />
              </g>
            </g>
          ))}
          <rect className="sh-mouth" x="62" y="91.5" width="16" height="2.4" rx="1.2" fill="#050506" style={{ transformOrigin: '70px 92.6px' }} />
          <ellipse cx="70" cy="128" rx="34" ry="18" fill="url(#sh-glow)" />
          <path className="sh-line" d="M42 134 L52 129 L60 131 L70 123 L80 126 L90 118 L98 120" fill="none" stroke="#43E6A1" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g className="sh-glasses" opacity="0">
          <rect x="37" y="62" width="31" height="20" rx="5" fill="#0B0B0D" />
          <rect x="72" y="62" width="31" height="20" rx="5" fill="#0B0B0D" />
          <rect x="66" y="66" width="8" height="3" fill="#0B0B0D" />
          <path d="M40 66 L52 66" stroke="#F1F3F5" strokeOpacity="0.5" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M75 66 L87 66" stroke="#F1F3F5" strokeOpacity="0.5" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
});
