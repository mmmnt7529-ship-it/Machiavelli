"""🔢 Direct number questions on the frozen session of 29-12-2026 (figures as TradingView gave them for that day; the filler rows F… are made up to reach the size of a market)."""
import re
import unittest
from datetime import datetime
from unittest import mock

from bot import ask, cron as C, wsdata as W
from tests.test_crm import Base

DAY = "2026-12-29"
T0 = 1798531200                    # that session's bar at the source
REAL = {  # close, %, traded value, shares
    "COMI": (128.0, 1.1858, 279.6e6, 3405140000), "ARAB": (.292, 2.8169, 238e6, 23903000000), "MPCI": (298.99, .33, 9e6, 22750000), "LUTS": (.571, 14.2, 60e6, None),
    "SKPC": (14.21, -2.6028, 12e6, 1134000000), "FWRY": (17.87, .3933, 50e6, None), "AREH": (1.23, 7.89, 20e6, None), "RUBX": (12.0, -2.2, 5e6, None),
    "CFGH": (.103, -2.83, 3e6, None), "ORAS": (729.0, .5, 30e6, None), "HALN": (5.0, 30.0, 40e6, None), "KABO": (6.0, -9.0, 1000, None),
}


def rows(day=DAY):
    out = {}
    for s, (c, p, v, sh) in REAL.items():
        out[s] = {"name": s, "description": s, "isin": "EGS" + s, "close": c, "change": p, "change_abs": c - c / (1 + p / 100), "volume": 1000, "Value.Traded": v, "day": day, "time": T0, "sector": "Finance",
                  "total_shares_outstanding_current": sh, "market_cap_basic": sh * c if sh else None, "currency": "USD" if s == "CFGH" else "EGP", "close[1]": c / (1 + p / 100), "close[2]": c, "time[1]": T0 - 86400}
    for i in range(40):
        out[f"F{i}"] = {"name": f"F{i}", "close": 10.0, "change": [1.0, -1.0, 0.0][i % 3], "volume": 5, "Value.Traded": 100.0, "day": day, "time": T0, "currency": "EGP"}
    return out


IDX = {"EGX30": (50818.3, .2938, 50669.4, .1), "EGX70": (16794.9, .69, 16679.8, .2), "EGX100": (22459.2, .5385, 22338.9, .2)}


