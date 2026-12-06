import { demoHidden } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { pageMeta } from "@/lib/seo";
import Link from "@/components/ui/Link";
import { MarketFilter } from "@/components/MarketFilter";
import { Card, Num } from "@/components/ui/primitives";
import { getProvider } from "@/lib/data/provider";
import { findSecurity } from "@/lib/data/universe";
import { formatCompact, formatPct } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { getMarket } from "@/lib/markets/calendar";
import { formatTime } from "@/lib/markets/time";
import type { MarketCode } from "@/lib/markets/types";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/news", locale, t("news.title"), t("seo.news")); }

const SCORE = { positive: 1, neutral: 0, negative: -1 } as const;

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { t, locale } = await getI18n();
  if (demoHidden()) return <div className="flex flex-col gap-4"><h1>{t("news.title")}</h1><ComingSoon t={t} kind="feature" /></div>;
  const sp = await searchParams;
  const market = getMarket(sp.m ?? "")?.code as MarketCode | undefined;
  const p = getProvider();
  const [news, discs] = await Promise.all([p.getNews({ market, limit: 40 }), p.getDisclosures({ market, limit: 10 })]);
  const tz = getMarket(market ?? "EGX")!.timezone;

  // Daily sentiment index: mean label score per day, scaled to -100..100.
  const days = new Map<string, number[]>();
  for (const n of news) { const d = n.publishedAt.slice(0, 10); days.set(d, [...(days.get(d) ?? []), SCORE[n.sentiment]]); }
  const series = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-7).map(([d, v]) => ({ d, v: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) }));
  const when = (iso: string) => `${iso.slice(0, 10)} ${formatTime(new Date(iso), tz, locale)}`;

  return (
    <div className="flex flex-col gap-4">
      <h1>{t("news.title")}</h1>
      <MarketFilter path="/news" current={market} allLabel={t("news.allMarkets")} locale={locale} />
      <Card title={`${t("news.sentimentIndex")} · ${t("news.index7")}`}>
        <div className="flex items-end gap-2 h-24" role="img" aria-label={t("news.sentimentIndex")}>
          {series.map((s) => (
            <div key={s.d} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
              <Num className={`text-[11px] ${s.v > 0 ? "text-up" : s.v < 0 ? "text-down" : "text-text-2"}`}>{s.v > 0 ? `+${s.v}` : s.v < 0 ? `−${-s.v}` : "0"}</Num>
              <div className={`w-full rounded-sm ${s.v >= 0 ? "bg-up" : "bg-down"}`} style={{ height: `${Math.max(4, Math.abs(s.v) * 0.6)}%`, opacity: 0.7 }} />
              <Num className="text-[10px] text-text-2">{s.d.slice(5)}</Num>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid lg:grid-cols-[3fr_2fr] gap-4">
        <section className="flex flex-col gap-2">
          <h2>{t("news.news")}</h2>
          {news.map((n) => (
            <article key={n.id} className="card p-3 flex flex-col gap-1">
              <div className="flex flex-wrap gap-2 items-center text-[12px] text-text-2">
                <span className={`chip ${n.sentiment === "positive" ? "!text-up" : n.sentiment === "negative" ? "!text-down" : ""}`}>{n.sentiment === "positive" ? "▲ " : n.sentiment === "negative" ? "▼ " : "■ "}{t(`news.${n.sentiment}`)}</span>
                {n.symbols.map((s) => <Link key={s} className="chip num" href={`/stock/${n.market}/${s}`}>{s}</Link>)}
                <span>{t("news.source")}: {n.source}</span>
                <Num>{when(n.publishedAt)}</Num>
              </div>
              <h3 className="text-[15px] font-medium">{locale === "ar" ? n.titleAr : n.titleEn}</h3>
              <p className="text-text-2 text-[14px]">{locale === "ar" ? n.bodyAr : n.bodyEn}</p>
            </article>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2>{t("news.disclosures")}</h2>
          {discs.map((d) => {
            const sec = findSecurity(d.market, d.symbol);
            const x = d.extracted;
            return (
              <article key={d.id} className="card p-3 flex flex-col gap-2">
                <div className="flex flex-wrap gap-2 items-center text-[12px] text-text-2">
                  <Link className="chip num" href={`/stock/${d.market}/${d.symbol}`}>{d.symbol}</Link><Num>{when(d.publishedAt)}</Num>
                </div>
                <h3 className="text-[15px] font-medium">{locale === "ar" ? d.titleAr : d.titleEn}</h3>
                {x && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                    <dt className="text-text-2">{t("news.revenue")}</dt><dd><Num dir="auto">{formatCompact((x.revenue ?? 0) * 1e6, locale)}</Num> {sec ? t(`currency.${getMarket(sec.market)?.currency ?? "EGP"}`) : ""}</dd>
                    <dt className="text-text-2">{t("news.netIncome")}</dt><dd><Num dir="auto">{formatCompact((x.netIncome ?? 0) * 1e6, locale)}</Num></dd>
                    <dt className="text-text-2">{t("news.yoy")}</dt><dd className={(x.yoyPct ?? 0) >= 0 ? "text-up" : "text-down"}><Num>{(x.yoyPct ?? 0) >= 0 ? "▲ " : "▼ "}{formatPct(x.yoyPct, locale, 1)}</Num></dd>
                    <dt className="text-text-2">{t("news.qoq")}</dt><dd className={(x.qoqPct ?? 0) >= 0 ? "text-up" : "text-down"}><Num>{(x.qoqPct ?? 0) >= 0 ? "▲ " : "▼ "}{formatPct(x.qoqPct, locale, 1)}</Num></dd>
                    {x.reasonAr && <><dt className="text-text-2">{t("news.reason")}</dt><dd>{x.reasonAr}</dd></>}
                  </dl>
                )}
                <details className="text-[13px] text-text-2"><summary className="cursor-pointer">{t("news.readOriginal")}</summary><p className="mt-1" lang="ar" dir="rtl">{d.originalText}</p></details>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}
