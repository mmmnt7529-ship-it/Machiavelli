// Beyond the stock market: gold from the gold souk, crypto through a P2P app, and forex/CFDs
// through two very different brokers. Leverage is real here: positions are marked every session,
// swaps and funding are charged overnight, and if the day's range touched your liquidation price you
// are stopped out — no matter where the price closed.
// Rules and fees are illustrative — verify_against_current_EGX_FRA_rules / CBE rules. In particular,
// dealing in crypto-assets in Egypt without a CBE licence is restricted (Banking Law 194/2020); the
// game shows that risk rather than recommending the route.

import { RNG } from '../engine/rng.js';
import { initGlobal } from './world.js';

const r2 = (x) => Math.round(x * 100) / 100;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const INSTR = {
  // gold souk (EGP per gram)
  GOLD21: { venue: 'gold', ar: 'ذهب عيار ٢١ (مشغولات)', en: '21k gold jewellery', unit: 'جرام', making: 0.035, spread: 0.006, buyback: 0.008 },
  GOLD24: { venue: 'gold', ar: 'سبيكة عيار ٢٤', en: '24k bar', unit: 'جرام', making: 0.008, spread: 0.004, buyback: 0.002 },
  // crypto (USD, held in the app as USDT)
  BTC: { venue: 'crypto', ar: 'بيتكوين', en: 'Bitcoin', src: 'btc', fee: 0.001 },
  ETH: { venue: 'crypto', ar: 'إيثريوم', en: 'Ether', src: 'eth', fee: 0.001 },
  // forex & CFDs (USD account)
  EURUSD: { venue: 'fx', ar: 'يورو / دولار', en: 'EUR/USD', src: 'eurusd', spread: 0.00012, swap: 0.00008 },
  GBPUSD: { venue: 'fx', ar: 'إسترليني / دولار', en: 'GBP/USD', src: 'gbpusd', spread: 0.00018, swap: 0.00008 },
  USDJPY: { venue: 'fx', ar: 'دولار / ين', en: 'USD/JPY', src: 'usdjpy', spread: 0.015, swap: 0.00006, inverse: true },
  XAUUSD: { venue: 'fx', ar: 'ذهب / دولار (عقد فروقات)', en: 'Gold CFD', src: 'xau', spread: 0.35, swap: 0.00012 },
  US500: { venue: 'fx', ar: 'مؤشر S&P 500 (عقد فروقات)', en: 'US500 CFD', src: 'spx', spread: 0.6, swap: 0.0001 },
  BTCPERP: { venue: 'fut', ar: 'عقد بيتكوين دائم (فيوتشر)', en: 'BTC perpetual', src: 'btc', spread: 0.0002, swap: 0.0003 },
};
export const BROKERS = {
  regulated: { ar: 'بروكر مرخّص في أوروبا', en: 'EU-regulated broker', maxLev: 30, spreadX: 1, bonus: 0, stopOut: 0.5, negProtect: true, scam: 0, minDep: 200, fee: 0.025 },
  bonus: { ar: 'بروكر "بونص ١٠٠٪" أوفشور', en: 'Offshore "100% bonus" broker', maxLev: 500, spreadX: 3.5, bonus: 1, stopOut: 0.2, negProtect: false, scam: 0.65, minDep: 100, fee: 0.035 },
};
export const P2P = { buyPrem: 0.012, sellDisc: 0.008, flagAbove: 30000 }; // vs official USD/EGP
export const FUT_MAX_LEV = 50;

export function initAssets(career) {
  initGlobal(career);
  career.assets = career.assets || { gold: {}, crypto: { usdt: 0, hold: {}, frozenUntil: null, p2pTotal: 0 }, fx: { broker: null, cash: 0, bonus: 0, lots: 0, positions: [], blocked: false, withdrawn: 0, deposited: 0 }, log: [], nextId: 1, realized: 0, liquidations: 0 };
  const a = career.assets;
  // money that crossed between the bank and the wallet (EGP), so the app can show one honest P&L.
  // Older saves didn't track it: start from today's value so the P&L starts at zero, not at a fake loss.
  if (a.egpIn == null) { a.egpIn = career.world?.global ? assetsValue(career) : 0; a.egpOut = 0; }
  return a;
}
const usd = (career) => career.world.macro.usd;
const px = (career, src) => career.world.global.px[src];

