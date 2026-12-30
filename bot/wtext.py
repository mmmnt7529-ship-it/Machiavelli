"""✍️ How the workshop reads what a member types: Egyptian numbers («ألف ونص», «نصهم»), pasted rows of quantity and price, and which
question it is. Rules only, no language model. None = not sure → the rest of the bot answers as before."""
from __future__ import annotations

import json
import math
import re
from collections import Counter
from decimal import Decimal as D, InvalidOperation
from pathlib import Path

from .symbols import find_mention, norm, resolve

DIG = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")
_WORDS = {"الف": 1000, "الفين": 2000, "ميه": 100, "ميت": 100, "ميتين": 200, "تلتميه": 300, "ربعميه": 400, "خمسميه": 500, "ستميه": 600, "سبعميه": 700, "تمنميه": 800,
          "تسعميه": 900, "عشره": 10, "عشرين": 20, "خمسين": 50, "مليون": 1000000}
_UNITS = {"تلات": 3, "تلاته": 3, "ثلاثه": 3, "اربع": 4, "اربعه": 4, "خمس": 5, "خمسه": 5, "ست": 6, "سته": 6, "سبع": 7, "سبعه": 7, "تمن": 8, "تمانيه": 8, "تسع": 9, "تسعه": 9, "عشر": 10, "عشره": 10}
_K = r"(?:الاف|تلاف|الف)"
_N = r"-?\d+(?:[.,]\d+)*"


def light(text: str) -> str:
    """norm() for sentences with numbers in them: it keeps «9.98» and «10,000» whole."""
    t = re.sub(r"[\u064b-\u0652\u0640]", "", text.translate(DIG).lower())
    return " ".join(re.sub(r"[؟?!،؛:()\"«»]", " ", t).translate(str.maketrans("أإآٱىة", "ااااية".replace("ية", "يه"))).split())


def _num(s: str) -> D | None:
    neg, s = s.startswith("-"), s.lstrip("-")
    if re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", s):
        s = s.replace(",", "")                     # 10,000
    elif s.count(",") == 1 and "." not in s:
        s = s.replace(",", ".")                    # 9,98
    try:
        v = D(s)
    except InvalidOperation:
        return None
    return -v if neg else v


def nums(text: str) -> list[D]:
    t = text.translate(DIG)
    t = re.sub(r"[−–]", "-", t)
    return [v for v in (_num(m) for m in re.findall(r"(?<![\d.,])" + _N, t)) if v is not None]


def qty(text: str, last: D | None = None) -> D | None:
    """One quantity from a sentence. last = the quantity being discussed («نصهم», «ربعهم»)."""
    t = light(text)
    if last:
        for w, f in (("نصهم", D("0.5")), ("النص", D("0.5")), ("نص الكميه", D("0.5")), ("ربعهم", D("0.25")), ("الربع", D("0.25")), ("تلتهم", D(1) / 3), ("كلهم", D(1))):
            if re.search(rf"\b{w}\b", t):
                return D(int(last * f))
    m = re.search(rf"({_N})\s*{_K}(\s+ونص)?\b", t)
    if m:
        return _num(m.group(1)) * 1000 + (500 if m.group(2) else 0)
    m = re.search(rf"({_N})\s*(?:مليون|m\b)", t)
    if m:
        return _num(m.group(1)) * 1000000
    m = re.search(rf"({_N})\s*k\b", t)
    if m:
        return _num(m.group(1)) * 1000
    v = nums(t)
    if v:
        return v[0] if len(v) == 1 and v[0] > 0 else None
    m = re.search(rf"\b({'|'.join(_UNITS)})\s+{_K}(\s+ونص)?\b", t)
    if m:
        return D(_UNITS[m.group(1)] * 1000 + (500 if m.group(2) else 0))
    for w in t.split():
        w = re.sub(r"^(?:ال|ب|ل)(?=(?:الف|ميه|ميتين|خمسميه))", "", w)
        if w in _WORDS:
            v_ = _WORDS[w]
            if v_ >= 1000 and re.search(rf"\b\S*{w}\s+(?:ونص|وخمسميه)\b", t):
                v_ += v_ // 2 if "ونص" in t else 500
            return D(v_)
    return None


