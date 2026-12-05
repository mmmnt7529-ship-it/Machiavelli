"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createT, parsePrefs, type Locale, type Messages, type Prefs, type TFn } from "@/lib/i18n";
import { localizePath } from "@/lib/i18n/paths";
import type { MarketUpdate } from "@/lib/live/bus";
import { nextRun } from "@/lib/live/schedule";
import type { ClockItem } from "./layout/MarketClocks";

interface PrefsCtx {
  prefs: Prefs;
  messages: Messages;
  t: TFn;
  setPref: <K extends keyof Prefs>(k: K, v: Prefs[K]) => void;
}
const PrefsContext = createContext<PrefsCtx | null>(null);

export function usePrefs() {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("PrefsContext missing");
  return c;
}
export const useT = () => usePrefs().t;

interface LiveCtx {
  connected: boolean;
  updates: Record<string, MarketUpdate>;
  nextRunAt: number;
  /** Increments on every update so chart islands can fetch `since`. */
  version: number;
  lastMarket: string | null;
}
const LiveContext = createContext<LiveCtx>({ connected: false, updates: {}, nextRunAt: nextRun(), version: 0, lastMarket: null });
export const useLive = () => useContext(LiveContext);

/** Market status, fetched live because pages themselves are statically cached. */
const StatusContext = createContext<Record<string, ClockItem>>({});
export const useMarketStatus = () => useContext(StatusContext);
export const TRADING_STATUSES = new Set(["open", "opening_auction", "closing_auction", "trade_at_last"]);

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

export function Providers({ prefs: initial, messages, children }: { prefs: Prefs; messages: Messages; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [prefs, setPrefs] = useState(initial);
  // Server HTML is shared by everyone (static/ISR); per-user prefs come from cookies after mount.
  useEffect(() => {
    const fromCookies = parsePrefs((n) => {
      const m = document.cookie.match(new RegExp(`(?:^|; )${n}=([^;]*)`));
      return m ? decodeURIComponent(m[1]!) : undefined;
    });
    setPrefs({ ...fromCookies, locale: initial.locale });
  }, [initial.locale]);
  const t = useMemo(() => createT(messages), [messages]);

  const setPref = useCallback<PrefsCtx["setPref"]>((k, v) => {
    writeCookie(k, String(v));
    setPrefs((p) => ({ ...p, [k]: v }));
    const html = document.documentElement;
    if (k === "theme") html.dataset.theme = String(v);
    if (k === "colors") html.dataset.colors = String(v);
    // Switching language keeps the current page: /stock/EGX/COMI <-> /en/stock/EGX/COMI.
    if (k === "locale") {
      const q = window.location.search + window.location.hash;
      router.push(localizePath(pathname || "/", v as Locale) + q);
    }
  }, [router, pathname]);

  // ---- live updates over SSE, with polling fallback ----
  const [live, setLive] = useState<LiveCtx>({ connected: false, updates: {}, nextRunAt: nextRun(), version: 0, lastMarket: null });
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    // Coalesce several markets updating in the same cycle.
    refreshTimer.current = setTimeout(() => router.refresh(), 800);
  }, [router]);

  useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (poll) return;
      // SSE is down: refresh by ourselves on the same 15-minute cadence.
      const tick = () => {
        setLive((l) => ({ ...l, version: l.version + 1, nextRunAt: nextRun(), lastMarket: null }));
        scheduleRefresh();
      };
      const wait = nextRun() - Date.now();
      const first = setTimeout(() => {
        tick();
        poll = setInterval(tick, 15 * 60_000);
      }, wait);
      poll = first as unknown as ReturnType<typeof setInterval>;
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    try {
      es = new EventSource("/api/stream");
      es.addEventListener("hello", (e) => {
        const d = JSON.parse((e as MessageEvent).data) as { nextRun: string; last: MarketUpdate[] };
        stopPolling();
        setLive((l) => ({
          ...l, connected: true, nextRunAt: Date.parse(d.nextRun),
          updates: Object.fromEntries(d.last.map((u) => [u.market, u])),
        }));
      });
      es.addEventListener("market", (e) => {
        const u = JSON.parse((e as MessageEvent).data) as MarketUpdate & { nextRun: string };
        setLive((l) => ({
          ...l, connected: true, nextRunAt: Date.parse(u.nextRun), version: l.version + 1, lastMarket: u.market,
          updates: { ...l.updates, [u.market]: u },
        }));
        if (u.ok) scheduleRefresh();
      });
      es.onerror = () => {
        setLive((l) => ({ ...l, connected: false }));
        startPolling();
      };
    } catch {
      startPolling();
    }
    return () => {
      es?.close();
      stopPolling();
    };
  }, [scheduleRefresh]);

  // Keep the countdown target moving even without events.
  useEffect(() => {
    const id = setInterval(() => setLive((l) => (Date.now() > l.nextRunAt + 5000 ? { ...l, nextRunAt: nextRun() } : l)), 5000);
    return () => clearInterval(id);
  }, []);

  // ---- market status: refresh at the earliest status change, and every minute ----
  const [status, setStatus] = useState<Record<string, ClockItem>>({});
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const load = async () => {
      try {
        const items = (await (await fetch("/api/status", { cache: "no-store" })).json()) as ClockItem[];
        if (!alive) return;
        setStatus(Object.fromEntries(items.map((i) => [i.code, i])));
        const next = Math.min(...items.map((i) => (i.nextChange ? Date.parse(i.nextChange) : Infinity)));
        timer = setTimeout(load, Math.max(5_000, Math.min(60_000, next - Date.now() + 1_000)));
      } catch {
        timer = setTimeout(load, 60_000);
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [live.version]);

  const value = useMemo(() => ({ prefs, messages, t, setPref }), [prefs, messages, t, setPref]);
  return (
    <PrefsContext.Provider value={value}>
      <LiveContext.Provider value={live}>
        <StatusContext.Provider value={status}>{children}</StatusContext.Provider>
      </LiveContext.Provider>
    </PrefsContext.Provider>
  );
}
