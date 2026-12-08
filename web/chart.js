// Canvas candlestick chart for the research house: candles + SMA20/50/100 + Bollinger + volume,
// RSI(14) and MACD(12,26,9) panels, support/resistance lines, and a crosshair read-out.
// Input is the object returned by deep.js technical().

const COL = { bg: '#0f1720', grid: '#1f2a36', txt: '#8aa0b4', up: '#22c55e', dn: '#ef4444', s20: '#facc15', s50: '#38bdf8', s100: '#c084fc', bb: 'rgba(148,163,184,.55)', bbFill: 'rgba(148,163,184,.07)', vol: 'rgba(148,163,184,.35)', rsi: '#f472b6', macd: '#38bdf8', sig: '#f59e0b', sup: '#22c55e', res: '#ef4444', cross: 'rgba(255,255,255,.35)' };

/**
 * Draw into a canvas. opts: { range: 30|60|120|0 (0 = all), show: { s20, s50, s100, bb, lv }, rtl }
 * Returns a { destroy } handle; hovering writes OHLC + indicator values into opts.readout (an element).
 */
export function drawChart(canvas, t, opts = {}) {
  const range = opts.range || t.bars.length;
  const from = Math.max(0, t.bars.length - range);
  const bars = t.bars.slice(from);
  const sl = (a) => a.slice(from);
  const S = { s20: sl(t.sma20), s50: sl(t.sma50), s100: sl(t.sma100), up: sl(t.boll.up), lo: sl(t.boll.lo), mid: sl(t.boll.mid), rsi: sl(t.rsi), m: sl(t.macd.line), sg: sl(t.macd.signal), h: sl(t.macd.hist) };
  const show = { s20: true, s50: true, s100: false, bb: true, lv: true, ...(opts.show || {}) };
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 640, H = canvas.clientHeight || 420;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const padR = 58, padL = 6, top = 8;
  const pH = Math.round(H * 0.58), rH = Math.round(H * 0.17), mH = H - pH - rH - 22;
  const P = { y: top, h: pH - top }, R = { y: pH + 6, h: rH - 6 }, M = { y: pH + rH + 10, h: mH };
  const n = bars.length, cw = (W - padL - padR) / n;
  const x = (i) => padL + cw * i + cw / 2;
  // price scale
  let hi = -Infinity, lo = Infinity;
  for (let i = 0; i < n; i++) { hi = Math.max(hi, bars[i].h, show.bb && S.up[i] ? S.up[i] : -Infinity); lo = Math.min(lo, bars[i].l, show.bb && S.lo[i] ? S.lo[i] : Infinity); }
  const padP = (hi - lo) * 0.06 || hi * 0.01; hi += padP; lo -= padP;
  const py = (v) => P.y + (hi - v) / (hi - lo) * P.h;
  const vmax = Math.max(...bars.map((b) => b.v)) || 1;
  const vy = (v) => P.y + P.h - (v / vmax) * P.h * 0.22;
  const ry = (v) => R.y + (100 - v) / 100 * R.h;
  const mvals = [...S.m, ...S.sg, ...S.h].filter((v) => v != null);
  const mmax = Math.max(1e-9, ...mvals.map(Math.abs));
  const my = (v) => M.y + M.h / 2 - (v / mmax) * (M.h / 2) * 0.92;

  function frame(hover = -1) {
    g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
    g.font = '10px ui-monospace, monospace'; g.textBaseline = 'middle';
    // grid + price labels
    g.strokeStyle = COL.grid; g.lineWidth = 1; g.fillStyle = COL.txt;
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, yy = py(v); line(padL, yy, W - padR, yy); g.fillText(fmtP(v), W - padR + 4, yy); }
    for (const [box, lab] of [[R, 'RSI 14'], [M, 'MACD 12·26·9']]) { g.strokeRect(padL, box.y, W - padL - padR, box.h); g.fillText(lab, padL + 4, box.y + 8); }
    // volume
    for (let i = 0; i < n; i++) { const b = bars[i]; g.fillStyle = b.c >= b.o ? 'rgba(34,197,94,.28)' : 'rgba(239,68,68,.28)'; g.fillRect(x(i) - cw * 0.35, vy(b.v), cw * 0.7, P.y + P.h - vy(b.v)); }
    // Bollinger
    if (show.bb) {
      g.fillStyle = COL.bbFill; g.beginPath(); let st = false;
      for (let i = 0; i < n; i++) if (S.up[i] != null) { st ? g.lineTo(x(i), py(S.up[i])) : (g.moveTo(x(i), py(S.up[i])), st = true); }
      for (let i = n - 1; i >= 0; i--) if (S.lo[i] != null) g.lineTo(x(i), py(S.lo[i]));
      g.fill();
      series(S.up, py, COL.bb, 1, [3, 3]); series(S.lo, py, COL.bb, 1, [3, 3]);
    }
    // support / resistance
    if (show.lv) {
      g.setLineDash([6, 4]);
      if (t.levels.support && t.levels.support > lo) { g.strokeStyle = COL.sup; line(padL, py(t.levels.support), W - padR, py(t.levels.support)); g.fillStyle = COL.sup; g.fillText(fmtP(t.levels.support), W - padR + 4, py(t.levels.support)); }
      if (t.levels.resistance && t.levels.resistance < hi) { g.strokeStyle = COL.res; line(padL, py(t.levels.resistance), W - padR, py(t.levels.resistance)); g.fillStyle = COL.res; g.fillText(fmtP(t.levels.resistance), W - padR + 4, py(t.levels.resistance)); }
      g.setLineDash([]);
    }
    // candles
    for (let i = 0; i < n; i++) {
      const b = bars[i], up = b.c >= b.o, c = up ? COL.up : COL.dn;
      g.strokeStyle = c; g.fillStyle = c;
      line(x(i), py(b.h), x(i), py(b.l));
      const y1 = py(Math.max(b.o, b.c)), y2 = py(Math.min(b.o, b.c));
      const bw = Math.max(1, cw * 0.62);
      if (up && cw > 4) { g.fillStyle = COL.bg; g.fillRect(x(i) - bw / 2, y1, bw, Math.max(1, y2 - y1)); g.strokeRect(x(i) - bw / 2, y1, bw, Math.max(1, y2 - y1)); }
      else g.fillRect(x(i) - bw / 2, y1, bw, Math.max(1, y2 - y1));
    }
    if (show.s20) series(S.s20, py, COL.s20, 1.5);
    if (show.s50) series(S.s50, py, COL.s50, 1.5);
    if (show.s100) series(S.s100, py, COL.s100, 1.5);
    // last price tag
    const lp = bars[n - 1].c; g.fillStyle = lp >= bars[n - 1].o ? COL.up : COL.dn; g.fillRect(W - padR + 1, py(lp) - 7, padR - 2, 14); g.fillStyle = '#000'; g.fillText(fmtP(lp), W - padR + 4, py(lp));
    // RSI
    g.fillStyle = 'rgba(244,114,182,.07)'; g.fillRect(padL, ry(70), W - padL - padR, ry(30) - ry(70));
    g.strokeStyle = COL.grid; g.setLineDash([3, 3]); line(padL, ry(70), W - padR, ry(70)); line(padL, ry(30), W - padR, ry(30)); g.setLineDash([]);
    g.fillStyle = COL.txt; g.fillText('70', W - padR + 4, ry(70)); g.fillText('30', W - padR + 4, ry(30));
    series(S.rsi, ry, COL.rsi, 1.4);
    // MACD
    for (let i = 0; i < n; i++) if (S.h[i] != null) { g.fillStyle = S.h[i] >= 0 ? 'rgba(34,197,94,.55)' : 'rgba(239,68,68,.55)'; const y0 = my(0); g.fillRect(x(i) - cw * 0.3, Math.min(y0, my(S.h[i])), cw * 0.6, Math.abs(my(S.h[i]) - y0)); }
    series(S.m, my, COL.macd, 1.3); series(S.sg, my, COL.sig, 1.3);
    // crosshair
    if (hover >= 0 && hover < n) {
      g.strokeStyle = COL.cross; g.setLineDash([2, 3]); line(x(hover), P.y, x(hover), M.y + M.h); g.setLineDash([]);
      const b = bars[hover];
      if (opts.readout) opts.readout.innerHTML = `<b>${opts.dayLabel ? opts.dayLabel(b.t) : b.t}</b> O <i>${fmtP(b.o)}</i> H <i>${fmtP(b.h)}</i> L <i>${fmtP(b.l)}</i> C <i class="${b.c >= b.o ? 'up' : 'down'}">${fmtP(b.c)}</i> · Vol <i>${b.v.toLocaleString('en-US')}</i>${S.rsi[hover] != null ? ` · RSI <i>${S.rsi[hover].toFixed(0)}</i>` : ''}${S.s20[hover] != null ? ` · SMA20 <i>${fmtP(S.s20[hover])}</i>` : ''}`;
    } else if (opts.readout) opts.readout.innerHTML = opts.idle || '';
  }
  function line(a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  function series(a, yf, col, w, dash) { g.strokeStyle = col; g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); let st = false; for (let i = 0; i < n; i++) { if (a[i] == null) { st = false; continue; } st ? g.lineTo(x(i), yf(a[i])) : (g.moveTo(x(i), yf(a[i])), st = true); } g.stroke(); g.setLineDash([]); g.lineWidth = 1; }
  frame();
  const move = (e) => { const r = canvas.getBoundingClientRect(); const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; frame(Math.floor((cx - padL) / cw)); };
  const leave = () => frame();
  canvas.addEventListener('mousemove', move); canvas.addEventListener('touchmove', move, { passive: true }); canvas.addEventListener('mouseleave', leave);
  return { destroy() { canvas.removeEventListener('mousemove', move); canvas.removeEventListener('touchmove', move); canvas.removeEventListener('mouseleave', leave); } };
}
const fmtP = (v) => (v < 1 ? v.toFixed(3) : v < 100 ? v.toFixed(2) : v.toFixed(1));