def pairs(text: str) -> list[tuple[D, D]] | None:
    """Pasted book: «quantity price» per line, or one line with an even count of numbers."""
    rows = []
    for ln in text.strip().splitlines():
        v = nums(ln)
        if not v:
            continue
        if len(v) % 2 or any(x <= 0 for x in v):
            return None
        rows += list(zip(v[::2], v[1::2]))
    return rows or None


def lots(text: str) -> dict | None:
    """«100 ب 10 و 50 ب 13 بعت 50 ب 12 وعمولة 15»."""
    t = light(text.replace("\n", " و "))
    fee = re.search(rf"(?:عموله|عمولات|مصاريف|رسوم)\s*({_N})", t)
    if fee:
        t = t[:fee.start()] + t[fee.end():]
    b, _, s = t.partition("بعت")
    pat = rf"({_N})\s*(?:سهم\s*)?(?:ب|بسعر|علي|@|x|×|\*)\s*({_N})"
    buys = [(_num(a), _num(c)) for a, c in re.findall(pat, b)]
    if not buys or 2 * len(buys) != len(nums(b)) or any(x <= 0 or y <= 0 for x, y in buys):
        return None
    out = {"buys": buys, "fees": _num(fee.group(1)) if fee else None, "sell": None, "sprice": None}
    if s.strip():
        m = re.search(pat, s)
        if m:
            out["sell"], out["sprice"] = _num(m.group(1)), _num(m.group(2))
        else:
            out["sell"] = qty(s, sum(q for q, _ in buys))
            if out["sell"] is None:
                return None
    return out


def weights(text: str) -> tuple[list[tuple], D | None] | None:
    rows, idx = [], None
    for ln in text.strip().splitlines():
        v = nums(ln)
        if not v:
            continue
        if re.search(r"مؤشر|موشر|egx|السوق", norm(ln) + ln.lower()):
            idx = v[-1]
        elif len(v) == 2 and 0 < v[0] <= 100 and abs(v[1]) <= 100:
            rows.append((f"سهم {len(rows) + 1}", v[0], v[1]))
        else:
            return None
    return (rows, idx) if rows and sum(r[1] for r in rows) <= 100 else None


# ---------- which question ----------

