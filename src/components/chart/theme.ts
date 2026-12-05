/** Reads chart colours from CSS tokens so the chart follows the theme. */
export interface ChartColors {
  bg: string; surface: string; line: string; text: string; text2: string; text3: string;
  up: string; down: string; info: string; brand: string; warn: string; flat: string;
}

export function readColors(): ChartColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim() || "#888888";
  return {
    bg: v("--bg"), surface: v("--surface"), line: v("--line"), text: v("--text"), text2: v("--text-2"), text3: v("--text-3"),
    up: v("--up"), down: v("--down"), info: v("--info"), brand: v("--brand"), warn: v("--warn"), flat: v("--flat"),
  };
}

export function alpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
