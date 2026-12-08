// Machiavelli Bourse — browser front-end. The same engine modules run in Node tests.
import { MarketSim, STEPS_PER_MINUTE, hhmm } from '../src/engine/market.js';
import { COMPANIES, PRIOR_INDEX_LEVELS } from '../src/content/companies.js';
import { SCENARIOS } from '../src/engine/scenario.js';
import { STR, REJECT, ALERTS, FLAGS, GRADES, STORY_TYPES, SURV } from '../src/content/i18n.js';
import { breakEvenPrice, roundTripCostPct } from '../src/engine/fees.js';
import { buildReport } from '../src/engine/report.js';
import { stepTicks, toMilli, priceDecimals } from '../src/engine/price.js';
import { nextTradingDay } from '../src/engine/calendar.js';
import { Phase } from '../src/engine/orderbook.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [1, 5, 20, 60, 300];
const PLATFORM_ICON = { telegram: '✈️', facebook: 'ⓕ', whatsapp: '🟢', chirp: '🐦' };
const STATUS = {
  ar: { PENDING: 'قيد الإرسال', NEW: 'مفتوح', PARTIAL: 'منفذ جزئيًا', FILLED: 'منفذ', CANCELLED: 'ملغي', PARTIAL_CANCELLED: 'منفذ جزئيًا ثم ملغي', EXPIRED: 'انتهت صلاحيته', PARTIAL_EXPIRED: 'منفذ جزئيًا وانتهى', REJECTED: 'مرفوض', WAITING_TRIGGER: 'في انتظار التفعيل', QUEUED_AT_CLOSE: 'ينتظر جلسة الإقفال' },
  en: { PENDING: 'Pending', NEW: 'Open', PARTIAL: 'Partial', FILLED: 'Filled', CANCELLED: 'Cancelled', PARTIAL_CANCELLED: 'Partial, cancelled', EXPIRED: 'Expired', PARTIAL_EXPIRED: 'Partial, expired', REJECTED: 'Rejected', WAITING_TRIGGER: 'Waiting trigger', QUEUED_AT_CLOSE: 'Queued for close' },
};
const ACTIVE = new Set(['NEW', 'PARTIAL', 'WAITING_TRIGGER', 'QUEUED_AT_CLOSE', 'PENDING']);

const S = {
  lang: 'ar', nums: 'ar', cfg: null, sim: null, sel: 'DCBK', speed: 20, playing: false,
  feedTab: 'social', platform: 'all', bottomTab: 'portfolio',
  ticket: { side: 'BUY', type: 'LIMIT', tif: 'DAY' },
  tapes: {}, prevLast: {}, feedCount: -1, chartKey: '', setup: null,
  mode: 'quick', onDone: null, onExit: null, langListeners: [],
};

// ------------------------------------------------------------------ formatting
const t = (k) => STR[S.lang][k] ?? k;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function digits(s) {
  if (S.nums !== 'ar') return s;
  return String(s).replace(/[0-9]/g, (d) => AR_DIGITS[d]).replace(/\./g, '٫').replace(/,/g, '٬');
}
function fmtN(x, d = 0) {
  if (x == null || Number.isNaN(x)) return '—';
  return digits(Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
}
function fmtP(milli) {
  if (milli == null) return '—';
  return fmtN(milli / 1000, priceDecimals(milli, S.cfg));
}
function fmtPct(x, d = 2) { if (x == null || !isFinite(x)) return '—'; return digits((x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%'); }
function fmtBig(x) {
  const a = Math.abs(x);
  // Arabic unit words are wrapped in an RTL isolate (RLI…PDI) so they read correctly inside LTR number cells.
  const u = (n, ar, en) => (S.lang === 'ar' ? `\u2067${n} ${ar}\u2069` : n + en);
  if (a >= 1e9) return u(fmtN(x / 1e9, 2), 'مليار', 'bn');
  if (a >= 1e6) return u(fmtN(x / 1e6, 1), 'مليون', 'm');
  if (a >= 1e3) return u(fmtN(x / 1e3, 0), 'ألف', 'k');
  return fmtN(x, 0);
}
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : 'flat');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fillVars = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const name = (c) => (S.lang === 'ar' ? c.name_ar : c.name_en);

// ------------------------------------------------------------------ boot
let readyResolve;
export const ready = new Promise((r) => { readyResolve = r; });
async function boot() {
  // Resolve relative to this module, not the page, so it works wherever the page is hosted.
  try {
    S.cfg = globalThis.__MB_CFG__ || await (await fetch(new URL('../config/market-rules.json', import.meta.url))).json();
  } catch (e) {
    document.body.insertAdjacentHTML('afterbegin', `<div class="banner">تعذر تحميل إعدادات السوق — حدّث الصفحة · Could not load market rules (${esc(e.message)})</div>`);
    throw e;
  }
  $('exchange-name').textContent = S.cfg.exchange.name_ar + ' · ' + S.cfg.exchange.name_en;
  buildStartModal();
  buildSpeeds();
  bindStatic();
  applyLang();
  requestAnimationFrame(frame);
  readyResolve(S.cfg);
}

function buildStartModal() {
  const sc = $('f-scenario');
  sc.innerHTML = Object.entries(SCENARIOS).map(([k, v]) => `<option value="${k}">${S.lang === 'ar' ? v.label_ar : v.label_en}</option>`).join('');
  const br = $('f-broker');
  br.innerHTML = S.cfg.brokers.map((b) => `<option value="${b.id}">${S.lang === 'ar' ? b.name_ar : b.name_en}</option>`).join('');
  if (!$('f-seed').value) $('f-seed').value = 'day-' + Math.floor(Math.random() * 1e6);
  const note = () => {
    const b = S.cfg.brokers.find((x) => x.id === br.value);
    $('broker-note').innerHTML = `${esc(b.personality_ar)}<br><span class="num">${S.lang === 'ar' ? 'عمولة' : 'Commission'} ${digits((b.commission_rate * 100).toFixed(2))}% · ${S.lang === 'ar' ? 'حد أدنى' : 'min'} ${fmtN(b.commission_min, 2)} · ${b.margin ? t('mgn') + ' ✓' : t('mgn') + ' ✗'} · ${S.lang === 'ar' ? 'وقف خسارة' : 'Stops'} ${b.stop_orders ? '✓' : '✗'}</span>`;
    $('f-margin').disabled = !b.margin;
    if (!b.margin) $('f-margin').checked = false;
  };
  br.onchange = note;
  note();
}

function buildSpeeds() {
  $('speeds').innerHTML = SPEEDS.map((s) => `<button data-s="${s}" class="${s === S.speed ? 'active' : ''}">${digits(s)}×</button>`).join('');
  $('speeds').onclick = (e) => {
    const s = Number(e.target.dataset.s);
    if (!s) return;
    S.speed = s;
    buildSpeeds();
  };
}

function bindStatic() {
  $('btn-start').onclick = startDay;
  $('btn-play').onclick = () => { if (!S.sim || S.sim.done) return; S.playing = !S.playing; $('btn-play').textContent = S.playing ? '❚❚' : '▶'; };
  $('btn-close-day').onclick = () => {
    if (!S.sim || S.sim.done) return;
    S.playing = false;
    let guard = 0;
    const chunk = () => { for (let i = 0; i < 120 && !S.sim.done && guard++ < 5000; i++) S.sim.step(); render(true); if (!S.sim.done) setTimeout(chunk, 0); };
    chunk();
  };
  $('btn-lang').onclick = $('btn-lang-start').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; applyLang(); };
  $('btn-nums').onclick = () => { S.nums = S.nums === 'ar' ? 'en' : 'ar'; applyLang(); };
  $('btn-exit').onclick = exitTerminal;
  $('btn-start-back').onclick = () => { $('start-modal').classList.add('hidden'); S.onExit?.(); };
  $('feed-tabs').onclick = (e) => { const tb = e.target.dataset.tab; if (!tb) return; S.feedTab = tb; S.feedCount = -1; for (const b of $('feed-tabs').children) b.classList.toggle('active', b.dataset.tab === tb); renderFeed(); };
  $('bottom-tabs').onclick = (e) => { const tb = e.target.dataset.tab; if (!tb) return; S.bottomTab = tb; for (const b of $('bottom-tabs').children) b.classList.toggle('active', b.dataset.tab === tb); renderBottom(); };
  $('platform-chips').onclick = (e) => { const p = e.target.dataset.p; if (!p) return; S.platform = p; S.feedCount = -1; renderChips(); renderFeed(); };
  window.addEventListener('resize', () => { S.chartKey = ''; });
  $('mnav').onclick = (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) setView(v); };
  document.addEventListener('click', (e) => {
    const fv = e.target.closest('[data-fav]')?.dataset.fav;
    if (fv) { e.stopPropagation(); favs.has(fv) ? favs.delete(fv) : favs.add(fv); localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); renderWatch(); return; }
    const sym = e.target.closest('[data-sym]')?.dataset.sym;
    if (sym && S.sim) selectSymbol(sym);
  });
}

