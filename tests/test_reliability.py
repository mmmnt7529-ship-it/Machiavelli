"""Restarts, lost connections, saves that fail, two runs at once. Real git repositories in a temp folder, no network.
`python -m unittest tests.test_reliability`"""
import asyncio
import json
import os
import subprocess
import tempfile
import time
import types
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from tests.test_crm import ADMIN, CRM, NOW, PRO, U, Base
from bot import cron as C, payconf as PC, store as ST, watch as W
from telegram import Chat, Message, Update, User
from telegram.error import InvalidToken, NetworkError, TimedOut

REL = "state/state.enc"


def sh(cwd, *a):
    return subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True, check=True, env={**os.environ, **ST.WHO}).stdout.strip()


def clock(f):
    """cron's own view of the time; the event loop keeps the real one."""
    return types.SimpleNamespace(monotonic=f, time=time.time, sleep=time.sleep)


def off(raw):
    return json.loads(raw)["offset"]


class Store(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.d = Path(d.name)
        sh(self.d, "init", "-q", "--bare", "-b", "main", "hub")
        sh(self.d, "clone", "-q", "hub", "a")
        self.a = self.d / "a"
        (self.a / "state").mkdir()
        (self.a / "code.py").write_text("v1")
        self.write(self.a, 1)
        sh(self.a, "checkout", "-q", "-B", "main")
        sh(self.a, "add", ".")
        sh(self.a, "commit", "-qm", "x")
        sh(self.a, "push", "-q", "origin", "main")
        sh(self.d, "clone", "-q", "hub", "b")
        self.b = self.d / "b"
        ST.start_from(self.a, REL)

    def write(self, root, n):
        (root / REL).write_text(json.dumps({"offset": n}))

    def hub(self, path=REL):
        return sh(self.d / "hub", "show", f"main:{path}")

    def test_saves_without_touching_the_running_code(self):
        (self.b / "code.py").write_text("v2")
        sh(self.b, "commit", "-qam", "release")
        sh(self.b, "push", "-q", "origin", "main")
        self.write(self.a, 5)
        self.assertTrue(ST.push(self.a, REL, off, ()))
        self.assertEqual((off(self.hub()), self.hub("code.py")), (5, "v2"))      # state saved, the release kept
        self.assertEqual((self.a / "code.py").read_text(), "v1")                 # the live process still has its own files

    def test_an_old_run_never_overwrites_a_newer_state(self):
        self.write(self.b, 50)
        sh(self.b, "commit", "-qam", "other run")
        sh(self.b, "push", "-q", "origin", "main")
        self.write(self.a, 9)
        with self.assertRaises(ST.Newer):
            ST.push(self.a, REL, off, ())
        self.assertEqual(off(self.hub()), 50)

    def test_failure_is_reported_and_the_next_try_works(self):
        self.write(self.a, 6)
        sh(self.a, "remote", "set-url", "origin", str(self.d / "gone"))
        with self.assertLogs(ST.log, "WARNING"):
            self.assertFalse(ST.push(self.a, REL, off, (0,)))
        sh(self.a, "remote", "set-url", "origin", str(self.d / "hub"))
        self.assertTrue(ST.push(self.a, REL, off, ()))
        self.assertEqual(off(self.hub()), 6)

    def test_backups_go_up_once_and_are_never_replaced(self):
        (self.a / "state/backup_x.enc").write_text("first")
        self.assertTrue(ST.push(self.a, REL, off, ()))
        (self.a / "state/backup_x.enc").write_text("second")
        ST.push(self.a, REL, off, ())
        self.assertEqual(self.hub("state/backup_x.enc"), "first")

    def test_damaged_file_falls_back_to_the_last_good_version(self):
        self.write(self.a, 7)
        ST.push(self.a, REL, off, ())
        (self.a / REL).write_text("garbage")
        ST.push(self.a, REL, lambda raw: json.loads(raw)["offset"], ())
        got = ST.recover(self.a, REL, json.loads)
        self.assertEqual(got[0], {"offset": 7})
        self.assertIsNone(ST.recover(self.a, REL, lambda raw: json.loads("{")))


class Start(Base):
    async def test_startup_survives_a_lost_connection(self):
        n = []

        async def call():
            n.append(1)
            if len(n) < 4:
                raise (TimedOut() if len(n) % 2 else NetworkError("httpx.ConnectError"))
            return "ok"
        with mock.patch.object(asyncio, "sleep", mock.AsyncMock()) as nap, self.assertLogs(C.log, "WARNING"):
            self.assertEqual(await C.patiently(call, "getMe"), "ok")
        self.assertEqual([x.args[0] for x in nap.await_args_list], [1, 2, 4])

    async def test_it_gives_up_in_the_end_and_at_once_on_a_bad_token(self):
        call = mock.AsyncMock(side_effect=TimedOut())
        with mock.patch.object(asyncio, "sleep", mock.AsyncMock()), self.assertLogs(C.log, "WARNING"), self.assertRaises(TimedOut):
            await C.patiently(call, "getMe", (1, 2))
        self.assertEqual(call.await_count, 3)
        call = mock.AsyncMock(side_effect=InvalidToken())
        with self.assertRaises(InvalidToken):
            await C.patiently(call, "getMe")
        self.assertEqual(call.await_count, 1)

    def test_unreadable_state_never_becomes_an_empty_one(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "state" / "state.enc"
            p.parent.mkdir()
            p.write_bytes(b"not ours")
            with mock.patch.object(C, "STATE_PATH", p), mock.patch.dict(os.environ, {"GITHUB_ACTIONS": "true"}), mock.patch.object(ST, "recover", return_value=None), self.assertRaises(C.Unreadable):
                C.load_state()
            self.assertEqual((p.parent / "unreadable.enc").read_bytes(), b"not ours")
            with mock.patch.object(C, "STATE_PATH", p), mock.patch.dict(os.environ, {"GITHUB_ACTIONS": "true"}), mock.patch.object(ST, "recover", return_value=({"offset": 4}, "2026-12-29")), self.assertLogs(C.log, "ERROR"):
                st = C.load_state()
            self.assertIn("تالف", C.outage(st))
            self.assertNotIn("_recovered", st)

    async def test_alerts_reach_admins_saved_in_the_data(self):
        """Production has no ADMIN_IDS setting: the admin claimed the bot with /admin."""
        self.st["admins"] = [4242]
        with mock.patch.object(C, "ADMIN_IDS", set()), mock.patch.object(C, "STATE", self.st):
            await C.tell_owners(self.bot, "تنبيه")
        self.assertEqual(self.bot.to(4242), ["تنبيه"])

    def test_outage_is_noticed_once(self):
        t = datetime(2026, 12, 23, 2, 27, tzinfo=timezone.utc)
        C.beat(self.st, t)
        C.beat(self.st, t + timedelta(minutes=3))
        self.assertEqual(self.st["beat"], t.isoformat(timespec="seconds"))
        self.assertEqual(C.outage(self.st, t + timedelta(minutes=12)), "")       # a normal restart
        self.assertIn("292 دقيقة", C.outage(self.st, t + timedelta(minutes=12 + 292)))
        self.assertEqual(C.outage(self.st, t + timedelta(minutes=12 + 294)), "")
        self.assertEqual(len(self.st["outages"]), 1)

    async def test_failed_saves_reach_the_owner_once(self):
        h = {}
        with mock.patch.object(C, "persist", return_value=False), mock.patch.object(C, "time", clock(iter([1000, 1310, 1400]).__next__)):
            for _ in range(3):
                self.assertFalse(await C.save_now(self.bot, h))
        self.assertEqual(len(self.bot.to(ADMIN)), 1)
        with mock.patch.object(C, "persist", return_value=True):
            self.assertTrue(await C.save_now(self.bot, h))
        self.assertIn("رجع يشتغل", self.bot.to(ADMIN)[-1])
        with mock.patch.object(C, "persist", side_effect=ST.Newer), self.assertLogs(C.log, "ERROR"):
            self.assertIsNone(await C.save_now(self.bot, h))


class Loop(Base):
    """The real loop with a fake Telegram."""
    def upd(self, i, text, uid=U):
        return Update(i, message=Message(i, NOW, Chat(uid, "private"), from_user=User(uid, "عضو", False), text=text))

    async def serve(self, batches):
        saved = []

        async def get_updates(**k):
            self.asked.append(k["offset"])
            if batches:
                b = batches.pop(0)
                if isinstance(b, Exception):
                    raise b
                return b
            self.clock[0] += 10 ** 6
            return []
        self.asked, self.clock = [], [0.0]
        self.bot.get_updates, self.bot.delete_webhook = get_updates, mock.AsyncMock()
        self.bot.get_me = mock.AsyncMock(return_value=types.SimpleNamespace(username="test_bot"))
        jobs = mock.AsyncMock()
        with mock.patch.object(C, "save_state"), mock.patch.object(C, "persist", side_effect=lambda: saved.append(json.loads(json.dumps(self.st))) or True), \
                mock.patch.object(C, "scheduled", jobs), mock.patch.object(C, "startup_jobs", mock.AsyncMock()), mock.patch.object(C.CD, "prepare", return_value={}), \
                mock.patch.object(C.CD, "tell_owner", mock.AsyncMock()), mock.patch.object(C, "time", clock(lambda: self.clock[0])), \
                mock.patch("bot.goldhub.start"), mock.patch("bot.goldhub.final_publish"), mock.patch.object(asyncio, "sleep", mock.AsyncMock()):
            await C.serve(self.bot, self.st)
        return saved, jobs

    async def test_withdrawal_is_saved_before_the_next_message_is_read(self):
        self.st["offset"] = 100
        CRM.consent(self.st, U, True, "x")
        saved, _ = await self.serve([[self.upd(100, "وقف الرسايل"), self.upd(101, "صباح الخير")]])
        self.assertIn(U, saved[0]["stopped"])
        self.assertEqual(saved[0]["offset"], 101)                 # 101 was not read yet when this one was saved

    async def test_repeated_update_is_handled_once(self):
        self.st["offset"] = 100
        self.st["users"][str(U)]["n"] = 0
        with mock.patch.object(C, "handle", mock.AsyncMock()) as h, self.assertLogs(C.log, "INFO"):
            await self.serve([[self.upd(100, "a")], [self.upd(100, "a"), self.upd(101, "b")]])
        self.assertEqual([x.args[2].text for x in h.await_args_list], ["a", "b"])
        self.assertFalse(C.seen_before({"offset": 500000}, 7))    # ids restart after a quiet week: not a repeat

    async def test_lost_connection_while_running(self):
        self.st["offset"] = 100
        with mock.patch.object(C, "handle", mock.AsyncMock()) as h, self.assertLogs(C.log, "WARNING"):
            await self.serve([NetworkError("x"), TimedOut(), [self.upd(100, "a")]])
        self.assertEqual(h.await_count, 1)

    async def test_no_new_jobs_after_the_time_is_up(self):
        _, jobs = await self.serve([[]])
        n = jobs.await_count
        self.clock[0] = 0
        with mock.patch.object(C, "RUN_MINUTES", 0):
            _, jobs = await self.serve([])
        self.assertEqual(jobs.await_count, 0)
        self.assertGreater(n, 0)

    async def test_payment_approval_twice_adds_once(self):
        PRO.S(self.st)["want"][str(U)] = "m1:149"
        pid, _ = PRO.new_payment(self.st, U, "x", None, "f")
        await self.tap(f"pro:ok:{pid}", ADMIN)
        end = PRO.until(self.st, U)
        await self.tap(f"pro:ok:{pid}", ADMIN)
        self.assertEqual((PRO.until(self.st, U), PRO.S(self.st)["paid"][str(U)]), (end, [pid]))


class Config(Base):
    def test_no_payment_number_in_the_source(self):
        root = Path(C.__file__).parent.parent
        import re
        fake = {"01012345678", "01012345679", "01012340001", "01112345678", "01212345678"}
        for f in [*root.glob("bot/**/*.py"), *root.glob("tests/*.py"), *root.glob(".github/**/*.yml")]:
            for n in re.findall(r"(?<!\d)2?(01[0125]\d{8})(?!\d)", f.read_text()):
                self.assertIn(n, fake, f.name)

    async def test_without_a_number_the_payment_screen_closes(self):
        PRO.S(self.st)["numbers"], self.st["wa"]["number"] = None, ""
        with mock.patch.dict(os.environ, {"PAY_NUMBERS": "", "WA_NUMBER": ""}):
            t = PRO.pay_text(self.st, "m1")
            self.assertNotRegex(t, r"01\d{9}|\*9\*7")
            self.assertEqual(len(PC.problems(self.st)), 2)
            self.assertIn("بيتراجع", await self.tap("cm:wa"))

    def test_from_the_secret_store_and_validation(self):
        PRO.S(self.st)["numbers"] = None
        with mock.patch.dict(os.environ, {"PAY_NUMBERS": "01012345678, 01112345678"}):
            self.assertEqual(PRO.wallet(self.st), "01012345678")
        self.assertEqual(PC.wallets("٠١٠ ١٢٣٤ ٥٦٧٨"), ["01012345678"])
        for bad in ("0101234567", "01312345678", "01012345678 أو 0101", "", None):
            self.assertEqual(PC.wallets(bad), [], bad)

    async def test_a_wrong_number_changes_nothing(self):
        self.assertIn("مش مظبوط", await self.say("/pronumber 0101234", ADMIN))
        self.assertEqual(PRO.wallet(self.st), "01012345678")
        await self.say("/pronumber 01112345678", U)
        self.assertEqual(PRO.wallet(self.st), "01012345678")
        await self.say("/pronumber 01112345678", ADMIN)
        self.assertEqual(PRO.wallet(self.st), "01112345678")
        self.assertNotIn("0111", json.dumps(CRM.S(self.st)["audit"]))

    async def test_missing_right_is_named_with_its_group(self):
        self.st["channels"] = [-5, -6]
        self.bot.id = 1
        self.bot.get_chat = mock.AsyncMock(side_effect=lambda c: types.SimpleNamespace(title=f"جروب {c}", type="supergroup"))
        self.bot.get_chat_member = mock.AsyncMock(side_effect=lambda c, _: types.SimpleNamespace(status="administrator", can_invite_users=c == -6, can_delete_messages=True, can_pin_messages=True))
        t = await self.say("/perms", ADMIN)
        self.assertIn("جروب -5", t)
        self.assertIn("دعوة المستخدمين", t)
        self.assertNotIn("جروب -6", t)


class Watch(unittest.TestCase):
    T = datetime(2026, 12, 23, 4, 0, tzinfo=timezone.utc)

    def at(self, m):
        return (self.T - timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%SZ")

    def run_(self, status, m, concl=None):
        return {"status": status, "conclusion": concl, "created_at": self.at(m), "run_started_at": self.at(m)}

    def test_decisions(self):
        dead = [self.run_("completed", 100, "timed_out")]
        self.assertEqual(W.decide(dead, self.at(92), self.T)[0], "start")
        self.assertEqual(W.decide([self.run_("queued", 1), *dead], self.at(92), self.T)[0], "ok")
        self.assertEqual(W.decide([self.run_("in_progress", 20)], self.at(3), self.T)[0], "ok")
        self.assertEqual(W.decide([self.run_("in_progress", 5)], self.at(92), self.T)[0], "ok")       # just started after a gap
        self.assertEqual(W.decide([self.run_("in_progress", 50)], self.at(43), self.T)[0], "stale")
        self.assertIn("فشلوا", W.decide([self.run_("completed", i, "failure") for i in (1, 2, 3)], self.at(5), self.T)[1])

    def test_stale_never_starts_or_cancels(self):
        calls = []
        runs = {"workflow_runs": [self.run_("in_progress", 50)]}
        now = datetime.now(timezone.utc)
        for r in runs["workflow_runs"]:
            r["run_started_at"] = (now - timedelta(minutes=50)).isoformat()
        save = [{"commit": {"committer": {"date": (now - timedelta(minutes=45)).isoformat()}}}]
        with mock.patch.dict(os.environ, {"GITHUB_REPOSITORY": "a/b", "GH_TOKEN": "t"}), mock.patch.object(W, "tell") as tell, mock.patch("builtins.print"), \
                mock.patch.object(W, "_call", side_effect=lambda u, *a, **k: calls.append(u) or (runs if "/runs?" in u else save)):
            W.main()
        self.assertFalse([u for u in calls if "dispatches" in u or "cancel" in u])
        tell.assert_called_once()
