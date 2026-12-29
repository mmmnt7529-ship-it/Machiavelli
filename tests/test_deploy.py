"""First start on live-like data: backup, untouched records, admin-only stage, the safety switch, and every labelled
conversation through the whole bot."""
import copy
import hashlib
import json
import os
from pathlib import Path
from unittest import mock

from tests import conversations, conversations2, conversations3, conversations4
from tests.test_crm import ADMIN, Base, C, CB, CRM, I, NOW, PRO, U
from bot import analysis, campaign as CP, crm_deploy as CD, crm_link as CL


def old_state(n=2143):
    """The shape of the data before this version, with invented people."""
    return {"offset": 5, "subscribers": list(range(500000, 500000 + n)), "last_report": "", "admins": [9], "channels": [-1001], "last_engage": "",
            "users": {str(i): {"name": "x", "type": "t", "seen": "2026-12-29"} for i in range(500000, 500000 + n)}, "alerts": [{"uid": 500001, "sym": "COMI", "price": 90}],
            "pf": {"500001": {"COMI": {"q": 5, "p": 80}}}, "moved": {}, "hits": {}, "stopped": [500900000],
            "ref": {"vip": {"500001": "2099-01-01", "500002": "2099-01-01"}, "pending": []},
            "pro": {"pay": {"1": {"uid": 500001, "name": "x", "plan": "m1", "price": 149, "status": "approved", "at": "2026-12-20 10:00", "file": "f"},
                            "2": {"uid": 500003, "name": "x", "plan": "m1", "price": 149, "status": "waiting", "at": "2026-12-28 10:00", "file": "f"}}, "seq": 2, "paid": {"500001": ["1"]}, "want": {}},
            "unknown": [{"t": "الاشتراك بكام", "n": 4, "d": "2026-12-20", "near": False}, {"t": "كلام مش مفهوم", "n": 1, "d": "2026-12-20", "near": False}]}


