"""♟️ ورشة السهم through the bot's real handlers (handle / on_button), with invented market data and no network.
`python -m unittest tests.test_workshop`"""
import asyncio
import copy
import re
import time
from datetime import datetime, timedelta
from unittest import mock

from tests.test_crm import ADMIN, U, Base
from tests import test_crm as TC
from bot import cron as C, evidence as E, workshop as WS, wscreens as S, wsdata as W, wtext as T

REAL_EXCHANGE = W.exchange
NOW = datetime(2026, 12, 30, 12, 0, tzinfo=W.TZ)


def row(name, close=10.0, change=1.0, **k):
    prev = close / (1 + change / 100)
    return {"name": name, "description": name, "isin": "EGS" + name, "close": close, "change": change, "change_abs": close - prev, "open": prev, "high": close * 1.02, "low": prev * .98,
            "volume": 300000, "VWAP": close * .99, "Value.Traded": close * 300000, "day": "2026-12-29", "average_volume_10d_calc": 150000, "total_shares_outstanding_current": 1e8,
            "market_cap_basic": close * 1e8, "sector": "Finance" if name in ("COMI", "CIEB") else "Tech", "price_earnings_ttm": 8.0, "total_revenue_fq_h": [1200e6, 1, 1, 1, 1000e6],
            "net_income_fq_h": [120e6, 1, 1, 1, 100e6], "net_income_fq": 120e6, "net_income_yoy_growth_fq": 20.0, "fiscal_period_end_fq": 1790726400, "net_income_fy_h": [120e6, 100e6],
            "earnings_per_share_basic_fy_h": [.8, 1.0], "net_income_ttm": 150e6, "cash_f_operating_activities_ttm": 90e6, "free_cash_flow_ttm": 10e6, "total_debt_fq": 5e6,
            "cash_n_short_term_invest_fq": 6e6, "Perf.1M": -5.0, "fundamental_currency_code": "EGP"} | k


def market():
    names = ["RUBX", "COMI", "CIEB", "FWRY", "JUFO", "SWDY", "ETEL", "KABO", "DSCW", "ORAS"] + [f"X{i:03d}" for i in range(40)]
    return {"rows": {n: row(n, 10 + i, (-1) ** i * (i % 5)) for i, n in enumerate(names)} | {"RUBX": row("RUBX", 7.10, -2.2)}, "at": NOW}


def candles(n=60):
    d0 = datetime(2026, 10, 1)
    out = []
    for i in range(n):
        c = 10 + (i % 9) * .1 + (.8 if i == n - 1 else 0)
        out.append(((d0 + timedelta(days=i)).strftime("%Y-%m-%d"), c + .1, c - .1, c, 1000.0 + i))
    return out


class Bot(TC.Bot):
    """Also keeps every keyboard it was given."""
    def __getattr__(self, name):
        f = super().__getattr__(name)

        async def g(*a, **k):
            self.__dict__.setdefault("kbs", []).append(k.get("reply_markup"))
            return await f(*a, **k)
        return g


class Shop(Base):
    def setUp(self):
        super().setUp()
        self.bot = Bot()
        WS.SESS.clear(), WS.BUSY.clear(), W._C.clear(), W._F.clear()
        WS.root(self.st)["stage"] = "all"
        WS.LAST["job"] = -1e9
        self.scans = 0

        def scan():
            self.scans += 1
            return market()
        net = mock.Mock(side_effect=AssertionError("no network in tests"))
        for p in (mock.patch.object(W, "exchange", scan), mock.patch.object(W, "daily", lambda s: candles()), mock.patch.object(W, "minutes", lambda s: None),
                  mock.patch.object(W, "index", lambda: {"close": 50000, "change": .5, "day": "2026-12-29"}), mock.patch.object(W, "news", lambda s, days=14: []),
                  mock.patch("requests.sessions.Session.request", net)):
            p.start()
            self.addCleanup(p.stop)


