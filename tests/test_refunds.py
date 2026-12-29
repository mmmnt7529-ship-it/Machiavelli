"""One refund takes back one transaction. `python -m unittest tests.test_refunds`"""
import copy
from datetime import timedelta
from unittest import mock

from tests.test_crm import ADMIN, CRM, PRO, U, Base          # first: it sets the test admin before bot.config is read
from bot import cron as C, mika as M, refunds as RF, vip as V



class Refund(Base):
    def buy(self, uid=U, plan="m1", price=149):
        PRO.S(self.st)["want"][str(uid)] = f"{plan}:{price}"
        pid, pay = PRO.new_payment(self.st, uid, "عضو", None, "f")
        pay.update(status="approved", done=M.today() + " 10:00")
        PRO.S(self.st)["paid"].setdefault(str(uid), []).append(pid)
        PRO.extend(self.st, uid, PRO.PLANS[plan]["days"], f"pay:{pid}")
        return pid

    def later(self, n):
        """The same data, seen n days from now."""
        p = mock.patch.object(M, "today", lambda real=M.today(): RF._plus(real, n))
        p.start()
        self.addCleanup(p.stop)

    async def refund(self, pid):
        await self.say(f"/refund {pid}", ADMIN)
        return await self.tap(f"cp:rf:{pid}", ADMIN)

    async def test_only_purchase_ends_now(self):
        pid = self.buy()
        self.later(10)
        await self.refund(pid)
        self.assertIsNone(PRO.until(self.st, U))
        self.assertEqual(PRO.S(self.st)["pay"][pid]["status"], "refunded")
        self.assertEqual(CRM.members(self.st)["bot_paid"], 0)

    async def test_gift_after_purchase_survives_whole(self):
        pid, t = self.buy(), M.today()
        PRO.extend(self.st, U, 14, "gift:key")
        self.later(10)
        await self.refund(pid)
        self.assertEqual(PRO.until(self.st, U), RF._plus(t, 10 + 14))        # the gift starts today, all 14 days of it
        m = CRM.members(self.st)
        self.assertEqual((m["bot_paid"], m["bot_free"]), (0, 1))

    async def test_gift_before_purchase_survives(self):
        t = M.today()
        PRO.extend(self.st, U, 14, "gift:key")
        pid = self.buy()
        self.later(5)
        await self.refund(pid)
        self.assertEqual(PRO.until(self.st, U), RF._plus(t, 14))

    async def test_first_of_two_purchases(self):
        a, t = self.buy(), M.today()
        b = self.buy(plan="m3", price=399)
        self.later(20)
        await self.refund(a)
        self.assertEqual(PRO.until(self.st, U), RF._plus(t, 20 + 90))
        self.assertEqual(PRO.S(self.st)["pay"][b]["status"], "approved")
        self.assertEqual(CRM.members(self.st)["bot_paid"], 1)
        self.later(0)

    async def test_nothing_happens_before_the_admin_confirms_and_twice_is_once(self):
        pid = self.buy()
        PRO.extend(self.st, U, 14, "gift:key")
        before = copy.deepcopy((PRO.S(self.st)["pay"], self.st["ref"]))
        await self.say(f"/refund {pid}", ADMIN)
        self.assertEqual((PRO.S(self.st)["pay"], self.st["ref"]), before)
        await self.tap(f"cp:rf:{pid}", ADMIN)
        end = PRO.until(self.st, U)
        self.assertIn("مش هيتنفذ مرتين", await self.tap(f"cp:rf:{pid}", ADMIN))
        self.assertIn("مش هيتنفذ مرتين", await self.say(f"/refund {pid}", ADMIN))
        self.assertEqual(PRO.until(self.st, U), end)
        self.assertEqual(CRM.numbers(self.st)["refunds"], 149)
        self.assertEqual(sum(x["act"] == "refund" for x in CRM.S(self.st)["audit"]), 1)

    async def test_member_cannot_press_the_button(self):
        pid = self.buy()
        for d in (f"cp:rf:{pid}", f"cp:rk:{pid}", "cp:rv:V1:0"):
            await self.tap(d, U)
        await self.say(f"/refund {pid}", U)
        self.assertEqual(PRO.S(self.st)["pay"][pid]["status"], "approved")

    async def test_partial_waits_for_a_person(self):
        pid, t = self.buy(), M.today()
        end = PRO.until(self.st, U)
        self.assertIn("محتاج قرارك", await self.say(f"/refund {pid} 50", ADMIN))
        self.assertEqual((PRO.until(self.st, U), PRO.S(self.st)["pay"][pid]["status"]), (end, "approved"))
        self.assertIn("مراجعة مفتوحة", await self.say(f"/refund {pid} 50", ADMIN))
        await self.say(f"/refund {pid} days 10", ADMIN)
        self.assertEqual(PRO.until(self.st, U), RF._plus(t, 20))
        self.assertEqual(CRM.products(self.st)["bot"]["net"], 99)
        self.assertIn("مفيش مراجعة", await self.say(f"/refund {pid} days 10", ADMIN))
        self.assertEqual(CRM.reconcile(self.st), [])

    async def test_partial_keep_the_days(self):
        pid = self.buy()
        end = PRO.until(self.st, U)
        await self.say(f"/refund {pid} 50", ADMIN)
        await self.tap(f"cp:rk:{pid}", ADMIN)
        self.assertEqual((PRO.until(self.st, U), CRM.numbers(self.st)["refunds"]), (end, 50))

    async def test_old_payment_from_before_the_book(self):
        pid, t = self.buy(), M.today()
        PRO.S(self.st)["grants"].clear()
        self.later(3)
        await self.refund(pid)                                  # one payment explains the date exactly: safe
        self.assertIsNone(PRO.until(self.st, U))

    async def test_old_payment_mixed_with_a_gift_is_never_guessed(self):
        pid = self.buy()
        PRO.extend(self.st, U, 14, "gift:key")
        PRO.S(self.st)["grants"].clear()
        end = PRO.until(self.st, U)
        self.assertIn("محتاج قرارك", await self.say(f"/refund {pid}", ADMIN))
        self.assertEqual(PRO.until(self.st, U), end)
        await self.tap(f"cp:rf:{pid}", ADMIN)                   # even a stale button can't force it
        self.assertEqual((PRO.until(self.st, U), PRO.S(self.st)["pay"][pid]["status"]), (end, "approved"))
        await self.say(f"/refund {pid} days 30", ADMIN)
        self.assertEqual(PRO.until(self.st, U), RF._plus(end, -30))
        self.assertEqual(PRO.S(self.st)["pay"][pid]["status"], "refunded")

    async def test_after_expiry_only_the_money_changes(self):
        pid = self.buy()
        self.later(45)
        self.assertIn("مدته كانت خلصانة", await self.refund(pid))
        self.assertEqual(CRM.numbers(self.st)["refunds"], 149)

    async def test_no_advert_after_a_refund(self):
        pid = self.buy()
        await self.refund(pid)
        self.bot.out.clear()
        await M.expire(self.bot, self.st, C.send, "b")
        self.assertEqual(self.bot.to(U), [])
        self.assertNotIn(str(U), self.st["ref"]["vip"])

    async def test_buying_again_after_a_refund(self):
        await self.refund(self.buy())
        self.buy()
        self.assertEqual(PRO.until(self.st, U), RF._plus(M.today(), 30))
        self.assertEqual(CRM.members(self.st)["bot_paid"], 1)

    def test_the_same_payment_never_adds_twice(self):
        a = PRO.extend(self.st, U, 30, "pay:7")
        self.assertEqual(PRO.extend(self.st, U, 30, "pay:7"), a)

    async def test_whatsapp_period_only(self):
        ref, _ = V.add(self.st, V.parse("عضو 01012345679 535"), ADMIN)
        V.S(self.st)["mem"][ref]["pay"][0]["at"] = "2026-12-01T00:00:00+00:00"
        V.renew(self.st, ref, 535, ADMIN)
        pay, t = V.S(self.st)["mem"][ref]["pay"], V.today()
        pro = self.buy()
        await self.say(f"/viprefund {ref} 1", ADMIN)
        await self.tap(f"cp:rv:{ref}:0", ADMIN)
        self.assertTrue(pay[0]["back"] and not pay[1].get("back"))
        self.assertEqual((pay[1]["start"], pay[1]["end"]), (t, V.plus(t, 30)))      # the renewal moved up, same length
        self.assertIn("مش هتتنفذ مرتين", await self.tap(f"cp:rv:{ref}:0", ADMIN))
        self.assertEqual(pay[1]["end"], V.plus(t, 30))
        self.assertEqual(PRO.S(self.st)["pay"][pro]["status"], "approved")          # the other product is untouched

    def test_money_lines_stay_in_the_audit_log(self):
        CRM.audit(self.st, 1, "refund", pid="1")
        for i in range(CRM.KEEP_AUDIT + 50):
            CRM.audit(self.st, 1, "dashboard")
        a = CRM.S(self.st)["audit"]
        self.assertEqual((len(a), a[0]["act"]), (CRM.KEEP_AUDIT, "refund"))
