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
FROM, UNTIL = "00:00", "23:59"   # news + gold moves around the clock (owner asked)
MAX_PER_DAY = 26
MIN_GAP = 20 * 60          # seconds between two page posts
BREAKING_AGE = 20 * 60     # news this fresh goes out sooner (still ≥ BREAKING_GAP after the last post)
BREAKING_GAP = 8 * 60
FRESH = {"egypt": 6 * 3600, "gold": 8 * 3600, "silver": 8 * 3600, "global": 4 * 3600}  # max age per feed
CHECK_EVERY = 3 * 60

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

# 💡 "يعني إيه الخبر ده؟": a short, plain explanation of why such news matters to people in Egypt.
# Generic and honest (what this kind of news usually affects), never a forecast or a number.
EXPLAIN = [
    (r"توزيع أرباح|كوبون|توزيعات", "توزيع الأرباح يعني الشركة هتدفع جزء من أرباحها للمساهمين، ولازم تكون شايل السهم "
     "قبل تاريخ الاستحقاق عشان تاخده، ويوم الاستحقاق سعر السهم بيتعدل بقيمة الكوبون"),
    (r"زيادة رأس المال", "زيادة رأس المال يعني الشركة هتصدر أسهم جديدة، لو مجانية سعر السهم بيتعدل وقيمة "
     "اللي معاك ما بتتغيرش، ولو بمقابل المساهم بيدفع فلوس عشان يحافظ على نسبته"),
    (r"أسهم خزينة", "شراء أسهم خزينة يعني الشركة نفسها بتشتري أسهمها من السوق، وده غالبًا معناه إن الإدارة "
     "شايفة السعر أقل من قيمته الحقيقية"),
    (r"استحواذ|اندماج|شراء حصة|بيع حصة|صفقة", "الاستحواذ يعني شركة بتشتري حصة في شركة تانية أو تشتريها كلها، "
     "والسعر اللي بتتم بيه الصفقة بيبقى مؤشر على قيمة السهم في عين المشتري، والصفقة مش بتكمل غير بعد موافقة "
     "الرقابة المالية"),
    (r"اكتتاب|طرح", "الطرح يعني أسهم جديدة نازلة للمستثمرين، ووقته بيسحب جزء من السيولة اللي في السوق"),
    (r"قناة السويس", "قناة السويس من أكبر مصادر الدولار لمصر، وأي تغيير في حركة السفن فيها بيأثر على دخل "
     "مصر من العملة الصعبة"),
    (r"صندوق النقد", "برنامج مصر مع صندوق النقد مربوط بشرائح تمويل وإصلاحات زي سعر الصرف والدعم، وأخباره "
     "بتأثر على ثقة المستثمرين الأجانب في مصر"),
    (r"البنك المركزي المصري|المركزي المصري", "قرارات البنك المركزي المصري بتأثر على البورصة مباشرة، فايدة أعلى "
     "يعني الشهادات والودايع بتنافس الأسهم وتكلفة اقتراض الشركات بتزيد، وفايدة أقل العكس"),
    (r"الفيدرالي|الاحتياطي الفيدرالي", "قرارات الفيدرالي الأمريكي بتحدد قوة الدولار في العالم، لما الفايدة "
     "الأمريكية تعلى الفلوس بتميل تروح أمريكا والأسواق الناشئة زي مصر بتتضغط، ولما تنزل بتاخد نفسها"),
    (r"أسعار الفائدة|الفائدة", "الفايدة هي تمن الفلوس، لما تعلى الإيداع في البنك بيبقى منافس للأسهم والشركات "
     "بتدفع أكتر على قروضها، ولما تنزل السيولة بتميل ترجع للبورصة"),
    (r"التضخم", "التضخم يعني الأسعار بتزيد بسرعة قد إيه، ولما يكون عالي البنوك المركزية بتميل تثبت أو ترفع "
     "الفايدة، وده بيأثر على السيولة اللي بتدخل البورصة"),
    (r"الرسوم الجمركية|الصين|ترامب", "أي اتفاق أو خلاف تجاري بين أمريكا والصين بيحرك الأسواق العالمية وأسعار "
     "السلع زي النفط والمعادن، وده بيوصل لمصر عن طريق تكلفة الاستيراد والدولار واستثمارات الأجانب"),
    (r"النفط|برنت|أوبك|الخام", "مصر بتستورد جزء من وقودها، فلما النفط يغلى فاتورة الاستيراد بتزيد والضغط على "
     "الدولار بيزيد، وفي البورصة أسهم البترول والبتروكيماويات والأسمدة بتتأثر بسعره"),
    (r"القمح", "مصر من أكبر مستوردي القمح في العالم، فسعره بيأثر على فاتورة الاستيراد وتكلفة الدعم"),
    (r"الدولار|الجنيه|سعر الصرف", "سعر الدولار بيأثر على كل حاجة في مصر، الشركات اللي بتصدر بتستفيد من دولار "
     "أعلى، واللي بتستورد خاماتها بتتضغط أرباحها"),
    (r"الذهب|الأونصة", "سعر جرام الدهب في مصر بيتحدد من سعر الأونصة عالميًا وسعر الدولار مع بعض، فأي حركة في "
     "الأونصة بتبان في محلات الصاغة عندنا، والدهب بيطلع غالبًا وقت القلق في العالم"),
    (r"الفضة", "الفضة معدن نفيس وصناعي في نفس الوقت، بتتحرك مع الدهب وقت القلق ومع الصناعة وقت النمو، وسعرها "
     "في مصر مربوط بالسعر العالمي والدولار"),
    (r"وول ستريت|الأسهم الأمريكية|ناسداك|الذكاء الاصطناعي", "وول ستريت بتحدد مزاج الأسواق في العالم كله، ولما "
     "تتقلب المستثمرين الأجانب بيبقوا أحذر في الأسواق الناشئة زي مصر"),
]
EXPLAIN_DEFAULT = {
    "egypt": "الخبر ده متعلق بشركة أو قطاع في البورصة المصرية، والأهم بعده حجم التداول على السهم، لأن الحجم "
             "هو اللي بيقول السوق صدّق الخبر ولا لأ",
    "deals": "صفقات البيع والشراء بتكشف السعر اللي المستثمرين الكبار شايفينه للسهم، وتابع إفصاح الشركة الرسمي "
             "قبل أي قرار",
    "global": "الأحداث العالمية الكبيرة بتوصل لمصر عن طريق أسعار السلع والدولار واستثمارات الأجانب",
}


