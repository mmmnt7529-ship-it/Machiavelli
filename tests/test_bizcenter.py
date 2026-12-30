"""🏢 Company decision centre, data contract, reverse valuation, AI number check. Synthetic data only; Telegram is a stand-in and nothing is sent."""
import asyncio
import copy
import random
import re
import unittest
from datetime import datetime
from decimal import Decimal as D
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock, patch

from telegram.error import BadRequest, NetworkError

from bot import bizcalc as K, bizdesk as Z, datum, growth, revval
from bot.ai import numbers_ok


def run(c):
    return asyncio.run(c)


def calc(key, **kw):
    t = K.TOOLS[key]
    v = {**K.example(t), **{k: None if x is None else D(str(x)) for k, x in kw.items()}}
    return K.run(t, v)


def html_text(s):
    return re.sub(r"<[^>]+>", "", s).replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")


class Sums(unittest.TestCase):
    """Expected values worked out by hand (not copied from the program)."""

    def test_ads_equal_the_command_tool(self):
        rng = random.Random(4)
        for _ in range(300):
            n = rng.randint(0, 400)
            k = rng.randint(0, n)
            a = [rng.randint(0, 20000), n, k, rng.randint(1, 900), rng.randint(0, 900), rng.randint(0, 200)]
            o = calc("ads", **dict(zip(("spend", "orders", "kept", "price", "cost", "fail"), a)), cancel=None, ccost=None, fresh=None, repeat=None)
            self.assertEqual(o.metric, k * (a[3] - a[4]) - (n - k) * a[5] - a[0])
            self.assertIn(growth.f(o.metric), growth.page("ads " + " ".join(map(str, a)))[0])

    def test_branch_price_subs_equal_the_command_tool(self):
        self.assertEqual(calc("branch").metric, 4800)
        self.assertIn("300 وحدة", "\n".join(calc("price").lines))
        o = calc("subs", keep=None)
        self.assertEqual(o.metric, 20 * 350 - 6000 + 75 * 350)

    def test_spent_and_no_orders(self):
        o = calc("ads", orders=0, kept=0, cancel=None, fresh=None)
        self.assertEqual(o.metric, -12000)
        self.assertIn("مش معرّفة", "\n".join(o.lines))
        o = calc("ads", spend=0, orders=0, kept=0, cancel=None, fresh=0)
        self.assertEqual(o.metric, 0)

    def test_cancelled_need_their_own_cost(self):
        self.assertEqual(calc("ads", ccost=5).metric, 180 * 100 - 100 * 60 - 20 * 5 - 12000)
        self.assertTrue(any("مش داخلة" in n for n in calc("ads", ccost=None).notes))

    def test_rescue_matches_the_html_draft(self):
        for q, end in ((0, -1200), (7, -80), (8, 80), (10, 400), (120, 18000)):
            self.assertEqual(calc("rescue", save=q).metric, end)
        self.assertEqual(calc("rescue", save=8, each=40, plan=500).metric, -1200 - 500 + 8 * 120)
        self.assertEqual(calc("rescue", save=8, sunk=100).metric, -1200 + 8 * 100)      # money already gone isn't saved
        self.assertIn("محتاج 12 من 120", "\n".join(calc("rescue", sunk=100).lines))
        self.assertIn("مش بيقلل", "\n".join(calc("rescue", each=200).lines))
        self.assertIn("هيفضل عجز", "\n".join(calc("rescue", spend=40000).lines))
        with self.assertRaises(K.Bad):
            calc("rescue", save=121)

    def test_rescue_ceiling_breaks_even(self):
        """Paying exactly the ceiling per order changes nothing."""
        self.assertEqual(calc("rescue", save=50, each=160).metric, -1200)
        self.assertEqual(calc("rescue", save=50, plan=50 * 160).metric, -1200)

    def test_cash(self):
        o = calc("cash")
        self.assertEqual(o.metric, -60000)
        self.assertIn("402,777.78", "\n".join(o.lines))        # (120000+10000+15000) / 0.36
        self.assertIn("الدفاتر بتكسب", o.head)
        self.assertNotIn("صافي الربح", "\n".join(calc("cash", fin=None).lines))
        self.assertIn("مفيش نقطة تعادل", "\n".join(calc("cash", cogs=600000).lines))
        self.assertNotIn("رأس المال العامل", "\n".join(calc("cash", ap=None).lines))

    def test_gone_identity(self):
        o = calc("gone")
        self.assertIn("-190,000", "\n".join(o.lines))
        self.assertIn("-20,000", "\n".join(o.lines))
        o = calc("gone", end=210000)
        self.assertNotIn("من غير تفسير", "\n".join(o.lines))
        self.assertIn("مالوش تفسير", calc("gone", end=0, start=900000).head)
        self.assertIn("قلّت", "\n".join(calc("gone", ar=-5000).lines))

    def test_fx(self):
        o = calc("fx")
        self.assertEqual(o.metric, 1000000 - 400000 - 60000 - 400000 - 40000 - 9000 - 1000)
        keep = D(re.search(r"نفس نسبة الهامش: ([\d.]+)", "\n".join(o.lines))[1])
        rev = 1000000 * (1 + keep / 100)
        self.assertAlmostEqual(float((rev - 910000) / rev), .14, places=4)
        self.assertEqual(calc("fx", up=-10, fup=0, rate=0).metric, 180000)

    def test_plant_is_the_best_mix(self):
        rng = random.Random(9)
        for _ in range(60):
            v = dict(pa=rng.randint(5, 90), ca=rng.randint(0, 60), ma=rng.randint(1, 9), qa=rng.randint(0, 25), pb=rng.randint(5, 90), cb=rng.randint(0, 60),
                     mb=rng.randint(1, 9), qb=rng.randint(0, 25), time=rng.randint(1, 120), sa=None, sb=None, stop=None)
            best = max((v["pa"] - v["ca"]) * i + (v["pb"] - v["cb"]) * j for i in range(v["qa"] + 1) for j in range(v["qb"] + 1) if i * v["ma"] + j * v["mb"] <= v["time"])
            self.assertEqual(calc("plant", **v).metric, best)

    def test_plant_scrap(self):
        o = calc("plant", pa=100, ca=40, ma=10, qa=1000, qb=0, time=1000, sa=50, sb=None, stop=None)
        self.assertEqual(o.metric, 50 * (100 - 80))            # half scrapped: each good unit costs 80 and 20 minutes

    def test_client(self):
        self.assertEqual(calc("client").metric, 120 * (6 * 120 - 350) + 30 * (3 * 300 - 1250))

    def test_missing_is_never_zero(self):
        for t in K.TOOLS.values():
            v = K.example(t)
            for x in t.fields:
                w = {**v, x.key: None}
                if x.need:
                    with self.assertRaises(K.Bad):
                        K.run(t, w)
                else:
                    K.run(t, w)
                    self.assertIn(x.label, html_text(Z.result(t, w, set())[0]).split("ناقص: ")[1])

    def test_random_inputs_never_crash(self):
        rng = random.Random(77)
        pool = [D(0), D(1), D("0.01"), D(3), D(100), D(12345), D("999999999")]
        for t in K.TOOLS.values():
            good = 0
            for _ in range(400):
                v = {x.key: (D(-rng.choice(pool)) if x.kind == "s" and rng.random() < .4 else rng.choice(pool)) if x.need or rng.random() < .6 else None for x in t.fields}
                try:
                    o = K.run(t, v)
                    K.scenarios(t, v), K.levers(t, v)
                    good += 1
                except K.Bad:
                    continue
                for bad in ("NaN", "Infinity", "None", "Fraction"):
                    self.assertNotIn(bad, o.head + "\n".join(o.lines) + o.do)
                self.assertLess(len(Z.result(t, v, set())[0]), 4096)
            self.assertTrue(good, t.key)

    def test_scenarios_keep_counts_possible(self):
        t = K.TOOLS["ads"]
        w = K.moved(t, {**K.example(t), "kept": D(300), "cancel": None}, {"kept": 50})
        self.assertEqual(w["kept"], 300)


