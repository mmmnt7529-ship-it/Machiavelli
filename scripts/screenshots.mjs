// Usage: node scripts/screenshots.mjs <baseUrl> <outDir> [--intro]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'screenshots';
mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '412x915', width: 412, height: 915, mobile: true },
  { name: '768x1024', width: 768, height: 1024, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
    locale: 'ar-EG',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${base}/?nointro`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: `${out}/${vp.name}-hero.png` });
  const sections = ['#assess', '#room .before', '#room .during', '#room .after', '#demo', '#trust', '#pricing', '.final'];
  for (const sel of sections) {
    await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start', behavior: 'instant' }), sel);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${out}/${vp.name}-${sel.replace(/[#. ]+/g, '_').replace(/^_/, '')}.png` });
  }
  await page.screenshot({ path: `${out}/${vp.name}-full.png`, fullPage: true });
  console.log(vp.name, 'overflowX', overflow, errors.length ? errors : 'no errors');
  await ctx.close();
}
await browser.close();
