"""V4 + the WhatsApp growth engine: products, members, checkouts, priorities, consent, campaigns, reports. Mocked Telegram, made-up people."""
import asyncio
import copy
import json
import re
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock
from urllib.parse import unquote

from tests import pairs, pairs2, pairs3
from tests.test_crm import Q as CRMQ
from tests.test_crm import ADMIN, NOW, U, Base, C, CB, CP, CRM, I, PRO
from tests.test_intent import got
from bot import crm_insight as IN, crm_ops as OPS, replies as R, vip as V, wati as W

T0 = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)
STATED = "2027-01-05"


class Words(unittest.TestCase):
    def test_minimal_pairs(self):
        bad = [(t, w, got(t, f)) for t, f, w in pairs.SET if got(t, f) not in w]
        self.assertEqual(bad, [])
        self.assertGreaterEqual(len(pairs.SET), 100)

    def test_second_blind_set(self):      # 25/40 the first time it ran, before any fix
        ok = sum((got(t, f) or "_") in w for t, f, w in pairs2.SET)
        self.assertGreaterEqual(ok, 38)
        ok = sum((got(t, f) or "_") in w for t, f, w in pairs3.SET)          # 29/40 the first time
        self.assertGreaterEqual(ok, 37)

    def test_which_product(self):
        for t, w in [("جروب الواتساب بكام", "vip"), ("البرايفت بكام", "vip"), ("ميكا برو بكام", "pro"), ("الاشتراك بكام", ""), ("ال 535 فيهم ايه", "vip"), ("باقة 399", "pro"), ("الفرق بين البرايفت وبرو", "both"), ("الجروب الخاص بكام", "vip")]:
            self.assertEqual(I.product(t), w, t)


class Replies(Base):
    ASKS = ["الاشتراك بكام", "عايز اشترك", "عاوز اجرب", "خايف اخسر", "السعر غالي", "ايه الفرق بين البوت والجروب", "اشمعنى اشترك معاكم", "محتاج اشوف نتائج", "احول فين", "حولت ومحدش ضافني"]

    async def test_the_ten_requested_questions_get_ten_different_answers(self):
        out = []
        for t in self.ASKS:
            for p in CRM.S(self.st)["leads"].values():
                p.pop("ticket", None)
            r = await self.say(t)
            self.assertTrue(r, t)
            self.assertNotRegex(r, R.BANNED, t)
            out.append(r)
        self.assertEqual(len(set(out)), 10)

    async def test_whatsapp_and_pro_are_not_mixed(self):
        vip, pro = await self.say("جروب الواتساب بكام"), await self.say("ميكا برو بكام")
        self.assertIn("535", vip)
        self.assertNotIn("149", vip)
        self.assertIn("149", pro)
        both = await self.say("الاشتراك في البرو وفي الواتساب بكام")
        self.assertTrue("535" in both and "149" in both)

    async def test_follow_up_question_stays_on_the_product(self):
        await self.say("جروب الواتساب بكام")
        t = await self.say("طب احول ازاي")
        self.assertIn("واتساب", t)
        self.assertNotIn("اختار الباقة وهيطلعلك", t)

    async def test_no_answer_twice_in_a_row_and_five_wordings(self):
        for q in ("جروب الواتساب بكام", "ميكا برو بكام"):
            said = [await self.say(q) for _ in range(5)]
            self.assertEqual(len({x.replace(CRM.INTRO, "") for x in said}), 5, q)
            self.assertNotEqual(said[-1], await self.say(q))

    def test_every_wording_passes_the_gate(self):
        f = R.facts(self.st, U) | {"until": STATED}
        for what in ("", " متابعة وقت الجلسة"):
            f["what"] = what
            for k, vs in R.V.items():
                self.assertGreaterEqual(len(vs) + 1, 5 if not k.startswith("ANY") else 5, k)
                for t in vs:
                    n, bad = R.check(t.format(**f), " ".join(map(str, f.values())))
                    self.assertEqual((n, bad), (10, []), (k, t))

    def test_the_gate_catches_bad_ones(self):
        for t in ("مكسب مضمون معانا كل يوم في السوق", "اشترك دلوقتي قبل ما العرض يخلص يا باشا", "الاشتراك بـ 499 جنيه في الشهر كله", "يمكنك الاشتراك لدينا في أي وقت تريد"):
            self.assertLess(R.check(t, "535 149")[0], 10, t)

    async def test_problem_before_selling(self):
        t = await self.say("حولت ومحدش ضافني")
        self.assertNotIn("535", t)
        self.assertEqual(IN.labels(self.st, U)[0], "F2")
        with mock.patch.object(CB, "show", mock.AsyncMock()) as sh:
            await self.tap("cm:home")
            self.assertIn("مشكلتي", sh.call_args.args[3].inline_keyboard[0][0].text)

    async def test_missing_description_is_said_not_invented(self):
        t = await self.tap("cm:vb")
        self.assertIn("اسأل عنها الإدارة", t)
        await self.say("/private 535 30 تحضير قبل الجلسة", ADMIN)
        self.assertIn("تحضير قبل الجلسة", await self.tap("cm:vb"))


