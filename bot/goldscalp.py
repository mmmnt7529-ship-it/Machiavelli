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
        "EMA20|15", "EMA50|15", "MACD.macd|15", "MACD.signal|15", "ATR|15", "EMA50|60"]
T1R, T2R, MAX_MIN, PAUSE = 1.5, 2.5, 30, 60


def _n(v) -> bool:
    return G._n(v)


def fetch() -> dict | None:
    rows = G._scan([A, B], COLS)
    x, y = rows.get(A), rows.get(B)
    if not x or not y or not _n(x.get("close")) or not _n(y.get("close")) or not y["close"]:
        return None
    if abs(x["close"] / y["close"] - 1) > 0.003 or not _n(x.get("ATR|5")):
        return None
    return x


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


def make(x: dict, sc: float, why: list[str], now: datetime) -> dict:
    d = 1 if sc > 0 else -1
    c, a5 = x["close"], x["ATR|5"]
    ext = x.get("low[1]|5") if d > 0 else x.get("high[1]|5")
    risk = 1.2 * a5
    if _n(ext):
        risk = max(risk, abs(c - ext) + 0.3 * a5)
    risk = min(risk, 1.5 * x["ATR|15"] if _n(x.get("ATR|15")) else 2.5 * a5, 2.5 * a5)
    st = round(abs(sc) * 100)
    return {"dir": d, "side": "شراء" if d > 0 else "بيع", "entry": round(c, 2), "stop": round(c - d * risk, 2),
            "t1": round(c + d * T1R * risk, 2), "t2": round(c + d * T2R * risk, 2), "risk": round(risk, 2),
            "at": now.strftime("%Y-%m-%d %H:%M:%S"), "ts": time.time(), "strength": st,
            "label": "قوية" if st >= 45 else "متوسطة" if st >= 25 else "ضعيفة: حجم صغير جدًا",
            "why": why[:5], "status": "live", "best": round(c, 2), "worst": round(c, 2)}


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
            r = T1R / 2 + r / 2
        t.update(status=status, exit=round(px, 2), r=round(r, 2), closed=now.strftime("%Y-%m-%d %H:%M:%S"))
        self.d["done"].append(t)
        self.d["cur"] = None
        if status == "stop":
            self.d["pause_until"] = time.time() + PAUSE

    def step(self, now: datetime | None = None) -> None:
        now = now or datetime.now(TZ)
        x = fetch()
        if not x:
            return
        self.x = x
        sc, why = score(x)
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
        if not self.d.get("cur") and time.time() >= self.d.get("pause_until", 0) and abs(sc) >= 0.05 \
                and now.weekday() != 5:
            self.d["cur"] = make(x, sc, why, now)
            ch = True
        if ch:
            self.save()

    def view(self) -> dict:
        x, t = self.x, self.d.get("cur")
        out = {"sig": self.sig, "price": x["close"] if x else None, "change": x.get("change") if x else None,
               "time": datetime.now(TZ).strftime("%H:%M:%S"), "cur": None,
               "pause": max(0, round(self.d.get("pause_until", 0) - time.time()))}
        if t and x:
            c, d, a5 = x["close"], t["dir"], x["ATR|5"]
            pl = (c - t["entry"]) * d
            out["cur"] = {**{k: t[k] for k in ("side", "dir", "entry", "stop", "t1", "t2", "risk", "at", "strength",
                                                "label", "why")},
                          "half": bool(t.get("half")), "pl": round(pl, 2), "r": round(pl / (t["risk"] or 1), 2),
                          "age": round((time.time() - t["ts"]) / 60, 1), "left": round(MAX_MIN - (time.time() - t["ts"]) / 60, 1),
                          "eta_t1": _eta(abs(t["t1"] - c), a5) if not t.get("half") else "اتضرب ✅",
                          "eta_t2": _eta(abs(t["t2"] - c), a5),
                          "now_stop": t["entry"] if t.get("half") else t["stop"]}
        done = self.d["done"]
        today = datetime.now(TZ).strftime("%Y-%m-%d")
        dt = [r for r in done if r.get("closed", "").startswith(today)]
        wins = [r for r in done if r.get("r", 0) > 0]
        out["stats"] = {"n": len(done), "wins": len(wins), "rate": round(len(wins) / len(done) * 100) if done else None,
                        "net_r": round(sum(r.get("r", 0) for r in done), 2),
                        "today_n": len(dt), "today_r": round(sum(r.get("r", 0) for r in dt), 2),
                        "last": [{k: r.get(k) for k in ("side", "entry", "exit", "status", "r", "closed", "strength")}
                                 for r in done[-12:][::-1]]}
        return out


def path() -> Path:
    p = os.environ.get("GOLD_SCALP_DB") or ("/data/gold_scalps.json" if Path("/data").is_dir() else "")
    return Path(p) if p else Path(__file__).resolve().parent.parent / "live" / "gold_scalps.json"
