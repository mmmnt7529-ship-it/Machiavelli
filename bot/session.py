"""🚦 Live session status: is today's session calm or dangerous, what is happening, what to do.

Numbers:
- EGX30 and the leaders come from the usual pipeline (Yahoo + TradingView reconciled, today's bar only).
- Market breadth and turnover come from TradingView's whole-market scan, fetched twice; only rows whose
  bar is today's session count, and the two fetches must agree. If anything is off, nothing is posted.
"""
from __future__ import annotations

import logging
import time
from datetime import datetime
from html import escape

from .market import (STOPPED, INDEX, ALL_NAMES, analyze, _fetch, cairo_today, confirmed, fresh,
                     with_live, _bar_day, TV_URL, TV_INDEX_URL, MIN_TRADED_EGP, tv_bars)
from .symbols import px, display

log = logging.getLogger(__name__)

SLOTS = ("10:20", "11:00", "12:00", "13:00", "14:00")   # group posts
PRIVATE_SLOTS = ("10:20", "12:00", "14:00")              # also to subscribers in the bot

LEVELS = {
    "red": ("🔴", "جلسة خطر"),
    "orange": ("🟠", "ضغط بيع واضح"),
    "yellow": ("🟡", "جلسة حذرة"),
    "green": ("🟢", "جلسة هادية / إيجابية"),
}

ADVICE = {
    "red": ["ماتشتريش بكل الفلوس النهارده — لو هتدخل يبقى جزء صغير وبعد ما السوق يثبت",
            "اللي ماسك سهم كسر وقف الخسارة بتاعه: التزم بالوقف، متستناش «يرجع»",
            "متحاولش تلقط السكينة وهي نازلة: استنى ارتداد حقيقي من القاع بسيولة",
            "أجّل قرارات الشراء الكبيرة لآخر نص ساعة أو لبكرة"],
    "orange": ["خفف المخاطرة: متفتحش صفقات جديدة كتير مرة واحدة",
               "الأسهم اللي نازلة بحجم كبير ابعد عنها لحد ما تهدى",
               "لو عندك ربح في سهم، تأمين جزء منه مش غلط في يوم زي ده"],
    "yellow": ["السوق متردد: ادخل بس في أسهم قوية وعليها سيولة، وبكميات صغيرة",
               "استنى تأكيد (اختراق بحجم) قبل ما تزوّد",
               "حط وقف خسارة لأي صفقة جديدة"],
    "green": ["الجو العام كويس، بس متطاردش سهم طلع كتير في وقت قصير",
              "الأحسن الدخول على تهدئة (رجوع بسيط) مش على أعلى سعر",
              "حتى في يوم أخضر: وقف الخسارة إجباري"],
}


def index_ok(yidx: dict, bars: list, stats: dict, day: str | None = None) -> bool:
    """Is TradingView's EGX30 trustworthy right now?
    1) Yahoo's ^CASE30, when Yahoo serves it, equals one of TradingView's last three closes; or
    2) Yahoo stopped serving the index (production, Dec 2026): then TradingView's feed must be proven by the
       stocks — at least half of the main stocks reconciled with Yahoo for that session."""
    from .market import WATCHLIST
    if yidx.get("last") and yidx.get("date"):
        yd = datetime.strptime(yidx["date"], "%Y-%m-%d")
        return any(abs((datetime.strptime(x["day"], "%Y-%m-%d") - yd).days) <= 1
                   and abs(x["Close"] - yidx["last"]) <= 0.005 * yidx["last"] for x in bars)
    day = day or cairo_today()
    main = [s for s in WATCHLIST if s in stats]
    good = [s for s in main if stats[s].get("reconciled") and stats[s]["date"] == day]
    if main and len(good) >= 0.5 * len(main):
        return True
    # before the open the stocks' last session is a finished one: Yahoo must match TradingView there
    return False


