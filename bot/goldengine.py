"""🟡 The gold/₿ engine without any web server: analysis + journal, the hourly trend, the 5 m scalps, bitcoin.
Used by the Railway app (bot/gold_app.py) and, since 2026-12-23 (Railway account closed), by the Telegram bot's
own run on GitHub (bot/goldhub.py), which publishes the views for the free static page.
"""
from __future__ import annotations

import logging
import threading
import time

log = logging.getLogger("goldengine")

STATE: dict = {"a": None, "j": None}
LOCK = threading.Lock()


def tick() -> None:
    from . import gold as G, goldjournal as J, goldpro as P
    with LOCK:
        d = G.data(False, 8)
        if not d:
            return
        a = P.analyze(d, P.flow_rows())
        if STATE["j"] is None:
            STATE["j"] = J.load()
        g = d["g"]
        hi = max(x for x in (a["price"], g.get("high|1")) if G._n(x))
        lo = min(x for x in (a["price"], g.get("low|1")) if G._n(x))
        if J.update(STATE["j"], a, hi, lo, g=g):
            J.save(STATE["j"])
        a["journal"] = J.stats(STATE["j"])
        STATE["a"] = a



SCALP: dict = {"s": None, "t": None, "reg": None, "bt": None}
SLOCK = threading.Lock()


def scalp_tick() -> None:
    from . import goldscalp as GS, goldtrend as GT
    with SLOCK:
        if SCALP["s"] is None:
            SCALP["s"] = GS.Scalper(GS.path())
            SCALP["t"] = GT.Trend(GT.path())
        s = SCALP["s"]
        s.step(SCALP["reg"])
        if s.x and s.x.get("_ts", 0) > time.time() - 2:
            _set_price("p", s.x, s.x.get("_tvc"))
        if s.x:
            SCALP["t"].step(s.x, s.x.get("_tvc"), SCALP["reg"])


def reg_tick() -> None:
    """Hourly candles (Yahoo GC=F) → the breakout regime. Every minute; quicker right after the hour closes."""
    from . import goldbt as B, goldtrend as GT
    bars = B.candles("GC=F", "60d", "1h")
    if bars:
        SCALP["reg"] = GT.regime(bars)
    b5 = B.candles("GC=F", "5d", "5m")
    if len(b5) > 300:
        SCALP["b5"] = b5
    h = B.candles(BTC["yahoo"], "60d", "1h")
    if h:
        BX["reg"] = GT.regime(h)
    b5 = B.candles(BTC["yahoo"], "5d", "5m")
    if len(b5) > 300:
        BX["b5"] = b5


PRICE: dict = {"p": None, "btc": None}

# ₿ Bitcoin (owner 2026-12-21): price + math + the hourly trend card only. 5-minute scalps were tested on BTC and
# lost after spread, so there are none. Sources: Binance BTCUSDT and Coinbase BTCUSD (TradingView) must agree.
BTC = {"a": "BINANCE:BTCUSDT", "b": "COINBASE:BTCUSD", "yahoo": "BTC-USD", "cost": 20.0}
BX: dict = {"t": None, "x": None, "reg": None, "b5": None, "bt": None}
BLOCK = threading.Lock()


def _agree(x, y, tol=0.003) -> bool:
    from . import gold as G
    return bool(x and y and G._n(x.get("close")) and G._n(y.get("close")) and y["close"]
                and abs(x["close"] / y["close"] - 1) <= tol)


def btc_tick() -> None:
    from . import gold as G, goldtrend as GT
    rows = G._scan([BTC["a"], BTC["b"]], ["close", "change", "high", "low", "high|1", "low|1"] + GT.TCOLS)
    x, y = rows.get(BTC["a"]), rows.get(BTC["b"])
    if not _agree(x, y):
        return
    with BLOCK:
        if BX["t"] is None:
            BX["t"] = GT.Trend(GT.path("btc_trend"), cost=BTC["cost"], weekend=False)
        BX["x"] = x
        _set_price("btc", x, y)
        BX["t"].step(x, y, BX["reg"])



def _set_price(key: str, x: dict | None, y: dict | None) -> None:
    """The live page price comes from the scans the gold/BTC loops already make (one TradingView request
    each; a separate price scan made TradingView refuse the server). Two sources must agree (0.3%)."""
    if _agree(x, y):
        PRICE[key] = {"price": x["close"], "tvc": y["close"], "change": x.get("change"), "high": x.get("high"),
                      "low": x.get("low"), "ts": time.time()}


def gold_view() -> dict:
    s = SCALP["s"]
    out = s.view() if s else {"cur": None}
    if SCALP["t"]:
        out["trend"] = SCALP["t"].view(s.x if s else None, SCALP["reg"])
    out["bt"] = SCALP["bt"]
    try:
        from . import goldquant as Q
        px = (PRICE["p"] or {}).get("price") or out.get("price")
        q = Q.compute(SCALP.get("b5") or [], px) if SCALP.get("b5") else None
        if q:
            out["quant"] = {k: v for k, v in q.items() if k not in ("mu5", "s2_5")}
            for t in (out.get("cur"), (out.get("trend") or {}).get("cur")):
                if t and px:
                    t["odds"] = Q.odds(q, t["entry"], t["now_stop"], t["t1"], t["t2"], t["dir"], px)
    except Exception:
        log.exception("quant failed")
    return out


def btc_view() -> dict:
    from datetime import datetime
    from zoneinfo import ZoneInfo
    x = BX["x"]
    p = PRICE.get("btc") or {}
    px = p.get("price") or (x or {}).get("close")
    out = {"asset": "btc", "cur": None, "noscalp": True, "price": px, "change": p.get("change") or (x or {}).get("change"),
           "time": datetime.now(ZoneInfo("Africa/Cairo")).strftime("%H:%M:%S"), "bt": BX["bt"]}
    if BX["t"]:
        xx = dict(x or {})
        if px:
            xx["close"] = px
        out["trend"] = BX["t"].view(xx if x else None, BX["reg"])
    try:
        from . import goldquant as Q
        q = Q.compute(BX["b5"], px) if BX["b5"] else None
        if q:
            out["quant"] = {k: v for k, v in q.items() if k not in ("mu5", "s2_5")}
            t = (out.get("trend") or {}).get("cur")
            if t and px:
                t["odds"] = Q.odds(q, t["entry"], t["now_stop"], t["t1"], t["t2"], t["dir"], px)
    except Exception:
        log.exception("btc quant failed")
    return out
