"""🎥 TikTok LIVE «ميكا لايف» — Mika answers the comments of the owner's TikTok live.

Runs on its own (Railway service, see live/Dockerfile), never inside the Telegram bot, never touches state:
- reads the comments, joins, follows, likes and gifts of TIKTOK_USER's live (TikTokLive library),
- answers: stocks (confirmed numbers only), the market now (breadth from two agreeing TradingView scans),
  top movers among the popular stocks (each confirmed by Yahoo + TradingView), market hours, beginner
  questions (support, resistance, stop loss, RSI, how to start…), greetings; anything else gets one polite
  "I only talk about the Egyptian stock market" line now and then,
- popular stocks are prefetched and refreshed every few minutes, so a stock answer is instant,
- speech: the phone's own voice (instant); an mp3 voice only if ELEVENLABS_API_KEY is set,
- serves the page the owner opens on the phone and shares with TikTok's «ألعاب الهاتف المحمول».

Env: TIKTOK_USER (without @), LIVE_KEY (secret for the owner's test link /ask), PORT,
     optional ELEVENLABS_API_KEY + ELEVENLABS_VOICE.
"""
import asyncio
import json
import logging
import os
import re
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from aiohttp import web

log = logging.getLogger("tiktok_live")

LIVE_DIR = Path(__file__).resolve().parent.parent / "live"
TIKTOK_USER = os.environ.get("TIKTOK_USER", "").lstrip("@").strip()
LIVE_KEY = os.environ.get("LIVE_KEY", "").strip()
ELEVEN_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVEN_VOICE = os.environ.get("ELEVENLABS_VOICE", "").strip()
AI_KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
AI_MODEL = os.environ.get("AI_MODEL", "claude-opus-5-5").strip()
GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "").strip()   # free Google AI (used when there is no Anthropic key)
AI_ON = bool(AI_KEY or GEMINI_KEY)

SAME_STOCK = 90      # the same stock is spoken at most once every 90 s (the card still shows at once)
PER_USER = 20        # one answer per viewer every 20 s
MAX_QUEUE = 8
GAP = 1.5            # seconds between two answers
IDLE_EVERY = 75      # with no questions, Mika says something every 75 s
CACHE_AGE = 240      # a confirmed stock answer is reused for 4 minutes
POPULAR = ["COMI", "TMGH", "FWRY", "HRHO", "EFIH", "SWDY", "ETEL", "ABUK", "EAST", "ORAS", "PHDC", "EMFD",
           "JUFO", "ESRS", "AMOC", "SKPC", "CIEB", "BTFH", "MASR", "OCDI", "EGAL", "ISPH", "CCAP", "ADIB", "ORWE"]


def cairo_now() -> datetime:
    return datetime.now(ZoneInfo("Africa/Cairo"))


def in_session(now: datetime | None = None) -> bool:
    now = now or cairo_now()
    return now.weekday() in (6, 0, 1, 2, 3) and (10, 0) <= (now.hour, now.minute) < (14, 30)


# ---------------- what is the comment about? ----------------

def _has(t: str, words) -> bool:
    return any(w in t for w in words)


ADVICE = ("اشتري ايه", "اشتري إيه", "اشتري اي", "انصحني", "توصية", "توصيه", "توصيات", "ادخل في ايه",
          "ادخل ف ايه", "ابيع ولا", "اشتري ولا", "اخش في ايه", "هيطلع امتى", "هيطير", "اشتريه", "ابيعه")
MARKET = ("السوق عامل", "السوق عامله", "السوق النهارده", "البورصه عامله", "البورصة عاملة", "البورصة النهارده",
          "البورصه النهارده", "حال السوق", "السوق ايه", "السوق إيه", "المؤشر", "egx30", "EGX30", "egx 30",
          "السوق طالع", "السوق نازل", "السوق اخضر", "السوق احمر", "السوق أخضر", "السوق أحمر", "اخبار السوق")
TOP_UP = ("اعلى سهم", "أعلى سهم", "اكتر سهم طالع", "أكتر سهم طالع", "الاسهم الطالعه", "الأسهم الطالعة",
          "ايه الطالع", "إيه الطالع", "مين طالع", "الاخضر", "الأخضر", "الصاعده", "الصاعدة", "اقوى سهم", "أقوى سهم")
TOP_DOWN = ("اكتر سهم نازل", "أكتر سهم نازل", "الاسهم النازله", "الأسهم النازلة", "مين نازل", "الهابطه",
            "الهابطة", "اضعف سهم", "أضعف سهم", "ايه النازل", "إيه النازل")
GREET = ("السلام عليكم", "سلام عليكم", "صباح الخير", "مساء الخير", "هاي", "هلا", "اهلا", "أهلا", "ازيك",
         "إزيك", "ازيكم", "مرحبا", "hello", "hi ", "منور", "منوره", "تحياتي", "عامل ايه", "عامله ايه", "عاملين ايه", "اخبارك", "كيفك", "ايه الدنيا")
QUESTIONY = ("؟", "?", "ايه", "إيه", "ازاي", "إزاي", "امتى", "إمتى", "ليه", "فين", "مين", "كام", "هل ")

# the built-in answers (FAQ) live in bot/mika_kb.py

ADVICE_LINE = ("أنا مش بدي توصيات شراء أو بيع، ومحدش يقدر يضمن سهم هيطلع. "
               "اكتب اسم السهم اللي في بالك، وأنا أقولك سعره والدعم والمقاومة وقراءته الفنية.")