def _scan() -> dict | None:
    """Whole-market TradingView scan: breadth and turnover for today's session, or None."""
    import requests
    cols = ["name", "close", "change", "volume", "Value.Traded", "time"]
    try:
        r = requests.post(TV_URL, timeout=20, json={"columns": cols, "range": [0, 2000]})
        r.raise_for_status()
        rows = [x for x in r.json().get("data", []) if x["d"][0] not in STOPPED]
        r = requests.post(TV_INDEX_URL, timeout=20, json={
            "symbols": {"tickers": ["EGX:EGX30"]}, "columns": ["close", "change", "open", "high", "low", "time"]})
        r.raise_for_status()
        idx = r.json()["data"][0]["d"]
    except Exception:
        log.exception("session status: TradingView scan failed")
        return None
    today = cairo_today()
    up = down = flat = 0
    value = 0.0
    movers = []
    for row in rows:
        name, close, chg, vol, traded, ts = row["d"]
        if _bar_day(ts) != today or not close or chg is None or not vol:
            continue
        if chg > 0.05:
            up += 1
        elif chg < -0.05:
            down += 1
        else:
            flat += 1
        value += float(traded or 0)
        movers.append((str(name).upper(), float(traded or 0)))
    close, chg, op, hi, lo, ts = idx
    if _bar_day(ts) != today or not close:
        return None
    movers.sort(key=lambda t: -t[1])
    return {"up": up, "down": down, "flat": flat, "value": value, "top_value": movers[:3],
            "idx": float(close), "idx_pct": float(chg), "open": float(op or close),
            "high": float(hi or close), "low": float(lo or close)}


def _agree(a: dict, b: dict) -> bool:
    """Two scans a few seconds apart: same picture (the market moves, so allow a little)."""
    n = max(a["up"] + a["down"], 1)
    return (abs(a["idx"] - b["idx"]) <= 0.003 * a["idx"]
            and abs(a["idx_pct"] - b["idx_pct"]) <= 0.3
            and abs((a["up"] - b["up"])) + abs(a["down"] - b["down"]) <= max(6, 0.05 * n))


def level(pct: float, down_share: float, pos: float) -> tuple[str, list[str]]:
    """Danger level from the index move, how many stocks are falling, and where the index sits in
    today's range (0 = at the low, 1 = at the high). Returns (level, reasons)."""
    score, why = 0, []
    if pct <= -2:
        score += 3; why.append(f"المؤشر الرئيسي نازل {pct:.2f}% — نزول قوي")
    elif pct <= -1:
        score += 2; why.append(f"المؤشر الرئيسي نازل {pct:.2f}%")
    elif pct <= -0.4:
        score += 1; why.append(f"المؤشر نازل {pct:.2f}%")
    elif pct >= 0.5:
        score -= 1; why.append(f"المؤشر طالع {pct:+.2f}%")
    if down_share >= 0.8:
        score += 2; why.append(f"{down_share * 100:.0f}% من الأسهم نازلة — بيع على نطاق واسع")
    elif down_share >= 0.65:
        score += 1; why.append(f"أغلب الأسهم نازلة ({down_share * 100:.0f}%)")
    elif down_share <= 0.4:
        score -= 1; why.append(f"الأسهم الصاعدة أكتر ({(1 - down_share) * 100:.0f}%)")
    if pct < 0 and pos <= 0.15:
        score += 1; why.append("المؤشر قريب من أقل سعر في اليوم — لسه مفيش ارتداد")
    elif pct < 0 and pos >= 0.6:
        score -= 1; why.append("فيه محاولة ارتداد من قاع اليوم")
    elif pct > 0 and pos >= 0.8:
        score -= 1; why.append("المؤشر قريب من أعلى سعر في اليوم")
    lv = "red" if score >= 5 else "orange" if score >= 3 else "yellow" if score >= 1 else "green"
    return lv, why