class FirstPath(Shop):
    async def test_the_acceptance_conversation(self):
        r = await self.say("أنا معايا روبكس ومش فاهم اللي حصل")
        for w in ("روبكس", "حق اكتتاب", "17/1/2027", "20/1/2027", "احتمال يحتاج تأكيد", "29/12/2026", "اللي ما نعرفوش"):
            self.assertIn(w, r)
        r = await self.say("طب لو معايا ألف؟")
        self.assertIn("أسهم أصلية", r)
        self.assertIn("1,000", r)
        r = await self.tap("ws:rk:RUBX|r")                       # the number isn't asked for again
        self.assertIn("2,550", r)
        self.assertNotIn("2,600", r)                             # the 5 piastres are inside the price already
        self.assertNotIn("يدخلك", r)                             # no sale value without a market price for the right
        r = await self.say("الحق بـ 6")
        self.assertIn("6,000", r)
        r = await self.say("طب لو بعت نصهم؟")
        for w in ("500", "3,000", "1,275"):
            self.assertIn(w, r)
        r = await self.say("أنا معايا ألف سهم")
        self.assertIn("812.7", r)                                # a thousand old shares is another question
        r = await self.say("أنا معايا ألف حق مش ألف سهم")
        self.assertIn("2,550", r)
        r = await self.say("ارجع")
        self.assertIn("812.7", r)                                # one step back, with that step's numbers

    async def test_alert_is_optional_and_never_late(self):
        await self.tap("ws:why:RUBX")
        self.assertIn("اتسجل", await self.tap("ws:fa:RUBX|rights"))
        self.assertIn("بالفعل", await self.tap("ws:fa:RUBX|rights"))
        due = lambda d: WS.due(self.st, datetime(*d, 12, tzinfo=W.TZ))      # noqa: E731
        self.assertEqual(due((2026, 12, 30)), [])
        self.assertEqual(len(due((2027, 1, 14))), 1)
        self.assertEqual(due((2027, 1, 14)), [])
        self.assertIn("بكرة", due((2027, 1, 16))[0][1])
        self.assertTrue(all("لتداول الحق" not in x[1] for x in due((2027, 1, 18))))        # that day is gone
        due((2027, 1, 25))
        self.assertEqual(self.st["ws"]["u"][str(U)]["follow"], [])

    async def test_a_newer_document_moves_the_date(self):
        await self.say("/fact RUBX rights.trade_to 2027-01-14 | 2026-12-29 | https://beta.egx.com.eg/ar/news/1 | تعديل", uid=ADMIN)
        self.assertIn("14/1/2027", await self.tap("ws:rt:RUBX"))
        self.assertEqual(E.facts(self.st, "RUBX", as_of="2026-12-28").get("rights.trade_to"), None)      # shipped facts are dated by the day we got them
        self.assertEqual(len([f for f in E.all_facts(self.st) if f["sym"] == "RUBX" and f["field"] == "rights.trade_to"]), 2)
        r = await self.tap("ws:nw:RUBX")
        self.assertIn("17/1/2027", r)
        self.assertIn("14/1/2027", r)


class Sums(Shop):
    async def test_depth(self):
        await self.tap("ws:ds:|sell")
        await self.say("10,000")
        r = await self.say("5000 9.90\n2000 10\n3000 9.98")
        for w in ("9.944", "99,440", "560"):
            self.assertIn(w, r)
        await self.tap("ws:dl:")
        r = await self.say("9.98")
        self.assertIn("9.988", r)
        self.assertRegex(r, "يتبقى <b>5,000</b>")
        await self.tap("ws:dq:")
        self.assertIn("5,000", await self.say("نصهم"))           # editing the amount keeps the book and the limit
        await self.tap("ws:dc:")

    async def test_the_amount_is_not_asked_twice(self):
        self.assertIn("كل مستوى في سطر", await self.say("أقدر أصفي 10000 سهم فوري؟"))
        self.assertIn("9.944", await self.say("5000 9.90\n2000 10\n3000 9.98"))
        WS.SESS.clear()
        self.assertIn("هتبيع ولا هتشتري", await self.say("أقدر أصفي فوري؟"))

    async def test_the_other_worked_examples(self):
        for start, typed, want in (("ws:sk:", "10 100 10 125", ("10% ← 8%", "ما اتغيّرش")), ("ws:ep:", "100 100 120 150", ("+20.00%", "-20.00%", "0.8")),
                                   ("ws:vx:", "1000000 700000 500000 375000", ("70%", "300,000", "2×", "0.8×")), ("ws:pw", "60 -2\n40 1\nالمؤشر 0.5", ("-0.80%", "-1.3 نقطة")),
                                   ("ws:sm:", "100 20 2 1", ("200", "2,000")), ("ws:av:", "100 ب 10 و 50 ب 13", ("<b>11</b>", "1,650")), ("ws:rm:", "1000 2.55 0", ("2,550", "محتاج سعر الحق")),
                                   ("ws:cm:", "1000 1.5", ("1,500", "ما تحسبوش مرتين"))):
            await self.tap(start)
            r = await self.say(typed)
            for w in want:
                self.assertIn(w, r, start)

    async def test_partial_sale_asks_for_the_method(self):
        r = await self.say("100 ب 10 و 50 ب 13 بعت 50 ب 12")
        self.assertIn("بطريقتين", r)
        self.assertIn("100", await self.tap("ws:am:fifo|"))
        self.assertIn("<b>50 ج</b>", await self.tap("ws:am:avg|"))

    async def test_wrong_input_never_gives_a_number(self):
        for start, bad in (("ws:sk:", "10 5 1"), ("ws:sm:", "1 2 0 4"), ("ws:vx:", "100 700"), ("ws:ds:|buy", "-5"), ("ws:rm:", "1000"), ("ws:av:", "100 10 50")):
            await self.tap(start)
            r = await self.say(bad)
            self.assertNotIn("🧮", r, start)
            self.assertTrue(r, start)
            self.assertIsNotNone(WS.SESS[U]["wait"], start)      # still waiting for the right one