class Deploy(Base):
    def setUp(self):
        super().setUp()
        self.old = old_state()
        self.path = C.STATE_PATH.with_name("state.enc")
        self.path.with_name(CD.NAME).unlink(missing_ok=True)
        self.path.write_bytes(C._fernet().encrypt(json.dumps(self.old).encode()))
        with mock.patch.object(C, "STATE_PATH", self.path):
            self.st = C.STATE = C.load_state()

    def start(self, decrypt=None):
        return CD.prepare(self.st, self.path, decrypt or (lambda b: json.loads(C._fernet().decrypt(b))), C.migrate)

    def test_upgrade_makes_its_own_backup_and_keeps_the_first(self):
        where = mock.patch.object(C, "STATE_PATH", self.path)
        where.start()
        self.addCleanup(where.stop)
        self.start()
        c = CRM.S(self.st)
        c.update(ver="crm-1")
        c["cfg"]["private"] = {"price": 535, "days": 30, "what": "", "ok": False}          # as it is in the version before
        CRM.note(self.st, 5, CB.I.Result("PRICE", ["PRICE"], 1.0))
        C.save_state(self.st)
        raw, first = self.path.read_bytes(), self.path.with_name(CD.NAME).read_bytes()
        self.st = C.load_state()
        before = CD.digest(self.st)
        r = self.start()
        self.assertEqual((r["backup"], r["same"], r["why"], CB.OFF, CD.digest(self.st)), (True, True, "", False, before))
        self.assertEqual((self.path.with_name(CD.NEXT).read_bytes(), self.path.with_name(CD.NAME).read_bytes()), (raw, first))
        self.assertIn("5", CRM.S(self.st)["leads"])
        self.assertTrue(CRM.S(self.st)["cfg"]["private"]["ok"] and CRM.S(self.st)["cfg"]["paused"])
        self.path.write_bytes(b"newer")                                                      # a later start never rewrites that backup
        self.start()
        self.assertEqual(self.path.with_name(CD.NEXT).read_bytes(), raw)

    def test_a_backup_that_does_not_match_switches_it_off(self):
        where = mock.patch.object(C, "STATE_PATH", self.path)
        where.start()
        self.addCleanup(where.stop)
        self.start()
        CRM.S(self.st)["ver"] = "crm-1"
        C.save_state(self.st)
        self.st["subscribers"].append(987654)
        self.start()
        self.assertTrue(CB.OFF)
        self.assertIn("crm", self.st)

    def test_backup_is_exact_and_every_old_record_is_untouched(self):
        before = copy.deepcopy(self.st)
        r = self.start()
        self.assertEqual((r["first"], r["backup"], r["same"], r["subs"], CB.OFF), (True, True, True, 2143, False))
        for k, v in before.items():                      # every old value is there, equal; only empty defaults may be added inside
            now = self.st[k]
            self.assertEqual({x: now[x] for x in v} if isinstance(v, dict) else now, v, k)
            self.assertFalse(any(now[x] for x in set(now) - set(v)) if isinstance(v, dict) else False, k)
        b = CRM.S(self.st)["backup"]
        raw = self.path.with_name(CD.NAME).read_bytes()
        self.assertEqual((b["subs"], b["sha256"]), (2143, hashlib.sha256(raw).hexdigest()))
        self.assertEqual(json.loads(C._fernet().decrypt(raw)), self.old)
        m = CRM.members(self.st)
        self.assertEqual((m["bot_paid"], m["bot_free"], m["private"]), (1, 1, None))

    def test_second_start_keeps_the_first_backup(self):
        self.start()
        raw = self.path.with_name(CD.NAME).read_bytes()
        self.path.write_bytes(C._fernet().encrypt(json.dumps({**self.old, "offset": 9}).encode()))
        self.assertFalse(self.start()["first"])
        self.assertEqual(self.path.with_name(CD.NAME).read_bytes(), raw)

    async def test_bad_backup_keeps_the_new_system_off_and_the_bot_alive(self):
        for bad in (lambda b: {**self.old, "subscribers": [1]}, lambda b: 1 / 0):
            before = copy.deepcopy(self.st)
            self.start(bad)
            self.assertTrue(CB.OFF)
            self.assertEqual(self.st, before)
        self.assertTrue(await self.say("الاشتراك بكام"))                     # still answers, the old way
        CRM.S(self.st)                                                       # even if something recreated it meanwhile
        self.old["offset"] = 77                                              # the bot went on working meanwhile
        self.path.write_bytes(C._fernet().encrypt(json.dumps({**self.old, "crm": self.st["crm"]}).encode()))
        with mock.patch.object(C, "STATE_PATH", self.path):
            self.st = C.STATE = C.load_state()
        self.assertTrue(self.start()["first"])                               # the next run backs up before switching on
        self.assertFalse(CB.OFF)
        self.assertFalse(CL.push(self.st, {7}))

    async def test_a_failing_report_line_never_stops_the_bot(self):
        with mock.patch.object(CRM, "evidence", side_effect=RuntimeError("x")):
            self.assertEqual(self.start()["why"], "")
        self.assertTrue(await self.say("الاشتراك بكام"))

    async def test_runs_with_no_dashboard_server(self):
        self.start()
        with mock.patch("requests.post", side_effect=AssertionError("no server is configured")):
            self.assertFalse(CL.push(self.st, {7}))
        self.assertIn("لوحة ميكافيلي", await self.say("/dashboard", ADMIN))

    async def test_members_see_the_old_bot_until_golive(self):
        self.start()
        self.assertNotIn("149", await self.say("الاشتراك بكام"))
        self.assertEqual(CRM.stage(self.st, U), "PRICE_INQUIRY")              # but it is counted
        await self.say("دفعت ومحدش ضافني")
        self.assertTrue(any("محتاج رد" in t for t in self.bot.to(ADMIN)))     # and the admin hears about problems
        self.assertEqual(await self.pic(), "")
        self.assertFalse(analysis.SUBS_BUTTON)
        self.assertIn("تقصد", await self.say("الاشتراك بكام", ADMIN))          # the admin already sees the new one
        await self.say("/golive")                                            # a member can't
        self.assertEqual(CRM.S(self.st)["cfg"]["stage"], "admin")
        await self.say("/golive", ADMIN)
        self.assertTrue(analysis.SUBS_BUTTON)
        self.assertIn("تقصد", await self.say("الاشتراك بكام"))
        await self.say("/golive off", ADMIN)
        self.assertNotIn("149", await self.say("الاشتراك بكام"))

    async def test_marketing_is_off_after_deployment(self):
        self.start()
        cfg = CRM.S(self.st)["cfg"]
        self.assertEqual((cfg["paused"], cfg["followup"], cfg["promo"], cfg["pro_campaign"], cfg["vip_campaign"]), (True,) + (False,) * 4)
        await self.say("/golive", ADMIN)
        self.assertTrue(cfg["paused"])
        self.assertIn("مسودة", await self.say("/preview 1", ADMIN))
        await self.tap("cp:go:VIP:1:A", ADMIN)
        self.assertEqual(self.bot.to(CP.CHANNEL), [])
        due = mock.Mock(return_value=("عرض", True))
        self.st["pro"].update(flash={"start": "2026-12-26 13:00", "end": "2026-12-26 16:00", "over_sent": True, "pins": {}}, upgrade_sent="x", upgrade_groups="x", host_call="x")
        with mock.patch.object(PRO, "weekly_due", due), mock.patch.object(PRO, "campaign_due", due), mock.patch.object(C, "pro_flash", mock.AsyncMock()), mock.patch.object(C, "WORLD_LAST", 9e9):
            self.bot.out.clear()
            await C.pro_world_job(self.bot, self.st, NOW.astimezone(CRM.TZ))
        due.assert_not_called()
        self.assertEqual(self.bot.out, [])

    async def test_three_crashes_switch_it_off(self):
        self.start()
        CRM.S(self.st)["cfg"]["stage"] = "all"
        with mock.patch.object(CRM, "note", side_effect=RuntimeError("x")):
            for _ in range(3):
                self.assertTrue(await self.say("الاشتراك بكام"))              # the old answer, never silence
        self.assertTrue(CB.OFF)
        self.assertTrue(any("قفل نفسه" in t for t in self.bot.to(ADMIN)))

    async def test_owner_gets_the_report_once(self):
        r = self.start()
        for sha in ("aaaaaaa", "bbbbbbb"):                  # every run has another commit id
            os.environ["GITHUB_SHA"] = sha
            self.addCleanup(os.environ.pop, "GITHUB_SHA", None)
            await CD.tell_owner(self.bot, self.st, r, {ADMIN}, C.send)
        t = self.bot.to(ADMIN)
        self.assertEqual((len(t), {c for _, c, _ in self.bot.out if c != "@"} - {ADMIN, None, CP.CHANNEL}), (6, set()))
        self.assertIn("2,143 ← 2,143", t[0])
        self.assertTrue(all(len(x) < 4096 for x in t))

    def test_audience_separates_missing_from_zero(self):
        self.start()
        a = {n: v for n, v, _ in CRM.audience(self.st)}
        self.assertEqual(a["بيوصلهم رسايل"], 2143)
        self.assertEqual(a["تحويلات محتاجة قرار"], 1)
        self.assertEqual(a["أسئلة قديمة عن الاشتراك ما اتردش عليها"], 4)
        self.assertEqual(a["وافقوا على التسويق"], 0)
        for k in ("نشطين آخر 24 ساعة", "أعضاء جروب واتساب المسجلين", "قفلوا البوت"):
            self.assertIsNone(a[k])

    def test_deploy_log_has_no_private_numbers(self):
        with self.assertLogs("crm-deploy", "INFO") as l:
            self.start()
        self.assertNotIn("500001", str(l.output))
        self.assertIn("subscribers=2143->2143 test_records=0", l.output[0])


