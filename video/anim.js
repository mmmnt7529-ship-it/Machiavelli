// Deterministic animation engine: window.render(t) draws the frame at time t (seconds).
const TL = window.TL;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const eOut = x => 1 - Math.pow(1 - x, 3);
const eBack = x => { const c = 1.9, c3 = c + 1; return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const eInOut = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

// cue lookup: "scene:tag" -> line
const CUE = {};
TL.lines.forEach(l => { CUE[l.scene + ':' + l.tag] = l; });
const sceneIds = Object.keys(TL.scenes).map(Number).sort((a, b) => a - b);
const win = sceneIds.map((s, i) => ({
  s, a: TL.scenes[s].start - 0.7,
  b: i + 1 < sceneIds.length ? TL.scenes[sceneIds[i + 1]].start - 0.7 : TL.duration + 1
}));

// background dots
const bg = document.getElementById('bg');
const DOTS = Array.from({ length: 16 }, (_, i) => {
  const d = document.createElement('div'); d.className = 'dot';
  const sz = 60 + (i * 37) % 160; d.style.width = d.style.height = sz + 'px';
  d.style.background = ['#FF8A3D', '#3D8BFF', '#FFC93C', '#8E6CFF', '#18B7A0'][i % 5];
  bg.appendChild(d); return { d, x: (i * 263) % 1920, y: (i * 151) % 1080, sp: .3 + (i % 5) * .12, ph: i };
});

// build scenes
const stage = document.getElementById('stage');
const sceneEls = SCENES.map((html, i) => {
  const d = document.createElement('div'); d.className = 'scene'; d.dataset.scene = i; d.innerHTML = html; stage.appendChild(d); return d;
});
// fill generated content
(() => {
  const g = document.getElementById('grid200'); let h = '';
  for (let i = 0; i < 160; i++) h += `<div class="gc" style="position:absolute;left:${(i % 20) * 64}px;top:${Math.floor(i / 20) * 41}px;width:52px;height:30px;border-radius:8px;background:#76B900;border:3px solid #2B2340;opacity:0"></div>`;
  g.innerHTML = h;
  document.getElementById('people').innerHTML = Array.from({ length: 50 }, (_, i) => `<span class="emo pp" style="display:inline-block;opacity:0">${['🧍', '🧍‍♀️', '🧒', '👵', '👨'][i % 5]}</span>`).join('');
  document.getElementById('fridges').innerHTML = Array.from({ length: 10 }, () => `<div class="fr" style="opacity:0">${fridgeSVG(112)}</div>`).join('');
  let s = '', seed = 7; for (let i = 0; i < 90; i++) { seed = (seed * 9301 + 49297) % 233280; s += Math.floor(seed / 233280 * 10); }
  document.getElementById('digits').textContent = s;
})();

// pre-index animated elements
const ANIM = [];
sceneEls.forEach((sc, si) => {
  sc.querySelectorAll('[data-in]').forEach(el => ANIM.push({ el, si, kind: 'in' }));
  sc.querySelectorAll('[data-out]').forEach(el => ANIM.push({ el, si, kind: 'out' }));
});
function cueTime(si, tag, delay) {
  const l = CUE[si + ':' + tag]; if (!l) { console.warn('missing cue', si, tag); return 1e9; }
  let d = 0;
  if (delay) d = delay[0] === 'f' ? parseFloat(delay.slice(1)) * (l.end - l.start) : parseFloat(delay);
  return l.start + d;
}
ANIM.forEach(o => {
  if (o.kind === 'in') { o.t = cueTime(o.si, o.el.dataset.in, o.el.dataset.d); o.a = o.el.dataset.a || 'pop'; }
  else o.t = cueTime(o.si, o.el.dataset.out) - 0.35;
});
window.POPS = ANIM.filter(o => o.kind === 'in').map(o => ({ t: +o.t.toFixed(3), a: o.a }));

function applyIn(o, T) {
  const p = clamp((T - o.t) / (o.a === 'fade' ? .6 : .55));
  let tr = '', op = clamp(p * 2.2);
  switch (o.a) {
    case 'pop': tr = `scale(${p <= 0 ? .3 : .3 + .7 * eBack(p)})`; break;
    case 'stamp': tr = `scale(${2.2 - 1.2 * eOut(p)}) rotate(${(1 - eOut(p)) * -12}deg)`; op = clamp(p * 3); break;
    case 'up': tr = `translateY(${(1 - eOut(p)) * 80}px)`; break;
    case 'down': tr = `translateY(${(1 - eOut(p)) * -80}px)`; break;
    case 'left': tr = `translateX(${(1 - eOut(p)) * -120}px)`; break;
    case 'right': tr = `translateX(${(1 - eOut(p)) * 120}px)`; break;
    case 'draw': { const path = o.el.querySelector('path'); if (path) { path.style.strokeDasharray = 200; path.style.strokeDashoffset = 200 * (1 - p); } op = p > 0 ? 1 : 0; break; }
    default: op = p;
  }
  o.el.style.opacity = op; o.el.style.transform = tr;
}

// ───── teacher
const teacher = document.getElementById('teacher');
teacher.innerHTML = `<svg width="470" height="620" viewBox="0 0 470 620">
 <ellipse cx="235" cy="606" rx="170" ry="16" fill="rgba(43,35,64,.15)"/>
 <g id="tBody">
  <path d="M70 610 L86 420 Q100 352 235 346 Q370 352 384 420 L400 610Z" fill="#3D8BFF" stroke="#2B2340" stroke-width="8"/>
  <path d="M196 350 L235 430 L274 350Z" fill="#fff" stroke="#2B2340" stroke-width="6"/>
  <path d="M226 368 L244 368 L254 456 L235 480 L216 456Z" fill="#FF8A3D" stroke="#2B2340" stroke-width="5"/>
  <g id="tArm"><path d="M372 430 Q420 380 430 300" stroke="#3D8BFF" stroke-width="44" fill="none" stroke-linecap="round"/><path d="M372 430 Q420 380 430 300" stroke="#2B2340" stroke-width="56" fill="none" stroke-linecap="round" opacity=".0"/>
   <circle cx="430" cy="292" r="26" fill="#F2C19B" stroke="#2B2340" stroke-width="6"/><line x1="430" y1="292" x2="470" y2="150" stroke="#9B6A3C" stroke-width="10" stroke-linecap="round"/></g>
  <g id="tHead">
   <rect x="208" y="296" width="54" height="60" fill="#F2C19B"/>
   <ellipse cx="235" cy="200" rx="118" ry="128" fill="#F2C19B" stroke="#2B2340" stroke-width="8"/>
   <ellipse cx="116" cy="210" rx="20" ry="30" fill="#F2C19B" stroke="#2B2340" stroke-width="6"/><ellipse cx="354" cy="210" rx="20" ry="30" fill="#F2C19B" stroke="#2B2340" stroke-width="6"/>
   <path d="M118 176 Q110 66 235 62 Q362 66 352 176 Q344 112 300 104 Q240 132 168 108 Q126 120 118 176Z" fill="#3a2a22" stroke="#2B2340" stroke-width="6"/>
   <path d="M150 148 Q180 132 208 146" stroke="#3a2a22" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M262 146 Q290 132 320 148" stroke="#3a2a22" stroke-width="10" fill="none" stroke-linecap="round"/>
   <g id="tEyes"><ellipse cx="185" cy="190" rx="13" ry="15" fill="#2B2340"/><ellipse cx="285" cy="190" rx="13" ry="15" fill="#2B2340"/><circle cx="190" cy="184" r="4" fill="#fff"/><circle cx="290" cy="184" r="4" fill="#fff"/></g>
   <circle cx="185" cy="190" r="36" fill="rgba(255,255,255,.15)" stroke="#2B2340" stroke-width="7"/><circle cx="285" cy="190" r="36" fill="rgba(255,255,255,.15)" stroke="#2B2340" stroke-width="7"/><path d="M221 188 Q235 178 249 188" stroke="#2B2340" stroke-width="7" fill="none"/>
   <path d="M235 205 Q226 236 238 240" stroke="#c98d68" stroke-width="6" fill="none" stroke-linecap="round"/>
   <ellipse cx="150" cy="240" rx="18" ry="10" fill="#FF8A8A" opacity=".45"/><ellipse cx="320" cy="240" rx="18" ry="10" fill="#FF8A8A" opacity=".45"/>
   <path d="M188 258 Q235 240 282 258 Q262 268 235 262 Q208 268 188 258Z" fill="#3a2a22"/>
   <g id="tMouth"><ellipse cx="235" cy="284" rx="30" ry="8" fill="#7a2e22" stroke="#2B2340" stroke-width="5"/><ellipse id="tTongue" cx="235" cy="292" rx="16" ry="5" fill="#FF8A8A"/></g>
  </g>
 </g></svg>
 <div style="position:absolute;bottom:-6px;left:50%;transform:translateX(-50%);background:var(--ink);color:#fff;font-family:Lalezar;font-size:34px;padding:2px 26px 0;border-radius:20px;white-space:nowrap">أ. عدنان</div>`;
const tHead = document.getElementById('tHead'), tBody = document.getElementById('tBody'), tArm = document.getElementById('tArm');
const tMouthE = document.querySelector('#tMouth ellipse'), tTongue = document.getElementById('tTongue'), tEyes = document.getElementById('tEyes');

const subEl = document.getElementById('subt'), subBox = document.getElementById('sub');
const prog = document.getElementById('prog');

function sceneLocal(T) {
  // per-scene custom motion
  const c = (s, tag) => CUE[s + ':' + tag];
  // 0: bouncing question mark
  const q0 = document.getElementById('q0'); if (q0) q0.style.display = 'inline-block', q0.style.transform = `translateY(${Math.sin(T * 6) * 6}px) rotate(${Math.sin(T * 3) * 12}deg)`;
  // 1: calendar & jensen walk off / back
  const L = c(1, 'leave'), B = c(1, 'back'), jh = document.getElementById('jh');
  if (L && B && jh) {
    const off = clamp((T - (L.start + 1.2)) / 1.4), on = clamp((T - (B.start + 2.2)) / 1.2);
    const x = 900 * eInOut(off) * (1 - eInOut(on));
    if (T > L.start) jh.style.transform = `translateX(${x}px) rotate(${Math.sin(T * 9) * (off > 0 && off < 1 || on > 0 && on < 1 ? 4 : 0)}deg)`;
    const cd = document.querySelector('#cal1 .cal-d');
    if (cd) { const p = clamp((T - (B.start + .3)) / 1.6); cd.textContent = p <= 0 ? 12 : Math.round(12 + 11 * eOut(p)); }
  }
  const P = c(1, 'pillar'), house = document.getElementById('house');
  if (P && house && T > P.start + 1.4 && T < P.start + 3.2) house.style.transform = `rotate(${Math.sin(T * 30) * 2.4}deg)`;
  // 2: truck, counter, grid, people, bars, fridges
  const M = c(2, 'map'), tr = document.getElementById('truck');
  if (M && tr) { const p = clamp((T - (M.start + .8)) / 4); tr.style.transform = `translate(${-0 + 110 * eInOut(p)}px, ${200 * eInOut(p)}px)`; }
  const C = c(2, 'count');
  if (C) {
    const p = clamp((T - (C.start + .3)) / 3.2);
    document.getElementById('cnt').textContent = Math.round(200000 * eOut(p)).toLocaleString('en-US');
    document.querySelectorAll('#grid200 .gc').forEach((g, i) => { const q = clamp((T - C.start - i * .02) / .3); g.style.opacity = q; g.style.transform = `scale(${.4 + .6 * eBack(q)})`; });
  }
  const P50 = c(2, 'per50');
  if (P50) document.querySelectorAll('#people .pp').forEach((e, i) => { const q = clamp((T - P50.start - 1.2 - i * .06) / .3); e.style.opacity = q; e.style.transform = `scale(${.3 + .7 * eBack(q)})`; });
  const J = c(2, 'jan'), X = c(2, 'x200');
  if (J && X) {
    const a = clamp((T - J.start - .4) / 1), b = clamp((T - X.start - .2) / 2.2);
    document.getElementById('barA').style.height = (20 + 30 * eOut(a)) + 'px';
    document.getElementById('barB').style.height = (20 + 420 * eOut(b)) + 'px';
  }
  const F = c(2, 'fridge');
  if (F) document.querySelectorAll('#fridges .fr').forEach((e, i) => { const q = clamp((T - F.start - (i ? 2.6 + i * .25 : .2)) / .35); e.style.opacity = q; e.style.transform = `scale(${.3 + .7 * eBack(q)})`; });
  const PW = c(2, 'power'), plug = document.getElementById('plug');
  if (PW && plug && T > PW.start + .6) plug.style.transform = `rotate(${Math.sin(T * 14) * 6}deg)`;
  // 3: digits scrolling, quantum glow, lock shaking, magnifier
  const BN = c(3, 'bignum'), dg = document.getElementById('digits');
  if (BN && dg) dg.style.transform = `translateX(${-Math.max(0, T - BN.start) * 120}px)`;
  const Q = c(3, 'quantum');
  if (Q) {
    const qc = document.getElementById('qc'); qc.style.filter = `drop-shadow(0 0 ${14 + Math.sin(T * 5) * 10}px #8E6CFF)`;
    const ol = document.getElementById('oldlock'), p = clamp((T - Q.end + 2.5) / 1);
    if (T > Q.start + 3) ol.style.transform = `rotate(${Math.sin(T * 40) * 5 * (1 - p)}deg) translateY(${p * 40}px)`, ol.style.opacity = 1 - p * .7;
  }
  const CL = c(3, 'claude'), mag = document.getElementById('mag');
  if (CL && mag && T > CL.start) mag.style.transform = `translate(${Math.sin((T - CL.start) * 1.6) * 40 + 120 * clamp((T - CL.start - 1.4) / 2)}px, ${Math.cos((T - CL.start) * 2.2) * 30}px)`;
  // 4: captain walks off after "lost"
  const LO = c(4, 'lost'), cap = document.getElementById('cap');
  if (LO && cap && T > LO.start + 1) { const p = clamp((T - LO.start - 1) / 2.5); cap.style.transform = `translateX(${700 * eInOut(p)}px)`; cap.style.opacity = 1 - p; }
  const Y = c(4, 'youth'), pie = document.getElementById('pie');
  if (Y && pie) { const p = clamp((T - Y.start - .5) / 1.4); pie.setAttribute('stroke-dasharray', `${66.7 * eOut(p)} 100`); }
  // 6: subscribe press, bell ring, likes counter
  const S = c(6, 'sub');
  if (S) {
    const p = T - S.start - 1.6, btn = document.getElementById('subbtn');
    btn.style.transform = `scale(${p > 0 && p < .3 ? .9 : 1})`; if (p > .3) { btn.style.background = '#9a9a9a'; btn.textContent = 'مشترك ✓'; } else { btn.style.background = '#E5484D'; btn.textContent = 'اشترك'; }
    document.getElementById('bell').style.transform = `rotate(${p > .5 ? Math.sin(T * 18) * 18 * Math.max(0, 1 - (p - .5) / 2) : 0}deg)`;
  }
  const SH = c(6, 'share');
  if (SH) { const p = clamp((T - SH.start - .4) / 3); document.getElementById('likes').textContent = Math.round(10000 * eOut(p)).toLocaleString('en-US'); }
}

window.render = function (T) {
  // background
  DOTS.forEach(o => { o.d.style.transform = `translate(${o.x + Math.sin(T * o.sp + o.ph) * 60}px, ${o.y + Math.cos(T * o.sp * .8 + o.ph) * 40}px)`; });
  prog.style.width = (1920 * clamp(T / TL.duration)) + 'px';
  // scenes
  win.forEach(w => {
    const el = sceneEls[w.s];
    const pin = clamp((T - w.a) / .6), pout = clamp((T - w.b) / .5);
    const vis = pin > 0 && pout < 1;
    el.style.display = vis ? 'block' : 'none';
    if (vis) { el.style.opacity = Math.min(eOut(pin), 1 - pout); el.style.transform = `translateX(${(1 - eOut(pin)) * -160 + pout * 160}px)`; }
  });
  ANIM.forEach(o => {
    if (sceneEls[o.si].style.display === 'none') return;
    if (o.kind === 'in') applyIn(o, T);
  });
  ANIM.forEach(o => {
    if (o.kind !== 'out' || sceneEls[o.si].style.display === 'none') return;
    const p = clamp((T - o.t) / .4);
    o.el.style.display = p >= 1 ? 'none' : '';
    if (p > 0) o.el.style.opacity = Math.min(+(o.el.style.opacity || 1), 1 - p);
  });
  sceneLocal(T);
  // teacher
  const f = Math.floor(T * TL.fps), amp = TL.amp[Math.min(f, TL.amp.length - 1)] || 0;
  const ampS = (amp + (TL.amp[f - 1] || 0) * .6) / 1.6;
  const talking = TL.lines.some(l => T >= l.start && T <= l.end);
  tMouthE.setAttribute('ry', 6 + ampS * 26); tMouthE.setAttribute('rx', 30 - ampS * 6);
  tTongue.setAttribute('cy', 286 + ampS * 16); tTongue.style.opacity = ampS > .25 ? 1 : 0;
  const blink = (T % 3.7) < .12 ? .1 : 1; tEyes.style.transformBox = 'fill-box'; tEyes.style.transformOrigin = 'center'; tEyes.style.transform = `scaleY(${blink})`;
  tHead.style.transform = `translate(0,${Math.sin(T * 2.2) * 4}px) rotate(${Math.sin(T * 1.3) * 2.5 + (talking ? ampS * 2 : 0)}deg)`; tHead.style.transformOrigin = '235px 330px';
  tBody.style.transform = `translateY(${Math.sin(T * 2.2) * 3}px)`;
  tArm.style.transformOrigin = '372px 430px'; tArm.style.transform = `rotate(${talking ? Math.sin(T * 3.1) * 9 - 4 : Math.sin(T) * 3}deg)`;
  // subtitles
  const l = TL.lines.find(l => T >= l.start - .1 && T <= l.end + .3);
  if (l) { if (subEl.textContent !== l.sub) subEl.textContent = l.sub; const p = clamp((T - l.start + .1) / .25), q = clamp((l.end + .3 - T) / .2); subBox.style.opacity = Math.min(p, q); subBox.style.transform = `translateY(${(1 - eOut(p)) * 20}px)`; }
  else subBox.style.opacity = 0;
};
