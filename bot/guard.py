"""🛡 حارس الأرقام (owner, 2026-12-30: he found ORAS at 71 instead of 729 before the bot did). Three times a session day every listed stock's price is checked
against what is already known about it: a second read, Yahoo, and the close this guard wrote down last time. A price that breaks away without an explanation is
stopped everywhere (market.STOPPED) until it comes back or an admin confirms it. The admins get one report before the session, and later only what is new.
It can't see a mistake both sources share, and says so."""
from __future__ import annotations

import logging
import time
from datetime import date, datetime, timedelta

from . import market as MK, wire as WR

log = logging.getLogger("guard")
SLOTS = {"am": ("08:20", "09:55"), "live": ("10:25", "11:30"), "pm": ("15:20", "18:00")}     # Cairo; "am" runs before anything is posted
HUGE = 50                                # % in one day: even a rights day rarely does this, so without a published reason a person looks first
TOL, STEP = .02, .21                     # the same bar re-read / the most one session can move
WHY = {"chain": "سعره المحفوظ عندي لنفس الجلسة مختلف عن اللي المصدر بيقوله دلوقتي", "leap": "سعره بعيد عن آخر إقفال محفوظ أكتر من اللي الجلسات تسمح بيه",
       "huge": "اتحرك أكتر من 50٪ في يوم من غير سبب منشور", "shaky": "قرايتين ورا بعض طلعوا سعرين مختلفين", "hand": "وقفه أدمن للمراجعة"}
RETRY = {"at": -1e9}


def root(state: dict) -> dict:
    g = state.setdefault("guard", {})
    for k in ("px", "stop", "done", "told", "ok"):
        g.setdefault(k, {})
    return g


def sync(state: dict) -> None:
    """The saved list → the one the price readers obey."""
    want = {s: x["why"] for s, x in root(state)["stop"].items()}
    if want != MK.STOPPED:
        MK.STOPPED.clear()
        MK.STOPPED.update(want)


def _sessions(a: str, b: str) -> int:
    d, e, n = date.fromisoformat(a), date.fromisoformat(b), 0
    while d < e:
        d += timedelta(1)
        n += d.weekday() not in (4, 5)
    return n


def chain(mem: list | None, t: tuple, day: str, back: list, held: dict | None = None) -> str | None:
    """Does today's reading continue the close we saved? None = yes, or nothing saved to compare with.
    held = the stop already on this stock: time passing must never widen the allowance and let it back by itself."""
    if not mem:
        return None
    d0, c0 = mem
    if d0 > day:
        return None                                    # an older bar than ours: late, not wrong
    same = {day: t[0], **{d: c for d, c in back}}.get(d0)
    if same is not None:
        return None if abs(same / c0 - 1) <= TOL else "chain"
    if held and held["why"] == "chain":
        return None if abs(t[0] / c0 - 1) <= TOL else "chain"
    n = min(max(_sessions(d0, held["d"] if held else day), 1), 10)
    return None if (1 - STEP) ** n <= t[0] / c0 <= (1 + STEP) ** n else "leap"


def scan(state: dict, tv, tv2, yahoo: dict | None, now: datetime) -> dict:
    """Pure. tv/tv2 = two separate market.tv_snapshot(raw=True); yahoo = {sym: (last close, "dead" | "")} or None when it wasn't asked.
    → {"stop": {sym: why}, "adj": [...], "two": n, "late": [...], "one": [...], "refused": [...], "n": n, "day": last session}"""
    from collections import Counter
    g, today = root(state), now.strftime("%Y-%m-%d")
    syms = [s for s in tv if s != MK.INDEX]
    last = Counter(tv.days[s] for s in syms).most_common(1)[0][0]
    out = {"stop": {}, "adj": [], "late": [], "one": [], "refused": [], "old": [], "two": 0, "n": len(syms), "day": last,
           "none": sorted(s for s in yahoo or {} if s not in tv)}
    acts = {e["s"] for e in WR.everything(state) if e["k"] in ("free", "split", "right") and (now.date() - date.fromisoformat(e.get("end") or e["d"])).days in range(-3, 16)}
    for s in syms:
        t, day = tv[s], tv.days[s]
        t2 = tv2.get(s)
        why = None
        if t2 and abs(t2[0] / t[0] - 1) > (.05 if day == today else .005):
            why = "shaky"
        else:
            why = chain(g["px"].get(s), t, day, tv.back.get(s, []), held if (held := g["stop"].get(s)) and held["why"] in ("chain", "leap") else None)
            if not why and abs(t[1]) > HUGE and s not in acts and not (g["ok"].get(s) == day):
                why = "huge"
        if why in ("chain", "leap") and s in acts or why != "huge" and abs(t[1]) > STEP * 100:       # rights, a split or free shares: published, or the day itself says so
            out["adj"].append(s)
            why = None if why != "shaky" else why
        if why:
            out["stop"][s] = why
        if _sessions(day, last) >= 5:
            out["old"].append(s)
        if yahoo is None or s not in yahoo:
            continue
        y, dead = yahoo[s]
        if y is None:
            out["one"].append(s)
        elif dead or MK.contradicts(y, t[0], t[0] - t[2]):
            out["refused"].append(s)
        elif min(abs(c / y - 1) for c in (t[0], t[0] - t[2], *[c for _, c in tv.back.get(s, [])])) <= MK.TV_TOL:
            out["two"] += 1
        else:
            out["late"].append(s)
    return out


