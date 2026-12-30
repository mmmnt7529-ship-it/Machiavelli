"""📡 What the workshop reads (bot/workshop.py): one TradingView call for the whole exchange (short cache), Yahoo's daily and 5-minute
candles, news titles. Market data only: nothing about any member is ever in these caches. None = not available; the screens say so."""
from __future__ import annotations

import logging
import threading
import time
from datetime import datetime
from statistics import median
from zoneinfo import ZoneInfo

log = logging.getLogger("workshop-data")
TZ = ZoneInfo("Africa/Cairo")
COLS = ["name", "description", "isin", "close", "change", "change_abs", "open", "high", "low", "volume", "VWAP", "Value.Traded", "time", "average_volume_10d_calc",
        "total_shares_outstanding_current", "float_shares_outstanding_current", "market_cap_basic", "sector", "price_earnings_ttm",
        "total_revenue_fq_h", "net_income_fq_h", "net_income_fq", "net_income_yoy_growth_fq", "earnings_per_share_basic_fq", "fiscal_period_end_fq",
        "total_revenue_fy_h", "net_income_fy_h", "earnings_per_share_basic_fy_h", "net_income_ttm", "cash_f_operating_activities_ttm", "free_cash_flow_ttm",
        "total_debt_fq", "cash_n_short_term_invest_fq", "oper_income_fq", "Perf.1M", "Perf.W", "RSI", "SMA50", "SMA200", "fundamental_currency_code",
        "dividend_amount_recent", "dividend_payment_date_recent", "currency", "close[1]", "time[1]", "close[2]"]
_C: dict = {}
_L: dict = {}                               # one lock per key: fifty presses at once = one request
_F: dict = {}                               # when a kept key last failed
_G = threading.Lock()
KEEP = 900                                  # the last good scan may stand in for a failed one this long; the screens show when it was read
CALLS = {"n": 0}


def _cached(key, ttl: float, make, keep: float = 0):
    hit = _C.get(key)
    if hit and time.monotonic() - hit[0] < ttl:
        return hit[1]
    with _G:
        if len(_L) > 2000:
            _L.clear()
        lock = _L.setdefault(key, threading.Lock())
    with lock:
        hit = _C.get(key)
        if hit and time.monotonic() - hit[0] < ttl:
            return hit[1]
        old = hit[1] if keep and hit and time.monotonic() - hit[0] < keep else None
        if keep and time.monotonic() - _F.get(key, -1e9) < 8:            # it failed a moment ago: nobody queues behind the same dead source
            return old
        CALLS["n"] += 1
        v = make()
        if v:                                # a failure is not remembered: the next press tries again
            with _G:
                if len(_C) > 300:
                    for k in sorted(_C, key=lambda k: _C[k][0])[:150]:
                        _C.pop(k, None)
                _C[key] = (time.monotonic(), v)
        elif keep:
            _F[key] = time.monotonic()
            return old
        return v


def _scan() -> dict | None:
    """One quick second try: from GitHub's machines the first call sometimes fails."""
    return _scan1() or (time.sleep(1), _scan1())[1]


def _scan1() -> dict | None:
    import requests
    from .market import TV_URL, _bar_day
    try:
        r = requests.post(TV_URL, timeout=20, json={"filter": [{"left": "type", "operation": "equal", "right": "stock"}], "columns": COLS, "range": [0, 1000]})
        r.raise_for_status()
        out = {}
        for x in r.json().get("data", []):
            q = dict(zip(COLS, x["d"]))
            q["day"] = _bar_day(q.get("time"))
            if q["name"] and q.get("close") and q["day"]:
                out[str(q["name"]).upper()] = q
        return {"rows": out, "at": datetime.now(TZ)} if len(out) > 50 else None
    except Exception as e:
        log.warning("exchange scan failed: %s %s", type(e).__name__, str(e)[:160])
        return None


def exchange() -> dict | None:
    from .market import STOPPED
    x = _cached("scan", 45, _scan, KEEP)
    return x | {"rows": {k: v for k, v in x["rows"].items() if k not in STOPPED}} if x and STOPPED else x


