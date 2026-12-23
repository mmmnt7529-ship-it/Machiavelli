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
         + ["VWAP", "high|1", "low|1", "MoneyFlow", "MoneyFlow|60", "MoneyFlow|15", "ChaikinMoneyFlow",
            "ChaikinMoneyFlow|60", "relative_volume_10d_calc", "relative_volume_intraday|5",
            "volume|60", "volume[1]|60", "volume|15", "volume[1]|15"] + [f"Recommend.All{s}" for s in ("|15", "|60", "|240", "", "|1W")])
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


def schools(g: dict, cs: list[dict], tr: list[dict], fl: dict | None = None) -> list[dict]:
    c = g["close"]
    out = []
    if fl and fl["lines"]:
        out.append({"name": "مين بيشتري ومين بيبيع (تدفق الفلوس)", "w": 2, "v": fl["v"],
                    "txt": f"المشترين {fl['buy']}% · البايعين {100 - fl['buy']}%"})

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


FLOW_T = ["AMEX:GLD", "COMEX:GC1!"]
FLOW_C = ["close", "change", "volume", "relative_volume_10d_calc", "MoneyFlow", "ChaikinMoneyFlow",
          "MoneyFlow|60", "ChaikinMoneyFlow|60", "change|60"]


def flow_rows() -> dict:
    return G._scan(FLOW_T, FLOW_C)


def flow(g: dict, ext: dict) -> dict:
    """Who is in control: buyers vs sellers from money-flow and volume (no single orders exist for spot gold).
    Returns {"v": -1..1, "buy": %, "lines": [...]}"""
    votes, lines = [], []

    def mfi(v, where):
        if _n(v):
            votes.append(_clip((v - 50) / 25))
            lines.append(f"تدفق الفلوس MFI {where}: <b>{v:.0f}</b> ← "
                         + ("المشترين داخلين بفلوس" if v >= 60 else "البايعين خارجين بفلوس" if v <= 40 else "متوازن"))

    def cmf(v, where):
        if _n(v):
            votes.append(_clip(v / 0.15))
            lines.append(f"تجميع/تصريف (Chaikin) {where}: <b>{v:+.2f}</b> ← "
                         + ("تجميع (شراء هادي)" if v > 0.05 else "تصريف (بيع هادي)" if v < -0.05 else "مفيش سيطرة واضحة"))

    mfi(g.get("MoneyFlow|60"), "على الساعة")
    mfi(g.get("MoneyFlow"), "على اليومي")
    cmf(g.get("ChaikinMoneyFlow|60"), "على الساعة")
    cmf(g.get("ChaikinMoneyFlow"), "على اليومي")
    for tf, n in (("|15", "ربع ساعة"), ("|60", "ساعة")):        # who closed the last CLOSED bar
        o, h, l, c = (g.get(f"{k}[1]{tf}") for k in OHLC)
        vo, vp = g.get("volume" + tf), g.get(f"volume[1]{tf}")
        if all(_n(x) for x in (o, h, l, c)) and h > l:
            pos = (c - l) / (h - l)
            votes.append(_clip((pos - 0.5) * 2))
            lines.append(f"آخر شمعة {n} مقفولة: قفلت عند {pos * 100:.0f}% من مداها ← "
                         + ("المشترين قفلوها" if pos >= 0.65 else "البايعين قفلوها" if pos <= 0.35 else "تعادل"))
    rv = g.get("relative_volume_10d_calc")
    act = ""
    if _n(rv):
        act = "نشاط أعلى من العادي" if rv >= 1.2 else "نشاط أقل من العادي (حركة أضعف)" if rv < 0.8 else "نشاط عادي"
        lines.append(f"حجم التداول النهارده: {rv:.1f}× المعتاد ← {act}")
    for t, name in (("AMEX:GLD", "صندوق GLD (فلوس المؤسسات)"), ("COMEX:GC1!", "عقود COMEX الآجلة")):
        x = ext.get(t) or {}
        if not _n(x.get("change")):
            continue
        v = x.get("ChaikinMoneyFlow|60") if _n(x.get("ChaikinMoneyFlow|60")) else x.get("ChaikinMoneyFlow")
        m = x.get("MoneyFlow|60") if _n(x.get("MoneyFlow|60")) else x.get("MoneyFlow")
        r = x.get("relative_volume_10d_calc")
        bits = []
        if _n(m):
            votes.append(_clip((m - 50) / 25) * 1.5)
            bits.append(f"MFI {m:.0f}")
        if _n(v):
            votes.append(_clip(v / 0.15) * 1.5)
            bits.append(f"Chaikin {v:+.2f}")
        if _n(r):
            bits.append(f"حجم {r:.1f}× المعتاد")
        lines.append(f"{name}: {x['change']:+.2f}% · " + " · ".join(bits))
    v = _clip(sum(votes) / len(votes)) if votes else 0.0
    return {"v": v, "buy": round(50 + v * 50), "lines": lines, "activity": act}