/** Bid/ask for an instrument (gold in EGP/gram, the rest in USD). */
export function quote(career, sym) {
  const I = INSTR[sym];
  if (I.venue === 'gold') {
    const g24 = career.world.global.px.xau / 31.1035 * usd(career) * (1 + (career.world.macro.goldPremium ?? 0.01));
    const base = sym === 'GOLD21' ? g24 * 0.875 : g24;
    return { mid: base, bid: base * (1 - I.spread / 2 - I.buyback), ask: base * (1 + I.spread / 2) * (1 + I.making), ccy: 'EGP', making: I.making };
  }
  const mid = px(career, I.src);
  if (I.venue === 'crypto') return { mid, bid: mid * (1 - I.fee), ask: mid * (1 + I.fee), ccy: 'USD' };
  const b = BROKERS[career.assets?.fx?.broker || 'regulated'];
  const sp = I.venue === 'fut' ? mid * I.spread : I.spread * b.spreadX;
  return { mid, bid: mid - sp / 2, ask: mid + sp / 2, ccy: 'USD' };
}

function log(career, ar, kind = 'info') { const a = career.assets; a.log.push({ day: career.dayIndex, date: career.date, ar, kind }); if (a.log.length > 120) a.log.shift(); }
const fail = (reason) => ({ ok: false, reason });

// ------------------------------------------------------------------ gold souk
export function buyGold(career, sym, grams) {
  const a = initAssets(career);
  grams = Math.round(grams * 10) / 10;
  if (!(grams > 0)) return fail('QTY');
  const q = quote(career, sym), cost = r2(q.ask * grams);
  if (career.wallet < cost) return fail('CASH');
  career.wallet = r2(career.wallet - cost); a.egpIn = r2(a.egpIn + cost);
  const h = (a.gold[sym] = a.gold[sym] || { qty: 0, cost: 0 });
  h.qty = Math.round((h.qty + grams) * 10) / 10; h.cost = r2(h.cost + cost);
  log(career, `اشتريت ${grams} جرام ${INSTR[sym].ar} بـ ${cost.toLocaleString('en-US')} ج (شامل المصنعية).`);
  return { ok: true, cost };
}
export function sellGold(career, sym, grams) {
  const a = initAssets(career);
  const h = a.gold[sym];
  if (!h || h.qty < grams || !(grams > 0)) return fail('QTY');
  const q = quote(career, sym), got = r2(q.bid * grams);
  const costPart = h.cost * (grams / h.qty);
  h.qty = Math.round((h.qty - grams) * 10) / 10; h.cost = r2(h.cost - costPart);
  career.wallet = r2(career.wallet + got); a.egpOut = r2(a.egpOut + got);
  a.realized = r2(a.realized + (got - costPart) * 1);
  log(career, `بعت ${grams} جرام ${INSTR[sym].ar} بـ ${got.toLocaleString('en-US')} ج (${got >= costPart ? 'مكسب' : 'خسارة'} ${Math.abs(got - costPart).toFixed(0)} ج).`);
  return { ok: true, got, pnl: got - costPart };
}

