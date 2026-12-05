"use client";
/**
 * Client-side persistence for watchlists, portfolio and alerts.
 * Signed-in users sync these to the server tables (watchlists, trades, alerts);
 * anonymous users keep them in localStorage.
 */
import { useCallback, useEffect, useState } from "react";

export function useStored<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch { /* ignore */ }
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue) setValue(JSON.parse(e.newValue) as T);
    };
    const onLocal = (e: Event) => {
      const d = (e as CustomEvent<{ key: string; value: T }>).detail;
      if (d.key === key) setValue(d.value);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("mb-store", onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("mb-store", onLocal);
    };
  }, [key]);
  const set = useCallback((v: T | ((p: T) => T)) => {
    setValue((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      localStorage.setItem(key, JSON.stringify(next));
      queueMicrotask(() => window.dispatchEvent(new CustomEvent("mb-store", { detail: { key, value: next } })));
      return next;
    });
  }, [key]);
  return [value, set, ready];
}

export interface WatchItem { market: string; symbol: string }
export interface Watchlist { id: string; name: string; items: WatchItem[]; columns: string[] }
export const DEFAULT_COLUMNS = ["price", "changePct", "volume", "value"];

export interface Trade { id: string; market: string; symbol: string; qty: number; price: number; date: string }

export type AlertKind = "price_above" | "price_below" | "change_pct" | "unusual_volume" | "sma_cross" | "disclosure";
export interface AlertRule {
  id: string; market: string; symbol: string; kind: AlertKind; value?: number;
  channels: ("site" | "email" | "push")[]; createdAt: string; triggeredAt?: string;
}
