/**
 * "نبض ميكافيلي": three sentences per market, regenerated each 15-minute slot.
 * Also hosts the anomaly scan (volume > 3x average, gap without disclosure).
 */
import { memoize, slotKey } from "../cache";
import { getBars, getBreadth, getMarketQuotes, getQuote, getSectors } from "../data/repo";
import { getProvider } from "../data/provider";
import { MAIN_INDEX_BY_MARKET } from "../data/universe";
import { formatNumber, formatPct } from "../format";
import { createT, getMessages, type Locale } from "../i18n";
import type { MarketCode } from "../markets/types";
import { aiEnabled, FALLBACK_BETA, getClient, MODEL } from "./client";
import { isClean } from "../compliance";

export interface Anomaly {
  market: MarketCode; symbol: string; nameAr: string; nameEn: string;
  kind: "volume_spike" | "gap_no_disclosure";
  ratio?: number; gapPct?: number; note: string;
}

export async function scanAnomalies(market: MarketCode, locale: Locale): Promise<Anomaly[]> {
  return memoize(`anom:${market}:${locale}:${slotKey()}`, 20 * 60, async () => {
    const rows = await getMarketQuotes(market);
    const discl = await getProvider().getDisclosures({ market, limit: 50 });
    const out: Anomaly[] = [];
    for (const r of rows) {
      const { bars } = await getBars({ market, symbol: r.symbol, range: "3M" });
      if (bars.length < 22) continue;
      const last = bars[bars.length - 1]!, prev = bars[bars.length - 2]!;
      const avg = bars.slice(-21, -1).reduce((a, b) => a + b.volume, 0) / 20;
      const ratio = last.volume / avg;
      const gapPct = ((last.open - prev.close) / prev.close) * 100;
      const hasDisc = discl.some((d) => d.symbol === r.symbol && Date.parse(d.publishedAt) >= (prev.time - 86400) * 1000);
      if (ratio >= 3) {
        out.push({
          market, symbol: r.symbol, nameAr: r.nameAr, nameEn: r.nameEn, kind: "volume_spike", ratio,
          note: locale === "ar"
            ? `حجم تداول ${r.nameAr} بلغ نحو ${ratio.toFixed(1)} مرة متوسط 20 يومًا. قد يرتبط ذلك بخبر أو إعادة توازن مراكز أو صفقة كبيرة، ولا يدل وحده على اتجاه.`
            : `${r.nameEn} volume is about ${ratio.toFixed(1)}x its 20-day average. This can reflect news, position rebalancing or a block trade, and is not directional on its own.`,
        });
      }
      if (Math.abs(gapPct) >= 3 && !hasDisc) {
        out.push({
          market, symbol: r.symbol, nameAr: r.nameAr, nameEn: r.nameEn, kind: "gap_no_disclosure", gapPct,
          note: locale === "ar"
            ? `افتتح ${r.nameAr} بفجوة ${formatPct(gapPct, "ar", 1)} دون إفصاح منشور. الاحتمالات تشمل خبرًا قطاعيًا أو حركة في السوق الأوسع أو أوامر كبيرة قبل الافتتاح.`
            : `${r.nameEn} opened with a ${formatPct(gapPct, "en", 1)} gap and no published disclosure. Possible drivers include sector news, broad-market moves or large pre-open orders.`,
        });
      }
    }
    return out;
  });
}

export interface Pulse { market: MarketCode; sentences: string[]; generatedBy: "ai" | "rules"; asOf: string | null }

export async function getPulse(market: MarketCode, locale: Locale): Promise<Pulse> {
  return memoize(`pulse:${market}:${locale}:${slotKey()}:${aiEnabled() ? "ai" : "r"}`, 20 * 60, async () => {
    const t = createT(getMessages(locale));
    const idx = MAIN_INDEX_BY_MARKET[market];
    const [q, breadth, sectors, rows] = await Promise.all([getQuote(market, idx), getBreadth(market), getSectors(market), getMarketQuotes(market)]);
    const top = [...rows].sort((a, b) => Math.abs(b.changePct * b.marketCap) - Math.abs(a.changePct * a.marketCap))[0];
    const lead = [...sectors].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
    const facts = {
      index: idx, level: q?.price, changePct: q?.changePct, breadth,
      leadingSector: lead ? { sector: t(`sectors.${lead.sector}`), changePct: lead.changePct } : null,
      biggestMover: top ? { name: locale === "ar" ? top.nameAr : top.nameEn, changePct: top.changePct } : null,
    };
    const rules = (): string[] => {
      if (!q) return [t("common.noData")];
      const dir = q.changePct > 0 ? (locale === "ar" ? "ارتفع" : "rose") : q.changePct < 0 ? (locale === "ar" ? "تراجع" : "fell") : (locale === "ar" ? "استقر" : "was flat");
      if (locale === "ar") {
        return [
          `${dir} مؤشر ${idx} ${formatPct(q.changePct, "ar")} إلى ${formatNumber(q.price, "ar")} نقطة.`,
          lead ? `قاد قطاع ${t(`sectors.${lead.sector}`)} الحركة بتغير ${formatPct(lead.changePct, "ar")}، والاتساع ${breadth.up} صاعد مقابل ${breadth.down} هابط.` : `الاتساع ${breadth.up} صاعد مقابل ${breadth.down} هابط.`,
          top ? `الأثر الأكبر جاء من ${top.nameAr} بتغير ${formatPct(top.changePct, "ar")}.` : "",
        ].filter(Boolean);
      }
      return [
        `${idx} ${dir} ${formatPct(q.changePct, "en")} to ${formatNumber(q.price, "en")}.`,
        lead ? `${t(`sectors.${lead.sector}`)} led with ${formatPct(lead.changePct, "en")}; breadth was ${breadth.up} up, ${breadth.down} down.` : `Breadth was ${breadth.up} up, ${breadth.down} down.`,
        top ? `The largest index impact came from ${top.nameEn} at ${formatPct(top.changePct, "en")}.` : "",
      ].filter(Boolean);
    };
    let sentences = rules();
    let by: Pulse["generatedBy"] = "rules";
    const client = getClient();
    if (client && q) {
      try {
        const msg = await client.beta.messages.create({
          model: MODEL, max_tokens: 2000, betas: [FALLBACK_BETA], fallbacks: "default",
          output_config: {
            effort: "low",
            format: { type: "json_schema", schema: { type: "object", additionalProperties: false, required: ["sentences"], properties: { sentences: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 } } } },
          },
          system: "Write exactly three short sentences on what moved this market in the latest session: what drove the index, which sector led, and which stock stood out. Use only the numbers in the JSON. Calm tone, no exclamation marks, no advice, Latin digits.",
          messages: [{ role: "user", content: `Language: ${locale === "ar" ? "Arabic, in clear, friendly Egyptian colloquial (عامية مصرية مهذبة)" : "English"}\n${JSON.stringify(facts)}` }],
        });
        const b = msg.stop_reason !== "refusal" ? msg.content.find((x) => x.type === "text") : undefined;
        if (b && b.type === "text") {
          const ai = (JSON.parse(b.text) as { sentences: string[] }).sentences;
          if (ai.every(isClean)) { sentences = ai; by = "ai"; }
        }
      } catch (e) {
        console.error("[pulse] AI failed, using rules", (e as Error).message);
      }
    }
    return { market, sentences, generatedBy: by, asOf: q?.asOf ?? null };
  });
}
