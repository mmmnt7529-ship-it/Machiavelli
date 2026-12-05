import type { ReactNode } from "react";
import { direction, formatPct, formatPrice, formatSigned } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import type { Market } from "@/lib/markets/types";

/** Numbers inside Arabic text are isolated so signs never flip (-2.35%, not %2.35-). */
export function Num({ children, className = "", dir = "ltr" }: { children: ReactNode; className?: string; dir?: "ltr" | "auto" }) {
  return (
    <bdi dir={dir} className={`num ${className}`}>
      {children}
    </bdi>
  );
}

const ARROW = { up: "▲", down: "▼", flat: "■" } as const;

/** Colour never carries meaning alone: sign + arrow are always shown. */
export function Change({
  value, pct, locale, digits = 2, showArrow = true, className = "",
}: { value?: number | null; pct?: number | null; locale: Locale; digits?: number; showArrow?: boolean; className?: string }) {
  const d = direction(pct ?? value);
  return (
    <span className={`${d} inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      {showArrow && <span aria-hidden className="text-[0.7em] leading-none">{ARROW[d]}</span>}
      {value != null && <Num>{formatSigned(value, locale, digits)}</Num>}
      {pct != null && <Num>{value != null ? `(${formatPct(pct, locale)})` : formatPct(pct, locale)}</Num>}
      <span className="sr-only">{d === "up" ? "+" : d === "down" ? "-" : "0"}</span>
    </span>
  );
}

export function Price({ value, market, locale, className = "", unit }: { value: number | null | undefined; market?: Pick<Market, "priceUnit">; locale: Locale; className?: string; unit?: string }) {
  return (
    <span className={`inline-flex items-baseline gap-1 ${className}`}>
      <Num>{formatPrice(value, market, locale)}</Num>
      {unit && <span className="text-[0.7em] muted font-sans">{unit}</span>}
    </span>
  );
}

/** Lightweight SVG sparkline (no chart library). */
export function Sparkline({ values, width = 80, height = 24, className = "" }: { values: number[]; width?: number; height?: number; className?: string }) {
  if (values.length < 2) return <svg width={width} height={height} className={className} aria-hidden />;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`);
  const d = direction(values[values.length - 1]! - values[0]!);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`${d} ${className}`} aria-hidden style={{ direction: "ltr" }}>
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function Card({ title, action, children, className = "", id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`card p-4 min-w-0 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-[18px] lg:text-[20px] font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tooltip-able provenance: every number carries its source and time. */
export function Src({ source, asOf, children }: { source: string; asOf: string | null | undefined; children: ReactNode }) {
  return <span title={`${source} · ${asOf ?? ""}`}>{children}</span>;
}

/**
 * Renders generated prose with every number, percentage and ticker isolated
 * (<bdi dir="ltr">) so signs stay on the correct side in Arabic text.
 */
export function RichText({ text }: { text: string }) {
  const re = /([+\-−]?\d[\d,]*(?:\.\d+)?%?|\b[A-Z][A-Z0-9]{1,9}\b)/g;
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <bdi key={i} dir="ltr" className="num">{p}</bdi> : p))}
    </>
  );
}
