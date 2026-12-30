"""👀 «ميكا بيتابعك» (owner, 2026-12-30: like the Instinct assistant, on Telegram, for the Egyptian market). A member says it once in plain words
(«معايا 500 فوري بـ17 و200 جهينة، خليك متابعهم», «فكرني بيه بكرة قبل الجلسة»); Mika says back what was understood, remembers it, and writes first when something
happened: price, news, a big holder, a coupon's last day. One message for everything new, the source beside each fact, and what is NOT known.
Open to everyone; ميكا برو gets more detail, a lower threshold and more messages. Opt-in only: nobody hears from this who didn't ask it to follow a stock.
The memory is `state["follow"]["u"][uid]`; holdings go to the usual portfolio, and only after the member confirms them."""
from __future__ import annotations

import asyncio
import logging
import re
import statistics
import time
from datetime import date, datetime, timedelta
from html import escape

from telegram import InlineKeyboardButton as B, InlineKeyboardMarkup

from . import care as CARE, crm as CRM, evidence as E, personal as P, pro as PRO, wire as WR, workshop as WS, wscreens as S, wsdata as W, wtext as T
from .symbols import px

log = logging.getLogger("follow")
CAP = {False: {"syms": 15, "rem": 10, "day": 3, "gap": 60}, True: {"syms": 50, "rem": 30, "day": 8, "gap": 20}}       # gap = minutes between two messages
STEPS = {False: (4, 8), True: (2.5, 6, 10)}
CALM = (6, 10)
DAYS = {"الاتنين": 0, "الاثنين": 0, "التلات": 1, "الثلاثاء": 1, "التلاتاء": 1, "الاربع": 2, "الاربعاء": 2, "الخميس": 3, "الجمعه": 4, "السبت": 5, "الاحد": 6, "الحد": 6}
DAY_AR = ("الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت", "الأحد")
LAST = {"scan": -1e9, "move": -1e9}
NEWS: dict = {"at": 0.0, "x": []}                    # the last good read of the news feed
FOOT = "\n\n<i>متابعة طلبتها بنفسك، ومش توصية.</i>"


def root(state: dict) -> dict:
    r = state.setdefault("follow", {})
    r.setdefault("stage", "all")
    r.setdefault("u", {})
    r.setdefault("n", {})
    return r


def on(state: dict, uid: int, admins=()) -> bool:
    st = root(state)["stage"]
    return st == "all" or st == "admin" and uid in set(admins) | set(state.get("admins", []))


def mem(state: dict, uid: int, make: bool = True) -> dict:
    u = root(state)["u"]
    if not make:
        return u.get(str(uid)) or {}
    m = u.setdefault(str(uid), {})
    for k, v in (("s", {}), ("rem", []), ("q", [])):
        m.setdefault(k, v)
    return m


def follows(state: dict, uid, sym: str) -> bool:
    """Used by the older alerts, so the same move is never told twice."""
    r = state.get("follow") or {}
    return r.get("stage", "all") != "off" and sym in ((r.get("u") or {}).get(str(uid)) or {}).get("s", {})


def count(state: dict, k: str, n: int = 1) -> None:
    c = root(state)["n"]
    c[k] = c.get(k, 0) + n


def fold(text: str) -> str:
    return re.sub(r"\s+", " ", T.light(re.sub(r"[ـ]", "", text)).replace("ى", "ي")).strip()


# ---------- understanding ----------

_FOLLOW = re.compile(r"تابع ?لي|تابعل|تابعه|تابعها|(خليك|خلي|عايزك|عاوزك|تفضل|كون) (\w+ )?(متابع|تتابع|تابع)|\bراقب|عين(ك|يك) علي|بلغني|عرفني (لو|اخبار)|كلمني لو|قول ?لي لو|ابعت ?لي لو|لو (حصل|في|فيه|جد) (حاجه|جديد)|\bسجل")
_STRONG = re.compile(r"تابع ?لي|تابعل|\bراقب|عين(ك|يك) علي|(خليك|عايزك|عاوزك) (متابع|تتابع)|\bسجل ?لي")
_THAT = re.compile(r"(تابعه|تابعها|تابعهم|راقبه|راقبها|متابعه|متابعهم|متابعها)( (بقي|كويس|لو سمحت))?$|السهم (ده|دا)|لو .*(فيه|له|حصله)$")
_HOLD = re.compile(r"^(انا )?(معايا|معاي|عندي|ماسك|شايل|شاري|محفظتي|سجل ?لي|سجل)\b")
_STOP = re.compile(r"^(بطل|وقف|اوقف|شيل|الغي|كفايه|مش عايزك|متتابعش|ما تتابعش)\b.*(تابع|متابع|راقب|مراقب)|^(متتابعش|ما تتابعش)\b")
_WIPE = re.compile(r"^(امسح|انسي) (ذاكرتك|ذاكرتي|كل حاجه( عني)?|اللي (تعرفه|فاكره) عني)$")
_LIST = re.compile(r"(?<!الناس )(بتتابع ?لي|بتتابع|متابع ?لي|فاكر ?لي|فاكر) (ايه|انهي|مين)|^(تذكيراتي|متابعه ميكا|ميكا بيتابعك|ميكا بيتابعلي)")
_REMIND = re.compile(r"^(يا ميكا |ميكا |ممكن |ابقي |لو سمحت )*(فكرني|تفكرني|ذكرني|تذكرني|افتكر ?لي)\b")
_ASK = re.compile(r"\bليه\b|\bابيع\b|\bاشتري\b|\bاعمل ايه\b|\bاصفي\b|\bينفع\b|\bايه رايك\b|\bخسران\b|\bكسبان\b|\bالاشتراك\b|\bبكام\b")
_FILL = set("""معايا معاي عندي ماسك شايل شاري محفظتي فيها فيهم انا يا ميكا ممكن لو سمحت خليك خلي تابع تابعلي تابعلى لي ليا متابع متابعه متابعهم متابعها تابعهم تابعه تابعها راقب راقبلي راقبهم راقبه عينك عينيك
 علي عليهم عليه عليها بلغني عرفني كلمني قولي قول ابعتلي ابعت سجل سجلي حصل حاجه حاجات مهمه مهم جديد جد فيه في فيها عايز عاوز عايزك عاوزك اعرف سهم اسهم سهمين السهم ده دي دول من عن الاسهم اول باول كل يوم بسعر ب بمتوسط متوسط
 متوسطي متوسطهم سعر جنيه ج واحد اي اخبار خبر حركه حركته اخباره اخبارهم بطل وقف اوقف شيل الغي كفايه متابعه المتابعه تتابع بتتابع مراقبه تراقب متتابعش ما تتابعش مش و او حط حطه من فضلك هو هي نبهني فكرني ذكرني بيه بيها بيهم به عنه بخصوص موضوع
 حصلت حصله حصلهم لهم له لما حد اتحرك يتحرك طلع نزل كمان بس عشان علشان دلوقتي هنا كده بقي اتابع واتابع كلم ابلغني يبلغني بينا الشركه شركه تاني وتاني ال تفكرني تذكرني ابقي افتكرلي""".split())
