"""🏢 مركز قرارات الشركات: the screens over bot/bizcalc.py (owner's handover directive 10.0, 2026-12-30). Private chats only.

Nothing a person types is stored. The numbers sit inside the bot's own message (a folded list), and a button press reads them back from there, so a
restart in the middle loses nothing and no figure ever travels in callback_data. RAM keeps only «which field are we waiting for».
state["biz"] = {stage admin/all/off, m: day → counts per tool, u: uid → {fav, last} (tool names), lab: notes people agreed to save}."""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from decimal import Decimal as D, InvalidOperation
from html import escape
from zoneinfo import ZoneInfo

from telegram import InlineKeyboardButton as B, InlineKeyboardMarkup
from telegram.constants import ParseMode
from telegram.error import Forbidden, RetryAfter, TelegramError

from . import bizcalc as K
from .deal_review import fmt as f

log = logging.getLogger("bizdesk")
TTL = 1800
WAIT: dict[int, dict] = {}          # uid → {tool, field, vals, own, wiz, at} · {lab: category, at}
MARK = "🔢 الأرقام"
DEMO = "(مثال)"
FOOT = "<i>تقدير على الأرقام دي، مش استشارة مالية.</i>"
GONE = "الأرقام دي مش باينة عندي في الرسالة. ابدأ من هنا تاني."
TZ = ZoneInfo("Africa/Cairo")


# ---------- who, and what is counted ----------

def root(state: dict) -> dict:
    x = state.setdefault("biz", {})
    for k, v in (("stage", "admin"), ("m", {}), ("u", {}), ("lab", []), ("n", 0)):
        x.setdefault(k, v)
    return x


def on(state: dict, uid: int, admins=()) -> bool:
    s = state.get("biz", {}).get("stage", "admin")
    return s == "all" or s == "admin" and (uid in admins or uid in state.get("admins", []))


def count(state: dict, what: str, tool: str) -> None:
    """Totals per day and tool, no people and no numbers."""
    m = root(state)["m"]
    x = m.setdefault(datetime.now(TZ).strftime("%Y-%m-%d"), {})
    x[f"{what}:{tool}"] = x.get(f"{what}:{tool}", 0) + 1
    for old in sorted(m)[:-60]:
        del m[old]


def mine(state: dict, uid: int) -> dict:
    return root(state)["u"].setdefault(str(uid), {})


def forget(state: dict, uid: int) -> None:
    r = state.get("biz")
    WAIT.pop(uid, None)
    if r:
        r.get("u", {}).pop(str(uid), None)
        r["lab"] = [x for x in r.get("lab", []) if x["u"] != uid]


# ---------- numbers ----------

UNITS = {"الف": 1000, "الاف": 1000, "k": 1000, "مليون": 10 ** 6, "ملايين": 10 ** 6, "m": 10 ** 6, "مليار": 10 ** 9}
NUM = re.compile(r"([+-]?)\s*(\d+(?:\.\d+)?|\.\d+)\s*(الاف|الف|مليون|ملايين|مليار|k|m)?(?![\w])")


def number(text: str) -> D | None:
    """One number the way people type it: «١٢٠٠٠», «12,000 جنيه», «12 ألف», «1.5 مليون», «-50000», «10%». Two numbers or a sentence = None."""
    t = text.strip().lower().translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹٫−–", "01234567890123456789.--")).replace("٬", ",").replace("أ", "ا").replace("آ", "ا")
    if len(t) > 40:
        return None
    t = re.sub(r"(?<=\d)[,،](?=\d{3}(?!\d))", "", t)
    m = NUM.search(t)
    if not m or re.search(r"\d", t[:m.start()] + t[m.end():]):
        return None
    rest = re.sub(r"جنيه|جنيها|ج\.?م?|egp|le|دولار|\$|usd|%|٪|في الميه|بالميه|وحده|وحدة|طلب|شهر|شهور|دقيقه|دقيقة|عميل|نقطه|نقطة|[\s.،]", "", t[:m.start()] + t[m.end():])
    if rest:
        return None
    try:
        return D(m[1] + m[2]) * UNITS.get(m[3] or "", 1)
    except InvalidOperation:
        return None