def explain(cat: str, title: str) -> str:
    for pat, text in EXPLAIN:
        if re.search(pat, title):
            return text
    return EXPLAIN_DEFAULT.get(cat, EXPLAIN_DEFAULT["global"])


_STOP = set("في إلى الى من على عن مع خلال بعد قبل يقول تقول قال قالت إنه انه أن ان إن عند حتى بين هذا هذه "
            "التي الذي اليوم مجددا مجدداً".split())


def _words(title: str) -> set[str]:
    t = re.sub(r"[\u064B-\u0652\u0640]", "", title)
    t = re.sub("[أإآ]", "ا", t).replace("ة", "ه").replace("ى", "ي")
    out = set()
    for w in re.findall(r"\w+", t):
        if w in _STOP or len(w) < 2:
            continue
        if w.startswith("ال") and len(w) > 4:
            w = w[2:]
        elif w.startswith("و") and len(w) > 4:
            w = w[1:]
        out.add(w)
    return out


SEEDED = ["ترامب يأمل خلال قمة مجموعة العشرين في التوصل إلى اتفاق لبيع الصين المزيد من النفط",
          "وول ستريت تفتح على استقرار وسط تقلب أسهم الذكاء الاصطناعي",
          "أسعار الذهب تهبط اليوم وتفقد المستوى 3,700 دولار مجدداً"]


def same_story(a: str, b: str) -> bool:
    """Two headlines about the same event (different wording / source / update)."""
    wa, wb = _words(a), _words(b)
    common = len(wa & wb)
    return common >= 3 and common / max(1, min(len(wa), len(wb))) >= 0.6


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
    lines += ["", "💡 يعني إيه الخبر ده؟", explain(cat, x["title"])]
    lines += ["", "🤖 تابع البورصة المصرية لحظة بلحظة مع بوت ميكافيلي (مجانًا):", BOT_LINK, "",
              "ℹ️ خبر منقول من مصدره كما هو، وليس توصية بالشراء أو البيع.", tags + " #ميكافيلي_البورصة"]
    return "\n".join(lines)


