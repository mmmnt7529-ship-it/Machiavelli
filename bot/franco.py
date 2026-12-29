"""Franco-Arabic (Arabizi) → Arabic letters, for understanding chat and questions only («el borsa 3amla eh»,
«ya3ni eh wa2f 5osara»). Stock names and tickers are never touched: words we don't know and that carry no
Franco digit stay as they are, so «COMI» or «fawry» still go to the normal stock search."""
import re

WORDS = {
    # chat
    "eh": "ايه", "eih": "ايه", "ehh": "ايه", "eah": "ايه", "a": None, "ezay": "ازاي", "ezai": "ازاي", "izay": "ازاي",
    "ezayak": "ازيك", "ezayk": "ازيك", "izayak": "ازيك", "leh": "ليه", "leeh": "ليه", "lih": "ليه",
    "emta": "امتي", "imta": "امتي", "fein": "فين", "fen": "فين", "feen": "فين", "meen": "مين", "min": "مين",
    "keda": "كده", "kda": "كده", "kdh": "كده", "dlwa2ty": "دلوقتي", "dlw2ty": "دلوقتي", "delwa2ty": "دلوقتي",
    "dlwa2ti": "دلوقتي", "elnaharda": "النهارده", "nharda": "النهارده", "naharda": "النهارده",
    "enaharda": "النهارده", "el": "ال", "w": "و", "we": "و", "wala": "ولا", "walla": "ولا", "ana": "انا",
    "enta": "انت", "inta": "انت", "enty": "انت", "ya": "يا", "mika": "ميكا", "meka": "ميكا", "yaba": "يابا",
    "aho": "اهو", "tab": "طب", "tayeb": "طيب", "tyb": "طيب", "tmam": "تمام", "tamam": "تمام", "shokran": "شكرا",
    "shukran": "شكرا", "merci": "ميرسي", "ahlan": "اهلا", "salam": "سلام", "msa": "مساء", "masa2": "مساء",
    "sabah": "صباح", "elkheir": "الخير", "elkhir": "الخير", "el5er": "الخير", "5er": "خير", "khir": "خير",
    "hello": "اهلا", "hi": "اهلا", "momken": "ممكن", "mmkn": "ممكن", "ma3lesh": "معلش", "m3lsh": "معلش",
    "msh": "مش", "mesh": "مش", "mish": "مش", "mfesh": "مفيش", "mafeesh": "مفيش", "fe": "في", "fi": "في",
    "fy": "في", "3ala": "على", "3la": "على", "ala": "على", "men": "من", "mn": "من", "ely": "اللي", "elly": "اللي",
    "illi": "اللي", "da": "ده", "dah": "ده", "di": "دي", "dy": "دي", "kol": "كل", "koll": "كل", "7aga": "حاجه",
    "7aja": "حاجه", "hwa": "هو", "howa": "هو", "heya": "هي", "hya": "هي", "kam": "كام", "kaam": "كام",
    # want / do
    "3ayez": "عاوز", "3awez": "عاوز", "3ayz": "عاوز", "3awz": "عاوز", "aayez": "عاوز", "a3mel": "اعمل",
    "a3ml": "اعمل", "a3raf": "اعرف", "a3rf": "اعرف", "2oly": "قولي", "oly": "قولي", "2olli": "قولي",
    "3amel": "عامل", "3aml": "عامل", "3amla": "عامله", "3amlah": "عامله", "ya3ni": "يعني", "y3ni": "يعني",
    "ya3ny": "يعني", "yaani": "يعني", "ma3na": "معني", "m3na": "معني", "eshtery": "اشتري", "ashtery": "اشتري",
    "ashtry": "اشتري", "eshtry": "اشتري", "ab3": "ابيع", "abe3": "ابيع", "abee3": "ابيع", "a5osh": "ادخل",
    "ad5ol": "ادخل", "adkhol": "ادخل", "a5rog": "اخرج", "akhrog": "اخرج", "2bda2": "ابدا", "abda2": "ابدا",
    "abda": "ابدا", "at3alem": "اتعلم", "at3allem": "اتعلم", "2at3alem": "اتعلم",
    # market
    "borsa": "البورصه", "elborsa": "البورصه", "bursa": "البورصه", "so2": "السوق", "sou2": "السوق",
    "elso2": "السوق", "souq": "السوق", "suq": "السوق", "soq": "السوق", "sahm": "سهم", "sahmm": "سهم",
    "ashom": "اسهم", "as-hom": "اسهم", "ashum": "اسهم", "akhbar": "اخبار", "a5bar": "اخبار", "akbar": "اخبار",
    "ta7lil": "تحليل", "t7lil": "تحليل", "ta7leel": "تحليل", "da3m": "دعم", "mo2awma": "مقاومه",
    "m2awma": "مقاومه", "moqawma": "مقاومه", "wa2f": "وقف", "waqf": "وقف", "5osara": "خساره", "5sara": "خساره",
    "khosara": "خساره", "khsara": "خساره", "maksab": "مكسب", "mksb": "مكسب", "rb7": "ربح", "ruba7": "ربح",
    "tawzi3at": "توزيعات", "kobon": "كوبون", "coupon": "كوبون", "moshr": "مؤشر", "mo2sher": "مؤشر",
    "mo2shr": "مؤشر", "m2shr": "مؤشر", "mo7fza": "محفظه", "ma7faza": "محفظه", "m7fza": "محفظه",
    "tanbih": "تنبيه", "tanbeh": "تنبيه", "modarba": "مضاربه", "modaraba": "مضاربه", "mdarba": "مضاربه",
    "estesmar": "استثمار", "estthmar": "استثمار", "esthmar": "استثمار", "sa3r": "سعر", "s3r": "سعر",
    "el3omla": "العموله", "3omola": "عموله", "3omla": "عموله", "darayeb": "ضرايب", "dahab": "دهب",
    "dollar": "دولار", "dolar": "دولار", "fayda": "فايده", "elfayda": "الفايده", "hesab": "حساب",
    "7esab": "حساب", "7sab": "حساب", "sherka": "شركه", "shrka": "شركه", "semsara": "سمسره", "fa2da": "فايده",
    "tale3": "طالع", "tal3": "طالع", "nazel": "نازل", "nazl": "نازل", "hayetla3": "هيطلع", "hytla3": "هيطلع",
    "hayenzel": "هينزل", "hynzl": "هينزل", "a7mar": "احمر", "a5dar": "اخضر", "akhdar": "اخضر",
    "motawaset": "متوسط", "mtwst": "متوسط", "metwasat": "متوسط", "sharia": "شريعه", "7alal": "حلال",
    "halal": "حلال", "7aram": "حرام", "haram": "حرام", "nasb": "نصب", "elnasb": "النصب",
}

