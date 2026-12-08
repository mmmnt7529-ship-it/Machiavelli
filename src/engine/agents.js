// Agent-based order flow. Prices EMERGE from these participants hitting a real order book;
// nothing paints the chart directly.
//
// Classes: retail herd, signal followers, pump syndicate (الشلة), local institutions (value),
// Arab investors, foreign institutions, market makers, insiders, panic/forced sellers.
// Every order carries an investor tag { nat: EG|AR|FR, kind: IND|INST, cls } so the exchange
// can publish the famous daily investor-type breakdown.

import { roundToTick, stepTicks, tickFor } from './price.js';

let AGENT_SEQ = 0;
const TAGS = {
  retail: () => ({ cls: 'retail', kind: 'IND' }),
  follower: { cls: 'follower', nat: 'EG', kind: 'IND' },
  syndicate: { cls: 'syndicate', nat: 'EG', kind: 'IND' },
  insider: { cls: 'insider', nat: 'EG', kind: 'IND' },
  panic: { cls: 'panic', nat: 'EG', kind: 'IND' },
  mm: { cls: 'mm', nat: 'EG', kind: 'INST' },
  foreign: { cls: 'foreign', nat: 'FR', kind: 'INST' },
  guru: { cls: 'guru', nat: 'EG', kind: 'IND' },
};
export { TAGS };

export function createStockState(c, book, cfg) {
  return {
    c, book,
    fvBase: Math.round(c.fairValue * 1000),
    shockTrue: 1, shockPublic: 1,
    hype: 0, panic: 0, mom: 0, prevLast: book.ref,
    follow: [],
    insider: null,
    syndicate: { phase: 'idle', pos: 0, cost: 0, sold: 0, proceeds: 0, wash: 0, start: null, peak: 0 },
    mmInv: 0,
    suspended: false,
    lastPostAt: null,
  };
}

/** Value-agent target (public information only). Long-run fundamental gap closes only ~10%/day. */
export function publicTarget(s, mood) {
  const ref = s.book.ref;
  const tilt = 1 + 0.1 * (s.fvBase / ref - 1);
  return ref * s.shockPublic * tilt * (1 + 0.015 * mood);
}

// Each agent class is a population of client accounts (investor codes). Orders are spread over the
// population deterministically so the surveillance/detective views can follow one account's trades.
export const ACCOUNT_POOLS = { MM: 2, RETAIL: 900, VALUE: 45, FOREIGN: 28, ARAB: 22, FOLLOWER: 420, INSIDER: 3, PANIC: 260, SYNDICATE: 5, GURU: 1 };
export function acctFor(owner, seq) {
  const n = ACCOUNT_POOLS[owner] || 50;
  const h = Math.imul((seq ^ 0x9e3779b9) >>> 0, 2654435761) >>> 0;
  return `${owner}-${(h % n) + 1}`;
}
export function resetAgentSeq() { AGENT_SEQ = 0; }

function mk(owner, tag, side, price, qty, expireAt, type = 'LIMIT', acct = null) {
  const seq = ++AGENT_SEQ;
  return { id: `${owner}-${seq}`, owner, acct: acct || acctFor(owner, seq), tag, side, type, price, qty, tif: 'DAY', expireAt, stp: false };
}

function clampBand(p, book) { return Math.min(book.band.upper, Math.max(book.band.lower, p)); }
function qtyFor(valueEgp, priceMilli) { return Math.max(1, Math.round((valueEgp * 1000) / priceMilli)); }

function retailNat(rng) {
  const r = rng.next();
  return r < 0.9 ? 'EG' : r < 0.97 ? 'AR' : 'FR';
}

/**
 * Generate one sub-step of continuous-session order flow for a stock.
 * ctx: { now, dt (fraction of a minute), vp (volume profile), mood, foreign, rng, cfg }
 */