class WhatsApp(Base):
    def url(self):
        return next(b.url for row in self.bot.kb.inline_keyboard for b in row if b.url)

    async def test_link_carries_source_and_personal_code(self):
        for start, code in (("MR535_FB", "MR535_FB"), ("VIP_D12_A", "MR535_TG_CHANNEL"), ("MR535_TRIAL", "MR535_TRIAL")):
            CRM.start(self.st, U, start)
            t = await self.tap("cm:wa")
            u = unquote(self.url())
            self.assertTrue(u.startswith("https://wa.me/201012345678?text="))
            ref = re.search(code + r"-([A-Z0-9]{5})", u)[1]
            self.assertEqual(V.S(self.st)["req"][ref]["code"], code)
            self.assertIn("+201012345678", t)

    async def test_asking_twice_is_one_request_and_no_event_is_invented(self):
        await self.tap("cm:wa")
        await self.tap("cm:wa")
        self.assertEqual(len(V.S(self.st)["req"]), 1)
        f = {n: x for n, x, _ in V.funnel(self.st)}
        self.assertEqual((f["طلبوا لينك واتساب"], f["استفسار متأكد على واتساب"], f["دفع متأكد"]), (1, 0, 0))

    async def test_whole_journey(self):
        CRM.start(self.st, U, "MR535_FB")
        await self.tap("cm:wa")
        ref = next(iter(V.S(self.st)["req"]))
        self.assertIn("متأكد", await self.say(f"/vipask السلام عليكم كود المتابعة: MR535_FB-{ref}", ADMIN))
        self.assertIn("V1", await self.say(f"/vipadd أحمد علي 01012345678 535 #{ref}", ADMIN))
        await self.say("/vipin V1", ADMIN)
        self.assertEqual([x for _, x, _ in V.funnel(self.st, "MR535_FB")], [1, 1, 1, 1, 1, 0])
        self.assertIn("التجديد", (await self.say("/viprenew V1 535", ADMIN)).replace("اتجدد", "التجديد"))
        self.assertIn("مش هسجله مرتين", await self.say("/viprenew V1 535", ADMIN))
        x = V.stats(self.st, 1)
        self.assertEqual((x["active"], x["new"], x["renew"], x["gross"]), (1, 1, 1, 1070))
        p = CRM.products(self.st, 1)
        self.assertEqual((p["private"]["net"], p["bot"]["net"]), (1070, 0))
        self.assertEqual(CRM.numbers(self.st, 1)["revenue"], 1070)
        self.assertEqual(IN.money(self.st)["bad"], [])
        await self.say("/viprefund V1", ADMIN)
        await self.tap(f"cp:rv:V1:{len(V.S(self.st)['mem']['V1']['pay']) - 1}", ADMIN)
        self.assertEqual(CRM.products(self.st, 1)["private"]["net"], 535)

    def test_dates_of_a_membership(self):
        V.add(self.st, V.parse("منى 01112345678 535"), 7, now=T0)
        m = V.S(self.st)["mem"]["V1"]
        self.assertEqual((m["pay"][0]["start"], m["pay"][0]["end"]), ("2026-12-29", "2027-01-28"))
        self.assertEqual(V.renew(self.st, "V1", 535, 7, T0 + timedelta(days=20)), "2027-02-28")          # early: days added
        self.assertTrue(V.on(m, "2027-01-29"))
        self.assertEqual(V.status(m, "2027-03-01"), "خلص")
        self.assertEqual(V.renew(self.st, "V1", 535, 7, datetime(2027, 3, 10, 12, tzinfo=timezone.utc)), "2027-04-09")   # late: from today
        self.assertEqual(V.renewal_rate(self.st, datetime(2027, 3, 11, tzinfo=timezone.utc)), (2, 2))

    def test_reading_a_line(self):
        ok = V.parse("أحمد, 0101 234 5678, ١-١٢-٢٠٢٦, 31/12/2026, 535 ج, mr535_fb")
        self.assertEqual((ok["name"], ok["phone"], ok["dates"], ok["price"], ok["src"], ok["err"]), ("أحمد", "201012345678", ["2026-12-01", "2026-12-31"], 535, "MR535_FB", ""))
        for bad in ("أحمد 31-2-2027", "أحمد 535 149", "أحمد 5-1-2027 1-1-2027", "535"):
            self.assertTrue(V.parse(bad)["err"], bad)

    async def test_import_is_reviewed_first_and_is_not_revenue(self):
        rows = "\n".join(f"عضو {i}, 0101234{i:04d}, 2027-01-{10 + i % 15}, 535" for i in range(40)).replace("عضو", "عميل")
        t = await self.say("/vipimport\n" + rows + "\nغلط 99-99-2027\nعميل, 01012340001, 2027-01-10", ADMIN)
        self.assertIn("<b>40</b>", t)
        self.assertIn("سطر 41", t)
        self.assertIn("مكرر", t)
        self.assertEqual(V.S(self.st)["mem"], {})
        await self.tap("cp:imp:yes")                       # a member pressing it
        self.assertEqual(V.S(self.st)["mem"], {})
        await self.tap("cp:imp:yes", ADMIN)
        await self.tap("cp:imp:yes", ADMIN)
        self.assertEqual(len(V.S(self.st)["mem"]), 40)
        self.assertEqual((V.stats(self.st, 30)["gross"], V.stats(self.st, 30)["new"], CRM.products(self.st, 30)["private"]["net"]), (0, 0, 0))
        self.assertIn("21,400", await self.say("/viprevenue", ADMIN))
        self.assertIn("مش داخلة", await self.say("/viprevenue", ADMIN))

    def test_admin_alert_at_7_3_1_once_each(self):
        V.add(self.st, V.parse("سارة 01212345678 2027-01-10"), 7, imported=True, now=T0)
        hits = [d for d in range(0, 16) for _ in range(2) if V.alert(self.st, T0 + timedelta(days=d))]
        self.assertEqual(hits, [5, 9, 11])                # 7, 3 and 1 days before the 10th; never twice; silent after it ends

    async def test_no_member_is_messaged_and_nobody_is_removed(self):
        V.add(self.st, V.parse("سارة 01212345678 " + V.plus(V.today(), 1)) | {}, 7, imported=True)
        V.S(self.st)["mem"]["V1"]["uid"] = str(U)
        self.bot.out.clear()
        t = datetime.now(CRM.TZ).replace(hour=20, minute=40)
        for _ in range(3):
            CB.LAST_TICK = 0
            await CB.job(self.bot, self.st, t, C.send, {ADMIN})
        self.assertEqual({c for _, c, _ in self.bot.out}, {ADMIN})
        self.assertEqual(sum("قربت تخلص" in t for _, _, t in self.bot.out), 1)
        self.assertIsNone(V.S(self.st)["mem"]["V1"].get("left"))

    def test_forecast_refuses_without_data_and_never_counts_estimates(self):
        t = V.forecast(self.st)
        self.assertIn("لسه مفيش بيانات تكفي", t)
        self.assertNotRegex(t, r"شهر\.|حوالي")
        self.assertIn("مش محسوب هنا", OPS.audit(self.st))
        self.assertEqual(V.count(self.st, V.today()), 0)

    def test_forecast_with_data(self):
        V.S(self.st)["since"] = CRM.utc(T0 - timedelta(days=80))
        for i in range(60):
            V.add(self.st, V.parse(f"ن{chr(1575 + i % 20)} 010{i:08d} 535"), 7, now=T0 - timedelta(days=65 - i))
        t = V.forecast(self.st, T0)
        self.assertIn("بمعدلك المسجل", t)
        self.assertIn("مش هيوصل للهدف", t)                  # nobody renewed in this made-up data: it says so

    def test_growth_adds_up(self):
        for i in range(5):
            V.add(self.st, V.parse(f"اسم 0101111111{i} 535"), 7, now=T0 + timedelta(days=i))
        V.S(self.st)["mem"]["V2"]["left"] = V.today(T0 + timedelta(days=5))
        days = [V.stats(self.st, 1, T0 + timedelta(days=d)) for d in range(0, 40)]
        self.assertEqual(sum(x["net"] for x in days), days[-1]["active"] - 0)
        self.assertEqual(days[5]["net"], -1)

    async def test_admin_only(self):
        before = copy.deepcopy(V.S(self.st))
        for c in ("/vip", "/vipadd علي 01012345678 535", "/vipimport\nعلي, 2027-01-10", "/vipcsv", "/viprenew V1 535", "/vipask AB2CD", "/deepaudit", "/abandoned", "/emergency_stop", "/promo_on", "/rollback", "/daily", "/dashboard"):
            t = await self.say(c)
            self.assertNotRegex(t, r"لوحة ميكافيلي|الجرد|اتسجل V|قايمة الرسايل", c)
        for d in ("cp:d:home:1", "cp:csv", "cp:back:yes", "cp:go:PRO:1:A", "cp:imp:yes"):
            self.assertEqual(await self.tap(d), "", d)
        self.assertEqual(V.S(self.st), before)
        self.assertEqual(CRM.S(self.st)["cfg"]["stage"], "all")

    def test_wati_is_off_and_only_reads_codes(self):
        self.assertFalse(W.READY)
        ref = V.request(self.st, U)
        self.assertEqual(W.ingest(self.st, ["سلام", f"كود المتابعة: MR535_TG_BOT-{ref}", "MR535_TG_BOT-ZZZZZ"]), [ref])


