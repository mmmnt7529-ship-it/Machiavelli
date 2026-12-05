/** Fallback badge for companies without a logo: two Arabic initials and a stable colour. */

const STOP = new Set(["شركة", "مجموعة", "القابضة", "للاستثمار", "و"]);

/** First letters of the first two meaningful words, ignoring the definite article (ال). */
export function initials(nameAr: string): string {
  const words = nameAr
    .replace(/[()\-–—.،,]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => (w.startsWith("لل") && w.length > 4 ? w.slice(2) : w.startsWith("ال") && w.length > 3 ? w.slice(2) : w));
  const letters = words.slice(0, 2).map((w) => w[0]!);
  if (letters.length === 1 && words[0]!.length > 1) letters.push(words[0]![1]!);
  // Zero-width non-joiner keeps the two Arabic letters apart (initials, not a word fragment).
  return letters.join("\u200c").replace(/[أإآ]/g, "ا");
}

/**
 * Brand tokens a badge may use. Up/down colours are excluded on purpose: on a
 * market site they mean "rising" and "falling".
 */
export const BADGE_TOKENS = ["--brand", "--info", "--warn", "--flat", "--text-2"] as const;

export function badgeToken(market: string, symbol: string): (typeof BADGE_TOKENS)[number] {
  let h = 2166136261;
  for (const c of `${market}:${symbol}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return BADGE_TOKENS[(h >>> 0) % BADGE_TOKENS.length]!;
}
