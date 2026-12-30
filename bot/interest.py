"""Follow-ups for people who asked about a stock.

Anyone who asks the bot about a stock (analysis card in private, or a reply in a group)
is remembered for that stock for INTEREST_DAYS. If, in that time, the stock moves
BIG_MOVE% in a day or hits a target the bot announced, they get one private message.
Limits: one message per stock per person per day, MAX_PER_DAY a day per person, and a
"don't send me about this stock" button. People who already watch/hold the stock are
skipped (they get the regular watchlist alerts).
"""
from datetime import date, timedelta
from html import escape

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

from .symbols import px
from .symbols import display

INTEREST_DAYS = 3
MAX_SYMS = 6        # remembered stocks per person (the most recent ones)
MAX_PER_DAY = 3
BIG_MOVE = 4.0


def _data(state: dict) -> dict:
    return state.setdefault("interest", {"asked": {}, "mute": {}, "sent": {"date": "", "keys": [], "count": {}}})


def remember(state: dict, uid: int, sym: str, today: str) -> None:
    if not uid or uid < 0:
        return
    d = _data(state)
    if sym in d["mute"].get(str(uid), []):
        return
    mine = d["asked"].setdefault(str(uid), {})
    mine.pop(sym, None)
    mine[sym] = today
    while len(mine) > MAX_SYMS:
        mine.pop(next(iter(mine)))


def mute(state: dict, uid: int, sym: str) -> None:
    d = _data(state)
    m = d["mute"].setdefault(str(uid), [])
    if sym not in m:
        m.append(sym)
    d["asked"].get(str(uid), {}).pop(sym, None)


def prune(state: dict, today: str) -> None:
    d = _data(state)
    cutoff = (date.fromisoformat(today) - timedelta(days=INTEREST_DAYS)).isoformat()
    for uid in list(d["asked"]):
        d["asked"][uid] = {s: day for s, day in d["asked"][uid].items() if day > cutoff}
        if not d["asked"][uid]:
            del d["asked"][uid]
    if d["sent"]["date"] != today:
        d["sent"] = {"date": today, "keys": [], "count": {}}


def symbols(state: dict) -> list[str]:
    return sorted({s for m in _data(state)["asked"].values() for s in m})


def _already_follows(state: dict, uid: str, sym: str) -> bool:
    u = state.get("users", {}).get(uid) or {}
    from .follow import follows
    return follows(state, uid, sym) or sym in u.get("watch", []) or sym in state.get("pf", {}).get(uid, {})


def targets(state: dict, sym: str, kind: str) -> list[int]:
    """People to tell about `sym` today for `kind` ('move' or 'target'), marking them as told."""
    d = _data(state)
    out = []
    for uid, mine in d["asked"].items():
        key = f"{uid}:{sym}"
        if sym not in mine or key in d["sent"]["keys"] or _already_follows(state, uid, sym):
            continue
        if d["sent"]["count"].get(uid, 0) >= MAX_PER_DAY:
            continue
        d["sent"]["keys"].append(key)
        d["sent"]["count"][uid] = d["sent"]["count"].get(uid, 0) + 1
        out.append(int(uid))
    return out


def asked_when(state: dict, uid: int, sym: str, today: str) -> str:
    day = _data(state)["asked"].get(str(uid), {}).get(sym, today)
    n = (date.fromisoformat(today) - date.fromisoformat(day)).days
    return "النهارده" if n == 0 else "إمبارح" if n == 1 else f"من {n} أيام"


def move_text(sym: str, price: float, pct: float, when: str) -> str:
    icon, word = ("🚀", "طالع") if pct > 0 else ("⚠️", "نازل")
    return (f"{icon} <b>السهم اللي سألت عليه {when} بيتحرك جامد دلوقتي</b>\n\n"
            f"♟️ <b>{escape(display(sym))} ({sym})</b> {word} <b>{pct:+.2f}%</b> ← {px(price)}\n\n"
            "<i>الأسعار قد تتأخر 15 دقيقة. مش توصية شراء أو بيع.</i>")


def target_text(sym: str, when: str, announcement: str) -> str:
    return f"🎯 <b>السهم اللي سألت عليه {when} حقق الهدف!</b>\n\n" + announcement


def keyboard(sym: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("🔍 شوف التحليل", callback_data=f"a:{sym}"),
         InlineKeyboardButton("⭐ تابعه على طول", callback_data=f"w:{sym}")],
        [InlineKeyboardButton("🔕 ما تبعتليش عنه تاني", callback_data=f"im:{sym}")],
    ])
