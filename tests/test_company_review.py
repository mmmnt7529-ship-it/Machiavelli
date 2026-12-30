from dataclasses import replace
from unittest import TestCase
from bot.company_review import D, DEC, SEP, bridge, unit_growth, page, TABS

class CompanyReview(TestCase):
    def test_net_cash(self):
        b=bridge(DEC,SEP)
        self.assertEqual(b["change"],D("-281.2"))
        self.assertEqual(b["cash"]-b["debt"],b["change"])
        self.assertEqual(b["stock"]+b["receivable"],D("1124.6"))

    def test_wrong_sign_and_order(self):
        with self.assertRaises(ValueError):
            bridge(DEC,replace(SEP,reported_net_cash=D("14.7")))
        with self.assertRaises(ValueError):
            bridge(SEP,DEC)

    def test_price_mix(self):
        self.assertEqual(round(unit_growth(D("32.9"),D("20.2")),2),D("10.57"))
        with self.assertRaises(ValueError):
            unit_growth(0,-100)

    def test_sources(self):
        for tab in TABS:
            text,rows=page(tab)
            self.assertIn('href="https://',text)
            self.assertIn('غير المدققة',text)
            self.assertEqual(rows[-1][0][1],"iv:desk:base")
        self.assertIsNone(page("invalid"))
        self.assertIn("2.9 نقطة",page("margin")[0])
