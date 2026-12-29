"""🖥 The private customers dashboard: its own small web service. It keeps the last view the bot pushed in MEMORY only
(nothing on disk), and shows it to signed-in admins. The page itself holds no data.

  POST /push      the bot, shared secret         GET /login?t=…  → a button; POST /login → session cookie (12 h)
  GET  /          page (needs the cookie)        GET /api/data   JSON (needs the cookie)      GET /health  no data
Env: CRM_SECRET (32+ characters, the same one given to /crmserver), PORT. Run: python -m bot.crm_server
"""
from __future__ import annotations

import gzip
import hmac
import json
import logging
import os
import time
from pathlib import Path

from aiohttp import web

from .crm_link import make_token, read_token

log = logging.getLogger("crm-server")
PAGE = Path(__file__).resolve().parent / "crm_page.html"
COOKIE, SESSION_S, MAX = "mc", 12 * 3600, 8 * 1024 * 1024
HEAD = {"Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
        "Strict-Transport-Security": "max-age=31536000",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}
SHELL = ('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ميكافيلي</title>'
         '<body style="background:#0a0c12;color:#ece7da;font:18px/1.7 Tahoma,sans-serif;padding:15vh 24px;text-align:center">{}</body></html>')


def make_app(secret: str) -> web.Application:
    if len(secret) < 32:
        raise SystemExit("CRM_SECRET is missing or shorter than 32 characters")
    st = {"ts": 0.0, "got": 0.0, "admins": set(), "data": None, "used": {}, "bad": {}}

    @web.middleware
    async def headers(req, handler):
        try:
            r = await handler(req)
        except web.HTTPException as e:
            r = e
        r.headers.update(HEAD)
        if isinstance(r, web.HTTPException):
            raise r
        return r

    def slow(req) -> bool:
        """More than 20 wrong keys or links in 15 minutes from one address → refused for a while."""
        ip, now = req.headers.get("X-Forwarded-For", req.remote or "?").split(",")[-1].strip(), time.time()
        st["bad"] = {k: v for k, v in st["bad"].items() if now - v[-1] < 900} if len(st["bad"]) > 2000 else st["bad"]
        b = st["bad"][ip] = [t for t in st["bad"].get(ip, []) if now - t < 900][-20:]
        b.append(now)
        return len(b) > 20

    def who(req) -> int | None:
        t = read_token(secret, "session", req.cookies.get(COOKIE, ""))
        return t[0] if t and t[0] in st["admins"] else None         # removed admins lose access at the next push

    async def push(req):
        if not hmac.compare_digest(req.headers.get("Authorization", "").encode(), f"Bearer {secret}".encode()):
            return web.json_response({"error": "denied"}, status=429 if slow(req) else 403)
        raw = await req.read()
        try:
            d = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
            ts, adm, data = float(d["ts"]), {int(x) for x in d["admins"]}, d["data"]
        except (ValueError, KeyError, TypeError, OSError, EOFError):
            return web.json_response({"error": "bad"}, status=400)
        if ts <= st["ts"] or abs(time.time() - ts) > 300:
            return web.json_response({"error": "old"}, status=409)      # a replayed or late copy never replaces a newer one
        st.update(ts=ts, got=time.time(), admins=adm, data=data)
        return web.json_response({"ok": True})

    async def login(req):
        t = req.query.get("t", "")
        ok = read_token(secret, "login", t)
        if not ok or ok[0] not in st["admins"] or ok[1] in st["used"]:
            return web.Response(text=SHELL.format("اللينك ده خلص أو اتفتح قبل كده.<br>اكتب /dashboard للبوت يبعتلك واحد جديد."),
                                content_type="text/html", status=429 if slow(req) else 403)
        if req.method == "GET":           # a preview robot opening the link must not use it up
            return web.Response(text=SHELL.format('<h1 style="color:#c9a55c">ميكافيلي</h1><form method="post"><button style="font:inherit;padding:12px 32px;background:#c9a55c;'
                                                  'color:#0a0c12;border:0;border-radius:6px">ادخل اللوحة</button></form>'), content_type="text/html")
        now = time.time()
        st["used"] = {k: v for k, v in st["used"].items() if now - v < 900}
        st["used"][ok[1]] = now
        r = web.HTTPSeeOther("/")
        r.set_cookie(COOKIE, make_token(secret, "session", ok[0], SESSION_S), max_age=SESSION_S, httponly=True, secure=True, samesite="Lax", path="/")
        raise r

    async def page(req):
        if not who(req):
            return web.Response(text=SHELL.format("اللوحة دي خاصة بالإدارة.<br>اكتب /dashboard للبوت يبعتلك لينك الدخول."), content_type="text/html", status=401)
        return web.Response(text=PAGE.read_text(encoding="utf-8"), content_type="text/html")

    async def data(req):
        if not who(req):
            return web.json_response({"error": "login"}, status=401)
        return web.json_response({"ts": st["ts"], "now": time.time(), "data": st["data"]})

    async def logout(_req):
        r = web.HTTPSeeOther("/")
        r.del_cookie(COOKIE, path="/")
        raise r

    async def health(_req):
        return web.json_response({"ok": True, "fresh": bool(st["ts"]) and time.time() - st["ts"] < 180})

    app = web.Application(client_max_size=MAX, middlewares=[headers])
    app.add_routes([web.post("/push", push), web.get("/login", login), web.post("/login", login), web.get("/", page), web.get("/api/data", data),
                    web.post("/logout", logout), web.get("/health", health)])
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    # access_log off: login links carry a token in the address
    web.run_app(make_app(os.environ.get("CRM_SECRET", "")), port=int(os.environ.get("PORT", "8080")), access_log=None)
