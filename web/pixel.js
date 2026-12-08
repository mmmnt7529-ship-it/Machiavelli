// Pixel-art engine for Machiavelli Bourse. Everything is drawn in code at low resolution and scaled
// up with nearest-neighbour, in the same 1-bit-plus-gold spirit as the official logo.
//   • characters: half-body sprites built from layered shapes, auto-outlined and shaded,
//     with moods, blinking and talking frames
//   • locations: animated backdrops (home, broker, bank, café, research, regulator, exchange floor,
//     newspaper kiosk, TV studio) that stretch to any aspect ratio
//   • the city map and the title screen

// ------------------------------------------------------------------ palettes
export const SKINS = ['#f2d0b0', '#e3b08a', '#c88a60', '#a36a44', '#734528'];
export const HAIR_COLORS = ['#1a1412', '#3d2617', '#6e4426', '#9a9aa0', '#c7a03a'];
export const OUTFITS = ['#26355a', '#3b3b42', '#6a2430', '#22553f', '#6e5c2c', '#e9e2cf'];
export const HAIR_M = ['short', 'side', 'curly', 'bald', 'buzz'];
export const HAIR_F = ['long', 'bob', 'bun', 'curly_long'];
const OUT = '#120e16';
const GOLD = '#d4a937';

// ------------------------------------------------------------------ the official logo (traced from the brand mark)
export const LOGO_ROWS = [
  '....####.....', '...######....', '..########...', '..#########..', '.##########..', '.#.....#####.', '...##...#....',
  '.......##..##', '.##..#####...', '##########...', '.###########.', '..######..##.', '....###....#.', '....###...##.',
  '....###..##..', '.............', '.......###...', '.............', '.....####....', '......####...', '.......##....',
];
/** Crisp SVG of the logo: horizontal pixel runs with softly rounded ends, like the original mark. */
export function logoSVG({ size = 120, fg = '#fff', bg = null, cls = '' } = {}) {
  let runs = '';
  LOGO_ROWS.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== '#') { x++; continue; }
      let e = x;
      while (e < row.length && row[e] === '#') e++;
      runs += `<rect x="${x}" y="${y}" width="${e - x}" height="1.04" rx="0.32"/>`;
      x = e;
    }
  });
  const fill = `<g fill="${fg}">${runs}</g>`;
  return `<svg class="logo-svg ${cls}" viewBox="-2 -1 17 23" width="${size}" height="${Math.round(size * 23 / 17)}" shape-rendering="crispEdges" aria-label="Machiavelli Bourse">${bg ? `<rect x="-2" y="-1" width="17" height="23" fill="${bg}"/>` : ''}${fill}</svg>`;
}

// ------------------------------------------------------------------ colour utils
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hex(r, g, b) { return '#' + ((1 << 24) + (Math.round(r) << 16) + (Math.round(g) << 8) + Math.round(b)).toString(16).slice(1); }
export function shade(h, p) { const [r, g, b] = hex2rgb(h); const f = (c) => Math.max(0, Math.min(255, p < 0 ? c * (1 + p) : c + (255 - c) * p)); return rgb2hex(f(r), f(g), f(b)); }
function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }

// ------------------------------------------------------------------ sprite buffer
const R_SKIN = 1, R_HAIR = 2, R_CLOTH = 3, R_HIJAB = 4, R_DETAIL = 5, R_SHIRT = 6;
class Spr {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Array(w * h).fill(null); this.r = new Uint8Array(w * h); }
  px(x, y, col, reg = R_DETAIL) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h || !col) return; this.c[y * this.w + x] = col; this.r[y * this.w + x] = reg; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.c[y * this.w + x]; }
  reg(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.r[y * this.w + x]; }
  /** Fill every pixel whose centre satisfies test(x, y); colour may be a function of (x, y). */
  fill(test, col, reg, x0 = 0, y0 = 0, x1 = this.w, y1 = this.h) {
    for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) {
      if (test(x + 0.5, y + 0.5, x, y)) this.px(x, y, typeof col === 'function' ? col(x + 0.5, y + 0.5, x, y) : col, reg);
    }
  }
  rect(x, y, w, h, col, reg) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, col, reg); }
  line(x0, y0, x1, y1, col, reg) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) { this.px(x0, y0, col, reg); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  }
  outline(col = OUT) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.px(x, y, col, 9);
  }
  canvas(scale = 1) {
    const cv = document.createElement('canvas');
    cv.width = this.w * scale; cv.height = this.h * scale;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.c[y * this.w + x]; if (c) { ctx.fillStyle = c; ctx.fillRect(x * scale, y * scale, scale, scale); } }
    return cv;
  }
}
const inEll = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** Light from the upper-left: base / shadow / highlight bands across an ellipse. */
const shadeEll = (cx, cy, rx, ry, base, dark, light) => (x, y) => {
  const u = (x - cx) / rx, v = (y - cy) / ry;
  const d = u * 0.62 + v * 0.78;
  if (d > 0.5 || (u * u + v * v > 0.78 && d > 0.15)) return dark;
  if (light && d < -0.62) return light;
  return base;
};

// ------------------------------------------------------------------ characters
const BW = 52, BH = 80, CX = 26;
const cache = new Map();

