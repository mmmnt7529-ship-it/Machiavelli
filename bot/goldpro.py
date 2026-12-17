"""📱 The owner's personal gold app: the "many schools" engine (owner's order 2026-12-17).

Everything here reads one confirmed TradingView row (gold.data: OANDA = TVC). It adds:
  • candles judged ONLY on CLOSED bars (`col[1]|tf`), never on the bar still forming, with anti-trap filters:
    at a key level? confirmed by the next bar? with the bigger timeframe? RSI not against it? → real / waiting / trap
  • false breakouts and liquidity sweeps (wick beyond a level, close back inside) = the classic candle trap
  • eight schools vote: trend, momentum, Ichimoku, candles, support/resistance, traps/liquidity, VWAP, TV consensus
  • confluence (−100..+100) decides which side the best trade may take; too little agreement → wait
  • lots: 1 standard lot = 100 oz, so a 1$ move = 100$ per lot, 1$ per 0.01 lot
"""
from __future__ import annotations

from . import gold as G

CTF = {"15": "|15", "60": "|60", "240": "|240", "D": ""}          # candle timeframes
CTF_NAME = {"15": "ربع ساعة", "60": "ساعة", "240": "4 ساعات", "D": "يومي"}
HIGHER = {"15": "60", "60": "240", "240": "D", "D": "D"}
BULL = {"Engulfing.Bullish": ("ابتلاعية شرائية", 3), "Hammer": ("مطرقة", 2), "InvertedHammer": ("مطرقة مقلوبة", 1),
        "MorningStar": ("نجمة الصباح", 3), "3WhiteSoldiers": ("3 جنود بيض", 3), "Harami.Bullish": ("هارامي شرائية", 1),
        "Doji.Dragonfly": ("دوجي اليعسوب", 2), "Kicking.Bullish": ("الركلة الشرائية", 3),
        "AbandonedBaby.Bullish": ("الطفل المهجور الشرائي", 3), "Marubozu.White": ("ماروبوزو صاعدة", 2),
        "LongShadow.Lower": ("ذيل سفلي طويل (رفض للنزول)", 1), "TriStar.Bullish": ("النجوم الثلاثة الشرائية", 2)}
BEAR = {"Engulfing.Bearish": ("ابتلاعية بيعية", 3), "HangingMan": ("الرجل المشنوق", 2), "ShootingStar": ("الشهاب", 2),
        "EveningStar": ("نجمة المساء", 3), "3BlackCrows": ("3 غربان سود", 3), "Harami.Bearish": ("هارامي بيعية", 1),
        "Doji.Gravestone": ("دوجي شاهد القبر", 2), "Kicking.Bearish": ("الركلة البيعية", 3),
        "AbandonedBaby.Bearish": ("الطفل المهجور البيعي", 3), "Marubozu.Black": ("ماروبوزو هابطة", 2),
        "LongShadow.Upper": ("ذيل علوي طويل (رفض للصعود)", 1), "TriStar.Bearish": ("النجوم الثلاثة البيعية", 2)}
NEUTRAL = {"Doji": "دوجي (تردد)", "SpinningTop.White": "قمة دوارة (تردد)", "SpinningTop.Black": "قمة دوارة (تردد)"}
OHLC = ["open", "high", "low", "close"]
EXTRA = ([f"{c}[1]{s}" for s in CTF.values() for c in OHLC] + [f"{c}{s}" for s in ("|15", "|60") for c in OHLC]
         + [f"Candle.{k}[1]{s}" for s in CTF.values() for k in list(BULL) + list(BEAR) + list(NEUTRAL)]
         + [f"{c}{s}" for s in ("|15", "|60") for c in ("ATR", "RSI", "EMA50", "EMA200")]
         + [f"{c}{s}" for s in ("", "|240") for c in ("Ichimoku.CLine", "Ichimoku.BLine", "Ichimoku.Lead1",
                                                       "Ichimoku.Lead2", "CCI20", "W.R", "AO", "Mom", "UO", "Stoch.D")]
         + ["VWAP", "high|1", "low|1"] + [f"Recommend.All{s}" for s in ("|15", "|60", "|240", "", "|1W")])
