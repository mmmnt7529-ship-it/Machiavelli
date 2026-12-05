"use client";

import { usePrefs } from "../providers";
import { TV_TAPE, tvLocale, tvSymbol } from "./config";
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

/** Scrolling strip of EGX indices and leading stocks (top bar). */
export function TVTickerTape() {
  const { prefs, t } = usePrefs();
  // The static "tickers" widget, not the scrolling "ticker-tape": nothing on the site moves on its own.
  return (
    <TVWidget
      widget="tickers"
      height={72}
      lazy={false}
      className="px-2"
      label={t("tv.tapeLabel")}
      config={(th: TVTheme) => ({
        symbols: TV_TAPE.slice(0, 6).map(([code, title]) => ({ proName: tvSymbol("EGX", code), title })),
        showSymbolLogo: true,
        isTransparent: true,
        colorTheme: th.mode,
        locale: tvLocale(prefs.locale),
      })}
    />
  );
}