# letters, longest first
_LETTERS = [("kh", "خ"), ("sh", "ش"), ("th", "ث"), ("gh", "غ"), ("ou", "و"), ("oo", "و"), ("ee", "ي"),
            ("aa", "ا"), ("2", "ء"), ("3", "ع"), ("5", "خ"), ("7", "ح"), ("8", "غ"), ("6", "ط"), ("9", "ص"),
            ("a", "ا"), ("b", "ب"), ("t", "ت"), ("g", "ج"), ("j", "ج"), ("h", "ه"), ("d", "د"), ("z", "ز"),
            ("r", "ر"), ("s", "س"), ("f", "ف"), ("q", "ق"), ("k", "ك"), ("l", "ل"), ("m", "م"), ("n", "ن"),
            ("w", "و"), ("y", "ي"), ("i", "ي"), ("o", "و"), ("u", "و"), ("e", ""), ("p", "ب"), ("v", "ف"),
            ("c", "ك"), ("x", "كس")]


def _translit(w: str) -> str:
    out, i = [], 0
    while i < len(w):
        for a, b in _LETTERS:
            if w.startswith(a, i):
                # a short vowel in the middle of a word is usually not written in Arabic
                if a in ("a", "o", "u") and 0 < i < len(w) - 1 and not w[i + 1:i + 2].isdigit():
                    b = ""
                if a == "2" and i == 0:
                    b = "ا"
                out.append(b)
                i += len(a)
                break
        else:
            out.append(w[i])
            i += 1
    return "".join(out)


# market words with digits that are NOT Franco («egx30» used to become «جكسع0», 2026-12-29)
KEEP = re.compile(r"^(egx\d*|egp|usd|eur|btc|eth|usdt|rsi\d*|macd|ema\d*|sma\d*|ma\d+|t\d|q[1-4]|h[12]|\d+[a-z]{1,2})$")


def is_franco(text: str) -> bool:
    """Mostly Latin letters, no Arabic, and at least one known Franco word or a Franco digit inside a word."""
    if re.search(r"[\u0600-\u06FF]", text):
        return False
    words = re.findall(r"[A-Za-z0-9\-]+", text.lower())
    if not words:
        return False
    known = sum(1 for w in words if w in WORDS and WORDS[w])
    digit_words = sum(1 for w in words if re.search(r"[a-z]", w) and re.search(r"[235789]", w) and not KEEP.match(w))
    return known >= 1 and (known + digit_words) >= max(1, len(words) // 3) or digit_words >= 1


def to_arabic(text: str) -> str:
    """Arabic-letter version of a Franco message; the text itself when it isn't Franco."""
    if not is_franco(text):
        return text
    out = []
    for tok in re.findall(r"[A-Za-z0-9\-]+|[^A-Za-z0-9\-\s]+", text):
        low = tok.lower()
        if KEEP.match(low):
            out.append(tok)                                  # egx30, rsi14, q3: market words, kept
        elif tok.isupper() and 2 <= len(tok) <= 6 and tok.isalpha():
            out.append(tok)                                  # a ticker: COMI, TMGH
        elif low in WORDS:
            if WORDS[low]:
                out.append(WORDS[low])
        elif low.startswith("el") and low[2:] in WORDS and WORDS[low[2:]]:
            v = WORDS[low[2:]]
            out.append(v if v.startswith("ال") else "ال" + v)
        elif re.search(r"[a-z]", low) and re.search(r"[235789]", low):
            out.append(_translit(low))                       # clearly Franco: «7elw», «ma3rofa»
        else:
            out.append(tok)                                  # unknown Latin word (maybe a stock name)
    merged = []
    for w in out:                                            # «el» + word → «الword»
        if merged and merged[-1] == "ال" and re.match(r"[\u0600-\u06FF]", w):
            merged[-1] = w if w.startswith("ال") else "ال" + w
        else:
            merged.append(w)
    return " ".join(merged)
