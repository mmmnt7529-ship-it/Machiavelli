// Thumbnail in the channel style: reuse stage.html character. usage: node thumb.js <work_dir> <thumb.json>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const work = process.argv[2], cfg = JSON.parse(fs.readFileSync(process.argv[3]));
const tl = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json')));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'stage.html'));
  await p.evaluate(t => window.setup(t), tl); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => window.renderAt(60));
  await p.evaluate(c => {
    const $ = s => document.querySelector(s);
    ['#cap', '#trk', '#bug'].forEach(s => $(s).style.display = 'none');
    $('#stage').style.filter = 'none'; $('#scene').style.opacity = 1; $('#scene').style.transform = 'none';
    $('#stage').style.background = c.bg || 'radial-gradient(ellipse at 30% 60%,#ffe14d 0%,#ffb300 40%,#e0560b 100%)';
    $('#rays').style.opacity = .18;
    const ch = $('#char'); ch.style.left = '-60px'; ch.style.top = '230px'; ch.style.transform = 'scale(1.12)';
    ch.innerHTML = charSVG(0, { mouth: c.mouth ?? .55, face: c.face || 'shock', pose: c.pose || 'point', blink: 0, gx: 8, gy: 0, brow: -6 });
    $('#scene').innerHTML = `
      <div style="position:absolute;right:50px;top:60px;width:1250px;text-align:right">
        <div class="ttl" style="font-size:132px;line-height:1.05">${c.l1}</div>
        <div class="ttl" style="font-size:200px;line-height:1.05;color:#ffd21f;-webkit-text-stroke:14px #111">${c.l2}</div>
      </div>
      <div style="position:absolute;right:60px;bottom:70px;display:flex;gap:34px;direction:ltr">
        ${c.badges.map((x, i) => `<div style="font-family:Lalezar;font-size:84px;padding:4px 34px;border-radius:26px;background:${x.bg};color:#fff;border:8px solid #111;box-shadow:14px 14px 0 #111;transform:rotate(${i ? 3 : -3}deg)">${x.t}</div>`).join('')}
      </div>
      <div style="position:absolute;left:600px;top:520px;font-size:200px;transform:rotate(-12deg)">${c.emoji || '😱'}</div>
      <div style="position:absolute;left:40px;top:40px;background:#fff;border:7px solid #111;border-radius:22px;box-shadow:8px 8px 0 #111;padding:4px 26px;font-family:Lalezar;font-size:54px">👑 ملك المضاربات</div>`;
  }, cfg);
  await p.screenshot({ path: path.join(work, 'thumb_full.png') });
  await b.close();
  const out = path.join(work, 'thumbnail.png');
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(work, 'thumb_full.png'), '-vf', 'scale=1280:720', out]);
  console.log(out);
})();
