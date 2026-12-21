"""🟡 مكتب الدهب (owner's order 2026-12-17): one mini-tool with everything about gold only.

Sections (buttons `gd:<sec>`): home (prices + EGP grams + performance), tech (4H / daily / weekly
indicators), levels (support/resistance ladder with confluence zones), plan (conditional entry/exit
scenarios with stop, targets and risk/reward), drivers (dollar index + silver), egypt (the local market
explained), news, learn (rules and common mistakes).

Numbers rule: the ounce is shown only when OANDA spot and TVC agree (0.3% price, 0.3 pt day change).
EGP grams only when TradingView's USDEGP matches Yahoo's EGP=X within 0.7%. Dollar index only when
TVC:DXY and the ICE future agree on the day change. Anything unconfirmed is left out, never guessed.
Entry/exit = scenarios with conditions («لو… / الإلغاء… / المستهدف…»), never a buy/sell call.
"""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)
TZ = ZoneInfo("Africa/Cairo")
SCAN = "https://scanner.tradingview.com/global/scan"
OZ = 31.1035                     # grams in a troy ounce
KARATS = (("24", 1.0), ("21", 0.875), ("18", 0.75))
NOTE = ("<i>أرقام من مصدرين متطابقين. ده تحليل فني وسيناريوهات بشروط، مش توصية شراء أو بيع ومش ضمان لأي اتجاه. "
        "القرار والمخاطرة عليك.</i>")
WORDS = {"دهب", "الدهب", "ذهب", "الذهب", "سعر الدهب", "سعر الذهب", "الدهب عامل ايه", "الدهب عامل إيه",
         "مكتب الدهب", "gold", "dahab", "el dahab", "xau", "xauusd"}

TF = {"4h": "|240", "d": "", "w": "|1W"}
TF_NAME = {"4h": "4 ساعات", "d": "يومي", "w": "أسبوعي"}
IND = ["close", "EMA20", "EMA50", "EMA200", "RSI", "MACD.macd", "MACD.signal", "ADX", "ADX+DI", "ADX-DI",
       "Stoch.K", "BB.upper", "BB.lower", "ATR"]
DAILY = ["change", "time", "open", "high", "low", "SMA50", "SMA100", "SMA200", "Perf.W", "Perf.1M", "Perf.3M",
         "Perf.YTD", "Perf.Y", "High.1M", "Low.1M", "High.3M", "Low.3M", "High.6M", "Low.6M",
         "price_52_week_high", "price_52_week_low", "High.All",
         "Pivot.M.Classic.Middle", "Pivot.M.Classic.R1", "Pivot.M.Classic.R2", "Pivot.M.Classic.R3",
         "Pivot.M.Classic.S1", "Pivot.M.Classic.S2", "Pivot.M.Classic.S3",
         "Pivot.M.Fibonacci.R1", "Pivot.M.Fibonacci.R2", "Pivot.M.Fibonacci.S1", "Pivot.M.Fibonacci.S2"]
COLS = DAILY + [c + s for s in TF.values() for c in IND]
A, B = "OANDA:XAUUSD", "TVC:GOLD"
_cache: dict = {"t": 0.0, "v": None}


# ---------------- data ----------------

_COOL = {"until": 0.0, "n": 0}


def _scan(tickers: list[str], cols: list[str]) -> dict:
    """One TradingView scan. If TradingView refuses (too many requests), wait a while before asking again."""
    import time
    import requests
    if time.time() < _COOL["until"]:
        return {}
    try:
        r = requests.post(SCAN, timeout=20, json={"symbols": {"tickers": tickers}, "columns": cols})
        if r.status_code in (403, 429):
            _COOL["n"] += 1
            _COOL["until"] = time.time() + min(60, 5 * _COOL["n"])
            log.warning("gold scan refused %s, pausing %ss", r.status_code, min(60, 5 * _COOL["n"]))
            return {}
        r.raise_for_status()
        _COOL["n"] = 0
        return {x["s"]: dict(zip(cols, x["d"])) for x in r.json().get("data", [])}
    except Exception as e:
        log.warning("gold scan failed: %s", str(e)[:120])
        return {}


def _n(v) -> bool:
    return isinstance(v, (int, float)) and v == v


def _yahoo_egp() -> float | None:
    try:
        import yfinance as yf
        c = yf.Ticker("EGP=X").history(period="5d", interval="1d")["Close"].dropna()
        return float(c.iloc[-1]) if len(c) else None
    except Exception:
        return None


def confirm(rows: dict, egp_yahoo: float | None) -> dict | None:
    """Pure check (tests feed it rows): the gold row if OANDA and TVC agree, plus confirmed extras."""
    x, y = rows.get(A), rows.get(B)
    if not x or not y or not all(_n(r.get(k)) for r in (x, y) for k in ("close", "change")) or not y["close"]:
        return None
    if abs(x["close"] / y["close"] - 1) > 0.003 or abs(x["change"] - y["change"]) > 0.3:
        return None
    if not all(_n(x.get(k)) for k in ("ATR", "RSI", "EMA50", "high", "low")):
        return None
    out = {"g": x, "tvc": y["close"]}
    e = rows.get("FX_IDC:USDEGP", {}).get("close")
    if _n(e) and egp_yahoo and abs(e / egp_yahoo - 1) <= 0.007:
        out["egp"] = e
    s1, s2 = rows.get("OANDA:XAGUSD", {}), rows.get("TVC:SILVER", {})
    if _n(s1.get("close")) and _n(s2.get("close")) and s2["close"] and abs(s1["close"] / s2["close"] - 1) <= 0.004:
        out["silver"] = s1
    d1, d2 = rows.get("TVC:DXY", {}), rows.get("ICEUS:DX1!", {})
    if _n(d1.get("change")) and _n(d2.get("change")) and abs(d1["change"] - d2["change"]) <= 0.3:
        out["dxy"] = d1
    return out


