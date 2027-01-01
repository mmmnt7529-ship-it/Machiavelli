"""🏆 تحدي ميكا (owner 2026-12-26: «حدث كل الناس تتكلم عنه… فكرة برا الصندوق تقلب كل الجروبات»).

A free paper-trading contest on real EGX prices. Every player picks 5 different stocks from the 180 biggest
(TradingView market cap, `fundcard.scan_all`), a VIRTUAL 100,000 EGP split equally. No money in, nothing to buy.
Fair by construction: a player's entry price is the first OFFICIAL close after they joined (nobody can pick with
hindsight), every close is the bot's confirmed one (`cron.pick_close`: Yahoo-patched history + a second TradingView
fetch), a jump of more than 21% between two stored closes is treated as a corporate action (bonus shares/split) and
neutralised. Season 1: join until Thursday 2027-01-14 14:30, ends with the official close of Thursday 2027-01-28.
Prize: our own product only, the top 3 get 30 days ميكا برو (`PRO.extend`). The board shows first names (said in the
rules). Every post says it is a game with virtual money and no recommendation.
state["challenge"] = {players: {uid: {name, picks, joined, base_day, base{}, last{}}}, prices: {sym: [day, close]},
scored, posted, weekly, launched, final}."""
from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from math import isfinite, isclose

from . import challenge_prices as CP

TZ = ZoneInfo("Africa/Cairo")
SEASON = 1
JOIN_UNTIL = "2027-01-14 14:30"
END_DAY = "2027-01-28"
CAPITAL = 100_000
N_PICKS = 5
PRIZE_DAYS, PRIZE_TOP = 30, 3
JUMP = 0.21
SESSION_DAYS = {6, 0, 1, 2, 3}
FOOT = "<i>لعبة بفلوس افتراضية على أسعار حقيقية. مفيش فلوس بتدخل، والترتيب مش توصية بأي سهم.</i>"


def S(state: dict) -> dict:
    c = state.setdefault("challenge", {})
    c.setdefault("players", {})
    c.setdefault("prices", {})
    return c


def now() -> datetime:
    return datetime.now(TZ)


def open_for_join(t: datetime | None = None) -> bool:
    return (t or now()).strftime("%Y-%m-%d %H:%M") < JOIN_UNTIL


def base_day_for(t: datetime) -> str:
    """The first session day whose official close comes after time t."""
    d = t
    if d.weekday() in SESSION_DAYS and d.strftime("%H:%M") < "14:30":
        return d.strftime("%Y-%m-%d")
    d = (d + timedelta(days=1)).replace(hour=9)
    while d.weekday() not in SESSION_DAYS:
        d += timedelta(days=1)
    return d.strftime("%Y-%m-%d")


def universe() -> list[str]:
    from .fundcard import scan_all, TOP_N
    return [r["name"] for r in scan_all()[:TOP_N] if r.get("name")]


def parse_picks(text: str, resolve) -> tuple[list[str] | None, str]:
    """5 different stocks from the 180 biggest, else (None, why)."""
    import re
    words = [w for w in re.split(r"[\s,،+]+", text) if w and w not in ("و", "تحدي", "/tahadi", "/challenge")]
    uni = set(universe())
    if not uni:
        return None, "مش قادر أجيب قايمة أكبر 180 سهم دلوقتي، جرّب كمان شوية."
    picks, bad, i = [], [], 0
    while i < len(words):   # a name can be 2–3 words («طلعت مصطفى»), but a word that is a stock by itself stays one
        sym, exact = resolve(words[i])
        n = 1
        if not (sym and exact):
            for k in (3, 2):
                if i + k <= len(words):
                    s2, e2 = resolve(" ".join(words[i:i + k]))
                    if s2 and e2:
                        sym, n = s2, k
                        break
        if sym and sym in uni and sym not in picks:
            picks.append(sym)
        elif sym and sym not in uni:
            bad.append(sym)
        i += n
    if bad:
        return None, f"{', '.join(bad)} مش من أكبر 180 سهم في البورصة، اختار غيره."
    if len(picks) != N_PICKS:
        return None, f"لازم {N_PICKS} أسهم مختلفة بالظبط، إنت كاتب {len(picks)}."
    return picks, ""


