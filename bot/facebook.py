"""📘 Facebook page («بوت ميكافيلي البورصة») — news all day, every day.

The bot POSTs {message, image} to a private Zapier webhook (state["fb"]["hook"], set by the owner with
/fbhook in private, or the FB_HOOK env var); a Zapier workflow publishes it on the page.

What goes out: Egyptian market news, gold, silver, deals (buy/sell, acquisitions) and big global
economy news, from TradingView's Arabic news feed. Every item is posted once, only if fresh (last 3 h),
at most MAX_PER_DAY a day and never two within MIN_GAP. Each post carries a branded image that matches
its category and the time of day (morning / midday / evening), a clean professional text, the bot link
and a "not a recommendation" line. Headlines are copied as published by the source: no numbers invented."""
from __future__ import annotations

import logging
import os
import re
import time
from datetime import datetime
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)

TZ = ZoneInfo("Africa/Cairo")
URL = "https://news-headlines.tradingview.com/v2/headlines"
IMG = "https://raw.githubusercontent.com/mmmnt7529-ship-it/Machiavelli/main/facebook/news/{cat}-{period}.jpg"
BOT_LINK = "https://t.me/Machiavelli_Borsa_bot"
FROM, UNTIL = "08:00", "22:30"
MAX_PER_DAY = 14
MIN_GAP = 35 * 60          # seconds between two page posts
FRESH = {"egypt": 6 * 3600, "gold": 8 * 3600, "silver": 8 * 3600, "global": 4 * 3600}  # max age per feed
CHECK_EVERY = 10 * 60

PROVIDERS = {"reuters": "رويترز", "afp": "فرانس برس", "argaam": "أرقام", "mubasher": "مباشر",
             "zawya": "زاوية", "dpa": "د ب أ", "aljazeera": "الجزيرة", "cnbc": "CNBC"}

GOLD = re.compile(r"الذهب|المعدن الأصفر|الأونصة")
SILVER = re.compile(r"الفضة")
DEALS = re.compile(r"استحواذ|صفقة|يشتري|تشتري|شراء حصة|بيع حصة|تبيع|يبيع|أسهم خزينة|طرح|اكتتاب|اندماج|"
                   r"زيادة رأس المال|توزيع أرباح|كوبون")
GLOBAL = re.compile(r"الفيدرالي|الاحتياطي الفيدرالي|أسعار الفائدة|التضخم|النفط|برنت|أوبك|الدولار|وول ستريت|"
                    r"الأسهم الأمريكية|الأسهم الأوروبية|الأسهم الآسيوية|الركود|البنك المركزي الأوروبي|"
                    r"الرسوم الجمركية|الأسواق العالمية|الأسهم العالمية|البنوك المركزية|صندوق النقد|القمح|إنتاج النفط")
NOT_FOR_US = re.compile(r"بيتكوين|البيتكوين|كريبتو|العملات المشفرة|العملات الرقمية|العملات المستقرة|إيثريوم|"
                        r"مايكروستراتيجي|استراتيجي|ميم|NFT")
GULF_ROUNDUP = re.compile(r"أسواق الأسهم الخليجية|الأسهم الخليجية|بورصات الخليج|البورصة السعودية|تاسي|سوق دبي|سوق أبوظبي|"
                          r"بورصة قطر|بورصة الكويت|البحرين|دبي|أبوظبي|جدة|الرياض")

CATS = {
    "egypt": ("🇪🇬", "البورصة المصرية", "#البورصة_المصرية #EGX30 #مصر"),
    "deals": ("💼", "صفقات · شراء وبيع", "#البورصة_المصرية #صفقات #استحواذ"),
    "gold": ("🟡", "الذهب", "#الذهب #أسعار_الذهب #مصر"),
    "silver": ("⚪️", "الفضة", "#الفضة #المعادن_النفيسة"),
    "global": ("🌍", "الاقتصاد العالمي", "#الاقتصاد_العالمي #الأسواق #مصر"),
}
PERIODS = {"am": "☀️ أخبار الصباح", "noon": "🕐 أخبار الظهيرة", "pm": "🌙 أخبار المساء"}
DAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
PRIORITY = {"egypt": 0, "deals": 0, "gold": 1, "global": 2, "silver": 3}


def hook(state: dict) -> str:
    return state.get("fb", {}).get("hook") or os.environ.get("FB_HOOK", "")


def period(now: datetime) -> str:
    return "am" if now.hour < 12 else "noon" if now.hour < 17 else "pm"