OFFTOPIC_LINE = "أنا بتكلم في البورصة المصرية بس. اكتب اسم أي سهم أو اسأل عن السوق، وأنا أرد عليك على طول."
IDLE_LINES = [
    "اكتب اسم أي سهم مصري في التعليقات، وأنا أقولك سعره دلوقتي والدعم والمقاومة.",
    "ممكن تسألني: السوق عامل إيه؟ أو إيه أكتر سهم طالع؟ أو يعني إيه وقف خسارة؟",
    "الأرقام هنا متأكدة من مصدرين، ولو مش متأكدة مش هقول رقم.",
    "لو عجبك اللايف، دوس متابعة عشان تعرف لما نفتح تاني.",
    "تنبيه: الكلام هنا قراءة فنية آلية، مش توصية شراء أو بيع.",
    "جرب تكتب كود السهم بالإنجليزي، زي COMI أو TMGH أو FWRY.",
]


# every stock listed on the EGX (TradingView's list, loaded at start): ticker -> English name
EGX_ALL: dict[str, str] = {}
STOCK_WORDS = ("سهم", "اسهم", "أسهم", "سعر", "تحليل", "شركة", "شركه", "بنك", "stock", "price", "؟", "?")
CHAT = {"الله", "عليك", "عليكم", "يا", "باشا", "حلو", "حلوه", "جامد", "جميل", "تمام", "منور", "منوره", "حبيبي",
        "ربنا", "يارب", "والله", "شكرا", "برافو", "اوي", "خالص", "كده", "ده", "دي", "انا", "انت", "احنا", "هو",
        "هي", "مش", "ايوه", "لا", "ايه", "اللي", "عشان", "بس", "كمان", "لسه", "فين", "ليه", "امتى", "مين"}
MONEY = ("فلوس", "استثمار", "استثمر", "اكسب", "مكسب", "خسرت", "خساره", "خسارة", "ربح", "ارباح", "أرباح", "ذهب",
         "دهب", "دولار", "جنيه", "فايده", "فائدة", "شهادات", "بورصه", "بورصة", "سوق", "سهم", "اسهم", "أسهم",
         "شركه", "شركة", "بنك", "تداول", "محفظه", "محفظة", "مضارب", "invest", "stock", "money")
MIKA = ("ميكا", "mika", "ميكافيلي", "يا بوت", "البوت")


def load_egx_list() -> int:
    """All EGX tickers with their English names, so Mika knows stocks beyond the bot's own list."""
    import requests
    from .market import TV_URL
    try:
        r = requests.post(TV_URL, timeout=20, json={"columns": ["name", "description"], "range": [0, 1000]})
        r.raise_for_status()
        for row in r.json().get("data", []):
            sym, desc = row["d"]
            if sym and re.fullmatch(r"[A-Z0-9]{2,6}", str(sym)):
                EGX_ALL[str(sym)] = str(desc or sym)
    except Exception:
        log.warning("couldn't load the EGX list from TradingView")
    return len(EGX_ALL)


def _norm_en(t: str) -> str:
    t = re.sub(r"[^a-z0-9 ]", " ", t.lower())
    t = re.sub(r"\b(co|company|egypt|egyptian|for|the|and|of|s a e|sae|holding|holdings|group|inc|ltd)\b", " ", t)
    return re.sub(r"\s+", " ", t).strip()


EN_WORDS = set("""hello good nice love live mika what when where how much many best gold free help news
thanks thank cool okay yeah yes nope fine done stop loss sell will soon come here like follow share stock price
gift wow lol haha hhhh plus buy than then this that they them your mine more most less time money bank cash
""".split())