_egp: dict = {"t": 0.0, "v": None}


def data(fresh: bool = False, max_age: float = 30) -> dict | None:
    """Confirmed gold data, fast: both TradingView scans and Yahoo run in parallel; result cached 30 s,
    Yahoo's EGP (slow, barely moves) cached 10 min."""
    if not fresh and _cache["v"] and time.time() - _cache["t"] < max_age:
        return _cache["v"]
    from concurrent.futures import ThreadPoolExecutor
    need_egp = time.time() - _egp["t"] > 600 or not _egp["v"]
    with ThreadPoolExecutor(3) as ex:
        f1 = ex.submit(_scan, [A, B], COLS)
        f2 = ex.submit(_scan, ["FX_IDC:USDEGP", "OANDA:XAGUSD", "TVC:SILVER", "TVC:DXY", "ICEUS:DX1!"],
                       ["close", "change", "Perf.1M"])
        f3 = ex.submit(_yahoo_egp) if need_egp else None
        rows = {**f1.result(), **f2.result()}
        if f3:
            e = f3.result()
            if e:
                _egp.update(t=time.time(), v=e)
    v = confirm(rows, _egp["v"])
    if v:
        _cache.update(t=time.time(), v=v)
    return v


# ---------------- helpers ----------------

def p(v: float) -> str:
    return f"{v:,.0f}" if abs(v) >= 1000 else f"{v:,.2f}"


def pct(v) -> str:
    return f"{v:+.1f}%" if _n(v) else "-"


def _when(g: dict) -> str:
    now = datetime.now(TZ)
    closed = now.weekday() == 5 or (now.weekday() == 6 and now.hour < 23) or (now.weekday() == 4 and now.hour >= 23)
    return f"{now:%Y-%m-%d %H:%M} القاهرة" + (" · السوق العالمي قافل (ويك إند)، دي أسعار آخر إقفال" if closed else "")


def levels(g: dict) -> list[tuple[float, str]]:
    names = {
        "SMA50": "متوسط 50 يوم", "SMA100": "متوسط 100 يوم", "SMA200": "متوسط 200 يوم", "EMA20": "أسي 20 يوم",
        "BB.upper": "حد بولنجر العلوي", "BB.lower": "حد بولنجر السفلي",
        "High.1M": "أعلى الشهر", "Low.1M": "أقل الشهر", "High.3M": "أعلى 3 شهور", "Low.3M": "أقل 3 شهور",
        "High.6M": "أعلى 6 شهور", "Low.6M": "أقل 6 شهور", "High.All": "أعلى سعر في التاريخ",
        "Pivot.M.Classic.Middle": "المحور الشهري", "Pivot.M.Classic.R1": "R1 شهري", "Pivot.M.Classic.R2": "R2 شهري",
        "Pivot.M.Classic.R3": "R3 شهري", "Pivot.M.Classic.S1": "S1 شهري", "Pivot.M.Classic.S2": "S2 شهري",
        "Pivot.M.Classic.S3": "S3 شهري", "Pivot.M.Fibonacci.R1": "فيبوناتشي R1", "Pivot.M.Fibonacci.R2": "فيبوناتشي R2",
        "Pivot.M.Fibonacci.S1": "فيبوناتشي S1", "Pivot.M.Fibonacci.S2": "فيبوناتشي S2",
        "high": "أعلى النهارده", "low": "أقل النهارده", "EMA20|240": "أسي 20 (4 ساعات)",
        "EMA50|240": "أسي 50 (4 ساعات)", "BB.upper|240": "بولنجر العلوي (4 ساعات)", "BB.lower|240": "بولنجر السفلي (4 ساعات)",
        "EMA50|1W": "أسي 50 أسبوعي", "EMA20|1W": "أسي 20 أسبوعي", "EMA200|240": "أسي 200 (4 ساعات)",
    }
    return [(g[k], v) for k, v in names.items() if _n(g.get(k)) and g[k] > 0]


def zones(g: dict, atr: float | None = None) -> tuple[list[dict], list[dict]]:
    """Levels merged into zones (within 0.35 ATR of each other). Returns (above, below), nearest first."""
    c, atr = g["close"], atr or g["ATR"]
    zs: list[dict] = []
    for v, name in sorted(levels(g)):
        if zs and v - zs[-1]["hi"] <= 0.35 * atr:
            z = zs[-1]
            z["hi"], z["names"] = v, z["names"] + [name]
            z["vals"].append(v)
        else:
            zs.append({"lo": v, "hi": v, "names": [name], "vals": [v]})
    for z in zs:
        z["mid"] = sum(z["vals"]) / len(z["vals"])
    above = [z for z in zs if z["lo"] > c + 0.1 * atr]
    below = [z for z in reversed(zs) if z["hi"] < c - 0.1 * atr]
    return above, below


def bias(g: dict) -> tuple[int, list[str]]:
    """Score -6..+6 from trend and momentum on three timeframes, with the reasons."""
    s, why = 0, []
    for tf, suf in TF.items():
        c, e50, e200 = g.get("close" + suf), g.get("EMA50" + suf), g.get("EMA200" + suf)
        m, sig = g.get("MACD.macd" + suf), g.get("MACD.signal" + suf)
        if _n(c) and _n(e50):
            s += 1 if c > e50 else -1
        if _n(c) and _n(e200):
            s += 1 if c > e200 else -1 if tf != "4h" else 0
        if _n(m) and _n(sig) and tf != "w":
            s += 1 if m > sig else -1
    s = max(-6, min(6, s))
    return s, why


