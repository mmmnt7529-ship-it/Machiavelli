"""🔍 Gold read for the owner's app (owner 2026-12-31: «تحليل قوي… ادوات تحليل قويه وارتكاز»).

A DESCRIPTION, not a signal (indicators alone were a coin flip in every test). One TradingView scan:
  - OANDA:XAUUSD checked against TVC:GOLD (0.3%), 4 timeframes scored like bot/btcana.py;
  - 📍 نقاط الارتكاز (pivot points): classic daily (yesterday's H/L/C) and weekly (last week's), plus yesterday's and
    last week's high/low and the nearest $50 round numbers → the closest levels above and below the price;
  - what moves gold: the dollar index (DXY), the US 10-year yield, silver (OANDA = TVC), the gold/silver ratio.
"""
from __future__ import annotations

from . import btcana as BA
from . import gold as G

A, B = "OANDA:XAUUSD", "TVC:GOLD"
DXY, YLD, XAG, XAG2 = "TVC:DXY", "TVC:US10Y", "OANDA:XAGUSD", "TVC:SILVER"
PCOLS = ["high[1]", "low[1]", "close[1]", "high[1]|1W", "low[1]|1W", "close[1]|1W"]


def _n(v) -> bool:
    return G._n(v)


def pivots(hh: float, ll: float, cc: float) -> dict:
    p = (hh + ll + cc) / 3
    return {"P": p, "R1": 2 * p - ll, "S1": 2 * p - hh, "R2": p + (hh - ll), "S2": p - (hh - ll),
            "R3": hh + 2 * (p - ll), "S3": ll - 2 * (hh - p)}


