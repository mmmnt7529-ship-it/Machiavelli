"""⏰ Market hours for the owner's app (owner 2026-12-25: «حاجات أدق شويه مميزات اخري»).

- session(): which big markets are open now (Tokyo / London / New York, their own local hours, DST included).
- hours_profile(bars): from the last ~60 days of hourly candles, the average move (high − low) of each Cairo hour,
  so the page can say «this hour usually moves X$: quiet / normal / active». Facts from history, not a forecast.
"""
from __future__ import annotations

import time
from datetime import datetime
from zoneinfo import ZoneInfo

CAI = ZoneInfo("Africa/Cairo")
MARKETS = (("طوكيو", "Asia/Tokyo", 9, 18), ("لندن", "Europe/London", 8, 17), ("نيويورك", "America/New_York", 8, 17))


def session(now: datetime | None = None, crypto: bool = False) -> dict:
    now = now or datetime.now(CAI)
    open_ = [n for n, tz, a, b in MARKETS if a <= now.astimezone(ZoneInfo(tz)).hour < b
             and now.astimezone(ZoneInfo(tz)).weekday() < 5]
    if "لندن" in open_ and "نيويورك" in open_:
        txt = "لندن ونيويورك فاتحين مع بعض: أكتر وقت فيه حركة وسيولة"
    elif "نيويورك" in open_:
        txt = "نيويورك فاتحة: حركة قوية، وأخبار أمريكا بتنزل في الوقت ده"
    elif "لندن" in open_:
        txt = "لندن فاتحة: الحركة بتبدأ تزيد"
    elif "طوكيو" in open_:
        txt = "آسيا بس: الحركة غالبًا أهدى"
    else:
        txt = "الأسواق الكبيرة مقفولة: حركة ضعيفة وسبريد ممكن يوسع"
    if now.weekday() >= 5 and not crypto:
        txt = "ويك إند: الدهب مقفول" if now.weekday() == 5 else txt
    return {"open": open_, "txt": txt, "hour": now.hour}


def hours_profile(bars: list[dict], days: int = 60) -> dict | None:
    """Average range per Cairo hour over the last `days` days (closed bars only)."""
    cut = time.time() - days * 86400
    by: dict[int, list[float]] = {}
    for b in bars:
        if b["t"] < cut or b["t"] + 3600 > time.time():
            continue
        h = datetime.fromtimestamp(b["t"], CAI).hour
        by.setdefault(h, []).append(b["h"] - b["l"])
    if len(by) < 12:
        return None
    avg = {h: sum(v) / len(v) for h, v in by.items() if len(v) >= 10}
    if not avg:
        return None
    mean = sum(avg.values()) / len(avg)
    hours = [{"h": h, "avg": round(a, 2), "rel": round(a / mean, 2)} for h, a in sorted(avg.items())]
    now_h = datetime.now(CAI).hour
    cur = next((x for x in hours if x["h"] == now_h), None)
    best = sorted(hours, key=lambda x: -x["avg"])[:3]
    return {"hours": hours, "mean": round(mean, 2), "now": cur,
            "now_txt": None if not cur else ("ساعة نشيطة عادةً" if cur["rel"] >= 1.25 else
                                             "ساعة هادية عادةً" if cur["rel"] <= 0.75 else "ساعة عادية"),
            "best": [x["h"] for x in best]}


# 📅 Big US news (TradingView's economic calendar, importance «high»). One source: an event schedule, labelled so.
CAL_AR = {
    "Non Farm Payrolls": "الوظايف الأمريكية (NFP)", "Unemployment Rate": "نسبة البطالة",
    "Inflation Rate YoY": "التضخم السنوي (CPI)", "Inflation Rate MoM": "التضخم الشهري (CPI)",
    "Core Inflation Rate YoY": "التضخم الأساسي السنوي", "Core Inflation Rate MoM": "التضخم الأساسي الشهري",
    "Fed Interest Rate Decision": "قرار الفايدة الأمريكية", "FOMC Minutes": "محضر الفيدرالي",
    "Fed Press Conference": "مؤتمر رئيس الفيدرالي", "Core PCE Price Index MoM": "مؤشر الأسعار المفضل للفيدرالي (PCE)",
    "Core PCE Price Index YoY": "PCE الأساسي السنوي", "GDP Growth Rate QoQ": "نمو الاقتصاد (GDP)",
    "GDP Growth Rate QoQ Adv": "نمو الاقتصاد (GDP) أولي", "GDP Growth Rate QoQ Final": "نمو الاقتصاد (GDP) نهائي",
    "Retail Sales MoM": "مبيعات التجزئة", "ISM Manufacturing PMI": "مؤشر المصانع ISM", "ISM Services PMI": "مؤشر الخدمات ISM",
    "JOLTs Job Openings": "الوظايف الشاغرة JOLTs", "Initial Jobless Claims": "طلبات إعانة البطالة",
    "PPI MoM": "أسعار المنتجين PPI", "Michigan Consumer Sentiment Prel": "ثقة المستهلك (ميشيغان)",
    "Durable Goods Orders MoM": "طلبيات السلع المعمرة", "Personal Spending MoM": "إنفاق الأفراد",
    "Personal Income MoM": "دخل الأفراد", "ADP Employment Change": "وظايف القطاع الخاص ADP",
}


def calendar(days: int = 14) -> list[dict] | None:
    import requests
    from datetime import timedelta, timezone
    now = datetime.now(timezone.utc)
    try:
        r = requests.get("https://economic-calendar.tradingview.com/events", timeout=15,
                         params={"from": (now - timedelta(hours=12)).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                                 "to": (now + timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%S.000Z"), "countries": "US"},
                         headers={"Origin": "https://www.tradingview.com"})
        r.raise_for_status()
        ev = r.json().get("result") or []
    except Exception:
        return None
    out = []
    for x in ev:
        if (x.get("importance") or 0) < 1 or not x.get("date"):
            continue
        t = datetime.fromisoformat(x["date"].replace("Z", "+00:00")).timestamp()
        out.append({"id": x.get("id"), "t": t, "title": x.get("title"), "ar": CAL_AR.get(x.get("title"), x.get("title")),
                    "actual": x.get("actual"), "forecast": x.get("forecast"), "previous": x.get("previous"),
                    "unit": x.get("unit") or ""})
    out.sort(key=lambda e: e["t"])
    return out
