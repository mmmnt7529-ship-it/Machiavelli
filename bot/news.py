"""📰 Egypt market news from TradingView's news feed (Reuters, AFP, Argaam…), filtered hard:
only items about Egyptian listed companies or Egypt's economy (IMF, central bank, pound, rates, gas…),
never the daily Gulf-market roundups. Groups get at most MAX_PER_DAY news posts a day; /news shows
the latest in private. Each item is posted once (state["news"]["seen"])."""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)

URL = "https://news-headlines.tradingview.com/v2/headlines"
MAX_PER_DAY = 4
FRESH_HOURS = 6
TZ = ZoneInfo("Africa/Cairo")
PROVIDERS = {"reuters": "رويترز", "afp": "فرانس برس", "argaam": "أرقام", "mubasher": "مباشر",
             "zawya": "زاوية", "dpa": "د ب أ"}

EGYPT = re.compile(r"مصر|المصري|المصرية|القاهرة|الجنيه المصري")  # bare "الجنيه" also matched the British pound
ECON = re.compile(r"صندوق النقد|البنك المركزي|المركزي|الفائدة|التضخم|الجنيه|الدولار|سندات|صكوك|ديون|"
                  r"استثمار|صفقة|استحواذ|أرباح|إيرادات|طرح|البورصة|الغاز|الأسمدة|النفط|قرض|تمويل|"
                  r"موازنة|عجز|احتياطي|تصنيف|موديز|فيتش|ستاندرد|الحكومة|السياحة|قناة السويس|العقار|شراء|بيع")
GULF_ROUNDUP = re.compile(r"الخليج|بورصات|أسواق الخليج|أسهم الخليج")


def fetch(symbol: str | None = None) -> list[dict]:
    import requests
    params = {"client": "web", "lang": "ar"}
    if symbol:
        params["symbol"] = f"EGX:{symbol}"
    else:
        params.update(market="stock", market_country="EG")
    try:
        r = requests.get(URL, params=params, timeout=20)
        r.raise_for_status()
        return r.json().get("items", [])
    except Exception:
        log.warning("news fetch failed (%s)", symbol or "EG")
        return []


def stocks_of(item: dict) -> list[str]:
    return [s["symbol"].split(":")[1] for s in item.get("relatedSymbols", [])
            if s.get("symbol", "").startswith("EGX:") and s["symbol"] != "EGX:EGX30"]


def relevant(item: dict) -> bool:
    t = item.get("title", "")
    if GULF_ROUNDUP.search(t) and not EGYPT.search(t):
        return False   # daily Gulf roundups that only mention EGX in passing
    if stocks_of(item) and EGYPT.search(t):
        return True
    if stocks_of(item) and not GULF_ROUNDUP.search(t):
        return True    # a story tagged to an Egyptian listed company
    return bool(EGYPT.search(t) and ECON.search(t))


def latest(hours: float = FRESH_HOURS) -> list[dict]:
    """Relevant Egypt items from the last `hours`, newest first, de-duplicated."""
    items = {x["id"]: x for x in fetch()}
    for sym in ("COMI", "HRHO", "TMGH", "ABUK"):   # a few big names whose stories the market feed misses
        for x in fetch(sym):
            items.setdefault(x["id"], x)
    cut = time.time() - hours * 3600
    out = [x for x in items.values() if x.get("published", 0) >= cut and relevant(x)]
    return sorted(out, key=lambda x: -x["published"])


def item_text(x: dict) -> str:
    when = datetime.fromtimestamp(x["published"], TZ).strftime("%H:%M")
    src = PROVIDERS.get(x.get("provider", ""), x.get("source", ""))
    syms = stocks_of(x)
    tag = f" · الأسهم: {' '.join(syms[:4])}" if syms else ""
    link = f"https://www.tradingview.com{x['storyPath']}" if x.get("storyPath") else ""
    return (f"📰 <b>{escape(x['title'])}</b>\n<i>{escape(src)} · {when}{tag}</i>"
            + (f"\n<a href=\"{link}\">التفاصيل</a>" if link else ""))


def post_text(x: dict) -> str:
    return ("🗞 <b>خبر يهم السوق المصري</b>\n\n" + item_text(x)
            + "\n\n<i>خبر منقول من مصدره زي ما هو. مش توصية شراء أو بيع.</i>")


def digest_text(items: list[dict]) -> str:
    if not items:
        return "📰 مفيش أخبار مهمة عن السوق المصري في آخر ساعات. هبلغك أول ما يجي جديد."
    return ("📰 <b>آخر أخبار السوق المصري</b>\n\n" + "\n\n".join(item_text(x) for x in items[:8])
            + "\n\n<i>أخبار منقولة من مصادرها. مش توصية شراء أو بيع.</i>")


def new_for_groups(state: dict, cap: int | None = None) -> list[dict]:
    """Items not posted yet, within today's cap. Marks them as posted."""
    n = state.setdefault("news", {})
    today = datetime.now(TZ).strftime("%Y-%m-%d")
    if n.get("date") != today:
        n["date"], n["count"] = today, 0
    seen = n.setdefault("seen", [])
    fresh = [x for x in latest() if x["id"] not in seen]
    out = []
    for x in reversed(fresh):  # oldest first
        if n["count"] >= (MAX_PER_DAY if cap is None else cap):
            break
        out.append(x)
        seen.append(x["id"])
        n["count"] += 1
    # remember everything we saw so a capped item isn't posted tomorrow as "new"
    for x in fresh:
        if x["id"] not in seen:
            seen.append(x["id"])
    n["seen"] = seen[-400:]
    return out
