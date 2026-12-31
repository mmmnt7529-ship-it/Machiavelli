"""Backtest of the gold A-setup scalps (`goldscalp.setup` + `levels`) on real 5-minute candles from Yahoo
(GC=F gold futures, DX-Y.NYB dollar index, SI=F silver; ~60 days). Same rules as live, entries at the trigger
bar's close, exits on later bars' high/low (if stop and target fall in the same bar, the STOP is counted:
pessimistic), spread/slippage charged on every trade. First 2/3 of the days = "in sample", last 1/3 = "out of
sample" — the number that matters. Run: python -m bot.goldbt"""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import requests

from . import goldind as I
from . import goldscalp as S

TZ = ZoneInfo("Africa/Cairo")
UA = {"User-Agent": "Mozilla/5.0"}


def candles(sym: str, rng: str = "60d", iv: str = "5m") -> list[dict]:
    for host in ("query1", "query2"):
        try:
            r = requests.get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{sym}",
                             params={"interval": iv, "range": rng}, headers=UA, timeout=20)
            j = r.json()["chart"]["result"][0]
            q = j["indicators"]["quote"][0]
            out = []
            for i, t in enumerate(j["timestamp"]):
                o, h, l, c, v = (q[k][i] for k in ("open", "high", "low", "close", "volume"))
                if None in (o, h, l, c) or h < l:
                    continue
                out.append({"t": int(t), "o": o, "h": h, "l": l, "c": c, "v": v or 0})
            if out:
                return out
        except Exception:
            continue
    return []


def attach(rows: list, other: list[dict], key: str) -> None:
    """Add the dollar/silver close + EMA20 (5 m) of the same 5-minute slot, as the live scan does."""
    c = [b["c"] for b in other]
    e = I.ema(c, 20)
    m = {b["t"]: (b["c"], e[i]) for i, b in enumerate(other)}
    for r in rows:
        if r and r["t"] in m and m[r["t"]][1] is not None:
            r[key] = {"close": m[r["t"]][0], "EMA20|5": m[r["t"]][1]}


def simulate(bars: list[dict], rows: list, p: dict, t1r: float, t2r: float, max_bars: int, grade=("A",),
             cost: float = S.COST) -> list[dict]:
    trades, i, n = [], 0, len(bars)
    while i < n - 1:
        x = rows[i]
        if not x:
            i += 1
            continue
        hour = datetime.fromtimestamp(bars[i]["t"] + 300, TZ).hour
        wd = datetime.fromtimestamp(bars[i]["t"] + 300, TZ).weekday()
        su = S.setup(x, hour, p)
        if su["grade"] not in grade or wd == 5 or bars[i + 1]["t"] - bars[i]["t"] > 900:
            i += 1
            continue
        d = su["dir"]
        c, st, _, _ = S.levels(x, d, p)
        risk = abs(c - st)
        t1, t2 = c + d * t1r * risk, c + d * t2r * risk
        half, res, j = False, None, i + 1
        while j < n and j <= i + max_bars:
            b = bars[j]
            if b["t"] - bars[j - 1]["t"] > 900:          # market closed / data hole: out at the last close
                res = ("gap", bars[j - 1]["c"])
                break
            lo, hi = b["l"], b["h"]
            stop = c if half else st
            if (lo <= stop) if d > 0 else (hi >= stop):
                res = ("be" if half else "stop", stop)
                break
            if (hi >= t2) if d > 0 else (lo <= t2):
                res = ("t2", t2)
                break
            if not half and ((hi >= t1) if d > 0 else (lo <= t1)):
                half = True
                if (lo <= c) if d > 0 else (hi >= c):     # same bar came back to entry: counted as stopped at BE
                    res = ("be", c)
                    break
            j += 1
        if res is None:
            j = min(j, n - 1)
            res = ("time", bars[j]["c"])
        r = (res[1] - c) * d / risk
        if half:
            r = t1r / 2 + r / 2
        r -= cost / risk
        trades.append({"t": bars[i]["t"], "dir": d, "r": round(r, 3), "how": res[0], "soft": su["soft"][0]})
        i = j + 1                                        # one trade at a time
    return trades


def summary(tr: list[dict]) -> dict:
    if not tr:
        return {"n": 0}
    w = [t for t in tr if t["r"] > 0]
    gw = sum(t["r"] for t in w)
    gl = -sum(t["r"] for t in tr if t["r"] <= 0)
    eq, peak, dd = 0.0, 0.0, 0.0
    for t in tr:
        eq += t["r"]
        peak = max(peak, eq)
        dd = max(dd, peak - eq)
    days = len({datetime.fromtimestamp(t["t"], TZ).date() for t in tr})
    return {"n": len(tr), "win": round(len(w) / len(tr) * 100, 1), "avg_r": round(sum(t["r"] for t in tr) / len(tr), 3),
            "net_r": round(sum(t["r"] for t in tr), 1), "pf": round(gw / gl, 2) if gl else None,
            "max_dd_r": round(dd, 1), "per_day": round(len(tr) / max(1, days), 1),
            "how": {k: sum(1 for t in tr if t["how"] == k) for k in ("t2", "be", "stop", "time", "gap")}}


def load() -> tuple[list[dict], list]:
    g = candles("GC=F")
    rows = I.rows(g)
    dx = candles("DX-Y.NYB")
    ag = candles("SI=F")
    if dx:
        attach(rows, dx, "_dxy")
    if ag:
        attach(rows, ag, "_xag")
    return g, rows


VARIANTS = {   # a handful only (no curve fitting); the live engine uses "base"
    "base": ({}, 1.0, 2.0),
    "t1.5": ({}, 1.5, 2.5),
    "strict": ({"adx": 25, "soft_min": 3}, 1.0, 2.0),
    "loose": ({"adx": 18, "soft_min": 1, "chase": 1.3}, 1.0, 2.0),
}


