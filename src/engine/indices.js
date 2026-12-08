// Index engine: free-float cap-weighted (optionally capped) and equal-weighted indices,
// with divisor adjustment so corporate actions and rebalances don't cause jumps.
//
// Cap-weighted:  I_t = Σ(P_i,t × Shares_i × FFF_i × CapFactor_i) / Divisor_t
// Divisor at base: D_0 = Σ(P_i,0 × S_i × FFF_i × CF_i) / Base
// On an action changing market cap at unchanged index level: D_new = D_old × MCap_new / MCap_old
// Equal-weight: at rebalance each member gets units_i = (I_reb / N) / P_i ;  I_t = Σ units_i × P_i,t

export function capFactors(members, prices, cap) {
  // Iteratively cap weights at `cap`, redistributing the excess pro-rata.
  const mcap = members.map((m) => prices[m.symbol] * m.shares * m.fff);
  const n = members.length;
  const cf = new Array(n).fill(1);
  if (!cap || cap * n < 1) return cf;
  for (let iter = 0; iter < 50; iter++) {
    const adj = mcap.map((v, i) => v * cf[i]);
    const tot = adj.reduce((a, b) => a + b, 0);
    const w = adj.map((v) => v / tot);
    const over = w.map((x) => x > cap + 1e-12);
    if (!over.some(Boolean)) break;
    const cappedW = over.reduce((s, o) => s + (o ? cap : 0), 0);
    const freeW = w.reduce((s, x, i) => s + (over[i] ? 0 : x), 0);
    const scale = (1 - cappedW) / freeW;
    // Target weight per member; convert to factors relative to raw mcap.
    const target = w.map((x, i) => (over[i] ? cap : x * scale));
    for (let i = 0; i < n; i++) cf[i] = (target[i] * tot) / mcap[i];
    const mx = Math.max(...cf);
    for (let i = 0; i < n; i++) cf[i] /= mx;
  }
  return cf;
}

export class CapWeightedIndex {
  constructor({ id, base, members, prices, cap = null, level = base }) {
    this.id = id; this.base = base; this.cap = cap;
    this.members = members.map((m) => ({ ...m }));
    this._applyCaps(prices);
    this.divisor = this._mcap(prices) / level;
    this.value = level;
  }
  _applyCaps(prices) {
    const cf = capFactors(this.members, prices, this.cap);
    this.members.forEach((m, i) => (m.cf = cf[i]));
  }
  _mcap(prices) {
    return this.members.reduce((s, m) => s + prices[m.symbol] * m.shares * m.fff * m.cf, 0);
  }
  compute(prices) { this.value = this._mcap(prices) / this.divisor; return this.value; }
  weights(prices) {
    const tot = this._mcap(prices);
    return Object.fromEntries(this.members.map((m) => [m.symbol, (prices[m.symbol] * m.shares * m.fff * m.cf) / tot]));
  }
  /** Call when share counts / reference prices change (corporate action) or on rebalance. */
  adjust(prevPrices, mutate, newPrices) {
    const level = this.compute(prevPrices);
    mutate(this.members);
    if (this.cap) this._applyCaps(newPrices);
    this.divisor = this._mcap(newPrices) / level;
    this.value = level;
  }
}

export class EqualWeightIndex {
  constructor({ id, base, members, prices, level = base }) {
    this.id = id; this.base = base;
    this.members = members.map((m) => ({ ...m }));
    this.value = level;
    this.rebalance(prices, level);
  }
  rebalance(prices, level = this.value) {
    const n = this.members.length;
    for (const m of this.members) m.units = level / n / prices[m.symbol];
    this.value = level;
  }
  compute(prices) {
    this.value = this.members.reduce((s, m) => s + m.units * prices[m.symbol], 0);
    return this.value;
  }
  /** Corporate action: price factor f on a member (P_new = f × P_old) ⇒ units /= f keeps level continuous. */
  adjustMember(symbol, priceFactor) {
    const m = this.members.find((x) => x.symbol === symbol);
    if (m) m.units /= priceFactor;
  }
}

export function buildIndices(cfg, companies, prices, startLevels = {}) {
  const out = {};
  for (const [id, def] of Object.entries(cfg.indices.definitions)) {
    const tags = Array.isArray(def.members_tag) ? def.members_tag : [def.members_tag];
    const members = companies
      .filter((c) => c.tags.some((t) => tags.includes(t)))
      .map((c) => ({ symbol: c.symbol, shares: c.shares, fff: c.freeFloat }));
    if (!members.length) continue;
    out[id] = def.method === 'equal_weight'
      ? new EqualWeightIndex({ id, base: def.base, members, prices, level: startLevels[id] ?? def.base })
      : new CapWeightedIndex({ id, base: def.base, members, prices, cap: def.cap, level: startLevels[id] ?? def.base });
    out[id].label_ar = def.label_ar;
  }
  return out;
}
