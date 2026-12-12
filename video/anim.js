// ميكافيلي يلبس البورصة — كل فريم بيترسم من الزمن t (بالثواني) فقط، علشان الريندر يبقى ثابت.
const W = 1080, H = 1920, FPS = 30, DURATION = 34.3;

// بيانات حقيقية من البورصة المصرية (إغلاق 10 ديسمبر 2026)
const QUOTES = [
  ['COMI', 125.50, -0.37], ['TMGH', 87.65, -0.74], ['EAST', 33.81, -0.59], ['HRHO', 26.40, -0.79],
  ['SWDY', 114.00, -0.51], ['ETEL', 135.02, -2.15], ['ABUK', 68.79, 0.98], ['FWRY', 18.50, 0.05],
  ['EFIH', 24.08, 0.33], ['AMOC', 11.29, -0.70], ['JUFO', 21.98, 0.96], ['PHDC', 11.19, -0.97],
  ['SKPC', 14.50, -0.68], ['MFPC', 37.05, 1.37], ['ORAS', 71.05, 0.00],
];
const EGX30 = '50,725.2', USD = '54.22';

// ---------- أدوات ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = k => { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const easeOut = k => 1 - Math.pow(1 - clamp(k), 3);
const fmt = q => `${q[0]} ${q[1].toFixed(2)} ${q[2] >= 0 ? '▲' : '▼'}${Math.abs(q[2]).toFixed(2)}%`;
function mk(w = W, h = H) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const AR = '"Cairo", sans-serif', MONO = '"JetBrains Mono", "DejaVu Sans Mono", monospace';

// ---------- الشخصية: ميكافيلي بالبكسل (قبعة عصر النهضة + ابتسامة خبيثة) ----------
const SPRITE = [
  '....CCCCCC....',
  '...CCCCCCCC...',
  '..CCCCCCCCCC..',
  '.CCCCCCCCCCCC.',
  '..FFFFFFFFFF..',
  '..FFKFFFFKFF..',
  'FFFFKFFFFKFFFF',
  'FFFFFFFFFFFFFF',
  '..FFFFFDDDFF..',
  '..FFFFFFFFFF..',
  '...L.L..L.L...',
  '...L.L..L.L...',
];
const SC = 14, SR = 12;
function cellsOf(types) {
  const out = [];
  SPRITE.forEach((row, r) => [...row].forEach((ch, c) => { if (types.includes(ch)) out.push([c, r]); }));
  return out;
}
const BODY = cellsOf('CFD'), EYES = cellsOf('K'), LEGS = cellsOf('L'), CAP = cellsOf('C'), MOUTH = cellsOf('D');
// مكان الشخصية الافتراضي
const S0 = 64, CX = 540, CY = 900;
const ox = (s = S0, cx = CX) => cx - SC * s / 2, oy = (s = S0, cy = CY) => cy - SR * s / 2;
function cellPath(ctx, cells, x0, y0, s) { ctx.beginPath(); for (const [c, r] of cells) ctx.rect(x0 + c * s, y0 + r * s, s + .6, s + .6); }

// ---------- أشكال مشتركة ----------
function gear(ctx, x, y, r, teeth, ang, fill, stroke, hole = .35) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath();
  const n = teeth * 2;
  for (let i = 0; i <= n * 2; i++) {
    const a = i / (n * 2) * Math.PI * 2, k = Math.floor(i / 2) % 2;
    const rr = k ? r : r * .84; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.moveTo(r * hole, 0); ctx.arc(0, 0, r * hole, 0, Math.PI * 2, true);
  ctx.fillStyle = fill; ctx.fill('evenodd');
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * .7, Math.sin(a) * r * .7); }
  ctx.strokeStyle = stroke || 'rgba(0,0,0,.3)'; ctx.lineWidth = r * .08; ctx.stroke();
  ctx.restore();
}
function candles(ctx, x, y, w, h, n, seed, up = '#111', down = '#fff', line = '#111') {
  const R = rng(seed); let p = .5; const bw = w / n;
  for (let i = 0; i < n; i++) {
    const o = p; p = clamp(p + (R() - .48) * .25, .08, .92);
    const hi = Math.max(o, p) + R() * .08, lo = Math.min(o, p) - R() * .08;
    const X = x + i * bw + bw * .5;
    ctx.strokeStyle = line; ctx.lineWidth = Math.max(1.5, bw * .12);
    ctx.beginPath(); ctx.moveTo(X, y + h * (1 - hi)); ctx.lineTo(X, y + h * (1 - lo)); ctx.stroke();
    ctx.fillStyle = p >= o ? up : down;
    const t1 = y + h * (1 - Math.max(o, p)), hh = Math.max(3, h * Math.abs(p - o));
    ctx.fillRect(X - bw * .3, t1, bw * .6, hh); ctx.strokeRect(X - bw * .3, t1, bw * .6, hh);
  }
}