// ------------------------------------------------------------------ crypto (P2P USDT + spot)
export function p2p(career, side, amountEgpOrUsdt) {
  const a = initAssets(career);
  const c = a.crypto;
  if (c.frozenUntil != null && career.dayIndex < c.frozenUntil) return fail('FROZEN');
  if (side === 'buy') {
    const egp = Math.round(amountEgpOrUsdt);
    if (!(egp > 0) || career.wallet < egp) return fail('CASH');
    const rate = usd(career) * (1 + P2P.buyPrem);
    const u = r2(egp / rate);
    career.wallet = r2(career.wallet - egp); a.egpIn = r2(a.egpIn + egp); c.usdt = r2(c.usdt + u); c.p2pTotal = (c.p2pTotal || 0) + egp;
    log(career, `اشتريت ${u} USDT من تاجر P2P بسعر ${rate.toFixed(2)} ج للدولار (أعلى من الرسمي ${(P2P.buyPrem * 100).toFixed(1)}٪).`);
    return { ok: true, usdt: u, rate, flagged: egp >= P2P.flagAbove };
  }
  const u = r2(amountEgpOrUsdt);
  if (!(u > 0) || c.usdt < u) return fail('QTY');
  const rate = usd(career) * (1 - P2P.sellDisc);
  const egp = r2(u * rate);
  c.usdt = r2(c.usdt - u); career.wallet = r2(career.wallet + egp); a.egpOut = r2(a.egpOut + egp); c.p2pTotal = (c.p2pTotal || 0) + egp;
  log(career, `بعت ${u} USDT بـ ${egp.toLocaleString('en-US')} ج (سعر ${rate.toFixed(2)}).`);
  return { ok: true, egp, rate, flagged: egp >= P2P.flagAbove };
}
export function cryptoTrade(career, side, sym, usdAmount) {
  const a = initAssets(career), c = a.crypto;
  if (c.frozenUntil != null && career.dayIndex < c.frozenUntil) return fail('FROZEN');
  const q = quote(career, sym);
  const h = (c.hold[sym] = c.hold[sym] || { qty: 0, cost: 0 });
  if (side === 'buy') {
    if (!(usdAmount > 0) || c.usdt < usdAmount) return fail('CASH');
    const qty = usdAmount / q.ask;
    c.usdt = r2(c.usdt - usdAmount); h.qty += qty; h.cost = r2(h.cost + usdAmount);
    log(career, `اشتريت ${qty.toFixed(6)} ${sym} بـ ${usdAmount} USDT.`);
    return { ok: true, qty };
  }
  const qty = Math.min(h.qty, usdAmount / q.bid);
  if (!(qty > 0)) return fail('QTY');
  const got = r2(qty * q.bid), costPart = h.cost * (qty / h.qty);
  h.qty -= qty; h.cost = r2(h.cost - costPart); if (h.qty < 1e-9) { h.qty = 0; h.cost = 0; }
  c.usdt = r2(c.usdt + got);
  a.realized = r2(a.realized + (got - costPart) * usd(career));
  log(career, `بعت ${qty.toFixed(6)} ${sym} بـ ${got} USDT.`);
  return { ok: true, got, pnl: got - costPart };
}

