// Café domino ("دومينو" — the block game): double-six set, seven tiles each, draw from the boneyard
// when you can't play. Empty your hand first, or hold the fewest pips when the game blocks.

export function newDomino(seedRand = Math.random) {
  const set = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push([a, b]);
  for (let i = set.length - 1; i > 0; i--) { const j = Math.floor(seedRand() * (i + 1)); [set[i], set[j]] = [set[j], set[i]]; }
  const g = { me: set.slice(0, 7), ai: set.slice(7, 14), bone: set.slice(14), line: [], turn: 'me', passes: 0, over: null, log: [] };
  // the highest double opens
  let best = null;
  for (const who of ['me', 'ai']) for (const t of g[who]) if (t[0] === t[1] && (!best || t[0] > best.t[0])) best = { who, t };
  if (best) { play(g, best.who, best.t, 'R'); } else g.turn = 'me';
  return g;
}
export const ends = (g) => (g.line.length ? [g.line[0][0], g.line.at(-1)[1]] : null);
export function fits(g, t) {
  const e = ends(g);
  if (!e) return ['R'];
  const s = [];
  if (t[0] === e[0] || t[1] === e[0]) s.push('L');
  if (t[0] === e[1] || t[1] === e[1]) s.push('R');
  return s;
}
export const pips = (h) => h.reduce((s, t) => s + t[0] + t[1], 0);
export function play(g, who, t, side) {
  const h = g[who];
  const i = h.findIndex((x) => x[0] === t[0] && x[1] === t[1]);
  if (i < 0 || g.over) return false;
  const e = ends(g);
  if (!e) g.line.push([t[0], t[1]]);
  else if (side === 'L') { if (t[1] === e[0]) g.line.unshift([t[0], t[1]]); else if (t[0] === e[0]) g.line.unshift([t[1], t[0]]); else return false; }
  else { if (t[0] === e[1]) g.line.push([t[0], t[1]]); else if (t[1] === e[1]) g.line.push([t[1], t[0]]); else return false; }
  h.splice(i, 1);
  g.passes = 0;
  g.log.push(`${who}:${t[0]}|${t[1]}`);
  if (!h.length) g.over = { winner: who, why: 'empty' };
  g.turn = who === 'me' ? 'ai' : 'me';
  return true;
}
export const canPlay = (g, who) => g[who].some((t) => fits(g, t).length);
/** Draw until playable (or the boneyard is empty). Returns number drawn. */
export function draw(g, who) {
  let n = 0;
  while (!canPlay(g, who) && g.bone.length) { g[who].push(g.bone.pop()); n++; }
  return n;
}
export function pass(g, who) {
  g.passes++;
  g.turn = who === 'me' ? 'ai' : 'me';
  if (g.passes >= 2) { const a = pips(g.me), b = pips(g.ai); g.over = { winner: a < b ? 'me' : a > b ? 'ai' : 'draw', why: 'blocked', me: a, ai: b }; }
}
/** The café uncle: plays his heaviest playable tile, keeps doubles for later when he can. */
export function aiMove(g) {
  if (g.over) return;
  draw(g, 'ai');
  const opts = g.ai.filter((t) => fits(g, t).length).sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]));
  if (!opts.length) return pass(g, 'ai');
  const t = opts[0];
  play(g, 'ai', t, fits(g, t)[0]);
}