def plain(x: D) -> str:
    s = f"{x:,f}"
    return (s.rstrip("0").rstrip(".") if "." in s else s)


def block(tool: K.Tool, v: dict, own: set) -> str:
    rows = [f"{x.label}: " + ("—" if v.get(x.key) is None else plain(v[x.key]) + ("" if x.key in own else " " + DEMO)) for x in tool.fields]
    return f"<blockquote expandable>{MARK}\n" + "\n".join(rows) + "</blockquote>"


def read(tool: K.Tool, text: str | None) -> tuple[dict, set] | None:
    """The numbers back from the bot's own message. None if any line is not exactly what `block` writes."""
    lines = (text or "").replace("\u200e", "").split("\n")
    if MARK not in lines:
        return None
    rows = lines[lines.index(MARK) + 1:][:len(tool.fields)]
    if len(rows) != len(tool.fields):
        return None
    v, own = {}, set()
    for x, r in zip(tool.fields, rows):
        if not r.startswith(x.label + ": "):
            return None
        s = r[len(x.label) + 2:].strip()
        if s == "—":
            v[x.key] = None
            own.add(x.key)
            continue
        if not s.endswith(DEMO):
            own.add(x.key)
        try:
            v[x.key] = D(s.replace(DEMO, "").strip().replace(",", ""))
        except InvalidOperation:
            return None
    return v, own


# ---------- screens: (text, rows) ----------

def nav(key: str = "", *first) -> list:
    return [*first, ("🏢 كل القرارات", "bz:home"), ("🏠 الرئيسية", "bz:main")]


def home(state: dict, uid: int) -> tuple[str, list]:
    u = state.get("biz", {}).get("u", {}).get(str(uid), {})
    first = [k for k in dict.fromkeys(u.get("fav", []) + u.get("last", [])) if k in K.TOOLS]
    order = first + [k for k in K.TOOLS if k not in first]
    stars = set(u.get("fav", []))
    items = [(("⭐ " if k in stars else "") + K.TOOLS[k].name, f"bz:t:{k}") for k in order]
    return ("🏢 <b>مركز قرارات الشركات</b>\n\nإيه القرار اللي قدامك؟ كل أداة فيها مثال جاهز، وتقدر تحط أرقامك رقم رقم.\n\n"
            "اكتب إجماليات بس، من غير أسماء عملاء. ميكا مابتحفظش أرقامك، بس الرسائل بتفضل في المحادثة عندك.",
            [items[i:i + 2] for i in range(0, len(items), 2)] + [[("💡 عندك مشكلة تانية؟", "bz:lab"), ("🏠 الرئيسية", "bz:main")]])


def source(tool: K.Tool, own: set) -> str:
    n = len([x for x in tool.fields if x.key in own])
    return "مثال افتراضي" if not n else "على أرقامك" if n == len(tool.fields) else f"أرقامك في {n} خانة، والباقي مثال"