def upload(jpg: bytes, name: str) -> str | None:
    """Store the image in the repo (main, facebook/live/…) so Facebook can fetch it by a public URL."""
    import base64
    import requests
    token, repo = os.environ.get("GITHUB_TOKEN", ""), os.environ.get("GITHUB_REPOSITORY", "")
    if not token or not repo:
        return None
    path = f"facebook/live/{name}.jpg"
    try:
        r = requests.put(f"https://api.github.com/repos/{repo}/contents/{path}",
                         headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"},
                         json={"message": f"fb image {name} [skip ci]", "branch": "main",
                               "content": base64.b64encode(jpg).decode()}, timeout=30)
        if r.status_code not in (200, 201):
            log.warning("fb image upload failed: %s", r.status_code)
            return None
        url = f"https://raw.githubusercontent.com/{repo}/main/{path}"
        for _ in range(6):               # wait until the CDN serves it
            time.sleep(3)
            if requests.head(url, timeout=10).status_code == 200:
                return url
    except Exception:
        log.warning("fb image upload failed")
    return None


def picture(kicker: str, headline: str, corner: str, now: datetime, name: str, fallback: str) -> str:
    """A newspaper-style image with this headline (public URL), or the static card if anything fails."""
    try:
        from .fbimage import render
        url = upload(render(kicker, headline, now, corner, seed=hash(name) & 0xFFFF), name)
        return url or fallback
    except Exception:
        log.exception("fb image render failed")
        return fallback


def send(url: str, message: str, image: str) -> bool:
    import requests
    try:
        r = requests.post(url, json={"message": message, "image": image}, timeout=20)
        return r.status_code < 300
    except Exception:
        log.warning("facebook webhook failed")
        return False


# 🟡 Gold / silver moves: when the ounce crosses ±1% / ±2% / ±3% on the day, a page post at once (any hour).
# Two separate TradingView feeds (OANDA spot and TVC) must agree before anything is posted.
METALS = {"gold": ("OANDA:XAUUSD", "TVC:GOLD", "الذهب", "الأونصة"),
          "silver": ("OANDA:XAGUSD", "TVC:SILVER", "الفضة", "أونصة الفضة")}
METAL_STEPS = (1.0, 2.0, 3.0)


def metal_quotes() -> dict:
    import requests
    syms = [x for a, b, _, _ in METALS.values() for x in (a, b)]
    try:
        r = requests.post("https://scanner.tradingview.com/global/scan", timeout=20,
                          json={"symbols": {"tickers": syms}, "columns": ["close", "change", "high", "low", "time"]})
        r.raise_for_status()
        rows = {x["s"]: dict(zip(["close", "change", "high", "low", "time"], x["d"])) for x in r.json()["data"]}
    except Exception:
        log.warning("metal quotes failed")
        return {}
    out = {}
    for k, (a, b, _, _) in METALS.items():
        x, y = rows.get(a), rows.get(b)
        if not x or not y or not all(isinstance(x.get(c), (int, float)) for c in ("close", "change", "high", "low")):
            continue
        if not y.get("close") or abs(x["close"] / y["close"] - 1) > 0.003 or abs(x["change"] - (y.get("change") or 0)) > 0.3:
            continue                     # the two feeds disagree: say nothing
        out[k] = x
    return out


