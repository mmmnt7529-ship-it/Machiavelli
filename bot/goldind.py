"""Indicators computed from candle arrays with TradingView's formulas (EMA seeded by SMA, Wilder RSI/ATR/ADX,
MACD 12/26/9, session VWAP). Used by the gold-scalp backtest so the SAME rules (`goldscalp.setup`) can be tested
on history: `rows()` turns 5-minute candles into dicts with TradingView scanner keys (EMA20|5, ADX|15, …)."""
from __future__ import annotations

import math


def ema(xs: list[float], n: int) -> list[float | None]:
    out: list[float | None] = [None] * len(xs)
    if len(xs) < n:
        return out
    a = 2 / (n + 1)
    e = sum(xs[:n]) / n
    out[n - 1] = e
    for i in range(n, len(xs)):
        e = xs[i] * a + e * (1 - a)
        out[i] = e
    return out


def rma(xs: list[float], n: int) -> list[float | None]:
    out: list[float | None] = [None] * len(xs)
    if len(xs) < n:
        return out
    e = sum(xs[:n]) / n
    out[n - 1] = e
    for i in range(n, len(xs)):
        e = (e * (n - 1) + xs[i]) / n
        out[i] = e
    return out


def rsi(c: list[float], n: int = 14) -> list[float | None]:
    if len(c) < 2:
        return [None] * len(c)
    up = [0.0] + [max(0.0, c[i] - c[i - 1]) for i in range(1, len(c))]
    dn = [0.0] + [max(0.0, c[i - 1] - c[i]) for i in range(1, len(c))]
    u, d = rma(up[1:], n), rma(dn[1:], n)
    out: list[float | None] = [None]
    for a, b in zip(u, d):
        out.append(None if a is None else 100.0 if b == 0 else 100 - 100 / (1 + a / b))
    return out


def tr(h, l, c) -> list[float]:
    return [h[0] - l[0]] + [max(h[i] - l[i], abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1])) for i in range(1, len(c))]


def atr(h, l, c, n: int = 14):
    return rma(tr(h, l, c), n)


def macd(c, f=12, s=26, g=9):
    a, b = ema(c, f), ema(c, s)
    m = [None if x is None or y is None else x - y for x, y in zip(a, b)]
    first = next((i for i, v in enumerate(m) if v is not None), None)
    sig: list[float | None] = [None] * len(c)
    if first is not None:
        part = ema([v for v in m[first:]], g)
        sig[first:] = part
    return m, sig


def adx(h, l, c, n: int = 14):
    pdm = [0.0] + [(h[i] - h[i - 1]) if (h[i] - h[i - 1]) > (l[i - 1] - l[i]) and (h[i] - h[i - 1]) > 0 else 0.0
                   for i in range(1, len(c))]
    mdm = [0.0] + [(l[i - 1] - l[i]) if (l[i - 1] - l[i]) > (h[i] - h[i - 1]) and (l[i - 1] - l[i]) > 0 else 0.0
                   for i in range(1, len(c))]
    t = rma(tr(h, l, c), n)
    p, m = rma(pdm, n), rma(mdm, n)
    dip = [None if a is None or not b else 100 * a / b for a, b in zip(p, t)]
    dim = [None if a is None or not b else 100 * a / b for a, b in zip(m, t)]
    dx = [0.0 if a is None or b is None or a + b == 0 else 100 * abs(a - b) / (a + b) for a, b in zip(dip, dim)]
    first = next((i for i, v in enumerate(dip) if v is not None), len(c))
    ad: list[float | None] = [None] * len(c)
    if first < len(c):
        ad[first:] = rma(dx[first:], n)
    return ad, dip, dim


