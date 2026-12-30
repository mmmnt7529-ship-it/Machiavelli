from decimal import Decimal
from unittest import TestCase
from random import Random
from bot import investor_desk as desk


class Scenarios(TestCase):
    def test_bridge(self):
        text = desk.view("cash","demo")[0]
        for x in ["44.83٪","-110","-40","-70"]:
            self.assertIn(x,text)
        self.assertIn("النقد الحر 5",desk.view("cash","alt")[0])

    def test_negative(self):
        out = desk.report("cash", "100 -50 -20 5 120 0 -10 5")
        self.assertEqual(out.count("غير معبّر"),2)
        self.assertIn("-25",out)

    def test_plan(self):
        for part in ["-12.5","-47.5","-60"]:
            self.assertIn(part,desk.view("plan","demo")[0])

    def test_peer(self):
        self.assertIn("اتقلب",desk.view("peer","demo")[0])
        self.assertIn("175 نقد",desk.view("peer","demo")[0])
        self.assertIn("35 نقد",desk.view("peer","alt")[0])
        self.assertNotIn("اتقلب",desk.report("peer","1400 145 240 100 900 81 135 45"))

    def test_formats(self):
        self.assertEqual(desk.report("plan","١٠٠ ١٢٠ ١٠٠ ٥ ٧ −١"),desk.report("plan","100 120 100 5 7 -1"))
        for bad in ["0 1 2 3 4 5 6 7","1 2 3 4 5 6 7 -8","5,000","-","1e3","<tag>","NaN","9"*500]:
            self.assertEqual(desk.report("cash",bad),desk.ERR)

    def test_reconciliation(self):
        rng=Random(721)
        for _ in range(1000):
            a,b,c,d,e=[Decimal(rng.randint(1,100000)) for i in range(5)]
            old=desk.snapshot((a,b,c,d))
            new=desk.snapshot((b,c,d,e))
            self.assertEqual(new['free']-old['free'],(d-c)-(e-d))

    def test_every_button(self):
        queue=[desk.view()]
        seen=set()
        while queue:
            title,rows=queue.pop()
            self.assertLess(len(title),4096)
            for row in rows:
                for label,key in row:
                    self.assertLessEqual(len(key.encode()),64)
                    if key.startswith(("bz:","ws:")):      # the decision centre has its own walk (test_bizcenter)
                        continue
                    if key not in seen:
                        seen.add(key)
                        queue.append(desk.callback(key))
        self.assertEqual(len(seen),53)      # 52 + reverse valuation
        for val in ["iv:deal:9876543","iv:plan:alt:","iv:desk:fake","iv:bad:help"]:
            self.assertIsNone(desk.callback(val))

    def test_stress(self):
        for mode,start in (("split",1100),("full",1500)):
            for n in (1,3,6,12):
                text, rows = desk.callback(f"iv:stress:{mode}{n}")
                amount = start - 190*n
                self.assertIn(("عجز " if amount<0 else "متبقي ")+format(abs(amount),","),text)
                self.assertEqual(sum("✓" in l for l,_ in rows[0]),1)
                self.assertTrue(rows[1][0][1].endswith(str(n)))
                self.assertNotIn(mode,rows[1][0][1])
        for code in ["iv:stress:split0","iv:stress:full100","iv:stress:split6:admin"]:
            self.assertIsNone(desk.callback(code))

    def test_private_data(self):
        _,rows=desk.view("peer","987654 12 11 10 100 10 5 2")
        self.assertNotIn("987654",str(rows))