def _osa(a: str, b: str) -> int:
    """Edit distance with swapped neighbours counting as one typo."""
    d = [[i + j if i * j == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]


def ticker_typo(w: str, known) -> str | None:
    """The one ticker `w` is a single typo away from. Several → the bot's own / popular ones, else None."""
    from .symbols import STOCKS
    if len(w) < 4:
        return None
    near = [k for k in known if len(k) >= 4 and abs(len(k) - len(w)) <= 1 and _osa(w, k) == 1]
    if len(near) > 1:
        same = [k for k in near if k[:2] == w[:2]] or near
        near = [k for k in same if k in POPULAR] or [k for k in same if k in STOCKS] or same
    return near[0] if len(near) == 1 else None


def find_stock(text: str) -> str | None:
    """The stock a comment is about: Arabic/English names, nicknames, tickers, small typos. None if unsure."""
    from difflib import SequenceMatcher
    from .engage import group_mention
    from .symbols import STOCKS, resolve
    t = text.strip()
    known = set(STOCKS) | set(EGX_ALL)
    sym = group_mention(t)  # exact names (needs stock talk for everyday words like «الشمس»)
    if sym:
        return sym
    for w in re.findall(r"\b[A-Z]{3,5}\b", t):  # a capital ticker anywhere: "FWRY", "ZEOT"
        if w in known:
            return w
    # a ticker with one wrong letter: "MTEE" → MTIE, "COMY" → COMI (capitals anywhere, or the whole comment)
    lat = re.findall(r"\b[A-Za-z]{4,5}\b", t)
    only = re.fullmatch(r"\s*(?:(?:سعر|سهم|تحليل)\s*)?([A-Za-z]{4,5})\s*[؟?!.]*\s*", t)
    for w in lat:
        if (w.isupper() or (only and only.group(1) == w)) and w.lower() not in EN_WORDS:
            hit = ticker_typo(w.upper(), known)
            if hit:
                return hit
    m = re.fullmatch(r"(?:(?:سعر|سهم|تحليل|ايه|إيه)\s*)?([A-Za-z]{3,5})\s*(?:(?:عامل|عامله)\s*(?:ايه|إيه)?)?\s*[؟?!.]*", t)
    if m and m.group(1).upper() in known:  # only a ticker in small letters: "comi", "سعر fwry؟"
        return m.group(1).upper()
    from .symbols import ALIASES, _strip_al, _words, norm, suggest
    en = _norm_en(t)
    # a full English company name typed in: "east delta flour mills", "south valley cement"
    if len(en) >= 8:
        for s_, desc in EGX_ALL.items():
            d = _norm_en(desc)
            if len(d) >= 8 and (d in en or en in d):
                return s_
    # on a stock live a short comment that IS a name counts, even names that are everyday words (الشمس, التجاري)
    joined = " ".join(_words(t))
    if joined and len(joined.split()) <= 4:
        best = None
        for alias, s_ in ALIASES.items():
            if f" {alias} " in f" {joined} " and (best is None or len(alias) > len(best[0])):
                best = (alias, s_)
        if best and (len(joined.split()) <= 2 or len(best[0].split()) >= 2):
            return best[1]
    # typos: compare 1–3 word chunks (chat words removed) with every name; strict, so chat never becomes a stock
    words = [w for w in _words(t) if w not in CHAT and len(w) >= 3]
    if words and len(words) <= 5:
        chunks = {" ".join(words[i:i + n]) for n in (1, 2, 3) for i in range(len(words) - n + 1)}
        chunks |= {_strip_al(c) for c in chunks}
        score, hit = 0.0, None
        for c in chunks:
            if len(c) < 4:
                continue
            for alias, s_ in ALIASES.items():
                if len(alias) < 4 or abs(len(alias) - len(c)) > 3:
                    continue
                r = SequenceMatcher(None, c, alias).ratio()
                if r > score:
                    score, hit = r, s_
        if hit and score >= (0.86 if len(words) > 2 else 0.8):
            return hit
    # one word that fits several companies (اوراسكوم): the best-known one
    opts = suggest(t)
    if opts and len(_words(t)) <= 3:
        pop = [o for o in opts if o in POPULAR]
        return (pop or opts)[0]
    # English names of the rest of the market (TradingView's list), with typos
    if len(en) >= 5 and re.search(r"[a-z]", en):
        best, score = None, 0.0
        for s_, desc in EGX_ALL.items():
            d = _norm_en(desc)
            if d:
                r = SequenceMatcher(None, en, d).ratio()
                if r > score:
                    best, score = s_, r
        if best and score >= 0.84:
            return best
    return None


def what_is_asked(text: str) -> tuple[str, str | None] | None:
    """(kind, detail) — kinds: stock, market, top_up, top_down, faq, advice, greet, ask; None = ignore."""
    t = (text or "").strip()
    if not t or len(t) > 200:
        return None
    from .franco import to_arabic
    t = to_arabic(t)          # «el borsa 3amla eh» → Arabic letters (tickers and other Latin words kept)
    low = t.lower()
    from .engage import colloq
    c = colloq(t)
    cw = set(c.split())
    if _has(low, [m.lower() for m in MARKET]) or (
            cw & {"السوق", "سوق", "البورصه", "بورصه", "الموشر", "الماركت"}
            and cw & {"ماله", "مالو", "عامل", "عامله", "ايه", "اخباره", "حال", "وضع", "رايح", "النهارده", "دلوقتي",
                      "الايام", "اليومين", "احمر", "اخضر"}
            and not cw & {"يعني", "معني", "اشرح"} and not find_stock(t)):
        return "market", None
    if _has(t, TOP_UP):
        return "top_up", None
    if _has(t, TOP_DOWN):
        return "top_down", None
    from . import mika_kb
    kb = mika_kb.match(t, fuzzy=False) or (mika_kb.match(c, fuzzy=False) if c != t else None)
    sym = find_stock(t)
    if sym and kb and not mika_kb.entry(kb[0])[2] and kb[1] >= 100 and not re.search(r"\b[A-Z]{3,5}\b", t):
        # both a stock name and a topic: the longer exact phrase wins («ام ام جروب» is a stock, not «جروب»)
        from .symbols import ALIASES, norm
        nt = f" {norm(t)} "
        name = max((len(a) for a, s_ in ALIASES.items() if s_ == sym and f" {a} " in nt), default=0)
        if name <= kb[1] - 100:
            sym = None
    if sym:
        return "stock", sym  # «الدعم بتاع التجاري» → the stock; «مصر للمقاصه» → the explanation
    if _has(t, ADVICE) and not (kb and kb[1] >= 100 + 8):
        return "advice", None
    if kb:
        return "faq", str(kb[0])
    if (_has(low + " ", GREET) or _has(c + " ", GREET)) and len(t) <= 40:
        return "greet", None
    kb = mika_kb.match(t, fuzzy=True) or mika_kb.match(c, fuzzy=True)  # typos: «وقف الخصاره», «الكبون»
    if kb:
        return "faq", str(kb[0])
    if AI_ON and len(cw) >= 3 and re.search(r"[\u0600-\u06FF]", t):
        return "ask", None   # a real sentence with the AI on: Mika tries (the AI says politely if it's off-topic)
    if (_has(t, QUESTIONY) and len(t) >= 5) or _has(low, MIKA) or (_has(low, MONEY) and len(t) >= 6):
        return "ask", None
    return None


# ---------------- answers ----------------

def stock_answer(sym: str, hist=None) -> dict | None:
    """Confirmed numbers for one stock, or None (then nothing is said about it)."""
    from .analysis import get_history, metrics, score, verdict
    from .market import MAX_DAY_MOVE
    from .symbols import display, px
    if hist is None:
        hist = get_history(sym)
    if hist is None or not hist.attrs.get("confirmed"):
        log.warning("%s: price not confirmed by both sources, no answer", sym)
        return None
    m = metrics(hist)
    if not (m["last"] > 0 and abs(m["chg"]) <= MAX_DAY_MOVE):
        return None
    sc = score(m)[0]
    live = m["date"] == cairo_now().strftime("%Y-%m-%d")
    when = "النهارده" if live else f"آخر إقفال يوم {m['date']}"
    move = "ثابت" if abs(m["chg"]) < 0.005 else (f"طالع {abs(m['chg']):.2f} في المية" if m["chg"] > 0
                                                 else f"نازل {abs(m['chg']):.2f} في المية")
    name = display(sym)
    if name == sym:
        name = EGX_ALL.get(sym, sym)
    v = verdict(sc)
    v_plain = re.sub(r"[^\w\s—-]", "", v).replace("—", "،").strip()
    speech = (f"{name}. {when}: السعر {px(m['last'])} جنيه، {move}. "
              f"الدعم عند {px(m['lo20'])}، والمقاومة عند {px(m['hi20'])}. "
              f"القراءة الفنية: {v_plain}. ده مش توصية شراء أو بيع.")
    return {"kind": "stock", "sym": sym, "name": name, "price": px(m["last"]), "pct": round(m["chg"], 2),
            "date": m["date"], "live": live, "support": px(m["lo20"]), "resistance": px(m["hi20"]),
            "verdict": v, "score": sc, "speech": speech}


def market_answer() -> dict | None:
    """Breadth and turnover of today's session from two TradingView scans that agree, or None."""
    from .session import _agree, _scan
    if not in_session() and cairo_now().hour < 10 or cairo_now().weekday() in (4, 5):
        return info("السوق دلوقتي", "البورصة مقفولة دلوقتي. بتفتح الساعة 10 الصبح من الأحد للخميس. "
                                    "اسألني عن أي سهم وأقولك آخر إقفال له.")
    a = _scan()
    time.sleep(2)
    b = _scan()
    if not a or not b or not _agree(a, b) or a["up"] + a["down"] < 50:
        return None
    up, down = b["up"], b["down"]
    mood = ("أغلب الأسهم طالعة، السوق إيجابي" if up > 1.5 * down else
            "أغلب الأسهم نازلة، فيه ضغط بيع" if down > 1.5 * up else "السوق متوازن، طالع ونازل قريبين من بعض")
    closed = "" if in_session() else " الجلسة خلصت، ودي أرقام النهارده."
    text = f"🟢 {up} سهم طالع · 🔴 {down} نازل · ⚪ {b['flat']} ثابت\n💰 التداول حوالي {b['value'] / 1e9:.1f} مليار جنيه"
    speech = (f"السوق النهارده: {up} سهم طالع، و{down} سهم نازل. {mood}. قيمة التداول حوالي "
              f"{b['value'] / 1e9:.1f} مليار جنيه.{closed} ده مش توصية شراء أو بيع.")
    return {"kind": "info", "title": f"📊 السوق النهارده: {mood}", "text": text, "speech": speech}


def info(title: str, text: str, speech: str | None = None) -> dict:
    return {"kind": "info", "title": title, "text": text, "speech": speech or text}


async def tts(text: str) -> bytes | None:
    """mp3 voice from ElevenLabs if a key is set; otherwise None and the phone speaks (instant)."""
    if not (ELEVEN_KEY and ELEVEN_VOICE):
        return None
    import aiohttp
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=6)) as s:
            async with s.post(f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN_VOICE}",
                              headers={"xi-api-key": ELEVEN_KEY},
                              json={"text": text, "model_id": "eleven_flash_v2_5"}) as r:
                if r.status == 200:
                    return await r.read()
                log.warning("ElevenLabs answered %s", r.status)
    except Exception as e:
        log.warning("ElevenLabs failed (%s): phone voice", type(e).__name__)
    return None


