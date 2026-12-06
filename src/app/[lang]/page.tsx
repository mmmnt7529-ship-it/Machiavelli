import { abs, jsonLd, pageMeta } from "@/lib/seo";
import { localizePath } from "@/lib/i18n/paths";
import Link from "@/components/ui/Link";
import { demoHidden, providerName } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { tvExchange, tvQuoteList, tvSymbol } from "@/components/tradingview/config";
import { TVMarketQuotes, TVSymbolOverview } from "@/components/tradingview/widgets";
import { INDICES, MAIN_INDEX_BY_MARKET } from "@/lib/data/universe";
import { AdSlot } from "@/components/ui/AdSlot";
import { Heatmap } from "@/components/Heatmap";
import { MarketClocks } from "@/components/layout/MarketClocks";
import { LiveStatus } from "@/components/layout/LiveStatus";
import { QuoteTable } from "@/components/QuoteTable";
import { Logo } from "@/components/ui/Logo";
import { Prose } from "@/components/ui/Prose";
import { TV_WIDGETS_ENABLED } from "@/components/tradingview/config";
import { DemoBadge } from "@/components/tradingview/DemoBadge";
import { Card, RichText } from "@/components/ui/primitives";
import { getPulse } from "@/lib/ai/pulse";
import { clockItems } from "@/lib/clocks";
import { getAllQuotes, getMarketQuotes } from "@/lib/data/repo";
import { getI18n } from "@/lib/i18n/server";
import { enabledMarkets, getMarket } from "@/lib/markets/calendar";
import { DEFAULT_MARKET } from "@/lib/markets/config";
import type { MarketCode } from "@/lib/markets/types";
import type { TFn } from "@/lib/i18n";