def resample(bars: list[dict], k: int) -> tuple[list[dict], list[int]]:
    """Group 5-minute bars into k-bar buckets aligned on the clock; returns bigger bars and, for each 5 m bar,
    the index of the bigger bar it belongs to."""
    out, idx, key = [], [], None
    for b in bars:
        kk = b["t"] // (300 * k)
        if kk != key:
            out.append({"t": kk * 300 * k, "o": b["o"], "h": b["h"], "l": b["l"], "c": b["c"], "v": b.get("v", 0)})
            key = kk
        else:
            o = out[-1]
            o["h"], o["l"], o["c"] = max(o["h"], b["h"]), min(o["l"], b["l"]), b["c"]
            o["v"] += b.get("v", 0)
        idx.append(len(out) - 1)
    return out, idx


def _ok(*v) -> bool:
    return all(x is not None and not (isinstance(x, float) and math.isnan(x)) for x in v)


def rows(bars: list[dict], pre: str = "") -> list[dict | None]:
    """For each closed 5 m bar i → a dict like a TradingView scan taken right at its close (current price =
    that close, `[1]|5` = that bar). Higher timeframes use their completed bars plus the forming one for EMAs."""
    c = [b["c"] for b in bars]
    h = [b["h"] for b in bars]
    l = [b["l"] for b in bars]
    e20, e50, e200 = ema(c, 20), ema(c, 50), ema(c, 200)
    r5 = rsi(c)
    a5 = atr(h, l, c)
    m5, s5 = macd(c)
    ad5, _, _ = adx(h, l, c)
    b15, i15 = resample(bars, 3)
    b60, i60 = resample(bars, 12)
    c15 = [b["c"] for b in b15]
    h15 = [b["h"] for b in b15]
    l15 = [b["l"] for b in b15]
    e15_20, e15_50 = ema(c15, 20), ema(c15, 50)
    a15 = atr(h15, l15, c15)
    ad15, dp15, dm15 = adx(h15, l15, c15)
    m15, s15 = macd(c15)
    c60 = [b["c"] for b in b60]
    e60_50 = ema(c60, 50)
    # session VWAP, reset at 22:00 UTC (gold's daily break)
    vw, pv, vv, day = [], 0.0, 0.0, None
    for b in bars:
        d = (b["t"] + 2 * 3600) // 86400
        if d != day:
            pv, vv, day = 0.0, 0.0, d
        v = b.get("v") or 1
        pv += (b["h"] + b["l"] + b["c"]) / 3 * v
        vv += v
        vw.append(pv / vv)
    out: list[dict | None] = []
    for i, b in enumerate(bars):
        j, k = i15[i], i60[i]
        cur = c[i]

        def part(series, idx, n):   # EMA of the forming bigger bar = previous EMA moved toward the current price
            prev = series[idx - 1] if idx >= 1 else None
            if prev is None:
                return None
            a = 2 / (n + 1)
            return cur * a + prev * (1 - a)
        row = {"t": b["t"], "close": cur, "open[1]|5": b["o"], "high[1]|5": b["h"], "low[1]|5": b["l"],
               "close[1]|5": b["c"], "EMA20|5": e20[i], "EMA50|5": e50[i], "EMA200|5": e200[i], "RSI|5": r5[i],
               "ATR|5": a5[i], "MACD.macd|5": m5[i], "MACD.signal|5": s5[i], "ADX|5": ad5[i],
               "EMA20|15": part(e15_20, j, 20), "EMA50|15": part(e15_50, j, 50),
               "ATR|15": a15[j - 1] if j >= 1 else None, "ADX|15": ad15[j - 1] if j >= 1 else None,
               "ADX+DI|15": dp15[j - 1] if j >= 1 else None, "ADX-DI|15": dm15[j - 1] if j >= 1 else None,
               "MACD.macd|15": m15[j - 1] if j >= 1 else None, "MACD.signal|15": s15[j - 1] if j >= 1 else None,
               "EMA50|60": part(e60_50, k, 50), "VWAP": vw[i]}
        out.append(row if _ok(*(v for kk, v in row.items() if kk != "EMA200|5")) else None)
    return out
