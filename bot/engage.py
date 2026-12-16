"""Auto-replies to common questions and daily engagement posts (polls, questions, tips)."""
import random
import re
from datetime import date

import yfinance as yf

from .market import ALL_NAMES as WATCHLIST

# ---------- auto-replies ----------

# (keywords, reply). The first rule with any keyword in the message wins.
SOCIAL = 5  # the first 5 rules are greetings/thanks: only answered when talking to the bot

FAQ = [
    (["السلام عليكم", "سلام عليكم"], "وعليكم السلام ورحمة الله 🌹 أهلًا بيك في ميكافيلي البورصة ♟️"),
    (["صباح الخير", "صباح الفل", "صباحو"], "صباح الأرباح والفلوس 💰☀️"),
    (["مساء الخير", "مساء الفل"], "مساء الخير والأخضر 🟢🌙"),
    (["شكرا", "شكرًا", "متشكر", "تسلم", "ميرسي"], "العفو يا باشا 🙏 إحنا في الخدمة دايمًا"),
    (["ازيك", "إزيك", "عامل ايه", "عامل إيه", "اخبارك", "أخبارك", "هاي", "اهلا", "أهلا"],
     "الحمد لله تمام 🙏 تحب أحللك سهم؟ اكتب اسمه وبس، زي «جهينة» أو «COMI»."),
    (["التقرير امتى", "التقرير إمتى", "بتبعت امتى", "بتبعتو امتى", "ميعاد التقرير", "الساعة كام"],
     "📬 التقرير بيوصل كل يوم تداول (من الأحد للخميس) الساعة 3:30 العصر بعد قفلة السوق."),
    (["اشترك ازاي", "اشترك إزاي", "ازاي اشترك", "إزاي أشترك", "عاوز اشترك", "عايز اشترك"],
     "✅ ادخل على البوت ودوس Start، وهيوصلك التقرير كل يوم ببلاش."),
    (["مواعيد البورصة", "البورصة بتفتح", "البورصة بتقفل", "مواعيد التداول"],
     "🕙 البورصة المصرية بتفتح 10 الصبح وبتقفل 2:30 الضهر، من الأحد للخميس."),
    (["اشتري ايه", "اشتري إيه", "اشتري اي", "انصحني", "توصية", "توصيات", "ادخل في ايه"],
     "♟️ أنا مش بدي توصيات شراء أو بيع، لكن بديك تقييم فني لأي سهم.\n"
     "ابعتلي «تحليل» واسم السهم أو كوده (مثلًا: تحليل COMI)، أو اكتب /stocks واختار من القايمة."),
    (["بتعمل ايه", "بتعمل إيه", "انت مين", "إنت مين", "انت ايه"],
     "♟️ أنا ميكافيلي البورصة: ببعتلك كل يوم ملخص البورصة المصرية، وأعلى وأقل الأسهم.\n"
     "اكتبلي «تحليل» واسم أي سهم، أو /stocks علشان تختار من القايمة."),
]

ARABIC_NAMES = {name: sym for sym, name in WATCHLIST.items()}
EXTRA_NAMES = {
    "التجاري": "COMI", "cib": "COMI", "طلعت": "TMGH", "الدخان": "EAST", "فوري": "FWRY",
    "هيرميس": "HRHO", "السويدي": "SWDY", "المصرية للاتصالات": "ETEL", "وي ": "ETEL",
    "ابوقير": "ABUK", "أبوقير": "ABUK", "موبكو": "MFPC", "اوراسكوم": "ORAS", "أوراسكوم": "ORAS",
    "بالم هيلز": "PHDC", "حديد عز": "ESRS", "جهينة": "JUFO", "القلعة": "CCAP",
    "بلتون": "BTFH", "اعمار": "EMFD", "إعمار": "EMFD", "مدينة مصر": "MASR", "النساجون": "ORWE",
    "سيدي كرير": "SKPC", "اي فاينانس": "EFIH", "إي فاينانس": "EFIH", "مصر الجديدة": "HELI",
}