def result(tool: K.Tool, v: dict, own: set, star: bool = False, link: str = "") -> tuple[str, list]:
    try:
        o = K.run(tool, v)
    except K.Bad as e:
        return f"<b>{tool.ask}</b>\n\n⚠️ {e}\n\n{block(tool, v, own)}", [[("🔢 غيّر الأرقام", f"bz:e:{tool.key}")], nav()]
    miss = [x.label for x in tool.fields if v.get(x.key) is None]
    t = (f"<b>{tool.ask}</b>\n<i>{source(tool, own)}</i>\n\n<b>{o.head}</b>\n\n" + "\n".join(o.lines) + f"\n\n👉 {o.do}"
         + ("\n\n" + "\n".join(f"• {n}" for n in o.notes) if o.notes else "") + (f"\n• ناقص: {'، '.join(miss)}. اللي محتاجهم مش محسوب." if miss else "")
         + f"\n\n{block(tool, v, own)}\n{FOOT}")
    rows = [[("✍️ أرقامي أنا", f"bz:w:{tool.key}") if len(own) < len(tool.fields) / 2 else ("🔢 غيّر رقم", f"bz:e:{tool.key}"),
             ("📊 لو الظروف اتغيّرت", f"bz:s:{tool.key}") if tool.cases else ("🧮 الحسبة", f"bz:h:{tool.key}")]]
    if len(own) < len(tool.fields) / 2:
        rows.append([("🔢 غيّر رقم واحد", f"bz:e:{tool.key}")] + ([("🧮 الحسبة", f"bz:h:{tool.key}")] if tool.cases else []))
    elif tool.cases:
        rows.append([("🧮 الحسبة", f"bz:h:{tool.key}")])
    if tool.key == "ads":
        rows.append([("🧮 أنقذ كام طلب؟ بنفس الأرقام", "bz:r:rescue")])
    rows.append([("★ شيلها من المفضلة" if star else "⭐ للمفضلة", f"bz:v:{tool.key}")] + ([("📤 ابعت الأداة", link)] if link else []))
    return t, rows + [nav()]


def edit(tool: K.Tool, v: dict, own: set) -> tuple[str, list]:
    items = [(f"{x.label}", f"bz:f:{tool.key}:{i}") for i, x in enumerate(tool.fields)]
    return (f"<b>{tool.ask}</b>\n\nاختار الرقم اللي عايز تغيّره. الباقي هيفضل زي ما هو.\n\n{block(tool, v, own)}",
            [items[i:i + 2] for i in range(0, len(items), 2)] + [[("⬅️ النتيجة", f"bz:b:{tool.key}"), ("♻️ رجّع المثال", f"bz:t:{tool.key}")], nav()])


def ask(tool: K.Tool, i: int, v: dict, own: set, wiz: bool, pre: str = "") -> tuple[str, list]:
    x = tool.fields[i]
    unit = {"p": "نسبة من صفر لـ100", "x": "نسبة، بالسالب لو قلّ", "n": "عدد صحيح", "s": "مبلغ، بالسالب لو قلّ", "t": "رقم", "m": "مبلغ"}[x.kind]
    now = "" if v.get(x.key) is None else f"\nدلوقتي: <b>{f(v[x.key])}</b>{'' if x.key in own else ' ' + DEMO}"
    head = f"{i + 1} من {len(tool.fields)} • {tool.start}\n\n" if wiz else ""
    t = f"{pre}<b>{tool.ask}</b>\n{head}اكتب <b>{x.label}</b>\n<i>{unit}{'. ' + x.hint if x.hint else ''}</i>{now}\n\n{block(tool, v, own)}"
    rows = []
    if not wiz and v.get(x.key):
        rows.append([("➖ 10٪", f"bz:d:{tool.key}:{i}"), ("➕ 10٪", f"bz:u:{tool.key}:{i}")])
    if not x.need:
        rows.append([("مش عارفه، سيبه", f"bz:k:{tool.key}:{i}:{int(wiz)}")])
    if wiz:
        rows.append([("▶️ كمّل من هنا", f"bz:c:{tool.key}:{i}")] + ([("⬅️ اللي قبله", f"bz:c:{tool.key}:{i - 1}")] if i else []))
    else:
        rows.append([("⬅️ الأرقام", f"bz:e:{tool.key}"), ("⬅️ النتيجة", f"bz:b:{tool.key}")])
    return t, rows + [nav()]


def scenes(tool: K.Tool, v: dict, own: set) -> tuple[str, list]:
    back = [("⬅️ النتيجة", f"bz:b:{tool.key}"), ("🔢 غيّر رقم", f"bz:e:{tool.key}")]
    try:
        rows, top = K.scenarios(tool, v), K.levers(tool, v)
    except K.Bad as e:
        return f"⚠️ {e}\n\n{block(tool, v, own)}", [back, nav()]
    base = rows[0][1]
    t = f"<b>{tool.ask}</b>\n<i>{source(tool, own)} • {tool.what}</i>\n"
    for name, x in rows:
        t += f"\n{'🟢' if x > 0 else '🔴' if x < 0 else '🟠'} {name}\n<b>{f(x)}</b>" + (f" ({K.signed(x - base)})" if x != base else "") + "\n"
    if top:
        t += "\n<b>أكتر أرقام بتأثر لو اتحسنت 5٪</b>\n" + "\n".join(f"• {a}: {K.signed(b)}" for a, b in top) + "\n"
    return t + f"\nالنسب دي افتراض مننا للاختبار، مش توقع.\n\n{block(tool, v, own)}", [back, nav()]