def join(state: dict, uid: int, name: str, picks: list[str]) -> str:
    c, t = S(state), now()
    early = c.get("names", {}).pop(str(uid), None)   # «اسمي …» typed before joining
    c["players"][str(uid)] = {"name": (name or "لاعب")[:20], "picks": picks, "joined": t.strftime("%Y-%m-%d %H:%M"),
                              "base_day": base_day_for(t), "base": {}, "last": {}, "no": player_no(state, None)}
    if early:
        c["players"][str(uid)]["card_name"] = early
    vs = c.setdefault("vs_from", {}).pop(str(uid), None)   # 🥊 came from a friend's duel link
    if vs and vs in c["players"] and vs != str(uid):
        c["players"][str(uid)]["rival"] = vs
        r = c["players"][vs].setdefault("rivals", [])
        if str(uid) not in r:
            r.append(str(uid))
    return c["players"][str(uid)]["base_day"]


def player_no(state: dict, uid) -> int:
    """The player's number in the season: order of joining (1, 2, 3…). For a new player (uid None): the next one."""
    ps = S(state)["players"]
    if uid is not None and ps.get(str(uid), {}).get("no"):
        return ps[str(uid)]["no"]
    order = sorted(ps, key=lambda k: (ps[k].get("joined", ""), int(k) if k.isdigit() else 0))
    if uid is None:
        return max([ps[k].get("no") or 0 for k in ps] + [len(order)]) + 1
    used = {ps[k]["no"] for k in ps if ps[k].get("no")}
    n = 0
    for k in order:
        if not ps[k].get("no"):
            n += 1
            while n in used:
                n += 1
            if k == str(uid):
                return n
    return len(order)


def duel_lines(state: dict, uid: int) -> list[str]:
    """🥊 «إنت وصحابك»: the friends you challenged (or who challenged you), by real value."""
    from html import escape
    c = S(state)
    p = c["players"].get(str(uid)) or {}
    ids = list(dict.fromkeys(([p["rival"]] if p.get("rival") else []) + p.get("rivals", [])))
    rows = []
    for k in [str(uid)] + ids:
        q = c["players"].get(k)
        if q:
            rows.append((k, q, value(q) if current_player(state, q) else None))
    if len(rows) < 2:
        return []
    rows.sort(key=lambda x: -(x[2] or CAPITAL))
    L = ["", "🥊 <b>إنت وصحابك</b>"]
    for i, (k, q, v) in enumerate(rows, 1):
        me = " ← إنت" if k == str(uid) else ""
        L.append(f"{i}. {escape(q['name'])}: " + (f"{v:,.0f} ج ({_pct(v)})" if v else "لسه مستني أول إغلاق") + me)
    return L


def value(p: dict) -> float | None:
    if not p.get("base"):
        return None
    per = CAPITAL / N_PICKS
    if (set(p["base"]) != set(p["picks"]) or len(p["picks"]) != N_PICKS
            or any(not valid_price(b) or not valid_price(p["last"].get(s)) for s, b in p["base"].items())):
        return None
    return sum(per * p["last"][s] / b for s, b in p["base"].items())


def entry_day(p: dict) -> str | None:
    try:
        return base_day_for(datetime.strptime(p["joined"], "%Y-%m-%d %H:%M").replace(tzinfo=TZ))
    except (KeyError, TypeError, ValueError):
        return None


def complete_base(p: dict) -> bool:
    base = p.get("base") or {}
    picks = p.get("picks") or []
    return (len(picks) == N_PICKS and len(set(picks)) == N_PICKS and set(base) == set(picks)
            and all(valid_price(v) for v in base.values()))


def correct_entry(p: dict) -> bool:
    return complete_base(p) and entry_day(p) == p.get("base_day")


