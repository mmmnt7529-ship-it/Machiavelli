"""Offline synthetic regression of the reported contest-card defect."""
import asyncio
import copy
from datetime import datetime
from types import SimpleNamespace
from unittest import TestCase, mock
from bot import challenge as CH, challenge_prices as CP
from tests.test_mika_ui_safety import actual

PICKS = ["KABO", "CLHO", "JUFO", "LCSW", "ELEC"]
DAY = "2026-12-30"
PREV = "2026-12-29"
EARLY = "2026-12-28"

def player(day=PREV, elec=1.04, kabo=9.29):
    return dict(name="synthetic", joined=day+" 09:00", base_day=day, picks=PICKS,
                base=dict(zip(PICKS, [kabo, 10., 10., 10., elec])),
                last=dict(zip(PICKS, [9.35, 10.07, 10.22, 9.82, 1.04])))

def state(*players):
    return {"challenge": {"players": {str(i+1): p for i,p in enumerate(players)},
                          "scored": DAY, "prices": {s: [DAY, v] for s,v in zip(PICKS,[9.35,10.07,10.22,9.82,1.04])}}}

class VerifiedHistory(TestCase):
    def test_source_math(self):
        self.assertAlmostEqual(float(CP.REFERENCE), .8865829493207263)
        self.assertAlmostEqual((1.04 / float(CP.REFERENCE)-1)*100, 17.3043087, places=5)
        self.assertIsNone(CP.known_close("ELEC", "2026-12-31"))
        self.assertIsNone(CP.known_close("OTHER", DAY))

    def test_card_and_rank_corrected_for_every_eligible_player(self):
        s = state(player(), player(EARLY, 1.053, 8.79))
        self.assertEqual(CH.repair_verified_history(s), 2)
        first = CH.card_data(s, 1)
        second = CH.card_data(s, 2)
        self.assertAlmostEqual(first["pick_pcts"]["ELEC"], 17.3043087, places=5)
        self.assertAlmostEqual(first["pick_pcts"]["KABO"], (9.35/9.29-1)*100)
        self.assertAlmostEqual(second["pick_pcts"]["KABO"], (9.35/8.79-1)*100)
        self.assertEqual(second["rank"], 1)
        self.assertEqual(first["rank"], 2)
        self.assertAlmostEqual(first["value"], 100000 + 200 * sum(first["pick_pcts"].values()))
        before = copy.deepcopy(s)
        self.assertEqual(CH.repair_verified_history(s), 0)
        self.assertEqual(s, before)

    def test_no_retroactive_gain_for_ex_date_entry(self):
        p = player(DAY, 1.04, 9.35)
        p["base"] = dict(p["last"])
        s = state(p)
        self.assertEqual(CH.repair_verified_history(s), 0)
        self.assertEqual(CH.card_data(s, 1)["status"], "day1")
        self.assertEqual(CH.value(p), 100000)

    def test_later_action_is_not_overwritten(self):
        p = player()
        s = state(p)
        s["challenge"]["actions"] = [{"sym":"ELEC","day":"2027-01-05","factor":0.5}]
        self.assertEqual(CH.repair_verified_history(s), 0)
        self.assertEqual(p["base"]["ELEC"], 1.04)

    def test_stale_player_last_refused_then_rebuilt(self):
        p = player()
        s = state(p)
        p["last"]["CLHO"] = 10.0
        self.assertIsNone(CH.card_data(s, 1))
        CH.repair_verified_history(s)
        self.assertAlmostEqual(CH.card_data(s, 1)["pick_pcts"]["CLHO"], .7)
        self.assertEqual(p["last"]["CLHO"], 10.07)

    def test_misdated_and_partial_entries_recover_even_if_marked_checked(self):
        p = player()
        p["base_day"] = DAY
        p["entry_checked"] = PREV
        s = state(p)
        self.assertEqual(CH.late_entries(s, DAY), {PREV:set(PICKS)})
        before = copy.deepcopy(p)
        self.assertEqual(CH.backfill(s, {PREV: {"ELEC": .8866}}), [])
        self.assertEqual(p, before)
        back = {PREV:dict(zip(PICKS,[9.29,10,10,10,float(CP.REFERENCE)]))}
        self.assertEqual(CH.backfill(s, back), ["1"])
        self.assertEqual(p["base_day"], PREV)
        self.assertEqual(p["last"]["ELEC"], 1.04)
        self.assertEqual(CH.late_entries(s, DAY), {})
        self.assertAlmostEqual(CH.card_data(s, 1)["pick_pcts"]["ELEC"],17.3043087,places=5)

    def test_day_one_not_ranked_on_missing_or_invalid_price(self):
        p = player(DAY)
        p["base"] = dict(p["last"])
        p["base"]["ELEC"] = float("nan")
        s = state(p)
        self.assertIsNone(CH.card_data(s,1))
        self.assertIn(DAY, CH.late_entries(s,DAY,inclusive=True))

    def test_session_boundary_preserved(self):
        self.assertEqual(CH.base_day_for(datetime(2026,12,29,14,29)), PREV)
        self.assertEqual(CH.base_day_for(datetime(2026,12,29,14,30)), DAY)

    def test_corporate_action_before_backfilled_entry_no_double_scale(self):
        p = player(PREV,1.56)
        p["base"] = {}
        s = state(p)
        c = s["challenge"]
        c["scored"] = PREV
        c["prices"] = {x:[PREV, v] for x,v in zip(PICKS,[9.29,10,10,10,1.56])}
        CH.apply_closes(s, DAY, dict(zip(PICKS,[9.35,10.07,10.22,9.82,1.04])),
                        {"ELEC":float(CP.REFERENCE)})
        CH.backfill(s,{PREV:dict(zip(PICKS,[9.29,10,10,10,float(CP.REFERENCE)]))})
        CH.repair_verified_history(s)
        self.assertAlmostEqual(p["base"]["ELEC"],float(CP.REFERENCE))

    def test_historical_recovery_without_wrap_and_no_messages(self):
        p = player()
        p["base"] = {}
        s = state(p)
        s["last_wrap"] = DAY
        jobs = []
        e = actual("bot/cron.py", {"challenge_job"}, {
            "__package__":"bot","Bot":object,"CH_BUSY":False,"asyncio":asyncio,
            "time":SimpleNamespace(time=lambda:2000),
            "log":mock.Mock(),"background":lambda job: jobs.append(job),
            "close_on":lambda sym, day: {"ELEC":float(CP.REFERENCE),"KABO":9.29}.get(sym,10.),
        })
        async def run():
            await e["challenge_job"](None,s,"2026-12-31","09:00",3)
            self.assertEqual(len(jobs),1)
            await jobs.pop()
        asyncio.run(run())
        self.assertAlmostEqual(CH.card_data(s,1)["pick_pcts"]["ELEC"],17.3043087,places=5)
        self.assertFalse(e["CH_BUSY"])

