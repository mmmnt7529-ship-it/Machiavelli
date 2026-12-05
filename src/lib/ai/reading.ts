/**
 * "قراءة ميكافيلي": generated once per 15-minute slot per symbol and locale,
 * cached (Redis/memory), never per visitor.
 * Levels and indicators come from code; the model only writes the prose.
 */
import { buildSnapshot, type TechnicalSnapshot } from "../analysis/technical";
import { memoize, slotKey } from "../cache";
import { getBars, getFundamentals } from "../data/repo";
import { getProvider } from "../data/provider";
import { findSecurity, INDICES } from "../data/universe";
import { formatNumber } from "../format";
import type { Locale } from "../i18n";
import { getMarket } from "../markets/calendar";
import type { MarketCode } from "../markets/types";
import { aiEnabled, FALLBACK_BETA, getClient, MODEL } from "./client";
import { isClean } from "../compliance";

export interface Scenario { text: string; trigger: number; invalidation: number }
export interface Reading {
  snapshot: TechnicalSnapshot;
  summary: string[];
  scenarios: { bull: Scenario; base: Scenario & { triggerHigh: number }; bear: Scenario };
  generatedBy: "ai" | "rules";
  asOf: string | null;
  source: string;
}

function levels(s: TechnicalSnapshot, daily: { high: number; low: number }[]) {
  const recent = daily.slice(-20);
  const r1 = s.resistance[0] ?? Math.max(...recent.map((b) => b.high));
  const s1 = s.support[0] ?? Math.min(...recent.map((b) => b.low));
  const mid = s.sma20 ?? (r1 + s1) / 2;
  return { r1, s1, mid };
}

const TREND_AR = { up: "صاعد", down: "هابط", sideways: "عرضي" } as const;
const TREND_EN = { up: "rising", down: "falling", sideways: "sideways" } as const;

function rules(locale: Locale, name: string, s: TechnicalSnapshot, lv: { r1: number; s1: number; mid: number }, fmt: (n: number) => string) {
  const rsi = s.rsi14 ?? 50;
  const vol = s.volumeVsAvg20;
  if (locale === "ar") {
    const rsiTxt = rsi >= 70 ? "في منطقة تشبع شرائي" : rsi <= 30 ? "في منطقة تشبع بيعي" : "في منطقة محايدة";
    const volTxt = vol == null ? "" : vol >= 1.5 ? `، والحجم أعلى من متوسطه بنحو ${vol.toFixed(1)} مرة` : vol <= 0.7 ? "، والحجم أضعف من متوسطه" : "، والحجم قريب من متوسطه";
    const smaTxt = s.sma50 == null ? "" : s.lastClose > s.sma50 ? "السعر فوق متوسط 50 يومًا" : "السعر تحت متوسط 50 يومًا";
    return {
      summary: [
        `الاتجاه اليومي لسهم ${name} ${TREND_AR[s.trend.daily]}، والأسبوعي ${TREND_AR[s.trend.weekly]}.`,
        `مؤشر القوة النسبية عند ${formatNumber(rsi, "ar", 1)} ${rsiTxt}${volTxt}.`,
        `${smaTxt ? smaTxt + "، و" : ""}أقرب دعم ${fmt(lv.s1)} وأقرب مقاومة ${fmt(lv.r1)}.`,
      ],
      bull: `اختراق المقاومة يفتح الطريق لاختبار مستويات أعلى إذا صاحبه حجم أعلى من المتوسط.`,
      base: `استمرار التذبذب بين الدعم والمقاومة إلى أن يظهر محفّز واضح.`,
      bear: `كسر الدعم يعني أن البائعين يسيطرون على المدى القصير.`,
    };
  }
  const rsiTxt = rsi >= 70 ? "overbought" : rsi <= 30 ? "oversold" : "neutral";
  return {
    summary: [
      `${name}'s daily trend is ${TREND_EN[s.trend.daily]} and the weekly trend is ${TREND_EN[s.trend.weekly]}.`,
      `RSI is ${formatNumber(rsi, "en", 1)}, ${rsiTxt}${vol != null ? `, with volume at ${vol.toFixed(1)}x its 20-day average` : ""}.`,
      `Nearest support is ${fmt(lv.s1)} and nearest resistance ${fmt(lv.r1)}.`,
    ],
    bull: "A break above resistance on above-average volume opens room for higher levels.",
    base: "Range trading between support and resistance until a clear catalyst appears.",
    bear: "A break below support hands short-term control to sellers.",
  };
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "bull", "base", "bear"],
  properties: {
    summary: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
    bull: { type: "string" }, base: { type: "string" }, bear: { type: "string" },
  },
} as const;

