"""🧩 Context before intent: what a message is made of, before bot/intent.py names what it wants.

A message can say several things at once («مش عايز عروض بس اشتراكي بيخلص إمتى»). This layer
  · repairs spelling and Franco words that belong to the subscription vocabulary (spell, franco)
  · cuts the message into clauses and sets aside the ones that only say what they do NOT mean (parts, wanted)
  · reads a marketing withdrawal on its own, whatever else is in the message (withdraw)
  · recognises any question about promised profit or getting losses back (promise)
  · notices a question about «the stock» that names no stock (nameless_stock)
Pure functions, no network, no state. Tests: tests/eval200.py, tests/test_context.py."""
from __future__ import annotations

import re

# ---------- spelling ----------

WORDS = ("اشتراك الاشتراك اشتراكي اشتراكات الاشتراكات اشترك عروض العروض اعلانات الاعلانات رسايل الرسايل اشعارات الاشعارات السعر بكام احول ادفع حولت دفعت تجربه التجربه اجرب "
         "مضمون المكسب الخساره الفرق المميزات مميزات برايفت البرايفت واتساب الواتساب الاداره نتايج النتايج عاوز السهم البرو برو تجديد التجديد المجاني اوقف وقفو اوقفو غالي فين").split()
_KNOWN = set(WORDS)
_KEEP = re.compile(r"^(?:مكرر|محدد|مقرر|متردد|ممكن|الل\w*|الله\w*|لل\w+|مم\w*|تتابع|اتت\w*|ررر)$")
_REAL = set("مكتب المكتب السهل السهر السعد المكتبه الفرن الفرح التجاره الاداء اداره ادارتك الادوات تجاره السعودي اشتركت اشتركنا اشتراكك اشتراكه اشتراكها عارض معروض الرساله رسايلكم مجاني البرد البرج الواتس تجربتي "
            "الاشاره الاشارات اشارات السهام المجال المجاميع المكاسب التحديد الاشراف نتيجه النتيجه اوقات وقف الوقف واقف المخزون المكتوب".split())


def _near(a: str, b: str) -> bool:
    """One slip apart: a letter missing, extra, wrong, or two swapped."""
    if abs(len(a) - len(b)) > 1:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    x, y = a[i:], b[i:]
    return x[1:] == y[1:] or x[1:] == y or x == y[1:] or (len(x) > 1 and len(y) > 1 and x[0] == y[1] and x[1] == y[0] and x[2:] == y[2:])


def spell(t: str) -> str:
    """Only words that are nearly one of ours are touched; anything that could be another real word stays."""
    out = []
    for w in t.split():
        if w in _KNOWN or w in _REAL or not re.fullmatch(r"[ء-ي]+", w):
            out.append(w)
            continue
        if re.search(r"(.)\1", w) and not _KEEP.match(w):
            one = re.sub(r"(.)\1+", r"\1", w)
            if one in _KNOWN or len(re.findall(r"(.)\1\1", w)):
                out.append(one)
                continue
            w1 = one
        else:
            w1 = w
        bare = re.sub(r"^ال", "", w1)
        hit = next((k for k in WORDS if len(bare) >= 5 and w1[0] == k[0] and len(k) >= 6 and not w1.startswith(k) and _near(w1, k)), None)
        out.append(hit or w)
    t = " ".join(out)
    for a, b in ((r"\bالفرء\b", "الفرق"), (r"\bامتا\b", "امتي"), (r"\b(?:عايذ|عاوزه|عايزه|عايزك|عاوزاك)\b", "عاوز"), (r"\bعايزكم\b", "عاوزكم"), (r"\bبقا\b", "بقي"), (r"\b(?:اشتركي|اشتاكي)\b", "اشتراكي"), (r"\bالرساءل\b", "الرسايل")):
        t = re.sub(a, b, t)
    return t