def how(tool: K.Tool, v: dict, own: set) -> tuple[str, list]:
    return (f"🧮 <b>{tool.ask}</b>\n\n{tool.how}\n\nكل المبالغ لازم تكون بنفس العملة ولنفس المدة. الخانة الفاضية مابتتحسبش صفر، واللي محتاجها مش بيظهر.\n\n{block(tool, v, own)}",
            [[("⬅️ النتيجة", f"bz:b:{tool.key}"), ("🔢 غيّر رقم", f"bz:e:{tool.key}")], nav()])


# ---------- 💡 the problem lab ----------

LAB = {"bot": "🤖 مشكلة في البوت", "stock": "📈 تحليل سهم", "biz": "🏢 مشكلة في مشروعي", "tool": "🧰 أداة محتاجها", "info": "🔎 معلومة مش لاقيها", "idea": "💡 اقتراح"}
PRIVATE = re.compile(r"https?://\S+|t\.me/\S+|@\w{4,}|\S+@\S+\.\w+|(?:[+٠-٩\d][\s\-]?){9,}")


def lab_home() -> tuple[str, list]:
    it = [(n, f"bz:l:{k}") for k, n in LAB.items()]
    return ("💡 <b>عندك مشكلة عايز ميكا يحلها؟</b>\n\nاختار الأقرب.", [it[i:i + 2] for i in range(0, len(it), 2)] + [nav()])


def lab_ask(cat: str) -> tuple[str, list]:
    return (f"<b>{LAB[cat]}</b>\n\nلو وافقت، هنحفظ الكلام اللي هتكتبه ونوع المشكلة علشان الإدارة ترتب التطوير. بيتربط برقم حسابك بس علشان مانعدّش نفس الشخص مرتين، "
            "وعلشان تقدر تمسحه بـ /forgetme. الإدارة بتشوف الكلام من غير اسمك.\n\nماتكتبش أسماء أو تليفونات أو أرقام حسابات أو أسرار شغل.",
            [[("✅ موافق، هكتب", f"bz:y:{cat}"), ("❌ لأ", "bz:lab")], nav()])


def lab_save(state: dict, uid: int, cat: str, text: str) -> str:
    r = root(state)
    today = datetime.now(TZ).strftime("%Y-%m-%d")
    if sum(1 for x in r["lab"] if x["u"] == uid and x["day"] == today) >= 5:
        return "وصلنا منك 5 النهارده، كفاية لبكرة. شكرًا 🙏"
    clean = PRIVATE.sub("[اتشال]", text.strip())[:500]
    if any(x["u"] == uid and x["text"] == clean for x in r["lab"]):
        return "البلاغ ده متسجل بالفعل ✅"
    r["n"] += 1
    r["lab"] = (r["lab"] + [{"id": r["n"], "u": uid, "cat": cat, "text": clean, "day": today}])[-300:]
    return f"✅ اتسجل برقم {r['n']}. بيتراجع مع باقي الطلبات، ومش بنوعد بميعاد. لو غيرت رأيك: /forgetme"


SCORE = ("أثر", "خطر مالي", "إزعاج", "مجهود", "ثقة")


