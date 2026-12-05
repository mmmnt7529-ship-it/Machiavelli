// usage: node render.js preview t1 t2 ...  |  node render.js chunk <i> <n> [fps]  |  node render.js bench
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const ROOT = __dirname;
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json')));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.cjs': 'text/javascript' };
function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
    }).listen(0, '127.0.0.1', () => res(s));
  });
}
(async () => {
  const [mode, ...args] = process.argv.slice(2);
  const srv = await serve(); const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|PCFSoft/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(tl => { window.TL = tl; }, TL);
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  if (errs.length) console.log('ERRORS:', errs.slice(0, 8).join('\n'));
  if (mode === 'preview' || mode === 'bench') {
    fs.mkdirSync(path.join(ROOT, 'preview'), { recursive: true });
    const ts = mode === 'bench' ? [1, 1.04, 1.08, 1.12, 1.16] : args;
    for (const t of ts) {
      const a = Date.now();
      await page.evaluate(t => render(t), +t); await page.evaluate(t => render(t), +t);
      const buf = await page.screenshot({ type: 'jpeg', quality: 85 });
      if (mode === 'preview') fs.writeFileSync(path.join(ROOT, 'preview', `t${t}.jpg`), buf);
      else console.log('frame ms', Date.now() - a);
    }
  } else {
    const i = +args[0], n = +args[1], fps = +(args[2] || 30);
    const total = Math.ceil(TL.duration * fps), per = Math.ceil(total / n), a = i * per, b = Math.min(total, a + per);
    fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', path.join(ROOT, 'out', `chunk${i}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let f = a; f < b; f++) {
      await page.evaluate(t => render(t), f / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 94 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((f - a) % 150 === 0) console.log(`chunk ${i}: ${f - a}/${b - a}  ${((Date.now() - t0) / Math.max(1, f - a)).toFixed(0)}ms/frame`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    console.log(`chunk ${i} done`);
  }
  if (errs.length) console.log('ERRORS:', errs.slice(0, 8).join('\n'));
  await browser.close(); srv.close();
})();