_POLITE = re.compile(r"\b(?:لو سمحت\w*|من فضلك\w*|بعد اذنك\w*|يا (?:ادمن|ميكا|باشا|ريس|معلم|كبير|فندم|جماعه|اخي|استاذ|هندسه|غالي)|بالله عليك\w*|معلش)\b")


def polite(t: str) -> str:
    """Manners carry no meaning here, and they used to break rules that expect the sentence to end."""
    return re.sub(r"\s+", " ", _POLITE.sub(" ", t)).strip() or t


# ---------- Franco: the consonants decide, the vowels are guesswork ----------

_FR = {"shtrk": "اشترك", "htrk": "اشترك", "shtrkt": "اشتركت", "shtrky": "اشتراكي", "shtrkat": "اشتراكات", "3rd": "عرض", "3rwd": "عروض", "3rd2": "عروض", "gdd": "اجدد", "sgl": "سجل",
       "tb3t": "تبعت", "tb3tlsh": "تبعتليش", "mtb3tlsh": "متبعتليش", "mtb3tsh": "متبعتش", "tb3tsh": "تبعتش", "bfhm": "فاهم", "bqt": "باقات", "3lnt2": "اعلانات", "zh2t": "زهقت", "zhqt": "زهقت", "tgrb": "تجربه", "tgrba": "تجربه", "grb": "اجرب", "dfa3": "ادفع", "df3": "ادفع", "hdf3": "هدفع", "hshtrk": "هشترك", "7wl": "احول", "h7wl": "هحول", "7wlt": "حولت", "df3t": "دفعت",
       "mdmn": "مضمون", "nsb": "نصب", "nsbn": "نصابين", "rsyl": "رسايل", "rs2l": "رسايل", "rsal": "رسايل", "kfy": "كفايه", "wqf": "وقف", "w2f": "وقف", "btl": "بطلو", "2wqf": "اوقف",
       "shtrkat": "اشتراكات", "3ln": "اعلان", "3lnt": "اعلانات", "fr2": "فرق", "frq": "فرق", "s3r": "سعر", "grp": "جروب", "bt": "بوت", "gdd2": "اجدد", "klm": "اكلم", "7d": "حد", "dr": "اداره", "5yf": "خايف", "yknsb": "نصب",
       "by5ls": "بيخلص", "y5ls": "يخلص", "bykhls": "بيخلص", "bkr": "بكره", "bkra": "بكره", "fls": "فلوس", "flws": "فلوس", "fhm": "فاهم", "rd": "رد", "wtsb": "واتساب", "whtsp": "واتساب", "prvt": "برايفت", "pr": "برو",
       "3ly": "عليا", "gly": "غالي", "ghly": "غالي", "8ly": "غالي", "b3t": "ابعت", "mty": "امتي", "mt": "امتي", "7g": "حاجه", "mksb": "مكسب", "shm": "سهم", "bn": "بين", "wl": "وال", "dn": "الدين", "ykn": "يكون", "qdr": "قادر"}
_EXACT = {"tany": "تاني", "tani": "تاني", "awel": "اول", "elawel": "الاول", "5eles": "خلص", "khales": "خلص", "5alas": "خلاص", "rad": "رد", "whats": "واتساب", "elwhats": "الواتساب", "bkam": "بكام", "bekam": "بكام", "b": "ب", "kam": "كام", "mn": "من", "w": "و", "wel": "وال", "wl": "وال", "balash": "بلاش", "3awez": "عاوز", "3awz": "عاوز", "ad3aya": "دعايه", "de3aya": "دعايه", "ads": "اعلانات", "offers": "عروض", "blash": "بلاش", "ma": "ما", "bas": "بس", "bs": "بس", "fel": "في", "ben": "بين", "bel": "بال", "awy": "اوي", "awi": "اوي", "ab3at": "ابعت", "fe": "فيه", "yekon": "يكون", "hwa": "هو", "mika": "ميكا",
          "pro": "برو", "bot": "بوت", "emta": "امتي", "7ad": "حد", "eh": "ايه", "feen": "فين", "ma7adesh": "محدش"}


