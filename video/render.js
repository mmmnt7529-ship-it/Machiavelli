// usage: node render.js preview t1 t2 ...   |   node render.js chunk <i> <n>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const TL = JSON.parse(fs.readFileSync(path.join(__dirname, 'timeline.json')));
(async () => {
  const [mode, ...args] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; page.on('console', m => { if (m.type() !== 'log') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(tl => { window.TL = tl; }, TL);
  await page.goto('file://' + path.join(__dirname, 'index.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  if (mode === 'preview') {
    fs.mkdirSync(path.join(__dirname, 'preview'), { recursive: true });
    for (const t of args) { await page.evaluate(t => render(t), +t); await page.screenshot({ path: path.join(__dirname, 'preview', `t${t}.jpg`), quality: 80 }); }
    if (errs.length) console.log('ERRORS:', errs.slice(0, 10).join('\n'));
    if (mode === 'preview') fs.writeFileSync(path.join(__dirname, 'pops.json'), JSON.stringify(await page.evaluate(() => POPS)));
  } else {
    const i = +args[0], n = +args[1], total = Math.ceil(TL.duration * TL.fps), per = Math.ceil(total / n);
    const a = i * per, b = Math.min(total, a + per);
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(TL.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', path.join(__dirname, 'out', `chunk${i}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = a; f < b; f++) {
      await page.evaluate(t => render(t), f / TL.fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 500 === 0) console.log(`chunk ${i}: ${f - a}/${b - a}`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
    if (errs.length) console.log('ERRORS:', errs.slice(0, 5).join('\n'));
  }
  await browser.close();
})();
