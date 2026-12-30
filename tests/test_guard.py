"""🛡 The price guard with invented numbers and no network: what it stops, what it must not stop, who hears, and that every reader obeys."""
import asyncio
import copy
import re
import unittest
from datetime import datetime
from unittest import mock

import pandas as pd

from tests.test_crm import ADMIN, U, Base
from bot import analysis as A, cron as C, fundcard as FC, guard as G, market as MK, personal as P, tvonly as TV, wsdata as W

AM = datetime(2026, 12, 30, 8, 30, tzinfo=W.TZ)


def feed(day="2026-12-29", prev="2026-12-28", **px):
    """COMI=(close, change %) …, plus 120 quiet stocks."""
    d = MK.TVData()
    for s, (c, ch) in ({f"X{i:03d}": (10.0, 0.0) for i in range(120)} | px).items():
        p = c / (1 + ch / 100)
        d[s], d.days[s], d.back[s] = (c, ch, c - p, 1000.0), day, [(prev, p), ("2026-12-27", p)]
    d[MK.INDEX], d.days[MK.INDEX], d.back[MK.INDEX] = (50000.0, .1, 50.0, 1.0), day, []
    return d


class Rules(unittest.TestCase):
    def setUp(self):
        self.st = {}
        self.addCleanup(MK.STOPPED.clear)

    def scan(self, a, b=None, y=None, now=AM):
        r = G.scan(self.st, a, b or a, y, now)
        return r, G.save(self.st, a, r, now)

    def test_first_day_only_writes_down(self):
        r, new = self.scan(feed(COMI=(127.0, 1.0)))
        self.assertEqual((new, r["n"], self.st["guard"]["px"]["COMI"]), ([], 121, ["2026-12-29", 127.0]))

    def test_the_same_session_read_differently(self):
        self.scan(feed(COMI=(127.0, 1.0)))
        _, new = self.scan(feed(COMI=(12.7, 1.0)))
        self.assertEqual((new, MK.STOPPED), (["COMI"], {"COMI": "chain"}))
        self.assertEqual(self.st["guard"]["px"]["COMI"][1], 127.0)            # a wrong price never becomes the reference
        self.scan(feed(COMI=(127.0, 1.0)))                                      # back: released by itself
        self.assertEqual(MK.STOPPED, {})

    def test_the_next_session_is_not_a_fault(self):
        self.scan(feed(COMI=(127.0, 1.0)))
        nxt = feed("2026-12-30", "2026-12-29", COMI=(150.0, 150 / 127 * 100 - 100))
        self.assertEqual(self.scan(nxt)[1], [])

    def test_history_rewritten_with_an_innocent_change(self):
        self.scan(feed(COMI=(127.0, 1.0)))
        self.assertEqual(self.scan(feed("2026-12-30", "2026-12-29", COMI=(60.0, .5)))[1], ["COMI"])

    def test_a_published_split_is_explained(self):
        self.scan(feed(JUFO=(30.0, 1.0)))
        self.st["wire"] = {"ev": [{"d": "2026-12-28", "p": "b", "i": 99999991, "s": "JUFO", "k": "split", "t": "تجزئة"}], "ids": {}, "ok": None}
        r, new = self.scan(feed("2026-12-30", "2026-12-29", JUFO=(15.0, .5)))
        self.assertEqual((new, r["adj"]), ([], ["JUFO"]))

    def test_the_rights_day_itself(self):
        self.scan(feed(ELEC=(1.56, 1.0)))
        r, new = self.scan(feed("2026-12-30", "2026-12-29", ELEC=(1.02, -34.6)))
        self.assertEqual((new, r["adj"]), ([], ["ELEC"]))

    def test_two_reads_apart(self):
        self.assertEqual(self.scan(feed(COMI=(127.0, 1.0)), feed(COMI=(130.0, 1.0)))[0]["stop"], {"COMI": "shaky"})
        a, b = feed("2026-12-30", COMI=(127.0, 1.0)), feed("2026-12-30", COMI=(130.0, 1.0))        # inside the session a price may move
        self.assertEqual(G.scan({}, a, b, None, AM)["stop"], {})

    def test_after_a_long_absence(self):
        self.st["guard"] = {"px": {"COMI": ["2026-12-10", 100.0], "FWRY": ["2026-12-10", 100.0]}}
        self.assertEqual(self.scan(feed(COMI=(140.0, 1.0), FWRY=(5.0, 1.0)))[1], ["FWRY"])

    def test_time_alone_never_lets_it_back(self):
        self.st["guard"] = {"px": {"COMI": ["2026-12-29", 127.0], "FWRY": ["2026-12-29", 10.0]}}
        self.assertEqual(self.scan(feed("2026-12-30", "2026-12-29", COMI=(60.0, .5), FWRY=(11.0, 0.0)))[1], ["COMI", "FWRY"])
        late = feed("2027-01-14", "2027-01-13", COMI=(61.0, .5), FWRY=(11.0, 0.0))
        late.back = {}
        self.scan(late, now=AM.replace(year=2027, month=1, day=17))
        self.assertEqual(set(MK.STOPPED), {"COMI", "FWRY"})

    def test_a_huge_day_needs_a_reason_or_a_person(self):
        a = feed("2026-12-30", "2026-12-29", COMI=(12.7, -90.0))
        self.assertEqual(self.scan(a)[0]["stop"], {"COMI": "huge"})
        self.st["guard"]["last"] = {"day": "2026-12-30"}
        G.confirm(self.st, "COMI")
        self.assertEqual(self.scan(a)[0]["stop"], {})

    def test_yahoo_columns(self):
        y = {"COMI": (127.0, ""), "ORAS": (71.05, "dead"), "FWRY": (99.0, ""), "EKHO": (None, ""), "SWDY": (100.0, ""), "ESRS": (1.0, "")}
        r, _ = self.scan(feed(COMI=(127.0, 1.0), ORAS=(729.0, .2), FWRY=(17.0, .1), EKHO=(5.0, 0), SWDY=(107.0, 1.0)), y=y)
        self.assertEqual((r["two"], r["refused"], r["one"], r["late"]), (1, ["ORAS", "FWRY"], ["EKHO"], ["SWDY"]))
        self.assertEqual(r["none"], ["ESRS"])

    def test_running_price_is_not_a_close(self):
        self.scan(feed("2026-12-30", COMI=(127.0, 1.0)), now=AM.replace(hour=11))
        self.assertNotIn("COMI", self.st["guard"]["px"])
        self.scan(feed("2026-12-30", COMI=(128.0, 1.0)), now=AM.replace(hour=15, minute=30))
        self.assertEqual(self.st["guard"]["px"]["COMI"], ["2026-12-30", 128.0])

    def test_by_hand_stays_until_lifted_by_hand(self):
        G.stop(self.st, "COMI", AM)
        self.scan(feed(COMI=(127.0, 1.0)))
        self.assertIn("COMI", MK.STOPPED)
        G.confirm(self.st, "COMI")
        self.assertEqual(MK.STOPPED, {})


