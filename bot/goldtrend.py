"""🏆 «الاتجاه الكبير» — the one gold signal that held up in testing (owner 2026-12-18: «أكثر ذكاء… نسبة نجاح أقوى»).

Research on real candles (GC=F hourly, 2024-07 → 2026-12, split in 4 periods, spread charged):
  an HOURLY bar closing above the 5-day (120 h) high while above the 200-hour EMA (or below the 5-day low while
  below it), entered at the market at that close, stop 1.5 × hourly ATR, half out at 1 R (stop → entry), rest at
  2 R, 48 h max → ~55% wins, about +0.16 R a trade, positive in all 4 periods. Pullback buys and RSI fades LOST
  money on the same data; 5-minute indicators alone were a coin flip. 5-minute A-setups taken only in the
  direction of a breakout from the last 24 h: ~59% wins (60 days of data).

Source 1 = Yahoo GC=F hourly candles (the tested series), source 2 = TradingView OANDA/TVC (must agree with each
other, be on the same side of their own 200-hour EMA and near their own 5-day extreme). Levels are in OANDA spot.
"""
from __future__ import annotations

import json
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from . import goldind as I

TZ = ZoneInfo("Africa/Cairo")
N, STOP, T1R, T2R, HOURS, WINDOW = 120, 1.5, 1.0, 2.0, 48, 24
COST = 0.4
TCOLS = ["EMA200|60", "ATR|60", "High.5D", "Low.5D", "close[1]|60"]


def _n(v) -> bool:
    return isinstance(v, (int, float)) and v == v


# 🎯 «صفقة مركّزة» (owner 2026-12-31: «ارتكاز في صفقات معينه»): the 5-day breakout bar must be a REAL candle (body
# ≥ 50% of its range, in the breakout's direction: not a wick poking through) AND the hourly ADX(14) ≥ 20 (a real
# trend). Tested GC=F 1h 2024-07→2026-12: A+ 204 trades 58.8% wins +0.24R (both halves: +0.23 / +0.26), the other
# breakouts 147 trades +0.14R (last quarter negative). On BTC the same filter did NOT help → gold only.
BODY, ADX_MIN = 0.5, 20.0


def grade_bar(o: float, h: float, l: float, c: float, adx: float | None, d: int) -> tuple[str, list[str]]:
    body = (c - o) * d / (h - l) if h > l else 0
    ok_b, ok_a = body >= BODY, adx is not None and adx >= ADX_MIN
    why = [("✅" if ok_b else "❌") + f" شمعة الاختراق جسمها {max(0, body) * 100:.0f}% من طولها (لازم 50%+: مش ديل خادع)",
           ("✅" if ok_a else "❌") + f" قوة الاتجاه ADX = {adx:.0f} (لازم 20+)" if adx is not None else "❌ ADX مش متاح"]
    return ("A+" if ok_b and ok_a else "B"), why


def regime(bars: list[dict], now: float | None = None, n: int = N) -> dict | None:
    """Latest n-hour breakout (default 120 h) on the 200 h EMA side among CLOSED hourly bars + the levels that
    would trigger the next one. None if the data is stale (no closed bar in the last 2 h: market shut or feed down)."""
    N = n  # noqa: N806
    now = now or time.time()
    b = [x for x in bars if x["t"] + 3600 <= now + 5]
    if len(b) < 260 or now - (b[-1]["t"] + 3600) > 7200:
        return None
    c = [x["c"] for x in b]
    h = [x["h"] for x in b]
    l = [x["l"] for x in b]
    e = I.ema(c, 200)
    a = I.atr(h, l, c)
    out = {"last_close": c[-1], "last_t": b[-1]["t"] + 3600, "ema200": e[-1], "atr": a[-1],
           "hi": max(h[-N:]), "lo": min(l[-N:]), "dir": 0}
    st = 0
    for i in range(N, len(b)):                 # the big trend = direction of the last 5-day breakout
        if c[i] > max(h[i - N:i]):
            st = 1
        elif c[i] < min(l[i - N:i]):
            st = -1
    out["state"] = st
    out["with"] = st if st and (c[-1] - e[-1]) * st > 0 else 0
    adx = I.adx(h, l, c)[0]
    for i in range(len(b) - 1, max(len(b) - 1 - 72, N), -1):
        d = 1 if c[i] > max(h[i - N:i]) else -1 if c[i] < min(l[i - N:i]) else 0
        if d and (c[i] - e[i]) * d > 0:
            gr, why = grade_bar(b[i]["o"], h[i], l[i], c[i], adx[i], d)
            out.update(dir=d, sig_t=b[i]["t"] + 3600, sig_close=c[i], age_h=round((now - b[i]["t"] - 3600) / 3600, 2),
                       grade=gr, grade_why=why)
            break
    out["adx"] = round(adx[-1], 1) if adx[-1] is not None else None
    return out


