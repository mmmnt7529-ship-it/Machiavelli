// Central limit order book + matching engine for one stock.
// Price-time priority, partial fills, opening/resumption auction uncross,
// price bands with halt triggers, trade-at-close session, self-trade prevention.

import { bandFor, isOnTick } from './price.js';

export const Phase = Object.freeze({
  CLOSED: 'CLOSED',
  PRE_OPEN: 'PRE_OPEN',
  CONTINUOUS: 'CONTINUOUS',
  HALTED: 'HALTED',
  CLOSING: 'CLOSING',
  SUSPENDED: 'SUSPENDED',
  POST_CLOSE: 'POST_CLOSE',
});

export const Reject = Object.freeze({
  INVALID_QTY: 'INVALID_QTY',
  INVALID_TICK: 'INVALID_TICK',
  OUTSIDE_BAND: 'OUTSIDE_BAND',
  SESSION_CLOSED: 'SESSION_CLOSED',
  STOCK_SUSPENDED: 'STOCK_SUSPENDED',
  CLOSING_PRICE_ONLY: 'CLOSING_PRICE_ONLY',
  MARKET_NOT_ALLOWED: 'MARKET_NOT_ALLOWED',
});

let GLOBAL_SEQ = 0;
export function resetSequences() { GLOBAL_SEQ = 0; }

export class OrderBook {
  /**
   * @param {string} symbol
   * @param {object} cfg       full market-rules config
   * @param {object} regime    price-limit regime from config
   * @param {number} refMilli  reference price (prior adjusted close)
   */
  constructor(symbol, cfg, regime, refMilli) {
    this.symbol = symbol;
    this.cfg = cfg;
    this.bids = []; // levels sorted price desc: { price, orders: [] }
    this.asks = []; // levels sorted price asc
    this.index = new Map(); // orderId -> order
    this.phase = Phase.CLOSED;
    this.tradeSeq = 0;
    this.listeners = [];
    this.setReference(refMilli, regime);
  }

  // ---------------------------------------------------------------- day setup
  setReference(refMilli, regime) {
    this.ref = refMilli;
    this.regime = regime;
    this.haltsToday = 0;
    this.haltUntil = null;
    this.closePrice = null;
    this.hardBand = bandFor(refMilli, regime.hard_limit_pct, this.cfg);
    this.band = regime.halt_trigger_pct
      ? bandFor(refMilli, regime.halt_trigger_pct, this.cfg)
      : this.hardBand;
    this.stats = { open: null, high: null, low: null, last: null, volume: 0, value: 0, trades: 0 };
    this.bars = new Map(); // minute -> { o,h,l,c,v,val,n }
  }

  onTrade(fn) { this.listeners.push(fn); }

  // ---------------------------------------------------------------- queries
  bestBid() { return this.bids.length ? this.bids[0].price : null; }
  bestAsk() { return this.asks.length ? this.asks[0].price : null; }
  mid() {
    const b = this.bestBid(), a = this.bestAsk();
    if (b && a) return (a + b) / 2;
    return this.stats.last ?? this.ref;
  }
  lastOrRef() { return this.stats.last ?? this.ref; }

  depth(n = 5) {
    const map = (levels) => levels.slice(0, n).map((l) => ({
      price: l.price,
      qty: l.orders.reduce((s, o) => s + o.remaining, 0),
      count: l.orders.length,
    }));
    return { bids: map(this.bids), asks: map(this.asks) };
  }
  totalQty(side) {
    const levels = side === 'BUY' ? this.bids : this.asks;
    let q = 0;
    for (const l of levels) for (const o of l.orders) q += o.remaining;
    return q;
  }
  isLockedUp() { return this.stats.last === this.band.upper && !this.asks.length && this.bids.length > 0; }
  isLockedDown() { return this.stats.last === this.band.lower && !this.bids.length && this.asks.length > 0; }