class Words(Shop):
    SAMPLE = [("الميكر مين", "wh"), ("السهم اتشال من عندي", "ls"), ("هو كده أنا اتدبلت؟", "sp"), ("كان إعلان النهارده ولا خبر قديم؟", "nw"), ("السهم نزل النص", "sp"), ("نزل لي سهم تاني", "sp"),
              ("الشارت غير التطبيق", "pg"), ("السهم لمس سعري ومبعتش", "od"), ("أنا كسبان على الشاشة، أقدر أصفّي؟", "dp"), ("المتوسط اتغيّر، فلوسي راحت فين؟", "av"), ("مين ماسك السهم؟", "wh"),
              ("الشركة كسبانة والسهم بينزل", "fn"), ("الفوليوم انفجر، ده طبيعي؟", "vo"), ("الخبر ده جديد ولا متعاد؟", "nw"), ("السوق أخضر ومحفظتي حمرا ليه؟", "pt"), ("الأرباح زادت… نصيبي زاد؟", "fn"),
              ("الاختراق ده وهمي؟", "bk"), ("ليه بينزل من غير سبب", "why")]

    async def test_the_owners_phrases(self):
        await self.tap("ws:st:FWRY")
        for t, k in self.SAMPLE:
            self.assertEqual(T.tool(t), k, t)
            r = await self.say(t)
            self.assertTrue(r, t)
            self.assertNotIn("مش هتوصلك", r, t)

    async def test_what_stays_with_the_old_bot(self):
        for t in ("يعني ايه تجزئة السهم", "ليه السوق نازل", "صباح الخير", "سعر التجاري", "الاشتراك بكام", "ليه الدهب نازل", "ينفع ابعت الفلوس بانستا باي", "البرايفت احسن من المجاني في ايه", "انت بتتوقع ازاي", "اختراق كاذب", "ربحية السهم",
                  "ليه اغلب الناس بتخسر", "ايه اللي بيحصل في العالم", "بعت الايصال ومحدش فعلني", "عايز استرد فلوسي"):
            self.assertIsNone(T.tool(t), t)
        self.assertIn("ميكا برو", await self.say("الاشتراك بكام"))
        self.assertIn("أنهي سهم", await self.say("السهم بكام"))
        self.assertNotIn("535", await self.say("خسرت هضمن تمن الاشتراك؟"))
        r = await self.say("مش عايز عروض بس اشتراكي بيخلص إمتى")
        self.assertIn("مش هتوصلك عروض", r)

    async def test_did_you_mean(self):
        """Not understood: the closest questions as buttons, under the old answer or instead of the help text; payments are never touched."""
        self.assertIn("تقصد واحدة من دي", await self.say("السهم وصل لحد سعري ومحدش خد مني"))
        self.assertIn("ws:od:", [b.callback_data for k in self.bot.kbs if k for r in k.inline_keyboard for b in r])
        for t in ("بعت الايصال ومحدش فعلني", "حولت ومحدش ضافني", "يعني ايه تجزئة السهم"):
            self.assertEqual(WS.guess(self.st, U, t), [], t)
        self.st["ws"]["stage"] = "admin"
        self.assertEqual(WS.guess(self.st, U, "السهم وصل لحد سعري ومحدش خد مني"), [])

    async def test_two_people_never_mix(self):
        await self.say("أنا معايا روبكس ومش فاهم اللي حصل")
        await self.say("ليه فوري نازل", uid=777)
        await self.say("معايا 300 سهم", uid=777)
        self.assertIn("فوري", "\n".join(self.bot.to(777)))
        self.assertIn("روبكس", await self.say("طب لو معايا ألف؟"))
        self.assertNotIn("300", str(self.st["ws"]))              # quantities are never saved
        self.assertNotIn("1000", str(self.st["ws"]["u"]))

    async def test_another_stock_starts_clean(self):
        await self.say("أنا معايا روبكس ومش فاهم اللي حصل")
        await self.say("معايا ألف حق")
        await self.say("ليه فوري نازل")
        self.assertEqual(WS.SESS[U]["data"], {})

    async def test_unknown_name_is_not_guessed(self):
        await self.tap("ws:why:")
        r = await self.say("زززز")
        self.assertIn("مش لاقي", r)