PRICE_WORDS = ("سعر", "سهم", "تحليل", "price")


def find_symbol(text: str) -> str | None:
    from .symbols import resolve
    return resolve(text)[0]


def quote(sym: str) -> str:
    try:
        s = yf.Ticker(f"{sym}.CA").history(period="10d")["Close"].dropna()
    except Exception:
        s = None
    if s is None or len(s) < 2:
        return f"⚠️ مش لاقي بيانات للسهم {sym} دلوقتي. اتأكد من الكود (زي COMI أو TMGH)."
    last, prev = float(s.iloc[-1]), float(s.iloc[-2])
    pct = (last / prev - 1) * 100
    icon = "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"
    name = WATCHLIST.get(sym, sym)
    return (f"{icon} <b>{name} ({sym})</b>\n"
            f"💵 آخر سعر: {last:,.2f} ج.م\n📈 التغيير: {pct:+.2f}%\n🗓 {s.index[-1]:%Y-%m-%d}\n\n"
            "<i>البيانات قد تتأخر، ومش توصية شراء أو بيع.</i>")


def auto_reply(text: str, addressed: bool) -> str | None:
    """Reply for a free-text message, or None to stay quiet.
    `addressed`: private chat, a reply to the bot, or a mention — then we always answer.
    Markers: 'A:SYM' analysis, 'A~:SYM' analysis of a fuzzy guess, 'S:SYM,SYM' which-one buttons, 'SPEC' radar."""
    from .symbols import resolve, suggest
    t = text.strip()
    if any(k in t for k in ("مضاربة", "مضاربه", "مضاربات")):
        return "SPEC"
    asks_price = any(w in t for w in PRICE_WORDS)
    if not asks_price:  # chit-chat and FAQs first, so 'شكرا' never becomes a stock
        for i, (keys, reply) in enumerate(FAQ):
            if any(k in t for k in keys) and (addressed or i >= SOCIAL):
                return reply
    kb = None
    if addressed:
        from .mika_kb import match
        kb = match(t)
    if asks_price or addressed:
        sym, exact = resolve(t)
        if sym and exact:
            return f"A:{sym}"
        if kb and kb[1] >= 90:          # a real question («يعني إيه وقف خسارة») beats a fuzzy stock guess
            return f"K:{kb[0]}"
        if sym and (asks_price or len(t) <= 25):
            return f"A~:{sym}"
        options = suggest(t)
        if options and (asks_price or addressed):
            return "S:" + ",".join(options)
    if kb:
        return f"K:{kb[0]}"
    if asks_price:
        for i, (keys, reply) in enumerate(FAQ):
            if any(k in t for k in keys) and (addressed or i >= SOCIAL):
                return reply
    if addressed:
        return "H"
    return None


# ---------- stocks mentioned in group chat ----------

STOCK_TALK = ("سهم", "اسهم", "أسهم", "سعر", "تحليل", "رأيك", "رايك", "رأيكم", "رايكم", "داخل", "دخلت",
              "اشتريت", "شريت", "بعت", "بيعت", "شاري", "ماسك", "معاه", "معايا", "هيطلع", "هينزل", "طالع",
              "نازل", "صاعد", "هابط", "هدف", "مستهدف", "دعم", "مقاوم", "اخبار", "أخبار", "عامل ايه",
              "عامل إيه", "ينفع", "كويس", "وقف", "تجميع", "تصريف", "؟", "?", "البورصة", "البورصه")


def group_mention(text: str) -> str | None:
    """Symbol of a stock that a group message talks about, or None.
    Distinctive names (جهينة، فوري، بلتون) count on their own; names that are also everyday
    words or places (الشمس، العبور، التجاري، مصر الجديدة) need stock talk in the same message."""
    from .symbols import AMBIGUOUS, find_mention
    hit = find_mention(text)
    if not hit:
        return None
    sym, alias = hit
    if alias in AMBIGUOUS and not any(k in text for k in STOCK_TALK):
        return None
    return sym