_NUM = r"\d[\d.,]*"


def _name(part: str) -> tuple[str, bool] | None:
    w = [x for x in re.sub(_NUM, " ", part).replace("،", " ").replace(",", " ").split() if x not in _FILL and not (x[0] in "وبلف" and x[1:] in _FILL)]
    if not w or len(w) > 5:
        return None
    return T.stock(" ".join(w))


def split(t: str) -> list[str]:
    out, cur = [], []
    for w in re.sub(r"(?<!\d)[,،.]|[,،](?!\d)|[؛\n]", " , ", t).split():
        if w == ",":
            out.append(cur)
            cur = []
        elif w == "و" or w[0] == "و" and len(w) > 2 and w not in ("وادي", "وثايق") and not (len(w) > 3 and w[1:] in _FILL):
            out.append(cur)
            cur = [w[1:]] if len(w) > 1 else []
        else:
            cur.append(w)
    return [" ".join(x) for x in out + [cur] if x]


def holdings(t: str) -> list[dict]:
    """[{"s", "q", "p", "sure"}] from «500 فوري ب17 و200 جهينه». A part that names no stock is dropped, never guessed."""
    out: list[dict] = []
    for part in split(t):
        got = _name(part)
        nums = [float(x) for x in map(P._num, re.findall(_NUM, part)) if x]
        if not got:
            if out and nums and not out[-1]["p"] and re.search(rf"\b(ب|بسعر|بمتوسط|متوسط\w*) ?{_NUM}", part):
                out[-1]["p"] = nums[-1]
            continue
        if not got[1] and not nums and out:
            continue
        price = re.search(rf"(?:\bب|\bبسعر|\bبمتوسط|\bمتوسط\w*|\bعلي|@) ?({_NUM})", part)
        p = P._num(price.group(1)) if price else None
        rest = [n for n in nums if n != p] if p else nums
        q = rest[0] if rest else None
        if re.search(rf"{_NUM} (الف|الاف)\b", part) and q:
            q *= 1000
        if p is None and len(rest) > 1:
            p = rest[1]
        if q is not None and (q < 1 or q != int(q)):
            q = None
        if not any(x["s"] == got[0] for x in out):
            out.append({"s": got[0], "q": q, "p": p, "sure": got[1]})
    return out


def when(t: str, now: datetime, sym: str | None = None, state: dict | None = None) -> datetime | str | None:
    """The moment a reminder asks for. "past" = that time has gone, "coupon" = no known last day, None = no time in the sentence."""
    m = re.search(rf"(?:بعد|كمان) (?:({_NUM}) )?(دقيقه|دقايق|ساعه|ساعات|ساعتين|يوم|يومين|ايام|اسبوع|اسبوعين)", t)
    day, hm = None, None
    if m:
        n = P._num(m.group(1)) if m.group(1) else 1
        u = m.group(2)
        n = 2 if u in ("ساعتين", "يومين", "اسبوعين") else n or 1
        if u.startswith("دق"):
            return now + timedelta(minutes=max(n, 1))
        if u.startswith("ساع"):
            if re.search(r"بعد نص ساعه", t):
                n = .5
            return now + timedelta(hours=n)
        day = now.date() + timedelta(int(n * (7 if u.startswith("اسبوع") else 1)))
    elif re.search(r"(بعد|كمان) (نص|نصف) ساعه", t):
        return now + timedelta(minutes=30)
    elif re.search(r"بعد بكر[هةا]", t):
        day = now.date() + timedelta(2)
    elif re.search(r"\bبكر[هةا]\b", t):
        day = now.date() + timedelta(1)
    elif re.search(r"(النهارده|انهارده|النهاردا|الليله|بالليل)", t):
        day = now.date()
    elif re.search(r"كوبون|التوزيع|الحق", t):
        e = next((e for e in WR.coming(state, now.strftime("%Y-%m-%d")) if e["s"] == sym), None)
        if not e:
            return "coupon"
        day, hm = date.fromisoformat(e["end"]) - timedelta(1), (10, 0)
        if day < now.date() or day == now.date() and now.hour >= 10:
            day = date.fromisoformat(e["end"])
    else:
        d = next((v for k, v in DAYS.items() if re.search(rf"\b(يوم )?{k}\b", t)), None)
        if d is not None:
            day = now.date() + timedelta((d - now.weekday()) % 7 or 7)
        elif m2 := re.search(r"(?:يوم )?(\d{1,2})[/-](\d{1,2})\b", t):
            try:
                day = date(now.year, int(m2.group(2)), int(m2.group(1)))
                day = day if day >= now.date() else day.replace(year=now.year + 1)
            except ValueError:
                return None
    c = re.search(r"(?:الساعه|ساعه|علي) (\d{1,2})(?:[:.](\d{2}))?( ونص| وربع| الا ربع)?", t)
    if c and int(c.group(1)) < 24:
        h, mi = int(c.group(1)), int(c.group(2) or {" ونص": 30, " وربع": 15}.get(c.group(3), 0))
        if re.search(r"بالليل|مساء|العصر|الضهر|الظهر|المغرب|العشا|\bم\b", t) and h < 12 or h < 8 and not re.search(r"الصبح|صباح|الفجر|\bص\b", t):
            h += 12
        if c.group(3) == " الا ربع":
            h, mi = h - 1, 45
        hm = (h, mi) if mi < 60 and h < 24 else None
    elif not hm:
        hm = next((v for k, v in {"قبل الجلسه": (9, 30), "قبل الفتح": (9, 30), "اول الجلسه": (10, 5), "بعد الجلسه": (15, 15), "بعد القفل": (15, 15), "الصبح": (9, 0), "الضهر": (12, 0),
                                  "الظهر": (12, 0), "العصر": (16, 0), "المغرب": (18, 0), "بالليل": (20, 0), "الليله": (20, 0)}.items() if k in t), None)
    if not day and not hm:
        return None
    if not day:
        at = datetime.combine(now.date(), datetime.min.time(), now.tzinfo).replace(hour=hm[0], minute=hm[1])
        at = at if at > now else at + timedelta(1)
        while re.search(r"الجلسه|الفتح|القفل", t) and at.weekday() in (4, 5):
            at += timedelta(1)
        return at
    h, mi = hm or (9, 30)
    at = datetime.combine(day, datetime.min.time(), now.tzinfo).replace(hour=h, minute=mi)
    return at if at > now else "past"