def quote(sym: str) -> dict | None:
    """One stock's row + `at` (when we read it), `prev`, `day`. The feed is delayed about 15 minutes."""
    x = exchange()
    q = (x or {}).get("rows", {}).get(sym)
    if not q:
        return None
    return q | {"at": x["at"], "prev": q["close"] - q["change_abs"] if q.get("change_abs") is not None else None}


def second(sym: str, close: float, day: str) -> bool:
    """Does Yahoo hold the same close for the same session?"""
    h = daily(sym)
    if h is None:
        return False
    return bool(h and h[-1][0] == day and abs(h[-1][3] - close) <= 0.005 * close)


def daily(sym: str) -> list[tuple] | None:
    """[(day, high, low, close, volume)] raw (not adjusted) sessions, oldest first; today's running session is included when live."""
    def make():
        from .analysis import get_history
        h = get_history(sym)
        if h is None:
            return None
        h = h.dropna(subset=["Close"])
        return [(i.strftime("%Y-%m-%d"), float(r.High), float(r.Low), float(r.Close), float(r.Volume or 0)) for i, r in zip(h.index, h.itertuples()) if r.High >= r.Low > 0]
    return _cached(("d", sym), 120, make)


def joined(sym: str) -> tuple[list[tuple], bool] | None:
    """Daily candles, plus TradingView's bar when Yahoo is exactly one session behind and its last close is TradingView's previous close.
    True = that last candle comes from TradingView alone."""
    h, q = daily(sym), quote(sym)
    if not h:
        return None
    if q and q["prev"] and q.get("high") and q.get("low") and q["day"] > h[-1][0] and abs(h[-1][3] - q["prev"]) <= 0.005 * q["prev"] and _between(h[-1][0], q["day"]) == 0:
        return h + [(q["day"], q["high"], q["low"], q["close"], float(q.get("volume") or 0))], True
    return h, False


def _between(a: str, b: str) -> int:
    """Trading weekdays strictly between two dates (holidays not known: a gap then only means the candle isn't added)."""
    from datetime import timedelta
    d, e, n = datetime.strptime(a, "%Y-%m-%d"), datetime.strptime(b, "%Y-%m-%d"), 0
    while (d := d + timedelta(days=1)) < e:
        n += d.weekday() not in (4, 5)
    return n


def minutes(sym: str) -> dict[str, list[tuple]] | None:
    """{day: [("HH:MM", price, volume)]} 5-minute candles of about a month (Yahoo), the running candle left out."""
    def make():
        import yfinance as yf
        try:
            h = yf.Ticker(f"{sym}.CA").history(period="1mo", interval="5m", auto_adjust=False)
        except Exception:
            return None
        if h is None or h.empty:
            return None
        h = h.dropna(subset=["Close"])
        idx = h.index.tz_convert("Africa/Cairo")
        now, out = datetime.now(TZ), {}
        for t, c, v in zip(idx, h["Close"], h["Volume"]):
            if (now - t).total_seconds() >= 300:
                out.setdefault(t.strftime("%Y-%m-%d"), []).append((t.strftime("%H:%M"), float(c), float(v or 0)))
        return out
    return _cached(("m", sym), 240, make)


def index() -> dict | None:
    from .market import INDEX

    def make():
        from .market import TV_INDEX_URL, _bar_day
        import requests
        try:
            r = requests.post(TV_INDEX_URL, timeout=15, json={"symbols": {"tickers": ["EGX:EGX30"]}, "columns": ["close", "change", "time"]})
            r.raise_for_status()
            c, p, t = r.json()["data"][0]["d"]
            return {"close": c, "change": p, "day": _bar_day(t), "sym": INDEX} if c and p is not None else None
        except Exception:
            return None
    return _cached("idx", 45, make)


def around(sym: str) -> dict | None:
    """How the market and the stock's sector moved in the same session: medians and shares of falling stocks, traded stocks only."""
    x = exchange()
    q = (x or {}).get("rows", {}).get(sym)
    if not q:
        return None
    live = [r for r in x["rows"].values() if r["day"] == q["day"] and r.get("volume") and r.get("change") is not None and abs(r["change"]) <= 21]
    sec = [r["change"] for r in live if r.get("sector") and r["sector"] == q.get("sector") and r["name"] != sym]
    al = [r["change"] for r in live if r["name"] != sym]
    if len(al) < 30:
        return None
    return {"n": len(al), "med": median(al), "down": sum(c < 0 for c in al) / len(al) * 100, "up": sum(c > 0 for c in al) / len(al) * 100,
            "sn": len(sec), "smed": median(sec) if len(sec) >= 4 else None, "sector": q.get("sector")}


