// Player brokerage account: cash ledger (tradable vs withdrawable), positions with
// weighted-average cost, T+0 / settlement restrictions, order reservations, margin.

import { computeTradeFees, marginInterest } from './fees.js';
import { round2 } from './price.js';

export class Account {
  constructor({ cfg, broker, cash, useMargin = false }) {
    this.cfg = cfg;
    this.broker = broker;
    this.cash = cash;              // ledger cash; negative ⇒ margin loan
    this.startCash = cash;
    this.useMargin = useMargin && broker.margin && cfg.margin.enabled;
    this.unsettled = [];           // [{ amount, settleDay }]
    this.reservedCash = new Map(); // orderId -> EGP reserved for open buy orders
    this.reservedQty = new Map();  // orderId -> { symbol, qty } reserved for open sell orders
    this.positions = new Map();
    this.fees = {};                // key -> total paid
    this.feesTotal = 0;
    this.realizedPnl = 0;          // net of all fees
    this.dividends = 0;
    this.interestPaid = 0;
    this.fines = 0;
    this.day = 0;
    this.marginCallActive = false;
  }

  pos(symbol) {
    let p = this.positions.get(symbol);
    if (!p) {
      p = { symbol, qty: 0, pendingQty: 0, boughtToday: 0, costBasis: 0, priceCost: 0, realized: 0 };
      this.positions.set(symbol, p);
    }
    return p;
  }

  // ------------------------------------------------------------ balances
  reservedTotal() { let s = 0; for (const v of this.reservedCash.values()) s += v; return s; }
  unsettledTotal() { return this.unsettled.reduce((s, u) => s + u.amount, 0); }
  marketValue(prices) {
    let v = 0;
    for (const p of this.positions.values()) v += p.qty * (prices[p.symbol] ?? 0) / 1000;
    return v;
  }
  equity(prices) { return this.cash + this.marketValue(prices); }
  loan() { return Math.max(0, -this.cash); }

  /** Cash usable for new buys right now (sale proceeds count immediately). */
  availableCash() { return Math.max(0, this.cash - this.reservedTotal()); }
  /** Cash that can leave the account (settled, not reserved). */
  withdrawable() { return Math.max(0, this.cash - this.unsettledTotal() - this.reservedTotal()); }

  buyingPower(prices, marginEligible) {
    const base = this.cash - this.reservedTotal();
    if (!(this.useMargin && marginEligible)) return Math.max(0, base);
    const eq = this.equity(prices);
    const maxLoan = eq * (1 / this.cfg.margin.initial_margin_ratio - 1);
    return Math.max(0, base + Math.max(0, maxLoan));
  }

  /** Shares that can be sold now. */
  sellableQty(symbol, t0Eligible) {
    const p = this.positions.get(symbol);
    if (!p) return 0;
    let q = p.qty - p.pendingQty;
    if (!t0Eligible && this.cfg.settlement.bought_shares_sellable_same_day_only_if_t0_eligible) q -= p.boughtToday;
    for (const r of this.reservedQty.values()) if (r.symbol === symbol) q -= r.qty;
    return Math.max(0, q);
  }

  // ------------------------------------------------------------ reservations
  estimateBuyCost(priceMilli, qty) {
    const value = (priceMilli * qty) / 1000;
    return value + computeTradeFees({ side: 'BUY', value, broker: this.broker, cfg: this.cfg }).total;
  }
  reserveBuy(orderId, amount) { this.reservedCash.set(orderId, amount); }
  reserveSell(orderId, symbol, qty) { this.reservedQty.set(orderId, { symbol, qty }); }
  release(orderId) { this.reservedCash.delete(orderId); this.reservedQty.delete(orderId); }

