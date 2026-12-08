// MarketSim: one full trading day. Owns the books, agents, director script, indices,
// circuit breakers, the player's broker account, surveillance and feeds.

import { RNG } from './rng.js';
import { OrderBook, Phase, resetSequences } from './orderbook.js';
import { toMilli, round2, tickFor } from './price.js';
import { Account } from './account.js';
import { buildIndices } from './indices.js';
import { buildDayScript } from './scenario.js';
import { createStockState, continuousFlow, auctionFlow, closingFlow, resetAgentSeq } from './agents.js';
import { sessionTimes, nextTradingDay, addTradingDays } from './calendar.js';
import { computeTradeFees } from './fees.js';
import { POSTS, NEWS } from '../content/texts.js';
import { PERSONAS, NEWS_OUTLETS } from '../content/personas.js';

export const STEPS_PER_MINUTE = 4;

export const BROKER_REJECT = {
  BROKER_OUTAGE: 'BROKER_OUTAGE',
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  INSUFFICIENT_SHARES: 'INSUFFICIENT_SHARES',
  NOT_T0_ELIGIBLE: 'NOT_T0_ELIGIBLE',
  ORDER_TYPE_NOT_SUPPORTED: 'ORDER_TYPE_NOT_SUPPORTED',
  UNKNOWN_SYMBOL: 'UNKNOWN_SYMBOL',
  MARKET_HALTED: 'MARKET_HALTED',
  SESSION_CLOSED: 'SESSION_CLOSED',
  NO_ACCOUNT: 'NO_ACCOUNT',
  NO_INVESTOR_CODE: 'NO_INVESTOR_CODE',
};

export class MarketSim {
  /**
   * Optional for multi-day play: `account` (an existing Account carried over from yesterday),
   * `plan` (which stocks get which hidden stories), `tapeSymbols` (record the full trade tape of these
   * symbols — the detective's evidence).
   */
  constructor({ cfg, companies, priorIndexLevels = {}, seed = 'machiavelli', scenario = 'normal', brokerId = 'nile_sec', startCash = 250000, useMargin = false, date = '2026-12-13', account = null, plan, tapeSymbols = [] }) {
    resetSequences();
    resetAgentSeq();
    this.cfg = cfg;
    this.seed = seed;
    this.scenario = scenario;
    this.rng = new RNG(seed);
    this.date = date;
    this.times = sessionTimes(date, cfg);
    this.nextDate = nextTradingDay(date, cfg);
    this.settleDate = addTradingDays(date, cfg.settlement.cycle_days, cfg);
    this.broker = cfg.brokers.find((b) => b.id === brokerId) || cfg.brokers[0];
    this.account = account || new Account({ cfg, broker: this.broker, cash: startCash, useMargin });
    if (account) { this.broker = account.broker; }
    this.openingEquity = null;
    this.tapes = Object.fromEntries(tapeSymbols.map((s) => [s, []]));
    this.companies = companies;
    this.stocks = new Map();
    for (const c of companies) {
      const regime = cfg.price_limits.regimes[c.regime || cfg.price_limits.default_regime];
      const book = new OrderBook(c.symbol, cfg, regime, toMilli(c.price));
      const st = createStockState(c, book, cfg);
      if (c.carryShock) st.shockPublic = st.shockTrue = c.carryShock;
      if (c.carryShockTrue) st.shockTrue = c.carryShockTrue;
      book.onTrade((t, buy, sell) => this._onTrade(st, t, buy, sell));
      this.stocks.set(c.symbol, st);
    }
    this.indices = buildIndices(cfg, companies, this.refPrices(), priorIndexLevels);
    this.indexPrev = Object.fromEntries(Object.entries(this.indices).map(([k, v]) => [k, v.value]));
    this.indexHistory = Object.fromEntries(Object.keys(this.indices).map((k) => [k, []]));

    const script = buildDayScript({ rng: this.rng.fork('director'), scenario, companies, brokerId: this.broker.id, plan });
    this.events = script.events;
    this.stories = script.stories;
    this.evPtr = 0;

    this.agentRng = this.rng.fork('agents');
    this.now = this.times.preOpen - 5;
    this.phase = 'PRE_DAY';
    this.mood = scenario === 'black_day' ? -0.05 : scenario === 'euphoria' ? 0.1 : 0;
    this.foreign = 0;
    this.marketHalt = null; // { until, level }
    this.cbLevelHit = 0;
    this.closedForDay = false;
    this.outage = null;

    this.feed = { posts: [], news: [], alerts: [] };
    this.flows = { EG: { buy: 0, sell: 0 }, AR: { buy: 0, sell: 0 }, FR: { buy: 0, sell: 0 }, IND: { buy: 0, sell: 0 }, INST: { buy: 0, sell: 0 } };
    this.classFlows = {};
    this.playerOrders = new Map(); // id -> { order, kind, symbol, ... }
    this.stopOrders = [];
    this.atCloseQueue = [];
    this.playerFills = [];
    this.playerOrderLog = [];
    this.cancelLog = [];
    this.equityCurve = [];
    this.surveillance = { notices: [] };
    this.done = false;
    this.listeners = [];
    this.orderSeq = 0;
    this.lastSyndicateCost = 0;
  }

