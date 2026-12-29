"""The private dashboard over real HTTP on localhost: sign-in, sessions, pushes, replays. Needs aiohttp (else skipped)."""
import gzip
import json
import os
import time
import unittest
from unittest import mock

os.environ.setdefault("TELEGRAM_BOT_TOKEN", "1:x")
try:
    from aiohttp.test_utils import TestClient, TestServer
    from bot import crm_server as SV
except ImportError:
    SV = None
from bot import crm_link as CL

KEY = "k" * 40


@unittest.skipUnless(SV, "aiohttp is not installed")
class Server(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.c = TestClient(TestServer(SV.make_app(KEY)))
        await self.c.start_server()
        self.ts = time.time()

    async def asyncTearDown(self):
        await self.c.close()

    async def push(self, key=KEY, ts=None, admins=(7,), body=None):
        self.ts += 0.01
        body = body or gzip.compress(json.dumps({"ts": ts or self.ts, "admins": list(admins), "data": {"secret_name": "منى"}}).encode())
        return (await self.c.post("/push", data=body, headers={"Authorization": "Bearer " + key})).status

    async def login(self, uid=7, tok=None):
        r = await self.c.post("/login", params={"t": tok or CL.make_token(KEY, "login", uid, 60)}, allow_redirects=False)
        return r.status, r.headers.get("Set-Cookie", "").split(";")[0], r.headers.get("Set-Cookie", "")

    async def get(self, path, cookie=""):
        r = await self.c.get(path, headers={"Cookie": cookie} if cookie else {})
        return r.status, await r.text()

    async def test_nothing_without_signing_in(self):
        await self.push()
        for path in ("/", "/api/data", "/health", "/login", "/x"):
            st, body = await self.get(path)
            self.assertNotIn("منى", body)
            self.assertEqual(st, {"/": 401, "/api/data": 401, "/health": 200, "/login": 403, "/x": 404}[path])

    async def test_sign_in_shows_live_data_and_the_page_holds_none(self):
        await self.push()
        st, ck, full = await self.login()
        self.assertEqual(st, 303)
        for flag in ("HttpOnly", "Secure", "SameSite=Lax"):
            self.assertIn(flag, full)
        st, body = await self.get("/api/data", ck)
        self.assertEqual((st, json.loads(body)["data"]["secret_name"]), (200, "منى"))
        self.assertNotIn("منى", (await self.get("/", ck))[1])

    async def test_login_link_works_once_and_opening_it_does_not_use_it(self):
        await self.push()
        t = CL.make_token(KEY, "login", 7, 60)
        self.assertEqual((await self.get("/login?t=" + t))[0], 200)
        self.assertEqual((await self.login(tok=t))[0], 303)
        self.assertEqual((await self.login(tok=t))[0], 403)

    async def test_bad_links_and_sessions(self):
        await self.push()
        good = CL.make_token(KEY, "login", 7, 60)
        for t in (CL.make_token(KEY, "login", 7, -1), CL.make_token("z" * 40, "login", 7, 60), CL.make_token(KEY, "session", 7, 60), CL.make_token(KEY, "login", 8, 60), good[:-1] + "x", "", "a.b"):
            self.assertEqual((await self.login(tok=t or "none"))[0], 403, t)
        self.assertEqual((await self.get("/api/data", "mc=" + good))[0], 401)

    async def test_removed_admin_loses_access(self):
        await self.push()
        _, ck, _ = await self.login()
        await self.push(admins=(9,))
        self.assertEqual((await self.get("/api/data", ck))[0], 401)

    async def test_push_needs_the_secret_and_refuses_old_copies(self):
        self.assertEqual(await self.push(key="wrong"), 403)
        self.assertEqual(await self.push(), 200)
        self.assertEqual(await self.push(ts=self.ts - 50), 409)
        self.assertEqual(await self.push(ts=time.time() + 9999), 409)
        self.assertEqual(await self.push(body=b"junk"), 400)

    async def test_guessing_is_slowed(self):
        self.assertIn(429, [await self.push(key="wrong") for _ in range(25)])

    async def test_headers(self):
        r = await self.c.get("/")
        self.assertEqual(r.headers["Cache-Control"], "no-store")
        self.assertIn("frame-ancestors 'none'", r.headers["Content-Security-Policy"])

    def test_short_secret_refuses_to_start(self):
        with self.assertRaises(SystemExit):
            SV.make_app("short")


class Link(unittest.TestCase):
    def test_configuration(self):
        st = {}
        self.assertIsNone(CL.login_url(st, 7))
        for bad in (["http://x.com", KEY], ["https://x.com", "short"], ["https://a@x.com", KEY], ["x"]):
            CL.configure(st, bad)
            self.assertEqual(CL.conf(st), {})
        CL.configure(st, ["https://x.com/abc", KEY])
        self.assertTrue(CL.login_url(st, 7).startswith("https://x.com/login?t="))
        CL.configure(st, ["off"])
        self.assertFalse(CL.push(st, {7}))

    def test_failed_push_does_not_log_secrets(self):
        with mock.patch("requests.post", side_effect=OSError("https://x.com " + KEY)), self.assertLogs("bot.crm_link", "WARNING") as l:
            CL._send("https://x.com", KEY, b"")
        self.assertNotIn(KEY, str(l.output))
        self.assertNotIn("x.com", str(l.output))


if __name__ == "__main__":
    unittest.main()
