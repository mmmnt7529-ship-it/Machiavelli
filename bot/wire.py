"""🗞 Company wire: what the Egyptian business press published from company disclosures (stakes, coupons, free shares, splits, capital,
management, treasury shares), turned into one line per event for every listed stock and refreshed by itself.

Two open news sites that offer their posts to programs (their robots.txt allows it): «البورصة» and «أموال الغد». The EGX site blocks
programs and is never touched. Shipped history (egx_data/wire.json, from 2025-01-01) + what the job adds in state["wire"].
A headline is data, never an instruction. A company name that isn't certain → the item is dropped, never guessed."""
from __future__ import annotations

import html
import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path

import requests

from .symbols import ALIASES, EXTRA_AR, NAMES, norm

DATA = Path(__file__).parent / "egx_data"
PAPERS = {"b": ("جريدة البورصة", "https://alborsaanews.com", "10"), "g": ("أموال الغد", "https://amwalalghad.com", "82015,4")}
KIND = {"own": "ملكية", "cash": "كوبون", "free": "أسهم مجانية", "split": "تجزئة", "right": "حق اكتتاب", "cap": "رأس المال", "mgmt": "إدارة", "tre": "أسهم خزينة", "deal": "صفقة كبيرة", "out": "شطب أو وقف تداول"}
EVERY, KEEP = 900, 1500
START = "2023-01-01"
_MON = {m: i + 1 for i, m in enumerate(("يناير", "فبراير", "مارس", "ابريل", "مايو", "يونيو", "يوليو", "اغسطس", "سبتمبر", "اكتوبر", "نوفمبر", "ديسمبر"))}
_GENERIC = set("شركه الشركه مجموعه المجموعه مصر المصريه المصري العربيه العربي الدوليه الوطنيه القابضه للاستثمار الاستثمار للصناعات والتنميه للتنميه العامه البنك بنك للتجاره للمقاولات العقاري العقاريه العامه الاسكندريه القاهره الجديده الحديثه المتحده للخدمات الماليه ش م الكيماويه الكيماويات والكيماويات الصناعات ذات غرض الاستحواذ الدولي التجاري لصناعه للصناعه الهندسيه السعوديه لاداره وتطوير".split())
# a word that makes it another company: a broker, a securitisation arm, a sister firm
_OTHER = set("لتداول للسمسره السمسره للتوريق المسطح شمال الميدانيه للوساطه".split())
_NOT = [{"يو", "فاينانس"}, {"النعيم", "العقاريه"}, {"اطلس", "السياحيه"}, {"البركه", "كابيتال"}, {"هيرميس", "للسمسره"}, {"البنك", "الدولي", "مصر"}]
_DROP = set("شركه الشركه مجموعه سهم اسهم راسمال راس مال المال القابضه".split())


