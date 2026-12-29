"""✍️ How the workshop reads what a member types: Egyptian numbers («ألف ونص», «نصهم»), pasted rows of quantity and price, and which
question it is. Rules only, no language model. None = not sure → the rest of the bot answers as before."""
from __future__ import annotations

import json
import re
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

_LEARN = re.compile(r"يعني ايه|ما معني|اشرحلي|اشرح لي|ازاي احسب|تعريف|ايه هو|ايه هي")
_DOWN = r"(?:ن?زل|بينزل|نازل|نازله|بتنزل|وقع|بيقع|واقع|هبط|بيهبط|طلع|طالع|بيطلع|اتغير|بيتغير|اتحرك|انهار|احمر|خسر|بيخسر)"
RULES = [
    ("ls", r"السهم (?:اتشال|اختفي|راح)|اتشال من (?:عندي|المحفظه|حسابي)|اختفي من (?:عندي|المحفظه|حسابي)|مش لاقي السهم (?:في|عندي)"),
    ("pt", r"محفظتي (?:حمرا|حمره|نازله|بتنزل|خسرانه|بتخسر)|السوق اخضر و"),
    ("sp", r"نزل النص|نزل لنص|اتقسم|اتقسمت|بقي بنص|سهم تاني|اتدبل|تجزئه السهم|السهم اتجز|اسهم مجانيه نزلت|سهم مجاني نزل"),
    ("pg", r"(?:الشارت|الرسم) (?:غير|مختلف|مش زي|بيقول)|(?:الشارت|التطبيق|البرنامج) .{0,25}(?:مختلف|غير بعض|مش زي)|سعرين مختلفين"),
    ("od", r"متنفذش|ما ?اتنفذش|مش بيتنفذ|مش راضي يتنفذ|لمس سعري|امري (?:واقف|معلق|اترفض)|الامر (?:واقف|معلق|اترفض|انتهي)|مبعتش مع ان"),
    ("dp", r"(?:اقدر|ينفع|هعرف|اعرف) (?:اصفي|اسيل|ابيع الكميه|اخرج بالكميه|اصفيهم)|هيدخلي كام لو بعت|تصفيه الكميه"),
    ("av", r"المتوسط (?:اتغير|زاد|علي|اتلخبط)|متوسطي (?:اتغير|زاد|علي)|فلوسي راحت فين"),
    ("wh", r"مين (?:ماسك|مالك|صاحب|بيملك|اللي ماسك|بيدير|رئيس)|(?:صانع السوق|الميكر|ميكر|المايكر) (?:مين|بتاع)|مين (?:صانع|الميكر|ميكر)|هيكل (?:المساهمين|الملكيه)|مين (?:زود|قلل|باع حصته)|كبار المساهمين"),
    ("nw", r"خبر (?:قديم|جديد|متعاد)|الخبر (?:ده )?(?:جديد|قديم|متعاد|اتغير|اتعدل)|اعلان النهارده|الاعلان (?:ده )?(?:جديد|قديم|اتغير|اتعدل)"),
    ("fn", r"كسبان[هة]? والسهم|الارباح زادت|ارباح.{0,15}زاد|نصيب(?:ي| السهم) (?:زاد|قل|من الربح)|بتكسب والسهم"),
    ("vo", r"(?:الفوليوم|الحجم|حجم التداول|السيوله|الكميات) .{0,15}(?:انفجر|عالي|طبيعي|كبير|زاد|جامد)|صفقه واحده|الحركه (?:دي )?واسعه"),
    ("bk", r"الاختراق .{0,12}(?:عاش|حقيقي|وهمي|فشل|نجح|كاذب|ثبت)|اخترق (?:بجد|فعلا|ولا)|اختراق (?:وهمي|كاذب|ولا)"),
    ("ch", r"ايه (?:اللي )?اتغير(?: في اسهمي| النهارده| من امبارح)?$|ايه الجديد في اسهمي"),
    ("why", rf"ليه .{{0,30}}{_DOWN}|{_DOWN}.{{0,12}} ليه|(?:مش فاهم|مش فاهمه|ايه) اللي حصل|حصل ايه (?:في|ل)|ماله (?:نازل|واقع|طالع)|بينزل من غير سبب"),
]
RULES = [(k, re.compile(p)) for k, p in RULES]
MARKET = re.compile(r"السوق|البورصه|الموشر|المؤشر|دهب|الذهب|فضه|دولار|بيتكوين|كريبتو|ناسداك")


def tool(text: str) -> str | None:
    t = norm(text)
    if _LEARN.search(t):
        return None
    k = next((k for k, p in RULES if p.search(t)), None)
    if k == "why" and MARKET.search(t):
        return None                     # «ليه السوق نازل»: the market report answers that
    return k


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
_AR = {norm(v): k for k, v in NAMES_AR.items() if len(norm(v)) >= 4}


def _listed() -> dict:
    from .phonetic import EGX_ALL
    from .symbols import STOCKS
    return EGX_ALL | dict.fromkeys(STOCKS)


HOLD = re.compile(r"\b(?:معايا|معاي|عندي|لو معايا|ماسك|شايل)\b")
RIGHT = re.compile(r"\b(?:حق|حقوق|حقوق اكتتاب|حقا)\b")
SHARE = re.compile(r"\b(?:سهم|اسهم|اصليه|اصلي)\b")
HALF = re.compile(r"\bبعت\b|\bابيع\b|هبيع")