def stamp(d: datetime) -> str:
    h = d.hour % 12 or 12
    return f"{DAY_AR[d.weekday()]} {E.dmy(d.strftime('%Y-%m-%d'))} الساعة {h}:{d.minute:02d} {'ص' if d.hour < 12 else 'م'}"


def read(text: str, now: datetime) -> tuple | None:
    """What the sentence asks this assistant for, or None (then it is somebody else's): ("list",) ("wipe",) ("stop", [syms]) ("rem", sym, at, words) ("level", sym, price) ("add", [holdings])"""
    t = fold(text)
    if not t or t.startswith("/") or len(t.split()) > 60:
        return None
    if _WIPE.search(t):
        return ("wipe",)
    if _STOP.search(t):
        return ("stop", [h["s"] for h in holdings(t)])
    if _LIST.search(t) and len(t.split()) <= 7:
        return ("list",)
    if _REMIND.search(t):
        at = when(t, now)
        if at is None and re.search(r"\d", t):
            return None                                       # «ذكرني COMI 90» = a price alert, handled where it always was
        clean = re.sub(r"\b(بعد )?بكر[هةا]\b|قبل الجلسه|بعد الجلسه|الجلسه|الصبح|بالليل|العصر|الضهر|الظهر|النهارده|انهارده|(بعد|كمان) \S* ?(دقيقه|دقايق|ساعه|ساعتين|ساعات|يوم|يومين|ايام|اسبوع|اسبوعين)|الساعه \d+([:.]\d+)?( ونص| وربع| الا ربع)?|\d+[/-]\d+|\b(يوم|قبل|بعد|اخر|كوبون|الكوبون|التوزيعات?|الحق)\b|\b(" + "|".join(DAYS) + r")\b", " ", t)
        clean = _REMIND.sub(" ", clean)
        got = _name(clean) or _name(re.sub(r"\b(?:ب|ل|لل)(?=\w{3})", "", clean))
        if got and not got[1]:
            got = _name(re.sub(r"\bب(?=\w{3})", "", clean)) or got
        return ("rem", got[0] if got and got[1] else None, at, t)
    ask = bool(_FOLLOW.search(t))
    lvl = re.search(rf"\b(وصل|يوصل|عدي|يعدي|كسر|يكسر|نزل|ينزل|طلع|يطلع|بقي|لمس)\w* (?:ل|عن|تحت|فوق|الي)? ?({_NUM})(?! ?(%|٪|في الميه))", t)
    if ask and lvl or re.match(r"^نبهني", t) and not re.search(r"\d", t):
        got = _name(re.sub(r"\b(وصل|يوصل|عدي|يعدي|كسر|يكسر|نزل|ينزل|طلع|يطلع|بقي|لمس)\w*|\b(تحت|فوق|الي|ل)\b", " ", t))
        if lvl:
            return ("level", got[0], P._num(lvl.group(2))) if got and got[1] else None
        return ("add", [{"s": got[0], "q": None, "p": None, "sure": got[1]}]) if got else None
    h = holdings(t)
    if ask and not re.search(r"\bالاشتراك\b|\bتوصي", t):
        strong = bool(_STRONG.search(t))
        if not h and _THAT.search(t) and len(t.split()) <= 9:
            return ("add", [])
        h = [x for x in h if x["sure"] or x["q"] or strong]
        return ("add", h) if h else ("which",) if strong and len(t.split()) <= 7 else None
    if _HOLD.search(t) and h and all(x["q"] for x in h) and not _ASK.search(t):
        left = [w for w in re.sub(_NUM, " ", t).split() if w not in _FILL]
        return ("add", h) if len(left) <= 4 * len(h) else None
    return None