// =====================================================================
// الثيم 1: المؤشرات (ورق رسم بياني أبيض، الجسم مصنوع من رموز المؤشرات)
// =====================================================================
const IND_GLYPHS = ['RSI', 'MACD', '%', '▲', '▼', 'Σ', 'σ', 'β', 'P/E', 'EPS', 'EGX', '±', 'Δ', 'SMA', '∞', 'μ', '∫', 'π', 'α', '√', 'K%', 'ATR', 'OBV', 'λ'];
function bgIndicators(ctx, t) {
  ctx.fillStyle = '#f3f2ee'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,.07)'; ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 150) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 150) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // موجة سعرية فوق
  ctx.fillStyle = '#d9d9d6'; ctx.beginPath(); ctx.moveTo(0, 0);
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, 300 + Math.sin(x / 90 + t * 1.5) * 50 + Math.sin(x / 33 + t) * 12);
  ctx.lineTo(W, 0); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 4; ctx.beginPath();
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, 300 + Math.sin(x / 90 + t * 1.5) * 50 + Math.sin(x / 33 + t) * 12);
  ctx.stroke();
  // معادلات باهتة
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.font = `italic 30px ${MONO}`;
  const eq = ['EMA = P·k + EMA·(1−k)', 'σ = √Σ(x−μ)²/n', 'MACD = EMA12 − EMA26', '%K = (C−L14)/(H14−L14)', 'BB = SMA20 ± 2σ', 'β = cov(r,m)/var(m)', 'P/E = Price / EPS'];
  eq.forEach((e, i) => ctx.fillText(e, 40 + (i % 2) * 520, 420 + i * 40 + (i > 3 ? 1060 : 0)));
  // شموع رمادي تحت
  candles(ctx, 30, 1500, 1020, 200, 34, 7, '#555', '#e6e6e6', '#555');
  ctx.strokeStyle = '#999'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 1720); ctx.lineTo(W, 1720); ctx.stroke();
  // أشكال هندسية رمادي (زي الفيديو)
  ctx.save(); ctx.translate(950, 560); ctx.rotate(t * .6); ctx.strokeStyle = '#444'; ctx.lineWidth = 3; ctx.fillStyle = '#bbb';
  ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; ctx.lineTo(Math.cos(a) * 55, Math.sin(a) * 55); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(110, 1380); ctx.rotate(-t * .4); ctx.fillStyle = '#ccc'; ctx.fillRect(-45, -45, 90, 90); ctx.strokeStyle = '#444'; ctx.strokeRect(-45, -45, 90, 90); ctx.restore();
}
function texIndicators(ctx, x0, y0, s, t) {
  ctx.fillStyle = '#0c0c0c'; ctx.fillRect(x0, y0, SC * s, SR * s);
  const R = rng(11); const tile = s * .5;
  for (let r = 0; r < SR * 2; r++) for (let c = 0; c < SC * 2; c++) {
    const inv = R() < .45, g = IND_GLYPHS[Math.floor(R() * IND_GLYPHS.length)];
    const x = x0 + c * tile, y = y0 + r * tile;
    if (inv) { ctx.fillStyle = '#f4f4f0'; ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2); }
    ctx.fillStyle = inv ? '#111' : '#eee';
    const fs = g.length > 2 ? tile * .34 : tile * .62;
    ctx.font = `bold ${fs}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(g, x + tile / 2, y + tile / 2 + 1);
  }
  // شموع صغيرة على القبعة
  candles(ctx, x0 + s * 2.2, y0 + s * .3, s * 9.6, s * 2.6, 16, 3, '#fff', '#111', '#fff');
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}
function decoIndicators(ctx, x0, y0, s, t) {
  // البانر البرتقالي في النص
  const bx = x0 + 3 * s, by = y0 + 7.15 * s, bw = 8 * s, bh = 1.25 * s;
  ctx.fillStyle = '#e26a3b'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = '#fff'; ctx.font = `600 ${s * .52}px "DejaVu Serif", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('RSI = 100 − 100⁄(1+RS)', bx + bw / 2, by + bh / 2 + 2);
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}

