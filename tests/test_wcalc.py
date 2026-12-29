"""The workshop's sums, incl. every worked example of the owner's brief (2026-12-29). `python -m unittest tests.test_wcalc`"""
import unittest
from decimal import Decimal as D

from bot import wcalc as W

BOOK = [(2000, 10), (3000, "9.98"), (5000, "9.90")]


class Sums(unittest.TestCase):
    def test_depth_example(self):
        r = W.fill(BOOK, 10000)
        self.assertEqual((r["avg"], r["cash"], r["slip"], r["left"]), (D("9.944"), D(99440), D(560), 0))
        r = W.fill(BOOK, 10000, limit="9.98")
        self.assertEqual((r["done"], r["avg"], r["left"]), (5000, D("9.988"), 5000))

    def test_depth_order_cumulative_buy_and_bad_input(self):
        self.assertEqual(W.fill(BOOK[::-1], 10000)["cash"], 99440)                      # typed in any order
        self.assertEqual(W.fill([(2000, 10), (5000, "9.98"), (10000, "9.90")], 10000, cumulative=True)["cash"], 99440)
        self.assertEqual(W.fill([(100, 11), (100, 10)], 150, side="buy")["cash"], 1550)
        self.assertEqual(W.fill([(1000, 10), (1000, 10)], 1500)["done"], 1500)           # the same price twice is one level
        self.assertEqual(W.fill(BOOK, 20000)["left"], 10000)                             # nothing is filled in beyond the visible book
        self.assertIsNone(W.fill(BOOK, 100, limit=11)["avg"])
        for bad in ([(0, 10)], [(10, -1)]):
            self.assertRaises(ValueError, W.fill, bad, 10)
        self.assertRaises(ValueError, W.fill, [(5000, 10), (2000, 9)], 10, "sell", None, True)

    def test_split_keeps_the_value(self):
        r = W.split(100, 20, 2, 1)
        self.assertEqual((r["qty"], r["avg"], r["cost"], r["qty"] * r["avg"]), (200, 10, 2000, 2000))
        r = W.split(101, 10, 5, 4)
        self.assertEqual((r["qty"], r["frac"]), (126, D("0.25")))

    def test_rights(self):
        r = W.rights(1000, 1000, "2.55", fee_in_price=True, fee="0.05")
        self.assertEqual((r["pay"], r["get"]), (2550, None))                             # the 5 piastres are not added twice, no invented price
        r = W.rights(1000, 400, "2.55", right_price=6, shares=1000, old_total=61519946, issue=50000000)
        self.assertEqual((r["pay"], r["get"], r["shares"]), (1020, 3600, 1400))          # a sold right is not also a share
        self.assertLess(r["pct1"], r["pct0"])
        self.assertAlmostEqual(float(W.rights_for(1000, 50000000, 61519946)), 812.74, 1)
        self.assertRaises(ValueError, W.rights, 100, 101, 1)
        t = W.terp(10, 100, 100, 5)
        self.assertEqual((t["after"], t["right"]), (D("7.5"), D("2.5")))

    def test_ownership(self):
        r = W.stake(10_000_000, 100_000_000, 10_000_000, 125_000_000)
        self.assertEqual((r["p0"], r["p1"], r["shares"], r["pp"], r["dilution"], r["own"]), (10, 8, 0, -2, -2, 0))
        self.assertGreater(W.stake(10, 100, 15, 125)["own"], 0)

    def test_eps(self):
        r = W.eps(100, 100, 120, 150)
        self.assertEqual((r["e0"], r["e1"], r["profit"], r["eps"]), (1, D("0.8"), 20, -20))
        self.assertIsNone(W.growth(5, -3))
        self.assertIsNone(W.growth(5, 0))
        b = W.profit_bridge(1000, 100, 1200, 90)
        self.assertEqual(b["sales"] + b["margin"], b["total"])
        self.assertIsNone(W.profit_bridge(0, 1, 2, 3))

    def test_average(self):
        r = W.lots([(100, 10), (50, 13)])
        self.assertEqual(r["avg"], 11)
        self.assertEqual(W.lots([(100, 10), (50, 13)], sell=50, sell_price=12)["need"], "method")
        self.assertEqual(W.lots([(100, 10), (50, 13)], sell=50, sell_price=12, method="avg")["realized"], 50)
        f = W.lots([(100, 10), (50, 13)], sell=50, sell_price=12, method="fifo", now=12)
        self.assertEqual((f["realized"], f["cost"], f["open"]), (100, 1150, 50))
        self.assertEqual(W.lots([(100, 10)], fees=10)["even"], D("10.1"))
        self.assertRaises(ValueError, W.lots, [(10, 1)], 11)
        for m in ("avg", "fifo"):          # whatever the method, realised + open is the same money
            r = W.lots([(100, 10), (50, 13)], sell=70, sell_price=12, method=m, fees=15, now=12)
            self.assertEqual(round(r["realized"] + r["open"], 10), D(150 * 12 - 1650 - 15))

    def test_volume(self):
        r = W.without_biggest(1_000_000, 700_000, 500_000, 375_000)
        self.assertEqual((r["share"], r["rest"], r["raw_x"], r["rest_x"]), (70, 300000, 2, D("0.8")))
        day = [("10:00", 100), ("10:05", 100), ("10:10", 100)]
        r = W.same_time(day[:2], [day] * 12 + [[("10:00", 9)]])
        self.assertEqual((r["x"], r["n"], r["bad"]), (1, 12, 1))                          # half a session is never held against a whole day
        self.assertIsNone(W.same_time(day, [day] * 9)["x"])
        c = W.concentration([(10, 70), (10, 10), (10, 20)])
        self.assertEqual((c["top1"], c["active"]), (70, 3))

    def test_portfolio(self):
        r = W.weights([("أ", 60, -2), ("ب", 40, 1)], index="0.5")
        self.assertEqual((r["ret"], r["gap"]), (D("-0.8"), D("-1.3")))
        r = W.contribution([("أ", 600, -2), ("ب", 400, None)])
        self.assertEqual((r["missing"], r["covered"]), (["ب"], 60))

    def test_breakouts_know_only_the_past(self):
        flat = [(str(i), 10, 9, 9.5) for i in range(20)]
        self.assertEqual(W.breakouts(flat + [("x", 10.5, 9, 9.9), ("y", 10.4, 9.4, 9.8)])["state"], "below")
        self.assertEqual(W.breakouts(flat + [("w", 10, 9, 9.6), ("x", 10.5, 9, 9.9)])["state"], "wick")
        r = W.breakouts(flat + [("w", 10, 9, 9.6), ("x", 11, 9.9, 10.8)])
        self.assertEqual((r["state"], r["level"], r["since"]["back"]), ("close", 10, None))
        self.assertNotIn("past", r)                                                      # its own outcome is still unknown
        rows = flat + [("a", 11, 10, 10.5)] + [(f"b{i}", 10.4, 9, 9.5) for i in range(6)]
        r = W.breakouts(rows)
        self.assertEqual((r["past"]["n"], r["past"]["fail"], r["since"]["back"]), (1, 1, "b0"))
        self.assertIsNone(W.breakouts(flat))

    def test_two_prices(self):
        r = W.price_gap(20, 10, [("تجزئة 2 لـ1", D(1) / 2), ("كوبون", D("0.9"))])
        self.assertEqual((r["why"], r["left"]), ("تجزئة 2 لـ1", 0))
        self.assertIsNone(W.price_gap(10, "10.1")["why"])


if __name__ == "__main__":
    unittest.main()