def current_player(state: dict, p: dict) -> bool:
    c = S(state)
    scored = c.get("scored")
    return bool(scored and correct_entry(p) and p["base_day"] <= scored
                and all(c["prices"].get(s, [None, None])[0] == scored
                        and valid_price(c["prices"][s][1])
                        and p.get("last", {}).get(s) == c["prices"][s][1] for s in p["picks"]))


def sync_last(state: dict) -> int:
    """Repair each portfolio independently from its five same-session closes."""
    c = S(state)
    scored = c.get("scored")
    if not scored:
        return 0
    n = 0
    for p in c["players"].values():
        if correct_entry(p) and p["base_day"] <= scored and all(
                c["prices"].get(s, [None, None])[0] == scored
                and valid_price(c["prices"][s][1]) for s in p["picks"]):
            last = {s: c["prices"][s][1] for s in p["picks"]}
            if p.get("last") != last:
                p["last"] = last
                n += 1
    return n


def day_one(state: dict, p: dict) -> bool:
    """Entry = the last scored close itself: 0% by definition, so there is nothing to rank yet."""
    return (current_player(state, p) and p["base_day"] == S(state).get("scored")
            and all(p["base"][s] == p["last"][s] for s in p["picks"]))


def board(state: dict) -> list[tuple[str, dict, float]]:
    c = S(state)
    scored = c.get("scored")
    if not scored:
        return []
    def current(p):
        return current_player(state, p) and p["base_day"] < scored
    out = [(uid, p, value(p)) for uid, p in c["players"].items() if current(p)]
    out = [x for x in out if x[2] is not None]
    out.sort(key=lambda x: -x[2])
    return out


def rank_of(b: list, uid: int | str) -> int | None:
    """Equal values share the same place."""
    mine = next((v for k, _, v in b if k == str(uid)), None)
    return None if mine is None else 1 + sum(1 for x in b if x[2] > mine + 0.005)


def valid_price(px) -> bool:
    return isinstance(px, (int, float)) and not isinstance(px, bool) and isfinite(px) and px > 0


def needed_syms(state: dict, day: str | None = None) -> list[str]:
    return sorted({s for p in S(state)["players"].values() if day is None or p["base_day"] <= day for s in p["picks"]})


def waiting_syms(state: dict, p: dict) -> list[str]:
    """The player's stocks whose close for the last scored day isn't confirmed yet."""
    c = S(state)
    return [s for s in p.get("picks", []) if (c["prices"].get(s) or [None])[0] != c.get("scored")]


def score_ready(state: dict, day: str) -> bool:
    c = S(state)
    return all(c["prices"].get(s, [None, None])[0] == day and valid_price(c["prices"][s][1])
               for s in needed_syms(state, day))


def final_ready(state: dict, day: str) -> bool:
    """A provisional leaderboard must never become a prize decision."""
    c = S(state)
    return bool(day == END_DAY and c.get("scored") == day and c["players"]
                and score_ready(state, day)
                and all(current_player(state, p) and p["base_day"] < day
                        for p in c["players"].values()))


def board_status(state: dict) -> dict:
    """Separate a normal first-close wait from genuinely incomplete scoring."""
    c = S(state)
    day = c.get("scored")
    n_ranked = len(board(state))
    first = sum(1 for p in c["players"].values() if day_one(state, p))
    future = sum(1 for p in c["players"].values() if not day or p.get("base_day", "") > day)
    return dict(ranked=n_ranked, first=first, future=future,
                pending=len(c["players"]) - n_ranked - first - future)


def stage_closes(state: dict, day: str, closes: dict[str, float]) -> dict[str, float] | None:
    c = S(state)
    pending = c.setdefault("pending_closes", {})
    if pending.get("day") != day:
        pending.clear()
        pending.update(day=day, prices={s: row[1] for s, row in c["prices"].items()
                                        if row[0] == day and valid_price(row[1])})
    pending["prices"].update({s: px for s, px in closes.items() if valid_price(px)})
    required = needed_syms(state, day)
    if not required or not all(s in pending["prices"] for s in required):
        return None
    return {s: pending["prices"][s] for s in required}


