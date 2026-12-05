/** Arabic-tolerant search: hamza forms, taa marbuta, alef maqsura, tatweel, diacritics. */
import { ALL_SECURITIES, INDICES } from "./data/universe";

export function normalizeArabic(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, "") // diacritics + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/^ال/, "")
    .replace(/\sال/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lev(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

export interface SearchHit {
  kind: "stock" | "index";
  market: string;
  symbol: string;
  nameAr: string;
  nameEn: string;
  score: number;
}

export function search(q: string, limit = 10): SearchHit[] {
  const nq = normalizeArabic(q);
  if (!nq) return [];
  const hits: SearchHit[] = [];
  const score = (fields: string[]): number => {
    let best = 0;
    for (const f of fields) {
      const nf = normalizeArabic(f);
      if (!nf) continue;
      if (nf === nq) best = Math.max(best, 100);
      else if (nf.startsWith(nq)) best = Math.max(best, 80);
      else if (nf.includes(nq)) best = Math.max(best, 60);
      else {
        for (const w of nf.split(" ")) {
          const d = lev(w, nq);
          if (nq.length >= 4 && d <= 1) best = Math.max(best, 45);
          else if (nq.length >= 6 && d <= 2) best = Math.max(best, 35);
        }
      }
    }
    return best;
  };
  for (const s of ALL_SECURITIES) {
    const sc = score([s.symbol, s.nameAr, s.nameEn, ...(s.aliases ?? [])]);
    // EGX first: small boost so Egyptian matches rank above equal Gulf matches.
    if (sc) hits.push({ kind: "stock", market: s.market, symbol: s.symbol, nameAr: s.nameAr, nameEn: s.nameEn, score: sc + (s.market === "EGX" ? 2 : 0) });
  }
  for (const i of INDICES) {
    const sc = score([i.code, i.nameAr, i.nameEn]);
    if (sc) hits.push({ kind: "index", market: i.market, symbol: i.code, nameAr: i.nameAr, nameEn: i.nameEn, score: sc + 1 });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
