"""⚡ «صفقة دلوقتي» — market-price scalps for the owner's gold app (owner's order 2026-12-18:
«محتاج صفقة بصفقتها في ثانيتها», no waiting for a zone hours away).

Every ~3 s a light TradingView scan (OANDA must match TVC within 0.3%) feeds:
  • a score from 1 m / 5 m / 15 m / 1 h (EMAs, MACD, RSI, last CLOSED 5 m bar, VWAP) → side + strength %
  • one live trade at a time, entered at the market price: stop from the 5 m ATR / last closed 5 m bar,
    target 1 = 1.5 R, target 2 = 2.5 R, 30-minute time limit, 60 s pause after a stop (no revenge trades)
  • every scalp is followed to its end and kept in an honest record (wins AND losses, in R)
"""
from __future__ import annotations

import json
import os
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from . import gold as G

TZ = ZoneInfo("Africa/Cairo")
A, B = "OANDA:XAUUSD", "TVC:GOLD"
COLS = ["close", "change", "high", "low", "high|1", "low|1", "VWAP",
        "EMA10|1", "EMA20|1", "RSI|1",
        "EMA20|5", "EMA50|5", "MACD.macd|5", "MACD.signal|5", "RSI|5", "ATR|5", "Stoch.K|5",
        "open[1]|5", "high[1]|5", "low[1]|5", "close[1]|5",
        "EMA20|15", "EMA50|15", "MACD.macd|15", "MACD.signal|15", "ATR|15", "EMA50|60",
        "ADX|5", "ADX|15", "ADX+DI|15", "ADX-DI|15",
        "EMA200|60", "ATR|60", "High.5D", "Low.5D", "close[1]|60"]
XCOLS = ["close", "EMA20|5", "change|15"]
DXY, XAG, XAG2 = "TVC:DXY", "OANDA:XAGUSD", "TVC:SILVER"
T1R, T2R, MAX_MIN, PAUSE = 1.0, 2.0, 45, 60
# the A-setup rules (also used by the backtest, bot/goldbt.py)
P = {"adx": 20, "chase": 1.0, "rsi_buy": (40, 68), "rsi_sell": (32, 60), "trig": 0.55, "soft_min": 2,
     "stop_atr": 1.0, "stop_cap": 2.0, "vol_lo": 0.0003, "vol_hi": 0.004, "dead": (23, 2)}
COST = 0.3          # $ per ounce spread/slippage, charged on every scalp in R


def _n(v) -> bool:
    return G._n(v)


_XC: dict = {"o": {}, "t": 0.0}


def fetch() -> dict | None:
    rows = G._scan([A, B], COLS)
    x, y = rows.get(A), rows.get(B)
    if not x or not y or not _n(x.get("close")) or not _n(y.get("close")) or not y["close"]:
        return None
    if abs(x["close"] / y["close"] - 1) > 0.003 or not _n(x.get("ATR|5")):
        return None
    x["_tvc"] = y
    x["_ts"] = time.time()
    try:                                   # the dollar and silver: extra confirmation only, never required
        if time.time() - _XC["t"] > 15:    # refreshed every 15 s only (TradingView refuses too many requests)
            _XC["o"], _XC["t"] = G._scan([DXY, XAG, XAG2], XCOLS), time.time()
        o = _XC["o"]
        x["_dxy"] = o.get(DXY)
        s1, s2 = o.get(XAG), o.get(XAG2)
        if s1 and s2 and _n(s1.get("close")) and _n(s2.get("close")) and abs(s1["close"] / s2["close"] - 1) < 0.004:
            x["_xag"] = s1
    except Exception:
        pass
    return x