def apply_closes(state: dict, day: str, closes: dict[str, float], adj: dict[str, float] | None = None,
                 partial: bool = False) -> list[str]:
    """Today's confirmed closes → players' entry prices (first close after joining) and latest values.
    A jump >21% vs the stored close = a corporate action (bonus shares, split, rights). `adj[sym]` = TradingView's
    restated close of the stored day (caller must corroborate across sources): entry prices are scaled by adjusted/old, so the day's real
    move counts. Without a corroborated adjustment the score is withheld, not neutralized."""
    c = S(state)
    if c.get("scored") and day < c["scored"]:
        raise ValueError("cannot replace a newer scoring session")
    closes = {k: v for k, v in closes.items() if valid_price(v)}
    if not partial and not all(valid_price(closes.get(s)) for s in needed_syms(state, day)):
        raise ValueError("incomplete same-session close set")
    held = []
    for sym, px in list(closes.items()):
        old = c["prices"].get(sym)
        if old and old[0] != day and valid_price(old[1]) and abs(px / old[1] - 1) > JUMP:
            a = (adj or {}).get(sym)
            if not valid_price(a) or abs(a / old[1] - 1) <= 0.05:
                if not partial:
                    raise ValueError("unverified corporate action")
                held.append(sym)          # partial day: only this stock waits, the others are still scored
                closes.pop(sym)
    for sym, px in closes.items():
        old = c["prices"].get(sym)
        ratio = px / old[1] if old and valid_price(old[1]) else 1.0
        if old and old[0] != day and abs(ratio - 1) > JUMP:
            a = (adj or {}).get(sym)
            f = a / old[1]
            for p in c["players"].values():
                if sym in p.get("base", {}) and p.get("base_day", day) < day:
                    p["base"][sym] *= f
            c.setdefault("actions", []).append({"sym": sym, "day": day, "old": old, "new": px, "factor": round(f, 6),
                                                "src": "tv_adjusted"})
        c["prices"][sym] = [day, px]
    day_px = {s: r[1] for s, r in c["prices"].items() if r and r[0] == day}   # this call's + earlier same-day closes
    for p in c["players"].values():
        if not p["base"] and day == p["base_day"]:
            if all(s in day_px for s in p["picks"]):
                p["base"] = {s: day_px[s] for s in p["picks"]}
                p["base_day"] = day
        for s in p["picks"]:
            if s in day_px and p["base"]:
                p["last"][s] = day_px[s]
    if not closes and c.get("scored") != day:
        return held  # no confirmed price: never stamp a new scoring date
    c["scored"] = day
    c["entry_fix"] = day
    c.pop("pending_closes", None)
    if partial:   # owner 2026-12-31 «مش شايف تحديث»: one missing stock used to freeze the whole contest
        c["missing"] = {"day": day, "syms": [x for x in needed_syms(state, day) if (c["prices"].get(x) or [None])[0] != day]}
    else:
        c.pop("missing", None)
    return held


def repair_verified_history(state: dict) -> int:
    """Reconcile exact dated public prices, not percentages or individual scores.
    Only amend verified dates; never move a player's entry date or apply a
    historical factor twice. Defer symbols with a subsequent recorded action.
    """
    if not isinstance(state.get("challenge"), dict):
        return 0
    c = S(state)
    scored = c.get("scored")
    if not scored or scored < CP.EX_DAY or c.get("final"):
        return 0
    changed = set()
    for sym, dates in CP.VERIFIED.items():
        if any(a.get("sym") == sym and a.get("day", "") > CP.EX_DAY for a in c.get("actions", [])):
            continue
        row = c["prices"].get(sym)
        if scored == CP.EX_DAY and row and row[0] == scored:
            c["prices"][sym] = [scored, dates[scored]]
        for uid, p in c["players"].items():
            if not correct_entry(p) or sym not in p["base"] or p["base_day"] not in dates:
                continue
            target = dates[p["base_day"]]
            previous = p["base"][sym]
            if not isclose(previous, target, rel_tol=1e-10):
                p.setdefault("verified_entry_repair", {}).setdefault(sym, {
                    "day": p["base_day"], "from": previous, "to": target,
                    "basis": CP.EX_DAY, "source": "EGX299846+dated_closes" if sym == "ELEC" else "dated_closes",
                })
                p["base"][sym] = target
                changed.add(uid)
    sync_last(state)
    return len(changed)


