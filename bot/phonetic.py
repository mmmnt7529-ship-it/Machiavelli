"""Find any EGX stock from how people write it: Arabic letters for an English name («فيوتشر كير»
→ Future Care), English names, and typos. Both sides are turned into a rough consonant skeleton
(vowels dropped, letters that sound alike merged) and compared.

The list of all EGX stocks (TradingView's symbol + English name) is in bot/egx_data/egx_all.json;
a few stocks have no ticker there (only an ISIN code), they are still recognized by name."""
from __future__ import annotations

import json
import os
import re
from difflib import SequenceMatcher

_PATH = os.path.join(os.path.dirname(__file__), "egx_data", "egx_all.json")
try:
    with open(_PATH, encoding="utf-8") as f:
        EGX_ALL: dict[str, str] = json.load(f)
except Exception:
    EGX_ALL = {}

_AR = {"ب": "b", "پ": "b", "ت": "t", "ث": "t", "ج": "g", "چ": "g", "گ": "g", "ح": "h", "خ": "h", "د": "d",
       "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "s", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "غ": "g",
       "ف": "f", "ڤ": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h"}
# everything else Arabic (ا و ي ى ة ء ع ئ ؤ أ إ آ) is a vowel sound here: dropped

GENERIC_EN = {"for", "and", "co", "company", "companies", "holding", "holdings", "group", "the", "of", "al", "el",
              "sae", "s", "a", "e", "inc", "ltd", "corp", "corporation", "investment", "investments", "industries",
              "industrial", "industry", "development", "trading", "egp", "-", "&", "egypt", "egyptian",
              "international", "national", "misr"}
GENERIC_AR = {"شركه", "شركة", "القابضه", "القابضة", "قابضه", "هولدنج", "جروب", "للاستثمار", "والتنميه",
              "للتنميه", "مصر", "المصريه", "المصرية", "انترناشيونال", "ايجيبت", "للصناعات", "الصناعات"}


def ar_key(word: str) -> str:
    word = re.sub(r"[هة]$", "", word) if len(word) > 3 else word   # final ه is a vowel (جهينه)
    out = "".join(_AR.get(ch, "") for ch in word)
    return re.sub(r"(.)\1+", r"\1", out)


def en_key(word: str) -> str:
    w = word.lower()
    w = re.sub(r"[^a-z]", "", w)
    for a, b in (("ph", "f"), ("sh", "s"), ("ch", "s"), ("th", "t"), ("gh", "g"), ("kh", "h"), ("ck", "k"),
                 ("qu", "k"), ("x", "ks")):
        w = w.replace(a, b)
    w = re.sub(r"c(?=[eiy])", "s", w)
    w = w.translate(str.maketrans({"c": "k", "q": "k", "j": "g", "v": "f", "p": "b", "w": "", "y": "",
                                   "a": "", "e": "", "i": "", "o": "", "u": ""}))
    return re.sub(r"(.)\1+", r"\1", w)


def _key(word: str) -> str:
    return ar_key(word) if re.search(r"[؀-ۿ]", word) else en_key(word)


def _name_keys(name: str) -> set[str]:
    words = [w for w in re.split(r"[\s\-./&()]+", name.lower()) if w]
    dist = [w for w in words if w not in GENERIC_EN]
    keys = set()
    for ws in (words, dist, dist[:1], dist[:2]):
        k = " ".join(x for x in (en_key(w) for w in ws) if x)
        if len(k.replace(" ", "")) >= 3:
            keys.add(k)
    return keys


def _strip(w: str) -> str:
    return w[2:] if w.startswith("ال") and len(w) > 4 else w


_INDEX: list[tuple[str, str]] = [(k, s) for s, n in EGX_ALL.items() for k in _name_keys(n)]


CHAT = set("""سوق السوق بورصه البورصه نازل نازله طالع طالعه ليه ايه امتي ازاي فين مين هيطلع هينزل هيعمل كتير
قليل خسرت كسبت خساره مكسب النهارده امبارح بكره حد يفهمني جماعه والله انا انت انتو احنا هو هي ده دي دول كده
عشان علشان بس لسه طب اه لا ايوه تمام شكرا مرسي حلو وحش اوي جدا فلوس الفلوس محفظه محفظتي ابيع اشتري اشتريت
بعت داخل خارج نزل طلع وقع واقع ماشي خلاص يعني عايز عاوز ممكن لازم كل حاجه حاجات صباح مساء الخير السلام عليكم
وعليكم ازيك عامل اخبار الاخبار ربنا يارب الحمد لله صح غلط فاهم مش""".split())

AR_EXTRA = {"ICID": ["العالميه للاستثمار والتنميه", "العالميه للاستثمار"],
            "EGS3I0S1C019": ["فيوتشر كير", "فيوتشر كير للصناعات الطبيه"]}
AR_NAME = {"EGS3I0S1C019": "فيوتشر كير للصناعات الطبية"}
# tickers people use that TradingView lists only by ISIN
TICKER_ALIAS = {"FCMD": "EGS3I0S1C019"}  # names with no phonetic link


def candidates(text: str, stop: set[str] = frozenset()) -> list[tuple[float, str, bool]]:
    """[(score, symbol, solid)] best first, for 1–3 word pieces of `text` against every EGX name.
    solid = the piece is long (6+ letters of skeleton) or is (almost) the whole message, so a common
    word like «كتير» inside a sentence never turns into Qatar National Bank."""
    from .symbols import norm
    t = norm(text)
    for sym, names in AR_EXTRA.items():
        if any(n in t for n in names):
            return [(1.0, sym, True)]
    raw = re.findall(r"[\u0600-\u06FFA-Za-z]+", t)
    words = [_strip(w) for w in raw if w.lower() not in stop and w not in GENERIC_AR
             and w.lower() not in GENERIC_EN and w not in CHAT]
    pieces = []
    for n in (3, 2, 1):
        for i in range(len(words) - n + 1):
            k = " ".join(x for x in (_key(w) for w in words[i:i + n]) if x)
            if len(k.replace(" ", "")) >= 3:
                pieces.append((k, n))
    best: dict[str, tuple[float, bool]] = {}
    for k, n in pieces:
        flat = k.replace(" ", "")
        solid = len(flat) >= 6 or n >= len(words) - 1
        for nk, sym in _INDEX:
            nflat = nk.replace(" ", "")
            if abs(len(nflat) - len(flat)) > 3:
                continue
            if min(len(flat), len(nflat)) < 4 and flat != nflat:
                continue                      # 3-letter skeletons must match exactly
            r = SequenceMatcher(None, flat, nflat).ratio()
            if (r, solid) > best.get(sym, (0, False)):
                best[sym] = (r, solid)
    return sorted(((v, s, ok) for s, (v, ok) in best.items()), reverse=True)


def find(text: str, stop: set[str] = frozenset(), min_score: float = 0.86) -> tuple[str | None, list[str]]:
    """(symbol, near misses). Symbol only when one stock clearly fits; otherwise None and up to 4 close ones."""
    c = [x for x in candidates(text, stop) if x[2]]
    if not c:
        return None, []
    top, sym, _ = c[0]
    close = [s for v, s, _ in c if v >= max(0.8, top - 0.08)][:4]
    if top >= min_score and (len(c) == 1 or c[1][0] < top - 0.04):
        return sym, close
    return None, close


def name(sym: str) -> str:
    return EGX_ALL.get(sym, sym)


def short(sym: str) -> str:
    """The code people know: the ticker, or the common one for ISIN-only listings (FCMD)."""
    return next((t for t, s in TICKER_ALIAS.items() if s == sym), sym)


def has_ticker(sym: str) -> bool:
    return bool(re.fullmatch(r"[A-Z0-9]{2,6}", sym))