def is_ask(state: dict, uid: int, text: str, admins=()) -> bool:
    """Mine, before the subscription answers get it? A member's own «stop the messages» always wins."""
    if not on(state, uid, admins) or text.startswith("/"):
        return False
    r = read(text, datetime.now(W.TZ))
    if not r or r[0] == "add" and not _FOLLOW.search(fold(text)) and (WS.sess(uid)["wait"] or {}):
        return False
    from . import intent as I
    if r[0] == "stop" and r[1] or r[0] in ("wipe", "rem"):
        return True
    return not (I.classify(text).out or r[0] != "stop" and I.N.maybe_withdraw(I.normalize(text)))


# ---------- answers ----------

def _last(state: dict, uid: int) -> str | None:
    m = mem(state, uid, False)
    asked = list(((state.get("interest") or {}).get("asked") or {}).get(str(uid), {}))
    ws = WS.sess(uid)["sym"]
    return ws or (asked[-1] if asked else None) or m.get("last")


def kb(rows) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[B(a, callback_data=c) for a, c in r] for r in rows])


def what(pro: bool, calm: bool = False) -> str:
    n = CALM[0] if calm else STEPS[pro][0]
    return f"هكلمك لو السهم اتحرك {n:g}٪ أو أكتر في اليوم، أو مساهم كبير زوّد أو قلّل، أو نزل كوبون أو أسهم مجانية" + ("." if calm else "، أو خبر مهم عنه.")


def add(state: dict, uid: int, syms: list[str], now: datetime) -> tuple[list[str], list[str]]:
    m, cap = mem(state, uid), CAP[PRO.is_pro(state, uid)]["syms"]
    ok, no = [], []
    for s in syms:
        if s in m["s"] or len(m["s"]) < cap:
            m["s"].setdefault(s, {"d": now.strftime("%Y-%m-%d")})
            ok.append(s)
        else:
            no.append(s)
    m.pop("off", None)
    if ok:
        m["last"] = ok[-1]
    return ok, no


def added(state: dict, uid: int, ok: list[str], no: list[str]) -> str:
    pro, m = PRO.is_pro(state, uid), mem(state, uid)
    names = " و".join(f"<b>{S.nm(s)}</b>" for s in ok)
    t = f"👀 تمام، متابع {names}.\n\n{what(pro, m.get('calm', False))}\nلو مفيش حاجة مهمة، مش هزعجك." if ok else ""
    if no:
        t += f"\n\n⚠️ وصلت لحد {CAP[pro]['syms']} سهم، فما ضفتش: {'، '.join(S.nm(s) for s in no)}. شيل سهم من متابعتك وضيفهم."
    return t.strip()


def card(state: dict, uid: int) -> tuple[str, InlineKeyboardMarkup]:
    m, pro = mem(state, uid, False), PRO.is_pro(state, uid)
    syms, rem = list(m.get("s", {})), m.get("rem", [])
    rows = []
    if not syms and not rem:
        t = ("👀 <b>ميكا بيتابعك</b>\n\nقولي بكلامك إيه اللي يهمك، وأنا أفتكر وأرجعلك لو حصل حاجة. جرّب تكتب:\n\n"
             "• <code>معايا 500 فوري ب 17 و 200 جهينة خليك متابعهم</code>\n• <code>لو حصل حاجة في طلعت مصطفى بلغني</code>\n• <code>فكرني بفوري بكرة قبل الجلسة</code>\n• <code>بلغني لو فوري وصل 20</code>")
    else:
        t = "👀 <b>ميكا بيتابعك</b>\n"
        if syms:
            t += "\n<b>الأسهم:</b> " + "، ".join(S.nm(s) for s in syms) + f"\n{what(pro, m.get('calm', False))}\n"
            rows += [[(f"❌ {S.nm(s)}"[:30], f"fo:rm:{s}") for s in syms[i:i + 2]] for i in range(0, min(len(syms), 12), 2)]
        if rem:
            t += "\n<b>التذكيرات:</b>\n" + "\n".join(f"⏰ {stamp(datetime.fromisoformat(r['at']))}{': ' + S.nm(r['s']) if r.get('s') else ''}" for r in rem[:10])
            rows += [[(f"❌ تذكير {datetime.fromisoformat(r['at']).strftime('%d/%m %H:%M')}", f"fo:rx:{r['id']}")] for r in rem[:6]]
        t += "\n\nتوقف سهم بكلمة: <code>بطل تتابع فوري</code>"
        if syms:
            rows.append([("🔔 كل حاجة" if m.get("calm") else "🔉 المهم جدًا بس", "fo:calm")])
        rows.append([("🧹 امسح اللي فاكره عني", "fo:wipe")])
    if not pro and not CRM.no_promos(state, uid):
        t += (f"\n\n👑 <b>الفرق في ميكا برو:</b> تنبيه من {STEPS[True][0]}٪ بدل {STEPS[False][0]}٪، لحد {CAP[True]['syms']} سهم بدل {CAP[False]['syms']}، ومع كل تنبيه: حجم التداول، "
              "وحركة القطاع، ومكان السعر، وأثره على مركزك. (/pro)")
    return t, kb(rows) if rows else kb([[("💼 محفظتي", "pf"), ("📋 كل الأسهم", "m")]])


def preview(state: dict, uid: int, h: list[dict]) -> tuple[str, InlineKeyboardMarkup]:
    """Said back before anything is written to the portfolio."""
    m, pf = mem(state, uid), state["pf"].get(str(uid), {})
    m["ask"] = {"h": h, "at": time.time()}
    t = ["فهمت كده، صح؟\n"]
    for x in h:
        line = f"• <b>{S.nm(x['s'])}</b>"
        if x["q"] and x["p"]:
            line += f": {x['q']:,.0f} سهم بمتوسط {px(x['p'])}"
            if x["s"] in pf and [x["q"], x["p"]] != pf[x["s"]]:
                line += f"\n   (المسجل دلوقتي {pf[x['s']][0]:,.0f} بمتوسط {px(pf[x['s']][1])}، وهيتغيّر)"
        elif x["q"]:
            line += f": {x['q']:,.0f} سهم، والمتوسط مش معروف، فهتابعه من غير ما أسجله في المحفظة"
        t.append(line + ("" if x["sure"] else "\n   (الاسم فهمته من نطقه، راجعه)"))
    return "\n".join(t), kb([[("✅ صح، سجّل وتابع", "fo:ok"), ("✏️ لأ", "fo:no")]])


