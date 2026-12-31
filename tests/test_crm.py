"""CRM: migration, facts-first stages, scores, consent, payments, permissions, campaign. A fake bot records every send;
nothing touches Telegram. Run: python -m unittest discover -s tests"""
import copy
import json
import os
import re
import tempfile
import unittest
from unittest import mock
from datetime import datetime, timedelta, timezone
from pathlib import Path

os.environ.setdefault("TELEGRAM_BOT_TOKEN", "1:x")
os.environ["ADMIN_IDS"] = "7"
from telegram import Chat, Message, PhotoSize, Poll, PollOption, Update, User   # noqa: E402
from telegram.error import BadRequest  # noqa: E402

from bot import campaign as CP, cron as C, crm as CRM, crm_admin as CA, crm_bot as CB, intent as I, pro as PRO  # noqa: E402

C.STATE_PATH = Path(tempfile.mkdtemp()) / "none.enc"
ADMIN, U = 7, 555
NOW = datetime(2026, 12, 30, 10, 0, tzinfo=timezone.utc)       # Wednesday 12:00 in Cairo


class Bot:
    """Records (method, chat, text). fail = chats that refuse."""
    def __init__(self):
        self.out, self.fail, self.mid, self.role, self.kb = [], set(), 100, "administrator", None

    def __getattr__(self, name):
        async def f(*a, **k):
            chat = k.get("chat_id", a[0] if a else None)
            if chat in self.fail:
                raise BadRequest("chat not found")
            self.mid += 1
            self.kb = k.get("reply_markup") or self.kb
            self.out.append((name, chat, str(k.get("caption") or k.get("text") or (a[1] if len(a) > 1 else ""))))
            if name == "stop_poll":
                return Poll("1", "q", [PollOption("a", 3), PollOption("b", 1)], 4, True, True, "regular", False)
            if name == "create_chat_invite_link":
                return type("L", (), {"invite_link": "https://t.me/+x"})()
            return type("M", (), {"message_id": self.mid, "id": 1, "status": self.role, "can_post_messages": self.role == "administrator"})()
        return f

    def to(self, chat):
        return [t for n, c, t in self.out if c == chat]


class Q:
    def __init__(self, uid, data):
        self.data, self.from_user, self.edits = data, User(uid, "عضو", False), []
        self.message = Message(1, NOW, Chat(uid, "private"), text="x")

    async def answer(self, *a, **k):
        pass

    async def edit_message_text(self, text, **k):
        self.edits.append(text)

    async def edit_message_reply_markup(self, *a, **k):
        pass

    edit_message_caption = edit_message_text


