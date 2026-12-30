"""♟️ ورشة السهم المصري (owner's order «Mika-EGX», 2026-12-29): the member says what confuses them in their own words and gets an answer, its sums, its source
and one next step. Screens: bot/wscreens.py · sums: bot/wcalc.py · documents: bot/evidence.py · market data: bot/wsdata.py · reading text: bot/wtext.py

What a member types into a calculation lives in this process only (SESS, 30 minutes, private chat, per member). state["ws"]["u"][uid] keeps the last
stock, its price that day, the alerts they asked for and their settings, never a quantity. Members see it only after an admin types /ws on."""
from __future__ import annotations

import asyncio
import copy
import logging
import re
import time
from html import escape
from collections import Counter
from datetime import date, datetime, timedelta
from decimal import Decimal as D

from telegram import InlineKeyboardButton, InlineKeyboardMarkup
from telegram.constants import ParseMode
from telegram.error import TelegramError

from . import crm as CRM, evidence as E, pro as PRO, tipcheck as TP, wcalc as K, wire as WR, wscreens as S, wsdata as W, wtext as T
from .symbols import px, suggest

log = logging.getLogger("workshop")
TTL = 1800
SESS: dict[int, dict] = {}
BUSY: dict[int, set] = {}
ADMINS = lambda state: set(state["admins"])      # noqa: E731  (cron adds ADMIN_IDS)
LAST = {"job": 0.0}


def root(state: dict) -> dict:
    x = state.setdefault("ws", {})
    x.setdefault("stage", "admin")
    x.setdefault("u", {})
    x.setdefault("m", {})
    x.setdefault("still", [])
    return x


def on(state: dict, uid: int, admins=()) -> bool:
    s = root(state)["stage"]
    return s == "all" or s == "admin" and (uid in admins or uid in state["admins"])


def count(state: dict, what: str, tool: str = "") -> None:
    m = root(state)["m"]
    day = datetime.now(W.TZ).strftime("%Y-%m-%d")
    x = m.setdefault(day, {})
    k = f"{what}:{tool}" if tool else what
    x[k] = x.get(k, 0) + 1
    for old in sorted(m)[:-60]:
        del m[old]


def sess(uid: int) -> dict:
    x = SESS.get(uid)
    if x and time.monotonic() - x["at"] > TTL:
        x = {"at": 0, "gen": x["gen"], "data": {}, "sym": "", "tool": "", "stack": [], "wait": None}
        SESS[uid] = x
    if not x:
        if len(SESS) > 5000:
            for k in sorted(SESS, key=lambda k: SESS[k]["at"])[:2500]:
                del SESS[k]
        x = SESS[uid] = {"at": 0, "gen": 0, "data": {}, "sym": "", "tool": "", "stack": [], "wait": None}
    x["at"] = time.monotonic()
    return x


class Ctx:
    """What one screen may see and change. Works on copies: nothing is written before the result is known to be still wanted."""

    def __init__(self, state: dict, uid: int, admins=()):
        x = sess(uid)
        self.state, self.uid, self.data, self.sym, self.tool = state, uid, copy.deepcopy(x["data"]), x["sym"], x["tool"]
        self.mem = copy.deepcopy(root(state)["u"].get(str(uid), {}))
        self.now = datetime.now(W.TZ)
        self.today = self.now.strftime("%Y-%m-%d")
        self.admin = uid in admins or uid in state["admins"]
        self.pro = PRO.is_pro(state, uid)
        cfg = CRM.S(state)["cfg"]
        self.sell = not cfg.get("paused", True) and bool(cfg.get("promo")) and not CRM.no_promos(state, uid)
        self.want = None

    def wait(self, kind: str, tool: str = "", sym: str = "") -> None:
        self.want = {"kind": kind, "tool": tool, "sym": sym}

    def last(self) -> str:
        return self.mem.get("last") or ""

    def recent(self, n: int = 4) -> list[str]:
        r = [self.sym, self.last()] + list(reversed(self.mem.get("seen", {}))) + self.mine()
        return [s for s in dict.fromkeys(r) if s][:n]

    def mine(self) -> list[str]:
        u = self.state["users"].get(str(self.uid), {})
        return list(dict.fromkeys(list(self.state["pf"].get(str(self.uid), {})) + list(u.get("watch", [])) + [f["sym"] for f in self.mem.get("follow", [])]))

    def peek(self, sym: str):
        return self.mem.get("seen", {}).get(sym)

    def seen(self, sym: str, q: dict):
        """The previous look at this stock; remembers this one (unless they turned the memory off)."""
        old = self.peek(sym)
        if not self.mem.get("nomem"):
            s = self.mem.setdefault("seen", {})
            s.pop(sym, None)
            s[sym] = [q["day"], q["close"], q.get("fiscal_period_end_fq")]
            for k in list(s)[:-12]:
                del s[k]
        return old

    def qty_of(self, sym: str):
        q = self.data.get("qty")
        return q if q and self.data.get("qsym") == sym else None


# ---------- one request ----------

FRESH = {"home", "all", "me", "my", "se", "prob", "pick", "wo"}      # no stock attached
INPUTS = {"tp", "qt", "rq", "rp", "rm", "sm", "cm", "ds", "dl", "df", "dq", "db", "af", "sk", "ep", "vx", "pw"}
NOFOOT = FRESH | INPUTS | {"qz", "qa", "ty", "od", "dp", "av", "pg", "rw", "fi", "fo", "calc", "ls", "sc"}
SYM = re.compile(r"[A-Z0-9]{2,12}")


def clean(arg: str) -> str:
    """A callback can be forged: its stock must look like one."""
    parts = arg.split("|")
    return "|".join(p if re.fullmatch(r"[A-Za-z0-9.]{0,14}", p) else "" for p in parts[:5])


def keyboard(rows, name: str, has_back: bool, dirty: bool) -> InlineKeyboardMarkup:
    vote = [b for r in rows for b in r if b[1].startswith(("ws:ok:", "ws:no:"))]
    rows = [[b for b in r if b not in vote] for r in rows]
    first = next((r[0][1] for r in rows if r), "") if name != "home" else ""

    def style(c: str) -> dict:
        """Colour says what a press does: green = an alert is set, red = something is removed, blue = the main next step. Old apps show it plain."""
        s = "success" if c.startswith(("ws:fa:", "ws:fo:")) else "danger" if c.startswith(("ws:fd:", "ws:se:wipe")) else "primary" if c == first or c in ("ws:pick", "ws:prob") and name == "home" else None
        return {"api_kwargs": {"style": s}} if s else {}
    out = [[InlineKeyboardButton(a, url=c) if c.startswith("https://") else InlineKeyboardButton(a, callback_data=c, **style(c)) for a, c in r] for r in rows if r]
    if vote:
        out.append([InlineKeyboardButton(a, callback_data=c) for a, c in vote])
    if name != "home":
        nav = [("⬅️ ارجع", "ws:_b")] if has_back else []
        if dirty:
            nav.append(("🔄 من الأول", "ws:_n"))
        nav.append(("🏠 الرئيسية", "ws:home"))
        out.append([InlineKeyboardButton(a, callback_data=c) for a, c in nav])
    return InlineKeyboardMarkup(out)