async function aiProse(locale: Locale, payload: unknown) {
  const client = getClient();
  if (!client) return null;
  const lang = locale === "ar" ? "العربية الفصحى المبسطة" : "plain English";
  const msg = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system:
      "You write the technical reading card for a stock page on Machiavelli Bourse. Use ONLY the numbers in the JSON. " +
      "Calm, precise, short sentences, no exclamation marks, no emoji, no buy/sell instructions or imperative verbs. " +
      "summary: exactly 3 sentences covering trend, momentum/volume, and key levels. " +
      "bull/base/bear: one sentence each describing the scenario; the trigger and invalidation levels are shown separately, so describe conditions, not new numbers. " +
      "Latin digits. Currency next to prices.",
    messages: [{ role: "user", content: `Language: ${lang}\n\n${JSON.stringify(payload)}` }],
  });
  if (msg.stop_reason === "refusal") return null;
  const text = msg.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return null;
  try {
    return JSON.parse(text.text) as { summary: string[]; bull: string; base: string; bear: string };
  } catch {
    return null;
  }
}

export async function getReading(market: MarketCode, symbol: string, locale: Locale): Promise<Reading | null> {
  return memoize(`reading:${market}:${symbol}:${locale}:${slotKey()}:${aiEnabled() ? "ai" : "r"}`, 20 * 60, async () => {
    const m = getMarket(market)!;
    const [b15, d, w] = await Promise.all([
      getBars({ market, symbol, range: "5D", interval: "15m" }),
      getBars({ market, symbol, range: "1Y", interval: "1d" }),
      getBars({ market, symbol, range: "5Y", interval: "1w" }),
    ]);
    if (d.bars.length < 30) return null;
    const snap = buildSnapshot(b15.bars, d.bars, w.bars);
    const lv = levels(snap, d.bars);
    const sec = findSecurity(market, symbol);
    const name = locale === "ar" ? sec?.nameAr ?? INDICES.find((i) => i.code === symbol)?.nameAr ?? symbol : sec?.nameEn ?? symbol;
    const unit = locale === "ar" ? (m.priceUnit === "fils" ? "فلس" : m.currency) : m.priceUnit === "fils" ? "fils" : m.currency;
    const fmt = (n: number) => `${formatNumber(n, locale, m.priceUnit === "fils" ? 1 : n < 10 ? 3 : 2)} ${unit}`;
    const base = rules(locale, name, snap, lv, fmt);
    let prose: { summary: string[]; bull: string; base: string; bear: string } | null = null;
    let by: Reading["generatedBy"] = "rules";
    if (aiEnabled()) {
      try {
        const f = sec ? await getFundamentals(market, symbol) : null;
        prose = await aiProse(locale, {
          name, market, currency: unit, snapshot: snap,
          levels: { resistance: lv.r1, support: lv.s1, sma20: lv.mid },
          valuation: f ? { pe: f.pe, pb: f.pb, dividendYieldPct: f.dividendYield } : null,
        });
        // AI wording that breaks the content rules is dropped for the rule-based text.
        if (prose && ![...prose.summary, prose.bull, prose.base, prose.bear].every(isClean)) {
          console.warn("[reading] AI prose failed the content rules, using rules", market, symbol);
          prose = null;
        }
        if (prose) by = "ai";
      } catch (e) {
        console.error("[reading] AI failed, using rules", (e as Error).message);
      }
    }
    const p = prose ?? { summary: base.summary, bull: base.bull, base: base.base, bear: base.bear };
    return {
      snapshot: snap,
      summary: p.summary.slice(0, 3),
      scenarios: {
        bull: { text: p.bull, trigger: lv.r1, invalidation: lv.s1 },
        base: { text: p.base, trigger: lv.s1, triggerHigh: lv.r1, invalidation: lv.r1 },
        bear: { text: p.bear, trigger: lv.s1, invalidation: lv.mid },
      },
      generatedBy: by,
      asOf: d.asOf,
      source: getProvider().id,
    };
  });
}