def setup(x: dict, hour: int | None = None, p: dict | None = None) -> dict:
    """The A-setup: trade WITH the 15 m trend, only after a pullback, on a closed 5 m trigger bar.
    Returns dir, grade (A = all hard checks + enough confirmations), checks [(ok, text, hard)]."""
    p = p or P
    c, a5 = x["close"], x.get("ATR|5")
    d = 1 if (x.get("EMA20|15") or 0) > (x.get("EMA50|15") or 0) else -1
    up = d > 0
    ck: list[tuple[bool, str, bool]] = []

    def add(ok, txt, hard=True):
        ck.append((bool(ok), txt, hard))
    e20, e50, dp, dm = x.get("EMA20|15"), x.get("EMA50|15"), x.get("ADX+DI|15"), x.get("ADX-DI|15")
    add(_n(e20) and _n(e50) and (_n(dp) and _n(dm) and (dp - dm) * d > 0),
        f"اتجاه ربع الساعة {'طالع' if up else 'نازل'} والقوة (DI) معاه")
    ax = x.get("ADX|15")
    add(_n(ax) and ax >= p["adx"], f"السوق في اتجاه مش متذبذب (ADX {ax:.0f} ≥ {p['adx']})" if _n(ax) else "ADX مش متاح")
    add(_n(x.get("EMA50|60")) and (c - x["EMA50|60"]) * d > 0, f"الساعة متفقة (السعر {'فوق' if up else 'تحت'} متوسط 50)")
    e5, e5b = x.get("EMA20|5"), x.get("EMA50|5")
    if _n(e5) and _n(a5) and a5:
        ext = (c - e5) * d / a5
        add(ext <= p["chase"], f"مش مطاردة: السعر بعيد {ext:.1f} ATR عن متوسط 20 (لازم ≤ {p['chase']})")
    else:
        add(False, "متوسط 20 مش متاح")
    add(_n(e5b) and (c - e5b) * d > 0, f"لسه {'فوق' if up else 'تحت'} متوسط 50 على الـ 5 دقايق (الهبوط تصحيح مش انعكاس)" if up
        else "لسه تحت متوسط 50 على الـ 5 دقايق (الصعود تصحيح مش انعكاس)")
    r5 = x.get("RSI|5")
    lo, hi = p["rsi_buy"] if up else p["rsi_sell"]
    add(_n(r5) and lo <= r5 <= hi, f"RSI {r5:.0f} في المنطقة الصحية ({lo}–{hi})" if _n(r5) else "RSI مش متاح")
    o, h, l, cl = (x.get(f"{k}[1]|5") for k in ("open", "high", "low", "close"))
    if all(_n(t) for t in (o, h, l, cl)) and h > l:
        pos = (cl - l) / (h - l)
        pos = pos if up else 1 - pos
        add((cl - o) * d > 0 and pos >= p["trig"],
            f"شمعة الدخول: آخر 5 دقايق مقفولة {'خضرا' if up else 'حمرا'} وقفلت قوية ({pos * 100:.0f}%)")
    else:
        add(False, "شمعة 5 دقايق مش متاحة")
    if hour is not None:
        a, b = p["dead"]
        add(not (hour >= a or hour < b), "مش في ساعات السيولة الضعيفة (11 بالليل – 2 الفجر)")
    if _n(a5) and c:
        v = a5 / c
        add(p["vol_lo"] <= v <= p["vol_hi"], "الحركة طبيعية (مش نايم ومش خبر مجنون)")
    # confirmations (soft)
    mm, ms = x.get("MACD.macd|5"), x.get("MACD.signal|5")
    add(_n(mm) and _n(ms) and (mm - ms) * d > 0, f"الزخم (MACD 5 دقايق) {'طالع' if up else 'نازل'}", False)
    add(_n(x.get("VWAP")) and (c - x["VWAP"]) * d > 0, f"السعر {'فوق' if up else 'تحت'} متوسط سعر اليوم VWAP", False)
    dx = x.get("_dxy")
    if dx and _n(dx.get("close")) and _n(dx.get("EMA20|5")):
        add((dx["close"] - dx["EMA20|5"]) * d < 0, f"الدولار (DXY) {'ضعيف' if up else 'قوي'} على الـ 5 دقايق", False)
    ag = x.get("_xag")
    if ag and _n(ag.get("close")) and _n(ag.get("EMA20|5")):
        add((ag["close"] - ag["EMA20|5"]) * d > 0, f"الفضة ماشية {'طالعة' if up else 'نازلة'} معاه", False)
    hard = [k for k in ck if k[2]]
    soft = [k for k in ck if not k[2]]
    hard_ok = sum(k[0] for k in hard)
    soft_ok = sum(k[0] for k in soft)
    grade = "A" if hard_ok == len(hard) and soft_ok >= p["soft_min"] else \
            "B" if hard_ok >= len(hard) - 1 else "-"
    return {"dir": d, "side": "شراء" if up else "بيع", "grade": grade, "hard": [hard_ok, len(hard)],
            "soft": [soft_ok, len(soft)], "checks": [{"ok": k[0], "txt": k[1], "hard": k[2]} for k in ck],
            "pct": round((hard_ok + soft_ok) / max(1, len(ck)) * 100)}