def save(state: dict, tv, r: dict, now: datetime) -> list[str]:
    """Applies a scan. Returns the stocks stopped now that weren't before. A stop set by hand is lifted only by hand; one the guard set, when the price is back."""
    g, hm, today = root(state), now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    new = [s for s in r["stop"] if s not in g["stop"]]
    for s in [s for s, x in g["stop"].items() if x["why"] != "hand" and s in tv and s not in r["stop"]]:
        del g["stop"][s]
    for s in new:
        g["stop"][s] = {"why": r["stop"][s], "d": today, "p": tv[s][0]}
    for s in tv:
        if s != MK.INDEX and s not in g["stop"] and (tv.days[s] < today or hm >= "15:20"):     # finished sessions only: a running price is not a close
            g["px"][s] = [tv.days[s], tv[s][0]]
    sync(state)
    return new


def read_yahoo() -> dict | None:
    """{sym: (last close or None, "dead" or "")} for the main list, one batched request."""
    import yfinance as yf
    from .symbols import STOCKS
    syms = sorted(set(STOCKS) | set(MK.ALL_NAMES))
    try:
        d = yf.download([f"{s}.CA" for s in syms], period="3mo", interval="1d", progress=False, auto_adjust=False, group_by="column", threads=True)
        out = {}
        for s in syms:
            c = d["Close"][f"{s}.CA"].dropna() if f"{s}.CA" in d["Close"] else []
            out[s] = (float(c.iloc[-1]), "dead" if MK.dead_feed(c, d["Volume"][f"{s}.CA"]) else "") if len(c) else (None, "")
        return out if any(v[0] for v in out.values()) else None
    except Exception:
        log.exception("yahoo read failed")
        return None


# ---------- words ----------

def _names(syms: list[str], n: int = 12) -> str:
    return "، ".join(syms[:n]) + (f" و{len(syms) - n} غيرهم" if len(syms) > n else "")


def report(state: dict, r: dict, yahoo: bool) -> str:
    g = root(state)
    t = [f"🛡 <b>حارس الأرقام</b> · آخر جلسة {r['day']}\n", f"راجعت <b>{r['n']}</b> سهم."]
    if g["stop"]:
        t.append(f"\n⏸ <b>موقوف عن الناس ({len(g['stop'])}):</b>")
        t += [f"• <b>{s}</b>: {WHY.get(x['why'], x['why'])} ({_was(g, s, x)})" for s, x in list(g["stop"].items())[:10]]
        t.append("راجع السعر في برنامجك، وبعدها دوس الزرار أو سيبه واقف.")
    else:
        t.append("✅ مفيش سهم سعره خرج عن المنطق.")
    if r["adj"]:
        t.append(f"\n🔀 سعرهم اتعدل (حق أو تجزئة أو مجاني): {_names(r['adj'])}. بيتعرضوا من غير نسبة مكسب أو خسارة.")
    if yahoo:
        t.append(f"\n<b>الأسهم الأساسية:</b>\n• مصدرين متفقين: {r['two']}")
        if r["refused"]:
            t.append(f"• رقم Yahoo مرفوض، والسعر من TradingView بس: {_names(r['refused'])}")
        if r["one"]:
            t.append(f"• مش موجودين على Yahoo، وسعرهم من TradingView بس: {_names(r['one'], 20)}")
        if r["none"]:
            t.append(f"• مش ظاهرين في قايمة السوق على TradingView: {_names(r['none'])}")
        if r["late"]:
            t.append(f"• Yahoo متأخر فيهم: {_names(r['late'])}")
    else:
        t.append("\nما عرفتش أقرا Yahoo المرة دي، فالمراجعة من TradingView والأسعار المحفوظة بس.")
    if r["old"]:
        t.append(f"• ما اتداولوش من 5 جلسات أو أكتر: {len(r['old'])}")
    t.append("\n<i>لو المصدرين غلطانين نفس الغلطة، مش هقدر أكشفها. وقف أي سهم بإيدك: /guard stop COMI</i>")
    return "\n".join(t)


