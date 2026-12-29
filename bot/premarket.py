"""Pre-session report (full version to the admins; a short scenario + 3 lists to groups and subscribers): a real per-stock study of every liquid EGX stock on the
last official close, then:

- 🚀 upside candidates: the strongest technical setups with entry / targets / stop,
- 📉 weak stocks: setups that point down (breakdowns, down-trends, distribution),
- 🎲 speculation sorted properly: a healthy breakout backed by volume is told apart from a
  pump that is being sold into (long upper wick / weak close on heavy volume / price up while
  money flows out), from an over-extended run you should not chase, and from quiet
  accumulation before a move.

Numbers rule: every stock shown must match TradingView's last close (within 1%, and the same
day change within 0.3 points) or a second, separate Yahoo fetch. If most of the main stocks
don't match, the report is not ready and nothing is sent.

Honest record: every upside pick is tracked for up to 5 sessions (target 1 / target 2 / stop,
the stop counts first if one bar touched both). The next report shows how the last picks did
and the full running record, misses included.
"""
import logging
import math
from html import escape

import numpy as np

from .market import (
    ALL_NAMES, INDEX, MAX_DAY_MOVE, PCT_TOL, PRICE_TOL, WATCHLIST, agrees, cairo_today, second_look,
    tv_snapshot, tv_bars, fill_frames,
)
from .symbols import STOCKS, display, px

log = logging.getLogger(__name__)

UNIVERSE = sorted(set(STOCKS) | set(ALL_NAMES))
MIN_TRADED = 3_000_000   # EGP/day (20-day average): below this a "signal" is just thin trading
N_UP, N_DOWN = 6, 5
TRACK_BARS = 5           # sessions a pick is followed before it expires
KEEP_DONE = 200


def fetch():
    """One year of daily OHLCV for the whole universe (+ EGX30), as a dict of DataFrames."""
    import yfinance as yf
    syms = [INDEX] + [f"{s}.CA" for s in UNIVERSE]
    data = yf.download(syms, period="1y", interval="1d", progress=False, auto_adjust=False,
                       group_by="column", threads=True)
    return {k: data[k] for k in ("Open", "High", "Low", "Close", "Volume")}


def _wilder(x, n):
    return x.ewm(alpha=1 / n, adjust=False).mean()


def study(o, h, l, c, v) -> dict | None:
    """Everything the report needs about one stock, from its daily bars (pandas Series)."""
    c = c.dropna()
    if len(c) < 60:
        return None
    o, h, l = (s.reindex(c.index).fillna(c) for s in (o, h, l))
    v = v.reindex(c.index).fillna(0)
    last, prev = float(c.iloc[-1]), float(c.iloc[-2])
    if not last or not prev:
        return None
    # a split / bonus issue inside the window makes every indicator wrong: skip the stock
    if (c.pct_change().abs().iloc[-60:] * 100 > MAX_DAY_MOVE + 0.5).any():
        return None
    vbase = float(v.iloc[-21:-1].mean())
    traded = float((v.iloc[-20:] * c.iloc[-20:]).mean())
    sma20, sma50 = c.rolling(20).mean(), c.rolling(50).mean()
    std20 = c.rolling(20).std()
    d = c.diff()
    up_, dn_ = _wilder(d.clip(lower=0), 14), _wilder(-d.clip(upper=0), 14)
    rsi = float(100 - 100 / (1 + up_.iloc[-1] / dn_.iloc[-1])) if dn_.iloc[-1] else 100.0
    macd = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean()
    hist = macd - macd.ewm(span=9, adjust=False).mean()
    tr = (h - l).combine((h - c.shift()).abs(), max).combine((l - c.shift()).abs(), max)
    atr = _wilder(tr, 14)
    upm, dnm = h.diff(), -l.diff()
    pdi = 100 * _wilder(upm.where((upm > dnm) & (upm > 0), 0.0), 14) / atr
    mdi = 100 * _wilder(dnm.where((dnm > upm) & (dnm > 0), 0.0), 14) / atr
    adx = _wilder((100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan)).fillna(0), 14)
    obv = (np.sign(d.fillna(0)) * v).cumsum().iloc[-20:].values
    obv_slope = float(np.polyfit(np.arange(len(obv)), obv, 1)[0]) / max(float(v.iloc[-20:].mean()), 1)
    bbw = (4 * std20 / sma20).dropna()
    rng = float(h.iloc[-1] - l.iloc[-1])
    x = dict(
        last=last, chg=(last / prev - 1) * 100, date=c.index[-1].strftime("%Y-%m-%d"),
        r5=(last / float(c.iloc[-6]) - 1) * 100, r20=(last / float(c.iloc[-21]) - 1) * 100,
        sma20=float(sma20.iloc[-1]), sma50=float(sma50.iloc[-1]),
        sma200=float(c.iloc[-200:].mean()) if len(c) >= 200 else None,
        rsi=rsi, hist=float(hist.iloc[-1]), hist_up=bool(hist.iloc[-1] > hist.iloc[-2]),
        adx=float(adx.iloc[-1]), pdi=float(pdi.iloc[-1]), mdi=float(mdi.iloc[-1]),
        atr=float(atr.iloc[-1]), atr_pct=float(atr.iloc[-1]) / last * 100,
        vr1=float(v.iloc[-1]) / vbase if vbase else 0.0,
        vr5=float(v.iloc[-5:].mean()) / max(float(v.iloc[-25:-5].mean()), 1),
        clv=(last - float(l.iloc[-1])) / rng if rng else 0.5,
        wick=(float(h.iloc[-1]) - max(float(o.iloc[-1]), last)) / rng if rng else 0.0,
        hi20=float(h.iloc[-21:-1].max()), lo20=float(l.iloc[-21:-1].min()),
        hi52=float(h.max()),
        big_days=int((c.pct_change().iloc[-120:] * 100 >= 9.5).sum()),  # days it already did ~+10%
        bb_up=float(sma20.iloc[-1] + 2 * std20.iloc[-1]),
        squeeze=bool(len(bbw) >= 60 and bbw.iloc[-1] <= bbw.iloc[-120:].quantile(0.2)),
        obv=obv_slope, traded=traded,
    )
    if not all(math.isfinite(val) for val in x.values() if isinstance(val, float)):
        return None
    return x