def build_status(hm: str) -> tuple[str, str]:
    """(text, level) for the session status post, or ("", "") when the numbers aren't confirmed."""
    a = _scan()
    time.sleep(3)
    b = _scan()
    if not a or not b or not _agree(a, b):
        log.warning("session status: TradingView scans missing or disagree")
        return "", ""
    try:
        raw = analyze(*_fetch())
        yidx = dict(raw.get(INDEX) or {})
        stats = fresh(with_live(raw, [INDEX] + list(ALL_NAMES)), live=True)
    except Exception:
        log.exception("session status: market data fetch failed")
        return "", ""
    cache: dict = {}
    stats.pop(INDEX, None)
    # EGX30: Yahoo's index often lags several sessions. It confirms TradingView's series when its last
    # close equals one of TradingView's last three daily closes (date within a day, price within 0.5%).
    bars = tv_bars().get(INDEX, [])
    ok = index_ok(yidx, bars, stats)
    if not ok or not bars or bars[-1]["day"] != cairo_today() or abs(bars[-1]["Close"] - b["idx"]) > 0.005 * b["idx"]:
        log.warning("session status: EGX30 not confirmed (Yahoo %s %s · TradingView %s)", yidx.get("date"),
                    yidx.get("last"), [(x["day"], x["Close"]) for x in bars])
        return "", ""
    idx = {"last": b["idx"], "pct": b["idx_pct"]}
    n = b["up"] + b["down"]
    if n < 50:
        return "", ""
    pct = idx["pct"]
    rng = b["high"] - b["low"]
    pos = (b["idx"] - b["low"]) / rng if rng > 0 else 0.5
    down_share = b["down"] / n
    lv, why = level(pct, down_share, pos)
    icon, name = LEVELS[lv]

    liquid = {s: r for s, r in stats.items() if r["traded"] >= MIN_TRADED_EGP}
    ranked = sorted(liquid.items(), key=lambda kv: kv[1]["pct"], reverse=True)
    from .market import tv_live_ok
    top = [s for s in confirmed(liquid, [s for s, r in ranked if r["pct"] > 0], 5, cache)
           if tv_live_ok(s, liquid[s]["last"], liquid[s]["pct"])][:3]
    low = [s for s in confirmed(liquid, [s for s, r in ranked[::-1] if r["pct"] < 0], 5, cache)
           if tv_live_ok(s, liquid[s]["last"], liquid[s]["pct"])][:3]
    log.info("session status leaders: %s / %s", top, low)

    def row(s):
        r = liquid[s]
        return f"{'🟢' if r['pct'] > 0 else '🔴'} <b>{s}</b> {escape(display(s))} {px(r['last'])} ({r['pct']:+.2f}%)"

    lines = [f"🚦 <b>حالة الجلسة دلوقتي: {icon} {name}</b>",
             f"<i>{cairo_today()} · الساعة {hm} · أسعار متأخرة حوالي 15 دقيقة</i>", "",
             "<b>📊 الأرقام:</b>",
             f"EGX30: {b['idx']:,.1f} نقطة ({pct:+.2f}%)",
             f"مدى اليوم: أقل {b['low']:,.0f} · أعلى {b['high']:,.0f} · فتح {b['open']:,.0f}",
             f"⚖️ 🟢 {b['up']} سهم طالع · 🔴 {b['down']} نازل · ⚪ {b['flat']} ثابت",
             f"💰 قيمة التداول لحد دلوقتي حوالي {b['value'] / 1e9:.2f} مليار ج"]
    if b["value"] > 0 and b["top_value"]:
        s, v = b["top_value"][0]
        share = v / b["value"] * 100
        if share >= 15:
            lines.append(f"⚠️ {s} لوحده {share:.0f}% من تداول السوق — السيولة متركزة في سهم واحد")
    lines += ["", "<b>🔎 إيه اللي بيحصل؟</b>"] + [f"• {w}" for w in why]
    if top:
        lines += ["", "🚀 <b>الأقوى دلوقتي:</b>"] + [row(s) for s in top]
    if low:
        lines += ["", "📉 <b>الأضعف دلوقتي:</b>"] + [row(s) for s in low]
    lines += ["", "<b>🧠 نعمل إيه؟</b>"] + [f"• {t}" for t in ADVICE[lv]]
    lines += ["", "<i>الأرقام متراجعة من مصدرين قبل النشر. ده تقييم آلي لحالة السوق، مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines), lv


# ---------------- ☀️ daily morning message (before the session) ----------------

MORNING_TIME = "09:45"
WEEKDAYS_AR = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]


def _last_session() -> dict | None:
    """The last finished session from TradingView: EGX30 bar + breadth + movers, or None."""
    import requests
    cols = ["name", "close", "change", "volume", "Value.Traded", "time"]
    try:
        r = requests.post(TV_URL, timeout=20, json={"columns": cols, "range": [0, 2000]})
        r.raise_for_status()
        rows = [x for x in r.json().get("data", []) if x["d"][0] not in STOPPED]
        r = requests.post(TV_INDEX_URL, timeout=20, json={"symbols": {"tickers": ["EGX:EGX30"]},
                          "columns": ["close", "change", "open", "high", "low", "time"]})
        r.raise_for_status()
        c, chg, o, h, l, ts = r.json()["data"][0]["d"]
    except Exception:
        log.exception("morning: TradingView fetch failed")
        return None
    day = _bar_day(ts)
    if not day or day >= cairo_today() or not c:
        return None   # only a finished session (before the open TradingView still shows it)
    up = down = 0
    movers = []
    for row in rows:
        name, close, pct, vol, traded, t = row["d"]
        if _bar_day(t) != day or not close or pct is None or not vol:
            continue
        up += pct > 0.05
        down += pct < -0.05
        if (traded or 0) >= 5_000_000:
            movers.append((float(pct), str(name).upper(), float(close)))
    movers.sort()
    return {"day": day, "close": float(c), "pct": float(chg), "open": float(o or c), "high": float(h or c),
            "low": float(l or c), "up": up, "down": down, "top": movers[::-1][:3], "low3": movers[:3]}


