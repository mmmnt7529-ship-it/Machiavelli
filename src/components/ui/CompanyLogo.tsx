"use client";

import { useState, useSyncExternalStore } from "react";
import { usePrefs } from "@/components/providers";
import { badgeToken, initials } from "@/lib/logos/initials";

/**
 * Company logo in a circle (20, 32 or 64 px). Shows the cached logo from
 * /api/logos when the company has one, otherwise the first two letters of
 * its Arabic name on a colour derived from the symbol.
 *
 * Which companies have a logo comes from a small manifest fetched once per
 * visit and kept in localStorage, so missing logos cost no request and
 * returning visitors see logos on first paint.
 */

type Manifest = Record<string, number>;
const KEY = "mb.logos.v1";
const TTL = 30 * 60_000;

let manifest: Manifest | null = null;
let loading = false;
const listeners = new Set<() => void>();

function load(force = false) {
  if ((loading && !force) || typeof window === "undefined") return;
  loading = true;
  if (!force) try {
    const cached = JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; logos: Manifest } | null;
    if (cached?.logos) {
      manifest = cached.logos;
      if (Date.now() - cached.at < TTL) return;
    }
  } catch { /* ignore broken cache */ }
  fetch("/api/logos", force ? { cache: "reload" } : undefined)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { logos: Manifest }) => {
      manifest = j.logos;
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), logos: j.logos })); } catch { /* quota */ }
    })
    .catch(() => { manifest ??= {}; })
    .finally(() => listeners.forEach((l) => l()));
}

/** Re-reads the manifest now (after an admin upload or lookup). */
export function reloadLogos() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  load(true);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  load();
  return () => listeners.delete(cb);
}

export type LogoSize = 20 | 32 | 64;

export function CompanyLogo({
  market, symbol, nameAr, nameEn, size = 32, className = "",
}: {
  market: string; symbol: string; nameAr: string; nameEn?: string; size?: LogoSize; className?: string;
}) {
  const { prefs } = usePrefs();
  const logos = useSyncExternalStore(subscribe, () => manifest, () => null);
  const [broken, setBroken] = useState(false);
  const name = prefs.locale === "en" && nameEn ? nameEn : nameAr;
  const box = { width: size, height: size, fontSize: Math.round(size * (size <= 20 ? 0.46 : 0.4)) };
  const version = logos?.[`${market}:${symbol}`];

  if (logos === null) {
    // Manifest not known yet (first visit): a quiet placeholder instead of flashing initials.
    return <span className={`co-logo ${className}`} data-pending="" style={box} aria-hidden="true" />;
  }
  if (version && !broken) {
    return (
      <span className={`co-logo ${className}`} style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already a 128px webp; no optimizer needed */}
        <img
          src={`/api/logos/${encodeURIComponent(market)}/${encodeURIComponent(symbol)}?v=${version}`}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
        />
      </span>
    );
  }
  return (
    <span
      className={`co-logo ${className}`}
      data-initials=""
      style={{ ...box, ["--badge" as string]: `var(${badgeToken(market, symbol)})` }}
      role="img"
      aria-label={name}
    >
      <span aria-hidden="true">{initials(nameAr)}</span>
    </span>
  );
}