  // ---------------------------------------------------------------- order entry
  validate(order) {
    if (!Number.isInteger(order.qty) || order.qty <= 0) return Reject.INVALID_QTY;
    if (this.phase === Phase.SUSPENDED) return Reject.STOCK_SUSPENDED;
    if (this.phase === Phase.CLOSED || this.phase === Phase.POST_CLOSE) return Reject.SESSION_CLOSED;
    if (this.phase === Phase.CLOSING) {
      if (order.type === 'MARKET') return null; // converted to close price
      if (order.price !== this.closePrice) return Reject.CLOSING_PRICE_ONLY;
      return null;
    }
    if (order.type === 'LIMIT') {
      if (!isOnTick(order.price, this.cfg)) return Reject.INVALID_TICK;
      if (order.price > this.band.upper || order.price < this.band.lower) return Reject.OUTSIDE_BAND;
    }
    return null;
  }

  /**
   * Submit an order. Returns { accepted, reason, trades, order }.
   * order: { id, owner, tag, side, type: 'LIMIT'|'MARKET', price (milli|null), qty, tif, expireAt, stp }
   */
  submit(order, now) {
    const reason = this.validate(order);
    if (reason) {
      order.status = 'REJECTED';
      order.reject = reason;
      return { accepted: false, reason, trades: [], order };
    }
    order.remaining = order.qty;
    order.filled = order.filled || 0;
    order.ts = ++GLOBAL_SEQ;
    order.status = 'NEW';
    order.createdAt = order.createdAt ?? now;
    order.symbol = this.symbol;

    if (this.phase === Phase.CLOSING) {
      order.type = 'LIMIT';
      order.price = this.closePrice;
      const trades = this._matchIncoming(order, now);
      if (order.remaining > 0) this._rest(order);
      return { accepted: true, reason: null, trades, order };
    }

    if (this.phase === Phase.PRE_OPEN || this.phase === Phase.HALTED) {
      if (order.type === 'MARKET') {
        // At-open market order: priced at band edge so it has price priority in the uncross.
        order.isMarket = true;
        order.type = 'LIMIT';
        order.price = order.side === 'BUY' ? this.band.upper : this.band.lower;
      }
      this._rest(order);
      return { accepted: true, reason: null, trades: [], order };
    }

    // CONTINUOUS
    const trades = this._matchIncoming(order, now);
    if (order.remaining > 0) {
      if (order.type === 'MARKET') {
        order.status = order.filled > 0 ? 'PARTIAL_CANCELLED' : 'CANCELLED';
        order.cancelReason = 'MARKET_REMAINDER';
      } else {
        this._rest(order);
      }
    }
    return { accepted: true, reason: null, trades, order };
  }

  cancel(orderId, reason = 'USER') {
    const o = this.index.get(orderId);
    if (!o) return false;
    this._unrest(o);
    o.status = o.filled > 0 ? 'PARTIAL_CANCELLED' : 'CANCELLED';
    o.cancelReason = reason;
    return true;
  }

  /** Amend price/qty. Price change or qty increase loses time priority (re-queued). */
  amend(orderId, { price, qty }, now) {
    const o = this.index.get(orderId);
    if (!o) return { ok: false, reason: 'NOT_FOUND' };
    const newPrice = price ?? o.price;
    const newQty = qty ?? o.qty;
    if (newQty <= o.filled) return { ok: false, reason: Reject.INVALID_QTY };
    if (this.phase === Phase.CONTINUOUS || this.phase === Phase.PRE_OPEN || this.phase === Phase.HALTED) {
      if (!isOnTick(newPrice, this.cfg)) return { ok: false, reason: Reject.INVALID_TICK };
      if (newPrice > this.band.upper || newPrice < this.band.lower) return { ok: false, reason: Reject.OUTSIDE_BAND };
    }
    const losesPriority =
      (newPrice !== o.price && this.cfg.order_types.amend.lose_priority_on_price_change) ||
      (newQty > o.qty && this.cfg.order_types.amend.lose_priority_on_qty_increase);
    if (!losesPriority) {
      o.remaining = newQty - o.filled;
      o.qty = newQty;
      return { ok: true, trades: [], lostPriority: false };
    }
    this._unrest(o);
    o.price = newPrice;
    o.qty = newQty;
    o.remaining = newQty - o.filled;
    o.ts = ++GLOBAL_SEQ;
    let trades = [];
    if (this.phase === Phase.CONTINUOUS) trades = this._matchIncoming(o, now);
    if (o.remaining > 0) this._rest(o);
    return { ok: true, trades, lostPriority: true };
  }

