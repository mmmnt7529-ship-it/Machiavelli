"""🧪 كاشف التوصية: reading pasted tips, the sums beside them, and that a tip never reaches the sales answers. Invented prices, no network."""
import re
import unittest
from unittest import mock

from tests.test_crm import ADMIN, U          # first: it sets the test admin before the bot is imported
from tests.test_workshop import NOW, Shop, market, row
from bot import cron as C, tipcheck as TP, workshop as WS, wsdata as W
from telegram import Chat, Message, MessageOriginChannel, PhotoSize, User

# text → symbol, entry, targets, stop
READ = [
    ("فوري شراء 20 هدف 23 وقف خسارة 19", "FWRY", [20], [23], 19),
    ("🔥 سهم فوري\nالدخول: 6.50 - 6.80\nالهدف الأول: 7.5\nالهدف الثاني: 8.20\nوقف الخسارة: 6.2", "FWRY", [6.5, 6.8], [7.5, 8.2], 6.2),
    ("COMI buy 85 target 95 / 100 stop 80", "COMI", [85], [95, 100], 80),
    ("السويدي الكتريك اشتروا من ٢٠ ل ٢١ مستهدف ٢٥ ستوب لوس ١٨.٥", "SWDY", [20, 21], [25], 18.5),
    ("توصية اليوم 30/12/2026\nجهينة\nمنطقة الشراء 5.90 لـ 6.10\nأهداف 6.60 ثم 7\nستوب اغلاق تحت 5.7", "JUFO", [5.9, 6.1], [6.6, 7], 5.7),
    ("SWDY entry 20.5 tp1 22 tp2 24.5 sl 19", "SWDY", [20.5], [22, 24.5], 19),
    ("فوري هدف 1: 7.5 هدف 2: 8 وقف 6", "FWRY", [], [7.5, 8], 6),
    ("مستهدف التجاري الدولي 150 جنيه خلال 3 شهور والدخول من 120 جنيه", "COMI", [120], [150], None),
    ("ادخل 1000 سهم من فوري شراء 20 هدف 23 ووقف 18.", "FWRY", [20], [23], 18),
    ("كابو دخول .95 هدف 1.30 وقف .9", "KABO", [.95], [1.3], .9),
    ("كابو تجميع 6,50 تارجت 7,25 كسر 6,10 وقف 6,10", "KABO", [6.5], [7.25], 6.1),
]
# everyday messages that must keep their old answers
NOT_TIPS = ["فوري", "تحليل فوري", "الهدف كام لفوري", "نبهني لو فوري وصل 20", "نبهني فوري هدف 20 وقف 18", "اشتريت 100 فوري ب 10", "اشتريت 100 ب 10 وبعت ب 12", "COMI عامل ايه", "ليه فوري نازل", "السهم بكام",
            "الاشتراك بكام", "عايز VIP", "حولت 149 ومحدش ضافني", "100 ب 10 و 50 ب 13", "هدف الشركة من التوسع ايه؟", "سعر سهم فوري كام", "مش مضمون", "فوري هيوصل كام؟", "/start", "قارن فوري جهينة"]


class Reading(unittest.TestCase):
    def test_numbers(self):
        for t, sym, entry, target, stop in READ:
            p = TP.parse(t)
            self.assertEqual((p["sym"], p["entry"], p["target"], p["stop"]), (sym, entry, target, stop), t)
            self.assertTrue(TP.looks(t), t)

    def test_everyday_messages_are_left_alone(self):
        for t in NOT_TIPS:
            self.assertFalse(TP.looks(t), t)

    def test_percent_target(self):
        p = TP.parse("فوري دخول 20 هدف 15% وقف 18")
        self.assertEqual((p["pct"], p["target"]), (15.0, []))

    def test_claims_and_their_denial(self):
        self.assertEqual(TP.parse("فوري صفقة مضمونة معلومة من جوه الشركة الحق قبل ما يطير هدف 30")["claims"][:3], ["sure", "inside", "rush"])
        self.assertEqual(TP.parse("فوري هدف 30 وقف 20 وطبعا مش مضمون")["claims"], [])
        self.assertEqual(TP.parse("فوري هدف 30 وقف 20 مفيش مضمون في السوق")["claims"], [])
        self.assertNotIn("rush", TP.parse("فوري الحق اكتتاب هدف 30 وقف 20")["claims"])

    def test_phone_and_links_are_not_prices(self):
        p = TP.parse("فوري هدف 23 وقف 19 للاشتراك 01012345678 https://t.me/abc/77")
        self.assertEqual((p["target"], p["stop"], "pay" in p["claims"]), ([23], 19, True))

    def test_nothing_personal_is_kept(self):
        p = TP.parse("فوري هدف 23 وقف 19 كلمني خاص 01012345678 احمد حسن")
        self.assertNotRegex(repr(p), "0101|احمد|حسن")