def lab_report(state: dict, arg: str = "") -> str:
    """Admin. Frequency = different people who reported it (counted). The five scores are what the admin typed (a judgement), and say so."""
    r = root(state)
    by = {x["id"]: x for x in r["lab"]}
    m = re.fullmatch(r"(\d+)\s+([1-5])\s+([1-5])\s+([1-5])\s+([1-5])\s+([1-5])", arg)
    if m and int(m[1]) in by:
        by[int(m[1])]["s"] = [int(g) for g in m.groups()[1:]]
    j = re.fullmatch(r"(\d+)\s*=\s*(\d+)", arg)
    if j and int(j[1]) in by and int(j[2]) in by and j[1] != j[2] and "same" not in by[int(j[2])]:
        by[int(j[1])]["same"] = int(j[2])
        for x in r["lab"]:
            if x.get("same") == int(j[1]):
                x["same"] = int(j[2])
    if arg and not (m or j):
        return "كده: <code>/lab 12 4 2 3 3 4</code> = رقم البلاغ ثم أثر، خطر مالي، إزعاج، مجهود، ثقة (1 لـ5).\n<code>/lab 12 = 9</code> = نفس مشكلة رقم 9."
    groups: dict[int, list] = {}
    for x in r["lab"]:
        k = x.get("same") if x.get("same") in by else x["id"]
        groups.setdefault(k, []).append(x)
    rows = []
    for k, xs in groups.items():
        n, s = len({x["u"] for x in xs}), by[k].get("s")
        rows.append((D((s[0] + s[1] + s[2]) * n * s[4]) / s[3] if s else D(-1), n, k, s))
    rows.sort(key=lambda a: (-a[0], -a[1], a[2]))
    if not rows:
        return "💡 مفيش بلاغات محفوظة لسه."
    out = [f"💡 <b>معمل المشاكل</b>: {len(r['lab'])} بلاغ من {len({x['u'] for x in r['lab']})} شخص. عدد الأشخاص متحسوب من البلاغات، والتقييم رأي الإدارة."]
    for p, n, k, s in rows[:15]:
        x = by[k]
        out.append(f"\n<b>#{k}</b> {LAB[x['cat']]} • {n} شخص • " + (f"أولوية {f(p)} (" + "، ".join(f"{a} {b}" for a, b in zip(SCORE, s)) + ")" if s else "لسه متقيّمش") + f"\n{escape(x['text'][:200])}")
    return "\n".join(out)[:3900]


# ---------- Telegram ----------

def keyboard(rows) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[B(a, url=c) if c.startswith("https://") else B(a, callback_data=c) for a, c in r] for r in rows])


def share(tool: K.Tool, me: str) -> str:
    from urllib.parse import quote
    return f"https://t.me/share/url?url={quote(f'https://t.me/{me}?start=bz_{tool.key}')}&text={quote(tool.ask + ' جرّبها بأرقامك في ميكا:')}" if me else ""


def ltr(text: str) -> str:
    """«-7,200» inside Arabic is drawn «7,200-» unless a left-to-right mark comes first."""
    return re.sub(r"(?<![\w\u200e/=#.])([+-]\d)", "\u200e\\1", text)


async def put(bot, uid: int, page, send, msg=None) -> None:
    text, rows = ltr(page[0]), page[1]
    if msg is not None and callable(getattr(msg, "edit_text", None)):
        try:
            await msg.edit_text(text, parse_mode=ParseMode.HTML, reply_markup=keyboard(rows), disable_web_page_preview=True)
            return
        except TelegramError as e:
            if "not modified" in str(e).lower() or isinstance(e, (Forbidden, RetryAfter)):
                return
    await send(bot, uid, text, markup=keyboard(rows))


def expect(uid: int, **x) -> None:
    if len(WAIT) > 5000:
        for k in sorted(WAIT, key=lambda k: WAIT[k]["at"])[:2500]:
            del WAIT[k]
    WAIT[uid] = {**x, "at": time.monotonic()}


def opened(state: dict, uid: int, key: str) -> None:
    u = mine(state, uid)
    u["last"] = ([key] + [k for k in u.get("last", []) if k != key])[:4]
    count(state, "open", key)


async def show(bot, state: dict, uid: int, key: str, send, me: str = "", msg=None) -> None:
    """A tool on its example, or the home screen."""
    WAIT.pop(uid, None)
    t = K.TOOLS.get(key)
    if t:
        opened(state, uid, key)
        await put(bot, uid, result(t, K.example(t), set(), key in mine(state, uid).get("fav", []), share(t, me)), send, msg)
    else:
        await put(bot, uid, home(state, uid), send, msg)