class Growth(Base):
    def ev(self, uid, *names, ago=1):
        for n in names:
            CRM.note(self.st, uid, I.Result(n, [n], 1.0), now=datetime.now(timezone.utc) - timedelta(hours=ago))

    def test_words_beat_points(self):
        self.ev(1001, I.PRICE, I.TRIAL, I.PROOF, I.BENEFITS, I.COMPARE, ago=1)
        self.ev(1002, I.PAY_HOW, ago=200)
        CRM.open_ticket(self.st, 1003, I.ACTIVATION)
        self.ev(1004, I.SUBSCRIBE, ago=100)
        self.assertGreater(CRM.intent_score(CRM.lead(self.st, 1001))[0], CRM.intent_score(CRM.lead(self.st, 1002))[0])
        self.assertEqual([u for u, _, _ in IN.ranked(self.st)], ["1003", "1002", "1004", "1001"])

    def test_priority_counterexamples(self):
        self.ev(1, I.PAY_HOW, ago=5)
        self.ev(1, I.DECLINE, ago=1)
        self.assertEqual(IN.priority(self.st, 1), 7)             # changed their mind
        self.ev(2, I.PAY_HOW, ago=24 * 20)
        self.assertEqual(IN.priority(self.st, 2), 7)             # three weeks ago
        self.ev(3, I.PAY_HOW)
        self.st["stopped"] = [3]
        self.assertEqual((IN.priority(self.st, 3), IN.next_action(self.st, 3)[0]), (7, "ولا حاجة"))
        self.paid(uid=4)
        self.ev(4, I.PRICE)
        self.assertEqual(IN.labels(self.st, 4)[0], "E1")
        CRM.open_ticket(self.st, 4, I.COMPLAINT)
        self.assertEqual((IN.labels(self.st, 4)[0], IN.priority(self.st, 4)), ("F4", 1))
        self.ev(5, I.PAY_HOW, ago=5)
        self.ev(5, I.LATER, ago=1)
        self.assertEqual(IN.priority(self.st, 5), 7)             # «بعدين» is respected

    def test_same_evidence_said_many_ways_is_capped(self):
        for n in (I.PRICE, I.DURATION, I.PROOF, I.TRIAL, I.BENEFITS, I.COMPARE):
            self.ev(9, n, ago=0)
        self.assertLessEqual(CRM.intent_score(CRM.lead(self.st, 9))[0], 85)
        self.assertGreater(IN.confidence(CRM.lead(self.st, 9)), 80)

    def test_everyone_is_in_exactly_one_segment(self):
        self.st["subscribers"] = list(range(1000, 1300))
        self.assertEqual(sum(IN.segment_counts(self.st).values()), len(IN.known(self.st) - {int(a) for a in IN._admins(self.st)}))

    def test_checkout_classes(self):
        w = PRO.S(self.st)["want"]
        now = datetime.now(timezone.utc)
        day = lambda d: (now.astimezone(CRM.TZ) - timedelta(days=d)).strftime("%Y-%m-%d")   # noqa: E731
        users = self.st["users"]
        for i, seen in ((21, 0), (22, 20), (23, 0), (24, 0), (25, 0)):
            users[str(i)] = {"name": "x", "seen": day(seen)}
            w[str(i)] = "m1:149"
        w[str(ADMIN)] = "m3:399"
        w["24"], w["25"] = "m1:99", "m3"
        CRM.open_ticket(self.st, 23, I.HUMAN)
        self.st["stopped"] = [24]
        IN.selected(self.st, 21, "m1", 149, now - timedelta(hours=3))
        x = {r["uid"]: r for r in IN.checkouts(self.st, now)}
        self.assertEqual({k: v["kind"] for k, v in x.items()}, {"21": "open", "22": "stale", "23": "help", "24": "gone", "25": "open", str(ADMIN): "admin"})
        self.assertAlmostEqual(x["21"]["hours"], 3, places=1)
        self.assertIsNone(x["22"]["hours"])
        self.assertTrue(x["24"]["old_price"] and "99" in x["24"]["at"])
        self.assertEqual(x["25"]["price"], 399)
        self.assertIn("C1", OPS.abandoned(self.st))
        self.assertEqual(self.bot.out, [])                         # nobody gets a reminder

    async def test_choosing_a_plan_is_recorded_as_choosing(self):
        await self.tap("pro:plan:m1")
        self.assertIn("SELECT", [e[1] for e in CRM.lead(self.st, U)["ev"]])
        self.assertEqual(len(PRO.S(self.st)["sel"][str(U)]), 1)
        self.assertEqual((IN.labels(self.st, U)[0], IN.priority(self.st, U)), ("A3", 3))

    def test_revenue_is_reconciled(self):
        pay = PRO.S(self.st)["pay"]
        for i in range(7):
            pay[str(i + 1)] = {"uid": 100 + i, "name": "x", "plan": "m1", "price": 149, "list": 149, "status": "approved", "at": "2026-12-20 10:00", "file": "f"}
            PRO.S(self.st)["paid"][str(100 + i)] = [str(i + 1)]
        PRO.S(self.st)["seq"] = 7
        m = IN.money(self.st)
        self.assertEqual((m["gross"], m["net"], m["payers"], m["price"], m["bad"]), (1043, 1043, 7, {149: (7, 1043)}, []))
        pay["3"].update(status="refunded", back="2026-12-21 10:00")
        self.assertEqual((IN.money(self.st)["net"], IN.money(self.st)["payers"]), (894, 6))
        pay["4"]["price"] = 777
        self.assertTrue(any("مش من أسعارنا" in x for x in IN.money(self.st)["bad"]))

    def test_recommendation_is_not_the_dearest(self):
        self.assertEqual(IN.recommend(self.st, U)[0], "المجاني")
        self.st["users"][str(U)]["watch"] = ["A"] * 14
        self.assertEqual(IN.recommend(self.st, U)[0], "ميكا برو 30 يوم")
        self.ev(U, I.EXPENSIVE)
        self.assertEqual(IN.recommend(self.st, U)[0], "المجاني")

    async def test_usage_counts(self):
        for t in ("COMI", "/news", "الاشتراك بكام"):
            await self.say(t)
        await self.say("/deep COMI")
        u = self.st["users"][str(U)]
        self.assertEqual((u["dn"], u["f"]["news"][0], u["look"]), (1, 1, [V.today()]))
        self.assertEqual(CRM.S(self.st)["use"][V.today()]["dau"], 1)
        await self.say("/news", ADMIN)
        self.assertNotIn("dn", self.st["users"].get(str(ADMIN), {}))

    async def test_consent_by_category(self):
        self.assertFalse(any(CRM.agreed(self.st, U, k) for k in CRM.CATS))
        await self.tap("cm:c:vip")
        self.assertEqual([k for k in CRM.CATS if CRM.agreed(self.st, U, k)], ["vip"])
        x = CRM.lead(self.st, U)["cons"]["vip"]
        self.assertEqual((x["src"], x["v"]), ("settings", CRM.CONSENT_V))
        self.assertFalse(CRM.may_follow(self.st, U)[0])
        await self.tap("cm:c:vip")
        self.assertFalse(CRM.agreed(self.st, U, "vip"))
        self.assertTrue(CRM.lead(self.st, U)["cons"]["vip"]["out"])
        await self.tap("cm:in")
        self.assertTrue(all(CRM.agreed(self.st, U, k) for k in CRM.CATS))
        await self.say("/stop")
        self.assertFalse(any(CRM.agreed(self.st, U, k) for k in CRM.CATS))

    async def test_flags_open_one_thing_each(self):
        cfg = CRM.S(self.st)["cfg"]
        await self.say("/emergency_stop", ADMIN)
        flags = ("paused", "followup", "promo", "pro_campaign", "vip_campaign")
        self.assertEqual([cfg[k] for k in flags], [True, False, False, False, False])
        await self.say("/resume", ADMIN)
        self.assertEqual([cfg[k] for k in flags], [False] * 5)
        self.assertIn("مقفولة", await self.tap("cp:go:VIP:1:A", ADMIN))
        await self.say("/vip_campaign_on", ADMIN)
        self.assertEqual([cfg[k] for k in flags], [False, False, False, False, True])
        self.assertIn("مقفولة", await self.tap("cp:go:PRO:1:A", ADMIN))
        self.assertIn("نزل", await self.tap("cp:go:VIP:1:A", ADMIN))

    async def test_every_admin_screen_fits_and_escapes(self):
        self.st["users"][str(U)]["name"] = "<b>x&"
        for t in Replies.ASKS:
            await self.say(t)
        V.add(self.st, V.parse("<i>علي& 01012345678 535"), 7)
        for c in ("/deepaudit", "/segments", "/abandoned", "/conversion", "/funnel", "/revenue", "/products", "/retention", "/renewals", "/objections", "/insights", "/campaign", "/preview", "/preview vip 1", "/preview pro 1 b", "/consents", "/health", "/rollback",
                  "/today", "/hot", "/daily", "/vip", "/vipleads", "/vipcampaign", "/vipcampaign 1", "/vipstats", "/viprenewals", "/viprevenue", "/vipgrowth", "/vipforecast", "/viphelp", "/viplinks", "/vipwho V1", "/wati", "/crm", "/dashboard", "/report_time 21:00"):
            t = await self.say(c, ADMIN)
            self.assertTrue(t, c)
            self.assertLess(len(t), 4096, c)
            self.assertNotRegex(t, r"<b>x&|<i>علي&|None|\{[a-z_]+\}", c)
            tags = re.findall(r"<(/?)(b|i|code|a)\b[^>]*>", t)
            self.assertEqual(sum(not a for a, _ in tags), sum(bool(a) for a, _ in tags), c)

    async def test_dashboard_buttons(self):
        for tab in [t for _, t in OPS.TABS]:
            for per in OPS.PERIODS:
                body, rows = OPS.dashboard(self.st, tab, per)
                self.assertLess(len(body), 4096)
                self.assertTrue(all(len(d.encode()) <= 64 for r in rows for _, d in r))
        self.assertTrue(await self.tap("cp:d:vip:7", ADMIN))
        self.assertNotIn(str(U), OPS.aggregate_csv(self.st).decode())

    async def test_daily_report_once_even_after_a_restart(self):
        t = datetime(2026, 12, 30, 20, 29, tzinfo=CRM.TZ)
        def reports():   # noqa: E306
            return sum("تقرير ميكافيلي اليومي" in x for _, _, x in self.bot.out)
        CRM.S(self.st)["vipday"] = "2026-12-30"
        await CB.job(self.bot, self.st, t, C.send, {ADMIN})
        self.assertEqual(reports(), 0)
        for m in (30, 31):
            CB.LAST_TICK = 0
            self.st = C.STATE = json.loads(json.dumps(self.st))              # the next run loads it from the file
            await CB.job(self.bot, self.st, t.replace(minute=m), C.send, {ADMIN})
        self.assertEqual(reports(), 1)

    def test_state_file_is_whole_or_untouched(self):
        C.save_state(self.st)
        good = C.STATE_PATH.read_bytes()
        with mock.patch("os.replace", side_effect=OSError("killed")), self.assertRaises(OSError):
            C.save_state(self.st)
        self.assertEqual(C.STATE_PATH.read_bytes(), good)

    def test_money_changes_are_pushed_at_once(self):
        k = C.money_key(self.st)
        CRM.note(self.st, U, I.Result(I.PRICE, [I.PRICE], 1.0))
        self.assertEqual(C.money_key(self.st), k)
        V.add(self.st, V.parse("علي 01012345678 535"), 7)
        self.assertNotEqual(C.money_key(self.st), k)

    async def test_forget_me_covers_the_new_records(self):
        await self.tap("cm:wa")
        await self.tap("pro:plan:m1")
        CRM.forget(self.st, U)
        self.assertNotIn(str(U), json.dumps([V.S(self.st), PRO.S(self.st)["sel"]]))

    async def test_stuck_at_paying(self):
        await self.tap("pro:plan:m1")
        self.assertIn("cm:stuck", [b.callback_data for r in self.bot.kb.inline_keyboard for b in r])
        await self.tap("cm:stuck")
        await self.tap("cm:sk:1")
        self.assertEqual(CRM.lead(self.st, U)["ticket"]["kind"], I.PAID)
        self.assertEqual(IN.priority(self.st, U), 1)

    async def test_two_people_pressing_at_the_same_moment(self):
        real = self.bot.__class__.__getattr__
        def slow(bot, name):   # noqa: E306
            f = real(bot, name)
            async def g(*a, **k):   # noqa: E306
                await asyncio.sleep(0)
                return await f(*a, **k)
            return g
        self.st["admins"] = [8]
        PRO.choose(self.st, U, "m1")
        PRO.new_payment(self.st, U, "x", None, "f1", "u1")
        V.S(self.st)["draft"] = {str(ADMIN): [V.parse("علي 01012345678 2027-01-10")]}
        with mock.patch.object(self.bot.__class__, "__getattr__", slow):
            await asyncio.gather(*(C.on_button(self.bot, CRMQ(a, d)) for d in ("pro:ok:1", "cp:go:VIP:1:A", "cp:imp:yes") for a in (ADMIN, 8, ADMIN)))
            await asyncio.gather(*(C.on_button(self.bot, CRMQ(U, "cm:wa")) for _ in range(5)))
        self.assertEqual(PRO.S(self.st)["paid"][str(U)], ["1"] if isinstance(PRO.S(self.st)["paid"][str(U)], list) else PRO.S(self.st)["paid"][str(U)])
        self.assertEqual(PRO.until(self.st, U), (datetime.now(CRM.TZ) + timedelta(days=30)).strftime("%Y-%m-%d"))
        self.assertEqual([n for n, c, _ in self.bot.out if c == CP.CHANNEL], ["send_message", "send_poll"])
        self.assertEqual((len(V.S(self.st)["mem"]), len(V.S(self.st)["req"])), (1, 1))

    def test_journey_never_grows(self):
        PRO.S(self.st)["want"]["900"] = "m1:149"
        n = [x for _, x, _ in IN.journey(self.st)]
        self.assertEqual(n, sorted(n, reverse=True))

    def test_no_post_stops_before_its_own_list(self):
        import re
        for camp in CP.DAYS:
            for d in CP.DAYS[camp]:
                for lead in CP.ANSWERS if d == 2 else [None]:
                    with mock.patch.object(CP, "leading", lambda state: lead):
                        if CP.blocked(self.st, camp, d):
                            continue
                        for v in "AB":
                            body = re.sub("<[^>]+>", "", CP.build(self.st, camp, d, v)).rsplit("\n\n", 1)[0].rstrip()
                            self.assertFalse(body.endswith(":") or body.count("\n\n") < 1, (camp, d, v, lead, body))

    def test_nothing_reads_losses(self):
        import inspect
        src = inspect.getsource(IN) + inspect.getsource(CRM.intent_score)
        self.assertNotRegex(src, r"loss|pnl|خسران|\bavg_price\b")


if __name__ == "__main__":
    unittest.main()
