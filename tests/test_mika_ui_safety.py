"""Offline regressions: no bot token, customer state, network or Telegram requests.
Extract the actual router/keyboard functions so these tests also run without SDK installs.
"""
import ast
import asyncio
import copy
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import TestCase, main, mock
import hashlib
import json
import re
import sys
from bot import challenge as CH, duel as DU

ROOT = Path(__file__).resolve().parents[1]


def actual(path, names, env):
    tree = ast.parse((ROOT / path).read_text())
    nodes = [x for x in tree.body if isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef)) and x.name in names]
    assert len(nodes) == len(names)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(path), "exec"), env)
    return env


class Keyboard:
    def __init__(self, rows):
        self.inline_keyboard = rows


def btn(text, callback_data=None, url=None):
    return NS(text=text, callback_data=callback_data, url=url)


def flatten(kb):
    return [button for row in kb.inline_keyboard for button in row]


class NavigationTests(TestCase):
    def setUp(self):
        self.e = actual("bot/analysis.py", {"menu_keyboard", "stocks_keyboard", "menu_page"}, {
            "InlineKeyboardMarkup": Keyboard, "InlineKeyboardButton": btn, "SECTORS": [("sector", ["ABC"])],
            "SUBS_BUTTON": False, "MENU_TEXT": "home"})
    def test_home_is_short_and_challenge_visible(self):
        b = flatten(self.e["menu_keyboard"](True, "mika"))
        self.assertEqual(len(b), 6)
        self.assertIn("ch:me", [x.callback_data for x in b])
    def test_all_tools_retained_and_back(self):
        all_codes = set()
        for page in ("market", "personal", "services", "learn"):
            title, kb = self.e["menu_page"](page, "mika")
            codes = {x.callback_data for x in flatten(kb)}
            self.assertIn("menu:home", codes)
            all_codes |= codes
        self.assertTrue(set("report spec news tr cmp fl:disc pf wl als em pro key g h".split()) <= all_codes)
        self.assertNotIn("cm:home", all_codes)
        self.e["SUBS_BUTTON"] = True
        self.assertIn("cm:home", {x.callback_data for x in flatten(self.e["menu_page"]("services", "mika")[1])})
    def test_stocks_back_and_public_link(self):
        self.assertEqual([x.callback_data for x in flatten(self.e["stocks_keyboard"]())], ["s:0", "menu:home"])
        self.assertTrue(flatten(self.e["menu_keyboard"](False, "mika"))[0].url.endswith("?start=menu"))


class CallbackTests(TestCase):
    def test_group_and_inline_never_execute_personal_or_admin_action(self):
        # No state/function mocks beyond q.answer: any accidental access fails the test.
        state = {}
        e = actual("bot/cron.py", {"on_button"}, {"Bot": object, "STATE": state, "BOT_USERNAME": "mika", "TelegramError": RuntimeError})
        for chat in (NS(type="supergroup", id=-1), NS(type="private", id=999), None):
            for data in ("ch:me", "ch:img", "ch:img:photo", "dl:img:5", "pf", "al:ABC:10", "da:0",
                         "pro:ok:1", "cm:home", "cp:publish", "vg:-2", "mg:chk", "ws:home:", "menu:home"):
                answer = mock.AsyncMock()
                q = NS(data=data, from_user=NS(id=1), message=NS(chat=chat) if chat else None, answer=answer)
                asyncio.run(e["on_button"](None, q))
                answer.assert_awaited_once()
                self.assertTrue(answer.await_args.kwargs["show_alert"])
        self.assertEqual(state, {})
    def test_old_alert_does_not_delete_other_alert(self):
        alerts = [{"uid": 1, "sym": "AAA", "price": 3}, {"uid": 1, "sym": "BBB", "price": 5}]
        state = {"alerts": alerts}
        e = actual("bot/cron.py", {"personal_button", "alert_key"}, {
            "Bot": object, "F": NS(user=lambda *a: {}), "send_alerts": mock.AsyncMock(), "TelegramError": RuntimeError,
            "hashlib": hashlib, "json": json, "re": re})
        stale = "da:0:" + e["alert_key"](alerts[0])
        alerts.pop(0)
        q = NS(from_user=NS(id=1, first_name="synthetic"), answer=mock.AsyncMock())
        for code in (stale, "da:0", "da:-1", "da:nonsense"):
            asyncio.run(e["personal_button"](None, state, q, code, 1))
            self.assertEqual([a["sym"] for a in alerts], ["BBB"])
        asyncio.run(e["personal_button"](None, state, q, "da:0:" + e["alert_key"](alerts[0]), 1))
        self.assertEqual(alerts, [])


class CloseSourceTests(TestCase):
    def test_same_day_only_and_nan_rejected(self):
        class Series:
            empty = False
            def __init__(self, values):
                self.values = values
            def dropna(self):
                return self
            def items(self):
                return self.values
        def check(quotes, dates):
            tv = mock.Mock(side_effect=quotes)
            def ticker(_):
                return NS(history=lambda **kw: {"Close": Series(dates)})
            with mock.patch.dict(sys.modules, {"bot.market": NS(tv_quote=tv), "yfinance": NS(Ticker=ticker)}):
                e = actual("bot/cron.py", {"close_on"}, {
                    "__package__": "bot", "datetime": datetime, "time": NS(sleep=lambda _: None)})
                return e["close_on"]("AAA", "2026-12-30")
        quote = {"day": "2026-12-30", "close": 10., "volume": 99,
                 "bar1": {"day": "2026-12-29", "Close": 9., "Volume": 50}}
        same = (datetime(2026, 12, 30), 10.)
        stale = (datetime(2026, 12, 29), 9.)
        self.assertIsNone(check([quote, quote], [stale]))
        self.assertIsNone(check([quote, quote], [(datetime(2026, 12, 29), 10.)]))
        self.assertEqual(check([quote, quote], [same]), 10.)
        bad = dict(quote, close=float("nan"))
        self.assertIsNone(check([bad, bad], [same]))