# ---------- sorting the speculation properly ----------

def classify(x: dict) -> tuple[str, str] | None:
    """(tag, one-line reason) for stocks with something going on, else None."""
    up_day = x["chg"] > 0
    if x["vr1"] >= 1.5 and (x["r5"] > 10 or x["chg"] > 5) and (x["wick"] >= 0.45 or x["clv"] <= 0.35):
        return "trap", f"طلع {x['r5']:+.0f}% في 5 جلسات وقفل ضعيف بحجم ×{x['vr1']:.1f} = بيع جوه الصعود"
    if x["r5"] > 8 and x["obv"] < -0.05:
        return "trap", f"السعر طالع {x['r5']:+.0f}% بس السيولة خارجة (OBV نازل) = صعود من غير فلوس حقيقية"
    if x["rsi"] > 78 or x["r5"] > 20 or x["last"] > x["bb_up"] * 1.03:
        return "hot", f"ممتد: RSI {x['rsi']:.0f} و {x['r5']:+.0f}% في 5 جلسات — التصحيح وارد، متطاردهوش"
    if up_day and x["last"] > x["hi20"] and x["vr1"] >= 1.5 and x["clv"] >= 0.6:
        return "break", f"اختراق قمة 20 يوم ({px(x['hi20'])}) بحجم ×{x['vr1']:.1f} وقفل قرب أعلى سعر"
    if x["last"] < x["lo20"] and x["vr1"] >= 1.5 and x["clv"] <= 0.4:
        return "dump", f"كسر قاع 20 يوم ({px(x['lo20'])}) بحجم ×{x['vr1']:.1f}"
    # «quiet» accumulation: not after a big day (MHOT +6.2% was labelled «تجميع هادي», 2026-12-29)
    if (x["squeeze"] and x["vr5"] >= 1.2 and x["obv"] > 0.05 and x["last"] >= x["sma20"] and abs(x["r5"]) < 5
            and abs(x["chg"]) < 3):
        return "accum", f"السعر هادي والحجم زايد ×{x['vr5']:.1f} والسيولة داخلة = تجميع قبل حركة"
    return None


SPEC_TAGS = {
    "break": "🚀 اختراق بسيولة حقيقية",
    "accum": "🧲 تجميع هادي قبل حركة",
    "hot": "🔥 ممتد — متطاردهوش",
    "trap": "🧨 تصريف / فخ مضاربة — ابعد",
    "dump": "🧊 كسر لتحت بسيولة",
}