function applyLang() {
  document.documentElement.lang = S.lang;
  document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  $('btn-nums').textContent = S.nums === 'ar' ? '0123' : '٠١٢٣';
  buildStartModal();
  buildSpeeds();
  renderChips();
  S.feedCount = -1; S.chartKey = '';
  if (S.sim) { buildTicket(); render(true); if (S.sim.done && !$('report-modal').classList.contains('hidden')) showReport(); }
  for (const fn of S.langListeners) fn(S.lang, S.nums);
}

// ------------------------------------------------------------------ API used by the game shell (web/game.js)
export function setLang(lang, nums) { if (lang) S.lang = lang; if (nums) S.nums = nums; applyLang(); }
export function onLang(fn) { S.langListeners.push(fn); }
export function getLang() { return { lang: S.lang, nums: S.nums }; }
export function getCfg() { return S.cfg; }
/** Show the quick single-day setup (the original sandbox). onExit: back to the main menu. */
export function openQuick({ onExit }) {
  S.mode = 'quick'; S.onDone = null; S.onExit = onExit;
  document.body.classList.add('in-terminal');
  $('start-modal').classList.remove('hidden');
}
/**
 * Open the terminal on a prepared session (career mode). onDone(report) fires when the player
 * leaves after the close; onExit() if they leave without a session.
 */
export function openSession(sim, { onDone, title, startPaused = false }) {
  S.mode = 'career'; S.onDone = onDone; S.onExit = null;
  document.body.classList.add('in-terminal');
  attachSim(sim, { scenario: sim.scenario, seed: sim.seed }, title);
  if (startPaused) { S.playing = false; $('btn-play').textContent = '▶'; }
}
/** In-game confirm box (native confirm/alert show the host page's English chrome inside an artifact). */
export function askBox(msg, { ok = null, cancel = null, danger = false } = {}) {
  return new Promise((res) => {
    const ar = S.lang === 'ar';
    const o = document.createElement('div');
    o.className = 'g-overlay mb-ask';
    o.innerHTML = `<div class="g-ov-card"><p class="ask-msg"></p><div class="ask-btns">${cancel === false ? '' : `<button class="gbtn ghost" data-a="0">${cancel || (ar ? 'لأ، رجوع' : 'No, back')}</button>`}<button class="gbtn ${danger ? 'danger' : 'gold'}" data-a="1">${ok || (ar ? 'أيوه' : 'Yes')}</button></div></div>`;
    o.querySelector('.ask-msg').textContent = msg;
    o.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b && e.target !== o) return; o.remove(); res(b ? b.dataset.a === '1' : false); };
    document.body.appendChild(o);
    o.querySelector('[data-a="1"]').focus();
  });
}
export function noteBox(msg) { return askBox(msg, { ok: S.lang === 'ar' ? 'تمام' : 'OK', cancel: false }); }
async function exitTerminal() {
  const sim = S.sim;
  if (S.mode === 'career' && sim && !sim.done) {
    const msg = S.lang === 'ar' ? 'لو مشيت دلوقتي السوق هيكمل من غيرك لحد الإقفال — أوامرك المفتوحة هتفضل في السوق. تمشي؟' : 'If you leave now the market keeps trading until the close — your open orders stay live. Leave?';
    if (!(await askBox(msg, { ok: S.lang === 'ar' ? 'أمشي' : 'Leave', cancel: S.lang === 'ar' ? 'أكمّل الجلسة' : 'Stay' }))) return;
    S.playing = false;
    let guard = 0;
    const chunk = () => { for (let i = 0; i < 200 && !sim.done && guard++ < 6000; i++) sim.step(); if (!sim.done) setTimeout(chunk, 0); else render(true); };
    chunk();
    return;
  }
  if (S.mode === 'career' && sim?.done) { finishCareerSession(); return; }
  S.playing = false;
  S.sim = null;
  document.body.classList.remove('in-terminal');
  $('report-modal').classList.add('hidden');
  S.onExit?.();
}
function finishCareerSession() {
  const done = S.onDone;
  S.onDone = null;
  S.playing = false;
  $('report-modal').classList.add('hidden');
  document.body.classList.remove('in-terminal');
  const sim = S.sim;
  S.sim = null;
  done?.(sim);
}

function startDay() {
  const setup = {
    scenario: $('f-scenario').value, brokerId: $('f-broker').value, startCash: Number($('f-cash').value) || 250000,
    seed: $('f-seed').value || 'day', useMargin: $('f-margin').checked,
  };
  S.setup = setup;
  const today = new Date().toISOString().slice(0, 10);
  const date = nextTradingDay(today, S.cfg, true);
  attachSim(new MarketSim({ cfg: S.cfg, companies: COMPANIES, priorIndexLevels: PRIOR_INDEX_LEVELS, date, ...setup }), setup);
}

function attachSim(sim, setup, title) {
  S.setup = setup;
  S.sim = sim;
  const date = sim.date;
  if (!sim.stocks.has(S.sel)) S.sel = sim.companies[0].symbol;
  S.tapes = {}; S.prevLast = {}; S.feedCount = -1; S.chartKey = '';
  for (const st of S.sim.stocks.values()) {
    S.tapes[st.c.symbol] = [];
    st.book.onTrade((tr) => { const a = S.tapes[tr.symbol]; a.push(tr); if (a.length > 80) a.shift(); });
  }
  S.sim.on(onSimEvent);
  $('start-modal').classList.add('hidden');
  $('report-modal').classList.add('hidden');
  S.playing = true;
  $('btn-play').textContent = '❚❚';
  selectSymbol(S.sel, false);
  if (isMobile()) setView('stock');
  buildTicket();
  render(true);
  toast(title || (S.lang === 'ar' ? `📅 جلسة ${digits(date)} — ${SCENARIOS[setup.scenario].label_ar}` : `📅 Session ${date} — ${SCENARIOS[setup.scenario].label_en}`), 'ok');
}

const sfxEvent = (k) => window.dispatchEvent(new CustomEvent('mb-sfx', { detail: k }));
function onSimEvent(type, p) {
  if (type === 'fill') sfxEvent(p.side === 'BUY' ? 'buy' : 'sell');
  else if (type === 'reject') sfxEvent('error');
  else if (type === 'post' || type === 'news') sfxEvent('feed');
  if (type === 'fill') {
    const c = S.sim.stock(p.symbol).c;
    toast(`${p.side === 'BUY' ? '🟢 ' + t('buy') : '🔴 ' + t('sell')} ${fmtN(p.qty)} ${c.symbol} @ ${fmtP(p.price)} — ${t('est_fees')}: ${fmtN(p.fees.total, 2)}`, 'ok');
  } else if (type === 'reject') {
    const r = REJECT[p.reason];
    const msg = r ? r[S.lang] : p.reason;
    $('ticket-err') && ($('ticket-err').textContent = msg);
    toast('✋ ' + msg, 'error');
  } else if (type === 'alert') {
    const a = ALERTS[p.key];
    if (a) toast(fillVars(a[S.lang], { ...p, symbol: p.symbol || '', qty: fmtN(p.qty || 0) }), p.level === 'error' ? 'error' : p.level === 'warn' ? 'warn' : 'ok');
  } else if (type === 'news') {
    if (p.official || p.key === 'tax_shock' || p.key === 'gulf_deal') toast('📰 ' + (S.lang === 'ar' ? p.title_ar : p.title_en), p.key?.startsWith('market_') ? 'error' : 'warn');
  } else if (type === 'post') {
    if (p.persona.followers > 50000 || p.persona.role === 'family_tipster') toast(`${p.persona.avatar} ${p.persona.name}: ${p.text.slice(0, 70)}…`, 'warn');
  } else if (type === 'close') {
    S.playing = false;
    $('btn-play').textContent = '▶';
    render(true);
    setTimeout(showReport, 600);
  }
}

