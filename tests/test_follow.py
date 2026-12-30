"""👀 «ميكا بيتابعك»: what it understands, what it leaves to others, one message per change, Pro's extra detail, and who never hears from it. No network."""
import json
import unittest
from datetime import datetime, timedelta
from unittest import mock

from tests.test_crm import ADMIN, U, Base
from bot import care as CARE, cron as C, crm as CRM, features as F, follow as FO, interest as INT, market as MK, news as N, personal as P, wire as WR, workshop as WS, wsdata as W

NOW = datetime(2026, 12, 30, 11, 0, tzinfo=W.TZ)          # a Wednesday, session open


class Words(unittest.TestCase):
    def r(self, t, now=NOW):
        return FO.read(t, now)

    def test_holdings(self):
        self.assertEqual([(x["s"], x["q"], x["p"]) for x in self.r("معايا 500 فوري بـ17 و200 جهينة، خليك متابعهم")[1]], [("FWRY", 500, 17), ("JUFO", 200, None)])
        self.assertEqual([(x["s"], x["q"], x["p"]) for x in self.r("معايا ١٠٠٠ سهم COMI ب ٨٥٫٥ و 50 FWRY ب 16")[1]], [("COMI", 1000, 85.5), ("FWRY", 50, 16)])
        self.assertEqual(self.r("معايا 5 الاف سهم بلتون ب 3.2")[1][0]["q"], 5000)
        self.assertEqual([x["s"] for x in self.r("تابعلي وادي كوم امبو")[1]], ["WKOL"])

    def test_left_to_others(self):
        for t in ("معايا 500 فوري ب 17 أبيع؟", "معايا 10 الاف جنيه اشتري ايه", "تابع COMI", "نبهني COMI 90", "ذكرني COMI 90", "بطل تبعتلي رسايل", "وقف الرسايل", "الاشتراك في المتابعة بكام", "ايه رايك في فوري",
                  "سجلت في البرايفت", "عندي مشكلة في الاشتراك", "عرفني يعني ايه مكرر ربحية", "بلغني اخبار السوق", "عندي سؤال عن فوري", "انا متابع فوري من زمان", "عايز متابعة للاسهم", "الناس بتتابع ايه", "السوق عامل ايه"):
            self.assertIsNone(self.r(t), t)

    def test_times(self):
        at = lambda t: self.r(t)[2]     # noqa: E731
        self.assertEqual(at("فكرني بفوري بكرة قبل الجلسة").isoformat()[:16], "2026-12-31T09:30")
        self.assertEqual(at("فكرني بعد ساعتين"), NOW + timedelta(hours=2))
        self.assertEqual(at("فكرني يوم الاحد الساعة 10 ونص بجهينة").isoformat()[:16], "2027-01-03T10:30")
        self.assertEqual(at("فكرني بكرة الساعة 3").hour, 15)
        self.assertEqual(at("فكرني بكرة بالليل").hour, 20)
        self.assertEqual(at("فكرني بعد بكرة").day, 1)
        self.assertEqual(at("فكرني النهارده الساعة 9 الصبح"), "past")
        self.assertIsNone(at("فكرني بفوري"))
        self.assertEqual(self.r("فكرني بفوري بكرة")[1], "FWRY")
        self.assertEqual(FO.when("قبل الجلسه", datetime(2026, 12, 31, 12, 0, tzinfo=W.TZ)).isoformat()[:10], "2027-01-03")      # Thursday noon → Sunday