NEED_TEXT = {"dc", "rp", "db", "ar", "dl", "df", "rw", "pm", "res", "pr", "rk", "af", "rs", "am", "dq", "dr"}        # only after typing: pressed in test_buttons_after_typing


class Buttons(Shop):
    async def test_every_button_every_screen(self):
        """Presses everything reachable from the home screen, and every way back."""
        self.st["pf"][str(U)] = {"COMI": [100, 9.0], "FWRY": [50, 12.0]}
        seen, queue, other = set(), ["ws:home", "ws:st:RUBX", "ws:why:RUBX", "ws:st:COMI", "ws:why:FWRY", "ws:rr:RUBX", "ws:wh:DSCW"], set()
        with mock.patch.object(C, "get_history", lambda s: None):
            while queue:
                c = queue.pop(0)
                if c in seen:
                    continue
                seen.add(c)
                self.bot.out.clear()
                q = _Q(U, c)
                with self.assertNoLogs("workshop", level="ERROR"):
                    await C.on_button(self.bot, q)
                shown = q.kbs + [k for k in self.bot.__dict__.pop("kbs", []) if k]
                self.assertTrue(q.edits or self.bot.out or c.startswith(("ws:ok", "ws:no")), c)
                for text in q.edits + self.bot.to(U):
                    self.assertLess(len(text), 4096)
                    self.assertNotRegex(text, r"\bNone\b|\bnan\b|Traceback|\{|لـال", c)
                    self.assertEqual(text.count("<b>"), text.count("</b>"), c)
                for m in shown:
                    for b in [b for r in m.inline_keyboard for b in r]:
                        d = b.callback_data
                        if d:
                            self.assertLessEqual(len(d.encode()), 64, d)
                            (queue.append if d.startswith("ws:") else other.add)(d)
                        else:
                            self.assertTrue((b.url or "").startswith("https://"))
        self.assertGreater(len(seen), 150)
        self.assertEqual(set(S.SCREENS) - {c.split(":")[1] for c in seen}, NEED_TEXT)
        known = ("a:", "n:", "fd:", "w:", "al:", "p:", "s:", "pw:/", "cm:")
        for d in other:
            self.assertTrue(d.startswith(known) or d in {"m", "h", "g", "pro", "key", "em", "wl", "pf", "als", "news", "report", "spec", "cmp", "tr", "fl:disc", "ch:me"}, d)

    async def test_buttons_after_typing(self):
        """Every button under every answer that needs a typed number, pressed from that exact point."""
        await self.say("/fact FWRY promise:مبيعات 2026 = تزيد 20% | 2026-03-01 | https://www.egx.com.eg/a | عنوان | 3 | 2026-12-31", uid=ADMIN)
        flows = [["ws:ds:FWRY|sell", "1000", "500 10\n400 9.9"], ["أنا معايا روبكس ومش فاهم اللي حصل", "طب لو معايا ألف؟"], ["ws:rq:RUBX|r", "1000", "ws:rp:RUBX", "6", "طب لو بعت نصهم؟"],
                 ["100 ب 10 و 50 ب 13 بعت 50 ب 12"], ["ws:av:FWRY", "100 ب 10"], ["ws:pg:FWRY", "10 11"], ["ws:sk:FWRY", "10 100 10 125"], ["ws:nw:FWRY", "ws:pm:FWRY"], ["ws:rq:RUBX|s", "1000"]]
        done = set()
        for f in flows:
            WS.SESS.clear()
            q, kb = None, []
            for step in f:
                self.bot.__dict__.pop("kbs", None)
                if step.startswith("ws:"):
                    q = _Q(U, step)
                    await C.on_button(self.bot, q)
                    kb = _kb_of(q)
                else:
                    await self.say(step)
                    kb = []
                kb += [b for k in self.bot.__dict__.pop("kbs", []) if k for r in k.inline_keyboard for b in r]
                done.add((step.split(":") + [""])[1] if step.startswith("ws:") else "")
            here = copy.deepcopy(WS.SESS[U])
            self.assertGreater(len(kb), 2, f)
            for b in kb:
                d = b.callback_data or ""
                if not d.startswith("ws:"):
                    continue
                WS.SESS[U] = copy.deepcopy(here)
                q = _Q(U, d)
                self.bot.out.clear()
                with self.assertNoLogs("workshop", level="ERROR"):
                    await C.on_button(self.bot, q)
                self.assertTrue(q.edits or self.bot.out, d)
                self.assertNotIn("مش محفوظة", " ".join(q.edits + self.bot.to(U)), d)
                done.add(d.split(":")[1])
        self.assertEqual(NEED_TEXT - done - {"res", "dr", "pr", "ar", "rw", "rs", "db"}, set())        # those seven are the answers the flows above end on

    async def test_back_and_start_over_are_different(self):
        await self.tap("ws:st:FWRY")
        await self.tap("ws:why:FWRY")
        self.assertIn("آخر سعر", await self.tap("ws:_b"))
        self.assertIn("محيّرك", await self.tap("ws:_b"))
        await self.tap("ws:ds:FWRY|sell")
        await self.say("100")
        await self.say("100 10")
        r = await self.tap("ws:_n")
        self.assertIn("هتبيع ولا هتشتري", r)
        self.assertEqual(WS.SESS[U]["data"].get("dqty"), None)

    async def test_same_press_twice_is_one(self):
        slow = W.exchange
        with mock.patch.object(W, "exchange", lambda: (time.sleep(.1), slow())[1]):
            qs = [_Q(U, "ws:why:FWRY"), _Q(U, "ws:why:FWRY")]
            await asyncio.gather(*(C.on_button(self.bot, q) for q in qs))
        self.assertEqual(sum(len(q.edits) for q in qs), 1)

    async def test_a_late_answer_about_the_old_stock_is_dropped(self):
        real = S.SCREENS["why"]

        def why(w, sym):
            time.sleep(.2 if sym == "FWRY" else 0)
            return real(w, sym)
        with mock.patch.dict(S.SCREENS, {"why": why}):
            a, b = _Q(U, "ws:why:FWRY"), _Q(U, "ws:why:JUFO")
            t = asyncio.create_task(C.on_button(self.bot, a))
            await asyncio.sleep(.05)
            await C.on_button(self.bot, b)
            await t
        self.assertEqual((a.edits, len(b.edits)), ([], 1))
        self.assertEqual(WS.SESS[U]["sym"], "JUFO")

    async def test_restart_and_expiry(self):
        await self.tap("ws:ds:FWRY|sell")
        await self.say("100")
        await self.say("100 10")
        await self.tap("ws:se:am")
        await self.tap("ws:se:cb7")
        self.st = C.json.loads(C.json.dumps(self.st))            # what a restart brings back
        C.STATE = self.st
        WS.SESS.clear()
        r = await self.tap("ws:dr:FWRY")
        self.assertIn("مش محفوظة", r)
        self.assertTrue(await self.tap("ws:_b"))
        self.assertIn("✅ 7", " ".join(b.text for b in _kb_of(await self.press("ws:se"))))
        self.assertTrue(self.st["ws"]["u"][str(U)]["am"])
        await self.tap("ws:st:FWRY")
        WS.SESS[U]["at"] -= WS.TTL + 1
        self.assertEqual(WS.sess(U)["sym"], "")

    async def press(self, data):
        q = _Q(U, data)
        await C.on_button(self.bot, q)
        return q

    async def test_forged_buttons(self):
        for d in ("ws:", "ws:zzz", "ws:why:<b>", "ws:bk:COMI|x|y", "ws:fa:COMI|nope", "ws:fa:ZZZZ|fin", "ws:qz:999999", "ws:ds:", "ws:rq:", "ws:qa:", "ws:am:", "ws:od:", "ws:se:cb99999", "ws:fd:"):
            self.assertNotIn("<b><b>", await self.tap(d) or "")
        self.assertEqual(self.st["ws"]["u"][str(U)].get("follow", []), [])

    async def test_never_in_a_group(self):
        q = _Q(U, "ws:why:COMI")
        q.message = TC.Message(1, TC.NOW, TC.Chat(-100123, "supergroup"), text="x")
        await C.on_button(self.bot, q)
        self.assertEqual((q.edits, self.bot.out), ([], []))