def confirm(state: dict, uid: int, now: datetime) -> str:
    a = mem(state, uid).pop("ask", None)
    if not a or time.time() - a["at"] > 86400:
        return "الطلب ده قديم. اكتبه تاني وأنا أسجله."
    pf, cap, full = state["pf"].setdefault(str(uid), {}), PRO.limit(state, uid, "positions"), []
    n = 0
    for x in a["h"]:
        if x["q"] and x["p"]:
            if x["s"] in pf or len(pf) < cap:
                pf[x["s"]] = [x["q"], x["p"]]
                n += 1
            else:
                full.append(x["s"])
    ok, no = add(state, uid, [x["s"] for x in a["h"]], now)
    count(state, "add", len(ok))
    return ("💼 سجلتهم في محفظتك.\n\n" if n else "") + added(state, uid, ok, no) + (f"\n\n⚠️ محفظتك وصلت لحد {cap} سهم، فما سجلتش: {'، '.join(S.nm(s) for s in full)}." if full else "")


async def text(bot, state: dict, uid: int, msg: str, send, admins=()) -> bool:
    """Private text. True = handled here. Call only after is_ask()."""
    now = datetime.now(W.TZ)
    r = read(msg, now)
    if not r:
        return False
    m, pro = mem(state, uid), PRO.is_pro(state, uid)
    say = lambda t, rows=None: send(bot, uid, t, markup=rows if isinstance(rows, InlineKeyboardMarkup) else kb(rows or [[("👀 متابعاتي عند ميكا", "fo:ls")]]))      # noqa: E731
    k = r[0]
    if k == "list":
        t, rows = card(state, uid)
        await say(t, rows)
    elif k == "wipe":
        await say("🧹 أمسح الأسهم اللي بتابعها والتذكيرات؟ محفظتك واشتراكك مش هيتأثروا.", [[("🧹 أيوه امسح", "fo:wipe!"), ("↩️ لأ", "fo:ls")]])
    elif k == "stop":
        syms = r[1] or ([] if re.search(r"كل|المتابعه$", fold(msg)) or not m.get("last") else [m["last"]])
        gone = [s for s in (syms or list(m["s"])) if m["s"].pop(s, None)]
        await say(f"👌 بطلت أتابع {'، '.join(S.nm(s) for s in gone)}." if gone else "مش بتابع السهم ده أصلًا." if syms else "مفيش أسهم بتابعها لك دلوقتي.")
    elif k == "level":
        await say(await asyncio.to_thread(P.add_alert, state, uid, r[1], r[2]), [[("🔔 تنبيهاتي", "als"), ("👀 تابعه كمان", f"fo:add:{r[1]}")]])
    elif k == "rem":
        sym = r[1] or (_last(state, uid) if re.search(r"\bبي[هة]ا?\b|\bبه\b|\bعنه\b|كوبون", r[3]) else None)
        at = when(r[3], now, sym, state)
        if at is None:
            await say("أفكرك إمتى؟ اكتبها كده: <code>فكرني بفوري بكرة قبل الجلسة</code> أو <code>فكرني بعد ساعتين</code>")
        elif at == "past":
            await say("الوقت ده عدّى خلاص. قولي ميعاد جاي، زي «بكرة الساعة 10».")
        elif at == "coupon":
            await say((f"مش لاقي ميعاد كوبون معلن جاي لـ<b>{S.nm(sym)}</b>." if sym else "تقصد كوبون أنهي سهم؟") + (" لو تابعته، هبلغك أول ما ينزل." if sym else ""), [[("👀 تابعه", f"fo:add:{sym}")]] if sym else None)
        elif at > now + timedelta(400):
            await say("ده بعيد أوي. أقصى حاجة سنة.")
        elif len(m["rem"]) >= CAP[pro]["rem"]:
            await say(f"وصلت لحد {CAP[pro]['rem']} تذكير. امسح واحد الأول.")
        else:
            m["i"] = m.get("i", 0) + 1
            m["rem"] = sorted(m["rem"] + [{"id": m["i"], "at": at.isoformat(timespec="minutes"), "s": sym, "t": msg.strip()[:200], "d": now.strftime("%Y-%m-%d")}], key=lambda x: x["at"])
            m["last"] = sym or m.get("last")
            count(state, "rem")
            closed = "\nخد بالك: ده يوم إجازة للبورصة." if at.weekday() in (4, 5) and "جلس" in r[3] else ""
            await say(f"⏰ تمام، هفكرك {'بـ<b>' + S.nm(sym) + '</b> ' if sym else ''}{stamp(at)}.{closed}", [[("❌ الغيه", f"fo:rx:{m['i']}"), ("👀 متابعاتي", "fo:ls")]])
    elif k == "which":
        await say("ما عرفتش أحدد السهم. أنا بتابع أسهم البورصة المصرية، فاكتب اسم الشركة كامل أو كودها، زي <code>تابعلي ORAS</code>.")
    else:
        h = r[1] or [{"s": s, "q": None, "p": None, "sure": True} for s in [_last(state, uid)] if s]
        if not h:
            await say("أتابعلك أنهي سهم؟ اكتبها كده: <code>تابعلي فوري</code>")
        elif any(x["q"] and x["p"] for x in h) or not all(x["sure"] for x in h):
            t, rows = preview(state, uid, h)
            await say(t, rows)
        else:
            ok, no = add(state, uid, [x["s"] for x in h], now)
            count(state, "add", len(ok))
            t = added(state, uid, ok, no)
            if any(x["q"] for x in h):
                x = next(x for x in h if x["q"])
                t += f"\n\nلو قلتلي متوسط السعر، أسجلهم في محفظتك: <code>معايا {x['q']:.0f} {S.nm(x['s'])} ب 10</code>"
            await say(t)
    return True


