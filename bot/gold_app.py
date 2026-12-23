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
import time
from pathlib import Path

from aiohttp import web

log = logging.getLogger("gold_app")
KEY = (os.environ.get("GOLD_KEY") or os.environ.get("LIVE_KEY") or "").strip()
PAGE = Path(__file__).resolve().parent.parent / "live" / "gold.html"
from .goldengine import (BTC, BX, PRICE, SCALP, STATE, btc_tick, btc_view, gold_view, reg_tick,  # noqa: E402
                         scalp_tick, tick)


async def loop() -> None:
    while True:
        try:
            await asyncio.to_thread(tick)
        except Exception:
            log.exception("gold tick failed")
        await asyncio.sleep(30)


async def btc_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(btc_tick)
        except Exception:
            log.exception("btc tick failed")
        await asyncio.sleep(3)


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
        await asyncio.sleep(2)


async def scalp(req):
    who = allowed(req)
    if who in (None, "blocked"):
        return web.json_response({"denied": who or "wrong"}, status=403, headers={"Cache-Control": "no-store"})
    return web.json_response(btc_view() if req.query.get("a") == "btc" else gold_view(), headers={"Cache-Control": "no-store"})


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