/** av: { gender, skin, hair, hairColor, outfit, glasses, hijab, hijabColor, beard, tie, tieColor, accessory, age, mood } */
function buildBust(av, mood, blink, talk) {
  const s = new Spr(BW, BH);
  const g = av.gender || 'm';
  const skin = typeof av.skin === 'string' ? av.skin : SKINS[av.skin ?? 1];
  const skD = shade(skin, -0.2), skL = shade(skin, 0.18), skDD = shade(skin, -0.38);
  const hc = typeof av.hairColor === 'string' ? av.hairColor : HAIR_COLORS[av.hairColor ?? 0];
  const hcD = shade(hc, -0.35), hcL = shade(hc, 0.28);
  const cloth = typeof av.outfit === 'string' ? av.outfit : OUTFITS[av.outfit ?? 0];
  const clD = shade(cloth, -0.3), clL = shade(cloth, 0.16);
  const hijab = g === 'f' && av.hijab;
  const hj = av.hijabColor || '#7a3b52', hjD = shade(hj, -0.3), hjL = shade(hj, 0.18);
  const hair = av.hair || (g === 'm' ? 'short' : 'long');
  const galabeya = cloth === OUTFITS[5] || av.style === 'galabeya';
  const casual = av.tie === false || av.style === 'casual';
  const old = av.age === 'old';

  // 1. back hair
  if (!hijab) {
    if (hair === 'long') s.fill((x, y) => inEll(CX, 34, 15, 24)(x, y) && y > 12, shadeEll(CX, 34, 15, 24, hc, hcD, hcL), R_HAIR);
    if (hair === 'bob') s.fill((x, y) => inEll(CX, 28, 14.5, 15)(x, y) && y < 42, shadeEll(CX, 28, 14.5, 15, hc, hcD, hcL), R_HAIR);
    if (hair === 'curly_long') s.fill((x, y) => inEll(CX, 34, 17 + Math.sin(y * 1.3) * 1.2, 24)(x, y) && y > 10, shadeEll(CX, 34, 17, 24, hc, hcD, hcL), R_HAIR);
  }
  // 2. neck
  s.rect(CX - 4, 36, 9, 12, skD, R_SKIN);
  s.rect(CX - 4, 36, 3, 10, skin, R_SKIN);
  // 3. torso
  const tw = (y) => (y < 47 ? 0 : y < 57 ? 7 + (y - 47) * 1.45 : 22);
  s.fill((x, y) => y >= 46 && Math.abs(x - CX) <= tw(y), (x, y) => (x - CX > tw(y) - 3 ? clD : x - CX < -tw(y) + 3 && y > 52 ? clL : cloth), R_CLOTH);
  // arms separation
  for (let y = 60; y < BH; y++) { s.px(CX - 15, y, clD, R_CLOTH); s.px(CX + 15, y, clD, R_CLOTH); }
  if (galabeya) {
    s.fill((x, y) => y >= 45 && y <= 49 && Math.abs(x - CX) <= 6 - (y - 45), skD, R_SKIN);
    s.line(CX, 49, CX, 60, clD, R_CLOTH);
    s.line(CX - 6, 46, CX, 50, clD, R_CLOTH); s.line(CX + 6, 46, CX, 50, clD, R_CLOTH);
  } else if (casual) {
    s.fill((x, y) => y >= 45 && y <= 48 && Math.abs(x - CX) <= 5 - (y - 45) * 0.6, skD, R_SKIN);
    s.line(CX - 5, 46, CX - 2, 49, clD, R_CLOTH); s.line(CX + 5, 46, CX + 2, 49, clD, R_CLOTH); s.line(CX - 2, 49, CX + 2, 49, clD, R_CLOTH);
    if (av.print !== false) { s.rect(CX - 3, 60, 6, 4, clL, R_DETAIL); s.px(CX - 1, 61, GOLD); s.px(CX, 62, GOLD); s.px(CX + 1, 61, GOLD); }
  } else if (g === 'm' || av.style === 'suit') {
    s.fill((x, y) => y >= 46 && y <= 62 && Math.abs(x - CX) <= (62 - y) * 0.4, (x, y) => (x > CX + 1 ? '#d9d4c6' : '#f3efe4'), R_SHIRT);
    if (av.tie !== false && g === 'm') {
      const tc = av.tieColor || '#a8832a', tcD = shade(tc, -0.3);
      s.rect(CX - 1, 47, 3, 2, tcD, R_DETAIL);
      s.fill((x, y) => y >= 49 && y <= 62 && Math.abs(x - CX - 0.5) <= 1 + (y - 49) * 0.08, (x) => (x > CX + 1 ? tcD : tc), R_DETAIL);
    }
    for (let y = 47; y <= 64; y++) { const off = Math.round((62 - Math.min(y, 62)) * 0.4) + 1; s.px(CX - off, y, clD, R_CLOTH); s.px(CX + off, y, clD, R_CLOTH); }
    s.line(CX - 8, 48, CX - 5, 56, clL, R_CLOTH); s.line(CX + 8, 48, CX + 5, 56, clD, R_CLOTH);
  } else {
    // blouse
    s.fill((x, y) => y >= 46 && y <= 52 && Math.abs(x - CX) <= (52 - y) * 0.6, skD, R_SKIN);
    s.px(CX, 52, GOLD); s.px(CX - 1, 51, GOLD); s.px(CX + 1, 51, GOLD);
  }
  // 4. hijab drape (over shoulders)
  if (hijab) {
    s.fill((x, y) => inEll(CX, 30, 16, 20)(x, y) || (y > 36 && y < 58 && Math.abs(x - CX) < 17 - (y - 36) * 0.25), shadeEll(CX, 32, 16, 24, hj, hjD, hjL), R_HIJAB);
    s.line(CX - 9, 44, CX - 12, 56, hjD, R_HIJAB); s.line(CX + 7, 46, CX + 10, 57, hjD, R_HIJAB);
  }
  // 5. head / face
  if (hijab) {
    s.fill(inEll(CX, 28, 9.6, 11.6), shadeEll(CX, 28, 9.6, 11.6, skin, skD, skL), R_SKIN);
  } else {
    s.fill(inEll(CX - 12, 28, 2.2, 3.6), skD, R_SKIN); s.fill(inEll(CX + 12, 28, 2.2, 3.6), skD, R_SKIN);
    s.px(CX - 12, 28, skDD); s.px(CX + 12, 28, skDD);
    s.fill(inEll(CX, 26, 11.5, 13.6), shadeEll(CX, 26, 11.5, 13.6, skin, skD, skL), R_SKIN);
  }
  // 6. front hair
  if (!hijab) {
    const H = (test) => s.fill((x, y) => inEll(CX, 25, 12.6, 14.2)(x, y) && test(x, y), shadeEll(CX, 22, 12.6, 12, hc, hcD, hcL), R_HAIR);
    if (hair === 'short') H((x, y, ix) => y < 19.5 || (y < 21 && ix % 3 !== 1 && Math.abs(x - CX) < 10) || ((x < 16 || x > 36) && y < 28));
    if (hair === 'side') H((x, y) => y < 19 || (y < 22.5 && x < CX - 1) || (y < 21 && x < CX + 6) || ((x < 16 || x > 36) && y < 27));
    if (hair === 'buzz') s.fill((x, y, ix, iy) => inEll(CX, 25, 12.3, 14)(x, y) && (y < 18 || ((x < 15.5 || x > 36.5) && y < 26)) && (ix + iy) % 2 === 0, hc, R_HAIR);
    if (hair === 'buzz') s.fill((x, y, ix, iy) => inEll(CX, 25, 12.3, 14)(x, y) && (y < 18 || ((x < 15.5 || x > 36.5) && y < 26)) && (ix + iy) % 2 === 1, mix(hc, skin, 0.45), R_HAIR);
    if (hair === 'bald') { H((x, y) => (x < 16 || x > 36) && y > 21 && y < 30); s.px(CX - 5, 16, skL); s.px(CX - 4, 16, skL); s.px(CX - 5, 17, skL); }
    if (hair === 'curly' || hair === 'curly_long') {
      for (let i = 0; i < 9; i++) { const cx = 15 + i * 2.75, cy = 15 - Math.sin((i / 8) * Math.PI) * 4.5; s.fill(inEll(cx, cy, 3.6, 3.4), shadeEll(cx, cy, 3.6, 3.4, hc, hcD, hcL), R_HAIR); }
      H((x, y) => y < 17 || ((x < 16 || x > 36) && y < (hair === 'curly' ? 27 : 36)));
    }
    if (hair === 'long') H((x, y) => y < 18.5 || (y < 22 && x > CX + 1 && x < CX + 9) || ((x < 16.5 || x > 35.5) && y < 40));
    if (hair === 'bob') H((x, y) => y < 21 || ((x < 16.5 || x > 35.5) && y < 38));
    if (hair === 'bun') { s.fill(inEll(CX, 10, 5.2, 4.6), shadeEll(CX, 10, 5.2, 4.6, hc, hcD, hcL), R_HAIR); H((x, y) => y < 18.5 || ((x < 16 || x > 36) && y < 28)); }
  } else {
    // hijab frame around the face
    s.fill((x, y) => inEll(CX, 27, 11.6, 13.4)(x, y) && !inEll(CX, 28.4, 9.4, 11.2)(x, y), shadeEll(CX, 27, 11.6, 13.4, hj, hjD, hjL), R_HIJAB);
    s.fill((x, y) => y < 18.5 && inEll(CX, 27, 11.6, 13.4)(x, y), hj, R_HIJAB);
    s.line(CX - 8, 18, CX + 8, 18, hjL, R_HIJAB);
  }
  if (old) { s.line(CX - 4, 19, CX + 4, 19, skD, R_DETAIL); s.line(CX - 3, 21, CX + 3, 21, skD, R_DETAIL); }

  // 7. face features
  const brow = hijab || hair === 'bald' ? '#3a2a20' : shade(hc, -0.15);
  const eyeC = '#1c1418';
  const L = CX - 6, Rr = CX + 5; // left eye x, right eye x (2px wide each, symmetric about CX)
  const ey = 27;
  // brows
  const browPts = {
    neutral: [[0, 0], [1, 0], [2, 0], [3, 0]], happy: [[0, 0], [1, -1], [2, -1], [3, 0]], worried: [[0, 1], [1, 0], [2, 0], [3, -1]],
    angry: [[0, -1], [1, -1], [2, 0], [3, 1]], smug: [[0, 0], [1, 0], [2, 0], [3, 0]], shocked: [[0, -1], [1, -2], [2, -2], [3, -1]],
  }[mood] || [[0, 0], [1, 0], [2, 0], [3, 0]];
  for (const [i, dy] of browPts) { s.px(L - 1 + i, ey - 3 + dy, brow); s.px(Rr + 2 - i, ey - 3 + dy - (mood === 'smug' && i < 2 ? 1 : 0), brow); }
  if (blink) {
    for (const x of [L, L + 1, Rr, Rr + 1]) s.px(x, ey + 1, skDD);
  } else if (mood === 'happy') {
    for (const ex of [L, Rr]) { s.px(ex - 1, ey + 1, eyeC); s.px(ex, ey, eyeC); s.px(ex + 1, ey, eyeC); s.px(ex + 2, ey + 1, eyeC); }
  } else {
    for (const ex of [L, Rr]) {
      const tall = mood === 'shocked' ? 3 : 2;
      for (let j = 0; j < tall; j++) { s.px(ex, ey + j - (tall === 3 ? 1 : 0), eyeC); s.px(ex + 1, ey + j - (tall === 3 ? 1 : 0), eyeC); }
      s.px(ex + 1, ey - (tall === 3 ? 1 : 0), '#f4f0ff');
      if (mood === 'smug' || mood === 'angry') { s.px(ex, ey, skD); s.px(ex + 1, ey, skD); }
    }
  }
  if (g === 'f') { s.px(L - 1, ey - 1, eyeC); s.px(Rr + 2, ey - 1, eyeC); }
  // nose
  s.px(CX, 30, skD); s.px(CX + 1, 31, skD); s.px(CX, 31, skDD);
  // blush
  if (mood === 'happy' || mood === 'smug' || g === 'f') { const bl = mix(skin, '#e86a6a', 0.35); s.px(L - 1, 31, bl); s.px(L, 31, bl); s.px(Rr + 1, 31, bl); s.px(Rr + 2, 31, bl); }
  // beard (under the mouth)
  if (g === 'm' && av.beard === 'beard') s.fill((x, y) => inEll(CX, 26, 11.6, 13.8)(x, y) && (y > 31 || ((x < 16.5 || x > 35.5) && y > 25)), (x, y) => (x > CX + 5 ? hcD : hc), R_HAIR);
  if (g === 'm' && av.beard === 'stubble') s.fill((x, y, ix, iy) => inEll(CX, 26, 11.4, 13.6)(x, y) && y > 31 && (ix + iy) % 2 === 0, mix(skin, hc, 0.45), R_DETAIL);
  // mouth
  const lip = g === 'f' ? '#a8404e' : shade(skin, -0.45);
  const my = 34;
  if (talk) {
    s.rect(CX - 2, my - 1, 5, 3, '#3a1018'); s.rect(CX - 1, my - 1, 3, 1, '#f4efe6'); s.px(CX, my + 1, '#c0485a');
  } else {
    const m = {
      happy: [[-3, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, -1]], neutral: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]],
      worried: [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]], smug: [[-2, 0], [-1, 0], [0, 0], [1, -1], [2, -1], [3, -2]],
      angry: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]], shocked: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1], [-2, 0], [2, 0]],
    }[mood] || [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]];
    for (const [dx, dy] of m) s.px(CX + dx, my + dy, lip);
    if (mood === 'happy') { s.px(CX - 1, my + 1, '#3a1018'); s.px(CX, my + 1, '#3a1018'); s.px(CX + 1, my + 1, '#3a1018'); }
    if (mood === 'shocked') s.px(CX, my, '#3a1018');
  }
  if (g === 'm' && (av.beard === 'mustache' || av.beard === 'beard')) { s.line(CX - 3, 32, CX + 3, 32, hc, R_HAIR); s.px(CX - 4, 33, hc, R_HAIR); s.px(CX + 4, 33, hc, R_HAIR); }
  // glasses
  if (av.glasses) {
    const fc = av.glassesColor || '#1c1418';
    for (const x0 of [L - 2, Rr - 2]) {
      for (let i = 0; i < 6; i++) { s.px(x0 + i, ey - 2, fc); s.px(x0 + i, ey + 2, fc); }
      for (let j = -2; j <= 2; j++) { s.px(x0, ey + j, fc); s.px(x0 + 5, ey + j, fc); }
      s.px(x0 + 1, ey - 1, '#dfe9ff');
    }
    s.line(CX - 2, ey - 1, CX + 2, ey - 1, fc); s.px(L - 3, ey - 1, fc); s.px(Rr + 4, ey - 1, fc);
  }
  // accessories
  if (av.accessory === 'badge') { s.rect(CX + 7, 60, 7, 5, '#f1ece0'); s.rect(CX + 8, 61, 2, 3, '#7a8aa0'); s.line(CX + 11, 61, CX + 13, 61, '#555'); s.line(CX + 11, 63, CX + 12, 63, '#555'); }
  if (av.accessory === 'phone') { s.rect(CX - 13, 55, 4, 7, '#16161c'); s.line(CX - 13, 55, CX - 10, 55, GOLD); }
  if (av.accessory === 'beads') for (let i = 0; i < 7; i++) s.px(CX + 10 + (i % 2), 62 + i * 2, i === 6 ? GOLD : '#7a4b1f');
  if (av.accessory === 'mic') { s.rect(CX + 9, 56, 3, 3, '#222'); s.rect(CX + 10, 59, 1, 6, '#555'); }
  if (av.accessory === 'pen') s.line(CX - 12, 54, CX - 12, 60, '#2a4a8a');

  // 8. inner outlines: hair / hijab meeting skin gets its darker tone
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const r = s.reg(x, y);
    if ((r === R_HAIR || r === R_HIJAB) && [s.reg(x, y + 1), s.reg(x - 1, y), s.reg(x + 1, y)].includes(R_SKIN)) s.px(x, y, r === R_HAIR ? hcD : hjD, r);
  }
  s.outline();
  return s;
}

