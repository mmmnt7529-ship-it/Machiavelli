"""Offline synthetic regressions: no Telegram, production state or price requests."""
import asyncio
import copy
from datetime import datetime
from types import SimpleNamespace
from unittest import TestCase, mock
from bot import challenge as CH
from tests.test_mika_ui_safety import actual, Keyboard, btn

DAY = "2027-01-04"
PREV = "2027-01-03"
END = CH.END_DAY
PICKS = ["A", "B", "C", "D", "E"]

def player(picks=PICKS, entry=PREV, base=True):
    return dict(name="fixture", picks=list(picks), joined=entry+" 09:00", base_day=entry,
                base={s:10.0 for s in picks} if base else {}, last={s:10.0 for s in picks} if base else {})

def fixture(day=DAY):
    p = player(base=False)
    other = player(["F", "G", "H", "I", "J"])
    return {"challenge": {"scored":day, "players":{"1":p, "2":other},
           "prices":{s:[day, 11.0] for s in PICKS+["F","G","H","I"]} | {"J":[PREV,10.0]},
           "missing":{"day":day,"syms":["J"]}}, "last_wrap":day, "admins":[]}

class IntegrityTests(TestCase):
    def test_valid_portfolio_backfilled_while_unrelated_stock_is_missing(self):
        s = fixture()
        self.assertEqual(CH.backfill(s, {PREV:{x:10.0 for x in PICKS}}), ["1"])
        self.assertAlmostEqual(CH.card_data(s,1)["value"],110000)
        self.assertTrue(CH.card_data(s,1)["provisional"])
        self.assertIsNone(CH.card_data(s,2)["value"])
        self.assertEqual(CH.board_status(s)["pending"],1)

    def test_missing_price_never_invents_new_session(self):
        s = fixture()
        CH.apply_closes(s,"2027-01-05",{"A":float("nan")},partial=True)
        self.assertEqual(CH.S(s)["scored"],DAY)

    def test_older_session_cannot_replace_newer(self):
        s = fixture()
        before = copy.deepcopy(s)
        with self.assertRaises(ValueError):
            CH.apply_closes(s,PREV,{"A":10.0},partial=True)
        self.assertEqual(s,before)

    def test_staging_reuses_confirmed_same_day_only(self):
        s = fixture()
        self.assertIsNotNone(CH.stage_closes(s,DAY,{"J":11.0}))
        self.assertIsNone(CH.stage_closes(s,"2027-01-05",{"J":11.0}))

    def test_no_prizes_with_partial_data_or_failed_entry(self):
        s = fixture(END)
        self.assertFalse(CH.final_ready(s,END))
        CH.apply_closes(s,END,{"J":11.0},partial=True)
        self.assertFalse(CH.final_ready(s,END))
        CH.backfill(s,{PREV:{x:10.0 for x in PICKS}})
        self.assertTrue(CH.final_ready(s,END))
        self.assertFalse(CH.final_ready(s,DAY))

    def test_rank_pagination_uses_global_places(self):
        s = {"challenge":{"scored":DAY,"players":{},"prices":{k:[DAY,12.] for k in PICKS}}}
        for i in range(1,26):
            p = player()
            p["name"] = f"fixture-{i:02}"
            p["base"] = {k:10+i/100 for k in PICKS}
            p["last"] = {k:12. for k in PICKS}
            CH.S(s)["players"][str(i)] = p
        page = CH.board_text(s,10,offset=10)
        self.assertIn("11. fixture-11",page)
        self.assertIn("20. fixture-20",page)
        self.assertNotIn("fixture-21",page)
        self.assertIn("21. fixture-21",CH.board_text(s,10,offset=20))

    def test_first_day_not_mislabeled_as_missing(self):
        s=fixture()
        p=player(entry=DAY)
        p["base"]={x:11.0 for x in PICKS}
        p["last"]=dict(p["base"])
        CH.S(s)["players"]["3"]=p
        st=CH.board_status(s)
        self.assertEqual(st["first"],1)
        self.assertEqual(st["pending"],2)
        self.assertIsNone(CH.card_data(s,3)["rank"])

    def test_topup_recovers_previous_session_and_action(self):
        s=fixture()
        p=CH.S(s)["players"]["2"]
        p["base"]["J"]=20.
        CH.S(s)["prices"]["J"]=[PREV,20.]
        jobs=[]
        e=actual("bot/cron.py",{"challenge_job"},{
            "__package__":"bot","Bot":object,"CH_BUSY":False,"asyncio":asyncio,"datetime":datetime,
            "time":SimpleNamespace(time=lambda:2000),"log":mock.Mock(),
            "background":lambda j:jobs.append(j),
            "close_on":lambda sym,day:11.0 if day==DAY else 10.0,
        })
        async def run():
            await e["challenge_job"](None,s,"2027-01-05","09:00",1)
            self.assertEqual(len(jobs),1)
            await jobs.pop()
        asyncio.run(run())
        self.assertEqual(p["base"]["J"],10.0)
        self.assertEqual(p["last"]["J"],11.0)
        self.assertTrue(CH.current_player(s,p))
        self.assertFalse(e["CH_BUSY"])
        e["log"].exception.assert_not_called()

    def test_final_scheduler_refuses_to_publish_partial_board(self):
        s=fixture(END)
        jobs=[]
        e=actual("bot/cron.py",{"challenge_job"},{
            "__package__":"bot","Bot":object,"CH_BUSY":False,"asyncio":asyncio,"datetime":datetime,
            "time":SimpleNamespace(time=lambda:2000,sleep=lambda _:None),"log":mock.Mock(),
            "background":lambda j:jobs.append(j),
            "close_on":lambda sym,day:None if sym=="J" else 11.,
            "send":mock.AsyncMock(),"challenge_dm":mock.AsyncMock(),
        })
        async def run():
            await e["challenge_job"](None,s,END,"18:00",3)
            self.assertEqual(len(jobs),1)
            await jobs.pop()
        asyncio.run(run())
        self.assertFalse(CH.S(s).get("final"))
        e["send"].assert_not_awaited()
        e["challenge_dm"].assert_not_awaited()
        self.assertFalse(e["CH_BUSY"])
        e["log"].exception.assert_not_called()

    def test_final_recovery_can_retry_after_season(self):
        s=fixture(END)
        s["last_wrap"]="2027-01-31"
        jobs=[]
        e=actual("bot/cron.py",{"challenge_job"},{
            "__package__":"bot","Bot":object,"CH_BUSY":False,"asyncio":asyncio,"datetime":datetime,
            "time":SimpleNamespace(time=lambda:2000,sleep=lambda _:None),"log":mock.Mock(),
            "background":lambda j:jobs.append(j),"close_on":mock.Mock(return_value=None),
        })
        async def run():
            await e["challenge_job"](None,s,"2027-01-31","09:00",6)
            self.assertEqual(len(jobs),1)
            await jobs.pop()
        asyncio.run(run())
        self.assertFalse(CH.S(s).get("final"))
        calls=e["close_on"].call_args_list
        self.assertTrue(calls)
        self.assertTrue(all(x.args[1] in {END,PREV} for x in calls))
        self.assertFalse(e["CH_BUSY"])
        e["log"].exception.assert_not_called()

    def test_actual_button_paginates_and_rejects_group_page(self):
        s = {"challenge":{"scored":DAY,"players":{},"prices":{k:[DAY,12.] for k in PICKS}},
             "subscribers":[1], "admins":[]}
        for i in range(1,22):
            p=player()
            p["name"]=f"fixture-{i:02}"
            p["base"]={k:10+i/100 for k in PICKS}
            p["last"]={k:12. for k in PICKS}
            CH.S(s)["players"][str(i)] = p
        e=actual("bot/cron.py",{"on_button"},{"__package__":"bot","Bot":object,"STATE":s,
            "TelegramError":RuntimeError,"BOT_USERNAME":"mika","used":mock.Mock(),
            "IN":SimpleNamespace(feature_of=lambda **k:"challenge"),"MG":SimpleNamespace(active=lambda _:False),
            "CARE":SimpleNamespace(touch=lambda *a:False),"send":mock.AsyncMock(),
            "InlineKeyboardMarkup":Keyboard,"InlineKeyboardButton":btn})
        q=SimpleNamespace(data="ch:board:1",from_user=SimpleNamespace(id=1),
                          message=SimpleNamespace(chat=SimpleNamespace(type="private",id=1)),answer=mock.AsyncMock())
        asyncio.run(e["on_button"](None,q))
        self.assertIn("11. fixture-11",e["send"].await_args.args[2])
        codes=[b.callback_data for row in e["send"].await_args.kwargs["markup"].inline_keyboard for b in row]
        self.assertIn("ch:board:2",codes)
        self.assertIn("ch:board:0",codes)
        e["send"].reset_mock(); q.answer.reset_mock()
        q.message.chat=SimpleNamespace(type="group",id=-1)
        asyncio.run(e["on_button"](None,q))
        e["send"].assert_not_awaited()
        self.assertTrue(q.answer.await_args.kwargs["show_alert"])

    def test_one_provider_exception_does_not_freeze_other_players(self):
        s=fixture()
        c=CH.S(s)
        c["scored"]=PREV
        c["prices"]={sym:[PREV,10.] for sym in PICKS+["F","G","H","I","J"]}
        c["players"]["1"]=player()
        c["duel_dm"]=DAY
        jobs=[]
        def quote(sym,day):
            if sym=="J":
                raise RuntimeError("synthetic provider failure")
            return 11.
        e=actual("bot/cron.py",{"challenge_job"},{"__package__":"bot","Bot":object,"CH_BUSY":False,
            "asyncio":asyncio,"datetime":datetime,"time":SimpleNamespace(time=lambda:2000,sleep=lambda _:None),
            "log":mock.Mock(),"background":lambda j:jobs.append(j),"close_on":quote,"ADMIN_IDS":set(),
            "send":mock.AsyncMock(),"challenge_dm":mock.AsyncMock(),"MG":SimpleNamespace(S=lambda _:{}),
            "challenge_kb":mock.Mock()})
        async def run():
            await e["challenge_job"](None,s,DAY,"18:00",0)
            self.assertEqual(len(jobs),1)
            await jobs.pop()
        asyncio.run(run())
        self.assertAlmostEqual(CH.card_data(s,1)["value"],110000.)
        self.assertIsNone(CH.card_data(s,2)["rank"])
        self.assertEqual(c["missing"]["syms"],["J"])
        e["log"].exception.assert_not_called()
