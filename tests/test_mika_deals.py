import unittest
from concurrent.futures import ThreadPoolExecutor
from bot.deal_review import preview, ERROR
from bot.ai import numbers_ok


def run(text):
    return preview(text, True, True)


class InvestorPreview(unittest.TestCase):
    def test_access(self):
        for cmd in ("/deal", "/terms", "/pitch"):
            for private, admin in [(False, True), (True, False), (False, False)]:
                self.assertEqual(preview(cmd+" demo",private,admin),"")
            self.assertTrue(run(cmd))
        for other in ["/start", "/stop", "/pronumber", "/vip", "hello", None]:
            self.assertIsNone(run(other))

    def test_ordinary(self):
        s=run("/deal demo")
        for value in ["6,066.67","6,666.67","12٪","5.79","7.89","1,180","780"]:
            self.assertIn(value,s)

    def test_all_secondary(self):
        self.assertIn("للشركة 0",run("/deal 0 10 10 0 100 25 100 0"))

    def test_all_primary(self):
        self.assertIn("قبل ضخ النقد 300",run("/deal 0 10 10 0 100 25 0 0"))

    def test_cash_balance(self):
        self.assertIn("مفيش استنزاف",run("/deal 50 10 10 0 100 25 0 0"))

    def test_local_digits(self):
        self.assertEqual(run("/terms ١٠٠ ٢٠ ١٥ ٢٥٠"),run("/terms 100 20 15 250"))

    def test_priority(self):
        s=run("/terms 1000 20 15 200 5000 12000")
        for v in ["عادي 40 أو أولوية 200","عادي 1,000 أو أولوية 1,000","عادي 2,400 أو أولوية 1,800"]:
            self.assertIn(v,s)

    def test_collections(self):
        for v in ["40٪","-6.67٪","420","560"]:
            self.assertIn(v,run("/pitch demo"))

    def test_zero(self):
        self.assertIn("أساس صفر",run("/pitch 100 0 100 0 30"))

    def test_reject(self):
        for arg in ["/deal 1","/deal 0 10 10 11 10 1 1 2","/deal 0 10 10 1 10 1 11 2",
                    "/terms NaN 1 2 3","/terms <b>","/pitch 1 2 3 3 4","/pitch 10 1 2 1 0",
                    "/pitch 1 1 1 1 1.5","/deal "+"8"*500]:
            self.assertEqual(run(arg),ERROR)

    def test_no_leak(self):
        inputs=[f"/pitch 100 90 140 {i} 60" for i in range(141)]*5
        expected=[run(i) for i in inputs]
        with ThreadPoolExecutor(8) as ex:
            self.assertEqual(list(ex.map(run,inputs)),expected)


class Evidence(unittest.TestCase):
    def test_sign(self):
        for s in ["صعد 15%","صعد -15%","صعد +١٥٪","السعر 15 جنيه","زاد ١٥ في المية"]:
            self.assertFalse(numbers_ok(s,"التغير -15%"))
        self.assertTrue(numbers_ok("التغير −١٥٪","التغير -15%"))

    def test_guess(self):
        self.assertFalse(numbers_ok("السعر 938 جنيه","","هو وصل 938 جنيه؟"))
        self.assertFalse(numbers_ok("السعر 9","",""))
        self.assertTrue(numbers_ok("السعر 938 جنيه","السعر 938 جنيه"))

    def test_no_evidence(self):
        self.assertTrue(numbers_ok("محتاج بيانات أحدث",""))
        self.assertFalse(numbers_ok("التغير 15%","سعر السهم 15"))