def late_entries(state: dict, today: str, *, inclusive: bool = False) -> dict[str, set[str]]:
    """Never treat a historical marker as proof that a complete entry exists."""
    out: dict[str, set[str]] = {}
    for p in S(state)["players"].values():
        want = entry_day(p)
        if want and (want < today or (inclusive and want == today)) and not correct_entry(p):
            out.setdefault(want, set()).update(p["picks"])
    return out


def backfill(state: dict, back: dict[str, dict[str, float]]) -> list[str]:
    """Reconstruct a missing/misdated entry from all five confirmed prices."""
    c, done = S(state), []
    for uid, p in c["players"].items():
        want = entry_day(p)
        if not want or not c.get("scored") or want > c["scored"] or correct_entry(p):
            continue
        closes = back.get(want, {})
        if len(set(p["picks"])) != N_PICKS or not all(valid_price(closes.get(s)) for s in p["picks"]):
            continue
        old = dict(p.get("base") or {})
        if old:
            p["entry_was"] = old
            p["entry_day_was"] = p.get("base_day")
        p["base"] = {s: closes[s] for s in p["picks"]}
        p["base_day"] = want
        p["entry_checked"] = want
        p["last"] = {}
        done.append(uid)
    sync_last(state)
    return done


def _pct(v: float) -> str:
    g = (v / CAPITAL - 1) * 100
    return f"{'+' if g >= 0 else '−'}{abs(g):.2f}٪"


def board_text(state: dict, top: int = 10, title: str = "🏆 ترتيب تحدي ميكا", offset: int = 0) -> str:
    b = board(state)
    n_all = len(S(state)["players"])
    if not n_all:
        return ""
    medals = {1: "🥇", 2: "🥈", 3: "🥉"}
    st = board_status(state)
    day = S(state).get('scored') or 'لسه مفيش إغلاق متأكد'
    L = [f"<b>{title}</b>", f"<i>آخر حساب: {day} · {len(b)} محفظة في الترتيب من {n_all} لاعب</i>"]
    if st['pending']:
        L.append(f"⚠️ ترتيب مؤقت: {st['pending']} محفظة مستنية بيانات إغلاق/دخول متحققة.")
    if st['first'] or st['future']:
        L.append(f"أول إغلاق بدون ترتيب: {st['first']} · لسه مستني أول إغلاق: {st['future']}")
    if b:
        L.append(f"عرض {offset + 1}–{min(offset + top, len(b))} من {len(b)} محفظة محسوبة")
    L.append("")
    from html import escape
    for uid, p, v in b[offset:offset + top]:
        i = rank_of(b, uid)
        L.append(f"{medals.get(i, f'{i}.')} {escape(p['name'])}: {v:,.0f} ج ({_pct(v)}) · {' '.join(p['picks'])}")
    from . import duel as DU
    if not offset:
        L += DU.board_lines(state)
    L += ["", "عاوز تدخل؟ ابعت للبوت في الخاص: <code>تحدي</code> وبعدها 5 أسهم.",
          "⚔️ وعاوز تنافس حد وش لوش ليوم واحد؟ ابعت <code>مبارزة</code>.", "", FOOT]
    return "\n".join(L)