def body(text: str, name: str) -> str:
    if len(text) > 3900:
        text = text[:3850].rsplit("\n", 1)[0] + "\n…"
    return text if name in NOFOOT else f"{text}\n{S.FOOT}"


async def show(bot, state: dict, uid: int, token: str, send, q=None, admins=(), push: bool = True, pre: str = "") -> bool:
    """Draws «screen:arg». q = the pressed button (its message is edited). Returns False when a newer request made this one useless."""
    name, _, arg = token.partition(":")
    arg = clean(arg)
    if name not in S.SCREENS:
        name, arg = "home", ""
    x = sess(uid)
    x["gen"] += 1
    gen = x["gen"]
    w = Ctx(state, uid, admins)
    sym = arg.split("|")[0] if name not in FRESH | {"qz", "qa", "am", "pt", "pw", "ch", "pl", "sc", "ty", "hm", "cl", "tp"} else arg.split("|")[-1] if name == "am" else ""
    if sym and SYM.fullmatch(sym):
        if x["sym"] and x["sym"] != sym:
            w.data = {}                       # another stock: its numbers never mix with the old one's
        w.sym = sym
    try:
        text, rows = await asyncio.to_thread(S.SCREENS[name], w, arg)
    except Exception:
        log.exception("screen %s failed", name)
        text, rows = "حصل عطل عندي وأنا بجيب البيانات، ومش هقول رقم مش متأكد منه.\n\nالحاسبات اليدوية شغالة، والمساعدة كمان.", [[("🔄 جرّب تاني", f"ws:{token}"[:64]), ("🧮 احسب بأرقامي", "ws:calc:")], [("💬 المساعدة", "cm:home")]]
    x = sess(uid)
    if x["gen"] != gen:
        return False                          # they pressed or typed something newer meanwhile
    x["data"], x["sym"], x["wait"] = w.data, w.sym, w.want
    x["tool"] = S.PART.get(name) or (name if name in S.TOOL_AR else x["tool"])
    if push and (not x["stack"] or x["stack"][-1] != (f"{name}:{arg}", w.data)):
        x["stack"] = (x["stack"] + [(f"{name}:{arg}", copy.deepcopy(w.data))])[-12:]
    if name == "home":
        x["stack"] = [("home:", {})]
    u = root(state)["u"]
    mem = w.mem
    if w.sym and not mem.get("nomem"):
        mem["last"] = w.sym
    if not mem.get("nomem"):
        d_ = mem.setdefault("days", [])
        if w.today not in d_:
            mem["days"] = (d_ + [w.today])[-15:]
    mem.pop("cb_sent", None)
    u[str(uid)] = mem
    kb = keyboard(rows, name, len(x["stack"]) > 1, bool(w.data))
    text = body(pre + text, name)
    if q is not None:
        try:
            await q.edit_message_text(text, parse_mode=ParseMode.HTML, reply_markup=kb, disable_web_page_preview=True)
            return True
        except TelegramError as e:
            if "not modified" in str(e).lower():
                return True
    await send(bot, uid, text, markup=kb)
    return True


def back(x: dict) -> str:
    """One step back, with the numbers as they were at that step."""
    if x["stack"]:
        x["stack"].pop()
    token, data = x["stack"][-1] if x["stack"] else ("home:", {})
    x["data"] = copy.deepcopy(data)
    return token


# ---------- buttons ----------

async def button(bot, state: dict, q, data: str, send, admins=()) -> None:
    uid = q.from_user.id
    if not on(state, uid, admins):
        await send(bot, uid, "الأداة دي لسه بنجربها. اكتب اسم أي سهم وهجيبلك تحليله.")
        return
    token = data[3:]
    name, _, arg = token.partition(":")
    arg = clean(arg)
    busy = BUSY.setdefault(uid, set())
    if token in busy:
        return                                # the same press twice
    busy.add(token)
    try:
        x = sess(uid)
        if name == "_b":
            await show(bot, state, uid, back(x), send, q, admins, push=False)
        elif name == "_n":
            tool, sym = x["tool"], x["sym"]
            x.update(data={}, wait=None, stack=[("home:", {})])
            await show(bot, state, uid, f"{tool}:{sym}" if tool else "home:", send, q, admins)
        elif name == "home":
            x.update(data={}, wait=None)
            await show(bot, state, uid, "home:", send, q, admins)
        elif name in ("ok", "no"):
            await rated(bot, state, uid, name, arg, send)
        elif name == "nt":
            x["wait"] = {"kind": "still", "tool": arg, "sym": ""}
            await send(bot, uid, "اكتب اللي ناقص في سطر. بيوصل للإدارة من غير اسمك، ومن غير أي أرقام.")
        elif name == "fa":
            await send(bot, uid, follow(state, uid, arg), markup=InlineKeyboardMarkup([[InlineKeyboardButton("⭐ متابعتي", callback_data="ws:my")]]))
        elif name == "fd":
            sym, _, k = arg.partition("|")
            m = root(state)["u"].setdefault(str(uid), {})
            m["follow"] = [f for f in m.get("follow", []) if (f["sym"], f["k"]) != (sym, k)]
            await show(bot, state, uid, "my:", send, q, admins, push=False)
        else:
            if name in S.TOOL_AR:
                count(state, "open", name)
            # inputs and long reads start under the message they were pressed on, so the answer above stays readable
            await show(bot, state, uid, f"{name}:{arg}", send, None if name in INPUTS else q, admins, push=name not in INPUTS)
    finally:
        busy.discard(token)


AFTER = {"why": ("🔔 تابع التغيير", "fo"), "rt": ("⏰ فكّرني قبل المواعيد", "fa+rights"), "fn": ("🔔 بلّغني بالنتيجة الجديدة", "fa+fin"), "wh": ("🔔 بلّغني لو نزل إفصاح", "fa+facts"),
         "nw": ("🔔 بلّغني لو نزل إفصاح", "fa+facts"), "pt": ("🆕 إيه اتغيّر في أسهمي؟", "ch"), "dp": ("🧾 أمري متنفذش ليه؟", "od"), "av": ("💼 محفظتي والسوق", "pt")}