export function continuousFlow(s, ctx) {
  const { rng, cfg, now, dt, vp, mood } = ctx;
  const b = s.book, c = s.c;
  const out = [];
  const last = b.lastOrRef();
  const ref = b.ref;
  const dayChg = (last - ref) / ref;
  const bid = b.bestBid(), ask = b.bestAsk();
  const hype = s.hype, panic = s.panic;
  const smallCap = c.price < 1;
  const exp = (lo, hi) => now + rng.int(lo, hi);

  // ---------------------------------------------------------------- market maker
  // Quotes refresh every minute (expire), widen & shrink under stress (liquidity withdrawal).
  if (Math.abs(now - Math.round(now)) < 1e-9) {
    const stress = Math.min(1, Math.abs(hype) * 0.7 + panic + Math.abs(dayChg) * 4);
    const t = tickFor(last, cfg);
    const halfSpread = Math.max(t, Math.round(last * c.vol * (0.06 + 0.15 * stress)));
    const skew = -s.mmInv / (c.liquidity * 40000) * halfSpread;
    // Market makers re-price immediately on public information (official disclosures / macro).
    const tgt = publicTarget(s, mood);
    const newsGap = (tgt - last) / last;
    const anchor = last + skew + (Math.abs(newsGap) > 0.012 ? newsGap * 0.35 * last : 0);
    const levels = 4;
    for (let i = 0; i < levels; i++) {
      if (c.liquidity < 5 && rng.chance(0.3)) continue; // holes in thin books
      const gap = halfSpread + i * Math.max(t, Math.round(halfSpread * rng.range(0.5, 1.2)));
      const sizeVal = c.liquidity * rng.lognormal(9000, 0.5) * (1 - 0.7 * stress);
      let bp = roundToTick(Math.round(anchor - gap), cfg, 'down');
      let ap = roundToTick(Math.round(anchor + gap), cfg, 'up');
      if (ask && bp >= ask) bp = stepTicks(ask, -1, cfg);
      if (bid && ap <= bid) ap = stepTicks(bid, 1, cfg);
      bp = clampBand(bp, b); ap = clampBand(ap, b);
      // Under one-sided stress the MM steps away from the side being run over.
      const pullBid = panic > 0.5 && rng.chance(panic - 0.4);
      const pullAsk = hype > 0.4 && rng.chance(hype * 0.8);
      if (!pullBid && bp < ap) out.push(mk('MM', TAGS.mm, 'BUY', bp, qtyFor(sizeVal, bp), now + 1));
      if (!pullAsk && ap > bp) out.push(mk('MM', TAGS.mm, 'SELL', ap, qtyFor(sizeVal, ap), now + 1));
    }
  }

  // ---------------------------------------------------------------- retail herd
  {
    const lam = 0.55 * c.liquidity * vp * c.mix.retail * (1 + 2.2 * Math.max(0, hype) + 1.5 * panic + 3 * Math.min(0.5, Math.abs(s.mom) * 10)) * dt;
    const n = rng.poisson(lam);
    for (let i = 0; i < n; i++) {
      let pBuy = 0.5 + 0.18 * Math.tanh(s.mom * 40) + 0.2 * hype + 0.1 * mood - 0.35 * panic;
      if (dayChg > 0.07 && hype > 0.2) pBuy += 0.08;          // chasing limit-up
      if (dayChg < -0.06) pBuy += rng.chance(0.5) ? -0.05 : 0.12; // capitulation vs. "تعديل المتوسط" dip buyers
      pBuy = Math.min(0.95, Math.max(0.05, pBuy));
      const side = rng.chance(pBuy) ? 'BUY' : 'SELL';
      const aggressive = rng.chance(0.3 + 0.25 * Math.abs(hype) + 0.25 * panic);
      let price;
      if (aggressive) {
        const base = side === 'BUY' ? (ask ?? last) : (bid ?? last);
        price = stepTicks(base, (side === 'BUY' ? 1 : -1) * rng.int(0, smallCap ? 3 : 1), cfg);
        if (side === 'BUY' && hype > 0.5 && rng.chance(0.25)) price = b.band.upper;   // "اشتري على الليميت"
        if (side === 'SELL' && panic > 0.7 && rng.chance(0.1)) price = b.band.lower; // "بيع على الأرضية"
      } else {
        const base = side === 'BUY' ? (bid ?? last) : (ask ?? last);
        price = stepTicks(base, (side === 'BUY' ? -1 : 1) * rng.int(0, 4), cfg);
        if (rng.chance(0.15)) {
          // round-number anchoring
          const unit = smallCap ? 10 : last > 20000 ? 500 : 100;
          price = Math.round(price / unit) * unit;
        }
      }
      price = clampBand(roundToTick(price, cfg), b);
      const val = rng.lognormal(smallCap ? 7000 : 16000, 0.9) * (1 + Math.max(0, hype));
      out.push(mk('RETAIL', { ...TAGS.retail(), nat: retailNat(rng) }, side, price, qtyFor(val, price), exp(3, 45)));
    }
  }

  // ---------------------------------------------------------------- local institutions / value funds
  {
    const target = publicTarget(s, mood);
    const gap = (target - last) / last;
    const lam = 0.35 * c.liquidity * vp * c.mix.value * dt * Math.min(1.5, Math.abs(gap) * 25);
    const n = rng.poisson(lam);
    for (let i = 0; i < n; i++) {
      if (Math.abs(gap) < 0.006) break;
      const side = gap > 0 ? 'BUY' : 'SELL';
      const take = rng.chance(Math.min(0.5, Math.abs(gap) * 6));
      let price = side === 'BUY' ? (take ? (ask ?? last) : (bid ?? last)) : (take ? (bid ?? last) : (ask ?? last));
      price = clampBand(price, b);
      const nat = rng.chance(0.75) ? 'EG' : 'AR';
      out.push(mk('VALUE', { cls: 'value', nat, kind: 'INST' }, side, price, qtyFor(rng.lognormal(90000, 0.6), price), exp(5, 30)));
    }
  }

  // ---------------------------------------------------------------- foreign & Arab institutions
  for (const [who, share, bias, nat] of [['FOREIGN', c.mix.foreign, ctx.foreign, 'FR'], ['ARAB', c.mix.arab, 0.4 * ctx.foreign + 0.3 * mood, 'AR']]) {
    if (!share) continue;
    const lam = 0.25 * c.liquidity * vp * share * dt;
    const n = rng.poisson(lam);
    for (let i = 0; i < n; i++) {
      const gap = (publicTarget(s, mood) - last) / last;
      const pBuy = Math.min(0.9, Math.max(0.1, 0.5 + 0.35 * bias + 0.3 * Math.tanh(gap * 15)));
      const side = rng.chance(pBuy) ? 'BUY' : 'SELL';
      const take = rng.chance(0.35);
      const price = clampBand(side === 'BUY' ? (take ? (ask ?? last) : (bid ?? last)) : (take ? (bid ?? last) : (ask ?? last)), b);
      out.push(mk(who, { cls: who.toLowerCase(), nat, kind: nat === 'AR' && rng.chance(0.4) ? 'IND' : 'INST' }, side, price, qtyFor(rng.lognormal(nat === 'FR' ? 160000 : 110000, 0.6), price), exp(5, 25)));
    }
  }

  // ---------------------------------------------------------------- signal followers (Telegram/Facebook)
  for (const f of s.follow) {
    if (now < f.start || now > f.start + f.duration) continue;
    const age = (now - f.start) / f.duration;
    // reaction is delayed: ramps up over the first ~15% of the window, then decays
    const shape = age < 0.15 ? age / 0.15 : Math.exp(-(age - 0.15) * 2.5);
    const n = rng.poisson(f.intensity * shape * vp * dt);
    for (let i = 0; i < n; i++) {
      const side = f.side;
      const base = side === 'BUY' ? (ask ?? last) : (bid ?? last);
      let price = stepTicks(base, (side === 'BUY' ? 1 : -1) * rng.int(0, 3), cfg);
      if (rng.chance(side === 'BUY' ? 0.3 : 0.08)) price = side === 'BUY' ? b.band.upper : b.band.lower;
      price = clampBand(price, b);
      out.push(mk('FOLLOWER', TAGS.follower, side, price, qtyFor(rng.lognormal(smallCap ? 6000 : 12000, 0.8), price), exp(2, 30)));
    }
  }
  s.follow = s.follow.filter((f) => now <= f.start + f.duration);

  // ---------------------------------------------------------------- insiders
  if (s.insider && now < s.insider.until) {
    const n = rng.poisson(s.insider.strength * vp * dt);
    for (let i = 0; i < n; i++) {
      const side = s.insider.dir > 0 ? 'BUY' : 'SELL';
      // Patient: mostly join the best price, occasionally take small offers. Don't chase too far.
      const ins = s.insider;
      const lim = ins.dir > 0 ? ref * s.shockTrue * (ins.capMul ?? 0.9) : ref * s.shockTrue * (ins.floorMul ?? 1.1);
      let price = side === 'BUY' ? (rng.chance(0.4) ? (ask ?? last) : (bid ?? last)) : (rng.chance(0.4) ? (bid ?? last) : (ask ?? last));
      if (side === 'BUY' && price > lim) price = roundToTick(Math.round(lim), cfg, 'down');
      if (side === 'SELL' && price < lim) price = roundToTick(Math.round(lim), cfg, 'up');
      price = clampBand(price, b);
      const owner = ins.owner || 'INSIDER';
      const acct = ins.accts ? rng.pick(ins.accts) : null;
      out.push(mk(owner, ins.tag || TAGS.insider, side, price, qtyFor(rng.lognormal(ins.size || 30000, 0.5), price), exp(5, 20), 'LIMIT', acct));
    }
  }

  // ---------------------------------------------------------------- panic / forced (margin) sellers
  if (panic > 0.25 || dayChg < -0.05 || mood < -0.5) {
    const intensity = Math.max(panic, -dayChg * 4, -mood * 0.6);
    const n = rng.poisson(0.5 * c.liquidity * intensity * vp * dt);
    for (let i = 0; i < n; i++) {
      const price = rng.chance(0.08) ? b.band.lower : clampBand(stepTicks(bid ?? last, -rng.int(0, 3), cfg), b);
      out.push(mk('PANIC', TAGS.panic, 'SELL', price, qtyFor(rng.lognormal(20000, 0.8), price), exp(2, 20)));
    }
  }

  // ---------------------------------------------------------------- pump & dump syndicate
  out.push(...syndicateFlow(s, ctx));
  // ---------------------------------------------------------------- the "guru" scalper
  out.push(...guruFlow(s, ctx));

  return out;
}

