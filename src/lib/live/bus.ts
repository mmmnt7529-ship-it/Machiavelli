/**
 * Pub/sub for "market:{code}:updated" events.
 * Redis Pub/Sub when REDIS_URL is set (worker and web in separate processes),
 * otherwise an in-process EventEmitter (dev, single process).
 */
import { EventEmitter } from "node:events";
import type { MarketCode } from "../markets/types";

export interface MarketUpdate {
  type: "market:updated";
  market: MarketCode;
  ok: boolean;
  /** End time of the newest bar that is now available (ISO). */
  asOf: string | null;
  /** ISO time of the last successful refresh (for the yellow failure bar). */
  lastOk: string | null;
  at: string;
  final?: boolean;
}

const CHANNEL_PREFIX = "market:";
type Handler = (u: MarketUpdate) => void;

interface Bus {
  publish(u: MarketUpdate): Promise<void>;
  subscribe(h: Handler): () => void;
}

const g = globalThis as unknown as { __mbBus?: Bus; __mbLast?: Map<string, MarketUpdate> };

export function lastUpdates(): Map<string, MarketUpdate> {
  if (!g.__mbLast) g.__mbLast = new Map();
  return g.__mbLast;
}

function memoryBus(): Bus {
  const em = new EventEmitter();
  em.setMaxListeners(10_000);
  return {
    async publish(u) {
      lastUpdates().set(u.market, u);
      em.emit("u", u);
    },
    subscribe(h) {
      em.on("u", h);
      return () => em.off("u", h);
    },
  };
}

async function redisBus(url: string): Promise<Bus> {
  const { default: Redis } = await import("ioredis");
  const pub = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  const sub = new Redis(url, { lazyConnect: false });
  const em = new EventEmitter();
  em.setMaxListeners(10_000);
  await sub.psubscribe(`${CHANNEL_PREFIX}*`);
  sub.on("pmessage", (_p, _ch, msg) => {
    try {
      const u = JSON.parse(msg) as MarketUpdate;
      lastUpdates().set(u.market, u);
      em.emit("u", u);
    } catch {
      /* ignore malformed */
    }
  });
  return {
    async publish(u) {
      await pub.publish(`${CHANNEL_PREFIX}${u.market}:updated`, JSON.stringify(u));
      await pub.set(`last:${u.market}`, JSON.stringify(u), "EX", 86400);
    },
    subscribe(h) {
      em.on("u", h);
      return () => em.off("u", h);
    },
  };
}

let pending: Promise<Bus> | null = null;
export function getBus(): Promise<Bus> {
  if (g.__mbBus) return Promise.resolve(g.__mbBus);
  if (!pending) {
    pending = (process.env.REDIS_URL ? redisBus(process.env.REDIS_URL) : Promise.resolve(memoryBus())).then((b) => {
      g.__mbBus = b;
      return b;
    });
  }
  return pending;
}
