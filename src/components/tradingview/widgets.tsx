"use client";

import { usePrefs } from "../providers";
import { TV_TAPE, TV_TAPE_MARKETS, tvLocale, tvSymbol, type Screen } from "./config";
import { TVWidget, type TVTheme } from "./TVWidget";

const alpha = (hex: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/** Full interactive chart for one symbol (stock page). */
export function TVAdvancedChart({ symbol, timezone, height = 560 }: { symbol: string; timezone: string; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="advanced-chart"
      height={height}
      lazy={false}
      label={t("tv.chartLabel", { symbol })}
      config={(th: TVTheme) => ({
        autosize: true,
        symbol,
        interval: "D",
        timezone,
        theme: th.mode,
        style: "1",
        locale: tvLocale(prefs.locale),
        backgroundColor: th.surface,
        gridColor: alpha(th.line, 0.6),
        withdateranges: true,
        hide_side_toolbar: false,
        allow_symbol_change: false,
        save_image: true,
        calendar: false,
        support_host: "https://www.tradingview.com",
      })}
    />
  );
}

/** Price and change header for one symbol (stock page). */
export function TVSymbolInfo({ symbol }: { symbol: string }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="symbol-info"
      height={190}
      lazy={false}
      label={t("tv.priceLabel", { symbol })}
      config={(th: TVTheme) => ({ symbol, width: "100%", locale: tvLocale(prefs.locale), colorTheme: th.mode, isTransparent: true })}
    />
  );
}

/** Index overview with tabs (market page). */
export function TVSymbolOverview({ symbols, height = 460 }: { symbols: { label: string; symbol: string }[]; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="symbol-overview"
      height={height}
      lazy={false}
      label={t("tv.overviewLabel")}
      config={(th: TVTheme) => ({
        symbols: symbols.map((s) => [s.label, `${s.symbol}|1D`]),
        chartOnly: false,
        width: "100%",
        height: "100%",
        autosize: true,
        locale: tvLocale(prefs.locale),
        colorTheme: th.mode,
        isTransparent: true,
        showVolume: true,
        showMA: false,
        hideDateRanges: false,
        hideMarketStatus: false,
        hideSymbolLogo: false,
        scalePosition: prefs.locale === "ar" ? "left" : "right",
        scaleMode: "Normal",
        fontFamily: "IBM Plex Sans Arabic, -apple-system, sans-serif",
        fontSize: "12",
        noTimeScale: false,
        valuesTracking: "1",
        changeMode: "price-and-percent",
        chartType: "area",
        lineWidth: 2,
        lineType: 0,
        dateRanges: ["1d|15", "1m|30", "3m|60", "12m|1D", "60m|1W", "all|1M"],
        lineColor: th.brand,
        topColor: alpha(th.brand, 0.28),
        bottomColor: alpha(th.brand, 0),
        upColor: th.up,
        downColor: th.down,
        borderUpColor: th.up,
        borderDownColor: th.down,
        wickUpColor: th.up,
        wickDownColor: th.down,
        fontColor: th.text2,
        gridLineColor: alpha(th.line, 0.6),
        widgetFontColor: th.text,
        volumeUpColor: alpha(th.up, 0.4),
        volumeDownColor: alpha(th.down, 0.4),
      })}
    />
  );
}

const tapeSymbols = () => [
  ...TV_TAPE_MARKETS.map(([m, code]) => ({ proName: tvSymbol(m, code), title: code })),
  ...TV_TAPE.slice(3, 6).map(([code, title]) => ({ proName: tvSymbol("EGX", code), title })),
].filter((x) => x.proName);

/**
 * Top bar: main indices of the markets with free data, plus leading EGX stocks.
 * Wide screens get the static "tickers" row; phones get the compact tape, which
 * fits one line instead of squeezing a single ticker. Each loads only when shown.
 */
export function TVTickerTape() {
  const { prefs, t } = usePrefs();
  return (
    <>
      <div className="hidden md:block">
        <TVWidget
          widget="tickers"
          height={72}
          className="px-2"
          label={t("tv.tapeLabel")}
          config={(th: TVTheme) => ({
            symbols: tapeSymbols().slice(0, 6),
            showSymbolLogo: true,
            isTransparent: true,
            colorTheme: th.mode,
            locale: tvLocale(prefs.locale),
          })}
        />
      </div>
      <div className="md:hidden">
        <TVWidget
          widget="ticker-tape"
          height={46}
          label={t("tv.tapeLabel")}
          config={(th: TVTheme) => ({
            symbols: tapeSymbols(),
            showSymbolLogo: false,
            isTransparent: true,
            displayMode: "compact",
            colorTheme: th.mode,
            locale: tvLocale(prefs.locale),
          })}
        />
      </div>
    </>
  );
}