function key(av, mood, blink, talk) { return JSON.stringify([av, mood, blink, talk]); }
/** Cached canvas of a character (52×80 logical pixels). */
export function bust(av, { mood, blink = false, talk = false, dim = false } = {}) {
  const md = mood || av.mood || 'neutral';
  const k = key(av, md, blink, talk) + (dim ? 'd' : '');
  if (cache.has(k)) return cache.get(k);
  let cv;
  if (dim) {
    const base = bust(av, { mood: md, blink, talk });
    cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height;
    const c = cv.getContext('2d'); c.drawImage(base, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(14,10,26,0.42)'; c.fillRect(0, 0, cv.width, cv.height);
  } else cv = buildBust(av, md, blink, talk).canvas(1);
  cache.set(k, cv);
  return cv;
}
const urlCache = new Map();
/** <img> of a character for HTML templates. crop: 'bust' (whole) | 'face' (head only, square). */
export function pxAvatar(av, size = 96, { mood, crop = 'bust', cls = '' } = {}) {
  const md = mood || av?.mood || 'neutral';
  const k = key(av, md, false, false) + crop;
  let url = urlCache.get(k);
  if (!url) {
    const src = bust(av || {}, { mood: md });
    const cv = document.createElement('canvas');
    if (crop === 'face') { cv.width = 36; cv.height = 36; cv.getContext('2d').drawImage(src, 8, 6, 36, 36, 0, 0, 36, 36); }
    else { cv.width = BW; cv.height = BH; cv.getContext('2d').drawImage(src, 0, 0); }
    url = cv.toDataURL();
    urlCache.set(k, url);
  }
  const h = crop === 'face' ? size : Math.round(size * BH / BW);
  return `<img class="pxi ${crop} ${cls}" src="${url}" width="${size}" height="${h}" alt="" draggable="false"/>`;
}

// ------------------------------------------------------------------ tiny people (crowds, walkers)
const LOOKS = [];
for (let i = 0; i < 24; i++) {
  LOOKS.push({
    skin: SKINS[i % 5], hair: HAIR_COLORS[(i * 3) % 4], shirt: ['#d8d2c2', '#2e4a7a', '#7a2e3a', '#3a6a4a', '#c7a03a', '#5a5a66', '#e9e2cf', '#8a5a9a'][i % 8],
    pants: ['#2a2a34', '#3a3226', '#1f2a44'][i % 3], hijab: i % 5 === 2 ? ['#7a3b52', '#2c4a7a', '#5b3a6b', '#3a5a4a'][i % 4] : null, gal: i % 7 === 3,
  });
}
const tinyCache = new Map();
function tiny(look, frame, sit = false) {
  const k = JSON.stringify([look, frame, sit]);
  if (tinyCache.has(k)) return tinyCache.get(k);
  const s = new Spr(9, 17);
  // head
  s.rect(3, 2, 3, 3, look.skin);
  if (look.hijab) { s.rect(2, 1, 5, 2, look.hijab); s.px(2, 3, look.hijab); s.px(6, 3, look.hijab); s.rect(2, 5, 5, 1, look.hijab); }
  else { s.rect(3, 1, 3, 1, look.hair); s.px(2, 2, look.hair); }
  // body
  s.rect(2, 6, 5, sit ? 4 : 5, look.shirt);
  s.px(1, 7, look.shirt); s.px(7, 7, look.shirt);
  s.px(1, 9, look.skin); s.px(7, 9, look.skin);
  if (!sit) {
    if (look.gal) s.rect(2, 11, 5, 4, look.shirt);
    else if (frame % 2 === 0) { s.rect(3, 11, 1, 4, look.pants); s.rect(5, 11, 1, 4, look.pants); }
    else { s.rect(2, 11, 1, 4, look.pants); s.rect(6, 11, 1, 4, look.pants); s.rect(4, 11, 1, 2, look.pants); }
    s.px(frame % 2 ? 2 : 3, 15, '#151515'); s.px(frame % 2 ? 6 : 5, 15, '#151515');
  }
  s.outline('#18121c');
  const cv = s.canvas(1);
  tinyCache.set(k, cv);
  return cv;
}

// ------------------------------------------------------------------ pixel font (3×5) for LED boards and signs
const FONT = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111',
  6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', A: '010101111101101', B: '110101110101110',
  C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
  O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  '.': '000000000000010', ',': '000000000010100', '%': '101001010100101', '+': '000010111010000', '-': '000000111000000',
  '^': '000010111000000', v: '000111010000000', ':': '000010000010000', '/': '001001010100100', ' ': '000000000000000', '|': '010010010010010',
  '$': '011110010011110', '!': '010010010000010', '#': '101111101111101',
};
export function textWidth(str) { return String(str).length * 4; }
function ptext(ctx, str, x, y, col) {
  ctx.fillStyle = col;
  let cx = Math.round(x);
  for (const ch of String(str).toUpperCase()) {
    const g = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3), Math.round(y) + Math.floor(i / 3), 1, 1);
    cx += 4;
  }
}

// ------------------------------------------------------------------ drawing helpers on a 2D context
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function D(ctx) {
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const px = (x, y, c) => r(x, y, 1, 1, c);
  /** ordered dither of c2 over c1 at level 0..1 */
  const dith = (x, y, w, h, c1, c2, lvl) => {
    r(x, y, w, h, c1);
    ctx.fillStyle = c2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] < lvl * 16) ctx.fillRect(x + i, y + j, 1, 1);
  };
  /** vertical gradient through a list of colours, dithered between bands */
  const vg = (x, y, w, h, cols) => {
    const seg = h / (cols.length - 1);
    for (let j = 0; j < h; j++) {
      const t = j / seg, i = Math.min(cols.length - 2, Math.floor(t)), f = t - i;
      for (let q = 0; q < w; q++) px(x + q, y + j, BAYER[((y + j) & 3) * 4 + ((x + q) & 3)] < f * 16 ? cols[i + 1] : cols[i]);
    }
  };
  const ell = (cx, cy, rx, ry, c) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) px(x, y, c); };
  const line = (x0, y0, x1, y1, c) => {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  };
  const text = (s, x, y, c) => ptext(ctx, s, x, y, c);
  /** a framed window showing sky (day/night) and a mini skyline */
  const windowView = (x, y, w, h, night, frame = '#e9e2cf') => {
    vg(x, y, w, h, night ? ['#0b1030', '#1c2350', '#3a2a50'] : ['#7fb8e6', '#bcdcf0', '#f6d6a0']);
    const sk = night ? '#141830' : '#8a7aa0';
    for (let i = 0; i < w; i += 5) { const bh = 4 + ((i * 7 + x) % 9); r(x + i, y + h - bh, 4, bh, sk); if (night && (i + x) % 3 === 0) px(x + i + 1, y + h - bh + 2, '#ffd27a'); }
    r(x - 2, y - 2, w + 4, 2, frame); r(x - 2, y + h, w + 4, 2, frame); r(x - 2, y, 2, h, frame); r(x + w, y, 2, h, frame); r(x + Math.floor(w / 2) - 1, y, 2, h, frame); r(x, y + Math.floor(h / 2) - 1, w, 2, frame);
  };
  const plant = (x, y) => { r(x, y, 8, 7, '#8a4a2a'); r(x, y, 8, 1, '#a86a3a'); for (const [dx, dy, c] of [[1, -6, '#2f6a3a'], [4, -9, '#3f8a4a'], [6, -5, '#2f6a3a'], [2, -3, '#4fa05a'], [5, -2, '#3f8a4a']]) ell(x + dx, y + dy, 2.5, 3.5, c); };
  return { r, px, dith, vg, ell, line, text, windowView, plant, ctx };
}