def levels(x: dict, px: float) -> dict | None:
    if not all(_n(x.get(k)) for k in PCOLS[:3]):
        return None
    out = []
    for k, v in pivots(x["high[1]"], x["low[1]"], x["close[1]"]).items():
        out.append({"name": f"{k} يومي", "v": v, "kind": "pivot", "w": 2 if k == "P" else 1})
    if all(_n(x.get(k)) for k in PCOLS[3:]):
        for k, v in pivots(x["high[1]|1W"], x["low[1]|1W"], x["close[1]|1W"]).items():
            if k in ("P", "R1", "S1", "R2", "S2"):
                out.append({"name": f"{k} أسبوعي", "v": v, "kind": "pivot", "w": 3 if k == "P" else 2})
        out += [{"name": "قمة الأسبوع اللي فات", "v": x["high[1]|1W"], "kind": "hl", "w": 3},
                {"name": "قاع الأسبوع اللي فات", "v": x["low[1]|1W"], "kind": "hl", "w": 3}]
    out += [{"name": "قمة امبارح", "v": x["high[1]"], "kind": "hl", "w": 2},
            {"name": "قاع امبارح", "v": x["low[1]"], "kind": "hl", "w": 2}]
    base = int(px // 50) * 50
    for r in (base, base + 50, base - 50, base + 100):
        out.append({"name": f"رقم صحيح {r}", "v": float(r), "kind": "round", "w": 1})
    for z in out:
        z["v"] = round(z["v"], 2)
        z["dist"] = round(z["v"] - px, 2)
    above = sorted([z for z in out if z["dist"] > 0], key=lambda z: z["dist"])[:4]
    below = sorted([z for z in out if z["dist"] < 0], key=lambda z: -z["dist"])[:4]
    dp = pivots(x["high[1]"], x["low[1]"], x["close[1]"])
    zone = next((f"بين {a} و{b}" for a, b in (("S3", "S2"), ("S2", "S1"), ("S1", "P"), ("P", "R1"), ("R1", "R2"), ("R2", "R3"))
                 if dp[a] <= px < dp[b]), "فوق R3" if px >= dp["R3"] else "تحت S3")
    return {"above": above, "below": below, "zone": zone, "bias": "فوق نقطة الارتكاز اليومية" if px >= dp["P"] else
            "تحت نقطة الارتكاز اليومية", "daily": {k: round(v, 2) for k, v in dp.items()}}


def read() -> dict | None:
    cols = list(dict.fromkeys(BA._cols() + PCOLS))
    rows = G._scan([A, B, DXY, YLD, XAG, XAG2], cols)
    x, y = rows.get(A), rows.get(B)
    if not x or not y or not _n(x.get("close")) or not _n(y.get("close")) or abs(x["close"] / y["close"] - 1) > 0.003:
        return None
    px = x["close"]
    tfs = []
    for tf, name, w in BA.TFS:
        t = BA.tf_score(x, tf, px)
        if t:
            tfs.append({"tf": name, "w": w, **t})
    if not tfs:
        return None
    total = sum(t["score"] * t["w"] for t in tfs) / sum(5 * t["w"] for t in tfs) * 100
    agree = len({1 if t["score"] > 0 else -1 if t["score"] < 0 else 0 for t in tfs}) == 1
    out = {"price": px, "tfs": tfs, "total": round(total), "agree": agree,
           "word": ("صاعد" if total > 0 else "هابط") + (" قوي" if abs(total) >= 50 else "") if abs(total) >= 20 else "متذبذب",
           "ranges": [], "moves": {}, "context": [], "levels": levels(x, px)}
    for name, lo, hi in (("اليوم", x.get("low"), x.get("high")), ("5 أيام", x.get("Low.5D"), x.get("High.5D")),
                         ("الشهر", x.get("Low.1M"), x.get("High.1M"))):
        p = BA._pos(px, lo, hi)
        if p is not None:
            out["ranges"].append({"name": name, "lo": round(lo, 2), "hi": round(hi, 2), "pos": p})
    for name, k in (("ساعة", "ATR|60"), ("4 ساعات", "ATR|240"), ("يوم", "ATR")):
        if _n(x.get(k)):
            out["moves"][name] = round(x[k], 2)
    for k, name in (("change|60", "آخر ساعة"), ("change|240", "آخر 4 ساعات"), ("change", "النهارده"),
                    ("Perf.W", "أسبوع"), ("Perf.1M", "شهر")):
        if _n(x.get(k)):
            out.setdefault("perf", []).append({"name": name, "v": round(x[k], 2)})
    d = rows.get(DXY)
    if d and _n(d.get("close")) and _n(d.get("change")):
        up = d["change"] > 0
        out["context"].append({"name": "مؤشر الدولار DXY", "v": f"{d['close']:.2f} ({d['change']:+.2f}%)",
                               "txt": "الدولار طالع: ده عادةً ضغط على الدهب" if up else "الدولار نازل: ده عادةً بيساعد الدهب"})
    yl = rows.get(YLD)
    if yl and _n(yl.get("close")) and _n(yl.get("change")):
        out["context"].append({"name": "عائد السندات الأمريكية 10 سنين", "v": f"{yl['close']:.2f}% ({yl['change']:+.2f}%)",
                               "txt": "العائد طالع: الدهب (اللي مالوش عائد) بيبقى أقل جاذبية" if yl["change"] > 0 else
                               "العائد نازل: ده عادةً في صالح الدهب"})
    s1, s2 = rows.get(XAG), rows.get(XAG2)
    if s1 and s2 and _n(s1.get("close")) and _n(s2.get("close")) and abs(s1["close"] / s2["close"] - 1) < 0.004 \
            and _n(s1.get("change")) and _n(x.get("change")):
        same = (s1["change"] > 0) == (x["change"] > 0)
        out["context"].append({"name": "الفضة", "v": f"{s1['close']:.2f} ({s1['change']:+.2f}%)",
                               "txt": "ماشية مع الدهب: الحركة حقيقية في المعادن" if same else
                               "عكس الدهب: خد بالك، الحركة مش متأكدة"})
        out["context"].append({"name": "نسبة الدهب للفضة", "v": f"{px / s1['close']:.1f}",
                               "txt": "كام أونصة فضة تساوي أونصة دهب. فوق 80 = الفضة رخيصة تاريخيًا قصاد الدهب"})
    return out
