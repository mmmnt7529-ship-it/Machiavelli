"""Synthetic-only engineering regressions. No network, real users, tokens or state.
When SDKs are unavailable, only the Telegram transport and Yahoo import are stubbed;
business logic is imported from the actual application modules."""
import asyncio
import ast
import importlib
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import types
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from unittest import TestCase, mock
from bot import ai, store, wcalc


@contextmanager
def modules():
    fake = {}
    if importlib.util.find_spec("telegram") is None:
        telegram = types.ModuleType("telegram")
        error = types.ModuleType("telegram.error")
        error.TelegramError = type("TelegramError", (Exception,), {})
        for name in ("Bot", "InlineKeyboardButton", "InlineKeyboardMarkup"):
            setattr(telegram, name, type(name, (), {"__init__": lambda self, *a, **kw: None}))
        telegram.error = error
        fake.update({"telegram": telegram, "telegram.error": error})
    if importlib.util.find_spec("yfinance") is None:
        fake["yfinance"] = types.ModuleType("yfinance")
    with mock.patch.dict(sys.modules, fake):
        # Restore package attributes for modules imported only in this context.
        import bot
        old = set(vars(bot))
        try:
            yield [importlib.import_module("bot." + x) for x in ("personal", "mika", "pro", "refunds", "crm")]
        finally:
            for name in set(vars(bot)) - old:
                if isinstance(getattr(bot, name), types.ModuleType):
                    delattr(bot, name)


class Portfolio(TestCase):
    def test_zero_and_negative_sell_do_not_mean_sell_all(self):
        with modules() as (p, *_):
            for x in ("0", "-5", "٠", "−٥"):
                self.assertIsNone(p.parse_sell("بعت " + x + " COMI"))
            self.assertEqual(p.parse_sell("بعت COMI"), ("COMI", None))
            self.assertEqual(p.parse_sell("بعت 5 COMI"), ("COMI", 5))
            st = {"pf": {"99999": {"COMI": [10, 100]}}}
            for q in (0, -1, 11, float("nan"), float("inf")):
                p.sell(st, 99999, "COMI", q)
                self.assertEqual(st["pf"]["99999"]["COMI"], [10, 100])

    def test_missing_quote_not_cost_or_zero_profit(self):
        with modules() as (p, *_):
            st = {"pf": {"99999": {"COMI": [10, 100], "FWRY": [10, 20]}}}
            with mock.patch.object(p, "prices", return_value={"COMI": 110}):
                out = p.portfolio_text(st, 99999)
            self.assertIn("تقييم جزئي", out)
            self.assertIn("1,100", out)
            self.assertNotIn("الإجمالي:", out)

    def test_invalid_buy_and_alert_leave_state_unchanged(self):
        with modules() as (p, *_):
            st = {"pf": {}, "alerts": []}
            p.buy(st, 99999, "COMI", float("inf"), 10)
            p.add_alert(st, 99999, "COMI", -3)
            self.assertEqual(st["pf"], {})
            self.assertEqual(st["alerts"], [])
            self.assertIsNone(p.parse_buy("اشتريت -10 COMI ب 100"))


class RefundAccounting(TestCase):
    def test_multiple_partials_and_full_remainder(self):
        with modules() as (_, m, pro, rf, crm):
            st = {}
            pro.S(st)["want"]["99999"] = "m1:149"
            pid, pay = pro.new_payment(st, 99999, "synthetic", None, "fake")
            pay.update(status="approved", done=m.today()+" 10:00")
            pro.S(st)["paid"]["99999"] = [pid]
            pro.extend(st, 99999, 30, f"pay:{pid}")
            for n in (40, 30):
                self.assertEqual(rf.hold(st, pid, n, "test", 99998), "")
                self.assertTrue(rf.settle(st, pid, 99998, 0)[0])
            self.assertEqual(crm.numbers(st, 30)["refunds"], 70)
            self.assertEqual(crm.products(st)["bot"]["net"], 79)
            self.assertEqual(rf.plan_bot(st, pid)["price"], 79)
            self.assertNotEqual(rf.hold(st, pid, 80, "test", 99998), "")
            self.assertTrue(rf.full_bot(st, pid, 99998)[0])
            self.assertEqual(crm.products(st)["bot"]["net"], 0)
            self.assertFalse(rf.full_bot(st, pid, 99998)[0])
            self.assertEqual([x["amount"] for x in pay["refund_events"]], [40, 30, 79])

    def test_legacy_partial_is_retained(self):
        from bot import refund_ledger as rl
        pay = {"price": 149, "at": "2026-12-20 12:00", "status": "approved",
               "partial": {"amount": 40, "at": "2026-12-21 10:00", "by": "test"}}
        rl.record(pay, 20, "2026-12-22 10:00", "test")
        self.assertEqual(rl.remaining(pay), 89)
        self.assertEqual([x["amount"] for x in rl.events(pay)], [40, 20])
        with self.assertRaises(ValueError):
            rl.record(pay, 90, "2026-12-22 10:00", "test")

    def test_cairo_period_respects_explicit_utc_offset(self):
        with modules() as (*_, crm):
            t = datetime(2026, 12, 31, 0, 30, tzinfo=timezone.utc)
            self.assertTrue(crm.in_period("2026-12-30T22:30:00+00:00", 1, t))
            self.assertFalse(crm.in_period("2026-12-30 22:30", 1, t))

    def test_failed_expiry_preserves_retry_and_stop(self):
        with modules() as (_, m, *_):
            from telegram.error import TelegramError
            st = {"stopped": [99999]}
            r = m.R(st)
            r["vip_chat"] = -10000
            r["vip"]["99999"] = "2020-01-01"
            bot = types.SimpleNamespace(ban_chat_member=mock.AsyncMock(side_effect=TelegramError("test")),
                                        unban_chat_member=mock.AsyncMock())
            send = mock.AsyncMock()
            asyncio.run(m.expire(bot, st, send, "fake"))
            self.assertIn("99999", r["vip"])
            self.assertFalse(m.is_vip_member(st, 99999))
            bot.ban_chat_member.side_effect = None
            asyncio.run(m.expire(bot, st, send, "fake"))
            self.assertNotIn("99999", r["vip"])
            send.assert_not_awaited()