PICKS = list("ABCDE")
DAY = "2026-12-30"
PREV = "2026-12-29"


def sample():
    return {"challenge": {"players": {"1": {"name": "test", "picks": PICKS, "base_day": PREV,
        "joined": PREV + " 09:00", "base": dict.fromkeys(PICKS, 10.), "last": dict.fromkeys(PICKS, 10.)}},
        "prices": {s: [PREV, 10.] for s in PICKS}, "scored": PREV}}


class ChallengeTests(TestCase):
    def test_partial_day_does_not_advance(self):
        s = sample()
        before = copy.deepcopy(s)
        with self.assertRaises(ValueError):
            CH.apply_closes(s, DAY, {"A": 11})
        self.assertEqual(s, before)
        self.assertIsNone(CH.stage_closes(s, DAY, {"A": 11}))
        complete = CH.stage_closes(s, DAY, dict.fromkeys(PICKS[1:], 10))
        self.assertEqual(len(complete), 5)
        CH.apply_closes(s, DAY, complete)
        self.assertAlmostEqual(CH.board(s)[0][2], 102000)
        self.assertEqual(CH.S(s)["scored"], DAY)
    def test_stale_historical_score_suppressed(self):
        s = sample()
        CH.S(s)["scored"] = DAY
        CH.S(s)["prices"]["A"] = [DAY, 11]
        self.assertFalse(CH.board(s))
        cd_ = CH.card_data(s, 1); self.assertTrue(cd_ is None or (cd_["rank"] is None and cd_["value"] is None and cd_["pct"] is None and not cd_["pick_pcts"]))
    def test_missing_entry_not_shifted_a_day(self):
        s = sample()
        p = CH.S(s)["players"]["1"]
        p["base"] = {}; p["last"] = {}
        CH.apply_closes(s, DAY, dict.fromkeys(PICKS, 10))
        self.assertEqual(p["base"], {})
        self.assertEqual(p["base_day"], PREV)
    def test_future_picks_not_in_today(self):
        s = sample()
        CH.S(s)["players"]["2"] = {"picks": ["X"], "base_day": "2027-01-03", "base": {}, "last": {}}
        self.assertNotIn("X", CH.needed_syms(s, DAY))
    def test_suspicious_jump_not_neutralized(self):
        s = sample()
        prices = dict.fromkeys(PICKS, 10)
        prices["A"] = 5
        before = copy.deepcopy(s)
        with self.assertRaises(ValueError):
            CH.apply_closes(s, DAY, prices)
        self.assertEqual(s, before)
    def test_nonfinite_out(self):
        s = sample()
        self.assertIsNone(CH.stage_closes(s, DAY, dict.fromkeys(PICKS, float("nan"))))
    def test_no_missing_value_default(self):
        p = CH.S(sample())["players"]["1"]
        del p["last"]["A"]
        self.assertIsNone(CH.value(p))


class DuelTests(TestCase):
    def setUp(self):
        self.s = {}
        self.clock = mock.patch.object(DU, "now", return_value=datetime(2026, 12, 30, 9, 0, tzinfo=CH.TZ))
        self.clock.start()
        self.addCleanup(self.clock.stop)
    def test_accept_and_settle_once(self):
        key = DU.create(self.s, "1", "A")
        self.assertIsNotNone(DU.accept(self.s, key, "2", "B"))
        self.assertIsNone(DU.accept(self.s, key, "3", "C"))
        self.assertEqual(DU.settle(self.s, key, 3., 1., DAY), "a")
        self.assertIsNone(DU.settle(self.s, key, 3., 1., DAY))
        self.assertEqual(DU.record(self.s, "1"), (1, 0, 0))
    def test_no_self_or_expired(self):
        key = DU.create(self.s, "1", "A")
        self.assertIsNone(DU.accept(self.s, key, "1", "B"))
        DU.D(self.s)["list"][key]["ta"] = "2026-12-25 09:00"
        self.assertIsNone(DU.accept(self.s, key, "2", "B"))
    def test_capacity_rechecked_for_queue(self):
        self.assertIsNone(DU.match(self.s, "1", "A"))
        for i in range(DU.MAX_PER_DAY):
            DU.create(self.s, "1", "A")
        self.assertIsNone(DU.match(self.s, "2", "B"))
        self.assertEqual(len(DU.mine(self.s, "1")), DU.MAX_PER_DAY)
    def test_no_nan_or_early_result(self):
        key = DU.create(self.s, "1", "A")
        DU.accept(self.s, key, "2", "B")
        self.assertIsNone(DU.settle(self.s, key, 1., 2., PREV))
        self.assertIsNone(DU.settle(self.s, key, float("nan"), 2., DAY))
        self.assertEqual(DU.record(self.s, "1"), (0, 0, 0))


if __name__ == "__main__":
    main()