// ------------------------------------------------------------------ loop
let acc = 0, lastTs = performance.now(), lastRender = 0;
function frame(ts) {
  const dt = Math.min(0.25, (ts - lastTs) / 1000);
  lastTs = ts;
  if (S.sim && S.playing && !S.sim.done) {
    acc += (dt * S.speed * STEPS_PER_MINUTE) / 60;
    let n = Math.min(Math.floor(acc), 60);
    acc -= n;
    while (n-- > 0 && S.sim.step());
  }
  if (S.sim && ts - lastRender > 140) { lastRender = ts; render(); }
  requestAnimationFrame(frame);
}

function render(force = false) {
  if (!S.sim) return;
  renderTop();
  renderWatch();
  renderMarketStats();
  renderStockHead();
  renderChart(force);
  renderBook();
  renderTape();
  renderTicketPreview();
  renderFeed();
  renderBalances();
  renderBottom();
}

// ------------------------------------------------------------------ top bar
function renderTop() {
  const sim = S.sim;
  $('clock').textContent = digits(sim.clock());
  if (S.lastPhase !== sim.phase) { if ((S.lastPhase && sim.phase === 'CONTINUOUS') || sim.phase === 'CLOSED') sfxEvent('bell'); S.lastPhase = sim.phase; }
  const ph = $('phase');
  ph.textContent = t('phase_' + sim.phase) + (sim.times.ramadan ? (S.lang === 'ar' ? ' · رمضان' : ' · Ramadan') : '');
  ph.classList.toggle('halt', sim.phase === 'MARKET_HALT');
  $('indices').innerHTML = Object.entries(sim.indices).map(([k, idx]) => {
    const ch = idx.value / sim.indexPrev[k] - 1;
    return `<div class="idx" title="${esc(idx.label_ar)}"><div class="n">${k}</div><div class="v num ${cls(ch)}">${fmtN(idx.value, 2)} <small>${fmtPct(ch)}</small></div></div>`;
  }).join('');
  const b = $('banner');
  if (sim.phase === 'MARKET_HALT') {
    b.className = 'banner';
    b.textContent = S.lang === 'ar'
      ? (sim.closedForDay ? '⛔ إيقاف التداول حتى نهاية الجلسة — كوابح السوق (المستوى الثاني)' : `⛔ إيقاف السوق بالكامل — يستأنف ${digits(hhmm(sim.marketHalt.until))}`)
      : (sim.closedForDay ? '⛔ Trading halted for the rest of the day (circuit breaker level 2)' : `⛔ Market-wide halt — resumes ${hhmm(sim.marketHalt.until)}`);
  } else if (sim.outage && sim.now < sim.outage.until) {
    b.className = 'banner warn';
    b.textContent = fillVars(ALERTS.BROKER_OUTAGE[S.lang], { until: digits(hhmm(sim.outage.until)) });
  } else b.className = 'banner hidden';
}

