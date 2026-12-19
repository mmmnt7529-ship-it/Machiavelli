"""Plain-text routing for gold / silver / crypto / US markets in private chat (owner 2026-12-19: «بيتكوين» or
«تحليل الدهب» got «أنا بتكلم في البورصة المصرية بس» although the bot has those tools).
route(text) -> ("gold", section) | ("world", "/btc") | None. Short texts only, so a long sentence about an
Egyptian stock that mentions gold in passing is not hijacked."""
import re

_AR = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ة": "ه", "ى": "ي", "ؤ": "و", "ئ": "ي"})


def _norm(t: str) -> str:
    t = re.sub(r"[\u064b-\u0652\u0640]", "", t.lower()).translate(_AR)
    return re.sub(r"[^\w&\s]", " ", t)


GOLD = ("دهب", "ذهب", "xau", "اونصه", "الاونصه", "dahab", "gold", "جرام الدهب", "عيار 21", "عيار21", "جنيه الدهب")
GOLD_SEC = (("خطه", "plan"), ("صفقه", "plan"), ("ادخل", "plan"), ("دخول", "plan"), ("مستوي", "levels"), ("دعم", "levels"),
            ("مقاوم", "levels"), ("فني", "tech"), ("تحليل", "tech"), ("مؤشر", "tech"), ("اخبار", "news"), ("خبر", "news"),
            ("دولار", "drivers"), ("مصر", "egypt"), ("جرام", "egypt"), ("عيار", "egypt"), ("جنيه الدهب", "egypt"))
WORLD = (
    (("بيتكوين", "بتكوين", "بيتكون", "btc", "bitcoin"), "/btc"),
    (("ايثريوم", "ايثيريوم", "اثيريوم", "ايث", "eth", "ethereum"), "/eth"),
    (("كريبتو", "كربتو", "كربيتو", "كريبيتو", "crypto", "عملات رقميه", "العملات الرقميه", "عملات مشفره", "العملات المشفره"), "/crypto"),
    (("فضه", "الفضه", "silver", "xag"), "/silver"),
    (("ناسداك", "نازداك", "nasdaq"), "/nasdaq"),
    (("اس اند بي", "اس اند بى", "s&p", "sp500", "spx", "اس بي 500"), "/spx"),
    (("اخبار عالميه", "الاخبار العالميه", "اخبار العالم"), "/worldnews"),
    (("داو جونز", "الداو", "وول ستريت", "اسهم امريكا", "الاسهم الامريكيه", "اسهم امريكيه", "السوق الامريكي",
      "البورصه الامريكيه", "الاسواق العالميه", "الاسواق العالمية", "السوق العالمي", "world"), "/world"),
)
US = re.compile(r"(?:سهم|اسهم)\s+(?:امريكي|امريكا)?\s*([A-Za-z]{1,5})\b|/?us\s+([A-Za-z]{1,5})\b", re.I)


def _has(t: str, words) -> bool:
    return any(re.search(rf"(?<!\w)(?:وال|بال|لل|ال|و|ب)?{re.escape(w)}(?!\w)", t) or (len(w) > 4 and w in t)
               for w in words)


def route(text: str):
    t = _norm(text).strip()
    if not t or len(t.split()) > 8:
        return None
    m = US.search(text)
    if m and ("امريك" in t or t.startswith(("us", "/us"))):
        return ("world", "/us", (m.group(1) or m.group(2)).upper())
    for words, cmd in WORLD:
        if _has(t, words):
            return ("world", cmd, "")
    if _has(t, GOLD):
        for w, sec in GOLD_SEC:
            if w in t:
                return ("gold", sec, "")
        return ("gold", "home!", "")
    return None