def run(g=None, rows=None) -> dict:
    if g is None:
        g, rows = load()
    if len(g) < 2000:
        return {"error": "مفيش بيانات كفاية", "bars": len(g)}
    cut = g[int(len(g) * 2 / 3)]["t"]
    out = {"bars": len(g), "from": datetime.fromtimestamp(g[0]["t"], TZ).strftime("%Y-%m-%d"),
           "to": datetime.fromtimestamp(g[-1]["t"], TZ).strftime("%Y-%m-%d"),
           "split": datetime.fromtimestamp(cut, TZ).strftime("%Y-%m-%d"), "at": datetime.now(TZ).strftime("%Y-%m-%d %H:%M"),
           "variants": {}}
    for name, (chg, t1r, t2r) in VARIANTS.items():
        p = {**S.P, **chg}
        tr = simulate(g, rows, p, t1r, t2r, S.MAX_MIN // 5)
        out["variants"][name] = {"all": summary(tr), "in": summary([t for t in tr if t["t"] < cut]),
                                 "out": summary([t for t in tr if t["t"] >= cut])}
    # the old v1 idea for comparison: trade whatever the score says, every time (always grade A/B/-)
    tr = simulate(g, rows, S.P, 1.5, 2.5, 6, grade=("A", "B", "-"))
    out["variants"]["no_filter"] = {"all": summary(tr), "in": summary([t for t in tr if t["t"] < cut]),
                                    "out": summary([t for t in tr if t["t"] >= cut])}
    return out


def combo(g: list[dict], rows: list, h1: list[dict]) -> dict:
    """5-minute A-setups only in the direction of an hourly breakout from the last 24 h (the live rule)."""
    import bisect
    from . import goldtrend as GT
    c = [b["c"] for b in h1]
    h = [b["h"] for b in h1]
    l = [b["l"] for b in h1]
    e = I.ema(c, 200)
    sig = []
    for i in range(210, len(h1)):
        d = 1 if c[i] > max(h[i - GT.N:i]) else -1 if c[i] < min(l[i - GT.N:i]) else 0
        if d and (c[i] - e[i]) * d > 0:
            sig.append((h1[i]["t"] + 3600, d))
    ts = [s[0] for s in sig]
    R = []
    for i, x in enumerate(rows):
        k = bisect.bisect_right(ts, g[i]["t"] + 300) - 1
        ok = x and k >= 0 and g[i]["t"] + 300 - ts[k] <= GT.WINDOW * 3600 and \
            sig[k][1] == (1 if x["EMA20|15"] > x["EMA50|15"] else -1)
        R.append(x if ok else None)
    tr = simulate(g, R, S.P, S.T1R, S.T2R, S.MAX_MIN // 5)
    out = summary(tr)
    out["from"] = datetime.fromtimestamp(g[0]["t"], TZ).strftime("%Y-%m-%d")
    out["to"] = datetime.fromtimestamp(g[-1]["t"], TZ).strftime("%Y-%m-%d")
    base = summary(simulate(g, rows, S.P, S.T1R, S.T2R, S.MAX_MIN // 5))
    raw = summary(simulate(g, rows, S.P, 1.5, 2.5, 6, grade=("A", "B", "-")))
    out["compare"] = {"no_trend": {k: base.get(k) for k in ("n", "win", "avg_r", "net_r")},
                      "every_signal": {k: raw.get(k) for k in ("n", "win", "avg_r", "net_r")}}
    return out


def server() -> dict:
    """Everything the app shows under «اختبار على تاريخ حقيقي» (run at start and every 12 h on the server)."""
    from . import goldtrend as GT
    out = {"at": datetime.now(TZ).strftime("%Y-%m-%d %H:%M")}
    h1 = candles("GC=F", "730d", "1h")
    if len(h1) > 2000:
        out["trend"] = GT.backtest(h1)
        out["with"] = GT.backtest(h1, "with")
        out["aplus"] = GT.backtest(h1, grade="A+")
        out["bgrade"] = GT.backtest(h1, grade="B")
    g, rows = load()
    if len(g) > 2000 and h1:
        out["scalp"] = combo(g, rows, h1)
    return out


def btc_server(cost: float = 20.0) -> dict:
    """Bitcoin: the same hourly trend rules + what 5-minute scalps did (they lost: no scalps for BTC)."""
    from . import goldtrend as GT
    out = {"at": datetime.now(TZ).strftime("%Y-%m-%d %H:%M"), "cost": cost}
    h1 = candles("BTC-USD", "730d", "1h")
    if len(h1) > 2000:
        out["trend"] = GT.backtest(h1, cost=cost)
        out["with"] = GT.backtest(h1, "with", cost=cost)
        out["fast"] = GT.backtest(h1, "fast", cost, 24, 24)
    g = candles("BTC-USD", "60d", "5m")
    if len(g) > 2000:
        rows = I.rows(g)
        eth = candles("ETH-USD", "60d", "5m")
        if eth:
            attach(rows, eth, "_xag")
        tr = simulate(g, rows, {**S.P, "dead": (24, 0)}, S.T1R, S.T2R, S.MAX_MIN // 5, cost=cost)
        out["scalp_any"] = {k: v for k, v in summary(tr).items() if k in ("n", "win", "avg_r", "net_r")}
        out["scalp_any"].update(frm=datetime.fromtimestamp(g[0]["t"], TZ).strftime("%Y-%m-%d"))
    return out


if __name__ == "__main__":
    t0 = time.time()
    print(json.dumps(run(), ensure_ascii=False, indent=1))
    print(f"{time.time() - t0:.1f}s")
