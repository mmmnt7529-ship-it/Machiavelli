"""Stocks Yahoo doesn't carry (e.g. FCMD / Future Care): numbers from TradingView only — owner's
decision (2026-12-16). Still checked: two separate TradingView fetches must agree (within 1%), the bar
date is shown, and the card says plainly that it is ONE source. Never used for group alerts or records."""
from __future__ import annotations

import logging
import time

log = logging.getLogger(__name__)

COLS = ["description", "close", "change", "open", "high", "low", "volume", "time", "RSI", "SMA50", "SMA200",
        "price_52_week_high", "price_52_week_low", "High.1M", "Low.1M", "average_volume_30d_calc"]


def _fetch(sym: str) -> dict | None:
    import requests
    from .market import STOPPED, TV_URL
    if sym.upper() in STOPPED:
        return None
    try:
        r = requests.post(TV_URL, timeout=15, json={"symbols": {"tickers": [f"EGX:{sym}"]}, "columns": COLS})
        r.raise_for_status()
        rows = r.json().get("data", [])
        return dict(zip(COLS, rows[0]["d"])) if rows else None
    except Exception:
        log.warning("TradingView fetch failed for %s", sym)
        return None


def quote(sym: str) -> dict | None:
    """TradingView row confirmed by a second, separate fetch, or None."""
    a = _fetch(sym)
    if not a or not a.get("close"):
        return None
    time.sleep(2)
    b = _fetch(sym)
    if not b or not b.get("close") or abs(a["close"] - b["close"]) > 0.01 * a["close"]:
        return None
    from .market import _bar_day
    b["day"] = _bar_day(b.get("time"))
    return b


def card(sym: str, code: str, name: str, why: str = "Yahoo مش مدي بيانات سليمة للسهم ده", leap: bool = False) -> str | None:
    """leap: the share itself changed (split, rights) lately → the day's own numbers only, no averages across the change."""
    from html import escape
    from .symbols import px
    q = quote(sym)
    if not q:
        return None
    chg = q.get("change") or 0.0
    odd = abs(chg) > 21                    # no EGX session allows it: the share itself changed today, it isn't a loss or a gain
    leap = leap or odd
    icon = "🟢" if chg > 0 else "🔴" if chg < 0 else "⚪"
    lines = [f"♟️ <b>{escape(name)} ({code})</b>  🗓 {q['day']}",
             f"💵 <b>{px(q['close'])}</b> ج.م" + ("" if odd else f"  {icon} {chg:+.2f}%")]
    if odd:
        lines.append("🔀 السعر اتعدل النهارده بشكل أكبر من حدود الجلسة، غالبًا بسبب حق اكتتاب أو تجزئة أو أسهم مجانية. مقارنته بسعر امبارح مش مكسب ولا خسارة.")
    if q.get("low") and q.get("high"):
        lines.append(f"📏 مدى اليوم: {px(q['low'])} – {px(q['high'])}" + (f" · فتح {px(q['open'])}" if q.get("open") else ""))
    if q.get("volume") and q.get("average_volume_30d_calc"):
        r = q["volume"] / q["average_volume_30d_calc"]
        word = "أعلى من العادي" if r >= 1.3 else "عادي" if r >= 0.8 else "أقل من العادي"
        lines.append(f"📊 الحجم {q['volume']:,.0f} سهم — {word} (×{r:.1f} من متوسط 30 يوم)")
    if leap:
        q = {k: v for k, v in q.items() if k not in ("SMA50", "SMA200", "RSI", "Low.1M", "High.1M", "price_52_week_low", "price_52_week_high")}
    trend = []
    if q.get("SMA50"):
        trend.append(("فوق" if q["close"] > q["SMA50"] else "تحت") + f" متوسط 50 يوم ({px(q['SMA50'])})")
    if q.get("SMA200"):
        trend.append(("فوق" if q["close"] > q["SMA200"] else "تحت") + f" متوسط 200 يوم ({px(q['SMA200'])})")
    if trend:
        lines.append("📈 " + " · ".join(trend))
    if q.get("RSI"):
        rsi = q["RSI"]
        note = " — تشبع شراء، خلي بالك" if rsi >= 70 else " — تشبع بيع" if rsi <= 30 else ""
        lines.append(f"⚡ RSI: {rsi:.0f}{note}")
    if q.get("Low.1M") and q.get("High.1M"):
        lines.append(f"🧱 دعم شهر: {px(q['Low.1M'])} · مقاومة شهر: {px(q['High.1M'])}")
    if q.get("price_52_week_low") and q.get("price_52_week_high"):
        lines.append(f"📅 مدى سنة: {px(q['price_52_week_low'])} – {px(q['price_52_week_high'])}")
    lines += ["", "ℹ️ <i>الأرقام دي من TradingView بس، لأن " + why + ". اتأكدنا إن قراءتين منفصلتين "
              "اتطابقوا، بس ده مصدر واحد، فراجع السعر عند السمسار قبل أي قرار. مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines)


def data_line(sym: str, code: str) -> str:
    """Numbers for Mika's AI block, labelled as one source."""
    from .symbols import px
    q = quote(sym)
    if not q:
        return ""
    return (f"سهم {code} (من TradingView بس، Yahoo مش مدي بياناته) بتاريخ {q['day']}: آخر سعر {px(q['close'])} جنيه، "
            + (f"التغير اليومي {(q.get('change') or 0):+.2f}%." if abs(q.get("change") or 0) <= 21 else "وسعره اتعدل النهارده بسبب تغيير في السهم نفسه، فمفيش نسبة تغير تتقال."))