def eta(dist: float, g: dict) -> tuple[int, int] | None:
    """Rough minutes to cover `dist` at gold's usual speed (1-hour ATR): straight trend (fast) … random walk (slow)."""
    a60 = g.get("ATR|60")
    if not _n(a60) or a60 <= 0 or dist <= 0:
        return None
    k = dist / a60
    lo, hi = sorted((k * 60, min(k * k * 60, k * 180)))
    return max(5, round(lo / 5) * 5), max(10, round(hi / 5) * 5)


def eta_txt(m: tuple[int, int] | None) -> str:
    if not m:
        return "-"
    lo, hi = m
    if hi < 90:
        return f"{lo} دقيقة" if lo == hi else f"{lo}–{hi} دقيقة"
    h = lambda x: f"{x / 60:.1f}".rstrip("0").rstrip(".")  # noqa: E731
    if lo < 90:
        return f"{lo} دقيقة – {h(hi)} ساعة"
    return f"{h(lo)}–{h(hi)} ساعة"


def confluence(sc: list[dict]) -> int:
    w = sum(x["w"] for x in sc)
    return round(sum(x["v"] * x["w"] for x in sc) / w * 100) if w else 0


def lots(capital: float, risk_pct: float, stop_usd: float) -> float:
    """Lots for a given risk: risk$ / (stop distance × 100 oz). Rounded DOWN to 0.01 (never more risk)."""
    if stop_usd <= 0 or capital <= 0 or risk_pct <= 0:
        return 0.0
    import math
    return math.floor(capital * risk_pct / 100 / (stop_usd * LOT) * 100) / 100


MIN_STRENGTH = 20      # below this the app shows the lean only, no entry (weak calls flipped and lost)


def fired(t: dict, g: dict) -> bool:
    """The scenario's own condition, on the last CLOSED bar (1 h quick / 4 h swing):
    breakout = closed above the level · breakdown = closed below · pullback = dipped into the zone and closed
    back above it · rally = poked into the zone and closed back below it."""
    suf = "|60" if t.get("mode") == "سريع" else "|240"
    o, h, l, c = (g.get(f"{k}[1]{suf}") for k in OHLC)
    if not all(_n(x) for x in (h, l, c)):
        return False
    z0, z1 = t["zone"]
    k = t.get("kind")
    if k == "breakout":
        return c > z0
    if k == "breakdown":
        return c < z1
    if k == "pullback":
        return l <= z1 and c > z1
    if k == "rally":
        return h >= z0 and c < z0
    return False


def exhausted(g: dict, side: int) -> bool:
    """The day already ran ≥0.7 ATR that way and the price sits at the edge: chasing it is how traps work."""
    hi, lo, c, atr = g.get("high"), g.get("low"), g["close"], g["ATR"]
    if not all(_n(x) for x in (hi, lo)) or hi - lo < 0.7 * atr:
        return False
    pos = (c - lo) / (hi - lo)
    return pos <= 0.2 if side < 0 else pos >= 0.8


def strength_txt(x: int) -> str:
    return "قوي جدًا" if x >= 50 else "قوي" if x >= 30 else "متوسط" if x >= 15 else "ضعيف"