  // ---------------------------------------------------------------- internals
  _rest(order) {
    const levels = order.side === 'BUY' ? this.bids : this.asks;
    const better = order.side === 'BUY' ? (a, b) => a > b : (a, b) => a < b;
    let i = 0;
    while (i < levels.length && better(levels[i].price, order.price)) i++;
    if (i < levels.length && levels[i].price === order.price) levels[i].orders.push(order);
    else levels.splice(i, 0, { price: order.price, orders: [order] });
    this.index.set(order.id, order);
    if (order.status === 'NEW' && order.filled > 0) order.status = 'PARTIAL';
  }

  _unrest(order) {
    const levels = order.side === 'BUY' ? this.bids : this.asks;
    const li = levels.findIndex((l) => l.price === order.price);
    if (li >= 0) {
      const lvl = levels[li];
      const oi = lvl.orders.indexOf(order);
      if (oi >= 0) lvl.orders.splice(oi, 1);
      if (!lvl.orders.length) levels.splice(li, 1);
    }
    this.index.delete(order.id);
  }

  _crosses(order, levelPrice) {
    if (order.type === 'MARKET') return true;
    return order.side === 'BUY' ? levelPrice <= order.price : levelPrice >= order.price;
  }

  _matchIncoming(order, now) {
    const trades = [];
    const opp = order.side === 'BUY' ? this.asks : this.bids;
    while (order.remaining > 0 && opp.length) {
      const level = opp[0];
      if (!this._crosses(order, level.price)) break;
      if (this.phase === Phase.CLOSING && level.price !== this.closePrice) break;
      let k = 0;
      while (order.remaining > 0 && k < level.orders.length) {
        const resting = level.orders[k];
        if (order.stp && resting.owner === order.owner) {
          // self-trade prevention: cancel the resting order
          level.orders.splice(k, 1);
          this.index.delete(resting.id);
          resting.status = resting.filled > 0 ? 'PARTIAL_CANCELLED' : 'CANCELLED';
          resting.cancelReason = 'SELF_TRADE_PREVENTION';
          continue;
        }
        const q = Math.min(order.remaining, resting.remaining);
        const t = this._fill(order, resting, level.price, q, now, order.side);
        trades.push(t);
        if (resting.remaining === 0) {
          level.orders.splice(k, 1);
          this.index.delete(resting.id);
        } else k++;
        if (this.phase === Phase.HALTED) break;
      }
      if (!level.orders.length) opp.shift();
      if (this.phase === Phase.HALTED) break;
    }
    return trades;
  }

  _fill(a, b, price, qty, now, aggressorSide) {
    const buy = a.side === 'BUY' ? a : b;
    const sell = a.side === 'SELL' ? a : b;
    for (const o of [a, b]) {
      o.remaining -= qty;
      o.filled += qty;
      o.status = o.remaining === 0 ? 'FILLED' : 'PARTIAL';
    }
    const t = {
      id: `${this.symbol}-${++this.tradeSeq}`,
      symbol: this.symbol,
      price, qty,
      value: (price * qty) / 1000,
      time: now,
      aggressor: aggressorSide,
      buyOrderId: buy.id, sellOrderId: sell.id,
      buyOwner: buy.owner, sellOwner: sell.owner,
      buyAcct: buy.acct || buy.owner, sellAcct: sell.acct || sell.owner,
      buyTag: buy.tag, sellTag: sell.tag,
    };
    this._recordTrade(t, now);
    for (const fn of this.listeners) fn(t, buy, sell);
    this._checkHaltTrigger(price, now);
    return t;
  }