// ------------------------------------------------------------------ location backdrops (static part)
const SCENES = {
  home(d, W, H, night) {
    const c = W / 2;
    d.r(0, 0, W, H, '#d8c19a');
    for (let x = 0; x < W; x += 8) { d.r(x, 0, 1, 112, '#cbb088'); d.r(x + 4, 0, 1, 112, '#e2cfaa'); }
    d.r(0, 0, W, 4, '#b89a70'); d.r(0, 108, W, 4, '#8a5a3a');
    d.vg(0, 112, W, 48, ['#9a6a42', '#7a4e30']);
    for (let x = (c % 16) - 16; x < W; x += 16) d.r(x, 112, 1, 48, '#6a4228');
    // window
    d.windowView(c + 40, 22, 56, 46, night);
    d.r(c + 36, 18, 6, 60, '#9a3a4a'); d.r(c + 94, 18, 6, 60, '#9a3a4a'); d.r(c + 34, 16, 68, 3, '#5a3a2a');
    // TV on a cabinet
    d.r(c - 112, 74, 60, 22, '#5a3a24'); d.r(c - 112, 74, 60, 2, '#7a5a3a'); d.r(c - 100, 80, 10, 1, '#3a2414'); d.r(c - 74, 80, 10, 1, '#3a2414');
    d.r(c - 108, 38, 52, 34, '#18181e'); d.r(c - 105, 41, 46, 26, '#0d1a14');
    d.r(c - 84, 72, 8, 2, '#18181e');
    // framed photo + clock
    d.r(c - 30, 24, 22, 18, '#8a6a2a'); d.r(c - 28, 26, 18, 14, '#c8b48a'); d.ell(c - 22, 31, 3, 3, '#6a4a3a'); d.ell(c - 15, 32, 3, 3, '#5a3a4a'); d.r(c - 25, 34, 6, 6, '#4a3a5a'); d.r(c - 18, 35, 6, 5, '#6a2a3a');
    d.ell(c + 12, 28, 7, 7, '#5a3a24'); d.ell(c + 12, 28, 6, 6, '#f4ecd8');
    // sofa
    d.r(c - 70, 86, 100, 10, '#7a2f45'); d.r(c - 74, 92, 108, 22, '#8a3a52'); d.r(c - 78, 90, 8, 24, '#6a2a3e'); d.r(c + 30, 90, 8, 24, '#6a2a3e');
    for (let i = 0; i < 3; i++) d.r(c - 66 + i * 32, 96, 30, 2, '#6a2a3e');
    d.r(c - 60, 88, 12, 9, '#d4a937'); d.r(c + 10, 88, 12, 9, '#2c6a5a');
    // carpet
    d.r(c - 90, 128, 180, 26, '#7a2a2a'); d.r(c - 86, 131, 172, 20, '#a8402a');
    for (let x = c - 80; x < c + 80; x += 10) { d.px(x, 141, '#d4a937'); d.px(x + 1, 140, '#d4a937'); d.px(x + 1, 142, '#d4a937'); d.px(x + 2, 141, '#d4a937'); }
    d.plant(c + 110, 104);
    // tea tray
    d.r(c + 46, 104, 28, 3, '#6a4226'); d.r(c + 58, 107, 4, 14, '#5a3a24'); d.r(c + 50, 98, 4, 6, '#c8e0e8'); d.r(c + 50, 101, 4, 3, '#a8402a');
  },
  broker(d, W, H, night) {
    const c = W / 2;
    d.vg(0, 0, W, 112, ['#1c2a44', '#22324e']);
    for (let x = (c % 24); x < W; x += 24) d.r(x, 0, 2, 112, '#16223a');
    d.r(0, 112, W, 48, '#141c2c'); for (let x = 0; x < W; x += 12) d.r(x, 112, 1, 48, '#1a2436');
    // LED board
    d.r(0, 8, W, 13, '#05070c'); d.r(0, 7, W, 1, '#3a4a6a'); d.r(0, 21, W, 1, '#3a4a6a');
    // big window wall
    d.windowView(c - 150, 32, 60, 40, night, '#3a4a6a');
    d.windowView(c + 90, 32, 60, 40, night, '#3a4a6a');
    // logo wall
    d.r(c - 40, 30, 80, 26, '#0f1626'); d.r(c - 38, 32, 76, 22, '#1a2440'); d.text('NILE SEC', c - 15, 39, '#d4a937'); d.r(c - 30, 48, 60, 1, '#d4a937');
    // desks with monitors
    for (const dx of [-120, -70, 70, 120]) {
      d.r(c + dx - 18, 78, 36, 4, '#5a6a84'); d.r(c + dx - 16, 82, 2, 30, '#3a4a64'); d.r(c + dx + 14, 82, 2, 30, '#3a4a64');
      d.r(c + dx - 14, 62, 13, 10, '#0a0e16'); d.r(c + dx + 1, 62, 13, 10, '#0a0e16'); d.r(c + dx - 9, 72, 2, 6, '#2a3a54'); d.r(c + dx + 6, 72, 2, 6, '#2a3a54');
    }
    // service counter
    d.r(c - 56, 90, 112, 6, '#c9b48a'); d.r(c - 54, 96, 108, 22, '#8a6a3a'); d.r(c - 54, 100, 108, 2, '#6a4a2a');
    d.text('SERVICE', c - 13, 106, '#e9d9a8');
    d.r(c + 26, 82, 10, 8, '#e9e2cf'); d.r(c + 27, 83, 8, 1, '#8a8aa0'); d.r(c + 27, 85, 6, 1, '#8a8aa0');
    d.plant(c - 150, 104); d.plant(c + 144, 104);
    // water cooler
    d.r(c + 160, 70, 10, 34, '#d8dde8'); d.r(c + 161, 60, 8, 10, '#7ab0e8');
  },
  bank(d, W, H) {
    const c = W / 2;
    d.vg(0, 0, W, 112, ['#efe6d0', '#e2d6ba']);
    d.r(0, 0, W, 10, '#c8b890'); d.r(0, 10, W, 2, '#a8946a');
    for (let x = (c % 52) - 52; x < W; x += 52) { d.r(x + 6, 12, 12, 96, '#f7f0de'); d.r(x + 6, 12, 2, 96, '#fffaf0'); d.r(x + 16, 12, 2, 96, '#d8ccb0'); d.r(x + 3, 12, 18, 4, '#d8ccb0'); d.r(x + 3, 104, 18, 4, '#d8ccb0'); }
    d.vg(0, 112, W, 48, ['#cdbf9e', '#b8a880']);
    for (let x = 0; x < W; x += 16) for (let y = 112; y < H; y += 16) d.r(x + ((y / 16) % 2) * 8, y, 8, 8, '#c4b48e');
    // tellers
    d.r(c - 130, 72, 260, 6, '#8a6a4a'); d.r(c - 130, 78, 260, 34, '#6a4a2a');
    for (let i = 0; i < 4; i++) {
      const x = c - 122 + i * 64;
      d.r(x, 40, 52, 32, '#bcd4e6'); d.r(x, 40, 52, 1, '#8a6a4a'); d.r(x, 40, 1, 32, '#8a6a4a'); d.r(x + 51, 40, 1, 32, '#8a6a4a');
      d.r(x + 4, 42, 2, 28, '#e4f0f8'); d.r(x + 18, 64, 16, 8, '#a8c0d4');
      d.r(x + 18, 30, 16, 8, '#2a3a5a'); d.text(String(i + 1), x + 24, 32, '#ffd27a');
    }
    // queue display
    d.r(c - 20, 14, 40, 13, '#1a0a0a'); d.r(c - 21, 13, 42, 1, '#8a6a4a');
    // chairs
    for (let i = 0; i < 6; i++) { const x = c - 75 + i * 26; d.r(x, 122, 16, 4, '#2c4a7a'); d.r(x, 114, 16, 8, '#3a5a8a'); d.r(x + 1, 126, 2, 8, '#444'); d.r(x + 13, 126, 2, 8, '#444'); }
    d.plant(c + 140, 104); d.plant(c - 148, 104);
  },
  cafe(d, W, H, night) {
    const c = W / 2;
    // tiles
    d.r(0, 0, W, 112, '#e8e4d8');
    for (let x = 0; x < W; x += 8) for (let y = 40; y < 112; y += 8) { d.r(x, y, 8, 8, ((x + y) / 8) % 2 ? '#2e6a9a' : '#e8e4d8'); d.px(x + 3, y + 3, '#d4a937'); d.px(x + 4, y + 4, '#d4a937'); }
    d.r(0, 0, W, 40, '#5a3a24'); d.r(0, 38, W, 2, '#3a2414');
    // street through the door
    d.r(c - 150, 46, 44, 66, '#3a2414'); d.windowView(c - 146, 50, 36, 34, night, '#3a2414'); d.r(c - 146, 86, 36, 26, night ? '#2a2430' : '#bca27a');
    // shelf with shisha & glasses
    d.r(c - 60, 24, 120, 3, '#8a5a3a');
    for (let i = 0; i < 6; i++) { const x = c - 54 + i * 20; d.r(x, 12, 4, 12, i % 2 ? '#2e8a6a' : '#c8402a'); d.r(x - 1, 22, 6, 2, '#d4a937'); d.r(x + 1, 6, 2, 6, '#888'); }
    // mirror
    d.r(c + 70, 46, 50, 36, '#8a6a2a'); d.vg(c + 72, 48, 46, 32, ['#c8d8e0', '#9ab0bc']); d.line(c + 76, 76, c + 94, 52, '#e8f0f4');
    // two black-and-white posters of the café's (fictional) old comedies
    for (const [px0, w, h, face] of [[c - 98, 24, 34, 0], [c + 40, 26, 34, 1]]) {
      d.r(px0 - 1, 43, w + 2, h + 2, '#1a1410'); d.vg(px0, 44, w, h, ['#d8d4cc', '#7a7670']);
      const fx = px0 + w / 2;
      d.ell(fx, 56, 6, 7, '#efece6'); d.r(fx - 6, 48, 12, 4, face ? '#2a2a2a' : '#4a4a4a');
      if (!face) { d.r(fx - 4, 45, 8, 4, '#3a3a3a'); d.r(fx - 1, 44, 2, 1, '#111'); }
      d.px(fx - 2, 55, '#111'); d.px(fx + 2, 55, '#111'); d.r(fx - 3, 59, 6, 1, '#222'); d.r(fx - 2, 60, 4, 1, '#444');
      d.r(fx - 8, 63, 16, 6, '#3a3a3a');
      d.r(px0 + 2, 71, w - 4, 2, '#111'); d.r(px0 + 4, 74, w - 8, 1, '#333');
    }
    // TV
    d.r(c - 36, 46, 72, 40, '#18181e'); d.r(c - 33, 49, 66, 32, '#0a1410');
    // floor
    d.vg(0, 112, W, 48, ['#6a4226', '#4a2c18']);
    // marble tables + wicker chairs
    for (const dx of [-100, 0, 100]) {
      d.ell(c + dx, 116, 16, 4, '#e8e4dc'); d.ell(c + dx, 115, 16, 3, '#f8f4ec'); d.r(c + dx - 1, 118, 3, 20, '#3a3a40'); d.r(c + dx - 6, 137, 13, 2, '#3a3a40');
      for (const sx of [-24, 18]) { d.r(c + dx + sx, 112, 7, 3, '#c88a4a'); d.r(c + dx + sx, 104, 2, 10, '#a86a3a'); d.r(c + dx + sx + 1, 115, 1, 18, '#a86a3a'); d.r(c + dx + sx + 5, 115, 1, 18, '#a86a3a'); }
      d.r(c + dx - 6, 110, 4, 4, '#c8e0e8'); d.r(c + dx - 6, 112, 4, 2, '#a8402a');
    }
    // backgammon
    d.r(c + 92, 108, 16, 6, '#5a3014'); d.r(c + 93, 109, 6, 4, '#e8d8b0'); d.r(c + 101, 109, 6, 4, '#e8d8b0'); d.px(c + 95, 110, '#111'); d.px(c + 103, 111, '#a02020');
    // hanging lamps
    for (const dx of [-70, 70]) { d.r(c + dx, 0, 1, 18, '#3a2414'); d.r(c + dx - 5, 18, 11, 4, '#d4a937'); d.r(c + dx - 3, 22, 7, 1, '#fff2c0'); }
  },
  research(d, W, H, night) {
    const c = W / 2;
    d.vg(0, 0, W, 112, ['#20383a', '#2a4446']);
    d.vg(0, 112, W, 48, ['#1a2a2c', '#121e20']);
    // bookshelves left
    for (let s = 0; s < 4; s++) {
      const y = 16 + s * 22; d.r(c - 160, y + 18, 70, 3, '#5a3a24');
      for (let i = 0; i < 16; i++) { const h = 12 + ((i * 7 + s * 3) % 6); d.r(c - 158 + i * 4, y + 18 - h, 3, h, ['#a83a3a', '#2e5a9a', '#d4a937', '#3a7a5a', '#e8e1d0', '#6a3a7a'][(i + s) % 6]); }
    }
    d.r(c - 162, 12, 4, 100, '#5a3a24'); d.r(c - 88, 12, 4, 100, '#5a3a24');
    // whiteboard with a chart
    d.r(c - 70, 18, 96, 58, '#c0c8cc'); d.r(c - 68, 20, 92, 54, '#f4f6f4');
    d.line(c - 62, 68, c - 62, 26, '#556'); d.line(c - 62, 68, c + 20, 68, '#556');
    const pts = [[-60, 62], [-48, 54], [-38, 58], [-26, 44], [-14, 48], [0, 34], [16, 28]];
    for (let i = 1; i < pts.length; i++) d.line(c + pts[i - 1][0], pts[i - 1][1], c + pts[i][0], pts[i][1], '#1f8a4a');
    d.text('FCF', c - 56, 24, '#a83a3a'); d.text('ND/E', c - 8, 24, '#2e5a9a');
    // bar chart poster
    d.r(c + 40, 20, 50, 44, '#e8e1d0'); for (let i = 0; i < 5; i++) { const h = [12, 22, 16, 30, 26][i]; d.r(c + 46 + i * 8, 58 - h, 6, h, i === 3 ? '#d4a937' : '#3a8a8a'); }
    // window + clock
    d.windowView(c + 104, 26, 44, 40, night, '#5a6a6a');
    d.ell(c + 40, 80, 0.1, 0.1, '#000');
    // desk with papers & monitor
    d.r(c - 60, 92, 150, 5, '#6a4a2a'); d.r(c - 58, 97, 146, 20, '#4a3420');
    d.r(c + 40, 70, 26, 18, '#0a0e14'); d.r(c + 42, 72, 22, 14, '#0e2a26'); d.r(c + 51, 88, 4, 4, '#2a2a30');
    for (let i = 0; i < 4; i++) d.r(c - 50 + i * 3, 86 - i * 2, 22, 2, i % 2 ? '#f4efe0' : '#e4dcc8');
    d.r(c - 20, 84, 18, 8, '#e8e1d0'); d.text('10K', c - 17, 86, '#333');
    d.r(c + 10, 86, 6, 6, '#c8402a'); d.r(c + 16, 87, 2, 3, '#c8402a');
  },
  regulator(d, W, H) {
    const c = W / 2;
    d.vg(0, 0, W, 112, ['#262a34', '#30343e']);
    d.vg(0, 112, W, 48, ['#1e2128', '#15171c']);
    // wall of screens
    for (let row = 0; row < 3; row++) for (let i = -3; i <= 3; i++) {
      const x = c + i * 30 - 13, y = 6 + row * 20;
      d.r(x - 1, y - 1, 28, 18, '#0a0c10'); d.r(x, y, 26, 16, '#0c1a22');
    }
    // case corkboard
    d.r(c - 170, 20, 50, 60, '#5a4a32'); d.r(c - 168, 22, 46, 56, '#b8945a');
    for (let i = 0; i < 6; i++) { const x = c - 164 + (i % 3) * 14, y = 26 + Math.floor(i / 3) * 24; d.r(x, y, 11, 14, '#f2ead6'); d.px(x + 5, y, '#c8402a'); }
    d.line(c - 159, 26, c - 131, 50, '#c8402a'); d.line(c - 145, 26, c - 159, 50, '#c8402a');
    // flag
    d.r(c + 140, 16, 2, 80, '#aaa'); d.r(c + 142, 18, 22, 6, '#1f6a4a'); d.r(c + 142, 24, 22, 6, '#f4f4f4'); d.r(c + 142, 30, 22, 6, '#c9a45c'); d.px(c + 152, 26, GOLD); d.px(c + 153, 27, GOLD);
    // desks with operators (seated backs)
    d.r(c - 120, 96, 240, 5, '#4a4e5a'); d.r(c - 118, 101, 236, 16, '#3a3e48');
    for (const dx of [-90, -40, 40, 90]) { d.r(c + dx - 10, 82, 20, 13, '#0a0c10'); d.r(c + dx - 9, 83, 18, 11, '#11303a'); d.r(c + dx - 1, 95, 2, 2, '#222'); }
    d.r(c - 20, 70, 40, 10, '#1a1c22'); d.text('FRA', c - 5, 72, '#d4a937');
  },
  exchange(d, W, H) {
    const c = W / 2;
    // arched hall with a dome
    d.vg(0, 0, W, 112, ['#3a2a1a', '#5a442a']);
    for (let x = (c % 60) - 60; x < W; x += 60) {
      d.r(x + 6, 24, 48, 70, '#2a1d12');
      d.ell(x + 30, 30, 24, 14, '#2a1d12');
      d.vg(x + 10, 28, 40, 60, ['#f3d79a', '#c89a5a']);
      d.r(x + 29, 28, 2, 60, '#5a442a'); d.r(x + 10, 54, 40, 2, '#5a442a');
      d.r(x + 2, 20, 6, 90, '#8a6a3a'); d.r(x + 2, 20, 2, 90, '#a8885a');
    }
    d.r(0, 94, W, 18, '#6a4e2e'); d.r(0, 94, W, 2, '#d4a937');
    d.vg(0, 112, W, 48, ['#4a3420', '#2a1c10']);
    for (let x = 0; x < W; x += 20) d.r(x, 112, 1, 48, '#3a2818');
    // big board frame
    d.r(c - 140, 2, 280, 18, '#0a0806'); d.r(c - 141, 1, 282, 1, GOLD); d.r(c - 141, 20, 282, 1, GOLD);
  },
  kiosk(d, W, H, night) {
    const c = W / 2;
    d.vg(0, 0, W, 70, night ? ['#0b1030', '#2a2a50'] : ['#9cc8ea', '#f2d6a8']);
    // street buildings
    for (let x = (c % 40) - 40; x < W; x += 40) { const h = 40 + ((x * 13) % 30 + 30) % 30; d.r(x, 90 - h, 38, h, night ? '#2a2638' : '#b88a6a'); for (let j = 90 - h + 6; j < 84; j += 10) for (let i = 4; i < 34; i += 8) d.r(x + i, j, 4, 5, night ? ((i + j) % 3 ? '#1a1828' : '#ffd27a') : '#6a8aa8'); }
    d.r(0, 90, W, 70, night ? '#2a2630' : '#a89070'); d.r(0, 112, W, 48, night ? '#24202a' : '#8a7458');
    // the kiosk
    d.r(c - 60, 30, 120, 10, '#1f6a4a'); for (let i = 0; i < 12; i++) d.r(c - 60 + i * 10, 40, 10, 4, i % 2 ? '#1f6a4a' : '#f2ead6');
    d.r(c - 56, 44, 112, 60, '#7a5a3a'); d.r(c - 52, 48, 104, 40, '#4a3420');
    // magazines & newspapers hanging
    const cols = ['#e8e1d0', '#c8402a', '#2e5a9a', '#d4a937', '#e8e1d0', '#3a7a5a', '#e8e1d0', '#8a3a7a'];
    for (let i = 0; i < 8; i++) { d.r(c - 48 + i * 12, 50, 10, 14, cols[i]); d.r(c - 47 + i * 12, 52, 8, 1, '#333'); d.r(c - 47 + i * 12, 55, 6, 1, '#777'); d.r(c - 47 + i * 12, 57, 7, 1, '#777'); }
    for (let i = 0; i < 6; i++) { d.r(c - 44 + i * 15, 68, 13, 16, '#f2ead6'); d.r(c - 43 + i * 15, 70, 11, 2, '#222'); d.r(c - 43 + i * 15, 74, 5, 5, '#888'); }
    d.r(c - 60, 88, 120, 6, '#5a3a24'); d.r(c - 58, 94, 116, 16, '#6a4a2a');
    for (let i = 0; i < 5; i++) d.r(c - 50 + i * 22, 84, 16, 4, '#f2ead6');
    // bottles fridge
    d.r(c + 70, 54, 24, 50, '#c8d8e8'); d.r(c + 72, 56, 20, 44, '#8ab0d0'); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) d.r(c + 74 + j * 6, 58 + i * 10, 3, 8, ['#c8402a', '#2e8a4a', '#d4a937'][j]);
  },
  souk(d, W, H, night) {
    const c = W / 2;
    // an old covered market: arches, brass lamps, glittering windows
    d.vg(0, 0, W, 112, night ? ['#1a1020', '#3a2030'] : ['#6a3a22', '#9a5a32']);
    for (let x = (c % 56) - 56; x < W; x += 56) { d.ell(x + 28, 22, 26, 18, night ? '#2a1828' : '#7a4426'); d.r(x + 2, 22, 52, 90, night ? '#2a1828' : '#7a4426'); d.r(x, 4, 4, 108, '#4a2414'); }
    d.vg(0, 112, W, 48, ['#5a3a24', '#3a2414']);
    for (let x = (c % 20) - 20; x < W; x += 20) d.r(x, 112, 10, 48, 'rgba(0,0,0,0.12)');
    // the gold shop window
    d.r(c - 92, 28, 184, 64, '#2a1a0a'); d.r(c - 88, 32, 176, 56, '#120c06');
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
      const x = c - 82 + i * 19, y = 38 + row * 17;
      if ((i + row) % 3 === 0) { d.ell(x + 6, y + 6, 5, 5, '#d4a937'); d.ell(x + 6, y + 6, 3, 3, '#120c06'); }
      else if ((i + row) % 3 === 1) { d.r(x + 1, y + 3, 12, 5, '#e8c35a'); d.r(x + 2, y + 4, 10, 1, '#fff2b0'); }
      else { d.line(x, y + 2, x + 6, y + 10, '#d4a937'); d.line(x + 6, y + 10, x + 12, y + 2, '#d4a937'); d.ell(x + 6, y + 10, 2, 2, '#c8202a'); }
    }
    d.r(c - 96, 20, 192, 8, '#1f4a3a'); d.text('GOLD 21 · 24', c - 30, 22, '#d4a937');
    // counter with scale
    d.r(c - 100, 92, 200, 6, '#b08a4a'); d.vg(c - 98, 98, 196, 16, ['#6a4422', '#4a2c14']);
    d.r(c + 52, 80, 2, 12, '#c8a040'); d.r(c + 40, 80, 26, 2, '#c8a040'); d.ell(c + 42, 86, 5, 2, '#d4a937'); d.ell(c + 64, 86, 5, 2, '#d4a937');
    // lamps
    for (const dx of [-120, 120]) { d.r(c + dx, 0, 1, 14, '#3a2a1a'); d.ell(c + dx, 18, 5, 5, '#d4a937'); d.ell(c + dx, 18, 3, 3, '#fff2b0'); }
  },
  studio(d, W, H) {
    const c = W / 2;
    d.vg(0, 0, W, 112, ['#0a0e1e', '#16204a']);
    for (let i = 0; i < 9; i++) { const x = c - 160 + i * 40; d.line(x, 0, x + 20, 112, '#1a2858'); }
    // giant screen
    d.r(c - 100, 10, 200, 70, '#05070c'); d.r(c - 102, 8, 204, 2, '#2a4a9a'); d.r(c - 102, 80, 204, 2, '#2a4a9a');
    // desk
    d.r(c - 90, 92, 180, 6, '#d4a937'); d.vg(c - 86, 98, 172, 20, ['#1a2a5a', '#0f1a3a']); d.text('BOURSA TV', c - 18, 104, '#d4a937');
    d.vg(0, 112, W, 48, ['#0f1428', '#080a14']);
    // spot lights
    for (const dx of [-140, 140]) { d.r(c + dx - 4, 0, 8, 6, '#333'); d.r(c + dx - 3, 6, 6, 3, '#fff8d0'); }
    // cameras
    d.r(c - 170, 100, 18, 10, '#222'); d.r(c - 152, 103, 6, 4, '#111'); d.r(c - 163, 110, 2, 30, '#333');
  },
};