# Ideas, not sentences: a question is recognised by the things it talks about, in any order.
_LEARN = re.compile(r"يعني ايه|معناها? ايه|ما معني|اشرح|ازاي (?:احسب|اعرف|اقرا)|تعريف|ايه هو|ايه هي|ايه الفرق")
_I = {k: re.compile(v) for k, v in {
    "why": r"\bليه\b|\bسبب|\bاسباب|علشان ايه|عشان ايه|مش فاهم|مش مفهوم|ماله\b|مالها\b|ايه (?:اللي )?(?:حصل|بيحصل|جري|جراله)|حصل ايه|حصله ايه|من غير (?:سبب|خبر)|مفيش (?:ا?خبار|سبب)|ايه الحكايه|في ايه|ازاي",
    "move": r"نزل|نزول|نازل|طلع|طلوع|طالع|\bوقع|وقوع|واقع|هبط|هبوط|هابط|صعد|صعود|صاعد|اتغير|بيتغير|اتحرك|بيتحرك|حركه|انهار|احمر|اخضر|بينزف|خسر|اتهبد|هبد|بيتاكل|ينزل|يطلع|بيقع|يقع|بيهبط|يهبط|واقف\w*|اتخبط\w*|اتبهدل\w*|قفز|يقفز|رايح|جاي تحت|ضرب|طار (?:ل|فوق)|فط\b|ماشي عكس",
    "happened": r"ايه الحكايه|حاجه حصلت|حصل حاجه|ايه (?:اللي )?(?:حصل|بيحصل|جري|جراله)|(?:اللي|اللى) (?:حصل|بيحصل)|حصل ايه|حصله ايه|\bماله\b|\bمالها\b",
    "share": r"\b(?:ال|لل|بال)?(?:سهم|اسهم|ورقه)\b|سهمي\b|اسهمي\b|رصيدي",
    "half": r"\bل?لنص\b|\bالنص\b|\bبنص\b|\bنص (?:ال)?(?:سعر|تمن|قيم)\w*|اتقسم|بقي نص|نص اللي كان",
    "extra": r"(?:سهم|اسهم|ورقه|حاجه|كود|سطر) (?:\S+ )?(?:تاني|تانيه|زياده|جديد|جديده|غريب|غريبه)\b|زاد عدد|عدد (?:ال)?اسهم\w* (?:زاد|اتغير|اتضاعف)|اتدبل|اتضاعف|ما ?اشتريته?[او]?ا?ش|من غير ما (?:ادفع|اشتري)|ببلاش|\d+ (?:سهم )?(?:بقوا|بقت|بقي) \d+|اسمه حق",
    "act": r"تجزئه|اتجز|مجاني|كوبون|منحه|زياده راس المال|حق (?:ال)?اكتتاب",
    "gone": r"(?:مش|مبقاش|مبقتش|ما ?بقاش|ما ?بقوش|مبقوش) (?:ظاهر|موجود|باين|لاقي|شايف)\w*|(?:مبقتش|مش) شايف\w*|\bاختف\w*|\bاتشال\w*|\bراحو?\b(?! فين فلوس)|مش لاقي|\bفين (?:اسهمي|سهمي|السهم|رصيدي)",
    "src": r"شارت|تطبيق|برنامج|ثاندر|تريدنج|شاشه|موقع|ابلكيشن|\bapp\b|مباشر|الرسم|جروب",
    "differ": r"\bغير\b|مختلف\w*|\bفرق\b|مش زي|مش نفس|مش مطابق|سعر تاني|رقم تاني|بيقول .* وال|سعرين|رقمين",
    "order": r"\b(?:ال)?بيعه\b|\b(?:ال)?(?:امر|اوردر|اوامر)\b|\bامري\b|اوردري|طلب (?:ال)?(?:شرا|بيع)|حاطط (?:بيع|شرا|امر)|حطيت (?:بيع|شرا|امر)",
    "stuck": r"ما ?تمتش|ما ?تمش|متمتش|مش بيتم|ما ?نفذش|محدش (?:رد|اشتري|خد)|pending|معلق|قايم|واقف|متنفذ|اتنفذ|بيتنفذ|يتنفذ|مرفوض|اترفض|مبعتش|ما ?باعش|لسه موجود|مش راضي|متباعش|متباعوش|ما اتباعش|مش بيمشي|اتلغي|اتشال|مش ماشي",
    "touch": r"(?:لمس|وصل|جه|عدي) (?:ل|علي |عند )?(?:سعري|السعر بتاعي|الحد بتاعي)",
    "exit": r"\b(?:ا|ه|هت|اني )?(?:صفي\w*|سيل\w*)\b|\b(?:ابيع|اخرج|ابيعهم|هبيع|لو بعت) .*(?:كل|كميه|الكميه|اللي معايا|منها|مره واحده)|كميه كبيره|\b(?:ابيع|بعت) .*(?:الف|كلهم)|صفيت|الكميه (?:دي|بتاعتي)|كميتي|اطلع من(?:هم|ه)|ابيعهم",
    "can": r"اقدر|اعرف|هعرف|ينفع|ممكن|بكام|بكم|كام|ياخدوه|ياخدو|هياثر|يدخلي|هيقع|هينزل|هيشتري|تكفي|ازاي|خايف",
    "avg": r"سعر (?:ال)?تعادل|نقطه (?:ال)?تعادل|رقم التكلفه|تكلفتي|\bمتوسط\w*|\bالمتوسط|سعر (?:ال)?شرا\w* (?:بتاعي|عندي)|سعر شرايي",
    "off": r"ازاي|كام|بقي|احسب|فين|زاد|غلط|اتغير|عالي|علي\b|قل\b|مش مظبوط|اتلخبط|نزل|ارتفع|طلع|اعلي",
    "who": r"نسبه كل|حصه مين|عايز اعرف|هل|\bمين\b|\bفيه? (?:ال)?صانع|\bبتاعه? مين|\bاسم\b|\bاسماء\b|\bمنو\b",
    "holder": r"المستثمر الرييسي|الموسس|الناس الكبيره|ماسك|مالك|ملاك|اصحاب|صاحب|بيملك|يملك|مساهم|رئيس|عضو|منتدب|بيدير|يدير|اداره|صانع|ميكر|مايكر|زود|قلل|حصته|حصه|بتاعه? مين|بيشتري|بيبيع",
    "sold": r"باع|بيبيع|اشتري|زود|قلل|خفض|خرج",
    "profit": r"\bارباح\w*|\bربح\w*|كسبان\w*|بتكسب|نتايج\w*|مكاسب",
    "good": r"زاد|زادت|قويه?|حلو\w*|كويس\w*|عالي\w*|اتضاعف\w*|ممتاز\w*|كبير\w*|قوي\w*|جامد\w*|كسبان\w*|بتكسب|اعلي",
    "eps": r"نصيب(?:ي| السهم| كل سهم)|ربحيه السهم",
    "vol": r"فوليوم|تداول كتير|تداول كبير|بيتداول كتير|\b(?:ال)?حجم|\b(?:ال)?كميات|سيوله|\bتداول (?:غريب|عالي)|\b(?:ال)?احجام",
    "odd": r"انفجر|كتير|\bليه\b|غريب|طبيعي|عالي|كبير|زاد|جامد|رهيب|مجنون",
    "one": r"صفقه (?:واحده|كبيره|وحده)|ناس كتير|الحركه .*واسعه",
    "brk": r"(?:المقاومه|القمه) (?:اتكسر|اتعد)\w*|اختراق|اخترق|كسر(?: \S+)? (?:ال)?(?:مقاومه|قمه|مستوي)|عدي (?:ال)?(?:مقاومه|قمه)",
    "real": r"هيكمل|كمل|اتكسر\w*|لسه|بجد|حقيقي|وهمي|كاذب|ثبت|هيرجع|رجع|فشل|نجح|عاش|\bولا\b|صمد|فيك\b",
    "news": r"\bالقوايم دي|\b(?:ال)?(?:خبر|اعلان|افصاح|كلام|بيان)\b",
    "age": r"معاد|تدوير|السنه اللي فاتت|بتاع\w* (?:السنه|الشهر|الاسبوع)|قديم|جديد|متعاد|قبل كده|امتي|النهارده|اتعدل|اتغير|مكرر|اتقال|بيعيدوا|بيكرروا|نفس",
    "mine": r"محفظتي|انا (?:خسران|نازل|احمر|بخسر)|اسهمي|وانا",
    "market": r"\b(?:ال)?(?:سوق|موشر|مؤشر|بورصه)\b",
    "red": r"حمر\w*|خسران\w*|بخسر|بتخسر|نازل\w*|بتنزل|مش ماشي\w*|عكس|واقع\w*",
}.items()}