// ------------------------------------------------------------------ watchlist
const FAV_KEY = 'mb.favs';
const favs = new Set((() => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } })());
const W = { tab: null, q: '', sector: '' };
function watchBar() {
  if ($('w-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'w-bar'; bar.className = 'w-bar';
  bar.innerHTML = `<input id="w-q" type="search" autocomplete="off"><select id="w-sec"></select><div id="w-tabs" class="w-tabs"></div>`;
  $('watch').before(bar);
  $('w-q').oninput = (e) => { W.q = e.target.value.trim().toLowerCase(); renderWatch(); };
  $('w-sec').onchange = (e) => { W.sector = e.target.value; renderWatch(); };
  $('w-tabs').onclick = (e) => { const b = e.target.closest('[data-wt]'); if (b) { W.tab = b.dataset.wt; renderWatch(); } };
}
function renderWatch() {
  const sim = S.sim;
  watchBar();
  const ar = S.lang === 'ar';
  const all = [...sim.stocks.values()];
  const big = all.length > 60;
  if (!W.tab) W.tab = big ? 'active' : 'all';
  const tabs = [['mine', ar ? '⭐ بتاعتي' : '⭐ Mine'], ['active', ar ? '🔥 الأنشط' : '🔥 Active'], ['up', ar ? '▲ رابحة' : '▲ Gainers'], ['down', ar ? '▼ خاسرة' : '▼ Losers'], ['all', ar ? 'الكل' : 'All']];
  $('w-tabs').innerHTML = tabs.map(([k, l]) => `<button class="${W.tab === k ? 'on' : ''}" data-wt="${k}">${l}</button>`).join('');
  $('w-q').placeholder = ar ? `🔎 ابحث في ${fmtN(all.length)} سهم (رمز، اسم، لون…)` : `🔎 Search ${all.length} stocks`;
  const secs = [...new Set(all.map((st) => st.c.sector))];
  if ($('w-sec').options.length !== secs.length + 1) $('w-sec').innerHTML = `<option value="">${ar ? 'كل القطاعات' : 'All sectors'}</option>` + secs.map((x) => `<option value="${x}">${esc(all.find((st) => st.c.sector === x).c.sector_ar || x)}</option>`).join('');
  const held = new Set(sim.account ? [...sim.account.positions.values()].filter((p) => p.qty > 0).map((p) => p.symbol) : []);
  const chg = (st) => { const b = st.book; return ((b.closePrice ?? b.lastOrRef()) - b.ref) / b.ref; };
  let list = all.filter((st) => {
    const c = st.c;
    if (W.sector && c.sector !== W.sector) return false;
    if (W.q) return (c.symbol + ' ' + c.name_ar + ' ' + c.name_en + ' ' + (c.nick_ar || '')).toLowerCase().includes(W.q);
    if (W.tab === 'mine') return held.has(c.symbol) || favs.has(c.symbol) || c.symbol === S.sel;
    return true;
  });
  if (W.tab === 'active') list.sort((a, b) => b.book.stats.value - a.book.stats.value || (b.c.liquidity || 0) - (a.c.liquidity || 0));
  if (W.tab === 'up') list.sort((a, b) => chg(b) - chg(a));
  if (W.tab === 'down') list.sort((a, b) => chg(a) - chg(b));
  const total = list.length;
  list = list.slice(0, 60);
  const rows = [`<tr><th>${t('symbol')}</th><th>${t('last')}</th><th>${t('chg')}</th><th>${t('value')}</th></tr>`];
  for (const st of list) {
    const b = st.book, c = st.c;
    const last = b.closePrice ?? b.lastOrRef();
    const ch = (last - b.ref) / b.ref;
    const prev = S.prevLast[c.symbol];
    const flash = prev != null && prev !== last ? (last > prev ? 'flash-up' : 'flash-down') : '';
    S.prevLast[c.symbol] = last;
    const badges = [
      c.t0 ? `<span class="badge t0">${t('t0')}</span>` : '',
      c.margin ? `<span class="badge mg">${t('mgn')}</span>` : '',
      last >= b.band.upper ? `<span class="badge lu">LU</span>` : '',
      last <= b.band.lower ? `<span class="badge ld">LD</span>` : '',
      b.phase === Phase.HALTED ? `<span class="badge halt">${t('bphase_HALTED')}</span>` : '',
      b.phase === Phase.SUSPENDED ? `<span class="badge halt">${t('bphase_SUSPENDED')}</span>` : '',
    ].join('');
    rows.push(`<tr data-sym="${c.symbol}" class="${c.symbol === S.sel ? 'sel' : ''} ${flash}">
      <td><button class="fav ${favs.has(c.symbol) ? 'on' : ''}" data-fav="${c.symbol}">${favs.has(c.symbol) ? '★' : '☆'}</button>${c.color ? `<i class="cdot" style="background:${c.color}"></i>` : ''}<span class="sym">${c.symbol}</span>${held.has(c.symbol) ? '<span class="badge held">💼</span>' : ''}${badges}<span class="nm">${esc(name(c))}${c.nick_ar && ar ? ` · ${esc(c.nick_ar)}` : ''}</span></td>
      <td class="num">${fmtP(last)}</td>
      <td class="num"><span class="chgcell ${cls(ch)}">${fmtPct(ch)}</span></td>
      <td class="num muted">${fmtBig(b.stats.value)}</td></tr>`);
  }
  if (total > list.length) rows.push(`<tr class="more"><td colspan="4" class="muted">${ar ? `+ ${fmtN(total - list.length)} سهم تاني — استخدم البحث أو القطاع` : `+ ${total - list.length} more — search or filter`}</td></tr>`);
  if (!list.length) rows.push(`<tr><td colspan="4" class="muted">${ar ? 'مفيش أسهم هنا. دوس ☆ جنب أي سهم عشان يتضاف لـ "بتاعتي".' : 'Nothing here. Tap ☆ to add stocks to Mine.'}</td></tr>`);
  $('watch').innerHTML = rows.join('');
}

function renderMarketStats() {
  const sim = S.sim;
  const br = sim.breadth();
  $('turnover').textContent = `${t('turnover')}: ${fmtBig(sim.totalTurnover())}`;
  $('breadth').innerHTML = [['up', br.up, 'adv'], ['down', br.down, 'dec'], ['flat', br.flat, 'unch'], ['up', br.limitUp, 'lu'], ['down', br.limitDown, 'ld']]
    .map(([c, v, k]) => `<div><b class="num ${c}">${fmtN(v)}</b><span>${t(k)}</span></div>`).join('');
  const f = sim.flowsSummary();
  const rows = [['egyptians', f.EG], ['arabs', f.AR], ['foreigners', f.FR], ['individuals', f.IND], ['institutions', f.INST]];
  const max = Math.max(1, ...rows.map(([, x]) => Math.max(x.buy, x.sell)));
  $('flows').innerHTML = rows.map(([k, x]) => {
    const bw = (x.buy / max) * 50, sw = (x.sell / max) * 50;
    const side = S.lang === 'ar' ? ['right', 'left'] : ['left', 'right'];
    return `<div class="flowrow"><span>${t(k)}</span>
      <div class="flowbar"><i style="${side[0]}:50%;width:${bw}%;background:var(--up)"></i><i style="${side[1]}:50%;width:${sw}%;background:var(--down)"></i></div>
      <span class="num ${cls(x.net)}">${x.net >= 0 ? '+' : ''}${fmtBig(x.net)}</span></div>`;
  }).join('');
}

// ------------------------------------------------------------------ stock detail
const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
function setView(v) {
  document.body.dataset.v = v;
  for (const b of $('mnav').children) b.classList.toggle('on', b.dataset.v === v);
  S.chartKey = ''; S.feedCount = -1;
  window.scrollTo(0, 0);
  if (S.sim) render(true);
}

function selectSymbol(sym, fromUser = true) {
  if (fromUser && isMobile() && document.body.dataset.v === 'watch') setView('stock');
  S.sel = sym;
  S.chartKey = '';
  const st = S.sim.stock(sym);
  S.ticket.price = (st.book.lastOrRef() / 1000).toFixed(priceDecimals(st.book.lastOrRef(), S.cfg));
  buildTicket();
  render(true);
}

function renderStockHead() {
  const st = S.sim.stock(S.sel), b = st.book, c = st.c, s = b.stats;
  const last = b.closePrice ?? b.lastOrRef();
  const ch = (last - b.ref) / b.ref;
  const vwap = b.vwap();
  const f = c.fundamentals;
  const pe = f.eps > 0 ? (last / 1000 / f.eps) : null;
  let phaseNote = '';
  if (b.phase === Phase.PRE_OPEN) {
    const ind = b.indicative();
    phaseNote = `<span class="badge halt">${t('indicative')}: ${ind.price ? fmtP(ind.price) : '—'} · ${fmtN(ind.volume)}</span>`;
  } else if (b.phase === Phase.HALTED) phaseNote = `<span class="badge halt">${t('bphase_HALTED')}${b.haltUntil ? ' → ' + digits(hhmm(b.haltUntil)) : ''}</span>`;
  else if (b.phase === Phase.SUSPENDED) phaseNote = `<span class="badge halt">${t('bphase_SUSPENDED')}</span>`;
  $('stock-head').innerHTML = `
    <div><div class="sh-name">${c.symbol} <small>${esc(name(c))} · ${esc(S.lang === 'ar' ? c.sector_ar : c.sector)}</small></div>
      <div>${c.t0 ? `<span class="badge t0">${t('t0')}</span>` : ''}${c.margin ? `<span class="badge mg">${t('mgn')}</span>` : ''}${c.tags.includes('SHARIAH') ? `<span class="badge">${t('shariah')}</span>` : ''}<span class="badge">${c.tags.filter((x) => x !== 'SHARIAH').join(' ')}</span> ${phaseNote}</div></div>
    <div class="sh-stats">
      <span>${S.lang === 'ar' ? 'فتح' : 'Open'}</span><b class="num">${fmtP(s.open)}</b>
      <span>${S.lang === 'ar' ? 'أعلى' : 'High'}</span><b class="num">${fmtP(s.high)}</b>
      <span>${S.lang === 'ar' ? 'أدنى' : 'Low'}</span><b class="num">${fmtP(s.low)}</b>
      <span>VWAP</span><b class="num">${vwap ? fmtP(Math.round(vwap)) : '—'}</b>
      <span>${t('ref')}</span><b class="num">${fmtP(b.ref)}</b>
      <span>${t('vol')}</span><b class="num">${fmtBig(s.volume)}</b>
      <span>${t('upper')}</span><b class="num up">${fmtP(b.band.upper)}</b>
      <span>${t('lower')}</span><b class="num down">${fmtP(b.band.lower)}</b>
      <span>${S.lang === 'ar' ? 'صفقات' : 'Trades'}</span><b class="num">${fmtN(s.trades)}</b>
      <span>${t('value')}</span><b class="num">${fmtBig(s.value)}</b>
      <span>${S.lang === 'ar' ? 'رأس المال السوقي' : 'Mkt cap'}</span><b class="num">${fmtBig((last / 1000) * c.shares)}</b>
      <span>${S.lang === 'ar' ? 'التداول الحر' : 'Free float'}</span><b class="num">${fmtN(c.freeFloat * 100)}%</b>
    </div>
    <div style="text-align:end"><div class="sh-price num ${cls(ch)}">${fmtP(last)}</div><div class="num ${cls(ch)}">${fmtPct(ch)}</div></div>
    <div class="sh-fund"><span>${t('fundamentals')}:</span>
      <span>${t('eps')} <b class="num">${fmtN(f.eps, 2)}</b></span><span>${t('pe')} <b class="num">${pe ? fmtN(pe, 1) : (S.lang === 'ar' ? 'خسارة' : 'n/m')}</b></span>
      <span>${t('bvps')} <b class="num">${fmtN(f.bvps, 2)}</b></span><span>${t('dps')} <b class="num">${fmtN(f.dps, 2)}</b></span>
      <span>${t('usd_rev')} <b class="num">${fmtN(f.revenueUsdPct * 100)}%</b></span><span>${t('debt')} <b class="num">${f.netDebtToEquity == null ? '—' : fmtN(f.netDebtToEquity, 1)}</b></span>
      <span>${esc(S.lang === 'ar' ? c.desc_ar : '')}</span></div>`;
}

function renderChart(force) {
  const st = S.sim.stock(S.sel), b = st.book;
  const bars = [...b.bars.values()];
  const key = `${S.sel}|${bars.length}|${b.stats.last}|${S.sim.playerFills.length}|${S.nums}`;
  if (!force && key === S.chartKey) return;
  S.chartKey = key;
  const cv = $('chart');
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  const T = S.sim.times;
  const padL = 8, padR = 62, padT = 10, volH = H * 0.18, padB = 18;
  const x0 = T.preOpen, x1 = T.closeEnd;
  const X = (tm) => padL + ((tm - x0) / (x1 - x0)) * (W - padL - padR);
  let lo = b.ref * 0.985, hi = b.ref * 1.015;
  for (const k of bars) { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const priceH = H - padT - padB - volH;
  const Y = (p) => padT + (1 - (p - lo) / (hi - lo)) * priceH;
  // grid
  g.strokeStyle = '#1b222c'; g.lineWidth = 1; g.font = '10px JetBrains Mono, monospace'; g.fillStyle = '#8892a0';
  for (let i = 0; i <= 5; i++) {
    const p = lo + ((hi - lo) * i) / 5, y = Y(p);
    g.beginPath(); g.moveTo(padL, y); g.lineTo(W - padR, y); g.stroke();
    g.fillText(digits((p / 1000).toFixed(priceDecimals(p, S.cfg))), W - padR + 4, y + 3);
  }
  for (const hm of [600, 660, 720, 780, 840]) {
    const x = X(hm); g.beginPath(); g.moveTo(x, padT); g.lineTo(x, H - padB); g.stroke();
    g.fillText(digits(hhmm(hm)), x - 14, H - 4);
  }
  // session shading (pre-open & closing)
  g.fillStyle = 'rgba(201,164,92,0.05)';
  g.fillRect(X(T.preOpen), padT, X(T.open) - X(T.preOpen), H - padT - padB);
  g.fillRect(X(T.continuousEnd), padT, X(T.closeEnd) - X(T.continuousEnd), H - padT - padB);
  // ref + band lines
  const hline = (p, color, dash) => { if (p < lo || p > hi) return; g.strokeStyle = color; g.setLineDash(dash); g.beginPath(); g.moveTo(padL, Y(p)); g.lineTo(W - padR, Y(p)); g.stroke(); g.setLineDash([]); };
  hline(b.ref, '#8892a0', [4, 4]);
  hline(b.band.upper, '#1fc77e', [2, 3]);
  hline(b.band.lower, '#f2506b', [2, 3]);
  if (b.closePrice) hline(b.closePrice, '#c9a45c', [6, 2]);
  // volume
  const maxV = Math.max(1, ...bars.map((k) => k.v));
  const bw = Math.max(1, (W - padL - padR) / (x1 - x0) - 0.6);
  for (const k of bars) {
    const h = (k.v / maxV) * (volH - 4);
    g.fillStyle = k.c >= k.o ? 'rgba(31,199,126,0.35)' : 'rgba(242,80,107,0.35)';
    g.fillRect(X(k.t), H - padB - h, bw, h);
  }
  // candles
  for (const k of bars) {
    const up = k.c >= k.o;
    g.strokeStyle = g.fillStyle = up ? '#1fc77e' : '#f2506b';
    const x = X(k.t) + bw / 2;
    g.beginPath(); g.moveTo(x, Y(k.h)); g.lineTo(x, Y(k.l)); g.stroke();
    const yo = Y(k.o), yc = Y(k.c);
    g.fillRect(X(k.t), Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo)));
  }
  // VWAP
  let cv1 = 0, cv2 = 0, first = true;
  g.strokeStyle = '#4ea3ff'; g.lineWidth = 1.3; g.beginPath();
  for (const k of bars) { cv1 += k.val; cv2 += k.v; const vw = (cv1 / cv2) * 1000; const x = X(k.t) + bw / 2; if (first) { g.moveTo(x, Y(vw)); first = false; } else g.lineTo(x, Y(vw)); }
  g.stroke(); g.lineWidth = 1;
  // player fills
  for (const f of S.sim.playerFills.filter((x) => x.symbol === S.sel)) {
    const x = X(f.time), y = Y(f.price);
    g.fillStyle = f.side === 'BUY' ? '#1fc77e' : '#f2506b';
    g.beginPath();
    if (f.side === 'BUY') { g.moveTo(x, y + 4); g.lineTo(x - 5, y + 12); g.lineTo(x + 5, y + 12); }
    else { g.moveTo(x, y - 4); g.lineTo(x - 5, y - 12); g.lineTo(x + 5, y - 12); }
    g.fill();
  }
  // story stage markers (only those already public: posts/news on this stock)
  g.fillStyle = '#c9a45c';
  for (const p of S.sim.feed.posts.filter((x) => x.symbol === S.sel)) g.fillText('💬', X(p.time) - 5, padT + 10);
  for (const n of S.sim.feed.news.filter((x) => x.symbol === S.sel)) g.fillText('📰', X(n.time) - 5, padT + 22);
  // now line
  g.strokeStyle = 'rgba(201,164,92,0.5)'; g.beginPath(); g.moveTo(X(S.sim.now), padT); g.lineTo(X(S.sim.now), H - padB); g.stroke();
}

function renderBook() {
  const st = S.sim.stock(S.sel), b = st.book;
  const d = b.depth(7);
  const mine = new Set([...b.index.values()].filter((o) => o.owner === 'PLAYER').map((o) => o.side + o.price));
  const maxQ = Math.max(1, ...d.bids.map((l) => l.qty), ...d.asks.map((l) => l.qty));
  const lvl = (l, side) => `<div class="lvl ${side === 'BUY' ? 'bid' : 'ask'} ${mine.has(side + l.price) ? 'mine' : ''}" data-price="${l.price}">
      <i class="bar" style="width:${(l.qty / maxQ) * 100}%;${side === 'BUY' ? (S.lang === 'ar' ? 'right:0' : 'left:0') : (S.lang === 'ar' ? 'right:0' : 'left:0')}"></i>
      <span class="num muted">${fmtN(l.count)}</span><span class="num">${fmtN(l.qty)}</span><span class="num p">${fmtP(l.price)}</span></div>`;
  const hdr = `<div class="lvl hdr"><span>${t('orders_n')}</span><span>${t('qty')}</span><span>${t('price')}</span></div>`;
  $('book').innerHTML = `<div class="side">${hdr}${d.bids.map((l) => lvl(l, 'BUY')).join('') || '<div class="muted">—</div>'}</div>
    <div class="side">${hdr}${d.asks.map((l) => lvl(l, 'SELL')).join('') || '<div class="muted">—</div>'}</div>`;
  $('book').onclick = (e) => { const p = e.target.closest('[data-price]')?.dataset.price; if (p) { const inp = $('tk-price'); if (inp) { inp.value = (p / 1000).toFixed(priceDecimals(+p, S.cfg)); S.ticket.price = inp.value; renderTicketPreview(); } } };
  let note = '';
  if (b.isLockedUp()) note = `${t('locked_up')} — ${fmtN(b.totalQty('BUY'))}`;
  else if (b.isLockedDown()) note = `${t('locked_down')} — ${fmtN(b.totalQty('SELL'))}`;
  $('book-note').textContent = note;
}

function renderTape() {
  const tape = S.tapes[S.sel] || [];
  const avg = tape.length ? tape.reduce((s, x) => s + x.qty, 0) / tape.length : 0;
  $('tape').innerHTML = tape.slice(-40).reverse().map((x) => `<div class="tr ${x.qty > avg * 4 ? 'big' : ''}">
    <span class="num muted">${digits(fmtClock(x.time))}</span><span class="num ${x.aggressor === 'BUY' ? 'up' : x.aggressor === 'SELL' ? 'down' : ''}">${fmtP(x.price)}</span><span class="num">${fmtN(x.qty)}</span></div>`).join('');
}
function fmtClock(tm) { const m = Math.floor(tm); const s = Math.round((tm - m) * 60); return `${hhmm(m)}:${String(s).padStart(2, '0')}`; }

// ------------------------------------------------------------------ order ticket
function buildTicket() {
  const tk = S.ticket;
  const st = S.sim.stock(S.sel);
  const types = ['LIMIT', 'MARKET', 'STOP', 'STOP_LIMIT', 'AT_CLOSE'];
  const needsPrice = tk.type === 'LIMIT' || tk.type === 'STOP_LIMIT';
  const needsStop = tk.type === 'STOP' || tk.type === 'STOP_LIMIT';
  $('ticket').innerHTML = `
    <div class="panel-h">${t('ticket')} · <span class="num">${st.c.symbol}</span></div>
    <div class="sides"><button class="b ${tk.side === 'BUY' ? 'on' : ''}" data-side="BUY">${t('buy')}</button><button class="s ${tk.side === 'SELL' ? 'on' : ''}" data-side="SELL">${t('sell')}</button></div>
    <label>${S.lang === 'ar' ? 'نوع الأمر' : 'Type'}<select id="tk-type">${types.map((x) => `<option value="${x}" ${x === tk.type ? 'selected' : ''}>${t('type_' + x)}</option>`).join('')}</select></label>
    ${needsStop ? `<label>${t('stop_price')}<div class="stepper"><button data-step="stop:-1">−</button><input id="tk-stop" class="num" value="${tk.stop ?? ''}" /><button data-step="stop:1">+</button></div></label>` : ''}
    ${needsPrice ? `<label>${t('price')}<div class="stepper"><button data-step="price:-1">−</button><input id="tk-price" class="num" value="${tk.price ?? ''}" /><button data-step="price:1">+</button></div></label>` : ''}
    <label>${t('qty')}<input id="tk-qty" class="num" type="number" min="1" value="${tk.qty ?? ''}" /></label>
    <div class="pcts"><button data-pct="0.25">${digits("25%")}</button><button data-pct="0.5">${digits("50%")}</button><button data-pct="0.75">${digits("75%")}</button><button data-pct="1">${digits("100%")}</button></div>
    <label>${t('tif')}<select id="tk-tif"><option value="DAY" ${tk.tif === 'DAY' ? 'selected' : ''}>${t('tif_DAY')}</option><option value="GTC" ${tk.tif === 'GTC' ? 'selected' : ''}>${t('tif_GTC')}</option></select></label>
    <div class="preview" id="tk-preview"></div>
    <button class="btn wide ${tk.side === 'BUY' ? 'buy' : 'sell'}" id="tk-send">${t('send')} — ${t(tk.side === 'BUY' ? 'buy' : 'sell')}</button>
    <div class="err" id="ticket-err"></div>`;
  const tkEl = $('ticket');
  tkEl.onclick = (e) => {
    const side = e.target.dataset.side;
    if (side) { tk.side = side; buildTicket(); return; }
    const step = e.target.dataset.step;
    if (step) {
      const [field, dir] = step.split(':');
      const inp = $(field === 'price' ? 'tk-price' : 'tk-stop');
      const cur = toMilli(Number(inp.value) || st.book.lastOrRef() / 1000);
      const nv = stepTicks(cur, Number(dir), S.cfg);
      inp.value = (nv / 1000).toFixed(priceDecimals(nv, S.cfg));
      tk[field] = inp.value;
      renderTicketPreview();
      return;
    }
    const pct = e.target.dataset.pct;
    if (pct) { quickQty(Number(pct)); return; }
    if (e.target.id === 'tk-send') sendOrder();
  };
  $('tk-type').onchange = (e) => { tk.type = e.target.value; buildTicket(); };
  $('tk-tif').onchange = (e) => { tk.tif = e.target.value; };
  for (const id of ['tk-price', 'tk-stop', 'tk-qty']) {
    const el = $(id);
    if (el) el.oninput = () => { tk[id === 'tk-price' ? 'price' : id === 'tk-stop' ? 'stop' : 'qty'] = el.value; renderTicketPreview(); };
  }
  renderTicketPreview();
}

function ticketPriceMilli() {
  const tk = S.ticket, b = S.sim.stock(S.sel).book;
  if (tk.type === 'LIMIT' || tk.type === 'STOP_LIMIT') return toMilli(Number(tk.price) || 0);
  if (tk.type === 'STOP') return toMilli(Number(tk.stop) || 0);
  if (tk.type === 'AT_CLOSE') return b.closePrice ?? b.lastOrRef();
  return tk.side === 'BUY' ? (b.bestAsk() ?? b.lastOrRef()) : (b.bestBid() ?? b.lastOrRef());
}

function quickQty(pct) {
  const sim = S.sim, st = sim.stock(S.sel), acc = sim.account;
  let q = 0;
  if (S.ticket.side === 'BUY') {
    const p = S.ticket.type === 'MARKET' ? st.book.band.upper : ticketPriceMilli();
    if (!p) return;
    const bp = acc.buyingPower(sim.prices(), st.c.margin) * pct;
    q = Math.floor((bp * 1000) / p);
    while (q > 0 && acc.estimateBuyCost(p, q) > bp) q = Math.floor(q * 0.998) - 1;
  } else q = Math.floor(acc.sellableQty(S.sel, st.c.t0) * pct);
  S.ticket.qty = Math.max(0, q);
  $('tk-qty').value = S.ticket.qty;
  renderTicketPreview();
}

function renderTicketPreview() {
  const el = $('tk-preview');
  if (!el || !S.sim) return;
  S.feesOpen = !!window.__feesOpen;
  const sim = S.sim, st = sim.stock(S.sel), acc = sim.account, tk = S.ticket;
  const p = ticketPriceMilli();
  const q = Math.floor(Number(tk.qty) || 0);
  const value = (p * q) / 1000;
  const fees = q && p ? sim.previewFees(S.sel, tk.side, p / 1000, q) : { total: 0, lines: [] };
  const bp = acc.buyingPower(sim.prices(), st.c.margin);
  const sellable = acc.sellableQty(S.sel, st.c.t0);
  const pos = acc.positions.get(S.sel);
  let be = null;
  if (tk.side === 'BUY' && q && p) {
    const basis = (pos?.costBasis || 0) + value + fees.total;
    be = breakEvenPrice({ qty: (pos?.qty || 0) + q, costBasis: basis, broker: acc.broker, cfg: S.cfg });
  } else if (pos?.qty) be = breakEvenPrice({ qty: pos.qty, costBasis: pos.costBasis, broker: acc.broker, cfg: S.cfg });
  const rt = roundTripCostPct({ value: Math.max(value, 1000), broker: acc.broker, cfg: S.cfg });
  const feeRows = fees.lines.map((l) => `<span class="k">· ${esc(S.lang === 'ar' ? l.label_ar : l.label_en)}</span><span class="num">${fmtN(l.amount, 2)}</span>`).join('');
  el.innerHTML = `
    <span class="k">${t('est_value')}</span><span class="num">${fmtN(value, 2)}</span>
    <span class="k">${t('est_fees')}</span><span class="num">${fmtN(fees.total, 2)}</span>
    <details ${S.feesOpen ? 'open' : ''} ontoggle="window.__feesOpen=this.open"><summary>${S.lang === 'ar' ? 'تفصيل المصاريف بند بند' : 'Line-by-line fees'}</summary><div class="fees">${feeRows}</div></details>
    <span class="sep"></span>
    <span class="k">${t('est_total')}</span><b class="num">${fmtN(tk.side === 'BUY' ? value + fees.total : value - fees.total, 2)}</b>
    <span class="k">${tk.side === 'BUY' ? (S.lang === 'ar' ? 'القوة الشرائية' : 'Buying power') : t('sellable')}</span><span class="num">${tk.side === 'BUY' ? fmtN(bp, 2) : fmtN(sellable)}</span>
    <span class="k">${t('breakeven')}</span><span class="num">${be ? fmtP(be.priceMilli) : '—'}</span>
    <span class="k">${t('roundtrip')}</span><span class="num">${digits((rt * 100).toFixed(3))}%</span>
    ${!st.c.t0 && tk.side === 'BUY' ? `<span class="k" style="grid-column:1/-1;color:var(--warn)">${S.lang === 'ar' ? '⚠️ السهم مش T+0: اللي هتشتريه النهارده مش هتقدر تبيعه غير الجلسة الجاية' : '⚠️ Not T+0: shares bought today can only be sold next session'}</span>` : ''}`;
}

function sendOrder() {
  const tk = S.ticket;
  $('ticket-err').textContent = '';
  const res = S.sim.placeOrder({ symbol: S.sel, side: tk.side, type: tk.type, price: tk.price, stopPrice: tk.stop, qty: tk.qty, tif: tk.tif });
  if (res.ok) toast(`📨 ${t(tk.side === 'BUY' ? 'buy' : 'sell')} ${fmtN(Number(tk.qty))} ${S.sel} — ${t('type_' + tk.type)}`, 'ok');
  render(true);
}

// ------------------------------------------------------------------ feed
function renderChips() {
  const ps = ['all', 'telegram', 'facebook', 'whatsapp', 'chirp'];
  const lbl = { all: S.lang === 'ar' ? 'الكل' : 'All', telegram: 'Telegram', facebook: 'Facebook', whatsapp: 'WhatsApp', chirp: 'Chirp' };
  $('platform-chips').innerHTML = S.feedTab === 'social' ? ps.map((p) => `<button class="chip ${S.platform === p ? 'on' : ''}" data-p="${p}">${PLATFORM_ICON[p] || ''} ${lbl[p]}</button>`).join('') : '';
}
function renderFeed() {
  if (!S.sim) return;
  const items = S.feedTab === 'social'
    ? S.sim.feed.posts.filter((p) => S.platform === 'all' || p.persona.platform === S.platform)
    : S.sim.feed.news;
  if (items.length === S.feedCount) return;
  S.feedCount = items.length;
  renderChips();
  const html = [...items].reverse().map((x) => S.feedTab === 'social' ? postHtml(x) : newsHtml(x)).join('');
  $('feed').innerHTML = html || `<div class="muted" style="text-align:center;margin-top:30px">${S.lang === 'ar' ? 'هدوء… لحد دلوقتي' : 'Quiet… for now'}</div>`;
  $('feed').onclick = (e) => { const n = e.target.closest('.news'); if (n) n.classList.toggle('open'); };
}
function postHtml(p) {
  const pe = p.persona;
  const txt = esc(p.text).replace(new RegExp(`\\b(${[...S.sim.stocks.keys()].join('|')})\\b`, 'g'), '<span class="symtag" data-sym="$1">$1</span>');
  return `<div class="post ${pe.platform}"><div class="who"><span class="av">${pe.avatar}</span><div><b>${esc(pe.name)}</b> <span class="meta">${PLATFORM_ICON[pe.platform] || ''} ${esc(pe.handle)} · ${fmtBig(pe.followers)} ${t('follower_k')}</span></div></div>
    <div class="txt">${txt}</div><div class="foot"><span class="num">${digits(p.clock)}</span><span>❤️ ${fmtN(p.likes)}</span><span>↗️ ${fmtN(p.shares)}</span></div></div>`;
}
function newsHtml(n) {
  return `<div class="news ${n.official ? 'official' : ''}"><div class="meta"><span class="num">${digits(n.clock)}</span><span class="${n.official ? 'off' : ''}">${esc(S.lang === 'ar' ? n.outlet.name_ar : n.outlet.name_en)}</span>${n.symbol ? `<span class="symtag" data-sym="${n.symbol}">${n.symbol}</span>` : ''}</div>
    <div class="t">${esc(S.lang === 'ar' ? n.title_ar : n.title_en)}</div><div class="b">${esc(n.body_ar)}</div></div>`;
}

// ------------------------------------------------------------------ balances & bottom
function renderBalances() {
  const sim = S.sim, acc = sim.account, px = sim.prices();
  const eq = acc.equity(px);
  const pnl = eq - acc.startCash;
  const ms = sim.marginState;
  $('balances').innerHTML = `
    <span class="k">${t('equity')}</span><span class="num big">${fmtN(eq, 2)}</span>
    <span class="k">${t('net_pnl')}</span><span class="num ${cls(pnl)}">${fmtN(pnl, 2)} (${fmtPct(pnl / acc.startCash)})</span>
    <span class="k">${t('cash')}</span><span class="num">${fmtN(acc.cash, 2)}</span>
    <span class="k">${t('available')}</span><span class="num">${fmtN(acc.availableCash(), 2)}</span>
    <span class="k">${t('withdrawable')}</span><span class="num">${fmtN(acc.withdrawable(), 2)}</span>
    ${acc.unsettledTotal() > 0 ? `<span class="k muted">${t('settles_on')}</span><span class="num muted">${digits(sim.settleDate)}</span>` : ''}
    <span class="k">${t('reserved')}</span><span class="num">${fmtN(acc.reservedTotal(), 2)}</span>
    <span class="k">${t('realized')}</span><span class="num ${cls(acc.realizedPnl)}">${fmtN(acc.realizedPnl, 2)}</span>
    <span class="k">${t('fees_paid')}</span><span class="num down">${fmtN(acc.feesTotal, 2)}</span>
    ${acc.loan() > 0 ? `<span class="k">${t('loan')}</span><span class="num down">${fmtN(acc.loan(), 2)} · ${digits(((ms?.ratio ?? 0) * 100).toFixed(0))}%</span>` : ''}
    <span class="k muted">${t('broker')}</span><span class="muted">${esc(S.lang === 'ar' ? acc.broker.name_ar : acc.broker.name_en)}</span>`;
}

function renderBottom() {
  if (!S.sim) return;
  const sim = S.sim, acc = sim.account, px = sim.prices();
  if (S.bottomTab === 'portfolio') {
    const rows = [...acc.positions.values()].filter((p) => p.qty > 0);
    if (!rows.length) { $('bottom-body').innerHTML = `<div class="muted" style="padding:10px">${S.lang === 'ar' ? 'المحفظة فاضية — الكاش ملك 👑' : 'No positions — cash is king 👑'}</div>`; return; }
    $('bottom-body').innerHTML = `<table class="tbl"><tr><th>${t('symbol')}</th><th>${t('qty')}</th><th>${t('sellable')}</th><th>${t('avg')}</th><th>${t('avg_cost')}</th><th>${t('breakeven')}</th><th>${t('last')}</th><th>${t('upnl')}</th><th></th></tr>
      ${rows.map((p) => {
        const c = sim.stock(p.symbol).c;
        const be = breakEvenPrice({ qty: p.qty, costBasis: p.costBasis, broker: acc.broker, cfg: S.cfg });
        const mv = (p.qty * px[p.symbol]) / 1000;
        const u = mv - p.costBasis;
        return `<tr><td><span class="symtag" data-sym="${p.symbol}">${p.symbol}</span></td><td class="num">${fmtN(p.qty)}</td><td class="num">${fmtN(acc.sellableQty(p.symbol, c.t0))}</td>
          <td class="num">${fmtN(p.priceCost / p.qty, 3)}</td><td class="num">${fmtN(p.costBasis / p.qty, 3)}</td><td class="num">${fmtP(be.priceMilli)}</td><td class="num">${fmtP(px[p.symbol])}</td>
          <td class="num ${cls(u)}">${fmtN(u, 2)} (${fmtPct(u / p.costBasis)})</td><td><button class="btn small" data-sellall="${p.symbol}">${S.lang === 'ar' ? 'بيع الكل' : 'Sell all'}</button></td></tr>`;
      }).join('')}</table>`;
    $('bottom-body').onclick = (e) => {
      const s = e.target.dataset.sellall;
      if (!s) return;
      S.sel = s; S.ticket.side = 'SELL'; S.ticket.type = 'LIMIT';
      S.ticket.qty = acc.sellableQty(s, sim.stock(s).c.t0);
      const bb = sim.stock(s).book.bestBid() ?? sim.stock(s).book.lastOrRef();
      S.ticket.price = (bb / 1000).toFixed(priceDecimals(bb, S.cfg));
      S.chartKey = ''; buildTicket(); render(true);
    };
  } else {
    const recs = [...sim.playerOrders.values()].reverse();
    if (!recs.length) { $('bottom-body').innerHTML = `<div class="muted" style="padding:10px">—</div>`; return; }
    $('bottom-body').innerHTML = `<table class="tbl"><tr><th>⏱</th><th>${t('symbol')}</th><th></th><th>${S.lang === 'ar' ? 'النوع' : 'Type'}</th><th>${t('price')}</th><th>${t('qty')}</th><th>${t('filled')}</th><th>${t('status')}</th><th></th></tr>
      ${recs.map((r) => `<tr><td class="num">${digits(r.clock)}</td><td>${r.symbol}</td><td class="${r.side === 'BUY' ? 'up' : 'down'}">${t(r.side === 'BUY' ? 'buy' : 'sell')}${r.forced ? ' ⚠️' : ''}</td>
        <td>${t('type_' + r.type)}</td><td class="num">${r.limit ? fmtP(r.limit) : r.stop ? '⟂ ' + fmtP(r.stop) : '—'}</td><td class="num">${fmtN(r.qty)}</td><td class="num">${fmtN(r.filled || 0)}</td>
        <td>${STATUS[S.lang][r.status] || r.status}${r.reason ? ' · ' + (REJECT[r.reason]?.[S.lang] || r.reason) : ''}</td>
        <td>${ACTIVE.has(r.status) ? `<button class="btn small" data-cancel="${r.id}">${t('cancel')}</button>` : ''}</td></tr>`).join('')}</table>`;
    $('bottom-body').onclick = (e) => { const id = e.target.dataset.cancel; if (id) { sim.cancelOrder(id); render(true); } };
  }
}

// ------------------------------------------------------------------ report
function showReport() {
  const sim = S.sim;
  const r = buildReport(sim);
  const s = r.summary, g = GRADES[r.scores.grade];
  const L = S.lang;
  const flags = dedupeFlags(r.flags);
  const scoreRow = (k, v) => `<div class="kpi"><div class="k">${t(k)}</div><div class="v num">${fmtN(v)}${digits("/100")}</div><div class="scorebar"><i style="width:${v}%"></i></div></div>`;
  const feeRows = Object.entries(s.feesByKey).map(([k, v]) => `<tr><td>${esc(feeLabel(k))}</td><td class="num">${fmtN(v, 2)}</td></tr>`).join('');
  const reveal = r.reveal.map((x) => {
    let facts = '';
    if (x.syndicate) {
      const sy = x.syndicate;
      facts = L === 'ar'
        ? `الشلة اشترت بمتوسط <b class="num">${fmtN(sy.avgBuy, 3)}</b> وباعت بمتوسط <b class="num">${fmtN(sy.avgSell, 3)}</b> · ربح تقديري <b class="num">${fmtBig(sy.profit)}</b> ج.م · صفقات وهمية (غسيل) <b class="num">${fmtN(sy.washQty)}</b> سهم · متابعين القنوات اشتروا بـ <b class="num">${fmtBig(sy.retailBought)}</b> ج.م`
        : `Syndicate avg buy <b>${fmtN(sy.avgBuy, 3)}</b>, avg sell <b>${fmtN(sy.avgSell, 3)}</b> · est. profit <b>${fmtBig(sy.profit)}</b> · wash prints <b>${fmtN(sy.washQty)}</b> sh · channel followers bought <b>${fmtBig(sy.retailBought)}</b>`;
    } else if (x.insider) {
      facts = L === 'ar'
        ? `أطراف مطلعة اشترت <b class="num">${fmtN(x.insider.boughtQty)}</b> سهم بقيمة <b class="num">${fmtBig(x.insider.boughtValue)}</b> ج.م قبل الإفصاح · سعر العرض <b class="num">${fmtN(x.offerPrice, 2)}</b>${x.playerTheoreticalGain != null ? ` · مكسبك النظري عند سعر العرض: <b class="num ${cls(x.playerTheoreticalGain)}">${fmtN(x.playerTheoreticalGain, 2)}</b>` : ''}`
        : `Insiders bought <b>${fmtN(x.insider.boughtQty)}</b> sh (<b>${fmtBig(x.insider.boughtValue)}</b>) before disclosure · offer <b>${fmtN(x.offerPrice, 2)}</b>${x.playerTheoreticalGain != null ? ` · your theoretical gain at offer: <b>${fmtN(x.playerTheoreticalGain, 2)}</b>` : ''}`;
    } else if (x.surprise != null) {
      facts = L === 'ar' ? `مفاجأة الأرباح مقابل التوقعات: <b class="num">${fmtPct(x.surprise)}</b> على القيمة العادلة — وفي ناس عرفت قبل الإفصاح بـ ٤٥ دقيقة.` : `Earnings surprise vs consensus: <b>${fmtPct(x.surprise)}</b> on fair value — and someone knew 45 minutes early.`;
    }
    const tagCls = x.truth === 'real' ? 'real' : x.truth === 'fake' ? 'fake' : 'manipulation';
    return `<div class="story"><div class="h"><span>${x.symbol ? `<span class="symtag">${x.symbol}</span> · ` : ''}${esc(x.title_ar)}</span><span class="tag ${tagCls}">${STORY_TYPES[x.type][L]}</span></div>
      <div class="timeline">${x.stages.map((st) => `<span><b>${digits(st.clock)}</b>${esc(st.label_ar)}</span>`).join('')}</div>
      ${facts ? `<div class="facts">${facts}</div>` : ''}</div>`;
  }).join('');
  const surv = r.surveillance.map((n) => `<div class="flag warn"><div class="h">🏛️ ${fillVars(SURV[n.key][L], { symbol: n.symbol || '', share: n.share ? fmtPct(n.share, 0) : '' })}</div></div>`).join('');
  const fillsTbl = r.fills.length ? `<table class="tbl"><tr><th>⏱</th><th>${t('symbol')}</th><th></th><th>${t('price')}</th><th>${t('qty')}</th><th>${t('est_fees')}</th><th>${t('realized')}</th></tr>
    ${r.fills.map((f) => `<tr><td class="num">${digits(f.clock)}</td><td>${f.symbol}</td><td class="${f.side === 'BUY' ? 'up' : 'down'}">${t(f.side === 'BUY' ? 'buy' : 'sell')}</td><td class="num">${fmtP(f.price)}</td><td class="num">${fmtN(f.qty)}</td><td class="num">${fmtN(f.fees.total, 2)}</td><td class="num ${cls(f.realized)}">${f.side === 'SELL' ? fmtN(f.realized, 2) : ''}</td></tr>`).join('')}</table>` : '<div class="muted">—</div>';

  $('report').innerHTML = `
    <h2 style="margin:0 0 12px;color:var(--gold-2)">${t('report_title')} · <span class="num">${digits(r.date)}</span> · ${SCENARIOS[r.scenario][L === 'ar' ? 'label_ar' : 'label_en']}</h2>
    <div class="rep-top">
      <div class="grade"><div class="g">${r.scores.grade}</div><div class="t">${g[L]}</div><div class="q">${esc(g.quote_ar)}</div></div>
      <div>
        <div class="kpis">
          <div class="kpi"><div class="k">${t('net_pnl')}</div><div class="v num ${cls(s.net)}">${fmtN(s.net, 2)}</div><div class="num ${cls(s.net)}">${fmtPct(s.pnlPct)}</div></div>
          <div class="kpi"><div class="k">${t('vs_bench')} (NX30 ${fmtPct(s.bench)})</div><div class="v num ${cls(s.alpha)}">${fmtPct(s.alpha)}</div></div>
          <div class="kpi"><div class="k">${t('fees_paid')}</div><div class="v num down">${fmtN(s.fees, 2)}</div><div class="muted">${t('trades')}: ${fmtN(s.trades)}</div></div>
          <div class="kpi"><div class="k">${t('max_dd')}</div><div class="v num">${fmtPct(-s.maxDrawdown)}</div><div class="muted">${t('withdrawable')}: ${fmtN(s.withdrawable, 0)}</div></div>
        </div>
        <div class="kpis" style="grid-template-columns:repeat(3,1fr);margin-top:8px">${scoreRow('scores_pnl', r.scores.pnl)}${scoreRow('scores_discipline', r.scores.discipline)}${scoreRow('scores_insight', r.scores.insight)}</div>
      </div>
    </div>
    <div class="rep-sec"><h3>${L === 'ar' ? 'سلوكك في الجلسة' : 'Your behavior'}</h3>${flags.map((f) => { const d = FLAGS[f.key]; return `<div class="flag ${f.severity}"><div class="h">${esc(d[L])}${f.symbols.length ? ` — <span class="num">${f.symbols.join('، ')}</span>` : ''}</div><div class="l">${esc(d['lesson_' + L])}</div></div>`; }).join('')}</div>
    <div class="rep-sec"><h3>🎭 ${t('reveal')}</h3>${reveal}</div>
    ${surv ? `<div class="rep-sec"><h3>${L === 'ar' ? 'إدارة الرقابة على التداول' : 'Market surveillance'}</h3>${surv}</div>` : ''}
    <div class="rep-sec" style="display:grid;grid-template-columns:1fr 2fr;gap:16px">
      <div><h3>${L === 'ar' ? 'تفصيل المصاريف' : 'Fee breakdown'}</h3><table class="tbl feetbl">${feeRows || '<tr><td>—</td></tr>'}</table></div>
      <div><h3>${L === 'ar' ? 'صفقاتك' : 'Your executions'}</h3>${fillsTbl}</div>
    </div>
    <div class="rep-actions">
      ${S.mode === 'career'
        ? `<button class="btn gold" id="rep-home">${L === 'ar' ? '🌙 اقفل اليوم وروّح' : '🌙 End the day and go home'}</button><button class="btn ghost" id="rep-close">${L === 'ar' ? 'ارجع للشاشة' : 'Back to screen'}</button>`
        : `<button class="btn gold" id="rep-replay">${t('replay')}</button><button class="btn" id="rep-new">${t('new_day')}</button><button class="btn ghost" id="rep-close">${t('close')}</button><button class="btn ghost" id="rep-menu">${L === 'ar' ? 'القائمة الرئيسية' : 'Main menu'}</button>`}
    </div>`;
  $('report-modal').classList.remove('hidden');
  $('rep-close').onclick = () => $('report-modal').classList.add('hidden');
  if (S.mode === 'career') { $('rep-home').onclick = finishCareerSession; return; }
  $('rep-replay').onclick = () => { $('f-seed').value = S.setup.seed; startDay(); };
  $('rep-new').onclick = () => { $('report-modal').classList.add('hidden'); $('f-seed').value = 'day-' + Math.floor(Math.random() * 1e6); $('start-modal').classList.remove('hidden'); };
  $('rep-menu').onclick = exitTerminal;
}
function dedupeFlags(flags) {
  const m = new Map();
  for (const f of flags) {
    if (!m.has(f.key)) m.set(f.key, { key: f.key, severity: f.severity, symbols: [] });
    if (f.symbol && !m.get(f.key).symbols.includes(f.symbol)) m.get(f.key).symbols.push(f.symbol);
  }
  const order = { bad: 0, warn: 1, info: 2, good: 3 };
  return [...m.values()].sort((a, b) => order[a.severity] - order[b.severity]);
}
function feeLabel(k) {
  const f = S.cfg.fees[k];
  if (f?.label_ar) return S.lang === 'ar' ? f.label_ar : f.label_en;
  return { commission: S.lang === 'ar' ? 'عمولة السمسرة' : 'Commission', stamp_duty: S.lang === 'ar' ? 'ضريبة الدمغة' : 'Stamp duty', margin_interest: S.lang === 'ar' ? 'فوائد المارجن' : 'Margin interest' }[k] || k;
}

// ------------------------------------------------------------------ toasts
function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  $('toasts').prepend(el);
  while ($('toasts').children.length > 5) $('toasts').lastChild.remove();
  setTimeout(() => el.remove(), 6500);
}

boot();