# ---------- daily engagement ----------

POLLS = [
    ("📊 توقعك للبورصة المصرية النهارده؟", ["🟢 صاعدة", "🔴 هابطة", "⚪ عرضي"]),
    ("💼 إيه أكتر قطاع شايفه هيكسب الفترة الجاية؟", ["🏦 البنوك", "🏗 العقارات", "🧪 الأسمدة والكيماويات", "💻 التكنولوجيا"]),
    ("⏳ إنت مستثمر ولا مضارب؟", ["📈 مستثمر طويل المدى", "⚡ مضارب يومي", "🔀 الاتنين", "🐣 لسه ببدأ"]),
    ("🎯 EGX30 هيقفل الأسبوع ده إزاي؟", ["🟢 فوق", "🔴 تحت", "⚪ زي ما هو"]),
    ("💰 بتستثمر كام في المية من دخلك؟", ["أقل من 10%", "10–25%", "25–50%", "أكتر من 50%"]),
    ("🧠 بتاخد قرارك إزاي؟", ["📊 تحليل فني", "📑 تحليل مالي", "👂 نصايح الناس", "🎲 إحساسي"]),
    ("🏆 أحسن سهم في محفظتك من دول؟", ["COMI", "TMGH", "FWRY", "حاجة تانية"]),
]

QUESTIONS = [
    "💬 إيه أكتر سهم كسبت منه في حياتك؟ احكيلنا 👇",
    "💬 لو معاك 10,000 جنيه النهارده، هتحطهم في أنهي سهم ومتلاقيش؟ 👇",
    "💬 إيه أكبر غلطة عملتها في البورصة واتعلمت منها؟ 👇",
    "💬 رأيكم في السوق الأسبوع ده؟ متفائلين ولا قلقانين؟ 👇",
    "💬 بتتابعوا البورصة منين؟ أبلكيشن، شاشة، ولا من الجروب هنا؟ 👇",
    "💬 مين هنا لسه بيبدأ في البورصة؟ قولنا إيه اللي محيرك وإحنا نساعدك 👇",
    "💬 إيه السهم اللي شايف إنه مظلوم وسعره أقل من قيمته؟ 👇",
]

TIPS = [
    "🧠 <b>نصيحة ميكافيلي:</b> ما تحطش كل فلوسك في سهم واحد. وزّع على 4–6 أسهم من قطاعات مختلفة.",
    "🧠 <b>نصيحة ميكافيلي:</b> حدد وقف الخسارة قبل ما تدخل الصفقة، مش بعد ما تخسر.",
    "🧠 <b>نصيحة ميكافيلي:</b> السوق بيكافئ الصبر. أغلب المكسب بييجي من الاحتفاظ، مش من كتر البيع والشرا.",
    "🧠 <b>نصيحة ميكافيلي:</b> ما تستثمرش فلوس هتحتاجها في خلال سنة.",
    "🧠 <b>نصيحة ميكافيلي:</b> الشايعة بتطلع السهم يوم، والأرباح بتطلعه سنين. ركّز على أرباح الشركة.",
    "🧠 <b>نصيحة ميكافيلي:</b> اقرا القوايم المالية للشركة قبل ما تشتري، حتى لو ملخص بسيط.",
    "🧠 <b>نصيحة ميكافيلي:</b> الخوف والطمع أكبر أعداء المستثمر. خليك بخطة واضحة.",
]


def todays_engagement(day: date) -> tuple[tuple[str, list[str]], str]:
    """Pick today's poll and (question or tip), rotating by date so it's stable within a day."""
    n = day.toordinal()
    poll = POLLS[n % len(POLLS)]
    extra = QUESTIONS[n % len(QUESTIONS)] if n % 2 else TIPS[n % len(TIPS)]
    return poll, extra


def random_greeting() -> str:
    return random.choice(["صباح الفل يا شباب ☀️", "صباح الأرباح 💰", "يوم أخضر إن شاء الله 🟢"])