def bias_text(s: int) -> str:
    return ("🟢 صاعد بقوة" if s >= 4 else "🟢 مايل للصعود" if s >= 2 else "🔴 هابط بقوة" if s <= -4
            else "🔴 مايل للهبوط" if s <= -2 else "⚪️ محايد / متذبذب")


def kb(pro: bool = True):
    from telegram import InlineKeyboardButton as Btn, InlineKeyboardMarkup
    lock = "" if pro else " 👑"
    return InlineKeyboardMarkup([
        [Btn("🔄 تحديث السعر", callback_data="gd:home!")],
        [Btn("🎯 الخطة بالتفصيل" + lock, callback_data="gd:plan"), Btn("🧱 المستويات" + lock, callback_data="gd:levels")],
        [Btn("📐 فني" + lock, callback_data="gd:tech"), Btn("💲 الدولار" + lock, callback_data="gd:drivers"),
         Btn("📰 أخبار" + lock, callback_data="gd:news")],
        [Btn("🇪🇬 الدهب في مصر", callback_data="gd:egypt"), Btn("📚 قواعد", callback_data="gd:learn")],
    ])


FREE = {"home", "egypt", "learn"}
NO_DATA = "⚠️ المصدرين (OANDA وTVC) مش متفقين على سعر الدهب دلوقتي، فمش هبعت أرقام مش متأكد منها. جرب بعد دقيقة."


# ---------------- sections ----------------

def quick(g: dict, fast: bool = True, all_: bool = False) -> list[str]:
    """Compact entry/exit lines: one block per scenario. Scenarios whose first target pays less than the
    risk are left out of the quick view (all_ shows them, flagged)."""
    L = []
    for x in scenarios(g, fast):
        if x["rr1"] < 1 and not all_:
            continue
        side = {1: "✅ مع الاتجاه", 0: "⚪️ الاتجاه محايد", -1: "⚠️ عكس الاتجاه (حجم أصغر)"}[x["with"]]
        L += [f"<b>{x['title']}</b> · {side}",
              f"شرط: {x['trigger']}",
              f"دخول {p(min(x['zone']))}–{p(max(x['zone']))} · وقف <b>{p(x['stop'])}</b> · "
              f"هدف1 <b>{p(x['t1'])}</b> · هدف2 {p(x['t2'])} · (ع/م {x['rr1']:.1f})"]
        if x["rr1"] < 1:
            L.append("⚠️ الهدف الأول أقل من المخاطرة: ضعيف حسابيًا دلوقتي")
        L.append("")
    return L or ["مفيش سيناريو عائده أكبر من مخاطرته دلوقتي: السعر في النص بين المستويات. الأحسن تستنى.", ""]


def home(d: dict, pro: bool = True) -> str:
    g = d["g"]
    c = g["close"]
    s, _ = bias(g)
    L = [f"🟡 <b>الدهب الآن: {p(c)}$</b> ({g['change']:+.2f}%)",
         f"<i>{_when(g)} · OANDA و TVC متطابقين</i>",
         f"مدى اليوم {p(g['low'])}–{p(g['high'])} · الحركة المعتادة {g['ATR']:,.0f}$ · الاتجاه {bias_text(s)}"]
    if "egp" in d:
        e = d["egp"]
        gm = {k: c * e / OZ * f for k, f in KARATS}
        L.append(f"🇪🇬 خام بالجنيه (دولار {e:.2f}): 24 = {gm['24']:,.0f} · <b>21 = {gm['21']:,.0f}</b> · "
                 f"18 = {gm['18']:,.0f} · الجنيه الدهب {gm['21'] * 8:,.0f}")
    L.append("")
    if pro:
        L += ["⚡️ <b>دخول سريع · مضاربة في نفس اليوم</b>", ""] + quick(g, True)
        L += ["🚪 عند الهدف 1: اقفل النص وانقل الوقف للدخول. الوقف مايتوسعش أبدًا.", ""]
    else:
        L += ["🎯 خطة الدخول والخروج (منطقة الدخول، الوقف، الأهداف) لمشتركين <b>ميكا برو</b> 👑", ""]
    L.append(NOTE)
    return "\n".join(L)