# ---------------- Mika's brain for every other question (Claude) ----------------

AI_SYSTEM = """أنت «ميكا»، شخصية كرتون بتقدم لايف على تيك توك عن البورصة المصرية لحساب «ميكافيلي البورصة».
المشاهدين بيكتبوا تعليقات وإنت بترد عليها بالصوت، فالرد هيتقري بصوت عالي.

طريقة الرد:
- بالعامية المصرية، ودود وخفيف ومحترم، وبتنادي اللي سأل باسمه أحيانا.
- قصير: جملة لـ 3 جمل، أقل من 45 كلمة. من غير إيموجي ولا رموز ولا نقط أو ترقيم في أول السطر.
- لو السؤال عن البورصة أو الاستثمار أو الاقتصاد أو الفلوس: جاوب بمعلومة مفيدة وبسيطة.
- لو السؤال بعيد عن الموضوع (كورة، سياسة، دين، حاجات شخصية): رد بلطف في جملة إنك بتتكلم في البورصة بس، واقترح سؤال عن سهم.
- لو حد بيهزر أو بيشتم: رد بهدوء وخفة دم ومن غير ما تزعل.

ممنوع تماما:
- أي رقم (سعر، نسبة، نقاط، تاريخ، قيمة) مش مكتوب بالحرف في «بيانات متأكدة» اللي جاية مع السؤال. لو السؤال محتاج رقم مش موجود، قول للمشاهد يكتب اسم السهم في التعليقات عشان تجيب له السعر المتأكد، أو إنك مش متأكد من الرقم.
- توصيات شراء أو بيع، أو توقع إن سهم هيطلع أو هينزل، أو وعود بمكسب. لو حد طلب ده قول إنك مش بتدي توصيات.
- تخترع أخبار أو معلومات عن شركة. لو مش متأكد قول إنك مش متأكد.
- تقول إنك نموذج ذكاء اصطناعي من شركة معينة؛ إنت «ميكا»، بوت ميكافيلي البورصة.

لو كلامك عن سهم معين أو عن قرار استثمار، اختم بـ «ده مش توصية شراء أو بيع»."""


