"""💛 حملة الاهتمام + جرد المشتركين (owner 2026-12-27: «الأغلب مش بيتابع… مين يكمل ومين يخرج ولما يعاوز يرجع يرجع»).

Nothing is ever deleted: a subscriber who says «وقّف» or never answers goes to `care["sleep"]` and stays in
`state["subscribers"]`; scheduled DMs skip sleepers; any message or button press from them wakes them up at once.
"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

TZ = ZoneInfo("Africa/Cairo")
START = "2026-12-27 17:30"          # campaign DMs: 17:30–21:30, resumes the next day from 17:30
FROM_HM, UNTIL_HM = "17:30", "21:30"
WAIT_DAYS = 7                       # no answer and no activity for 7 days after the DM → sleep
ACTIVE_DAYS = 14


def now() -> datetime:
    return datetime.now(TZ)


def S(state: dict) -> dict:
    c = state.setdefault("care", {})
    for k, v in (("sleep", []), ("asked", {}), ("yes", []), ("off", []), ("done", False), ("slept", "")):
        c.setdefault(k, v)
    return c


def touch(state: dict, uid: int) -> bool:
    """Any private message / button. Returns True if the person was asleep and is now back."""
    today = now().strftime("%Y-%m-%d")
    u = state.get("users", {}).get(str(uid))
    if u is not None:
        u["seen"] = today
        u["ts"] = int(now().timestamp())      # the exact time (since 2026-12-29), for «active in the last 24 hours»
    c = state.get("care")
    if c and uid in c.get("sleep", []):
        c["sleep"].remove(uid)
        if uid in c.get("off", []):
            c["off"].remove(uid)
        return True
    return False


def asleep(state: dict) -> set:
    return set((state.get("care") or {}).get("sleep", []))


def signals(state: dict, uid: int) -> list[str]:
    """Why we think this person really uses the bot (empty = silent)."""
    from . import pro as PRO
    k = str(uid)
    u = state.get("users", {}).get(k) or {}
    out = []
    seen = u.get("seen", "")
    if seen and seen >= (now() - timedelta(days=ACTIVE_DAYS)).strftime("%Y-%m-%d"):
        out.append("seen")
    if state.get("pf", {}).get(k):
        out.append("portfolio")
    if u.get("watch"):
        out.append("watch")
    if ((state.get("follow") or {}).get("u", {}).get(k) or {}).get("s"):
        out.append("follow")
    if any(a.get("uid") == uid for a in state.get("alerts", [])):
        out.append("alerts")
    if PRO.is_pro(state, uid):
        out.append("pro")
    if k in (state.get("challenge") or {}).get("players", {}):
        out.append("challenge")
    if (state.get("ref") or {}).get("n", {}).get(k):
        out.append("invited")
    if k in (state.get("interest") or {}).get("asked", {}):
        out.append("asked")
    if k in ((state.get("ai") or {}).get("n") or {}):
        out.append("ai")
    return out


def classify(state: dict) -> dict:
    sleep = asleep(state)
    g = {"active": [], "quiet": [], "never": [], "sleep": []}
    for uid in state.get("subscribers", []):
        if uid <= 0:
            continue
        if uid in sleep:
            g["sleep"].append(uid)
        elif signals(state, uid):
            g["active"].append(uid)
        elif (state.get("users", {}).get(str(uid)) or {}).get("type"):
            g["quiet"].append(uid)
        else:
            g["never"].append(uid)
    return g


def report(state: dict) -> str:
    g = classify(state)
    total = sum(len(v) for v in g.values())
    c = S(state)
    why = {}
    for uid in g["active"]:
        for s in signals(state, uid):
            why[s] = why.get(s, 0) + 1
    names = {"seen": "كلّم البوت آخر 14 يوم", "portfolio": "عنده محفظة", "watch": "بيتابع أسهم", "alerts": "عنده تنبيهات",
             "pro": "برو", "challenge": "في التحدي", "invited": "جاب صحاب", "asked": "سأل عن سهم آخر 3 أيام", "ai": "سأل ميكا النهارده"}
    pct = lambda n: f"{100 * n / total:.0f}٪" if total else "0٪"
    L = ["📋 <b>جرد المشتركين</b>", "",
         f"كلهم: <b>{total}</b>",
         f"🟢 بيستخدموا البوت فعلًا: <b>{len(g['active'])}</b> ({pct(len(g['active']))})",
         f"🟡 ساكتين (اختاروا نوعهم وبس): <b>{len(g['quiet'])}</b> ({pct(len(g['quiet']))})",
         f"⚫ عمرهم ما بدأوا (ولا اختاروا نوع): <b>{len(g['never'])}</b> ({pct(len(g['never']))})",
         f"😴 نايمين (مش بيوصلهم رسايل يومية): <b>{len(g['sleep'])}</b>", ""]
    if why:
        L.append("ليه الـ 🟢 نشيطين (الواحد ممكن يتحسب في كذا سبب):")
        L += [f"• {names.get(k, k)}: {v}" for k, v in sorted(why.items(), key=lambda x: -x[1])]
        L.append("")
    asked = c["asked"]
    if asked:
        L.append(f"💛 حملة الاهتمام: اتسألوا {len(asked)} · قالوا كمّل {len(c['yes'])} · قالوا وقّف {len(c['off'])}"
                 + (f" · اتنيّموا لوحدهم {c['slept']}" if c.get("slept") else f" · اللي ما ردّش بينام بعد {WAIT_DAYS} أيام"))
    L.append("\nمفيش حد بيتمسح: النايم بيرجع أول ما يكتب للبوت أو يدوس أي زرار.")
    return "\n".join(L)


def targets(state: dict) -> list[int]:
    g = classify(state)
    return g["quiet"] + g["never"]


def ask_text(state: dict, uid: int) -> str:
    u = state.get("users", {}).get(str(uid)) or {}
    name = (u.get("name") or "").strip()
    from html import escape
    hi = f"يا {escape(name)}" if name else ""
    return (f"👋 سؤال سريع من ميكا {hi}\n\n"
            "بقالك فترة بتوصلك رسايلي، ومش عارف هي فارقة معاك ولا لأ. مش عايز أزحم عليك برسايل مش بتقراها.\n\n"
            "✅ <b>كمّل</b>: كل حاجة فاضلة زي ما هي.\n"
            "🔕 <b>وقّف الرسايل اليومية</b>: مش هبعتلك حاجة لوحدي، وترجع وقت ما تحب بأي رسالة للبوت.\n\n"
            f"ولو ما ردّتش خلال {WAIT_DAYS} أيام، هوقّف الرسايل اليومية لوحدي، وأول ما تكتبلي أي حاجة ترجع زي الأول.")


def ask_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("✅ كمّل", callback_data="cr:yes"),
                                  InlineKeyboardButton("🔕 وقّف الرسايل", callback_data="cr:off")]])


YES_TEXT = ("🙌 تمام، كمّلنا.\n\nعلشان تستفيد بجد، جرّب واحدة من دول:\n"
            "• اكتب اسم أي سهم (مثلًا: التجاري الدولي) وهيجيلك كارته بأرقام متأكدة\n"
            "• /fair: أكبر الأسهم بالسعر العادل\n"
            "• «تحدي» وبعدها 5 أسهم: تدخل تحدي ميكا بفلوس افتراضية\n"
            "• /key: لينكك، وكل 3 صحاب = 14 يوم برو ببلاش\n\n"
            "ده مش توصية بشرا أو بيع.")
OFF_TEXT = ("🔕 تمام، وقّفت الرسايل اليومية. بياناتك ومحفظتك وتنبيهاتك فاضلين زي ما هما.\n"
            "أول ما تكتبلي أي حاجة أو تدوس أي زرار، كل حاجة ترجع زي الأول 👋")
BACK_TEXT = "👋 أهلًا بيك تاني! الرسايل اليومية رجعت شغالة."


def answer(state: dict, uid: int, yes: bool) -> str:
    c = S(state)
    for lst in (c["yes"], c["off"]):
        if uid in lst:
            lst.remove(uid)
    if yes:
        c["yes"].append(uid)
        if uid in c["sleep"]:
            c["sleep"].remove(uid)
        return YES_TEXT
    c["off"].append(uid)
    if uid not in c["sleep"]:
        c["sleep"].append(uid)
    return OFF_TEXT


def due_sleep(state: dict) -> list[int]:
    """People asked ≥ WAIT_DAYS ago who neither answered nor used the bot since."""
    c = S(state)
    cut = (now() - timedelta(days=WAIT_DAYS)).strftime("%Y-%m-%d %H:%M")
    out = []
    for k, when in c["asked"].items():
        uid = int(k)
        if when > cut or uid in c["yes"] or uid in c["sleep"]:
            continue
        seen = (state.get("users", {}).get(k) or {}).get("seen", "")
        if seen and seen >= when[:10]:
            continue
        out.append(uid)
    return out
