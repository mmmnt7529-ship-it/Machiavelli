import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { appDb } from "../server/appdb";
import { ALL_SECURITIES } from "../data/universe";
import { MARKETS } from "../markets/config";
import { getProvider } from "../data/provider";
import type { MarketCode } from "../markets/types";
import { SEED_WEBSITES } from "./websites";
import { LOGO_SIZE, domainOf, serviceUrls, sniffImage, validKey } from "./util";

export { domainOf, validKey };

/**
 * Company logos. Lookup order, first hit wins:
 *   1. a logo uploaded by hand from /admin/logos (never overwritten automatically)
 *   2. the market-data provider's logo endpoint (Twelve Data /logo)
 *   3. a logo service keyed by the company's website (Logo.dev, then Brandfetch)
 *   4. nothing: the UI draws the company's Arabic initials
 *
 * Every image is normalised once to a 128×128 webp in public/logos/<MARKET>/<SYMBOL>.webp
 * and served from disk afterwards. Automatic logos are re-checked once a month.
 */

export type LogoSource = "manual" | "provider" | "logo_service";
export const REFRESH_DAYS = 30;
const MAX_BYTES = 2 * 1024 * 1024;

// LOGO_DIR points at a persistent volume in production (e.g. /data/logos on Railway).
export const LOGO_DIR = process.env.LOGO_DIR ?? path.join(process.cwd(), "public", "logos");
export const logoFile = (market: string, symbol: string) => path.join(LOGO_DIR, market, `${symbol}.webp`);

/** Resize to a square webp, transparent padding. Throws when the bytes are not an image. */
export async function normalize(input: Buffer): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const img = sharp(input, { limitInputPixels: 4096 * 4096, failOn: "error" });
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error("not_an_image");
  return img
    .resize(LOGO_SIZE, LOGO_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 88 })
    .toBuffer();
}

