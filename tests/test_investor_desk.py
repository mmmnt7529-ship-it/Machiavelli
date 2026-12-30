import ast
import asyncio
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace as Obj
from unittest import TestCase
from unittest.mock import AsyncMock
from random import Random
from bot import investor_desk as desk


class Scenarios(TestCase):
    def test_bridge(self):
        text = desk.view("cash","demo")[0]
        for x in ["44.83٪","-110","-40","-70"]:
            self.assertIn(x,text)
        self.assertIn("النقد الحر 5",desk.view("cash","alt")[0])

    def test_negative(self):
        out = desk.report("cash", "100 -50 -20 5 120 0 -10 5")
        self.assertEqual(out.count("غير معبّر"),2)
        self.assertIn("-25",out)

    def test_plan(self):
        for part in ["-12.5","-47.5","-60"]:
            self.assertIn(part,desk.view("plan","demo")[0])

    def test_peer(self):
        self.assertIn("اتقلب",desk.view("peer","demo")[0])
        self.assertIn("175 نقد",desk.view("peer","demo")[0])
        self.assertIn("35 نقد",desk.view("peer","alt")[0])
        self.assertNotIn("اتقلب",desk.report("peer","1400 145 240 100 900 81 135 45"))

    def test_formats(self):
        self.assertEqual(desk.report("plan","١٠٠ ١٢٠ ١٠٠ ٥ ٧ −١"),desk.report("plan","100 120 100 5 7 -1"))
        for bad in ["0 1 2 3 4 5 6 7","1 2 3 4 5 6 7 -8","5,000","-","1e3","<tag>","NaN","9"*500]:
            self.assertEqual(desk.report("cash",bad),desk.ERR)

    def test_reconciliation(self):
        rng=Random(721)
        for _ in range(1000):
            a,b,c,d,e=[Decimal(rng.randint(1,100000)) for i in range(5)]
            old=desk.snapshot((a,b,c,d))
            new=desk.snapshot((b,c,d,e))
            self.assertEqual(new['free']-old['free'],(d-c)-(e-d))

    def test_every_button(self):
        queue=[desk.view()]
        seen=set()
        while queue:
            title,rows=queue.pop()
            self.assertLess(len(title),4096)
            for row in rows:
                for label,key in row:
                    self.assertLessEqual(len(key.encode()),64)
                    if key not in seen:
                        seen.add(key)
                        queue.append(desk.callback(key))
        self.assertEqual(len(seen),48)
        for val in ["iv:deal:9876543","iv:plan:alt:","iv:desk:fake","iv:bad:help"]:
            self.assertIsNone(desk.callback(val))

    def test_stress(self):
        for mode,start in (("split",1100),("full",1500)):
            for n in (1,3,6,12):
                text, rows = desk.callback(f"iv:stress:{mode}{n}")
                amount = start - 190*n
                self.assertIn(("عجز " if amount<0 else "متبقي ")+format(abs(amount),","),text)
                self.assertEqual(sum("✓" in l for l,_ in rows[0]),1)
                self.assertTrue(rows[1][0][1].endswith(str(n)))
                self.assertNotIn(mode,rows[1][0][1])
        for code in ["iv:stress:split0","iv:stress:full100","iv:stress:split6:admin"]:
            self.assertIsNone(desk.callback(code))

    def test_private_data(self):
        _,rows=desk.view("peer","987654 12 11 10 100 10 5 2")
        self.assertNotIn("987654",str(rows))


class Router(TestCase):
    def test_admin_boundary(self):
        # Run actual handler definitions with stand-ins, no Telegram credentials.
        src=(Path(__file__).resolve().parents[1]/"bot"/"cron.py").read_text(encoding="utf-8")
        nodes=[n for n in ast.parse(src).body if isinstance(n,ast.AsyncFunctionDef)
               and n.name in {"investor_preview","handle","on_button"}]
        state={"admins":[20]}
        env=dict(__package__="bot", Bot=object, ParseMode=Obj(HTML="HTML"), TelegramError=ValueError, ADMIN_IDS={10}, STATE=state, send=AsyncMock(),
                 InlineKeyboardMarkup=lambda x:x,InlineKeyboardButton=lambda label,callback_data:callback_data)
        exec(compile(ast.Module(nodes,[]),"cron-test","exec"),env)
        async def run():
            for uid,kind,cid,ok in [(10,"private",10,True),(20,"private",20,True),
                                    (30,"private",30,False),(10,"group",-5,False),(10,"private",20,False)]:
                msg=Obj(chat=Obj(type=kind,id=cid),from_user=Obj(id=uid),new_chat_members=[],
                        photo=None,document=None,text="/desk")
                if kind=="private":
                    for cmd in desk.COMMANDS:
                        msg.text=cmd
                        env["send"].reset_mock()
                        await env["handle"](None,state,msg)
                        self.assertEqual(env["send"].await_count,int(ok))
                env["send"].reset_mock()
                q=Obj(data="iv:cash:base",message=msg,from_user=msg.from_user,answer=AsyncMock())
                await env["on_button"](None,q)
                q.answer.assert_awaited_once()
                self.assertEqual(env["send"].await_count,int(ok))
                if ok:
                    self.assertIn("-110",env["send"].await_args.args[2])
                msg.edit_text=AsyncMock()
                q.data="iv:stress:split6"
                env["send"].reset_mock()
                await env["on_button"](None,q)
                self.assertEqual(msg.edit_text.await_count,int(ok))
                env["send"].assert_not_awaited()
                if ok:
                    self.assertIn("عجز 40",msg.edit_text.await_args.args[0])
                    msg.edit_text.side_effect=ValueError("Message is not modified")
                    await env["on_button"](None,q)
                    env["send"].assert_not_awaited()
        asyncio.run(run())
        self.assertEqual(state,{"admins":[20]})
