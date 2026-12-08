// Price utilities. Internally every price is an integer number of milli-EGP (1/1000 EGP),
// so tick checks and price-time priority are exact (no floating point drift).

export const toMilli = (egp) => Math.round(egp * 1000);
export const fromMilli = (m) => m / 1000;
export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

/** Tick (in milli) applicable to a price (in milli), from config.tick_sizes.bands. */
export function tickFor(priceMilli, cfg) {
  const p = priceMilli / 1000;
  for (const b of cfg.tick_sizes.bands) {
    if (p < b.below) return toMilli(b.tick);
  }
  const last = cfg.tick_sizes.bands[cfg.tick_sizes.bands.length - 1];
  return toMilli(last.tick);
}

export function isOnTick(priceMilli, cfg) {
  return priceMilli > 0 && priceMilli % tickFor(priceMilli, cfg) === 0;
}

/** Round a price to a valid tick. dir: 'down' | 'up' | 'nearest' */
export function roundToTick(priceMilli, cfg, dir = 'nearest') {
  let t = tickFor(priceMilli, cfg);
  let r;
  if (dir === 'down') r = Math.floor(priceMilli / t) * t;
  else if (dir === 'up') r = Math.ceil(priceMilli / t) * t;
  else r = Math.round(priceMilli / t) * t;
  // Crossing a band boundary can change the tick; re-check once.
  const t2 = tickFor(r, cfg);
  if (t2 !== t && r % t2 !== 0) {
    t = t2;
    if (dir === 'down') r = Math.floor(priceMilli / t) * t;
    else if (dir === 'up') r = Math.ceil(priceMilli / t) * t;
    else r = Math.round(priceMilli / t) * t;
  }
  return Math.max(t, r);
}

/** Move n ticks away from a price (n can be negative). */
export function stepTicks(priceMilli, n, cfg) {
  let p = priceMilli;
  const dir = Math.sign(n);
  for (let i = 0; i < Math.abs(n); i++) {
    const t = dir > 0 ? tickFor(p, cfg) : tickFor(p - 1, cfg);
    p = Math.max(t, p + dir * t);
  }
  return p;
}

/** Price band [lower, upper] in milli around a reference price for a given pct. */
export function bandFor(refMilli, pct, cfg) {
  const upper = roundToTick(Math.floor(refMilli * (1 + pct)), cfg, 'down');
  const lower = roundToTick(Math.ceil(refMilli * (1 - pct)), cfg, 'up');
  return { lower: Math.max(tickFor(1, cfg), lower), upper };
}

/** Number of decimals to display for a price, derived from its tick. */
export function priceDecimals(priceMilli, cfg) {
  const t = tickFor(priceMilli, cfg);
  return t < 10 ? 3 : 2;
}
