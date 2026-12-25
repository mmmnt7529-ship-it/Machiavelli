// 🟡 Static version of the gold app (owner 2026-12-23: Railway closed → free on GitHub).
// The page's own code still calls /data, /scalp and /price; this shim answers them in the browser:
//  - /data and /scalp from gold.json, which the Telegram bot's run publishes every minute (branch gold-data);
//  - /price straight from TradingView: OANDA must agree with TVC (gold), Binance with Coinbase (BTC), 0.3%.
// Keys: the owner's master key is checked against its salted hash; friends' daily codes against the hashes
// the bot publishes. This is a light lock only: the data file is public like the repo.
(() => {
  const REPO = "mmmnt7529-ship-it/Machiavelli", BR = "gold-data";
  const OWNER = "f40042b9268c3c117e6aff4ed88c1b62abbf85b679b58a5761d51ecff07d95c1";
  const real = window.fetch.bind(window);
  let doc = null, docAt = 0, pending = null;
  const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {"Content-Type": "application/json"}});
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("gold-app:" + s)));
  const cairo = (d = new Date()) => new Intl.DateTimeFormat("en-CA", {timeZone: "Africa/Cairo"}).format(d);
  const now = () => new Intl.DateTimeFormat("en-GB", {timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false}).format(new Date());
  async function code(master) {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(master), {name: "HMAC", hash: "SHA-256"}, false, ["sign"]);
    const d = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("gold-app:" + cairo())));
    let n = 0n; for (let i = 0; i < 8; i++) n = (n << 8n) | BigInt(d[i]);
    return String(n % 1000000n).padStart(6, "0");
  }
  async function getDoc() {
    if (doc && Date.now() - docAt < 75000) return doc;
    if (pending) return pending;
    pending = (async () => {
      try {
        let r = await real(`https://api.github.com/repos/${REPO}/contents/gold.json?ref=${BR}`, {headers: {Accept: "application/vnd.github.raw"}});
        if (!r.ok) r = await real(`https://raw.githubusercontent.com/${REPO}/${BR}/gold.json?t=${Math.floor(Date.now() / 60000)}`, {cache: "no-store"});
        if (r.ok) { doc = await r.json(); docAt = Date.now(); }
      } catch (e) {}
      pending = null; return doc;
    })();
    return pending;
  }
  async function who(k) {
    if (!k) return null;
    const bad = JSON.parse(localStorage.getItem("gbad") || "[]").filter(t => Date.now() - t < 900000);
    if (bad.length >= 8) return "blocked";
    const h = await sha(k.trim());
    if (h === OWNER) return "owner";
    const d = await getDoc();
    if (d && (d.auth || []).includes(h)) return "friend";
    try { localStorage.setItem("gbad", JSON.stringify([...bad, Date.now()])); } catch (e) {}
    return null;
  }
  function stale(d) {
    return !d || Date.now() / 1000 - d.ts > 600;
  }
  async function price(btc) {
    const t = btc ? ["BINANCE:BTCUSDT", "COINBASE:BTCUSD"] : ["OANDA:XAUUSD", "TVC:GOLD"];
    const r = await real("https://scanner.tradingview.com/global/scan", {method: "POST", headers: {"Content-Type": "text/plain"},
      body: JSON.stringify({symbols: {tickers: t}, columns: ["close", "change", "high", "low"]})});
    const rows = {}; for (const x of ((await r.json()).data || [])) rows[x.s] = x.d;
    const a = rows[t[0]], b = rows[t[1]];
    if (!a || !b || !(a[0] > 0) || !(b[0] > 0) || Math.abs(a[0] / b[0] - 1) > 0.003) return {stale: true};
    return {price: a[0], tvc: b[0], change: a[1], high: a[2], low: a[3], ts: Date.now() / 1000, age: 0, time: now()};
  }
  window.fetch = async (url, opt) => {
    const u = typeof url === "string" ? url : "";
    const m = u.match(/^\/(data|scalp|price)\?(.*)$/);
    if (!m) return real(url, opt);
    const q = new URLSearchParams(m[2]), btc = q.get("a") === "btc";
    const w = await who(q.get("key") || "");
    if (!w || w === "blocked") return json({denied: w || "wrong"}, 403);
    try {
      if (m[1] === "price") {           // the page checks r.url to drop a reply meant for the other tab
        const res = json(await price(btc));
        Object.defineProperty(res, "url", {value: location.origin + u});
        return res;
      }
      const d = await getDoc();
      if (stale(d)) return json(m[1] === "data" ? {error: "البيانات واقفة: البوت بيتنقل بين تشغيلتين أو مش شغال. هحاول تاني لوحدي."} : {cur: null, stale: true});
      if (m[1] === "scalp") return json(btc ? d.btc : d.gold);
      if (!d.data) return json({error: "OANDA وTVC مش متفقين على السعر دلوقتي، مش هعرض أرقام مش متأكد منها."});
      const out = {...d.data};
      if (w === "owner") out.today_code = await code(q.get("key").trim());
      return json(out);
    } catch (e) { return json({error: "مفيش اتصال، بحاول تاني…"}); }
  };
})();
