const { chromium } = require("playwright"); const path = require("path"); const icons = require("./icons.js");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 256, height: 256 } });
  for (const [name, body] of Object.entries(icons)) for (const [suffix, color] of [["", "#F5F7FB"], ["_dark", "#060A14"]]) {
    await p.setContent(`<html><body style="margin:0;background:transparent"><svg width="256" height="256" viewBox="0 0 64 64" fill="none" stroke="${color}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg></body></html>`);
    await p.screenshot({ path: path.join(__dirname, "icons", `${name}${suffix}.png`), omitBackground: true });
  }
  await b.close(); console.log("icons ok");
})();