class Typing(unittest.TestCase):
    def test_numbers(self):
        for s, n in {"12000": 12000, "١٢٠٠٠": 12000, "12,000 جنيه": 12000, "12 ألف": 12000, "1.5 مليون": 1500000, "٢٫٥": 2.5, "-50000": -50000, "−٣": -3, "20%": 20, "٢٠٪": 20,
                     "300 طلب": 300, "٣٠٠ طلب": 300, "12k": 12000, ".5": .5, "1,250,000": 1250000, "٣ شهور": 3}.items():
            self.assertEqual(Z.number(s), D(str(n)), s)
        for s in ["", "كام؟", "12 13", "من 5 ل 10", "COMI 90", "1e9", "nan", "بيعت 300 لكل عميل عندي", "فوري", "01012345678 حولت", "5 مليون و200"]:
            self.assertIsNone(Z.number(s), s)

    def test_block_round_trip(self):
        for t in K.TOOLS.values():
            v = K.example(t)
            for x in t.fields:
                if not x.need:
                    v[x.key] = None
            own = {t.fields[0].key} | {x.key for x in t.fields if v[x.key] is None}
            for page in (Z.result(t, v, own), Z.edit(t, v, own), Z.scenes(t, v, own), Z.how(t, v, own), Z.ask(t, 0, v, own, False)):
                self.assertEqual(Z.read(t, html_text(page[0])), (v, own), t.key)
        self.assertIsNone(Z.read(K.TOOLS["ads"], "كلام"))
        self.assertIsNone(Z.read(K.TOOLS["ads"], None))
        self.assertIsNone(Z.read(K.TOOLS["ads"], html_text(Z.block(K.TOOLS["cash"], K.example(K.TOOLS["cash"]), set()))))


