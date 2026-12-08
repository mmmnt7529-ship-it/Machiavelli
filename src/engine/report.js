// After-action report: P&L decomposition, behavioral-bias detection, scores,
// and "the reveal" — the hidden script of the day (who manipulated what, when).

import { breakEvenPrice } from './fees.js';
import { hhmm } from './market.js';

const W = { FOMO_POST: 15, CHASED_LIMIT_UP: 12, PANIC_SELL: 15, AVERAGING_DOWN: 10, OVERTRADING: 10, SLIPPAGE: 6, MARGIN_CALL: 20, FORCED_LIQUIDATION: 25, FEES_ATE_PROFIT: 6 };

export function buildReport(sim) {
  const acc = sim.account;
  const px = sim.prices();
  const fills = sim.playerFills;
  const equity = sim.closingEquity ?? acc.equity(px);
  // Multi-day careers measure each day from the equity the account opened the day with.
  const startCash = sim.openingEquity ?? acc.startCash;
  const net = equity - startCash;
  const nx30 = sim.indices.NX30;
  const bench = nx30 ? nx30.value / sim.indexPrev.NX30 - 1 : 0;
  const pnlPct = net / startCash;

  // max drawdown of the intraday equity curve
  let peak = -Infinity, mdd = 0;
  for (const p of sim.equityCurve) { peak = Math.max(peak, p.v); mdd = Math.max(mdd, (peak - p.v) / peak); }

  const flags = [];
  const add = (key, severity, extra = {}) => flags.push({ key, severity, ...extra });
  const storyOf = (sym) => sim.stories.filter((s) => s.symbol === sym);
  const closeOf = (sym) => px[sym];

  // -------------------------------------------------------- behavioral detection per fill
  for (const f of fills) {
    const c = f.ctx;
    const st = storyOf(f.symbol);
    if (f.side === 'BUY') {
      if (c.minsSincePost != null && c.minsSincePost < 20 && c.hype > 0.25) add('FOMO_POST', 'bad', { symbol: f.symbol, clock: f.clock });
      if (c.atUpper || c.dayChg >= 0.08) add('CHASED_LIMIT_UP', 'bad', { symbol: f.symbol, clock: f.clock, chg: c.dayChg });
      if (['distribute', 'done'].includes(c.syndicatePhase)) add('BOUGHT_DISTRIBUTION', 'bad', { symbol: f.symbol, clock: f.clock });
      if (st.some((s) => s.type === 'fake_rumor' && s.stages[0].t <= f.time)) add('BOUGHT_FAKE_RUMOR', 'bad', { symbol: f.symbol, clock: f.clock });
      if (st.some((s) => s.type === 'scalping' && s.stages[1].t <= f.time && f.time <= s.stages[3].t + 30)) add('BOUGHT_GURU_DUMP', 'bad', { symbol: f.symbol, clock: f.clock });
      if (c.posBefore > 0 && f.price / 1000 < c.avgCostBefore * 0.97) add('AVERAGING_DOWN', 'warn', { symbol: f.symbol, clock: f.clock });
      const leak = st.find((s) => s.type === 'real_leak');
      if (leak && f.time < leak.stages.find((x) => x.key === 'suspension').t) add('READ_THE_TAPE', 'good', { symbol: f.symbol, clock: f.clock });
      if (['accumulate', 'squeeze'].includes(c.syndicatePhase)) add('RODE_WITH_WHALES', 'good', { symbol: f.symbol, clock: f.clock });
    } else {
      if (c.dayChg < -0.05 && closeOf(f.symbol) > f.price * 1.02) add('PANIC_SELL', 'bad', { symbol: f.symbol, clock: f.clock });
      const pump = st.find((s) => s.type === 'pump_dump' || s.type === 'fake_rumor');
      if (pump) {
        const reply = pump.stages.find((x) => x.key === 'reply');
        if (reply && f.time < reply.t && f.realized > 0) add('SOLD_INTO_HYPE', 'good', { symbol: f.symbol, clock: f.clock });
      }
      // Sold above the average purchase price but still lost money: the round-trip fees ate it.
      if (f.realized < 0 && c.avgPriceBefore && f.price / 1000 >= c.avgPriceBefore) add('FEES_ATE_PROFIT', 'warn', { symbol: f.symbol, clock: f.clock });
    }
  }
  // market order slippage vs last at placement
  for (const rec of sim.playerOrders.values()) {
    if (rec.type !== 'MARKET' || !rec.anyFill) continue;
    const fs = fills.filter((f) => f.orderId === rec.id);
    const q = fs.reduce((s, f) => s + f.qty, 0);
    const avg = fs.reduce((s, f) => s + f.price * f.qty, 0) / q;
    const slip = rec.side === 'BUY' ? avg / rec.ctx.lastPrice - 1 : 1 - avg / rec.ctx.lastPrice;
    if (slip > 0.012) add('SLIPPAGE', 'warn', { symbol: rec.symbol, clock: rec.clock, slip });
  }
  if (fills.length > 25 || (acc.feesTotal > 0 && Math.abs(net) > 0 && acc.feesTotal / Math.abs(net + acc.feesTotal) > 0.4 && fills.length > 6)) add('OVERTRADING', 'bad', { n: fills.length, fees: acc.feesTotal });
  for (const a of sim.feed.alerts) {
    if (a.key === 'MARGIN_CALL') add('MARGIN_CALL', 'bad', { clock: a.clock });
    if (a.key === 'FORCED_LIQUIDATION') add('FORCED_LIQUIDATION', 'bad', { clock: a.clock, symbol: a.symbol });
  }
  for (const rec of sim.playerOrders.values()) if (rec.missedDuringOutage) add('STOP_MISSED_OUTAGE', 'warn', { symbol: rec.symbol });
  for (const s of sim.stories) if (s.type === 'real_leak' && acc.positions.get(s.symbol)?.qty > 0) add('HELD_THROUGH_SUSPENSION', 'info', { symbol: s.symbol });
  const pumpSyms = sim.stories.filter((s) => ['pump_dump', 'fake_rumor', 'scalping'].includes(s.type)).map((s) => s.symbol);
  if (!fills.some((f) => f.side === 'BUY' && pumpSyms.includes(f.symbol))) add('AVOIDED_TRAPS', 'good', {});
  if (!fills.length) add('NO_TRADES', 'info', {});

  // -------------------------------------------------------- scores
  const uniq = (k) => new Set(flags.filter((f) => f.key === k).map((f) => f.symbol || f.clock)).size;
  let discipline = 100;
  for (const [k, w] of Object.entries(W)) discipline -= Math.min(2, uniq(k)) * w;
  discipline = clamp(discipline, 0, 100);
  let insight = 50;
  insight += Math.min(2, uniq('SOLD_INTO_HYPE')) * 15 + Math.min(1, uniq('READ_THE_TAPE')) * 20 + (flags.some((f) => f.key === 'AVOIDED_TRAPS') && fills.length ? 15 : 0) + Math.min(1, uniq('RODE_WITH_WHALES')) * 5;
  insight -= Math.min(2, uniq('BOUGHT_DISTRIBUTION')) * 20 + Math.min(1, uniq('BOUGHT_FAKE_RUMOR')) * 20 + Math.min(1, uniq('BOUGHT_GURU_DUMP')) * 15;
  insight = clamp(insight, 0, 100);
  const pnlScore = clamp(50 + (pnlPct - bench * 0.5) * 1000, 0, 100);
  const overall = Math.round(0.4 * pnlScore + 0.3 * discipline + 0.3 * insight);
  const grade = overall >= 85 ? 'S' : overall >= 72 ? 'A' : overall >= 58 ? 'B' : overall >= 42 ? 'C' : 'D';

  // -------------------------------------------------------- positions with break-even
  const positions = [];
  for (const p of acc.positions.values()) {
    if (!p.qty) continue;
    const be = breakEvenPrice({ qty: p.qty, costBasis: p.costBasis, broker: acc.broker, cfg: acc.cfg });
    positions.push({ symbol: p.symbol, qty: p.qty, avgPrice: p.priceCost / p.qty, avgCost: p.costBasis / p.qty, breakEven: be.priceMilli / 1000, last: px[p.symbol] / 1000, unrealized: (p.qty * px[p.symbol]) / 1000 - p.costBasis });
  }

  // -------------------------------------------------------- the reveal
  const reveal = sim.stories.map((s) => {
    const st = s.symbol ? sim.stock(s.symbol) : null;
    const r = { id: s.id, type: s.type, truth: s.truth, title_ar: s.title_ar, symbol: s.symbol, stages: s.stages.map((x) => ({ ...x, clock: hhmm(x.t) })) };
    if (s.type === 'pump_dump' && st) {
      const sy = st.syndicate;
      const bought = st.classVol?.syndicate?.buyQty ?? 0;
      r.syndicate = {
        avgBuy: sy.cost / Math.max(1, sy.pos + sy.sold), avgSell: sy.proceeds / Math.max(1, sy.sold),
        profit: sy.proceeds - sy.cost + sy.pos * (px[s.symbol] / 1000), washQty: sy.wash, shareOfVolume: bought / Math.max(1, st.book.stats.volume),
        retailBought: st.classVol?.follower?.buy ?? 0,
      };
    }
    if (s.type === 'real_leak' && st) {
      r.insider = { boughtValue: st.classVol?.insider?.buy ?? 0, boughtQty: st.classVol?.insider?.buyQty ?? 0 };
      r.offerPrice = s.offerPrice;
      const p = acc.positions.get(s.symbol);
      if (p?.qty) r.playerTheoreticalGain = p.qty * s.offerPrice - p.costBasis;
    }
    if (s.type === 'earnings') r.surprise = s.surprise;
    if (s.type === 'scalping' && st?.guru) {
      const g = st.guru;
      r.guru = { boughtQty: g.pos + g.sold, avgBuy: g.cost / Math.max(1, g.pos + g.sold), avgSell: g.proceeds / Math.max(1, g.sold), profit: g.proceeds - g.cost + g.pos * (px[s.symbol] / 1000) };
    }
    return r;
  });

  return {
    date: sim.date, seed: sim.seed, scenario: sim.scenario, broker: acc.broker,
    summary: {
      startCash, equity, net, pnlPct, bench, alpha: pnlPct - bench,
      realized: acc.realizedPnl, unrealized: sim.closingUnrealized ?? acc.unrealized(px),
      fees: acc.feesTotal, feesByKey: { ...acc.fees }, interest: acc.interestPaid, fines: acc.fines, dividends: acc.dividends,
      trades: fills.length, turnover: fills.reduce((s, f) => s + f.value, 0), maxDrawdown: mdd,
      withdrawable: acc.withdrawable(), cash: acc.cash, settleDate: sim.settleDate,
    },
    positions, fills, flags, reveal,
    scores: { pnl: Math.round(pnlScore), discipline: Math.round(discipline), insight: Math.round(insight), overall, grade },
    surveillance: sim.surveillance.notices,
    flows: sim.flowsSummary(),
    classFlows: sim.classFlows,
  };
}

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