def levels(x: dict, d: int, p: dict | None = None) -> tuple[float, float, float, float]:
    """entry, stop, t1, t2 — stop beyond the trigger bar, at least `stop_atr`·ATR5, at most `stop_cap`·ATR5."""
    p = p or P
    c, a5 = x["close"], x["ATR|5"]
    ext = x.get("low[1]|5") if d > 0 else x.get("high[1]|5")
    risk = p["stop_atr"] * a5
    if _n(ext):
        risk = max(risk, (c - ext) * d + 0.25 * a5)
    risk = min(risk, p["stop_cap"] * a5)
    return c, c - d * risk, c + d * T1R * risk, c + d * T2R * risk


def score(x: dict) -> tuple[float, list[str]]:
    """−1..+1 and the reasons (strongest first)."""
    c = x["close"]
    v, why = [], []

    def add(w, s, txt):
        v.append((w, s))
        if abs(s) >= 0.5:
            why.append(("🟢 " if s > 0 else "🔴 ") + txt)

    if _n(x.get("EMA10|1")) and _n(x.get("EMA20|1")):
        add(1, 1 if x["EMA10|1"] > x["EMA20|1"] else -1, "الدقيقة: المتوسط السريع " + ("فوق" if x["EMA10|1"] > x["EMA20|1"] else "تحت") + " البطيء")
    if _n(x.get("EMA20|5")):
        add(1.5, 1 if c > x["EMA20|5"] else -1, f"5 دقايق: السعر {'فوق' if c > x['EMA20|5'] else 'تحت'} متوسط 20 ({G.p(x['EMA20|5'])})")
    if _n(x.get("MACD.macd|5")) and _n(x.get("MACD.signal|5")):
        up = x["MACD.macd|5"] > x["MACD.signal|5"]
        add(1.5, 1 if up else -1, f"5 دقايق: الزخم (MACD) {'طالع' if up else 'نازل'}")
    r5 = x.get("RSI|5")
    if _n(r5):
        s = max(-1, min(1, (r5 - 50) / 15))
        if r5 >= 78:
            s = -0.5
        if r5 <= 22:
            s = 0.5
        add(1, s, f"5 دقايق: RSI {r5:.0f}" + (" (سخن، احتمال تهدئة)" if r5 >= 78 or r5 <= 22 else ""))
    o, h, l, cl = (x.get(f"{k}[1]|5") for k in ("open", "high", "low", "close"))
    if all(_n(t) for t in (o, h, l, cl)) and h > l:
        pos = (cl - l) / (h - l)
        add(1, max(-1, min(1, (pos - 0.5) * 2.5)) * (1 if cl >= o else 0.7),
            f"آخر شمعة 5 دقايق مقفولة: {'المشترين' if pos >= 0.5 else 'البايعين'} قفلوها ({pos * 100:.0f}% من مداها)")
    if _n(x.get("EMA20|15")) and _n(x.get("EMA50|15")):
        add(1.5, 1 if x["EMA20|15"] > x["EMA50|15"] else -1, f"ربع ساعة: الاتجاه {'طالع' if x['EMA20|15'] > x['EMA50|15'] else 'نازل'}")
    if _n(x.get("MACD.macd|15")) and _n(x.get("MACD.signal|15")):
        add(1, 1 if x["MACD.macd|15"] > x["MACD.signal|15"] else -1, "ربع ساعة: الزخم " + ("طالع" if x["MACD.macd|15"] > x["MACD.signal|15"] else "نازل"))
    if _n(x.get("EMA50|60")):
        add(1, 1 if c > x["EMA50|60"] else -1, f"الساعة: السعر {'فوق' if c > x['EMA50|60'] else 'تحت'} متوسط 50")
    if _n(x.get("VWAP")):
        add(1, 1 if c > x["VWAP"] else -1, f"السعر {'فوق' if c > x['VWAP'] else 'تحت'} متوسط سعر اليوم VWAP ({G.p(x['VWAP'])})")
    tw = sum(w for w, _ in v) or 1
    sc = sum(w * s for w, s in v) / tw
    why.sort(key=lambda t: not t.startswith("🟢" if sc > 0 else "🔴"))
    return sc, why