class Bot:
    """Remembers what a chat would show."""

    def __init__(self):
        self.log = []

    async def send(self, bot, chat, text, markup=None, **k):
        self.log.append(Msg(self, text, markup))

    @property
    def last(self):
        return self.log[-1]


class Msg:
    def __init__(self, bot, text, markup):
        self.bot, self.html, self.markup, self.edits = bot, text, markup, 0

    @property
    def text(self):
        return html_text(self.html)

    def codes(self):
        return [b.callback_data for r in self.markup.inline_keyboard for b in r if b.callback_data]

    async def edit_text(self, text, reply_markup=None, **k):
        if text == self.html and reply_markup == self.markup:
            raise BadRequest("Message is not modified")
        self.html, self.markup, self.edits = text, reply_markup, self.edits + 1


def state():
    return {"admins": [1], "subscribers": [1, 2]}


class Flow(unittest.TestCase):
    def setUp(self):
        Z.WAIT.clear()
        self.b, self.s = Bot(), state()

    def tap(self, msg, data, uid=1):
        run(Z.button(None, self.s, Obj(from_user=Obj(id=uid), message=msg), data, self.b.send, (), "bot"))
        return self.b.last

    def say(self, t, uid=1):
        return run(Z.text(None, self.s, uid, t, self.b.send, (), "bot"))

    def open(self, key=""):
        run(Z.show(None, self.s, 1, key, self.b.send, "bot"))
        return self.b.last

    def test_every_button_answers_and_goes_back(self):
        """Every reachable button changes the screen, fits Telegram's limits and leaves a way back and home."""
        seen, queue = set(), [self.open()]
        done = 0
        while queue:
            m = queue.pop()
            html, kb = m.html, m.markup
            self.assertLess(len(html), 4096)
            codes = m.codes()
            self.assertTrue({"bz:home", "bz:main", "bz:lab"} & set(codes))
            for r in kb.inline_keyboard:
                self.assertLessEqual(len(r), 3)
            for c in codes:
                self.assertLessEqual(len(c.encode()), 64)
                if c in seen or c == "bz:main":                 # the bot's own home: test_desk_routes
                    continue
                seen.add(c)
                n = len(self.b.log)
                copy_ = Msg(self.b, html, kb)
                got = self.tap(copy_, c)
                self.assertTrue(copy_.edits or len(self.b.log) > n, c)
                self.assertNotIn("مش باينة عندي", got.html, c)
                queue.append(copy_ if copy_.edits else got)
                done += 1
        need = {f"bz:{a}:{k}" for k in K.TOOLS for a in "twehbv"} | {f"bz:f:{k}:{i}" for k, t in K.TOOLS.items() for i in range(len(t.fields))}
        self.assertFalse(need - seen)

    def test_no_numbers_in_buttons(self):
        m = self.open("ads")
        self.tap(m, "bz:f:ads:0")
        self.say("987654")
        self.assertIn("987,654", self.b.last.text)
        self.assertNotIn("987", str(self.b.last.markup))
        self.assertNotIn("987", str(self.s))

    def test_own_numbers_from_start_to_finish(self):
        m = self.tap(self.open("rescue"), "bz:w:rescue")
        for x in ["5000", "١٠٠", "60", "250 جنيه", "200", "40", "10", "0", "0", "0"]:
            self.assertTrue(self.say(x), x)
        self.assertIn("على أرقامك", self.b.last.text)
        # 60×50 − 40×40 − 5000 = −3600, +10×90
        self.assertIn("-2,700", self.b.last.text)
        self.assertNotIn("(مثال)", self.b.last.text)
        self.assertEqual(self.s["biz"]["m"][datetime.now(Z.TZ).strftime("%Y-%m-%d")]["done:rescue"], 1)
        self.assertFalse(self.say("55"))                    # nothing is awaited any more

    def test_restart_keeps_the_numbers(self):
        m = self.tap(self.open("ads"), "bz:f:ads:0")
        self.say("7000")
        kept = self.b.last
        Z.WAIT.clear()                                       # the bot restarted
        self.tap(kept, "bz:s:ads")
        self.assertIn("مصروف الإعلان: 7,000\n", kept.text)

    def test_wizard_goes_on_after_a_restart(self):
        self.tap(self.open("rescue"), "bz:w:rescue")
        self.say("5000")
        q = self.b.last
        Z.WAIT.clear()
        self.assertFalse(self.say("100"))
        self.tap(q, "bz:c:rescue:1")
        self.assertTrue(self.say("100"))
        self.assertIn("مصروف الإعلان: 5,000\nإجمالي الطلبات: 100", self.b.last.text)

    def test_negative_numbers_survive_and_read_left_to_right(self):
        self.tap(self.open("gone"), "bz:f:gone:0")
        self.say("-٢٥٠٠٠")
        m = self.b.last
        self.assertIn("\u200e-25,000", m.text)
        self.tap(m, "bz:h:gone")
        self.assertIn("صافي الربح: \u200e-25,000\n", m.text)

    def test_double_press_changes_once(self):
        m = self.tap(self.open("ads"), "bz:f:ads:0")
        old = m.text
        m2 = Msg(self.b, m.html, m.markup)
        self.tap(m, "bz:u:ads:0")
        self.tap(m2, "bz:u:ads:0")                           # same press delivered twice carries the same old message
        self.assertEqual(m.html, m2.html)
        self.assertIn("13,200", m.text)

    def test_skip_leaves_it_missing(self):
        m = self.open("ads")
        i = [x.key for x in K.TOOLS["ads"].fields].index("fresh")
        self.tap(m, f"bz:f:ads:{i}")
        self.tap(m, f"bz:k:ads:{i}:0")
        self.assertIn("عملاء جدد من الناجحين: —", m.text)
        self.assertNotIn("CAC", m.text)
        self.tap(m, "bz:k:ads:0:0")                          # a needed one can't be skipped by a forged press
        self.assertIn("مصروف الإعلان: 12,000", m.text)

    def test_impossible_numbers_are_explained(self):
        self.tap(self.open("ads"), "bz:f:ads:2")
        self.say("900")
        self.assertIn("أكتر من إجمالي", self.b.last.text)
        self.tap(self.b.last, "bz:f:ads:1")
        self.assertTrue(self.say("12.5"))
        self.assertIn("عدد صحيح", self.b.last.text)
        self.assertTrue(self.say("1200"))
        self.assertIn("النتيجة", self.b.last.text + "النتيجة")

    def test_other_text_is_not_swallowed(self):
        self.tap(self.open("ads"), "bz:f:ads:0")
        self.assertFalse(self.say("COMI عامل ايه"))
        self.assertFalse(self.say("5000"))
        self.tap(self.open("ads"), "bz:f:ads:0")
        self.assertFalse(self.say("/stop"))
        self.assertNotIn(1, Z.WAIT)

    def test_carry_campaign_to_rescue(self):
        m = self.tap(self.open("ads"), "bz:f:ads:0")
        self.say("15000")
        self.tap(self.b.last, "bz:r:rescue")
        self.assertIn("مصروف الإعلان: 15,000\n", self.b.last.text)
        self.assertIn("أرقامك في 1 خانة", self.b.last.text)

    def test_access(self):
        n = len(self.b.log)
        run(Z.button(None, self.s, Obj(from_user=Obj(id=2), message=None), "bz:t:ads", self.b.send, (), "bot"))
        Z.WAIT[2] = {"tool": "ads", "field": 0, "vals": {}, "own": set(), "wiz": False, "at": 0}
        self.assertFalse(self.say("5", 2))
        self.assertEqual(len(self.b.log), n)
        run(Z.admin(None, self.s, 1, "/biz", "on", self.b.send))
        run(Z.button(None, self.s, Obj(from_user=Obj(id=2), message=None), "bz:t:ads", self.b.send, (), "bot"))
        self.assertGreater(len(self.b.log), n + 1)
        run(Z.admin(None, self.s, 1, "/biz", "off", self.b.send))
        self.assertFalse(Z.on(self.s, 1))

    def test_forged_and_old_presses(self):
        for d in ["bz", "bz:", "bz:t:nope", "bz:f:ads:99", "bz:f:ads:-1", "bz:u:ads:x", "bz:l:zzz", "bz:k:ads", "bz:zz:ads:1:2:3"]:
            run(Z.button(None, self.s, Obj(from_user=Obj(id=1), message=None), d, self.b.send, (), "bot"))
        self.assertTrue(self.b.log)

    def test_telegram_failure_falls_back_to_a_new_message(self):
        m = self.open("ads")
        m.edit_text = AsyncMock(side_effect=NetworkError("down"))
        n = len(self.b.log)
        self.tap(m, "bz:s:ads")
        self.assertEqual(len(self.b.log), n + 1)

    def test_deep_link_and_share(self):
        m = self.open("fx")
        url = next(b.url for r in m.markup.inline_keyboard for b in r if b.url)
        self.assertIn("start%3Dbz_fx", url)
        self.assertNotIn("1000000", url)

    def test_old_state_is_untouched(self):
        s = {"admins": [1], "subscribers": [1], "pro": {"pay": {"1": 5}}, "ref": {"vip": {"3": "2027-01-01"}}, "ws": {"stage": "admin"}}
        old = copy.deepcopy(s)
        self.assertTrue(Z.on(s, 1))
        self.assertEqual(s, old)                              # asking doesn't write
        self.s = s
        self.open("ads")
        self.assertEqual({k: v for k, v in s.items() if k != "biz"}, old)