class Readers(unittest.TestCase):
    def test_every_reader_leaves_it_out(self):
        class R:
            def raise_for_status(self): pass
            def json(self): return {"data": [{"d": ["COMI", 127.0, 1.0, 1.0, 5, 1798610400, 126.0, 1798524000, 125.0, 1798437600]}]}
        c = pd.DataFrame({"COMI.CA": [10.0, 11, 12, 11, 12, 13] * 6}, index=pd.bdate_range(end="2026-12-29", periods=36))
        with mock.patch("requests.post", return_value=R()), mock.patch.object(P, "_yahoo_prices", lambda s: {"COMI": 127.0}), mock.patch.object(A.yf, "Ticker", side_effect=AssertionError):
            with mock.patch.dict(MK.STOPPED, {"COMI": "hand"}):
                self.assertNotIn("COMI", MK.tv_snapshot())
                self.assertIn("COMI", MK.tv_snapshot(raw=True))
                self.assertIsNone(MK.tv_quote("COMI"))
                self.assertIsNone(TV.quote("COMI"))
                self.assertIsNone(A.get_history("COMI"))
                self.assertEqual(P.prices(["COMI"]), {})
                self.assertEqual(MK.analyze(c, c), {})
                self.assertIsNone(FC.compute("COMI")[0])
                self.assertEqual(FC.rank({"rows": {"COMI": {"p": 1, "mid": 2}, "FWRY": {"p": 1, "mid": 3}}}, "disc"), [{"p": 1, "mid": 3}])
                with mock.patch.object(W, "_cached", lambda *a: {"rows": {"COMI": {"close": 1, "change_abs": 0}, "FWRY": {}}, "at": AM}):
                    self.assertEqual(set(W.exchange()["rows"]), {"FWRY"})
            self.assertIn("COMI", MK.tv_snapshot())
            self.assertEqual(set(MK.analyze(c, c)), {"COMI"})


