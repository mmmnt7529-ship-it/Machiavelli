"use client";

import type { IChartApi, ISeriesApi, MouseEventParams, SeriesType, Time, UTCTimestamp } from "lightweight-charts";

// The charting library (~45 KB gzip) is fetched when a chart mounts, not with the page.
type Lib = typeof import("lightweight-charts");
let lib: Lib | null = null;
const loadLib = () => import("lightweight-charts").then((m) => (lib = m));
const L = () => lib!;
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bollinger, ema, macd, rsi, sma, stochastic, vwap, type Series } from "@/lib/analysis/indicators";
import { heikinAshi } from "@/lib/data/aggregate";
import type { Bar, Interval } from "@/lib/data/types";
import { formatCompact, formatNumber, formatPct, decimalsFor } from "@/lib/format";
import { useLive, usePrefs, useMarketStatus, TRADING_STATUSES } from "../providers";
import { alpha, readColors, type ChartColors } from "./theme";
import { ProLock } from "@/components/ui/ProLock";
import { useAccount } from "@/lib/client/account";
import { DrawingLayer, type DrawTool, type Drawing, type Pt } from "./Drawings";

type ChartType = "candles" | "line" | "area" | "bars" | "heikin";
type Range = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "5Y" | "ALL";
const RANGES: Range[] = ["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "ALL"];
const DEFAULT_INTERVAL: Record<Range, Interval> = { "1D": "15m", "5D": "15m", "1M": "1h", "3M": "1d", "6M": "1d", YTD: "1d", "1Y": "1d", "5Y": "1w", ALL: "1w" };
const INTERVALS: Interval[] = ["15m", "1h", "1d", "1w", "1mo"];

type Overlay = "sma20" | "sma50" | "sma200" | "ema20" | "ema50" | "ema200" | "bb" | "vwap" | "sr";
type PaneInd = "rsi" | "macd" | "stoch";
const OVERLAYS: Overlay[] = ["sma20", "sma50", "sma200", "ema20", "ema50", "ema200", "bb", "vwap", "sr"];
const PANES: PaneInd[] = ["rsi", "macd", "stoch"];
const IND_LABEL: Record<Overlay | PaneInd, string> = {
  sma20: "SMA 20", sma50: "SMA 50", sma200: "SMA 200", ema20: "EMA 20", ema50: "EMA 50", ema200: "EMA 200",
  bb: "Bollinger 20/2", vwap: "VWAP", sr: "S/R", rsi: "RSI 14", macd: "MACD 12/26/9", stoch: "Stochastic 14/3",
};

export interface StockChartProps {
  market: string;
  symbol: string;
  timezone: string;
  priceUnit: string;
  initialRange?: Range;
  initialBars?: Bar[];
  levels?: { support: number[]; resistance: number[] };
  closedNote?: string | null;
  height?: number;
  compact?: boolean;
}

interface Legend { time: string; o: number; h: number; l: number; c: number; v: number; chg: number }

export function StockChart(props: StockChartProps) {
  const { market, symbol, timezone, priceUnit, levels, closedNote, compact = false } = props;
  const liveStatus = useMarketStatus()[market];
  const tradingNow = liveStatus ? TRADING_STATUSES.has(liveStatus.status) : false;
  const { t, prefs } = usePrefs();
  const live = useLive();
  const locale = prefs.locale;
  const wrapRef = useRef<HTMLDivElement>(null);
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const indRef = useRef<ISeriesApi<SeriesType>[]>([]);
  const cmpRef = useRef<ISeriesApi<"Line"> | null>(null);
  const colorsRef = useRef<ChartColors | null>(null);

  const [range, setRange] = useState<Range>(props.initialRange ?? "1D");
  const [interval, setInterval] = useState<Interval>(DEFAULT_INTERVAL[props.initialRange ?? "1D"]);
  const [type, setType] = useState<ChartType>("candles");
  const [adjusted, setAdjusted] = useState(true);
  const [bars, setBars] = useState<Bar[] | null>(props.initialBars ?? null);
  const [overlays, setOverlays] = useState<Overlay[]>(["sma20", "sma50"]);
  const [panes, setPanes] = useState<PaneInd[]>(compact ? [] : ["rsi"]);
  const [legend, setLegend] = useState<Legend | null>(null);
  const [menu, setMenu] = useState<null | "ind" | "draw">(null);
  const [tool, setTool] = useState<DrawTool>("none");
  const [pending, setPending] = useState<Pt | null>(null);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [cmp, setCmp] = useState<{ market: string; symbol: string } | null>(null);
  const [cmpInput, setCmpInput] = useState("");
  const [themeVer, setThemeVer] = useState(0);
  const [error, setError] = useState(false);
  const [chartReady, setChartReady] = useState(false);
  const lastFetchKey = useRef<string>("");
  /** Set when bars changed because of a live append: series are already updated in place. */
  const liveAppend = useRef(false);

  const decimals = useMemo(() => decimalsFor(bars?.[bars.length - 1]?.close ?? 10, priceUnit), [bars, priceUnit]);
  const drawKey = `mb:draw:${market}:${symbol}`;
  // Plan limits: indicators shown at once (overlays + panes) and drawing tools.
  const account = useAccount();
  const maxInd = account?.limits.indicators ?? null;
  const indCount = overlays.length + panes.length;
  const indFull = maxInd != null && indCount >= maxInd;
  const canDraw = !!account?.limits.drawings;

  // ---- persistence of drawings (per user per symbol; server sync when signed in) ----
  useEffect(() => {
    try { setDrawings(JSON.parse(localStorage.getItem(drawKey) ?? "[]")); } catch { setDrawings([]); }
  }, [drawKey]);
  const saveDrawings = (d: Drawing[]) => { setDrawings(d); localStorage.setItem(drawKey, JSON.stringify(d)); };

  // ---- formatting in market time, Arabic month names in Arabic UI ----
  const fmtTime = useCallback((ts: number, withTime: boolean) => {
    const loc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
    return new Intl.DateTimeFormat(loc, {
      timeZone: timezone, day: "numeric", month: "short", year: withTime ? undefined : "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
    }).format(new Date(ts * 1000));
  }, [locale, timezone]);
  const intraday = interval === "15m" || interval === "1h";

  // ---- create chart once ----
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;
    loadLib().then(({ createChart, createTextWatermark }) => {
    if (disposed) return;
    const c = readColors();
    colorsRef.current = c;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { color: c.surface }, textColor: c.text3, fontFamily: "var(--font-plex-mono), monospace", fontSize: 12,
        attributionLogo: true, panes: { separatorColor: c.line, separatorHoverColor: c.surface },
      },
      grid: { vertLines: { color: alpha(c.line, 0.5) }, horzLines: { color: alpha(c.line, 0.5) } },
      rightPriceScale: { visible: locale !== "ar", borderColor: c.line },
      leftPriceScale: { visible: locale === "ar", borderColor: c.line },
      timeScale: { borderColor: c.line, timeVisible: true, secondsVisible: false, rightOffset: 4 },
      crosshair: { mode: 0, vertLine: { color: c.text3, labelBackgroundColor: c.surface }, horzLine: { color: c.text3, labelBackgroundColor: c.surface } },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      localization: { locale: locale === "ar" ? "ar-EG-u-nu-latn" : "en-US" },
    });
    chartRef.current = chart;
    createTextWatermark(chart.panes()[0]!, {
      horzAlign: "center", vertAlign: "center",
      lines: [{ text: locale === "ar" ? "ميكافيلي" : "Machiavelli", color: alpha(c.text, 0.04), fontSize: 56, fontFamily: "var(--font-reem-kufi)" }],
    });
    setChartReady(true);
    // Theme switches: re-read tokens.
    const mo = new MutationObserver(() => setThemeVer((v) => v + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-colors"] });
    cleanup = () => {
      mo.disconnect();
      chart.remove();
      chartRef.current = null;
      mainRef.current = null;
      volRef.current = null;
      indRef.current = [];
      cmpRef.current = null;
      setChartReady(false);
    };
    }).catch(() => setError(true));
    return () => { disposed = true; cleanup?.(); };
  }, [locale]);

  // ---- theme updates ----
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !themeVer) return;
    const c = readColors();
    colorsRef.current = c;
    chart.applyOptions({
      layout: { background: { color: c.surface }, textColor: c.text3 },
      grid: { vertLines: { color: alpha(c.line, 0.5) }, horzLines: { color: alpha(c.line, 0.5) } },
    });
    setType((x) => x); // triggers series rebuild via deps below
  }, [themeVer]);

  // ---- data loading ----
  const load = useCallback(async (opts?: { since?: number }) => {
    const q = new URLSearchParams({ market, symbol, range, interval, adjusted: adjusted ? "1" : "0" });
    if (opts?.since) q.set("since", String(opts.since));
    const res = await fetch(`/api/bars?${q}`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as { bars: Bar[] };
  }, [market, symbol, range, interval, adjusted]);

  useEffect(() => {
    const key = `${range}:${interval}:${adjusted}`;
    const isInitial = !lastFetchKey.current && props.initialBars && range === (props.initialRange ?? "1D") && interval === DEFAULT_INTERVAL[range] && adjusted;
    lastFetchKey.current = key;
    if (isInitial) return;
    let cancelled = false;
    setBars(null);
    load().then((r) => { if (!cancelled) { setBars(r.bars); setError(false); } }).catch(() => !cancelled && setError(true));
    return () => { cancelled = true; };
  }, [range, interval, adjusted, load, props.initialBars, props.initialRange]);

  const display = useMemo(() => (bars && type === "heikin" ? heikinAshi(bars) : bars), [bars, type]);
  const times = useMemo(() => (bars ?? []).map((b) => b.time), [bars]);

  // ---- build main + volume series when type/data shape changes ----
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !display) return;
    if (liveAppend.current && mainRef.current) {
      // Live append: never redraw the whole chart or move the user's zoom.
      liveAppend.current = false;
      return;
    }
    const c = colorsRef.current ?? readColors();
    if (mainRef.current) { chart.removeSeries(mainRef.current); mainRef.current = null; }
    if (volRef.current) { chart.removeSeries(volRef.current); volRef.current = null; }
    const scaleId = locale === "ar" ? "left" : "right";
    const common = { priceScaleId: scaleId, priceLineStyle: L().LineStyle.Dashed, priceFormat: { type: "price" as const, precision: decimals, minMove: 1 / 10 ** decimals } };
    let s: ISeriesApi<SeriesType>;
    if (type === "candles" || type === "heikin") {
      s = chart.addSeries(L().CandlestickSeries, { ...common, upColor: c.up, downColor: c.down, borderUpColor: c.up, borderDownColor: c.down, wickUpColor: c.up, wickDownColor: c.down });
      s.setData(display.map((b) => ({ time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close })));
    } else if (type === "bars") {
      s = chart.addSeries(L().BarSeries, { ...common, upColor: c.up, downColor: c.down });
      s.setData(display.map((b) => ({ time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close })));
    } else {
      const last = display[display.length - 1], first = display[0];
      const col = last && first && last.close < first.close ? c.down : c.up;
      s = type === "area"
        ? chart.addSeries(L().AreaSeries, { ...common, lineColor: col, lineWidth: 2, topColor: alpha(col, 0.24), bottomColor: alpha(col, 0) })
        : chart.addSeries(L().LineSeries, { ...common, color: col, lineWidth: 2 });
      s.setData(display.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
    }
    mainRef.current = s;
    s.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.24 }, mode: cmp ? L().PriceScaleMode.Percentage : L().PriceScaleMode.Normal });
    const v = chart.addSeries(L().HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    v.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    v.setData(display.map((b) => ({ time: b.time as UTCTimestamp, value: b.volume, color: alpha(b.close >= b.open ? c.up : c.down, 0.4) })));
    volRef.current = v;
    chart.applyOptions({
      timeScale: { timeVisible: intraday },
      localization: {
        timeFormatter: (time: Time) => fmtTime(time as number, intraday),
        priceFormatter: (p: number) => formatNumber(p, locale, decimals),
      },
    });
    chart.applyOptions({ timeScale: {
      tickMarkFormatter: (time: Time, kind: number) => {
        const d = new Date((time as number) * 1000);
        const loc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
        const o: Intl.DateTimeFormatOptions = kind === 0 ? { year: "numeric" } : kind === 1 ? { month: "short" } : kind === 2 ? { day: "numeric" } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
        return new Intl.DateTimeFormat(loc, { timeZone: timezone, ...o }).format(d);
      },
    } });
    chart.timeScale().fitContent();
    // Support/resistance from the AI reading as dashed --info lines.
    if (overlays.includes("sr") && levels) {
      for (const p of [...levels.support, ...levels.resistance]) s.createPriceLine({ price: p, color: c.info, lineStyle: L().LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [display, type, chartReady, themeVer, locale, decimals, intraday, cmp, levels, overlays.includes("sr")]);

  // ---- indicators (overlays + up to 3 lower panes) ----
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !bars || !mainRef.current) return;
    const c = colorsRef.current ?? readColors();
    for (const s of indRef.current) chart.removeSeries(s);
    indRef.current = [];
    const closes = bars.map((b) => b.close);
    const scaleId = locale === "ar" ? "left" : "right";
    const line = (data: Series, color: string, pane = 0, opts: Record<string, unknown> = {}) => {
      const s = chart.addSeries(L().LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceScaleId: pane === 0 ? scaleId : undefined, ...opts }, pane);
      s.setData(bars.flatMap((b, i) => (data[i] == null ? [] : [{ time: b.time as UTCTimestamp, value: data[i]! }])));
      indRef.current.push(s);
      return s;
    };
    const palette = [c.brand, c.info, c.text2, c.warn];
    let k = 0;
    for (const o of overlays) {
      if (o === "sr") continue;
      if (o.startsWith("sma")) line(sma(closes, Number(o.slice(3))), palette[k++ % palette.length]!);
      else if (o.startsWith("ema")) line(ema(closes, Number(o.slice(3))), palette[k++ % palette.length]!, 0, { lineStyle: L().LineStyle.Dotted });
      else if (o === "bb") {
        const b = bollinger(closes);
        line(b.upper, c.text3); line(b.mid, c.text3, 0, { lineStyle: L().LineStyle.Dashed }); line(b.lower, c.text3);
      } else if (o === "vwap" && intraday) {
        const dayKey = (i: number) => new Date(bars[i]!.time * 1000).toLocaleDateString("en-CA", { timeZone: timezone });
        line(vwap(bars, dayKey), c.warn, 0, { lineWidth: 2 });
      }
    }
    panes.slice(0, 3).forEach((p, idx) => {
      const pane = idx + 1;
      if (p === "rsi") {
        const s = line(rsi(closes), c.info, pane, { lineWidth: 2 });
        s.createPriceLine({ price: 70, color: c.text3, lineStyle: L().LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
        s.createPriceLine({ price: 30, color: c.text3, lineStyle: L().LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
      } else if (p === "macd") {
        const m = macd(closes);
        const h = chart.addSeries(L().HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
        h.setData(bars.flatMap((b, i) => (m.hist[i] == null ? [] : [{ time: b.time as UTCTimestamp, value: m.hist[i]!, color: alpha(m.hist[i]! >= 0 ? c.up : c.down, 0.6) }])));
        indRef.current.push(h);
        line(m.line, c.info, pane, { lineWidth: 2 });
        line(m.signal, c.warn, pane);
      } else {
        const st = stochastic(bars.map((b) => b.high), bars.map((b) => b.low), closes);
        const s = line(st.k, c.info, pane, { lineWidth: 2 });
        line(st.d, c.warn, pane);
        s.createPriceLine({ price: 80, color: c.text3, lineStyle: L().LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
        s.createPriceLine({ price: 20, color: c.text3, lineStyle: L().LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
      }
      chart.panes()[pane]?.setHeight(compact ? 70 : 100);
    });
  }, [bars, overlays, panes, chartReady, themeVer, locale, intraday, timezone, compact, type, cmp, levels]);

  // ---- comparison overlay (percentage mode) ----
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    if (cmpRef.current) { chart.removeSeries(cmpRef.current); cmpRef.current = null; }
    if (!cmp || !bars) return;
    const c = colorsRef.current ?? readColors();
    let cancelled = false;
    const q = new URLSearchParams({ market: cmp.market, symbol: cmp.symbol, range, interval });
    fetch(`/api/bars?${q}`).then((r) => r.json()).then((d: { bars: Bar[] }) => {
      if (cancelled || !chartRef.current) return;
      const s = chart.addSeries(L().LineSeries, { color: c.info, lineWidth: 2, priceScaleId: locale === "ar" ? "left" : "right", title: cmp.symbol, priceLineVisible: false });
      s.setData(d.bars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
      cmpRef.current = s;
    });
    return () => { cancelled = true; };
  }, [cmp, bars, range, interval, locale, chartReady]);

  // ---- crosshair legend + drawing clicks ----
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !display) return;
    const byTime = new Map(display.map((b, i) => [b.time, { b, prev: display[i - 1] }]));
    const onMove = (p: MouseEventParams) => {
      const tm = p.time as number | undefined;
      const hit = tm != null ? byTime.get(tm) : undefined;
      const use = hit ?? { b: display[display.length - 1]!, prev: display[display.length - 2] };
      if (!use.b) return setLegend(null);
      const base = use.prev?.close ?? use.b.open;
      setLegend({ time: fmtTime(use.b.time, intraday), o: use.b.open, h: use.b.high, l: use.b.low, c: use.b.close, v: use.b.volume, chg: ((use.b.close - base) / base) * 100 });
    };
    onMove({} as MouseEventParams);
    chart.subscribeCrosshairMove(onMove);
    return () => chart.unsubscribeCrosshairMove(onMove);
  }, [display, fmtTime, intraday, chartReady]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || tool === "none") return;
    const onClick = (p: MouseEventParams) => {
      const s = mainRef.current;
      if (!s || !p.point || p.time == null) return;
      const price = s.coordinateToPrice(p.point.y);
      if (price == null) return;
      const pt = { time: p.time as number, price: Number(price) };
      if (tool === "hline") {
        saveDrawings([...drawings, { id: crypto.randomUUID(), type: "hline", a: pt }]);
        setTool("none");
      } else if (!pending) setPending(pt);
      else {
        saveDrawings([...drawings, { id: crypto.randomUUID(), type: tool, a: pending, b: pt }]);
        setPending(null);
        setTool("none");
      }
    };
    chart.subscribeClick(onClick);
    return () => chart.unsubscribeClick(onClick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, pending, drawings, chartReady]);

  // ---- live update: append/replace only new bars, keep the user's zoom ----
  const lastVersion = useRef(live.version);
  useEffect(() => {
    if (live.version === lastVersion.current) return;
    lastVersion.current = live.version;
    if (live.lastMarket && live.lastMarket !== market) return;
    if (!bars?.length || !(interval === "15m" || interval === "1h" || interval === "1d")) return;
    const since = bars[bars.length - 1]!.time;
    load({ since }).then(({ bars: fresh }) => {
      const s = mainRef.current, v = volRef.current, c = colorsRef.current;
      if (!s || !v || !c || !fresh.length) return;
      const next = [...bars.filter((b) => b.time < fresh[0]!.time), ...fresh];
      for (const b of fresh) {
        const isNew = b.time > since;
        const point = type === "line" || type === "area" ? { time: b.time as UTCTimestamp, value: b.close } : { time: b.time as UTCTimestamp, open: b.open, high: b.high, low: b.low, close: b.close };
        if (isNew && (type === "candles" || type === "bars")) {
          // 200 ms entrance: grow the candle from its open to the final close.
          const start = performance.now();
          const step = (now: number) => {
            const k = Math.min(1, (now - start) / 200);
            const cl = b.open + (b.close - b.open) * k;
            s.update({ time: b.time as UTCTimestamp, open: b.open, high: Math.max(b.open, cl, k === 1 ? b.high : cl), low: Math.min(b.open, cl, k === 1 ? b.low : cl), close: cl });
            if (k < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        } else s.update(point);
        v.update({ time: b.time as UTCTimestamp, value: b.volume, color: alpha(b.close >= b.open ? c.up : c.down, 0.4) });
      }
      // Indicators re-derive from the new array; series.update above already moved the price.
      setTimeout(() => { liveAppend.current = true; setBars(next); }, 220);
    }).catch(() => setError(true));
  }, [live.version, live.lastMarket, market, bars, interval, type, load]);

  // ---- actions ----
  const exportPng = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const src = chart.takeScreenshot();
    const c = colorsRef.current ?? readColors();
    const out = document.createElement("canvas");
    out.width = src.width; out.height = src.height + 36;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = c.surface; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    ctx.fillStyle = c.brand; ctx.font = "600 16px 'Reem Kufi', sans-serif";
    ctx.fillText(`${t("brand.full")} · ${market}:${symbol}`, 12, src.height + 24);
    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `machiavelli-${market}-${symbol}-${range}.png`;
    a.click();
  };
  const fullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.();
  };
  const toggle = <T,>(arr: T[], x: T) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const addCompare = async () => {
    const q = cmpInput.trim();
    if (!q) return setCmp(null);
    const hits = (await (await fetch(`/api/search?q=${encodeURIComponent(q)}`)).json()) as { market: string; symbol: string }[];
    if (hits[0]) setCmp({ market: hits[0].market, symbol: hits[0].symbol });
  };

  // Text alternative for the canvas: a one-sentence summary and an optional data table.
  const summary = useMemo(() => {
    if (!bars?.length) return "";
    const first = bars[0]!, last = bars[bars.length - 1]!;
    const hi = Math.max(...bars.map((b) => b.high)), lo = Math.min(...bars.map((b) => b.low));
    const pct = first.close ? ((last.close - first.close) / first.close) * 100 : 0;
    return t("chart.summary", {
      symbol, range: t(`chart.ranges.${range}`),
      from: formatNumber(first.close, locale, decimals), to: formatNumber(last.close, locale, decimals),
      pct: formatPct(pct, locale), hi: formatNumber(hi, locale, decimals), lo: formatNumber(lo, locale, decimals),
    });
  }, [bars, symbol, range, locale, decimals, t]);
  const [showTable, setShowTable] = useState(false);

  const h = props.height ?? (compact ? 280 : 460);
  const paneExtra = compact ? panes.length * 70 : panes.length * 100;

  return (
    <div ref={wrapRef} className="bg-surface flex flex-col gap-2 [&:fullscreen]:p-4">
      {!compact && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <div className="relative seg max-w-full overflow-x-auto" role="group" aria-label={t("chart.range")}>
            {RANGES.map((r) => (
              <button key={r} aria-pressed={range === r} onClick={() => { setRange(r); setInterval(DEFAULT_INTERVAL[r]); }}>{t(`chart.ranges.${r}`)}</button>
            ))}
          </div>
          <select className="input !py-1" value={interval} onChange={(e) => setInterval(e.target.value as Interval)} aria-label={t("chart.interval")}>
            {INTERVALS.map((i) => <option key={i} value={i}>{t(`chart.intervals.${i}`)}</option>)}
          </select>
          <select className="input !py-1" value={type} onChange={(e) => setType(e.target.value as ChartType)} aria-label={t("chart.type")}>
            {(["candles", "line", "area", "bars", "heikin"] as const).map((x) => <option key={x} value={x}>{t(`chart.${x}`)}</option>)}
          </select>
          <div className="relative">
            <button className="btn !py-1" aria-expanded={menu === "ind"} onClick={() => setMenu(menu === "ind" ? null : "ind")}>{t("chart.indicators")}</button>
            {menu === "ind" && (
              <div className="absolute z-30 mt-1 start-0 card p-2 w-60 flex flex-col gap-1">
                {OVERLAYS.map((o) => (
                  <label key={o} className="flex items-center gap-2 px-1"><input type="checkbox" checked={overlays.includes(o)} disabled={!overlays.includes(o) && indFull} onChange={() => setOverlays((x) => toggle(x, o))} />{IND_LABEL[o]}</label>
                ))}
                <hr className="border-line my-1" />
                {PANES.map((p) => (
                  <label key={p} className="flex items-center gap-2 px-1">
                    <input type="checkbox" checked={panes.includes(p)} disabled={!panes.includes(p) && (panes.length >= 3 || indFull)} onChange={() => setPanes((x) => toggle(x, p))} />{IND_LABEL[p]}
                  </label>
                ))}
                <p className="text-[11px] text-text-2 px-1">{t("chart.maxPanes")}</p>
                {indFull && <ProLock compact text={t("lock.indicators", { n: maxInd ?? 0 })} className="px-1" />}
              </div>
            )}
          </div>
          <div className="relative">
            <button className="btn !py-1" aria-expanded={menu === "draw"} onClick={() => setMenu(menu === "draw" ? null : "draw")}>{t("chart.draw")}{tool !== "none" ? " •" : ""}</button>
            {menu === "draw" && (
              <div className="absolute z-30 mt-1 start-0 card p-1 w-56 flex flex-col">
                {!canDraw && <div className="p-2 flex flex-col gap-1"><p className="text-[13px]">{t("lock.drawings")}</p><ProLock compact text={t("lock.drawings")} /></div>}
                {canDraw && (["trend", "hline", "rect", "fib"] as const).map((d) => (
                  <button key={d} className={`text-start px-2 py-1 rounded hover:bg-surface-2 ${tool === d ? "text-brand" : ""}`} onClick={() => { setTool(d); setPending(null); setMenu(null); }}>
                    {t(`chart.${d === "trend" ? "trendline" : d}`)}
                  </button>
                ))}
                {drawings.length > 0 && <button className="text-start px-2 py-1 rounded hover:bg-surface-2 text-down" onClick={() => { saveDrawings([]); setMenu(null); }}>{t("chart.clearDrawings")}</button>}
              </div>
            )}
          </div>
          <button className="btn !py-1" aria-pressed={!adjusted} onClick={() => setAdjusted((a) => !a)}>{adjusted ? t("chart.adjusted") : t("chart.unadjusted")}</button>
          <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); addCompare(); }}>
            <input className="input !py-1 w-28" aria-label={t("chart.compareWith")} placeholder={t("chart.compareWith")} value={cmpInput} onChange={(e) => setCmpInput(e.target.value)} />
            {cmp && <button type="button" className="chip" onClick={() => { setCmp(null); setCmpInput(""); }}>{cmp.symbol} ×</button>}
          </form>
          <div className="ms-auto flex gap-1">
            <button className="btn !py-1" onClick={fullscreen}>{t("chart.fullscreen")}</button>
            <button className="btn !py-1" onClick={exportPng}>{t("chart.export")}</button>
          </div>
        </div>
      )}
      {compact && (
        <div className="seg self-start" role="group" aria-label={t("chart.range")}>
          {(["1D", "5D", "1M", "6M", "1Y"] as Range[]).map((r) => (
            <button key={r} aria-pressed={range === r} onClick={() => { setRange(r); setInterval(DEFAULT_INTERVAL[r]); }}>{t(`chart.ranges.${r}`)}</button>
          ))}
        </div>
      )}
      {closedNote && !tradingNow && <div className="text-[12px] px-3 py-1 rounded border border-line text-text-2">{closedNote}</div>}
      {error && <div className="text-[12px] px-3 py-1 rounded border" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>{t("common.updateFailed", { time: legend?.time ?? "—" })}</div>}
      <div className="relative" style={{ height: h + paneExtra }}>
        {legend && (
          <div className="absolute z-10 top-1 start-2 text-[12px] num flex flex-wrap gap-x-3 pointer-events-none bg-surface/80 px-1 rounded" dir="ltr">
            <span className="text-text-2">{legend.time}</span>
            <span>{t("chart.o")} {formatNumber(legend.o, locale, decimals)}</span>
            <span>{t("chart.h")} {formatNumber(legend.h, locale, decimals)}</span>
            <span>{t("chart.l")} {formatNumber(legend.l, locale, decimals)}</span>
            <span>{t("chart.c")} {formatNumber(legend.c, locale, decimals)}</span>
            <span>{t("chart.v")} {formatCompact(legend.v, "en")}</span>
            <span className={legend.chg > 0 ? "up" : legend.chg < 0 ? "down" : "flat"}>{legend.chg > 0 ? "▲" : legend.chg < 0 ? "▼" : "■"} {formatPct(legend.chg, locale)}</span>
          </div>
        )}
        <div ref={elRef} className="absolute inset-0" style={{ cursor: tool !== "none" ? "crosshair" : undefined }} />
        <DrawingLayer chart={chartRef.current} series={mainRef.current} times={times} drawings={drawings} pending={pending} color={colorsRef.current?.info ?? "#6F8FD8"} version={drawings.length} />
        {!bars && !error && <ChartSkeleton />}
        {bars && bars.length === 0 && <div className="absolute inset-0 grid place-items-center text-text-2">{t("common.noData")}</div>}
      </div>
      {bars && bars.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[12px] text-text-2 flex-1 min-w-0">{summary}</p>
            <button className="btn !py-1 text-[12px]" aria-expanded={showTable} onClick={() => setShowTable((v) => !v)}>
              {showTable ? t("chart.hideTable") : t("chart.showTable")}
            </button>
          </div>
          {showTable && (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="tbl w-full text-[13px]">
                <caption className="sr-only">{summary}</caption>
                <thead>
                  <tr><th scope="col">{t("chart.date")}</th><th scope="col" className="n">{t("chart.o")}</th><th scope="col" className="n">{t("chart.h")}</th><th scope="col" className="n">{t("chart.l")}</th><th scope="col" className="n">{t("chart.c")}</th><th scope="col" className="n">{t("chart.v")}</th></tr>
                </thead>
                <tbody>
                  {bars.slice(-30).reverse().map((b) => (
                    <tr key={b.time}>
                      <th scope="row" className="font-normal text-text-2 whitespace-nowrap">{fmtTime(b.time, intraday)}</th>
                      <td className="n">{formatNumber(b.open, locale, decimals)}</td>
                      <td className="n">{formatNumber(b.high, locale, decimals)}</td>
                      <td className="n">{formatNumber(b.low, locale, decimals)}</td>
                      <td className="n">{formatNumber(b.close, locale, decimals)}</td>
                      <td className="n">{formatCompact(b.volume, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Skeleton shaped like grey candles. */
function ChartSkeleton() {
  const heights = [40, 55, 35, 60, 72, 50, 66, 80, 58, 45, 62, 70, 52, 76, 64, 48, 58, 68, 74, 60];
  return (
    <div className="absolute inset-0 flex items-end gap-[6px] p-6 pointer-events-none" aria-hidden dir="ltr">
      {heights.map((h, i) => (
        <div key={i} className="flex-1 flex flex-col items-center" style={{ height: `${h}%` }}>
          <div className="w-px h-3 skeleton" />
          <div className="w-full flex-1 skeleton rounded-sm" />
          <div className="w-px h-3 skeleton" />
        </div>
      ))}
    </div>
  );
}