async def button(bot, state: dict, q, data: str, send, admins=(), me: str = "") -> None:
    uid, msg = q.from_user.id, q.message
    if not on(state, uid, admins):
        return
    p = data.split(":")
    act, key = p[1] if len(p) > 1 else "", p[2] if len(p) > 2 else ""
    if act == "lab":
        WAIT.pop(uid, None)
        return await put(bot, uid, lab_home(), send, msg)
    if act in ("l", "y") and key in LAB:
        if act == "l":
            return await put(bot, uid, lab_ask(key), send, msg)
        expect(uid, lab=key)
        return await put(bot, uid, (f"<b>{LAB[key]}</b>\n\nاكتب المشكلة في رسالة واحدة.", [[("❌ إلغاء", "bz:lab")]]), send, msg)
    tool = K.TOOLS.get(key)
    if not tool:
        return await show(bot, state, uid, "", send, me, msg)
    if act == "t":
        return await show(bot, state, uid, key, send, me, msg)
    if act == "w":                                             # my own numbers, from the first question
        opened(state, uid, key)
        v, own = {x.key: None for x in tool.fields}, {x.key for x in tool.fields}
        expect(uid, tool=key, field=0, vals=v, own=own, wiz=True)
        return await put(bot, uid, ask(tool, 0, v, own, True), send, None)
    star = key in mine(state, uid).get("fav", [])
    if act == "r":                                             # the campaign's numbers carried over to «how many orders to rescue»
        src = read(K.TOOLS["ads"], getattr(msg, "text", None))
        v, own = K.example(tool), set()
        if src:
            same = ("spend", "orders", "kept", "price", "cost", "fail")
            v.update({k: src[0][k] for k in same})
            own = {k for k in same if k in src[1]}
            v["save"] = min(v["save"], max(K.ZERO, v["orders"] - v["kept"]))
        opened(state, uid, key)
        return await put(bot, uid, result(tool, v, own, star, share(tool, me)), send, None)
    got = read(tool, getattr(msg, "text", None))
    if not got:
        await send(bot, uid, GONE)
        return await show(bot, state, uid, key, send, me)
    v, own = got
    i = int(p[3]) if len(p) > 3 and p[3].isdigit() and int(p[3]) < len(tool.fields) else None
    WAIT.pop(uid, None)
    if act == "v":
        u = mine(state, uid)
        fav = [k for k in u.get("fav", []) if k != key]
        u["fav"] = fav if star else ([key] + fav)[:10]
        return await put(bot, uid, result(tool, v, own, not star, share(tool, me)), send, msg)
    if act == "e":
        return await put(bot, uid, edit(tool, v, own), send, msg)
    if act == "s":
        return await put(bot, uid, scenes(tool, v, own), send, msg)
    if act == "h":
        return await put(bot, uid, how(tool, v, own), send, msg)
    if act == "f" and i is not None:
        expect(uid, tool=key, field=i, vals=v, own=own, wiz=False)
        return await put(bot, uid, ask(tool, i, v, own, False), send, msg)
    if act == "c" and i is not None:
        expect(uid, tool=key, field=i, vals=v, own=own, wiz=True)
        return await put(bot, uid, ask(tool, i, v, own, True), send)      # a new message: pressing «go on» on the same question must show something
    if act == "k" and i is not None and not tool.fields[i].need:
        v[tool.fields[i].key] = None
        own.add(tool.fields[i].key)
        return await after(bot, state, uid, tool, i, v, own, len(p) > 4 and p[4] == "1", send, me, msg)
    if act in ("u", "d") and i is not None and v.get(tool.fields[i].key) is not None:
        x = tool.fields[i]
        new = v[x.key] * D("1.1" if act == "u" else "0.9")
        new = new.quantize(D(1)) if x.kind == "n" else new.quantize(D("0.01"))
        if x.kind == "n" and new == v[x.key]:
            new += 1 if act == "u" else -1
        try:
            v[x.key] = K.ranged(x, new)
            own.add(x.key)
        except K.Bad:
            pass
    await put(bot, uid, result(tool, v, own, star, share(tool, me)), send, msg)


