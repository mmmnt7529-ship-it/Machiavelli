"""🔢 The direct questions («CIB قفل كام؟», «كام شركة طلعت؟», «مين أغلى؟») answered by code alone, number first (owner's Mika 2.0 spec, stage 1, 2026-12-30).
Every reader here returns either ok=True with `source`, `day` (the session the number belongs to) and `at` (when it was read), or ok=False with a reason
from WHY: never a silent empty, because that is what makes a model fill the gap by itself. Nothing here asks an AI."""
from __future__ import annotations

import logging
import re
from datetime import datetime
from html import escape

from . import wsdata as W, wtext as T
from .symbols import px

log = logging.getLogger("ask")
TV = "TradingView"
WHY = {
    "bad_symbol": "مش لاقي سهم بالاسم ده في البورصة المصرية. اكتب اسمه أو كوده (زي COMI).",
    "source_down": "مصدر الأسعار مش بيرد دلوقتي، فمش هقول رقم. جرّب بعد دقيقة.",
    "stale": "آخر أرقام عندي قديمة، فمش هعرضها كأنها بتاعة دلوقتي.",
    "no_data": "الرقم ده مش موجود عند المصدر.",
    "conflict": "⚠️ في تعارض بين المصادر على سعر السهم ده، فمش هختار رقم. شوفه من برنامج السمسار.",
    "stopped": "⏸ سعر السهم ده متوقف عندي للمراجعة. مش هعرض رقم ممكن يكون غلط.",
}
INDEXES = {"EGX30": "EGX:EGX30", "EGX70": "EGX:EGX70EWI", "EGX100": "EGX:EGX100EWI"}
MIN_VALUE = 1_000_000               # a «biggest winner» nobody could have traded isn't one
_BIG = {"تريليون": 1e12, "مليار": 1e9, "مليون": 1e6}


def now() -> datetime:
    return datetime.now(W.TZ)


def err(why: str) -> dict:
    return {"ok": False, "why": why}


def ok(day: str, at: datetime, **k) -> dict:
    return {"ok": True, "source": TV, "day": day, "at": at, "delay": 15} | k


def running(day: str) -> bool:
    n = now()
    return day == n.strftime("%Y-%m-%d") and n.strftime("%H:%M") < "15:00"


def late(day: str) -> bool:
    """During a session, are these still an older session's numbers? (Before ~10:20 the delayed feed has nothing of today yet; a holiday looks the same, so the text says only what is known.)"""
    n = now()
    return n.weekday() not in (4, 5) and "10:20" <= n.strftime("%H:%M") < "14:45" and day < n.strftime("%Y-%m-%d")


_SEEN = {"value": None, "since": None}