def me_text(state: dict, uid: int) -> str:
    from html import escape
    from .symbols import px
    p = S(state)["players"].get(str(uid))
    if not p:
        return rules_text()
    if not p["base"]:
        return (f"✅ إنت في التحدي بـ: <b>{' '.join(p['picks'])}</b>\n"
                f"سعر دخولك هيبقى إغلاق جلسة {p['base_day']} الرسمي، وبعدها هتلاقي نفسك في الترتيب.\n"
                + "\n".join(duel_lines(state, uid)) + f"\n\n{FOOT}")
    v = value(p)
    b = board(state)
    rank = rank_of(b, uid)
    if v is None or (not rank and not day_one(state, p)):
        c = S(state)
        L = ["🏆 <b>محفظتك في تحدي ميكا</b>",
             f"لاعب رقم {player_no(state, uid):03d} · دخلت التحدي: {p['joined']} · سعر دخولك: إغلاق {p['base_day']}", ""]
        for s_ in p["picks"]:
            b0, row = p["base"].get(s_), c["prices"].get(s_) or [None, None]
            if b0 and row[0] and row[0] >= p["base_day"] and valid_price(row[1]):
                L.append(f"{s_}: دخول {px(b0)} ← إغلاق {row[0]}: {px(row[1])} ({(row[1] / b0 - 1) * 100:+.1f}٪)")
            else:
                L.append(f"{s_}: دخول {px(b0) if b0 else '—'}")
        w = waiting_syms(state, p)
        L += ["", f"⏳ ترتيبك هيظهر أول ما إغلاق {' و'.join(w) or 'أسهمك'} يتأكد من مصدرين. "
                  "باقي اللاعبين اللي أسهمهم اتأكدت اتحسبوا عادي، ومش بنحط رقم مش متأكد."]
        return "\n".join(L + duel_lines(state, uid) + ["", FOOT])
    L = ["🏆 <b>محفظتك في تحدي ميكا</b>",
         (f"ترتيبك: <b>{rank}</b> من {len(b)} · " if rank else "") + f"قيمتها {v:,.0f} ج" + (f" ({_pct(v)})" if rank else ""),
         f"لاعب رقم {player_no(state, uid):03d} · دخلت التحدي: {p['joined']} · سعر دخولك: إغلاق {p['base_day']}", ""]
    if rank and board_status(state)["pending"]:
        L.append("⚠️ ترتيب مؤقت لحد ما باقي المحافظ تستكمل بياناتها.")
    for s in p["picks"]:
        b0, l0 = p["base"][s], p["last"].get(s, p["base"][s])
        L.append(f"{s}: دخول {px(b0)} ← آخر إغلاق {px(l0)} ({(l0 / b0 - 1) * 100:+.1f}٪)")
    if day_one(state, p):
        L += ["", "ℹ️ ده أول يوم ليك: سعر الدخول هو نفسه آخر إغلاق، فلسه مفيش مكسب ولا خسارة ولا ترتيب. "
                  "أول نتيجة حقيقية بعد إغلاق الجلسة الجاية."]
    L += duel_lines(state, uid)
    from . import duel as DU
    dl = DU.status_lines(state, str(uid))
    if dl:
        L += ["", "⚔️ <b>مبارزاتك</b>"] + dl
    L += ["", f"<i>محسوبة بإغلاق {S(state).get('scored')}. بتتحدث بعد القفل لما أسعار كل الأسهم تتأكد، مش لحظيًا.</i>", FOOT]
    return "\n".join(L)


def rules_text() -> str:
    return ("🏆 <b>تحدي ميكا · الموسم الأول</b>\n\n"
            "معاك 100,000 جنيه افتراضي، تختار بيهم 5 أسهم من أكبر 180 سهم في البورصة المصرية، والفلوس بتتقسم عليهم بالتساوي.\n\n"
            "ابعت هنا كده:\n<code>تحدي COMI TMGH ETEL SWDY JUFO</code>\n(أو بالأسامي: «تحدي التجاري الدولي طلعت مصطفى…»)\n\n"
            "سعر دخولك = أول إغلاق رسمي بعد ما تشترك، علشان محدش يختار وهو عارف السعر عمل إيه. "
            "وكل يوم بعد القفل البوت بيحسب المحافظ بأسعار الإغلاق المتحققة، والترتيب بينزل في جروب ميكافيلي الرسمي.\n\n"
            f"الاشتراك مفتوح لحد الخميس 14 يناير، والتحدي بيخلص مع إغلاق الخميس 28 يناير 2027. "
            f"أول {PRIZE_TOP} يكسبوا {PRIZE_DAYS} يوم ميكا برو.\n"
            "اختيارك نهائي للموسم، واسمك الأول بيظهر في الترتيب.\n\n" + FOOT)


