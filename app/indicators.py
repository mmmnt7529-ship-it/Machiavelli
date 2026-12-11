"""مؤشرات فنية بدون مكتبات خارجية. كل دالة تاخد قائمة شموع مرتبة من الأقدم للأحدث."""
from __future__ import annotations

from typing import Sequence, TypedDict


class Candle(TypedDict):
    t: int      # unix time (بداية الشمعة)
    o: float
    h: float
    l: float
    c: float
    v: float


def ema(values: Sequence[float], period: int) -> list[float]:
    if not values:
        return []
    k = 2 / (period + 1)
    out = [values[0]]
    for v in values[1:]:
        out.append(v * k + out[-1] * (1 - k))
    return out


def rsi(closes: Sequence[float], period: int = 14) -> float | None:
    if len(closes) <= period:
        return None
    gains, losses = 0.0, 0.0
    for i in range(1, period + 1):
        d = closes[i] - closes[i - 1]
        gains += max(d, 0)
        losses += max(-d, 0)
    avg_g, avg_l = gains / period, losses / period
    for i in range(period + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        avg_g = (avg_g * (period - 1) + max(d, 0)) / period
        avg_l = (avg_l * (period - 1) + max(-d, 0)) / period
    if avg_l == 0:
        return 100.0
    return 100 - 100 / (1 + avg_g / avg_l)


def atr(candles: Sequence[Candle], period: int = 14) -> float | None:
    if len(candles) <= period:
        return None
    trs = []
    for i in range(1, len(candles)):
        h, l, pc = candles[i]["h"], candles[i]["l"], candles[i - 1]["c"]
        trs.append(max(h - l, abs(h - pc), abs(l - pc)))
    val = sum(trs[:period]) / period
    for tr in trs[period:]:
        val = (val * (period - 1) + tr) / period
    return val


def swing_levels(candles: Sequence[Candle], lookback: int = 50) -> dict:
    recent = candles[-lookback:]
    return {
        "recent_high": max(c["h"] for c in recent),
        "recent_low": min(c["l"] for c in recent),
    }


def summarize(candles: Sequence[Candle]) -> dict:
    """ملخص رقمي لفريم واحد يتبعت لـ Claude جنب الشموع الأخيرة."""
    closes = [c["c"] for c in candles]
    e20, e50, e200 = ema(closes, 20), ema(closes, 50), ema(closes, 200)
    last = closes[-1]
    out = {
        "last_close": last,
        "ema20": round(e20[-1], 5),
        "ema50": round(e50[-1], 5),
        "ema200": round(e200[-1], 5) if len(closes) >= 200 else None,
        "rsi14": round(r, 2) if (r := rsi(closes)) is not None else None,
        "atr14": round(a, 5) if (a := atr(candles)) is not None else None,
        "trend": "up" if e20[-1] > e50[-1] else "down",
        "bars": len(candles),
    }
    out.update({k: round(v, 5) for k, v in swing_levels(candles).items()})
    return out
