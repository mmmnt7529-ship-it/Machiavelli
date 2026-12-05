/**
 * Optional Postgres/TimescaleDB access. When DATABASE_URL is unset the app
 * runs entirely on the provider + in-memory caches (dev / demo mode).
 */
import type { Pool as PgPool } from "pg";
import type { MarketCode } from "../markets/types";
import type { Bar } from "./types";

const g = globalThis as unknown as { __mbPool?: PgPool | null };

export async function getPool(): Promise<PgPool | null> {
  if (g.__mbPool !== undefined) return g.__mbPool;
  if (!process.env.DATABASE_URL) {
    g.__mbPool = null;
    return null;
  }
  const { Pool } = await import("pg");
  g.__mbPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  return g.__mbPool;
}

const TABLE: Record<"15m" | "1h" | "1d" | "1w", string> = {
  "15m": "bars_15m",
  "1h": "bars_1h",
  "1d": "bars_1d",
  "1w": "bars_1w",
};

export async function readBars(
  market: MarketCode, symbol: string, interval: keyof typeof TABLE, from: Date, to: Date,
): Promise<Bar[] | null> {
  const pool = await getPool();
  if (!pool) return null;
  const { rows } = await pool.query(
    `SELECT extract(epoch from bucket)::bigint AS time, open, high, low, close, volume, value
       FROM ${TABLE[interval]}
      WHERE market = $1 AND symbol = $2 AND bucket >= $3 AND bucket <= $4
      ORDER BY bucket`,
    [market, symbol, from, to],
  );
  return rows.map((r) => ({
    time: Number(r.time), open: Number(r.open), high: Number(r.high), low: Number(r.low),
    close: Number(r.close), volume: Number(r.volume), value: Number(r.value),
  }));
}

export async function writeBars15m(market: MarketCode, symbol: string, bars: Bar[], source: string) {
  const pool = await getPool();
  if (!pool || !bars.length) return 0;
  const values: unknown[] = [];
  const tuples = bars.map((b, i) => {
    const o = i * 10;
    values.push(market, symbol, new Date(b.time * 1000), b.open, b.high, b.low, b.close, b.volume, b.value, source);
    return `($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10})`;
  });
  await pool.query(
    `INSERT INTO bars_15m (market, symbol, bucket, open, high, low, close, volume, value, source)
     VALUES ${tuples.join(",")}
     ON CONFLICT (market, symbol, bucket) DO UPDATE
       SET open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low, close = EXCLUDED.close,
           volume = EXCLUDED.volume, value = EXCLUDED.value, source = EXCLUDED.source, ingested_at = now()`,
    values,
  );
  return bars.length;
}

export async function writeOfficialClose(market: MarketCode, symbol: string, dateYmd: string, close: number, source: string) {
  const pool = await getPool();
  if (!pool) return;
  await pool.query(
    `INSERT INTO official_closes (market, symbol, trade_date, close, source)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (market, symbol, trade_date) DO UPDATE SET close = EXCLUDED.close, source = EXCLUDED.source`,
    [market, symbol, dateYmd, close, source],
  );
}

export async function logRejected(market: MarketCode, symbol: string, bar: Bar, reason: string) {
  const pool = await getPool();
  if (!pool) {
    console.warn(`[quality] rejected ${market}:${symbol} @${bar.time}: ${reason}`);
    return;
  }
  await pool.query(
    `INSERT INTO rejected_bars (market, symbol, bucket, payload, reason) VALUES ($1,$2,$3,$4,$5)`,
    [market, symbol, new Date(bar.time * 1000), JSON.stringify(bar), reason],
  );
}