/**
 * Scalping (الخبير اللي بيلم قبل ما يرشح): one account quietly buys BEFORE the owner's own social
 * post recommending the stock, then sells into the followers' buying. Pos is tracked by MarketSim.
 */
export function guruFlow(s, ctx) {
  const g = s.guru;
  if (!g) return [];
  const { rng, cfg, now, dt } = ctx;
  const b = s.book, out = [];
  const bid = b.bestBid(), ask = b.bestAsk(), last = b.lastOrRef();
  const exp = (lo, hi) => now + rng.int(lo, hi);
  if (now >= g.buyFrom && now < g.buyUntil && g.pos < g.target) {
    if (rng.chance(0.55 * dt * 4)) {
      const price = clampBand(rng.chance(0.35) ? (ask ?? last) : (bid ?? last), b);
      const q = Math.min(g.target - g.pos, qtyFor(rng.lognormal(g.lot, 0.35), price));
      if (q > 0) out.push(mk('GURU', TAGS.guru, 'BUY', price, q, exp(2, 8), 'LIMIT', g.acct));
    }
  } else if (now >= g.sellFrom && now < g.sellUntil && g.pos > 0) {
    let resting = 0;
    for (const o of b.index.values()) if (o.owner === 'GURU' && o.side === 'SELL') resting += o.remaining;
    if (rng.chance(0.7 * dt * 4) && g.pos - resting > 0) {
      const price = clampBand(rng.chance(0.5) ? (bid ?? last) : (ask ?? last), b);
      const q = Math.min(g.pos - resting, qtyFor(rng.lognormal(g.lot * 1.6, 0.35), price));
      if (q > 0) out.push(mk('GURU', TAGS.guru, 'SELL', price, q, exp(1, 5), 'LIMIT', g.acct));
    }
  }
  return out;
}