for _c in EXTRA:                       # one TradingView call carries everything
    if _c not in G.COLS:
        G.COLS.append(_c)

LOT = 100          # ounces in one standard lot


def _n(v) -> bool:
    return G._n(v)


def atr_of(g: dict, tf: str) -> float:
    v = g.get("ATR" + CTF.get(tf, ""))
    return v if _n(v) else g["ATR"]


# ---------------- candles, with the anti-trap filter ----------------

def candles(g: dict) -> list[dict]:
    """Patterns on the last CLOSED bar of each timeframe, each judged: real / waiting / weak / trap."""
    up, dn = G.zones(g)
    sup = [z["lo"] for z in dn[:3]] + [z["hi"] for z in dn[:3]]
    res = [z["lo"] for z in up[:3]] + [z["hi"] for z in up[:3]]
    out = []
    for tf, suf in CTF.items():
        o, h, l, c = (g.get(f"{k}[1]{suf}") for k in OHLC)
        cur = g.get("close" + suf)
        if not all(_n(v) for v in (o, h, l, c, cur)):
            continue
        atr = atr_of(g, tf)
        rng = max(h - l, 1e-9)
        body = abs(c - o)
        hi_tf = HIGHER[tf]
        hsuf = CTF.get(hi_tf, "")
        hc, he = g.get("close" + hsuf), g.get("EMA50" + hsuf)
        rsi = g.get("RSI" + suf)
        found = [(k, n, w, 1) for k, (n, w) in BULL.items() if g.get(f"Candle.{k}[1]{suf}")]
        found += [(k, n, w, -1) for k, (n, w) in BEAR.items() if g.get(f"Candle.{k}[1]{suf}")]
        for k, name, w, d in found:
            why, score = [], 0
            near = any(abs((l if d > 0 else h) - v) <= 0.6 * atr for v in (sup if d > 0 else res))
            if near:
                score += 1
                why.append("✅ على مستوى مهم" if d > 0 else "✅ عند مقاومة مهمة")
            else:
                why.append("✖️ مش عند مستوى مهم (نص الطريق)")
            if _n(hc) and _n(he):
                if (hc > he) == (d > 0):
                    score += 1
                    why.append(f"✅ مع اتجاه الفريم الأكبر ({CTF_NAME.get(hi_tf, 'يومي')})")
                else:
                    why.append(f"✖️ عكس اتجاه الفريم الأكبر ({CTF_NAME.get(hi_tf, 'يومي')})")
            if _n(rsi):
                if (d > 0 and rsi > 70) or (d < 0 and rsi < 30):
                    why.append(f"✖️ RSI {rsi:.0f} ضدها (الحركة ممتدة)")
                else:
                    score += 1
                    why.append(f"✅ RSI {rsi:.0f} مش ضدها")
            tail = (min(o, c) - l) if d > 0 else (h - max(o, c))
            if tail >= 0.5 * rng or body >= 0.6 * rng:
                score += 1
                why.append("✅ جسم أو ذيل رفض واضح")
            else:
                why.append("✖️ الشمعة صغيرة/مترددة")
            if body + (h - l) < 0.25 * atr:
                why.append("✖️ حجم الشمعة أصغر من الحركة العادية بكتير")
                score -= 1
            if (d > 0 and cur > h) or (d < 0 and cur < l):
                state, conf = "confirmed", "✅ اتأكدت: الشمعة اللي بعدها كسرت " + ("قمتها" if d > 0 else "قاعها")
            elif (d > 0 and cur < l) or (d < 0 and cur > h):
                state, conf = "failed", "❌ اتلغت: السعر كسر " + ("قاعها" if d > 0 else "قمتها") + " — دي كانت خدعة"
            else:
                state, conf = "waiting", (f"⏳ مستنية تأكيد: إغلاق فوق {G.p(h)}" if d > 0 else f"⏳ مستنية تأكيد: إغلاق تحت {G.p(l)}")
            verdict = ("trap" if state == "failed" else "real" if state == "confirmed" and score >= 3
                       else "weak" if state == "confirmed" else "waiting" if score >= 2 else "weak")
            out.append({"tf": CTF_NAME[tf], "tfk": tf, "name": name, "dir": d, "weight": w, "score": score,
                        "state": state, "verdict": verdict, "why": why, "confirm": conf,
                        "candle": {"o": o, "h": h, "l": l, "c": c}})
        for k, name in NEUTRAL.items():
            if g.get(f"Candle.{k}[1]{suf}") and tf in ("240", "D"):
                out.append({"tf": CTF_NAME[tf], "tfk": tf, "name": name, "dir": 0, "weight": 1, "score": 0,
                            "state": "info", "verdict": "info", "why": ["السوق متردد على الفريم ده: استنى الشمعة اللي بعدها"],
                            "confirm": "", "candle": {"o": o, "h": h, "l": l, "c": c}})
    rank = {"real": 0, "waiting": 1, "trap": 2, "weak": 3, "info": 4}
    order = {"D": 0, "240": 1, "60": 2, "15": 3}
    return sorted(out, key=lambda x: (rank[x["verdict"]], order[x["tfk"]], -x["weight"]))