def metal_once(state: dict, url: str, now: datetime) -> str | None:
    """Post one gold/silver move if a new ±1/2/3% step was crossed today. Returns its title."""
    if now.weekday() == 5 or (now.weekday() == 6 and now.hour < 2):
        return None                      # spot metals closed (Friday night to Sunday night)
    fb = state.setdefault("fb", {})
    q = metal_quotes()
    mv = fb.setdefault("metal", {})
    for k, x in q.items():
        day = datetime.fromtimestamp(x["time"], TZ).strftime("%Y-%m-%d")
        m = mv.get(k) or {}
        if m.get("day") != day:
            m = {"day": day, "up": 0, "down": 0}
        side = "up" if x["change"] > 0 else "down"
        step = max([st for st in METAL_STEPS if abs(x["change"]) >= st], default=0)
        if step <= m[side]:
            mv[k] = m
            continue
        _, _, name, unit = METALS[k]
        word = "طالعة" if side == "up" else "نازلة"
        dec = 2 if k == "silver" else 0
        head = f"{unit} {word} {abs(x['change']):.1f}% وبتتداول عند {x['close']:,.{dec}f} دولار"
        cat = k
        icon, cname, tags = CATS[cat]
        text = "\n".join([f"{icon} {cname} | حركة قوية دلوقتي", "", f"📌 {head}",
                          f"📏 مدى اليوم: أقل {x['low']:,.{dec}f} · أعلى {x['high']:,.{dec}f}",
                          f"🗞 المصدر: TradingView (سعرين منفصلين متطابقين) · {now:%H:%M} بتوقيت القاهرة", "",
                          "💡 يعني إيه الخبر ده؟", explain(cat, name), "",
                          "🤖 تابع البورصة المصرية لحظة بلحظة مع بوت ميكافيلي (مجانًا):", BOT_LINK, "",
                          "ℹ️ متابعة لحركة السعر، وليس توصية بالشراء أو البيع.", tags + " #ميكافيلي_البورصة"])
        img = picture(cname, head, f"حركة قوية · {cname}", now, f"{now:%Y-%m-%d-%H%M}-{k}-{side}{int(step)}",
                      IMG.format(cat=cat, period=period(now)))
        if not send(url, text, img):
            return None
        m[side] = step
        mv[k] = m
        return f"[{k} {side} {step:g}%] {head}"
    return None


