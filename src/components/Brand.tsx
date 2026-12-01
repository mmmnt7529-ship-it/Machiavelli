export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false" className="brand-mark">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="var(--ink)" />
      <rect x="19.25" y="7" width="1.5" height="26" rx="0.75" fill="var(--chrome-mid)" />
      <rect x="14.5" y="12" width="11" height="16" rx="3" fill="var(--chrome-light)" />
      <circle cx="20" cy="18.5" r="1.9" fill="var(--ink)" />
      <path d="M20 19.5 L20 23.5" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" />
      {/* the single antique-brass detail */}
      <circle cx="31" cy="9" r="2" fill="var(--antique-brass)" />
    </svg>
  );
}

export function Brand() {
  return (
    <a href="#top" className="brand" aria-label="غرفة ميكافيلي الخاصة — أول الصفحة">
      <BrandMark />
      <span className="brand__text">
        <span className="brand__name">غرفة ميكافيلي</span>
        <span className="brand__sub">الخاصة</span>
      </span>
    </a>
  );
}