// ------------------------------------------------------------------ animated layers
function animate(loc, d, W, H, t, opts) {
  const c = W / 2;
  const f = Math.floor(t / 120);
  const quotes = opts.quotes || [];
  const tape = quotes.map((q) => `${q.s} ${q.p ?? ''} ${q.ch >= 0 ? '^' : 'v'}${Math.abs(q.ch).toFixed(1)}%`).join('   ') || 'NX30 ^0.8%   DCBK 84.60 ^1.2%   OBEN 0.684 v4.2%';
  const ledScroll = (x, y, w, col = '#4ade80') => {
    const tw = textWidth(tape + '      ');
    const off = Math.floor(t / 40) % tw;
    const ctx = d.ctx; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, 7); ctx.clip();
    for (let k = -1; k < Math.ceil(w / tw) + 1; k++) {
      let px = x + k * tw - off;
      for (const seg of tape.split('   ')) {
        const up = seg.includes('^');
        ptext(ctx, seg, px, y + 1, quotes.length ? (up ? '#4ade80' : '#f87171') : col);
        px += textWidth(seg + '   ');
      }
    }
    ctx.restore();
  };
  if (loc === 'home') {
    // TV: market channel with a moving line
    const x0 = c - 105, y0 = 41;
    d.r(x0, y0, 46, 26, '#0d1a14'); d.r(x0, y0, 46, 5, '#1a3a2a'); d.text('NX30', x0 + 2, y0, '#d4a937');
    let py = 0;
    for (let i = 0; i < 44; i++) { const v = Math.sin((i + f) * 0.35) * 5 + Math.sin((i + f) * 0.11) * 4; const y = y0 + 15 - v; if (i) d.line(x0 + i, py, x0 + i + 1, y, '#4ade80'); py = y; }
    // steam from tea
    for (let i = 0; i < 3; i++) d.px(c + 51 + ((f + i) % 2), 95 - i * 2 - (f % 3), '#ffffff');
    // clock hand
    const a = t / 60000 * Math.PI * 2; d.line(c + 12, 28, c + 12 + Math.cos(a) * 4, 28 + Math.sin(a) * 4, '#222');
  }
  if (loc === 'broker') {
    ledScroll(0, 11, W, '#d4a937');
    for (const dx of [-120, -70, 70, 120]) for (const sx of [-14, 1]) {
      const x0 = c + dx + sx, y0 = 62;
      d.r(x0, y0, 13, 10, '#0a0e16');
      for (let i = 0; i < 5; i++) { const h = 2 + ((i * 3 + f + dx) % 5 + 5) % 5; const up = (i + f + sx) % 3 !== 0; d.r(x0 + 1 + i * 2.5, y0 + 9 - h, 2, h, up ? '#4ade80' : '#f87171'); }
    }
    // a colleague walking behind the counter
    const wx = ((t / 60) % (W + 40)) - 20; d.ctx.drawImage(tiny(LOOKS[3], f), Math.round(wx), 74);
  }
  if (loc === 'bank') {
    d.r(c - 20, 14, 40, 13, '#1a0a0a');
    const num = 240 + Math.floor(t / 4000) % 60;
    d.text(String(num), c - 6, 18, '#ff4a3a');
    for (let i = 0; i < 4; i++) d.ctx.drawImage(tiny(LOOKS[(i * 5 + 1) % 24], 0), Math.round(c - 105 + i * 64 + 22), 52);
  }
  if (loc === 'cafe') {
    const x0 = c - 33, y0 = 49;
    d.r(x0, y0, 66, 32, '#0a1410'); d.r(x0, y0, 66, 7, '#102a1e');
    ledScroll(x0 + 1, y0 + 1, 64, '#4ade80');
    let py = 0; for (let i = 0; i < 62; i++) { const v = Math.sin((i + f) * 0.3) * 6 + Math.cos((i + f) * 0.07) * 3; const y = y0 + 20 - v; if (i) d.line(x0 + 1 + i, py, x0 + 2 + i, y, '#4ade80'); py = y; }
    for (const dx of [-100, 0, 100]) for (let i = 0; i < 3; i++) d.px(c + dx - 4 + ((f + i) % 2), 106 - i * 2 - (f % 3), '#fff');
    // patrons sitting
    d.ctx.drawImage(tiny(LOOKS[6], 0, true), c - 126, 100); d.ctx.drawImage(tiny(LOOKS[10], 0, true), c + 112, 100);
    // shisha smoke
    for (let i = 0; i < 4; i++) d.px(c + 125 + Math.sin((f + i) * 0.8) * 2, 96 - i * 3, 'rgba(255,255,255,0.6)');
  }
  if (loc === 'research') {
    d.r(c + 42, 72, 22, 14, '#0e2a26');
    for (let i = 0; i < 5; i++) { const h = 2 + ((i * 5 + f) % 9); d.r(c + 43 + i * 4, 85 - h, 3, h, '#3ac0a0'); }
  }
  if (loc === 'regulator') {
    for (let row = 0; row < 3; row++) for (let i = -3; i <= 3; i++) {
      const x = c + i * 30 - 13, y = 6 + row * 20;
      const alert = (i + row * 3 + Math.floor(t / 900)) % 11 === 0;
      d.r(x, y, 26, 16, alert ? (f % 2 ? '#5a0a0a' : '#2a0606') : '#0c1a22');
      if (alert) d.text('ALERT', x + 3, y + 5, '#ff6a5a');
      else { let py = 0; for (let k = 0; k < 24; k++) { const v = Math.sin((k + f + i * 7) * 0.4 + row) * 4; const yy = y + 9 - v; if (k) d.line(x + k, py, x + k + 1, yy, '#3ac0a0'); py = yy; } }
    }
  }
  if (loc === 'exchange') {
    ledScroll(c - 138, 7, 276, '#4ade80');
    // the floor crowd
    for (let i = 0; i < 18; i++) {
      const lane = i % 3, speed = 0.012 + (i % 5) * 0.004;
      const x = ((i * 47 + t * speed * (i % 2 ? 1 : -1)) % (W + 20) + W + 20) % (W + 20) - 10;
      d.ctx.drawImage(tiny(LOOKS[i % 24], Math.floor(t / 180 + i)), Math.round(x), 98 + lane * 6);
    }
  }
  if (loc === 'kiosk') {
    for (let i = 0; i < 6; i++) { const x = ((i * 70 + t * 0.03 * (i % 2 ? 1 : -1)) % (W + 20) + W + 20) % (W + 20) - 10; d.ctx.drawImage(tiny(LOOKS[(i * 7) % 24], Math.floor(t / 160 + i)), Math.round(x), 108 + (i % 2) * 6); }
  }
  if (loc === 'souk') {
    for (let i = 0; i < 7; i++) if ((f + i * 5) % 9 === 0) { const x = c - 80 + ((i * 37) % 170), y = 38 + ((i * 23) % 48); d.px(x, y, '#ffffff'); d.px(x + 1, y, '#fff2b0'); d.px(x, y + 1, '#fff2b0'); }
  }
  if (loc === 'studio') {
    d.r(c - 100, 10, 200, 70, '#05070c');
    ledScroll(c - 98, 70, 196, '#d4a937');
    let py = 0; for (let i = 0; i < 190; i++) { const v = Math.sin((i + f) * 0.08) * 16 + Math.sin((i + f) * 0.31) * 5; const y = 40 - v; if (i) d.line(c - 95 + i, py, c - 94 + i, y, '#4ade80'); py = y; }
    d.r(c + 70, 14, 26, 8, f % 2 ? '#c8202a' : '#801018'); d.text('LIVE', c + 75, 16, '#fff');
  }
}