def traps(g: dict) -> list[dict]:
    """False breakouts and liquidity sweeps on closed bars: a wick through a level, the close back inside."""
    up, dn = G.zones(g)
    out = []
    for tf in ("60", "240", "D"):
        suf = CTF[tf]
        o, h, l, c = (g.get(f"{k}[1]{suf}") for k in OHLC)
        if not all(_n(v) for v in (o, h, l, c)):
            continue
        atr = atr_of(g, tf)
        for z in up[:4] + dn[:4]:
            lv = z["mid"]
            if h > lv + 0.05 * atr and c < lv and max(o, c) < lv:
                out.append({"tf": CTF_NAME[tf], "dir": -1, "level": lv,
                            "txt": f"كسر كاذب فوق {G.p(lv)} على {CTF_NAME[tf]}: الشمعة دخلت فوقه وقفلت تحته. "
                                   "فخ للمشترين (سحب سيولة فوق القمة)"})
            if l < lv - 0.05 * atr and c > lv and min(o, c) > lv:
                out.append({"tf": CTF_NAME[tf], "dir": 1, "level": lv,
                            "txt": f"كسر كاذب تحت {G.p(lv)} على {CTF_NAME[tf]}: الشمعة نزلت تحته وقفلت فوقه. "
                                   "فخ للبايعين (سحب سيولة تحت القاع)"})
    for tf in ("60", "240"):
        suf = CTF[tf]
        pl, ph, cl, ch, cc = (g.get(k) for k in (f"low[1]{suf}", f"high[1]{suf}", "low" + suf, "high" + suf, "close" + suf))
        if all(_n(v) for v in (pl, ph, cl, ch, cc)):
            if cl < pl and cc > pl:
                out.append({"tf": CTF_NAME[tf], "dir": 1, "level": pl, "live": True,
                            "txt": f"الشمعة الحالية ({CTF_NAME[tf]}) نزلت تحت قاع اللي فاتت {G.p(pl)} ورجعت فوقه: سحب سيولة "
                                   "(لسه الشمعة ماقفلتش، استنى إغلاقها)"})
            if ch > ph and cc < ph:
                out.append({"tf": CTF_NAME[tf], "dir": -1, "level": ph, "live": True,
                            "txt": f"الشمعة الحالية ({CTF_NAME[tf]}) طلعت فوق قمة اللي فاتت {G.p(ph)} ورجعت تحتها: سحب سيولة "
                                   "(لسه الشمعة ماقفلتش، استنى إغلاقها)"})
    return out


# ---------------- the schools ----------------

def _clip(v: float) -> float:
    return max(-1.0, min(1.0, v))