class Life(Base):
    def setUp(self):
        super().setUp()
        self.addCleanup(MK.STOPPED.clear)
        self.said = []
        G.RETRY["at"] = -1e9
        for p in (mock.patch.object(G.time, "sleep", lambda s: None), mock.patch.object(G, "read_yahoo", lambda: {"COMI": (127.0, "")})):
            p.start()
            self.addCleanup(p.stop)

    async def tell(self, text, rows):
        self.said.append((text, rows))

    async def test_a_day(self):
        good, bad = feed(COMI=(127.0, 1.0)), feed("2026-12-30", "2026-12-29", COMI=(60.0, .5))
        with mock.patch.object(MK, "tv_snapshot", lambda raw=False: good):
            await G.job(self.st, AM.replace(hour=7), self.tell)
            self.assertEqual(self.said, [])
            await G.job(self.st, AM, self.tell)
            await G.job(self.st, AM, self.tell)
        self.assertEqual(len(self.said), 1)
        self.assertIn("مصدرين متفقين: 1", self.said[0][0])
        with mock.patch.object(MK, "tv_snapshot", lambda raw=False: bad):
            await G.job(self.st, AM.replace(hour=10, minute=30), self.tell)
        self.assertIn("COMI", self.said[1][0])
        self.assertIn("127", self.said[1][0])
        r = await self.say("COMI")
        self.assertIn("متوقف عندي للمراجعة", r)
        self.assertNotRegex(r, r"60\.0|127")
        MK.STOPPED.clear()                                    # a restart
        G.sync(copy.deepcopy(self.st))
        self.assertIn("COMI", MK.STOPPED)

    async def test_friday_and_a_dead_feed(self):
        self.assertIsNone(G.due(self.st, datetime(2027, 1, 1, 8, 30, tzinfo=W.TZ)))
        with mock.patch.object(MK, "tv_snapshot", lambda raw=False: MK.TVData()):
            for m in (25, 55):
                G.RETRY["at"] = -1e9
                await G.job(self.st, AM.replace(minute=m), self.tell)
        self.assertEqual(len(self.said), 1)
        self.assertNotIn("am", self.st["guard"]["done"])
        self.assertEqual(MK.STOPPED, {})

    async def test_admins_only(self):
        with mock.patch.object(MK, "tv_snapshot", lambda raw=False: feed(COMI=(127.0, 1.0))):
            await self.say("/guard stop COMI")
            self.assertEqual(MK.STOPPED, {})
            self.assertIn("وقفت سعر COMI", await self.say("/guard stop COMI", uid=ADMIN))
            await self.tap("gu:ok:COMI")
            self.assertIn("COMI", MK.STOPPED)
            self.assertIn("بيدك", (await self.say("/guard", uid=ADMIN)).replace("بإيدك", "بيدك"))
            self.assertIn("رجّعت COMI", await self.tap("gu:ok:COMI", uid=ADMIN))
        self.assertEqual(MK.STOPPED, {})

    async def test_no_member_is_ever_messaged(self):
        with mock.patch.object(MK, "tv_snapshot", lambda raw=False: feed(COMI=(127.0, 1.0))), mock.patch.object(C, "datetime") as d:
            d.now.return_value = AM
            self.bot.out.clear()

            async def tell(text, rows):
                for a in C.bosses():
                    await C.send(self.bot, a, text)
            await G.job(self.st, AM, tell)
        self.assertEqual(self.bot.to(U), [])
        self.assertEqual(len(self.bot.to(ADMIN)), 1)

    def test_state_without_the_key(self):
        st = {k: v for k, v in self.st.items() if k != "guard"}
        G.sync(st)
        self.assertEqual(MK.STOPPED, {})


del Base

if __name__ == "__main__":
    unittest.main()
