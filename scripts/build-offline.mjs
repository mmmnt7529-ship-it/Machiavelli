// Build a single, self-contained HTML file of the game that runs offline (double-click to open,
// no server needed) plus a zip for sharing. No dependencies: every ES module is embedded as text
// and loaded at runtime from blob: URLs in dependency order; the market rules are inlined.
//   node scripts/build-offline.mjs   →  dist/machiavelli-bourse.html, dist/MachiavelliBourse.zip
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'dist');
fs.mkdirSync(OUT, { recursive: true });

// ---- module graph from the entry
const entry = path.join(ROOT, 'web/game.js');
const mods = new Map();
const IMPORT_RE = /(import|export)\s+([^'";]*?)\s*from\s*'([^']+)'/g;
function visit(file) {
  if (mods.has(file)) return;
  const src = fs.readFileSync(file, 'utf8');
  mods.set(file, { src, deps: [] });
  for (const m of src.matchAll(IMPORT_RE)) {
    const dep = path.resolve(path.dirname(file), m[3]);
    mods.get(file).deps.push(dep);
    visit(dep);
  }
}
visit(entry);
const order = [];
const seen = new Set();
(function topo(f) { if (seen.has(f)) return; seen.add(f); for (const d of mods.get(f).deps) topo(d); order.push(f); })(entry);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const sources = Object.fromEntries(order.map((f) => [rel(f), mods.get(f).src]));

// ---- inline assets
const cfg = fs.readFileSync(path.join(ROOT, 'config/market-rules.json'), 'utf8');
const css = ['web/styles.css', 'web/game.css'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString('base64');
const icon32 = `data:image/png;base64,${b64('web/icons/favicon-32.png')}`;
const icon180 = `data:image/png;base64,${b64('web/icons/apple-touch-icon.png')}`;
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const loader = `
globalThis.__MB_CFG__ = ${cfg.trim()};
(async () => {
  const SRC = ${safe(JSON.stringify(sources))};
  const ORDER = ${JSON.stringify(order.map(rel))};
  const norm = (p) => { const out = []; for (const s of p.split('/')) { if (s === '..') out.pop(); else if (s !== '.' && s) out.push(s); } return out.join('/'); };
  const dir = (p) => p.split('/').slice(0, -1).join('/');
  const urls = {};
  for (const p of ORDER) {
    const code = SRC[p].replace(/(import|export)(\\s+[^'";]*?\\s*from\\s*)'([^']+)'/g, (m, kw, mid, spec) => kw + mid + "'" + urls[norm(dir(p) + '/' + spec)] + "'");
    urls[p] = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  }
  await import(urls[${JSON.stringify(rel(entry))}]);
})().catch((e) => { document.body.insertAdjacentHTML('afterbegin', '<div style="padding:16px;background:#600;color:#fff">تعذر تشغيل اللعبة: ' + e.message + '</div>'); });
`;

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html
  .replace(/<link rel="icon"[^>]*>\s*/g, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, '')
  .replace(/<link rel="manifest"[^>]*>\s*/g, '')
  .replace(/<link rel="stylesheet" href="\.\/web\/styles\.css" \/>\s*<link rel="stylesheet" href="\.\/web\/game\.css" \/>/, () => `<link rel="icon" type="image/png" href="${icon32}" />\n  <link rel="apple-touch-icon" href="${icon180}" />\n  <style>\n${css}\n</style>`)
  .replace(/<script type="module" src="\.\/web\/game\.js"><\/script>/, () => `<script type="module">${safe(loader)}</script>`);
if (!html.includes('__MB_CFG__') || html.includes('href="./web/styles.css"')) throw new Error('index.html layout changed: update build-offline.mjs');
const outHtml = path.join(OUT, 'machiavelli-bourse.html');
fs.writeFileSync(outHtml, html);

// ---- zip for sharing (html + icons + how-to)
const pkg = path.join(OUT, 'MachiavelliBourse');
fs.rmSync(pkg, { recursive: true, force: true });
fs.mkdirSync(path.join(pkg, 'icons'), { recursive: true });
fs.copyFileSync(outHtml, path.join(pkg, 'ميكافيلي البورصة.html'));
for (const f of ['icon-512.png', 'icon-192.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(ROOT, 'web/icons', f), path.join(pkg, 'icons', f));
fs.writeFileSync(path.join(pkg, 'اقرأني - طريقة التشغيل.txt'), `ميكافيلي البورصة — Machiavelli Bourse
=====================================
طريقة التشغيل:
١) فك الضغط عن الملف.
٢) افتح "ميكافيلي البورصة.html" بأي متصفح (كروم أو إيدج أو فايرفوكس أو سفاري) — على الكمبيوتر أو الموبايل.
٣) اللعبة بتشتغل من غير نت. (الخط العربي بيبقى أحلى لو النت شغال.)
الحفظ بيتم تلقائيًا في المتصفح نفسه.

لعبة تعليمية. كل الشركات والأشخاص والجروبات خيالية. الأرقام التنظيمية توضيحية ولازم تراجع القواعد الحالية.
`);
const zip = path.join(OUT, 'MachiavelliBourse.zip');
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, 'MachiavelliBourse'], { cwd: OUT });
console.log(`modules: ${order.length} · html: ${(fs.statSync(outHtml).size / 1024).toFixed(0)} KB · zip: ${(fs.statSync(zip).size / 1024).toFixed(0)} KB`);