export async function generateMetadata() {
  const { t, locale } = await getI18n();
  return pageMeta("/", locale, `${t("brand.full")} — ${t("brand.tagline")}`, t("seo.home"), { title: { absolute: `${t("brand.full")} — ${t("brand.tagline")}` } });
}

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { t, locale } = await getI18n();
  const demo = TV_WIDGETS_ENABLED ? <DemoBadge /> : null;
  const sp = await searchParams;
  const market = (getMarket(sp.m ?? "")?.code ?? DEFAULT_MARKET) as MarketCode;
  const m = getMarket(market)!;
  const markets = enabledMarkets();
  const hide = demoHidden();
  const [rows, all, pulse] = hide ? [[], [], null] : await Promise.all([getMarketQuotes(market), getAllQuotes(), getPulse(market, locale)]);
  const gainers = [...rows].sort((a, b) => b.changePct - a.changePct).slice(0, 10);
  const losers = [...rows].sort((a, b) => a.changePct - b.changePct).slice(0, 10);
  const active = [...rows].sort((a, b) => b.value - a.value).slice(0, 10);
  const asOf = rows[0]?.asOf ?? null;

  return (
    <div className="flex flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([
        {
          "@context": "https://schema.org", "@type": "WebSite", name: t("brand.full"), url: abs(localizePath("/", locale)), inLanguage: locale,
          potentialAction: { "@type": "SearchAction", target: `${abs(localizePath("/ask", locale))}?q={search_term_string}`, "query-input": "required name=search_term_string" },
        },
        { "@context": "https://schema.org", "@type": "Organization", name: t("brand.full"), url: abs("/"), logo: abs("/brand/icon-512.png") },
      ]) }} />
      <section className="relative overflow-hidden card px-5 py-8 lg:py-12">
        <div className="pattern-layer pattern-star" aria-hidden />
        <div className="relative flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
          <Logo height={96} />
          <div>
            <h1 className="text-brand">{t("brand.full")}</h1>
            <p className="font-kufi text-[18px] lg:text-[22px] text-text mt-1">{t("brand.tagline")}</p>
            <p className="text-text-2 mt-3 max-w-3xl">{t("home.hero")}</p>
          </div>
        </div>
      </section>

      <Card title={t("home.marketHours")}>
        <MarketClocks items={clockItems()} />
      </Card>

      <div className="flex flex-wrap gap-1" role="tablist" aria-label={t("common.market")}>
        {markets.map((mk) => (
          <Link key={mk.code} href={mk.code === DEFAULT_MARKET ? "/" : `/?m=${mk.code}`} scroll={false} role="tab" aria-selected={mk.code === market} className={`chip !text-[13px] !py-1 ${mk.code === market ? "!text-brand !border-brand" : ""}`}>
            {locale === "ar" ? mk.nameAr : mk.nameEn}
          </Link>
        ))}
      </div>

      {hide ? <RealOnly market={market} locale={locale} t={t} name={locale === "ar" ? m.nameAr : m.nameEn} /> : pulse && (<>
      <div className="grid lg:grid-cols-3 gap-6">
        <Card
          className="lg:col-span-1"
          title={<span className="flex items-center gap-2">{t("home.pulse")}{demo} <span className="chip chip-info">{pulse.generatedBy === "ai" ? t("ai.generatedBy") : t("ai.ruleBased")}</span></span>}
        >
          <div className="flex flex-col gap-2 text-[15px]">
            {pulse.sentences.map((s, i) => <p key={i}><Prose text={s} /></p>)}
          </div>
          <div className="mt-4">
            <LiveStatus source={providerName(locale)} market={market} timezone={m.timezone} cityAr={m.cityAr} cityEn={m.cityEn} delayMinutes={m.delayMinutes} asOf={asOf} />
          </div>
          <p className="mt-2 text-[12px] text-text-2">{t("home.pulseNote")}</p>
        </Card>
        <Card className="lg:col-span-2" title={<>{t("home.heatmap")}{demo}</>} action={<Link className="text-[13px] text-info inline-flex items-center min-h-11 px-1" href="/heatmap">{t("common.viewAll")}</Link>}>
          <Heatmap
            key={market}
            initial={market}
            height={360}
            markets={markets.map((x) => ({ code: x.code, nameAr: x.nameAr, nameEn: x.nameEn }))}
            items={all.map((r) => ({ market: r.market, symbol: r.symbol, nameAr: r.nameAr, nameEn: r.nameEn, changePct: r.changePct, weight: r.marketCap, sector: r.sector }))}
          />
        </Card>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
        <Card title={<>{t("home.gainers")}{demo}</>}><QuoteTable rows={gainers} locale={locale} t={t} cols={["price", "changePct"]} /></Card>
        <Card title={<>{t("home.losers")}{demo}</>}><QuoteTable rows={losers} locale={locale} t={t} cols={["price", "changePct"]} /></Card>
        <Card title={<>{t("home.active")}{demo}</>}><QuoteTable rows={active} locale={locale} t={t} cols={["price", "value"]} /></Card>
      </div>
      </>)}
      <AdSlot slot="home-bottom" />
    </div>
  );
}

/** Production without a licensed data source: TradingView where it is allowed, "coming soon" elsewhere. */
function RealOnly({ market, locale, t, name }: { market: MarketCode; locale: "ar" | "en"; t: TFn; name: string }) {
  const ex = tvExchange(market);
  if (!ex) return <ComingSoon t={t} kind="market" title={name} />;
  const symbols = INDICES.filter((i) => i.market === market)
    .sort((a, b) => (a.code === MAIN_INDEX_BY_MARKET[market] ? -1 : b.code === MAIN_INDEX_BY_MARKET[market] ? 1 : 0))
    .map((i) => ({ label: locale === "ar" ? i.nameAr : i.nameEn, symbol: tvSymbol(market, i.code)! }));
  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <Card className="lg:col-span-3" title={name}><TVSymbolOverview symbols={symbols} height={440} /></Card>
      <Card className="lg:col-span-2" title={t("tv.quotes")}><TVMarketQuotes title={name} symbols={tvQuoteList(market, locale)} height={440} /></Card>
    </div>
  );
}
