// Thumbnail: reuse the stage + character, swap in a bold layout. usage: node thumb.js <work_dir> <thumb.json>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const work = process.argv[2], cfg = JSON.parse(fs.readFileSync(process.argv[3]));
const tl = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json')));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'stage.html'));
  await p.evaluate(t => window.setup(t), tl); await p.evaluate(() => document.fonts.ready);
  const f = Math.round(tl.segments.find(s => s.scene === 'char').start * tl.fps) + 20;
  await p.evaluate(f => window.renderAt(f), f);
  await p.evaluate(c => {
    const $ = s => document.querySelector(s);
    $('#cap').innerHTML = ''; $('#bug').style.display = 'none'; $('#stage').style.filter = 'none';
    $('#scene').style.opacity = 1; $('#scene').style.transform = 'none';
    $('#stage').style.background = 'radial-gradient(ellipse at 30% 50%,#3a1220 0%,#140812 45%,#050308 100%)';
    // character: big, left, sly expression
    const ch = $('#char'); ch.style.left = '-90px'; ch.style.top = '330px'; ch.style.transform = 'scale(1.75)';
    $('#browR').setAttribute('transform', 'translate(0 -16)'); $('#browL').setAttribute('transform', 'translate(0 4)');
    $('#mopen').setAttribute('ry', 2); $('#tongue').setAttribute('ry', 0);
    $('#lip').setAttribute('d', 'M268 406 Q292 412 318 402 Q334 394 346 380');
    $('#lidL').setAttribute('height', 10); $('#lidR').setAttribute('height', 10);
    $('#iris').setAttribute('transform', 'translate(7 0)');
    $('#hand').style.opacity = 1; $('#hand').setAttribute('transform', 'rotate(-6 482 600)');
    $('#scene').innerHTML = `
      <div style="position:absolute;right:60px;top:70px;width:1180px;text-align:right">
        <div style="font-family:Lalezar;font-size:150px;line-height:1.05;color:#fff;text-shadow:0 10px 0 #000,0 0 40px #000">${c.l1}</div>
        <div style="font-family:Lalezar;font-size:190px;line-height:1.05;color:#ffd97a;text-shadow:0 12px 0 #000,0 0 50px #000">${c.l2}</div>
      </div>
      <div style="position:absolute;right:80px;bottom:90px;display:flex;gap:30px;direction:ltr">
        ${c.badges.map(b => `<div style="font-family:Lalezar;font-size:96px;padding:6px 40px;border-radius:24px;background:${b.bg};color:#fff;border:6px solid #000;box-shadow:0 14px 0 #000">${b.t}</div>`).join('')}
      </div>
`;
  }, cfg);
  const out = path.join(work, 'thumbnail.png');
  await p.screenshot({ path: path.join(work, 'thumb_full.png') });
  await b.close();
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(work, 'thumb_full.png'), '-vf', 'scale=1280:720', out]);
  console.log(out);
})();