async def button(bot, state: dict, q, data: str, send, admins=()) -> None:
    uid, now = q.from_user.id, datetime.now(W.TZ)
    if not on(state, uid, admins):
        return
    m = mem(state, uid)
    a, arg = (data.split(":", 2) + [""])[1:3]
    home = [[("👀 متابعاتي عند ميكا", "fo:ls")]]
    if a == "ok":
        await send(bot, uid, confirm(state, uid, now), markup=kb(home))
    elif a == "no":
        m.pop("ask", None)
        await send(bot, uid, "ولا يهمك، ما سجلتش حاجة. اكتبها تاني كده: <code>معايا 500 فوري ب 17</code>", markup=kb(home))
    elif a == "add" and arg in T._listed():
        ok, no = add(state, uid, [arg], now)
        count(state, "add", len(ok))
        await send(bot, uid, added(state, uid, ok, no), markup=kb(home))
    elif a in ("y", "n"):
        if m.get("fb") != m.get("at"):                # one vote per message
            m["fb"] = m.get("at")
            count(state, "useful" if a == "y" else "noise")
        if a == "y":
            await send(bot, uid, "👍 تمام، هكمّل كده.", markup=kb(home))
        else:
            await send(bot, uid, "فهمت. تحب أقلل؟", markup=kb([[("🔉 المهم جدًا بس", "fo:calm"), (f"❌ بطل {S.nm(arg)}"[:30], f"fo:rm:{arg}")] if arg in m["s"] else [("🔉 المهم جدًا بس", "fo:calm")]]))
    elif a == "wipe!":
        root(state)["u"].pop(str(uid), None)
        await send(bot, uid, "🧹 مسحت الأسهم اللي كنت بتابعها والتذكيرات. محفظتك زي ما هي.")
    elif a == "wipe":
        await send(bot, uid, "🧹 أمسح الأسهم اللي بتابعها والتذكيرات؟ محفظتك واشتراكك مش هيتأثروا.", markup=kb([[("🧹 أيوه امسح", "fo:wipe!"), ("↩️ لأ", "fo:ls")]]))
    else:
        if a == "rm":
            m["s"].pop(arg, None)
        elif a == "rx":
            m["rem"] = [r for r in m["rem"] if str(r["id"]) != arg]
        elif a == "calm":
            m["calm"] = not m.get("calm")
        t, rows = card(state, uid)
        await send(bot, uid, t, markup=rows)


# ---------- watching ----------

def ids(e: dict) -> set[str]:
    return {WR.eid(e)} | ({f"{e['p2']}{e['i2']}"} if e.get("p2") else set())


def collect(state: dict, news: list[dict], now: datetime) -> dict[str, list[dict]]:
    """What is new since the last look, per stock. The first look only writes down what is already there."""
    from . import news as N
    r, today = root(state), now.strftime("%Y-%m-%d")
    first = "seen" not in r
    seen = r.setdefault("seen", {})
    out: dict[str, list[dict]] = {}
    for e in WR.everything(state):
        if e["d"] < (now.date() - timedelta(4)).isoformat():
            continue
        if not first and not ids(e) & set(seen):
            out.setdefault(e["s"], []).append({"k": "ev", "id": WR.eid(e)})
        seen.update({i: today for i in ids(e)})
    for x in news:
        i = f"n:{x['id']}"
        if not first and i not in seen:
            for s in N.stocks_of(x)[:4]:
                out.setdefault(s, []).append({"k": "nw", "id": i, "t": x["title"][:220], "u": x.get("storyPath", ""), "src": N.PROVIDERS.get(x.get("provider", ""), x.get("source", "")), "p": x["published"]})
        seen[i] = today
    for e in WR.coming(state, today):                             # the last day that still carries a coupon or a free share: said once, a day before
        left = sum((now.date() + timedelta(i)).weekday() not in (4, 5) for i in range(1, (date.fromisoformat(e["end"]) - now.date()).days + 1))
        i = f"end:{WR.eid(e)}"
        if left <= 1 and i not in seen:
            seen[i] = today
            out.setdefault(e["s"], []).append({"k": "end", "id": WR.eid(e)})
    old = (now.date() - timedelta(12)).isoformat()
    for i in [i for i, d in seen.items() if d < old]:
        del seen[i]
    return out


def queue(state: dict, new: dict, now: datetime) -> None:
    today = now.strftime("%Y-%m-%d")
    for k, m in root(state)["u"].items():
        live = int(k) in PRO.live_ids(state)
        for s in m.get("s", {}):
            for x in new.get(WR.TWIN.get(s, s), []) + (new.get(s, []) if s in WR.TWIN else []):
                if x["k"] == "nw" and (live or m.get("calm")):               # «أول بأول» already sends every news item to them
                    continue
                m.setdefault("q", []).append(x | {"s": s, "at": today})
        m["q"] = [x for x in m.get("q", []) if x["s"] in m.get("s", {}) and x["at"] >= (now.date() - timedelta(3)).isoformat()][-40:]


def step(pct: float, pro: bool, calm: bool) -> int:
    return sum(abs(pct) >= x for x in (CALM if calm else STEPS[pro]))