  // ------------------------------------------------------------ fills
  /**
   * Apply one execution. Fees are computed per execution (brokers typically aggregate per order
   * per day; the per-execution minimum is applied only on the first fill of an order — see feeCtx).
   */
  applyFill({ side, symbol, priceMilli, qty, orderId, firstFillOfOrder = true }) {
    const value = (priceMilli * qty) / 1000;
    const broker = firstFillOfOrder ? this.broker : { ...this.broker, commission_min: 0 };
    const fee = computeTradeFees({ side, value, broker, cfg: this.cfg });
    for (const l of fee.lines) this.fees[l.key] = round2((this.fees[l.key] || 0) + l.amount);
    this.feesTotal = round2(this.feesTotal + fee.total);
    const p = this.pos(symbol);
    let realized = 0;
    if (side === 'BUY') {
      this.cash = round2(this.cash - value - fee.total);
      p.qty += qty;
      p.boughtToday += qty;
      p.costBasis += value + fee.total;
      p.priceCost += value;
      const r = this.reservedCash.get(orderId);
      if (r != null) this.reservedCash.set(orderId, Math.max(0, r - value - fee.total));
    } else {
      const net = value - fee.total;
      this.cash = round2(this.cash + net);
      this.unsettled.push({ amount: round2(net), settleDay: this.day + this.cfg.settlement.cycle_days });
      const frac = qty / p.qty;
      const basis = p.costBasis * frac;
      realized = net - basis;
      p.costBasis -= basis;
      p.priceCost -= p.priceCost * frac;
      p.qty -= qty;
      p.realized += realized;
      this.realizedPnl = round2(this.realizedPnl + realized);
      const r = this.reservedQty.get(orderId);
      if (r) { r.qty -= qty; if (r.qty <= 0) this.reservedQty.delete(orderId); }
      if (p.qty === 0) { p.costBasis = 0; p.priceCost = 0; }
    }
    return { value, fees: fee, realized: round2(realized) };
  }

  avgPrice(symbol) { const p = this.positions.get(symbol); return p && p.qty ? p.priceCost / p.qty : 0; }
  avgCost(symbol) { const p = this.positions.get(symbol); return p && p.qty ? p.costBasis / p.qty : 0; }

  unrealized(prices) {
    let u = 0;
    for (const p of this.positions.values()) if (p.qty) u += (p.qty * prices[p.symbol]) / 1000 - p.costBasis;
    return u;
  }

  // ------------------------------------------------------------ margin
  marginStatus(prices, isMarginable) {
    const loan = this.loan();
    if (loan <= 0) return { loan: 0, ratio: null, state: 'OK' };
    let mv = 0;
    for (const p of this.positions.values()) if (p.qty && isMarginable(p.symbol)) mv += (p.qty * prices[p.symbol]) / 1000;
    const eq = this.equity(prices);
    const ratio = mv > 0 ? eq / mv : 0;
    const m = this.cfg.margin;
    const state = ratio < m.liquidation_ratio ? 'LIQUIDATE' : ratio < m.maintenance_ratio ? 'CALL' : 'OK';
    return { loan, ratio, state, equity: eq, marginedValue: mv };
  }

  // ------------------------------------------------------------ day roll
  endOfDay() {
    const interest = marginInterest({ loan: this.loan(), cfg: this.cfg });
    if (interest > 0) {
      this.cash = round2(this.cash - interest);
      this.interestPaid = round2(this.interestPaid + interest);
      this.fees.margin_interest = round2((this.fees.margin_interest || 0) + interest);
    }
    for (const p of this.positions.values()) p.boughtToday = 0;
    this.day += 1;
    this.unsettled = this.unsettled.filter((u) => u.settleDay > this.day);
    return { interest };
  }

  // ------------------------------------------------------------ persistence (career saves)
  toJSON() {
    return {
      brokerId: this.broker.id, cash: this.cash, startCash: this.startCash, useMargin: this.useMargin,
      unsettled: this.unsettled, positions: [...this.positions.values()].filter((p) => p.qty || p.realized || p.pendingQty),
      fees: this.fees, feesTotal: this.feesTotal, realizedPnl: this.realizedPnl, dividends: this.dividends,
      interestPaid: this.interestPaid, fines: this.fines, day: this.day,
    };
  }
  static fromJSON(j, cfg) {
    const broker = cfg.brokers.find((b) => b.id === j.brokerId) || cfg.brokers[0];
    const a = new Account({ cfg, broker, cash: j.cash, useMargin: j.useMargin });
    Object.assign(a, { startCash: j.startCash, unsettled: j.unsettled || [], fees: j.fees || {}, feesTotal: j.feesTotal || 0, realizedPnl: j.realizedPnl || 0, dividends: j.dividends || 0, interestPaid: j.interestPaid || 0, fines: j.fines || 0, day: j.day || 0 });
    for (const p of j.positions || []) a.positions.set(p.symbol, { ...p, boughtToday: 0 });
    return a;
  }
  /** Money in/out of the brokerage account (deposit settled / withdrawal). */
  transfer(amount) { this.cash = round2(this.cash + amount); }

  creditDividend(net) { this.cash = round2(this.cash + net); this.dividends = round2(this.dividends + net); }
  fine(amount) { this.cash = round2(this.cash - amount); this.fines = round2(this.fines + amount); }
}