def ideas(t: str) -> set[str]:
    return {k for k, p in _I.items() if p.search(t)}


OUR = re.compile(r"اشتراك|شترك|بجدد|تجديد|حولت|دفعت|البوت|برو\b|واتساب|جروب|القناه|عروض|رسايل|ادمن|ايصال|خصم|فعلن|ضافن|ميكا|كلمت الاداره|تمن الاشتراك|الفلوس|انستا|برايفت|تحويل|فودافون")
MARKET = re.compile(r"الناس|العالم|السوق|البورصه|الموشر|المؤشر|دهب|الذهب|فضه|دولار|بيتكوين|كريبتو|ناسداك")


def tool(text: str) -> str | None:
    """The screen a private text asks for, or None = not ours."""
    k = _tool(text)
    # two words with no question in them are a term to explain, not a problem: the built-in answers do that better
    return None if k in ("fn", "bk", "vo", "av", "sp") and len(text.split()) <= 2 and not re.search(r"ليه|\?|؟|ي$", text.strip()) else k


def _tool(text: str) -> str | None:
    t = norm(text)
    if _LEARN.search(t) or OUR.search(t) or len(t.split()) > 25:
        return None
<<<<<<< HEAD
    if re.search(r"مين (?:زود|قلل|اشتري|باع).*(?:السوق|النهارده|الاسبوع|حصته|حصتهم)|(?:حركات?|تحركات) (?:المساهمين|كبار المساهمين)|زود ومين قلل", t) and not re.search(r"سهم \S+$", t):
        return "hm"
    if re.search(r"(?:كوبونات|توزيعات|مجاني|اسهم مجانيه)\b.*(?:جايه|جاي|الجايه|القادمه|قريب|الاسبوع|الشهر)|(?:مواعيد|جدول|اجنده) (?:ال)?(?:كوبونات|توزيعات)", t):
        return "cl"