def up_score(x: dict, tag: str | None) -> tuple[float, list[str]]:
    """Points for the upside case, with the reasons in plain words."""
    pts, why = 0.0, []

    def add(n, text=None):
        nonlocal pts
        pts += n
        if text and n > 0:
            why.append(text)

    if x["last"] > x["sma20"] > x["sma50"]:
        add(3, "فوق متوسط 20 و50 (اتجاه صاعد)")
    elif x["last"] > x["sma20"]:
        add(1.5)
    else:
        add(-2)
    if x["sma200"]:
        add(1 if x["last"] > x["sma200"] else -1)
    if x["hist"] > 0 and x["hist_up"]:
        add(2, "MACD إيجابي وبيقوى")
    elif x["hist"] > 0:
        add(1)
    elif x["hist_up"]:
        add(0.5)
    else:
        add(-1)
    if 52 <= x["rsi"] <= 70:
        add(2, f"زخم صحي RSI {x['rsi']:.0f}")
    elif x["rsi"] > 75:
        add(-2)
    elif x["rsi"] < 35:
        add(-1)
    if x["adx"] >= 20 and x["pdi"] > x["mdi"]:
        add(1.5, f"اتجاه بيتأكد ADX {x['adx']:.0f}")
    elif x["adx"] >= 25 and x["mdi"] > x["pdi"]:
        add(-2)
    if x["chg"] > 0 and x["vr1"] >= 1.5 and x["clv"] >= 0.6:
        add(2.5, f"آخر جلسة صعود بحجم ×{x['vr1']:.1f} وقفل قوي")
    if x["obv"] > 0.05:
        add(1.5, "السيولة داخلة (OBV طالع)")
    elif x["obv"] < -0.05:
        add(-1.5)
    if x["wick"] >= 0.5:
        add(-1.5)
    add({"break": 2.5, "accum": 2, "trap": -6, "hot": -3, "dump": -5}.get(tag, 0),
        {"break": "اختراق مقاومة بسيولة", "accum": "تجميع هادي قبل حركة"}.get(tag))
    return pts, why


def down_score(x: dict, tag: str | None) -> tuple[float, list[str]]:
    pts, why = 0.0, []
    if x["last"] < x["sma20"] < x["sma50"]:
        pts += 3
        why.append("تحت متوسط 20 و50 (اتجاه هابط)")
    if x["hist"] < 0 and not x["hist_up"]:
        pts += 2
        why.append("MACD سلبي وبيضعف")
    if x["adx"] >= 22 and x["mdi"] > x["pdi"]:
        pts += 1.5
        why.append(f"البيع مسيطر ADX {x['adx']:.0f}")
    if x["obv"] < -0.05:
        pts += 1.5
        why.append("السيولة خارجة (OBV نازل)")
    if x["chg"] < 0 and x["vr1"] >= 1.5:
        pts += 2
        why.append(f"آخر جلسة نزول بحجم ×{x['vr1']:.1f}")
    if tag == "trap":
        pts += 3
        why.insert(0, "تصريف بعد صعود")
    if tag == "dump":
        pts += 3
        why.insert(0, f"كسر قاع 20 يوم ({px(x['lo20'])})")
    if x["rsi"] < 28:
        pts -= 2  # already oversold: a bounce is as likely as more selling
    return pts, why


def plan(x: dict) -> tuple[float, float, float, float]:
    """(entry high, target 1, target 2, stop) from the last close and ATR."""
    last, atr = x["last"], x["atr"]
    stop = max(last - 1.5 * atr, min(x["sma20"], last) - 0.5 * atr)
    if stop >= last:
        stop = last - 1.5 * atr
    t1 = last + 1.5 * atr
    if last < x["hi20"] < t1 and x["hi20"] - last > 0.8 * atr:
        t1 = x["hi20"]  # a resistance just below target 1 is the honest first target
    return last + 0.3 * atr, t1, max(last + 3 * atr, t1 + atr), stop


# ---------- the honest record ----------