// =====================================================================
// الثيم 2: البورصة (ماكينة: تروس، شاشة أسعار، عدادات بدل العيون)
// =====================================================================
function bgBourse(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5d5f63'); g.addColorStop(.5, '#3a3b3e'); g.addColorStop(1, '#232325');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gs = [[120, 260, 210, 14, 1], [900, 200, 260, 18, -.7], [980, 700, 160, 12, 1.2], [80, 900, 190, 14, -1], [500, 120, 120, 10, 1.4], [930, 1380, 230, 16, .8], [130, 1450, 170, 12, -1.1]];
  for (const [x, y, r, n, sp] of gs) gear(ctx, x, y, r, n, t * sp * .5, '#77797d', '#2b2b2d', .3);
  for (const [x, y, r, n, sp] of gs) gear(ctx, x, y, r * .45, Math.round(n * .6), -t * sp, '#909297', '#333', .35);
  // سير متحرك تحت
  ctx.fillStyle = '#1b1b1c'; ctx.fillRect(0, 1560, W, 160);
  ctx.fillStyle = '#4a4b4f';
  for (let x = -80 + (t * 160) % 80; x < W; x += 80) ctx.fillRect(x, 1575, 50, 18);
  for (let x = -80 + (t * 160) % 80; x < W; x += 80) { ctx.beginPath(); ctx.arc(x + 25, 1660, 28, 0, 7); ctx.fill(); }
}
function texBourse(ctx, x0, y0, s, t) {
  const g = ctx.createLinearGradient(x0, y0, x0 + SC * s, y0 + SR * s); g.addColorStop(0, '#2e2f31'); g.addColorStop(1, '#101011');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, SC * s, SR * s);
  // تروس جوه الجسم
  const R = rng(5);
  for (let i = 0; i < 16; i++) { const x = x0 + R() * SC * s, y = y0 + s * 4 + R() * 6 * s, r = s * (.5 + R() * .7); gear(ctx, x, y, r, 10, t * (R() > .5 ? 1.5 : -1.5), '#b7b9bd', '#3a3a3a', .3); }
  // القبعة: شاشة أسعار LED
  ctx.fillStyle = '#050505'; ctx.fillRect(x0, y0, SC * s, 4 * s);
  ctx.font = `bold ${s * .5}px ${MONO}`; ctx.textBaseline = 'middle';
  for (let row = 0; row < 5; row++) {
    const dir = row % 2 ? 1 : -1, sp = 140 + row * 25;
    let x = x0 + ((dir * t * sp) % (s * 30)) - s * 30;
    let k = row * 3;
    while (x < x0 + SC * s) {
      const q = QUOTES[k++ % QUOTES.length];
      ctx.fillStyle = q[2] > 0 ? '#3cff7a' : q[2] < 0 ? '#ff4b4b' : '#ffd23c';
      const txt = fmt(q) + '   '; ctx.fillText(txt, x, y0 + s * (.45 + row * .75)); x += ctx.measureText(txt).width;
    }
  }
  ctx.textBaseline = 'alphabetic';
  // نقط LED
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  for (let y = y0; y < y0 + 4 * s; y += 6) ctx.fillRect(x0, y, SC * s, 2);
}
function gauge(ctx, x, y, r, val, label, t) {
  const g = ctx.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r);
  g.addColorStop(0, '#fafafa'); g.addColorStop(1, '#8b8d91');
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, 7); ctx.fill();
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) { const a = Math.PI * .75 + i / 10 * Math.PI * 1.5; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8); ctx.lineTo(x + Math.cos(a) * r * .95, y + Math.sin(a) * r * .95); ctx.stroke(); }
  const a = Math.PI * .75 + clamp(val + Math.sin(t * 7) * .03) * Math.PI * 1.5;
  ctx.strokeStyle = '#e26a3b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * .85, y + Math.sin(a) * r * .85); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, r * .1, 0, 7); ctx.fill();
  ctx.font = `bold ${r * .22}px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText(label, x, y + r * .55); ctx.textAlign = 'start';
}
function decoBourse(ctx, x0, y0, s, t) {
  gear(ctx, x0 + 7 * s, y0 + 7.4 * s, s * 1.45, 12, t * 1.2, '#e26a3b', '#7a2e12', .3);
}
function eyesBourse(ctx, x0, y0, s, t) {
  gauge(ctx, x0 + 4.5 * s, y0 + 6 * s, s * 1.15, .62, 'EGX30', t);
  gauge(ctx, x0 + 9.5 * s, y0 + 6 * s, s * 1.15, .48, 'USD', t);
}

// =====================================================================
// الثيم 3: مصر المرسومة (ليل فرعوني بضربات فرشاة، أهرامات، قبعة نِمس)
// =====================================================================
function brush(ctx, x, y, len, ang, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang + .4) * len * .5, y + Math.sin(ang + .4) * len * .5, x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
}
let EGY_BG = null;
function bgEgypt(ctx, t) {
  if (!EGY_BG) {
    EGY_BG = mk(); const c = EGY_BG.getContext('2d'); const R = rng(21);
    c.fillStyle = '#16307a'; c.fillRect(0, 0, W, H);
    const cols = ['#1d3f99', '#2a56c2', '#3f74d8', '#10265e', '#5d8fe0', '#86b2ee'];
    for (let i = 0; i < 9000; i++) {
      const x = R() * W, y = R() * 1350, a = Math.sin(x / 140) + Math.cos(y / 120) * 1.4 + R() * .4;
      brush(c, x, y, 18 + R() * 30, a, 5 + R() * 5, cols[Math.floor(R() * cols.length)]);
    }
    // نجوم بهالات
    for (const [sx, sy, sr] of [[160, 220, 50], [420, 140, 34], [800, 260, 58], [960, 520, 36], [300, 520, 30], [640, 420, 26], [90, 760, 36]]) {
      for (let k = 0; k < 140; k++) { const a = R() * 7, rr = sr * (.4 + R() * 1.2); brush(c, sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 14 + R() * 12, a + Math.PI / 2, 5, R() > .5 ? '#ffe15a' : '#fff6b0'); }
      c.fillStyle = '#fff4a3'; c.beginPath(); c.arc(sx, sy, sr * .35, 0, 7); c.fill();
    }
    // هلال
    c.fillStyle = '#ffd23c'; c.beginPath(); c.arc(930, 150, 80, 0, 7); c.fill();
    c.fillStyle = '#1d3f99'; c.beginPath(); c.arc(965, 125, 72, 0, 7); c.fill();
    // صحرا وأهرامات
    for (let i = 0; i < 4000; i++) { const x = R() * W, y = 1300 + R() * 620; brush(c, x, y, 20 + R() * 20, (R() - .5) * .4, 6, ['#d79a3c', '#c47f2a', '#e8b860', '#a8641f'][Math.floor(R() * 4)]); }
    for (const [px, pw, ph] of [[170, 380, 330], [520, 300, 250], [860, 420, 370]]) {
      for (let i = 0; i < 900; i++) {
        const u = R(), v = R(); const yy = 1380 - v * ph, half = pw / 2 * (1 - v);
        const x = px + (u * 2 - 1) * half; brush(c, x, yy, 16, u < .5 ? -1 : -2.1, 6, u < .5 ? '#f0c060' : '#b9782c');
      }
    }
    // النيل
    for (let i = 0; i < 1400; i++) { const x = R() * W, y = 1560 + Math.sin(x / 120) * 30 + R() * 90; brush(c, x, y, 22, (R() - .5) * .3, 6, ['#2a56c2', '#3f74d8', '#86b2ee', '#ffe15a'][Math.floor(R() * 4)]); }
  }
  ctx.drawImage(EGY_BG, 0, 0);
  // لمعان النجوم بيتحرك
  ctx.globalAlpha = .25 + .15 * Math.sin(t * 3); ctx.fillStyle = '#fff6b0';
  for (const [sx, sy, sr] of [[160, 220, 50], [800, 260, 58], [960, 520, 36]]) { ctx.beginPath(); ctx.arc(sx, sy, sr * 1.2, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
let EGY_TEX = null;
function texEgypt(ctx, x0, y0, s, t) {
  const w = SC * s, h = SR * s;
  if (!EGY_TEX || EGY_TEX.s !== s) {
    EGY_TEX = mk(w, h); EGY_TEX.s = s; const c = EGY_TEX.getContext('2d'); const R = rng(33);
    c.fillStyle = '#0e1f5c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = R() * w, y = R() * h, a = Math.sin(x / 50) * 2 + Math.cos(y / 40) * 2; brush(c, x, y, 16 + R() * 18, a, 5, ['#0b1a4a', '#16307a', '#1d3f99', '#e8622c', '#ffe15a'][Math.floor(R() * 5)]); }
    // نِمس فرعوني: خطوط دهبي وأزرق على القبعة
    for (let r = 0; r < 4 * s; r += s * .4) { c.fillStyle = (r / (s * .4)) % 2 < 1 ? '#f2c14e' : '#1d3f99'; c.fillRect(0, r, w, s * .4); }
    for (let i = 0; i < 700; i++) { const x = R() * w, y = R() * 4 * s; brush(c, x, y, 12, (R() - .5) * .3, 4, R() > .5 ? '#ffd76a' : '#24479f'); }
    // خط سعر صاعد بفرشاة على الجسم
    c.strokeStyle = '#ffe15a'; c.lineWidth = s * .22; c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i <= 20; i++) c.lineTo(s * 2 + i * s * .5, s * 9.6 - i * s * .14 - Math.sin(i * 1.3) * s * .4);
    c.stroke();
  }
  ctx.drawImage(EGY_TEX, x0, y0);
}
function decoEgypt(ctx, x0, y0, s, t) {
  // قرص الشمس (آتون) برتقالي بيلف
  const x = x0 + 7 * s, y = y0 + 7.3 * s, r = s * 1.1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * .8);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; brush(ctx, Math.cos(a) * r * .6, Math.sin(a) * r * .6, r * .7, a + .5, s * .14, i % 2 ? '#ff8a3c' : '#ffd23c'); }
  ctx.restore();
  ctx.fillStyle = '#e8622c'; ctx.beginPath(); ctx.arc(x, y, r * .62, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r * .45, 0.3, 5.5); ctx.stroke();
}

// =====================================================================
// الثيم 4: المضاربة (تيرمينال هاكر أخضر، كود، مطر أرقام)
// =====================================================================
const CODE = [
  'export function speculate(sym, depth = 3) {',
  '  const rsi = RSI(sym, 14);     // 51.4',
  '  const vol = volume(sym) / avg20(sym);',
  '  if (rsi < 30 && vol > 2) return BUY;',
  '  if (rsi > 70) return SELL;  // الطمع',
  '  const egx30 = 50725.2;     // EGX30',
  '  const usd = 54.22;         // USD/EGP',
  '  return depth > 0',
  '    ? machiavelli(sym, depth - 1)',
  '    : HOLD;  // الغاية تبرر الوسيلة',
  '}',
  'const core = "#E26A3B";  // never changes',
];
function bgSpec(ctx, t, glow = 1) {
  ctx.fillStyle = '#020804'; ctx.fillRect(0, 0, W, H);
  // نفق منظور
  ctx.strokeStyle = 'rgba(40,255,120,.22)'; ctx.lineWidth = 2;
  const vx = 540, vy = 880;
  for (let i = 0; i < 14; i++) { const k = ((i / 14 + t * .12) % 1); const sz = Math.pow(k, 2) * 1.6; ctx.strokeRect(vx - W * sz / 2, vy - H * sz / 2, W * sz, H * sz); }
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H], [0, vy], [W, vy], [vx, 0], [vx, H]]) { ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(x, y); ctx.stroke(); }
  // مطر أرقام وأكواد
  ctx.font = `20px ${MONO}`; const R = rng(77);
  const chars = '0123456789▲▼%$EGXCOMIRSI{}()<>=+-';
  for (let col = 0; col < 54; col++) {
    const x = col * 20, sp = 120 + R() * 260, off = R() * H;
    for (let j = 0; j < 14; j++) {
      const y = (off + t * sp + j * 24) % (H + 200) - 100;
      ctx.fillStyle = `rgba(60,255,130,${.06 + (j / 14) * .35})`;
      ctx.fillText(chars[Math.floor((R() * 99 + t * 9 + j)) % chars.length], x, y);
    }
  }
}
function texSpec(ctx, x0, y0, s, t) {
  ctx.fillStyle = '#04140a'; ctx.fillRect(x0, y0, SC * s, SR * s);
  ctx.font = `${s * .27}px ${MONO}`;
  const lines = Math.floor(SR * s / (s * .36));
  for (let i = 0; i < lines; i++) {
    const l = CODE[(i + Math.floor(t * 2)) % CODE.length];
    ctx.fillStyle = i % 5 === 3 ? '#e26a3b' : 'rgba(120,255,160,.85)';
    ctx.fillText(l, x0 + s * .15, y0 + s * .35 + i * s * .36);
  }
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  for (let y = y0; y < y0 + SR * s; y += 4) ctx.fillRect(x0, y, SC * s, 1.5);
}
function decoSpec(ctx, x0, y0, s, t) {
  // نجمة برتقالي (شموع طالعة ونازلة حوالين المركز)
  const x = x0 + 7 * s, y = y0 + 7.3 * s;
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.4);
  for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = i % 2 ? '#e26a3b' : '#ff9a5c'; ctx.fillRect(-s * .07, s * .15, s * .14, s * .8); }
  ctx.restore();
  ctx.fillStyle = '#e26a3b'; ctx.beginPath(); ctx.arc(x, y, s * .2, 0, 7); ctx.fill();
}
function terminal(ctx, t, frameNo) {
  const y = 1480;
  ctx.fillStyle = 'rgba(2,10,5,.92)'; ctx.fillRect(0, y, W, H - y);
  ctx.strokeStyle = '#2bff78'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  ctx.font = `30px ${MONO}`; ctx.fillStyle = '#7dffaa';
  const cmd = '> machiavelli --wear speculation';
  const typed = cmd.slice(0, Math.floor(clamp((t - 19.6) * 26, 0, cmd.length)));
  ctx.fillText(typed + (Math.floor(t * 3) % 2 ? '█' : ''), 30, y + 50);
  const rows = [['✓ indicators', '24 symbols packed'], ['✓ bourse', `${QUOTES.length} tickers on board`], ['✓ egypt', '13,300 brush strokes'], ['✓ speculation', 'depth 3']];
  ctx.font = `26px ${MONO}`;
  rows.forEach(([a, b], i) => { if (t > 20.4 + i * .35) { ctx.fillStyle = '#2bff78'; ctx.fillText(a, 30, y + 100 + i * 40); ctx.fillStyle = '#b8ffd0'; ctx.fillText(b, 320, y + 100 + i * 40); } });
  ctx.fillStyle = '#b8ffd0'; ctx.textAlign = 'right'; ctx.fillText(`frame ${frameNo}/${Math.round(DURATION * FPS)}`, W - 30, y + 100);
  ctx.fillStyle = '#0f3a1e'; ctx.fillRect(W - 330, y + 120, 300, 20);
  ctx.fillStyle = '#2bff78'; ctx.fillRect(W - 330, y + 120, 300 * frameNo / (DURATION * FPS), 20);
  ctx.textAlign = 'start';
}

// ---------- ترتيب الثيمات ----------
const THEMES = {
  ind: { bg: bgIndicators, tex: texIndicators, deco: decoIndicators, eye: '#f4f4f0', eyeLine: '#111', leg: '#111', outline: '#111', label: 'المؤشرات', color: '#111' },
  bour: { bg: bgBourse, tex: texBourse, deco: decoBourse, eyes: eyesBourse, leg: '#c9cbcf', spring: true, outline: '#dcdee2', label: 'البورصة', color: '#3a3b3e' },
  egy: { bg: bgEgypt, tex: texEgypt, deco: decoEgypt, eye: '#0b1a4a', eyeLine: '#ffd23c', leg: '#e8b860', outline: '#ffd23c', glow: '#ffd23c', glowFill: '#0b1a4a', thick: 2.2, label: 'البورصة المصرية', color: '#2a56c2' },
  spec: { bg: bgSpec, tex: texSpec, deco: decoSpec, eye: '#f4fff8', eyeLine: '#2bff78', leg: '#2bff78', outline: '#2bff78', glow: '#2bff78', label: 'المضاربة', color: '#1fae55' },
};

// رسم الشخصية بثيم معين
function drawCharTheme(ctx, th, t, s = S0, cx = CX, cy = CY) {
  const T = THEMES[th], x0 = ox(s, cx), y0 = oy(s, cy);
  // ظل
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx, y0 + SR * s + s * .2, SC * s * .42, s * .35, 0, 0, 7); ctx.fill();
  // رجلين
  for (const [c, r] of LEGS) {
    const x = x0 + c * s, y = y0 + r * s;
    if (T.spring) {
      ctx.strokeStyle = T.leg; ctx.lineWidth = s * .16;
      ctx.beginPath(); for (let k = 0; k <= 8; k++) ctx.lineTo(x + (k % 2 ? s * .9 : s * .1), y + k * s / 8); ctx.stroke();
    } else { ctx.fillStyle = T.leg; ctx.fillRect(x + s * .05, y, s * .9, s + .6); }
  }
  // جسم مقصوص على شكل السبرايت
  ctx.save(); cellPath(ctx, BODY, x0, y0, s);
  if (T.glow) { ctx.shadowColor = T.glow; ctx.shadowBlur = 40; ctx.fillStyle = T.glowFill || '#04140a'; ctx.fill(); ctx.shadowBlur = 0; }
  ctx.clip(); T.tex(ctx, x0, y0, s, t); ctx.restore();
  // حدود
  ctx.strokeStyle = T.outline; ctx.lineWidth = Math.max(3, s * .07) * (T.thick || 1);
  outline(ctx, BODY, x0, y0, s);
  // خط بين القبعة والوش
  ctx.beginPath(); ctx.moveTo(x0 + 1 * s, y0 + 4 * s); ctx.lineTo(x0 + 13 * s, y0 + 4 * s); ctx.stroke();
  // عيون
  if (T.eyes) T.eyes(ctx, x0, y0, s, t);
  else {
    const blink = (Math.floor(t * 10) % 37 === 0) ? .2 : 1;
    for (const [c, r] of EYES) { if (r !== 5) continue; const ex = x0 + c * s, ey = y0 + r * s; const eh = 2 * s * blink;
      ctx.fillStyle = T.eye; ctx.fillRect(ex, ey + (2 * s - eh) / 2, s, eh); ctx.strokeStyle = T.eyeLine; ctx.lineWidth = 4; ctx.strokeRect(ex, ey + (2 * s - eh) / 2, s, eh); }
  }
  // بوق خبيث
  ctx.fillStyle = T.eyeLine || '#111'; ctx.globalAlpha = .9; cellPath(ctx, MOUTH, x0, y0 + s * .55, s); ctx.save(); ctx.scale(1, 1); ctx.restore();
  ctx.fillRect(x0 + 7 * s, y0 + 8.6 * s, 3 * s, s * .28); ctx.fillRect(x0 + 9.7 * s, y0 + 8.3 * s, s * .3, s * .58);
  ctx.globalAlpha = 1;
  T.deco(ctx, x0, y0, s, t);
}
function outline(ctx, cells, x0, y0, s) {
  const set = new Set(cells.map(([c, r]) => c + ',' + r)); ctx.beginPath();
  for (const [c, r] of cells) {
    const x = x0 + c * s, y = y0 + r * s;
    if (!set.has(c + ',' + (r - 1))) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); }
    if (!set.has(c + ',' + (r + 1))) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
    if (!set.has((c - 1) + ',' + r)) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); }
    if (!set.has((c + 1) + ',' + r)) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
  }
  ctx.stroke();
}

// لافتة اسم الثيم فوق + شريط أسعار تحت
function hud(ctx, th, t, k = 1) {
  const T = THEMES[th];
  ctx.globalAlpha = k;
  ctx.font = `900 64px ${AR}`; ctx.textAlign = 'center'; ctx.direction = 'rtl';
  const label = T.label, w = ctx.measureText(label).width + 80;
  ctx.fillStyle = 'rgba(0,0,0,.72)'; roundRect(ctx, 540 - w / 2, 120, w, 100, 50); ctx.fill();
  ctx.strokeStyle = '#e26a3b'; ctx.lineWidth = 4; roundRect(ctx, 540 - w / 2, 120, w, 100, 50); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillText(label, 540, 190);
  ctx.direction = 'ltr'; ctx.textAlign = 'start'; ctx.globalAlpha = 1;
}
function ticker(ctx, t) {
  const y = 1745;
  ctx.fillStyle = 'rgba(0,0,0,.85)'; ctx.fillRect(0, y, W, 80);
  ctx.fillStyle = '#e26a3b'; ctx.fillRect(0, y, W, 4);
  ctx.font = `bold 34px ${MONO}`; ctx.textBaseline = 'middle';
  const head = `EGX30 ${EGX30}   USD/EGP ${USD}   `, items = QUOTES.map(q => fmt(q) + '   ');
  const total = ctx.measureText(head + items.join('')).width;
  for (let xx = W - ((t * 220) % total) - total; xx < W; ) {
    ctx.fillStyle = '#ffd23c'; ctx.fillText(head, xx, y + 42); xx += ctx.measureText(head).width;
    QUOTES.forEach((q, i) => { ctx.fillStyle = q[2] > 0 ? '#3cff7a' : q[2] < 0 ? '#ff5a5a' : '#ddd'; ctx.fillText(items[i], xx, y + 42); xx += ctx.measureText(items[i]).width; });
  }
  ctx.textBaseline = 'alphabetic';
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ---------- مؤثرات على الشخصية ----------
const CH = mk(), CHX = CH.getContext('2d');
// تجميع من فتافيت
function assemble(ctx, src, k, seed) {
  if (k >= 1) { ctx.drawImage(src, 0, 0); return; }
  const R = rng(seed), tile = 36, x0 = ox() - 20, y0 = oy() - 20, w = SC * S0 + 40, h = SR * S0 + 60;
  for (let y = y0; y < y0 + h; y += tile) for (let x = x0; x < x0 + w; x += tile) {
    const d = R(), a = R() * 7, dist = (300 + R() * 700) * Math.pow(1 - clamp((k - d * .35) / .65), 2);
    const rot = (R() - .5) * 3 * (1 - k);
    ctx.save(); ctx.translate(x + tile / 2 + Math.cos(a) * dist, y + tile / 2 + Math.sin(a) * dist); ctx.rotate(rot * (dist / 500));
    ctx.drawImage(src, x, y, tile, tile, -tile / 2, -tile / 2, tile, tile); ctx.restore();
  }
}
// لفّة شريط (زي شريط موبيوس) أفقية
function twist(ctx, src, k) {
  const y0 = oy() - 20, h = SR * S0 + 80, strips = 90;
  for (let i = 0; i < strips; i++) {
    const sx = ox() - 30 + i * (SC * S0 + 60) / strips, sw = (SC * S0 + 60) / strips + 1;
    const u = i / strips, ph = u * Math.PI * 2 + k * Math.PI * 2;
    const sy = Math.cos(ph) * k * 0.0 + 1;
    const scaleY = lerp(1, Math.abs(Math.cos(ph)) * .8 + .2, Math.sin(k * Math.PI));
    const dy = Math.sin(ph) * 120 * Math.sin(k * Math.PI);
    const cy = y0 + h / 2;
    ctx.drawImage(src, sx, y0, sw, h, sx, cy - h * scaleY * sy / 2 + dy, sw, h * scaleY);
  }
}
// موجة تمدد (الشخصية بتتمط وتتلوى زي ضربة فرشاة)
function wave(ctx, src, k) {
  const x0 = ox() - 40, w = SC * S0 + 80, y0 = oy() - 20, h = SR * S0 + 80, strips = 110;
  const amp = Math.sin(k * Math.PI);
  for (let i = 0; i < strips; i++) {
    const sx = x0 + i * w / strips, sw = w / strips + 1, u = i / strips - .5;
    const stretch = 1 + amp * .35;
    const nx = CX + u * w * stretch;
    const dy = Math.sin(u * Math.PI * 2 + k * 5) * 220 * amp;
    const sq = 1 - amp * .45 * (1 - Math.abs(u) * 1.2);
    ctx.drawImage(src, sx, y0, sw, h, nx, y0 + dy + h * (1 - sq) / 2, sw * stretch + 1, h * sq);
  }
}

// ---------- مشهد كامل لثيم ----------
const LAYERS = { ind: mk(), bour: mk(), egy: mk(), spec: mk() };
function renderTheme(th, t, lt, opts = {}) {
  const cv = LAYERS[th], ctx = cv.getContext('2d');
  THEMES[th].bg(ctx, t);
  CHX.clearRect(0, 0, W, H);
  const bob = Math.sin(t * 4) * 8;
  CHX.save(); CHX.translate(0, bob); drawCharTheme(CHX, th, t); CHX.restore();
  if (opts.fx === 'assemble') assemble(ctx, CH, opts.k, 9);
  else if (opts.fx === 'twist') twist(ctx, CH, opts.k);
  else if (opts.fx === 'wave') wave(ctx, CH, opts.k);
  else ctx.drawImage(CH, 0, 0);
  if (!opts.noHud) { if (th !== 'spec') ticker(ctx, t); hud(ctx, th, t); }
  return cv;
}
function sceneOpts(th, lt) {
  if (th === 'ind') { if (lt < 1.3) return { fx: 'assemble', k: lt / 1.3 }; if (lt > 2.2 && lt < 4.0) return { fx: 'twist', k: (lt - 2.2) / 1.8 }; }
  if (th === 'bour') { if (lt < 1.0) return { fx: 'assemble', k: lt / 1.0 }; }
  if (th === 'egy') { if (lt > 1.2 && lt < 3.4) return { fx: 'wave', k: (lt - 1.2) / 2.2 }; }
  if (th === 'spec') { if (lt < 1.0) return { fx: 'assemble', k: lt / 1.0 }; }
  return {};
}

// ---------- انتقال بخط متوهج + شرار ----------
function wipe(ctx, A, B, k, color = '#ff8a4c', curve = 1) {
  // A القديم، B الجديد بيدخل من اليمين
  ctx.drawImage(A, 0, 0);
  const edge = x => lerp(W + 140, -140, ease(k)) + Math.sin(x / 300) * 90 * curve;
  ctx.save(); ctx.beginPath(); ctx.moveTo(W, 0);
  for (let y = 0; y <= H; y += 20) ctx.lineTo(edge(y), y);
  ctx.lineTo(W, H); ctx.closePath(); ctx.clip(); ctx.drawImage(B, 0, 0); ctx.restore();
  ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 40; ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = 10;
  ctx.beginPath(); for (let y = 0; y <= H; y += 20) ctx.lineTo(edge(y), y); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 26; ctx.globalAlpha = .45; ctx.stroke(); ctx.restore();
  const R = rng(Math.floor(k * 60) + 3);
  for (let i = 0; i < 70; i++) {
    const y = R() * H, x = edge(y) + (R() - .3) * 160, sz = 3 + R() * 9;
    ctx.fillStyle = ['#ffd23c', '#ff8a4c', '#fff', '#3cff7a', '#ff4b4b'][Math.floor(R() * 5)]; ctx.fillRect(x, y, sz, sz);
  }
}

// ---------- الافتتاحية والختام: ميكافيلي بكسل على أسود ----------
function pixelHero(ctx, t, k = 1, stripes = 0, s = 60, cy = 900) {
  const x0 = ox(s), y0 = oy(s, cy), R = rng(4);
  const cap = '#c0392b', body = '#e26a3b';
  const stripeCols = ['#f3f2ee', '#8b8d91', '#2a56c2', '#2bff78'];
  // انعكاس على الأرض
  ctx.save(); ctx.globalAlpha = .18; ctx.translate(0, (y0 + SR * s) * 2 + 10); ctx.scale(1, -1);
  drawPix(ctx, x0, y0, s, cap, body, stripes, stripeCols, k, R); ctx.restore();
  const g = ctx.createRadialGradient(CX, y0 + SR * s, 10, CX, y0 + SR * s, 500); g.addColorStop(0, 'rgba(226,106,59,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, y0, W, 1000);
  drawPix(ctx, x0, y0, s, cap, body, stripes, stripeCols, k, rng(4));
}
function drawPix(ctx, x0, y0, s, cap, body, stripes, cols, k, R) {
  const all = [...BODY, ...LEGS];
  for (const [c, r] of all) {
    const d = R(); if (d > k * 1.3) continue;
    let col = SPRITE[r][c] === 'C' ? cap : body;
    if (stripes > 0 && SPRITE[r][c] !== 'C') { const band = Math.floor(c / SC * 4); col = mixHex(body, cols[band], stripes * (.4 + band * .15)); }
    if (SPRITE[r][c] === 'D') col = '#3a120a';
    ctx.fillStyle = col; ctx.fillRect(x0 + c * s, y0 + r * s, s + .5, s + .5);
  }
  for (const [c, r] of EYES) { ctx.fillStyle = '#000'; ctx.fillRect(x0 + c * s, y0 + r * s, s + .5, s + .5); }
}
function mixHex(a, b, k) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join(',')})`; }

