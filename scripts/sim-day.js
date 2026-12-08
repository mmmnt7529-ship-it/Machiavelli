// Run one full simulated day headless and print a market summary.
// usage: node scripts/sim-day.js [seed] [scenario]
import { loadConfig } from './load-config.js';
import { MarketSim } from '../src/engine/market.js';
import { COMPANIES, PRIOR_INDEX_LEVELS } from '../src/content/companies.js';

const seed = process.argv[2] || 'demo';
const scenario = process.argv[3] || 'normal';
const t0 = Date.now();
const sim = new MarketSim({ cfg: loadConfig(), companies: COMPANIES, priorIndexLevels: PRIOR_INDEX_LEVELS, seed, scenario });
sim.runToEnd();
const ms = Date.now() - t0;
console.log(`seed=${seed} scenario=${scenario} date=${sim.date} simulated in ${ms} ms`);
console.log('SYM    ref      open     high     low      close    chg%    volume        value(EGP)   trades');
for (const st of sim.stocks.values()) {
  const b = st.book, s = b.stats, f = (m) => (m == null ? '-' : (m / 1000).toFixed(st.c.price < 1 ? 3 : 2)).padStart(8);
  const chg = ((b.closePrice - b.ref) / b.ref * 100).toFixed(2).padStart(7);
  console.log(`${st.c.symbol}  ${f(b.ref)} ${f(s.open)} ${f(s.high)} ${f(s.low)} ${f(b.closePrice)} ${chg}  ${String(s.volume).padStart(12)} ${s.value.toFixed(0).padStart(14)} ${String(s.trades).padStart(7)}  ${st.suspended ? 'SUSPENDED' : ''} halts=${b.haltsToday}`);
}
for (const [k, i] of Object.entries(sim.indices)) console.log(k.padEnd(8), i.value.toFixed(2), ((i.value / sim.indexPrev[k] - 1) * 100).toFixed(2) + '%');
console.log('breadth', sim.breadth(), 'turnover', (sim.totalTurnover() / 1e6).toFixed(1) + 'm');
console.log('flows', JSON.stringify(sim.flowsSummary(), (k, v) => (typeof v === 'number' ? Math.round(v / 1e3) / 1e3 : v)));
const sy = sim.stock('OBEN').syndicate;
console.log('syndicate OBEN', { pos: sy.pos, cost: Math.round(sy.cost), proceeds: Math.round(sy.proceeds), wash: sy.wash, sold: sy.sold });
console.log('news', sim.feed.news.map((n) => n.clock + ' ' + n.title_ar).join('\n  '));