def evaluate(open_picks: list[dict], bars: dict) -> tuple[list[dict], list[dict]]:
    """Walk each open pick through the sessions after its reference close.
    Returns (still open, finished). Stop counts first when one bar touched both."""
    still, done = [], []
    for p in open_picks:
        b = bars.get(p["sym"])
        if b is None:  # no data for it this time: keep it a few days, then drop it uncounted
            q = dict(p, miss=p.get("miss", 0) + 1)
            (done.append(dict(q, result="void")) if q["miss"] > TRACK_BARS else still.append(q))
            continue
        h, l, c = b
        after = [i for i, d in enumerate(c.index) if d.strftime("%Y-%m-%d") > p["ref_date"]][:TRACK_BARS]
        res, t1 = None, p.get("t1_hit", False)
        for i in after:
            if float(l.iloc[i]) <= p["stop"]:
                res = "t1" if t1 else "stop"  # target 1 already banked counts as a hit
                break
            if float(h.iloc[i]) >= p["t2"]:
                res = "t2"
                break
            if float(h.iloc[i]) >= p["t1"]:
                t1 = True
        last = float(c.iloc[after[-1]]) if after else p["ref"]
        q = dict(p, t1_hit=t1, last=last, n=len(after))
        if res is None and len(after) >= TRACK_BARS:
            res = "t1" if t1 else "exp"
        (done if res else still).append(dict(q, result=res) if res else q)
    return still, done


BIG_GAIN = 10.0  # % a "big move" candidate must reach (on a high) within TRACK_BARS sessions


def evaluate_big(open_picks: list[dict], bars: dict) -> tuple[list[dict], list[dict]]:
    """Big-move candidates: 'hit' if a high reached +BIG_GAIN% before the stop, 'stop' if the
    stop came first (same bar = stop), 'exp' after TRACK_BARS sessions without either."""
    still, done = [], []
    for p in open_picks:
        b = bars.get(p["sym"])
        if b is None:
            q = dict(p, miss=p.get("miss", 0) + 1)
            (done.append(dict(q, result="void")) if q["miss"] > TRACK_BARS else still.append(q))
            continue
        h, l, c = b
        after = [i for i, d in enumerate(c.index) if d.strftime("%Y-%m-%d") > p["ref_date"]][:TRACK_BARS]
        res, best = None, p.get("best", 0.0)
        for i in after:
            if float(l.iloc[i]) <= p["stop"]:
                res = "stop"
                break
            best = max(best, (float(h.iloc[i]) / p["ref"] - 1) * 100)
            if best >= BIG_GAIN:
                res = "hit"
                break
        q = dict(p, best=round(best, 1), n=len(after))
        if res is None and len(after) >= TRACK_BARS:
            res = "exp"
        (done if res else still).append(dict(q, result=res) if res else q)
    return still, done


def big_record(done: list[dict]) -> str:
    done = [d for d in done if d["result"] != "void"]
    if not done:
        return "📊 سجل ترشيحات الحركة الكبيرة: لسه بادئ، أول نتيجة هتظهر هنا بعد 5 جلسات بالكتير."
    hit = sum(d["result"] == "hit" for d in done)
    stop = sum(d["result"] == "stop" for d in done)
    return (f"📊 <b>سجل ترشيحات الحركة الكبيرة:</b> {len(done)} ترشيح خلص · 🚀 {hit} وصلوا +10% "
            f"· ❌ {stop} ضربوا الوقف · ⏳ {len(done) - hit - stop} ما وصلوش في 5 جلسات")


def record_line(done: list[dict]) -> str:
    done = [d for d in done if d["result"] != "void"]
    if not done:
        return ""
    hit = sum(d["result"] in ("t1", "t2") for d in done)
    stop = sum(d["result"] == "stop" for d in done)
    exp = len(done) - hit - stop
    return (f"📊 <b>سجل ترشيحات الصباح كله:</b> {len(done)} ترشيح خلص · ✅ {hit} وصلوا هدف "
            f"· ❌ {stop} ضربوا الوقف · ⏳ {exp} خلصوا 5 جلسات من غير هدف")


RESULT_WORD = {"t1": "✅ هدف1", "t2": "✅✅ هدف2", "stop": "❌ وقف", "exp": "⏳ انتهى"}


# ---------- the report ----------

