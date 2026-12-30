"""💬 The checked answers: right topic, follow-ups like a chat, nothing taken from the tools, and an AI layer that stays inside the numbers it was given."""
import re
import unittest
from unittest import mock

from bot import ai, cron as C, qa
from tests.test_crm import Base

ROUTES = {
    "ازاي ابدأ استثمر في البورصة": "start", "محتاج كام عشان ادخل البورصه": "min", "السوق بيقفل الساعه كام": "hours", "الفرق بين egx30 و egx70": "egx",
    "فيه ضريبة على ارباح البورصة": "tax", "الدوله بتاخد كام من المكسب في الاسهم": "tax", "الشورت سيلينج متاح في مصر؟": "short", "يعني ايه مشتقات وعقود اجلة": "fut",
    "شركة السمسرة فلست فلوسي تضيع؟": "brokerfail", "يعني ايه مكرر ربحية وكام يبقى حلو": "pe", "ازاي اعرف ان الشركة كويسة": "good", "الشركة بتكسب والسهم بينزل ليه": "whydown",
    "لو ما اكتتبتش في زيادة راس المال هخسر": "rights", "السهم خسران 40% ابيع ولا استنى": "loss", "اطلع بمكسبي ولا استنى": "profit", "احط كل فلوسي في سهم واحد؟": "size",
    "جالي واحد بيقولي هضاعفلك فلوسك": "scam", "ممكن اعيش من البورصة": "live", "قولي سهم يطلع بكرة": "beststock", "السوق رايح فين الفترة الجاية": "where",
    "لو الفايدة نزلت البورصة تطلع؟": "rate", "الكريبتو قانوني في مصر": "crypto", "ازاي اشتغل فريلانس": "fl", "اسعر شغلي ازاي كفريلانسر": "flprice",
    "ازاي استلم فلوس من برة مصر وانا فريلانسر": "flpay", "الفريلانسر بيدفع ضرايب؟": "fltax", "العميل مش عايز يدفع اعمل ايه": "client", "ازاي احسب نقطة التعادل لمشروعي": "breakeven",
    "مشروعي بيخسر اعمل ايه": "bizloss", "عليا ديون وعايز استثمر": "debt", "يعني ايه نسبه السيوله السريعه": "ratio", "t+0 موجود على كل الاسهم": "day",
    "لو مت اسهمي تروح لمين": "inherit", "صناديق الدهب احسن ولا الدهب نفسه": "fund", "سهم نزل 60% ده فرصه": "fallen",
}
NOT_MINE = ["السوق عامل ايه", "جهينة عامله ايه", "ليه جهينة نزلت", "فوري ولا جهينة", "الدهب بكام", "محفظتي", "صباح الخير", "شكرا", "الاشتراك بكام", "حولت ومحدش ضافني", "مش عايز عروض",
            "اشتريت 100 COMI ب 85", "نبهني COMI 90", "قارن COMI HRHO", "/stop", "وقف الرسايل", "عايز الغي الاشتراك", "ليه السوق نازل النهاردة"]


class Finding(unittest.TestCase):
    def test_right_topic(self):
        self.assertEqual({}, {k: qa.find(k) for k, v in ROUTES.items() if qa.find(k) != v})

    def test_tools_and_service_keep_their_messages(self):
        self.assertEqual([], [x for x in NOT_MINE if qa.answer(None, x)])

    def test_shape(self):
        for i, (title, pats, body, more, rel) in qa.E.items():
            self.assertTrue(body and pats, i)
            self.assertFalse([r for r in rel if r not in qa.E], i)
            for t in (body, more):
                self.assertLess(len(t), 1500, i)
                self.assertNotIn("\\n", t, i)
                self.assertFalse(re.search(r"<(?!/?(b|code)>)", t), i)
                for tag in ("b", "code"):
                    self.assertEqual(t.count(f"<{tag}>"), t.count(f"</{tag}>"), i)
                self.assertNotRegex(t, r"535|149|399", i)              # no product price in an explanation
            for row in qa.rows(i) + qa.rows(i, True):
                self.assertLessEqual(len(row[0][1].encode()), 64)

    def test_current_rules(self):
        self.assertIn("اتلغت", qa.E["tax"][2])
        self.assertIn("17 ديسمبر 2026", qa.E["short"][2])

    def test_named_stock_is_not_a_lecture(self):
        self.assertIsNone(qa.answer(None, "مكرر ربحية فوري كام"))
        self.assertIsNone(qa.answer(None, "جهينة خسرانه 40% ابيع ولا استنى"))

    def test_savings_maths(self):
        t = qa.saving("لو وفرت 2 الف كل شهر يبقوا كام")
        self.assertIn("240,000", t)
        self.assertIn("مش وعد", t)
        self.assertIsNone(qa.saving("عندي 2000 سهم"))


