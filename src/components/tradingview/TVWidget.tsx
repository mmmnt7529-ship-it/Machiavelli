"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefs } from "../providers";

export type TVTheme = { bg: string; surface: string; line: string; text: string; text2: string; brand: string; up: string; down: string; mode: "dark" | "light" };

/** Reads the site's colour tokens so widgets match the current theme as far as each widget allows. */
function readTheme(): TVTheme {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    bg: v("--bg"), surface: v("--surface"), line: v("--line"), text: v("--text"), text2: v("--text-2"),
    brand: v("--brand"), up: v("--up"), down: v("--down"),
    mode: document.documentElement.dataset.theme === "light" ? "light" : "dark",
  };
}

/**
 * Loads one TradingView embed widget. The script is injected only when the
 * widget scrolls near the viewport, and re-injected when theme or language changes.
 * The attribution line under every widget is required by TradingView's terms.
 */
export function TVWidget({
  widget, config, height, className = "", lazy = true, label,
}: {
  widget: "advanced-chart" | "ticker-tape" | "tickers" | "symbol-overview" | "symbol-info" | "hotlists" | "market-quotes" | "screener" | "stock-heatmap" | "technical-analysis" | "financials";
  config: (theme: TVTheme) => Record<string, unknown>;
  height: number;
  className?: string;
  lazy?: boolean;
  label: string;
}) {
  const { prefs, t } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!lazy);
  const cfg = useRef(config);
  cfg.current = config;
  const loadedKey = useRef<string | null>(null);

  useEffect(() => {
    if (visible || !box.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, [visible]);

  const configKey = JSON.stringify(config({ bg: "", surface: "", line: "", text: "", text2: "", brand: "", up: "", down: "", mode: "dark" }));
  useEffect(() => {
    const host = box.current;
    if (!visible || !host) return;
    // The theme attribute is set before paint from cookies, so it is the source of truth;
    // skip reloading the widget when nothing it shows has changed.
    const key = `${document.documentElement.dataset.theme}|${prefs.locale}|${widget}|${configKey}`;
    if (loadedKey.current === key && host.childElementCount > 0) return;
    const id = requestAnimationFrame(() => {
      loadedKey.current = key;
      // The embed script rewrites its container's size, so it gets its own inner container.
      host.innerHTML = '<div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>';
      const inner = host.firstElementChild as HTMLElement;
      const s = document.createElement("script");
      s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
      s.async = true;
      s.type = "text/javascript";
      s.innerHTML = JSON.stringify(cfg.current(readTheme()));
      inner.appendChild(s);
    });
    return () => cancelAnimationFrame(id);
  }, [visible, widget, prefs.theme, prefs.locale, configKey]);

  return (
    <figure className={`flex flex-col gap-1 m-0 ${className}`} aria-label={label}>
      <div ref={box} className="tv-host w-full overflow-hidden" style={{ height }} />
      <figcaption className="text-[11px] text-text-2">
        <a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank" className="hover:text-brand" style={{ color: "var(--text-2)" }}>{t("tv.attribution")}</a>
      </figcaption>
    </figure>
  );
}
