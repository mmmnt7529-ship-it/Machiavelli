"""📱 مكتب الدهب — the owner's personal gold app as its OWN Railway service (`gold-app`, live/Dockerfile.gold).
Owner's order 2026-12-17: a separate program, nothing to do with ميكا لايف.

Routes: / (the app), /data?key=GOLD_KEY (JSON), /manifest.json, /icon.svg; the old /gold paths answer too.
A loop every 30 s keeps the analysis and the honest journal (bot/goldjournal.py, /data volume) moving.
Env: GOLD_KEY (falls back to LIVE_KEY), PORT, GOLD_DB.
"""
from __future__ import annotations

import asyncio
import logging
import os
import threading
import time
from pathlib import Path

from aiohttp import web

log = logging.getLogger("gold_app")
KEY = (os.environ.get("GOLD_KEY") or os.environ.get("LIVE_KEY") or "").strip()
PAGE = Path(__file__).resolve().parent.parent / "live" / "gold.html"
STATE: dict = {"a": None, "j": None}
LOCK = threading.Lock()


def tick() -> None:
    from . import gold as G, goldjournal as J, goldpro as P
    with LOCK:
        d = G.data(False, 8)
        if not d:
            return
        a = P.analyze(d, P.flow_rows())
        if STATE["j"] is None:
            STATE["j"] = J.load()
        g = d["g"]
        hi = max(x for x in (a["price"], g.get("high|1")) if G._n(x))
        lo = min(x for x in (a["price"], g.get("low|1")) if G._n(x))
        if J.update(STATE["j"], a, hi, lo, g=g):
            J.save(STATE["j"])
        a["journal"] = J.stats(STATE["j"])
        STATE["a"] = a


async def loop() -> None:
    while True:
        try:
            await asyncio.to_thread(tick)
        except Exception:
            log.exception("gold tick failed")
        await asyncio.sleep(30)


SCALP: dict = {"s": None, "t": None, "reg": None, "bt": None}
SLOCK = threading.Lock()


def scalp_tick() -> None:
    from . import goldscalp as GS, goldtrend as GT
    with SLOCK:
        if SCALP["s"] is None:
            SCALP["s"] = GS.Scalper(GS.path())
            SCALP["t"] = GT.Trend(GT.path())
        s = SCALP["s"]
        s.step(SCALP["reg"])
        if s.x:
            SCALP["t"].step(s.x, s.x.get("_tvc"), SCALP["reg"])


def reg_tick() -> None:
    """Hourly candles (Yahoo GC=F) → the breakout regime. Every minute; quicker right after the hour closes."""
    from . import goldbt as B, goldtrend as GT
    bars = B.candles("GC=F", "60d", "1h")
    if bars:
        SCALP["reg"] = GT.regime(bars)
    b5 = B.candles("GC=F", "5d", "5m")
    if len(b5) > 300:
        SCALP["b5"] = b5
    h = B.candles(BTC["yahoo"], "60d", "1h")
    if h:
        BX["reg"] = GT.regime(h)
    b5 = B.candles(BTC["yahoo"], "5d", "5m")
    if len(b5) > 300:
        BX["b5"] = b5


PRICE: dict = {"p": None, "btc": None}

# ₿ Bitcoin (owner 2026-12-21): price + math + the hourly trend card only. 5-minute scalps were tested on BTC and
# lost after spread, so there are none. Sources: Binance BTCUSDT and Coinbase BTCUSD (TradingView) must agree.
BTC = {"a": "BINANCE:BTCUSDT", "b": "COINBASE:BTCUSD", "yahoo": "BTC-USD", "cost": 20.0}
BX: dict = {"t": None, "x": None, "reg": None, "b5": None, "bt": None}
BLOCK = threading.Lock()


def _agree(x, y, tol=0.003) -> bool:
    from . import gold as G
    return bool(x and y and G._n(x.get("close")) and G._n(y.get("close")) and y["close"]
                and abs(x["close"] / y["close"] - 1) <= tol)