def active(reg: dict | None) -> int:
    """Direction of a breakout from the last 24 h (0 = none): the only time 5-minute scalps are allowed."""
    if not reg or not reg.get("dir") or reg.get("age_h", 99) > WINDOW:
        return 0
    return reg["dir"]


def confirm(x: dict, y: dict | None, d: int, edge: bool = True) -> tuple[bool, str]:
    """TradingView (OANDA, checked against TVC) must tell the same story as Yahoo's futures."""
    if not all(_n(x.get(k)) for k in TCOLS):
        return False, "بيانات TradingView للساعة ناقصة"
    if y and _n(y.get("close[1]|60")) and abs(x["close[1]|60"] / y["close[1]|60"] - 1) > 0.003:
        return False, "OANDA وTVC مختلفين على قفلة الساعة"
    if (x["close[1]|60"] - x["EMA200|60"]) * d <= 0:
        return False, "OANDA مش على نفس جنب متوسط 200 ساعة"
    ex = x["High.5D"] if d > 0 else x["Low.5D"]
    if edge and abs(ex - x["close[1]|60"]) > 1.0 * x["ATR|60"]:
        return False, "OANDA مش عند قمة/قاع الـ 5 أيام"
    return True, "OANDA وTVC متفقين"


class Trend:
    def __init__(self, path: Path, cost: float = COST, weekend: bool = True, n: int = N, hours: int = HOURS,
                 fast: bool = False, graded: bool = False):
        self.path = path
        self.n, self.hours = n, hours
        self.fast = fast              # ₿ «صفقة اليوم»: 24 h breakout WITH the big trend only, no «with» trades
        self.graded = graded          # 🎯 gold: A+ / B / C grade on every trade (see grade_bar)
        self.cost = cost              # spread + slippage per unit, charged in R
        self.weekend = weekend        # True = closed on Saturday (gold); crypto trades every day
        try:
            self.d = json.loads(path.read_text())
        except Exception:
            self.d = {"cur": None, "done": [], "last_sig": 0}
        self.note = ""

    def save(self) -> None:
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            self.d["done"] = self.d["done"][-300:]
            tmp.write_text(json.dumps(self.d, ensure_ascii=False))
            tmp.replace(self.path)
        except Exception:
            pass

    def _close(self, t, status, px, now):
        r = (px - t["entry"]) * t["dir"] / t["risk"]
        if t.get("half"):
            r = T1R / 2 + r / 2
        r -= self.cost / t["risk"]
        t.update(status=status, exit=round(px, 2), r=round(r, 2), closed=now.strftime("%Y-%m-%d %H:%M:%S"))
        self.d["done"].append(t)
        self.d["cur"] = None
        self.d["wait_until"] = (time.time() // 3600 + 1) * 3600 + 120   # like the backtest: next hourly bar

    def step(self, x: dict, y: dict | None, reg: dict | None, now: datetime | None = None, big: dict | None = None) -> bool:
        now = now or datetime.now(TZ)
        c = x["close"]
        hi = max(v for v in (c, x.get("high|1")) if _n(v))
        lo = min(v for v in (c, x.get("low|1")) if _n(v))
        t, ch = self.d.get("cur"), False
        if t:
            d = t["dir"]
            stop = t["entry"] if t.get("half") else t["stop"]
            if (lo <= stop) if d > 0 else (hi >= stop):
                self._close(t, "be" if t.get("half") else "stop", stop, now)
            elif (hi >= t["t2"]) if d > 0 else (lo <= t["t2"]):
                self._close(t, "t2", t["t2"], now)
            elif not t.get("half") and ((hi >= t["t1"]) if d > 0 else (lo <= t["t1"])):
                t["half"], t["t1_at"] = True, now.strftime("%Y-%m-%d %H:%M")
            elif time.time() - t["ts"] > self.hours * 3600:
                self._close(t, "time", c, now)
            elif self.fast and big and big.get("state") == -d:
                self._close(t, "flip", c, now)          # the big trend turned against the fast trade
            elif not self.fast and reg and ((reg.get("dir") == -d and reg.get("age_h", 99) < 1) or reg.get("state") == -d):
                self._close(t, "flip", c, now)          # an opposite breakout: out at the market
            ch = True
        kind = None
        if not self.d.get("cur") and reg and not (self.weekend and now.weekday() == 5):
            if reg.get("dir") and reg.get("age_h", 99) <= 0.75 and reg["sig_t"] != self.d.get("last_sig"):
                ok, why = confirm(x, y, reg["dir"], edge=not self.fast)
                if ok and self.fast and (not big or big.get("state") != reg["dir"]):
                    ok, why = False, "اختراق عكس الاتجاه الكبير: متسابش (في الاختبار كان أضعف)"
                kind, d = ("fast" if self.fast else "breakout", reg["dir"]) if ok else (None, 0)
                self.note = why
            if not kind and not self.fast and reg.get("with") and time.time() >= self.d.get("wait_until", 0):
                d = reg["with"]
                ok = all(_n(x.get(k)) for k in ("EMA200|60", "ATR|60")) and (c - x["EMA200|60"]) * d > 0 and \
                    (not y or not _n(y.get("close")) or abs(c / y["close"] - 1) < 0.003)
                kind = "with" if ok else None
                self.note = "" if ok else "OANDA مش على نفس جنب متوسط 200 ساعة"
            if kind:
                risk = STOP * x["ATR|60"]
                self.d["cur"] = {"dir": d, "kind": kind, "side": "شراء" if d > 0 else "بيع", "entry": round(c, 2),
                                 "stop": round(c - d * risk, 2), "t1": round(c + d * T1R * risk, 2),
                                 "t2": round(c + d * T2R * risk, 2), "risk": round(risk, 2), "ts": time.time(),
                                 "at": now.strftime("%Y-%m-%d %H:%M:%S"), "status": "live",
                                 "sig": f"{'اختراق قمة' if d > 0 else 'كسر قاع'} 5 أيام على شمعة ساعة مقفولة"
                                 if kind == "breakout" else
                                 f"{'اختراق قمة' if d > 0 else 'كسر قاع'} آخر 24 ساعة على شمعة ساعة مقفولة، مع الاتجاه الكبير"
                                 if kind == "fast" else
                                 f"مع الاتجاه الكبير ({'صاعد' if d > 0 else 'نازل'}: آخر اختراق {'لفوق' if d > 0 else 'لتحت'} والسعر {'فوق' if d > 0 else 'تحت'} متوسط 200 ساعة)"}
                if kind in ("breakout", "fast"):
                    self.d["last_sig"] = reg["sig_t"]
                if self.graded:
                    g = reg.get("grade", "B") if kind == "breakout" else "C"
                    self.d["cur"].update(grade=g, grade_why=reg.get("grade_why", []) if kind == "breakout" else [])
                ch = True
        if ch:
            self.save()
        return ch

    def view(self, x: dict | None, reg: dict | None) -> dict:
        t = self.d.get("cur")
        out = {"cur": None, "note": self.note, "reg": None, "next": None}
        if t and x:
            c, d = x["close"], t["dir"]
            pl = (c - t["entry"]) * d
            out["cur"] = {**{k: t.get(k) for k in ("side", "dir", "entry", "stop", "t1", "t2", "risk", "at", "sig", "kind",
                                                    "grade", "grade_why")},
                          "half": bool(t.get("half")), "pl": round(pl, 2), "r": round(pl / t["risk"], 2),
                          "age_h": round((time.time() - t["ts"]) / 3600, 1),
                          "left_h": round(self.hours - (time.time() - t["ts"]) / 3600, 1), "hours": self.hours,
                          "now_stop": t["entry"] if t.get("half") else t["stop"]}
        if reg and x:
            basis = x["close"] - reg["last_close"]          # Yahoo futures → OANDA spot, at today's spread
            up_ok = reg["last_close"] > reg["ema200"]
            out["reg"] = {"dir": reg.get("dir", 0), "age_h": reg.get("age_h"), "active": active(reg),
                          "with": reg.get("with", 0), "wait": max(0, round((self.d.get("wait_until", 0) - time.time()) / 60)),
                          "ema200": round(reg["ema200"] + basis, 2)}
            out["next"] = {"buy": round(reg["hi"] + basis, 2) if up_ok else None,
                           "sell": round(reg["lo"] + basis, 2) if not up_ok else None,
                           "side_txt": "فوق متوسط 200 ساعة: الشراء بس" if up_ok else "تحت متوسط 200 ساعة: البيع بس",
                           "mins_to_close": 60 - datetime.now(TZ).minute, "adx": reg.get("adx")}
        done = self.d["done"]
        w = [r for r in done if r.get("r", 0) > 0]
        out["stats"] = {"n": len(done), "wins": len(w), "rate": round(len(w) / len(done) * 100) if done else None,
                        "net_r": round(sum(r.get("r", 0) for r in done), 2),
                        "last": [{k: r.get(k) for k in ("side", "entry", "exit", "status", "r", "closed", "grade")} for r in done[-8:][::-1]]}
        if self.graded:
            by = {}
            for r in done:
                g = r.get("grade") or ("C" if r.get("kind") == "with" else "?")
                x = by.setdefault(g, {"n": 0, "wins": 0, "net_r": 0.0})
                x["n"] += 1
                x["wins"] += r.get("r", 0) > 0
                x["net_r"] = round(x["net_r"] + r.get("r", 0), 2)
            out["stats"]["by_grade"] = by
        return out


def backtest(bars: list[dict], mode: str = "breakout", cost: float = COST, n_: int = N, hours: int = HOURS,
             grade: str | None = None) -> dict:
    """The rule above on hourly history, non-overlapping trades, stop first when a bar touches both.
    mode "fast" = n_-hour breakout only in the direction of the big (120 h) trend."""
    N, HOURS = n_, hours  # noqa: N806
    BIG = 120  # noqa: N806
    n = len(bars)
    c = [b["c"] for b in bars]
    h = [b["h"] for b in bars]
    l = [b["l"] for b in bars]
    a, e = I.atr(h, l, c), I.ema(c, 200)
    adx = I.adx(h, l, c)[0] if grade else None
    stt, s_ = [0] * n, 0
    for k in range(BIG, n):
        if c[k] > max(h[k - BIG:k]):
            s_ = 1
        elif c[k] < min(l[k - BIG:k]):
            s_ = -1
        stt[k] = s_
    tr, i = [], max(N, BIG, 210)
    while i < n - 1:
        d = 1 if c[i] > max(h[i - N:i]) else -1 if c[i] < min(l[i - N:i]) else 0
        if mode == "with" and not d:
            d = stt[i]
        if not d or (c[i] - e[i]) * d <= 0 or (mode == "fast" and stt[i] != d) or \
                (grade and (grade_bar(bars[i]["o"], h[i], l[i], c[i], adx[i], d)[0] == "A+") != (grade == "A+")):
            i += 1
            continue
        en, R = c[i], STOP * a[i]
        st, t1, t2 = en - d * R, en + d * T1R * R, en + d * T2R * R
        half, res, j = False, None, i + 1
        while j < n and j <= i + HOURS:
            stop = en if half else st
            if (l[j] <= stop) if d > 0 else (h[j] >= stop):
                res = stop
                break
            if (h[j] >= t2) if d > 0 else (l[j] <= t2):
                res = t2
                break
            if not half and ((h[j] >= t1) if d > 0 else (l[j] <= t1)):
                half = True
            j += 1
        if res is None:
            j = min(j, n - 1)
            res = c[j]
        r = (res - en) * d / R
        if half:
            r = T1R / 2 + r / 2
        tr.append((bars[i]["t"], r - cost / R))
        i = j + 1
    if not tr:
        return {"n": 0}
    q = [tr[int(len(tr) * k / 4):int(len(tr) * (k + 1) / 4)] for k in range(4)]
    eq = pk = dd = 0.0
    for _, r in tr:
        eq += r
        pk = max(pk, eq)
        dd = max(dd, pk - eq)
    rs = [r for _, r in tr]
    return {"n": len(tr), "win": round(sum(r > 0 for r in rs) / len(rs) * 100, 1), "avg_r": round(sum(rs) / len(rs), 3),
            "net_r": round(sum(rs), 1), "max_dd_r": round(dd, 1),
            "from": datetime.fromtimestamp(bars[0]["t"], TZ).strftime("%Y-%m-%d"),
            "to": datetime.fromtimestamp(bars[-1]["t"], TZ).strftime("%Y-%m-%d"),
            "quarters": [round(sum(r for _, r in x), 1) for x in q],
            "per_week": round(len(tr) / max(1, (bars[-1]["t"] - bars[0]["t"]) / 604800), 1)}


def path(name: str = "gold_trend") -> Path:
    import os
    env = os.environ.get({"gold_trend": "GOLD_TREND_DB", "btc_trend": "GOLD_BTC_DB", "btc_fast": "GOLD_FAST_DB"}.get(name, "-"))
    p = env or (f"/data/{name}.json" if Path("/data").is_dir() else "")
    return Path(p) if p else Path(__file__).resolve().parent.parent / "live" / f"{name}.json"
