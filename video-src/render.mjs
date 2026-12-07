import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import fs from 'fs';
const [,, mode, a, b, step, outDir] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
page.on('console', m => { if (m.type()==='error' || m.type()==='warning') console.log('PAGE', m.type(), m.text()); });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto('http://127.0.0.1:8765/index.html');
await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 });
fs.mkdirSync(outDir, { recursive: true });
const times = [];
if (mode === 'list') a.split(',').forEach(x => times.push(+x));
else { const fps = +step; for (let f = Math.round(+a * fps); f < Math.round(+b * fps); f++) times.push(f); }
for (const x of times) {
  const t0 = Date.now();
  const t = mode === 'list' ? x : x / +step;
  const name = mode === 'list' ? `t_${x.toFixed(2)}.jpg` : `f_${String(x).padStart(5,'0')}.jpg`;
  const d = await page.evaluate((t) => window.frameJPEG(t, 0.93), t);
  fs.writeFileSync(`${outDir}/${name}`, Buffer.from(d.split(',')[1], 'base64'));
  if (mode === 'list') console.log(name, Date.now() - t0, 'ms');
}
await browser.close();