def _numbers(text: str) -> list[str]:
    text = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,"))
    return [n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


def numbers_ok(reply: str, data: str) -> bool:
    """Every number in Mika's reply must appear in the confirmed data (small counts like «3 حاجات» are fine)."""
    allowed = set(_numbers(data))
    for n in _numbers(reply):
        if n in allowed:
            continue
        if "." not in n and int(n) <= 12 and not re.search(re.escape(n) + r"\s*(%|في المي|جنيه|ج\.م|نقط)", reply):
            continue
        return False
    return True


async def ai_answer(nick: str, question: str, data: str) -> str | None:
    """Claude answers a viewer's question in Egyptian Arabic, or None (no key, refusal, error, bad numbers)."""
    if not AI_ON:
        return None
    user = f"بيانات متأكدة (الأرقام الوحيدة المسموح تقولها):\n{data}\n\nالمشاهد «{nick}» كتب في التعليقات:\n{question}"
    if not AI_KEY:
        from .ai import _gemini
        text = await asyncio.to_thread(_gemini, user, AI_SYSTEM, 300, 12)
        return _clean_live(text, data)
    import anthropic
    client = anthropic.AsyncAnthropic(api_key=AI_KEY, timeout=15.0, max_retries=1)
    try:
        r = await client.beta.messages.create(
            model=AI_MODEL, max_tokens=1024,
            betas=["server-side-fallback-2026-07-01"], fallbacks="default",
            output_config={"effort": "low"},
            system=[{"type": "text", "text": AI_SYSTEM, "cache_control": {"type": "ephemeral"}}],
            messages=[{"role": "user", "content": user}],
        )
    except anthropic.APIStatusError as e:
        log.warning("AI answer failed (%s)", e.status_code)
        return None
    except anthropic.APIConnectionError:
        log.warning("AI answer failed (connection)")
        return None
    if r.stop_reason == "refusal":
        return None
    text = " ".join(b.text for b in r.content if b.type == "text").strip()
    return _clean_live(text, data)


def _clean_live(text: str | None, data: str) -> str | None:
    if not text:
        return None
    text = re.sub(r"[*#_`>]", "", text).strip()
    if not text or len(text) > 400:
        return None
    if not numbers_ok(text, data):
        log.warning("AI reply dropped: a number not in the confirmed data: %r", text[:120])
        return None
    return text


class Live:
    def __init__(self):
        self.listeners: set[asyncio.Queue] = set()
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=MAX_QUEUE)
        self.audio: dict[str, bytes] = {}
        self.cache: dict[str, tuple[float, dict]] = {}   # sym -> (time, confirmed answer)
        self.spoken: dict[str, float] = {}
        self.last_user: dict[str, float] = {}
        self.last_kind: dict[str, float] = {}
        self.last_said = time.monotonic()
        self.idle_i = 0
        self.connected = False
        self.answered = 0
        self.viewers = 0
        self.history: list[dict] = []
        self.seq = 0
        self.market: tuple[float, dict] | None = None

    # ----- push to the page -----
    def push(self, ev: dict):
        self.seq += 1
        ev["seq"], ev["t"] = self.seq, time.monotonic()
        if ev.get("kind") not in ("toast", "ticker"):
            self.history = (self.history + [ev])[-20:]
        for q in list(self.listeners):
            q.put_nowait(ev)

    def toast(self, text: str):
        self.push({"kind": "toast", "text": text})

    # ----- incoming -----
    def comment(self, user: str, nick: str, text: str, test: bool = False) -> str:
        asked = what_is_asked(text)
        if not asked:
            return "ignored"
        kind, detail = asked
        now = time.monotonic()
        if not test and now - self.last_user.get(user, -1e9) < PER_USER:
            return "user cooldown"
        # greetings and off-topic lines are said now and then, not to every comment
        gap = {"greet": 25, "advice": 45, "market": 60, "top_up": 60, "top_down": 60,
               "ask": 6 if AI_ON else 60}.get(kind, 0)
        if not test and gap and now - self.last_kind.get(kind, -1e9) < gap:
            return "kind cooldown"
        try:
            self.queue.put_nowait({"kind": kind, "detail": detail, "nick": nick, "q": text[:80]})
        except asyncio.QueueFull:
            return "queue full"
        self.last_user[user] = now
        if gap:
            self.last_kind[kind] = now
        return "queued"

    # ----- answers -----
    async def get_stock(self, sym: str) -> dict | None:
        hit = self.cache.get(sym)
        if hit and time.monotonic() - hit[0] < CACHE_AGE:
            return dict(hit[1])
        try:
            ans = await asyncio.wait_for(asyncio.to_thread(stock_answer, sym), timeout=25)
        except asyncio.TimeoutError:
            log.warning("%s: data took too long, no answer", sym)
            return None
        if ans:
            self.cache[sym] = (time.monotonic(), ans)
            return dict(ans)
        return None

    async def build(self, item: dict) -> dict | None:
        kind, nick = item["kind"], item["nick"]
        if kind == "stock":
            ans = await self.get_stock(item["detail"])
            if not ans:
                return None
            if time.monotonic() - self.spoken.get(ans["sym"], -1e9) < SAME_STOCK:
                ans["speech"] = f"{ans['name']}، السعر {ans['price']} زي ما قلت من شوية."
            self.spoken[ans["sym"]] = time.monotonic()
            ans["speech"] = f"{nick} بيسأل عن " + ans["speech"]
            return ans
        if kind == "market":
            try:
                ans = await asyncio.wait_for(asyncio.to_thread(market_answer), timeout=30)
            except asyncio.TimeoutError:
                return None
            if ans:
                self.market = (time.monotonic(), ans)
            return ans
        if kind in ("top_up", "top_down"):
            rows = [a for t, a in self.cache.values() if time.monotonic() - t < CACHE_AGE * 2 and a["live"]]
            if len(rows) < 8:
                return info("الأسهم الطالعة والنازلة", "لسه بجمع أسعار الأسهم المتأكدة، اسألني كمان دقيقة.")
            rows.sort(key=lambda a: a["pct"], reverse=(kind == "top_up"))
            pick = [a for a in rows if (a["pct"] > 0 if kind == "top_up" else a["pct"] < 0)][:3]
            if not pick:
                return info("دلوقتي", "مفيش سهم " + ("طالع" if kind == "top_up" else "نازل")
                            + " من الأسهم المشهورة دلوقتي.")
            word = "الأقوى" if kind == "top_up" else "الأضعف"
            lines = "\n".join(f"{'🟢' if a['pct'] > 0 else '🔴'} {a['name']}  {a['price']}  ({a['pct']:+.2f}%)" for a in pick)
            speech = f"{word} من الأسهم المشهورة دلوقتي: " + "، ".join(
                f"{a['name']} {'طالع' if a['pct'] > 0 else 'نازل'} {abs(a['pct']):.2f} في المية" for a in pick)
            return info(f"{'🚀' if kind == 'top_up' else '📉'} {word} من أشهر 25 سهم", lines,
                        speech + ". ده مش توصية شراء أو بيع.")
        if kind == "faq":
            from .mika_kb import entry
            title, text, _ok = entry(int(item["detail"]))
            key = "faq" + item["detail"]
            if time.monotonic() - self.last_kind.get(key, -1e9) < 45:
                return None  # the same explanation was just said
            self.last_kind[key] = time.monotonic()
            said = re.sub(r"\s*\(.*?\)", "", title).rstrip("؟?")
            return info(f"💡 {title}", text, f"{nick} بيسأل عن {said}. {text}")
        if kind == "advice":
            return info("⚠️ مش بدي توصيات", ADVICE_LINE)
        if kind == "greet":
            return info(f"👋 أهلا يا {nick}", "اكتب اسم أي سهم وأنا أرد عليك على طول.",
                        f"أهلا يا {nick}، منور اللايف. اكتب اسم أي سهم وأنا أرد عليك على طول.")
        if kind == "ask":
            text = await ai_answer(nick, item["q"], self.data_block())
            if text:
                return {"kind": "info", "title": "💬 ميكا بترد", "text": text, "speech": text}
            if time.monotonic() - self.last_kind.get("offtopic", -1e9) < 60:
                return None
            self.last_kind["offtopic"] = time.monotonic()
            return info("🙏 أنا بتكلم في البورصة بس", OFFTOPIC_LINE)
        return None

    def data_block(self) -> str:
        """The only numbers Mika's AI may say: confirmed prices of the popular stocks, the market picture, hours."""
        now = cairo_now()
        lines = [f"الوقت دلوقتي في القاهرة: {now:%H:%M}، يوم {['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'][now.weekday()]}.",
                 "مواعيد البورصة المصرية: من الأحد للخميس، من 10 الصبح لحد 2:30 الضهر.",
                 "الجلسة " + ("شغالة دلوقتي." if in_session(now) else "مقفولة دلوقتي.")]
        if self.market and time.monotonic() - self.market[0] < 900:
            lines.append("السوق: " + self.market[1]["speech"].replace(" ده مش توصية شراء أو بيع.", ""))
        rows = [a for t, a in self.cache.values() if time.monotonic() - t < CACHE_AGE * 2]
        if rows:
            lines.append("أسعار متأكدة من مصدرين (السهم: السعر بالجنيه، التغير، تاريخ السعر، الدعم، المقاومة، القراءة الفنية):")
            for a in rows:
                v = re.sub(r"[^\w\s]", "", a["verdict"]).strip()
                lines.append(f"- {a['name']} ({a['sym']}): {a['price']} جنيه، {a['pct']:+.2f}%، {a['date']}، "
                             f"دعم {a['support']}، مقاومة {a['resistance']}، {v}")
        return "\n".join(lines)

    async def worker(self):
        while True:
            try:
                item = await asyncio.wait_for(self.queue.get(), timeout=5)
            except asyncio.TimeoutError:
                if time.monotonic() - self.last_said > IDLE_EVERY and self.listeners:
                    line = IDLE_LINES[self.idle_i % len(IDLE_LINES)]
                    self.idle_i += 1
                    await self.say({"kind": "idle", "text": line, "speech": line})
                continue
            try:
                self.push({"kind": "thinking", "nick": item["nick"], "q": item["q"]})
                ans = await self.build(item)
                if not ans:
                    continue  # not confirmed: say nothing
                ans.update(nick=item["nick"], q=item["q"])
                await self.say(ans)
                self.answered += 1
                await asyncio.sleep(GAP)
            except Exception:
                log.exception("answer failed")

    async def say(self, ans: dict):
        log.info("saying: %s", ans["speech"][:90])
        mp3 = await tts(ans["speech"])
        ans["id"] = f"{time.monotonic_ns():x}"
        if mp3:
            self.audio[ans["id"]] = mp3
            ans["audio"] = f"/audio/{ans['id']}.mp3"
            while len(self.audio) > 30:
                self.audio.pop(next(iter(self.audio)))
        ans["at"] = cairo_now().strftime("%H:%M")
        self.last_said = time.monotonic()
        self.push(ans)

    # ----- popular stocks, kept fresh: instant answers + the ticker on screen -----
    async def prefetch(self):
        while True:
            for sym in POPULAR:
                hit = self.cache.get(sym)
                if hit and time.monotonic() - hit[0] < CACHE_AGE - 30:
                    continue
                try:
                    ans = await asyncio.wait_for(asyncio.to_thread(stock_answer, sym), timeout=25)
                    if ans:
                        self.cache[sym] = (time.monotonic(), ans)
                except Exception:
                    pass
                await asyncio.sleep(1)
            rows = [a for t, a in self.cache.values() if time.monotonic() - t < CACHE_AGE * 2]
            if rows:
                self.push({"kind": "ticker", "items": [{"sym": a["sym"], "price": a["price"], "pct": a["pct"]}
                                                       for a in rows]})
            await asyncio.sleep(60)

    # ----- TikTok connection -----
    async def tiktok(self):
        if not TIKTOK_USER:
            log.warning("TIKTOK_USER not set: only the /ask test link works")
            return
        from TikTokLive import TikTokLiveClient
        from TikTokLive.events import (CommentEvent, ConnectEvent, DisconnectEvent, FollowEvent, GiftEvent,
                                       JoinEvent, RoomUserSeqEvent)
        while True:
            client = TikTokLiveClient(unique_id=f"@{TIKTOK_USER}")

            def nick_of(u) -> str:
                return (getattr(u, "nickname", "") or getattr(u, "unique_id", "") or "صديق").strip()[:24]

            @client.on(ConnectEvent)
            async def _on_connect(_):
                self.connected = True
                log.info("connected to @%s's live", TIKTOK_USER)

            @client.on(DisconnectEvent)
            async def _on_disconnect(_):
                self.connected = False

            @client.on(CommentEvent)
            async def _on_comment(ev):
                u = ev.user
                uid = str(getattr(u, "id", "") or getattr(u, "unique_id", ""))
                r = self.comment(uid, nick_of(u), ev.comment or "")
                if r != "ignored":
                    log.info("comment %r -> %s", (ev.comment or "")[:60], r)

            @client.on(JoinEvent)
            async def _on_join(ev):
                self.toast(f"👋 {nick_of(ev.user)} دخل اللايف")

            @client.on(FollowEvent)
            async def _on_follow(ev):
                self.toast(f"❤️ {nick_of(ev.user)} عمل متابعة، شكرا!")

            @client.on(GiftEvent)
            async def _on_gift(ev):
                try:
                    if getattr(ev.gift, "streakable", False) and getattr(ev, "streaking", False):
                        return
                except Exception:
                    pass
                self.toast(f"🎁 شكرا يا {nick_of(ev.user)} على الهدية!")

            @client.on(RoomUserSeqEvent)
            async def _on_viewers(ev):
                self.viewers = int(getattr(ev, "total_user", 0) or getattr(ev, "m_total", 0) or 0)

            try:
                await client.connect()  # returns when the live ends
            except Exception as e:
                log.info("not live yet / disconnected (%s): retrying in 20s", type(e).__name__)
            self.connected = False
            await asyncio.sleep(20)


