"""₿ Bitcoin read for the owner's app (owner 2026-12-25: «تحليل قوي اكتر وشويه تفاصيل تنفعني»).

A DESCRIPTION, not a signal: indicators alone were a coin flip in every test, so nothing here opens a trade.
One TradingView scan (BINANCE:BTCUSDT checked against COINBASE:BTCUSD, ETH, BTC dominance, USDT dominance):
  - 4 timeframes (15 m, 1 h, 4 h, 1 day): trend from price vs EMA20/50/200, MACD, RSI, ADX → a −5…+5 score each;
  - where the price sits in its 24 h / 5-day / 1-month range, typical move per hour / 4 h / day (ATR);
  - context: ETH agreeing or not, BTC dominance and USDT dominance (money hiding in stablecoins) rising or falling.
"""
from __future__ import annotations

from . import gold as G

A, B, ETH, DOM, USDT = "BINANCE:BTCUSDT", "COINBASE:BTCUSD", "BINANCE:ETHUSDT", "CRYPTOCAP:BTC.D", "CRYPTOCAP:USDT.D"
TFS = (("15", "ربع ساعة", 1), ("60", "ساعة", 2), ("240", "4 ساعات", 3), ("", "يومي", 3))


def _cols() -> list[str]:
    c = ["close", "change", "high", "low", "High.5D", "Low.5D", "High.1M", "Low.1M", "Perf.W", "Perf.1M",
         "Volatility.D", "change|60", "change|240"]
    for tf, _, _ in TFS:
        s = "|" + tf if tf else ""
        c += [f"EMA20{s}", f"EMA50{s}", f"EMA200{s}", f"RSI{s}", f"MACD.macd{s}", f"MACD.signal{s}", f"ADX{s}",
              f"ATR{s}", f"Recommend.All{s}"]
    return c


def _n(v) -> bool:
    return G._n(v)


def tf_score(x: dict, tf: str, px: float) -> dict | None:
    s = "|" + tf if tf else ""
    e20, e50, e200 = x.get(f"EMA20{s}"), x.get(f"EMA50{s}"), x.get(f"EMA200{s}")
    rsi, m, sg, adx = x.get(f"RSI{s}"), x.get(f"MACD.macd{s}"), x.get(f"MACD.signal{s}"), x.get(f"ADX{s}")
    if not all(_n(v) for v in (e20, e50, rsi, m, sg)):
        return None
    pts = [(1 if px > e20 else -1), (1 if e20 > e50 else -1), (1 if m > sg else -1), (1 if rsi > 50 else -1)]
    if _n(e200):
        pts.append(1 if px > e200 else -1)
    sc = sum(pts)
    word = "صاعد قوي" if sc >= 4 else "صاعد" if sc >= 2 else "هابط قوي" if sc <= -4 else "هابط" if sc <= -2 else "محايد"
    notes = []
    if rsi >= 70:
        notes.append("RSI متشبع شراء")
    elif rsi <= 30:
        notes.append("RSI متشبع بيع")
    if _n(adx):
        notes.append("اتجاه قوي" if adx >= 25 else "مفيش اتجاه واضح" if adx < 18 else "اتجاه متوسط")
    return {"score": sc, "word": word, "rsi": round(rsi, 1), "adx": round(adx, 1) if _n(adx) else None,
            "macd": "فوق الإشارة" if m > sg else "تحت الإشارة", "e200": "فوق" if _n(e200) and px > e200 else "تحت" if _n(e200) else None,
            "atr": round(x.get(f"ATR{s}"), 2) if _n(x.get(f"ATR{s}")) else None, "notes": notes,
            "tv": round(x.get(f"Recommend.All{s}"), 2) if _n(x.get(f"Recommend.All{s}")) else None}


def _pos(px, lo, hi) -> int | None:
    if not all(_n(v) for v in (px, lo, hi)) or hi <= lo:
        return None
    return round((px - lo) / (hi - lo) * 100)


def read() -> dict | None:
    rows = G._scan([A, B, ETH, DOM, USDT], _cols())
    x, y = rows.get(A), rows.get(B)
    if not x or not y or not _n(x.get("close")) or not _n(y.get("close")) or abs(x["close"] / y["close"] - 1) > 0.003:
        return None
    px = x["close"]
    tfs = []
    for tf, name, w in TFS:
        t = tf_score(x, tf, px)
        if t:
            tfs.append({"tf": name, "w": w, **t})
    if not tfs:
        return None
    total = sum(t["score"] * t["w"] for t in tfs) / sum(5 * t["w"] for t in tfs) * 100
    agree = len({1 if t["score"] > 0 else -1 if t["score"] < 0 else 0 for t in tfs}) == 1
    out = {"price": px, "tfs": tfs, "total": round(total), "agree": agree,
           "word": ("صاعد" if total > 0 else "هابط") + (" قوي" if abs(total) >= 50 else "") if abs(total) >= 20 else "متذبذب",
           "ranges": [], "moves": {}, "context": []}
    for name, lo, hi in (("اليوم", x.get("low"), x.get("high")), ("5 أيام", x.get("Low.5D"), x.get("High.5D")),
                         ("الشهر", x.get("Low.1M"), x.get("High.1M"))):
        p = _pos(px, lo, hi)
        if p is not None:
            out["ranges"].append({"name": name, "lo": round(lo, 2), "hi": round(hi, 2), "pos": p})
    for name, k in (("ساعة", "ATR|60"), ("4 ساعات", "ATR|240"), ("يوم", "ATR")):
        if _n(x.get(k)):
            out["moves"][name] = round(x[k], 2)
    for k, name in (("change|60", "آخر ساعة"), ("change|240", "آخر 4 ساعات"), ("change", "النهارده"),
                    ("Perf.W", "أسبوع"), ("Perf.1M", "شهر")):
        if _n(x.get(k)):
            out.setdefault("perf", []).append({"name": name, "v": round(x[k], 2)})
    e = rows.get(ETH)
    if e and _n(e.get("change")) and _n(x.get("change")):
        same = (e["change"] > 0) == (x["change"] > 0)
        out["context"].append({"name": "الإيثريوم", "v": f"{e['change']:+.2f}%",
                               "txt": "ماشي في نفس الاتجاه: الحركة عامة في السوق" if same else
                               "عكس البيتكوين: الحركة خاصة بالبيتكوين، خد بالك"})
    for sym, name, up_txt, dn_txt in (
            (DOM, "سيطرة البيتكوين", "طالعة: الفلوس رايحة للبيتكوين أكتر من باقي العملات",
             "نازلة: الفلوس رايحة للعملات التانية"),
            (USDT, "سيطرة USDT", "طالعة: ناس بتخرج للدولار الرقمي (ضغط على السعر)",
             "نازلة: فلوس داخلة السوق من الدولار الرقمي")):
        r = rows.get(sym)
        if r and _n(r.get("close")) and _n(r.get("EMA20|60")):
            out["context"].append({"name": name, "v": f"{r['close']:.2f}%",
                                   "txt": up_txt if r["close"] > r["EMA20|60"] else dn_txt})
    return out