=======
>>>>>>> origin/claude/mika-egx
    i = ideas(t)
    h = lambda *k: all(x in i for x in k)      # noqa: E731
    if h("mine", "market") and ("red" in i or "why" in i) or re.search(r"محفظتي .*(?:حمر|بتنزل|نازل|خسران)", t):
        return "pt"
    if re.search(r"ايه (?:اللي )?اتغير(?: في اسهمي| النهارده| من امبارح)?$|ايه الجديد في اسهمي", t):
        return "ch"
    if h("src", "differ") and (h("share") or re.search(r"سعر|شارت|رقم|رسم", t)):
        return "pg"
    if h("order", "stuck") or h("touch") or re.search(r"متنفذش|ما ?اتنفذش|مبعتش مع", t):
        return "od"
    if h("avg", "off") and not h("move", "news") or re.search(r"فلوسي راحت فين", t) or h("avg", "why"):
        return "av"
    if h("profit") and h("eps") or h("eps") and "off" in i or (h("profit", "good") or re.search(r"(?:شركه|ارباح).*(?:بتكسب|كسبان)", t)) and h("move") and re.search(r"سهم|السعر", t) and not re.search(r"^ارباح", t):
        return "fn"
    if h("news", "age") and re.search(r"\bولا\b|امتي|قديم|متعاد|اتعدل|اتغير|مكرر|قبل كده|بيعيدوا|بيكرروا|معاد|تدوير|اللي فات", t):
        return "nw"
    if h("brk", "real"):
        return "bk"
    if h("vol", "odd") or h("one") and re.search(r"\bولا\b|واسعه", t):
        return "vo"
    if h("gone") and h("share"):
        return "ls"
    if h("who", "holder") or re.search(r"هيكل (?:ال)?(?:مساهمين|ملكيه)|كبار المساهمين|المساهم\S* .*(?:باع|اشتري|زود|قلل|خرج)|(?:ميكر|صانع السوق) مين", t):
        return "wh"
    if h("half") and (h("share") or re.search(r"سعر|نزل|بقي|تمن", t)) and not HALF.search(t) or h("extra") and (h("share") and re.search(r"نزل|لقيت|عندي|ظهر|اتدبل|اتضاعف|زاد|اشتري", t) or re.search(r"اتدبل|اتضاعف", t)) or h("act") and h("why"):
        return "sp"
    if h("exit", "can") and not re.search(r"امتي|انهي|\bايه\b", t):
        return "dp"
    if h("why", "move") or h("happened") and h("share") or h("happened") and re.search(r"مش فاهم|\bفي\b|\bل|مال", t):
        return None if MARKET.search(t) else "why"
    # a stock's own name with «ليه / من ايه / مزعلنا / قلقان» and nothing else recognised: still a question about its price
    if (h("why") or re.search(r"من ايه\b|قلقان|مزعل|محير|متضايق|عمال", t)) and len(t.split()) <= 12 and not MARKET.search(t) and not re.search(r"اشتري\b|ابيع|احسن|افضل|سعر\b|كام", t):
        s = stock(text)
        if s and s[1]:
            return "why"
    return None


# When no idea fits: the closest examples, by the letters they share. It only ever offers buttons, it never answers by itself.
_ASKS: list[tuple[str, dict]] = []
_IDF: dict[str, float] = {}


def _grams(text: str) -> Counter:
    ws = [re.sub(r"^(?:وال|بال|ال|لل)(?=\w{3})", "", w) for w in norm(text).split()]
    c = Counter("w:" + w for w in ws)
    for w in ws:
        x = f" {w} "
        c.update(x[i:i + n] for n in (3, 4) for i in range(len(x) - n + 1))
    return c


def _vec(text: str) -> dict:
    v = {g: (1 + math.log(n)) * _IDF.get(g, 0) for g, n in _grams(text).items()}
    size = math.sqrt(sum(x * x for x in v.values())) or 1
    return {g: x / size for g, x in v.items() if x}


def nearest(text: str) -> list[tuple[str, float]]:
    """Tools ranked by likeness, best first; [] when it looks like something else."""
    if not _ASKS:
        ex = json.loads((Path(__file__).parent / "egx_data" / "asks.json").read_text(encoding="utf-8"))
        docs = [(k, t, set(_grams(t))) for k, v in ex.items() for t in v]
        df = Counter(g for _, _, gs in docs for g in gs)
        _IDF.update({g: math.log((1 + len(docs)) / (1 + n)) + .3 for g, n in df.items()})
        _ASKS.extend((k, _vec(t)) for k, t, _ in docs)
    v = _vec(" ".join(w for w in text.split()))
    by: dict[str, list[float]] = {}
    for k, e in _ASKS:
        s = sum(x * e.get(g, 0) for g, x in v.items())
        by.setdefault(k, []).append(s)
    rank = sorted(((k, sum(sorted(s, reverse=True)[:3]) / 3 + max(s)) for k, s in by.items()), key=lambda r: -r[1])
    return rank