LIVE = Live()


async def page(_req):
    return web.FileResponse(LIVE_DIR / "page.html", headers={"Cache-Control": "no-store"})


async def manifest(_req):
    return web.json_response({"name": "ميكا لايف", "short_name": "ميكا لايف", "start_url": "/",
                              "display": "fullscreen", "orientation": "portrait",
                              "background_color": "#050b07", "theme_color": "#050b07",
                              "icons": [{"src": "/icon.svg", "sizes": "any", "type": "image/svg+xml"}]})


async def icon(_req):
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" '
           'fill="#050b07"/><rect x="18" y="16" width="64" height="68" rx="14" fill="none" stroke="#b6ff3b" '
           'stroke-width="6"/><circle cx="38" cy="42" r="7" fill="#fff"/><circle cx="62" cy="42" r="7" fill="#fff"/>'
           '<rect x="38" y="60" width="24" height="6" rx="3" fill="#b6ff3b"/></svg>')
    return web.Response(text=svg, content_type="image/svg+xml")


async def events(req):
    resp = web.StreamResponse(headers={"Content-Type": "text/event-stream", "Cache-Control": "no-cache",
                                       "X-Accel-Buffering": "no"})
    await resp.prepare(req)
    q: asyncio.Queue = asyncio.Queue()
    LIVE.listeners.add(q)
    try:
        await resp.write(f"event: status\ndata: {json.dumps(status_dict())}\n\n".encode())
        rows = [a for t, a in LIVE.cache.values() if time.monotonic() - t < CACHE_AGE * 2]
        if rows:
            q.put_nowait({"kind": "ticker", "seq": 0,
                          "items": [{"sym": a["sym"], "price": a["price"], "pct": a["pct"]} for a in rows]})
        # the phone's connection drops now and then: replay what it missed (last 60 s only)
        last = int(req.headers.get("Last-Event-ID") or 0)
        for ev in LIVE.history:
            if ev["seq"] > last and time.monotonic() - ev["t"] < 60 and ev["kind"] != "thinking":
                q.put_nowait(ev)
        while True:
            try:
                ev = await asyncio.wait_for(q.get(), timeout=10)
                data = json.dumps(ev, ensure_ascii=False)
                await resp.write((f"id: {ev['seq']}\n" if ev.get("seq") else "").encode() + f"data: {data}\n\n".encode())
            except asyncio.TimeoutError:
                await resp.write(f"event: status\ndata: {json.dumps(status_dict())}\n\n".encode())
    except (ConnectionResetError, asyncio.CancelledError):
        pass
    finally:
        LIVE.listeners.discard(q)
    return resp