def franco(word: str) -> str | None:
    """«eshterak», «ashtrek», «eshtrak» → the same Arabic word. None = not one of ours, leave it to bot/franco.py."""
    w = word.lower().strip("?.,!؟")
    if not re.fullmatch(r"[a-z0-9]+", w) or w.isdigit():
        return None
    if w in _EXACT:
        return _EXACT[w]
    al = ""
    if re.match(r"(?:el|al)[a-z0-9]{3}", w):
        al, w = "ال", w[2:]
    if w in _EXACT:
        return al + _EXACT[w]
    k = re.sub(r"[aeiou]", "", re.sub(r"(.)\1+", r"\1", w)).replace("j", "g")
    k = re.sub(r"(.)\1+", r"\1", k) if k not in _FR else k
    a = _FR.get(k)
    if not a or len(k) < 2 or (len(k) == 2 and k not in ("bt", "7d", "7g", "bn")):
        return None
    if a == "اشترك" and (al or re.search(r"ra+k$", w)):
        a = "اشتراك"
    if a == "اشتركت" and (al or w.endswith("kat")):
        a = "اشتراكات"
    if a.startswith("ا") and al and a in ("اجدد", "احول"):
        al = ""
    return al + a


# ---------- clauses ----------

_CUT = re.compile(r"[،,.؛;!؟?\n]+|\s(?=(?:بس|لكن|انما|ولكن)\s)|\s(?=و(?:بلاش|كفايه|كفاية|وقف|مش عا?[يو]ز|متبعت|ماتبعت|بطلو))|\s(?=(?:ابعتلي|ابعتولي|قولي|قولولي|انا طالب|انا عا?[يو]ز|انا محتاج)\s)|\s(?=و(?:عا?[يو]ز|عندي|عندى|قول|تقول|كلم|كلمو|ردو|ابعتو|فعلو|محتاج|افضل|ابعت|سؤالي|كمان|هو|حابب|اشتراك)\S*\s)")
_LEAD = re.compile(r"^(?:بس|لكن|انما|ولكن)\s+|^و(?=بلاش|كفاي|وقف|مش |متبعت|ماتبعت|بطلو)")


def parts(raw: str) -> list[str]:
    return [x for x in (_LEAD.sub("", p.strip()) for p in _CUT.split(raw or "") if p) if x]


_DENY = (r"(?:مش|مو) (?:قصدي|بسال|بشتكي|بتكلم|بدور|علي)\b", r"\b(?:مبسال|ما ?بسال|مقصد|ما ?قصد|مبتكلم|مبشتكي)\w*ش\b", r"^(?:لا |لاء )?مش (?:ال)?(?:برو|واتساب|برايفت|جروب|بوت|اشتراك)$", r"^(?:ما ?|م)تبعت\w*ش (?:لي )?(?:ال)?(?:سعر|اسعار|ارقام)")
_DENY = [re.compile(x) for x in _DENY]
_TURN = re.compile(r"^.*?(?:مش|مو) (?:قصدي|بسال|بشتكي|بتكلم)\b.*?\b(?=(?:انا )?(?:قصدي|بسال|بتكلم|عاوز|قول\w*) )")


def wanted(clauses: list[str]) -> list[str]:
    """Without what they said they do NOT mean — as long as something is left that they do."""
    out = []
    for c in clauses:
        c = _TURN.sub("", c)
        if not any(rx.search(c) for rx in _DENY):
            out.append(c)
    return out or clauses


# ---------- marketing withdrawal ----------