  _recordTrade(t, now) {
    const s = this.stats;
    if (s.open === null) s.open = t.price;
    s.high = s.high === null ? t.price : Math.max(s.high, t.price);
    s.low = s.low === null ? t.price : Math.min(s.low, t.price);
    s.last = t.price;
    s.volume += t.qty;
    s.value += t.value;
    s.trades += 1;
    let bar = this.bars.get(now);
    if (!bar) { bar = { t: now, o: t.price, h: t.price, l: t.price, c: t.price, v: 0, val: 0, n: 0 }; this.bars.set(now, bar); }
    bar.h = Math.max(bar.h, t.price); bar.l = Math.min(bar.l, t.price); bar.c = t.price;
    bar.v += t.qty; bar.val += t.value; bar.n += 1;
  }

  _checkHaltTrigger(price, now) {
    const r = this.regime;
    if (this.phase !== Phase.CONTINUOUS || !r.halt_trigger_pct) return;
    if (this.haltsToday >= r.max_halts_per_day) return;
    if (price >= this.band.upper || price <= this.band.lower) {
      this.phase = Phase.HALTED;
      this.haltsToday += 1;
      this.haltUntil = now + r.halt_minutes;
      this.haltDirection = price >= this.band.upper ? 'UP' : 'DOWN';
    }
  }

  /** Resume after a halt: widen to hard band and re-open with an auction. */
  resume(now) {
    this.band = this.hardBand;
    this.haltUntil = null;
    this.phase = Phase.CONTINUOUS;
    return this.uncross(now, true);
  }

  // ---------------------------------------------------------------- auctions
  /** Equilibrium price: max executable volume → min imbalance → closest to reference. */
  indicative() {
    if (!this.bids.length || !this.asks.length || this.bids[0].price < this.asks[0].price) {
      return { price: null, volume: 0, imbalance: 0 };
    }
    const prices = new Set();
    for (const l of this.bids) prices.add(l.price);
    for (const l of this.asks) prices.add(l.price);
    // The reference price is always a candidate: when several prices tie on volume and
    // imbalance and the reference lies between them, the auction prints at the reference.
    if (this.ref >= this.band.lower && this.ref <= this.band.upper) prices.add(this.ref);
    let best = null;
    const ref = this.ref;
    for (const p of prices) {
      if (p > this.band.upper || p < this.band.lower) continue;
      let buy = 0, sell = 0;
      for (const l of this.bids) { if (l.price < p) break; for (const o of l.orders) buy += o.remaining; }
      for (const l of this.asks) { if (l.price > p) break; for (const o of l.orders) sell += o.remaining; }
      const vol = Math.min(buy, sell);
      const imb = Math.abs(buy - sell);
      const dist = Math.abs(p - ref);
      if (vol <= 0) continue;
      if (!best || vol > best.volume ||
          (vol === best.volume && imb < best.imbalance) ||
          (vol === best.volume && imb === best.imbalance && dist < best.dist) ||
          (vol === best.volume && imb === best.imbalance && dist === best.dist && p > best.price)) {
        best = { price: p, volume: vol, imbalance: imb, dist, buyQty: buy, sellQty: sell };
      }
    }
    return best || { price: null, volume: 0, imbalance: 0 };
  }