def launch_text() -> str:
    return ("🏆 <b>تحدي ميكا بدأ</b>\n\n"
            "كل واحد في الجروبات بيقول «أنا عارف السوق». تعالى نشوف بالأرقام.\n\n"
            "100,000 جنيه افتراضي، 5 أسهم من أكبر 180 سهم في البورصة، 4 أسابيع، وترتيب كل يوم بعد القفل بالأسعار الرسمية. "
            "مفيش فلوس بتدخل خالص، ومحدش يقدر يختار بأثر رجعي: سعر دخولك هو أول إغلاق بعد ما تشترك.\n\n"
            f"أول {PRIZE_TOP} يكسبوا {PRIZE_DAYS} يوم ميكا برو. الاشتراك مفتوح لحد الخميس 14 يناير.\n\n"
            "ادخل من الزرار، أو ابعت للبوت في الخاص <code>تحدي</code> وبعدها 5 أسهم.\n\n" + FOOT)


def share_text(state: dict, uid: int) -> str:
    p = S(state)["players"].get(str(uid))
    b = board(state)
    rank = rank_of(b, uid)
    if p and rank:
        label = "مؤقتًا " if board_status(state)["pending"] else ""
        return f"أنا {label}رقم {rank} من {len(b)} في تحدي ميكا للبورصة المصرية بمحفظة {' '.join(p['picks'])}. تقدر تغلبني؟ 👇"
    return "دخلت تحدي ميكا للبورصة المصرية: 100 ألف افتراضي و5 أسهم. تعالى نشوف مين يكسب 👇"


def admin_text(state: dict, n_syms: int | None = None, n_ok: int | None = None) -> str:
    """For the owner: is the contest working? Players, started, last scoring, top 5."""
    from html import escape
    c = S(state)
    ps = c["players"]
    started = [p for p in ps.values() if p.get("base")]
    waiting = len(ps) - len(started)
    today = now().strftime("%Y-%m-%d")
    joined_today = sum(1 for p in ps.values() if p.get("joined", "").startswith(today))
    L = ["🏆 <b>تحدي ميكا · لوحة الأدمن</b>", "",
         f"الإعلان: {'نزل ' + c['launched'] if c.get('launched') else 'لسه'}",
         f"اللاعبين: <b>{len(ps)}</b> (النهارده {joined_today}) · بدأوا {len(started)} · مستنيين أول إغلاق {waiting}",
         f"آخر حساب: {c.get('scored') or 'لسه'}"]
    if n_syms is not None:
        L.append(f"أسعار الإغلاق المتأكدة النهارده: {n_ok} من {n_syms} سهم"
                 + (" ✅" if n_ok == n_syms else " (الحساب غير مكتمل)"))
    b = board(state)
    if b:
        L += ["", "أول 5:"] + [f"{i}. {escape(p['name'])} ({uid}): {v:,.0f} ج" for i, (uid, p, v) in enumerate(b[:5], 1)]
        vals = [v for _, _, v in b]
        L.append(f"\nمتوسط كل المحافظ: {sum(vals) / len(vals):,.0f} ج")
    return "\n".join(L)


def duel_invite_text(state: dict, inviter: str) -> str:
    from html import escape
    p = S(state)["players"].get(inviter)
    name = escape(p["name"]) if p else "صاحبك"
    v = value(p) if p and current_player(state, p) else None
    extra = f" ومحفظته دلوقتي {v:,.0f} ج ({_pct(v)})" if v else ""
    return (f"🥊 <b>{name} بيتحداك في تحدي ميكا</b>\n\n"
            f"{name} اختار 5 أسهم بـ 100 ألف افتراضي{extra}. لو دخلت، هتشوفوا كل يوم بعد القفل مين فيكم سابق التاني، "
            "بأسعار الإغلاق الرسمية.\n\n" + rules_text())