class Qualification(Base):
    async def test_the_six_requested_buttons(self):
        with mock.patch.object(CB, "show", mock.AsyncMock()) as sh:
            await self.tap("cm:home")
            labels = [b.text for row in sh.call_args.args[3].inline_keyboard for b in row]
        for want in ("جروب واتساب الخاص", "مميزات الاشتراك", "شوف طريقة المتابعة", "الفرق بين البوت والجروب", "الاشتراك بـ 535 جنيه", "التواصل مع الإدارة", "العروض", "إعدادات الرسايل", "القايمة الرئيسية"):
            self.assertTrue(any(want in x for x in labels), want)

    async def test_private_product_is_not_offered_until_complete(self):
        t = await self.tap("cm:prv")                                         # price stated by the owner; the contents aren't, and it says so
        self.assertIn("535", t)
        self.assertIn("اسألهم بيتابعوا إيه", t)
        await self.say("/private 535 30 متابعة وقت الجلسة", ADMIN)
        t = await self.tap("cm:prv")
        self.assertIn("535 ج لمدة 30 يوم", t)
        self.assertIn("منفصل عن ميكا برو", t)

    async def test_offers_are_true(self):
        self.assertIn("مفيش خصم شغال", await self.tap("cm:offers"))

    async def test_consent_needs_an_explicit_yes(self):
        t = await self.tap("cm:ask")
        self.assertIn("شغالة زي ما هي", t)
        self.assertIsNone(CRM.lead(self.st, U).get("consent"))
        await self.tap("cm:in")
        p = CRM.lead(self.st, U)
        self.assertEqual((p["consent"], p["chist"][-1][1:]), ("in", ["in", "button"]))
        await self.tap("cm:out")
        self.assertEqual(CRM.lead(self.st, U)["consent"], "out")

    async def test_need_question_is_optional_and_segments_count_only_consent(self):
        await self.tap("cm:need")
        self.assertNotIn("need", CRM.lead(self.st, U))
        await self.tap("cm:n:live")
        await self.say("الاشتراك بكام")
        seg = {n: (a, b) for n, a, b in CRM.segments(self.st)}
        self.assertEqual((seg["قال: بتابع وقت الجلسة"], seg["سألوا عن السعر"]), ((1, 0), (1, 0)))
        await self.tap("cm:in")
        self.assertEqual({n: (a, b) for n, a, b in CRM.segments(self.st)}["سألوا عن السعر"], (1, 1))


class WholeBot(Base):
    async def test_every_subscription_conversation_gets_one_safe_answer(self):
        """The labelled subscription messages (300+), each from a new person, through the real message handler."""
        n, bad = 0, []
        for m in (conversations, conversations2, conversations3, conversations4):
            for t, f, want in m.SET:
                res = I.classify(t, {"sales": "s" in f, "member": "m" in f})
                if not want or not (res.primary or res.review):
                    continue
                n += 1
                uid = 700000 + n
                if "s" in f:
                    CRM.note(self.st, uid, I.Result(I.PRICE, [I.PRICE], 0.9))
                if "m" in f:
                    self.st.setdefault("ref", {}).setdefault("vip", {})[str(uid)] = "2099-01-01"
                got = await self.say(t, uid)
                others = {c for _, c, _ in self.bot.out} - {uid, ADMIN}
                if not got or others or "كله مجاني" in got or uid in self.st["ref"].get("vip", {}) or (want == I.OPT_OUT and uid in self.st["subscribers"]):
                    bad.append((t, got[:60], others))
        self.assertGreaterEqual(n, 300)
        self.assertEqual(bad, [])
        self.assertEqual(PRO.S(self.st)["pay"], {})


del Base        # its tests belong to test_crm