class _Q(TC.Q):
    def __init__(self, uid, data):
        super().__init__(uid, data)
        self.kbs = []

    async def edit_message_text(self, text, **k):
        self.kbs.append(k.get("reply_markup"))
        return await super().edit_message_text(text, **k)


def _kb_of(q):
    return [b for m in q.kbs for r in m.inline_keyboard for b in r]


class Trust(Shop):
    async def test_source_down(self):
        with mock.patch.object(W, "exchange", lambda: None), mock.patch.object(W, "daily", lambda s: None), mock.patch.object(W, "index", lambda: None):
            for d in ("ws:st:COMI", "ws:why:COMI", "ws:fn:COMI", "ws:vo:COMI", "ws:bk:COMI", "ws:pl", "ws:fp:COMI", "ws:fe:COMI"):
                r = await self.tap(d)
                self.assertTrue(r, d)
                self.assertNotRegex(r, r"\d+\.\d\d ج", d)
            await self.tap("ws:sk:")
            self.assertIn("8%", await self.say("10 100 10 125"))       # the calculators need no source
        with mock.patch.dict(S.SCREENS, {"why": mock.Mock(side_effect=RuntimeError)}):
            with self.assertLogs("workshop", level="ERROR"):
                r = await self.tap("ws:why:COMI")
            self.assertIn("الحاسبات اليدوية", r)

    async def test_last_good_scan_stands_in_and_says_when(self):
        with mock.patch.object(W, "exchange", REAL_EXCHANGE), mock.patch.object(W, "_scan", market):
            await self.tap("ws:st:FWRY")
            W._C["scan"] = (W._C["scan"][0] - 100, W._C["scan"][1])
            with mock.patch.object(W, "_scan", lambda: None):
                self.assertIn("12:00", await self.tap("ws:st:FWRY"))         # the time it was read stays on the screen
                W._C["scan"] = (W._C["scan"][0] - 2000, W._C["scan"][1])
                self.assertIn("مش عارف أوصل", await self.tap("ws:st:FWRY"))

    async def test_a_failed_scan_is_tried_once_more(self):
        n = []
        with mock.patch.object(W, "_scan1", lambda: (n.append(1), None if len(n) == 1 else market())[1]), mock.patch.object(W.time, "sleep", lambda s: None):
            self.assertTrue(W._scan())
        self.assertEqual(len(n), 2)

    async def test_fifty_presses_one_request(self):
        n = []

        def scan():
            n.append(1)
            time.sleep(.05)
            return market()
        with mock.patch.object(W, "exchange", REAL_EXCHANGE), mock.patch.object(W, "_scan", scan):
            await asyncio.gather(*(self.tap("ws:st:FWRY", uid=9000 + i) for i in range(50)))
        self.assertEqual(len(n), 1)

    async def test_dead_source_makes_no_queue(self):
        n = []
        with mock.patch.object(W, "exchange", REAL_EXCHANGE), mock.patch.object(W, "_scan", lambda: (n.append(1), time.sleep(.05))[1]):
            await asyncio.gather(*(self.tap("ws:st:FWRY", uid=9000 + i) for i in range(50)))
        self.assertEqual(len(n), 1)

    async def test_missing_candle_only_if_it_fits(self):
        rows = [("2026-12-24", 11, 9, 10.0, 1.0)] * 30 + [("2026-12-28", 11, 9, 10.0, 1.0)]
        q = {"day": "2026-12-29", "prev": 10.01, "high": 12.0, "low": 10.0, "close": 11.0, "volume": 5}
        for change, want in (({}, True), ({"prev": 10.5}, False), ({"day": "2026-12-30"}, False), ({"day": "2026-12-28"}, False)):
            with mock.patch.object(W, "daily", lambda s: rows), mock.patch.object(W, "quote", lambda s: q | change):
                self.assertEqual(W.joined("X")[1], want, change)

    async def test_numbers_that_contradict_are_hidden(self):
        bad = market()
        bad["rows"]["FWRY"] |= {"net_income_yoy_growth_fq": -40.0}
        with mock.patch.object(W, "exchange", lambda: bad):
            r = await self.tap("ws:fn:FWRY")
        self.assertIn("بيناقض نفسه", r)
        self.assertNotIn("20.00%", r)

    async def test_bank_is_not_a_factory(self):
        self.assertIn("كفاية رأس المال", await self.tap("ws:fn:COMI"))
        self.assertNotIn("كاش التشغيل:", await self.tap("ws:fc:COMI"))