// ------------------------------------------------------------------ forex / CFD / futures
export function fxOpenAccount(career, broker) {
  const a = initAssets(career);
  if (a.fx.broker && (a.fx.cash > 0 || a.fx.positions.length)) return fail('HAS_ACCOUNT');
  if (!BROKERS[broker]) return fail('BROKER');
  a.fx.broker = broker; a.fx.blocked = false;
  log(career, `فتحت حساب عند ${BROKERS[broker].ar}.`);
  return { ok: true };
}
export function fxDeposit(career, egp) {
  const a = initAssets(career), f = a.fx, b = BROKERS[f.broker];
  if (!b) return fail('BROKER');
  egp = Math.round(egp);
  const u = r2(egp / (usd(career) * (1 + b.fee)));
  if (!(egp > 0) || career.wallet < egp) return fail('CASH');
  if (u < b.minDep) return fail('MIN');
  career.wallet = r2(career.wallet - egp); a.egpIn = r2(a.egpIn + egp);
  f.cash = r2(f.cash + u); f.deposited = r2(f.deposited + u);
  const bonus = r2(u * b.bonus);
  if (bonus) { f.bonus = r2(f.bonus + bonus); f.lotsNeeded = (f.lotsNeeded || 0) + Math.round(bonus / 10); }
  log(career, `إيداع ${u}$ (${egp.toLocaleString('en-US')} ج بعد رسوم الكارت والتحويل)${bonus ? ` + بونص ${bonus}$ "هدية"` : ''}.`);
  return { ok: true, usd: u, bonus };
}
/** Equity of the FX account in USD (cash + bonus + open P&L). */
export function fxEquity(career) {
  const a = initAssets(career), f = a.fx;
  return r2(f.cash + f.bonus + f.positions.reduce((s, p) => s + posPnl(career, p), 0));
}
function posPnl(career, p, at = null) {
  const q = quote(career, p.sym);
  const exit = at ?? (p.dir > 0 ? q.bid : q.ask);
  const raw = p.notional * (exit / p.entry - 1) * p.dir;
  return INSTR[p.sym].inverse ? raw * (p.entry / exit) : raw;
}
export function fxMarginUsed(career) { return initAssets(career).fx.positions.reduce((s, p) => s + p.margin, 0); }
/** Open a leveraged position: notional in USD, lev ≤ broker max (futures: ≤ 50×, margin from USDT). */
export function openLev(career, sym, dir, notional, lev) {
  const a = initAssets(career), I = INSTR[sym];
  notional = Math.round(notional);
  if (!(notional > 0) || !(lev >= 1)) return fail('QTY');
  const margin = r2(notional / lev);
  const q = quote(career, sym);
  const entry = dir > 0 ? q.ask : q.bid;
  if (I.venue === 'fut') {
    const c = a.crypto;
    if (c.frozenUntil != null && career.dayIndex < c.frozenUntil) return fail('FROZEN');
    if (lev > FUT_MAX_LEV) return fail('LEV');
    if (c.usdt < margin) return fail('CASH');
    c.usdt = r2(c.usdt - margin);
  } else {
    const f = a.fx, b = BROKERS[f.broker];
    if (!b) return fail('BROKER');
    if (f.blocked) return fail('BLOCKED');
    if (lev > b.maxLev) return fail('LEV');
    if (fxEquity(career) - fxMarginUsed(career) < margin) return fail('CASH');
    f.lots = (f.lots || 0) + notional / 100000;
  }
  const p = { id: a.nextId++, sym, dir, notional, lev, margin, entry, day: career.dayIndex, venue: I.venue };
  p.liq = liqPrice(career, p);
  (I.venue === 'fut' ? (a.crypto.perps = a.crypto.perps || []) : a.fx.positions).push(p);
  log(career, `فتحت ${dir > 0 ? 'شراء' : 'بيع'} ${INSTR[sym].ar} بقيمة ${notional.toLocaleString('en-US')}$ ورافعة ${lev}× (هامش ${margin}$) — سعر التصفية التقريبي ${fmtPx(p.liq)}.`);
  return { ok: true, pos: p };
}
const fmtPx = (x) => (x > 100 ? x.toFixed(1) : x.toFixed(4));
/** Price at which the position's own margin is wiped out (stop-out level for the broker). */
export function liqPrice(career, p) {
  const keep = p.venue === 'fut' ? 0.005 : BROKERS[career.assets.fx.broker || 'regulated'].stopOut / p.lev;
  const loss = 1 / p.lev - keep; // fraction of notional that can be lost
  return p.entry * (1 - p.dir * clamp(loss, 0.001, 0.99));
}
export function closeLev(career, id, { at = null, reason = 'manual' } = {}) {
  const a = initAssets(career);
  for (const list of [a.fx.positions, a.crypto.perps || []]) {
    const i = list.findIndex((p) => p.id === id);
    if (i < 0) continue;
    const p = list[i];
    let pnl = posPnl(career, p, at);
    list.splice(i, 1);
    if (p.venue === 'fut') {
      const back = Math.max(0, p.margin + pnl);
      a.crypto.usdt = r2(a.crypto.usdt + back);
      pnl = back - p.margin;
    } else {
      const f = a.fx;
      f.cash = r2(f.cash + pnl);
      if (f.cash < 0) { // losses eat the "bonus" first, then the account can go negative without protection
        const fromBonus = Math.min(f.bonus, -f.cash); f.bonus = r2(f.bonus - fromBonus); f.cash = r2(f.cash + fromBonus);
        if (f.cash < 0 && BROKERS[f.broker].negProtect) f.cash = 0;
      }
    }
    a.realized = r2(a.realized + pnl * usd(career));
    log(career, `${reason === 'liq' ? '💥 اتصفّى' : 'قفلت'} ${INSTR[p.sym].ar} — ${pnl >= 0 ? 'ربح' : 'خسارة'} ${Math.abs(pnl).toFixed(2)}$`, reason === 'liq' ? 'bad' : 'info');
    return { ok: true, pnl };
  }
  return fail('ID');
}
/** Ask for a withdrawal. The bonus broker may "review" it forever. */
export function fxWithdraw(career, usdAmt) {
  const a = initAssets(career), f = a.fx, b = BROKERS[f.broker];
  if (!b) return fail('BROKER');
  if (f.positions.length && fxEquity(career) - fxMarginUsed(career) < usdAmt) return fail('MARGIN');
  if (!(usdAmt > 0) || f.cash < usdAmt) return fail('CASH');
  if (f.bonus > 0 && (f.lots || 0) < (f.lotsNeeded || 0)) return { ok: false, reason: 'BONUS_LOTS', need: f.lotsNeeded, have: Math.round((f.lots || 0) * 10) / 10 };
  if (f.blocked) return fail('BLOCKED');
  const rng = new RNG(`${career.seed}:wd:${career.dayIndex}:${f.withdrawn}`);
  if (b.scam && (usdAmt > 300 || f.withdrawn > 0) && rng.chance(b.scam)) {
    f.blocked = true;
    log(career, `🚫 طلب سحب ${usdAmt}$ "تحت المراجعة". الدعم الفني بيطلب "رسوم تفعيل سحب" ٢٠٪… وبعدين بطّل يرد.`, 'bad');
    return { ok: false, reason: 'SCAM' };
  }
  f.cash = r2(f.cash - usdAmt); f.withdrawn = r2(f.withdrawn + usdAmt);
  const egp = r2(usdAmt * usd(career) * (1 - 0.02));
  career.wallet = r2(career.wallet + egp); a.egpOut = r2(a.egpOut + egp);
  log(career, `سحبت ${usdAmt}$ ووصلوا البنك ${egp.toLocaleString('en-US')} ج.`);
  return { ok: true, egp };
}

