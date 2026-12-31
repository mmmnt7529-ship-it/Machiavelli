"""⚔️ مبارزة يوم ضد يوم (owner 2026-12-31: «ينزل ينافس مين وش لوش لمدة مضاربة يوم ضد يوم»).

Two players of تحدي ميكا, one stock each (from the same 180 biggest), for ONE session. Fair by construction:
the duel day is the first session that opens (10:00 Cairo) after BOTH picks were made, so nobody picks knowing the
day's move; each stock's result = its official close on that day vs its official close of the session before
(both confirmed by `cron.close_on`: two TradingView fetches of the dated bar + Yahoo's series). Higher % wins;
within 0.01 point = a draw. A stock whose closes can't be confirmed within 2 sessions → the duel is cancelled, nobody
gets a result. The opponent's stock stays hidden until the duel day opens. Ways to find an opponent: a personal link
to a friend (`?start=dl<id>`) or «دوّرلي على منافس» (only players who asked for a match are paired; nobody is sent
anything they didn't ask for). Max 3 duels per player per duel day. Virtual game, no money, «مش توصية».
state["challenge"]["duels"] = {seq, list: {id: {a, sa, ta, b, sb, tb, day, st, res}}, queue: [[uid, sym, t]], rec: {uid: [w, l, d]}}"""
from __future__ import annotations

from datetime import datetime, timedelta
from math import isfinite

from .challenge import S, TZ, SESSION_DAYS, FOOT, now, universe

MAX_PER_DAY = 3
VOID_AFTER = 4          # calendar days after the duel day without confirmed closes → cancelled


def D(state: dict) -> dict:
    d = S(state).setdefault("duels", {})
    d.setdefault("seq", 0)
    d.setdefault("list", {})
    d.setdefault("queue", [])
    d.setdefault("rec", {})
    return d


def duel_day(t: datetime) -> str:
    """The first session day that opens (10:00) after time t."""
    d = t
    if d.weekday() in SESSION_DAYS and d.strftime("%H:%M") < "10:00":
        return d.strftime("%Y-%m-%d")
    d = (d + timedelta(days=1)).replace(hour=9, minute=0)
    while d.weekday() not in SESSION_DAYS:
        d += timedelta(days=1)
    return d.strftime("%Y-%m-%d")


def started(day: str, t: datetime | None = None) -> bool:
    return (t or now()).strftime("%Y-%m-%d %H:%M") >= f"{day} 10:00"


def mine(state: dict, uid: str, day: str | None = None) -> list[tuple[str, dict]]:
    out = [(k, x) for k, x in D(state)["list"].items() if uid in (x["a"], x.get("b")) and x["st"] in ("open", "set")]
    return [(k, x) for k, x in out if day is None or x.get("day") == day or x["st"] == "open"]


def too_many(state: dict, uid: str) -> bool:
    day = duel_day(now())
    return len(mine(state, uid, day)) + (1 if queued(state, uid) else 0) >= MAX_PER_DAY


def same_pair(state: dict, a: str, b: str, day: str) -> bool:
    """The same two people only once per duel day (stops two accounts farming wins for the board)."""
    return any({x["a"], x.get("b")} == {a, b} and x.get("day") == day and x["st"] in ("set", "done")
               for x in D(state)["list"].values())


def pick(text: str, resolve) -> tuple[str | None, str]:
    """One stock from the 180 biggest."""
    import re
    t = re.sub(r"^(?:/?مبارزه|/?مبارزة|/duel|نافس|منافسه|منافسة)\s*", "", text.strip()).strip()
    if not t:
        return None, ""
    sym, exact = resolve(t)
    if not sym or not exact:
        return None, f"مش فاهم «{t}»، اكتب كود السهم زي COMI."
    if sym not in set(universe()):
        return None, f"{sym} مش من أكبر 180 سهم، اختار غيره."
    return sym, ""


def create(state: dict, uid: str, sym: str, name: str = "") -> str:
    d, t = D(state), now()
    d["seq"] += 1
    k = str(d["seq"])
    d["list"][k] = {"a": uid, "sa": sym, "ta": t.strftime("%Y-%m-%d %H:%M"), "st": "open", "na": name[:28]}
    return k


def expire(state: dict) -> None:
    """Invites nobody accepted within 2 days are closed (kept for the record)."""
    t = now().strftime("%Y-%m-%d %H:%M")
    lim = (now() - timedelta(days=2)).strftime("%Y-%m-%d %H:%M")
    for x in D(state)["list"].values():
        if x["st"] == "open" and x["ta"] < lim < t:
            x["st"] = "expired"


