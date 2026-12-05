/**
 * Content rules for anything the platform writes about a security
 * (AI answers, automatic readings, alerts). Pure: safe to import anywhere.
 *
 * The platform explains data; it never tells a reader to buy or sell, never
 * promises returns, and every automatic analysis carries the disclaimer below.
 */

export const AI_DISCLAIMER = {
  ar: "تحليل آلي لأغراض تعليمية. ليس توصية بالشراء أو البيع. الاستثمار في الأسهم يحمل مخاطر فقدان رأس المال.",
  en: "Automated analysis for educational purposes. Not a recommendation to buy or sell. Investing in stocks carries the risk of losing capital.",
} as const;

/** Versions of the legal texts; bump when the wording changes so consent is asked again. */
export const LEGAL_VERSION = "2026-12-01";

// Arabic has no \b in JS regexes: a "word edge" is the start/end or a non-letter.
const L = "(?:^|[^\\p{L}\\p{M}])";
const R = "(?=$|[^\\p{L}\\p{M}])";
const w = (s: string) => new RegExp(`${L}(?:${s})${R}`, "iu");

/** Phrases that read as an order, a personal recommendation or a promise. */
export const BANNED: { id: string; re: RegExp }[] = [
  // Imperatives to trade (فصحى + عامية)
  { id: "imperative_buy_ar", re: w("اشترِ|اشتري|اشتروا|اشترِه|اشتريه|اشتريها|اشتروه") },
  { id: "imperative_sell_ar", re: w("بِع|بيعوا|بيعه|بيعها|بِعه|بِعها") },
  { id: "enter_exit_ar", re: w("(?:ادخل|ادخلوا|خش|خشوا)\\s+(?:في\\s+|على\\s+|ع\\s+)?(?:ال)?سهم|(?:اخرج|اخرجوا|اطلع|اطلعوا)\\s+من\\s+(?:ال)?سهم") },
  { id: "now_ar", re: w("(?:شراء|بيع|اشتري|بيع|ادخل|خش)\\s+(?:الآن|الان|فورًا|فورا|دلوقتي|حالًا|حالا)") },
  { id: "must_ar", re: w("(?:لازم|يجب أن|يجب ان|ينبغي أن|ننصحك ب?أن|أنصحك ب?أن|انصحك)\\s*(?:ت|ن)?(?:شتري|بيع|دخل|خرج|اشتري|تشتري|تبيع)") },
  { id: "recommend_ar", re: w("(?:توصية|توصيتنا|نوصي|أوصي|اوصي|ننصح|أنصح|انصح)\\s+(?:قوية\\s+)?(?:ب)?(?:ال)?(?:شراء|بيع|تجميع|تخفيف)") },
  { id: "strong_ar", re: w("(?:شراء|بيع)\\s+قوي") },
  // Promises
  { id: "guarantee_ar", re: w("(?:ربح|أرباح|ارباح|عائد|مكسب|مكاسب|صعود|ارتفاع)\\s+(?:مضمون|مضمونة|مؤكد|مؤكدة|أكيد|أكيدة|اكيد|اكيدة)") },
  { id: "certain_ar", re: w("(?:سيرتفع|سيصعد|هيطلع|هيعلى|سينخفض|هينزل|هيقع)\\s+(?:حتمًا|حتما|أكيد|اكيد|بالتأكيد|مؤكد)|(?:حتمًا|حتما|بالتأكيد)\\s+(?:سيرتفع|سيصعد|هيطلع|سينخفض|هينزل)") },
  { id: "hype_ar", re: w("فرصة\\s+(?:لا\\s+تعوض|لا\\s+تتعوض|ذهبية|العمر)|بدون\\s+مخاطر(?:ة)?|بلا\\s+مخاطر(?:ة)?|مفيش\\s+مخاطر(?:ة)?") },
  // English
  { id: "imperative_en", re: /\b(?:buy|sell|short)\s+(?:it|this|now|today|immediately|the stock|this stock|shares)\b/i },
  { id: "strong_en", re: /\bstrong\s+(?:buy|sell)\b/i },
  { id: "recommend_en", re: /\b(?:i|we)\s+(?:strongly\s+)?(?:recommend|advise|suggest)\s+(?:you\s+)?(?:to\s+)?(?:buy|sell|buying|selling)\b|\byou\s+(?:should|must|need to)\s+(?:buy|sell)\b/i },
  { id: "guarantee_en", re: /\bguaranteed\s+(?:profit|profits|return|returns|gain|gains|upside)\b|\brisk[- ]free\b|\bcan(?:'|no)t\s+lose\b|\bsure\s+(?:profit|thing|bet)\b|\bwill\s+(?:definitely|certainly|surely)\s+(?:rise|go up|fall|drop)\b/i },
];

// "ليس توصية بالشراء" / "not a recommendation to buy" are the disclaimer, not a recommendation.
const NEGATION = /(?:^|[^\p{L}])(?:ليس|ليست|لا|ولا|لن|غير|مش|ماهوش|not|no|never|don't|do not|isn't|aren't)(?:[^\p{L}]+[\p{L}\p{M}]+){0,2}[^\p{L}]*$/iu;

export interface BannedHit { id: string; match: string }

/** Every banned phrase in `text` that is not negated just before it. */
export function findBanned(text: string): BannedHit[] {
  const hits: BannedHit[] = [];
  for (const b of BANNED) {
    const re = new RegExp(b.re.source, b.re.flags.includes("g") ? b.re.flags : b.re.flags + "g");
    for (const m of text.matchAll(re)) {
      const before = text.slice(Math.max(0, m.index - 24), m.index + (m[0].length - m[0].trimStart().length));
      if (NEGATION.test(before)) continue;
      hits.push({ id: b.id, match: m[0].trim() });
    }
  }
  return hits;
}

export const isClean = (text: string) => findBanned(text).length === 0;

/**
 * Streaming filter: text is released one sentence (or line) at a time, and a
 * sentence with a banned phrase is replaced by a short neutral note, so the
 * phrase never reaches the reader.
 */
export class SentenceGuard {
  private buf = "";
  private removed = 0;
  constructor(private note: string) {}

  /** Adds streamed text; returns what is safe to show now. */
  push(delta: string): string {
    this.buf += delta;
    // A boundary is a newline, or ., !, ?, ؟ followed by whitespace (so "48.7" is not split).
    let cut = -1;
    for (const m of this.buf.matchAll(/\n|[.!?؟](?=\s)/g)) cut = m.index + m[0].length;
    if (cut < 0 && this.buf.length > 600) cut = this.buf.lastIndexOf(" ", this.buf.length - 60) + 1;
    if (cut <= 0) return "";
    const ready = this.buf.slice(0, cut);
    this.buf = this.buf.slice(cut);
    return this.clean(ready);
  }

  /** Releases whatever is left at the end of the answer. */
  flush(): string {
    const rest = this.clean(this.buf);
    this.buf = "";
    return rest;
  }

  get removedCount() { return this.removed; }

  private clean(chunk: string): string {
    // Check sentence by sentence inside the chunk.
    return chunk.replace(/(?:[^\n.!?؟]|[.!?؟](?!\s|$))*(?:[.!?؟](?=\s|$)|\n|$)/g, (s) => {
      if (!s || isClean(s)) return s;
      this.removed++;
      return `_${this.note}_${s.endsWith("\n") ? "\n" : " "}`;
    });
  }
}
