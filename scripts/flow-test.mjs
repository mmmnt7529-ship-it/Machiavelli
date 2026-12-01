// End-to-end journey check. Usage: node scripts/flow-test.mjs <baseUrl> <shotsDir>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'screenshots/flow';
mkdirSync(out, { recursive: true });
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failures++;
};

// enforce real-browser sound rules: no audio until the visitor interacts
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=document-user-activation-required'] });
const origin = new URL(base).origin;

/* ---------- 1. first visit: intro ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base);
  await page.waitForSelector('.intro', { timeout: 8000 }).catch(() => null);
  ok(await page.locator('.intro').isVisible(), 'intro plays on first visit');
  ok((await page.locator('.intro >> text=تخطي المقدمة').count()) === 1, 'skip control present');
  ok((await page.locator('.intro .voice-toggle').count()) === 1, 'mute/unmute control present in intro');
  let prev = 0;
  for (const t of [800, 2400, 3900, 5200, 6500]) {
    await page.waitForTimeout(t - prev);
    prev = t;
    await page.screenshot({ path: `${out}/intro-${t}.png` });
  }
  await page.waitForTimeout(2500);
  ok((await page.locator('.intro').count()) === 0, 'intro removes itself after ~8s');
  ok((await page.evaluate(() => localStorage.getItem('shama:intro:v1'))) === 'done', 'intro completion stored locally');
  ok(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  await page.screenshot({ path: `${out}/after-intro.png` });

  /* returning visitor */
  await page.reload();
  await page.waitForTimeout(600);
  ok((await page.locator('.intro').count()) === 0, 'returning visitor skips intro');

  /* replay from menu */
  await page.click('button[aria-controls="site-menu"]');
  await page.click('text=إعادة المقدمة');
  await page.waitForTimeout(300);
  ok(await page.locator('.intro').isVisible(), 'replay intro from menu');
  await page.click('.intro >> text=تخطي المقدمة');
  await page.waitForTimeout(400);
  ok((await page.locator('.intro').count()) === 0, 'skip ends intro immediately');
  await ctx.close();
}