def accept(state: dict, k: str, uid: str, sym: str, name: str = "") -> dict | None:
    expire(state)
    x, t = D(state)["list"].get(k), now()
    if (not x or x["st"] != "open" or x["a"] == uid or too_many(state, uid)
            or len(mine(state, x["a"], duel_day(t))) > MAX_PER_DAY):
        return None
    x.update(b=uid, sb=sym, tb=t.strftime("%Y-%m-%d %H:%M"), st="set", day=duel_day(t), nb=name[:28])
    return x


def match(state: dict, uid: str, sym: str, name: str = "") -> dict | None:
    """«دوّرلي على منافس»: pair with the oldest waiting player (not yourself, not someone you already face that day)."""
    expire(state)
    d, t = D(state), now()
    if too_many(state, uid):
        return None
    d["queue"] = [q for q in d["queue"] if q[0] != uid and (t.timestamp() - q[2]) < 2 * 86400]
    for i, q in enumerate(d["queue"]):
        other, osym, ts = q[0], q[1], q[2]
        faced = {x.get("b") if x["a"] == other else x["a"] for _, x in mine(state, other, duel_day(t))}
        if uid in faced or too_many(state, other):
            continue
        d["queue"].pop(i)
        k = create(state, other, osym, q[3] if len(q) > 3 else "")
        d["list"][k]["ta"] = datetime.fromtimestamp(ts, TZ).strftime("%Y-%m-%d %H:%M")
        x = accept(state, k, uid, sym, name)
        if not x:
            d["list"].pop(k, None)
            continue
        x["random"] = True
        return {"id": k, **x}
    d["queue"].append([uid, sym, int(t.timestamp()), name[:28]])
    return None


def due(state: dict, today: str) -> list[tuple[str, dict]]:
    return [(k, x) for k, x in D(state)["list"].items() if x["st"] == "set" and x["day"] <= today]


def settle(state: dict, k: str, ra: float | None, rb: float | None, today: str) -> str | None:
    """Results (% on the duel day) → «a» / «b» / «draw» / «void» / None (not yet)."""
    d = D(state)
    x = d["list"].get(k)
    if not x or x["st"] != "set" or today < x["day"]:
        return None
    if ra is None or rb is None or not isfinite(ra) or not isfinite(rb):
        late = (datetime.strptime(today, "%Y-%m-%d") - datetime.strptime(x["day"], "%Y-%m-%d")).days
        if late >= VOID_AFTER:
            x["st"] = "void"
            return "void"
        return None
    x["ra"], x["rb"] = round(ra, 3), round(rb, 3)
    res = "draw" if abs(ra - rb) < 0.01 else ("a" if ra > rb else "b")
    x["res"], x["st"] = res, "done"
    for who, side in ((x["a"], "a"), (x["b"], "b")):
        r = d["rec"].setdefault(who, [0, 0, 0])
        r[0 if res == side else 2 if res == "draw" else 1] += 1
    return res


def record(state: dict, uid: str) -> tuple[int, int, int]:
    w, l, dr = D(state)["rec"].get(uid, [0, 0, 0])
    return w, l, dr


def _name(state: dict, uid: str, x: dict | None = None) -> str:
    from html import escape
    p = S(state)["players"].get(uid) or {}
    own = (x or {}).get("na" if x and x.get("a") == uid else "nb") or ""
    # shown to other people: the name they chose («اسمي …»), else the FIRST name only (rules: first names)
    return escape(p.get("card_name") or (own.split() or [""])[0] or (p.get("name", "").split() or ["لاعب"])[0])


def plain_name(state: dict, uid: str, x: dict | None = None) -> str:
    import html
    return html.unescape(_name(state, uid, x))


def queued(state: dict, uid: str) -> str | None:
    return next((q[1] for q in D(state)["queue"] if q[0] == uid), None)


def _pct(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v):.2f}٪"


def rules() -> str:
    return ("⚔️ <b>مبارزة يوم ضد يوم</b>\n\n"
            "إنت وواحد تاني، كل واحد يختار <b>سهم واحد</b> من أكبر 180 سهم، لمدة <b>جلسة واحدة</b>.\n"
            "اللي سهمه يقفل أعلى (نسبة التغير من إغلاق الجلسة اللي قبلها لإغلاق يوم المبارزة الرسمي) يكسب.\n\n"
            "📅 يوم المبارزة = أول جلسة بتفتح (10:00) بعد ما الاتنين يختاروا، فمحدش بيختار وهو عارف حركة اليوم.\n"
            "🙈 سهم منافسك مستخبي لحد ما الجلسة تفتح.\n"
            "✅ الأسعار هي إغلاقات البوت الرسمية المتأكدة من مصدرين. لو سهم مقدرناش نتأكد منه، المبارزة بتتلغي.\n"
            f"🔢 لحد {MAX_PER_DAY} مبارزات ليك في اليوم.\n\n"
            "ابدأ كده:\n<code>مبارزة COMI</code> ← وبعدها تختار: تبعت اللينك لصاحبك، أو البوت يدوّرلك على منافس.\n\n" + FOOT)


