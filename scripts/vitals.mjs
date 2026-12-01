// Rough lab Web Vitals under a throttled mobile profile. Usage: node scripts/vitals.mjs <url>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = process.argv[2] ?? 'http://127.0.0.1:4173';

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const scenario of ['returning', 'first-visit']) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });
  if (scenario === 'returning') await ctx.addInitScript(() => localStorage.setItem('shama:intro:v1', 'done'));
  await ctx.addInitScript(() => {
    window.__v = { lcp: 0, cls: 0, lcpEl: '' };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        window.__v.lcp = e.startTime;
        window.__v.lcpEl = e.element ? e.element.tagName + '.' + e.element.className : '';
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(scenario === 'first-visit' ? 9000 : 4000);
  // INP proxy: time from tap on a plan to next paint
  await page.evaluate(() => document.querySelector('#pricing').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(1500);
  const inp = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const el = document.querySelector('.plan--one');
        const t0 = performance.now();
        el.click();
        requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - t0), 0));
      }),
  );
  const v = await page.evaluate(() => window.__v);
  console.log(`${scenario.padEnd(12)} LCP ${Math.round(v.lcp)}ms (${v.lcpEl})  CLS ${v.cls.toFixed(3)}  tap→paint ${Math.round(inp)}ms`);
  await ctx.close();
}
await browser.close();