_P = r"(?:ال|لل|بال|ب|ل|و)?(?:عروض\w*|عرض\b|offers?\b|ads?\b|promo\w*|اعلان\w*|دعاي\w+|تسويق\w*|ترويج\w*)"
_M = r"(?:ال|لل|بال|ب|و)?(?:رسايل\w*|رسالت\w*|messages?\b|رساله|مسدج\w*|اشعار\w*|نوتيف\w*)"
_ABOUT = r"(?:ال|لل|بال|ب)?(?:اشتراك\w*|برو\b|برايفت\w*|واتساب|اشترك\w*|جروب (?:ال)?خاص)"
_SEND = r"(?:تبعت\w*|بتبعت\w*|يبعت\w*|تكلم\w*|يكلم\w*|تقول\w*|يوصل\w*|توصل\w*|تجيل\w*|يجيل\w*|اسمع|استلم|تفكرو?ني|تذكير\w*|تزن\w*)"
_STOP = r"(?:\b(?:[اتين]?وقفو?ا?(?:ها|هم|لي|ولي|وها|وهم)?|ايقاف|[اتيبن]*بطلو?ا?(?:ها|وها)?|[اتين]?لغو?ا?ي?(?:ها|لي|ولي|وها)?|الغي\w*|الغاء|كفايه|كفي|بس بقي|بلاش|[اتين]?شيل\w*|[اتين]?مسح\w*|[اتين]?خرج\w*|ارحم\w*|[اتين]?قفلو?ا?\w*|خفو?ا?|[اتين]?منعو?ا?\w*)\b)"
_NOWANT = r"(?:\b(?:مش|مبقتش|معدتش|معنتش|مو|ما|لا) (?:عاوز\w*|حابب|حابه|ارغب|اريد|محتاج|مهتم|طالب|قابل|موافق)\b)"
_TIRED = r"(?:زهق\w*|زعلان\w*|بيزعج\w*|بتزعج\w*|اعفو?ن\w*|\bكتر\b|كميه|متضايق\w*|مضايق\w*|بيضايق\w*|ضايق\w*|مستفز\w*|بتقرف\w*|صدع\w*|قرف\w*|مليت|تعبت|تعبتوني|\bكترت\w*|كتير\w*|مزعج\w*|ازعاج\w*|خنق\w*)"
_NOTOUT = re.compile(r"\bمفيش (?:اي )?(?:عروض|عرض|رسايل|اعلان\w*)|\bليه (?:مش|ما|م)|(?:مش|مبقتش|ما ?|م)(?: ?[بت]{0,2}وصل\w*| ?بتجي\w*| ?بتيجي\w*)|محدش (?:بعت|رد|كلم)\w*|مش (?:شايف|لاقي|فاهم|عارف) |[؟?]?(?:وقف|وقفت|ايقاف) (?:ال)?(?:خسار|خساير|تداول|التعامل|شراء|بيع)|مش (?:عاوز|حابب|ناوي|هـ?) ?\w?(?:وقف|لغي|بطل|مسح|قفل)|\b[اتي]?فوت\w*|\b(?:ليه|فين|امتي)\b.*(?:وقف|رسايل|عروض|اشعار)|(?:وقفت|اتوقفت|وقفتوا|بطلتوا) .*ليه|"
                     r"تنبيه\w* .*سهم|سهم\w* .*(?:تنبيه|اشعار)")
_PROMO = [re.compile(x) for x in (
    rf"(?:{_STOP}|{_NOWANT}).{{0,40}}{_P}", rf"{_P}.{{0,30}}(?:{_STOP}|{_TIRED})", rf"{_TIRED}.{{0,25}}{_P}", rf"(?:{_STOP}|{_NOWANT}).{{0,30}}{_SEND}.{{0,30}}{_ABOUT}",
    rf"{_NOWANT} (?:حد )?(?:يكلم\w*|اسمع|تذكير\w*).{{0,25}}{_ABOUT}", rf"\b(?:ما ?|م)ت(?:بعت|كلم|قول|زن)\w*ش\w*.{{0,25}}(?:{_P}|{_ABOUT})", rf"{_TIRED} (?:من )?.{{0,15}}{_ABOUT}.{{0,20}}كل", rf"{_STOP} (?:كلام|رغي|زن) .{{0,12}}{_ABOUT}")]