def _was(g: dict, s: str, x: dict) -> str:
    m = g["px"].get(s)
    from .symbols import px
    return " · ".join(p for p in (f"كان {px(m[1])} يوم {m[0]}" if m else "", f"ودلوقتي {px(x['p'])}" if x.get("p") else "") if p) or f"من {x['d']}"


def rows(state: dict) -> list:
    return [[(f"✅ سعر {s} صح، رجّعه", f"gu:ok:{s}")] for s in list(root(state)["stop"])[:8]]


# ---------- running it ----------

def due(state: dict, now: datetime) -> str | None:
    if now.weekday() in (4, 5):
        return None
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    return next((k for k, (a, b) in SLOTS.items() if a <= hm < b and root(state)["done"].get(k) != today), None)


def look(state: dict, now: datetime, with_yahoo: bool) -> tuple:
    """Blocking reads. (tv, scan) or (None, None) when the market feed can't be read twice."""
    a = MK.tv_snapshot(raw=True)
    time.sleep(3)
    b = MK.tv_snapshot(raw=True)
    if min(len(a), len(b)) < 100:
        return None, None
    y = read_yahoo() if with_yahoo else None
    return a, (scan(state, a, b, y, now) | {"yahoo": y is not None})


async def run(state: dict, now: datetime, with_yahoo: bool) -> tuple:
    import asyncio
    tv, r = await asyncio.to_thread(look, state, now, with_yahoo)
    return (r, save(state, tv, r, now)) if r else (None, [])


async def job(state: dict, now: datetime, tell) -> None:
    """`tell(text, rows)` reaches the admins only."""
    sync(state)
    k = due(state, now)
    if not k or time.monotonic() - RETRY["at"] < 600:
        return
    RETRY["at"] = time.monotonic()
    g, today = root(state), now.strftime("%Y-%m-%d")
    r, new = await run(state, now, k == "am")
    if not r:
        if g["told"].get("fail") != today and now.strftime("%H:%M") >= "08:50":
            g["told"]["fail"] = today
            await tell("🛡 حارس الأرقام مش عارف يقرا أسعار السوق دلوقتي، فما راجعتش الأسهم. بجرّب كل 10 دقايق.", [])
        return
    g["done"][k], RETRY["at"] = today, -1e9
    g["last"] = {"at": now.strftime("%Y-%m-%d %H:%M"), "n": r["n"], "stop": len(g["stop"]), "day": r["day"]}
    log.info("guard %s: %d stocks, %d stopped, %d adjusted, two sources %d, refused %d", k, r["n"], len(g["stop"]), len(r["adj"]), r["two"], len(r["refused"]))
    if k == "am":
        await tell(report(state, r, r["yahoo"]), rows(state))
    elif new:
        await tell("🛡 <b>وقفت أسعار جديدة عن الناس</b>\n\n" + "\n".join(f"• <b>{s}</b>: {WHY[g['stop'][s]['why']]} ({_was(g, s, g['stop'][s])})" for s in new[:10])
                   + "\n\nراجع السعر في برنامجك قبل ما ترجّعه.", rows(state))


def confirm(state: dict, sym: str) -> str:
    """An admin says the price is right: the saved close is forgotten, so the next check starts from the real one."""
    g = root(state)
    if sym not in g["stop"]:
        return "السهم ده مش موقوف."
    del g["stop"][sym]
    g["px"].pop(sym, None)
    g["ok"][sym] = (g.get("last") or {}).get("day") or ""       # a huge day stays accepted for that session only
    sync(state)
    return f"✅ رجّعت {sym}. هبدأ أقارنه من سعره الجديد."


def stop(state: dict, sym: str, now: datetime) -> str:
    root(state)["stop"][sym] = {"why": "hand", "d": now.strftime("%Y-%m-%d")}
    sync(state)
    return f"⏸ وقفت سعر {sym} عن الناس في كل البوت. يرجع بـ<code>/guard ok {sym}</code>"


async def command(state: dict, arg: str, now: datetime) -> tuple[str, list]:
    from .wtext import stock
    p = arg.split(maxsplit=1)
    if p and p[0].lower() in ("stop", "ok"):
        got = p[1].strip().upper() if len(p) > 1 and p[1].strip().upper() in root(state)["stop"] else (stock(p[1]) or (None, False)) if len(p) > 1 else None
        s = got if isinstance(got, str) else got[0] if got and got[1] else None
        if not s:
            return "اكتب كود السهم بالظبط، زي <code>/guard stop COMI</code>", []
        return (stop(state, s, now) if p[0].lower() == "stop" else confirm(state, s)), []
    r, _ = await run(state, now, True)
    return (report(state, r, r["yahoo"]), rows(state)) if r else ("مش عارف أقرا أسعار السوق دلوقتي. جرّب كمان شوية.", [])
