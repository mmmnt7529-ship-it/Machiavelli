"""💵 A wrong price must never be shown, not even as «the last close» (owner, 2026-12-30: ORAS 71.05 while the market was at 729). Invented series, no network."""
import unittest
from unittest import mock

import pandas as pd

from tests.test_crm import U, Base          # first: sets the test admin
from bot import analysis as A, cron as C, market as MK, personal as P, tvonly as TV


def hist(closes, vol=1000.0, end="2026-12-29"):
    i = pd.bdate_range(end=end, periods=len(closes))
    v = vol if isinstance(vol, list) else [vol] * len(closes)
    return pd.DataFrame({"Open": closes, "High": closes, "Low": closes, "Close": closes, "Volume": v}, index=i, dtype=float)


def tv(close, prev, day="2026-12-30", **k):
    return {"open": close, "high": close, "low": close, "close": close, "pct": (close / prev - 1) * 100, "prev": prev, "volume": 5000.0, "day": day} | k


WAVE = [10 + (i % 7) * .1 for i in range(80)]


def get(h, q, sym="ORAS"):
    with mock.patch.object(A.yf, "Ticker") as t, mock.patch.object(MK, "tv_quote", lambda s: q):
        t.return_value.history.return_value = h
        return A.get_history(sym)


class Feed(unittest.TestCase):
    def test_the_orascom_card(self):
        self.assertIsNone(get(hist([71.05] * 242, 0.0), tv(729.5, 727.51)))
        self.assertIsNone(get(hist([71.05] * 242, 0.0), None))                      # and when TradingView can't be reached
        self.assertIsNone(get(hist([71.05 + i % 3 for i in range(242)]), tv(729.5, 727.51)))      # moving, still another share's price

    def test_two_sources_far_apart_because_of_a_rights_issue(self):
        self.assertIsNone(get(hist(WAVE[:-1] + [.887]), tv(1.01, 1.56)))

    def test_a_feed_that_is_only_late_still_works(self):
        h = get(hist(WAVE), tv(10.6, 10.4))
        self.assertTrue(h.attrs["stale"])
        self.assertFalse(h.attrs["jump"])
        self.assertTrue(get(hist(WAVE), tv(10.5, WAVE[-1])).attrs["confirmed"])
        self.assertTrue(get(hist(WAVE), None).attrs["stale"])

    def test_a_quiet_share_is_not_a_dead_one(self):
        self.assertFalse(MK.dead_feed(*[hist([5.0] * 60, [0.0] * 59 + [10.0])[k] for k in ("Close", "Volume")]))
        self.assertFalse(MK.dead_feed(*[hist(WAVE, 0.0)[k] for k in ("Close", "Volume")]))

    def test_a_split_inside_the_chart_is_marked(self):
        self.assertTrue(get(hist(WAVE[:60] + [x / 2 for x in WAVE[60:]]), tv(WAVE[-1] / 2, WAVE[-1] / 2)).attrs["jump"])

    def test_market_report_leaves_it_out(self):
        c = pd.DataFrame({"ORAS.CA": [71.05] * 40, "COMI.CA": WAVE[:40]})
        v = pd.DataFrame({"ORAS.CA": [0.0] * 40, "COMI.CA": [100.0] * 40})
        c.index = v.index = pd.bdate_range(end="2026-12-29", periods=40)
        self.assertEqual(set(MK.analyze(c, v)), {"COMI"})


class Portfolio(unittest.TestCase):
    def test_no_price_instead_of_a_wrong_one(self):
        with mock.patch.object(P, "_yahoo_prices", lambda s: {"ORAS": 71.05, "COMI": 127.0, "FWRY": 17.8}), \
                mock.patch.object(MK, "tv_snapshot", lambda: {"ORAS": (729.5, .27, 1.99, 1e4), "COMI": (127.5, .4, .5, 1e4), "FWRY": (18.4, .5, .1, 1e4)}):
            now = P.prices(["ORAS", "COMI", "FWRY"])
        self.assertEqual(now, {"COMI": 127.5, "FWRY": 17.8})
        with mock.patch.object(P, "prices", lambda s: now):
            self.assertIn("مفيش سعر", P.portfolio_text({"pf": {"1": {"ORAS": [10, 700.0]}}}, 1))


class Card(Base):
    async def test_the_member_sees_the_real_price_and_its_source(self):
        q = {"close": 729.5, "change": .27, "open": 728.0, "high": 731.0, "low": 725.0, "volume": 37963, "average_volume_30d_calc": 3e5, "day": "2026-12-30", "RSI": 55, "SMA50": 700.0}
        with mock.patch.object(C, "get_history", lambda s: None), mock.patch.object(TV, "quote", lambda s: q):
            r = await self.say("ORAS")
        self.assertIn("729.50", r)
        self.assertIn("أوراسكوم كونستراكشون", r)
        self.assertIn("مصدر واحد", r)
        self.assertNotIn("71.05", r)

    async def test_after_a_split_no_averages_across_it(self):
        h = hist(WAVE)
        h.attrs.update(jump=True, confirmed=True, stale=False)
        q = {"close": 1.01, "change": -35.3, "open": .89, "high": 1.05, "low": .88, "volume": 9e7, "average_volume_30d_calc": 3e7, "day": "2026-12-30", "RSI": 9, "SMA50": 1.5, "High.1M": 1.6, "Low.1M": .8}
        with mock.patch.object(C, "get_history", lambda s: h), mock.patch.object(TV, "quote", lambda s: q):
            r = await self.say("ELEC")
        self.assertIn("1.01", r)
        self.assertNotRegex(r, "RSI|متوسط 50|سلبي|هدف|35")
        self.assertIn("مش مكسب ولا خسارة", r)
        with mock.patch.object(TV, "quote", lambda s: q):
            self.assertNotIn("35", TV.data_line("ELEC", "ELEC"))


del Base

if __name__ == "__main__":
    unittest.main()