// ------------------------------------------------------------------ scene controller
/**
 * Mount an animated location into `host`. Returns a controller to drive the characters.
 * actors: { npc: av|null, me: av } · opts: { night, quotes, rtl }
 */
export function mountScene(host, loc, { npc = null, me = null, night = false, quotes = [], rtl = true } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'px-scene';
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const H = 160;
  let W = 300, bg = null;
  const state = { npc, me, npcMood: npc?.mood || 'neutral', meMood: 'neutral', speaker: null, talking: false, enterT: performance.now(), nextBlink: 0, blinkUntil: 0, alive: true };
  const resize = () => {
    const r = host.getBoundingClientRect();
    const asp = r.width && r.height ? r.width / r.height : 16 / 9;
    W = Math.max(110, Math.min(420, Math.round(H * asp)));
    cv.width = W; cv.height = H;
    bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    const bd = D(bg.getContext('2d'));
    (SCENES[loc] || SCENES.home)(bd, W, H, night);
    if (night) { const g = bg.getContext('2d'); g.fillStyle = 'rgba(10,14,40,0.28)'; g.fillRect(0, 0, W, H); }
  };
  resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(host);
  let last = 0;
  const frame = (now) => {
    if (!state.alive || !cv.isConnected) { state.alive = false; ro?.disconnect(); return; }
    requestAnimationFrame(frame);
    if (now - last < 66) return;
    last = now;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bg, 0, 0);
    animate(loc, D(ctx), W, H, now, { quotes });
    if (night) { ctx.fillStyle = 'rgba(10,14,40,0.18)'; ctx.fillRect(0, 0, W, H); }
    // characters
    if (now > state.nextBlink) { state.blinkUntil = now + 130; state.nextBlink = now + 2200 + Math.random() * 2600; }
    const blink = now < state.blinkUntil;
    const talkOpen = state.talking && Math.floor(now / 130) % 2 === 0;
    const enter = Math.min(1, (now - state.enterT) / 380);
    const narrow = W < 170;
    const c = W / 2;
    const spots = narrow ? { npc: c - 26, me: c - 26 } : { npc: rtl ? c - 78 : c + 26, me: rtl ? c + 26 : c - 78 };
    if (!narrow && W > 260) { spots.npc += rtl ? -14 : 14; spots.me += rtl ? 14 : -14; }
    const drawActor = (who, av, mood) => {
      if (!av) return;
      if (narrow && state.speaker && state.speaker !== who) return;
      const speaking = state.speaker === who;
      const dim = state.speaker && !speaking;
      const spr = bust(av, { mood, blink, talk: speaking && talkOpen, dim });
      const bob = speaking ? (Math.floor(now / 260) % 2) : 0;
      const slide = Math.round((1 - enter) * (who === 'me' ? 40 : -40) * (rtl ? 1 : -1));
      const flip = who === 'me' ? rtl : !rtl; // characters face each other
      ctx.save();
      if (flip) { ctx.translate(Math.round(spots[who] + slide) + BW, 0); ctx.scale(-1, 1); ctx.drawImage(spr, 0, H - BH - 4 + bob); }
      else ctx.drawImage(spr, Math.round(spots[who] + slide), H - BH - 4 + bob);
      ctx.restore();
    };
    // the one not speaking is drawn first (behind)
    const order = state.speaker === 'npc' ? ['me', 'npc'] : ['npc', 'me'];
    for (const who of order) drawActor(who, who === 'npc' ? state.npc : state.me, who === 'npc' ? state.npcMood : state.meMood);
  };
  requestAnimationFrame(frame);
  return {
    setSpeaker(who) { state.speaker = who; },
    setTalking(b) { state.talking = b; },
    setMood(who, mood) { if (who === 'me') state.meMood = mood; else state.npcMood = mood; },
    setNpc(av, mood) { if (state.npc !== av) { state.npc = av; state.enterT = performance.now(); } if (mood) state.npcMood = mood; },
    setQuotes(q) { quotes = q; },
    destroy() { state.alive = false; ro?.disconnect(); cv.remove(); },
  };
}