def tech(d: dict) -> str:
    g = d["g"]
    L = ["📐 <b>الدهب · التحليل الفني على 3 فريمات</b>", f"<i>{_when(g)}</i>", ""]
    for tf, suf in TF.items():
        c = g.get("close" + suf)
        if not _n(c):
            continue
        r = []
        e = [(k, g.get(f"EMA{k}{suf}")) for k in (20, 50, 200)]
        r.append("المتوسطات الأسية: " + " · ".join(
            f"{'فوق' if c > v else 'تحت'} {k} ({p(v)})" for k, v in e if _n(v)))
        rsi = g.get("RSI" + suf)
        if _n(rsi):
            r.append(f"RSI {rsi:.0f} ← " + ("تشبع شرائي، الصعود سخن" if rsi >= 70 else "تشبع بيعي، النزول سخن"
                                            if rsi <= 30 else "قوة شرائية أعلى" if rsi > 55 else
                                            "قوة بيعية أعلى" if rsi < 45 else "محايد"))
        m, sig = g.get("MACD.macd" + suf), g.get("MACD.signal" + suf)
        if _n(m) and _n(sig):
            r.append(f"MACD {'فوق' if m > sig else 'تحت'} خط الإشارة ← الزخم {'إيجابي' if m > sig else 'سلبي'}"
                     f"{' وفوق الصفر' if m > 0 else ' وتحت الصفر'}")
        adx, dp, dm = g.get("ADX" + suf), g.get("ADX+DI" + suf), g.get("ADX-DI" + suf)
        if _n(adx):
            st = "ترند قوي" if adx >= 25 else "ترند ضعيف/تذبذب" if adx < 20 else "ترند بيتكوّن"
            side = (" لصالح المشترين" if dp > dm else " لصالح البايعين") if _n(dp) and _n(dm) else ""
            r.append(f"ADX {adx:.0f} ← {st}{side}")
        k = g.get("Stoch.K" + suf)
        if _n(k):
            r.append(f"ستوكاستك {k:.0f}" + (" (منطقة عالية)" if k >= 80 else " (منطقة واطية)" if k <= 20 else ""))
        up, lo = g.get("BB.upper" + suf), g.get("BB.lower" + suf)
        if _n(up) and _n(lo) and up > lo:
            pos = (c - lo) / (up - lo) * 100
            r.append(f"بولنجر: {p(lo)} ← → {p(up)} · السعر في {pos:.0f}% من القناة"
                     + (" (لازق في الحد العلوي)" if pos >= 90 else " (لازق في الحد السفلي)" if pos <= 10 else ""))
        atr = g.get("ATR" + suf)
        if _n(atr):
            r.append(f"ATR {p(atr)}$ لكل شمعة")
        L += [f"⏱ <b>فريم {TF_NAME[tf]}</b> (إغلاق {p(c)})"] + [f"• {x}" for x in r] + [""]
    s, _ = bias(g)
    L += [f"🧭 <b>الخلاصة:</b> {bias_text(s)} ({s:+d} من 6)",
          "• الأسبوعي بيقولك الاتجاه الكبير، اليومي بيقولك الموجة، والـ4 ساعات للتوقيت.",
          "• لما التلات فريمات يتفقوا الإشارة أقوى. لما يختلفوا، السوق غالبًا في تصحيح أو تذبذب، والأحجام الصغيرة أأمن.",
          "", NOTE]
    return "\n".join(L)


def _zline(z: dict, c: float) -> str:
    v = z["mid"]
    tag = " 💪 <b>منطقة قوية</b>" if len(z["names"]) >= 2 else ""
    rng = f"{p(z['lo'])}–{p(z['hi'])}" if z["hi"] - z["lo"] >= 1 else p(v)
    return f"• <b>{rng}</b> ({(v / c - 1) * 100:+.1f}%) ← {'، '.join(z['names'][:4])}{tag}"


def levels_text(d: dict) -> str:
    g = d["g"]
    c = g["close"]
    up, dn = zones(g)
    L = ["🧱 <b>الدهب · خريطة الدعوم والمقاومات</b>", f"<i>{_when(g)}</i>", "",
         "🔺 <b>مقاومات (فوق السعر)</b>"]
    L += [_zline(z, c) for z in reversed(up[:5])] or ["• مفيش مستوى فوق السعر في البيانات (قريب من قمة تاريخية)"]
    L += ["", f"➖➖ السعر دلوقتي: <b>{p(c)}</b> ➖➖", "", "🔻 <b>دعوم (تحت السعر)</b>"]
    L += [_zline(z, c) for z in dn[:5]] or ["• مفيش مستوى تحت السعر في البيانات"]
    L += ["", "💡 <b>إزاي تقراها</b>",
          "• «منطقة قوية» = أكتر من مستوى في نفس المكان، وده بيخلي رد الفعل عندها أوضح غالبًا.",
          "• المقاومة لو اتكسرت بإغلاق واضح بتتحول لدعم، والدعم لو اتكسر بيتحول لمقاومة.",
          "• الإغلاق أهم من الذيل: لمسة سريعة وترجع مش كسر.",
          f"• المسافة بين أقرب دعم وأقرب مقاومة: "
          + (f"{(up[0]['mid'] - dn[0]['mid']):,.0f}$ (قد {(up[0]['mid'] - dn[0]['mid']) / g['ATR']:.1f} يوم حركة معتادة)"
             if up and dn else "-"), "", NOTE]
    return "\n".join(L)


def _rr(entry: float, stop: float, tgt: float) -> float:
    risk = abs(entry - stop)
    return abs(tgt - entry) / risk if risk else 0


def _targets(zs: list[dict], entry: float, atr: float, sign: int) -> tuple[float, float]:
    """First two zone mids at least 1 ATR beyond the entry (sign +1 up / -1 down); ATR steps if none."""
    far = [z["mid"] for z in zs if (z["mid"] - entry) * sign >= atr]
    t1 = far[0] if far else entry + sign * 2 * atr
    t2 = far[1] if len(far) > 1 else t1 + sign * 1.5 * atr
    return t1, t2


def _rng(lo: float, hi: float) -> str:
    return p(lo) if abs(hi - lo) < 1 else f"{p(lo)}–{p(hi)}"