def analyze(d: dict, ext: dict | None = None) -> dict:
    """ONE decisive call: the stronger side (confluence of 9 schools incl. money flow), its best trade,
    and a rough time to the entry and the targets. The strength is always shown, never hidden."""
    g = d["g"]
    a = G.app_data(d)
    cs, tr = candles(g), traps(g)
    fl = flow(g, ext or {})
    sc = schools(g, cs, tr, fl)
    conf = confluence(sc)
    side = 1 if conf > 0 else -1 if conf < 0 else (1 if fl["v"] >= 0 else -1)
    agree = sum(1 for x in sc if x["v"] * side > 0 and abs(x["v"]) >= 0.2)
    ts = [t for t in a["trades"] if t["dir"] == side]
    for t in ts:
        t["trap"] = any(x["dir"] == -side and abs(x["level"] - t["entry"]) <= 0.6 * g["ATR"] for x in tr)
    chase = exhausted(g, side)
    pool = [t for t in ts if t["rr1"] >= 1.2 and not t["trap"]
            and not (chase and t["kind"] in ("breakout", "breakdown"))]
    best = (max(pool, key=lambda t: (t["kind"] in ("pullback", "rally"), t["mode"] == "سريع", t["rr1"]))
            if pool and abs(conf) >= MIN_STRENGTH else None)
    c = a["price"]
    if best:
        inside = best["zone"][0] <= c <= best["zone"][1]
        best["eta_entry"] = "السعر جوه منطقة الدخول دلوقتي" if inside else eta_txt(eta(min(abs(c - z) for z in best["zone"]), g))
        best["eta_t1"] = eta_txt(eta(abs(best["t1"] - best["entry"]), g))
        best["eta_t2"] = eta_txt(eta(abs(best["t2"] - best["entry"]), g))
        best["weak"] = best["rr1"] < 1
        best["fired"] = fired(best, g)
    st = abs(conf)
    a.update(candles=cs, traps=tr, schools=sc, confluence=conf, agree=agree, total=len(sc), best=best, flow=fl,
             side=side, strength=st, strength_txt=strength_txt(st),
             verdict=f"{'صعود ↑ شراء' if side > 0 else 'هبوط ↓ بيع'}",
             note=(f"الترشيح ضعيف ({st}%): ده ميل بس، مفيش دخول لحد ما القوة توصل {MIN_STRENGTH}%" if st < MIN_STRENGTH else
                   "ترشيح متوسط: التزم بالشرط والوقف" if st < 30 else "ترشيح قوي: المدارس متفقة"),
             chase=chase,
             wait_reason=None if best else (
                 f"قوة الترشيح {st}% أقل من {MIN_STRENGTH}%: السوق متلخبط، والدخول هنا زي رمي عملة" if st < MIN_STRENGTH else
                 "السعر جري خلاص في الاتجاه ده وواقف على الطرف: الدخول دلوقتي مطاردة. استنى ارتداد لمستوى"
                 if chase else "مفيش صفقة في الاتجاه ده عائدها ≥ 1.2 من مخاطرتها دلوقتي"))
    return a


# ---------------- 🔔 the owner's push alerts (sent by the Telegram bot, to the owner only) ----------------

APP_URL = "https://mmmnt7529-ship-it.github.io/Machiavelli/"  # free static page since 2026-12-23 (Railway closed)
DAILY_MAX = 15


def _trade_lines(t: dict) -> str:
    return (f"• الدخول: <b>{G.p(t['zone'][0])} – {G.p(t['zone'][1])}</b>\n"
            f"• الوقف: <b>{G.p(t['stop'])}</b> ({t['risk']:,.0f}$)\n"
            f"• هدف 1: <b>{G.p(t['t1'])}</b> · هدف 2: <b>{G.p(t['t2'])}</b> (عائد/مخاطرة {t['rr1']:.1f})\n"
            f"• الشرط: {t['when']}")