// ------------------------------------------------------------------ overnight: swaps, liquidations, bank flags
/** Call in the evening after the world moved. Returns events for the evening card. */
export function settleAssets(career) {
  const a = initAssets(career), g = career.world.global, ev = [];
  for (const list of [a.fx.positions, a.crypto.perps || []]) {
    for (const p of [...list]) {
      const hl = g.hl[INSTR[p.sym].src];
      // overnight swap / funding
      const fee = r2(p.notional * INSTR[p.sym].swap * (p.venue === 'fx' && career.assets.fx.broker === 'bonus' ? 2 : 1));
      if (p.venue === 'fut') p.margin = r2(p.margin - fee); else a.fx.cash = r2(a.fx.cash - fee);
      p.fees = r2((p.fees || 0) + fee);
      p.liq = liqPrice(career, p);
      const touched = hl && (p.dir > 0 ? hl.l <= p.liq : hl.h >= p.liq);
      if (touched) {
        const r = closeLev(career, p.id, { at: p.liq, reason: 'liq' });
        a.liquidations++;
        ev.push({ type: 'liquidated', sym: p.sym, pnl: r.pnl, lev: p.lev });
      }
    }
  }
  // FX account-level stop-out
  const f = a.fx;
  if (f.positions.length) {
    const eq = fxEquity(career), mu = fxMarginUsed(career);
    const lvl = mu ? eq / mu : 9;
    const so = BROKERS[f.broker].stopOut;
    if (lvl < so) {
      for (const p of [...f.positions]) { const r = closeLev(career, p.id, { reason: 'liq' }); ev.push({ type: 'liquidated', sym: p.sym, pnl: r.pnl, lev: p.lev }); }
      a.liquidations++;
    } else if (lvl < 1) ev.push({ type: 'margin_call', level: lvl });
  }
  if (f.cash < 0 && !BROKERS[f.broker]?.negProtect) ev.push({ type: 'negative', usd: f.cash });
  // big P2P transfers can get the bank account reviewed
  const c = a.crypto;
  if ((c.p2pTotal || 0) >= P2P.flagAbove && !c.flagged) {
    const rng = new RNG(`${career.seed}:p2pflag:${career.dayIndex}`);
    if (rng.chance(0.35)) { c.flagged = true; c.frozenUntil = career.dayIndex + 3; ev.push({ type: 'bank_flag' }); log(career, '🏦 البنك جمّد التحويلات من وإلى حسابك ٣ جلسات ومحتاج "مصدر الأموال" — تحويلات كتير لأفراد مجهولين.', 'bad'); }
  }
  return ev;
}