async def photo(bot, state: dict, uid: int, caption: str, send, admins=()) -> bool:
    """A screenshot while a tip is expected: pictures aren't read, the words under one are."""
    if not on(state, uid, admins) or (sess(uid)["wait"] or {}).get("kind") != "tip":
        return False
    if caption and is_tip(state, uid, caption, admins, True):
        return await text(bot, state, uid, caption, send, admins)
    await send(bot, uid, "مبقراش الصور لسه. اكتب التوصية: اسم السهم، سعر الدخول، الهدف، ووقف الخسارة لو موجود.",
               markup=InlineKeyboardMarkup([[InlineKeyboardButton("💳 دي صورة تحويل", callback_data="cm:home"), InlineKeyboardButton("🏠 الرئيسية", callback_data="ws:home")]]))
    return True


async def rated(bot, state, uid, ans, tool, send) -> None:
    x = sess(uid)
    tool = tool if tool in S.TOOL_AR or tool == "ls" else ""
    if x.get("rated") == (tool, len(x["stack"])):
        return
    x["rated"] = (tool, len(x["stack"]))
    count(state, "done" if ans == "ok" else "still", tool)
    if ans == "ok":
        a, c = AFTER.get(tool, ("🆕 إيه اتغيّر في أسهمي؟", "ch"))
        s = x["sym"]
        cb = f"ws:fa:{s}|{c[3:]}" if c.startswith("fa+") and s else f"ws:{c}:{s}" if c in ("fo", "od") else f"ws:{c}"
        if c.startswith("fa+") and not s or c == "fo" and not s:
            a, cb = "🔎 سهم تاني", "ws:pick"
        await send(bot, uid, "تمام 👌", markup=InlineKeyboardMarkup([[InlineKeyboardButton(a, callback_data=cb)]]))
    else:
        await send(bot, uid, "تمام، لسه ما اتحلتش. تختار إيه؟", markup=InlineKeyboardMarkup([[InlineKeyboardButton("✍️ أكتب اللي ناقص", callback_data=f"ws:nt:{tool}")],
                   [InlineKeyboardButton("🆘 مشكلة تانية", callback_data="ws:prob"), InlineKeyboardButton("💬 كلّم الإدارة", callback_data="cm:home")]]))


# ---------- alerts they asked for ----------

ITEMS = {"n": "صافي الربح", "r": "المبيعات", "m": "هامش صافي الربح"}


def item(q: dict, k: str):
    n, r = S.h(q, "net_income_fq_h", 0), S.h(q, "total_revenue_fq_h", 0)
    return n if k == "n" else r if k == "r" else n / r * 100 if n is not None and r else None


def follow(state: dict, uid: int, arg: str) -> str:
    p = (arg.split("|") + ["", ""])[:3]
    sym, k, it = p
    if k not in S.FOLLOW or not SYM.fullmatch(sym or "-") or sym not in T._listed():
        return "مش عارف أسجل التنبيه ده."
    today = datetime.now(W.TZ).strftime("%Y-%m-%d")
    m = root(state)["u"].setdefault(str(uid), {})
    f = m.setdefault("follow", [])
    if any((x["sym"], x["k"], x.get("it", "")) == (sym, k, it) for x in f):
        return "متسجل بالفعل. تلاقيه في «متابعتي»."
    if len(f) >= 20:
        return "وصلت لـ20 تنبيه. امسح واحد من «متابعتي» الأول."
    x = {"sym": sym, "k": k, "at": today}
    if k == "rights":
        ev = E.rights(state, sym, today)
        left = [d_ for d_ in ((ev or {}).get("trade_to"), (ev or {}).get("sub_to")) if d_ and d_ >= today]
        if not left:
            return "مواعيد الحق ده خلصت، فمش هسجل تنبيه على ميعاد فات."
        x["done"] = []
        note = f"هفكرك قبل {' و'.join(E.dmy(d_) for d_ in left)} بـ3 أيام وبيوم. {ev['label']}، فلو الإعلان اتعدل هبلغك بالميعاد الجديد."
    elif k == "fin":
        x["ref"], x["it"] = None, it if it in ITEMS else ""
        note = f"أول ما نتيجة ربع جديد تظهر عند المصدر هبعتلك{' ' + ITEMS[it] + ' قبل وبعد' if it in ITEMS else ' الفرق عن اللي قبله'}."
    else:
        x["ref"] = len([y for y in state.get("facts", []) if y["sym"] == sym])
        x["w"] = [WR.eid(e) for e in WR.of(state, sym) if e["d"] >= x["at"]]
        note = "لو مساهم كبير زوّد أو قلّل، أو نزل كوبون أو مجاني أو تغيير إدارة، هبلغك بالخبر ومصدره."
    f.append(x)
    count(state, "alert", k)
    return f"🔔 اتسجل {S.to(sym)}.\n{note}\n\nرسالة واحدة لكل ميعاد، وتمسحه من «متابعتي»."


def due(state: dict, now: datetime) -> list[tuple[int, str, str]]:
    """[(uid, text, symbol)] and marks them done. Only what a member asked for; nothing about a date that has passed."""
    out, today = [], now.strftime("%Y-%m-%d")
    stopped = set(state.get("stopped", []))
    for k, m in root(state)["u"].items():
        uid = int(k)
        if uid in stopped or not on(state, uid, ADMIN_IDS):
            continue
        for f in list(m.get("follow", [])):
            sym = f["sym"]
            if f["k"] == "rights":
                ev = E.rights(state, sym, today)
                if not ev or ev["phase"] == "done":
                    m["follow"].remove(f)
                    continue
                for key, what in (("trade_to", "آخر يوم لتداول الحق"), ("sub_to", "قفل الاكتتاب")):
                    d_ = ev.get(key)
                    if not d_ or d_ < today:
                        continue
                    left = (date.fromisoformat(d_) - now.date()).days
                    step = 1 if left <= 1 else 3 if left <= 3 else 0
                    tag = f"{key}:{d_}:{step}"
                    if step and tag not in f["done"]:
                        f["done"].append(tag)
                        when = "النهارده" if left == 0 else "بكرة" if left == 1 else f"بعد {left} أيام"
                        out.append((uid, f"⏰ <b>{S.nm(sym)}</b>: {what} {when} ({E.dmy(d_)}).\n{ev['label']}. راجع شركتك، ممكن يكون ميعادها أبدر.\n\n{ev['sources']}", sym))
            elif f["k"] == "fin":
                q = W.quote(sym)
                end = q.get("fiscal_period_end_fq") if q else None
                if not end:
                    continue
                if f.get("ref") is None:
                    f["ref"], f["old"] = end, item(q, f.get("it") or "n")
                elif end > f["ref"]:
                    new, it = item(q, f.get("it") or "n"), f.get("it") or "n"
                    if new is None:
                        continue
                    was, f["ref"], f["old"] = f.get("old"), end, new
                    show_ = (lambda v: S.pct(v, False)) if it == "m" else S.big
                    y = S.quarter(q)
                    out.append((uid, f"📊 <b>{S.nm(sym)}</b>: نتيجة جديدة عن ربع منتهي {S.period(q)}.\n{ITEMS[it]}: {show_(was) + ' ← ' if was is not None else ''}<b>{show_(new)}</b>" +
                                (f"\nنفس الربع من سنة: {S.big(y['n0'])}." if it == "n" and y and not y["clash"] else "") + f"\n\n{S.src_fin(q)}", sym))
            elif f["k"] == "facts":
                got = [e for e in WR.of(state, sym) if e["d"] >= max(f["at"], (now.date() - timedelta(7)).isoformat()) and WR.eid(e) not in f.setdefault("w", [])]
                if got:
                    f["w"] = (f["w"] + [WR.eid(e) for e in got])[-60:]
                    w = Ctx(state, uid)
                    out.append((uid, f"📂 <b>{S.nm(sym)}</b>\n" + "\n".join(S.stake(e) if e["k"] == "own" else S.act(w, e) if e["k"] in S.WHAT else f"• {escape(e['t'])}\n   {E.dmy(e['d'])} · {WR.src(e)}" for e in got[:3]), sym))
                rows = [y for y in state.get("facts", []) if y["sym"] == sym]
                if len(rows) > f.get("ref", 0):
                    f["ref"] = len(rows)
                    y = rows[-1]
                    old = next((z for z in E.all_facts(state) if z["id"] == y.get("replaces")), None)
                    out.append((uid, f"📂 <b>{S.nm(sym)}</b>\n{E.line(y)}\n" + (f"كانت: {E.line(old)}\n" if old and old["value"] != y["value"] else "") + f"{E.LABEL[y['status']]}\n{E.source(y)}", sym))
    return out