// ------------------------------------------------------------------ the city map (320×180)
export const MAP_SPOTS = {
  regulator: { x: 14, y: 28, w: 40, h: 70 },
  bank: { x: 62, y: 52, w: 46, h: 46 },
  exchange: { x: 118, y: 30, w: 74, h: 68 },
  broker: { x: 200, y: 14, w: 34, h: 84 },
  research: { x: 242, y: 40, w: 46, h: 58 },
  kiosk: { x: 294, y: 74, w: 22, h: 26 },
  home: { x: 40, y: 116, w: 44, h: 34 },
  cafe: { x: 140, y: 118, w: 50, h: 28 },
  studio: { x: 226, y: 116, w: 46, h: 32 },
  souk: { x: 94, y: 118, w: 40, h: 30 },
};
function drawCityStatic(d, night) {
  const W = 320, H = 180;
  d.vg(0, 0, W, 78, night ? ['#070a1c', '#141a3a', '#2c2450'] : ['#f4b86a', '#f6cf8e', '#f2e0b8']);
  if (night) for (let i = 0; i < 50; i++) d.px((i * 97) % W, (i * 37) % 60, i % 4 ? '#c8c8ff' : '#ffffff');
  else d.ell(60, 30, 14, 14, '#fff1b8');
  if (night) { d.ell(270, 20, 8, 8, '#fffbe8'); d.ell(273, 18, 7, 7, '#141a3a'); }
  // far skyline: tower, domes, minarets
  const far = night ? '#1a1c34' : '#a8869a';
  for (let x = 0; x < W; x += 13) { const h = 10 + ((x * 31) % 17); d.r(x, 78 - h, 12, h, far); }
  d.r(256, 26, 5, 52, far); d.r(254, 30, 9, 6, far); d.ell(258.5, 26, 4, 4, far); d.r(258, 14, 1, 10, far);
  d.ell(100, 70, 12, 9, far); d.r(86, 70, 28, 8, far); d.r(84, 48, 3, 30, far); d.r(113, 48, 3, 30, far); d.px(85, 46, far); d.px(114, 46, far);
  d.ell(180, 68, 9, 7, far); d.r(170, 68, 20, 10, far); d.r(192, 52, 3, 26, far);
  // ground, road, sidewalks
  d.r(0, 78, W, 26, night ? '#3a3440' : '#cdb08a');
  d.r(0, 98, W, 4, night ? '#4a4450' : '#e4d0aa');
  d.r(0, 102, W, 12, night ? '#24222a' : '#5a5458');
  for (let x = 0; x < W; x += 12) d.r(x, 107, 6, 1, '#e8d8a8');
  d.r(0, 114, W, 4, night ? '#4a4450' : '#e4d0aa');
  d.r(0, 118, W, 34, night ? '#2e2a34' : '#c8a87e');
  // the Nile with a bridge
  d.vg(0, 152, W, 28, night ? ['#13254a', '#0a1430'] : ['#3f86b4', '#24587e']);
  d.r(0, 150, W, 2, night ? '#5a5466' : '#8a7a62');
  for (let x = -10; x < W; x += 40) { d.line(x, 152, x + 20, 146, '#6b5a4a'); d.line(x + 20, 146, x + 40, 152, '#6b5a4a'); }

  // REGULATOR
  d.r(14, 28, 40, 70, '#6d7380'); d.r(14, 28, 40, 4, '#4d535e');
  for (let j = 36; j < 88; j += 8) for (let i = 18; i < 50; i += 8) d.r(i, j, 5, 5, night ? ((i + j) % 3 ? '#1b2238' : '#ffd27a') : '#9aaac0');
  d.r(28, 86, 12, 12, '#3a3f4a'); d.r(33, 12, 1, 16, '#333'); d.r(34, 12, 10, 3, '#1f6a4a'); d.r(34, 15, 10, 3, '#f4f4f4'); d.r(34, 18, 10, 3, '#c9a45c');
  // BANK
  d.r(62, 60, 46, 4, '#d8ccb0'); for (let i = 0; i < 4; i++) d.line(62 + i * 0, 60, 85, 50, '#e9dfc8');
  for (let y = 50; y < 60; y++) { const w = (y - 50) * 2.3; d.r(85 - w, y, w * 2, 1, '#e9dfc8'); }
  for (let i = 0; i < 5; i++) d.r(65 + i * 9, 64, 5, 30, '#f7f0de');
  d.r(60, 94, 50, 4, '#cfc2a4');
  // EXCHANGE
  d.ell(155, 38, 16, 13, GOLD); d.r(154, 22, 2, 6, '#8a6d1a'); d.r(130, 46, 50, 4, '#efe6cf');
  d.r(124, 50, 62, 4, '#e4d8bc');
  for (let i = 0; i < 6; i++) d.r(126 + i * 10, 54, 6, 36, '#f7f0de');
  d.r(120, 90, 70, 4, '#d8ccb0'); d.r(118, 94, 74, 4, '#c8bb9c');
  d.r(130, 58, 50, 8, '#0a0e14');
  // BROKER glass tower
  d.vg(200, 14, 34, 84, night ? ['#1a2a4a', '#0f1a30'] : ['#5a8ac0', '#2c4a7a']);
  for (let j = 18; j < 90; j += 5) for (let i = 203; i < 231; i += 5) d.r(i, j, 3, 3, night ? ((i * j) % 7 < 3 ? '#ffd27a' : '#1a2238') : '#8ab4e0');
  d.r(212, 88, 10, 10, '#1a2a44'); d.r(204, 8, 26, 6, '#1a2a44'); d.text('NILE', 209, 9, GOLD);
  // RESEARCH
  d.r(242, 40, 46, 58, '#3a5a5a'); d.r(242, 40, 46, 6, '#2a4444');
  for (let j = 50; j < 90; j += 8) for (let i = 246; i < 284; i += 9) d.r(i, j, 6, 5, night ? ((i + j) % 4 ? '#18282a' : '#ffd27a') : '#aac8c8');
  d.line(246, 44, 256, 42, '#4ade80'); d.line(256, 42, 266, 43, '#4ade80'); d.line(266, 43, 284, 41, '#4ade80');
  d.r(260, 88, 10, 10, '#1f3333');
  // KIOSK on the sidewalk
  d.r(294, 80, 22, 4, '#1f6a4a'); d.r(296, 84, 18, 14, '#7a5a3a'); d.r(297, 85, 16, 6, '#f2ead6'); d.r(298, 86, 3, 4, '#c8402a'); d.r(303, 86, 3, 4, '#2e5a9a'); d.r(308, 86, 3, 4, '#d4a937');
  // HOME: apartment block
  d.r(40, 116, 44, 34, '#c07a4a'); d.r(40, 116, 44, 3, '#8a5432');
  for (let j = 122; j < 146; j += 8) for (let i = 44; i < 80; i += 9) d.r(i, j, 6, 5, night ? ((i + j) % 3 ? '#2a2030' : '#ffd27a') : '#f2e0b8');
  d.r(58, 140, 8, 10, '#5a3b22'); d.line(84, 116, 92, 110, '#555'); d.ell(92, 110, 3, 2, '#666');
  // CAFE
  d.r(140, 124, 50, 22, '#8a5a3a'); d.r(138, 118, 54, 6, '#1f6b4a'); for (let i = 0; i < 9; i++) d.r(138 + i * 6, 124, 3, 2, '#f2ead6');
  d.r(146, 128, 14, 10, night ? '#ffd27a' : '#f6e3b0'); d.r(170, 128, 14, 10, night ? '#ffd27a' : '#f6e3b0');
  d.r(148, 144, 8, 2, '#5a3b22'); d.r(174, 144, 8, 2, '#5a3b22');
  // GOLD SOUK & exchange office
  d.r(94, 124, 40, 24, '#6a3a22'); d.r(92, 119, 44, 5, '#1f4a3a'); for (let i = 0; i < 7; i++) d.r(93 + i * 6, 124, 3, 2, '#d4a937');
  d.r(98, 128, 14, 12, night ? '#ffd27a' : '#2a1a0a'); d.ell(102, 133, 2, 2, '#d4a937'); d.ell(107, 135, 2, 2, '#d4a937');
  d.r(116, 128, 14, 12, night ? '#ffd27a' : '#2a1a0a'); d.r(118, 132, 10, 3, '#e8c35a');
  d.r(108, 142, 10, 6, '#3a2414');
  // TV STUDIO
  d.r(226, 122, 46, 26, '#2a2a4a'); d.r(226, 122, 46, 3, '#1a1a30'); d.r(232, 130, 34, 10, '#0a0e1e'); d.text('TV', 244, 132, GOLD);
  d.ell(262, 116, 6, 3, '#c8c8d0'); d.line(262, 116, 266, 121, '#888');
}
let cityCache = {};
export function mountMap(host, { night = false, onPick = () => {}, labels = {}, badges = {}, locked = {}, quotes = [] } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'px-map';
  const cv = document.createElement('canvas');
  cv.width = 320; cv.height = 180;
  wrap.appendChild(cv);
  for (const [id, s] of Object.entries(MAP_SPOTS)) {
    const b = document.createElement('button');
    b.className = 'map-spot' + (badges[id] ? ' flag' : '') + (locked[id] ? ' locked' : '');
    b.dataset.loc = id;
    b.style.cssText = `left:${(s.x / 320) * 100}%;top:${(s.y / 180) * 100}%;width:${(s.w / 320) * 100}%;height:${(s.h / 180) * 100}%`;
    b.innerHTML = `<span class="map-lbl">${labels[id] || id}${badges[id] ? '<i>!</i>' : ''}</span>`;
    b.onclick = () => onPick(id);
    wrap.appendChild(b);
  }
  host.appendChild(wrap);
  const k = night ? 'n' : 'd';
  if (!cityCache[k]) { const bc = document.createElement('canvas'); bc.width = 320; bc.height = 180; drawCityStatic(D(bc.getContext('2d')), night); cityCache[k] = bc; }
  const ctx = cv.getContext('2d');
  let last = 0;
  const tape = quotes.length ? quotes : [{ s: 'NX30', p: '', ch: 0.8 }];
  const frame = (now) => {
    if (!cv.isConnected) return;
    requestAnimationFrame(frame);
    if (now - last < 80) return;
    last = now;
    ctx.drawImage(cityCache[k], 0, 0);
    const d = D(ctx);
    const f = Math.floor(now / 140);
    // exchange LED
    d.r(130, 58, 50, 8, '#0a0e14');
    ctx.save(); ctx.beginPath(); ctx.rect(131, 59, 48, 6); ctx.clip();
    const str = tape.map((q) => `${q.s} ${q.ch >= 0 ? '^' : 'v'}${Math.abs(q.ch).toFixed(1)}`).join('  ');
    const tw = textWidth(str + '    ');
    const off = Math.floor(now / 50) % tw;
    for (let r = -1; r < 3; r++) ptext(ctx, str, 131 + r * tw - off, 60, '#4ade80');
    ctx.restore();
    // cars
    const cars = [['#e04848', 0.05, 103], ['#f0c84a', -0.04, 109], ['#4a8ad8', 0.035, 103], ['#eeeeee', -0.06, 109]];
    for (const [col, sp, y] of cars) {
      const x = ((now * sp) % 360 + 360) % 360 - 20;
      d.r(x, y - 1, 12, 4, col); d.r(x + 3, y - 3, 6, 2, shade(col, -0.2)); d.r(x + 1, y + 3, 2, 1, '#111'); d.r(x + 9, y + 3, 2, 1, '#111');
      if (night) d.px(sp > 0 ? x + 12 : x - 1, y, '#fff6a0');
    }
    // walkers on both sidewalks
    for (let i = 0; i < 9; i++) {
      const sp = (0.008 + (i % 4) * 0.004) * (i % 2 ? 1 : -1);
      const x = ((i * 53 + now * sp) % 340 + 340) % 340 - 10;
      ctx.drawImage(tiny(LOOKS[(i * 5) % 24], Math.floor(now / 200 + i)), Math.round(x), i % 2 ? 84 : 101);
    }
    // felucca and ripples on the Nile
    const fx = ((now * 0.01) % 380) - 30;
    d.r(fx, 162, 18, 3, '#5a3b22'); for (let j = 0; j < 14; j++) d.r(fx + 8, 148 + j, Math.max(1, Math.round((14 - j) * 0.7)), 1, '#f4ead2'); d.r(fx + 8, 146, 1, 16, '#3a2a1a');
    for (let i = 0; i < 6; i++) d.r((i * 61 + f * 2) % 320, 158 + (i % 3) * 6, 5, 1, 'rgba(255,255,255,0.35)');
    // café steam, birds
    for (let i = 0; i < 3; i++) d.px(152 + ((f + i) % 2), 126 - i * 2 - (f % 3), '#fff');
    const bx = (now * 0.02) % 360 - 20;
    if (!night) { d.px(bx, 20, '#2a2030'); d.px(bx + 1, 19, '#2a2030'); d.px(bx + 2, 20, '#2a2030'); d.px(bx + 6, 24, '#2a2030'); d.px(bx + 7, 23, '#2a2030'); d.px(bx + 8, 24, '#2a2030'); }
    // blinking windows at night
    if (night) for (let i = 0; i < 6; i++) if ((f + i * 7) % 13 === 0) d.r(203 + (i * 5) % 28, 18 + (i * 11) % 70, 3, 3, '#ffd27a');
  };
  requestAnimationFrame(frame);
  return wrap;
}