/** One-line P&L of the whole wallet in EGP: what it is worth now + what came back − what went in. */
export function walletPnl(career) {
  const a = initAssets(career);
  const value = assetsValue(career);
  const pnl = r2(value + (a.egpOut || 0) - (a.egpIn || 0));
  return { value, invested: a.egpIn || 0, returned: a.egpOut || 0, pnl, pct: a.egpIn > 0 ? pnl / a.egpIn : 0 };
}
/** Per-holding detail for the wallet screen: value now, cost, P&L and the price you need to break even. */
export function holdings(career) {
  const a = initAssets(career), out = [], u = usd(career);
  for (const [sym, h] of Object.entries(a.gold)) if (h.qty > 0) {
    const q = quote(career, sym), value = h.qty * q.bid;
    out.push({ sym, kind: 'gold', ar: INSTR[sym].ar, qty: h.qty, unit: 'جم', cost: h.cost, value: r2(value), pnl: r2(value - h.cost), pct: value / h.cost - 1, avg: h.cost / h.qty, now: q.bid, breakeven: h.cost / h.qty, ccy: 'EGP' });
  }
  for (const [sym, h] of Object.entries(a.crypto.hold)) if (h.qty > 0) {
    const q = quote(career, sym), value = h.qty * q.bid;
    out.push({ sym, kind: 'crypto', ar: INSTR[sym].ar, qty: h.qty, unit: sym, cost: h.cost, value: r2(value), pnl: r2(value - h.cost), pct: value / h.cost - 1, avg: h.cost / h.qty, now: q.bid, breakeven: h.cost / h.qty / (1 - INSTR[sym].fee), ccy: 'USD', egp: r2((value - h.cost) * u) });
  }
  return out;
}

/** Everything outside the stock account, in EGP (used by wealth). */
export function assetsValue(career) {
  const a = career.assets;
  if (!a || !career.world?.global) return 0;
  let v = 0;
  for (const [sym, h] of Object.entries(a.gold)) if (h.qty) v += h.qty * quote(career, sym).bid;
  const u = usd(career);
  let cu = a.crypto.usdt;
  for (const [sym, h] of Object.entries(a.crypto.hold)) if (h.qty) cu += h.qty * quote(career, sym).bid;
  for (const p of a.crypto.perps || []) cu += Math.max(0, p.margin + posPnl(career, p));
  v += cu * u * (1 - P2P.sellDisc);
  if (a.fx.broker && !a.fx.blocked) v += Math.max(0, a.fx.cash + a.fx.positions.reduce((s, p) => s + posPnl(career, p), 0)) * u;
  return r2(v);
}