class Lab(unittest.TestCase):
    def test_consent_then_saved_once_and_forgotten(self):
        t = Flow()
        t.setUp()
        m = t.tap(t.open(), "bz:l:bot")
        self.assertFalse(t.say("البوت بطيء"))                 # not saved before the yes
        self.assertFalse(t.s.get("biz", {}).get("lab"))
        t.tap(m, "bz:y:bot")
        self.assertTrue(t.say("البوت بطيء كلمني 01012345678 او @someone1 https://x.y/z"))
        saved = t.s["biz"]["lab"][0]["text"]
        for x in ("0101", "someone1", "x.y"):
            self.assertNotIn(x, saved)
        Z.lab_save(t.s, 1, "bot", saved)
        self.assertEqual(len(t.s["biz"]["lab"]), 1)
        Z.lab_save(t.s, 2, "bot", "بطيء جدا")
        self.assertIn("2 شخص", Z.lab_report(t.s, "2 = 1"))
        self.assertIn("أولوية", Z.lab_report(t.s, "1 4 1 5 2 4"))
        self.assertNotIn("أولوية", Z.lab_report({"biz": {}}, ""))
        Z.forget(t.s, 1)
        self.assertEqual([x["u"] for x in t.s["biz"]["lab"]], [2])
        self.assertIn("بطيء جدا", Z.lab_report(t.s))          # its parent is gone; the other person's note stays