ADMIN_IDS: set[int] = set()          # set by cron


async def job(bot, state: dict, now: datetime, send, pause: bool = False) -> None:
    """Every 10 minutes, 09:00–21:00: alerts members asked for, the opt-in pre-session note and the one opt-in «you were away» question."""
    if not 9 <= now.hour < 21 or time.monotonic() - LAST["job"] < 600 or not root(state)["u"]:
        return
    LAST["job"] = time.monotonic()
    if any(f["k"] == "fin" for m in root(state)["u"].values() for f in m.get("follow", [])):
        await asyncio.to_thread(W.exchange)          # one shared read, off the loop
    for uid, text, sym in due(state, now):
        await send(bot, uid, f"{text}\n\n<i>طلبت التنبيه ده بنفسك. تمسحه من «متابعتي».</i>", markup=InlineKeyboardMarkup([[InlineKeyboardButton("❓ افتح التفاصيل", callback_data=f"ws:why:{sym}"), InlineKeyboardButton("⭐ متابعتي", callback_data="ws:my")]]))
    today, stopped = now.strftime("%Y-%m-%d"), set(state.get("stopped", []))
    for k, m in list(root(state)["u"].items()):
        uid = int(k)
        if uid in stopped or not on(state, uid, ADMIN_IDS):
            continue
        if m.get("am") and m.get("am_sent") != today and now.weekday() in (6, 0, 1, 2, 3) and "09:10" <= now.strftime("%H:%M") < "10:00":
            m["am_sent"] = today
            w = Ctx(state, uid)
            text, rows = await asyncio.to_thread(S.ch, w)
            if rows and w.mine():
                await send(bot, uid, "☀️ " + text, markup=keyboard(rows, "ch", False, False))
        n = m.get("cb") or 0
        seen = max(m.get("days") or [m.get("cb_at") or today])
        if n and not m.get("cb_sent") and (now.date() - date.fromisoformat(seen)).days >= n:
            m["cb_sent"] = today
            last = m.get("last")
            await send(bot, uid, "👋 بقالك فترة. " + (f"تحب تشوف إيه اتغيّر في <b>{S.nm(last)}</b> من آخر مرة؟" if last else "تحب تشوف إيه اتغيّر؟") + "\n\n<i>السؤال ده مرة واحدة، وتقفله من الإعدادات.</i>",
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton("🆕 وريني", callback_data=f"ws:st:{last}" if last else "ws:home"), InlineKeyboardButton("🔕 ما تسألنيش تاني", callback_data="ws:se:cb0")]]))


# ---------- what they typed ----------

def result(uid: int, text: str, rows) -> str:
    sess(uid)["data"]["res"] = [text, rows]
    return "res:"


MINE = "\n\n🧮 محسوب من أرقامك."
HINT = {"qty": "اكتب رقم واحد، زي <code>1000</code> أو «ألف».", "book": "محتاج في كل سطر رقمين: الكمية وبعدها السعر. لو مستوى ناقص، سيبه بدل ما تخمّنه.",
        "lots": "اكتبها كده: <code>100 ب 10 و 50 ب 13</code>", "weights": "كل سطر: الوزن وبعده الحركة، ومجموع الأوزان لحد 100. زي <code>60 -2</code>"}