function syndicateFlow(s, ctx) {
  const { rng, cfg, now, dt } = ctx;
  const b = s.book, sy = s.syndicate;
  const out = [];
  const last = b.lastOrRef();
  const bid = b.bestBid(), ask = b.bestAsk();
  const exp = (lo, hi) => now + rng.int(lo, hi);
  const lot = (v, p) => qtyFor(v, p);
  if (sy.phase === 'accumulate') {
    // Quiet: absorb sellers with small lots, never let price run (stay below ref × 1.04).
    const n = rng.poisson(2.2 * dt);
    for (let i = 0; i < n; i++) {
      const cap = roundToTick(Math.round(b.ref * 1.04), cfg, 'down');
      const takeAsk = ask && ask <= cap && rng.chance(0.55);
      const price = Math.min(cap, takeAsk ? ask : (bid ?? last));
      out.push(mk('SYNDICATE', TAGS.syndicate, 'BUY', clampBand(price, b), lot(rng.lognormal(25000, 0.4), price), exp(3, 15)));
    }
  } else if (sy.phase === 'squeeze') {
    // تعطيش: lift the offers, show a fat bid, paint the tape with self-matched prints.
    // Cap the squeeze ~6-8% above reference: the syndicate wants the hype to do the last leg.
    const cap = roundToTick(Math.round(b.ref * (sy.squeezeCap || 1.07)), cfg, 'down');
    const n = rng.poisson(3 * dt);
    for (let i = 0; i < n; i++) {
      if (ask && ask <= cap) {
        const price = Math.min(cap, clampBand(stepTicks(ask, rng.int(1, 3), cfg), b));
        out.push(mk('SYNDICATE', TAGS.syndicate, 'BUY', price, lot(rng.lognormal(45000, 0.4), price), exp(1, 4)));
      }
    }
    if (rng.chance(0.5 * dt * 4) && bid) {
      out.push(mk('SYNDICATE', TAGS.syndicate, 'BUY', bid, lot(rng.lognormal(250000, 0.3), bid), exp(2, 6))); // bait wall
    }
    if (rng.chance(0.6 * dt * 4)) {
      // wash print: sell then buy at a higher tick (same beneficial owner)
      const p = Math.min(cap, clampBand(stepTicks(last, 1, cfg), b));
      const q = lot(rng.lognormal(15000, 0.3), p);
      out.push(mk('SYNDICATE', TAGS.syndicate, 'SELL', p, q, now + 1), mk('SYNDICATE', TAGS.syndicate, 'BUY', p, q, now + 1));
      sy.wash += q;
    }
  } else if (sy.phase === 'distribute') {
    // تصريف: feed the retail rush. Sell into every bid, keep a small fake bid underneath.
    let free = sy.pos - restingSyndicateSells(b);
    if (free > 0) {
      const n = rng.poisson(7 * dt);
      for (let i = 0; i < n && free > 0; i++) {
        const hitBid = rng.chance(0.5) && bid;
        const price = clampBand(hitBid ? bid : (ask ?? stepTicks(last, 1, cfg)), b);
        const q = Math.min(free, lot(rng.lognormal(40000, 0.5), price));
        free -= q;
        if (q > 0) out.push(mk('SYNDICATE', TAGS.syndicate, 'SELL', price, q, exp(1, 6)));
      }
      if (rng.chance(0.3 * dt * 4) && bid) out.push(mk('SYNDICATE', TAGS.syndicate, 'BUY', stepTicks(bid, -2, cfg), lot(150000, bid), now + 2));
    }
  } else if (sy.phase === 'done' && sy.pos > 0) {
    let free = sy.pos - restingSyndicateSells(b);
    const n = rng.poisson(4 * dt);
    for (let i = 0; i < n && free > 0; i++) {
      const price = clampBand(bid ?? last, b);
      const q = Math.min(free, lot(rng.lognormal(30000, 0.5), price));
      free -= q;
      out.push(mk('SYNDICATE', TAGS.syndicate, 'SELL', price, q, exp(1, 4)));
    }
  }
  return out;
}

