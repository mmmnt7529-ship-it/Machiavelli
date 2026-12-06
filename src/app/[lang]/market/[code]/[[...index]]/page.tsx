import { notFound } from "next/navigation";
import { demoHidden, providerName } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { pageMeta } from "@/lib/seo";
import Link from "@/components/ui/Link";
import type { Metadata } from "next";
import { StockChart } from "@/components/chart/StockChart";
import { LiveStatus, StatusChip } from "@/components/layout/LiveStatus";
import { QuoteTable } from "@/components/QuoteTable";
import { Prose } from "@/components/ui/Prose";
import { tvExchange, tvQuoteList, tvScreenerMarket, tvSymbol } from "@/components/tradingview/config";
import { DemoBadge } from "@/components/tradingview/DemoBadge";
import { TVMarketQuotes, TVScreener, TVSymbolOverview } from "@/components/tradingview/widgets";
import { Card, Change, Num, RichText } from "@/components/ui/primitives";
import { getPulse, scanAnomalies } from "@/lib/ai/pulse";
import { getBars, getBreadth, getIndexQuote, getMarketQuotes, getSectors, marketStatus } from "@/lib/data/repo";
import { INDICES, MAIN_INDEX_BY_MARKET } from "@/lib/data/universe";
import { formatCompact, formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { enabledMarkets, getMarket } from "@/lib/markets/calendar";
import type { MarketCode } from "@/lib/markets/types";

// Static, regenerated every 15 minutes and on demand after each worker cycle.
export const revalidate = 900;
type P = { params: Promise<{ code: string; index?: string[] }> };

export function generateStaticParams() {
  return enabledMarkets().flatMap((m) => [{ code: m.code, index: [] as string[] }, ...INDICES.filter((i) => i.market === m.code).map((i) => ({ code: m.code, index: [i.code] }))]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { code, index } = await params;
  const { t, locale } = await getI18n();
  const m = getMarket(code);
  if (!m) return { title: code };
  const name = locale === "ar" ? m.nameAr : m.nameEn;
  return pageMeta(`/market/${m.code}${index?.[0] ? `/${index[0]}` : ""}`, locale, name, t("seo.market", { name }));
}

export default async function MarketPage({ params }: P) {
  const { code: raw, index: idxParam } = await params;
  const { t, locale } = await getI18n();
  const m = getMarket(raw);
  if (!m) notFound();
  const code = m.code as MarketCode;
  const indices = INDICES.filter((i) => i.market === code);
  const idxCode = indices.find((i) => i.code === idxParam?.[0])?.code ?? MAIN_INDEX_BY_MARKET[code];
  const indexChips = (
    <div className="flex flex-wrap gap-1">
      {indices.map((i) => (
        <Link key={i.code} href={i.code === MAIN_INDEX_BY_MARKET[code] ? `/market/${code}` : `/market/${code}/${i.code}`} className={`chip !text-[13px] ${i.code === idxCode ? "!text-brand !border-brand" : ""}`}>{locale === "ar" ? i.nameAr : i.nameEn}</Link>
      ))}
    </div>
  );
  if (demoHidden()) {
    // No licensed data yet: real TradingView data where it is allowed, nothing invented elsewhere.
    const ex = tvExchange(code);
    const tvIdx = tvSymbol(code, idxCode);
    const scr = tvScreenerMarket(code);
    return (
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1>{locale === "ar" ? m.nameAr : m.nameEn}</h1>
            <span className="chip">{m.mic}</span>
            <StatusChip market={code} initial={marketStatus(code).status} />
          </div>
          {ex && indexChips}
        </header>
        {ex && tvIdx ? (
          <>
            <Card>
              <TVSymbolOverview symbols={[idxCode, ...indices.map((i) => i.code).filter((c) => c !== idxCode)].map((c) => ({ label: INDICES.find((i) => i.code === c)?.[locale === "ar" ? "nameAr" : "nameEn"] ?? c, symbol: tvSymbol(code, c)! }))} />
            </Card>
            <Card title={t("tv.quotes")}><TVMarketQuotes title={locale === "ar" ? m.nameAr : m.nameEn} symbols={tvQuoteList(code, locale, 30)} height={720} /></Card>
          </>
        ) : !scr ? (
          <ComingSoon t={t} kind="market" />
        ) : null}
        {scr && (
          <Card title={t("tv.allStocks")} action={<Link className="text-[13px] text-info inline-flex items-center min-h-11 px-1" href={`/screener?m=${code === "DFM" ? "ADX" : code}`}>{t("common.viewAll")}</Link>}>
            <TVScreener market={scr} screen="general" height={680} />
          </Card>
        )}
      </div>
    );
  }
  const [iq, breadth, sectors, rows, bars, pulse, anomalies] = await Promise.all([
    getIndexQuote(idxCode), getBreadth(code), getSectors(code), getMarketQuotes(code),
    getBars({ market: code, symbol: idxCode, range: "1D" }), getPulse(code, locale), scanAnomalies(code, locale),
  ]);
  const status = marketStatus(code);
  const tvMain = tvSymbol(code, idxCode);
  const demo = tvMain ? <DemoBadge /> : null;
  const total = breadth.up + breadth.down + breadth.flat || 1;
  const largest = [...rows].sort((a, b) => b.marketCap - a.marketCap).slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1>{locale === "ar" ? m.nameAr : m.nameEn}</h1>
          <span className="chip">{m.mic}</span>
          <StatusChip market={code} initial={status.status} />
        </div>
        {indexChips}
        {!tvMain && iq && (
          <div className="flex flex-wrap items-baseline gap-4">
            <Num className="text-[32px] lg:text-[40px]">{formatNumber(iq.price, locale)}</Num>
            <Change value={iq.change} pct={iq.changePct} locale={locale} className="text-[18px]" />
          </div>
        )}
        {!tvMain && <LiveStatus source={providerName(locale)} market={code} timezone={m.timezone} cityAr={m.cityAr} cityEn={m.cityEn} delayMinutes={m.delayMinutes} asOf={iq?.asOf ?? null} />}
      </header>

      {tvMain ? (
        <Card>
          <TVSymbolOverview symbols={[idxCode, ...indices.map((i) => i.code).filter((c) => c !== idxCode)].map((c) => ({ label: INDICES.find((i) => i.code === c)?.[locale === "ar" ? "nameAr" : "nameEn"] ?? c, symbol: tvSymbol(code, c)! }))} />
        </Card>
      ) : (
      <Card>
        <StockChart key={idxCode} market={code} symbol={idxCode} timezone={m.timezone} priceUnit="index" initialRange="1D" initialBars={bars.bars} />
      </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card title={<>{t("home.pulse")}{demo}</>}>
          {pulse.sentences.map((s, i) => <p key={i}><Prose text={s} /></p>)}
          {anomalies.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2 text-[14px]">
              {anomalies.slice(0, 4).map((a) => (
                <li key={`${a.symbol}${a.kind}`} className="border-s-2 ps-3" style={{ borderColor: "var(--info)" }}>
                  <RichText text={a.note} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={<>{t("market.breadth")}{demo}</>}>
          <div className="flex h-3 rounded overflow-hidden" role="img" aria-label={`${breadth.up} ${t("market.up")}, ${breadth.down} ${t("market.down")}, ${breadth.flat} ${t("market.flat")}`}>
            <div style={{ width: `${(breadth.up / total) * 100}%`, background: "var(--up)" }} />
            <div style={{ width: `${(breadth.flat / total) * 100}%`, background: "var(--flat)" }} />
            <div style={{ width: `${(breadth.down / total) * 100}%`, background: "var(--down)" }} />
          </div>
          <dl className="grid grid-cols-3 mt-3 text-center">
            <div><dt className="text-[12px] text-text-2">▲ {t("market.up")}</dt><dd className="up num text-[20px]">{breadth.up}</dd></div>
            <div><dt className="text-[12px] text-text-2">■ {t("market.flat")}</dt><dd className="flat num text-[20px]">{breadth.flat}</dd></div>
            <div><dt className="text-[12px] text-text-2">▼ {t("market.down")}</dt><dd className="down num text-[20px]">{breadth.down}</dd></div>
          </dl>
          <dl className="grid grid-cols-2 mt-4 gap-2">
            <div><dt className="text-[12px] text-text-2">{t("market.turnover")}</dt><dd><Num dir="auto">{formatCompact(breadth.value, locale)}</Num> <span className="text-[12px] text-text-2">{t(`currency.${m.currency}`)}</span></dd></div>
            <div><dt className="text-[12px] text-text-2">{t("common.volume")}</dt><dd><Num dir="auto">{formatCompact(breadth.volume, locale)}</Num></dd></div>
          </dl>
        </Card>
        <Card title={<>{t("market.sectors")}{demo}</>}>
          <table className="tbl">
            <tbody>
              {sectors.map((s) => (
                <tr key={s.sector}>
                  <td>{t(`sectors.${s.sector}`)} <span className="text-text-2 text-[12px]">({s.count})</span></td>
                  <td className="n"><Change pct={s.changePct} locale={locale} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title={<>{t("market.largest")}{demo}</>}><QuoteTable rows={largest} locale={locale} t={t} cols={["sector", "price", "changePct", "value", "marketCap"]} /></Card>
      <Card title={<>{t("market.constituents")}{demo}</>}><QuoteTable rows={[...rows].sort((a, b) => a.symbol.localeCompare(b.symbol))} locale={locale} t={t} cols={["sector", "price", "changePct", "volume", "value", "marketCap"]} /></Card>
    </div>
  );
}