def scenarios(g: dict, fast: bool = False) -> list[dict]:
    """Conditional scenarios from the nearest zones. fast = intraday (4-hour ATR, 1-hour candles);
    else swing (daily ATR, 4-hour candles). "with": +1 with the trend, 0 neutral, -1 against.
    Pure; tests check the arithmetic."""
    atr = g["ATR|240"] if fast and _n(g.get("ATR|240")) else g["ATR"]
    candle = "شمعة ساعة" if fast else "شمعة 4 ساعات"
    up, dn = zones(g, atr)
    s, _ = bias(g)
    side = lambda d: 1 if s * d >= 2 else -1 if s * d <= -2 else 0  # noqa: E731
    out = []
    if up:
        r1 = up[0]["hi"]
        entry = r1 + 0.15 * atr
        t1, t2 = _targets(up[1:], entry, atr, 1)
        out.append({"kind": "breakout", "title": "🚀 سيناريو اختراق صاعد", "with": side(1),
                    "trigger": f"إغلاق {candle} فوق {p(r1)}، ويفضل رجوع يختبرها من فوق ويثبت",
                    "zone": (r1, entry + 0.15 * atr), "entry": entry, "stop": r1 - 0.9 * atr, "t1": t1, "t2": t2})
    if up:
        lo_r, hi_r = up[0]["lo"], up[0]["hi"]
        entry = lo_r - 0.1 * atr
        t1, t2 = _targets(dn, entry, atr, -1)
        out.append({"kind": "rally", "title": "🧲 سيناريو بيع من مقاومة", "with": side(-1),
                    "trigger": f"السعر يطلع لـ {_rng(lo_r, hi_r)} ويقفل {candle} رفض تحتها",
                    "zone": (entry, lo_r), "entry": entry, "stop": hi_r + 0.9 * atr, "t1": t1, "t2": t2})
    if dn:
        s1, top = dn[0]["lo"], dn[0]["hi"]
        entry = top + 0.1 * atr
        t1, t2 = _targets(up, entry, atr, 1)
        out.append({"kind": "pullback", "title": "🧲 سيناريو ارتداد من دعم", "with": side(1),
                    "trigger": f"السعر ينزل لـ {_rng(s1, top)} ويقفل {candle} ارتداد فوقها",
                    "zone": (s1, entry), "entry": entry, "stop": s1 - 0.9 * atr, "t1": t1, "t2": t2})
        entry = s1 - 0.15 * atr
        t1, t2 = _targets(dn[1:], entry, atr, -1)
        out.append({"kind": "breakdown", "title": "🔻 سيناريو كسر هابط", "with": side(-1),
                    "trigger": f"إغلاق {candle} تحت {p(s1)}، وأي ارتداد يفشل تحتها",
                    "zone": (entry - 0.15 * atr, s1), "entry": entry, "stop": s1 + 0.9 * atr, "t1": t1, "t2": t2})
    for x in out:
        x["rr1"], x["rr2"] = _rr(x["entry"], x["stop"], x["t1"]), _rr(x["entry"], x["stop"], x["t2"])
    return out


def plan(d: dict) -> str:
    g = d["g"]
    c, atr = g["close"], g["ATR"]
    s, _ = bias(g)
    L = ["🎯 <b>الدهب · خطة الدخول والخروج (سيناريوهات بشروط)</b>", f"<i>{_when(g)}</i>", "",
         f"السعر {p(c)} · الميل العام {bias_text(s)} · الحركة المعتادة {atr:,.0f}$ في اليوم", ""]
    for fast, head in ((True, "⚡️ <b>سريع · في نفس اليوم (وقف وأهداف أقرب)</b>"),
                       (False, "📆 <b>سوينج · أيام (وقف وأهداف أبعد)</b>")):
        L += [head, ""] + quick(g, fast, all_=True)
    stop_d = 1.05 * (g["ATR|240"] if _n(g.get("ATR|240")) else atr)
    L += ["🚪 <b>قواعد الخروج</b>",
          "• عند المستهدف 1: اقفل نص الكمية وانقل الوقف لسعر الدخول، كده الصفقة بقت من غير مخاطرة.",
          "• السريع: اقفله قبل آخر اليوم، وماتحولوش لسوينج عشان خسران.",
          f"• السوينج: وقف متحرك 2.5×ATR اليومي من أعلى سعر بعد الدخول (حاليًا حوالي {2.5 * atr:,.0f}$)، "
          "ولو مفيش حركة لصالحك في 3–5 أيام، الخروج أحسن من الانتظار.",
          "• الوقف بيتحرك في اتجاه واحد بس: عمره ما يتوسع.",
          "• قبل بيانات أمريكا الكبيرة (التضخم CPI، الوظائف NFP، قرار الفيدرالي) الدهب ممكن يتحرك 1–2% في دقايق: "
          "قلل الحجم أو استنى.", "",
          "⚖️ <b>حجم الصفقة</b>",
          f"• المسافة للوقف في السيناريو السريع حوالي {stop_d:,.0f}$ للأونصة (السوينج أوسع، فالحجم أصغر).",
          f"• لو رأس مالك 10,000$ وبتخاطر بـ 1% (100$): الحجم = 100 ÷ {stop_d:,.0f} ≈ <b>{100 / stop_d:.2f} أونصة</b>.",
          "• القاعدة: المخاطرة في الصفقة الواحدة 1–2% من رأس المال بس، ومن غير رافعة كبيرة.", "",
          "🇪🇬 <b>لو بتشتري دهب فعلي (جرامات أو سبايك)</b>",
          "• المصنعية وفرق البيع والشرا بيكلفوا كام في المية، فالمضاربة اليومية في الدهب الفعلي غالبًا خسرانة.",
          "• المستويات دي تنفع لتوقيت الشرا على مراحل (مثلًا جزء عند كل منطقة دعم) مش لدخول وخروج سريع.", "",
          NOTE]
    return "\n".join(L)