def _get(params: dict) -> list[dict]:
    import requests
    try:
        r = requests.get(URL, params={"client": "web", "lang": "ar", **params}, timeout=20)
        r.raise_for_status()
        return r.json().get("items", [])
    except Exception:
        log.warning("fb news fetch failed (%s)", params)
        return []


def classify(x: dict, origin: str) -> str | None:
    """Category of a headline, or None if it doesn't belong on the page."""
    from . import news as N
    t = x.get("title", "")
    if NOT_FOR_US.search(t):
        return None
    if origin == "egypt" or N.relevant(x):
        if not N.relevant(x):
            return None
        return "deals" if DEALS.search(t) else "egypt"
    if GULF_ROUNDUP.search(t) and not N.EGYPT.search(t):
        return None            # Gulf-market roundups / local Gulf stories: not for an Egyptian audience
    if SILVER.search(t):
        return "silver"
    if GOLD.search(t):
        return "gold"
    if origin == "global" and GLOBAL.search(t):
        return "global"
    return None


def candidates() -> list[tuple[str, dict]]:
    """(category, item) for fresh news worth a page post, best first."""
    from . import news as N
    found: dict[str, tuple[str, dict]] = {}
    pools = [("egypt", N.latest(FRESH["egypt"] / 3600)), ("gold", _get({"symbol": "TVC:GOLD"})),
             ("silver", _get({"symbol": "TVC:SILVER"})), ("global", _get({}))]
    for origin, items in pools:
        cut = time.time() - FRESH[origin]
        for x in items:
            if x.get("published", 0) < cut or x["id"] in found:
                continue
            cat = classify(x, origin)
            if cat:
                found[x["id"]] = (cat, x)
    return sorted(found.values(), key=lambda cx: (PRIORITY[cx[0]], -cx[1]["published"]))


def post_text(cat: str, x: dict, now: datetime) -> str:
    from . import news as N
    icon, name, tags = CATS[cat]
    src = PROVIDERS.get(x.get("provider", ""), x.get("source", "") or "")
    when = datetime.fromtimestamp(x["published"], TZ).strftime("%H:%M")
    syms = N.stocks_of(x)[:4]
    lines = [f"{icon} {name} | {PERIODS[period(now)].split(' ', 1)[1]}", "",
             f"📌 {x['title'].strip()}", ""]
    meta = f"🗞 المصدر: {src} · {when} بتوقيت القاهرة" if src else f"🕒 {when} بتوقيت القاهرة"
    lines.append(meta)
    if syms:
        lines.append("📊 الأسهم المرتبطة: " + " · ".join(syms))
    lines += ["", "🤖 تابع البورصة المصرية لحظة بلحظة مع بوت ميكافيلي (مجانًا):", BOT_LINK, "",
              "ℹ️ خبر منقول من مصدره كما هو، وليس توصية بالشراء أو البيع.", tags + " #ميكافيلي_البورصة"]
    return "\n".join(lines)


def send(url: str, message: str, image: str) -> bool:
    import requests
    try:
        r = requests.post(url, json={"message": message, "image": image}, timeout=20)
        return r.status_code < 300
    except Exception:
        log.warning("facebook webhook failed")
        return False


def run_once(state: dict) -> str | None:
    """Post at most one news item now if one is due. Returns the posted title (for the log)."""
    url = hook(state)
    if not url:
        return None
    now = datetime.now(TZ)
    hm = now.strftime("%H:%M")
    if not (FROM <= hm <= UNTIL):
        return None
    fb = state.setdefault("fb", {})
    today = now.strftime("%Y-%m-%d")
    if fb.get("date") != today:
        fb["date"], fb["count"] = today, 0
    if fb["count"] >= MAX_PER_DAY or time.time() - fb.get("last", 0) < MIN_GAP:
        return None
    seen = fb.setdefault("seen", [])
    for cat, x in candidates():
        key = re.sub(r"\W+", "", x["title"])[:60]   # the same story from two sources counts once
        if x["id"] in seen or key in seen:
            continue
        seen += [x["id"], key]
        fb["seen"] = seen[-600:]
        if not send(url, post_text(cat, x, now), IMG.format(cat=cat, period=period(now))):
            return None
        fb["count"] += 1
        fb["last"] = time.time()
        fb["posted"] = fb.get("posted", 0) + 1
        return f"[{cat}] {x['title']}"
    return None