function restingSyndicateSells(book) {
  let q = 0;
  for (const o of book.index.values()) if (o.owner === 'SYNDICATE' && o.side === 'SELL') q += o.remaining;
  return q;
}

/** Pre-open / halt order accumulation around reference with an overnight/news gap bias. */
export function auctionFlow(s, ctx, gapBias = 0) {
  const { rng, cfg, now, dt, mood } = ctx;
  const b = s.book, c = s.c;
  const out = [];
  const anchor = s.book.phase === 'HALTED' ? b.lastOrRef() : b.ref;
  const n = rng.poisson(1.2 * c.liquidity * dt);
  const drift = gapBias + 0.004 * mood + 0.01 * s.hype - 0.01 * s.panic + 0.15 * (publicTarget(s, mood) / anchor - 1);
  for (let i = 0; i < n; i++) {
    const side = rng.chance(0.5 + Math.max(-0.35, Math.min(0.35, drift * 8))) ? 'BUY' : 'SELL';
    const off = rng.normal(drift, c.vol * 0.5) + (side === 'BUY' ? -1 : 1) * Math.abs(rng.normal(0, c.vol * 0.4));
    let price = roundToTick(Math.round(anchor * (1 + off)), cfg);
    price = clampBand(price, b);
    out.push(mk('RETAIL', { ...TAGS.retail(), nat: retailNat(rng) }, side, price, qtyFor(rng.lognormal(c.price < 1 ? 7000 : 20000, 0.8), price), now + rng.int(20, 90)));
  }
  return out;
}

/** Closing (trade-at-close) session flow: small two-sided interest at the close price. */
export function closingFlow(s, ctx) {
  const { rng, now, dt } = ctx;
  const b = s.book, c = s.c;
  const out = [];
  if (b.closePrice == null) return out;
  const n = rng.poisson(0.6 * c.liquidity * dt);
  for (let i = 0; i < n; i++) {
    const side = rng.chance(0.5) ? 'BUY' : 'SELL';
    out.push(mk(rng.chance(0.6) ? 'RETAIL' : 'VALUE', { cls: 'retail', nat: retailNat(rng), kind: rng.chance(0.7) ? 'IND' : 'INST' }, side, b.closePrice, qtyFor(rng.lognormal(20000, 0.7), b.closePrice), now + 30));
  }
  return out;
}