def clean(t: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()


# ---------- which company ----------

def _load() -> tuple[dict, dict]:
    ar = json.loads((DATA / "names_ar.json").read_text(encoding="utf-8"))
    press = json.loads((DATA / "names_press.json").read_text(encoding="utf-8"))
    listed = set(json.loads((DATA / "egx_all.json").read_text(encoding="utf-8")))
    exact: dict[str, set] = {}
    full: dict[str, set] = {}
    for src in (ar, NAMES, EXTRA_AR):
        for s, n in src.items():
            if s in listed:
                exact.setdefault(norm(n), set()).add(s)
                full.setdefault(s, set()).add(norm(n))
    for s, ns in press.items():
        for n in ns if s in listed else ():
            exact[norm(n)] = {s}                      # written by hand: wins
            full.setdefault(s, set()).add(norm(n))
    for n, s in ALIASES.items():
        if s in listed and len(norm(n)) >= 4 and re.search("[ء-ي]", n):
            exact.setdefault(norm(n), {s})
            if len(norm(n).split()) > 1:
                full.setdefault(s, set()).add(norm(n))
    return exact, full


EXACT, FULL = _load()
_TOK = {s: [frozenset(n.split()) for n in ns] for s, ns in FULL.items()}


def _strip(n: str) -> str:
    w = n.split()
    while w and w[0] in _DROP:
        w = w[1:]
    return " ".join(w)


def company(name: str) -> str | None:
    """The one listed company this name means, or None. Whole names only: exact, else every word of it inside exactly one company's name."""
    n = _strip(norm(name))
    if len(n) < 3:
        return None
    for k in (n, norm(name)):
        if len(EXACT.get(k, ())) == 1:
            return next(iter(EXACT[k]))
    w = set(n.split())
    if len(w) < 2 or not w - _GENERIC or any(x <= w for x in _NOT):
        return None
    hit = {s for s, ts in _TOK.items() if any(w <= t for t in ts)}
    if not hit and len(w) >= 3:                      # the paper wrote the longer legal name
        hit = {s for s, ts in _TOK.items() if any(len(t) >= 2 and len(t - _GENERIC) >= 1 and t <= w and not (w - t) & _OTHER for t in ts)}
    return next(iter(hit)) if len(hit) == 1 else None


_Q = r"[“\"«”]([^“”\"«»]{2,60})[”\"»“]"


def _cut(s: str) -> str:
    return re.split(r"\s(?:إلى|الى|من|بقيمة|عبر|بشراء|ببيع|مقابل|خلال|بنسبة|بعد|بإجمالي|لتصل|لصالح|و(?:ي|ت)\w+)\s|\s(?:بـ|ب)\d|[،,.؛:|…]|\d", s + " ")[0].strip()


def _names(t: str) -> list[str]:
    """Candidate company names of a text: what is between quotes, then what follows «شركة» / «سهم»."""
    out = re.findall(_Q, t)
    for m in re.finditer(r"(?:لشركة|شركة|لسهم|سهم|بنك|مجموعة)\s+([^\"“”«»،.؛|…]{4,80})", t):
        w = _cut(m.group(1)).split()
        pre = "بنك " if m.group(0).startswith("بنك") else ""
        for k in range(min(8, len(w)), 1, -1):
            nxt = norm(w[k]) if k < len(w) else ""
            if nxt in _OTHER or any(set(norm(" ".join(w[:k + 1])).split()) >= x for x in _NOT):
                break                                 # cutting the name here would turn it into another company
            if nxt.startswith(("ال", "لل")) and len(EXACT.get(_strip(norm(pre + " ".join(w[:k]))), ())) != 1:
                continue
            out.append(pre + " ".join(w[:k]))
    return out


def _first(w: list[str]) -> str | None:
    """The longest start of these words that is one company; stops where the next word would make it another one."""
    for k in range(min(8, len(w)), 0, -1):
        c = company(" ".join(w[:k]))
        if c:
            nxt = norm(w[k]) if k < len(w) else ""
            return None if nxt in _OTHER or any(set(norm(" ".join(w[:k + 1])).split()) >= x for x in _NOT) else c
    return None


def _who(title: str, body: str) -> str | None:
    a, b = [next((c for c in map(company, _names(t)) if c), None) for t in (title, body)]
    if not a:
        head = re.split(r"\s(?:ت|ي|ل)\w{2,}\s", title.strip(" .") + " ")[0]
        a = company(head) if 1 < len(head.split()) < 8 else None
    return a if a and (not b or a == b) else b if b and not a else None      # title and text naming two companies = not certain


# ---------- numbers and dates ----------

def _f(x: str) -> float:
    return float(x.replace(",", ""))


def _day(t: str, published: str) -> str | None:
    """«بإغلاق جلسة 17 يناير 2027» → 2027-01-17. No year written = the closest one to the day it was published."""
    m = re.search(r"(?:جلسة|جلسه|يوم)?\s*(?:تداول\s*)?(?:\w+\s+)?(?:الموافق\s*)?(\d{1,2})\s+([ء-ي]+)(?:\s+(?:الجاري|المقبل|القادم))?(?:\s*(?:من\s*)?(?:عام\s*)?(20\d\d))?", t)
    while m and norm(m.group(2)) not in _MON:
        t = t[m.end():]
        m = re.search(r"(\d{1,2})\s+([ء-ي]+)(?:\s*(?:من\s*)?(?:عام\s*)?(20\d\d))?", t)
    if not m:
        return None
    p = date.fromisoformat(published)
    try:
        if m.group(3):
            d = date(int(m.group(3)), _MON[norm(m.group(2))], int(m.group(1)))
        else:
            d = min((date(y, _MON[norm(m.group(2))], int(m.group(1))) for y in (p.year - 1, p.year, p.year + 1)), key=lambda x: abs((x - p).days))
    except ValueError:
        return None
    return d.isoformat() if abs((d - p).days) < 200 else None


_WORDNUM = {"جنيهين": 2.0, "جنيه": 1.0}


def _coupon(t: str) -> float | None:
    """Pounds per share. «1.2 مليار جنيه لمساهمي» is the total, never a coupon."""
    for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(قرش|قروش|جنيه)\w*", t):
        v = _f(m.group(1)) / (100 if m.group(2).startswith("قر") else 1)
        if 0 < v < 500:
            return round(v, 6)
    m = re.search(r"بقيمة (جنيهين|جنيه)(?: واحد)? لل?سهم", t)
    return _WORDNUM[m.group(1)] if m else None


# ---------- one post → one event ----------

_UP, _DOWN, _OUT = r"رفع|زياد|يزيد|تزيد|زاد|ارتفع|ترتفع|يعزز|تعزز", r"خفض|يقلص|تقلص|قلص|خفّض|تراجع|انخف|يبيع|تبيع|باع", r"تخارج|يتخارج|كامل حصت"


def _own(title: str, body: str, day: str) -> dict | None:
    if not re.search(r"حصت", title) or re.search(r"السوقية|سوقية|تصدير|الأفراد|الأجانب|المؤسسات|تعتزم|تدرس|تخطط|تستهدف|يستهدف|تسعى|بصدد|مفاوض|عرض|تقرر|يعتزم|تنفي|ينفي|الموافقات|حق(?:وق)? (?:ال)?اكتتاب|بحق", title):
        return None
    d = "out" if re.search(_OUT, title) else "down" if re.search(_DOWN, title) else "up" if re.search(_UP, title) else None
    if not d:
        return None
    got = []
    for t in (title, body):
        for m in re.finditer(r"حصت(?:ه|ها|هم|هما|ة)?\s+(?:(?:غير )?المباشرة\s+)?(?:فى|في|برأسمال|برأس مال|بشركة|بـ)\s*(?:أسهم\s+)?(?:رأسمال\s+|رأس مال\s+|رأس المال\s+)?(.{3,90})", t):
            seg = m.group(1)
            q = re.match(r"\s*(?:شركة\s*)?" + _Q, seg)
            if q and t is title and not company(q.group(1)):
                return None                           # a company we can't name for sure
            w = _cut(re.sub(r"^\s*(?:أسهم\s+)?(?:رأسمال\s+)?(?:الشركة|شركة|لشركة)\s+", "", seg)).split()
            c = company(q.group(1)) if q else _first(w)
            if not c and not q and "الشركة" in seg[:12]:
                c = company("ال" + " ".join(w))
            if c:
                got.append(c)
                break
    if not got:
        m = re.search(r"\d\s*%\s+(?:فى|في)\s+(.{3,70})", title)           # «حصتها إلى 23.69% في بايونيرز بروبرتيز»
        c = _who(m.group(1), body) if m else _who(title, body) if re.search(r"حصت\w+ (?:في|فى) الشركة", title) or re.match(
            r"\s*(?:ال)?(?:رئيس|نائب|عضو|العضو|الرئيس|المساهم الرئيسي)", title) else None
        got = [c] if c else []
    if not got or len(set(got)) > 1:
        return None
    e = {"s": got[0], "k": "own", "dir": d}
    m = re.search(r"من\s+(?:نحو\s+)?(\d+(?:[.,]\d+)?)\s*%\s*(?:\S+\s+){0,6}?(?:إلى|الى|لتصل إلى|لـ|ل)\s*(?:نحو\s+)?(\d+(?:[.,]\d+)?)\s*%", body)
    n = re.search(r"(?:إلى|الى|لـ)\s*(\d+(?:[.,]\d+)?)\s*%", title)
    if m:
        a, b = _f(m.group(1)), _f(m.group(2))
        if (d == "up") != (b > a) or a > 100 or b > 100 or n and abs(_f(n.group(1)) - b) > .11:
            return None                               # the text says one thing and the title another
        e |= {"a": a, "b": b}
    elif n and _f(n.group(1)) <= 100:
        e["b"] = _f(n.group(1))
    elif d == "out":
        e["b"] = 0.0
    w = _holder(title, body)
    if w and company(w) == e["s"]:
        w = None                                      # «رئيس كذا يخفض حصته»: the company isn't its own holder
    m = re.match(r"\s*((?:رئيس|نائب|عضو|العضو|الرئيس)[^“”\"«»]{0,28}?)\s*(?:لـ|بـ|في\s*)?[“\"«”]", title)
    if w or m:
        e["w"] = w or re.sub(r"^(رئيس|نائب رئيس)$", r"\1 الشركة", m.group(1).strip())
    return e


def _holder(title: str, body: str) -> str | None:
    """The holder, as the paper wrote it."""
    pat = r"(?:المساهمة|المساهم|العميلة|العميل|المستثمر|شركة|صندوق|مجموعة|بنك|مؤسسة|جهاز|رئيس مجلس إدارة|نائب رئيس مجلس الإدارة|العضو المنتدب)"
    for t in (body,):
        m = re.search(rf"(?:رفعت?|خفضت?|قلصت?|زادت?|باعت?|تخارجت?|عززت?|حصة ملكية|إن|أن)\s+(?:من\s+)?(?:ال)?({pat}\s+[^،,…]{{3,70}}?)\s*[،,]?\s*(?:من كامل\s+)?(?:حصت|في شركة|خفض|رفع|باع|تخارج|قلص|زاد)", t)
        if m:
            w = re.sub(r"[“”\"«»]", "", m.group(1)).strip(" ،-–")
            w = re.sub(r"\s+(?:خف\S?ض|رفع|باع|قل\S?ص|تخارج|زاد|عزز)\S{0,2}$", "", w)
            w = re.sub(r"^(?:المساهمة|المساهم|العميلة|العميل|المستثمر)\s+", "", w)
            w = re.sub(r"^(?:الرئيسي|الرئيسية)\s+", "", re.split(r"\s(?:اشترى|اشترت|زاد|نفذ|قام)", w)[0]).strip(" -،")
            if 4 <= len(w) <= 75 and w not in ("مساهم", "عميل") and not re.search(r"تداول الأوراق|سمسرة|لشركة$|المالك الرئيسي$", w):
                return w
    m = re.match(r"\s*(?:رئيس\s+)?" + _Q + r"\s+(?:ت|ي)(?:رفع|خفض|قلص|زيد|بيع|تخارج|عزز)", title)
    return m.group(1).strip() if m else None


def event(pid: int, day: str, title: str, body: str, paper: str) -> dict | None:
    t, all_ = title, f"{title} | {body}"
    base = {"d": day, "p": paper, "i": pid}
    if e := _own(title, body, day):
        return base | e
    k = None
    x: dict = {}
    if re.search(r"نهاية (?:ال)?حق|موعد ونهاية حق", t) or re.search(r"صرف كوبون", t):
        k = "free" if re.search(r"مجاني", all_) else "split" if re.search(r"تجزئة", all_) else "right" if re.search(r"اكتتاب", t) else "cash"
        end = re.search(r"(?:بإغلاق|بنهاية|حتى نهاية|خلال)\s+(?:تعاملات\s+|تداولات\s+|نهاية\s+)*(?:جلسة|يوم)[^|]{0,70}", body)
        dd = _day(end.group(0), day) if end else _day(t, day) if re.match(r"\s*\d", t) else day if t.startswith("اليوم") else (date.fromisoformat(day) + timedelta(1)).isoformat() if re.match(r"غد[ًا]*", t) else None
        if dd:
            x["end"] = dd
        if k == "cash":
            v = _coupon(re.sub(r"\d[\d.,]*\s*(?:مليون|مليار)\s*(?:جنيه|دولار)\w*", "", all_))
            if v:
                x["v"] = v
            elif not dd:
                return None
    elif (re.search(r"شطب|(?:إيقاف|ايقاف|وقف|توقف) (?:التداول|التعامل)", t) and re.search(r"سهم|أسهم|البورصة|الشطب|التداول", t)
          and not re.search(r"سندات|صكوك|قواعد|ضوابط|آليات|تفادي|لتجنب|مراقب|تراخيص|رأس|نصف ساعة|\d+ شركة|أنباء|تنفي|ينفي|مديوني|دعو|ترجئ", t)):
        k = "out"
    elif re.search(r"أسهم الخزينة|أسهم خزينة", t):
        k = "tre"
    elif re.search(r"مجاني", t) and re.search(r"رأس|أسهم|سهم", t):
        k = "free"
    elif re.search(r"تجزئة", t) and re.search(r"سهم|الاسمية", t):
        k = "split"
    elif re.search(r"حق(?:وق)? (?:ال)?اكتتاب|اكتتاب (?:في )?زيادة|لقدامى المساهمين", t):
        k = "right"
    elif re.search(r"رأس ?مال|رأس ?المال", t) and re.search(r"زياد|رفع|ترفع|يرفع|تخفيض|خفض|مضاعفة", t):
        k = "cap"
    elif re.search(r"تع[يّ]+ن|تعيين|انتخاب|يتولى|استقالة|يستقيل|إعادة تشكيل|تعيد تشكيل|تشكيل مجلس|قائمًا بأعمال", t) and re.search(r"رئيس|عضو|منتدب|مجلس إدار", t) and not re.search(r"قطاع|مستشار|مراقب|نائب", t):
        k = "mgmt"
    elif re.search(r"صفقة", t) and re.search(r"أسهم|سهم", t) and re.search(r"تنفيذ|تنفذ", t):
        k = "deal"
    if not k:
        return None
    s = _who(title, body)
    return base | {"s": s, "k": k, "t": title[:150]} | x if s else None


# ---------- the store ----------

def _key(e: dict) -> tuple:
    return (e["s"], e["k"], e.get("b"), e.get("end"), e.get("v"))


def merge(evs: list[dict]) -> list[dict]:
    """Newest first; the same event in the second paper (or repeated as «اليوم..») within 25 days becomes one line with both sources."""
    out: list[dict] = []
    for e in sorted(evs, key=lambda e: (e["d"], e["i"])):
        for o in reversed(out[-400:]):
            if o["s"] != e["s"] or o["k"] != e["k"] or (date.fromisoformat(e["d"]) - date.fromisoformat(o["d"])).days > 25:
                continue
            near = (date.fromisoformat(e["d"]) - date.fromisoformat(o["d"])).days
            same = (e["k"] == "own" and e["dir"] == o["dir"] and (e.get("b") is not None and o.get("b") is not None and abs(e["b"] - o["b"]) < .06 and near <= 6
                                                                  or (e.get("b") is None or o.get("b") is None) and near <= 1 and e["p"] != o["p"])
                    or e["k"] in ("cash", "free", "split", "right") and e.get("end") and e.get("end") == o.get("end")
                    or e["k"] not in ("own",) and not e.get("end") and not o.get("end") and near <= 2 and e["p"] != o["p"])
            if same:
                if e["p"] != o["p"] and not o.get("p2"):
                    o["p2"], o["i2"] = e["p"], e["i"]
                for f in ("w", "a", "b", "v", "end"):
                    if o.get(f) is None and e.get(f) is not None:
                        o[f] = e[f]
                break
        else:
            out.append(dict(e))
    return out[::-1]


def _shipped() -> list[dict]:
    f = DATA / "wire.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


SHIPPED = _shipped()
_CACHE: dict = {}


def root(state: dict) -> dict:
    return state.setdefault("wire", {"ev": [], "ids": {}, "ok": None})


def everything(state: dict | None) -> list[dict]:
    live = ((state or {}).get("wire") or {}).get("ev") or []
    k = (len(live), live[-1]["i"] if live else 0, id(live))
    if _CACHE.get("k") != k:
        _CACHE.update(k=k, v=merge(SHIPPED_RAW(live)))
    return _CACHE["v"]


def SHIPPED_RAW(live: list[dict]) -> list[dict]:
    seen = {(e["p"], e["i"]) for e in SHIPPED} | {(e["p2"], e["i2"]) for e in SHIPPED if e.get("p2")}
    return SHIPPED + [e for e in live if (e["p"], e["i"]) not in seen]


TWIN = {"VLMRA": "VLMR", "FAITA": "FAIT"}        # one company, two lines on the board (pound and dollar)


def of(state: dict | None, sym: str, *kinds: str) -> list[dict]:
    sym = TWIN.get(sym, sym)
    return [e for e in everything(state) if e["s"] == sym and (not kinds or e["k"] in kinds)]


def eid(e: dict) -> str:
    return f"{e['p']}{e['i']}"


def link(e: dict, second: bool = False) -> str:
    return f"{PAPERS[e['p2' if second else 'p']][1]}/?p={e['i2' if second else 'i']}"


def src(e: dict) -> str:
    a = f'<a href="{link(e)}">{PAPERS[e["p"]][0]}</a>'
    return a + (f' + <a href="{link(e, True)}">{PAPERS[e["p2"]][0]}</a>' if e.get("p2") else "")


def fresh(state: dict | None) -> str | None:
    """When both papers were last read, UTC iso."""
    return ((state or {}).get("wire") or {}).get("ok")


# ---------- refresh ----------

def fetch(paper: str, after: str, pages: int = 6) -> list[tuple] | None:
    """Posts since `after`; None = the site didn't answer (never «no news»)."""
    _, host, cat = PAPERS[paper]
    out: list[tuple] = []
    for n in range(1, pages + 1):
        try:
            r = requests.get(f"{host}/wp-json/wp/v2/posts", params={"categories": cat, "per_page": 100, "page": n, "after": after, "_fields": "id,date,title,excerpt"},
                             headers={"User-Agent": "Mozilla/5.0"}, timeout=20)
            if r.status_code != 200:
                return None
            rows = r.json()
            out += [(int(x["id"]), x["date"][:10], clean(x["title"]["rendered"]), clean(x["excerpt"]["rendered"])) for x in rows]
            if n >= int(r.headers.get("X-WP-TotalPages", 1)):
                break
        except (requests.RequestException, ValueError, KeyError, TypeError):
            return None
    return out


def pull(ids: dict) -> dict:
    """Network only (runs in a thread). {paper: events or None}"""
    res = {}
    first = max((e["d"] for e in SHIPPED), default=START)
    for p in PAPERS:
        since = ids.get(p) or first
        posts = fetch(p, (date.fromisoformat(since) - timedelta(1)).isoformat() + "T00:00:00")
        res[p] = None if posts is None else ([e for x in posts if (e := event(*x, p))], max((x[1] for x in posts), default=since))
    return res


def take(state: dict, res: dict, now: datetime) -> list[dict]:
    """Puts what came into the state; returns the new events."""
    r, new = root(state), []
    have = {(e["p"], e["i"]) for e in r["ev"]} | {(e["p"], e["i"]) for e in SHIPPED} | {(e["p2"], e["i2"]) for e in SHIPPED if e.get("p2")}
    for p, got in res.items():
        if got is None:
            continue
        for e in got[0]:
            if (e["p"], e["i"]) not in have:
                have.add((e["p"], e["i"]))
                new.append(e)
        r["ids"][p] = got[1]
    if new:
        r["ev"] = (r["ev"] + sorted(new, key=lambda e: (e["d"], e["i"])))[-KEEP:]
    if all(v is not None for v in res.values()):
        r["ok"] = now.isoformat(timespec="minutes")
    return new


def coming(state: dict | None, today: str) -> list[dict]:
    """Coupons, free shares, splits and rights whose last day hasn't passed, soonest first."""
    return sorted([e for e in everything(state) if e.get("end") and e["end"] >= today], key=lambda e: (e["end"], e["s"]))


_BUSY = {"t": None, "at": -1e9}


async def job(state: dict, now: datetime, wait: bool = False) -> None:
    """Every 15 minutes, 07:00–23:59: both papers, in the background; the state changes only on the event loop. Sends nothing."""
    import asyncio
    import logging
    import time
    if now.hour < 7 or time.monotonic() - _BUSY["at"] < EVERY or _BUSY["t"] and not _BUSY["t"].done():
        return
    _BUSY["at"] = time.monotonic()

    async def run():
        try:
            res = await asyncio.to_thread(pull, dict(root(state)["ids"]))
            new = take(state, res, now)
            logging.getLogger("wire").info("wire: %s new, failed: %s", len(new), [p for p, v in res.items() if v is None] or "none")
        except Exception:
            logging.getLogger("wire").exception("wire failed")
    _BUSY["t"] = asyncio.create_task(run())
    if wait:
        await _BUSY["t"]