  // ------------------------------------------------------------------ helpers
  on(fn) { this.listeners.push(fn); }
  emit(type, payload) { for (const fn of this.listeners) fn(type, payload); }
  refPrices() { const o = {}; for (const [s, st] of this.stocks) o[s] = st.book.ref; return o; }
  prices() {
    const o = {};
    for (const [s, st] of this.stocks) o[s] = st.book.closePrice ?? st.book.lastOrRef();
    return o;
  }
  stock(sym) { return this.stocks.get(sym); }
  clock() {
    const m = Math.floor(this.now);
    const sec = Math.round((this.now - m) * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  volumeProfile() {
    const { open, continuousEnd } = this.times;
    const p = this.cfg.sessions.intraday_volume_profile;
    const x = Math.min(1, Math.max(0, (this.now - open) / (continuousEnd - open)));
    const u = p.midday_floor + (p.open_boost - p.midday_floor) * Math.exp(-x * 9) + (p.close_boost - p.midday_floor) * Math.exp(-(1 - x) * 9);
    return u * (this.times.volumeMultiplier || 1);
  }
  activeStage(symbol) {
    let best = null;
    for (const s of this.stories) {
      if (s.symbol !== symbol) continue;
      for (const st of s.stages) if (st.t <= this.now && (!best || st.t >= best.t)) best = { ...st, storyId: s.id, type: s.type };
    }
    return best;
  }

  // ------------------------------------------------------------------ trades
  _onTrade(st, t, buy, sell) {
    const tagB = t.buyTag || {}, tagS = t.sellTag || {};
    if (tagB.nat) this.flows[tagB.nat].buy += t.value;
    if (tagS.nat) this.flows[tagS.nat].sell += t.value;
    if (tagB.kind) this.flows[tagB.kind].buy += t.value;
    if (tagS.kind) this.flows[tagS.kind].sell += t.value;
    st.classVol = st.classVol || {};
    for (const [tag, side] of [[tagB, 'buy'], [tagS, 'sell']]) {
      const k = tag.cls || 'other';
      this.classFlows[k] = this.classFlows[k] || { buy: 0, sell: 0 };
      this.classFlows[k][side] += t.value;
      st.classVol[k] = st.classVol[k] || { buy: 0, sell: 0, buyQty: 0, sellQty: 0 };
      st.classVol[k][side] += t.value;
      st.classVol[k][side + 'Qty'] += t.qty;
    }
    if (this.tapes[t.symbol]) this.tapes[t.symbol].push({ ...t, buyTag: undefined, sellTag: undefined, buyCls: tagB.cls, sellCls: tagS.cls, buyNat: tagB.nat, sellNat: tagS.nat });
    if (st.guru) { if (t.buyOwner === 'GURU' && t.sellOwner !== 'GURU') { st.guru.pos += t.qty; st.guru.cost += t.value; } else if (t.sellOwner === 'GURU' && t.buyOwner !== 'GURU') { st.guru.pos -= t.qty; st.guru.proceeds += t.value; st.guru.sold += t.qty; } }
    if (t.buyOwner === 'MM') st.mmInv += t.qty;
    if (t.sellOwner === 'MM') st.mmInv -= t.qty;
    const sy = st.syndicate;
    if (t.buyOwner === 'SYNDICATE' && t.sellOwner === 'SYNDICATE') { /* wash: no change in position */ }
    else if (t.buyOwner === 'SYNDICATE') { sy.pos += t.qty; sy.cost += t.value; }
    else if (t.sellOwner === 'SYNDICATE') { sy.pos -= t.qty; sy.sold += t.qty; sy.proceeds += t.value; }

    for (const [owner, side, ord] of [[t.buyOwner, 'BUY', buy], [t.sellOwner, 'SELL', sell]]) {
      if (owner !== 'PLAYER') continue;
      const po = this.playerOrders.get(ord.id);
      const first = !po.anyFill;
      po.anyFill = true;
      const res = this.account.applyFill({ side, symbol: t.symbol, priceMilli: t.price, qty: t.qty, orderId: ord.id, firstFillOfOrder: first });
      const fill = {
        time: this.now, clock: this.clock(), symbol: t.symbol, side, price: t.price, qty: t.qty, value: res.value,
        fees: res.fees, realized: res.realized, orderId: ord.id, ctx: this._context(st, side),
      };
      this.playerFills.push(fill);
      this.emit('fill', fill);
    }
  }

  _context(st, side) {
    const b = st.book;
    const last = b.lastOrRef();
    const nx = this.indices.NX100EW;
    return {
      dayChg: (last - b.ref) / b.ref,
      atUpper: last >= b.band.upper,
      atLower: last <= b.band.lower,
      hype: st.hype, panic: st.panic,
      stage: this.activeStage(st.c.symbol),
      minsSincePost: st.lastPostAt == null ? null : this.now - st.lastPostAt,
      marketChg: nx ? nx.value / this.indexPrev.NX100EW - 1 : 0,
      syndicatePhase: st.syndicate.phase,
      avgCostBefore: this.account.avgCost(st.c.symbol),
      avgPriceBefore: this.account.avgPrice(st.c.symbol),
      posBefore: this.account.positions.get(st.c.symbol)?.qty || 0,
      lastPrice: last,
    };
  }

  // ------------------------------------------------------------------ player API
  /**
   * Place an order through the player's broker.
   * spec: { symbol, side, type: LIMIT|MARKET|STOP|STOP_LIMIT|AT_CLOSE, price (EGP), stopPrice (EGP), qty, tif }
   */
  placeOrder(spec) {
    const st = this.stocks.get(spec.symbol);
    const reject = (reason) => { const r = { ok: false, reason, spec }; this.playerOrderLog.push({ time: this.now, ...r }); this.emit('reject', r); return r; };
    if (this.tradingLocked) return reject(this.tradingLocked);
    if (!st) return reject(BROKER_REJECT.UNKNOWN_SYMBOL);
    if (this.outage && this.now < this.outage.until) return reject(BROKER_REJECT.BROKER_OUTAGE);
    if (this.closedForDay || this.phase === 'CLOSED' || this.phase === 'PRE_DAY') return reject(BROKER_REJECT.SESSION_CLOSED);
    const qty = Math.floor(Number(spec.qty));
    const side = spec.side;
    const b = st.book;
    const c = st.c;

    if ((spec.type === 'STOP' || spec.type === 'STOP_LIMIT') && !(this.broker.stop_orders && this.cfg.order_types.stop.enabled)) {
      return reject(BROKER_REJECT.ORDER_TYPE_NOT_SUPPORTED);
    }
    // Worst-case price for buying-power checks
    const limitMilli = spec.price != null && spec.price !== '' ? toMilli(Number(spec.price)) : null;
    const worst = side === 'BUY' ? (limitMilli ?? b.band.upper) : (limitMilli ?? b.band.lower);

    if (side === 'BUY') {
      const need = this.account.estimateBuyCost(worst, qty);
      const bp = this.account.buyingPower(this.prices(), c.margin);
      if (need > bp + 1e-6) return reject(BROKER_REJECT.INSUFFICIENT_FUNDS);
    } else {
      const sellable = this.account.sellableQty(c.symbol, c.t0);
      if (qty > sellable) {
        const p = this.account.positions.get(c.symbol);
        if (p && p.boughtToday > 0 && !c.t0 && qty <= p.qty - p.pendingQty) return reject(BROKER_REJECT.NOT_T0_ELIGIBLE);
        return reject(BROKER_REJECT.INSUFFICIENT_SHARES);
      }
    }

    const id = `P-${++this.orderSeq}`;
    const base = { id, owner: 'PLAYER', tag: { cls: 'player', nat: 'EG', kind: 'IND' }, side, qty, tif: spec.tif || 'DAY', stp: true, createdAt: this.now };
    const rec = { id, symbol: c.symbol, side, qty, type: spec.type, limit: limitMilli, stop: spec.stopPrice ? toMilli(Number(spec.stopPrice)) : null, placedAt: this.now, clock: this.clock(), status: 'PENDING', anyFill: false, ctx: this._context(st, side) };
    this.playerOrders.set(id, rec);
    this._reserve(rec, worst);

    if (spec.type === 'STOP' || spec.type === 'STOP_LIMIT') {
      rec.status = 'WAITING_TRIGGER';
      this.stopOrders.push(rec);
      this.playerOrderLog.push({ time: this.now, ok: true, id, spec });
      this.emit('order', rec);
      return { ok: true, id, rec };
    }
    if (spec.type === 'AT_CLOSE' && b.phase !== Phase.CLOSING) {
      rec.status = 'QUEUED_AT_CLOSE';
      this.atCloseQueue.push(rec);
      this.playerOrderLog.push({ time: this.now, ok: true, id, spec });
      this.emit('order', rec);
      return { ok: true, id, rec };
    }
    const order = { ...base, type: spec.type === 'MARKET' ? 'MARKET' : 'LIMIT', price: spec.type === 'MARKET' ? null : (spec.type === 'AT_CLOSE' ? b.closePrice : limitMilli) };
    return this._sendToExchange(rec, order);
  }

  _reserve(rec, worst) {
    if (rec.side === 'BUY') this.account.reserveBuy(rec.id, this.account.estimateBuyCost(worst, rec.qty));
    else this.account.reserveSell(rec.id, rec.symbol, rec.qty);
  }

  _sendToExchange(rec, order) {
    const st = this.stocks.get(rec.symbol);
    rec.order = order;
    const res = st.book.submit(order, this.now);
    this.playerOrderLog.push({ time: this.now, ok: res.accepted, id: rec.id, reason: res.reason });
    if (!res.accepted) {
      rec.status = 'REJECTED';
      rec.reason = res.reason;
      this.account.release(rec.id);
      this.emit('reject', { ok: false, reason: res.reason, spec: rec });
      return { ok: false, reason: res.reason, id: rec.id };
    }
    this._syncOrder(rec);
    this.emit('order', rec);
    return { ok: true, id: rec.id, rec };
  }

  cancelOrder(id) {
    const rec = this.playerOrders.get(id);
    if (!rec) return false;
    if (this.outage && this.now < this.outage.until) { this.emit('reject', { ok: false, reason: BROKER_REJECT.BROKER_OUTAGE }); return false; }
    if (rec.status === 'WAITING_TRIGGER') { this.stopOrders = this.stopOrders.filter((r) => r !== rec); rec.status = 'CANCELLED'; this.account.release(id); return true; }
    if (rec.status === 'QUEUED_AT_CLOSE') { this.atCloseQueue = this.atCloseQueue.filter((r) => r !== rec); rec.status = 'CANCELLED'; this.account.release(id); return true; }
    const st = this.stocks.get(rec.symbol);
    const ok = st.book.cancel(id, 'USER');
    if (ok) { this.cancelLog.push({ time: this.now, id, qty: rec.order.remaining + 0, value: (rec.order.price || 0) * rec.qty / 1000 }); this._syncOrder(rec); }
    return ok;
  }

  amendOrder(id, { price, qty }) {
    const rec = this.playerOrders.get(id);
    if (!rec || !rec.order) return { ok: false, reason: 'NOT_FOUND' };
    const st = this.stocks.get(rec.symbol);
    const p = price != null ? toMilli(Number(price)) : undefined;
    const r = st.book.amend(id, { price: p, qty: qty != null ? Math.floor(qty) : undefined }, this.now);
    if (r.ok) { rec.limit = rec.order.price; rec.qty = rec.order.qty; this._reserve(rec, rec.order.price); this._syncOrder(rec); }
    return r;
  }

  _syncOrder(rec) {
    const o = rec.order;
    if (!o) return;
    rec.status = o.status;
    rec.filled = o.filled;
    rec.remaining = o.remaining;
    if (['FILLED', 'CANCELLED', 'PARTIAL_CANCELLED', 'EXPIRED', 'PARTIAL_EXPIRED', 'REJECTED'].includes(o.status)) this.account.release(rec.id);
  }

  // ------------------------------------------------------------------ events
  _applyEvent(e) {
    const st = e.symbol ? this.stocks.get(e.symbol) : null;
    const fx = scaleEffect(e.effect || {}, this.rng.range(0.65, 1.35));
    switch (e.kind) {
      case 'post': {
        const persona = PERSONAS[e.persona];
        const tpls = POSTS[e.tpl];
        const raw = tpls[this.rng.int(0, tpls.length - 1)];
        const vars = { S: e.symbol, N: st?.c.name_ar, P: st ? (st.book.lastOrRef() / 1000).toFixed(st.c.price < 1 ? 3 : 2) : '', ...e.vars };
        const text = fill(raw, vars);
        const post = { id: `post-${this.feed.posts.length + 1}`, time: e.t, clock: hhmm(e.t), persona, symbol: e.symbol, text, storyId: e.storyId, likes: Math.round(persona.followers * this.rng.range(0.002, 0.02)), shares: Math.round(persona.followers * this.rng.range(0.0005, 0.004)) };
        this.feed.posts.push(post);
        if (st) st.lastPostAt = this.now;
        this.emit('post', post);
        break;
      }
      case 'news': {
        const tpl = NEWS[e.key];
        const fl = this.flowsSummary();
        const vars = { N: st?.c.name_ar, ...e.vars };
        const item = { id: `news-${this.feed.news.length + 1}`, time: e.t, clock: hhmm(e.t), outlet: NEWS_OUTLETS[e.outlet], symbol: e.symbol, key: e.key, title_ar: fill(tpl.title_ar, vars), title_en: fill(tpl.title_en, { ...vars, N: st?.c.name_en }), body_ar: fill(tpl.body_ar, vars), storyId: e.storyId, official: e.outlet === 'exchange' };
        this.feed.news.push(item);
        this.emit('news', item);
        void fl;
        break;
      }
      case 'syndicate':
        st.syndicate.phase = e.phase;
        if (e.phase === 'accumulate') { st.syndicate.start = this.now; st.syndicate.squeezeCap = 1 + this.rng.range(0.05, 0.08); }
        break;
      case 'insider':
        st.insider = { dir: e.dir, strength: e.strength, until: e.until, owner: e.owner, tag: e.tag, accts: e.accts, capMul: e.capMul, size: e.size };
        break;
      case 'guru':
        st.guru = { buyFrom: e.buyFrom, buyUntil: e.buyUntil, sellFrom: e.sellFrom, sellUntil: e.sellUntil, lot: e.lot, target: e.target, acct: 'GURU-1', pos: 0, cost: 0, proceeds: 0, sold: 0 };
        break;
      case 'fv':
        if (e.truePct != null) st.shockTrue *= 1 + e.truePct;
        break;
      case 'suspend':
        st.suspended = true;
        st.book.phase = Phase.SUSPENDED;
        for (const o of [...st.book.index.values()]) if (o.owner !== 'PLAYER') st.book.cancel(o.id, 'SUSPENDED');
        this.emit('alert', { level: 'warn', symbol: e.symbol, key: 'SUSPENDED' });
        break;
      case 'outage':
        this.outage = { from: e.t, until: e.until };
        this.feed.alerts.push({ time: e.t, clock: hhmm(e.t), key: 'BROKER_OUTAGE', until: hhmm(e.until) });
        this.emit('alert', { level: 'error', key: 'BROKER_OUTAGE', until: hhmm(e.until) });
        break;
    }
    // generic effects
    if (st) {
      if (fx.hype) st.hype = clamp(st.hype + fx.hype, -1, 1.5);
      if (fx.panic) st.panic = clamp(st.panic + fx.panic, 0, 1.2);
      if (fx.follow) st.follow.push({ start: this.now + this.rng.range(0.5, 2.5), duration: fx.follow.duration, intensity: fx.follow.intensity * (1 + (PERSONAS[e.persona]?.followers || 50000) / 400000), side: fx.follow.side });
      if (fx.fvPublicPct) { st.shockPublic *= 1 + fx.fvPublicPct; if (st.shockTrue < st.shockPublic) st.shockTrue = st.shockPublic; }
    }
    if (fx.mood) this.mood = clamp(this.mood + fx.mood, -1, 1);
    if (fx.foreign) this.foreign = clamp(this.foreign + fx.foreign, -1, 1);
    for (const s of this.stocks.values()) {
      if (fx.fvAllPct) { s.shockPublic *= 1 + fx.fvAllPct; s.shockTrue *= 1 + fx.fvAllPct; }
      if (fx.fxPct) { const k = 1 + fx.fxPct * s.c.fx; s.shockPublic *= k; s.shockTrue *= k; }
      if (fx.panicAll) s.panic = clamp(s.panic + fx.panicAll * (s.c.price < 1 ? 1.2 : 0.8), 0, 1.2);
      if (fx.hypeAll) s.hype = clamp(s.hype + fx.hypeAll, -1, 1.5);
    }
  }

  // ------------------------------------------------------------------ main loop
  step() {
    if (this.done) return false;
    const dt = 1 / STEPS_PER_MINUTE;
    const T = this.times;
    const isWholeMinute = Math.abs(this.now - Math.round(this.now)) < 1e-9;

    // Phase transitions
    if (this.phase === 'PRE_DAY' && this.now >= T.preOpen) {
      this.phase = 'PRE_OPEN';
      for (const st of this.stocks.values()) if (!st.suspended) st.book.phase = Phase.PRE_OPEN;
      this.emit('phase', this.phase);
    }
    if (this.phase === 'PRE_OPEN' && this.now >= T.open) {
      this.phase = 'CONTINUOUS';
      for (const st of this.stocks.values()) if (st.book.phase === Phase.PRE_OPEN) st.book.uncross(this.now);
      this.emit('phase', this.phase);
    }
    if ((this.phase === 'CONTINUOUS' || this.phase === 'MARKET_HALT') && this.now >= T.continuousEnd) {
      this._startClosing();
    }
    if (this.phase === 'CLOSING' && this.now >= T.closeEnd) {
      this._endOfDay();
      return false;
    }

    // Scheduled events
    while (this.evPtr < this.events.length && this.events[this.evPtr].t <= this.now) this._applyEvent(this.events[this.evPtr++]);

    // Market-wide halt resume
    if (this.phase === 'MARKET_HALT' && this.marketHalt && this.now >= this.marketHalt.until && !this.closedForDay) {
      this.phase = 'CONTINUOUS';
      this.marketHalt = null;
      for (const st of this.stocks.values()) if (st.book.phase === Phase.HALTED && st.book.haltUntil == null) st.book.uncross(this.now, true);
      this.emit('phase', this.phase);
    }

    // Expire short-lived agent quotes on whole minutes
    if (isWholeMinute) for (const st of this.stocks.values()) st.book.expire(this.now);

    const ctx = { rng: this.agentRng, cfg: this.cfg, now: this.now, dt, vp: this.volumeProfile(), mood: this.mood, foreign: this.foreign };
    for (const st of this.stocks.values()) {
      const b = st.book;
      if (st.suspended) continue;
      // Single-stock halt resumption
      if (b.phase === Phase.HALTED && b.haltUntil != null && this.now >= b.haltUntil && this.phase === 'CONTINUOUS') {
        b.resume(this.now);
        this.emit('alert', { level: 'info', symbol: st.c.symbol, key: 'RESUMED' });
      }
      let orders = [];
      if (b.phase === Phase.PRE_OPEN) orders = auctionFlow(st, ctx, this.scenarioGap(st));
      else if (b.phase === Phase.HALTED) orders = auctionFlow(st, ctx, b.haltDirection === 'UP' ? 0.02 : b.haltDirection === 'DOWN' ? -0.02 : 0);
      else if (b.phase === Phase.CONTINUOUS) orders = continuousFlow(st, ctx);
      else if (b.phase === Phase.CLOSING) orders = closingFlow(st, ctx);
      const wasHalted = b.phase === Phase.HALTED;
      for (const o of orders) b.submit(o, this.now);
      if (!wasHalted && b.phase === Phase.HALTED) this._announceStockHalt(st);
      // state updates
      const last = b.lastOrRef();
      const r = Math.log(last / st.prevLast);
      st.mom = st.mom * 0.97 + r;
      st.prevLast = last;
      st.hype *= 0.996;
      st.panic *= 0.993;
    }
    this.mood *= 0.9995;
    this.foreign *= 0.9995;

    // Broker-side stops
    this._checkStops();

    // Sync player orders
    for (const rec of this.playerOrders.values()) if (rec.order) this._syncOrder(rec);

    // Indices & circuit breaker
    const px = this.prices();
    for (const idx of Object.values(this.indices)) idx.compute(px);
    if (isWholeMinute) {
      for (const [k, idx] of Object.entries(this.indices)) this.indexHistory[k].push({ t: this.now, v: idx.value });
      const eq = this.account.equity(px);
      this.equityCurve.push({ t: this.now, v: eq });
    }
    this._checkCircuitBreaker();
    this._checkMargin(px);

    this.now = Math.round((this.now + dt) * 1000) / 1000;
    this.emit('tick', this.now);
    return true;
  }

  scenarioGap() {
    if (this.scenario === 'euphoria') return 0.003;
    if (this.scenario === 'black_day') return -0.002;
    return 0;
  }

  _announceStockHalt(st) {
    const b = st.book;
    const pct = Math.round(Math.abs(b.lastOrRef() - b.ref) / b.ref * 100);
    const item = { id: `news-${this.feed.news.length + 1}`, time: this.now, clock: hhmm(this.now), outlet: NEWS_OUTLETS.exchange, symbol: st.c.symbol, key: 'stock_halt', official: true,
      title_ar: fill(NEWS.stock_halt.title_ar, { N: st.c.name_ar, X: b.regime.halt_minutes, D: b.haltDirection === 'UP' ? 'ارتفاع' : 'انخفاض', Y: pct }),
      title_en: fill(NEWS.stock_halt.title_en, { N: st.c.name_en, X: b.regime.halt_minutes, Y: pct }),
      body_ar: NEWS.stock_halt.body_ar };
    this.feed.news.push(item);
    this.emit('news', item);
  }

  _checkStops() {
    if (!this.stopOrders.length) return;
    const outage = this.outage && this.now < this.outage.until;
    for (const rec of [...this.stopOrders]) {
      const st = this.stocks.get(rec.symbol);
      const b = st.book;
      if (b.phase !== Phase.CONTINUOUS || b.stats.last == null) continue;
      const last = b.stats.last;
      const hit = rec.side === 'SELL' ? last <= rec.stop : last >= rec.stop;
      if (!hit) continue;
      if (outage) { rec.missedDuringOutage = true; continue; }
      this.stopOrders = this.stopOrders.filter((r) => r !== rec);
      rec.triggeredAt = this.now;
      rec.triggerPrice = last;
      const order = { id: rec.id, owner: 'PLAYER', tag: { cls: 'player', nat: 'EG', kind: 'IND' }, side: rec.side, qty: rec.qty, tif: 'DAY', stp: true,
        type: rec.type === 'STOP' ? 'MARKET' : 'LIMIT', price: rec.type === 'STOP' ? null : rec.limit };
      this._sendToExchange(rec, order);
      this.emit('alert', { level: 'info', symbol: rec.symbol, key: 'STOP_TRIGGERED' });
    }
  }

  _checkCircuitBreaker() {
    if (this.phase !== 'CONTINUOUS' || this.closedForDay) return;
    const cb = this.cfg.circuit_breakers.market_wide;
    const idx = this.indices[cb.reference_index];
    if (!idx) return;
    const drop = 1 - idx.value / this.indexPrev[cb.reference_index];
    if (this.times.continuousEnd - this.now < cb.no_new_halt_within_minutes_of_close) return;
    for (let i = cb.levels.length - 1; i >= 0; i--) {
      const lvl = cb.levels[i];
      if (drop >= lvl.drop_pct && this.cbLevelHit < i + 1) {
        this.cbLevelHit = i + 1;
        const key = lvl.action === 'halt' ? 'market_halt' : 'market_closed_day';
        const item = { id: `news-${this.feed.news.length + 1}`, time: this.now, clock: hhmm(this.now), outlet: NEWS_OUTLETS.exchange, key, official: true,
          title_ar: fill(NEWS[key].title_ar, { X: lvl.halt_minutes, Y: (lvl.drop_pct * 100).toFixed(0) }), title_en: fill(NEWS[key].title_en, { X: lvl.halt_minutes, Y: (lvl.drop_pct * 100).toFixed(0) }), body_ar: NEWS[key].body_ar };
        this.feed.news.push(item);
        this.emit('news', item);
        for (const st of this.stocks.values()) if (st.book.phase === Phase.CONTINUOUS) st.book.phase = Phase.HALTED;
        if (lvl.action === 'halt') {
          this.phase = 'MARKET_HALT';
          this.marketHalt = { until: this.now + lvl.halt_minutes, level: i + 1 };
        } else {
          this.closedForDay = true;
          this.phase = 'MARKET_HALT';
          this.marketHalt = { until: Infinity, level: i + 1 };
        }
        this.emit('phase', this.phase);
        break;
      }
    }
  }

  _checkMargin(px) {
    const ms = this.account.marginStatus(px, (s) => this.stocks.get(s).c.margin);
    this.marginState = ms;
    if (ms.state === 'CALL' && !this.account.marginCallActive) {
      this.account.marginCallActive = true;
      this.feed.alerts.push({ time: this.now, clock: this.clock(), key: 'MARGIN_CALL', ratio: ms.ratio });
      this.emit('alert', { level: 'warn', key: 'MARGIN_CALL', ratio: ms.ratio });
    }
    if (ms.state === 'OK') this.account.marginCallActive = false;
    if (ms.state === 'LIQUIDATE' && this.phase === 'CONTINUOUS') {
      // Forced liquidation (تسييل): broker dumps the largest margined position at market.
      let worst = null;
      for (const p of this.account.positions.values()) {
        if (!p.qty || !this.stocks.get(p.symbol).c.margin) continue;
        const v = p.qty * px[p.symbol];
        if (!worst || v > worst.v) worst = { p, v };
      }
      if (worst) {
        const st = this.stocks.get(worst.p.symbol);
        const qty = this.account.sellableQty(worst.p.symbol, st.c.t0) || Math.max(0, worst.p.qty - worst.p.pendingQty);
        if (qty > 0) {
          const id = `P-${++this.orderSeq}`;
          const rec = { id, symbol: worst.p.symbol, side: 'SELL', qty, type: 'MARKET', placedAt: this.now, clock: this.clock(), forced: true, anyFill: false, ctx: this._context(st, 'SELL') };
          this.playerOrders.set(id, rec);
          this.account.reserveSell(id, worst.p.symbol, qty);
          this._sendToExchange(rec, { id, owner: 'PLAYER', tag: { cls: 'player', nat: 'EG', kind: 'IND' }, side: 'SELL', type: 'MARKET', price: null, qty, tif: 'DAY', stp: true });
          this.feed.alerts.push({ time: this.now, clock: this.clock(), key: 'FORCED_LIQUIDATION', symbol: worst.p.symbol, qty });
          this.emit('alert', { level: 'error', key: 'FORCED_LIQUIDATION', symbol: worst.p.symbol, qty });
        }
      }
    }
  }

  _startClosing() {
    this.phase = 'CLOSING';
    for (const st of this.stocks.values()) {
      const b = st.book;
      const close = b.computeClosingPrice(this.times.continuousEnd);
      if (st.suspended || this.closedForDay) { b.closePrice = b.stats.last ?? b.ref; if (this.closedForDay && !st.suspended) b.phase = Phase.CLOSED; continue; }
      // resting continuous orders stay; only those exactly at the close price can match now
      b.startClosingSession(close);
    }
    for (const rec of this.atCloseQueue) {
      const st = this.stocks.get(rec.symbol);
      if (st.book.phase !== Phase.CLOSING) { rec.status = 'EXPIRED'; this.account.release(rec.id); continue; }
      this._sendToExchange(rec, { id: rec.id, owner: 'PLAYER', tag: { cls: 'player', nat: 'EG', kind: 'IND' }, side: rec.side, qty: rec.qty, tif: 'DAY', stp: true, type: 'LIMIT', price: st.book.closePrice });
    }
    this.atCloseQueue = [];
    this.emit('phase', this.phase);
  }

  _endOfDay() {
    for (const st of this.stocks.values()) {
      st.book.endOfDay();
      if (st.book.closePrice == null) st.book.closePrice = st.book.stats.last ?? st.book.ref;
    }
    for (const rec of this.playerOrders.values()) this._syncOrder(rec);
    for (const rec of this.stopOrders) { rec.status = 'EXPIRED'; this.account.release(rec.id); }
    const px = this.prices();
    for (const idx of Object.values(this.indices)) idx.compute(px);
    this._runSurveillance();
    this.closingEquity = this.account.equity(px);
    this.closingUnrealized = this.account.unrealized(px);
    this.eod = this.account.endOfDay();
    // Exchange end-of-day investor-flows bulletin
    const fr = this.flows.FR, eg = this.flows.EG;
    const netF = fr.buy - fr.sell, netE = eg.buy - eg.sell;
    const item = { id: `news-${this.feed.news.length + 1}`, time: this.times.closeEnd, clock: hhmm(this.times.closeEnd), outlet: NEWS_OUTLETS.exchange, key: 'foreign_flows', official: true,
      title_ar: fill(NEWS.foreign_flows.title_ar, { D: netF >= 0 ? 'شراء' : 'بيع', X: (Math.abs(netF) / 1e6).toFixed(1) }),
      title_en: fill(NEWS.foreign_flows.title_en, { D_EN: netF >= 0 ? 'buyers' : 'sellers', X: (Math.abs(netF) / 1e6).toFixed(1) }),
      body_ar: fill(NEWS.foreign_flows.body_ar, { D: netF >= 0 ? 'شراء' : 'بيع', D2: netE >= 0 ? 'شراء' : 'بيع' }) };
    this.feed.news.push(item);
    this.phase = 'CLOSED';
    this.done = true;
    this.emit('news', item);
    this.emit('phase', this.phase);
    this.emit('close', null);
  }

  _runSurveillance() {
    const sv = this.cfg.surveillance;
    const notices = this.surveillance.notices;
    let fine = 0;
    const bySym = {};
    for (const f of this.playerFills) bySym[f.symbol] = (bySym[f.symbol] || 0) + f.qty;
    for (const [sym, q] of Object.entries(bySym)) {
      const vol = this.stocks.get(sym).book.stats.volume;
      if (vol && q / vol > sv.max_share_of_stock_daily_volume) notices.push({ key: 'CONCENTRATION', symbol: sym, share: q / vol, severity: 'warning' });
    }
    // Layering: many cancelled orders in a short window
    const c = this.cancelLog;
    for (let i = 0; i + sv.layering_min_cancelled_orders - 1 < c.length; i++) {
      if (c[i + sv.layering_min_cancelled_orders - 1].time - c[i].time <= sv.layering_cancel_window_minutes) {
        notices.push({ key: 'LAYERING_SUSPECTED', severity: 'minor' }); fine += sv.fines.minor; break;
      }
    }
    const orders = this.playerOrderLog.filter((o) => o.ok).length;
    const fills = new Set(this.playerFills.map((f) => f.orderId)).size;
    if (orders >= 10 && orders / Math.max(1, fills) > sv.order_to_trade_ratio_alert) notices.push({ key: 'ORDER_TO_TRADE', ratio: orders / Math.max(1, fills), severity: 'warning' });
    // Marking the close: large share of last-window volume in a stock
    const from = this.times.continuousEnd - sv.marking_close_window_minutes;
    for (const sym of Object.keys(bySym)) {
      const b = this.stocks.get(sym).book;
      let mv = 0; for (const bar of b.bars.values()) if (bar.t >= from && bar.t < this.times.continuousEnd) mv += bar.v;
      const mine = this.playerFills.filter((f) => f.symbol === sym && f.time >= from && f.time < this.times.continuousEnd).reduce((s, f) => s + f.qty, 0);
      if (mv > 0 && mine / mv > 0.3) { notices.push({ key: 'MARKING_THE_CLOSE', symbol: sym, share: mine / mv, severity: 'minor' }); fine += sv.fines.minor; }
    }
    if (fine > 0) this.account.fine(fine);
    this.surveillance.fine = fine;
  }

  // ------------------------------------------------------------------ snapshots for UI / report
  flowsSummary() {
    const f = this.flows;
    const net = (x) => x.buy - x.sell;
    return { EG: { ...f.EG, net: net(f.EG) }, AR: { ...f.AR, net: net(f.AR) }, FR: { ...f.FR, net: net(f.FR) }, IND: { ...f.IND, net: net(f.IND) }, INST: { ...f.INST, net: net(f.INST) } };
  }
  breadth() {
    let up = 0, down = 0, flat = 0, lu = 0, ld = 0;
    for (const st of this.stocks.values()) {
      const b = st.book, l = b.closePrice ?? b.lastOrRef();
      if (l > b.ref) up++; else if (l < b.ref) down++; else flat++;
      if (l >= b.band.upper) lu++;
      if (l <= b.band.lower) ld++;
    }
    return { up, down, flat, limitUp: lu, limitDown: ld };
  }
  totalTurnover() { let v = 0; for (const st of this.stocks.values()) v += st.book.stats.value; return v; }

  /** Fee preview for the order ticket. */
  previewFees(symbol, side, priceEgp, qty) {
    const value = priceEgp * qty;
    return computeTradeFees({ side, value, broker: this.broker, cfg: this.cfg });
  }

  /**
   * Companies as they should open tomorrow: reference = today's close, and whatever value news is not
   * yet in the price (e.g. a suspended stock's tender offer) carries over as a public shock.
   */
  nextDayCompanies() {
    return this.companies.map((c) => {
      const st = this.stocks.get(c.symbol);
      const b = st.book;
      const close = (b.closePrice ?? b.lastOrRef()) / 1000;
      const targetPub = (b.ref / 1000) * st.shockPublic;
      const targetTrue = (b.ref / 1000) * st.shockTrue;
      const carry = Math.min(1.6, Math.max(0.7, 1 + (targetPub / close - 1) * 0.85));
      const carryTrue = Math.min(1.6, Math.max(0.7, 1 + (targetTrue / close - 1) * 0.85));
      const startTrue = c.carryShockTrue ?? c.carryShock ?? 1; // already embedded in c.fairValue yesterday
      const fairValue = Math.round(c.fairValue * (st.shockTrue / startTrue) * 1000) / 1000;
      return { ...c, price: close, prevClose: c.price, fairValue, carryShock: Math.abs(carry - 1) > 0.004 ? carry : null, carryShockTrue: Math.abs(carryTrue - 1) > 0.004 ? carryTrue : null };
    });
  }
  indexLevels() { return Object.fromEntries(Object.entries(this.indices).map(([k, v]) => [k, v.value])); }

  runToEnd(maxSteps = 100000) { let n = 0; while (this.step() && n++ < maxSteps); return this; }
}

// ------------------------------------------------------------------ util
export function hhmm(t) { const m = Math.floor(t); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
function scaleEffect(fx, k) {
  const o = { ...fx };
  for (const key of ['hype', 'panic', 'panicAll', 'hypeAll']) if (o[key] != null) o[key] *= k;
  if (o.follow) o.follow = { ...o.follow, intensity: o.follow.intensity * k };
  return o;
}
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
export function fill(tpl, vars) { return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`)); }
export { round2, tickFor };
