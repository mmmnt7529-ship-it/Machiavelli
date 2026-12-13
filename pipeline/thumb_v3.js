// Thumbnail (v3 engine): big cast + max 4 words. usage: node thumb_v3.js <work_dir> <thumb.json>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const work = process.argv[2], cfg = JSON.parse(fs.readFileSync(process.argv[3]));
const tl = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json')));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'stage.html'));
  await p.evaluate(t => window.setup(t), tl); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => window.renderAt(30));
  await p.evaluate(c => {
    const $ = s => document.querySelector(s);
    ['#cap', '#trk', '#bug', '#wipe', '#speed', '#grain', '#rays', '#grid', '#flash'].forEach(s => $(s).style.display = 'none');
    $('#stage').style.filter = 'none'; $('#cam').style.transform = 'none'; $('#cam').style.filter = 'none';
    $('#bg').style.background = c.bg; if (c.sea !== false && !c.html.includes('class="big"')) { $('#sea').style.opacity = 1; $('#sea').innerHTML = seaFX(3.3); } else { $('#sea').style.opacity = 0; }
    const ch = $('#char'); ch.style.left = '-130px'; ch.style.top = '430px'; ch.style.transform = 'scale(1.45)'; ch.style.zIndex = 5;
    ch.innerHTML = charSVG(0, { mouth: c.mouth ?? .25, face: c.face || 'smirk', pose: c.pose || 'point', blink: 0, gx: 12, gy: -2, brow: c.brow ?? -10 });
    $('#scene').style.opacity = 1; $('#scene').innerHTML = c.html.replace('__WHALE__', whaleSVG(0, { w: c.whaleW || 1100, mood: 'eat' })).replace('__FISH__', fishSVG(0, { w: 230, face: 'worried', gx: -8 }));
  }, cfg);
  await p.screenshot({ path: path.join(work, 'thumb_full.png') });
  await b.close();
  const out = path.join(work, 'thumbnail.png');
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(work, 'thumb_full.png'), '-vf', 'scale=1280:720:flags=lanczos', out]);
  console.log(out);
})();