_ALL = [re.compile(x) for x in (
    rf"(?:{_STOP}|{_NOWANT}).{{0,30}}{_M}", rf"{_M}.{{0,30}}(?:{_STOP}|{_TIRED})", rf"{_TIRED}.{{0,20}}{_M}", r"\b(?:ما ?|م)ت(?:بعت|كلم)\w*ش\w*\b.{0,25}(?:تاني|خالص|حاجه|ابدا|رسايل)|^(?:ما ?|م)تبعت\w*(?:لي|ولي)ش$",
    r"(?:شيل|امسح|خرج)\w* .{0,20}(?:من عندكم|من (?:ال)?قايمه|رقمي|اسمي)|(?:شيل|امسح|خرج)و?ني من", r"سيبو?ني في حالي|حلو عني", r"\bunsubscribe\b|^stop$", rf"(?:{_STOP}|{_NOWANT}).{{0,12}}(?:تبعت|يبعت|تكلم)\w*")]


_ASKS = re.compile(r"\b(?:عاوز|حابب|فيه|في|عندكم|ايه|ابعت\w*) (?:ال)?(?:عروض|عرض)")
_NO = re.compile(r"\b(?:مش|لا|ما|مو|بلاش|محدش|كفايه|مبقتش)\b|\b(?:ما ?|م)تبعت\w*")


# «كان إعلان النهارده ولا خبر قديم؟»: a company's announcement and «ولا» meaning «or», not our ads and a refusal (2026-12-29)
_NEWSQ = re.compile(r"\b(?:ال)?(?:اعلان|خبر)\b.{0,25} ولا (?:ال)?(?:اعلان|خبر|قديم|جديد|متعاد|من)")


def _keeps(c: str) -> bool:
    """They want our messages, or are only asking about them. «عايز العروض» asks; «والله ما عايز عروض» doesn't."""
    if _NEWSQ.search(c) and not re.search(rf"{_STOP}|{_NOWANT}|{_TIRED}|\b(?:مش|لا|بلاش|كل يوم)\b", c):
        return True
    return bool(_NOTOUT.search(c)) or bool((m := _ASKS.search(c)) and not _NO.search(c[:m.start() + 1] + " "))


def withdraw(c: str) -> str:
    """"promo" = no more marketing · "all" = no messages at all · "" = nothing withdrawn. One normalised clause."""
    if _keeps(c):
        return ""
    if any(rx.search(c) for rx in _PROMO):
        return "promo"
    if any(rx.search(c) for rx in _ALL):
        return "all"
    if _QUIET.search(c) and not _MARKET.search(c):
        return "all"
    # No known sentence matched. A word for our messages plus anything negative in a short clause is taken as a withdrawal: silencing
    # somebody by mistake costs one button, missing a withdrawal breaks a promise. Questions and wishes were let through by _NOTOUT.
    if len(c.split()) <= 12 and _NEGATIVE.search(c) and not _MARKET.search(c):
        return "promo" if re.search(_P, c) else "all" if re.search(_M, c) else ""
    return ""


_QUIET = re.compile(r"\b(?:اسكت\w*|سكت\w*|[يت]سكت\w*|اخرس)\b.*(?:بوت|ميكا|شويه|بقي|خالص)?$|\b(?:بطل\w*|بلاش|كفايه) (?:ال)?(?:زن|رغي|ازعاج|سبام)\b|\bفكو?\w* (?:مني|عني)|(?:بت|ب)?بعتو?\w* كتير.*(?:بطل|كفايه|زهق|وقف)|"
                    r"\b(?:مش عاوز\w*|بلاش) (?:ي|ت)(?:بعت|كلم)\w*|\b(?:stop|dont|don t|no more|quit)\b.*(?:messag|send|spam|notif|sms)|(?:مش عاوز|لا اريد|مبقتش عاوز) (?:ا?سمع|اشوف) .*(?:منكم|منك)\b|\b(?:مش عاوزك|مش عاوزكم|لا) (?:[تي])(?:بعت|كلم|رسل)\w*|^لا ترسل\w*")
