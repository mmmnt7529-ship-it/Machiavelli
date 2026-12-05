/** Pure helpers for company logos (no server dependencies, unit-tested). */
import { MARKETS } from "../markets/config";
import type { MarketCode } from "../markets/types";

export const LOGO_SIZE = 128;

const SAFE = /^[A-Z0-9._-]{1,20}$/;
export function validKey(market: string, symbol: string): { market: MarketCode; symbol: string } | null {
  const m = market.toUpperCase();
  const s = symbol.toUpperCase();
  if (!MARKETS.some((x) => x.code === m) || !SAFE.test(s) || s.startsWith(".")) return null;
  return { market: m as MarketCode, symbol: s };
}


/** Formats accepted for upload, checked by magic bytes rather than the file name. */
export function sniffImage(buf: Buffer): "png" | "jpeg" | "webp" | "svg" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  const head = buf.toString("utf8", 0, Math.min(buf.length, 512)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "svg";
  return null;
}

/** Bare host of a website, e.g. "https://www.cibeg.com/en" → "cibeg.com". */
export function domainOf(website: string | null | undefined): string | null {
  if (!website) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** Logo-service URLs for a domain, in order. Each asks for a 404 rather than a generic placeholder. */
export function serviceUrls(domain: string): string[] {
  const urls: string[] = [];
  const logoDev = process.env.LOGO_DEV_TOKEN;
  if (logoDev) urls.push(`https://img.logo.dev/${domain}?token=${encodeURIComponent(logoDev)}&size=${LOGO_SIZE}&format=png&fallback=404`);
  const brandfetch = process.env.BRANDFETCH_CLIENT_ID;
  if (brandfetch) urls.push(`https://cdn.brandfetch.io/${domain}/w/${LOGO_SIZE}/h/${LOGO_SIZE}/fallback/404/type/icon?c=${encodeURIComponent(brandfetch)}`);
  return urls;
}