def drivers(d: dict) -> str:
    g = d["g"]
    L = ["💲 <b>الدهب · الدولار والفضة</b>", f"<i>{_when(g)}</i>", ""]
    if "dxy" in d:
        x = d["dxy"]
        rel = ("الدولار نازل والدهب طالع: العلاقة العكسية المعتادة شغالة" if x["change"] < 0 < g["change"] else
               "الدولار طالع والدهب نازل: العلاقة العكسية المعتادة شغالة" if x["change"] > 0 > g["change"] else
               "الاتنين ماشيين في نفس الاتجاه النهارده: فيه عامل تاني أقوى من الدولار (طلب ملاذ آمن أو بيع جماعي)")
        L += [f"💵 <b>مؤشر الدولار DXY:</b> {x['close']:.2f} ({x['change']:+.2f}%) · شهر {pct(x.get('Perf.1M'))}",
              f"← {rel}", ""]
    else:
        L += ["💵 مؤشر الدولار: المصدرين مش متفقين دلوقتي، مش هعرضه.", ""]
    if "silver" in d:
        sv = d["silver"]
        ratio = g["close"] / sv["close"]
        L += [f"⚪️ <b>الفضة:</b> {sv['close']:.2f}$ ({sv['change']:+.2f}%)",
              f"⚖️ <b>نسبة الدهب للفضة:</b> {ratio:.1f} (يعني أونصة الدهب = {ratio:.0f} أونصة فضة)",
              "← النسبة العالية (فوق 80) تاريخيًا معناها الفضة رخيصة نسبيًا، والواطية (تحت 60) معناها غالية نسبيًا. "
              "ده مقياس نسبي مش إشارة.", ""]
    L += ["🧠 <b>إيه اللي بيحرك الدهب؟</b>",
          "• <b>الفايدة الحقيقية في أمريكا</b>: لما العائد بعد التضخم يقل، الدهب (اللي مالوش عائد) بيبقى أجذب.",
          "• <b>الدولار</b>: الدهب مسعّر بالدولار، فالدولار القوي غالبًا بيضغط عليه.",
          "• <b>الفيدرالي</b>: توقعات خفض الفايدة غالبًا بتدعم الدهب، والتشديد بيضغط عليه.",
          "• <b>البنوك المركزية</b>: مشترياتها الكبيرة من أهم مصادر الطلب في السنين الأخيرة.",
          "• <b>الخوف والتوترات</b>: الحروب والأزمات بتزود الطلب عليه كملاذ آمن.",
          "• <b>التضخم</b>: الناس بتلجأ له يحفظ قيمة فلوسها على المدى الطويل.",
          "• <b>في مصر</b>: سعر الجرام = السعر العالمي × سعر الدولار. يعني ممكن يطلع حتى لو الأونصة ثابتة، لو الجنيه ضعف.",
          "", NOTE]
    return "\n".join(L)


def egypt(d: dict | None) -> str:
    L = ["🇪🇬 <b>الدهب في مصر · دليل سريع</b>", ""]
    if d and "egp" in d:
        c, e = d["g"]["close"], d["egp"]
        g21 = c * e / OZ * 0.875
        L += [f"🧮 <b>المعادلة دلوقتي</b>: {p(c)}$ × {e:.2f} ÷ 31.1 × 0.875 = <b>{g21:,.0f} ج</b> لجرام 21 (خام)",
              f"• كل 10$ في الأونصة ≈ {10 * e / OZ * 0.875:,.1f} ج في جرام 21",
              f"• كل 1 ج في الدولار ≈ {c / OZ * 0.875:,.0f} ج في جرام 21", ""]
    L += ["📏 <b>العيارات</b>",
          "• 24 = دهب صافي 99.9% (السبايك) · 21 = 87.5% (الأشهر في مصر) · 18 = 75% (المشغولات الخفيفة)",
          "• الجنيه الدهب = 8 جرام عيار 21.", "",
          "💸 <b>إيه اللي بتدفعه فوق سعر الخام؟</b>",
          "• <b>المصنعية</b>: بتختلف حسب القطعة والمحل، والمشغولات أعلى بكتير من السبايك والجنيهات.",
          "• <b>الدمغة والضريبة</b> على المصنعية.",
          "• <b>فرق البيع والشرا</b>: المحل بيشتري منك بأقل من سعر البيع، وغالبًا مش بيرجعلك المصنعية.",
          "• عشان كده: للادخار، السبايك والجنيهات أوفر من المشغولات؛ والمشغولات للبس.", "",
          "📌 <b>نصايح عملية</b>",
          "• خد فاتورة فيها العيار والوزن والمصنعية منفصلة.",
          "• قارن سعر الجرام عند أكتر من محل، وقارنه بالمكافئ العالمي هنا عشان تعرف الفرق.",
          "• لو سعر الصاغة أعلى من المكافئ العالمي بفرق كبير، ده غالبًا توقعات لسعر الدولار أو طلب زيادة في السوق المحلي.",
          "• الشرا على مراحل بيقلل أثر إنك تشتري في قمة.",
          "• الدهب أداة حفظ قيمة على المدى الطويل، وممكن ينزل فترات طويلة. ماتحطش فيه فلوس محتاجها قريب.", "",
          NOTE]
    return "\n".join(L)