async function download(url: string): Promise<Buffer | null> {
  const res = await fetch(url, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res || !res.ok) return null;
  if (!(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100 || buf.length > MAX_BYTES) return null;
  return buf;
}

async function findRemote(market: MarketCode, symbol: string, website: string | null): Promise<{ source: LogoSource; bytes: Buffer } | null> {
  const provider = getProvider();
  if (provider.getLogoUrl) {
    const url = await provider.getLogoUrl(market, symbol).catch(() => null);
    const bytes = url ? await download(url) : null;
    if (bytes) return { source: "provider", bytes };
  }
  const domain = domainOf(website);
  if (domain) {
    for (const url of serviceUrls(domain)) {
      const bytes = await download(url);
      if (bytes) return { source: "logo_service", bytes };
    }
  }
  return null;
}

async function writeLogo(market: string, symbol: string, bytes: Buffer) {
  const webp = await normalize(bytes);
  await mkdir(path.join(LOGO_DIR, market), { recursive: true });
  await writeFile(logoFile(market, symbol), webp);
}

async function record(market: string, symbol: string, source: LogoSource | null, found: boolean) {
  const db = await appDb();
  await db.query(
    `INSERT INTO company_logos (market, symbol, source, status, path, version, checked_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())
     ON CONFLICT (market, symbol) DO UPDATE SET source = EXCLUDED.source, status = EXCLUDED.status,
       path = EXCLUDED.path, version = CASE WHEN EXCLUDED.status = 'found' THEN EXCLUDED.version ELSE company_logos.version END,
       checked_at = now()`,
    [market, symbol, source, found ? "found" : "missing", found ? `public/logos/${market}/${symbol}.webp` : null, Date.now()],
  );
}

// ── Securities (website column) ────────────────────────────────────────────
let synced: Promise<void> | null = null;

/** Copies the listed securities (with seed websites) into the securities table once per process. */
export function syncSecurities(): Promise<void> {
  synced ??= (async () => {
    const db = await appDb();
    // On the production schema securities references markets(code): make sure those rows exist.
    const hasMarkets = (await db.query<{ t: string | null }>(`SELECT to_regclass('public.markets')::text AS t`)).rows[0]?.t;
    if (hasMarkets) {
      for (const m of MARKETS) {
        await db.query(
          `INSERT INTO markets (code, mic, name_ar, name_en, timezone, currency, delay_minutes, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (code) DO NOTHING`,
          [m.code, m.mic, m.nameAr, m.nameEn, m.timezone, m.currency, m.delayMinutes, m.order],
        );
      }
    }
    for (const s of ALL_SECURITIES) {
      await db.query(
        `INSERT INTO securities (market, symbol, name_ar, name_en, aliases, sector, shares, website)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (market, symbol) DO UPDATE SET website = COALESCE(securities.website, EXCLUDED.website)`,
        [s.market, s.symbol, s.nameAr, s.nameEn, s.aliases ?? [], s.sector, Math.round(s.shares * 1e6), SEED_WEBSITES[`${s.market}:${s.symbol}`] ?? null],
      );
    }
  })().catch((e) => { synced = null; throw e; });
  return synced;
}

export async function setWebsite(market: string, symbol: string, website: string | null) {
  await syncSecurities();
  const db = await appDb();
  await db.query(`UPDATE securities SET website = $3 WHERE market = $1 AND symbol = $2`, [market, symbol, website]);
}

// ── Public operations ──────────────────────────────────────────────────────

/** Looks a logo up again (skips manual uploads unless `force`). Returns whether one was found. */
export async function refreshLogo(market: MarketCode, symbol: string, opts: { force?: boolean } = {}): Promise<boolean> {
  await syncSecurities();
  const db = await appDb();
  const row = (await db.query<{ source: string | null; status: string }>(
    `SELECT source, status FROM company_logos WHERE market = $1 AND symbol = $2`, [market, symbol])).rows[0];
  if (row?.source === "manual" && !opts.force) return true;
  const website = (await db.query<{ website: string | null }>(
    `SELECT website FROM securities WHERE market = $1 AND symbol = $2`, [market, symbol])).rows[0]?.website ?? null;
  const hit = await findRemote(market, symbol, website);
  if (hit) {
    try {
      await writeLogo(market, symbol, hit.bytes);
      await record(market, symbol, hit.source, true);
      return true;
    } catch { /* fall through: unreadable image counts as missing */ }
  }
  // Keep a previously found automatic logo if this check came back empty (service hiccup).
  if (row?.status === "found" && row.source !== "manual") {
    await db.query(`UPDATE company_logos SET checked_at = now() WHERE market = $1 AND symbol = $2`, [market, symbol]);
    return true;
  }
  await record(market, symbol, null, false);
  return false;
}

/**
 * Checks companies never looked up and automatic logos older than a month.
 * EGX first, then the Gulf. Sequential to stay inside vendor rate limits.
 */
export async function refreshStale(limit = 60): Promise<{ checked: number; found: number }> {
  await syncSecurities();
  const db = await appDb();
  const { rows } = await db.query<{ market: MarketCode; symbol: string }>(
    `SELECT s.market, s.symbol FROM securities s
     LEFT JOIN company_logos l ON l.market = s.market AND l.symbol = s.symbol
     WHERE s.is_index = false AND (l.symbol IS NULL OR (COALESCE(l.source,'') <> 'manual' AND l.checked_at < now() - interval '${REFRESH_DAYS} days'))
     ORDER BY (s.market = 'EGX') DESC, s.market, s.symbol LIMIT $1`, [limit]);
  let found = 0;
  for (const r of rows) if (await refreshLogo(r.market, r.symbol)) found++;
  return { checked: rows.length, found };
}

/** Looks up every company without a logo now (admin "fetch missing" button, e.g. after adding an API key). */
export async function refreshMissing(): Promise<{ checked: number; found: number }> {
  await syncSecurities();
  const db = await appDb();
  const { rows } = await db.query<{ market: MarketCode; symbol: string }>(
    `SELECT s.market, s.symbol FROM securities s
     LEFT JOIN company_logos l ON l.market = s.market AND l.symbol = s.symbol
     WHERE s.is_index = false AND (l.status IS NULL OR l.status = 'missing')
     ORDER BY (s.market = 'EGX') DESC, s.market, s.symbol`);
  let found = 0;
  for (const r of rows) if (await refreshLogo(r.market, r.symbol)) found++;
  return { checked: rows.length, found };
}

export async function saveManual(market: MarketCode, symbol: string, upload: Buffer) {
  if (upload.length > MAX_BYTES) throw new Error("too_large");
  if (!sniffImage(upload)) throw new Error("bad_type");
  await syncSecurities();
  await writeLogo(market, symbol, upload);
  await record(market, symbol, "manual", true);
}

/** Removes a manual upload and goes back to automatic lookup. */
export async function removeManual(market: MarketCode, symbol: string) {
  const db = await appDb();
  await db.query(`DELETE FROM company_logos WHERE market = $1 AND symbol = $2`, [market, symbol]);
  await rm(logoFile(market, symbol), { force: true });
  await refreshLogo(market, symbol);
}

export async function readLogo(market: string, symbol: string): Promise<Buffer | null> {
  return readFile(logoFile(market, symbol)).catch(() => null);
}

/** "EGX:COMI" → version, for every company with a logo on disk. */
export async function logoManifest(): Promise<Record<string, number>> {
  const db = await appDb();
  const { rows } = await db.query<{ market: string; symbol: string; version: string }>(
    `SELECT market, symbol, version::text FROM company_logos WHERE status = 'found'`);
  return Object.fromEntries(rows.map((r) => [`${r.market}:${r.symbol}`, Number(r.version)]));
}

export interface LogoRow {
  market: string; symbol: string; name_ar: string; name_en: string; website: string | null;
  source: LogoSource | null; status: "found" | "missing" | null; version: number; checked_at: string | null;
}

export async function listLogos(): Promise<LogoRow[]> {
  await syncSecurities();
  const db = await appDb();
  const { rows } = await db.query<LogoRow & { version: string | null }>(
    `SELECT s.market, s.symbol, s.name_ar, s.name_en, s.website, l.source, l.status, COALESCE(l.version, 0)::text AS version, l.checked_at::text
     FROM securities s LEFT JOIN company_logos l ON l.market = s.market AND l.symbol = s.symbol
     WHERE s.is_index = false
     ORDER BY (s.market = 'EGX') DESC, s.market, (l.status = 'found') NULLS FIRST, s.symbol`);
  return rows.map((r) => ({ ...r, version: Number(r.version) }));
}