def build_morning() -> str:
    """Morning message on the last finished session: two TradingView fetches must be identical and
    EGX30's close must match Yahoo (its last close or TradingView's last closes). Else ""."""
    a = _last_session()
    time.sleep(3)
    b = _last_session()
    if not a or not b or a["day"] != b["day"] or abs(a["close"] - b["close"]) > 0.001 * a["close"]:
        log.warning("morning: TradingView fetches missing or different")
        return ""
    try:
        y = dict(analyze(*_fetch()).get(INDEX) or {})
    except Exception:
        log.exception("morning: Yahoo fetch failed")
        return ""
    bars = tv_bars().get(INDEX, [])
    try:
        from .market import reconcile, tv_snapshot
        stocks = reconcile(analyze(*_fetch()), tv_snapshot(), b["day"])  # the finished session, both sources
    except Exception:
        log.exception("morning: stock check failed")
        stocks = {}
    ok = index_ok(y, bars, stocks, day=b["day"])
    if not ok or not bars or abs(bars[-1]["Close"] - b["close"]) > 0.001 * b["close"]:
        log.warning("morning: EGX30 not confirmed (Yahoo %s %s)", y.get("date"), y.get("last"))
        return ""
    H, L, C = b["high"], b["low"], b["close"]
    P = (H + L + C) / 3            # classic pivot levels from the last session
    R1, S1 = 2 * P - L, 2 * P - H
    R2, S2 = P + (H - L), P - (H - L)
    n = b["up"] + b["down"]
    down_share = b["down"] / n if n else 0.5
    pos = (C - L) / (H - L) if H > L else 0.5
    if b["pct"] <= -1 and pos <= 0.2:
        tone = "إقفال ضعيف على القاع — الحذر أول الجلسة، ومتستعجلش في الشراء"
    elif b["pct"] >= 1 and pos >= 0.8:
        tone = "إقفال قوي على القمة — فيه زخم، بس متطاردش أي سهم فاتح عالي"
    elif down_share >= 0.65:
        tone = "أغلب الأسهم قفلت نازلة — خليك انتقائي ودخول بكميات صغيرة"
    elif down_share <= 0.4:
        tone = "أغلب الأسهم قفلت طالعة — الجو إيجابي، والدخول الأحسن على التهدئة"
    else:
        tone = "السوق متوازن — استنى أول نص ساعة لحد ما الاتجاه يبان"
    d = datetime.strptime(b["day"], "%Y-%m-%d")
    t = datetime.strptime(cairo_today(), "%Y-%m-%d")
    lines = [f"☀️ <b>صباح الخير — ميكافيلي البورصة</b>",
             f"<i>{WEEKDAYS_AR[t.weekday()]} {t.day}/{t.month} · قبل فتح الجلسة</i>", "",
             f"<b>📌 إقفال آخر جلسة ({WEEKDAYS_AR[d.weekday()]} {d.day}/{d.month})</b>",
             f"📊 EGX30 قفل {C:,.1f} {'🟢' if b['pct'] > 0 else '🔴'} {b['pct']:+.2f}%",
             f"📏 مدى اليوم: أقل {L:,.0f} · أعلى {H:,.0f}",
             f"⚖️ {b['up']} سهم طالع مقابل {b['down']} نازل"]
    if b["top"]:
        lines.append("🚀 الأقوى: " + " · ".join(f"{s} {p:+.1f}%" for p, s, _ in b["top"]))
    if b["low3"]:
        lines.append("🔻 الأضعف: " + " · ".join(f"{s} {p:+.1f}%" for p, s, _ in b["low3"]))
    lines += ["", "<b>🗺 خريطة النهارده لـ EGX30</b>",
              f"🔹 {P:,.0f} = النقطة الفاصلة",
              f"🟢 فوقها: مقاومة {R1:,.0f} ثم {R2:,.0f}",
              f"🔴 تحتها: دعم {S1:,.0f} ثم {S2:,.0f}",
              "", f"🧠 {tone}",
              "• حط وقف خسارة لكل صفقة، ومتدخلش بكل الفلوس مرة واحدة",
              "", "📲 البوت هيبلغك لايف بالأسهم اللي بتطلع وبتنزل، وبحالة الجلسة أول بأول",
              "<i>المستويات محسوبة من أعلى وأقل وإقفال آخر جلسة (Pivot). الأرقام من مصدرين. "
              "مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines)