SELF = re.compile(r"\b(?:السهم|سهمي|سهم|الشركه|شركه|اسهمي)\b")


_PLAIN = set("""ليه ايه مين ماسك مالك صاحب معايا معاي عندي مش فاهم فاهمه اللي حصل ده دي كده هو هي انا انت لو طب طيب بس و في من على علي عن ولا ولسه لسه كام سهم السهم سهمي
اسهم الاسهم الشركه شركه الشركات السعر سعر سعره الخبر خبر اعلان الاعلان النهارده امبارح قديم جديد متعاد الشارت التطبيق البرنامج الرسم غير مختلف زي نازل نزل بينزل طالع طلع
بيطلع وقع واقع اتغير بيتغير زاد زادت قل الارباح ارباح ارباحه كسبانه كسبان الفوليوم الحجم حجم السيوله انفجر طبيعي عالي الاختراق اختراق اخترق حقيقي وهمي بجد فعلا امري الامر متنفذش
لمس سعري اقدر اصفي ابيع بعت هبيع الكميه كميه المتوسط متوسطي فلوسي راحت فين رئيس بيدير بتاع الميكر ميكر صانع السوق الحق حق حقوق الحقوق اكتتاب الاكتتاب النص نص لنص تاني اتشال
من عايز عاوز اعرف حد يفهمني يقولي قولي لي ليا بتاعي بتاعتي كتير اوي جدا جامد فجاه سبب نزول طلوع النزول الطلوع احمر اخضر محفظتي حلل حللي تحليل كبير هيكل المساهمين الملكيه
كبار الف الفين نصهم كل يوم الجلسه وانا يا جماعه ممكن لازم خالص شويه برضه كمان بقي بقالي شهر اسبوع اتدبلت اتقسم اتجزا تجزئه مجاني كوبون الكوبون""".split())


def stock(text: str) -> tuple[str, bool] | None:
    """(symbol, exact) for the stock named in a sentence. exact=False: how it sounds, said back to the member as a guess."""
    t = re.sub(r"[؟?!.,،:]", " ", text)
    m = find_mention(t)
    if m:
        return m[0], True
    j = f" {norm(t)} "
    hit = max((n for n in _AR if f" {n} " in j), key=len, default=None)
    if hit:
        return _AR[hit], True
    left = [w for w in light(t).split() if w not in _PLAIN and re.sub(r"^[وبل]", "", w) not in _PLAIN and not re.search(r"\d", w)]
    if not left or len(left) > 4:
        return None
    s, ok = resolve(" ".join(left))
    if s and s in _listed():
        return s, ok
    for w in left:
        s, ok = resolve(w) if len(w) >= 4 else (None, False)
        if s and s in _listed():
            return s, ok
    return None


NAMES_AR: dict[str, str] = json.loads((Path(__file__).parent / "egx_data" / "names_ar.json").read_text(encoding="utf-8"))    # TradingView's Arabic names
<<<<<<< HEAD
for _s, _n in json.loads((Path(__file__).parent / "egx_data" / "names_press.json").read_text(encoding="utf-8")).items():      # the 71 it only has in English, as the press writes them
    NAMES_AR.setdefault(_s, _n[0])
NAMES_AR["CRST"] = "كريستمارك للمقاولات"          # its name since the change; TradingView still has the old one
=======
>>>>>>> origin/claude/mika-egx
_AR = {norm(v): k for k, v in NAMES_AR.items() if len(norm(v)) >= 4}


def _listed() -> dict:
    from .phonetic import EGX_ALL
    from .symbols import STOCKS
    return EGX_ALL | dict.fromkeys(STOCKS)


HOLD = re.compile(r"\b(?:معايا|معاي|عندي|لو معايا|ماسك|شايل)\b")
RIGHT = re.compile(r"\b(?:حق|حقوق|حقوق اكتتاب|حقا)\b")
SHARE = re.compile(r"\b(?:سهم|اسهم|اصليه|اصلي)\b")
HALF = re.compile(r"\bبعت\b|\bابيع\b|هبيع")
