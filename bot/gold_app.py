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
        if J.update(STATE["j"], a, hi, lo):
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


async def page(_req):
    return web.FileResponse(PAGE, headers={"Cache-Control": "no-store"})


async def data(req):
    if not KEY or req.query.get("key") != KEY:
        raise web.HTTPForbidden()
    try:
        await asyncio.to_thread(tick)
    except Exception:
        log.exception("gold tick failed")
    if not STATE["a"]:
        return web.json_response({"error": "OANDA وTVC مش متفقين على السعر دلوقتي، مش هعرض أرقام مش متأكد منها."},
                                 headers={"Cache-Control": "no-store"})
    return web.json_response(STATE["a"], headers={"Cache-Control": "no-store"})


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


def make_app() -> web.Application:
    app = web.Application()
    for p, h in (("/", page), ("/gold", page), ("/data", data), ("/gold/data", data), ("/manifest.json", manifest),
                 ("/gold/manifest.json", manifest), ("/icon.svg", icon), ("/gold/icon.svg", icon)):
        app.router.add_get(p, h)
    app.on_startup.append(start)
    return app


if __name__ == "__main__":
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
    web.run_app(make_app(), port=int(os.environ.get("PORT", "8080")))