class Frozen(unittest.TestCase):
    clock = datetime(2026, 12, 29, 20, 0, tzinfo=W.TZ)

    def setUp(self):
        self.x = {"rows": rows(), "at": self.clock}
        self.yahoo = {s: [(DAY, 0, 0, v[0], 1)] for s, v in REAL.items()}
        idx = {"ok": True, "source": "TradingView", "day": DAY, "at": self.clock, "delay": 15,
               "idx": {k: {"last": {"close": a, "pct": b, "day": DAY}, "prev": {"close": c, "pct": d, "day": "2026-12-28"}} for k, (a, b, c, d) in IDX.items()}}
        ask.CLOSES.clear()
        ask._SEEN.update(value=None, since=None)
        for p in (mock.patch.object(ask, "now", lambda: self.clock), mock.patch.object(W, "exchange", lambda: self.x), mock.patch.object(W, "daily", lambda s: self.yahoo.get(s)),
                  mock.patch.object(ask, "indexes", lambda: idx)):
            p.start()
            self.addCleanup(p.stop)

    def say(self, q):
        r = ask.answer(q)
        self.assertIsNotNone(r, q)
        return re.sub(r"<[^>]+>|\u200e", "", r[0])

    def test_first_questions(self):
        want = {
            "EGX30 قفل كام؟": ["50,818", "+0.29%"], "كام شركة طلعت وكام نزلت؟": ["22 سهم طالع", "17 نازل", "13 ثابت"], "قيمة التداول النهارده كام": ["743.61 مليون"],
            "رأس المال السوقي للبورصة كام": ["مجموع 4 شركة", "محسوب"], "المطورون العرب قفل كام": ["المطورون العرب", "0.292", "+2.82%"], "ممفيس للأدوية بكام": ["298.99"],
            "مين أغلى المطورون العرب ولا ممفيس؟": ["المطورون العرب القابضة أكبر بفرق بسيط", "6.98 مليار", "6.80 مليار"], "كام سهم في المطورون العرب": ["23.90 مليار سهم"], "CIB قفل كام": ["128.00", "+1.19%"],
            "أكبر رابح النهارده": ["لوتس", "+14.20%"], "أكبر خاسر النهارده": ["سيدي كرير", "-2.60%"], "أكبر قيمة تداول": ["التجاري الدولي", "279.60 مليون"], "EGX70 و EGX100 قفلوا كام": ["16,795", "22,459"],
        }
        for q, parts in want.items():
            t = self.say(q)
            for p in parts:
                self.assertIn(p, t, q)
            self.assertIn("الأرقام: إغلاق 29-12-2026، TradingView", t, q)              # source and date on every reply

    def test_a_split_or_an_untradable_stock_is_no_winner(self):
        self.assertNotIn("HALN", self.say("أكبر رابح النهارده"))
        self.assertNotIn("KABO", self.say("أكبر خاسر النهارده"))
        self.assertNotIn("CFGH", self.say("أكبر خاسر النهارده"))

    def test_oras_not_the_old_71(self):
        self.assertIn("729.00", self.say("ORAS بكام"))

    def test_conflict_shows_no_number(self):
        self.yahoo["ORAS"] = [(DAY, 0, 0, 71.05, 1)]
        t = self.say("ORAS بكام")
        self.assertIn("تعارض", t)
        self.assertNotRegex(t, r"\d")

    def test_one_source_is_said(self):
        self.yahoo["FWRY"] = None
        self.assertIn("مصدر واحد", self.say("فوري بكام"))
        self.assertIn("Yahoo متفق", self.say("CIB بكام"))

    def test_every_failure_has_a_reason(self):
        self.assertEqual("bad_symbol", ask.quote("ZZZZ")["why"])
        self.assertEqual("no_data", ask.quote("JUFO")["why"])
        self.x = None
        for r in (ask.quote("COMI"), ask.market()):
            self.assertEqual((False, "source_down"), (r["ok"], r["why"]))
        self.assertNotRegex(self.say("CIB بكام"), r"\d")
        for w in ask.WHY.values():
            self.assertTrue(w)

    def test_unlisted_name_is_said(self):
        self.assertIn("مش لاقي سهم", self.say("سهم زفتكو بكام"))

    def test_stopped_stock_has_no_number(self):
        from bot import market
        with mock.patch.dict(market.STOPPED, {"COMI": "x"}):
            self.assertNotRegex(self.say("CIB بكام"), r"\d")

    def test_kept_closes(self):
        st = {}
        self.assertEqual(0, ask.keep_closes(st, self.x, self.x))                       # 52 stocks aren't the market
        big = {"at": self.clock, "rows": rows() | {f"G{i}": rows()["F0"] for i in range(80)}}
        moved = {"at": self.clock, "rows": big["rows"] | {"COMI": big["rows"]["COMI"] | {"close": 127}}}
        self.assertEqual(131, ask.keep_closes(st, moved, big))
        self.assertNotIn("COMI", st["closes"][DAY]["rows"])                            # the two reads differ on it
        self.assertEqual({"source", "at", "rows"}, set(st["closes"][DAY]))
        self.x = None
        t = self.say("فوري بكام")
        self.assertIn("17.87", t)
        self.assertIn("آخر إغلاق محفوظ", t)
        for d in range(1, 9):
            st["closes"][f"2026-11-0{d}"] = {}
        ask.keep_closes(st, big, big)
        self.assertEqual(ask.KEEP_DAYS, len(st["closes"]))

    def test_running_session(self):
        self.clock = datetime(2026, 12, 29, 12, 0, tzinfo=W.TZ)
        t = self.say("CIB قفل كام")
        self.assertIn("يوم 28-12-2026", t)
        self.assertIn("لسه ما قفلتش", t)
        self.assertIn("بيتداول عند 128.00", self.say("CIB بكام"))
        self.assertIn("متأخرة حوالي 15 دقيقة", self.say("CIB بكام"))

    def test_stuck_feed_is_said_first(self):
        self.clock = datetime(2026, 12, 29, 12, 0, tzinfo=W.TZ)
        self.x["at"] = self.clock
        self.say("CIB بكام")
        self.clock = datetime(2026, 12, 29, 12, 31, tzinfo=W.TZ)
        t = self.say("CIB بكام")
        self.assertTrue(t.startswith("⚠️ الأرقام متأخرة"), t)
        self.x["rows"]["COMI"]["volume"] += 1
        self.x["at"] = self.clock
        self.assertNotIn("الأرقام متأخرة", self.say("CIB بكام"))

    def test_no_session_yet_today(self):
        self.clock = datetime(2026, 12, 30, 11, 0, tzinfo=W.TZ)
        self.assertIn("مفيش أرقام لجلسة النهارده", self.say("CIB بكام"))

    def test_names(self):
        self.assertIn("المطورون العرب", ask.name("ARAB"))
        self.assertEqual({"ticker", "isin", "ar", "en", "sector"}, set(ask.company("COMI")))

    def test_leaves_the_rest_alone(self):
        for q in ["السعر العادل فوري كام", "نبهني COMI 90", "ليه جهينة نزلت", "اشتريت 100 COMI ب 85", "الاشتراك بكام", "الدهب بكام", "البرايفت بكام", "السهم بكام", "السوق عامل ايه", "يعني ايه egx30",
                  "الاهلي كسب كام", "جهينة هيوصل كام", "احسن سهم اشتريه", "كام سهم معايا في فوري", "حولت 535 ومحدش ضافني", "عندي 100 سهم فوري بكام", "سعر حق روبكس كام", "/stop", "خسرت كام"]:
            self.assertIsNone(ask.read(q), q)

    def test_dollar_needs_two(self):
        from bot import gold
        for y, want in ((53.5, "53.49"), (60.0, "تعارض"), (None, "مصدرين")):
            W._C.pop("ask-usd", None)
            with mock.patch.object(gold, "_scan", return_value={"FX_IDC:USDEGP": {"close": 53.49}}), mock.patch.object(gold, "_yahoo_egp", return_value=y):
                self.assertIn(want, self.say("الدولار بكام النهارده"))
        W._C.pop("ask-usd", None)


class Private(Base):
    async def test_answered_without_ai(self):
        x = {"rows": rows(), "at": datetime.now(W.TZ)}
        with mock.patch.object(W, "exchange", lambda: x), mock.patch.object(W, "daily", lambda s: None), mock.patch.object(C, "ai_reply", side_effect=AssertionError):
            t = await self.say("CIB قفل كام؟")
        self.assertIn("128.00", t)
        self.assertIn("TradingView", t)


if __name__ == "__main__":
    unittest.main()