async def audio(req):
    mp3 = LIVE.audio.get(req.match_info["id"])
    if not mp3:
        raise web.HTTPNotFound()
    return web.Response(body=mp3, content_type="audio/mpeg")


def status_dict() -> dict:
    return {"tiktok": LIVE.connected, "user": TIKTOK_USER, "answered": LIVE.answered, "viewers": LIVE.viewers,
            "session": in_session()}


async def status(_req):
    return web.json_response(status_dict())


async def ask(req):
    """Owner's test: /ask?key=LIVE_KEY&q=سعر COMI — goes through the same checks as a real comment."""
    if not LIVE_KEY or req.query.get("key") != LIVE_KEY:
        raise web.HTTPForbidden()
    if req.query.get("join"):
        LIVE.toast(f"👋 {req.query['join']} دخل اللايف")
        return web.json_response({"result": "toast"})
    r = LIVE.comment("owner-test", req.query.get("name", "تجربة"), req.query.get("q", ""), test=True)
    return web.json_response({"result": r})


async def start_bg(app):
    log.info("EGX list: %d stocks", await asyncio.to_thread(load_egx_list))
    log.info("AI answers: %s", ("on (" + AI_MODEL + ")") if AI_KEY else ("on (Gemini, free)" if GEMINI_KEY
         else "off (no ANTHROPIC_API_KEY / GEMINI_API_KEY)"))
    app["tasks"] = [asyncio.create_task(LIVE.worker()), asyncio.create_task(LIVE.tiktok()),
                    asyncio.create_task(LIVE.prefetch()), asyncio.create_task(gold_loop())]