def learn() -> str:
    return "\n".join([
        "📚 <b>الدهب · قواعد وأخطاء شائعة</b>", "",
        "✅ <b>قواعد</b>",
        "1. حدد الوقف قبل ما تدخل، مش بعد ما تخسر.",
        "2. ماتخاطرش بأكتر من 1–2% من رأس مالك في صفقة واحدة.",
        "3. ادخل مع الاتجاه الأكبر (الأسبوعي واليومي) وخلي الـ4 ساعات للتوقيت بس.",
        "4. استنى إغلاق الشمعة، مش أول لمسة للمستوى.",
        "5. العائد لازم يبقى على الأقل ضعف المخاطرة عشان الصفقة تستاهل.",
        "6. خد جزء من الربح عند أول مستهدف، وانقل الوقف للدخول.",
        "7. اعرف مواعيد بيانات أمريكا (التضخم، الوظائف، الفيدرالي) واحسب حسابها.", "",
        "❌ <b>أخطاء بتخسّر الناس</b>",
        "1. تشتري بعد صعود كبير عشان «الكل بيشتري».",
        "2. تمسح الوقف أو توسعه لما السعر يقرب منه.",
        "3. تعوض الخسارة بصفقة أكبر.",
        "4. رافعة مالية عالية: حركة 1% عكسك ممكن تمسح الحساب.",
        "5. تضارب يومي في دهب فعلي وتدفع مصنعية كل مرة.",
        "6. تصدق حد بيقولك «الدهب هيوصل كذا أكيد». محدش يعرف.", "",
        "⏰ <b>توقيتات</b>",
        "• السوق العالمي شغال من الأحد بالليل لحد الجمعة بالليل بتوقيت القاهرة، وواقف السبت.",
        "• أنشط أوقاته: افتتاح لندن (حوالي 10 الصبح بتوقيت القاهرة) وافتتاح نيويورك (حوالي 3:30 العصر).", "",
        NOTE])


def news() -> str:
    from . import facebook as FB
    items = FB._get({"symbol": "TVC:GOLD"})
    cut = time.time() - 48 * 3600
    rx = re.compile(r"ذهب|الذهب|المعدن|المعادن|الفيدرالي|الفائدة|الدولار|التضخم|البنوك المركزية")
    got = [x for x in items if x.get("published", 0) >= cut and rx.search(x.get("title", ""))][:7]
    if not got:
        return "📰 مفيش أخبار دهب جديدة في آخر 48 ساعة من المصدر. جرب بعد شوية."
    L = ["📰 <b>أخبار الدهب · آخر 48 ساعة</b>", ""]
    for x in got:
        when = datetime.fromtimestamp(x["published"], TZ).strftime("%m-%d %H:%M")
        link = f"https://www.tradingview.com{x['storyPath']}" if x.get("storyPath") else ""
        title = escape(x["title"])
        item = f'<a href="{link}">{title}</a>' if link else title
        L.append(f"• {item} <i>({when})</i>")
    L += ["", "<i>الأخبار من TradingView. الخبر لوحده مش سبب كافي لصفقة.</i>"]
    return "\n".join(L)


def section(sec: str, pro: bool) -> str:
    """Text for a section. Non-Pro users get only FREE sections (caller shows the upsell)."""
    fresh = sec.endswith("!")
    sec = sec.rstrip("!")
    if sec == "learn":
        return learn()
    if sec == "news":
        return news()
    d = data(fresh)
    if sec == "egypt":
        return egypt(d)
    if not d:
        return NO_DATA
    if sec == "home":
        return home(d, pro)
    return {"tech": tech, "levels": levels_text, "plan": plan, "drivers": drivers}.get(sec, home)(d)


def is_ask(text: str) -> bool:
    return re.sub(r"[؟?!.\s]+$", "", text.strip().lower()) in WORDS


# ---------------- 📱 the owner's personal gold app (served by the live service at /gold) ----------------

def _votes(g: dict) -> list[dict]:
    """Every indicator's vote on 3 timeframes: {"tf", "name", "v": +1/-1/0, "txt"}."""
    out = []
    for tf, suf in TF.items():
        c = g.get("close" + suf)
        if not _n(c):
            continue
        add = lambda name, v, txt: out.append({"tf": TF_NAME[tf], "name": name, "v": v, "txt": txt})  # noqa: E731
        for k in (20, 50, 200):
            e = g.get(f"EMA{k}{suf}")
            if _n(e):
                add(f"متوسط {k}", 1 if c > e else -1, f"{'فوق' if c > e else 'تحت'} {p(e)}")
        m, sg = g.get("MACD.macd" + suf), g.get("MACD.signal" + suf)
        if _n(m) and _n(sg):
            add("MACD", 1 if m > sg else -1, "فوق الإشارة" if m > sg else "تحت الإشارة")
        rsi = g.get("RSI" + suf)
        if _n(rsi):
            add("RSI", 1 if rsi > 55 else -1 if rsi < 45 else 0, f"{rsi:.0f}")
        adx, dp, dm = g.get("ADX" + suf), g.get("ADX+DI" + suf), g.get("ADX-DI" + suf)
        if _n(adx) and _n(dp) and _n(dm):
            add("ADX", (1 if dp > dm else -1) if adx >= 20 else 0, f"{adx:.0f} {'مشترين' if dp > dm else 'بايعين'}")
        k = g.get("Stoch.K" + suf)
        if _n(k):
            add("ستوكاستك", -1 if k >= 80 else 1 if k <= 20 else 0, f"{k:.0f}")
    return out