def _why(state: dict, sym: str, now: datetime) -> str | None:
    """Anything published about the stock in the last two days, for a price move. None = nothing found; "?" = the news couldn't be read."""
    from . import news as N
    old = (now.date() - timedelta(2)).isoformat()
    ev = [e for e in WR.of(state, sym) if e["d"] >= old]
    nw = [x for x in NEWS["x"] if sym in N.stocks_of(x)]
    if ev or nw:
        lines = [f"• {escape(e['t'])}\n   {WR.src(e)}" for e in ev[:2]] + [f"• {_news({'t': x['title'], 'u': x.get('storyPath', ''), 'src': N.PROVIDERS.get(x.get('provider', ''), x.get('source', ''))})}" for x in nw[:2]]
        return "📰 اللي اتنشر عنه قريب (مش معناه إنه السبب):\n" + "\n".join(lines[:3])
    return None if time.time() - NEWS["at"] < 7200 else "?"


def _news(x: dict) -> str:
    src = escape(x.get("src") or "المصدر")
    return f"{escape(x['t'])}\n   " + (f'<a href="https://www.tradingview.com{escape(x["u"])}">{src}</a>' if x.get("u") else src)


def detail(state: dict, uid: int, sym: str, now: datetime) -> list[str]:
    """👑 The extra lines: only what the feed really has today."""
    x = W.exchange()
    q = (x or {}).get("rows", {}).get(sym)
    out, today = [], now.strftime("%Y-%m-%d")
    if not q:
        return out
    if q["day"] == today and q.get("volume") and q.get("average_volume_10d_calc"):
        r = q["volume"] / q["average_volume_10d_calc"]
        out.append(f"• التداول لحد دلوقتي {f'{r:.1f} ضعف' if r >= 1 else f'{r * 100:.0f}% من'} متوسط يوم كامل" + (" (أعلى من العادي)" if r >= 1.3 else ""))
    peers = [p["change"] for s, p in x["rows"].items() if s != sym and q.get("sector") and p.get("sector") == q["sector"] and p["day"] == today and p.get("volume") and p.get("change") is not None and abs(p["change"]) <= 20]
    if q["day"] == today and len(peers) >= 4:
        out.append(f"• قطاعه النهارده: نص الأسهم فوق \u200e{statistics.median(peers):+.1f}% ونصها تحتها ({len(peers)} سهم)")
    if q["day"] == today and q.get("low") and q.get("high") and q["high"] > q["low"]:
        out.append(f"• مدى النهارده: {px(q['low'])} لـ{px(q['high'])}")
    if q.get("SMA50") and abs(q["close"] / q["SMA50"] - 1) < .6:
        out.append(f"• السعر {'أعلى' if q['close'] >= q['SMA50'] else 'أقل'} من متوسط 50 يوم بـ{abs(q['close'] / q['SMA50'] - 1) * 100:.1f}%")
    pos = state["pf"].get(str(uid), {}).get(sym)
    if pos and pos[0] and pos[1] and abs(q.get("change") or 0) <= 20:
        pl = (q["close"] - pos[1]) * pos[0]
        out.append(f"• مركزك المسجل: {pos[0]:,.0f} سهم بمتوسط {px(pos[1])}، {'ربح' if pl >= 0 else 'خسارة'} على الورق {abs(pl):,.0f} ج (\u200e{(q['close'] / pos[1] - 1) * 100:+.1f}%) قبل العمولات")
    own = WR.of(state, sym, "own")
    if own:
        out.append("• آخر حركة مساهم منشورة: " + S.stake(own[-1]).split(" ", 1)[1].replace("\n   ", " · "))
    return out


def compose(state: dict, uid: int, items: list[dict], moves: dict, now: datetime) -> tuple[str, str]:
    """One message for everything new. → (text, the stock its buttons are about)"""
    pro = PRO.is_pro(state, uid)
    w, blocks, by = WS.Ctx(state, uid), [], {}
    evs = {i: e for s in {x["s"] for x in items} for e in WR.of(state, s) for i in ids(e)}
    for s in moves:
        by.setdefault(s, [])
    for x in items:
        by.setdefault(x["s"], []).append(x)
    shown = list(by)[:4]
    for s in shown:
        L = []
        if s in moves:
            p, pct = moves[s]
            L.append(f"{'🚀 طالع' if pct > 0 else '🔻 نازل'} <b>\u200e{pct:+.1f}%</b> النهارده، والسعر {px(p)} ج.")
        told = []
        for x in by[s][-4:]:
            e = evs.get(x["id"])
            if x["k"] == "nw":
                if any(_same(x["t"], y) for y in told):
                    continue
                told.append(x["t"])
                L.append("📰 " + _news(x))
            elif e:
                told.append(e["t"])
                L.append(("⏰ <b>قرّب آخر يوم:</b>\n" if x["k"] == "end" else "") + (S.stake(e) if e["k"] == "own" else S.act(w, e) if e["k"] in S.WHAT else f"📂 {escape(e['t'])}\n   {E.dmy(e['d'])} · {WR.src(e)}"))
        if s in moves and not told:
            y = _why(state, s, now)
            L.append(y if y and y != "?" else "❔ <b>مش معروف:</b> سبب الحركة. " + ("ما عرفتش أقرا الأخبار دلوقتي." if y else "ما لقيتش خبر منشور عنه في آخر يومين."))
        if not L:
            continue
        if pro and (d := detail(state, uid, s, now)):
            L.append("👑 <b>تفاصيل برو:</b>\n" + "\n".join(d))
        blocks.append(f"<b>{S.nm(s)}</b> ({s})\n" + "\n".join(L))
    if not blocks:
        return "", ""
    more = f"\n\nوفيه جديد في {len(by) - 4} أسهم تانية بتابعها." if len(by) > 4 else ""
    return "👀 <b>ميكا بيتابعلك</b>\n\n" + "\n\n".join(blocks) + more + FOOT, shown[0]


def _same(a: str, b: str) -> bool:
    from .facebook import same_story
    return same_story(a, b)


def ready(state: dict, m: dict, uid: int, now: datetime) -> bool:
    c, today = CAP[PRO.is_pro(state, uid)], now.strftime("%Y-%m-%d")
    if m.get("day") != today:
        m["day"], m["n"], m["mv"] = today, 0, {}
    return m["n"] < c["day"] and (not m.get("at") or now - datetime.fromisoformat(m["at"]) >= timedelta(minutes=c["gap"]))