def peers(sym: str) -> dict | None:
    """Same sector, same profit sign, closest by market value."""
    x = exchange()
    q = (x or {}).get("rows", {}).get(sym)
    pe = (q or {}).get("price_earnings_ttm")
    if not q or not q.get("sector") or not pe or pe <= 0 or not q.get("market_cap_basic"):
        return None
    same = [r for r in x["rows"].values() if r.get("sector") == q["sector"] and r["name"] != sym and r.get("price_earnings_ttm") and 0 < r["price_earnings_ttm"] < 100
            and r.get("market_cap_basic")]
    same.sort(key=lambda r: max(r["market_cap_basic"], q["market_cap_basic"]) / min(r["market_cap_basic"], q["market_cap_basic"]))
    same = same[:8]
    return {"pe": pe, "n": len(same), "med": median(r["price_earnings_ttm"] for r in same), "names": [r["name"] for r in same]} if len(same) >= 4 else None


def actions(sym: str) -> list[tuple]:
    """[(day, "div" | "split", value)] newest first, last 5 years, from Yahoo alone; empty when it has none or doesn't answer."""
    def make():
        import requests
        try:
            r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}.CA", params={"range": "5y", "interval": "1mo", "events": "div,splits"}, headers={"User-Agent": "Mozilla/5.0"}, timeout=12)
            ev = r.json()["chart"]["result"][0].get("events", {})
            d_ = lambda x: datetime.fromtimestamp(x, TZ).strftime("%Y-%m-%d")      # noqa: E731
            out = [(d_(x["date"]), "div", float(x["amount"])) for x in ev.get("dividends", {}).values()]
            out += [(d_(x["date"]), "split", float(x["numerator"]) / float(x["denominator"])) for x in ev.get("splits", {}).values() if x.get("denominator")]
            return (sorted(out, reverse=True),)
        except Exception as e:
            log.info("actions %s: %s", sym, type(e).__name__)
            return None
    return (_cached(("act", sym), 21600, make) or ([],))[0]


def news(sym: str, days: int = 14) -> list[dict]:
    from . import news as N

    def make():
        cut = time.time() - days * 86400
        return (sorted([x for x in N.fetch(sym) if x.get("published", 0) >= cut and x.get("title")], key=lambda x: x["published"]),)
    return (_cached(("n", sym, days), 180, make) or ([],))[0]          # «no news» is an answer too: not asked again for 3 minutes


def coverage() -> dict | None:
    """How many of the listed stocks each tool can really work with, and why the others are missing."""
    x = exchange()
    if not x:
        return None
    rows = list(x["rows"].values())
    last = max(r["day"] for r in rows)

    def h(r, k, i):
        a = r.get(k) or []
        return len(a) > i and a[i] is not None
    tests = {
        "سعر آخر جلسة": lambda r: r["day"] == last and r.get("volume"),
        "متوسط التنفيذ والحجم المعتاد": lambda r: r.get("VWAP") and r.get("average_volume_10d_calc"),
        "ربع ومقارنه من سنة": lambda r: all(h(r, k, i) for k in ("net_income_fq_h", "total_revenue_fq_h") for i in (0, 4)),
        "نصيب السهم سنتين": lambda r: all(h(r, k, i) for k in ("net_income_fy_h", "earnings_per_share_basic_fy_h") for i in (0, 1)),
        "كاش التشغيل": lambda r: r.get("cash_f_operating_activities_ttm") is not None and r.get("net_income_ttm") is not None,
        "مكرر ربحية": lambda r: (r.get("price_earnings_ttm") or 0) > 0,
    }
    return {"n": len(rows), "at": x["at"], "day": last, "tools": {k: sum(bool(f(r)) for r in rows) for k, f in tests.items()}}