def feed(state: dict, uid: int, want: dict, text: str) -> str | None:
    """Uses the typed text for the question that is open. → the next screen, "?hint" when it can't be read, None when it isn't an answer at all."""
    x = sess(uid)
    d_, kind, sym = x["data"], want["kind"], want.get("sym") or x["sym"]
    v = T.nums(text)
    if kind == "sym":
        got = T.stock(text)
        if got:
            x["guess"] = None if got[1] else got[0]
            return f"{want.get('tool') or 'st'}:{got[0]}"
        return "?sym" if len(text.split()) <= 3 and not v else None
    if kind == "still":
        t = CRM.redact(text)
        still = root(state)["still"]
        still.append({"t": re.sub(r"\d+", "#", t)[:120], "k": want.get("tool", ""), "d": datetime.now(W.TZ).strftime("%Y-%m-%d")})
        del still[:-300]
        return "!وصلت، شكرًا. بنشوف الأسئلة دي وبنضيف إجاباتها."
    n = T.qty(text, d_.get("dqty") if kind == "dqty" else None)
    if not v and n is None:
        return None
    if kind in ("qty", "rights", "rshares", "dqty"):
        if n is None or n <= 0 or n != int(n) or n > 10 ** 11:
            return "?" + HINT["qty"]
        if kind == "qty":
            d_.update(qty=n, qsym=sym)
            return f"why:{sym}"
        if kind == "rights":
            d_["rights"] = n
            return f"rr:{sym}"
        if kind == "rshares":
            d_["rshares"] = n
            d_.pop("rights", None)
            return f"rr:{sym}"
        d_["dqty"] = n
        return f"dr:{sym}" if d_.get("book") else f"db:{sym}"
    if kind in ("rprice", "limit", "fee", "lfees"):
        if len(v) != 1 or v[0] < 0 or kind != "lfees" and v[0] == 0 or kind == "fee" and v[0] > 10:
            return "?اكتب رقم واحد أكبر من صفر." + (" النسبة المعتادة أقل من 1%." if kind == "fee" else "")
        d_[kind] = v[0]
        return {"rprice": "rr", "limit": "dr", "fee": "dr", "lfees": "ar"}[kind] + f":{sym}"
    if kind == "book":
        p = T.pairs(text)
        if not p:
            return "?" + HINT["book"]
        d_.update(book=p, snap=datetime.now(W.TZ).strftime("%H:%M"), limit=None)
        return f"dr:{sym}"
    if kind == "lots":
        p = T.lots(text)
        if not p:
            return "?" + HINT["lots"]
        if p["sell"] and p["sell"] > sum(q for q, _ in p["buys"]):
            return "?بعت أكتر من اللي اشتريته. راجع الكميات."
        d_.update(lots={k: p[k] for k in ("buys", "sell", "sprice")}, lfees=p["fees"], method=None)
        return f"ar:{sym}"
    if kind == "gap":
        if len(v) != 2 or min(v) <= 0:
            return "?محتاج رقمين بس: رقم برنامجك وبعده رقم الشارت."
        d_["gap"] = v
        return f"pr:{sym}"
    if kind == "weights":
        p = T.weights(text)
        if not p:
            return "?" + HINT["weights"]
        c = K.weights(*p)
        t = [f"🧮 <b>محفظتك {S.pct(c['ret'])}</b>\n"] + [f"• {a}: {S.num(w_)}% × {S.pct(ch)} = {S.num(k)} نقطة" for a, w_, k, ch in c["rows"]]
        if c["cash"] > 0:
            t.append(f"• كاش: {S.num(c['cash'])}% من غير حركة")
        if c["gap"] is not None:
            t.append(f"\nالمؤشر {S.pct(p[1])}، يبقى الفارق <b>{S.num(c['gap'])} نقطة مئوية</b>.")
        return result(uid, "\n".join(t) + "\n\nالأوزان المفروض تكون بداية اليوم، ومن غير إيداع أو سحب في النص." + MINE, [[("✏️ أرقام تانية", "ws:pw")], S.rate("pt")])
    try:
        return manual(uid, kind, sym, v)
    except (ValueError, ArithmeticError) as e:
        return f"?{e}" if isinstance(e, ValueError) and str(e) else "?الأرقام دي مش راكبة على بعض. راجعها."


def manual(uid: int, kind: str, sym: str, v: list[D]) -> str:
    n, c = S.num, "ws:calc:" + sym
    if kind == "rmanual":
        if len(v) != 3 or min(v) < 0 or v[0] <= 0 or v[1] <= 0:
            return "?محتاج 3 أرقام: عدد الحقوق، سعر الاكتتاب، سعر الحق (أو 0)."
        p = v[2] or None
        a, b, h = K.rights(v[0], v[0], v[1], right_price=p), K.rights(v[0], 0, v[1], right_price=p), K.rights(v[0], int(v[0] / 2), v[1], right_price=p)
        t = f"🎟 <b>{n(v[0])} حق</b>\n\n<b>تكتتب بيهم كلهم:</b> تدفع <b>{n(a['pay'])} ج</b> وتاخد {n(v[0])} سهم.\n"
        t += (f"<b>تبيعهم كلهم:</b> يدخلك <b>{n(b['get'])} ج</b> قبل العمولة.\n<b>نص ونص:</b> تدفع {n(h['pay'])} ج، ويدخلك {n(h['get'])} ج.\n" if p else "<b>البيع:</b> محتاج سعر الحق من برنامجك.\n")
        return result(uid, t + "<b>تسيبهم ينتهوا:</b> القيمة بتروح من غير مقابل.\n\nراجع في الإعلان آخر يوم تداول للحق وآخر يوم اكتتاب، مش بيبقوا نفس اليوم." + MINE, [[("✏️ أرقام تانية", f"ws:rm:{sym}")], S.rate("rt")])
    if kind == "split":
        if len(v) != 4 or min(v) <= 0:
            return "?محتاج 4 أرقام: عدد أسهمك، متوسطك، بقى كام سهم، مقابل كام سهم."
        r = K.split(*v)
        t = (f"🔀 <b>قبل وبعد</b>\n\nعدد الأسهم: {n(v[0])} ← <b>{n(r['qty'])}</b>\nمتوسط السعر: {n(v[1], 4)} ← <b>{n(r['avg'], 4)}</b>\nتكلفتك: {n(r['cost'])} ج زي ما هي\n\n"
             f"السعر على الشاشة المفروض ينضرب في {n(r['factor'], 4)}. ده تقسيم، مش مكسب ولا خسارة.")
        if r["frac"]:
            t += f"\n\nفيه كسر {n(r['frac'], 4)} سهم. طريقة تعويضه مكتوبة في الإعلان."
        return result(uid, t + "\n\nميعاد ظهور الأسهم في حسابك مكتوب في الإعلان، ما أقدرش أحدده." + MINE, [[("✏️ أرقام تانية", f"ws:sm:{sym}")], S.rate("sp")])
    if kind == "coupon":
        if len(v) not in (2, 3) or min(v) < 0 or v[0] <= 0 or v[1] <= 0 or len(v) == 3 and v[2] >= 100:
            return "?محتاج عدد الأسهم والكوبون للسهم، ونسبة الخصم لو عارفها."
        g = v[0] * v[1]
        net = g * (100 - v[2]) / 100 if len(v) == 3 else None
        return result(uid, f"💵 <b>الكوبون</b>\n\n{n(v[0])} × {n(v[1], 4)} = <b>{n(g)} ج</b> قبل أي خصم." + (f"\nبعد خصم {n(v[2])}%: <b>{n(net)} ج</b>." if net is not None else "\nالضريبة والمصاريف مش محسوبة.") +
                      f"\n\nأول جلسة من غير الكوبون السعر المرجعي بينزل حوالي {n(v[1], 4)} ج للسهم، والفلوس بتوصلك يوم الصرف. بين اليومين الكوبون <b>مستحق ولسه ما اتصرفش</b>، فما تحسبوش مرتين." + MINE, [[("✏️ أرقام تانية", f"ws:cm:{sym}")], S.rate("sp")])
    if kind == "stake":
        if len(v) != 4 or min(v) < 0 or min(v[1], v[3]) <= 0 or v[0] > v[1] or v[2] > v[3]:
            return "?محتاج 4 أرقام: أسهمه قبل، إجمالي الشركة قبل، أسهمه بعد، الإجمالي بعد. وبنفس الوحدة."
        r = K.stake(*v)
        s = ("عدد أسهمه <b>ما اتغيّرش</b>. النسبة نزلت لأن إجمالي الأسهم زاد، يعني تخفيف مش بيع." if r["shares"] == 0 and r["pp"] < 0 else "مفيش تغيير." if r["shares"] == 0 and not r["pp"] else
             f"عدد أسهمه {'زاد' if r['shares'] > 0 else 'قل'} {n(abs(r['shares']))}." if r["shares"] else "عدد أسهمه ما اتغيّرش، والنسبة زادت لأن إجمالي الأسهم قل.")
        return result(uid, f"👥 <b>النسبة: {n(r['p0'])}% ← {n(r['p1'])}%</b>\n\n{s}\n\n• أثر تغيّر إجمالي الأسهم: {n(r['dilution'])} نقطة\n• أثر تغيّر أسهمه هو: {n(r['own'])} نقطة\n\nلو حصل تجزئة أو مجاني بين التاريخين، وحّد الأرقام الأول. والنسبة لوحدها ما تثبتش بيع." + MINE,
                      [[("✏️ أرقام تانية", f"ws:sk:{sym}")], S.rate("wh")])
    if kind == "eps":
        if len(v) != 4 or min(v[1], v[3]) <= 0:
            return "?محتاج 4 أرقام: ربح قديم، أسهم قديمة، ربح جديد، أسهم جديدة."
        r = K.eps(*v)
        g = lambda a, d0: S.pct(a) if a is not None else f"الفرق {n(d0, 4)}، والنسبة ملهاش معنى لأن الأساس مش موجب"      # noqa: E731
        return result(uid, f"📐 <b>الأرباح ونصيب السهم</b>\n\nالربح: {n(v[0])} ← {n(v[2])} ({g(r['profit'], v[2] - v[0])})\nنصيب السهم: {n(r['e0'], 4)} ← <b>{n(r['e1'], 4)}</b> ({g(r['eps'], r['e1'] - r['e0'])})\nعدد الأسهم: {S.pct(r['shares'])}\n\n"
                      + ("الربح زاد، بس اتقسم على عدد أسهم أكبر." if r["profit"] and r["eps"] is not None and r["profit"] > 0 > r["eps"] else "نصيبك بيتحدد بالربح وعدد الأسهم مع بعض.") +
                      "\n\nلو الزيادة مجاني أو تجزئة، أرقام السنة القديمة لازم تتعدل الأول." + MINE, [[("✏️ أرقام تانية", f"ws:ep:{sym}")], S.rate("fn")])
    if kind == "volx":
        if len(v) not in (2, 4) or min(v) <= 0:
            return "?محتاج رقمين (الإجمالي وأكبر صفقة)، أو 4 بالوسيطين."
        r = K.without_biggest(*v)
        t = f"✂️ <b>من غير أكبر صفقة</b>\n\nأكبر صفقة = <b>{n(r['share'])}%</b> من التداول.\nالباقي: <b>{n(r['rest'])} ج</b>."
        if len(v) == 4:
            t += f"\n\nالنشاط الكلي: <b>{n(r['raw_x'])}×</b> المعتاد.\nبعد حذف أكبر صفقة من كل يوم: <b>{n(r['rest_x'])}×</b>.\n\n" + ("يعني من غير الصفقة دي، النشاط أقل من المعتاد." if r["rest_x"] < 1 < r["raw_x"] else "يعني النشاط مش واقف على صفقة واحدة." if r["rest_x"] >= 1 else "")
        else:
            t += "\n\nعشان نقول طبيعي ولا لأ، محتاجين نفس الرقم في أيام قبل كده بعد نفس الحذف."
        return result(uid, t + "\n\nده مش بيقول السعر كان هيعمل إيه من غيرها، ولا مين عملها." + MINE, [[("✏️ أرقام تانية", f"ws:vx:{sym}")], S.rate("vo")])
    return "?مش فاهم الأرقام دي."