async def gold_page(_req):
    """📱 The owner's personal gold app (bot/gold.py data; the page asks for LIVE_KEY once and keeps it)."""
    return web.FileResponse(LIVE_DIR / "gold.html", headers={"Cache-Control": "no-store"})


GOLD: dict = {"a": None, "j": None}
import threading as _threading
_GOLD_LOCK = _threading.Lock()


def _gold_tick() -> None:
    with _GOLD_LOCK:
        _gold_tick_locked()


def _gold_tick_locked() -> None:
    """Fetch + analyze + advance the journal (runs in a thread)."""
    from . import gold as G, goldjournal as J, goldpro as P
    d = G.data(False, 8)
    if not d:
        return
    a = P.analyze(d, P.flow_rows())
    if GOLD["j"] is None:
        GOLD["j"] = J.load()
    g = d["g"]
    hi = max(x for x in (a["price"], g.get("high|1")) if G._n(x))
    lo = min(x for x in (a["price"], g.get("low|1")) if G._n(x))
    if J.update(GOLD["j"], a, hi, lo):
        J.save(GOLD["j"])
    a["journal"] = J.stats(GOLD["j"])
    GOLD["a"] = a


async def gold_loop() -> None:
    """Keeps the gold app's analysis and journal moving even while the page is closed (every 30 s)."""
    while True:
        try:
            await asyncio.to_thread(_gold_tick)
        except Exception:
            log.exception("gold tick failed")
        await asyncio.sleep(30)


async def gold_data(req):
    if not LIVE_KEY or req.query.get("key") != LIVE_KEY:
        raise web.HTTPForbidden()
    try:
        await asyncio.to_thread(_gold_tick)
    except Exception:
        log.exception("gold tick failed")
    if not GOLD["a"]:
        return web.json_response({"error": "OANDA وTVC مش متفقين على السعر دلوقتي، مش هعرض أرقام مش متأكد منها."},
                                 headers={"Cache-Control": "no-store"})
    return web.json_response(GOLD["a"], headers={"Cache-Control": "no-store"})


async def gold_manifest(_req):
    return web.json_response({"name": "مكتب الدهب", "short_name": "الدهب", "start_url": "/gold",
                              "display": "standalone", "orientation": "portrait",
                              "background_color": "#14110a", "theme_color": "#14110a",
                              "icons": [{"src": "/gold/icon.svg", "sizes": "any", "type": "image/svg+xml"}]})


async def gold_icon(_req):
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#14110a"/>'
           '<path d="M20 70 L32 46 H68 L80 70 Z" fill="#e2b23a"/><path d="M32 46 L40 30 H60 L68 46 Z" fill="#f6d77a"/></svg>')
    return web.Response(text=svg, content_type="image/svg+xml")


def make_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", page)
    app.router.add_get("/manifest.json", manifest)
    app.router.add_get("/icon.svg", icon)
    app.router.add_get("/events", events)
    app.router.add_get("/audio/{id}.mp3", audio)
    app.router.add_get("/status", status)
    app.router.add_get("/ask", ask)
    app.router.add_get("/gold", gold_page)
    app.router.add_get("/gold/data", gold_data)
    app.router.add_get("/gold/manifest.json", gold_manifest)
    app.router.add_get("/gold/icon.svg", gold_icon)
    app.on_startup.append(start_bg)
    return app


if __name__ == "__main__":
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
    web.run_app(make_app(), port=int(os.environ.get("PORT", "8080")))
