"""The eight examples written in CLAUDE.md, the owner's corrected scenarios, and the 200 + 60 new sentences.
`python -m unittest tests.test_context`"""
import re

from tests import eval200 as E
from tests.test_crm import ADMIN, CB, CRM, I, NOW, PRO, U, Base

PRICES = r"\b(?:149|399|535)\b"


class ClaudeMd(Base):
    async def test_1_generic_price_asks_which_product(self):
        t = await self.say("الاشتراك بكام")
        self.assertIn("تقصد ميكا برو بتاع البوت ولا جروب الواتساب؟", t)
        self.assertNotRegex(t, PRICES)

    async def test_2_private_price(self):
        self.assertRegex(re.sub("<[^>]+>", "", await self.say("البرايفت بكام")), r"535 ج لمدة 30 يوم")

    async def test_3_stock_price_asks_which_stock_and_is_no_evidence(self):
        t = await self.say("السهم بكام")
        self.assertIn("أنهي سهم", t)
        self.assertLess(len(t), 200)
        self.assertNotRegex(t, PRICES)
        self.assertEqual(I.classify("السهم بكام", {"sales": True}).intents, [])

    async def test_4_trial_and_payment_both_kept(self):
        r = I.classify("عايز أجرب ولو مينفعش أحول النهارده", {})
        self.assertIn(I.TRIAL, r.intents)
        self.assertTrue({I.SUBSCRIBE, I.PAY_HOW} & set(r.intents))
        t = await self.say("عايز أجرب ولو مينفعش أحول النهارده")
        self.assertIn("تجرب", t)
        self.assertIn("تشترك", t)
        self.assertIn("تقصد", t)
        self.assertNotRegex(t, PRICES)
        t = await self.tap("cm:w:pro")                       # both come back once the product is known
        self.assertIn("14 يوم", t)
        self.assertIn("149", t)

    async def test_5_paid_and_not_added(self):
        t = await self.say("حولت ومحدش ضافني")
        self.assertIn("مش لاقي تحويل متسجل", t)              # not treated as paid
        self.assertNotRegex(t, PRICES)
        self.assertTrue(self.bot.to(ADMIN))
        self.assertIsNone(PRO.until(self.st, U))

    async def test_6_changed_their_mind(self):
        t = await self.say("كنت عايز أشترك بس خلاص غيرت رأيي")
        self.assertNotRegex(t, PRICES)
        self.assertEqual(CRM.stage(self.st, U), "DECLINED")
        self.assertFalse(CRM.may_follow(self.st, U)[0])

    async def test_7_no_marketing_and_the_question(self):
        self.paid(U)
        CRM.consent(self.st, U, True, "test")
        t = await self.say("مش عايز عروض بس عايز أعرف اشتراكي بيخلص إمتى")
        self.assertFalse(CRM.agreed(self.st, U, "pro"))
        self.assertIn("مش هتوصلك عروض", t)
        self.assertIn(PRO.until(self.st, U), t)
        self.assertIn(U, self.st["subscribers"])             # their stock alerts stay
        self.assertNotRegex(t, PRICES)

    async def test_8_loss_and_guarantee(self):
        for s in ("خسرت وعايز أعوض، هضمن تمن الاشتراك؟", "خسرت هضمن تمن الاشتراك؟"):
            t = await self.say(s)
            self.assertRegex(t, r"^(?:أنا ميكا.*\n\n)?(?:لأ|الإجابة الصريحة: لأ|محدش)")
            self.assertNotRegex(t, PRICES)
            self.assertNotRegex(t, r"عرض|خصم|اشترك |/pro")
        self.assertNotIn(I.GUARANTEE, CRM.WEIGHTS)           # a loss is never a buying signal


class Context(Base):
    async def test_the_answer_after_which_product(self):
        for pick, want, no in (("الواتساب", "535", "149"), ("برو", "149", "535"), ("بتاع البوت", "149", "535")):
            Base.setUp(self)
            await self.say("عايز اشترك")
            t = await self.say(pick)
            self.assertIn(want, t, pick)
            self.assertNotIn(no, t, pick)

    async def test_product_is_remembered(self):
        await self.say("جروب الواتساب بكام")
        self.assertIn("على واتساب", await self.say("وادفع ازاي"))
        self.assertNotIn("تقصد", await self.say("طب عايز اشترك"))

    async def test_a_stock_named_after_the_question_is_a_stock(self):
        await self.say("الاشتراك بكام")
        self.assertIsNone(CRM.answered(self.st, U, "فوري"))
        self.assertIsNone(CRM.answered(self.st, U, "الواتساب ده فيه توصيات ولا متابعة بس"))

    async def test_unsure_complaint_stops_marketing_first(self):
        CRM.consent(self.st, U, True, "test")
        await self.say("بوت كله اعلانات")
        self.assertFalse(CRM.agreed(self.st, U, "pro"))
        await self.tap("cm:outall")
        self.assertIn(U, self.st["stopped"])

    async def test_promo_broadcast_skips_at_the_moment_of_sending(self):
        from bot import cron as C
        self.st["subscribers"] = [U, 777, 778]
        CRM.consent(self.st, 777, True, "test", cats=["pro"])
        await self.say("بلاش عروض")
        self.bot.out.clear()
        await C.broadcast(self.bot, self.st, "عرض", promo=True)
        self.assertEqual((self.bot.to(U), self.bot.to(777), self.bot.to(778)), ([], ["عرض"], []))
        await C.broadcast(self.bot, self.st, "تقرير")
        self.assertEqual(self.bot.to(U), ["تقرير"])


class New260(Base):
    async def run_set(self, items):
        bad = []
        for it in items:
            Base.setUp(self)
            ok, why, _ = await E.judge(self, it)
            if not ok:
                bad.append((it[2], why))
        return bad

    async def test_two_hundred(self):
        self.assertEqual(len(E.SET), 200)
        self.assertEqual(await self.run_set(E.SET), [])

    async def test_sixty(self):
        self.assertEqual(await self.run_set(E.BLIND), [])