_CMD = ("/", "نبهني", "نبّهني", "ذكرني", "اشتريت", "شريت", "تابع ", "قارن", "تنبيه", "تحدي")
_BACK = {"ارجع", "رجوع", "رجعني", "ورا"}
_AGAIN = {"ابدا من جديد", "من الاول", "ابدا من الاول"}
_GO = {"كمل", "نكمل", "كمل من مكاننا"}


def is_tip(state: dict, uid: int, msg: str, admins=(), forwarded: bool = False) -> bool:
    """A pasted tip is about a stock, whatever it says about VIP groups and paying: it must not reach the subscription answers. A member's own «stop» always wins."""
    if not on(state, uid, admins) or msg.startswith("/"):
        return False
    waiting = (sess(uid)["wait"] or {}).get("kind") == "tip"
    if not (TP.looks(msg) or waiting and len(msg.split()) > 2 and (p := TP.parse(msg)) and p["sym"] and (p["target"] or p["entry"] or p["claims"])):
        return False
    from . import intent as I
    return forwarded or not (I.classify(msg).out or I.N.maybe_withdraw(I.normalize(msg)))


async def text(bot, state: dict, uid: int, msg: str, send, admins=()) -> bool:
    """Private text. True = handled here."""
    if not on(state, uid, admins):
        return False
    x, t = sess(uid), T.light(msg)
    want = x["wait"]

    async def go(token: str, pre: str = "") -> bool:
        k = token.split(":")[0]
        if k in S.TOOL_AR:
            count(state, "open", k)
        await show(bot, state, uid, token, send, None, admins, push=k not in INPUTS, pre=pre)
        return True
    if t in _BACK and x["stack"]:
        return await show(bot, state, uid, back(x), send, None, admins, push=False) or True
    if t in _AGAIN:
        x.update(data={}, wait=None, stack=[("home:", {})])
        return await go("home:")
    if t in _GO:
        last = x["sym"] or root(state)["u"].get(str(uid), {}).get("last")
        return await go(f"{x['tool'] if x['tool'] in S.TOOL_AR and x['tool'] not in ('qz',) else 'st'}:{last}" if last else "home:")
    if t in ("الورشه", "ورشه السهم", "الرئيسيه", "الصفحه الرئيسيه"):
        return await go("home:")
    if t in ("عندي مشكله في السهم", "مشكله في السهم", "عندي مشكله في سهم"):
        return await go("prob:")
    waiting = bool(want and want["kind"] == "tip")
    if t in ("كاشف التوصيه", "كاشف التوصيات", "افحص توصيه", "افحص التوصيه", "جالي توصيه", "جاتلي توصيه", "عندي توصيه", "وصلتني توصيه", "التوصيه دي حقيقيه", "التوصيه دي صح"):
        return await go("tp:")
    if not msg.strip().startswith(_CMD) and (TP.looks(msg) or waiting and not T.tool(msg)):
        p = TP.parse(msg)
        if p and p["sym"]:
            if x["sym"] != p["sym"]:
                x["data"] = {}
            x["sym"], x["data"]["tip"] = p["sym"], p
            return await go(f"tk:{p['sym']}", "" if p["sure"] else f"🔎 افتكرتك تقصد <b>{S.nm(p['sym'])}</b>.\n\n")
        if waiting and (p or len(msg.split()) > 3):
            await send(bot, uid, "مش لاقي اسم السهم في الكلام ده. ابعت التوصية تاني ومعاها اسم السهم أو كوده، زي <code>COMI</code>.",
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 الرئيسية", callback_data="ws:home")]]))
            return True
    if waiting:
        want = x["wait"] = None                   # they moved on to something else
    tool = T.tool(msg)
    if not want:                               # a ledger or an order book typed again, corrected
        p = T.lots(msg)
        if p and (p["sell"] or x["tool"] == "av"):
            want = {"kind": "lots", "sym": x["sym"]}
        elif x["tool"] == "dp" and x["data"].get("dqty") and "\n" in msg and T.pairs(msg):
            want = {"kind": "book", "sym": x["sym"]}
    if want and not (tool and want["kind"] not in ("still", "lots")) and not (msg.strip().startswith(_CMD) and want["kind"] not in ("lots",)):
        # another stock named while a number was expected: it isn't the answer
        r = feed(state, uid, want, msg)
        if r and r[0] == "!":
            x["wait"] = None
            await send(bot, uid, r[1:])
            return True
        if r == "?sym":
            near = [s for s in suggest(msg, 4) if s in T._listed()]
            await send(bot, uid, "مش لاقي السهم ده بالظبط." + (" تقصد واحد من دول؟" if near else " اكتب كوده، زي <code>COMI</code>، أو اسمه زي ما بتنطقه."),
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton(S.nm(s), callback_data=f"ws:{want.get('tool') or 'st'}:{s}")] for s in near] + [[InlineKeyboardButton("🏠 الرئيسية", callback_data="ws:home")]]))
            return True
        if r and r[0] == "?":
            await send(bot, uid, r[1:], markup=InlineKeyboardMarkup([[InlineKeyboardButton("🔄 من الأول", callback_data="ws:_n"), InlineKeyboardButton("🏠 الرئيسية", callback_data="ws:home")]]))
            return True
        if r:
            g = x.pop("guess", None)
            return await go(r, f"🔎 افتكرتك تقصد <b>{S.nm(g)}</b>.\n\n" if g else "")
    if msg.strip().startswith(_CMD):
        return False
    got = T.stock(msg) if tool else None
    if tool:
        sym = got[0] if got else x["sym"] if x["sym"] and time.monotonic() - x["at"] < TTL else ""
        if not sym and tool == "why" and T.HOLD.search(t) is None and not T.SELF.search(t):
            return False                          # «ليه نزل؟» with nothing to attach it to
        if tool in ("pt", "ch", "hm", "cl"):
            return await go(f"{tool}:")
        pre = f"🔎 افتكرتك تقصد <b>{S.nm(got[0])}</b>.\n\n" if got and not got[1] else ""
        if tool == "dp" and (n := T.qty(msg)) and n == int(n) and not re.search("جنيه|ج\\b", t):       # the amount was already said: straight to the order book
            x["data"].update(side="buy" if "اشتر" in t or "شرا" in t else "sell", dqty=n, book=None, limit=None, cum=False, fee=None)
            return await go(f"db:{sym}", pre)
        if tool == "why" and got:
            n = T.qty(msg)
            if n and n == int(n):
                x["data"].update(qty=n, qsym=sym)
        return await go(f"{tool}:{sym}", pre)
    return await context(state, uid, x, msg, t, go)