def people(state: dict, admins=()) -> list[tuple[int, dict]]:
    off = set(state.get("stopped", [])) | CARE.asleep(state)
    return [(int(k), m) for k, m in root(state)["u"].items() if int(k) not in off and not m.get("off") and on(state, int(k), admins)]


async def reminders(bot, state: dict, now: datetime, send, admins=()) -> None:
    for uid, m in people(state, admins):
        for r in [r for r in m.get("rem", []) if datetime.fromisoformat(r["at"]) <= now]:
            m["rem"].remove(r)                                   # before the send: a crash must not repeat it
            late = now - datetime.fromisoformat(r["at"]) > timedelta(minutes=45)
            t = "⏰ <b>تذكيرك</b>" + (" (اتأخر عليك، آسف)" if late else "") + f"\n\n«{escape(r['t'])}»"
            if r.get("s"):
                p = (await asyncio.to_thread(P.prices, [r["s"]])).get(r["s"])
                t += f"\n\n<b>{S.nm(r['s'])}</b>: " + (f"آخر سعر عندي {px(p)} ج." if p else "السعر مش متأكد عندي دلوقتي.")
                n = [e for e in WR.of(state, r["s"]) if e["d"] >= r["d"]]
                t += "\nاللي اتنشر من يوم ما طلبت:\n" + "\n".join(f"• {escape(e['t'])}\n   {WR.src(e)}" for e in n[-3:]) if n else ""
            if not await send(bot, uid, t, markup=kb([[("🔍 افتح السهم", f"a:{r['s']}"), ("👀 متابعاتي", "fo:ls")] if r.get("s") else [("👀 متابعاتي", "fo:ls")]])):
                m["off"] = now.strftime("%Y-%m-%d")
                break


def read_news() -> list[dict] | None:
    from . import news as N
    x = N.latest(48)
    if x:
        NEWS.update(at=time.time(), x=x)
    return x


async def job(bot, state: dict, now: datetime, send, admins=()) -> None:
    if root(state)["stage"] == "off" or not root(state)["u"]:
        return
    await reminders(bot, state, now, send, admins)
    if not 9 <= now.hour < 21 or time.monotonic() - LAST["scan"] < 300:
        return
    LAST["scan"] = time.monotonic()
    who = [(u, m) for u, m in people(state, admins) if m.get("s")]
    if not who:
        return
    if time.time() - NEWS.get("try", 0) > 900:
        NEWS["try"] = time.time()
        await asyncio.to_thread(read_news)
    queue(state, collect(state, NEWS["x"], now), now)
    ch, hm = {}, now.strftime("%H:%M")
    if now.weekday() not in (4, 5) and "10:05" <= hm <= "14:35":
        from .market import live_changes
        low = min(STEPS[True])
        ch = {s: v for s, v in (await asyncio.to_thread(live_changes, sorted({s for _, m in who for s in m["s"]}))).items() if abs(v[1]) >= low}
        ch = {s: v for s, v in ch.items() if await asyncio.to_thread(P.confirm_move, s, *v)}
        if ch:
            await asyncio.to_thread(W.exchange)
    for uid, m in who:
        if not ready(state, m, uid, now):
            continue
        pro = PRO.is_pro(state, uid)
        mv = {s: ch[s] for s in m["s"] if s in ch and step(ch[s][1], pro, m.get("calm", False)) > m["mv"].get(f"{s}{'+' if ch[s][1] > 0 else '-'}", 0)}
        if not mv and not m.get("q"):
            continue
        items, m["q"] = m.get("q", []), []
        text_, sym = compose(state, uid, items, mv, now)
        if not text_:
            continue
        for s in mv:
            m["mv"][f"{s}{'+' if mv[s][1] > 0 else '-'}"] = step(mv[s][1], pro, m.get("calm", False))
        m["n"], m["at"], m["last"] = m["n"] + 1, now.isoformat(timespec="minutes"), sym
        count(state, "sent")
        if not await send(bot, uid, text_, markup=kb([[("🔍 افتح السهم", f"a:{sym}"), ("👀 متابعاتي", "fo:ls")], [("👍 مفيد", f"fo:y:{sym}"), ("👎 إزعاج", f"fo:n:{sym}")]])):
            m["off"] = now.strftime("%Y-%m-%d")                  # blocked the bot: the memory stays, the messages stop until they come back
        await asyncio.sleep(.05)


# ---------- the owner ----------

def admin(state: dict, arg: str) -> str:
    r = root(state)
    if arg in ("all", "on", "admin", "off"):
        r["stage"] = "all" if arg == "on" else arg
    n, u = r["n"], r["u"]
    votes = n.get("useful", 0) + n.get("noise", 0)
    return (f"👀 <b>ميكا بيتابعك</b>: {({'all': 'مفتوح للكل', 'admin': 'للأدمن بس', 'off': 'مقفول'})[r['stage']]}\n\n"
            f"بيستخدموه: {sum(bool(m.get('s') or m.get('rem')) for m in u.values())} · أسهم متابعة: {sum(len(m.get('s', {})) for m in u.values())} · تذكيرات مستنية: {sum(len(m.get('rem', [])) for m in u.values())}\n"
            f"تنبيهات اتبعتت: {n.get('sent', 0)}\nرأيهم: 👍 {n.get('useful', 0)} · 👎 {n.get('noise', 0)}" + (f" ({n.get('useful', 0) / votes * 100:.0f}% مفيد)" if votes >= 20 else " (لسه قليل للحكم)") +
            "\n\n<code>/follow on</code> للكل · <code>/follow admin</code> للأدمن · <code>/follow off</code> قفل. اللي متسجل ما بيتمسحش.")