/** Real top gainers / losers / most active for one exchange. */
export function TVHotlists({ exchange, height = 520 }: { exchange: string; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="hotlists"
      height={height}
      label={t("tv.hotlistsLabel")}
      config={(th: TVTheme) => ({
        exchange,
        dateRange: "1D",
        showChart: true,
        width: "100%",
        height: "100%",
        locale: tvLocale(prefs.locale),
        colorTheme: th.mode,
        isTransparent: true,
        showSymbolLogo: true,
        showFloatingTooltip: false,
        plotLineColorGrowing: th.up,
        plotLineColorFalling: th.down,
        belowLineFillColorGrowing: alpha(th.up, 0.12),
        belowLineFillColorFalling: alpha(th.down, 0.12),
        belowLineFillColorGrowingBottom: alpha(th.up, 0),
        belowLineFillColorFallingBottom: alpha(th.down, 0),
        gridLineColor: alpha(th.line, 0),
        scaleFontColor: th.text2,
        symbolActiveColor: alpha(th.brand, 0.12),
      })}
    />
  );
}

/** Technical rating from TradingView's own indicators (stock page). */
export function TVTechnical({ symbol, height = 450 }: { symbol: string; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="technical-analysis"
      height={height}
      label={t("tv.technicalLabel", { symbol })}
      config={(th: TVTheme) => ({
        symbol, interval: "1D", width: "100%", height: "100%", isTransparent: true,
        showIntervalTabs: true, displayMode: "single", locale: tvLocale(prefs.locale), colorTheme: th.mode,
      })}
    />
  );
}

/** Reported financials (stock page). */
export function TVFinancials({ symbol, height = 560 }: { symbol: string; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="financials"
      height={height}
      label={t("tv.financialsLabel", { symbol })}
      config={(th: TVTheme) => ({
        symbol, width: "100%", height: "100%", isTransparent: true, displayMode: "regular",
        locale: tvLocale(prefs.locale), colorTheme: th.mode,
      })}
    />
  );
}

/** Real prices and daily change for a list of symbols, in one table (home and market pages). */
export function TVMarketQuotes({ title, symbols, height = 560 }: { title: string; symbols: { s: string; d: string }[]; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="market-quotes"
      height={height}
      label={t("tv.quotesLabel")}
      config={(th: TVTheme) => ({
        width: "100%", height: "100%", isTransparent: true, showSymbolLogo: true,
        locale: tvLocale(prefs.locale), colorTheme: th.mode,
        symbolsGroups: [{ name: title, symbols: symbols.map(({ s, d }) => ({ name: s, displayName: d })) }],
      })}
    />
  );
}

/** Every listed stock of one market, sortable, with gainers / losers / most active screens. */
export function TVScreener({ market, screen = "general", height = 640 }: { market: string; screen?: Screen; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="screener"
      height={height}
      label={t("tv.screenerLabel")}
      config={(th: TVTheme) => ({
        width: "100%", height: "100%", defaultColumn: "overview", defaultScreen: screen, market,
        showToolbar: true, isTransparent: true, locale: tvLocale(prefs.locale), colorTheme: th.mode,
      })}
    />
  );
}

/** Market heatmap by sector, sized by market value. */
export function TVHeatmap({ source, height = 560 }: { source: string; height?: number }) {
  const { prefs, t } = usePrefs();
  return (
    <TVWidget
      widget="stock-heatmap"
      height={height}
      label={t("tv.heatmapLabel")}
      config={(th: TVTheme) => ({
        dataSource: source, blockSize: "market_cap_basic", blockColor: "change", grouping: "sector",
        locale: tvLocale(prefs.locale), symbolUrl: "", colorTheme: th.mode, hasTopBar: true,
        isDataSetEnabled: false, isZoomEnabled: true, hasSymbolTooltip: true, isMonoSize: false,
        width: "100%", height: "100%",
      })}
    />
  );
}
