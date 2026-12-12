// Thumbnail v2: dark spotlight, giant character face, one hero chart, max ~4 words.
// usage: node thumb.js <work_dir> <thumb.json>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const work = process.argv[2], cfg = JSON.parse(fs.readFileSync(process.argv[3]));
const tl = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json')));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'stage_v2.html'));
  await p.evaluate(t => window.setup(t), tl); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => window.renderAt(60));
  await p.evaluate(c => {
    const $ = s => document.querySelector(s);
    ['#cap', '#trk', '#bug', '#rays'].forEach(s => { const e = $(s); if (e) e.style.display = 'none'; });
    const st = $('#stage');
    st.style.filter = 'none';
    st.style.background = c.bg || 'radial-gradient(circle at 30% 55%,#1f6b3a 0%,#0d2a1a 38%,#06100b 75%)';
    $('#scene').style.opacity = 1; $('#scene').style.transform = 'none';
    // giant character, cropped at chest
    const ch = $('#char');
    ch.style.left = '-120px'; ch.style.top = '420px'; ch.style.transform = 'scale(1.45)'; ch.style.zIndex = 3;
    ch.style.filter = 'drop-shadow(0 0 40px rgba(57,255,136,.35))';
    ch.innerHTML = charSVG(0, { mouth: c.mouth ?? .2, face: c.face || 'smirk', pose: c.pose || 'crown', blink: 0, gx: 10, gy: -4, brow: c.brow ?? -10 });
    const up = c.up || '#39ff88', dn = c.dn || '#ff3b4a';
    // hero chart: red dip then huge green breakout arrow
    const pts = [[560, 900], [700, 820], [800, 940], [930, 700], [1040, 780], [1250, 430], [1380, 520], [1700, 120]];
    const d = 'M' + pts.map(q => q.join(',')).join(' L');
    $('#scene').innerHTML = `
      <svg width="1920" height="1080" style="position:absolute;left:0;top:0;z-index:1">
        <defs><filter id="gl"><feGaussianBlur stdDeviation="14"/></filter></defs>
        ${[...Array(9)].map((_, i) => `<line x1="0" x2="1920" y1="${120 * i + 60}" y2="${120 * i + 60}" stroke="#ffffff10" stroke-width="2"/>`).join('')}
        <path d="${d}" fill="none" stroke="${up}" stroke-width="60" filter="url(#gl)" opacity=".7"/>
        <path d="${d}" fill="none" stroke="#111" stroke-width="58" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="${up}" stroke-width="36" stroke-linejoin="round" stroke-linecap="round"/>
        <polygon points="1700,120 1560,130 1690,250" fill="#111" transform="translate(30,-20) scale(1)"/>
        <polygon points="1760,70 1590,110 1730,250" fill="#111"/>
        <polygon points="1735,95 1625,120 1715,215" fill="${up}"/>
      </svg>
      <div style="position:absolute;right:50px;top:280px;z-index:4;text-align:right">
        <div class="ttl" style="font-size:118px;line-height:1;color:#fff">${c.l1}</div>
        <div class="ttl" style="font-size:220px;line-height:.95;color:${c.l2c || '#ffd21f'};-webkit-text-stroke:16px #111;text-shadow:0 14px 0 #111">${c.l2}</div>
      </div>
      <div style="position:absolute;right:70px;bottom:60px;z-index:4;display:flex;gap:26px;direction:ltr;align-items:center">
        ${(c.badges || []).map((x, i) => `<div style="font-family:Lalezar;font-size:${x.size || 100}px;line-height:1.1;padding:2px 34px;border-radius:24px;background:${x.bg};color:${x.fg || '#fff'};border:9px solid #111;box-shadow:12px 12px 0 #111;transform:rotate(${x.rot ?? (i ? 4 : -4)}deg)">${x.t}</div>`).join('')}
      </div>
      <div style="position:absolute;left:40px;bottom:40px;z-index:5;background:#ffd21f;border:7px solid #111;border-radius:20px;box-shadow:8px 8px 0 #111;padding:0 24px;font-family:Lalezar;font-size:58px">👑 ملك المضاربات</div>`;
  }, cfg);
  await p.screenshot({ path: path.join(work, 'thumb_full.png') });
  await b.close();
  const out = path.join(work, 'thumbnail.png');
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(work, 'thumb_full.png'), '-vf', 'scale=1280:720:flags=lanczos', out]);
  console.log(out);
})();