def make(x: dict, su: dict, now: datetime) -> dict:
    d = su["dir"]
    c, st, t1, t2 = levels(x, d)
    risk = abs(c - st)
    ok = [k["txt"] for k in su["checks"] if k["ok"]]
    return {"dir": d, "side": su["side"], "entry": round(c, 2), "stop": round(st, 2),
            "t1": round(t1, 2), "t2": round(t2, 2), "risk": round(risk, 2),
            "at": now.strftime("%Y-%m-%d %H:%M:%S"), "ts": time.time(), "strength": su["pct"],
            "label": f"إعداد كامل A ({su['soft'][0]}/{su['soft'][1]} تأكيد)", "grade": su["grade"],
            "why": ["✅ " + t for t in ok][:8], "checks": [k["ok"] for k in su["checks"]],
            "status": "live", "best": round(c, 2), "worst": round(c, 2), "bar": int(time.time() // 300),
            "t1r": T1R, "v": 2, "tier": "trend" if su.get("trend_ok") else "test"}


def _eta(dist: float, a5: float) -> str:
    if not a5 or dist <= 0:
        return "-"
    k = dist / a5
    lo, hi = sorted((k * 5, min(k * k * 5, k * 15)))
    lo, hi = max(1, round(lo)), max(2, round(hi))
    return f"{lo}–{hi} دقيقة" if hi < 90 else f"{lo} دقيقة – {hi / 60:.1f} ساعة"


class Scalper:
    def __init__(self, path: Path):
        self.path = path
        try:
            self.d = json.loads(path.read_text())
        except Exception:
            self.d = {"cur": None, "done": [], "pause_until": 0}
        self.x = None
        self.sig = None
        self.su = None
        self.allow = 0

    def save(self) -> None:
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            self.d["done"] = self.d["done"][-300:]
            tmp.write_text(json.dumps(self.d, ensure_ascii=False))
            tmp.replace(self.path)
        except Exception:
            pass

    def _close(self, t: dict, status: str, px: float, now: datetime) -> None:
        r = (px - t["entry"]) * t["dir"] / (t["risk"] or 1)
        if t.get("half"):                     # half was taken at t1
            r = t.get("t1r", 1.5) / 2 + r / 2
        if t.get("v") == 2:
            r -= COST / (t["risk"] or 1)          # spread + slippage, honestly charged
        t.update(status=status, exit=round(px, 2), r=round(r, 2), closed=now.strftime("%Y-%m-%d %H:%M:%S"))
        self.d["done"].append(t)
        self.d["cur"] = None
        if status == "stop":
            self.d["pause_until"] = time.time() + PAUSE

    def step(self, reg: dict | None = None, now: datetime | None = None) -> None:
        """reg = goldtrend.regime(): new scalps only in the direction of an hourly breakout from the last 24 h
        (alone, 5-minute signals were a coin flip in the backtest)."""
        now = now or datetime.now(TZ)
        x = fetch()
        if not x:
            return
        self.x = x
        sc, why = score(x)
        su = setup(x, now.hour)
        from . import goldtrend as GT
        self.allow = GT.active(reg)
        su["trend_ok"] = self.allow == su["dir"]
        self.su = su
        self.sig = {"score": round(sc * 100), "why": why}
        c = x["close"]
        hi = max(t for t in (c, x.get("high|1")) if _n(t))
        lo = min(t for t in (c, x.get("low|1")) if _n(t))
        t = self.d.get("cur")
        ch = False
        if t:
            d = t["dir"]
            t["best"] = round(max(t["best"], hi) if d > 0 else min(t["best"], lo), 2)
            t["worst"] = round(min(t["worst"], lo) if d > 0 else max(t["worst"], hi), 2)
            stop = t["entry"] if t.get("half") else t["stop"]
            if (lo <= stop) if d > 0 else (hi >= stop):
                self._close(t, "be" if t.get("half") else "stop", stop, now)
            elif (hi >= t["t2"]) if d > 0 else (lo <= t["t2"]):
                self._close(t, "t2", t["t2"], now)
            elif not t.get("half") and ((hi >= t["t1"]) if d > 0 else (lo <= t["t1"])):
                t["half"] = True
                t["t1_at"] = now.strftime("%H:%M:%S")
            elif time.time() - t["ts"] > MAX_MIN * 60:
                self._close(t, "time", c, now)
            ch = True
        bar = int(time.time() // 300)
        if not self.d.get("cur") and time.time() >= self.d.get("pause_until", 0) and su["grade"] == "A" \
                and now.weekday() != 5 and bar != self.d.get("last_bar") and time.time() % 300 < 120:
            self.d["cur"] = make(x, su, now)      # only in the first 2 min after a 5 m close: the trigger is fresh
            self.d["last_bar"] = bar
            ch = True
        if ch:
            self.save()

    def view(self) -> dict:
        x, t = self.x, self.d.get("cur")
        out = {"sig": self.sig, "price": x["close"] if x else None, "change": x.get("change") if x else None,
               "time": datetime.now(TZ).strftime("%H:%M:%S"), "cur": None,
               "pause": max(0, round(self.d.get("pause_until", 0) - time.time())), "setup": self.su, "allow": self.allow,
               "next_bar": round(300 - time.time() % 300), "bt": self.d.get("bt")}
        if t and x:
            c, d, a5 = x["close"], t["dir"], x["ATR|5"]
            pl = (c - t["entry"]) * d
            out["cur"] = {**{k: t[k] for k in ("side", "dir", "entry", "stop", "t1", "t2", "risk", "at", "strength",
                                                "label", "why")}, "tier": t.get("tier", "old"),
                          "half": bool(t.get("half")), "pl": round(pl, 2), "r": round(pl / (t["risk"] or 1), 2),
                          "age": round((time.time() - t["ts"]) / 60, 1), "left": round(MAX_MIN - (time.time() - t["ts"]) / 60, 1),
                          "eta_t1": _eta(abs(t["t1"] - c), a5) if not t.get("half") else "اتضرب ✅",
                          "eta_t2": _eta(abs(t["t2"] - c), a5),
                          "now_stop": t["entry"] if t.get("half") else t["stop"]}
        today = datetime.now(TZ).strftime("%Y-%m-%d")

        def st(done):
            dt = [r for r in done if r.get("closed", "").startswith(today)]
            wins = [r for r in done if r.get("r", 0) > 0]
            return {"n": len(done), "wins": len(wins), "rate": round(len(wins) / len(done) * 100) if done else None,
                    "net_r": round(sum(r.get("r", 0) for r in done), 2),
                    "today_n": len(dt), "today_r": round(sum(r.get("r", 0) for r in dt), 2),
                    "last": [{k: r.get(k) for k in ("side", "entry", "exit", "status", "r", "closed", "strength", "v")}
                             for r in done[-12:][::-1]]}
        out["stats"] = st(self.d["done"])                                   # everything, old engine included
        out["stats2"] = st([r for r in self.d["done"] if r.get("v") == 2])  # the A-setup engine only
        out["stats_trend"] = st([r for r in self.d["done"] if r.get("tier") == "trend"])
        out["stats_test"] = st([r for r in self.d["done"] if r.get("tier") == "test"])
        return out


def path() -> Path:
    p = os.environ.get("GOLD_SCALP_DB") or ("/data/gold_scalps.json" if Path("/data").is_dir() else "")
    return Path(p) if p else Path(__file__).resolve().parent.parent / "live" / "gold_scalps.json"
