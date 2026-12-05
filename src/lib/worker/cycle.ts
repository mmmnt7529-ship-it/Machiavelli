/**
 * One refresh cycle. Runs at :00/:15/:30/:45 + 60 s.
 * 1. Only markets in session (or just closed, for the official close) are pulled.
 * 2. Bars are validated, written to bars_15m (Timescale derives 1h/1d/1w).
 * 3. Caches are invalidated and market:{code}:updated is published.
 * Provider failures retry at 5 s, 20 s, 60 s, then publish ok:false.
 */
import { enabledMarkets, getCalendar } from "../markets/calendar";
import { getMarketStatus, sessionsForDate } from "../markets/status";
import { localDate } from "../markets/time";
import type { Market } from "../markets/types";
import { invalidate } from "../data/repo";
import { getProvider } from "../data/provider";
import { filterValid } from "../data/quality";
import { logRejected, writeBars15m, writeOfficialClose } from "../data/db";
import { ALL_SECURITIES, INDICES } from "../data/universe";
import { getBus, lastUpdates } from "../live/bus";
import { CYCLE_MS } from "../live/schedule";

const RETRY_DELAYS = [5_000, 20_000, 60_000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type CycleDecision = "pull" | "final" | "skip";

/** Decide whether a market should be pulled at `now`. */
export function decide(market: Market, now: Date): CycleDecision {
  const { sessions, holidays } = getCalendar();
  const st = getMarketStatus(market, now, sessions, holidays);
  if (st.status === "holiday") return "skip";
  if (st.status !== "closed" && st.status !== "pre_open") return "pull";
  // Extra cycle right after the last session of the day: official close.
  const today = localDate(now, market.timezone);
  const day = sessionsForDate(market, today, sessions, holidays).sessions;
  const end = day[day.length - 1]?.end.getTime();
  // The licensed delay means the last bar lands `delayMinutes` after the close.
  const lag = market.delayMinutes * 60_000;
  if (end && now.getTime() >= end && now.getTime() < end + lag + CYCLE_MS + 120_000) return "final";
  return "skip";
}

async function pullMarket(market: Market, now: Date, final: boolean) {
  const p = getProvider();
  const from = new Date(now.getTime() - 2 * 3600_000);
  const symbols = [
    ...ALL_SECURITIES.filter((s) => s.market === market.code).map((s) => s.symbol),
    ...INDICES.filter((i) => i.market === market.code).map((i) => i.code),
  ];
  let newest = 0;
  for (const symbol of symbols) {
    const bars = await p.getIntradayBars(market.code, symbol, "15m", from, now, now);
    const q = await p.getQuote(market.code, symbol, now);
    const { ok, rejected } = filterValid(bars, q?.prevClose ?? null, market.dailyLimit);
    for (const r of rejected) await logRejected(market.code, symbol, r.bar, r.reason);
    await writeBars15m(market.code, symbol, ok, p.id);
    if (final && q) await writeOfficialClose(market.code, symbol, localDate(now, market.timezone), q.price, p.id);
    const last = ok[ok.length - 1];
    if (last) newest = Math.max(newest, last.time + 15 * 60);
  }
  return newest ? new Date(newest * 1000).toISOString() : null;
}

/** Ask the web app to regenerate its cached pages (ISR) before browsers refresh. */
async function revalidatePages() {
  const base = process.env.APP_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  try {
    await fetch(`${base}/api/revalidate`, {
      method: "POST",
      headers: { "x-revalidate-secret": process.env.REVALIDATE_SECRET ?? "" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.warn("[worker] page revalidation failed", (e as Error).message);
  }
}

export async function runCycle(now = new Date(), opts: { force?: boolean } = {}) {
  const bus = await getBus();
  const results: { market: string; decision: CycleDecision; ok: boolean }[] = [];
  await Promise.all(
    enabledMarkets().map(async (market) => {
      const decision = opts.force ? "pull" : decide(market, now);
      if (decision === "skip") return results.push({ market: market.code, decision, ok: true });
      let lastErr: unknown = null;
      for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
        try {
          const asOf = await pullMarket(market, now, decision === "final");
          invalidate();
          await revalidatePages();
          await bus.publish({
            type: "market:updated", market: market.code, ok: true, asOf, lastOk: new Date().toISOString(),
            at: new Date().toISOString(), final: decision === "final",
          });
          return results.push({ market: market.code, decision, ok: true });
        } catch (e) {
          lastErr = e;
          if (attempt < RETRY_DELAYS.length) await sleep(RETRY_DELAYS[attempt]!);
        }
      }
      console.error(`[worker] ${market.code} failed after retries`, lastErr);
      const prev = lastUpdates().get(market.code);
      await bus.publish({
        type: "market:updated", market: market.code, ok: false, asOf: prev?.asOf ?? null,
        lastOk: prev?.lastOk ?? null, at: new Date().toISOString(),
      });
      results.push({ market: market.code, decision, ok: false });
    }),
  );
  return results;
}