def btc_tick() -> None:
    from . import gold as G, goldtrend as GT
    rows = G._scan([BTC["a"], BTC["b"]], ["close", "change", "high", "low", "high|1", "low|1"] + GT.TCOLS)
    x, y = rows.get(BTC["a"]), rows.get(BTC["b"])
    if not _agree(x, y):
        return
    with BLOCK:
        if BX["t"] is None:
            BX["t"] = GT.Trend(GT.path("btc_trend"), cost=BTC["cost"], weekend=False)
        BX["x"] = x
        BX["t"].step(x, y, BX["reg"])


async def btc_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(btc_tick)
        except Exception:
            log.exception("btc tick failed")
        await asyncio.sleep(3)


def price_tick() -> None:
    """Light scan every ~1.5 s for the live price on the page (OANDA must match TVC within 0.3%)."""
    from . import gold as G
    rows = G._scan(["OANDA:XAUUSD", "TVC:GOLD", BTC["a"], BTC["b"]], ["close", "change", "high", "low"])
    for key, a, b in (("p", "OANDA:XAUUSD", "TVC:GOLD"), ("btc", BTC["a"], BTC["b"])):
        x, y = rows.get(a), rows.get(b)
        if _agree(x, y):
            PRICE[key] = {"price": x["close"], "tvc": y["close"], "change": x.get("change"), "high": x.get("high"),
                          "low": x.get("low"), "ts": time.time()}


async def price_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(price_tick)
        except Exception:
            log.exception("price tick failed")
        await asyncio.sleep(1.5)


async def price(req):
    who = allowed(req)
    if who in (None, "blocked"):
        return web.json_response({"denied": who or "wrong"}, status=403, headers={"Cache-Control": "no-store"})
    p = PRICE["btc" if req.query.get("a") == "btc" else "p"]
    if not p or time.time() - p["ts"] > 20:
        return web.json_response({"stale": True}, headers={"Cache-Control": "no-store"})
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return web.json_response({**p, "age": round(time.time() - p["ts"], 1),
                              "time": datetime.now(ZoneInfo("Africa/Cairo")).strftime("%H:%M:%S")},
                             headers={"Cache-Control": "no-store"})


async def reg_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(reg_tick)
        except Exception:
            log.exception("regime tick failed")
        await asyncio.sleep(20 if time.localtime().tm_min < 5 else 60)


async def bt_loop() -> None:
    """The honest backtest shown on the page: at start, then every 12 h."""
    from . import goldbt as B
    while True:
        try:
            SCALP["bt"] = await asyncio.to_thread(B.server)
        except Exception:
            log.exception("backtest failed")
        try:
            BX["bt"] = await asyncio.to_thread(B.btc_server, BTC["cost"])
        except Exception:
            log.exception("btc backtest failed")
        await asyncio.sleep(12 * 3600)


async def scalp_loop() -> None:
    """⚡ market-price scalps: every 3 s, even with the page closed (the record keeps going)."""
    while True:
        try:
            await asyncio.to_thread(scalp_tick)
        except Exception:
            log.exception("scalp tick failed")
        await asyncio.sleep(3)


async def scalp(req):
    who = allowed(req)
    if who in (None, "blocked"):
        return web.json_response({"denied": who or "wrong"}, status=403, headers={"Cache-Control": "no-store"})
    if req.query.get("a") == "btc":
        return web.json_response(btc_view(), headers={"Cache-Control": "no-store"})
    s = SCALP["s"]
    out = s.view() if s else {"cur": None}
    if SCALP["t"]:
        out["trend"] = SCALP["t"].view(s.x if s else None, SCALP["reg"])
    out["bt"] = SCALP["bt"]
    try:
        from . import goldquant as Q
        px = (PRICE["p"] or {}).get("price") or out.get("price")
        q = Q.compute(SCALP.get("b5") or [], px) if SCALP.get("b5") else None
        if q:
            out["quant"] = {k: v for k, v in q.items() if k not in ("mu5", "s2_5")}
            for t in (out.get("cur"), (out.get("trend") or {}).get("cur")):
                if t and px:
                    t["odds"] = Q.odds(q, t["entry"], t["now_stop"], t["t1"], t["t2"], t["dir"], px)
    except Exception:
        log.exception("quant failed")
    return web.json_response(out, headers={"Cache-Control": "no-store"})