def card_data(state: dict, uid: int) -> dict | None:
    """Data for the player's picture. Every player gets one (owner 2026-12-31: new players were refused until their
    first ranked close). Not ranked yet → rank None, «جديد», 100,000 and no %s."""
    p = S(state)["players"].get(str(uid))
    if not p:
        return None
    from . import duel as DU
    b = board(state)
    rank = rank_of(b, uid) if S(state).get("scored") else None
    d = {"name": p.get("card_name") or p["name"], "custom": bool(p.get("card_name")), "picks": p["picks"],
         "no": player_no(state, uid), "duels": DU.record(state, str(uid)), "total": len(b)}
    if not rank:
        if p.get("base") and not day_one(state, p):
            return d | {"rank": None, "pct": None, "after": S(state).get("scored") or p["base_day"], "value": None,
                        "pick_pcts": {}, "status": "wait", "waiting": waiting_syms(state, p)}
        return d | {"rank": None, "pct": None, "after": p["base_day"], "value": CAPITAL, "pick_pcts": {},
                    "status": "day1" if p.get("base") else "wait"}
    v = value(p)
    pp = {s: (p["last"].get(s, b0) / b0 - 1) * 100 for s, b0 in p["base"].items() if b0}
    return d | {"rank": rank, "pct": (v / CAPITAL - 1) * 100, "after": S(state)["scored"], "value": v, "pick_pcts": pp,
                "status": "ranked", "provisional": bool(board_status(state)["pending"])}


def clean_name(text: str, strict: bool = True) -> str:
    """A name for the picture: letters (Arabic/Latin), spaces, dots, dashes; 2-4 words, ≤28 characters.
    strict (everyone but admins): no posing as the bot, its owner or the admins → ""."""
    import re
    t = re.sub(r"[^\w\s.\-]|[\d_]", "", text or "")
    t = " ".join(t.split()[:4])[:28].strip()
    if strict:
        fold = t.lower().replace("أ", "ا").replace("إ", "ا").replace("ى", "ي").replace("ة", "ه")
        flat = re.sub(r"[\s.\-]", "", fold)
        if any(w in flat for w in BAD_BRAND) or set(re.split(r"[\s.\-]+", fold)) & BAD_WORD:
            return ""
    return t


BAD_BRAND = ("ميكافيلي", "مكافيلي", "ميكافلي", "ماكيافيلي", "machiavelli", "machaivelli", "machiaveli")
BAD_WORD = {"ميكا", "mika", "بوت", "bot", "ادمن", "الادمن", "admin", "اداره", "الاداره", "مشرف", "moderator",
            "رسمي", "official", "support", "الدعم", "دعم"}


DUEL_DM = ("🥊 <b>جديد في تحدي ميكا: تحدّى صحابك واحد لواحد</b>\n\n"
           "ابعت لينك التحدي بتاعك لأي حد. لو دخل منه، هيظهر عندك في «إنت وصحابك» وتشوفوا كل يوم مين سابق مين.\n"
           "وكمان تقدر تطلع <b>صورة بترتيبك</b> تنزلها واتساب أو فيسبوك.\n\n"
           "وأي حد يدخل البوت جديد من لينكك بيتحسبلك في مفتاح ميكا (كل 3 = 14 يوم برو).")

DUEL_POST = ("🥊 <b>تحدي ميكا بقى فيه «تحدّى صاحبك»</b>\n\n"
             "كل واحد في التحدي عنده دلوقتي لينك خاص بيه. ابعته لصاحبك اللي دايمًا بيقول «أنا فاهم في السوق أكتر منك»، "
             "ولو دخل منه، هتشوفوا كل يوم بعد القفل مين فيكم سابق التاني بأسعار الإغلاق الرسمية.\n\n"
             "وفي صورة بترتيبك الحقيقي تنزلها واتساب أو ستوري.\n\n"
             "مدخلتش لسه؟ الاشتراك مفتوح لحد الخميس 14 يناير: ابعت للبوت «تحدي» وبعدها 5 أسهم.\n\n" + FOOT)