def hot(a: dict, g: dict, mem: dict, now) -> list[str]:
    """New alerts for the owner, updating `mem` (state["goldalert"]). Pure apart from `now`.
    Only strong, confirmed things: a weak call never pings."""
    today, ts = now.strftime("%Y-%m-%d"), now.timestamp()
    if mem.get("day") != today:
        mem.update(day=today, n=0)
    sent = mem.setdefault("sent", {})
    for k in [k for k, v in sent.items() if ts - v > 12 * 3600]:
        del sent[k]
    out: list[str] = []
    c, side, st = a["price"], a["side"], a["strength"]
    atr4 = g["ATR|240"] if _n(g.get("ATR|240")) else g["ATR"]
    atr1 = g["ATR|60"] if _n(g.get("ATR|60")) else atr4 / 2
    hi = max(x for x in (c, g.get("high|1")) if _n(x))
    lo = min(x for x in (c, g.get("low|1")) if _n(x))
    word = "شراء ↑" if side > 0 else "بيع ↓"
    fl = a.get("flow", {})
    flow_ok = (fl.get("buy", 50) >= 58) if side > 0 else (fl.get("buy", 50) <= 42)
    real = [x for x in a["candles"] if x["verdict"] == "real" and x["dir"] == side and x["tfk"] in ("60", "240", "D")]

    def once(key: str, text: str) -> None:
        if key not in sent:
            sent[key] = ts
            out.append(text)

    # follow every «ادخل» alert to its end, honestly (wins and losses)
    for r in mem.setdefault("open", []):
        d = r["dir"]
        stop = r["entry"] if r.get("t1") else r["stop"]
        if (lo <= stop) if d > 0 else (hi >= stop):
            r["done"] = "be" if r.get("t1") else "stop"
            out.append(f"{'↩️ خرجت على الدخول بعد هدف 1' if r.get('t1') else '❌ ضربت الوقف'} · صفقة {r['side']} من "
                       f"{G.p(r['entry'])} (وقف {G.p(r['stop'])})")
        elif (hi >= r["t2"]) if d > 0 else (lo <= r["t2"]):
            r["done"] = "t2"
            out.append(f"✅✅ هدف 2 اتضرب: {G.p(r['t2'])} · صفقة {r['side']} من {G.p(r['entry'])}")
        elif not r.get("t1") and ((hi >= r["t1v"]) if d > 0 else (lo <= r["t1v"])):
            r["t1"] = True
            out.append(f"✅ هدف 1 اتضرب: {G.p(r['t1v'])} · اقفل النص وانقل الوقف للدخول {G.p(r['entry'])}")
    rec = mem.setdefault("record", {"t2": 0, "be": 0, "stop": 0})
    for r in mem["open"]:
        if r.get("done"):
            rec[r["done"]] = rec.get(r["done"], 0) + 1
    mem["open"] = [r for r in mem["open"] if not r.get("done")]

    t = a.get("best")
    if t and st >= 30 and t["rr1"] >= 1.5 and not t.get("trap"):
        key = f"{side}:{round(t['entry'])}"
        inside = t["zone"][0] - 0.25 * atr4 <= c <= t["zone"][1] + 0.25 * atr4
        if inside and t.get("fired") and (flow_ok or real):
            if f"fire:{key}" not in sent:
                mem["open"].append({"dir": side, "side": t["side"], "entry": t["entry"], "stop": t["stop"],
                                    "t1": False, "t1v": t["t1"], "t2": t["t2"], "at": now.strftime("%H:%M")})
            why = []
            if flow_ok:
                why.append(f"المشترين {fl['buy']}%" if side > 0 else f"البايعين {100 - fl['buy']}%")
            if real:
                why.append(f"شمعة {real[0]['name']} {real[0]['tf']} حقيقية ومتأكدة")
            once(f"fire:{key}", f"🔥 <b>فرصة نار: {word} دلوقتي</b>\n"
                                f"الشرط اتحقق على شمعة مقفولة · السعر {G.p(c)} عند منطقة الدخول · قوة الترشيح {st}% ({a['strength_txt']}) · "
                                f"{a['agree']} من {a['total']} مدارس معاه\n" + _trade_lines(t)
                 + f"\n• ليه: {' · '.join(why)}\n• هدف 1 خلال تقريبًا {t.get('eta_t1', '-')}")
        elif not inside and min(abs(c - z) for z in t["zone"]) <= atr1:
            once(f"near:{key}", f"⚡ <b>جهّز: {word} قرب</b>\nالسعر {G.p(c)} قريب من منطقة الدخول "
                                f"(يوصلها تقريبًا خلال {t.get('eta_entry', '-')}) · قوة الترشيح {st}%\n" + _trade_lines(t))
    for x in real:
        if st >= 15 and x["tfk"] in ("240", "D") or (x["tfk"] == "60" and st >= 30):
            once(f"candle:{x['tfk']}:{x['name']}:{now:%Y%m%d%H}" if x["tfk"] == "60" else f"candle:{x['tfk']}:{x['name']}:{today}",
                 f"🕯 <b>شمعة حقيقية: {x['name']} على {x['tf']}</b> ({word})\n" + "\n".join(x["why"]) + f"\n{x['confirm']}")
    for x in a["traps"]:
        if not x.get("live") and x["tf"] in ("ساعة", "4 ساعات", "يومي"):
            once(f"trap:{x['tf']}:{round(x['level'])}:{today}", f"⚠️ <b>فخ اتكشف</b>\n{x['txt']}")
    if st >= 30:
        if mem.get("strong_side") not in (None, side):
            once(f"flip:{side}:{now:%Y%m%d%H}", f"🔄 <b>الاتجاه اتقلب: المرشح الأقوى بقى {word}</b> (قوة {st}%)")
        mem["strong_side"] = side
    room = DAILY_MAX - mem.get("n", 0)
    keep = [m for m in out if m.startswith(("✅", "❌", "↩️"))]        # results always go out
    rest = [m for m in out if m not in keep][:max(0, room)]
    mem["n"] = mem.get("n", 0) + len(rest)
    return keep + rest