class Live(Base):
    def setUp(self):
        super().setUp()
        FO.LAST.update(scan=-1e9)
        FO.NEWS.clear()
        FO.NEWS.update(at=0.0, x=[])
        WS.SESS.clear()
        self.ch, self.news = {}, []
        self.st["wire"] = {"ev": [], "ids": {}, "ok": None}
        rows = {s: {"name": s, "close": 17.3, "change": 4.0, "change_abs": .6, "volume": 200.0, "average_volume_10d_calc": 100.0, "day": "2026-12-30", "sector": "Tech", "low": 16.9, "high": 17.5, "SMA50": 16.0}
                for s in ("FWRY", "A", "B", "D", "E")}
        for p in (mock.patch.object(MK, "live_changes", lambda s: {k: v for k, v in self.ch.items() if k in s}), mock.patch.object(P, "confirm_move", lambda *a: True), mock.patch.object(P, "prices", lambda s: {"FWRY": 17.3}),
                  mock.patch.object(N, "latest", lambda h=6: self.news), mock.patch.object(W, "exchange", lambda: {"rows": rows, "at": NOW}), mock.patch.object(FO.asyncio, "sleep", mock.AsyncMock())):
            p.start()
            self.addCleanup(p.stop)

    async def run_job(self, now=NOW):
        FO.LAST["scan"] = -1e9
        FO.NEWS["try"] = 0
        self.bot.out.clear()
        await FO.job(self.bot, self.st, now, C.send)
        return self.bot.to(U)

    def mem(self, uid=U):
        return self.st["follow"]["u"][str(uid)]

    async def test_nothing_is_saved_before_yes(self):
        r = await self.say("معايا 500 فوري بـ17 و200 جهينة، خليك متابعهم")
        self.assertIn("فهمت كده", r)
        self.assertIn("المتوسط مش معروف", r)
        self.assertEqual((self.st["pf"].get(str(U)), self.mem()["s"]), (None, {}))
        r = await self.tap("fo:ok")
        self.assertEqual(self.st["pf"][str(U)], {"FWRY": [500, 17]})
        self.assertEqual(set(self.mem()["s"]), {"FWRY", "JUFO"})
        self.assertIn("4٪", r)
        self.assertIn("قديم", await self.tap("fo:ok"))                      # the same button twice

    async def test_saying_it_again_replaces_and_says_so(self):
        self.st["pf"][str(U)] = {"FWRY": [100, 10.0]}
        self.assertIn("المسجل دلوقتي 100", await self.say("سجلي معايا 500 فوري ب 17"))
        await self.tap("fo:no")
        self.assertEqual(self.st["pf"][str(U)], {"FWRY": [100, 10.0]})

    async def test_a_move_once_with_what_is_unknown(self):
        await self.say("لو حصل حاجة في فوري بلغني")
        await self.run_job()
        self.ch = {"FWRY": (17.3, 4.2)}
        self.news = [{"id": "old", "title": "خبر عن شركة تانية", "published": 1, "relatedSymbols": []}]
        r = await self.run_job()
        self.assertEqual(len(r), 1)
        self.assertIn("+4.2%", r[0])
        self.assertIn("مش معروف", r[0])
        self.assertNotIn("تفاصيل برو", r[0])
        self.assertNotIn("/pro", r[0])                                       # no selling inside an alert
        self.assertEqual(await self.run_job(NOW + timedelta(minutes=70)), [])
        self.ch = {"FWRY": (18.5, 8.4)}
        self.assertEqual(len(await self.run_job(NOW + timedelta(minutes=80))), 1)      # the next step

    async def test_unread_news_is_not_no_news(self):
        await self.say("تابعلي فوري")
        self.ch = {"FWRY": (17.3, 4.2)}
        self.assertIn("ما عرفتش أقرا الأخبار", (await self.run_job())[0])

    async def test_pro_hears_earlier_with_detail(self):
        self.paid()
        self.st["pf"][str(U)] = {"FWRY": [500, 17.0]}
        await self.say("تابعلي فوري")
        self.ch = {"FWRY": (17.3, 2.6)}
        r = (await self.run_job())[0]
        for x in ("تفاصيل برو", "2.0 ضعف", "قطاعه", "16.9", "متوسط 50 يوم", "500 سهم", "قبل العمولات"):
            self.assertIn(x, r)
        self.st["ref"]["vip"].clear()
        self.mem()["mv"].clear()
        self.assertEqual(await self.run_job(NOW + timedelta(hours=2)), [])          # free: 2.6% is not enough

    async def test_event_once_with_its_source(self):
        await self.say("تابعلي فوري")
        self.st["wire"]["ev"] = [{"d": "2026-12-29", "p": "b", "i": 90000001, "s": "FWRY", "k": "note", "t": "خبر قديم"}]
        self.assertEqual(await self.run_job(), [])                                    # the first look writes down what is there
        self.st["wire"]["ev"] = self.st["wire"]["ev"] + [{"d": "2026-12-30", "p": "b", "i": 90000002, "s": "FWRY", "k": "own", "dir": "down", "a": 6.0, "b": 4.5, "w": "صندوق تجريبي", "t": "صندوق يخفض حصته"}]
        r = await self.run_job()
        self.assertIn("صندوق تجريبي", r[0])
        self.assertIn("alborsaanews", r[0])
        self.assertEqual(await self.run_job(NOW + timedelta(hours=2)), [])
        json.dumps(self.st, ensure_ascii=False)

    async def test_limits_a_day_and_nothing_lost(self):
        await self.say("تابعلي فوري")
        await self.run_job()
        got = 0
        for i in range(6):
            self.news = self.news + [{"id": f"n{i}", "title": f"عنوان رقم{i} مختلف{i} تماما{i}", "published": 1, "relatedSymbols": [{"symbol": "EGX:FWRY"}], "storyPath": "/n"}]
            got += len(await self.run_job(NOW.replace(hour=10) + timedelta(minutes=70 * i)))
        self.assertEqual(got, 3)
        self.assertTrue(self.mem()["q"])
        self.assertEqual(len(await self.run_job(NOW + timedelta(days=1))), 1)

    async def test_told_once_not_twice(self):
        self.st["users"][str(U)]["watch"] = ["FWRY"]
        INT.remember(self.st, U, "FWRY", "2026-12-30")
        with mock.patch.object(P, "confirm_move", lambda *a: True):
            self.assertEqual(len(F.big_moves(self.st, {"FWRY": (17.3, 5.0)}, "2026-12-30")), 1)
            self.st["moved"] = {}
            await self.say("تابعلي فوري")
            self.assertEqual(F.big_moves(self.st, {"FWRY": (17.3, 5.0)}, "2026-12-30"), [])
        self.assertEqual(INT.targets(self.st, "FWRY", "move"), [])

    async def test_reminder(self):
        INT.remember(self.st, U, "FWRY", "2026-12-30")
        r = await self.say("فكرني بيه بعد ساعتين")
        self.assertIn("هفكرك بـ<b>", r)
        at = datetime.fromisoformat(self.mem()["rem"][0]["at"])
        self.assertEqual(await self.run_job(at - timedelta(minutes=2)), [])
        r = await self.run_job(at)
        self.assertIn("17.3", r[0])
        self.assertEqual(await self.run_job(at + timedelta(minutes=5)), [])
        await self.say("فكرني بعد ساعة")
        await self.tap(f"fo:rx:{self.mem()['rem'][0]['id']}")
        self.assertEqual(self.mem()["rem"], [])

    async def test_who_never_hears(self):
        await self.say("تابعلي فوري")
        self.ch = {"FWRY": (17.3, 5.0)}
        self.st["stopped"] = [U]
        self.assertEqual(await self.run_job(), [])
        self.st["stopped"] = []
        self.st["follow"]["stage"] = "off"
        self.assertEqual(await self.run_job(), [])
        self.st["follow"]["stage"] = "all"
        with mock.patch.object(CARE, "asleep", lambda s: {U}):
            self.assertEqual(await self.run_job(), [])
        self.st["subscribers"].append(777)                                            # someone who never asked
        await self.run_job()
        self.assertEqual(self.bot.to(777), [])

    async def test_stop_words_win(self):
        await self.say("تابعلي فوري")
        await self.say("بطل تتابع فوري")
        self.assertEqual(self.mem()["s"], {})
        await self.say("وقف كل الرسايل")
        self.assertTrue(CRM.opted_out(self.st, U))

    async def test_wipe_and_forgetme(self):
        self.st["pf"][str(U)] = {"FWRY": [1, 1.0]}
        await self.say("تابعلي فوري")
        self.assertIn("أمسح", await self.say("امسح ذاكرتك"))
        self.assertTrue(self.mem()["s"])
        await self.tap("fo:wipe!")
        self.assertNotIn(str(U), self.st["follow"]["u"])
        self.assertIn("FWRY", self.st["pf"][str(U)])
        await self.say("تابعلي فوري")
        await self.say("/forgetme")
        self.assertNotIn(str(U), self.st["follow"]["u"])

    async def test_votes_calm_list(self):
        await self.say("تابعلي فوري")
        self.ch = {"FWRY": (17.3, 4.2)}
        await self.run_job()
        await self.tap("fo:n:FWRY")
        await self.tap("fo:n:FWRY")
        self.assertEqual(self.st["follow"]["n"]["noise"], 1)
        self.assertIn("6٪", await self.tap("fo:calm"))
        self.assertIn("الفرق في ميكا برو", await self.say("/mika"))
        self.assertIn("إزعاج" if False else "👎 1", await self.say("/follow", uid=ADMIN))

    async def test_level_goes_to_the_price_alerts(self):
        await self.say("بلغني لو فوري وصل 20")
        self.assertEqual([(a["sym"], a["uid"]) for a in self.st["alerts"]], [("FWRY", U)])

    async def test_admin_stage(self):
        await self.say("/follow admin", uid=ADMIN)
        await self.say("تابعلي فوري")
        self.assertNotIn(str(U), self.st["follow"]["u"])

    async def test_blocked(self):
        await self.say("تابعلي فوري")
        self.ch = {"FWRY": (17.3, 4.2)}
        with mock.patch.object(C, "send", mock.AsyncMock(return_value=False)):
            await FO.job(self.bot, self.st, NOW, C.send)
        self.assertTrue(self.mem()["off"])
        self.assertEqual(await self.run_job(NOW + timedelta(hours=3)), [])


del Base

if __name__ == "__main__":
    unittest.main()