def invite_text(state: dict, k: str) -> str:
    x = D(state)["list"][k]
    return (f"⚔️ <b>{_name(state, x['a'], x)} بيتحداك مبارزة يوم ضد يوم</b>\n\n"
            "هو اختار سهم واحد (مستخبي لحد ما الجلسة تفتح). اختار إنت سهم واحد من أكبر 180 سهم، "
            "واللي سهمه يقفل أعلى في جلسة المبارزة يكسب.\n\n"
            f"اكتب: <code>مبارزة {k} COMI</code> (حط السهم اللي إنت عاوزه مكان COMI)\n\n" + FOOT)


def chosen_text(sym: str) -> str:
    return (f"⚔️ سهمك في المبارزة: <b>{sym}</b>\n\n"
            "عاوز تنافس مين؟\n"
            "🔗 <b>صاحبك</b>: البوت يعملك لينك تبعته له، وأول ما يختار سهمه المبارزة تتحدد.\n"
            "🎲 <b>منافس عشوائي</b>: البوت يوصّلك بأول لاعب طالب مبارزة (من اللي طلبوا بنفسهم بس).\n\n"
            "📅 يوم المبارزة = أول جلسة بتفتح بعد ما الاتنين يختاروا.")


def status_lines(state: dict, uid: str) -> list[str]:
    from .symbols import px  # noqa: F401  (kept for callers that format prices)
    L = []
    t = now()
    for k, x in mine(state, uid):
        me_a = x["a"] == uid
        other = x.get("b") if me_a else x["a"]
        my = x["sa"] if me_a else x["sb"]
        if x["st"] == "open":
            L.append(f"⏳ مبارزة #{k}: سهمك {my} · مستني حد يقبل")
        else:
            his = (x["sb"] if me_a else x["sa"]) if started(x["day"], t) else "🙈 مستخبي"
            L.append(f"⚔️ مبارزة #{k} يوم {x['day']}: إنت {my} ضد {_name(state, other, x)} {his}")
    q = queued(state, uid)
    if q:
        L.append(f"🎲 في انتظار منافس · سهمك {q}")
    recent = sorted(((k, x) for k, x in D(state)["list"].items()
                     if uid in (x["a"], x.get("b")) and x["st"] in ("done", "void")),
                    key=lambda row: (row[1].get("day", ""), int(row[0])), reverse=True)[:3]
    for k, x in recent:
        r = "ملغاة" if x["st"] == "void" else ("تعادل" if x["res"] == "draw" else
             ("فوز" if x["res"] == ("a" if uid == x["a"] else "b") else "خسارة"))
        L.append(f"📅 #{k} · {x['day']} · {r}")
    w, l, dr = record(state, uid)
    if w or l or dr:
        L.append(f"🏅 سجلك في المبارزات: {w} فوز · {l} خسارة · {dr} تعادل")
    return L


def result_text(state: dict, x: dict, uid: str) -> str:
    me_a = x["a"] == uid
    my, his = (x["sa"], x["sb"]) if me_a else (x["sb"], x["sa"])
    rm, rh = (x["ra"], x["rb"]) if me_a else (x["rb"], x["ra"])
    other = x["b"] if me_a else x["a"]
    won = x["res"] == ("a" if me_a else "b")
    head = "🤝 <b>تعادل!</b>" if x["res"] == "draw" else ("🏆 <b>كسبت المبارزة!</b>" if won else "💪 <b>المرة دي خسرت المبارزة</b>")
    w, l, dr = record(state, uid)
    return (f"{head}\n\n⚔️ مبارزة يوم {x['day']}\n"
            f"إنت: <b>{my}</b> {_pct(rm)}\n{_name(state, other, x)}: <b>{his}</b> {_pct(rh)}\n\n"
            f"🏅 سجلك: {w} فوز · {l} خسارة · {dr} تعادل\n\n"
            f"<i>النسبة = إغلاق يوم المبارزة الرسمي مقارنة بإغلاق الجلسة اللي قبله.</i>\n{FOOT}")


def board_lines(state: dict, top: int = 5) -> list[str]:
    rows = [(uid, *r) for uid, r in D(state)["rec"].items() if sum(r)]
    rows.sort(key=lambda r: (-r[1], r[2]))
    if not rows:
        return []
    def nm(uid):   # name stored on the player's last duel when they aren't in the 5-stock challenge
        x = next((x for x in reversed(list(D(state)["list"].values())) if uid in (x.get("a"), x.get("b"))), None)
        return _name(state, uid, x)
    return ["", "⚔️ <b>أبطال المبارزات</b>"] + [f"{i}. {nm(uid)}: {w} فوز · {l} خسارة" + (f" · {dr} تعادل" if dr else "")
                                                for i, (uid, w, l, dr) in enumerate(rows[:top], 1)]
