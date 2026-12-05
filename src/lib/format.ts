/**
 * Number formatting. Tables and charts always use Latin digits; the optional
 * Arabic-Indic digits apply to running text only (see toDisplayDigits).
 */
import type { Locale } from "./i18n";
import type { Market } from "./markets/types";

const nf = new Map<string, Intl.NumberFormat>();
function fmt(locale: Locale, min: number, max: number) {
  const key = `${locale}:${min}:${max}`;
  let f = nf.get(key);
  if (!f) {
    // Latin digits, '.' decimal, ',' thousands in both languages.
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });
    nf.set(key, f);
  }
  return f;
}

export function decimalsFor(price: number, unit?: string): number {
  if (unit === "fils") return 1;
  if (Math.abs(price) < 1) return 3;
  if (Math.abs(price) < 10) return 3;
  return 2;
}

export function formatNumber(n: number | null | undefined, locale: Locale, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return fmt(locale, digits, digits).format(n);
}

export function formatPrice(n: number | null | undefined, market: Pick<Market, "priceUnit"> | undefined, locale: Locale): string {
  if (n == null) return "—";
  return formatNumber(n, locale, decimalsFor(n, market?.priceUnit));
}

export function formatSigned(n: number | null | undefined, locale: Locale, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = fmt(locale, digits, digits).format(Math.abs(n));
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

export function formatPct(n: number | null | undefined, locale: Locale, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${formatSigned(n, locale, digits)}%`;
}

export function formatCompact(n: number | null | undefined, locale: Locale): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const units: [number, string, string][] = [
    [1e12, "تريليون", "T"], [1e9, "مليار", "B"], [1e6, "مليون", "M"], [1e3, "ألف", "K"],
  ];
  for (const [v, ar, en] of units) {
    if (abs >= v) {
      const x = fmt(locale, 0, abs / v >= 100 ? 0 : 1).format(n / v);
      return locale === "ar" ? `${x} ${ar}` : `${x}${en}`;
    }
  }
  return fmt(locale, 0, 0).format(n);
}

export function direction(n: number | null | undefined): "up" | "down" | "flat" {
  if (n == null || n === 0) return "flat";
  return n > 0 ? "up" : "down";
}

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
export function toDisplayDigits(text: string, digits: "latin" | "arab"): string {
  return digits === "arab" ? text.replace(/[0-9]/g, (d) => ARABIC_INDIC[Number(d)]!) : text;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (x: number) => String(x).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}