def btc_view() -> dict:
    from datetime import datetime
    from zoneinfo import ZoneInfo
    x = BX["x"]
    p = PRICE.get("btc") or {}
    px = p.get("price") or (x or {}).get("close")
    out = {"asset": "btc", "cur": None, "noscalp": True, "price": px, "change": p.get("change") or (x or {}).get("change"),
           "time": datetime.now(ZoneInfo("Africa/Cairo")).strftime("%H:%M:%S"), "bt": BX["bt"]}
    if BX["t"]:
        xx = dict(x or {})
        if px:
            xx["close"] = px
        out["trend"] = BX["t"].view(xx if x else None, BX["reg"])
    try:
        from . import goldquant as Q
        q = Q.compute(BX["b5"], px) if BX["b5"] else None
        if q:
            out["quant"] = {k: v for k, v in q.items() if k not in ("mu5", "s2_5")}
            t = (out.get("trend") or {}).get("cur")
            if t and px:
                t["odds"] = Q.odds(q, t["entry"], t["now_stop"], t["t1"], t["t2"], t["dir"], px)
    except Exception:
        log.exception("btc quant failed")
    return out


async def page(_req):
    return web.FileResponse(PAGE, headers={"Cache-Control": "no-store"})


FAILS: dict = {}          # ip -> [timestamps of wrong keys]: 6-digit codes must not be guessable


def allowed(req) -> str | None:
    """'owner' for the master key, 'friend' for today's code, None otherwise (with a per-IP brake)."""
    from . import goldpass as GP
    ip = (req.headers.get("X-Forwarded-For") or req.remote or "?").split(",")[0].strip()
    now = time.time()
    bad = [t for t in FAILS.get(ip, []) if now - t < 900]
    if len(bad) >= 8:
        return "blocked"
    k = (req.query.get("key") or "").strip()
    if KEY and k == KEY:
        return "owner"
    if KEY and k == GP.code(KEY):
        return "friend"
    FAILS[ip] = bad + [now]
    if len(FAILS) > 5000:
        FAILS.clear()
    return None


async def data(req):
    who = allowed(req)
    if who in (None, "blocked"):
        return web.json_response({"denied": who or "wrong"}, status=403, headers={"Cache-Control": "no-store"})
    try:
        await asyncio.to_thread(tick)
    except Exception:
        log.exception("gold tick failed")
    if not STATE["a"]:
        return web.json_response({"error": "OANDA وTVC مش متفقين على السعر دلوقتي، مش هعرض أرقام مش متأكد منها."},
                                 headers={"Cache-Control": "no-store"})
    out = dict(STATE["a"])
    if who == "owner":
        from . import goldpass as GP
        out["today_code"] = GP.code(KEY)
    return web.json_response(out, headers={"Cache-Control": "no-store"})


async def manifest(_req):
    return web.json_response({"name": "مكتب الدهب", "short_name": "الدهب", "start_url": "/", "scope": "/",
                              "display": "standalone", "orientation": "portrait", "lang": "ar", "dir": "rtl",
                              "background_color": "#14110a", "theme_color": "#14110a",
                              "icons": [{"src": "/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}]})


async def icon(_req):
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#14110a"/>'
           '<path d="M20 70 L32 46 H68 L80 70 Z" fill="#e2b23a"/><path d="M32 46 L40 30 H60 L68 46 Z" fill="#f6d77a"/></svg>')
    return web.Response(text=svg, content_type="image/svg+xml")


async def start(app):
    log.info("gold app: key %s", "set" if KEY else "MISSING (set GOLD_KEY)")
    app["loop"] = asyncio.create_task(loop())
    app["scalp"] = asyncio.create_task(scalp_loop())
    app["reg"] = asyncio.create_task(reg_loop())
    app["bt"] = asyncio.create_task(bt_loop())
    app["price"] = asyncio.create_task(price_loop())
    app["btc"] = asyncio.create_task(btc_loop())


def make_app() -> web.Application:
    app = web.Application()
    for p, h in (("/", page), ("/gold", page), ("/data", data), ("/gold/data", data), ("/scalp", scalp), ("/price", price), ("/manifest.json", manifest),
                 ("/gold/manifest.json", manifest), ("/icon.svg", icon), ("/gold/icon.svg", icon)):
        app.router.add_get(p, h)
    app.on_startup.append(start)
    return app


if __name__ == "__main__":
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
    web.run_app(make_app(), port=int(os.environ.get("PORT", "8080")))