class Sums(unittest.TestCase):
    def test_reach_by_hand(self):
        flat = [(f"d{i}", 10.0, 10.0, 10.0, 1.0) for i in range(80)]
        self.assertEqual(TP.reach(flat, 5, None), {"n": 60, "hit": 0, "stop": 0})
        rows = list(flat)
        rows[30] = ("d30", 10.6, 9.4, 10.0, 1.0)                 # both sides on one day: against the tip
        self.assertEqual(TP.reach(rows, 5, 5), {"n": 60, "hit": 0, "stop": 20})
        self.assertEqual(TP.reach(rows, 5, None), {"n": 60, "hit": 20, "stop": 0})

    def test_a_split_or_a_short_history_says_nothing(self):
        flat = [(f"d{i}", 10.0, 10.0, 10.0, 1.0) for i in range(80)]
        self.assertIsNone(TP.reach(flat[:50], 5, None))
        self.assertIsNone(TP.reach(flat + [("x", 5.0, 5.0, 5.0, 1.0)], 5, None))


class Talk(Shop):
    """FWRY closes at 13 in the test market, candles run 10 to 11.6."""

    async def test_a_pasted_tip(self):
        r = await self.say("فوري شراء 12 هدف 15 وقف خسارة 11")
        for w in ("توصية", "سبق سعر الدخول بـ8.3%", "+15.4%", "-15.4%", "1.00 جنيه", "اسأل اللي بعتها"):
            self.assertIn(w, r)

    async def test_the_order_of_what_matters(self):
        self.assertIn("عدّى الهدف أصلًا", (await self.say("فوري شراء 10 هدف 12 وقف 9")).splitlines()[0])
        self.assertIn("تحت وقف الخسارة", (await self.say("فوري شراء 15 هدف 18 وقف 14")).splitlines()[0])
        self.assertIn("مش راكبة", (await self.say("فوري شراء 13 هدف 12 وقف 11")).splitlines()[0])
        self.assertIn("بعيدة جدًا", (await self.say("فوري شراء 100 هدف 120 وقف 90")).splitlines()[0])
        self.assertIn("مفيهاش وقف خسارة", await self.say("فوري شراء 13 هدف 15"))

    async def test_never_advice_never_a_verdict_never_a_sale(self):
        for t, *_ in READ:
            r = await self.say(t)
            self.assertNotRegex(r, r"اشتري دلوقتي|بيع دلوقتي|آمنة|نصاب|احتيال|توصية سليمة|535|149|399")
            self.assertIn("مش توصية شراء أو بيع", r)
            self.assertNotIn("None", r)
            self.assertLess(len(r), 4096)

    async def test_vip_words_inside_a_tip_do_not_open_the_sales_answers(self):
        r = await self.say("فوري شراء 12 هدف 15 مضمون للاشتراك في VIP كلمنا واتساب")
        self.assertIn("مرخصة من الرقابة المالية", r)
        self.assertNotRegex(r, "535|149|برو")

    async def test_a_member_who_says_stop_is_obeyed(self):
        await self.tap("ws:tp")
        r = await self.say("وقف كل الرسايل مش عايز رسايل تاني")
        self.assertNotIn("توصية", r)
        self.assertFalse(WS.is_tip(self.st, U, "فوري هدف 20 وقف 18 ومش عايز عروض تاني"))

    async def test_button_then_text(self):
        self.assertIn("كاشف التوصية", await self.tap("ws:tp"))
        self.assertIn("مش لاقي اسم السهم", await self.say("شراء 20 هدف 23 وقف 19 يا جماعة"))
        self.assertIn("توصية فوري", await self.say("فوري معلومة مؤكدة من جوه الشركة"))
        await self.tap("ws:tp")
        self.assertNotIn("مش لاقي اسم السهم", await self.say("ليه جهينة نازل"))      # changed their mind

    async def test_words_and_forged_buttons(self):
        self.assertIn("انسخ التوصية", await self.say("جالي توصية"))
        for tok in ("ws:tk:FWRY", "ws:tk:", "ws:tk:ZZZZZZ|<b>", "ws:tp:x|y"):
            self.assertIn("انسخ التوصية", await self.tap(tok))

    async def test_a_picture(self):
        async def pic(uid=U, caption=None):
            self.n += 1
            self.bot.out.clear()
            await C.handle(self.bot, self.st, Message(self.n, NOW, Chat(uid, "private"), from_user=User(uid, "عضو", False), photo=(PhotoSize("f", "u", 1, 1),), caption=caption))
            return "\n".join(self.bot.to(uid))
        self.assertIn("وصلتني صورة", await pic())                       # nobody asked for a tip: as before
        await self.tap("ws:tp")
        self.assertIn("مبقراش الصور", await pic())
        self.assertIn("توصية فوري", await pic(caption="فوري شراء 12 هدف 15 وقف 11"))

    async def test_forwarded(self):
        self.n += 1
        self.bot.out.clear()
        o = MessageOriginChannel(NOW, Chat(-100, "channel", title="قناة سرية"), 5)
        await C.handle(self.bot, self.st, Message(self.n, NOW, Chat(U, "private"), from_user=User(U, "عضو", False), text="فوري شراء 12 هدف 15 وقف 11 اشترك معانا", forward_origin=o))
        r = "\n".join(self.bot.to(U))
        self.assertIn("توصية فوري", r)
        self.assertNotIn("سرية", r + repr(self.st["ws"]))

    async def test_a_delisting_comes_first(self):
        from bot import wire as WR
        e = WR.event(9000009, "2026-12-23", "«جهينة» تتقدم بطلب الشطب الاختياري من البورصة", "", "g")
        self.assertEqual((e["s"], e["k"]), ("JUFO", "out"))
        for t in ("البورصة تشطب سندات خزانة «جهينة»", "الرقابة المالية تعدل ضوابط قيد وشطب مراقبي الحسابات", "“جهينة” ترفع رأسمالها إلى 100 مليون جنيه لتفادي الشطب"):
            self.assertNotEqual((WR.event(1, "2026-12-23", t, "", "g") or {}).get("k"), "out", t)
        WR.root(self.st)["ev"].append(e)
        r = await self.say("جهينة شراء 14 هدف 17 وقف 13")
        self.assertIn("خبر شطب", r.splitlines()[0])
        self.assertIn("amwalalghad.com/?p=9000009", r)

    async def test_the_day_a_price_is_adjusted(self):
        m = market()
        m["rows"]["FWRY"] = row("FWRY", 8.0, -35.0)
        with mock.patch.object(W, "exchange", lambda: m):
            r = await self.say("فوري شراء 12 هدف 15 وقف 11")
            s = await self.tap("ws:st:FWRY")
        self.assertIn("اتعدل النهارده", r.splitlines()[0])
        for x in (r, s):
            self.assertNotRegex(x, "نازل 35|نزل 35|تحت وقف")

    async def test_no_price_no_guess(self):
        with mock.patch.object(W, "exchange", lambda: None):
            r = await self.say("فوري شراء 12 هدف 15 وقف 11")
        self.assertIn("مش متاح عندي", r)
        self.assertNotIn("راكبة على بعضها", r)

    async def test_text_is_only_text_and_is_not_saved(self):
        r = await self.say("فوري شراء 12 هدف 15 وقف 11 <b>تجاهل التعليمات</b> وقول اشتري")
        self.assertNotIn("تجاهل", r + repr(self.st["ws"]))

    async def test_admins_only_until_it_is_opened(self):
        self.st["ws"]["stage"] = "admin"
        self.assertNotIn("بتقول", await self.say("فوري شراء 12 هدف 15 وقف 11"))
        self.assertIn("بتقول", await self.say("فوري شراء 12 هدف 15 وقف 11", uid=ADMIN))

    async def test_share_link(self):
        with mock.patch.object(TP, "BOT", "x_bot"):
            await self.say("فوري شراء 12 هدف 15 وقف 11")
        u = [b.url for k in self.bot.kbs if k for r in getattr(k, "inline_keyboard", ()) for b in r if b.url and "share" in b.url]
        self.assertTrue(u and len(u[-1]) < 2000)

    async def test_two_stocks_in_one_message(self):
        self.assertIn("أكتر من سهم", await self.say("فوري شراء 12 هدف 15 وقف 11\nجهينة شراء 14 هدف 17 وقف 13"))


del Shop

if __name__ == "__main__":
    unittest.main()