def guess(state: dict, uid: int, msg: str, admins=()) -> list:
    """Nothing understood it: the closest workshop questions as buttons, or []. Never an answer by itself."""
    if not on(state, uid, admins) or T.OUR.search(T.norm(msg)) or (T.MARKET.search(T.norm(msg)) and not re.search("محفظتي|وانا|اسهمي", T.norm(msg))) or T._LEARN.search(T.norm(msg)) or len(msg.split()) < 3:
        return []
    r = T.nearest(msg)
    if not r or r[0][0] == "none" or r[0][1] < .7:
        return []
    got = T.stock(msg)
    sym = got[0] if got and got[1] else sess(uid)["sym"]
    return [[InlineKeyboardButton(S.TOOL_AR[k], callback_data=f"ws:{k}:{'' if k == 'pt' else sym}")] for k, s in r[:4] if k != "none" and s >= .55 * r[0][1]][:3]


async def context(state, uid, x, msg: str, t: str, go) -> bool:
    """Follow-ups that only make sense after an answer: «طب لو معايا ألف؟», «طب لو بعت نصهم؟», «أنا معايا ألف حق مش ألف سهم»."""
    d_, sym, tool = x["data"], x["sym"], x["tool"]
    today = datetime.now(W.TZ).strftime("%Y-%m-%d")
    named = T.stock(msg) if T.HOLD.search(t) else None        # the name search is the slow part: only when it can matter
    if named:
        sym = named[0]
        n = T.qty(msg)
        if n is None:
            return False
        if sym != x["sym"]:
            d_ = x["data"] = {}
        x["sym"] = sym
    if not sym or len(t.split()) > 12:
        return False
    m = re.search(r"\bال?حق(?:وق)? (?:ب|بسعر|سعره?|عامل)\s*(\d+(?:[.,]\d+)?)|سعر الحق(?:وق)?\D{0,12}(\d+(?:[.,]\d+)?)", t)
    if m and d_.get("rights"):
        d_["rprice"] = T.nums(m.group(1) or m.group(2))[0]
        return await go(f"rr:{sym}")
    base = d_.get("rights") or d_.get("rshares") or d_.get("dqty") or d_.get("qty")
    n = T.qty(msg, base)
    if n is None or n <= 0 or n != int(n):
        return False
    ev = E.rights(state, sym, today)
    live = bool(ev and ev["phase"] != "done")
    # which of two readings: the unit they wrote next to the first number wins («ألف حق مش ألف سهم»)
    first = re.split(r"\bمش\b", t)[0]
    r, s = bool(T.RIGHT.search(first)), bool(T.SHARE.search(first))
    sells, holds = bool(T.HALF.search(t)), bool(T.HOLD.search(t))
    if not (r or s or sells or holds or re.fullmatch(r"(?:طب |طيب )?(?:و)?لو \S+(?: \S+)?", t)):
        return False
    if sells and d_.get("rights") and not s:
        total = d_["rights"]
        d_["sell"] = min(n, total)
        return await go(f"rs:{sym}")
    if r and not s or r and live:
        d_["rights"] = n
        d_.pop("rshares", None)
        return await go(f"rr:{sym}" if ev else f"rm:{sym}")
    if tool == "dp" and d_.get("book"):
        d_["dqty"] = n
        return await go(f"dr:{sym}")
    if sells:
        d_.update(side="sell", dqty=n, book=None, limit=None, cum=False, fee=None)
        return await go(f"db:{sym}", f"💧 بيع <b>{S.num(n)}</b> سهم {S.nm(sym)}: الحصيلة بتتحدد من الطلبات، مش من آخر سعر.\n\n")
    if live and s:
        d_["rshares"] = n
        d_.pop("rights", None)
        return await go(f"rr:{sym}")
    if live and d_.get("rights"):
        d_["rights"] = n
        return await go(f"rr:{sym}")
    if live:
        d_["n?"] = n
        return await go(f"rw:{sym}")
    d_.update(qty=n, qsym=sym)
    return await go(f"why:{sym}")


