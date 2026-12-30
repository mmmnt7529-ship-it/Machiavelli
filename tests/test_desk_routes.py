"""♟🏢 The investor desk and the decision centre through the bot's real entry points (cron.handle / on_button). No network, no real recipients.
Replaces the older router test that ran a cut-out copy of handle(): that one couldn't see what the rest of the bot does with the same message."""
import json
import unittest
from unittest import mock

from tests.test_crm import ADMIN, NOW, U, Base, Q, Chat, Message, User
from bot import bizdesk as BZ, cron as C, diligence, fundcard, investor_desk as desk, workshop as WS


class Shown:
    def __init__(self, uid, text=""):
        self.chat, self.text, self.message_id, self.html, self.kb = Chat(uid, "private"), text, 5, "", None

    async def edit_text(self, text, reply_markup=None, **k):
        self.html, self.kb = text, reply_markup


class Routes(Base):
    def setUp(self):
        super().setUp()
        BZ.WAIT.clear(), WS.SESS.clear()
        net = mock.patch("requests.sessions.Session.request", mock.Mock(side_effect=AssertionError("no network")))
        net.start()
        self.addCleanup(net.stop)

    async def press(self, data, uid=ADMIN, chat=None, text=""):
        self.bot.out.clear()
        q = Q(uid, data)
        q.message = Shown(uid, text)
        if chat:
            q.message.chat = chat
        await C.on_button(self.bot, q)
        return q.message.html or "\n".join(self.bot.to(uid) + q.edits)

    async def test_every_admin_command_is_connected(self):
        for cmd in C.DESK_CMDS:
            self.assertTrue(await self.say(cmd, ADMIN), cmd)
        self.assertIn("أنافس", await self.say("/grow price 500 350 200 260 450 470 430", ADMIN))
        self.assertIn("بعد الإعلان", await self.say("/grow ads 12000 300 180 400 300 60", ADMIN))
        self.assertIn("الحصة", await self.say("/inspect owner ABC H1 2024-01-01 100 1000 2025-01-01 100 1200 https://example.org/a https://example.org/b", ADMIN))
        self.assertIn("رمز مصري", await self.say("/inspect annual", ADMIN))
        with mock.patch.object(diligence, "fetch", side_effect=RuntimeError):
            self.assertIn("تعذّر", await self.say("/inspect annual EFID", ADMIN))

    async def test_reverse(self):
        d = {"sym": "COMI", "name": "التجاري الدولي", "price": 60.0, "eps": 10.0, "date": "2026-12-29", "ni_g": 5.0}
        with mock.patch.object(fundcard, "compute", return_value=(d, "")):
            self.assertIn("كل سنة", await self.say("/reverse COMI", ADMIN))
        with mock.patch.object(fundcard, "compute", side_effect=OSError):
            r = await self.say("/reverse COMI", ADMIN)
            self.assertIn("جرّب بعد شوية", r)
        self.assertIn("اكتب كود", await self.say("/reverse", ADMIN))

    async def test_members_get_none_of_it_and_no_silence(self):
        for cmd in ("/desk", "/grow ads demo", "/inspect annual EFID", "/reverse COMI", "/biz", "/lab", "/biz on"):
            r = await self.say(cmd)
            for w in ("مكتب المستثمر", "مركز قرارات", "الإعلان بيكسب", "معمل المشاكل", "قوائم"):
                self.assertNotIn(w, r, cmd)
        self.assertEqual(BZ.root(self.st)["stage"], "admin")
        for d in ("iv:desk:base", "bz:home", "bz:t:ads", "bz:w:ads"):
            self.assertNotIn("مركز", await self.press(d, U), d)
        self.assertNotIn("bz:home", str((await self.say("/start"), self.bot.out)))

    async def test_nothing_in_groups(self):
        g = Chat(-5, "supergroup", title="g")
        for cmd in ("/desk", "/biz", "/grow ads demo"):
            self.bot.out.clear()
            await C.handle(self.bot, self.st, Message(1, NOW, g, from_user=User(ADMIN, "a", False), text=cmd))
            self.assertNotIn("مكتب", str(self.bot.out))
            self.assertNotIn("مركز", str(self.bot.out))
        self.assertFalse(await self.press("bz:t:ads", chat=g))

    async def test_admin_uses_a_tool_end_to_end(self):
        self.assertIn("مركز قرارات الشركات", await self.say("/biz", ADMIN))
        r = await self.press("bz:t:ads")
        self.assertIn("مثال افتراضي", r)
        await self.press("bz:w:rescue")
        for x in ("5000", "100", "60", "250", "200", "40", "10", "0", "0"):
            r = await self.say(x, ADMIN)                       # through the whole bot: a bare number isn't read as a price, phone or stock
            self.assertIn("من 10", r, x)
        self.assertIn("-2,700", await self.say("0", ADMIN))
        self.assertNotIn("5000", json.dumps(self.st["biz"]))

    async def test_a_question_in_the_middle_is_answered_as_usual(self):
        await self.press("bz:w:ads")
        self.assertIn("149", await self.say("ميكا برو بكام", ADMIN))
        self.assertNotIn(ADMIN, BZ.WAIT)

    async def test_stop_in_the_middle(self):
        await self.press("bz:w:ads")
        self.assertIn("إلغاء اشتراكك", await self.say("/stop", ADMIN))
        self.assertNotIn(ADMIN, BZ.WAIT)

    async def test_opening_is_the_admins_command_and_goes_both_ways(self):
        self.assertIn("اتفتح", await self.say("/biz on", ADMIN))
        self.assertIn("مركز قرارات", await self.say("/biz"))
        self.assertIn("مثال", await self.press("bz:t:fx", U))
        self.assertIn("سعر الدولار", await self.say("/start bz_fx"))
        self.assertNotIn("مكتب المستثمر", await self.say("/desk"))
        await self.say("/biz off", ADMIN)
        self.assertNotIn("مركز قرارات", await self.say("/biz"))
        self.assertIn("مقفول", await self.say("/bizstats", ADMIN))

    async def test_expired_and_active_pro_see_the_same_free_centre(self):
        """The centre sells nothing and changes no membership."""
        await self.say("/biz on", ADMIN)
        for days in (20, -3):
            self.paid(days=days)
            before = json.dumps([self.st["pro"], self.st["ref"], self.st.get("wa")], sort_keys=True, ensure_ascii=False)
            r = await self.press("bz:t:cash", U)
            self.assertIn("مثال", r)
            self.assertNotRegex(r, r"149|399|535")
            self.assertEqual(json.dumps([self.st["pro"], self.st["ref"], self.st.get("wa")], sort_keys=True, ensure_ascii=False), before)

    async def test_home_works_even_while_the_workshop_is_closed(self):
        await self.say("/biz on", ADMIN)
        WS.root(self.st)["stage"] = "admin"
        r = await self.press("bz:main", U)
        self.assertTrue(r)
        self.assertNotIn("لسه بنجربها", r)
        self.assertIn("ورشة السهم", await self.press("bz:main", ADMIN))

    async def test_forgetme_clears_it(self):
        await self.say("/biz on", ADMIN)
        await self.press("bz:v:ads", U, text="x")
        await self.press("bz:t:ads", U)
        self.assertIn(str(U), self.st["biz"]["u"])
        await self.say("/forgetme")
        self.assertNotIn(str(U), self.st["biz"]["u"])


if __name__ == "__main__":
    unittest.main()
