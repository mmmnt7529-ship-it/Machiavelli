// Transparent fee & tax engine. Every line item is computed separately and rounded
// to the piaster, exactly as a broker trade confirmation would show it.

import { round2, toMilli, tickFor } from './price.js';

const FEE_KEYS = ['exchange_fee', 'regulator_fee', 'clearing_fee', 'investor_protection_fund'];

export function activeTaxRegime(cfg) {
  return cfg.taxes.regimes[cfg.taxes.active_regime];
}

function stampRate(cfg, side) {
  const reg = activeTaxRegime(cfg);
  if (!reg || !reg.stamp_duty) return 0;
  if (!reg.stamp_duty.sides.includes(side)) return 0;
  return cfg.taxes.residency === 'non_resident' ? reg.stamp_duty.rate_non_resident : reg.stamp_duty.rate_resident;
}

/**
 * Fees for one execution (or one order's aggregate value).
 * @returns {{ lines: Array<{key,label_ar,label_en,rate,amount}>, total:number }}
 */
export function computeTradeFees({ side, value, broker, cfg }) {
  const lines = [];
  const commission = Math.max(value * broker.commission_rate, broker.commission_min);
  lines.push({ key: 'commission', label_ar: 'عمولة السمسرة', label_en: 'Broker commission', rate: broker.commission_rate, amount: round2(commission) });
  for (const k of FEE_KEYS) {
    const f = cfg.fees[k];
    if (!f) continue;
    let a = value * f.rate;
    if (f.min) a = Math.max(a, f.min);
    if (f.max != null) a = Math.min(a, f.max);
    lines.push({ key: k, label_ar: f.label_ar, label_en: f.label_en, rate: f.rate, amount: round2(a) });
  }
  const sr = stampRate(cfg, side);
  if (sr > 0) lines.push({ key: 'stamp_duty', label_ar: 'ضريبة الدمغة', label_en: 'Stamp duty', rate: sr, amount: round2(value * sr) });
  const total = round2(lines.reduce((s, l) => s + l.amount, 0));
  return { lines, total };
}

/** Sum of proportional fee rates for a side, excluding commission. */
export function proportionalRate(cfg, side) {
  let r = 0;
  for (const k of FEE_KEYS) if (cfg.fees[k]) r += cfg.fees[k].rate;
  return r + stampRate(cfg, side);
}

/**
 * Break-even sell price for a position.
 *   totalCost = Qty × AvgPrice + BuyFees    (the position's cost basis)
 * Sell fees are SellRate × V (+ commission which is max(c × V, cMin)), V = Qty × P.
 * Closed form (commission not at minimum):
 *   P = totalCost / (Qty × (1 − SellRate − c))
 * If c × Qty × P < cMin, commission is a fixed amount:
 *   P = (totalCost + cMin) / (Qty × (1 − SellRate))
 * Then rounded UP to a valid tick and verified against piaster-rounded fees
 * (stepping up a tick at a time until net proceeds ≥ cost).
 */
export function breakEvenPrice({ qty, costBasis, broker, cfg }) {
  if (qty <= 0) return null;
  const R = proportionalRate(cfg, 'SELL');
  const c = broker.commission_rate;
  let p = costBasis / (qty * (1 - R - c));
  if (c * qty * p < broker.commission_min) p = (costBasis + broker.commission_min) / (qty * (1 - R));
  let pm = toMilli(p);
  let t = tickFor(pm, cfg);
  pm = Math.ceil(pm / t) * t;
  for (let guard = 0; guard < 1000; guard++) {
    const v = (pm * qty) / 1000;
    const net = v - computeTradeFees({ side: 'SELL', value: v, broker, cfg }).total;
    if (net + 1e-9 >= costBasis) break;
    t = tickFor(pm, cfg);
    pm += t;
  }
  return { priceMilli: pm, exact: p };
}

/** Round-trip cost (buy fees + sell fees at same price) as % of value — a teaching number. */
export function roundTripCostPct({ value, broker, cfg }) {
  const b = computeTradeFees({ side: 'BUY', value, broker, cfg }).total;
  const s = computeTradeFees({ side: 'SELL', value, broker, cfg }).total;
  return (b + s) / value;
}

/** Dividend: gross, withholding, net. */
export function dividendNet({ qty, dps, cfg }) {
  const gross = round2(qty * dps);
  const rate = cfg.taxes.residency === 'non_resident' ? cfg.taxes.dividend_withholding.rate_non_resident : cfg.taxes.dividend_withholding.rate_resident;
  const tax = round2(gross * rate);
  return { gross, tax, net: round2(gross - tax) };
}

/** Annual capital-gains tax estimate on net realized gains (if the active regime has one). */
export function capitalGainsTax({ netRealized, carriedLosses = 0, cfg }) {
  const reg = activeTaxRegime(cfg);
  if (!reg || !reg.capital_gains) return { taxable: 0, tax: 0, carryForward: Math.max(0, carriedLosses - Math.max(0, netRealized)) };
  const cg = reg.capital_gains;
  const afterLoss = netRealized - carriedLosses;
  const taxable = Math.max(0, afterLoss - (cg.annual_exemption || 0));
  return { taxable: round2(taxable), tax: round2(taxable * cg.rate), carryForward: round2(Math.max(0, -afterLoss)) };
}

/** Margin interest for one day. */
export function marginInterest({ loan, cfg, days = 1 }) {
  return round2(loan * cfg.margin.annual_interest_rate * days / cfg.margin.day_count);
}
