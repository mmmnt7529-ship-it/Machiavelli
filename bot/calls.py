"""Track the stocks the bot rated positive, and announce in the groups when a target is hit.

A "call" is made when an analysis card rates a stock 🟢 إيجابي (score >= 57): the price on
the card is the entry, and its targets/stop are the card's own. During the session prices
are checked every few minutes; a hit is announced only after a second, separate fetch
confirms it. Every announcement also shows the bot's honest record (hits out of all calls
that reached an outcome), so members see misses too, not only wins.
"""
import logging
from datetime import date, datetime
from html import escape

from .symbols import px
from .analysis import metrics, score, trade_plan
from .symbols import display

log = logging.getLogger(__name__)

MIN_SCORE = 57      # 🟢 إيجابي and above
MAX_DAYS = 14       # a call that hits nothing in two weeks expires
MAX_OPEN = 60
KEEP_CLOSED = 300


def _calls(state: dict) -> dict:
    return state.setdefault("calls", {"open": [], "closed": []})


def record(state: dict, sym: str, hist, today: str) -> None:
    """Remember a positive card as a call (one open call per stock)."""
    try:
        m = metrics(hist)
        sc = score(m)[0]
    except Exception:
        log.exception("call record failed for %s", sym)
        return
    c = _calls(state)
    if sc < MIN_SCORE or any(x["sym"] == sym for x in c["open"]) or len(c["open"]) >= MAX_OPEN:
        return
    stop, t1, t2 = trade_plan(m)
    if not (stop < m["last"] < t1 < t2):
        return
    c["open"].append({"sym": sym, "entry": round(m["last"], 3), "t1": round(t1, 3), "t2": round(t2, 3),
                      "stop": round(stop, 3), "date": today, "score": sc, "hit": 0})


def record_text(state: dict) -> str:
    c = _calls(state)
    hits = sum(1 for x in c["closed"] if x["result"] in ("t1", "t2")) + sum(1 for x in c["open"] if x["hit"])
    done = len(c["closed"]) + sum(1 for x in c["open"] if x["hit"])
    return f"📊 سجل البوت: {hits} من {done} سهم قال عليهم إيجابي وصلوا للهدف الأول" if done else ""


def _msg(state: dict, x: dict, which: int, price: float) -> str:
    target = x["t1"] if which == 1 else x["t2"]
    gain = (price / x["entry"] - 1) * 100
    days = (date.today() - date.fromisoformat(x["date"])).days
    when = "النهارده" if days == 0 else f"يوم {x['date']}"
    title = "تم تحقيق الهدف الأول" if which == 1 else "تم تحقيق الهدف التاني 🔥"
    lines = [f"🎯 <b>{title} ✅</b>", "",
             f"♟️ <b>{escape(display(x['sym']))} ({x['sym']})</b>",
             f"البوت قال عليه 🟢 إيجابي {when} عند <b>{px(x['entry'])}</b>",
             f"🎯 الهدف {'الأول' if which == 1 else 'التاني'}: {px(target)} ✅",
             f"💵 السعر دلوقتي: <b>{px(price)}</b> ({gain:+.2f}%)"]
    if which == 1:
        lines.append(f"⏭ الهدف التاني: {px(x['t2'])}")
    rec = record_text(state)
    if rec:
        lines += ["", rec]
    lines += ["", "<i>قراءة فنية آلية، مش توصية شراء أو بيع. الأسعار قد تتأخر 15 دقيقة.</i>"]
    return "\n".join(lines)


def check(state: dict, prices: dict, second_look, tol: float) -> list[tuple[str, str]]:
    """Update open calls with current prices; return (symbol, announcement) for confirmed target hits."""
    c = _calls(state)
    out, keep, today = [], [], date.today()
    confirmed: dict = {}

    def ok(sym: str, p: float) -> float | None:
        if sym not in confirmed:
            s = second_look(sym)
            confirmed[sym] = s[0] if s and abs(s[0] - p) <= tol * p else None
        return confirmed[sym]

    def close(x, result):
        x = dict(x, result=result, closed=today.isoformat())
        c["closed"] = (c["closed"] + [x])[-KEEP_CLOSED:]

    for x in c["open"]:
        p = prices.get(x["sym"])
        age = (today - date.fromisoformat(x["date"])).days
        if p is None:
            (close(x, "expired") if age > MAX_DAYS else keep.append(x))
            continue
        if x["hit"] < 2 and p >= x["t2"] and (q := ok(x["sym"], p)) and q >= x["t2"]:
            x["hit"] = 2
            x["hit_date"] = today.isoformat()
            out.append((x["sym"], _msg(state, x, 2, q)))
            close(x, "t2")
            continue
        if x["hit"] < 1 and p >= x["t1"] and (q := ok(x["sym"], p)) and q >= x["t1"]:
            x["hit"] = 1
            x["hit_date"] = today.isoformat()
            out.append((x["sym"], _msg(state, x, 1, q)))
        if x["hit"] == 0 and p <= x["stop"] and (q := ok(x["sym"], p)) and q <= x["stop"]:
            close(x, "stop")
            continue
        if age > MAX_DAYS:
            close(x, "t1" if x["hit"] else "expired")
            continue
        keep.append(x)
    c["open"] = keep
    return out