def schools(g: dict, cs: list[dict], tr: list[dict]) -> list[dict]:
    c = g["close"]
    out = []

    s, _ = G.bias(g)
    out.append({"name": "الاتجاه (المتوسطات)", "w": 2, "v": _clip(s / 4),
                "txt": f"{G.bias_text(s)} على الأسبوعي واليومي والـ4 ساعات ({s:+d} من 6)"})

    mv, parts = [], []
    for suf, tn in (("|240", "4س"), ("", "يومي")):
        rsi, m, sg, k = (g.get(x + suf) for x in ("RSI", "MACD.macd", "MACD.signal", "Stoch.K"))
        cci, wr, ao, mom, uo = (g.get(x + suf) for x in ("CCI20", "W.R", "AO", "Mom", "UO"))
        if _n(rsi):
            mv.append(_clip((rsi - 50) / 20))
        if _n(m) and _n(sg):
            mv.append(1 if m > sg else -1)
        if _n(cci):
            mv.append(_clip(cci / 150))
        if _n(wr):
            mv.append(_clip((wr + 50) / 40))
        if _n(ao):
            mv.append(1 if ao > 0 else -1)
        if _n(mom):
            mv.append(1 if mom > 0 else -1)
        if _n(uo):
            mv.append(_clip((uo - 50) / 20))
        if _n(rsi) and _n(cci):
            parts.append(f"{tn}: RSI {rsi:.0f}، CCI {cci:.0f}")
    if mv:
        v = sum(mv) / len(mv)
        out.append({"name": "الزخم (8 مؤشرات)", "w": 1.5, "v": _clip(v),
                    "txt": ("الزخم إيجابي" if v > 0.2 else "الزخم سلبي" if v < -0.2 else "الزخم متعادل")
                           + " · " + " · ".join(parts)})

    iv, it = [], []
    for suf, tn in (("", "يومي"), ("|240", "4 ساعات")):
        t, kj, a, b = (g.get(x + suf) for x in ("Ichimoku.CLine", "Ichimoku.BLine", "Ichimoku.Lead1", "Ichimoku.Lead2"))
        cc = g.get("close" + suf)
        if all(_n(x) for x in (t, kj, a, b, cc)):
            top, bot = max(a, b), min(a, b)
            pos = 1 if cc > top else -1 if cc < bot else 0
            iv += [pos, 1 if t > kj else -1]
            it.append(f"{tn}: السعر {'فوق' if pos > 0 else 'تحت' if pos < 0 else 'جوه'} السحابة ({G.p(bot)}–{G.p(top)})، "
                      f"تينكان {'فوق' if t > kj else 'تحت'} كيجون")
    if iv:
        out.append({"name": "إيشيموكو", "w": 1.5, "v": _clip(sum(iv) / len(iv)), "txt": " · ".join(it)})

    cv = [x["dir"] * x["weight"] * (1 if x["verdict"] == "real" else 0.4)
          for x in cs if x["verdict"] in ("real", "waiting") and x["tfk"] in ("60", "240", "D")]
    cv += [-x["dir"] * 2 for x in cs if x["verdict"] == "trap"]     # a failed pattern points the other way
    real = [x for x in cs if x["verdict"] == "real"]
    out.append({"name": "الشموع اليابانية (مقفولة ومتأكدة بس)", "w": 2, "v": _clip(sum(cv) / 6) if cv else 0,
                "txt": (" · ".join(f"{x['name']} {x['tf']}" for x in real[:3]) + " (حقيقية)") if real
                else "مفيش نموذج شموع حقيقي متأكد دلوقتي"})

    up, dn = G.zones(g)
    atr = g["ATR|240"] if _n(g.get("ATR|240")) else g["ATR"]
    sv, st = 0.0, "السعر في النص بين المستويات"
    if dn and c - dn[0]["hi"] <= 0.7 * atr:
        sv, st = (0.8 if len(dn[0]["names"]) >= 2 else 0.5), f"قريب من دعم {G._rng(dn[0]['lo'], dn[0]['hi'])}"
    if up and up[0]["lo"] - c <= 0.7 * atr:
        sv, st = (-0.8 if len(up[0]["names"]) >= 2 else -0.5), f"قريب من مقاومة {G._rng(up[0]['lo'], up[0]['hi'])}"
    out.append({"name": "الدعم والمقاومة والبيفوت وفيبوناتشي", "w": 1, "v": sv, "txt": st})

    tv = [x["dir"] * (0.5 if x.get("live") else 1) for x in tr]
    out.append({"name": "الفخاخ والسيولة (الكسر الكاذب)", "w": 1.5, "v": _clip(sum(tv) / 2) if tv else 0,
                "txt": tr[0]["txt"] if tr else "مفيش كسر كاذب أو سحب سيولة على الشموع المقفولة"})

    vw = g.get("VWAP")
    if _n(vw):
        out.append({"name": "VWAP (متوسط سعر اليوم)", "w": 0.5, "v": 0.6 if c > vw else -0.6,
                    "txt": f"السعر {'فوق' if c > vw else 'تحت'} VWAP {G.p(vw)}: {'المشترين' if c > vw else 'البايعين'} مسيطرين على اليوم"})

    rv = [(g.get("Recommend.All" + s), n) for s, n in (("|60", "ساعة"), ("|240", "4س"), ("", "يومي"), ("|1W", "أسبوعي"))]
    rv = [(v, n) for v, n in rv if _n(v)]
    if rv:
        out.append({"name": "ملخص TradingView (26 مؤشر)", "w": 1, "v": _clip(sum(v for v, _ in rv) / len(rv) * 2),
                    "txt": " · ".join(f"{n} {'شراء' if v > 0.1 else 'بيع' if v < -0.1 else 'محايد'}" for v, n in rv)})
    return out