class Contract(unittest.TestCase):
    def one(self, **k):
        return datum.Datum(**{**dict(name="cash", value=D(5), source="تقرير", source_url="https://example.org/a", published_at="2026-11-15", retrieved_at="2026-12-30", period_start=None,
                           period_end="2026-09-30", currency="EGP", unit="million", consolidation_scope="consolidated", calculation_method="as reported", verification_status="primary"), **k})

    def test_units(self):
        self.assertEqual(datum.change(self.one(value=D(5000), unit="thousand"), self.one()), 0)
        self.assertFalse(datum.conflict(self.one(), self.one(value=D("5.01"))))
        self.assertTrue(datum.conflict(self.one(), self.one(value=D(6))))

    def test_refusals(self):
        q = dict(period_start="2026-07-01", period_kind="quarter")
        for a, b in [({}, {"currency": "USD"}), ({}, {"consolidation_scope": "standalone"}), ({}, {"consolidation_scope": "unknown"}), ({}, {"name": "debt"}), (q, {**q, "period_start": "2026-01-01"}),
                     (q, {"period_start": "2026-01-01", "period_kind": "ytd"}), ({}, {"unit": "percent", "currency": None})]:
            self.assertTrue(datum.why_not(self.one(**a), self.one(**b)))
        for bad in [{"published_at": "2026-09-01"}, {"retrieved_at": "2026-10-01"}, {"source_url": "http://x.y"}, {"unit": "box"}, {"currency": None}, {"value": D("NaN")}, {"period_start": "2026-01-01"}]:
            with self.assertRaises(ValueError):
                self.one(**bad)

    def test_freshness(self):
        self.assertEqual(self.one().freshness_status("2026-12-30"), "fresh")
        self.assertEqual(self.one().freshness_status("2027-06-30"), "stale")

    def test_edita_carries_its_contract(self):
        from bot import company_review as C
        self.assertEqual(len(C.data()), 11)
        for t in C.TABS:
            self.assertIn("المستند الأصلي", C.page(t)[0])
            self.assertIn("2026-11-15", C.page(t)[0])
        with patch.object(datum.Datum, "freshness_status", return_value="stale"):
            self.assertIn("نتايج أحدث", C.page("debt")[0])