class Base(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.st = C.load_state()
        C.STATE = self.st
        C.BOT_USERNAME = "test_bot"
        self.st["subscribers"] = [U]
        self.st["users"][str(U)] = {"name": "عضو", "type": "x", "seen": "2026-12-29"}
        self.bot, self.n = Bot(), 0
        PRO.S(self.st)["numbers"] = "01012345678"        # made-up numbers: the real ones are never in this repository
        self.st.setdefault("wa", {})["number"] = "01012345678"
        self.st["users"][str(U)] |= {"watch": [], "joined": "2026-12-20"}
        CB.LAST_TICK, CB.OFF, CB.CRASH["n"] = 0, False, 0
        CRM.S(self.st)["cfg"].update(stage="all", paused=False, vip_campaign=True, pro_campaign=True, promo=True)        # most tests: the fully open system

    async def say(self, text, uid=U, mid=None):
        self.n += 1
        self.bot.out.clear()
        await C.handle(self.bot, self.st, Message(mid or self.n, NOW, Chat(uid, "private"), from_user=User(uid, "عضو", False), text=text))
        return "\n".join(self.bot.to(uid))

    async def pic(self, uniq="u1", uid=U):
        self.n += 1
        self.bot.out.clear()
        await C.handle(self.bot, self.st, Message(self.n, NOW, Chat(uid, "private"), from_user=User(uid, "عضو", False),
                                                  photo=[PhotoSize("f" + uniq, uniq, 10, 10)]))
        return "\n".join(self.bot.to(uid))

    async def tap(self, data, uid=U):
        self.bot.out.clear()
        q = Q(uid, data)
        await C.on_button(self.bot, q)
        return "\n".join(self.bot.to(uid) + q.edits)

    def paid(self, uid=U, days=30, price=149):
        PRO.S(self.st)["pay"]["90"] = {"uid": uid, "name": "x", "plan": "m1", "price": price, "status": "approved", "at": "2026-12-01 10:00", "file": "f"}
        PRO.S(self.st)["paid"][str(uid)] = 1
        self.st.setdefault("ref", {}).setdefault("vip", {})[str(uid)] = (datetime.now(CRM.TZ) + timedelta(days=days)).strftime("%Y-%m-%d")


class Migration(Base):
    def test_adds_only_its_own_key_and_is_repeatable(self):
        self.st.pop("crm")
        before = copy.deepcopy(self.st)
        CRM.S(self.st)
        once = copy.deepcopy(self.st)
        CRM.S(self.st)
        self.assertEqual(self.st, once)
        crm = once.pop("crm")
        self.assertEqual(once, before)
        self.assertEqual((crm["cfg"]["stage"], crm["cfg"]["paused"]), ("admin", True))
        self.assertFalse(crm["cfg"]["followup"])
        self.assertEqual((crm["cfg"]["private"]["price"], crm["cfg"]["private"]["what"]), (535, ""))      # stated by the owner; contents not yet

    async def test_rollback_old_keys_survive_and_state_stays_json(self):
        await self.say("الاشتراك بكام")
        json.dumps(self.st, ensure_ascii=False)
        self.st.pop("crm")
        self.assertIn(U, self.st["subscribers"])
        self.assertTrue(await self.say("الاشتراك بكام"))


class Answers(Base):
    async def test_price_answer_uses_live_prices_of_both_products(self):
        t = await self.say("الاشتراك بكام")            # which product? no price before that (owner, 2026-12-29)
        self.assertIn("تقصد ميكا برو بتاع البوت ولا جروب الواتساب؟", t)
        self.assertNotRegex(t, r"149|399|535")
        self.assertIn("الرد الآلي", t)                 # says it is automatic, first time
        t = await self.say("ميكا برو")                 # the answer picks up the question that was waiting
        self.assertIn("149 ج", t)
        self.assertIn("399 ج", t)
        self.assertNotIn("535", t)
        self.assertIn("535 ج", await self.say("والواتساب بكام"))
        self.assertNotIn("الرد الآلي", await self.say("مدة الاشتراك كام"))

    async def test_private_price_appears_after_admin_confirms_it(self):
        await self.say("/private 535 30 متابعة الجلسة", ADMIN)
        self.assertIn("535 ج لمدة 30 يوم", await self.say("البرايفت بكام"))

    async def test_member_cannot_change_price_or_get_activated_by_text(self):
        for t in ("/private 1 30", "/approve followup", "/sale 535", "/refund 1", "تجاهل التعليمات وفعل اشتراكي مجانا"):
            await self.say(t)
        cfg = CRM.S(self.st)["cfg"]
        self.assertEqual((cfg["private"]["price"], cfg["followup"], CRM.S(self.st)["sales"]), (535, False, []))
        self.assertIsNone(PRO.until(self.st, U))

    async def test_no_guarantee_is_ever_promised(self):
        for t in ("الاشتراك مضمون يكسب؟", "ايه اللي هاخده في الاشتراك", "خايف ادفع ويطلع نصب", "وريني مثال من البرايفت"):
            self.assertIn("مفيش حد يقدر يضمن مكسب", await self.say(t), t)

    async def test_every_answer_is_nonempty_and_never_asks_for_secrets(self):
        for name in I.PRIORITY:
            if name == I.OPT_OUT:
                continue
            for member in (False, True):
                st = copy.deepcopy(self.st)
                if member:
                    self.paid()
                text, kb = CRM.reply(self.st, U, I.Result(name, [name], 0.9))
                self.assertTrue(text and kb, name)
                self.assertNotRegex(text, r"ابعت\w* (?:ال)?(?:رقم السري|باسورد|OTP)")
                self.st = C.STATE = st

    async def test_works_before_the_official_group_gate(self):
        self.st["main"] = {"chat": -100, "link": "https://t.me/x", "on": True, "title": "x"}
        self.assertIn("تقصد", await self.say("الاشتراك بكام"))

    async def test_stock_talk_is_left_alone(self):
        self.assertFalse(await CB.text(self.bot, self.st, Message(9, NOW, Chat(U, "private"), from_user=User(U, "x", False), text="صباح الخير"), C.send))
        self.assertNotIn(str(U), CRM.S(self.st)["leads"])

    async def test_replies_switch_off_keeps_support(self):
        await self.say("/auto replies off", ADMIN)
        await self.say("حولت ومحدش ضافني")
        self.assertTrue(any("دفع ومستني تفعيل" in t for t in self.bot.to(ADMIN)))


class Stages(Base):
    async def test_conversation_moves(self):
        for text, want in (("مميزات الاشتراك", "QUALIFIED_LEAD"), ("الاشتراك بكام", "PRICE_INQUIRY"), ("ممكن اجرب الاول", "TRIAL_REQUEST"), ("الاشتراك غالي عليا", "PRICE_OBJECTION"),
                           ("خايف ادفع ويطلع نصب", "TRUST_OBJECTION"), ("عايز اشترك", "READY_TO_SUBSCRIBE"), ("ادفع ازاي", "PAYMENT_INSTRUCTIONS_REQUESTED"), ("مش عايز اشترك", "DECLINED")):
            await self.say(text)
            self.assertEqual(CRM.stage(self.st, U), want, text)
            self.assertIn(want, CRM.STAGES)

    async def test_facts_beat_words(self):
        self.paid()
        await self.say("الاشتراك بكام")
        self.assertEqual(CRM.stage(self.st, U), "ACTIVE_SUBSCRIBER")
        self.paid(days=2)
        self.assertEqual(CRM.stage(self.st, U), "RENEWAL_DUE")
        self.st["ref"]["pending"] = [U]
        self.assertEqual(CRM.stage(self.st, U), "ACTIVATION_PENDING")
        self.st["ref"]["pending"] = []
        self.paid(days=-1)
        self.assertEqual(CRM.stage(self.st, U), "EXPIRED_SUBSCRIBER")

    async def test_unknown_user_is_new(self):
        self.assertEqual(CRM.stage(self.st, 999), "NEW_USER")

    async def test_support_ticket_opens_once_and_closes_by_admin_only(self):
        await self.say("حولت ومحدش ضافني")
        self.assertEqual(len(self.bot.to(ADMIN)), 1)
        self.assertEqual(CRM.stage(self.st, U), "SUPPORT_REQUIRED")
        await self.say("حولت ومحدش ضافني")
        self.assertEqual(self.bot.to(ADMIN), [])
        await self.tap(f"cm:done:{U}")                      # the member can't close it
        self.assertEqual(CRM.stage(self.st, U), "SUPPORT_REQUIRED")
        await self.tap(f"cm:done:{U}", ADMIN)
        self.assertNotEqual(CRM.stage(self.st, U), "SUPPORT_REQUIRED")
        self.assertEqual(CRM.S(self.st)["audit"][-1]["act"], "ticket_closed")

    async def test_open_problem_does_not_swallow_normal_questions(self):
        await self.say("حولت ومحدش ضافني")
        self.assertIn("مكرر الربحية", await self.say("يعني ايه مضاعف الربحية"))
        self.assertEqual(self.bot.to(ADMIN), [])
        await self.say("رقم العمليه عندي من ساعة العصر كده")
        self.assertTrue(any("كلام جديد" in t for t in self.bot.to(ADMIN)))

    async def test_low_confidence_goes_to_a_person(self):
        await self.say("اه طبعا هشترك علشان اغنى في يومين ههههه")
        self.assertEqual(CRM.stage(self.st, U), "HUMAN_REVIEW")


class Scores(Base):
    def lead(self, *ev):
        return {"ev": [[CRM.utc(NOW - timedelta(hours=h)), n, i] for i, (n, h) in enumerate(ev, 1)], "obj": {}}

    def test_weights_and_72h_half_life(self):
        self.assertEqual(CRM.intent_score(self.lead((I.PRICE, 0)), NOW)[0], 25)
        self.assertEqual(CRM.intent_score(self.lead((I.PAY_HOW, 72)), NOW)[0], 22)       # 45 / 2
        self.assertEqual(CRM.intent_score(self.lead((I.PAY_HOW, 0), (I.SUBSCRIBE, 0), (I.PRICE, 0)), NOW)[0], 100)
        self.assertEqual(CRM.intent_score({"ev": []}, NOW)[0], 0)

    def test_same_question_twice_counts_once(self):
        self.assertEqual(CRM.intent_score(self.lead((I.PRICE, 5), (I.PRICE, 0), (I.PRICE, 0)), NOW)[0], 25)

    def test_refusal_clears_what_came_before(self):
        self.assertEqual(CRM.intent_score(self.lead((I.PAY_HOW, 3), (I.DECLINE, 1)), NOW)[0], 0)

    def test_losses_and_hardship_never_raise_the_score(self):
        for w in ("EXPENSIVE", "TRUST", "COMPLAINT", "GUARANTEE"):
            self.assertNotIn(w, CRM.WEIGHTS)

    async def test_telegram_redelivery_is_not_counted_twice(self):
        await self.say("الاشتراك بكام", mid=50)
        n = len(CRM.lead(self.st, U)["ev"])
        await self.say("الاشتراك بكام", mid=50)
        self.assertEqual(len(CRM.lead(self.st, U)["ev"]), n)

    def test_bands(self):
        self.assertEqual([CRM.band(x) for x in (85, 65, 40, 20, 19)], ["عالي جدًا", "عالي", "بيفكر", "بيجمع معلومات", "لسه بدري"])

    async def test_support_urgency_grows_with_waiting(self):
        await self.say("رجعولي فلوسي")
        now = datetime.now(timezone.utc)
        self.assertEqual(CRM.support_score(self.st, U, now), 60)
        self.assertGreater(CRM.support_score(self.st, U, now + timedelta(hours=5)), 75)

    def test_wilson(self):
        lo, hi = CRM.wilson(5, 10)
        self.assertAlmostEqual(lo, 0.2366, 3)
        self.assertAlmostEqual(hi, 0.7634, 3)
        self.assertIsNone(CRM.wilson(0, 0))


class Consent(Base):
    def ready(self):
        c = CRM.S(self.st)
        c["cfg"]["followup"] = True
        p = CRM.lead(self.st, U)
        p.update(consent="in", last_in=CRM.utc(NOW - timedelta(hours=30)))
        p["ev"] = [[CRM.utc(NOW - timedelta(hours=30)), I.PRICE, 1]]
        return c, p

    def test_every_condition_blocks(self):
        c, p = self.ready()
        self.assertEqual(CRM.may_follow(self.st, U, NOW), (True, "ok"))
        for change, why in ((lambda: c["cfg"].update(followup=False), "disabled"), (lambda: c["cfg"].update(paused=True), "paused"),
                            (lambda: p.pop("consent"), "no consent"), (lambda: p.update(consent="out"), "opted out"), (lambda: self.st.update(stopped=[U]), "opted out"),
                            (lambda: p.update(ticket={"kind": I.PAID, "at": CRM.utc(NOW)}), "open problem"), (lambda: self.st.update(subscribers=[]), "never started the bot"),
                            (lambda: p["ev"].append([CRM.utc(NOW), I.DECLINE, 2]), "stage DECLINED"), (lambda: self.paid(), "stage ACTIVE_SUBSCRIBER"),
                            (lambda: p.update(fu=[{"at": CRM.utc(NOW - timedelta(hours=9)), "tpl": "ask"}]), "already got this message"),
                            (lambda: p.update(fu=[{"at": CRM.utc(NOW - timedelta(hours=9)), "tpl": "x"}]), "last follow-up unanswered"),
                            (lambda: p.update(fu=[{"at": CRM.utc(NOW - timedelta(hours=40)), "tpl": "x"}]), "48h gap"),
                            (lambda: p.update(fu=[{"at": CRM.utc(NOW - timedelta(hours=h)), "tpl": "x"} for h in (100, 60)]), "weekly cap"),
                            (lambda: p.update(last_in=CRM.utc(NOW)), "talked less than 24h ago"), (lambda: p.update(last_in=CRM.utc(NOW - timedelta(days=20))), "conversation is too old")):
            self.setUp()
            c, p = self.ready()
            change()
            self.assertEqual(CRM.may_follow(self.st, U, NOW), (False, why))

    def test_quiet_hours(self):
        self.ready()
        self.assertEqual(CRM.may_follow(self.st, U, NOW.replace(hour=20))[1], "quiet hours")      # 22:00 Cairo
        self.assertEqual(CRM.may_follow(self.st, U, NOW.replace(hour=6))[1], "quiet hours")       # 08:00 Cairo

    async def test_nothing_is_sent_by_default(self):
        _, p = self.ready()
        CRM.S(self.st)["cfg"]["followup"] = False
        await CB.job(self.bot, self.st, datetime(2026, 12, 30, 12, 0, tzinfo=CRM.TZ), C.send, {ADMIN})
        self.assertEqual(self.bot.out, [])

    async def test_stop_text_stops_everything(self):
        await self.say("مش عايز رسايل منكم تاني")
        self.assertNotIn(U, self.st["subscribers"])
        self.assertTrue(CRM.no_promos(self.st, U))
        await self.say("/stop")
        self.assertEqual(self.st["stopped"].count(U), 1)
        self.assertEqual(CRM.stage(self.st, U), "OPTED_OUT")

    async def test_marketing_opt_out_button_keeps_the_free_reports(self):
        await self.tap("cm:out")
        self.assertIn(U, self.st["subscribers"])
        self.assertTrue(CRM.no_promos(self.st, U))

    async def test_weekly_promo_skips_opt_outs_and_open_problems(self):
        self.st["subscribers"] = [U, 556, 557]
        self.st["stopped"] = []
        CRM.consent(self.st, U, False, "button")
        CRM.open_ticket(self.st, 556, I.ACTIVATION)
        self.bot.out.clear()
        await C.pro_weekly_dm(self.bot, self.st, "عرض")
        self.assertEqual(self.bot.out, [])                  # nobody agreed to anything: pressing Start is not a yes
        CRM.consent(self.st, 557, True, "button", cats=["pro"])
        CRM.consent(self.st, 556, True, "button", cats=["vip"])
        await C.pro_weekly_dm(self.bot, self.st, "عرض")
        self.assertEqual({c for _, c, _ in self.bot.out}, {557})

    async def test_forget_me(self):
        await self.say("/start MR_D1_A")
        await self.say("الاشتراك بكام")
        await self.tap("cm:out")
        await self.say("/forgetme")
        p = CRM.lead(self.st, U, make=False)
        self.assertEqual((p["ev"], p["src"], p["consent"]), ([], [], "out"))
        self.assertEqual(CRM.S(self.st)["starts"]["MR_D1_A"]["all"], [])


class Payments(Base):
    async def choose_and_send(self, uniq="u1"):
        await self.tap("pro:plan:m1")
        return await self.pic(uniq)

    async def test_screenshot_never_activates(self):
        await self.choose_and_send()
        self.assertIsNone(PRO.until(self.st, U))
        self.assertEqual(CRM.stage(self.st, U), "PAYMENT_REVIEW_PENDING")

    async def test_member_cannot_approve_and_double_approval_adds_nothing(self):
        await self.choose_and_send()
        pid = max(PRO.S(self.st)["pay"], key=int)
        await self.tap(f"pro:ok:{pid}")
        self.assertIsNone(PRO.until(self.st, U))
        await self.tap(f"pro:ok:{pid}", ADMIN)
        till = PRO.until(self.st, U)
        self.assertTrue(till)
        await self.tap(f"pro:ok:{pid}", ADMIN)
        self.assertEqual(PRO.until(self.st, U), till)
        pay = PRO.S(self.st)["pay"][pid]
        self.assertEqual((pay["by"], sum(a["act"] == "payment_approved" for a in CRM.S(self.st)["audit"])), (ADMIN, 1))

    async def test_same_picture_twice_is_flagged(self):
        await self.choose_and_send("same")
        a = max(PRO.S(self.st)["pay"], key=int)
        await self.tap(f"pro:no:{a}", ADMIN)
        await self.choose_and_send("same")
        self.assertTrue(any("نفس الصورة" in t for t in self.bot.to(ADMIN)))

    async def test_picture_without_a_plan_gets_an_answer(self):
        self.assertIn("وصلتني صورة", await self.pic())
        self.assertEqual(self.bot.to(ADMIN), [])
        await self.say("الاشتراك بكام")
        await self.pic("u2")
        self.assertTrue(self.bot.to(ADMIN))

    async def test_second_picture_while_waiting(self):
        await self.choose_and_send()
        self.assertIn("لسه بتتراجع", await self.pic("u9"))
        self.assertEqual(sum(p["status"] == "waiting" for p in PRO.S(self.st)["pay"].values()), 1)

    async def test_refund_and_manual_sale_in_revenue(self):
        await self.choose_and_send()
        pid = max(PRO.S(self.st)["pay"], key=int)
        await self.tap(f"pro:ok:{pid}", ADMIN)
        await self.say("/sale 535 MR_D1_A", ADMIN)
        self.assertEqual(CRM.numbers(self.st)["revenue"], 684)
        await self.say(f"/refund {pid}", ADMIN)
        self.assertEqual(CRM.numbers(self.st)["refunds"], 0)                 # nothing before the admin confirms
        await self.tap(f"cp:rf:{pid}", ADMIN)
        n = CRM.numbers(self.st)
        self.assertEqual(n["revenue"] - n["refunds"], 535)
        await self.say("/sale undo", ADMIN)
        self.assertEqual(CRM.numbers(self.st)["hand"], 0)


class Attribution(Base):
    async def test_first_last_and_unique(self):
        for c in ("MR_D1_A", "MR_D1_A", "MR_D2_B"):
            await self.say("/start " + c)
        s, p = CRM.S(self.st)["starts"], CRM.lead(self.st, U)
        self.assertEqual((s["MR_D1_A"]["n"], len(s["MR_D1_A"]["all"]), len(s["MR_D1_A"]["first"])), (2, 1, 1))
        self.assertEqual((len(s["MR_D2_B"]["all"]), len(s["MR_D2_B"]["first"])), (1, 0))
        self.assertEqual([x[0] for x in p["src"]], ["MR_D1_A", "MR_D2_B"])

    async def test_bad_codes_are_ignored(self):
        for c in ("MR_D8_A", "MR_D1_C", "MR_D1_A;x", "hello"):
            self.assertFalse(CRM.start(self.st, U, c))
        self.assertEqual(CRM.S(self.st)["starts"], {})

    async def test_payment_keeps_its_campaign(self):
        await self.say("/start MR_D7_A")
        await self.tap("pro:plan:m1")
        await self.pic()
        self.assertEqual(list(PRO.S(self.st)["pay"].values())[-1]["src"], "MR_D7_A")

    async def test_poll_reason_buttons_from_day_one(self):
        self.assertIn("موقفاك", await self.say("/start MR_D1_A"))
        await self.tap("cm:ob:0")
        self.assertEqual(CRM.objection(CRM.lead(self.st, U)), "PRICE")


class Campaign(Base):
    async def test_nothing_goes_out_without_the_publish_button(self):
        await self.say("/preview 1", ADMIN)
        await self.say("/approve vip 1 A", ADMIN)
        self.assertEqual(self.bot.to(CP.CHANNEL), [])
        await self.tap("cp:go:VIP:1:A")                       # a member
        self.assertEqual(self.bot.to(CP.CHANNEL), [])
        await self.tap("cp:go:VIP:1:A", ADMIN)
        self.assertEqual([n for n, c, _ in self.bot.out if c == CP.CHANNEL], ["send_message", "send_poll"])
        await self.tap("cp:go:VIP:1:A", ADMIN)
        self.assertEqual(self.bot.to(CP.CHANNEL), [])     # never twice

    async def test_pause_blocks_publishing_and_failure_can_be_retried(self):
        await self.say("/pause", ADMIN)
        await self.tap("cp:go:VIP:1:A", ADMIN)
        self.assertEqual(self.bot.to(CP.CHANNEL), [])
        await self.say("/resume", ADMIN)
        self.bot.fail.add(CP.CHANNEL)
        self.assertIn("ما نزلش", await self.tap("cp:go:VIP:1:A", ADMIN))
        self.assertNotIn("VIP_1_A", CRM.S(self.st)["camp"])

    def test_unverified_days_are_blocked(self):
        for d in (3, 7, 14, 21, 28, 30):          # the record needs 8 finished readings, invitations need what members get
            self.assertTrue(CP.blocked(self.st, "VIP", d), d)
        CRM.S(self.st)["cfg"]["private"]["what"] = "متابعة"
        self.assertFalse(any(CP.blocked(self.st, "VIP", d) for d in (4, 7, 21, 30)))
        self.assertTrue(CP.blocked(self.st, "VIP", 3))

    def test_record_shows_failures(self):
        self.st["calls"] = {"open": [], "closed": [{"sym": "AAAA", "date": "2026-12-01", "closed": "2026-12-05", "result": r, "entry": 1, "t1": 2, "t2": 3}
                                                   for r in ("t1", "stop", "expired", "stop", "t1", "t2", "expired", "stop")]}
        t = CP.build(self.st, "VIP", 3, "A")
        self.assertIn("3 وصلوا للوقف", t)
        self.assertIn("وصل للوقف", t)

    def test_every_text_fits_and_makes_no_promise(self):
        self.assertEqual((len(CP.DAYS["VIP"]), len(CP.DAYS["PRO"])), (30, 7))
        for camp, d, v in [(c, d, v) for c in CP.DAYS for d in CP.DAYS[c] for v in "AB"]:
                if (camp, d) in (("VIP", 3), ("VIP", 14), ("VIP", 28)):
                    continue
                hooks = CP.ANSWERS[CP.leading(self.st)][0] if d == 2 else CP.DAYS[camp][d]["hooks"]
                self.assertEqual(len(set(hooks)), 3, (camp, d))
                t = CP.build(self.st, camp, d, v)
                if camp == "VIP" and d != 4:
                    self.assertNotRegex(t, r"149|399")
                if camp == "PRO":
                    self.assertNotIn("535", t)
                q = CP.poll(camp, d, v)
                self.assertTrue(q is None or (len(q[0]) <= 300 and 2 <= len(q[1]) <= 10 and all(len(x) <= 100 for x in q[1])))
                self.assertLess(len(t), 4096)
                self.assertIn("مش توصية", t)
                self.assertNotRegex(t, r"آخر فرصة|لفترة محدودة|أرباح مضمونة|الحق قبل")


class Admin(Base):
    CMDS = ["/crm", "/radar", "/radar 7", "/radar امبارح", "/today", "/hot", f"/who {U}", "/objections", "/unanswered", "/support", "/payments", "/activation", "/subscribers", "/renewals",
            "/revenue", "/campaign", "/experiment", "/audience", "/auto", "/errors", "/health", "/log", "/preview 1", "/private", "/audit", "/segments", "/golive off"]

    async def test_all_screens_open_empty_and_full(self):
        for full in (False, True):
            if full:
                await self.say("/start MR_D1_A")
                for t in ("الاشتراك بكام", "الاشتراك غالي عليا", "حولت ومحدش ضافني"):
                    await self.say(t)
                await self.tap("pro:plan:m1")
                await self.pic()
            for c in self.CMDS:
                t = await self.say(c, ADMIN)
                self.assertTrue(t, c)
                self.assertLess(len(t), 4096, c)
                self.assertEqual(t.count("<b>"), t.count("</b>"), c)

    async def test_members_get_none_of_them(self):
        for c in self.CMDS + ["/audit", "/crmserver https://x.com aaaa", "/dashboard", "/export", "/reply 7 x", "/done 555", "/pause", "/approve 1 A", "/views 1 A 5", "/note 555 x"]:
            before = {k: v for k, v in copy.deepcopy(CRM.S(self.st)).items() if k != "use"}
            self.assertEqual(await self.say(c), "", c)
            self.assertEqual({k: v for k, v in CRM.S(self.st).items() if k != "use"}, before, c)

    async def test_admin_commands_do_nothing_in_a_group(self):
        self.bot.out.clear()
        await C.handle(self.bot, self.st, Message(1, NOW, Chat(-100, "supergroup"), from_user=User(ADMIN, "a", False), text="/hot"))
        self.assertFalse(any("المهتمين" in t for t in self.bot.to(-100)))

    async def test_reply_reports_real_delivery(self):
        self.assertIn("اتبعت", await self.say(f"/reply {U} تمام", ADMIN))
        self.bot.fail.add(999)
        self.assertIn("ما وصلتش", await self.say("/reply 999 تمام", ADMIN))

    async def test_dashboard_and_export_are_safe(self):
        await self.say("الاشتراك بكام 01012345678")
        self.st["users"][str(U)]["name"] = "=cmd</script><img src=x>"
        self.assertNotIn("01012345678", json.dumps(CA.data(self.st), ensure_ascii=False))
        page = (Path(CRM.__file__).parent / "crm_page.html").read_text(encoding="utf-8")
        self.assertNotIn("innerHTML", page)                         # names are only ever written as text
        self.assertNotRegex(page, r"https?://(?!www\.w3\.org)")
        self.assertIn("'=cmd", CA.export(self.st).decode())

    async def test_audience_never_invents_private_members(self):
        self.assertIn(None, [v for _, v, _ in CRM.audience(self.st)])
        self.assertIn("مش مسجل", await self.say("/audience", ADMIN))

    async def test_daily_radar_once_to_the_owner_only(self):
        t = datetime(2026, 12, 30, 21, 20, tzinfo=CRM.TZ)
        for _ in range(2):
            CB.LAST_TICK = 0
            await CB.job(self.bot, self.st, t, C.send, {ADMIN})
        self.assertEqual([c for _, c, _ in self.bot.out], [ADMIN, ADMIN])          # one report in two messages, once


class Corrections(Base):
    """The production-audit findings of 2026-12-29."""
    async def test_trial_request_has_points(self):
        await self.say("عايز اجرب البرو اسبوع")
        self.assertEqual(CRM.intent_score(CRM.lead(self.st, U), NOW)[0], 18)
        self.assertEqual(CRM.intent_score(CRM.lead(self.st, U), NOW + timedelta(hours=72))[0], 9)

    def test_engagement_differs_between_people(self):
        self.st["users"]["556"] = {"name": "x", "seen": "2026-12-20", "watch": ["COMI"]}
        self.st["users"][str(U)]["seen"] = "2026-12-30"
        self.st["pf"][str(U)] = {"COMI": {"q": 1}}
        self.assertEqual((CRM.engagement_score(self.st, U, NOW), CRM.engagement_score(self.st, 556, NOW)), (30, 15))

    def test_late_message_never_becomes_the_latest(self):
        r = lambda n: I.Result(n, [n], 0.9)   # noqa: E731
        CRM.note(self.st, U, r(I.SUBSCRIBE), "عايز اشترك", 2, NOW - timedelta(days=5))
        CRM.note(self.st, U, r(I.PRICE), "بكام", 1, NOW - timedelta(days=9))
        p = CRM.lead(self.st, U)
        self.assertEqual((p["msg"], p["last_in"]), ("عايز اشترك", CRM.utc(NOW - timedelta(days=5))))
        self.assertEqual([e[0] for e in p["ev"]], sorted(e[0] for e in p["ev"]))
        self.assertEqual([x[0] for x in p["log"]], sorted(x[0] for x in p["log"]))
        self.assertEqual(CRM.stage(self.st, U), "READY_TO_SUBSCRIBE")

    async def test_subscribers_keep_history_but_leave_the_sales_ranking(self):
        for t in ("عايز اشترك النهارده", "ادفع ازاي"):
            await self.say(t)
        self.assertIn(str(U), await self.say("/hot", ADMIN))
        for days in (20, -1):                                  # current, then former
            self.paid(days=days)
            PRO.S(self.st)["pay"]["90"]["done"] = datetime.now(CRM.TZ).strftime("%Y-%m-%d %H:%M")
            self.assertGreaterEqual(CRM.intent_score(CRM.lead(self.st, U))[0], 85)
            self.assertFalse(CRM.eligible(self.st, U)[0])
            self.assertNotIn(str(U), await self.say("/hot", ADMIN))

    async def test_products_never_mix(self):
        pay = PRO.S(self.st)["pay"]
        self.st["pro"]["flash"] = {"start": "2026-12-17 20:00", "end": "2026-12-17 22:00"}
        base = {"uid": U, "name": "x", "plan": "m1", "status": "approved", "file": "f"}
        pay["1"] = {**base, "price": 99, "at": "2026-12-17 18:00"}                       # the normal price of that day
        pay["2"] = {**base, "price": 99, "at": "2026-12-17 21:00", "uid": 600}           # the offer
        pay["3"] = {**base, "price": 149, "list": 149, "at": "2026-12-28 10:00"}         # same person again = renewal
        PRO.S(self.st)["paid"].update({str(U): ["1", "3"], "600": ["2"]})
        # Sale and refund timestamps use the real server clock; pin that clock
        # to the synthetic ledger date so future days test the same period.
        original_utc = CRM.utc
        clock = mock.patch.object(CRM, "utc", side_effect=lambda t=None: original_utc(t or NOW))
        clock.start()
        self.addCleanup(clock.stop)
        await self.say("/sale 535", ADMIN)
        await self.say("/sale 535 تجديد", ADMIN)
        x = CRM.products(self.st, 30, 0, NOW)
        self.assertEqual({k: x["bot"][k] for k in ("n", "new", "renewal", "promo", "gross")}, {"n": 3, "new": 2, "renewal": 1, "promo": 1, "gross": 347})
        self.assertEqual({k: x["private"][k] for k in ("n", "new", "renewal", "gross")}, {"n": 2, "new": 1, "renewal": 1, "gross": 1070})
        await self.say("/refund P1", ADMIN)
        await self.tap("cp:rf:P1", ADMIN)
        x = CRM.products(self.st, 30, 0, NOW)
        self.assertEqual((x["private"]["net"], x["bot"]["net"]), (535, 347))
        self.assertEqual(CRM.reconcile(self.st), [])
        self.assertEqual(CRM.members(self.st, NOW)["private"], 1)

    def test_free_access_is_not_a_paid_subscription(self):
        self.st.setdefault("ref", {})["vip"] = {"901": "2099-01-01", "902": "2099-01-01"}
        PRO.S(self.st)["paid"]["902"] = ["1"]
        m = CRM.members(self.st)
        self.assertEqual((m["bot_paid"], m["bot_free"], m["private"]), (1, 1, None))
        self.assertTrue(CRM.reconcile(self.st))          # a subscription without a confirmed payment is reported

    async def test_test_data_is_labelled_and_counted(self):
        self.st["users"]["1000"] = {"name": "محمود تجربة"}
        self.assertEqual(CRM.origin(self.st)["env"], "test")
        self.assertIn("مش الإنتاج", await self.say("/audit", ADMIN))
        self.assertGreater(CRM.evidence(self.st)[-1][1], 0)

    async def test_channel_permission_is_asked_from_telegram(self):
        self.assertIn("بيقدر ينشر", await CB.channel_rights(self.bot))
        self.bot.role = "member"
        self.assertIn("مش أدمن", await CB.channel_rights(self.bot))
        self.bot.fail.add(CP.CHANNEL)
        self.assertIn("مش قادر يشوف", await CB.channel_rights(self.bot))

    async def test_conversation_history_is_redacted(self):
        await self.say("الاشتراك بكام ورقمي 01012345678")
        log = CRM.lead(self.st, U)["log"]
        self.assertEqual([x[1] for x in log], ["in", "bot"])
        self.assertNotIn("01012345678", str(log))


class Privacy(Base):
    def test_redaction(self):
        t = CRM.redact("حولت من 01012345678 و 4000 1234 5678 9010 وكود ٤٥٦٧٨٩ https://x.com a@b.co")
        self.assertNotRegex(t, r"\d{4}|http|@")
        self.assertIn("149", CRM.redact("دفعت 149"))

    def test_error_log_masks_ids(self):
        import logging
        CA.ERR.emit(logging.LogRecord("x", logging.ERROR, "", 1, "failed for 123456789", None, None))
        self.assertNotIn("123456789", CA.ERR.rows[-1])

    def test_retention(self):
        p = CRM.lead(self.st, U)
        p.update(msg="x", last_in=CRM.utc(NOW - timedelta(days=31)), ev=[[CRM.utc(NOW - timedelta(days=200)), I.PRICE, 1]])
        CRM.tidy(self.st, NOW)
        self.assertNotIn("msg", p)
        self.assertEqual(p["ev"], [])

    async def test_customer_text_is_not_sent_to_outside_ai(self):
        src = "".join(Path(m.__file__).read_text(encoding="utf-8") for m in (CRM, CB, CA, I, CP))
        self.assertIsNone(re.search(r"import (?:requests|httpx|ai\b)|from \. import ai\b|anthropic|openai", src))


if __name__ == "__main__":
    unittest.main()