# 💬 Engagement posts for Egyptian traders: relatable, honest, educational, questions that start talk.
# No fear tactics, no promises of profit: the bot shows the numbers, people decide.
ENGAGE_SLOTS = ["09:20", "13:20", "17:30", "21:00"]
ENGAGE = [
    ("بورصجي مصري", "الأيام دي صعبة… بس اللي بيتعلم من خسارته مش بيخسر مرتين",
     "لو السوق وجعك الأيام دي، إنت مش لوحدك 🤝\n\nاكتبلنا في الكومنت: أكتر سهم تعبك الشهر ده؟ 👇\nوخلّي بوت ميكافيلي يتابعهولك لحظة بلحظة، بالأرقام مش بالكلام."),
    ("سؤال اليوم", "بتشتري وقت الهبوط… ولا بتستنى تأكيد؟",
     "👍 بستنى تأكيد\n❤️ بشتري على الهبوط\n😮 بقعد أتفرج\n\nقولنا في الكومنت ليه 👇"),
    ("قاعدة ذهبية", "وقف الخسارة مش إهانة… ده بوليصة تأمين على فلوسك",
     "أكتر حاجة بتكسر المستثمر الصغير: سهم نازل ومفيش وقف خسارة.\nحدد من الأول: «لو كسر السعر ده هخرج»، والتزم.\n\nبوت ميكافيلي بيبعتلك تنبيه لو سهمك نزل جامد عشان تراجع وقفك 🔻"),
    ("بورصجي مصري", "أنا لما بشتري السهم… والسهم أول ما يعرف إني اشتريته 😅",
     "مين حصل معاه كده؟ 😂\nمنشن صاحبك اللي دايمًا بيحصل معاه 👇"),
    ("درس في 30 ثانية", "تداول عالي والسعر واقف مكانه… يعني إيه؟",
     "ساعات معناها تجميع (حد بيشتري بهدوء)، وساعات تصريف (حد بيبيع للي داخلين).\nالفرق بيبان من اتجاه السعر بعدها ومن مستويات الدعم والمقاومة.\n\nفي بوت ميكافيلي: «رادار المضاربة» بيوريك الأسهم اللي عليها سيولة غير معتادة 🎲"),
    ("سؤال اليوم", "إيه أكبر غلطة عملتها في البورصة؟",
     "احكيها في الكومنت… غلطتك ممكن تنقذ حد تاني 🙏"),
    ("قاعدة ذهبية", "متعدّلش على سهم خسران من غير خطة",
     "التعديل (التبريد) من غير سبب فني ممكن يحوّل خسارة صغيرة لخسارة كبيرة.\nاسأل نفسك الأول: السهم لسه فوق الدعم؟ ولا كسره؟"),
    ("بورصجي مصري", "الساعة 10: ناوي أبيع… الساعة 2:30: لسه بفكر",
     "مين زينا؟ 😂\nعشان كده بوت ميكافيلي بيبعتلك «حالة الجلسة» كل ساعة: هادية ولا حذر ولا خطر 🚦"),
    ("درس في 30 ثانية", "الدعم والمقاومة… ببساطة",
     "🧱 الدعم: سعر الناس بتحب تشتري عنده فبيوقف النزول.\n🧱 المقاومة: سعر الناس بتحب تبيع عنده فبيوقف الصعود.\nكسر أي واحد فيهم بحجم كبير = حركة مهمة.\n\nاكتب كود أي سهم في البوت وهتلاقي مستوياته 👇"),
    ("سؤال اليوم", "لو معاك 10 آلاف جنيه النهارده… هتعمل بيهم إيه؟",
     "أسهم؟ دهب؟ شهادة؟ 🤔\nاكتب اختيارك وليه 👇\n(ده نقاش بين بعض، مش نصيحة)"),
    ("قاعدة ذهبية", "السوق مش كازينو… اللي داخل من غير خطة بيطلع من غير فلوس",
     "قبل أي شراء جاوب على 3 أسئلة:\n1️⃣ داخل ليه؟\n2️⃣ هخرج فين لو كسبت؟\n3️⃣ هخرج فين لو خسرت؟"),
    ("بورصجي مصري", "الجروبات: «السهم ده هيطير» 🚀 … السهم: 📉",
     "عشان كده بوت ميكافيلي مش بيقولك «هيطير».\nبيوريك الأرقام من مصدرين، والقرار قرارك 🤝"),
    ("درس في 30 ثانية", "يعني إيه EGX30؟",
     "مؤشر أكبر 30 شركة في البورصة المصرية من حيث السيولة والنشاط.\nلما يطلع أو ينزل، ده بيقولك اتجاه السوق الكبير.\n\nالبوت بيبعتلك رسالة الصبح بإقفاله ومستوياته ☀️"),
    ("سؤال اليوم", "بتتابع البورصة من فين؟",
     "تطبيق السمسار؟ جروبات تليجرام؟ يوتيوب؟ 👇\nجرّب بوت ميكافيلي: كل اللي تحتاجه في مكان واحد ومجانًا."),
    ("قاعدة ذهبية", "متحطش كل فلوسك في سهم واحد",
     "التنويع على كذا قطاع بيقلل الصدمة لو سهم واحد وقع.\nسجّل محفظتك في البوت وتابع مكسبك وخسارتك 💼"),
    ("بورصجي مصري", "الخسارة مش نهاية الطريق… الاستسلام هو النهاية",
     "كل مستثمر كبير عدّى بأيام زي دي.\nالفرق إنه اتعلم وكمّل بخطة 💪\n\nشاركنا: إيه اللي اتعلمته من آخر خسارة؟ 👇"),
]


def engage_text(i: int) -> str:
    kicker, head, body = ENGAGE[i % len(ENGAGE)]
    return (f"{head}\n\n{body}\n\n🤖 بوت ميكافيلي البورصة (مجانًا): {BOT_LINK}\n\n"
            "ℹ️ للمتابعة والتعلم، مش توصية شراء أو بيع.\n#البورصة_المصرية #بورصجي #ميكافيلي_البورصة")