  /** Execute the auction at the equilibrium price. Switches phase to CONTINUOUS. */
  uncross(now, isResumption = false) {
    const eq = this.indicative();
    this.phase = Phase.CONTINUOUS;
    const trades = [];
    if (!eq.price) return { price: null, trades };
    const p = eq.price;
    while (this.bids.length && this.asks.length && this.bids[0].price >= p && this.asks[0].price <= p) {
      const bl = this.bids[0], al = this.asks[0];
      const b = bl.orders[0], a = al.orders[0];
      if (b.stp && a.owner === b.owner) {
        // never self-match: drop the later of the two
        const drop = b.ts > a.ts ? b : a;
        this._unrest(drop);
        drop.status = 'CANCELLED'; drop.cancelReason = 'SELF_TRADE_PREVENTION';
        continue;
      }
      const q = Math.min(b.remaining, a.remaining);
      // Use a neutral phase while filling so halt triggers don't fire mid-auction
      this.phase = Phase.PRE_OPEN;
      trades.push(this._fill(b, a, p, q, now, 'AUCTION'));
      this.phase = Phase.CONTINUOUS;
      if (b.remaining === 0) { bl.orders.shift(); this.index.delete(b.id); if (!bl.orders.length) this.bids.shift(); }
      if (a.remaining === 0) { al.orders.shift(); this.index.delete(a.id); if (!al.orders.length) this.asks.shift(); }
    }
    // At-open market orders that did not execute are cancelled.
    for (const o of [...this.index.values()]) if (o.isMarket) this.cancel(o.id, 'MARKET_REMAINDER');
    // A resumption print exactly at the trigger band must not re-halt; check only beyond.
    if (!isResumption) this._checkHaltTrigger(p, now);
    return { price: p, trades };
  }

  // ---------------------------------------------------------------- close
  /** Closing price from per-minute bars per config method. */
  computeClosingPrice(continuousEndMinute) {
    const m = this.cfg.sessions.closing_price;
    const bars = [...this.bars.values()];
    let price = null;
    if (m.method === 'vwap_last_n_minutes') {
      const from = continuousEndMinute - m.vwap_minutes;
      let v = 0, val = 0;
      for (const b of bars) if (b.t >= from && b.t < continuousEndMinute) { v += b.v; val += b.val; }
      if (v >= m.min_volume_for_vwap) price = (val / v) * 1000;
    } else if (m.method === 'full_day_vwap') {
      if (this.stats.volume > 0) price = (this.stats.value / this.stats.volume) * 1000;
    }
    if (price === null) price = this.stats.last ?? this.ref;
    // Round to a valid tick, clamp inside today's hard band.
    const t = this._tickRound(price);
    return Math.min(this.hardBand.upper, Math.max(this.hardBand.lower, t));
  }
  _tickRound(priceMilli) {
    for (const b of this.cfg.tick_sizes.bands) {
      if (priceMilli / 1000 < b.below) { const t = Math.round(b.tick * 1000); return Math.round(priceMilli / t) * t; }
    }
    return Math.round(priceMilli);
  }

  startClosingSession(closeMilli) {
    this.closePrice = closeMilli;
    this.phase = Phase.CLOSING;
  }

  /** Remove orders whose expireAt has passed (agents' short-lived quotes). */
  expire(now) {
    const out = [];
    for (const o of this.index.values()) if (o.expireAt != null && o.expireAt <= now) out.push(o);
    for (const o of out) this.cancel(o.id, 'EXPIRED');
    return out.length;
  }

  /** End of day: expire DAY orders, keep GTC/GTD. Returns the surviving orders. */
  endOfDay() {
    const survivors = [];
    for (const o of [...this.index.values()]) {
      if (o.tif === 'GTC' || o.tif === 'GTD') survivors.push(o);
      else { this.cancel(o.id, 'EXPIRED_EOD'); o.status = o.filled > 0 ? 'PARTIAL_EXPIRED' : 'EXPIRED'; }
    }
    this.phase = Phase.POST_CLOSE;
    return survivors;
  }

  vwap() { return this.stats.volume ? (this.stats.value / this.stats.volume) * 1000 : null; }
}