class CompleteRoster(TestCase):
    def test_seven_of_ten_all_visible_with_reason_and_rank(self):
        # Seven confirmed portfolios, plus three distinct unranked situations.
        ranked = [dict(player(), name=f"ranked-{i}") for i in range(7)]
        waiting = dict(player("2026-12-31"), name="waiting-player", base={}, last={})
        day1 = dict(player(DAY), name="day-one-player")
        day1["base"] = dict(day1["last"])
        review = dict(player(PREV), name="review-player", base={}, last={})
        s = state(*ranked, waiting, day1, review)
        CH.repair_verified_history(s)
        text, page, pages = CH.board_page(s)
        self.assertEqual((page, pages), (0, 1))
        self.assertIn("7 محفظة في الترتيب من 10 لاعب", text)
        self.assertIn("مستنيين الدخول: 1 · أول إغلاق: 1 · محتاجين تحقق: 1", text)
        self.assertIn("الترتيب مؤقت", text)
        for i in range(7):
            self.assertEqual(text.count(f"ranked-{i}:"), 1)
        self.assertIn("waiting-player: مستني إغلاق الدخول", text)
        self.assertIn("day-one-player: أول إغلاق", text)
        self.assertIn("review-player: سعر دخول", text)
        self.assertIsNone(CH.card_data(s, 10))  # historical missing entry cannot be displayed as a new player
        self.assertEqual(CH.card_data(s, 1)["rank"], 1)
        self.assertEqual(CH.card_data(s, 1)["total"], 7)
        self.assertAlmostEqual(CH.card_data(s, 1)["pick_pcts"]["ELEC"],17.3043087,places=5)

    def test_full_roster_paginates_without_duplicate_or_omission(self):
        s = state(*(dict(player(), name=f"player-{i:02}") for i in range(32)))
        CH.repair_verified_history(s)
        first, page, pages = CH.board_page(s, 0)
        self.assertEqual((page, pages), (0, 3))
        second, _, _ = CH.board_page(s, 1)
        third, page, _ = CH.board_page(s, 999)
        self.assertEqual(page, 2)
        text = first + second + third
        for i in range(32):
            self.assertEqual(text.count(f"player-{i:02}:"), 1)
        self.assertIn("باقي 22 لاعب", CH.board_text(s))

    def test_no_confirmed_close_still_shows_registered_players(self):
        s = state(dict(player(), name="<new>", base={}, last={}))
        s["challenge"].pop("scored")
        text, _, _ = CH.board_page(s)
        self.assertIn("0 محفظة في الترتيب من 1 لاعب", text)
        self.assertIn("&lt;new&gt;: مستني إغلاق الدخول", text)
        self.assertNotIn("🥇", text)

    def test_equal_portfolios_same_rank_and_entry_date_explains_difference(self):
        p1 = dict(player(), name="first")
        p2 = dict(player(), name="second")
        p3 = dict(player(EARLY, 1.053, 8.79), name="earlier")
        s = state(p1, p2, p3)
        CH.repair_verified_history(s)
        text, _, _ = CH.board_page(s)
        self.assertIn("🥇 earlier:", text)
        self.assertIn("🥈 first:", text)
        self.assertIn("🥈 second:", text)
        self.assertIn("دخول 2026-12-28", text)
        self.assertIn("دخول 2026-12-29", text)
