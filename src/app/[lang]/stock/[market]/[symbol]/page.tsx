import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { StockChart } from "@/components/chart/StockChart";
import { LiveStatus } from "@/components/layout/LiveStatus";
import { Financials } from "@/components/stock/Financials";
import { ProReading } from "@/components/stock/ProReading";
import { AdSlot } from "@/components/ui/AdSlot";
import { limitStatements } from "@/lib/fundamentals-limit";
import { DEFAULT_LIMITS } from "@/lib/plans";
import { LivePrice } from "@/components/stock/LivePrice";
import { AlertButton, WatchButton } from "@/components/stock/StockActions";
import { Prose } from "@/components/ui/Prose";
import { tvSymbol } from "@/components/tradingview/config";
import { DemoBadge } from "@/components/tradingview/DemoBadge";
import { TVAdvancedChart, TVFinancials, TVSymbolInfo, TVTechnical } from "@/components/tradingview/widgets";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { Card, Change, Num, Price, RichText } from "@/components/ui/primitives";
import { Term } from "@/components/ui/Term";
import { getReading } from "@/lib/ai/reading";
import { getBars, getCorporateActions, getFundamentals, getMarketQuotes, getQuote, marketStatus } from "@/lib/data/repo";
import { demoHidden, getProvider, providerName } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { ALL_SECURITIES, EGX_SECURITIES, findSecurity } from "@/lib/data/universe";
import { formatCompact, formatNumber, formatPct } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { getMarket } from "@/lib/markets/calendar";
import { formatTime } from "@/lib/markets/time";
import type { MarketCode } from "@/lib/markets/types";
import { USD_PER } from "@/lib/screener";
import { abs, jsonLd, pageMeta } from "@/lib/seo";
import { localizePath } from "@/lib/i18n/paths";

// Static, regenerated every 15 minutes and on demand after each worker cycle.
export const revalidate = 900;
/** EGX names are prerendered at build; other symbols are generated on first request. */
export function generateStaticParams() {
  return EGX_SECURITIES.map((s) => ({ market: "EGX", symbol: s.symbol }));
}