class Unsure(unittest.TestCase):
    def test_ai_first_only_when_the_ready_answer_is_off(self):
        from bot.engage import auto_reply
        for t in ("اسجل علامه تجاريه", "ازاي احدد مرتبي من شركتي"):
            self.assertTrue(qa.unsure(t, auto_reply(t, True)) or auto_reply(t, True) == "H", t)
        for t in ("السوق عامل ايه", "جهينة عامله ايه", "صباح الخير", "شكرا", "يعني ايه ترند", "قاعده 72"):
            self.assertFalse(qa.unsure(t, auto_reply(t, True)), t)


class AiRules(unittest.IsolatedAsyncioTestCase):
    async def ask(self, reply, *a):
        sent = []
        with mock.patch.object(ai, "KEY", ""), mock.patch.object(ai, "OPENAI_KEY", "x"), mock.patch.object(ai, "GEMINI_KEY", ""), mock.patch.object(ai, "STATE_KEY", ""), \
                mock.patch.object(ai, "_openai", lambda u: sent.append(u) or reply):
            return await ai.answer(*a), sent[0]

    async def test_grounded_and_remembers(self):
        out, sent = await self.ask("الدمغة 0.5 في الألف على كل طرف.", "طب ولو بعت بخسارة؟", "", qa.facts("ضريبة البورصة كام"), [("ضريبة البورصة كام", "دمغة")])
        self.assertTrue(out)
        self.assertIn("العضو: ضريبة البورصة كام", sent)

    async def test_an_invented_number_is_dropped(self):
        out, _ = await self.ask("السهم سعره 938 جنيه", "السهم بكام", "", qa.facts("السهم بكام"), [])
        self.assertIsNone(out)


class Chat(Base):
    async def asyncSetUp(self):
        qa.SESS.clear()

    async def test_like_a_chat(self):
        self.assertIn("السعر ÷ ربح السهم", await self.say("يعني ايه مكرر ربحية"))
        self.assertIn("فخ", await self.say("اشرح اكتر"))
        self.assertIn("فخ", await self.say("هات مثال"))

    async def test_ipo_words_are_not_our_group(self):
        self.assertIn("الاكتتاب والطرح", await self.say("الفرق بين الطرح العام والخاص"))

    async def test_who_watches_the_exchange_is_not_a_follow_request(self):
        self.assertIn("مصر للمقاصة", await self.say("مين بيراقب البورصة"))

    async def test_opt_out_and_service_still_first(self):
        self.assertIn("مش هتوصلك عروض", await self.say("مش عايز عروض بس قولي يعني ايه مكرر ربحية"))

    async def test_ai_when_off_point_and_fallback_when_it_fails(self):
        async def yes(msg):
            return "سجلها في مكتب العلامات التجارية."
        async def no(msg):
            return None
        with mock.patch.object(C, "ai_reply", yes):
            self.assertIn("🧠", await self.say("ازاي احدد مرتبي من شركتي"))
        with mock.patch.object(C, "ai_reply", no):
            self.assertTrue(await self.say("ازاي احدد مرتبي من شركتي"))


if __name__ == "__main__":
    unittest.main()