# ---------- admin ----------

def usage(state: dict) -> str:
    r = root(state)
    days = sorted(r["m"])[-7:]
    c = Counter()
    for d_ in days:
        c.update(r["m"][d_])
    tools = Counter({k[5:]: v for k, v in c.items() if k.startswith("open:")})
    t = [f"📈 <b>آخر {len(days)} أيام مسجلة</b>"]
    for k, v in tools.most_common(12):
        t.append(f"• {S.TOOL_AR.get(k, k)}: فتح {v} · اتحلت {c['done:' + k]} · لسه {c['still:' + k]}")
    if not tools:
        t.append("لسه مفيش استخدام متسجل.")
    now = datetime.now(W.TZ).date()
    old = [m["days"] for m in r["u"].values() if m.get("days") and (now - date.fromisoformat(m["days"][0])).days >= 7]
    back = sum(any(0 < (date.fromisoformat(b) - date.fromisoformat(a[0])).days <= 7 for b in a) for a in old)
    t.append(f"\nرجعوا خلال 7 أيام: {f'{back} من {len(old)}' if old else 'لسه مفيش حد كمّل 7 أيام'}. (اللي نافذتهم لسه ما كملتش: {len(r['u']) - len(old)})")
    t.append(f"تنبيهات اتطلبت: {sum(v for k, v in c.items() if k.startswith('alert:'))}")
    words = Counter(CB_norm(y["t"]) for y in r["still"])
    if words:
        t.append("\n<b>أسئلة «لسه» (من غير أسماء)</b>\n" + "\n".join(f"• {S.escape(a)} ×{b}" for a, b in words.most_common(8)))
    return "\n".join(t)


def CB_norm(s: str) -> str:
    return " ".join(T.light(s).split())


def coverage(state: dict) -> str:
    c = W.coverage()
    if not c:
        return "📡 مصدر الأسعار مش بيرد دلوقتي، فمفيش قياس تغطية."
    f = E.all_facts(state)
    has = lambda p: len({x["sym"] for x in f if x["field"].startswith(p)})      # noqa: E731
    n = c["n"]
    why = {"سعر آخر جلسة": "ما اتداولش", "متوسط التنفيذ والحجم المعتاد": "ناقص عند المصدر", "ربع ومقارنه من سنة": "ربع ناقص", "نصيب السهم سنتين": "سنة ناقصة", "كاش التشغيل": "القوائم ناقصة", "مكرر ربحية": "خسرانة أو ناقصة"}
    rows = [f"• {k}: {v} من {n} (الباقي: {why[k]})" for k, v in c["tools"].items()]
    rows += [f"• حق اكتتاب بمستند: {has('rights.')} من {n}", f"• ملكية مفصلة بمستند: {has('owner:')} من {n}", f"• إدارة بمستند: {len({x['sym'] for x in f if x['field'] in ('chair', 'ceo', 'md')})} من {n}",
             f"• صانع سوق بمستند: {has('maker')} من {n}"]
    ev = WR.everything(state)
    n_ = lambda *ks: len({e["s"] for e in ev if e["k"] in ks})      # noqa: E731
    rows += [f"• من الصحف: أي خبر {len({e['s'] for e in ev})}، حركة مساهم {n_('own')}، كوبون أو مجاني أو تجزئة أو حق {n_('cash', 'free', 'split', 'right')}، إدارة {n_('mgmt')} من {n}", "• " + S.read_at(Ctx(state, 0))]
    return f"📡 <b>التغطية</b> (أسهم مقيدة عند TradingView، قياس {c['at']:%d/%m %H:%M}، جلسة {E.dmy(c['day'])})\n\n" + "\n".join(rows) + "\n\nالمستندات بتتضاف بـ /fact بعد ما تفتحها."


CARDS = [("نسبة المساهم نزلت من 10% لـ8%… باع كام سهم؟", 0), ("على الشاشة 100 ألف. لو بعت على الطلبات الظاهرة، هيدخل كام قبل العمولة؟", 1), ("أرباح الشركة زادت 20% ونصيب السهم قلّ 20%. الاتنين صح إزاي؟", 2), ("الحق لسه ظاهر في المحفظة. هل لسه ينفع يتباع؟", 3)]


async def admin(bot, state: dict, uid: int, cmd: str, arg: str, send, admins=()) -> bool:
    if cmd == "/ws":
        if arg in ("on", "admin", "off"):
            root(state)["stage"] = {"on": "all"}.get(arg, arg)
            CRM.audit(state, uid, f"workshop {arg}")
            await send(bot, uid, {"on": "✅ الورشة اتفتحت لكل الأعضاء في الخاص. ترجع بـ /ws admin", "admin": "👀 الورشة للأدمن بس.", "off": "⛔ الورشة اتقفلت، والبوت زي الأول."}[arg])
            return True
        st = {"all": "مفتوحة للكل", "admin": "للأدمن بس", "off": "مقفولة"}[root(state)["stage"]]
        cov = await asyncio.to_thread(coverage, state)
        await send(bot, uid, f"♟️ <b>ورشة السهم</b>: {st}\n\n{usage(state)}\n\n{cov}\n\n/ws on · /ws admin · /ws off · /fact · /facts RUBX · /wspreview")
    elif cmd == "/fact":
        ok, t = E.add(state, arg, uid, datetime.now(W.TZ).strftime("%Y-%m-%d"), lambda s: s in T._listed()) if arg else (False, E.HELP)
        await send(bot, uid, t)
    elif cmd == "/facts":
        s = arg.upper()
        await send(bot, uid, E.listing(state, s) if s in T._listed() else "اكتب الكود، زي <code>/facts RUBX</code>")
    elif cmd == "/wspreview":
        from . import wcard
        await send(bot, uid, "🖼 <b>معاينة داخلية</b>: 4 كروت ببيانات تدريب، مش منشورة ومش هتتنشر من هنا.")
        for title, i in CARDS:
            png = await asyncio.to_thread(wcard.card, title, S.QUIZ[i][2])
            await bot.send_photo(uid, png, caption="معاينة ليك بس. بيانات تدريب.")
    else:
        return False
    return True
