"""Auto-replies to common questions and daily engagement posts (polls, questions, tips)."""
import random
import re
from datetime import date

import yfinance as yf

from .market import ALL_NAMES as WATCHLIST

# ---------- auto-replies ----------

# (keywords, reply). The first rule with any keyword in the message wins.
SOCIAL = 6  # the first 6 rules are greetings/thanks/ok: only answered when talking to the bot

FAQ = [
    (["تمام", "ماشي", "اوك", "اوكي", "ok", "okay", "حاضر", "طيب", "حلو", "جميل", "عظيم", "فهمت", "تمام كده",
      "👍", "👌", "هههه", "ههههه", "😂", "🤣", "❤️", "🙏", "ربنا يخليك", "حبيبي", "يا حبيبي", "ايوه", "لا", "اه"],
     "👌 تحت أمرك. اكتب اسم أي سهم أو أي سؤال في البورصة وقت ما تحب. || "
     "تمام يا باشا ♟️ أنا هنا لو احتجت حاجة. || "
     "😄 أي خدمة. جرب تكتب «السوق عامل ايه» أو اسم سهم."),
    (["السلام عليكم", "سلام عليكم"], "وعليكم السلام ورحمة الله 🌹 أهلًا بيك في ميكافيلي البورصة ♟️"),
    (["صباح الخير", "صباح الفل", "صباحو"], "صباح الأرباح والفلوس 💰☀️"),
    (["مساء الخير", "مساء الفل"], "مساء الخير والأخضر 🟢🌙"),
    (["شكرا", "شكرًا", "متشكر", "تسلم", "ميرسي"], "العفو يا باشا 🙏 إحنا في الخدمة دايمًا"),
    (["ازيك", "إزيك", "ازيكم", "عامل ايه", "عامل إيه", "عامله ايه", "عاملين ايه", "اخبارك", "أخبارك", "هاي",
      "اهلا", "أهلا", "هلا", "كيفك", "شلونك", "ايه الدنيا", "الدنيا عامله ايه", "انت كويس", "انت تمام",
      "ايه الاحوال يا ميكا", "hello", "hi", "hey"],
     "الحمد لله تمام 🙏 تحب أحللك سهم؟ اكتب اسمه وبس، زي «جهينة» أو «COMI». || "
     "تمام والحمد لله 👌 وإنت؟ لو في سهم شاغلك اكتب اسمه وأنا أجيبلك أرقامه. || "
     "فل الفل ♟️ السوق شغال وأنا صاحي. اسألني عن أي سهم أو أي كلمة مش فاهمها."),
    (["التقرير امتى", "التقرير إمتى", "بتبعت امتى", "بتبعتو امتى", "ميعاد التقرير", "الساعة كام"],
     "📬 التقرير بيوصل كل يوم تداول (من الأحد للخميس) الساعة 3:30 العصر بعد قفلة السوق."),
    (["اشترك ازاي", "اشترك إزاي", "ازاي اشترك", "إزاي أشترك", "عاوز اشترك", "عايز اشترك"],
     "✅ التقرير اليومي ببلاش: ادخل على البوت ودوس Start. ولو تقصد الاشتراك المدفوع، اكتب للبوت في الخاص /pro."),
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


# how people actually spell it: «عامل اي», «ايش», «اييييه», «عاملل ايه» → one form
_COLLOQ_WORDS = {"اي": "ايه", "ايش": "ايه", "اية": "ايه", "ايه؟": "ايه", "اى": "ايه", "عايز": "عاوز",
                 "عايزه": "عاوز", "عاوزه": "عاوز", "انتا": "انت", "انتي": "انت", "ازاى": "ازاي", "ازاي؟": "ازاي",
                 "دلوقت": "دلوقتي", "النهرده": "النهارده", "انهارده": "النهارده", "النهاردة": "النهارده",
                 "دلوئتي": "دلوقتي", "دلؤتي": "دلوقتي", "النهارضه": "النهارده", "النهارد": "النهارده",
                 "كدا": "كده", "كدة": "كده", "اكدا": "كده", "دا": "ده", "دة": "ده", "ازاى": "ازاي", "ازي": "ازاي",
                 "ازاي؟": "ازاي", "لية": "ليه", "لية": "ليه", "ليه؟": "ليه", "امتى": "امتي", "امته": "امتي",
                 "فين؟": "فين", "اللى": "اللي", "الي": "اللي", "عشان": "علشان", "عشانن": "علشان", "علشن": "علشان",
                 "مفيش": "مفيش", "مافيش": "مفيش", "ميفيش": "مفيش", "معرفش": "مش عارف", "معرفتش": "مش عارف",
                 "مش فاهم": "مش فاهم", "مفهمتش": "مش فاهم", "مافهمتش": "مش فاهم", "بردو": "برضه", "برضو": "برضه",
                 "بردة": "برضه", "عاوزين": "عاوز", "عايزين": "عاوز", "حابب": "عاوز", "نفسي": "عاوز",
                 "اشترى": "اشتري", "اشتريه": "اشتري", "ابيعه": "ابيع", "ابيعو": "ابيع", "ادخله": "ادخل",
                 "ادخلو": "ادخل", "السهم": "السهم", "الاسهم": "الاسهم", "سهمي": "سهم", "اسهمي": "اسهم",
                 "بورصه": "البورصه", "البورصة": "البورصه", "بورصة": "البورصه", "الماركت": "السوق",
                 "ماركت": "السوق", "التريند": "الاتجاه", "تريند": "الاتجاه", "ستوب": "وقف", "استوب": "وقف",
                 "الاستوب": "الوقف", "تارجت": "هدف", "التارجت": "الهدف", "تارجيت": "هدف", "بروفيت": "مكسب",
                 "لوس": "خساره", "شارت": "الشارت", "تشارت": "الشارت", "الجراف": "الشارت", "جراف": "الشارت",
                 "مارجن": "الهامش", "المارجن": "الهامش", "كاش": "كاش", "ديفيدند": "توزيعات", "الديفيدند": "التوزيعات",
                 "سبليت": "تجزئه", "الاسبليت": "التجزئه", "بوي": "شرا", "سيل": "بيع", "اندكس": "المؤشر",
                 "الاندكس": "المؤشر", "فوليوم": "حجم التداول", "الفوليوم": "حجم التداول"}


def colloq(text: str) -> str:
    """Normalized text with everyday Egyptian spelling variants folded together (for chat and questions only,
    never for stock names: «اي فاينانس» is resolved from the original text)."""
    from .symbols import norm
    t = norm(text)
    t = re.sub(r"(.)\1{2,}", r"\1", t)          # stretched letters: «ايييه» → «ايه», «هههههه» stays «ه»-ish
    words = [_COLLOQ_WORDS.get(w, w) for w in t.split()]
    words = [w[:-1] if len(w) > 4 and w[-1] == w[-2] and w[-1] != "ه" and not w[-1].isdigit()
             and "\u0600" <= w[-1] <= "\u06FF" else w for w in words]  # «عاملل» (not «مكرر», «egx33»)
    return " ".join(words)


_FAQ_NORM: list | None = None


def faq_reply(t: str, c: str, addressed: bool) -> str | None:
    """The chat/FAQ rule for a message: raw keys on the raw text, or normalized keys as whole words."""
    global _FAQ_NORM
    if _FAQ_NORM is None:
        _FAQ_NORM = [[colloq(k) for k in keys if colloq(k)] for keys, _ in FAQ]
    padded = f" {c} "
    short = len(c.split()) <= 3
    for i, (keys, reply) in enumerate(FAQ):
        if not (addressed or i >= SOCIAL):
            continue
        # the «تمام / ماشي / 👍» rule only for a short message that is just that
        if i == 0:
            raw = t.strip()
            if (short and any(f" {k} " in padded for k in _FAQ_NORM[0])) or raw in keys or (raw and not c):
                return _pick(reply)
            continue
        if any((k in t) if not k.isascii() else re.search(rf"(?<![a-z]){re.escape(k)}(?![a-z])", t.lower())
               for k in keys) or any(f" {k} " in padded for k in _FAQ_NORM[i]):
            return _pick(reply)
    return None


def _pick(reply: str) -> str:
    return random.choice([r.strip() for r in reply.split(" || ")]) if " || " in reply else reply


def auto_reply(text: str, addressed: bool) -> str | None:
    """Reply for a free-text message, or None to stay quiet.
    `addressed`: private chat, a reply to the bot, or a mention — then we always answer.
    Markers: 'A:SYM' analysis, 'A~:SYM' analysis of a fuzzy guess, 'S:SYM,SYM' which-one buttons, 'SPEC' radar."""
    from .symbols import resolve, suggest
    t = text.strip()
    if any(k in t for k in ("مضاربة", "مضاربه", "مضاربات")):
        return "SPEC"
    asks_price = any(w in t for w in PRICE_WORDS)
    c = colloq(t)
    if not asks_price and addressed:   # «COMI عامل ايه» is the stock, not a «how are you» (2026-12-29)
        sym, exact = resolve(t)
        if sym and exact and (re.search(r"\b[A-Za-z]{3,5}\b", t) or len(t.split()) >= 2):
            return f"A:{sym}"
    if not asks_price:  # chit-chat and FAQs first, so 'شكرا' never becomes a stock
        r = faq_reply(t, c, addressed)
        if r:
            return r
    kb = None
    if addressed:
        from .mika_kb import match
        kb = max((m for m in (match(c), match(t)) if m), key=lambda m: m[1], default=None)
    if asks_price or addressed:
        sym, exact = resolve(t)
        if sym and exact:
            return f"A:{sym}"
        if kb and kb[1] >= 90:          # a real question («يعني إيه وقف خسارة») beats a fuzzy stock guess
            return f"K:{kb[0]}"
        if sym and addressed and (asks_price or len(t) <= 25):   # a guess is never posted unasked in a group
            return f"A~:{sym}"
        options = suggest(t)
        if options and (asks_price or addressed):
            return "S:" + ",".join(options)
    if kb:
        return f"K:{kb[0]}"
    if asks_price:
        r = faq_reply(t, c, addressed)
        if r:
            return r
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
    if (alias in AMBIGUOUS or alias.startswith("~")) and not any(k in text for k in STOCK_TALK):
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