class Marketing(TestCase):
    def test_promo_requires_consent_and_current_switch(self):
        # Actual broadcast function, isolated from the Telegram SDK/router.
        tree = ast.parse((Path(__file__).resolve().parents[1]/"bot/cron.py").read_text())
        node = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == "broadcast")
        with modules() as (*_, crm):
            from bot import care
            st = {"subscribers": [99991, 99992, 99993], "stopped": [99993]}
            crm.S(st)["cfg"].update(paused=False, promo=True)
            crm.consent(st, 99992, True, "test", cats=["pro"])
            crm.consent(st, 99993, True, "test", cats=["pro"])
            sent = mock.AsyncMock(return_value=True)
            env = {"Bot": object, "CARE": care, "CRM": crm, "send": sent,
                   "asyncio": asyncio, "SEND_DELAY": 0}
            exec(compile(ast.Module(body=[node], type_ignores=[]), "<broadcast>", "exec"), env)
            asyncio.run(env["broadcast"](None, st, "synthetic", promo=True))
            self.assertEqual([x.args[1] for x in sent.await_args_list], [99992])
            crm.S(st)["cfg"]["paused"] = True
            sent.reset_mock()
            asyncio.run(env["broadcast"](None, st, "synthetic", promo=True))
            sent.assert_not_awaited()


class FinancialValidation(TestCase):
    def test_unverified_financial_claims(self):
        for reply, data, question in (
            ("الربح ٥٪", "", ""),
            ("السعر 5 ج", "", ""),
            ("السهم +5%", "هبط -5%", ""),
            ("السعر 90 جنيه", "", "هو 90 جنيه؟"),
        ):
            with self.subTest(reply=reply):
                self.assertFalse(ai.numbers_ok(reply, data, question))
        self.assertTrue(ai.numbers_ok("الهبوط -٥٪", "هبط -5%"))
        self.assertTrue(ai.numbers_ok("3 خطوات", ""))

    def test_financial_inputs_reject_invalid_values(self):
        for fn, args in (
            (wcalc.d, ("NaN",)), (wcalc.d, ("Infinity",)),
            (wcalc.fill, ([(10, 2)], 5, "other")),
            (wcalc.rights_for, (20, 100, 10)),
            (wcalc.rights, (10, 2, 1, True, -1)),
            (wcalc.stake, (20, 10, 1, 10)),
            (wcalc.lots, ([(5, 10)], 1, -10)),
        ):
            with self.subTest(fn=fn.__name__, args=args), self.assertRaises(ValueError):
                fn(*args)


class LocalGitRace(TestCase):
    def test_equal_offset_different_state_must_not_overwrite(self):
        def git(cwd, *args):
            return subprocess.run(["git", *args], cwd=cwd, capture_output=True, check=True,
                                  text=True, env={**os.environ, **store.WHO}).stdout.strip()
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            git(root, "init", "-q", "--bare", "-b", "main", "hub")
            git(root, "clone", "-q", "hub", "a")
            a, b = root / "a", root / "b"
            rel = "state/state.enc"
            (a / "state").mkdir()
            (a / rel).write_text('{"offset":5,"test":"base"}')
            git(a, "checkout", "-q", "-B", "main")
            git(a, "add", "."); git(a, "commit", "-qm", "base"); git(a, "push", "-q", "origin", "main")
            git(root, "clone", "-q", "hub", "b")
            with mock.patch.dict(store.BASE, clear=True):
                store.BASE["blob"] = ""
                store.start_from(a, rel)
                (b / rel).write_text('{"offset":5,"test":"approved"}')
                git(b, "commit", "-qam", "other writer"); git(b, "push", "-q", "origin", "main")
                (a / rel).write_text('{"offset":5,"test":"stale"}')
                with self.assertRaises(store.Newer):
                    store.push(a, rel, lambda raw: json.loads(raw)["offset"], ())
            self.assertEqual(json.loads(git(root / "hub", "show", "main:"+rel))["test"], "approved")


if __name__ == "__main__":
    import unittest
    unittest.main()