async def after(bot, state, uid, tool, i, v, own, wiz, send, me, msg=None) -> None:
    """The next question, or the result."""
    if wiz and i + 1 < len(tool.fields):
        expect(uid, tool=tool.key, field=i + 1, vals=v, own=own, wiz=True)
        return await put(bot, uid, ask(tool, i + 1, v, own, True), send, msg)
    if wiz:
        count(state, "done", tool.key)
    await put(bot, uid, result(tool, v, own, tool.key in mine(state, uid).get("fav", []), share(tool, me)), send, msg)


async def text(bot, state: dict, uid: int, msg: str, send, admins=(), me: str = "") -> bool:
    """Private text while a number (or a problem) is expected. True = handled. Anything that isn't a number goes on to the rest of the bot."""
    w = WAIT.get(uid)
    if not w or not on(state, uid, admins) or msg.startswith("/"):
        WAIT.pop(uid, None)
        return False
    if time.monotonic() - w["at"] > TTL:
        del WAIT[uid]
        return False
    if "lab" in w:
        del WAIT[uid]
        await send(bot, uid, lab_save(state, uid, w["lab"], msg), markup=keyboard([nav()]))
        return True
    tool, i = K.TOOLS[w["tool"]], w["field"]
    x = tool.fields[i]
    val = number(msg)
    if val is None:
        if len(re.findall(r"[\d٠-٩]+", msg)) and len(msg) < 40:      # they are answering, but not readably
            await put(bot, uid, ask(tool, i, w["vals"], w["own"], w["wiz"], "محتاج رقم واحد بس، زي 12000 أو «12 ألف».\n\n"), send)
            w["at"] = time.monotonic()
            return True
        del WAIT[uid]
        return False
    try:
        val = K.ranged(x, val)
    except K.Bad as e:
        await put(bot, uid, ask(tool, i, w["vals"], w["own"], w["wiz"], f"⚠️ {e}\n\n"), send)
        return True
    del WAIT[uid]
    v, own = {**w["vals"], x.key: val}, w["own"] | {x.key}
    await after(bot, state, uid, tool, i, v, own, w["wiz"], send, me)
    return True


async def admin(bot, state: dict, uid: int, cmd: str, arg: str, send) -> bool:
    if cmd == "/lab":
        await send(bot, uid, lab_report(state, arg.strip()))
        return True
    r = root(state)
    if arg in ("on", "admin", "off"):
        r["stage"] = {"on": "all"}.get(arg, arg)
        from . import crm as CRM
        CRM.audit(state, uid, f"business centre {arg}")
        await send(bot, uid, {"on": "✅ مركز القرارات اتفتح لكل الأعضاء في الخاص. ترجع بـ /biz admin", "admin": "👀 مركز القرارات للأدمن بس.", "off": "⛔ مركز القرارات اتقفل."}[arg])
        return True
    days = sorted(r["m"])[-7:]
    tot: dict[str, list[int]] = {}
    for d in days:
        for k, n in r["m"][d].items():
            what, t = k.split(":", 1)
            tot.setdefault(t, [0, 0])[what == "done"] += n
    use = "\n".join(f"• {K.TOOLS[t].name}: اتفتحت {a}، كمّلوا أرقامهم للآخر {b}" for t, (a, b) in sorted(tot.items(), key=lambda z: -z[1][0]) if t in K.TOOLS)
    await send(bot, uid, f"🏢 <b>مركز القرارات</b>: {({'all': 'مفتوح للكل', 'admin': 'للأدمن بس', 'off': 'مقفول'})[r['stage']]}\n\n<b>آخر {len(days)} يوم اتسجل فيهم استخدام</b>\n{use or 'مفيش استخدام متسجل لسه.'}\n\n/biz on · /biz admin · /biz off · /lab")
    return True