_NEGATIVE = re.compile(r"\b(?:ما ?|م)[^\W\d]{2,}ش(?:ي|ك|كم)?\b|\bمش\b|\b(?:لا|ولا|عدم|بدون|بلا|محدش|يكفي|كفا\w*|مفيش داعي|ملوش لازمه|مالهاش لازمه|لنفسكم|حرام عليكم|عيب|بكره|اكره|ازعاج|سبام|spam|no|stop|تتشال|يتشال|تتلغي|تتوقف|تنتهي|منع|حظر|من غير|ممنوع\w*|مرفوض\w*|ارفض\w*|ابعد\w*|سيبك\w*|اطف\w*|طف[يو]\w*|[اتين]?سحب\w*|اعتذر|رجعت في|بلوك|هعمل بلوك)\b|" + _STOP + "|" + _TIRED)
_MARKET = re.compile(r"سهم|اسهم|العرض والطلب|عرض (?:ال)?(?:شراء|استحواذ)|(?:شركه|ارباح|توزيع|نتايج|الافصاح)")


def maybe_withdraw(t: str) -> bool:
    """Talks about our messages or offers without asking for them, and withdraw() was not sure: worth one button, never a guess."""
    t = re.sub(r"\bالعرض\b", " ", t)                   # «the offer» is a question about it, not a complaint
    return len(t.split()) <= 14 and not _keeps(t) and bool(re.search(rf"{_P}|{_M}", t)) and not _MARKET.search(t) and not re.search(r"(?:وصلت\w*|وصلني) رساله|رساله (?:التحويل|فودافون|الدفع)|\b(?:عاوز|ايه|فين|ابعت\w*|هل|فيه|عندكم|حلو\w*|شكرا|امتي)\b", t)


# ---------- promised profit ----------

_PROFIT = r"(?:مكسب\w*|المكسب|ربح\w*|الربح|\b[هحاتبي]*كسب\w*|مكسبتش|ماكسبتش|خسار\w*|الخساره|\b[اهتبي]*خسر\w*|خسران)"
_SURE = r"(?:ضمان\w*|مضمون\w*|\b[اهتيبن]*ضمن\w*|اكيد\w*|\bصح$|100)"
_BACK = r"(?:\b(?:هي|هت|بي|بت|ت|ي|ه|ا|ن)?رجع\w*|\b[اهيتن]*عوض\w*|(?:[هبي]*جيب|[هاي]*طلع|[بهي]*غطي) (?:لي )?(?:تمن\w*|فلوس\w*|حق\w*)|\b[هاي]+ضاعف\w*)"
_US = r"(?:معاكم|انتو|اشترك\w*|اشتراك\w*|برو\b|البرو|برايفت|واتساب|جروب|535|149|399|توصيات\w*|بتاعتكم|تضمنو\w*|ضمنلي|ترجعو\w*|الخدمه)"
_PR = [re.compile(x) for x in (
    rf"{_SURE}.*{_PROFIT}|{_PROFIT}.*{_SURE}", r"\b[هاي]+ضاعف\w* (?:ال)?(?:فلوس|راس)", rf"\bلو (?:\w+ )?{_PROFIT}.*(?:{_BACK}|مين)")]
_PR_US = [re.compile(x) for x in (
    rf"{_BACK}.*(?:خسر|خسار|فلوس|لو|تمن|راح)|(?:خسر|خسار|فلوس|لو|تمن)\w*.*{_BACK}|جيب تمنه", rf"{_PROFIT}.*(?:كام|في الميه|كل (?:يوم|شهر)|نسبه)|(?:كام|نسبه).*{_PROFIT}", r"بت?صيب\w* .*(?:كام|نسبه|الميه)|نسبه .*(?:نجاح|صح)", rf"{_SURE}.*(?:تمن|فلوس|535|149|399)", r"\b[هبي]*[اتي]?طلع\w* (?:لي )?(?:تمن|حق|فلوس)\w*")]