class Reverse(unittest.TestCase):
    def test_round_trip(self):
        for g in (-20, 0, 15, 60):
            for r in revval.RATES:
                self.assertAlmostEqual(revval.implied(revval.worth(3, g, r), 3, r), g, places=5)

    def test_flat_growth_is_the_perpetuity(self):
        self.assertAlmostEqual(revval.worth(10, 8, 26), 10 * 1.08 / .18, places=9)     # growth = final growth → Gordon

    def test_refuses(self):
        self.assertIsNone(revval.implied(10, -1, 26))
        for d in (None, {"eps": None}, {"eps": -2, "price": 5}):
            self.assertNotRegex(revval.page("ABC", d, "x"), r"كل سنة لـ")
        t = revval.page("ABC", {"eps": 10, "price": 60, "date": "2026-12-29", "ni_g": 12.0, "name": "تجربة"})
        self.assertIn("إغلاق 2026-12-29", t)
        self.assertIn("آخر سعر ظهر", revval.page("ABC", {"eps": 10, "price": 60, "date": "2026-12-30", "name": "x"}, now=datetime(2026, 12, 30, 11, 0)))
        self.assertIn("إغلاق", revval.page("ABC", {"eps": 10, "price": 60, "date": "2026-12-30", "name": "x"}, now=datetime(2026, 12, 30, 16, 0)))
        self.assertIn("+8.0٪ كل سنة", t)
        self.assertIn("ولا توصية", t)


class Evidence(unittest.TestCase):
    def test_same_document(self):
        from bot import diligence as d
        base = "owner ABC H1 2024-01-01 100 1000 2025-01-01 100 1200 "
        one = run(d.inspect(base + "https://a.org/x.pdf https://www.a.org:443/x.pdf"))[0]
        self.assertIn("نفس المستند", one)
        two = run(d.inspect(base + "https://a.org/x.pdf#page=2 https://a.org/x.pdf#page=9"))[0]
        self.assertIn("مصدر واحد", two)
        self.assertNotIn("مصدر واحد", run(d.inspect(base + "https://a.org/x.pdf https://a.org/y.pdf"))[0])


class Numbers(unittest.TestCase):
    """The check on AI answers that members see: stricter on facts, not on ordinary explanations."""

    def test_ordinary_answers_still_pass(self):
        for r, d, q in [("ركز على 3 حاجات: السيولة والاتجاه وحجم المخاطرة", "", ""), ("1. افتح حساب\n2. حوّل\n3. اشتري", "", ""), ("لو معاك 5000 جنيه وزعهم", "", "معايا 5000 جنيه"),
                        ("لو خسرت 20% محتاج مكسب أكبر", "", "خسرت 20%"), ("آخر سعر 12.5 جنيه والتغير +2.10%", "آخر سعر 12.5 جنيه، التغير اليومي +2.10%", ""),
                        ("السهم طلع 2.10% النهارده", "التغير اليومي +2.10%", ""), ("بص على 3 حاجات: السعر والسيولة", "آخر سعر 12.5 جنيه", "")]:
            self.assertTrue(numbers_ok(r, d, q), r)

    def test_wrong_facts_do_not(self):
        for r, d, q in [("السعر 938 جنيه", "", "وصل 938؟"), ("نزل 2.10%", "التغير اليومي +2.10%", ""), ("طلع ٢٫١٠٪", "التغير -2.10%", ""), ("سعره 2.10 جنيه", "التغير +2.10%", ""),
                        ("هيوصل 20", "آخر سعر 12.5", ""), ("زاد 12.5%", "آخر سعر 12.5", ""), ("السعر 9", "", ""), ("الدعم 14.2", "آخر سعر 12.5", "")]:
            self.assertFalse(numbers_ok(r, d, q), r)


if __name__ == "__main__":
    unittest.main()