def engage_once(state: dict, url: str, now: datetime) -> str | None:
    fb = state["fb"]
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    if fb.get("eng_date") != today:
        fb["eng_date"], fb["eng_done"] = today, []
    due = [s for s in ENGAGE_SLOTS if s <= hm and s not in fb["eng_done"]]
    if not due:
        return None
    fb["eng_done"] += due                 # missed slots are skipped, not stacked
    if hm > max(due) and (int(hm[:2]) * 60 + int(hm[3:])) - (int(max(due)[:2]) * 60 + int(max(due)[3:])) > 45:
        return None                       # bot was down at that slot: skip it rather than post late
    i = fb.get("eng_i", 0)
    kicker, head, _ = ENGAGE[i % len(ENGAGE)]
    img = picture(kicker, head, f"{PERIODS[period(now)].split(' ', 1)[1]} · {kicker}", now,
                  f"{today}-eng{i}", IMG.format(cat="egypt", period=period(now)))
    if not send(url, engage_text(i), img):
        return None
    fb["eng_i"] = i + 1
    fb["last"] = time.time()
    fb["posted"] = fb.get("posted", 0) + 1
    return f"[engage] {head}"


PAGE_LINK = "https://www.facebook.com/1483380008196555"


def post_scenario(state: dict, parts: list[str]) -> bool:
    """🎬 The pre-session scenario (same confirmed numbers the Telegram groups got) on the page, once a day."""
    url = hook(state)
    fb = state.setdefault("fb", {})
    now = datetime.now(TZ)
    today = now.strftime("%Y-%m-%d")
    if not url or fb.get("scenario") == today:
        return False
    text = re.sub(r"<[^>]+>", "", "\n\n".join(parts))
    text = text.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    text = text.replace("📍 مستويات EGX30 (الدعم والمقاومة) في رسالة الصبح الساعة 9:45.\n", "")
    text += (f"\n\n🤖 الترشيحات دي بتوصل جروبات ميكافيلي على تليجرام كل يوم قبل الجلسة، "
             f"ومعاها تنبيهات لايف أثناء الجلسة: {BOT_LINK}\n#البورصة_المصرية #بورصجي #ميكافيلي_البورصة")
    img = picture("سيناريو الجلسة", "سيناريو جلسة النهارده: مين مرشح يطير ومين مرشح ينزل",
                  f"قبل الجرس · {DAYS[now.weekday()]}", now, f"{today}-scenario",
                  IMG.format(cat="egypt", period="am"))
    if not send(url, text, img):
        return False
    fb["scenario"] = today
    fb["last"] = time.time()
    fb["posted"] = fb.get("posted", 0) + 1
    return True


def run_once(state: dict) -> str | None:
    """Post at most one item now if one is due (engagement slot first, then news). Returns its title."""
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
    done = engage_once(state, url, now)
    if done:
        return done
    gap = time.time() - fb.get("last", 0)
    if fb["count"] >= MAX_PER_DAY or gap < BREAKING_GAP:
        return None
    done = metal_once(state, url, now)
    if done:
        fb["count"] += 1
        fb["last"] = time.time()
        fb["posted"] = fb.get("posted", 0) + 1
        return done
    seen = fb.setdefault("seen", [])
    if "recent" not in fb:   # first run with this key: today's stories already on the page
        fb["recent"] = [[time.time(), t] for t in SEEDED]
    recent = [r for r in fb.get("recent", []) if time.time() - r[0] < 48 * 3600]
    for cat, x in candidates():
        key = re.sub(r"\W+", "", x["title"])[:60]   # the same story from two sources counts once
        if x["id"] in seen or key in seen:
            continue
        if any(same_story(x["title"], t) for _, t in recent):
            seen += [x["id"], key]          # same event, other wording/source: never twice
            fb["seen"] = seen[-600:]
            continue
        if gap < MIN_GAP and time.time() - x.get("published", 0) > BREAKING_AGE:
            continue                         # only very fresh news may skip the normal gap
        seen += [x["id"], key]
        fb["seen"] = seen[-600:]
        recent.append([time.time(), x["title"]])
        fb["recent"] = recent[-80:]
        icon, name, _ = CATS[cat]
        img = picture(name, x["title"].strip(), f"{PERIODS[period(now)].split(' ', 1)[1]} · {name}", now,
                      f"{today}-{x['id']}"[:80].replace(":", "-").replace("/", "-"),
                      IMG.format(cat=cat, period=period(now)))
        if not send(url, post_text(cat, x, now), img):
            return None
        fb["count"] += 1
        fb["last"] = time.time()
        fb["posted"] = fb.get("posted", 0) + 1
        return f"[{cat}] {x['title']}"
    return None