/* ---------- 2. the conversion journey ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await ctx.addInitScript(() => {
    window.__audios = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__audios.push(this);
      return play.call(this);
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/?nointro`);
  await page.waitForTimeout(800);

  // hero CTA leads to the self-assessment, not to payment
  ok((await page.getAttribute('.hero .btn--ink', 'href')) === '#assess', 'hero primary CTA → self-assessment');
  const qHref = await page.getAttribute('.hero .btn--quiet', 'href');
  ok(
    qHref === 'https://wa.me/201029229932?text=' + encodeURIComponent('مساء الخير يا ميكافيلي، عندي استفسار قبل الاشتراك في جروب البرايفت.'),
    'question link prepared + encoded',
  );

  await page.click('.hero .btn--ink');
  await page.waitForTimeout(1200);
  await page.click('.option:nth-child(4)'); // legend is child 1 → option 3
  await page.waitForTimeout(3600);
  const assessLine = await page.textContent('.assess .shama-line__text');
  ok(assessLine.includes('أول رقم لازم تعرفه مش الهدف'), 'assessment reaction matches option 3');
  ok(await page.locator('.assess__reveal.is-shown').isVisible(), 'reveal + "وريني النظام" shown');
  await page.screenshot({ path: `${out}/assess-answered.png` });

  // pricing: nothing preselected
  await page.evaluate(() => document.querySelector('#pricing').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(1400);
  ok((await page.locator('input[name="plan"]:checked').count()) === 0, 'no plan preselected');
  await page.click('.plan--two');
  await page.waitForTimeout(4200);
  ok((await page.textContent('.plan__saving')).includes('170'), 'saving shows 170');
  ok((await page.textContent('.pricing .shama-line__text')).includes('535 في اتنين يساوي 1070'), 'honest maths line after two-month pick');
  await page.screenshot({ path: `${out}/pricing-two.png` });

  // sticky summary (scroll a bit up so pricing is not the active scene)
  await page.evaluate(() => window.scrollBy(0, -900));
  await page.waitForTimeout(1200);
  const sticky = (await page.textContent('.sticky__plan')).replace(/\s+/g, ' ');
  ok(sticky.includes('شهران — 900ج • وفر 170ج'), `sticky summary "${sticky}"`);
  await page.screenshot({ path: `${out}/sticky.png` });

  // checkout
  await page.click('.sticky__cta');
  await page.waitForTimeout(700);
  ok(await page.locator('dialog.sheet[open]').isVisible(), 'checkout sheet opens');
  ok((await page.textContent('.sheet__total-value')).includes('900'), 'selected price dominant: 900');
  const nums = await page.$$eval('.pay-num__value', (els) => els.map((e) => e.textContent));
  ok(JSON.stringify(nums) === JSON.stringify(['01029229932', '01041492082']), 'both transfer numbers shown');
  await page.click('.pay-num:nth-child(1) .pay-num__copy');
  await page.waitForTimeout(200);
  ok((await page.textContent('.pay-num:nth-child(1) .pay-num__copy')).includes('تم نسخ الرقم'), 'copy #1 shows copied state');
  ok((await page.evaluate(() => navigator.clipboard.readText())) === '01029229932', 'clipboard holds 01029229932');
  await page.click('.pay-num:nth-child(2) .pay-num__copy');
  await page.waitForTimeout(200);
  ok((await page.textContent('.pay-num:nth-child(2) .pay-num__copy')).includes('تم نسخ الرقم'), 'copied state shown');
  ok((await page.evaluate(() => navigator.clipboard.readText())) === '01041492082', 'clipboard holds 01041492082');
  ok((await page.textContent('.sheet [role="status"]')).includes('تم نسخ الرقم'), 'copy announced to assistive tech');
  ok((await page.locator('.pay-method svg[role="img"][aria-label]').count()) === 1, 'Vodafone mark with accessible label beside «الدفع عبر Vodafone Cash»');
  ok((await page.textContent('.pay-method')).includes('الدفع عبر Vodafone Cash'), 'payment method text');
  ok((await page.locator('.pay-num__label svg[role="img"]').count()) === 2, 'Vodafone mark beside both numbers');
  ok((await page.$$eval('.pay-num__value', (els) => els.every((e) => getComputedStyle(e).direction === 'ltr'))), 'numbers render LTR');
  const trust = (await page.textContent('.pay-trust')).replace(/\s+/g, ' ');
  ok(['تحويل مباشر', 'تفعيل بعد مراجعة الإيصال', 'لا يوجد تجديد تلقائي', 'دعم مباشر على واتساب'].every((t) => trust.includes(t)), 'payment-trust strip');
  ok((await page.locator('.sheet a.btn--ink .brand-icon--wa').count()) === 1, 'WhatsApp icon on receipt button');
  await page.screenshot({ path: `${out}/checkout-two.png` });
  const waTwo = await page.getAttribute('.sheet a.btn--ink', 'href');
  ok(
    waTwo ===
      'https://wa.me/201029229932?text=' +
        encodeURIComponent('مساء الخير يا ميكافيلي، أنا اخترت عرض الشهرين في جروب البرايفت بقيمة 900 جنيه بدل 1070 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.'),
    'two-month WhatsApp message exact + encoded',
  );

  // close & reopen keeps plan
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  ok((await page.locator('dialog.sheet[open]').count()) === 0, 'Escape closes sheet');
  await page.evaluate(() => document.querySelector('#pricing').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(900);
  await page.click('.pricing__actions .btn--ink');
  await page.waitForTimeout(600);
  ok((await page.textContent('.sheet__total-value')).includes('900'), 'plan preserved after reopen');

  // switch to monthly inside the sheet
  await page.click('.choice:nth-child(1)');
  await page.waitForTimeout(200);
  ok((await page.textContent('.sheet__total-value')).includes('535'), 'monthly → 535');
  const waOne = await page.getAttribute('.sheet a.btn--ink', 'href');
  ok(
    waOne ===
      'https://wa.me/201029229932?text=' +
        encodeURIComponent('مساء الخير يا ميكافيلي، أنا اخترت اشتراك شهر في جروب البرايفت بقيمة 535 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.'),
    'monthly WhatsApp message exact + encoded',
  );
  await page.screenshot({ path: `${out}/checkout-one.png` });
  await page.click('.sheet__head button');
  await page.waitForTimeout(500);

  // easter egg: 5 rapid taps
  await page.evaluate(() => document.querySelector('.hero').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(1600);
  const box = await page.locator('.shama-hit').boundingBox();
  for (let i = 0; i < 5; i++) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(500);
  ok((await page.textContent('.hero .shama-line__text')).includes('كفاية لعب'), '5th rapid tap → glasses line');
  await page.screenshot({ path: `${out}/glasses.png` });
  await page.waitForTimeout(2200);
  ok((await page.evaluate(() => document.querySelectorAll('.sticky').length)) === 1, 'payment UI untouched by egg');

  // (voice checks run in their own fresh page below)
  // every recording: served, decodable, duration matches its timing file
  const files = ['intro', 'problem', 'system', 'price', 'checkout', 'final'];
  const audits = await page.evaluate(async (names) => {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const outp = [];
    for (const n of names) {
      const r = await fetch(`./audio/shamaa/${n}.mp3`);
      const j = await (await fetch(`./audio/shamaa/${n}.json`)).json();
      const buf = await ac.decodeAudioData(await r.arrayBuffer());
      outp.push({ n, status: r.status, type: r.headers.get('content-type'), dur: buf.duration, json: j.duration, words: j.words.length, text: j.text, env: (j.env || []).length });
    }
    return outp;
  }, files);
  for (const x of audits) {
    ok(x.status === 200 && /audio\/mpeg/.test(x.type) && Math.abs(x.dur - x.json) < 0.12 && x.words === x.text.split(/\s+/).length && x.env > 0,
      `${x.n}.mp3 ${x.dur.toFixed(2)}s (json ${x.json}s, ${x.words} words, env ${x.env})`);
  }

  // ticker: generic labels only
  const tick = await page.$$eval('.ticker__run:first-child li', (els) => [...new Set(els.map((e) => e.textContent.trim()))]);
  ok(JSON.stringify(tick.sort()) === JSON.stringify(['تحديث', 'خطة', 'سيولة', 'متابعة', 'مخاطرة'].sort()), 'ticker shows only generic labels');
  ok((await page.textContent('.hero')).includes('منصة تحليلية مستقلة وغير تابعة للبورصة المصرية أو لأي شركة وساطة.'), 'independence line present');

  // keyboard: radio options reachable
  ok(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  await ctx.close();
}

/* ---------- 2b. voice: on by default, starts on first touch ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__audios = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__audios.push(this);
      return play.call(this);
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/?nointro`);
  await page.waitForTimeout(1500);
  ok((await page.getAttribute('.site-header .voice-toggle', 'aria-pressed')) === 'true', 'voice is ON by default');
  const playing = await page.evaluate(() => window.__audios.some((a) => !a.paused));
  ok(!playing, 'browser holds sound until first touch (no forced autoplay)');
  ok((await page.textContent('.site-header .voice-toggle')).includes('المس عشان تسمع'), 'button hints "touch to hear" while sound is held');
  ok((await page.locator('.dev-placeholder').count()) === 0, 'held sound is not reported as a missing file');
  ok((await page.locator('.hero .btn--quiet .brand-icon--wa').count()) === 1, 'WhatsApp icon on contact button');

  // first tap anywhere (on plain text) starts Sham'a's line with sound
  await page.click('.hero__lede');
  await page.waitForTimeout(1600);
  const a = await page.evaluate(() => {
    const el = window.__audios.at(-1);
    return el ? { src: el.currentSrc, t: el.currentTime, paused: el.paused } : null;
  });
  ok(a && /audio\/shamaa\/problem\.mp3$/.test(a.src) && !a.paused && a.t > 0.5, `first tap starts the hero recording (${a && a.src.split('/').pop()} @ ${a && a.t.toFixed(2)}s)`);
  ok((await page.textContent('.site-header .voice-toggle')).includes('كتم الصوت'), 'button now offers mute');
  ok((await page.locator('.dev-placeholder').count()) === 0, 'no DEV note when the recording loads');
  const timing = await page.evaluate(async () => (await fetch('./audio/shamaa/problem.json')).json());
  const sync = await page.evaluate((words) => {
    const el = window.__audios.at(-1);
    const t = el.currentTime;
    let expect = -1;
    words.forEach((w, i) => { if (w.start <= t) expect = i; });
    const shown = document.querySelectorAll('.hero .shama-line .w:not(.is-ahead)').length - 1;
    return { t, expect, shown };
  }, timing.words);
  ok(Math.abs(sync.expect - sync.shown) <= 1, `subtitle word matches audio time (audio word ${sync.expect}, shown ${sync.shown} @ ${sync.t.toFixed(2)}s)`);

  // mute mid-line
  const before = await page.locator('.hero .shama-line .w:not(.is-ahead)').count();
  await page.click('.site-header .voice-toggle');
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.__audios.at(-1).paused), 'mute stops the audio immediately');
  const after = await page.locator('.hero .shama-line .w:not(.is-ahead)').count();
  ok(after >= before, `subtitles continue without jumping back after mute (${before} → ${after} words)`);
  await page.click('.hero__lede'); // a later tap must not un-mute
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.__audios.every((x) => x.paused)), 'tapping the page after mute stays silent');
  await page.waitForTimeout(5000);
  ok((await page.locator('.hero .shama-line.is-speaking').count()) === 0, 'line still completes silently after mute');

  // unmute replays the line with sound
  await page.click('.site-header .voice-toggle');
  await page.waitForTimeout(1200);
  const b2 = await page.evaluate(() => { const el = window.__audios.at(-1); return { src: el.currentSrc, paused: el.paused }; });
  ok(!b2.paused && /problem\.mp3$/.test(b2.src), 'unmute plays the voice again');
  await page.screenshot({ path: `${out}/voice-on.png` });

  // a recorded line triggered later plays straight away (sound already allowed)
  await page.evaluate(() => document.querySelector('#pricing').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(1400);
  await page.click('.plan--two');
  await page.waitForTimeout(2600);
  const p = await page.evaluate(() => { const el = window.__audios.at(-1); return { src: el.currentSrc, paused: el.paused }; });
  ok(!p.paused && /price\.mp3$/.test(p.src), 'price line speaks with voice after choosing two months');
  ok(errors.length === 0, `voice: no page errors (${errors.join(' | ')})`);
  await ctx.close();
}

/* ---------- 3. reduced motion ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base);
  await page.waitForTimeout(800);
  ok((await page.locator('.intro').count()) === 0, 'reduced motion: intro skipped');
  ok(await page.locator('html.rm').count() === 1, 'reduced motion class applied');
  await page.evaluate(() => document.querySelector('#pricing').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.click('.plan--one');
  await page.click('.pricing__actions .btn--ink');
  await page.waitForTimeout(300);
  ok((await page.textContent('.sheet__total-value')).includes('535'), 'reduced motion: checkout works');
  ok(errors.length === 0, 'reduced motion: no errors');
  await ctx.close();
}

/* ---------- 4. WebGL failure fallback ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (String(t).startsWith('webgl')) return null;
      return orig.call(this, t, ...a);
    };
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/?nointro`);
  await page.waitForTimeout(1500);
  ok((await page.getAttribute('.shama-layer', 'data-renderer')) === 'failed', 'no WebGL → SVG fallback');
  await page.screenshot({ path: `${out}/svg-fallback.png` });
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
