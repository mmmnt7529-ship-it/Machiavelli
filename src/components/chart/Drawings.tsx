"use client";

import type { IChartApi, ISeriesApi, SeriesType, UTCTimestamp } from "lightweight-charts";
import { useEffect, useState } from "react";

export type DrawTool = "none" | "trend" | "hline" | "rect" | "fib";
export interface Pt { time: number; price: number }
export interface Drawing { id: string; type: Exclude<DrawTool, "none">; a: Pt; b?: Pt }

const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/** SVG overlay that renders drawings stored in (time, price) space. */
export function DrawingLayer({
  chart, series, times, drawings, pending, color, version,
}: { chart: IChartApi | null; series: ISeriesApi<SeriesType> | null; times: number[]; drawings: Drawing[]; pending: Pt | null; color: string; version: number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!chart) return;
    const rerender = () => setTick((x) => x + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(rerender);
    chart.subscribeCrosshairMove(rerender);
    window.addEventListener("resize", rerender);
    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(rerender);
      chart.unsubscribeCrosshairMove(rerender);
      window.removeEventListener("resize", rerender);
    };
  }, [chart]);
  if (!chart || !series) return null;
  const ts = chart.timeScale();
  const xOf = (t: number): number | null => {
    const x = ts.timeToCoordinate(t as UTCTimestamp);
    if (x != null) return x;
    // Nearest bar (drawing made on another interval).
    let lo = 0, hi = times.length - 1;
    if (hi < 0) return null;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid]! < t) lo = mid + 1; else hi = mid; }
    return ts.logicalToCoordinate(lo as never);
  };
  const yOf = (p: number) => series.priceToCoordinate(p);
  const width = (chart.chartElement()?.clientWidth ?? 0);
  void version;
  return (
    <svg className="absolute inset-0 pointer-events-none" width="100%" height="100%" style={{ direction: "ltr" }} aria-hidden>
      {drawings.map((d) => {
        const x1 = xOf(d.a.time), y1 = yOf(d.a.price);
        const x2 = d.b ? xOf(d.b.time) : null, y2 = d.b ? yOf(d.b.price) : null;
        if (x1 == null || y1 == null) return null;
        if (d.type === "hline") return <line key={d.id} x1={0} x2={width} y1={y1} y2={y1} stroke={color} strokeWidth={1} strokeDasharray="4 3" />;
        if (x2 == null || y2 == null) return null;
        if (d.type === "trend") return <line key={d.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} />;
        if (d.type === "rect") return <rect key={d.id} x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} fill={color} fillOpacity={0.08} stroke={color} />;
        // Fibonacci retracement between a (start) and b (end).
        return (
          <g key={d.id}>
            {FIB.map((f) => {
              const price = d.b!.price + (d.a.price - d.b!.price) * f;
              const y = yOf(price);
              if (y == null) return null;
              return (
                <g key={f}>
                  <line x1={Math.min(x1, x2)} x2={Math.max(x1, x2) + 60} y1={y} y2={y} stroke={color} strokeOpacity={0.8} strokeWidth={1} />
                  <text x={Math.max(x1, x2) + 4} y={y - 3} fill={color} fontSize="11" fontFamily="var(--font-mono)">{`${(f * 100).toFixed(1)}%  ${price.toFixed(2)}`}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {pending && (() => {
        const x = xOf(pending.time), y = yOf(pending.price);
        return x != null && y != null ? <circle cx={x} cy={y} r={4} fill={color} /> : null;
      })()}
    </svg>
  );
}
