// Corporate-action mathematics. Pure functions so they can be unit-tested exactly.
// Prices in milli-EGP integers; money in EGP.

import { roundToTick, round2 } from './price.js';

/** Ex-dividend reference price: P_ex = P − D (rounded to tick). */
export function exDividendPrice(pMilli, dpsEgp, cfg) {
  return roundToTick(pMilli - Math.round(dpsEgp * 1000), cfg, 'nearest');
}

/**
 * Bonus shares (منحة), ratio r = new shares per old share (1-for-4 → 0.25).
 * Price: P_adj = P / (1 + r). Quantity: floor(Q × r) new shares (credited later, NOT sellable until credited).
 * Cost basis unchanged ⇒ average price becomes AvgCost × Q / (Q + new).
 * Fractions are paid in cash at the ex price (config: cash_in_lieu_at_ex_price).
 */
export function applyBonus({ pMilli, qty, costBasis, ratio, cfg }) {
  const pAdj = roundToTick(Math.round(pMilli / (1 + ratio)), cfg, 'nearest');
  const exact = qty * ratio;
  const newShares = Math.floor(exact + 1e-9);
  const fraction = exact - newShares;
  const cashInLieu = round2(fraction * pAdj / 1000);
  const newQty = qty + newShares;
  return {
    pAdjMilli: pAdj,
    newShares,
    pendingShares: newShares,
    cashInLieu,
    newQty,
    newAvgPrice: newQty ? costBasis / newQty : 0,
    priceFactor: 1 / (1 + ratio),
  };
}

/**
 * Split n:m (n new for m old). 2-for-1 split: n=2, m=1. Reverse 1-for-10: n=1, m=10.
 * Qty' = floor(Q × n/m), P' = P × m/n, cost basis unchanged; fractional share → cash.
 */
export function applySplit({ pMilli, qty, costBasis, n, m, cfg }) {
  const exactQty = (qty * n) / m;
  const newQty = Math.floor(exactQty + 1e-9);
  const pAdj = roundToTick(Math.round((pMilli * m) / n), cfg, 'nearest');
  const fraction = exactQty - newQty;
  const cashInLieu = round2(fraction * pAdj / 1000);
  // Cost basis attributable to the fraction is removed with the cash payment.
  const basisKept = exactQty > 0 ? costBasis * (newQty / exactQty) : 0;
  return { pAdjMilli: pAdj, newQty, cashInLieu, costBasis: basisKept, newAvgPrice: newQty ? basisKept / newQty : 0, priceFactor: m / n };
}

/**
 * Theoretical ex-rights price.  N old shares at P, M new shares at subscription S:
 *   TERP = (N × P + M × S) / (N + M)
 * Value of one right (per old share) = (P − TERP).
 */
export function terp({ N, P, M, S }) {
  const t = (N * P + M * S) / (N + M);
  return { terp: t, rightValuePerOld: P - t, rightValuePerNew: (P - t) * N / M };
}

/**
 * Dilution if the holder does NOT subscribe: wealth before = Q×P; after = Q×TERP.
 * Loss = Q × (P − TERP) (unless rights are sold).
 */
export function rightsDilutionLoss({ qty, N, P, M, S }) {
  const { terp: t } = terp({ N, P, M, S });
  return round2(qty * (P - t));
}

/**
 * Mandatory tender offer pro-rata acceptance.
 * If total tendered ≤ sought: everyone accepted in full; else each holder gets floor(q × sought/total).
 */
export function tenderProRata({ tendered, sought, totalTendered }) {
  if (totalTendered <= sought) return { accepted: tendered, returned: 0, ratio: 1 };
  const ratio = sought / totalTendered;
  const accepted = Math.floor(tendered * ratio);
  return { accepted, returned: tendered - accepted, ratio };
}

/** Back-adjust a historical price series for an action with the given price factor (adjusted chart). */
export function adjustHistory(bars, factor) {
  return bars.map((b) => ({ ...b, o: b.o * factor, h: b.h * factor, l: b.l * factor, c: b.c * factor, v: Math.round(b.v / factor) }));
}