def build(state_pre: dict, data=None, today: str | None = None, prior: bool = False) -> dict:
    """Study the market and build the report. Pure: returns everything the caller should send
    and store, and changes nothing. {"ok": False, "why": ...} when the numbers aren't confirmed.
    prior=True (admin preview while the market is open): today's running bars are dropped and
    Yahoo's last close must match TradingView's PREVIOUS close (its price minus today's change)."""
    today = today or cairo_today()
    if data is None:
        try:
            data = fetch()
        except Exception:
            log.exception("pre-market fetch failed")
            return {"ok": False, "why": "بيانات Yahoo مش متاحة"}
    O, H, L, C, V = (data[k] for k in ("Open", "High", "Low", "Close", "Volume"))
    if prior:
        keep = [d.strftime("%Y-%m-%d") < today for d in C.index]
        O, H, L, C, V = (f[keep] for f in (O, H, L, C, V))
    # Yahoo often misses a whole session: fill it from TradingView where the two agree on the bar before
    frames = {"Open": O, "High": H, "Low": L, "Close": C, "Volume": V}
    n = fill_frames(frames, tv_bars(), before=today if prior else None)
    if n:
        log.info("pre-market: %d stocks completed from TradingView", n)
        O, H, L, C, V = (frames[k] for k in ("Open", "High", "Low", "Close", "Volume"))
    rows, bars = {}, {}
    for col in C.columns:
        sym = str(col).removesuffix(".CA")
        if sym == INDEX:
            continue
        try:
            x = study(O[col], H[col], L[col], C[col], V[col])
        except Exception:
            log.warning("study failed for %s", sym)
            continue
        c = C[col].dropna()
        bars[sym] = (H[col].reindex(c.index).fillna(c), L[col].reindex(c.index).fillna(c), c)
        if x:
            rows[sym] = x
    if not rows:
        return {"ok": False, "why": "مفيش بيانات"}
    latest = max(x["date"] for x in rows.values())
    rows = {s: x for s, x in rows.items() if x["date"] == latest}  # traded in the last session
    from datetime import datetime
    from zoneinfo import ZoneInfo
    if not prior and latest >= today and datetime.now(ZoneInfo("Africa/Cairo")).strftime("%H:%M") < "15:00":
        return {"ok": False, "why": "السوق مفتوح دلوقتي: التقرير ده بيتعمل على إقفال جلسة خلصت بس"}

    # Two sources: TradingView's last close and change must match Yahoo's last bar
    tv = tv_snapshot()
    ok: dict[str, bool] = {}
    latest_tv = max((d for d in getattr(tv, "days", {}).values() if d < today), default=None)
    for s, x in rows.items():
        t = tv.get(s)
        days = getattr(tv, "days", {})
        if prior and days.get(s) == today:  # TradingView shows today's running bar: compare its previous close
            ok[s] = bool(t and t[3] > 0 and abs(t[0] - t[2] - x["last"]) <= PRICE_TOL * x["last"])
        elif prior:  # before ~10:15 TradingView still shows the last session's close: compare directly
            ok[s] = bool(t and days.get(s) == latest_tv and abs(t[0] - x["last"]) <= PRICE_TOL * x["last"])
        else:
            ok[s] = bool(t and abs(t[0] - x["last"]) <= PRICE_TOL * x["last"] and abs(t[1] - x["chg"]) <= PCT_TOL)
    main = [s for s in rows if s in WATCHLIST]
    if not main or sum(ok[s] for s in main) < 0.5 * len(main):
        return {"ok": False, "why": f"أسعار Yahoo ({latest}) و TradingView مش متطابقة لأغلب الأسهم"}
    tries = 0

    def confirmed(s: str) -> bool:
        nonlocal tries
        if ok.get(s):
            return True
        if prior or tries >= 10:  # a second Yahoo look would return today's live price
            return False
        tries += 1
        ok[s] = agrees(rows[s]["last"], rows[s]["chg"], rows[s]["date"], second_look(s))
        if not ok[s]:
            log.warning("pre-market: dropped %s, numbers didn't match", s)
        return ok[s]

    liquid = {s: x for s, x in rows.items() if x["traded"] >= MIN_TRADED}
    tags = {s: classify(x) for s, x in liquid.items()}
    ups, downs = [], []
    for s, x in liquid.items():
        tag = tags[s][0] if tags[s] else None
        u, uw = up_score(x, tag)
        dsc, dw = down_score(x, tag)
        if u >= 8 and len(uw) >= 3:
            ups.append((u + 0.4 * min(x["atr_pct"], 6), s, uw, tag))
        if dsc >= 6 and len(dw) >= 2:
            downs.append((dsc, s, dw, tag))
    ups.sort(reverse=True)
    downs.sort(reverse=True)
    up_syms = [(s, w, tag) for _, s, w, tag in ups if confirmed(s)][:N_UP]
    down_syms = [(s, w, tag) for _, s, w, tag in downs if confirmed(s)][:N_DOWN]

    # previous picks: how they did
    still, done = evaluate(state_pre.get("open", []), bars)
    finished_now = [d for d in done if d["result"] != "void"]
    history = (state_pre.get("done", []) + done)[-KEEP_DONE:]

    lines = [f"🌅 <b>ميكافيلي البورصة — تقرير ما قبل الجلسة</b>",
             f"🗓 {today} · على أسعار إقفال آخر جلسة ({latest}) — مش أسعار لايف", ""]
    idx = C[INDEX].dropna() if INDEX in C.columns else None
    if idx is not None and len(idx) > 2 and idx.index[-1].strftime("%Y-%m-%d") == latest:
        ich = (float(idx.iloc[-1]) / float(idx.iloc[-2]) - 1) * 100
        t = tv.get(INDEX)
        if t and abs((t[0] - t[2] if prior and getattr(tv, "days", {}).get(INDEX) == today else t[0]) - float(idx.iloc[-1])) <= PRICE_TOL * float(idx.iloc[-1]):
            lines.append(f"📊 EGX30 قفل {float(idx.iloc[-1]):,.0f} نقطة ({ich:+.2f}%)")
    above = sum(x["last"] > x["sma50"] for x in liquid.values())
    ups_n = sum(x["chg"] > 0 for x in liquid.values())
    if liquid:
        mood = "🟢 إيجابي" if above > 0.6 * len(liquid) else "🔴 ضعيف" if above < 0.4 * len(liquid) else "🟡 محايد"
        lines.append(f"🧭 مزاج السوق: {mood} · {above} من {len(liquid)} سهم سايل فوق متوسط 50 · "
                     f"{ups_n} قفلوا طالعين آخر جلسة")

    if finished_now or still:
        lines += ["", "🔁 <b>ترشيحات الأيام اللي فاتت:</b>"]
        for d in finished_now:
            g = (d["last"] / d["ref"] - 1) * 100
            lines.append(f"{RESULT_WORD[d['result']]} <b>{d['sym']}</b> (من {px(d['ref'])} · آخر {px(d['last'])} {g:+.1f}%)")
        for p in still:
            if p.get("n"):
                g = (p["last"] / p["ref"] - 1) * 100
                mark = " · ✅ لمس هدف1" if p.get("t1_hit") else ""
                lines.append(f"⏳ <b>{p['sym']}</b> لسه متابَع: {g:+.1f}% بعد {p['n']} جلسة{mark}")
    rec = record_line(history)
    if rec:
        lines += [rec]

    new_picks = []
    if up_syms:
        lines += ["", "🚀 <b>أسهم مرشحة للصعود — الأقوى فنيًا:</b>"]
        for i, (s, why, tag) in enumerate(up_syms, 1):
            x = rows[s]
            hi, t1, t2, stop = plan(x)
            label = f" · {SPEC_TAGS[tag]}" if tag in ("break", "accum") else ""
            lines += ["",
                      f"{i}) <b>{s}</b> {escape(display(s))} · {px(x['last'])} ({x['chg']:+.2f}%){label}",
                      "   ✅ " + " · ".join(why[:3]),
                      f"   🎯 شراء لحد {px(hi)} · هدف1 {px(t1)} ({(t1 / x['last'] - 1) * 100:+.1f}%) · "
                      f"هدف2 {px(t2)} ({(t2 / x['last'] - 1) * 100:+.1f}%) · 🛑 وقف {px(stop)} "
                      f"({(stop / x['last'] - 1) * 100:.1f}%)"]
            if any(p["sym"] == s for p in still):
                continue  # already followed: keep the original entry for the record
            new_picks.append({"sym": s, "ref": round(x["last"], 3), "ref_date": latest, "day": today,
                              "t1": round(t1, 3), "t2": round(t2, 3), "stop": round(stop, 3)})
    else:
        lines += ["", "🚀 مفيش سهم النهارده عنده إشارة صعود قوية ومؤكدة. ساعات الأحسن إنك تستنى."]

    groups: dict[str, list[str]] = {}
    for s, t in tags.items():
        if t and confirmed(s):
            groups.setdefault(t[0], []).append(s)
    if groups:
        lines += ["", "🎲 <b>فرز المضاربات — مين بيتحرك صح ومين فخ:</b>"]
        for tag in ("break", "accum", "hot", "trap", "dump"):
            syms = sorted(groups.get(tag, []), key=lambda s: -liquid[s]["vr1"])[:6]
            if not syms:
                continue
            lines.append(f"\n{SPEC_TAGS[tag]}:")
            for s in syms[:4]:
                x = liquid[s]
                lines.append(f"• <b>{s}</b> {px(x['last'])} ({x['chg']:+.1f}%) — {tags[s][1]}")
            if len(syms) > 4:
                lines.append("• كمان: " + " · ".join(syms[4:]))

    if down_syms:
        lines += ["", "📉 <b>أسهم ضعيفة — خلي بالك لو ماسكها:</b>"]
        for s, why, _ in down_syms:
            x = rows[s]
            sup = min(x["lo20"], x["last"] - x["atr"])
            lines.append(f"🔴 <b>{s}</b> {escape(display(s))} · {px(x['last'])} ({x['chg']:+.2f}%) — "
                         + " · ".join(why[:2]) + f" · دعم قريب {px(sup)}")

    lines += ["", "<i>إزاي اتعمل الفرز؟ كل سهم سايل (أكتر من 3 مليون ج تداول يومي) اتدرس على سنة بيانات: "
              "الاتجاه (متوسطات 20/50/200 وADX)، الزخم (RSI وMACD)، السيولة (الحجم وOBV)، وشكل آخر شمعة "
              "(قفل فين في مدى اليوم، وفيه ذيل بيع ولا لأ). الأرقام متطابقة بين Yahoo وTradingView.</i>",
              "<i>دي ترشيحات فنية آلية مش ضمان، والسجل فوق بيوريك النتايج الحقيقية بالخسارة قبل المكسب. "
              "حط وقف خسارة دايمًا. مش توصية شراء أو بيع.</i>"]
    syms_btn = [s for s, _, _ in up_syms] + [s for s, _, _ in down_syms]

    # ---------- the groups' version: today's scenario + three lists ----------
    big_still, big_done = evaluate_big(state_pre.get("big_open", []), bars)
    big_hist = (state_pre.get("big_done", []) + big_done)[-KEEP_DONE:]
    bigs = []
    for s, x in liquid.items():
        tag = tags[s][0] if tags[s] else None
        if tag in ("hot", "trap", "dump") or x["big_days"] < 1 or x["atr_pct"] < 3.5 or x["chg"] > 7:
            continue
        u, uw = up_score(x, tag)
        near_top = x["last"] >= 0.95 * x["hi20"]
        if u < 5 or not (tag in ("break", "accum") or (near_top and x["vr1"] >= 1.3)):
            continue
        bigs.append((x["atr_pct"] + 1.5 * min(x["big_days"], 4) + min(x["vr1"], 4) + u / 3, s, uw, tag))
    bigs.sort(reverse=True)
    big_syms = [(s, w, tag) for _, s, w, tag in bigs if confirmed(s)][:3]
    taken = {s for s, _, _ in big_syms}
    normal = [t for t in up_syms if t[0] not in taken][:4]
    falling = down_syms[:4]
    traps = groups.get("trap", [])

    g = [f"🎬 <b>ميكافيلي — سيناريو جلسة النهارده</b>",
         f"🗓 {today} · مبني على إقفال آخر جلسة ({latest})", ""]
    if liquid:
        share = above / len(liquid)
        if share > 0.6:
            sc = ("🟢 <b>السيناريو الأرجح:</b> السوق في اتجاه صاعد ({}% من الأسهم السايلة فوق متوسط 50 يوم)، "
                  "فالأرجح افتتاح متماسك ومحاولة استكمال، والأفضلية للأسهم اللي ماشية في اتجاه صاعد بسيولة. "
                  "لو المؤشر كسر قاع جلسة امبارح السيناريو ده بيتلغي ونرجع للحذر.")
        elif share < 0.4:
            sc = ("🔴 <b>السيناريو الأرجح:</b> السوق ضعيف (بس {}% من الأسهم السايلة فوق متوسط 50 يوم)، "
                  "فالأرجح ضغط بيع أو ارتدادات ضعيفة. الأولوية لحماية المحفظة والالتزام بالوقف، "
                  "وأي صعود في أول الجلسة ما تثقش فيه غير لو المؤشر قفل فوق أعلى سعر امبارح.")
        else:
            sc = ("🟡 <b>السيناريو الأرجح:</b> جلسة عرضية وانتقائية ({}% من الأسهم السايلة فوق متوسط 50 يوم)، "
                  "يعني الحركة هتبقى في أسهم بعينها مش السوق كله. ما تطاردش سهم فاتح طالع أكتر من 5%، "
                  "واستنى أول نص ساعة لحد ما الاتجاه يبان.")
        g.append(sc.format(round(share * 100)))
        if len(traps) >= 3:
            g.append(f"⚠️ فيه {len(traps)} أسهم عليها علامات تصريف بعد صعود، المضاربة النهارده عالية المخاطرة.")
        g.append("📍 مستويات EGX30 (الدعم والمقاومة) في رسالة الصبح الساعة 9:45.")

    g += ["", "🚀 <b>مرشحة لحركة كبيرة (ممكن +10% خلال الجلسات الجاية):</b>"]
    if big_syms:
        for s, why, tag in big_syms:
            x = rows[s]
            _, _, _, stop = plan(x)
            label = SPEC_TAGS[tag] if tag in ("break", "accum") else "قريب من قمة 20 يوم بحجم زايد"
            g.append(f"• <b>{s}</b> {escape(display(s))} · {px(x['last'])} ({x['chg']:+.1f}%) — {label} · "
                     f"عمل يوم +10% {x['big_days']} مرة آخر 6 شهور · تذبذبه اليومي {x['atr_pct']:.1f}% · "
                     f"🛑 وقف {px(stop)}")
        g.append("<i>دي أعلى مخاطرة في الرسالة: السهم اللي ممكن يطلع 10% ممكن ينزل زيها.</i>")
    else:
        g.append("مفيش سهم النهارده شروطه كاملة (اختراق أو تجميع بسيولة حقيقية + تاريخ حركات كبيرة). "
                 "مش هنخترع ترشيح.")

    g += ["", "📈 <b>مرشحة لصعود عادي (اتجاه صاعد وسيولة):</b>"]
    if normal:
        for s, why, tag in normal:
            x = rows[s]
            _, t1, _, stop = plan(x)
            g.append(f"• <b>{s}</b> {escape(display(s))} · {px(x['last'])} — {' · '.join(why[:2])} · "
                     f"🎯 {px(t1)} ({(t1 / x['last'] - 1) * 100:+.1f}%) · 🛑 {px(stop)}")
    else:
        g.append("مفيش سهم إشارته قوية ومؤكدة النهارده.")

    g += ["", "📉 <b>مرشحة للهبوط (لو ماسكها خلي بالك):</b>"]
    if falling or traps:
        for s, why, _ in falling:
            x = rows[s]
            sup = min(x["lo20"], x["last"] - x["atr"])
            g.append(f"• <b>{s}</b> {escape(display(s))} · {px(x['last'])} — {' · '.join(why[:2])} · "
                     f"دعم {px(sup)}")
        extra = [s for s in traps if s not in {t[0] for t in falling}][:4]
        if extra:
            g.append("• 🧨 عليها تصريف بعد صعود: " + " · ".join(f"<b>{s}</b>" for s in extra))
    else:
        g.append("مفيش سهم سايل عليه إشارة هبوط قوية النهارده.")

    g += ["", big_record(big_hist)]
    if rec:
        g.append(rec)
    g += ["", "<i>الترشيحات دي فنية آلية على أسعار متطابقة من Yahoo وTradingView، مش ضمان، "
          "والسجل فوق فيه الخسارة قبل المكسب. حط وقف خسارة دايمًا. مش توصية شراء أو بيع.</i>"]
    new_big = [{"sym": s, "ref": round(rows[s]["last"], 3), "ref_date": latest, "day": today,
                "stop": round(plan(rows[s])[3], 3)}
               for s, _, _ in big_syms if not any(p["sym"] == s for p in big_still)]

    from .deep import split_messages
    return {"ok": True, "parts": split_messages("\n".join(lines).split("\n\n")), "syms": syms_btn,
            "open": (still + new_picks)[-60:], "done": history, "latest": latest,
            "group": split_messages("\n".join(g).split("\n\n")),
            "group_syms": [s for s, _, _ in big_syms + normal + falling][:8],
            "scen": {"big": [s for s, _, _ in big_syms], "up": [s for s, _, _ in normal],
                     "down": [s for s, _, _ in falling]},
            "big_open": (big_still + new_big)[-30:], "big_done": big_hist}