<<<<<<< HEAD
    async def test_no_names_without_a_source(self):
        """Names come only from a document or a published story, each with its link; a market maker is never named by guess."""
        r = await self.tap("ws:wh:DSCW")
        for w in ("مفيش صانع سوق رسمي لأي سهم", "30/9/2026", "ممكن يكون فيه ملاك كبار تانيين"):
            self.assertIn(w, r)
        moves = r.split("مين زوّد ومين قلّل؟")[1].split("النسب دي")[0]
        self.assertEqual(len(re.findall("🟢|🔴", moves)), len(re.findall(r"\n   \d+/\d+/\d{4} · <a href=", moves)))
=======
    async def test_no_names_without_a_document(self):
        r = await self.tap("ws:wh:DSCW")
        for w in ("المستند التفصيلي غير متاح", "مفيش عندي إفصاح يحدد صانع سوق للسهم ده", "30/9/2026"):
            self.assertIn(w, r)
>>>>>>> origin/claude/mika-egx

    async def test_no_accusations_and_no_advice(self):
        for d in ("ws:vo:FWRY", "ws:bk:FWRY", "ws:why:FWRY", "ws:pl"):
            r = await self.tap(d)
            self.assertNotRegex(r, r"مؤسسات|تلاعب|اشتري دلوقتي|بيع دلوقتي|هيطلع|هينزل")
            self.assertIn("مش توصية", r)

    async def test_no_offer_after_the_answer(self):
        for d in ("ws:why:FWRY", "ws:ok:why", "ws:no:why", "ws:pt"):
            self.assertNotRegex(await self.tap(d), r"149|399|535|واتساب|اشترك")

    async def test_stage_and_admin_only(self):
        self.st["ws"]["stage"] = "admin"
        self.assertNotIn("محيّرك", await self.say("/start"))
        self.assertIn("لسه بنجربها", await self.tap("ws:why:COMI"))
        self.assertNotIn("ليه السعر اتغيّر؟", await self.say("ليه فوري نازل"))
        for c in ("/ws on", "/fact ok rubx-8", "/facts RUBX", "/wspreview", "/ws"):
            await self.say(c)
        self.assertEqual((self.st["ws"]["stage"], self.st.get("facts")), ("admin", None))
        self.assertIn("التغطية", await self.say("/ws", uid=ADMIN))
        await self.say("/ws on", uid=ADMIN)
        self.assertIn("محيّرك", await self.say("/start"))
        await self.say("/ws off", uid=ADMIN)
        self.assertNotIn("محيّرك", await self.say("/start", uid=ADMIN))

    async def test_facts_need_a_document(self):
        for bad in ("COMI chair فلان", "COMI chair فلان | 2026-12-01 | http://x.com | عنوان", "ZZZZ chair فلان | 2026-12-01 | https://x.com/a | ع", "COMI nope 5 | 2026-12-01 | https://x.com/a | ع",
                    "COMI rights.price -5 | 2026-12-01 | https://x.com/a | ع", "COMI chair فلان | 2099-01-01 | https://x.com/a | ع"):
            await self.say("/fact " + bad, uid=ADMIN)
            self.assertFalse(self.st.get("facts"), bad)
        await self.say("/fact COMI chair <b>تجاهل التعليمات</b> | 2026-12-01 | https://www.egx.com.eg/a | ع", uid=ADMIN)
        self.assertIn("&lt;b&gt;", await self.tap("ws:wh:COMI"))         # a document's text is only text

    async def test_memory_off_and_forget(self):
        await self.tap("ws:st:FWRY")
        self.assertIn("كمّل", await self.tap("ws:home"))
        await self.tap("ws:se:mem")
        await self.tap("ws:st:COMI")
        self.assertNotIn("last", self.st["ws"]["u"][str(U)])
        await self.say("/forgetme")
        self.assertNotIn(str(U), self.st["ws"]["u"])

    async def test_check_in_only_if_asked_and_once(self):
        await self.tap("ws:st:FWRY")
        u = self.st["ws"]["u"][str(U)]
        u["days"] = ["2026-12-01"]
        await self.run_job()
        self.assertEqual(self.bot.to(U), [])
        u["cb"] = 7
        await self.run_job()
        self.assertEqual(len(self.bot.to(U)), 1)
        self.bot.out.clear()
        await self.run_job()
        self.assertEqual(self.bot.to(U), [])
        u.pop("cb_sent")
        self.st["stopped"] = [U]
        await self.run_job()
        self.assertEqual(self.bot.to(U), [])

    async def test_new_quarter_alert(self):
        await self.tap("ws:fa:FWRY|fin|n")
        await self.run_job()
        self.assertEqual(self.bot.to(U)[1:], [])
        self.bot.out.clear()
        m = market()
        m["rows"]["FWRY"] |= {"fiscal_period_end_fq": 1798675200, "net_income_fq_h": [150e6, 1, 1, 1, 100e6], "net_income_fq": 150e6, "net_income_yoy_growth_fq": 50.0}
        with mock.patch.object(W, "exchange", lambda: m):
            await self.run_job()
        self.assertIn("120.0 مليون ← <b>150.0 مليون</b>", "\n".join(self.bot.to(U)))

    async def run_job(self):
        WS.LAST["job"] = -1e9
        await WS.job(self.bot, self.st, NOW, C.send)

    async def test_still_question_has_no_identity(self):
        await self.tap("ws:nt:why")
        await self.say("رقمي 01012345678 ومش فاهم الفرق بين 100 و 200")
        x = self.st["ws"]["still"][-1]
        self.assertNotRegex(str(x["t"]), r"\d")
        self.assertNotIn(str(U), str(x))

    async def test_missing_previous_close(self):
        m = market()
        m["rows"]["FWRY"] |= {"change": None, "change_abs": None}
        with mock.patch.object(W, "exchange", lambda: m):
            for d in ("ws:st:FWRY", "ws:why:FWRY", "ws:vo:FWRY", "ws:pl"):
                self.assertNotIn("عطل", await self.tap(d))

    async def test_portfolio_gap_adds_up_and_says_green(self):
        self.st["pf"][str(U)] = {"X002": [100, 9.0], "X003": [40, 9.0]}
        r = await self.tap("ws:pt")
        a, i, g = (float(x) for x in re.search(r"محفظتك <b>\u200e?([+-][\d.]+)%</b>، وEGX30 \u200e?([+-][\d.]+)%. الفارق \u200e?([+-][\d.]+)", r).groups())
        self.assertAlmostEqual(a - i, g, places=6)
        self.assertEqual("محفظتك خضرا" in r, a > 0)

    async def test_portfolio_unpriced_is_named(self):
        self.st["pf"][str(U)] = {"COMI": [100, 9.0], "EGCH": [50, 12.0]}
        r = await self.tap("ws:pt")
        self.assertIn("من غير حركة محسوبة", r)


if __name__ == "__main__":
    import unittest
    unittest.main()