// ------------------------------------------------------------------ title backdrop
export function mountTitle(host, { quotes = [] } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'px-title';
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const H = 180;
  let W = 320;
  const resize = () => { const r = host.getBoundingClientRect(); W = Math.max(140, Math.min(480, Math.round(H * (r.width / (r.height || 1)) || 320))); cv.width = W; cv.height = H; };
  resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; ro?.observe(host);
  let last = 0;
  const str = (quotes.length ? quotes : [{ s: 'NX30', ch: 0.8 }, { s: 'DCBK', ch: 1.2 }, { s: 'OBEN', ch: -4.2 }, { s: 'RMTX', ch: 9.9 }]).map((q) => `${q.s} ${q.ch >= 0 ? '^' : 'v'}${Math.abs(q.ch).toFixed(1)}%`).join('   ');
  const frame = (now) => {
    if (!cv.isConnected) { ro?.disconnect(); return; }
    requestAnimationFrame(frame);
    if (now - last < 70) return;
    last = now;
    const d = D(ctx);
    d.r(0, 0, W, H, '#000');
    for (let i = 0; i < 70; i++) { const tw = (Math.floor(now / 300) + i * 7) % 9 === 0; d.px((i * 97 + 13) % W, (i * 41) % 110, tw ? '#ffffff' : '#4a4a60'); }
    // skyline silhouettes in two depths
    for (let x = 0; x < W; x += 9) { const h = 18 + ((x * 37) % 23); d.r(x, 150 - h, 8, h, '#0c0c14'); }
    for (let x = 4; x < W; x += 14) { const h = 26 + ((x * 53) % 31); d.r(x, 160 - h, 12, h, '#14141e'); for (let j = 160 - h + 4; j < 156; j += 6) for (let i = 2; i < 10; i += 4) if ((i * j + x + Math.floor(now / 2000)) % 7 === 0) d.r(x + i, j, 2, 2, '#d4a937'); }
    const cx = Math.round(W * 0.82);
    d.r(cx, 92, 5, 68, '#14141e'); d.r(cx - 2, 96, 9, 6, '#14141e'); d.ell(cx + 2.5, 92, 4, 4, '#14141e'); d.r(cx + 2, 80, 1, 10, '#14141e'); if (Math.floor(now / 600) % 2) d.px(cx + 2, 79, '#ff3a3a');
    d.r(0, 160, W, 20, '#06060a');
    d.r(0, 164, W, 9, '#000'); d.r(0, 163, W, 1, GOLD); d.r(0, 173, W, 1, GOLD);
    const tw = textWidth(str + '      ');
    const off = Math.floor(now / 45) % tw;
    for (let r = -1; r < Math.ceil(W / tw) + 1; r++) {
      let px = r * tw - off;
      for (const seg of str.split('   ')) { ptext(ctx, seg, px, 166, seg.includes('^') ? '#4ade80' : '#f87171'); px += textWidth(seg + '   '); }
    }
  };
  requestAnimationFrame(frame);
}

/** A pixel ID-card for the KYC form (in-game sample). */
export function idCardHTML({ name, nid, av, title = 'بطاقة تحقيق الشخصية (نموذج داخل اللعبة)', country = 'جمهورية النيل — اللعبة' }) {
  const e = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  return `<div class="idcard-px"><div class="idc-top">${e(title)}</div><div class="idc-body"><div class="idc-photo">${pxAvatar(av, 66, { crop: 'face' })}</div><div class="idc-info"><b>${e(name || '—')}</b><span>${e(country)}</span><span class="idc-nid">${e(nid || '— — — —')}</span></div></div></div>`;
}