def frozen(x: dict | None = None) -> int:
    """Minutes the whole market's volume has stood still in the middle of a session (0 = moving, or not known yet). Over 30 = the feed is stuck, whatever its label says."""
    x = x or W.exchange()
    n = now()
    if not x or n.weekday() in (4, 5) or not "10:30" <= n.strftime("%H:%M") < "14:30":
        _SEEN.update(value=None, since=None)
        return 0
    v = sum(r.get("volume") or 0 for r in x["rows"].values() if r["day"] == n.strftime("%Y-%m-%d"))
    if not v:
        return 0
    if v != _SEEN["value"] or _SEEN["since"].date() != n.date():
        _SEEN.update(value=v, since=x["at"])
        return 0
    return int((n - _SEEN["since"]).total_seconds() // 60)


CLOSES: dict = {}                    # the same object as state["closes"]: {day: {"source", "at", "rows": {sym: [close, %, value, currency]}}}
KEEP_DAYS = 5


def keep_closes(state: dict, first: dict | None, second: dict | None) -> int:
    """After the close: the whole market's official closes, only if two separate reads agree. Returns how many were kept."""
    day = now().strftime("%Y-%m-%d")
    if not first or not second:
        return 0
    a, b = first["rows"], second["rows"]
    rows = {s: [q["close"], round(q["change"], 3), int(q.get("Value.Traded") or 0), q.get("currency") or "EGP"] for s, q in b.items()
            if q["day"] == day and q.get("volume") and q.get("change") is not None and s in a and a[s]["close"] == q["close"]}
    if len(rows) < 100:
        return 0
    c = state.setdefault("closes", {})
    c[day] = {"source": TV, "at": now().isoformat(timespec="minutes"), "rows": rows}
    for d in sorted(c)[:-KEEP_DAYS]:
        c.pop(d)
    sync(state)
    return len(rows)


def sync(state: dict) -> None:
    CLOSES.clear()
    CLOSES.update(state.get("closes") or {})


def saved(sym: str) -> dict | None:
    """The source is down: the last close we kept ourselves, with its date said out loud."""
    for d in sorted(CLOSES, reverse=True):
        v = CLOSES[d]["rows"].get(sym)
        if v:
            return ok(d, datetime.fromisoformat(CLOSES[d]["at"]), sym=sym, last={"close": v[0], "pct": v[1], "day": d}, prev=None, value=v[2], volume=None, shares=None, cap=None,
                      cur=v[3], two=False, kept=True)
    return None


# ---------- readers ----------

def company(sym: str) -> dict | None:
    """One row per listed company: ticker, ISIN, Arabic and English name, sector."""
    from .phonetic import EGX_ALL
    sym = sym.upper()
    q = ((W.exchange() or {}).get("rows") or {}).get(sym) or {}
    if not q and sym not in T._listed():
        return None
    return {"ticker": sym, "isin": q.get("isin"), "ar": arabic(sym), "en": EGX_ALL.get(sym) or q.get("description"), "sector": q.get("sector")}


RENAMED = {"OFH": "أو بي المالية القابضة"}          # the newest name, where the bot's own short list still has the old one


def arabic(sym: str) -> str | None:
    """The bot's own checked name first: the source still calls ARAB «بورتو جروب» and ASPI «بايونيرز»."""
    from .market import ALL_NAMES
    from .symbols import EXTRA_AR, NAMES
    return RENAMED.get(sym) or NAMES.get(sym) or ALL_NAMES.get(sym) or T.NAMES_AR.get(sym) or EXTRA_AR.get(sym)


def name(sym: str) -> str:
    if arabic(sym):
        return arabic(sym)
    c = company(sym)                                   # a listing newer than our list still has its English name at the source
    return (c and c["en"]) or sym


def _second(sym: str, day: str, close: float) -> str:
    """two = Yahoo holds the same close, one = Yahoo has nothing for that session, conflict = it has another number for it.
    Yahoo's EGX dates are often a day off, so the close may sit on a neighbouring bar."""
    h = W.daily(sym)
    if not h:
        return "one"
    if any(abs(b[3] - close) <= 0.005 * close for b in h[-4:]):
        return "two"
    same = [b for b in h if b[0] == day]
    return "conflict" if same else "one"


def quote(sym: str) -> dict:
    from .market import STOPPED, _bar_day
    sym = sym.upper()
    if sym in STOPPED:
        return err("stopped")
    q = W.quote(sym)
    if not q and sym not in T._listed():
        return err("bad_symbol")
    if not q:
        return err("no_data") if W.exchange() else saved(sym) or err("source_down")
    last = {"close": q["close"], "pct": q.get("change"), "day": q["day"]}
    prev = None
    c1, c2, d1 = q.get("close[1]"), q.get("close[2]"), _bar_day(q.get("time[1]"))
    if c1 and d1:
        prev = {"close": c1, "pct": (c1 / c2 - 1) * 100 if c2 else None, "day": d1}
    base = prev if running(q["day"]) and prev else last           # the finished session is what a second source can confirm
    seen = _second(sym, base["day"], base["close"])
    if seen == "conflict":
        return err("conflict")
    return ok(q["day"], q["at"], sym=sym, last=last, prev=prev, value=q.get("Value.Traded"), volume=q.get("volume"), shares=q.get("total_shares_outstanding_current"),
              cap=q.get("market_cap_basic"), cur=q.get("currency") or "EGP", two=seen == "two")


def market() -> dict:
    """Breadth, turnover, market value and the extremes of the last session on the source's list."""
    x = W.exchange()
    if not x:
        return err("source_down")
    rows = list(x["rows"].values())
    day = max(r["day"] for r in rows)
    live = [r for r in rows if r["day"] == day and r.get("volume") and r.get("change") is not None]
    if len(live) < 30:
        return err("no_data")
    # a change past the daily limit is a split or a new right, not a winner
    fair = [r for r in live if (r.get("Value.Traded") or 0) >= MIN_VALUE and abs(r["change"]) <= 21 and (r.get("currency") or "EGP") == "EGP"]
    by = sorted(fair, key=lambda r: r["change"])
    caps = [r["market_cap_basic"] for r in rows if r.get("market_cap_basic")]
    egp = [r for r in live if (r.get("currency") or "EGP") == "EGP"]
    return ok(day, x["at"], up=sum(r["change"] > 0 for r in live), down=sum(r["change"] < 0 for r in live), flat=sum(r["change"] == 0 for r in live), traded=len(live),
              value=sum(r.get("Value.Traded") or 0 for r in egp), cap=sum(caps), cap_n=len(caps), listed=len(rows),
              winners=[r for r in by[::-1] if r["change"] > 0][:3], losers=[r for r in by if r["change"] < 0][:3],
              top=sorted(egp, key=lambda r: -(r.get("Value.Traded") or 0))[:3])


def indexes() -> dict:
    from .market import TV_INDEX_URL, _bar_day

    def make():
        import requests
        try:
            r = requests.post(TV_INDEX_URL, timeout=15, json={"symbols": {"tickers": list(INDEXES.values())}, "columns": ["close", "change", "time", "close[1]", "change[1]", "time[1]"]})
            r.raise_for_status()
            got = {x["s"]: x["d"] for x in r.json()["data"]}
        except Exception as e:
            log.warning("indexes failed: %s", type(e).__name__)
            return None
        out = {}
        for k, s in INDEXES.items():
            d = got.get(s)
            if d and d[0] and d[1] is not None and _bar_day(d[2]):
                out[k] = {"last": {"close": d[0], "pct": d[1], "day": _bar_day(d[2])}, "prev": {"close": d[3], "pct": d[4], "day": _bar_day(d[5])} if d[3] and d[4] is not None and _bar_day(d[5]) else None}
        return {"idx": out, "at": now()} if out else None
    v = W._cached("ask-idx", 45, make)
    return ok(max(i["last"]["day"] for i in v["idx"].values()), v["at"], idx=v["idx"]) if v else err("source_down")


def dollar() -> dict:
    """Two sources within 0.7%, or no number. A market rate, not the central bank's bulletin: the text says so."""
    from . import gold as G

    def make():
        try:
            v = (G._scan(["FX_IDC:USDEGP"], ["close", "change"]).get("FX_IDC:USDEGP") or {}).get("close")
        except Exception:
            v = None
        return (v, G._yahoo_egp(), now()) if v else None
    x = W._cached("ask-usd", 60, make)
    if not x:
        return err("source_down")
    v, y, at = x
    if not y:
        return err("no_data")
    if abs(v / y - 1) > 0.007:
        return err("conflict")
    return ok(at.strftime("%Y-%m-%d"), at, rate=v) | {"source": "TradingView وYahoo", "delay": 0}


# ---------- words ----------

def big(v: float) -> str:
    for w, n in _BIG.items():
        if v >= n:
            return f"{v / n:,.2f} {w}"
    return f"{v:,.0f}"


def pc(v: float | None) -> str:
    return "" if v is None else f" (\u200e{v:+.2f}%)"


def dm(day: str) -> str:
    return datetime.strptime(day, "%Y-%m-%d").strftime("%d-%m-%Y")


def foot(r: dict, note: str = "") -> str:
    """The line under every number: which session, whose number, how late."""
    if r.get("kept"):
        return f"\n\n⚠️ مصدر الأسعار مش بيرد دلوقتي. ده آخر إغلاق محفوظ عندي، مش سعر دلوقتي.\n\n<i>الأرقام: إغلاق {dm(r['day'])}، {r['source']}.</i>"
    if running(r["day"]):
        stuck = frozen()
        if stuck > 30:
            return f"\n\n⚠️ <b>الأرقام متأخرة</b>: المصدر ما اتحركش من {stuck} دقيقة، فالسعر الحقيقي ممكن يكون اتغير.\n\n<i>الأرقام: {r['source']}، {dm(r['day'])}{note}.</i>"
        return f"\n\n<i>الأرقام: جلسة النهارده لسه شغالة، {r['source']}، متأخرة حوالي {r['delay']} دقيقة، اتقرت {r['at']:%H:%M}{note}.</i>"
    warn = "⚠️ مفيش أرقام لجلسة النهارده عندي لحد دلوقتي (إجازة أو المصدر متأخر).\n\n" if late(r["day"]) else ""
    return f"\n\n{warn}<i>الأرقام: إغلاق {dm(r['day'])}، {r['source']}{note}.</i>"


def _unit(cur: str) -> str:
    return "جنيه" if cur == "EGP" else "دولار" if cur == "USD" else escape(cur)


def price_text(sym: str, yesterday: bool = False, closing: bool = False) -> str:
    r = quote(sym)
    if not r["ok"]:
        return WHY[r["why"]]
    u, n = _unit(r["cur"]), f"<b>{escape(name(sym))}</b> ({sym})"
    src = "، وYahoo متفق على الإغلاق" if r["two"] else "، مصدر واحد"
    if r["prev"] and (yesterday or closing and running(r["day"])):
        p = r["prev"]
        t = f"{n} قفل <b>{px(p['close'])} {u}</b>{pc(p['pct'])} يوم {dm(p['day'])}."
        if running(r["day"]):
            t += f"\nدلوقتي: {px(r['last']['close'])} {u}{pc(r['last']['pct'])}، والجلسة لسه ما قفلتش."
        return t + foot(r, src)
    verb = "بيتداول عند" if running(r["day"]) else "قفل"
    t = f"{n} {verb} <b>{px(r['last']['close'])} {u}</b>{pc(r['last']['pct'])}"
    if r["value"] and r["cur"] == "EGP":
        t += f"، على تداول {big(r['value'])} جنيه"
    return t + "." + foot(r, src)


def index_text(which: list[str], closing: bool = False, yesterday: bool = False) -> str:
    r = indexes()
    if not r["ok"]:
        return WHY[r["why"]]
    out = []
    for k in which:
        i = r["idx"].get(k)
        if not i:
            out.append(f"<b>{k}:</b> مش موجود عند المصدر دلوقتي.")
            continue
        live = running(i["last"]["day"])
        if i["prev"] and (yesterday or closing and live):
            out.append(f"<b>{k}</b> قفل <b>{i['prev']['close']:,.0f}</b> نقطة{pc(i['prev']['pct'])} يوم {dm(i['prev']['day'])}." + (f" دلوقتي {i['last']['close']:,.0f}{pc(i['last']['pct'])}." if live else ""))
        else:
            out.append(f"<b>{k}</b> {'عند' if live else 'قفل'} <b>{i['last']['close']:,.0f}</b> نقطة{pc(i['last']['pct'])}.")
    return "\n".join(out) + foot(r, "، مصدر واحد")


def _row(r: dict) -> str:
    return f"{escape(name(r['name']))} ({r['name']})"


def market_text(what: str) -> str:
    r = market()
    if not r["ok"]:
        return WHY[r["why"]]
    if what == "breadth":
        t = f"<b>{r['up']}</b> سهم طالع، و<b>{r['down']}</b> نازل، و<b>{r['flat']}</b> ثابت، من {r['traded']} سهم اتداولوا."
        note = "، والعدّ ممكن يفرق شوية عن نشرة البورصة"
    elif what == "value":
        t, note = f"قيمة التداول <b>{big(r['value'])} جنيه</b> على {r['traded']} سهم.", "، أسهم بالجنيه بس من غير سندات"
    elif what == "cap":
        t = f"حوالي <b>{big(r['cap'])} جنيه</b>، مجموع {r['cap_n']} شركة من {r['listed']}.\nالباقي عدد أسهمه مش عند المصدر، فالرقم الرسمي للبورصة أعلى شوية."
        note = "، رقم محسوب مش النشرة الرسمية"
    else:
        rows = r[{"up": "winners", "down": "losers", "top": "top"}[what]]
        if not rows:
            return "مفيش سهم بالشرط ده في الجلسة." + foot(r)
        val = (lambda x: f"{big(x['Value.Traded'])} جنيه") if what == "top" else (lambda x: f"\u200e{x['change']:+.2f}%")
        head = {"up": "أكبر رابح", "down": "أكبر خاسر", "top": "أكبر قيمة تداول"}[what]
        t = f"{head}: <b>{_row(rows[0])}</b> {val(rows[0])}."
        if rows[1:]:
            t += "\nبعده: " + "، و".join(f"{_row(x)} {val(x)}" for x in rows[1:]) + "."
        note = "" if what == "top" else "، الأسهم اللي تداولها فوق مليون جنيه بس"
    return t + foot(r, note)


def shares_text(sym: str) -> str:
    r = quote(sym)
    if not r["ok"]:
        return WHY[r["why"]]
    if not r["shares"]:
        return f"مش لاقي عدد أسهم {escape(name(sym))} عند المصدر. هتلاقيه في صفحة السهم على موقع البورصة."
    t = f"<b>{escape(name(sym))}</b> ({sym}) عندها حوالي <b>{big(r['shares'])} سهم</b>."
    if r["cur"] == "EGP":
        t += f"\nالقيمة السوقية: {big(r['shares'])} × {px(r['last']['close'])} = حوالي <b>{big(r['shares'] * r['last']['close'])} جنيه</b>."
    return t + foot(r, "، مصدر واحد")


def bigger_text(a: str, b: str) -> str:
    x, y = quote(a), quote(b)
    for s, r in ((a, x), (b, y)):
        if not r["ok"]:
            return f"{escape(name(s))}: {WHY[r['why']]}"
        if not r["shares"] or r["cur"] != "EGP":
            return f"مش هقدر أقارن: عدد أسهم {escape(name(s))} أو عملته مش واضحة عند المصدر."
    v = {s: r["shares"] * r["last"]["close"] for s, r in ((a, x), (b, y))}
    hi, lo = sorted(v, key=v.get, reverse=True)
    gap = v[hi] / v[lo] - 1
    r = {a: x, b: y}
    t = (f"<b>{escape(name(hi))}</b> أكبر" + (" بفرق بسيط، تقريبًا زي بعض." if gap < 0.05 else ".") + "\n\n"
         + "\n".join(f"• {escape(name(s))}: {big(r[s]['shares'])} سهم × {px(r[s]['last']['close'])} = <b>{big(v[s])} جنيه</b>" for s in (hi, lo))
         + "\n\nسعر السهم لوحده مش بيقول مين أغلى. اللي بيقول هو السعر × عدد الأسهم.")
    return t + foot(x, "، مصدر واحد")


def dollar_text() -> str:
    r = dollar()
    if not r["ok"]:
        return {"conflict": "⚠️ في تعارض بين المصادر على سعر الدولار دلوقتي، فمش هختار رقم.", "no_data": "سعر الدولار محتاج مصدرين يتفقوا، وواحد منهم مش بيرد دلوقتي."}.get(r["why"], WHY["source_down"])
    return (f"الدولار حوالي <b>{r['rate']:.2f} جنيه</b>.\nده سعر السوق العالمي، مش نشرة البنك المركزي. سعر البيع والشرا في بنكك هيفرق شوية."
            f"\n\n<i>الأرقام: {r['source']} متفقين، اتقرت {r['at']:%H:%M} يوم {dm(r['day'])}.</i>")


def line() -> str:
    """One plain line for the AI, so a question about the market is answered from numbers."""
    m, i = market(), indexes()
    if not m["ok"] or not i["ok"] or "EGX30" not in i["idx"] or i["idx"]["EGX30"]["last"]["day"] != m["day"]:
        return ""
    e = i["idx"]["EGX30"]["last"]
    return (f"السوق {'دلوقتي (الجلسة شغالة، متأخر 15 دقيقة)' if running(m['day']) else 'آخر إغلاق'} بتاريخ {dm(m['day'])}: EGX30 عند {e['close']:,.0f} ({e['pct']:+.2f}%)، "
            f"{m['up']} سهم طالع و{m['down']} نازل و{m['flat']} ثابت، وقيمة التداول {big(m['value'])} جنيه. المصدر TradingView.")


# ---------- understanding ----------
_FILL = set("سعر سعره السعر بكام كام قفل قفلت قفلوا اقفال الاقفال اغلاق الاغلاق النهارده النهاردة امبارح دلوقتي سهم السهم عند علي وصل لكام عامل هو هي يا ميكا من في لو سمحت الان اخر حاليا "
            "عايز عاوز اعرف قولي هات ادي ني تداول ايه هل يوم الجلسه بقي".split())
_PRICE = re.compile(r"\b(بكام|سعره?|السعر|قفلت?|قفلوا|اقفال|اغلاق|الاغلاق|الاقفال|وصل لكام|عند كام)\b")
_CLOSE = re.compile(r"\bقفل|اقفال|اغلاق")
_YDAY = re.compile(r"امبارح|اول امس|\bامس\b")
_NOT = re.compile(r"عادل|نبه|تنبيه|اشتريت|بعت\b|متوسط|هدف|مستهدف|\bليه\b|بسبب|توقع|هيوصل|هيبقي|يوصل|احسن|افضل|كوبون|اكتتاب|\bحق\b|محفظ|الدهب|جرام|عيار")
_CALM = re.compile(r"يعني ايه|بيتحسب|معني|اشرح|الفرق")


def _named(words: str) -> str | None:
    """A stock named exactly: its usual name, its code, or words found in one official name only."""
    from .symbols import norm
    s = T.stock(words) if words.strip() else None
    if s and s[1]:
        return s[0]
    w = [re.sub(r"^لل(?=\w{3})", "ال", x) for x in norm(words).split() if len(x) > 2]
    if not w or max(map(len, w)) < 5:
        return None
    hit = {sym for n, sym in T._AR.items() if all(any(x == y or re.sub(r"^ال", "", x) == re.sub(r"^(لل|ال|وال)", "", y) for y in n.split()) for x in w)}
    return hit.pop() if len(hit) == 1 else None


def read(text: str) -> tuple | None:
    from .qa import fold
    t = re.sub(r"[؟?!.,،:]", " ", fold(text))
    t = " ".join(t.split())
    n = len(t.split())
    if not t or t.startswith("/") or n > 10 or _CALM.search(t):
        return None
    if n <= 6 and re.search(r"\b(ال)?دولار\b", t) and (n == 1 or re.search(r"بكام|كام|سعر", t)) and set(t.split()) <= _FILL | {"دولار", "الدولار", "جنيه", "الجنيه", "بالجنيه", "مصر", "البنك"}:
        return ("usd",)
    m = re.search(r"\b(?:اغلي|اكبر|ارخص|اصغر)\b\s*(?:شركه|في القيمه|قيمه|سهم)?\s*(.+?)\s+ولا\s+(.+)$", t)
    if m:
        a, b = _named(m[1]), _named(m[2])
        if a and b and a != b:
            return ("bigger", a, b)
    if re.search(r"\bكام سهم\b|\bعدد (ال)?اسهم\b", t) and not re.search(r"طلع|نزل|طالع|نازل|محفظ|اشتري|معايا", t):
        s = _named(re.sub(r"\b(كام سهم|عدد (ال)?اسهم|في|فيها|شركه|عند|كام|ايه)\b", " ", t))
        if s:
            return ("shares", s)
    if _NOT.search(t):
        return None
    if re.search(r"\bكام\b", t) and re.search(r"شركه|سهم|اسهم|شركات", t) and re.search(r"طلع|طالع|نزل|نازل|احمر|اخضر", t):
        return ("breadth",)
    if re.search(r"(قيمه|حجم|سيوله) (ال)?(تداول|سوق|بورصه)", t) and not re.search(r"اكبر|اعلي|سهم|راس|سوقيه", t) and re.search(r"كام|النهارده|امبارح", t) and not _named(" ".join(w for w in t.split() if w not in _FILL | {"قيمه", "حجم", "سيوله", "تداول", "التداول"})):
        return ("value",)
    if re.search(r"(راس المال السوقي|القيمه السوقيه) (لل?|بتاع )?(ل?ل?بورصه|ل?ل?سوق|البورصه|السوق)", t) or re.search(r"(البورصه|السوق) (كلها |كله )?(قيمتها|قيمته|تساوي|يساوي)", t):
        return ("cap",)
    if re.search(r"\b(اكبر|اعلي|اقوي|اكتر)\b", t) and n <= 7:
        if re.search(r"قيمه (ال)?تداول|تداولا?\b|سيوله", t):
            return ("top",)
        if re.search(r"رابح|الرابحين|صاعد|طلع|طالع|مكسب", t) and not re.search(r"قطاع|مؤشر", t):
            return ("up",)
        if re.search(r"خاسر|الخاسرين|هابط|نزل|نازل|خساره", t) and not re.search(r"قطاع|مؤشر", t):
            return ("down",)
    which = [k for k in INDEXES if re.search(rf"egx ?{k[3:]}\b", t)] or (["EGX30"] if re.search(r"\b(ال)?مؤشر( التلاتيني| الرئيسي)?\b", t) else [])
    rest = [w for w in re.sub(r"egx ?\d+|\b(ال)?مؤشر( التلاتيني| الرئيسي)?\b", " ", t).split() if w not in _FILL and w not in ("و", "نقطه")]
    if which and not rest and (_PRICE.search(t) or re.search(r"\bكام\b", t)):
        return ("index", which, bool(_CLOSE.search(t)), bool(_YDAY.search(t)))
    if _PRICE.search(t) and not re.search(r"\d", t):                     # a quantity means a sum, not a price question
        s = _named(" ".join(w for w in re.sub(r"[؟?!.,،:]", " ", text).split() if fold(w) not in _FILL))
        if s:
            return ("price", s, bool(_YDAY.search(t)), bool(_CLOSE.search(t)))
        m = re.fullmatch(r"(?:سعر )?سهم (\S{4,}) (?:بكام|كام|قفل كام)", t)
        if m and m[1] not in _FILL and not T.stock(m[1]):                 # «سهم زفتكو بكام»: say it isn't listed instead of guessing a topic
            return ("unknown",)
    return None


def answer(text: str) -> tuple[str, list] | None:
    """(html, button rows), or None when it isn't one of these questions."""
    r = read(text)
    if not r:
        return None
    out = _answer(r)
    if "⚠️ <b>الأرقام متأخرة</b>" in out[0]:                      # said before the number, not after it
        head, _, tail = out[0].partition("\n\n⚠️ <b>الأرقام متأخرة</b>")
        warn, _, foot_ = tail.partition("\n\n<i>")
        return f"⚠️ <b>الأرقام متأخرة</b>{warn}\n\n{head}\n\n<i>{foot_}", out[1]
    return out


def _answer(r: tuple) -> tuple[str, list]:
    k = r[0]
    if k == "unknown":
        return WHY["bad_symbol"], []
    if k == "price":
        return price_text(r[1], r[2], r[3]), [[("📊 التحليل الكامل", f"a:{r[1]}"), ("📰 أخباره", f"n:{r[1]}")]]
    if k == "index":
        return index_text(r[1], r[2], r[3]), [[("📊 السوق النهارده", "report")]]
    if k == "shares":
        return shares_text(r[1]), [[("📊 التحليل الكامل", f"a:{r[1]}")]]
    if k == "bigger":
        return bigger_text(r[1], r[2]), [[(f"📊 {name(s)[:24]}", f"a:{s}")] for s in r[1:]]
    if k == "usd":
        return dollar_text(), []
    return market_text(k), [[("📊 السوق النهارده", "report")]]