def alerts(g: dict) -> list[dict]:
    """The strongest signals right now, strongest first: {"dir": +1/-1, "power": 1-3, "txt"}."""
    out = []
    c = g["close"]
    for tf, suf in TF.items():
        n = TF_NAME[tf]
        rsi, up, lo = g.get("RSI" + suf), g.get("BB.upper" + suf), g.get("BB.lower" + suf)
        if _n(rsi) and rsi >= 70:
            out.append({"dir": -1, "power": 2 if tf != "4h" else 1, "txt": f"تشبع شرائي على {n} (RSI {rsi:.0f}): الصعود سخن، احتمال تهدئة"})
        if _n(rsi) and rsi <= 30:
            out.append({"dir": 1, "power": 2 if tf != "4h" else 1, "txt": f"تشبع بيعي على {n} (RSI {rsi:.0f}): النزول سخن، احتمال ارتداد"})
        if _n(up) and c > up:
            out.append({"dir": 1, "power": 1, "txt": f"السعر فوق حد بولنجر العلوي على {n}: زخم صعود قوي بس ممتد"})
        if _n(lo) and c < lo:
            out.append({"dir": -1, "power": 1, "txt": f"السعر تحت حد بولنجر السفلي على {n}: زخم هبوط قوي بس ممتد"})
        adx, dp, dm = g.get("ADX" + suf), g.get("ADX+DI" + suf), g.get("ADX-DI" + suf)
        if _n(adx) and adx >= 25 and _n(dp) and _n(dm):
            d = 1 if dp > dm else -1
            out.append({"dir": d, "power": 2 if tf != "4h" else 1,
                        "txt": f"ترند قوي على {n} (ADX {adx:.0f}) لصالح {'المشترين' if d > 0 else 'البايعين'}"})
    dirs = []
    for suf in TF.values():
        c2, e50, m, sg = g.get("close" + suf), g.get("EMA50" + suf), g.get("MACD.macd" + suf), g.get("MACD.signal" + suf)
        if _n(c2) and _n(e50) and _n(m) and _n(sg):
            dirs.append(1 if c2 > e50 and m > sg else -1 if c2 < e50 and m < sg else 0)
    if len(dirs) == 3 and abs(sum(dirs)) == 3:
        out.append({"dir": dirs[0], "power": 3,
                    "txt": f"التلات فريمات متفقين على {'الصعود' if dirs[0] > 0 else 'الهبوط'}: أقوى إشارة اتجاه"})
    up_z, dn_z = zones(g)
    atr = g["ATR"]
    if dn_z and c - dn_z[0]["hi"] <= 0.4 * atr and len(dn_z[0]["names"]) >= 2:
        out.append({"dir": 1, "power": 2, "txt": f"السعر قريب من دعم قوي {_rng(dn_z[0]['lo'], dn_z[0]['hi'])}"})
    if up_z and up_z[0]["lo"] - c <= 0.4 * atr and len(up_z[0]["names"]) >= 2:
        out.append({"dir": -1, "power": 2, "txt": f"السعر قريب من مقاومة قوية {_rng(up_z[0]['lo'], up_z[0]['hi'])}"})
    return sorted(out, key=lambda x: -x["power"])


def _trade(x: dict, fast: bool) -> dict:
    buy = x["kind"] in ("breakout", "pullback")
    return {"kind": x["kind"], "side": "شراء" if buy else "بيع", "dir": 1 if buy else -1, "title": x["title"], "mode": "سريع" if fast else "سوينج",
            "with": x["with"], "when": x["trigger"], "zone": [round(min(x["zone"]), 2), round(max(x["zone"]), 2)],
            "entry": round(x["entry"], 2), "stop": round(x["stop"], 2), "t1": round(x["t1"], 2), "t2": round(x["t2"], 2),
            "rr1": round(x["rr1"], 2), "rr2": round(x["rr2"], 2),
            "risk": round(abs(x["entry"] - x["stop"]), 2), "gain1": round(abs(x["t1"] - x["entry"]), 2)}


def app_data(d: dict) -> dict:
    """Everything the personal app shows, as JSON."""
    g = d["g"]
    c = g["close"]
    s, _ = bias(g)
    trades = [_trade(x, f) for f in (True, False) for x in scenarios(g, f)]
    ok = [t for t in trades if t["rr1"] >= 1]
    best = max(ok, key=lambda t: (t["with"], t["mode"] == "سريع", t["rr1"])) if ok else None
    up_z, dn_z = zones(g)
    z = lambda zz: [{"lo": round(x["lo"], 2), "hi": round(x["hi"], 2), "names": x["names"], "strong": len(x["names"]) >= 2,
                     "pct": round((x["mid"] / c - 1) * 100, 2)} for x in zz[:6]]  # noqa: E731
    out = {"price": c, "tvc": d["tvc"], "change": g["change"], "open": g.get("open"), "high": g["high"], "low": g["low"],
           "atr": g["ATR"], "atr4": g.get("ATR|240"), "bias": s, "bias_txt": bias_text(s),
           "perf": {k: g.get(v) for k, v in (("أسبوع", "Perf.W"), ("شهر", "Perf.1M"), ("3 شهور", "Perf.3M"),
                                              ("السنة", "Perf.YTD"), ("12 شهر", "Perf.Y"))},
           "ath": g.get("High.All"), "best": best, "trades": trades, "alerts": alerts(g), "votes": _votes(g),
           "up": z(up_z), "down": z(dn_z), "time": datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S"),
           "closed": "قافل" in _when(g)}
    if "egp" in d:
        e = d["egp"]
        out["egp"] = {"usd": e, **{k: round(c * e / OZ * f) for k, f in KARATS}, "pound": round(c * e / OZ * 0.875 * 8)}
    if "dxy" in d:
        out["dxy"] = {"close": d["dxy"]["close"], "change": d["dxy"]["change"]}
    if "silver" in d:
        out["silver"] = {"close": d["silver"]["close"], "change": d["silver"]["change"], "ratio": c / d["silver"]["close"]}
    return out
