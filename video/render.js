// تشغيل: node render.js out.mp4 [fromSec toSec step]  — يرندر كل فريم في كروميوم ويبعته لـ ffmpeg
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
(async () => {
  const out = process.argv[2] || 'out.mp4';
  const stills = process.argv[3] !== undefined ? process.argv.slice(3).map(Number) : null;
  const b64 = f => fs.readFileSync(path.join(__dirname, f)).toString('base64');
  const html = `<!doctype html><html><head><style>
  @font-face{font-family:Cairo;font-weight:900;src:url(data:font/woff2;base64,${b64('cairo-900.woff2')}) format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF;}
  @font-face{font-family:Cairo;font-weight:900;src:url(data:font/woff2;base64,${b64('cairo-latin-900.woff2')}) format('woff2');}
  body{margin:0;background:#000}</style></head><body><canvas id=c width=1080 height=1920></canvas>
  <script>${fs.readFileSync(path.join(__dirname, 'anim.js'), 'utf8')}</script></body></html>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('page:', m.text())); page.on('pageerror', e => { console.error('ERR', e); process.exit(1); });
  await page.setContent(html);
  await page.evaluate(async () => { await document.fonts.load('900 40px Cairo', 'ميكافيلي'); await document.fonts.load('900 40px Cairo', 'abc'); });
  const grab = t => page.evaluate(([t, f]) => { const c = document.getElementById('c'); ANIM.frame(c.getContext('2d'), t, f); return c.toDataURL('image/jpeg', .93).split(',')[1]; }, [t, Math.round(t * 30)]);
  if (stills) {
    for (const t of stills) fs.writeFileSync(`${out}_${t}.jpg`, Buffer.from(await grab(t), 'base64'));
  } else {
    const { FPS, DURATION } = await page.evaluate(() => ANIM);
    const n = Math.round(FPS * DURATION);
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = 0; f < n; f++) {
      const buf = Buffer.from(await grab(f / FPS), 'base64');
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 60 === 0) console.log(`frame ${f}/${n}`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await browser.close();
})();