type Params = { params: Promise<{ market: string; symbol: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { market, symbol } = await params;
  const { t, locale } = await getI18n();
  const s = findSecurity(market, symbol);
  const m = getMarket(market);
  if (!s || !m) return { title: symbol };
  const hide = demoHidden();
  const q = hide ? null : await getQuote(m.code as MarketCode, s.symbol);
  const name = locale === "ar" ? s.nameAr : s.nameEn;
  const vars = {
    name, symbol: s.symbol, market: locale === "ar" ? m.nameAr : m.nameEn,
    price: q ? formatNumber(q.price, locale) : "—", ccy: m.priceUnit === "fils" ? t("currency.fils") : t(`currency.${m.currency}`),
  };
  return pageMeta(`/stock/${m.code}/${encodeURIComponent(s.symbol)}`, locale, t("seo.stockTitle", vars), t(hide ? "seo.stockDescNoPrice" : "seo.stockDesc", vars));
}

export default async function StockPage({ params }: Params) {
  const p = await params;
  const { t, locale } = await getI18n();
  const sec = findSecurity(p.market, p.symbol);
  const m = getMarket(p.market);
  if (!sec || !m) notFound();
  const code = m.code as MarketCode;
  if (demoHidden()) {
    // No licensed data yet: TradingView where allowed, otherwise no numbers at all.
    const tvs = tvSymbol(code, sec.symbol);
    return (
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <nav className="text-[13px] text-text-2 flex gap-2" aria-label="breadcrumb">
            <Link href={`/market/${code}`}>{locale === "ar" ? m.nameAr : m.nameEn}</Link>
            <span aria-hidden>/</span>
            <span>{t(`sectors.${sec.sector}`)}</span>
          </nav>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <CompanyLogo market={sec.market} symbol={sec.symbol} nameAr={sec.nameAr} nameEn={sec.nameEn} size={64} />
              <div className="min-w-0">
                <h1 className="!font-sans !text-[24px] lg:!text-[32px] !font-semibold">{locale === "ar" ? sec.nameAr : sec.nameEn}</h1>
                <p className="text-text-2 text-[14px] flex flex-wrap gap-2 items-center">
                  <span>{locale === "ar" ? sec.nameEn : sec.nameAr}</span>
                  <span aria-hidden>·</span>
                  <bdi dir="ltr" className="num">{sec.symbol}</bdi>
                  <span className="chip">{m.mic}</span>
                </p>
              </div>
            </div>
            <WatchButton market={code} symbol={sec.symbol} />
          </div>
          {tvs && <TVSymbolInfo symbol={tvs} />}
        </header>
        {tvs ? (
          <>
            <Card><TVAdvancedChart symbol={tvs} timezone={m.timezone} /></Card>
            <div className="grid lg:grid-cols-2 gap-6">
              <Card title={t("tv.technical")}><TVTechnical symbol={tvs} /></Card>
              <Card title={t("tv.financials")}><TVFinancials symbol={tvs} /></Card>
            </div>
          </>
        ) : (
          <ComingSoon t={t} kind="market" />
        )}
      </div>
    );
  }
  const provider = getProvider();
  const [q, f, reading, bars1d, actions, disclosures, news, marketRows] = await Promise.all([
    getQuote(code, sec.symbol),
    getFundamentals(code, sec.symbol),
    getReading(code, sec.symbol, locale),
    getBars({ market: code, symbol: sec.symbol, range: "1D" }),
    getCorporateActions(code, sec.symbol),
    provider.getDisclosures({ market: code, symbol: sec.symbol, limit: 6 }),
    provider.getNews({ market: code, symbol: sec.symbol, limit: 6 }),
    getMarketQuotes(code),
  ]);
  if (!q) notFound();
  // Real EGX prices via TradingView widgets until a licensed vendor is connected.
  const tv = tvSymbol(code, sec.symbol);
  const demo = tv ? <DemoBadge /> : null;
  const unit = m.priceUnit === "fils" ? t("currency.fils") : t(`currency.${m.currency}`);
  const status = marketStatus(code);
  const closedNote =
    status.status === "closed" || status.status === "holiday"
      ? t("status.marketClosedBar", {
          day: status.lastTradingDay
            ? new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${status.lastTradingDay}T12:00:00Z`))
            : "—",
        })
      : null;

  // Peers: same sector, same market first, then the other markets.
  const samePeers = marketRows.filter((r) => r.sector === sec.sector && r.symbol !== sec.symbol).sort((a, b) => b.marketCap - a.marketCap).slice(0, 5);
  const otherSecs = ALL_SECURITIES.filter((s) => s.sector === sec.sector && s.market !== code).slice(0, 5);
  const otherPeers = (await Promise.all(otherSecs.map(async (s) => ({ s, q: await getQuote(s.market, s.symbol), f: await getFundamentals(s.market, s.symbol) })))).filter((x) => x.q);
  const peerFund = await Promise.all(samePeers.map((r) => getFundamentals(code, r.symbol)));

  const stat = (label: React.ReactNode, value: React.ReactNode) => (
    <div className="flex flex-col gap-0.5 py-2 border-b border-line">
      <dt className="text-[13px] text-text-2">{label}</dt>
      <dd className="text-[15px]">{value}</dd>
    </div>
  );
  const px = (n: number | null | undefined) => <Price value={n} market={m} locale={locale} />;
  const trendLabel = (x: "up" | "down" | "sideways") => (
    <span className={x === "up" ? "up" : x === "down" ? "down" : "flat"}>{x === "up" ? "▲" : x === "down" ? "▼" : "■"} {t(`ai.${x}`)}</span>
  );

  const path = `/stock/${code}/${encodeURIComponent(sec.symbol)}`;
  const ld = [
    {
      "@context": "https://schema.org", "@type": "Corporation",
      name: locale === "ar" ? sec.nameAr : sec.nameEn, alternateName: locale === "ar" ? sec.nameEn : sec.nameAr,
      tickerSymbol: `${m.mic}:${sec.symbol}`, url: abs(localizePath(path, locale)),
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t("nav.home"), item: abs(localizePath("/", locale)) },
        { "@type": "ListItem", position: 2, name: locale === "ar" ? m.nameAr : m.nameEn, item: abs(localizePath(`/market/${code}`, locale)) },
        { "@type": "ListItem", position: 3, name: locale === "ar" ? sec.nameAr : sec.nameEn, item: abs(localizePath(path, locale)) },
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      {/* 1. Header */}
      <header className="flex flex-col gap-3">
        <nav className="text-[13px] text-text-2 flex gap-2" aria-label="breadcrumb">
          <Link href={`/market/${code}`}>{locale === "ar" ? m.nameAr : m.nameEn}</Link>
          <span aria-hidden>/</span>
          <span>{t(`sectors.${sec.sector}`)}</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <CompanyLogo market={sec.market} symbol={sec.symbol} nameAr={sec.nameAr} nameEn={sec.nameEn} size={64} />
            <div className="min-w-0">
            <h1 className="!font-sans !text-[24px] lg:!text-[32px] !font-semibold">{locale === "ar" ? sec.nameAr : sec.nameEn}</h1>
            <p className="text-text-2 text-[14px] flex flex-wrap gap-2 items-center">
              <span>{locale === "ar" ? sec.nameEn : sec.nameAr}</span>
              <span aria-hidden>·</span>
              <bdi dir="ltr" className="num">{sec.symbol}</bdi>
              <span className="chip">{m.mic}</span>
            </p>
            </div>
          </div>
          <div className="flex gap-2">
            <WatchButton market={code} symbol={sec.symbol} />
            <AlertButton market={code} symbol={sec.symbol} />
          </div>
        </div>
        {tv ? (
          <TVSymbolInfo symbol={tv} />
        ) : (
          <>
            <LivePrice price={q.price} change={q.change} changePct={q.changePct} priceUnit={m.priceUnit} unitLabel={unit} source={q.source} asOf={q.asOf} />
            <LiveStatus source={providerName(locale)} market={code} timezone={m.timezone} cityAr={m.cityAr} cityEn={m.cityEn} delayMinutes={m.delayMinutes} asOf={q.asOf} />
          </>
        )}
      </header>

      {/* 2. Chart */}
      {tv ? (
        <Card><TVAdvancedChart symbol={tv} timezone={m.timezone} /></Card>
      ) : (
      <Card>
        <StockChart
          market={code} symbol={sec.symbol} timezone={m.timezone} priceUnit={m.priceUnit}
          initialRange="1D" initialBars={bars1d.bars} closedNote={closedNote}
        />
      </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* 3. Key stats */}
        <Card title={<>{t("stock.stats")}{demo}</>} className="lg:col-span-1">
          <dl className="grid grid-cols-2 gap-x-4">
            {stat(t("stock.prevClose"), px(q.prevClose))}
            {stat(t("stock.open"), px(q.open))}
            {stat(t("stock.dayHigh"), px(q.high))}
            {stat(t("stock.dayLow"), px(q.low))}
            {stat(<Term k="high52">{t("stock.high52")}</Term>, px(f?.high52))}
            {stat(<Term k="high52">{t("stock.low52")}</Term>, px(f?.low52))}
            {stat(t("common.volume"), <Num dir="auto">{formatCompact(q.volume, locale)}</Num>)}
            {stat(t("common.value"), <Num dir="auto">{formatCompact(q.value, locale)}</Num>)}
            {stat(<Term k="marketCap">{t("common.marketCap")}</Term>, <span><Num dir="auto">{formatCompact(f?.marketCap, locale)}</Num> <span className="text-[12px] text-text-2">{t(`currency.${m.currency}`)}</span></span>)}
            {stat(<Term k="pe">{t("stock.pe")}</Term>, <Num>{formatNumber(f?.pe, locale, 2)}</Num>)}
            {stat(<Term k="pb">{t("stock.pb")}</Term>, <Num>{formatNumber(f?.pb, locale, 2)}</Num>)}
            {stat(<Term k="dy">{t("stock.dy")}</Term>, <Num>{f ? `${formatNumber(f.dividendYield, locale, 2)}%` : "—"}</Num>)}
            {stat(<Term k="eps">{t("stock.eps")}</Term>, <Num>{formatNumber(f?.eps, locale, 3)}</Num>)}
            {stat(<Term k="beta">{t("stock.beta")}</Term>, <Num>{formatNumber(f?.beta, locale, 2)}</Num>)}
            {stat(<Term k="freeFloat">{t("stock.freeFloat")}</Term>, <Num>{f ? `${formatNumber(f.freeFloat, locale, 1)}%` : "—"}</Num>)}
          </dl>
          <p className="mt-3 text-[12px] text-text-2">{t("common.source")}: {q.source}</p>
        </Card>

        {/* 4. Machiavelli's reading */}
        <Card
          className="lg:col-span-2"
          id="reading"
          title={<span className="flex items-center gap-2">{t("stock.reading")}{demo} <span className="chip chip-info">{reading?.generatedBy === "ai" ? t("ai.generatedBy") : t("ai.ruleBased")}</span></span>}
        >
          {!reading ? (
            <p className="text-text-2">{t("common.noData")}</p>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-3 gap-2">
                {(["m15", "daily", "weekly"] as const).map((k) => (
                  <div key={k} className="rounded border border-line p-2 text-center">
                    <div className="text-[12px] text-text-2">{t("ai.trend")} · {t(`ai.${k}`)}</div>
                    <div className="text-[15px] font-medium">{trendLabel(reading.snapshot.trend[k])}</div>
                  </div>
                ))}
              </div>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[14px]">
                <div><dt className="text-text-2 text-[12px]"><Term k="rsi">RSI 14</Term></dt><dd><Num>{formatNumber(reading.snapshot.rsi14, locale, 1)}</Num></dd></div>
                <div><dt className="text-text-2 text-[12px]"><Term k="macd">MACD</Term></dt><dd><Num>{formatNumber(reading.snapshot.macd.hist, locale, 3)}</Num></dd></div>
                <div><dt className="text-text-2 text-[12px]"><Term k="sma">SMA 20 / 50 / 200</Term></dt><dd><Num className="text-[13px]">{[reading.snapshot.sma20, reading.snapshot.sma50, reading.snapshot.sma200].map((x) => formatNumber(x, locale, 2)).join(" / ")}</Num></dd></div>
                <div><dt className="text-text-2 text-[12px]">{t("ai.volumeVsAvg")}</dt><dd><Num>{reading.snapshot.volumeVsAvg20 != null ? `${formatNumber(reading.snapshot.volumeVsAvg20, locale, 2)}x` : "—"}</Num></dd></div>
              </dl>
              <div>
                <h3 className="!text-[16px] mb-1">{t("ai.summary")}</h3>
                {reading.summary.map((s, i) => <p key={i}><Prose text={s} /></p>)}
              </div>
              <ProReading market={code} symbol={sec.symbol} />
              <p className="text-[12px] text-text-2">
                {t("common.notAdvice")}{" "}
                {reading.asOf && (locale === "ar" ? `البيانات حتى ${formatTime(new Date(q.asOf), m.timezone, locale)} بتوقيت ${m.cityAr}، متأخرة ${m.delayMinutes} دقيقة.` : `Data as of ${formatTime(new Date(q.asOf), m.timezone, locale)} ${m.cityEn} time, delayed ${m.delayMinutes} minutes.`)}
              </p>
            </div>
          )}
        </Card>
      </div>

      <AdSlot slot="stock-mid" />

      {/* 5. Financials */}
      {f && (
        <Card title={<>{t("stock.financials")}{demo}</>}>
          <Financials f={limitStatements(f, DEFAULT_LIMITS.free.financialYears)} freeYears={DEFAULT_LIMITS.free.financialYears} />
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* 6. Dividends + corporate actions */}
        <Card title={<>{t("stock.dividends")}{demo}</>}>
          <table className="tbl">
            <thead><tr><th>{t("stock.exDate")}</th><th>{t("stock.payDate")}</th><th className="n">{t("stock.amount")}</th><th className="n">{t("stock.yield")}</th></tr></thead>
            <tbody>
              {f?.dividends.map((d) => (
                <tr key={d.exDate}><td className="num">{d.exDate}</td><td className="num">{d.payDate}</td><td className="n">{formatNumber(d.amount, locale, 3)}</td><td className="n">{formatNumber(d.yield, locale, 2)}%</td></tr>
              ))}
            </tbody>
          </table>
          {actions.length > 0 && (
            <div className="mt-4">
              <h3 className="!text-[15px] mb-2">{t("stock.corporateActions")}</h3>
              <ul className="text-[14px] flex flex-col gap-1">
                {actions.map((a) => <li key={a.exDate}><span className="num text-text-2 me-2">{a.exDate}</span>{locale === "ar" ? a.descriptionAr : a.descriptionEn}</li>)}
              </ul>
            </div>
          )}
        </Card>

        {/* 7. Disclosures with AI summary beside the original text */}
        <Card title={t("stock.disclosures")}>
          {disclosures.length === 0 && <p className="text-text-2">{t("common.noData")}</p>}
          <ul className="flex flex-col gap-4">
            {disclosures.map((d) => (
              <li key={d.id} className="border-b border-line pb-3">
                <div className="flex justify-between gap-2 text-[13px] text-text-2"><span>{locale === "ar" ? d.titleAr : d.titleEn}</span><span className="num shrink-0">{d.publishedAt.slice(0, 10)}</span></div>
                {d.extracted && (
                  <p className="mt-1 text-[14px]">
                    <span className="chip chip-info me-2">{t("stock.summary")}</span>
                    {locale === "ar"
                      ? <>الإيرادات <Num dir="auto">{formatCompact((d.extracted.revenue ?? 0) * 1e6, locale)}</Num>، صافي الربح <Num dir="auto">{formatCompact((d.extracted.netIncome ?? 0) * 1e6, locale)}</Num> (<Num>{formatPct(d.extracted.yoyPct, locale, 1)}</Num> سنويًا، <Num>{formatPct(d.extracted.qoqPct, locale, 1)}</Num> ربعيًا). السبب المذكور: {d.extracted.reasonAr}.</>
                      : <>Revenue <Num dir="auto">{formatCompact((d.extracted.revenue ?? 0) * 1e6, locale)}</Num>, net income <Num dir="auto">{formatCompact((d.extracted.netIncome ?? 0) * 1e6, locale)}</Num> (<Num>{formatPct(d.extracted.yoyPct, locale, 1)}</Num> YoY, <Num>{formatPct(d.extracted.qoqPct, locale, 1)}</Num> QoQ).</>}
                  </p>
                )}
                <details className="mt-1 text-[13px]">
                  <summary className="cursor-pointer text-info">{t("stock.original")}</summary>
                  <p className="mt-1 text-text-2" dir="rtl">{d.originalText}</p>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* News */}
      <Card title={t("stock.news")}>
        {news.length === 0 && <p className="text-text-2">{t("common.noData")}</p>}
        <ul className="flex flex-col gap-2">
          {news.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-3 border-b border-line pb-2">
              <span>{locale === "ar" ? n.titleAr : n.titleEn}</span>
              <span className="flex gap-2 shrink-0 text-[12px] items-center">
                <span className={`chip ${n.sentiment === "positive" ? "up" : n.sentiment === "negative" ? "down" : ""}`}>{t(`news.${n.sentiment}`)}</span>
                <span className="num text-text-2">{n.publishedAt.slice(0, 10)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {/* 8. Peers */}
      <Card title={<>{t("stock.peers")}{demo}</>}>
        <div className="relative overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>{t("common.name")}</th><th>{t("common.market")}</th><th className="n">{t("common.price")}</th><th className="n">{t("common.changePct")}</th><th className="n">{t("stock.pe")}</th><th className="n">{t("stock.pb")}</th><th className="n">{t("stock.dy")}</th><th className="n">{t("common.marketCap")} (USD)</th></tr>
            </thead>
            <tbody>
              <tr className="bg-surface-2">
                <td><span className="flex items-center gap-2"><CompanyLogo market={sec.market} symbol={sec.symbol} nameAr={sec.nameAr} nameEn={sec.nameEn} size={20} />{locale === "ar" ? sec.nameAr : sec.nameEn}</span></td><td>{code}</td><td className="n">{formatNumber(q.price, locale)}</td>
                <td className="n"><Change pct={q.changePct} locale={locale} /></td><td className="n">{formatNumber(f?.pe, locale)}</td><td className="n">{formatNumber(f?.pb, locale)}</td>
                <td className="n">{formatNumber(f?.dividendYield, locale)}%</td><td className="n">{formatCompact((f?.marketCap ?? 0) * (USD_PER[m.currency] ?? 0), locale)}</td>
              </tr>
              {samePeers.map((r, i) => (
                <tr key={r.symbol}>
                  <td><Link href={`/stock/${code}/${encodeURIComponent(r.symbol)}`} className="flex items-center gap-2"><CompanyLogo market={code} symbol={r.symbol} nameAr={r.nameAr} nameEn={r.nameEn} size={20} />{locale === "ar" ? r.nameAr : r.nameEn}</Link></td><td>{code}</td>
                  <td className="n">{formatNumber(r.price, locale)}</td><td className="n"><Change pct={r.changePct} locale={locale} /></td>
                  <td className="n">{formatNumber(peerFund[i]?.pe, locale)}</td><td className="n">{formatNumber(peerFund[i]?.pb, locale)}</td>
                  <td className="n">{formatNumber(peerFund[i]?.dividendYield, locale)}%</td><td className="n">{formatCompact((peerFund[i]?.marketCap ?? 0) * (USD_PER[m.currency] ?? 0), locale)}</td>
                </tr>
              ))}
              {otherPeers.map(({ s, q: oq, f: of }) => (
                <tr key={`${s.market}:${s.symbol}`}>
                  <td><Link href={`/stock/${s.market}/${encodeURIComponent(s.symbol)}`} className="flex items-center gap-2"><CompanyLogo market={s.market} symbol={s.symbol} nameAr={s.nameAr} nameEn={s.nameEn} size={20} />{locale === "ar" ? s.nameAr : s.nameEn}</Link></td><td>{s.market}</td>
                  <td className="n">{formatNumber(oq!.price, locale)}</td><td className="n"><Change pct={oq!.changePct} locale={locale} /></td>
                  <td className="n">{formatNumber(of?.pe, locale)}</td><td className="n">{formatNumber(of?.pb, locale)}</td>
                  <td className="n">{formatNumber(of?.dividendYield, locale)}%</td><td className="n">{formatCompact((of?.marketCap ?? 0) * (USD_PER[of?.currency ?? ""] ?? 0), locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[12px] text-text-2">{t("portfolio.fxNote")}</p>
      </Card>
    </div>
  );
}