// ---------- خريطة السوق الحرارية: شبكة ميكافيليهات ملونة بأداء الأسهم ----------
function heatmap(ctx, t, k) {
  bgSpec(ctx, t);
  const cols = 5, rows = 9, cw = W / cols, chh = 1480 / rows;
  const scale = lerp(9, 1, easeOut(k)); // زووم آوت
  ctx.save(); ctx.translate(CX, 830); ctx.scale(scale, scale); ctx.translate(-CX, -830);
  const R = rng(55);
  let qi = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = c * cw + cw / 2, cy = 40 + r * chh + chh / 2;
    const center = (c === 2 && r === 4);
    let ch, label = null;
    if (center) { ch = 0.6; }
    else if (r >= 1 && r <= 7 && qi < QUOTES.length && R() < .45) { const q = QUOTES[qi++]; ch = q[2]; label = q[0] + (q[2] >= 0 ? ' +' : ' ') + q[2].toFixed(2) + '%'; }
    else ch = (R() - .55) * 3;
    const flick = Math.sin(t * 6 + r * 1.7 + c) > .92 ? .25 : 0;
    const col = center ? '#2bff78' : ch >= 0 ? mixHex('#0d4d26', '#3cff7a', clamp(ch / 1.5 + .25 + flick)) : mixHex('#4d0d0d', '#ff4b4b', clamp(-ch / 1.5 + .25 + flick));
    const s = 11, x0 = cx - SC * s / 2, y0 = cy - SR * s / 2 - 8;
    ctx.fillStyle = col;
    for (const [cc, rr] of [...BODY, ...LEGS]) ctx.fillRect(x0 + cc * s, y0 + rr * s, s + .4, s + .4);
    ctx.fillStyle = '#000'; for (const [cc, rr] of EYES) ctx.fillRect(x0 + cc * s, y0 + rr * s, s + .4, s + .4);
    if (center) { ctx.strokeStyle = '#e26a3b'; ctx.lineWidth = 3; ctx.strokeRect(x0 - 8, y0 - 8, SC * s + 16, SR * s + 16); }
    if (label) { ctx.font = `bold 17px ${MONO}`; ctx.textAlign = 'center'; ctx.fillStyle = '#eafff0'; ctx.fillText(label, cx, y0 + SR * s + 20); ctx.textAlign = 'start'; }
  }
  ctx.restore();
}

