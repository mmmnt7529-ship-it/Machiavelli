// Render stage.html frame by frame into an MP4 (video only), optionally in parallel chunks.
// usage: node render.js <work_dir> [workers=4] [only frames "a-b" or comma list for stills]
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const work = process.argv[2], workers = +(process.argv[3] || 4), only = process.argv[4];
const tl = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json')));
const total = Math.ceil(tl.total * tl.fps);
const page_url = 'file://' + path.join(__dirname, process.env.STAGE || 'stage.html');  // STAGE=stage_v2.html for ep02

async function newPage(browser) {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(page_url); await p.evaluate(t => window.setup(t), tl);
  await p.evaluate(() => document.fonts.ready); return p;
}
async function stills(frames) {
  const b = await chromium.launch(); const p = await newPage(b);
  for (const f of frames) { await p.evaluate(f => window.renderAt(f), f);
    await p.screenshot({ path: path.join(work, `still_${f}.jpg`), type: 'jpeg', quality: 85 }); }
  await b.close();
}
async function chunk(b, a, z, out) {
  const p = await newPage(b);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(tl.fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', out]);
  for (let f = a; f < z; f++) {
    await p.evaluate(f => window.renderAt(f), f);
    const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - a) % 300 === 0) console.log(`chunk ${a}: ${f - a}/${z - a}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await p.close();
}
(async () => {
  if (only) return stills(only.split(',').map(Number));
  const b = await chromium.launch(); const per = Math.ceil(total / workers), parts = [];
  const jobs = [];
  for (let i = 0; i < workers; i++) { const a = i * per, z = Math.min(total, a + per), out = path.join(work, `part${i}.mp4`);
    parts.push(out); jobs.push(chunk(b, a, z, out)); }
  await Promise.all(jobs); await b.close();
  fs.writeFileSync(path.join(work, 'parts.txt'), parts.map(p => `file '${p}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(work, 'parts.txt'),
    '-i', path.join(work, 'mix.m4a'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'copy', '-shortest',
    '-movflags', '+faststart', path.join(work, 'final.mp4')]);
  console.log('done', path.join(work, 'final.mp4'));
})();
