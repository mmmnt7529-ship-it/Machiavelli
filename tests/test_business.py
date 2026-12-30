from unittest import TestCase
from unittest.mock import patch
from datetime import datetime
from types import SimpleNamespace
from decimal import Decimal as D
import asyncio
from bot import diligence as d, growth as g

class Decisions(TestCase):
    def test_no_orders(self):
        self.assertIn("-12,000",g.page("ads 12000 0 0 400 300 60")[0])
        self.assertIn("-120",g.page("ads 100 2 2 400 410 60")[0])

    def test_no_new_members(self):
        out=g.page("subs 0 0 0 6000 500 150")[0]
        self.assertIn("-6,000",out)
        self.assertIn("التجديد غير معرّف",out)
        self.assertIn("تكلفة اكتساب العميل غير معرّفة",out)

    def test_rescue(self):
        for k,total in [(7,-80),(8,80),(10,400)]:
            self.assertIn(f"النتيجة {total} جنيه",g.page(f"plus{k}")[0])

    def test_same_source(self):
        for url in ["https://example.org/a","https://EXAMPLE.org:443/a/#page=4"]:
            with self.assertRaises(ValueError):
                d.evidence(("owner ABC H1 2024-01-01 100 1000 2025-01-01 100 1200 https://example.org/a "+url).split())

    def test_branch(self):
        for x in ["625","4,800","-4,160","782"]:
            self.assertIn(x,g.page("branch demo")[0])

    def test_price(self):
        self.assertIn("300 وحدة",g.page("price demo")[0])
        self.assertIn("40 وحدة",g.page("price demo")[0])

    def test_ads(self):
        self.assertIn("188",g.page("ads demo")[0])
        self.assertIn("-1,200",g.page("ads demo")[0])

    def test_mix(self):
        self.assertIn("42,000",g.page("plant demo")[0])
        self.assertIn("أ 0، ب 2",g.page("plant 10 6 1 8 5 2 10")[0])

    def test_members(self):
        self.assertIn("5 تجديد",g.page("subs demo")[0])

    def test_inputs(self):
        for bad in ["ads 1 3 4 5 6 7","subs 1 2 3 4 5 6","plant 1 0 1 1 2 3 4","price 1 2 3 2 3 4 5"]:
            self.assertIn("راجع",g.page(bad)[0])
        self.assertEqual(g.page("ads ١ ٢ ١ ٨ ٤ ١"),g.page("ads 1 2 1 8 4 1"))

    def test_dilution(self):
        self.assertIn("المملوك 0 نقطة",d.evidence("owner ABC H1 2024-01-01 100 1000 2025-01-01 100 1200 https://example.org/a https://example.org/b".split()))

    def test_target(self):
        with self.assertRaises(ValueError):
            d.evidence("target ABC volume 2024-01-01 2025-01-01 5 2024-12-01 4 https://example.org/a https://example.org/b".split())

    def test_quality(self):
        self.assertIn("350",d.evidence("adjust ABC 2024-01-01 500 180 30 https://example.org/a".split()))

    def test_missing(self):
        dt=datetime(2025,12,31)
        a=d.rows(SimpleNamespace(columns=[dt],loc={("Total Revenue",dt):100,("Net Income",dt):10}),None)
        self.assertIn("نقد التشغيل —",d.compare({"ABC":a}))
        self.assertIn("فاضية لـXYZ",d.compare({"ABC":a,"XYZ":{}}))
        b=d.rows(SimpleNamespace(columns=[datetime(2024,6,30)],loc={("Total Revenue",datetime(2024,6,30)):5}),None)
        self.assertIn("متطابقة",d.compare({"ABC":a,"XYZ":b}))

    def test_multi(self):
        with patch.object(d,"fetch",side_effect=lambda s:{str(y):(D("100"),D("10" if s=="ABC" else "20"),D("7"),D("4")) for y in range(2020,2026)}):
            out=asyncio.run(d.inspect("annual ABC XYZ"))[0]
            self.assertEqual(out.count("-10 نقطة"),4)
            self.assertNotIn("2021",out)
    def test_empty_statements_are_not_a_table_of_dashes(self):
        """2026-12-30, seen on real data: the library's short labels («TotalRevenue») matched nothing."""
        self.assertIn("فاضية لـABC",d.compare({"ABC":{"2025-12-31":(None,)*4}}))
        from unittest.mock import MagicMock
        t=MagicMock()
        t.return_value.get_income_stmt.return_value=SimpleNamespace(columns=[],loc={})
        with patch("yfinance.Ticker",t):
            d.fetch("ABC")
        self.assertTrue(t.return_value.get_income_stmt.call_args.kwargs["pretty"])
        self.assertTrue(t.return_value.get_cash_flow.call_args.kwargs["pretty"])

    def test_failure(self):
        with patch.object(d,"fetch",side_effect=RuntimeError("no feed")):
            self.assertIn("تعذّر",asyncio.run(d.inspect("annual ABC"))[0])