// ---------- الختام ----------
function endCard(ctx, t, k) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  pixelHero(ctx, t, 1, 0, lerp(60, 40, easeOut(k)), lerp(900, 760, easeOut(k)));
  ctx.globalAlpha = easeOut((k - .15) * 2); ctx.direction = 'rtl'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = `900 104px ${AR}`; ctx.fillText('ميكافيلي البورصة', 540, 1260);
  ctx.fillStyle = '#e26a3b'; ctx.font = `900 56px ${AR}`; ctx.fillText('الغاية تبرر الوسيلة', 540, 1360);
  ctx.direction = 'ltr';
  ctx.globalAlpha = easeOut((k - .35) * 2);
  ctx.fillStyle = '#ffd23c'; ctx.font = `bold 40px ${MONO}`; ctx.fillText(`EGX30  ${EGX30}`, 540, 1470);
  ctx.fillStyle = '#9a9a9a'; ctx.font = `26px ${MONO}`; ctx.fillText('data: EGX close 10-12-2026', 540, 1530);
  ctx.textAlign = 'start'; ctx.globalAlpha = 1;
}

// ---------- الجدول الزمني ----------
// 0-1.6 افتتاحية | 1.6-4 لقطات سريعة | 4-9.5 مؤشرات | 9.5-15 بورصة | 15-19.5 مصر | 19.5-26 مضاربة (+خريطة حرارية) | 26-29 شبكة 2×2 | 29-31.6 انهيار | 31.6-34.3 ختام
const ORDER = ['ind', 'bour', 'egy', 'spec'];
const SPAN = { ind: [4, 9.5], bour: [9.5, 15], egy: [15, 19.5], spec: [19.5, 26] };
const TMP = mk(), TMPX = TMP.getContext('2d');
function frame(ctx, t, f) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  if (t < 1.6) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    pixelHero(ctx, t, easeOut(t / .7));
    return;
  }
  if (t < 4.0) {
    // لقطات سريعة: كل ثيم بيدخل بشريحة رأسية فوق اللي قبله
    const lt = t - 1.6;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); pixelHero(ctx, t);
    ORDER.forEach((th, i) => {
      const st = i * .42, k = easeOut((lt - st) / .55);
      if (k <= 0) return;
      const L = renderTheme(th, t, 0, { noHud: true });
      const left = lerp(W, i * W / 4 * (1 - easeOut((lt - 1.9) / .5)), k);
      ctx.save(); ctx.beginPath(); ctx.rect(left, 0, W - left, H); ctx.clip(); ctx.drawImage(L, 0, 0);
      ctx.shadowColor = '#ff8a4c'; ctx.shadowBlur = 30; ctx.fillStyle = '#fff3e0'; ctx.fillRect(left - 3, 0, 6, H); ctx.restore();
    });
    return;
  }
  // المشاهد الأربعة + الانتقالات
  for (let i = 0; i < ORDER.length; i++) {
    const th = ORDER[i], [a, b] = SPAN[th];
    if (t >= a && t < b) {
      const lt = t - a;
      if (th === 'spec' && lt > 2.6) {
        // خريطة حرارية: زووم آوت من الشخصية لشبكة السوق
        const k = (lt - 2.6) / 1.6;
        if (k < .12) { const L = renderTheme(th, t, lt, {}); ctx.drawImage(L, 0, 0); ctx.fillStyle = `rgba(43,255,120,${k / .12 * .5})`; ctx.fillRect(0, 0, W, H); }
        else heatmap(ctx, t, (k - .12) / .88);
        terminal(ctx, t, f);
        return;
      }
      const L = renderTheme(th, t, lt, sceneOpts(th, lt));
      // انتقال للثيم الجاي في آخر 0.7 ثانية
      const nxt = ORDER[i + 1];
      if (nxt && lt > (b - a) - .7) {
        const k = (lt - ((b - a) - .7)) / .7;
        TMPX.drawImage(L, 0, 0);
        const N = renderTheme(nxt, t, 0, sceneOpts(nxt, 0));
        wipe(ctx, TMP, N, k, nxt === 'spec' ? '#2bff78' : '#ff8a4c');
      } else ctx.drawImage(L, 0, 0);
      if (th === 'spec') terminal(ctx, t, f);
      return;
    }
  }
  if (t < 29) {
    // شبكة 2×2 لكل الأزياء
    const lt = t - 26, k = easeOut(lt / .6);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ORDER.forEach((th, i) => {
      const L = renderTheme(th, t, 9, { noHud: true });
      const qx = (i % 2) * W / 2, qy = Math.floor(i / 2) * H / 2;
      const x = lerp(0, qx, k), y = lerp(0, qy, k), w = lerp(W, W / 2, k), h = lerp(H, H / 2, k);
      ctx.drawImage(L, 0, H * .12, W, H * .76, x + 4, y + 4, w - 8, h - 8);
      ctx.font = `900 46px ${AR}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.globalAlpha = k; ctx.fillStyle = 'rgba(0,0,0,.6)'; roundRect(ctx, x + w / 2 - 170, y + h - 100, 340, 70, 35); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(THEMES[th].label, x + w / 2, y + h - 48); ctx.globalAlpha = 1; ctx.direction = 'ltr'; ctx.textAlign = 'start';
    });
    // مؤشر ماوس بيتنقل (زي الفيديو)
    const mx = 540 + Math.sin(lt * 2) * 300, my = 960 + Math.cos(lt * 1.6) * 500;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx, my + 50); ctx.lineTo(mx + 13, my + 38); ctx.lineTo(mx + 34, my + 38); ctx.closePath(); ctx.fill(); ctx.stroke();
    return;
  }
  if (t < 31.6) {
    // الانهيار: الأربع ثيمات بيتلموا في ميكافيلي بكسل بخطوط ألوانهم
    const lt = t - 29, k = easeOut(lt / 1.2);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (lt < .6) {
      ORDER.forEach((th, i) => { const L = renderTheme(th, t, 9, { noHud: true }); const qx = (i % 2) * W / 2, qy = Math.floor(i / 2) * H / 2; const sh = 1 - lt / .6;
        ctx.globalAlpha = sh; ctx.drawImage(L, 0, H * .12, W, H * .76, lerp(CX - 150, qx, sh), lerp(900 - 150, qy, sh), lerp(300, W / 2, sh), lerp(300, H / 2, sh)); });
      ctx.globalAlpha = 1;
    }
    pixelHero(ctx, t, easeOut((lt - .3) / .6), 1 - easeOut((lt - 1.4) / 1.0));
    return;
  }
  endCard(ctx, t, (t - 31.6) / 1.6);
}
window.ANIM = { W, H, FPS, DURATION, frame };