def confluence(sc: list[dict]) -> int:
    w = sum(x["w"] for x in sc)
    return round(sum(x["v"] * x["w"] for x in sc) / w * 100) if w else 0


def lots(capital: float, risk_pct: float, stop_usd: float) -> float:
    """Lots for a given risk: risk$ / (stop distance × 100 oz). Rounded DOWN to 0.01 (never more risk)."""
    if stop_usd <= 0 or capital <= 0 or risk_pct <= 0:
        return 0.0
    import math
    return math.floor(capital * risk_pct / 100 / (stop_usd * LOT) * 100) / 100


def analyze(d: dict) -> dict:
    """Adds the schools, candles, traps and a confluence-gated best trade to gold.app_data."""
    g = d["g"]
    a = G.app_data(d)
    cs, tr = candles(g), traps(g)
    sc = schools(g, cs, tr)
    conf = confluence(sc)
    agree = sum(1 for x in sc if x["v"] * conf > 0 and abs(x["v"]) >= 0.2)
    best = None
    if abs(conf) >= 20:
        side = 1 if conf > 0 else -1
        ok = [t for t in a["trades"] if t["dir"] == side and t["rr1"] >= 1.2]
        for t in ok:            # a trade whose trigger was just faked on a closed bar is not taken
            t["trap"] = any(x["dir"] == -side and abs(x["level"] - t["entry"]) <= 0.6 * g["ATR"] for x in tr)
        ok = [t for t in ok if not t["trap"]]
        if ok:
            best = max(ok, key=lambda t: (t["mode"] == "سريع", t["rr1"]))
    a.update(candles=cs, traps=tr, schools=sc, confluence=conf, agree=agree, total=len(sc), best=best,
             verdict=("🟢 شراء قوي" if conf >= 50 else "🟢 ميل للشراء" if conf >= 20 else "🔴 بيع قوي" if conf <= -50
                      else "🔴 ميل للبيع" if conf <= -20 else "⚪️ مفيش اتفاق: استنى"),
             wait_reason=None if best else ("المدارس مش متفقة كفاية (أقل من 20%)" if abs(conf) < 20 else
                                            "المدارس متفقة بس مفيش صفقة في اتجاهها عائدها ≥ 1.2 من مخاطرتها دلوقتي"))
    return a