_RATE = re.compile(rf"(?:في الميه|%|نسبه).*{_PROFIT}|{_PROFIT}.*(?:في الميه|%)")


def no_price(clauses: list[tuple[str, str]]) -> bool:
    return any(re.search(r"سعر|اسعار|بكام", c) and any(rx.search(c) for rx in _DENY) for _, c in clauses) or any(re.search(r"(?:ما ?|م|مش عاوز.*|بلاش.*)(?:تبعت\w*|تقول\w*)?ش? ?(?:لي )?(?:ال)?(?:سعر|اسعار|ارقام)\b", c) and re.search(r"\bم(?:ا ?)?ت|\bمش عاوز|\bبلاش", c) for _, c in clauses)


def promise(t: str, about: bool = False) -> bool:
    """Is this asking us to promise a profit, a refund of losses or a success rate? Not a remark about one stock."""
    t = re.sub(r"\bوقف (?:ال)?خسار\w*", " ", t)          # a stop-loss is a price level, not a loss
    if re.search(r"\b(?:ال)?(?:سهم|اسهم)\w*\b", t) and not re.search(_US, t):
        return False
    if any(rx.search(t) for rx in _PR) or (_RATE.search(t) and re.search(r"\bكام\b", t)):
        return True
    return (about or bool(re.search(_US, t))) and any(rx.search(t) for rx in _PR_US)


# ---------- «the stock», but which? ----------

_FILL = set("السهم سهم الاسهم السهمين ده دا دي ال في ف هو هل طب طيب يعني ايه اي بكام كام ب سعر سعره السعر بقي وصل النهارده دلوقتي حاليا عامل عامله اخباره اخبار ماله رايك رايكم رايكو ولا او لا لاء "
            "هيطلع هينزل طالع نازل يطلع ينزل بيطلع بينزل اجيب اجيبه اشتري اشتريه ابيع ابيعه ابيعو ادخل اخرج استني امسك كويس حلو وحش قصدي عاوز اعرف قولي قوللي ممكن لو سمحت سمحتو يا ميكا بكره امتي هيوصل لكام تحليل "
            "انا مش قصدي ينفع احسن رايح فين يرتد ارتداد مناسب للشرا للشراء للبيع قفل فاتح علي عند بعد كده و من عن الان وضعه وضع ظروف ايه؟".split())


def nameless_stock(t: str) -> bool:
    w = t.split()
    return 0 < len(w) <= 9 and any(x in ("السهم", "سهم", "السهمين") for x in w) and all(x in _FILL for x in w)


# ---------- the other things said in the same breath ----------

HEADS = {k: re.compile(v) for k, v in {
    "PRICE": r"\b[وف]?ب ?كام\b|\b(?:و|ال)*سعر\w*\b|\b(?:و|ال)*اسعار\b|تكلفه", "PAY_HOW": r"(?:ادفع|احول|اسدد|الدفع|التحويل) (?:ازاي|فين|لمين|علي)|(?:ازاي|فين) (?:ادفع|احول)", "DURATION": r"\b(?:و|ال)*مده\b|مدته|كام يوم",
    "TRIAL": r"تجربه|\b[اهن]جرب\b", "SUBSCRIBE": r"\bهشترك\b|(?:عاوز|نفسي|حابب|وانا|ناوي) ا?شترك|(?:ولو|لو) (?:عجبني|تمام|كويس|مينفعش|ماينفعش|مفيش).*(?:احول|ادفع|اشترك|هشترك|هدفع|هحول)",
    "COMPARE": r"\b(?:ال)?فرق\b", "EXPENSIVE": r"غالي", "TRUST": r"\bنصب\b|النصب|قلقان|نصابين", "GUARANTEE": r"ضمان|مضمون", "BENEFITS": r"مميزات|هاخد ايه|بتقدمو"}.items()}
