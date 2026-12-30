"""🧰 The workshop's screens (engine: bot/workshop.py). Every screen: the answer first, on one phone screen, then what it was built from, when the
numbers are from, what is NOT known, and the shortest useful next step. Numbers come from bot/wcalc.py, never from a language model.
A screen is f(w, arg) → (text, rows); rows = [[(label, callback or https link)]]. Runs in a thread: it may fetch, it never sends."""
from __future__ import annotations

<<<<<<< HEAD
import re
from datetime import date, datetime, timezone
=======
from datetime import datetime, timezone
>>>>>>> origin/claude/mika-egx
from decimal import Decimal as D
from html import escape
from statistics import median

<<<<<<< HEAD
from . import bizdesk as BZ, evidence as E, wcalc as K, wire as WR, wsdata as W
=======
from . import evidence as E, wcalc as K, wsdata as W
>>>>>>> origin/claude/mika-egx
from .symbols import display, px
from .wtext import NAMES_AR

ASK = "إيه اللي محيّرك في السهم؟ اكتب الاسم أو الكود، أو اختار من هنا."
FOOT = "<i>معلومات وحسابات، مش توصية شراء أو بيع.</i>"
SCREENS: dict = {}
<<<<<<< HEAD
MAKER = "https://amwalalghad.com/?p=1002767"
TOOL_AR = {"why": "ليه السعر اتغيّر", "rt": "الحقوق", "sp": "التجزئة والمجاني والكوبون", "pg": "الشارت غير التطبيق", "od": "الأمر متنفذش", "dp": "أقدر أصفّي",
           "av": "المتوسط", "wh": "مين ماسك الشركة", "fn": "الأرباح ونصيب السهم", "vo": "الحركة واسعة ولا صفقة", "bk": "الاختراق", "nw": "الخبر اتغيّر",
           "pt": "محفظتي والسوق", "st": "السهم", "ch": "إيه اتغيّر", "pl": "نبض الجلسة", "qz": "اختبر نفسك", "ls": "السهم اتشال", "hm": "مين زوّد ومين قلّل", "cl": "كوبونات ومجاني جاي"}
=======
TOOL_AR = {"why": "ليه السعر اتغيّر", "rt": "الحقوق", "sp": "التجزئة والمجاني والكوبون", "pg": "الشارت غير التطبيق", "od": "الأمر متنفذش", "dp": "أقدر أصفّي",
           "av": "المتوسط", "wh": "مين ماسك الشركة", "fn": "الأرباح ونصيب السهم", "vo": "الحركة واسعة ولا صفقة", "bk": "الاختراق", "nw": "الخبر اتغيّر",
           "pt": "محفظتي والسوق", "st": "السهم", "ch": "إيه اتغيّر", "pl": "نبض الجلسة", "qz": "اختبر نفسك", "ls": "السهم اتشال"}
>>>>>>> origin/claude/mika-egx


# which question a screen belongs to: «من الأول» and follow-ups stay on it
PART = {**dict.fromkeys(("ds", "dl", "df", "dq", "dc", "dr", "db"), "dp"), **dict.fromkeys(("rq", "rr", "rp", "rm", "rw", "rk", "rs"), "rt"), **dict.fromkeys(("sm", "cm"), "sp"), "pr": "pg",
        **dict.fromkeys(("am", "af", "ar"), "av"), **dict.fromkeys(("fb", "fe", "fc", "fp", "ep", "fi"), "fn"), "sk": "wh", "vx": "vo", "pm": "nw", "pw": "pt", "qt": "why", "anti": "why"}


def screen(name: str):
    def deco(f):
        SCREENS[name] = f
        return f
    return deco


# ---------- words ----------

def nm(sym: str) -> str:
    """The Arabic name people use; an English one is cut short, with the code beside it."""
    n = display(sym)
    if not n or n == sym:
        n = sym
    if not any("\u0600" <= c <= "\u06ff" for c in n):
        n = NAMES_AR.get(sym) or (f"{' '.join(n.split()[:3])} ({sym})" if n != sym else sym)
    return escape(n)


def to(sym: str) -> str:
    """«لروبكس», «للسويدي»."""
    n = nm(sym)
    return f"<b>لل{n[2:]}</b>" if n.startswith("ال") else f"<b>ل{n}</b>"


def times(x) -> str:
    return f"{x:.1f}×" if x >= .1 else f"{x:.2f}×" if x >= .005 else "أقل من 0.01×"


def num(x, places: int = 2) -> str:
    x = K.d(x)
    if x < 0:
        return "\u200e-" + num(-x, places)
    s = f"{x:,.{places}f}"
    return s.rstrip("0").rstrip(".") if "." in s else s


def big(x) -> str:
    x = float(x)
    a = abs(x)
    s = f"{a / 1e9:,.2f} مليار" if a >= 1e9 else f"{a / 1e6:,.1f} مليون" if a >= 1e6 else f"{a:,.0f}"
    return ("سالب " if x < 0 else "") + s


def pct(x, sign: bool = True) -> str:
    if sign and float(x) >= 1000:
        return f"{float(x) / 100 + 1:,.0f} ضعف"          # a base near zero: a percentage says nothing
    if sign and float(x) <= -1000:
        return "اتحول لخسارة، والأساس كان قريب من صفر"
    return "\u200e" + (f"{float(x):+.2f}%" if sign else f"{float(x):.2f}%")


def price(x) -> str:
    return px(float(x))


def moved(x) -> str:
    if x is None:
        return "من غير حركة محسوبة"
    x = float(x)
    return "ثابت" if abs(x) < 0.005 else f"{'طالع' if x > 0 else 'نازل'} {abs(x):.2f}%"


def closed(w, q) -> bool:
    return q["day"] != w.today or not "10:00" <= w.now.strftime("%H:%M") < "14:45"


def stamp(w, q, two: bool | None = None) -> str:
    src = "TradingView وYahoo متفقين" if two else "TradingView، متأخر حوالي 15 دقيقة" if two is None else "TradingView بس، راجعه مع برنامجك"
    return f"🕒 {'آخر رصد: جلسة' if closed(w, q) else 'جلسة'} {E.dmy(q['day'])} · اتقرا {q['at']:%H:%M} · {src}"


def rate(tool: str, sym: str = "") -> list:
<<<<<<< HEAD
    """Two small thumbs; the keyboard puts them on the «back» row, so every tool's own buttons are what stands out."""
    return [("👍 فادني", f"ws:ok:{tool}"), ("👎 لسه", f"ws:no:{tool}")]
=======
    return [("✅ المشكلة اتحلت", f"ws:ok:{tool}"), ("❌ لسه", f"ws:no:{tool}")]
>>>>>>> origin/claude/mika-egx


def gone(sym: str):
    return (f"مش عارف أوصل لرقم حديث {to(sym)} دلوقتي، ومش هقول رقم مش متأكد منه.\n\nجرّب كمان شوية، أو احسب بأرقام برنامجك.",
            [[("🔄 جرّب تاني", f"ws:why:{sym}"), ("🧮 احسب بأرقامي", f"ws:calc:{sym}")]])


def need(w, tool: str, sym: str) -> tuple | None:
    """No stock yet → one question, with the last ones a tap away."""
    if sym:
        return None
    w.wait("sym", tool=tool)
    rows = [[(nm(s), f"ws:{tool}:{s}") for s in w.recent()[i:i + 2]] for i in (0, 2) if w.recent()[i:i + 2]]
    return f"<b>{TOOL_AR.get(tool, '')}</b>\n\nأنهي سهم؟ اكتب اسمه أو كوده.", rows


# ---------- first minute ----------

@screen("home")
def home(w, arg=""):
    t = f"♟️ <b>ميكا | ورشة السهم المصري</b>\n\n{ASK}"
    last = w.last()
    if last:
        t += f"\n\nآخر سهم كنا فيه: <b>{nm(last)}</b>. اكتب «كمّل» ونكمل من مكاننا."
    return t, [[("🔎 حلّل سهم", "ws:pick"), ("🆘 عندي مشكلة", "ws:prob")],
               [("🆕 إيه اتغيّر؟", "ws:ch"), ("💓 نبض الجلسة", "ws:pl")],
<<<<<<< HEAD
               [("👥 مين زوّد ومين قلّل", "ws:hm"), ("💵 كوبونات ومجاني جاي", "ws:cl")],
               [("⭐ متابعتي", "ws:my"), ("🌍 مصر والعالم", "ws:wo")],
               *([[("🏢 مركز قرارات الشركات", "bz:home")]] if BZ.on(w.state, w.uid, (w.uid,) if w.admin else ()) else []),
=======
               [("⭐ متابعتي", "ws:my"), ("🌍 مصر والعالم", "ws:wo")],
>>>>>>> origin/claude/mika-egx
               [("🧰 كل الأدوات", "ws:all"), ("👤 حسابي", "ws:me")]]


@screen("pick")
def pick(w, arg=""):
    w.wait("sym", tool="st")
    r = w.recent(8)
    rows = [[(nm(s), f"ws:st:{s}") for s in r[i:i + 2]] for i in range(0, len(r), 2)]
    return "🔎 اكتب اسم السهم زي ما بتنطقه، أو كوده." + ("\n\nأو كمّل من أسهمك:" if rows else ""), rows + [[("📋 كل الأسهم بالقطاع", "m")]]


PROBLEMS = [("السهم نزل النص / نزل لي سهم تاني", "sp"), ("السهم اتشال من عندي", "ls"), ("الشارت غير التطبيق", "pg"), ("السهم لمس سعري ومتنفذش", "od"), ("كسبان على الشاشة، أقدر أصفّي؟", "dp"),
            ("المتوسط اتغيّر، فلوسي راحت فين؟", "av"), ("مين ماسك السهم؟", "wh"), ("الشركة كسبانة والسهم بينزل", "fn"), ("الفوليوم انفجر، ده طبيعي؟", "vo"),
            ("الخبر ده جديد ولا متعاد؟", "nw"), ("السوق أخضر ومحفظتي حمرا", "pt")]


@screen("prob")
def prob(w, arg=""):
    s = w.sym or w.last()
    t = "🆘 <b>إيه المشكلة؟</b>\n\nاختار الأقرب، أو اكتبها بكلامك."
    return t + (f"\n\nهنتكلم عن <b>{nm(s)}</b>. لو سهم تاني اكتب اسمه." if s else ""), [[(a, "ws:pt" if c == "pt" else f"ws:{c}:{s or ''}")] for a, c in PROBLEMS]


# ---------- one stock ----------

@screen("st")
def st(w, sym):
    if x := need(w, "st", sym):
        return x
    q = W.quote(sym)
    if not q:
        return gone(sym)
    a, ev = W.around(sym), E.rights(w.state, sym, w.today)
    old = w.seen(sym, q)
    lines = [f"🔎 <b>{nm(sym)}</b> ({sym})", f"آخر سعر <b>{price(q['close'])}</b> ج، {moved(q.get('change'))}{' عن الإقفال اللي قبله' if q.get('change') is not None else ''}."]
    if a:
        lines.append(f"السوق في نفس الجلسة: الحركة الوسيطة {pct(a['med'])}" + (f"، وقطاعه {pct(a['smed'])}." if a["smed"] is not None else "."))
    if ev and ev["phase"] != "done":
        lines.append("⚠️ عليه حق اكتتاب شغال. افتح «ليه السعر اتغيّر؟» قبل ما تقارن بسعر قديم.")
    if old and old[0] != q["day"] and old[1]:
        lines.append(f"من آخر مرة فتحته ({E.dmy(old[0])}): كان {price(old[1])}، يعني {moved((q['close'] / old[1] - 1) * 100)}.")
    lines += ["", stamp(w, q)]
    return "\n".join(lines), [[("❓ ليه السعر اتغيّر؟", f"ws:why:{sym}"), ("📈 التحليل الفني", f"a:{sym}")],
                              [("📊 الأرباح ونصيبك", f"ws:fn:{sym}"), ("👥 مين ماسك الشركة؟", f"ws:wh:{sym}")],
                              [("🌊 الحركة واسعة؟", f"ws:vo:{sym}"), ("🧱 الاختراق عاش؟", f"ws:bk:{sym}")],
                              [("💧 أقدر أصفّي؟", f"ws:dp:{sym}"), ("🗞 الخبر اتغيّر؟", f"ws:nw:{sym}")],
                              [("⚖️ السعر العادل", f"fd:{sym}"), ("🔔 تابع التغيير", f"ws:fo:{sym}")]]


def jumps(sym: str) -> list[tuple]:
    """Days in the last two weeks where the raw close moved more than the exchange allows in a session: usually a corporate action."""
    h = W.daily(sym) or []
    return [(b[0], a[3], b[3], (b[3] / a[3] - 1) * 100) for a, b in zip(h[-11:], h[-10:]) if abs(b[3] / a[3] - 1) > .21]


def event_line(w, sym: str) -> tuple[str, dict | None]:
    ev = E.rights(w.state, sym, w.today)
    if not ev or ev["phase"] == "done":
        return "", None
    to, sub = ev.get("trade_to"), ev.get("sub_to")
    t = {"trade": f"الحق بيتداول لحد <b>{E.dmy(to)}</b>، والاكتتاب بيقفل <b>{E.dmy(sub)}</b>. يعني آخر يوم تبيع فيه الحق قبل قفل الاكتتاب." if to and sub else "الحق بيتداول دلوقتي.",
         "sub": f"تداول الحق خلص يوم {E.dmy(to)}. اللي لسه معاه الحق قدامه الاكتتاب لحد <b>{E.dmy(sub)}</b>.",
         "wait": "السهم بيتداول من غير الحق، والحق لسه ما بدأش تداول.", "before": "فيه زيادة رأس مال جاية، والسهم لسه بالحق."}[ev["phase"]]
    return t, ev


@screen("why")
def why(w, sym):
    if x := need(w, "why", sym):
        return x
    q = W.quote(sym)
    if not q:
        return gone(sym)
    two, a = W.second(sym, q["close"], q["day"]), W.around(sym)
    w.seen(sym, q)
    ev_t, ev = event_line(w, sym)
    n = w.qty_of(sym)
    head = f"❓ <b>{nm(sym)}: ليه السعر اتغيّر؟</b>\n"
    out = [head]
    rows = []
    if ev:
        out.append(f"أهم حاجة هنا <b>زيادة رأس مال بحق اكتتاب</b>. من جلسة {E.dmy(ev.get('ex_date'))} السهم بقى يتداول من غير الحق، فجزء من قيمة السهم القديم اتنقل للحق. "
                   "عشان كده ما تقارنش السعر بسعر قبل التاريخ ده وتعتبر الفرق كله خسارة.")
        out.append("\n" + ev_t)
        out.append(f"\n{ev['label']}")
    jp = [] if ev else jumps(sym)
    if jp:
        d0, a0, b0, p0 = jp[-1]
        out.append(f"يوم {E.dmy(d0)} السعر اتغيّر من {price(a0)} لـ{price(b0)} ({pct(p0)}). ده أكبر من حدود الجلسة العادية، فالأغلب تجزئة أو مجاني أو حق، مش بيع.\n{E.LABEL['press']}: مفيش عندي مستند يحدد السبب.")
    big_move = q.get("change") is not None and abs(q["change"]) > 21
    if big_move and not ev:
        out.append(f"الحركة {pct(q['change'])} أكبر من حدود الجلسة العادية. ده غالبًا تعديل على السهم نفسه (تجزئة أو مجاني أو حق)، مش خسارة بالرقم ده.\n{E.LABEL['press']}")
    else:
        out.append(f"\n<b>آخر جلسة:</b> {price(q['close'])} ج، " + (f"{moved(q['change'])} عن {price(q['prev'])}." if q["prev"] is not None and q.get("change") is not None else "والإقفال اللي قبله ناقص عند المصدر، فمفيش نسبة حركة."))
        if a and q.get("change") is not None:
            me, mk = q["change"], a["med"]
            if abs(me) < .3:
                s = "يعني عمليًا ما اتحركش."
            elif me * mk > 0 and abs(me) <= abs(mk) * 1.6 + .3:
                s = f"الحركة ماشية مع السوق: {a['down'] if me < 0 else a['up']:.0f}% من الأسهم {'نازلة' if me < 0 else 'طالعة'} في نفس الجلسة."
            elif a["smed"] is not None and me * a["smed"] > 0 and abs(me) <= abs(a["smed"]) * 1.6 + .3:
                s = f"الحركة شبه قطاعه ({pct(a['smed'])})، أكتر من السوق كله ({pct(mk)})."
            else:
                s = f"الحركة تخص السهم أكتر: السوق {pct(mk)}" + (f" وقطاعه {pct(a['smed'])}." if a["smed"] is not None else ".")
            out.append(s)
    ns = W.news(sym, 3)
    if ns:
        x = ns[-1]
        out.append(f"آخر خبر: {escape(x['title'][:110])} ({datetime.fromtimestamp(x['published'], W.TZ):%d/%m %H:%M}). ده توقيته بس، مش إثبات إنه السبب.")
    elif not ev:
        out.append("مفيش خبر عن السهم في المصدر بتاعي آخر 3 أيام.")
    if n:
        out.append(f"\n<b>مع {num(n)} سهم:</b> القيمة {num(n * K.d(q['close']))} ج" + ("" if big_move or q["prev"] is None else f"، والفرق في الجلسة {num(n * (K.d(q['close']) - K.d(q['prev'])))} ج."))
    out.append(f"\n<b>اللي ما نعرفوش:</b> {'مين باع ومين اشترى، وسعر الحق اللحظي.' if ev else 'مين باع ومين اشترى، وأي إفصاح لسه ما وصلناش.'}")
    out.append("\n" + stamp(w, q, two))
    if ev:
        out.insert(-2, "\nالرقم اللي ظاهر عندك <b>أسهم أصلية</b> ولا <b>حقوق</b>؟ دوس على واحد وأحسبهالك.")
        rows += [[("📄 أسهم أصلية", f"ws:rq:{sym}|s"), ("🎟 حقوق مقيدة", f"ws:rq:{sym}|r")], [("🗓 المواعيد والمصادر", f"ws:rt:{sym}"), ("📄 افتح الإفصاح", disclosure(ev))]]
    else:
        rows += [[("🧮 معايا كمية", f"ws:qt:{sym}"), ("🔀 تجزئة أو كوبون؟", f"ws:sp:{sym}")]]
    rows += [[("🚫 إيه اللي ينقض ده؟", f"ws:anti:{sym}"), ("🔔 تابع التغيير", f"ws:fo:{sym}")], rate("why")]
    return "\n".join(out), rows


def disclosure(ev: dict) -> str:
    f = ev["facts"]
    return next((x["source_url"] for x in f.values() if "egx.com.eg" in x["source_url"]), next(iter(f.values()))["source_url"])


@screen("anti")
def anti(w, sym):
    q = W.quote(sym)
    ev = E.rights(w.state, sym, w.today)
    t = f"🚫 <b>إيه اللي يغيّر القراءة دي في {nm(sym)}؟</b>\n\n"
    if ev and ev["phase"] != "done":
        t += "1. إعلان أحدث من البورصة يعدّل المواعيد أو الشروط.\n2. لو اللي ظاهر عندك هو كود الحق مش السهم الأصلي، فالأرقام دي مش بتاعته.\n3. عدد الحقوق المقيد في حسابك هو الرقم الملزم، مش القسمة النظرية."
    else:
        t += "1. إفصاح من الشركة نزل بعد آخر قراءة.\n2. تعديل على السهم (تجزئة، مجاني، كوبون) لسه مش متسجل عندي.\n3. لو السهم قفل الجلسة الجاية عكس الحركة، يبقى اللي حصل كان ليوم واحد."
    return t + (f"\n\n{stamp(w, q)}" if q else ""), [[("📰 أخبار السهم", f"n:{sym}"), ("🔔 تابع التغيير", f"ws:fo:{sym}")]]


@screen("qt")
def qt(w, sym):
    w.wait("qty", tool="why", sym=sym)
    return f"معاك كام سهم <b>{nm(sym)}</b>؟ اكتب الرقم بس.\n\n<i>الرقم للحساب ده بس، مش بيتحفظ.</i>", []


# ---------- rights ----------

@screen("rt")
def rt(w, sym):
    if x := need(w, "rt", sym):
        return x
    ev = E.rights(w.state, sym, w.today)
    if not ev:
        return f"مفيش عندي مستند عن حق اكتتاب {to(sym)}.\n\nلو ظاهر عندك حق، احسبه بأرقام الإعلان اللي معاك.", [[("🧮 احسب بأرقامي", f"ws:rm:{sym}"), ("📰 أخباره", f"n:{sym}")]]
    f = ev["facts"]
    order = ["last_entitled", "ex_date", "trade_from", "trade_to", "sub_to", "issue", "old_total", "price"]
    body = "\n".join("• " + E.line(f["rights." + k]) for k in order if "rights." + k in f)
    t = f"🗓 <b>حق اكتتاب {nm(sym)}</b>\n\n{event_line(w, sym)[0] or 'المواعيد دي خلصت.'}\n\n{body}\n\n{ev['label']}. راجع الإعلان الأصلي وشركة السمسرة، ممكن يكون عندها ميعاد أبدر.\n\n<b>المصادر</b>\n{ev['sources']}"
    rows = [[("📄 افتح الإفصاح", disclosure(ev))]]
    if ev["phase"] != "done":
        rows += [[("📄 معايا أسهم أصلية", f"ws:rq:{sym}|s"), ("🎟 معايا حقوق", f"ws:rq:{sym}|r")], [("⏰ فكّرني قبل المواعيد", f"ws:fa:{sym}|rights")]]
    return t, rows


@screen("rq")
def rq(w, arg):
    sym, kind = (arg + "|").split("|")[:2]
    w.wait("rights" if kind == "r" else "rshares", tool="rt", sym=sym)
    return ("كام <b>حق</b> مقيد عندك فعلًا؟ اكتب الرقم زي ما هو في برنامجك." if kind == "r" else
            f"كام <b>سهم أصلي</b> كان معاك في {nm(sym)} بنهاية آخر يوم شراء بالحق؟") + "\n\n<i>الرقم للحساب ده بس، مش بيتحفظ.</i>", []


@screen("rr")
def rr(w, sym):
    """Result for rights the member holds, or for old shares."""
    ev, x = E.rights(w.state, sym, w.today), w.data
    if not ev or not (x.get("rights") or x.get("rshares")):
        return rt(w, sym)
    each = ev.get("price")
    if x.get("rshares") and not x.get("rights"):
        n = x["rshares"]
        if not (ev.get("issue") and ev.get("old_total")):
            return "النسبة مش متاحة عندي. اكتب عدد الحقوق المقيدة في حسابك.", [[("🎟 حقوق مقيدة", f"ws:rq:{sym}|r")]]
        r = K.rights_for(n, ev["issue"], ev["old_total"])
        return (f"📄 <b>{num(n)} سهم أصلي في {nm(sym)}</b>\n\nالحقوق مش سهم بسهم. بالقسمة: {num(ev['issue'], 0)} ÷ {num(ev['old_total'], 0)}، يطلعلك حوالي <b>{num(r, 1)} حق</b> قبل جبر الكسور.\n\n"
                "الرقم الملزم هو المقيد في حسابك. اكتبه وأحسبلك المطلوب بالظبط.\n\n" + ev["label"] + f"، محسوب من الإعلان"), [[("🎟 أكتب المقيد عندي", f"ws:rq:{sym}|r")], [("🗓 المواعيد والمصادر", f"ws:rt:{sym}")], rate("rt")]
    n = x["rights"]
    if each is None:
        return "سعر الاكتتاب مش متاح عندي بمستند. احسب بأرقام الإعلان اللي معاك.", [[("🧮 احسب بأرقامي", f"ws:rm:{sym}")]]
    p, sh = x.get("rprice"), x.get("rshares") or 0
    tot = dict(old_total=ev.get("old_total"), issue=ev.get("issue")) if sh and ev.get("old_total") and ev.get("issue") else {}
    full, none = K.rights(n, n, each, right_price=p, shares=sh, **tot), K.rights(n, 0, each, right_price=p, shares=sh, **tot)
    h = D(int(n / 2))
    half = K.rights(n, h, each, right_price=p, shares=sh, **tot)
    phase = ev["phase"]
    t = [f"🎟 <b>{num(n)} حق في {nm(sym)}</b>\n"]
    if phase in ("trade", "wait", "before", "sub"):
        t.append(f"<b>لو اكتتبت بيهم كلهم:</b> تدفع {num(n)} × {num(each)} = <b>{num(full['pay'])} ج</b>، وتاخد {num(n)} سهم." + (f" السعر {escape(ev['facts']['rights.price'].get('note') or '')}، فمش بيتضاف عليه تاني." if ev["facts"]["rights.price"].get("note") else ""))
    if phase in ("trade", "wait", "before"):
        if p is None:
            t.append("<b>لو بعتهم:</b> محتاج سعر الحق من برنامجك. سعر الاكتتاب مش هو سعر بيع الحق.")
        else:
            t.append(f"<b>لو بعتهم كلهم</b> على {price(p)}: يدخلك <b>{num(none['get'])} ج</b> قبل العمولة، ومفيش أسهم جديدة.")
            t.append(f"<b>لو نص ونص:</b> تدفع {num(half['pay'])} ج في {num(h)} سهم، ويدخلك {num(half['get'])} ج من بيع {num(half['sold'])} حق.")
        t.append("<b>لو سيبتهم لحد ما المواعيد تخلص:</b> قيمة الحق بتروح، ومفيش أسهم ولا فلوس مقابله.")
    elif phase == "sub":
        t.append("تداول الحق خلص حسب الإعلان، فالبيع مش متاح.")
    if tot:
        t.append(f"\nنسبتك في الشركة: {num(full['pct0'], 6)}% ← {num(full['pct1'], 6)}% لو اكتتبت، أو {num(none['pct1'], 6)}% لو ما اكتتبتش.")
    t.append(f"\n{event_line(w, sym)[0]}\n{ev['label']}. القرار قرارك، ودي مقارنة حساب بس.")
    rows = [[("💵 أكتب سعر الحق", f"ws:rp:{sym}")]] if phase in ("trade", "wait", "before") else []
    return "\n".join(t), rows + [[("✏️ عدّل العدد", f"ws:rq:{sym}|r"), ("🗓 المصادر", f"ws:rt:{sym}")], rate("rt")]


@screen("rw")
def rw(w, sym):
    """A number typed on a stock with a live right: the same number means two very different things."""
    n = w.data.get("n?")
    if not n:
        return rt(w, sym)
    ev_t, _ = event_line(w, sym)
    return (f"الـ<b>{num(n)}</b> دول <b>أسهم أصلية</b> في {nm(sym)}، ولا <b>حقوق</b> مقيدة عندك؟\n\nالفرق كبير: الحق بيدخلك الاكتتاب، والسهم الأصلي بيحدد نصيبك من الحقوق.\n\n{ev_t}",
            [[("📄 أسهم أصلية", f"ws:rk:{sym}|s"), ("🎟 حقوق مقيدة", f"ws:rk:{sym}|r")]])


@screen("rk")
def rk(w, arg):
    sym, kind = (arg.split("|") + [""])[:2]
    n = w.data.pop("n?", None)
    if not n:
        return rq(w, f"{sym}|{kind or 's'}")
    w.data["rights" if kind == "r" else "rshares"] = n
    if kind != "r":
        w.data.pop("rights", None)
    return rr(w, sym)


@screen("rs")
def rs(w, sym):
    """Sells part of the rights and uses the rest."""
    ev, n, x = E.rights(w.state, sym, w.today), w.data.get("rights"), w.data.get("sell")
    if not ev or not n or not x or ev.get("price") is None:
        return rr(w, sym)
    if ev["phase"] == "sub":
        return f"تداول الحق خلص يوم {E.dmy(ev['trade_to'])} حسب الإعلان، فالبيع مش متاح.\n\nالباقي قدامك الاكتتاب لحد {E.dmy(ev.get('sub_to'))}.\n{ev['label']}", [[("🎟 الحساب كله", f"ws:rr:{sym}")]]
    p = w.data.get("rprice")
    r = K.rights(n, n - x, ev["price"], right_price=p)
    t = [f"🎟 <b>{nm(sym)}: تبيع {num(x)} حق وتستعمل {num(n - x)}</b>\n"]
    t.append(f"يدخلك من البيع: <b>{num(r['get'])} ج</b> قبل العمولة ({num(x)} × {price(p)})." if p else "اللي يدخلك من البيع = " + num(x) + " × سعر الحق. السعر ده من برنامجك، وسعر الاكتتاب مش بديل عنه.")
    t.append(f"تدفع في الاكتتاب: {num(n - x)} × {num(ev['price'])} = <b>{num(r['pay'])} ج</b>، وتاخد {num(n - x)} سهم.")
    if p:
        t.append(f"الصافي: {'يدخلك' if r['get'] >= r['pay'] else 'تدفع'} {num(abs(r['get'] - r['pay']))} ج.")
    t.append(f"\nالحق اللي بعته ما بيديكش سهم. وآخر يوم للبيع {E.dmy(ev.get('trade_to'))}.\n{ev['label']}")
    return "\n".join(t), [[("💵 أكتب سعر الحق", f"ws:rp:{sym}"), ("🎟 الحساب كله", f"ws:rr:{sym}")], rate("rt")]


@screen("rp")
def rp(w, sym):
    w.wait("rprice", tool="rt", sym=sym)
    return "سعر <b>الحق</b> كام دلوقتي في برنامجك؟", []


@screen("rm")
def rm(w, sym):
    w.wait("rmanual", tool="rt", sym=sym)
    return "🧮 <b>احسب الحق بأرقامي</b>\n\nاكتب 3 أرقام بالترتيب: عدد الحقوق، سعر الاكتتاب الشامل، سعر الحق في السوق (أو 0 لو مش عارفه).\n\nمثال: <code>1000 2.55 6</code>", []


# ---------- split, bonus, coupon ----------

@screen("sp")
def sp(w, sym):
    if x := need(w, "sp", sym):
        return x
    ev_t, ev = event_line(w, sym)
    f = E.facts(w.state, sym)
    jp = jumps(sym)
    t = f"🔀 <b>{nm(sym)}: السعر اتقسم؟ نزل سهم تاني؟</b>\n\n"
    if ev:
        t += f"اللي عندي: <b>حق اكتتاب</b>. لو ظهرلك سطر تاني باسم قريب من الشركة، غالبًا ده الحق مش سهم هدية.\n{ev_t}\n{ev['label']}"
        return t, [[("🗓 المواعيد والمصادر", f"ws:rt:{sym}")], [("📄 أسهم أصلية", f"ws:rq:{sym}|s"), ("🎟 حقوق مقيدة", f"ws:rq:{sym}|r")], rate("sp")]
    if "split.new" in f and "split.old" in f:
        a, b = E.value(f["split.new"]), E.value(f["split.old"])
        t += (f"فيه تعديل: كل {num(b)} سهم بقوا <b>{num(a)}</b>" + (f" من جلسة {E.dmy(f['split.ex_date']['value'])}" if "split.ex_date" in f else "") +
              f". السعر بينقسم، والعدد بيزيد، وقيمة مركزك نفسها.\n{E.weakest([f['split.new'], f['split.old']])}\n{E.sources([f['split.new']])}")
    elif jp:
        t += f"يوم {E.dmy(jp[-1][0])} السعر نط من {price(jp[-1][1])} لـ{price(jp[-1][2])}. ده شكل تعديل، بس مفيش عندي مستند يأكد نوعه.\n{E.LABEL['press']}"
<<<<<<< HEAD
        near = [e for e in WR.of(w.state, sym, "cash", "free", "split", "right") if e.get("end") and abs((date.fromisoformat(e["end"]) - date.fromisoformat(jp[-1][0])).days) <= 5]
        if near:
            t = t.rsplit(" ده شكل تعديل", 1)[0] + f" وده جاي مع إجراء منشور في نفس الأيام:\n{act(w, near[0])}"
    pub = WR.of(w.state, sym, "cash", "free", "split", "right", "cap")
    dated, rest = [e for e in pub if e.get("end")], [e for e in pub if not e.get("end")]
    if dated:
        nxt = [e for e in dated if e["end"] >= w.today]
        if nxt:
            t += "\n\n⏰ <b>جاي</b>\n" + "\n".join(act(w, e) for e in nxt[::-1][:3])
        if len(nxt) < len(dated):
            t += "\n\n<b>اللي فات</b>\n" + "\n".join(act(w, e) for e in dated if e["end"] < w.today for _ in (0,) if dated.index(e) < len(nxt) + 4)
    if rest:
        t += "\n\n<b>أخبار رأس المال والأسهم</b>\n" + "\n".join(f"• {escape(e['t'])}\n   {E.dmy(e['d'])} · {WR.src(e)}" for e in rest[:3])
    if not pub and not jp and "split.new" not in f:
        ya = W.actions(sym)
        t += ("<b>مسجل عند Yahoo</b> (مصدر واحد)\n" + "\n".join(f"• {E.dmy(d_)}: {'كوبون ' + price(v) + ' للسهم' if k == 'div' else 'كل سهم بقى ' + f'{v:g}'}" for d_, k, v in ya[:4]) if ya
              else f"مفيش كوبون ولا مجاني ولا تجزئة منشورين للسهم ده في «البورصة» و«أموال الغد» من {E.dmy(WR.START)}.")
    if not jp:
        t += "\n\nوالسعر نفسه ما نطش أكتر من حدود الجلسة في آخر 10 جلسات."
    if "coupon.amount" in f:
        t += "\n\n" + "\n".join(E.line(f[k]) for k in ("coupon.amount", "coupon.ex_date", "coupon.pay_date") if k in f) + "\n" + E.sources([f["coupon.amount"]])
    w.data["split"] = [str(E.value(f["split.new"])), str(E.value(f["split.old"]))] if "split.new" in f and "split.old" in f else None
    ya = [x for x in W.actions(sym) if x[1] == "split" and not any(abs((date.fromisoformat(e.get("end") or e["d"]) - date.fromisoformat(x[0])).days) < 60 for e in pub if e["k"] in ("free", "split"))]
    if ya and pub:
        t += "\n\n<b>تعديل سعر مسجل عند Yahoo بس</b>\n" + "\n".join(f"• {E.dmy(d_)}: كل سهم بقى {v:g}" for d_, _, v in ya[:3])
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t + f"\n\n{read_at(w)}", [[("🔀 احسب التجزئة", f"ws:sm:{sym}"), ("💵 احسب كوبونك", f"ws:cm:{sym}")], [("🎟 احسب الحق", f"ws:rm:{sym}"), ("📅 السوق كله", "ws:cl")], [("🔔 بلّغني لو نزل جديد", f"ws:fa:{sym}|facts")], rate("sp")]
=======
    else:
        t += "مفيش عندي مستند تجزئة أو مجاني أو حق للسهم ده، ومفيش قفزة أكبر من حدود الجلسة في آخر 10 جلسات."
    if "coupon.amount" in f:
        t += "\n\n" + "\n".join(E.line(f[k]) for k in ("coupon.amount", "coupon.ex_date", "coupon.pay_date") if k in f) + "\n" + E.sources([f["coupon.amount"]])
    w.data["split"] = [str(E.value(f["split.new"])), str(E.value(f["split.old"]))] if "split.new" in f and "split.old" in f else None
    return t + "\n\nمعاك الأرقام؟ احسبها هنا:", [[("🔀 تجزئة أو مجاني", f"ws:sm:{sym}"), ("💵 كوبون", f"ws:cm:{sym}")], [("🎟 حق اكتتاب", f"ws:rm:{sym}"), ("📰 أخباره", f"n:{sym}")], rate("sp")]
>>>>>>> origin/claude/mika-egx


@screen("ls")
def ls(w, sym):
    ev_t, ev = event_line(w, sym) if sym else ("", None)
    t = f"🔍 <b>السهم اتشال من عندك{': ' + nm(sym) if sym else ''}؟</b>\n\n"
    if ev:
        t += f"لو اللي اختفى هو <b>الحق</b> مش السهم الأصلي، راجع المواعيد دي:\n{ev_t}\n{ev['label']}\n\n"
    t += ("أشهر الأسباب:\n1. كان <b>حق اكتتاب</b> وخلص تداوله أو اتحول لاكتتاب.\n2. تجزئة أو تغيير كود، والرصيد لسه بيتقيد بالكود الجديد.\n3. عملية بيع لسه ما اتسوتش.\n\n"
          f"مقدرش أشوف حسابك. اللي يحسمها كشف مصر للمقاصة أو شركتك.\n\n<b>ابعت ده لشركتك</b> (من غير رقم حسابك):\n<code>رصيدي في {sym or '…'} مش ظاهر. محتاج أعرف آخر حركة اتسجلت عليه، تاريخها، ونوعها (بيع / تحويل كود / انتهاء حق).</code>")
    return t, ([[("🗓 مواعيد الحق", f"ws:rt:{sym}")]] if ev else []) + [[("🔀 تجزئة أو كوبون؟", f"ws:sp:{sym}"), ("💬 المساعدة", "cm:home")], rate("ls")]


@screen("sm")
def sm(w, sym):
    w.wait("split", tool="sp", sym=sym)
    return ("🔀 <b>قبل وبعد التجزئة أو المجاني</b>\n\nاكتب 4 أرقام: عدد أسهمك، متوسط سعرك، بقى كام سهم، مقابل كام سهم.\n\n"
            "تجزئة سهم لاتنين: <code>100 20 2 1</code>\nسهم مجاني لكل 4: <code>100 20 5 4</code>"), []


@screen("cm")
def cm(w, sym):
    w.wait("coupon", tool="sp", sym=sym)
    return "💵 <b>الكوبون</b>\n\nاكتب رقمين: عدد الأسهم يوم الاستحقاق، والكوبون للسهم. ولو عارف الضريبة أو المصاريف كنسبة، زودها.\n\nمثال: <code>1000 1.5</code> أو <code>1000 1.5 5</code>", []


@screen("calc")
def calc(w, sym):
    return "🧮 <b>احسب بأرقامك</b>\n\nالأرقام منك، والحساب مني. مش محتاج أي مصدر أسعار.", [
        [("💧 أقدر أصفّي؟", f"ws:dp:{sym}"), ("📒 المتوسط والربح", f"ws:av:{sym}")], [("🔀 تجزئة أو مجاني", f"ws:sm:{sym}"), ("💵 كوبون", f"ws:cm:{sym}")],
        [("🎟 حق اكتتاب", f"ws:rm:{sym}"), ("👥 نسبة مساهم", f"ws:sk:{sym}")], [("🌊 شيل أكبر صفقة", f"ws:vx:{sym}"), ("📐 نصيب السهم", f"ws:ep:{sym}")]]


@screen("res")
def res(w, arg=""):
    """The last manual result (kept only in this conversation)."""
    r = w.data.get("res")
    if not r:
        return "الجلسة دي انتهت، والأرقام مش محفوظة. ابدأ الحساب من جديد.", [[("🧮 احسب بأرقامي", "ws:calc:")]]
    return r[0], [[tuple(b) for b in row] for row in r[1]]


# ---------- depth ----------

@screen("dp")
def dp(w, sym):
    w.sym = sym or w.sym
    who = f" في {nm(sym)}" if sym else ""
    return (f"💧 <b>أقدر أصفّي الكمية دي{who}؟</b>\n\nالربح على الشاشة محسوب على آخر سعر. اللي هيدخلك فعلًا بيتحدد من الطلبات اللي قدامك.\n\nهتبيع ولا هتشتري؟"),\
        [[("🔻 هبيع", f"ws:ds:{sym}|sell"), ("🔺 هشتري", f"ws:ds:{sym}|buy")], [("👀 مثال تدريب", "ws:qz:1")]]


@screen("ds")
def ds(w, arg):
    sym, side = (arg + "|").split("|")[:2]
    w.data.update(side=side, book=None, limit=None, cum=False, fee=None, dqty=None)
    w.wait("dqty", tool="dp", sym=sym)
    return "كام سهم؟", []


@screen("dl")
def dl(w, sym):
    w.wait("limit", tool="dp", sym=sym)
    return f"{'أقل سعر تقبل تبيع بيه' if w.data.get('side') != 'buy' else 'أعلى سعر تقبل تشتري بيه'}؟", []


@screen("df")
def df(w, sym):
    w.wait("fee", tool="dp", sym=sym)
    return "إجمالي العمولة والمصاريف كام في المية؟ اكتبها زي ما هي عند شركتك، مثلًا <code>0.3</code>", []


@screen("dq")
def dq(w, sym):
    w.wait("dqty", tool="dp", sym=sym)
    return "الكمية الجديدة كام؟ الطلبات زي ما هي.", []


@screen("dc")
def dc(w, sym):
    w.data["cum"] = not w.data.get("cum")
    return dr(w, sym)


def book_ask(side: str) -> str:
    return (f"انسخ {'الطلبات' if side != 'buy' else 'العروض'} من برنامجك، كل مستوى في سطر: الكمية وبعدها السعر.\n\n<code>2000 10\n3000 9.98\n5000 9.90</code>")


@screen("dr")
def dr(w, sym):
    x = w.data
    if not x.get("book") or not x.get("dqty"):
        return "الأرقام دي مش محفوظة بعد ما الجلسة انتهت. ابدأ تاني.", [[("💧 ابدأ من جديد", f"ws:dp:{sym}")]]
    side = x.get("side") or "sell"
    try:
        r = K.fill(x["book"], x["dqty"], side, x.get("limit"), bool(x.get("cum")))
    except ValueError as e:
        w.data["cum"] = False
        return f"{e}.", [[("✏️ أكتب المستويات تاني", f"ws:db:{sym}")]]
    sell = side == "sell"
    t = [f"💧 <b>{'بيع' if sell else 'شراء'} {num(x['dqty'])} سهم{' ' + nm(sym) if sym else ''} على {'الطلبات' if sell else 'العروض'} اللي كتبتها</b>\n"]
    if not r["done"]:
        t.append("ولا سهم يتنفذ نظريًا بالحد ده." if x.get("limit") else "مفيش كمية ظاهرة تكفي.")
    else:
        t.append(f"{'الكمية كلها' if not r['left'] else f'<b>{num(r['done'])}</b> سهم بس'} {'متغطية' if not r['left'] else 'متغطيين'} بمتوسط <b>{num(r['avg'], 4)}</b>.")
        t.append(f"{'يدخلك' if sell else 'تدفع'} <b>{num(r['cash'])} ج</b> قبل المصاريف.")
        t.append(f"الفرق عن حساب الكل على أفضل سعر ({num(r['best'], 3)}): <b>{num(r['slip'])} ج</b>.")
        if x.get("fee"):
            c = r["cash"] * x["fee"] / 100
            t.append(f"بعد مصاريف {num(x['fee'], 3)}%: <b>{num(r['cash'] - c if sell else r['cash'] + c)} ج</b>.")
    if r["left"]:
        t.append(f"يتبقى <b>{num(r['left'])}</b> سهم من غير {'طلبات' if sell else 'عروض'} ظاهرة{' في حدود سعرك' if x.get('limit') else ''}. مش هخمّن هيتنفذوا بكام.")
    t.append("\n<b>الحساب:</b> " + " + ".join(f"{num(q)}×{num(p, 3)}" for q, p in r["used"][:8]) + (" …" if len(r["used"]) > 8 else "") if r["used"] else "")
    t.append(f"\n🧮 محسوب من أرقامك، لقطة الساعة {x.get('snap', '')}. الطلبات بتتغير وبتتلغي، فده مش ضمان تنفيذ.")
    return "\n".join(t), [[("✏️ عدّل الكمية", f"ws:dq:{sym}"), ("🎚 حط حد للسعر", f"ws:dl:{sym}")],
                          [("✅ الكميات تراكمية" if x.get("cum") else "الكميات تراكمية؟", f"ws:dc:{sym}"), ("💸 ضيف المصاريف", f"ws:df:{sym}")], rate("dp")]


@screen("db")
def db(w, sym):
    w.wait("book", tool="dp", sym=sym)
    return book_ask(w.data.get("side") or "sell"), []


# ---------- order not filled ----------

@screen("od")
def od(w, arg):
    p = arg.split("|") + [""] * 4
    sym, side, status, when = p[:4]
    name = f" في {nm(sym)}" if sym else ""
    if not side:
        return f"🧾 <b>أمري متنفذش ليه؟{name}</b>\n\nالأمر كان إيه؟", [[("🔻 بيع بحد سعر", f"ws:od:{sym}|s"), ("🔺 شراء بحد سعر", f"ws:od:{sym}|b")], [("⚡ أمر بسعر السوق", f"ws:od:{sym}|m")]]
    if not status:
        return "حالة الأمر دلوقتي في برنامجك؟", [[("⏳ قايم", f"ws:od:{sym}|{side}|o"), ("🌓 اتنفذ جزء", f"ws:od:{sym}|{side}|p")], [("⌛ انتهى", f"ws:od:{sym}|{side}|e"), ("🚫 مرفوض", f"ws:od:{sym}|{side}|r")]]
    if not when and status in "op":
        return "السهم لمس سعرك إمتى؟", [[("قبل ما أبعت الأمر", f"ws:od:{sym}|{side}|{status}|b")], [("بعد ما بعته", f"ws:od:{sym}|{side}|{status}|a")], [("مش متأكد", f"ws:od:{sym}|{side}|{status}|x")]]
    word = {"s": "بيع", "b": "شراء", "m": "سوق"}[side]
    why_ = {"b": "اللمسة اللي شفتها حصلت <b>قبل</b> ما أمرك يدخل السوق، فمالهاش علاقة بيه. محتاج السعر يرجع تاني وأمرك موجود.",
            "a": "اللمس لوحده مش كفاية. على نفس السعر فيه طابور، واللي بعت قبلك بيتنفذ الأول. الكمية اللي اتداولت ممكن تكون خلصت قبل دورك.",
            "x": "أول حاجة نعرفها: وقت دخول الأمر، ووقت آخر صفقة على سعرك. لو الصفقة أقدم من الأمر، يبقى مالهاش علاقة بيه."}.get(when, "")
    if status == "e":
        why_ = "الأمر انتهى صلاحيته. لو كان «صالح لليوم» بيتلغي مع آخر الجلسة، ومحتاج يتبعت من جديد."
    if status == "r":
        why_ = "الأمر ما دخلش السوق أصلًا. الأسباب المعتادة: السعر بره حدود الجلسة، رصيد أو أسهم مش كفاية، أو السهم موقوف. السبب المكتوب عند شركتك هو الفاصل."
    if side == "m" and status in "op":
        why_ = "أمر السوق بيتنفذ على اللي ظاهر قدامه. لو وقف، يبقى غالبًا الكمية المقابلة خلصت أو السهم موقوف مؤقتًا."
    if status == "p":
        why_ += "\n\nالجزء اللي اتنفذ أخد الكمية المتاحة وقتها، والباقي لسه في الطابور."
    ask = (f"أمر {word}{' على ' + sym if sym else ''}: محتاج أعرف وقت دخوله السوق، حالته دلوقتي، الكمية المنفذة، "
           f"{'وسبب الرفض المسجل.' if status == 'r' else 'وهل اتنفذت صفقات على نفس سعري بعد وقت دخوله، وبأي كمية؟'}")
    return (f"🧾 <b>أمر ال{word}{name}</b>\n\n{why_}\n\n<b>اللي ما أقدرش أعرفه:</b> ترتيبك في الطابور. ده عند شركة السمسرة بس، والشارت مش بيبينه.\n\n"
            f"<b>ابعت ده لشركتك</b> (من غير رقم حسابك):\n<code>{ask}</code>"), [[("💧 أقدر أصفّي الكمية؟", f"ws:dp:{sym}")], rate("od")]


# ---------- two prices ----------

@screen("pg")
def pg(w, sym):
    if x := need(w, "pg", sym):
        return x
    w.wait("gap", tool="pg", sym=sym)
    return (f"📱 <b>{nm(sym)}: الشارت غير التطبيق</b>\n\nاكتب الرقمين ورا بعض: رقم برنامجك، وبعده رقم الشارت.\n\nمثال: <code>7.10 7.26</code>\n\n<i>مش محتاج تبعت صورة.</i>"), []


def matches(q: dict, x) -> list[str]:
    """Which published number is this? Within one tick (0.1%)."""
    names = [("close", "آخر سعر في الجلسة"), ("prev", "إقفال الجلسة اللي قبلها"), ("open", "سعر الفتح"), ("high", "أعلى سعر في الجلسة"), ("low", "أقل سعر في الجلسة"), ("VWAP", "متوسط سعر التنفيذ في الجلسة")]
    return [n for k, n in names if q.get(k) and abs(float(x) - q[k]) <= max(.001 * q[k], .0051 if q[k] >= 1 else .0006)]


@screen("pr")
def pr(w, sym):
    x, q = w.data.get("gap"), W.quote(sym)
    if not x:
        return pg(w, sym)
    a, b = x
    f = E.facts(w.state, sym)
    fac = []
    if "split.new" in f and "split.old" in f:
        r = E.value(f["split.old"]) / E.value(f["split.new"])
        fac += [("التجزئة أو المجاني المسجل", r), ("التجزئة أو المجاني المسجل", 1 / r)]
    g = K.price_gap(a, b, fac)
    t = [f"📱 <b>{nm(sym)}</b>\n\nبرنامجك {price(a)}، والشارت {price(b)}. الفرق {num(abs(g['diff']), 3)} ج ({pct(g['pct'])}).\n"]
    explained = False
    if q:
        ma, mb = matches(q, a), matches(q, b)
        for lab, v, m in (("رقم برنامجك", a, ma), ("رقم الشارت", b, mb)):
            t.append(f"• {lab} {price(v)}: " + (f"<b>{m[0]}</b>" if m else "مش مطابق لأي رقم معلن في آخر جلسة عندي"))
        explained = bool(ma and mb and ma[0] != mb[0])
    if explained:
        t.append("\nيعني الاتنين صح، بس كل واحد بيعرض حاجة مختلفة.")
    elif g["why"]:
        t.append(f"\n{g['why']} بيفسر الفرق، والمتبقي {num(abs(g['left']), 3)} ج.")
    elif abs(g["pct"]) <= 1:
        t.append("\nفرق صغير زي ده غالبًا توقيت: واحد لحظي والتاني متأخر ربع ساعة. " + E.LABEL["press"])
    else:
        t.append("\nالفرق ده لسه مش متفسر. ممكن يكون الشارت معدّل للتوزيعات، أو واحد فيهم سعر الحق مش السهم. ده مش دليل تلاعب.")
        t.append("سؤال واحد يحسمها: التاريخ والساعة اللي جنب رقم الشارت كام؟")
    t.append("\n" + (stamp(w, q) if q else "مفيش عندي سعر حديث أقارن بيه."))
    return "\n".join(t), [[("✏️ أرقام تانية", f"ws:pg:{sym}"), ("🔀 تجزئة أو حق؟", f"ws:sp:{sym}")], rate("pg")]


# ---------- average ----------

@screen("av")
def av(w, sym):
    w.wait("lots", tool="av", sym=sym)
    return ("📒 <b>المتوسط اتغيّر، فلوسي راحت فين؟</b>\n\nاكتب كل شروة: الكمية ب السعر. ولو بعت جزء، زود «بعت».\n\n"
            "<code>100 ب 10\n50 ب 13</code>\n\nمع بيع: <code>100 ب 10 و 50 ب 13 بعت 50 ب 12</code>"), []


@screen("am")
def am(w, arg):
    m, sym = (arg + "|").split("|")[:2]
    w.data["method"] = m
    return ar(w, sym)


@screen("af")
def af(w, sym):
    w.wait("lfees", tool="av", sym=sym)
    return "إجمالي عمولات الشرا كام جنيه؟", []


@screen("ar")
def ar(w, sym):
    x = w.data.get("lots")
    if not x:
        return "الأرقام دي مش محفوظة بعد ما الجلسة انتهت.", [[("📒 ابدأ تاني", f"ws:av:{sym}")]]
    q = W.quote(sym) if sym else None
    r = K.lots(x["buys"], x.get("sell"), x.get("sprice"), w.data.get("method"), w.data.get("lfees") or 0, q["close"] if q else None)
    t = ["📒 <b>دفتر التكلفة</b>\n"] + [f"• {num(a)} × {num(b, 3)} = {num(K.d(a) * K.d(b))} ج" for a, b in x["buys"]]
    if r["need"]:
        return "\n".join(t) + "\n\nبعت جزء، وشركات السمسرة بتحسب التكلفة بطريقتين. شركتك بأنهي واحدة؟ (مكتوبة في كشف الحساب)", [[("المتوسط المرجح", f"ws:am:avg|{sym}")], [("الأقدم فالأقدم (FIFO)", f"ws:am:fifo|{sym}")]]
    if x.get("sell"):
        t.append(f"• بعت {num(x['sell'])}" + (f" ب {num(x['sprice'], 3)}" if x.get("sprice") else ""))
    if r["qty"]:
        t.append(f"\nمعاك <b>{num(r['qty'])}</b> سهم، متوسطهم <b>{num(r['avg'], 3)}</b> وتكلفتهم {num(r['cost'])} ج.")
        t.append(f"نقطة التعادل: {num(r['even'], 3)}" + (f" (فيها مصاريف {num(r['fees'])} ج)" if r["fees"] else " قبل عمولة البيع."))
    if r["realized"] is not None:
        t.append(f"{'ربح' if r['realized'] >= 0 else 'خسارة'} اتقفلت فعلًا: <b>{num(abs(r['realized']))} ج</b>.")
    if r["open"] is not None:
        t.append(f"{'ربح' if r['open'] >= 0 else 'خسارة'} لسه على الورق على سعر {price(q['close'])}: <b>{num(abs(r['open']))} ج</b>.")
    t.append("\nالمتوسط رقم محاسبي. لما بتشتري بسعر أعلى بيزيد، وده مش معناه إن فلوس راحت.")
    t.append("\n🧮 محسوب من أرقامك" + (f"\n{stamp(w, q)}" if q else ""))
    return "\n".join(t), [[("💸 ضيف عمولات الشرا", f"ws:af:{sym}"), ("✏️ أرقام تانية", f"ws:av:{sym}")], rate("av")]


# ---------- who holds the company ----------

<<<<<<< HEAD
def read_at(w) -> str:
    """When the papers were last read by the bot itself, and since when."""
    t = WR.fresh(w.state)
    return (f"🕒 آخر قراية للصحف: {datetime.fromisoformat(t).astimezone(W.TZ):%d/%m %H:%M}" if t else "🕒 من الأرشيف المحفوظ، لسه ما اتحدّثش من الصحف") + f" · الأرشيف من {E.dmy(WR.START)}"


def stake(e: dict, name: bool = False) -> str:
    who = escape(e["w"]) if e.get("w") else "مساهم (الاسم مش في الملخص المنشور)"
    a, b = e.get("a"), e.get("b")
    icon = "🟢" if e["dir"] == "up" else "🔴"
    p = lambda x: f"\u200e{x:.2f}%"      # noqa: E731
    what = "خروج كامل" if e["dir"] == "out" else f"{p(a)} ← <b>{p(b)}</b>" if a is not None and b is not None else f"{'زيادة' if e['dir'] == 'up' else 'تخفيض'} لـ<b>{p(b)}</b>" if b is not None else f"{'زيادة' if e['dir'] == 'up' else 'تخفيض'}، النسبة مش مكتوبة"
    return f"{icon} " + (f"<b>{escape(nm(e['s']))}</b>\n   " if name else "") + f"{who}: {what}\n   {E.dmy(e['d'])} · {WR.src(e)}"


def holders(evs: list[dict]) -> list[dict]:
    """The last published stake of each named holder, biggest first. A name the paper didn't give can't be followed: left to the moves list."""
    seen: dict[str, dict] = {}
    for e in evs:
        if e.get("w") and e.get("b") is not None:
            n = WR.norm(e["w"]).split()
            firm = n[0] in ("شركه", "صندوق", "مجموعه", "بنك", "جهاز", "موسسه")
            n = [x for x in n if x not in ("شركه", "صندوق", "استثمار", "رجل", "الاعمال")] or n
            seen.setdefault(" ".join(n[:2]) if firm else f"{n[0]} {n[-1]}", e)       # papers shorten a person's name in the middle: first + last
    return sorted([e for e in seen.values() if e["b"] > 0], key=lambda e: -e["b"])


=======
>>>>>>> origin/claude/mika-egx
@screen("wh")
def wh(w, sym):
    if x := need(w, "wh", sym):
        return x
<<<<<<< HEAD
    f, q, evs = E.facts(w.state, sym), W.quote(sym), WR.of(w.state, sym, "own")
    t = [f"👥 <b>مين ماسك {nm(sym)}؟</b>\n"]
    ow = [x for k, x in f.items() if k.startswith("owner:")]
    tot, h = E.value(f.get("shares_total")), holders(evs)
    if ow:
        t.append("<b>الملكية بمستند</b>\n" + "\n".join(f"{escape(x['field'][6:])}: {num(E.value(x), 0)} سهم" + (f" ({num(E.value(x) / tot * 100)}%)" if tot else "") + f" · بيانات {E.dmy(x.get('period_end') or x.get('published_at'))}" for x in ow[:6]))
    if h:
        t.append("<b>آخر نسب معلنة</b>\n" + "\n".join(f"• {escape(e['w'])}: <b>\u200e{e['b']:.2f}%</b> ({E.dmy(e['d'])})" for e in h[:6]))
    if evs:
        t.append("\n<b>مين زوّد ومين قلّل؟</b>\n" + "\n".join(stake(e) for e in evs[:4]))
        t.append("\nالنسب دي بتتنشر لما مساهم يتحرك، فممكن يكون فيه ملاك كبار تانيين ما تحركوش.")
    elif not ow:
        t.append(f"مفيش في «البورصة» ولا «أموال الغد» خبر إن مساهم كبير زوّد أو قلّل حصته هنا من {E.dmy(WR.START)}. ده مش معناه إن مفيش ملاك كبار، معناه إن مفيش حركة منشورة لقيتها.")
    form = f.get("form.owners")
    if form:
        t.append(f"فيه كمان نموذج هيكل مساهمين منشور عن {E.dmy(form['value'])}، ولسه ما اتفتحش عندي: {E.sources([form])}")
    roles = [f[k] for k in ("chair", "ceo", "md", "acting") if k in f]
    mg = WR.of(w.state, sym, "mgmt")[:2]
    if roles:
        t.append("\n<b>الإدارة</b>\n" + "\n".join(f"{E.line(x)} ({E.dmy(x.get('effective_at') or x.get('published_at'))})" for x in roles))
    if mg:
        t.append("\n<b>آخر أخبار الإدارة</b>\n" + "\n".join(f"• {escape(e['t'])}\n   {E.dmy(e['d'])} · {WR.src(e)}" for e in mg))
    fl, ts = (q or {}).get("float_shares_outstanding_current"), (q or {}).get("total_shares_outstanding_current")
    if fl and ts and 0 < fl <= ts:
        t.append(f"\nالمتاح للتداول: حوالي <b>\u200e{fl / ts * 100:.0f}%</b> من {big(ts)} سهم (TradingView).")
    mk = f.get("maker")
    t.append("\n<b>صانع السوق</b>\n" + (f"{E.line(mk)}\n{E.source(mk)}" if mk else f'الآلية نفسها لسه ما اشتغلتش في مصر لحد آخر خبر عندي: الرقابة المالية ناوية تطلقها مطلع 2027 (<a href="{MAKER}">أموال الغد، 23/12/2026</a>). يعني مفيش صانع سوق رسمي لأي سهم، واللي يقولك «الميكر عمل كذا» بيخمّن.'))
    src = roles + ow
    if src:
        t.append("\n<b>المصادر</b>\n" + E.sources(src))
    t.append("\n" + read_at(w))
    return "\n".join(t), [[("🔔 بلّغني لو مساهم اتحرك", f"ws:fa:{sym}|facts")], [("🌊 مين بيحرّك السعر؟", f"ws:vo:{sym}"), ("👥 السوق كله", "ws:hm")],
                          *([[("🧮 باع ولا نسبته اتخففت؟", f"ws:sk:{sym}")]] if evs or ow else []), rate("wh")]


@screen("hm")
def hm(w, arg=""):
    """The whole market: the last published stake moves, 8 a page; up / down only on request."""
    d, _, p = arg.partition("|")
    d, p = d if d in ("up", "down") else "", int(p) if p.isdigit() and int(p) < 40 else 0
    evs = [e for e in WR.everything(w.state) if e["k"] == "own" and (not d or (e["dir"] == "up") == (d == "up"))]
    if d == "down":
        evs = [e for e in evs if e["dir"] != "up"]
    page = evs[p * 8:p * 8 + 8]
    t = f"👥 <b>{'مين زوّد حصته؟' if d == 'up' else 'مين قلّل حصته؟' if d == 'down' else 'مين زوّد ومين قلّل؟'}</b>\nإفصاحات المساهمين في كل السوق، الأحدث الأول.\n\n" + ("\n".join(stake(e, True) for e in page) or "مفيش تاني.")
    syms = list(dict.fromkeys(e["s"] for e in page))[:4]
    nav = ([("➡️ الأحدث", f"ws:hm:{d}|{p - 1}")] if p else []) + ([("الأقدم ⬅️", f"ws:hm:{d}|{p + 1}")] if len(evs) > p * 8 + 8 else [])
    return t + f"\n\nحركة مساهم مش سبب كفاية للشراء أو البيع.\n{read_at(w)}", [[("🟢 اللي زوّدوا", "ws:hm:up"), ("🔴 اللي قلّلوا", "ws:hm:down")] if not d else [("👥 الكل", "ws:hm")],
        *[[(nm(s), f"ws:wh:{s}") for s in syms[i:i + 2]] for i in range(0, len(syms), 2)], nav]


WHAT = {"cash": "💵 كوبون", "free": "🎁 أسهم مجانية", "split": "🔀 تجزئة", "right": "🎟 حق اكتتاب"}


def act(w, e: dict, name: bool = False) -> str:
    """One corporate action: what, how much, and the last day that still carries the right."""
    t = f"{WHAT[e['k']]}" + (f" <b>{escape(nm(e['s']))}</b>" if name else "")
    q = W.quote(e["s"]) if name or e.get("v") else None
    if e.get("v"):
        t += f": <b>{price(e['v'])}</b> ج للسهم" if e["s"] != "ORAS" else f": {price(e['v'])} للسهم"
        if e.get("end", "") >= w.today and q and q.get("fundamental_currency_code") == "EGP" and e["v"] < q["close"] * .5:
            t += f" (\u200e{e['v'] / q['close'] * 100:.1f}% من السعر)"
    if e.get("end"):
        t += f"\n   آخر يوم شراء بالحق: {'<b>النهارده</b>' if e['end'] == w.today else E.dmy(e['end'])}"
    return t + f"\n   {WR.src(e)}"


@screen("cl")
def cl(w, arg=""):
    p = int(arg) if arg.isdigit() and int(arg) < 20 else 0
    evs = WR.coming(w.state, w.today)
    page = evs[p * 8:p * 8 + 8]
    t = "💵 <b>كوبونات ومجاني وحقوق جاية</b>\nلو اشتريت لحد اليوم المكتوب وفضل السهم معاك، الحق ليك. تاني جلسة السعر بينزل عادة بقيمة قريبة منه.\n\n"
    t += "\n".join(act(w, e, True) for e in page) or "مفيش مواعيد جاية منشورة عندي دلوقتي."
    syms = list(dict.fromkeys(e["s"] for e in page))[:4]
    nav = ([("➡️ الأقرب", f"ws:cl:{p - 1}")] if p else []) + ([("الأبعد ⬅️", f"ws:cl:{p + 1}")] if len(evs) > p * 8 + 8 else [])
    return t + f"\n\nأكّد الميعاد مع شركتك قبل ما تتصرف.\n{read_at(w)}", [[(nm(s), f"ws:sp:{s}") for s in syms[i:i + 2]] for i in range(0, len(syms), 2)] + [nav]
=======
    f, q = E.facts(w.state, sym), W.quote(sym)
    t = [f"👥 <b>مين ماسك {nm(sym)}؟</b>\n"]
    roles = [f[k] for k in ("chair", "ceo", "md", "acting") if k in f]
    t.append("<b>1. الإدارة</b>\n" + ("\n".join(f"{E.line(x)} ({E.dmy(x.get('effective_at') or x.get('published_at'))})" for x in roles) if roles else "مفيش عندي إفصاح مراجَع بأسماء الإدارة."))
    ow = [x for k, x in f.items() if k.startswith("owner:")]
    tot = E.value(f.get("shares_total"))
    if ow:
        t.append("\n<b>2. الملكية المعلنة</b>\n" + "\n".join(f"{escape(x['field'][6:])}: {num(E.value(x), 0)} سهم" + (f" ({num(E.value(x) / tot * 100)}%)" if tot else "") + f" · بيانات {E.dmy(x.get('period_end') or x.get('published_at'))}" for x in ow[:6]))
    else:
        t.append("\n<b>2. الملكية المعلنة</b>\nالمستند التفصيلي غير متاح عندي" + (f"، بس فيه نموذج منشور عن {E.dmy(f['form.owners']['value'])}." if "form.owners" in f else "."))
    if q and q.get("total_shares_outstanding_current"):
        t.append(f"إجمالي الأسهم حسب TradingView: {big(q['total_shares_outstanding_current'])}")
    t.append("\n<b>3. مين زوّد ومين قلّل؟</b>\n" + ("افتح المقارنة من تحت." if any(x.get("replaces") for x in ow) else "محتاج إفصاحين يتقارنوا. معاك رقمين؟ احسبهم من تحت."))
    mk = f.get("maker")
    t.append("\n<b>4. صانع السوق</b>\n" + (f"{E.line(mk)}\n{E.source(mk)}" if mk else "مفيش عندي إفصاح يحدد صانع سوق للسهم ده. ومش هخمّن اسم."))
    src = roles + ow + ([f["form.owners"]] if "form.owners" in f else [])
    if src:
        t.append("\n<b>المصادر</b>\n" + E.sources(src))
    link = [[("📄 افتح الإفصاح", src[0]["source_url"])]] if src else []
    return "\n".join(t), link + [[("🧮 قارن نسبتين", f"ws:sk:{sym}"), ("🌊 مين بيحرّك السعر؟", f"ws:vo:{sym}")], [("🔔 بلّغني لو نزل إفصاح", f"ws:fa:{sym}|facts")], rate("wh")]
>>>>>>> origin/claude/mika-egx


@screen("sk")
def sk(w, sym):
    w.wait("stake", tool="wh", sym=sym)
    return "👥 <b>المساهم باع ولا نسبته اتخففت؟</b>\n\nاكتب 4 أرقام: أسهمه قبل، إجمالي أسهم الشركة قبل، أسهمه بعد، الإجمالي بعد.\n\nمثال بالمليون: <code>10 100 10 125</code>", []


# ---------- profits ----------

def h(q, k, i):
    a = q.get(k) or []
    return a[i] if len(a) > i else None


def period(q) -> str:
    t = q.get("fiscal_period_end_fq")
    return E.dmy(datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")) if t else "غير متاح"


def bank(q) -> bool:
    return q.get("sector") == "Finance"


def quarter(q) -> dict | None:
    """Latest quarter against the same quarter a year ago; None when a piece is missing or the source contradicts itself."""
    r1, r0, n1, n0 = h(q, "total_revenue_fq_h", 0), h(q, "total_revenue_fq_h", 4), h(q, "net_income_fq_h", 0), h(q, "net_income_fq_h", 4)
    if None in (n1, n0):
        return None
    g = K.growth(n1, n0)
    y = q.get("net_income_yoy_growth_fq")
    if q.get("net_income_fq") is not None and abs(q["net_income_fq"] - n1) > abs(n1) * .005 + 1 or g is not None and y is not None and abs(float(g) - y) > 1:
        return {"clash": True}
    return {"r1": r1, "r0": r0, "n1": n1, "n0": n0, "g": g, "rg": K.growth(r1, r0), "b": None if bank(q) else K.profit_bridge(r0, n0, r1, n1), "clash": False}


def src_fin(q) -> str:
    cur = q.get("fundamental_currency_code")
    return f"🟡 مصدر واحد (TradingView)، ربع منتهي {period(q)}{'، بعملة ' + cur if cur and cur != 'EGP' else ''}. راجع القوائم وإيضاحاتها قبل قرار."


def fin_rows(sym, me):
    r = [("🧮 جسر الربح", "fb"), ("📐 نصيب السهم", "fe"), ("💵 الكاش", "fc"), ("⚖️ أرخص من مين؟", "fp")]
    r = [(a, f"ws:{c}:{sym}") for a, c in r if c != me]
    return [r[i:i + 2] for i in range(0, len(r), 2)]


@screen("fn")
def fn(w, sym):
    if x := need(w, "fn", sym):
        return x
    q = W.quote(sym)
    if not q:
        return gone(sym)
    x = quarter(q)
    t = [f"📊 <b>{nm(sym)}: الأرباح زادت، نصيبي زاد؟</b>\n"]
    if not x or x["clash"]:
        t.append("المصدر بيناقض نفسه في آخر ربع، فمش هعرض الرقم." if x else "آخر ربع أو ربع السنة اللي فاتت ناقص عند المصدر، فمفيش مقارنة سليمة.")
        t.append(f"\n{src_fin(q)}")
        return "\n".join(t), fin_rows(sym, "") + [[("🔔 راقب بند", f"ws:fi:{sym}")], rate("fn")]
    t.append(f"صافي ربح الربع <b>{big(x['n1'])}</b>، وكان {big(x['n0'])} نفس الربع من سنة" + (f" ({pct(x['g'])})." if x["g"] is not None else f". الفرق {big(x['n1'] - x['n0'])}، والنسبة ملهاش معنى لأن الأساس مش موجب."))
    if x["rg"] is not None:
        t.append(f"{'الإيراد' if bank(q) else 'المبيعات'} {big(x['r1'])} ({pct(x['rg'])}).")
    e = per_share(q)
    if e:
        p, s = float(e["profit"] or 0), float(e["eps"] or 0)
        if e["profit"] is not None and e["eps"] is not None and abs(e["shares"]) >= 3:
            t.append(f"سنويًا: الربح {pct(p)}، ونصيب السهم {pct(s)}. الفرق سببه إن عدد الأسهم اتغيّر حوالي {pct(e['shares'])}.")
        elif e["profit"] is not None and e["eps"] is not None:
            t.append(f"سنويًا: الربح {pct(p)}، ونصيب السهم {pct(s)}. ماشيين مع بعض.")
    a = q.get("Perf.1M")
    if x["g"] is not None and a is not None and float(x["g"]) > 5 and a < -3:
        t.append(f"\nالسهم {moved(a)} في شهر رغم زيادة الربح. ده ممكن يبقى لأن السوق كان مستني أكتر، ومفيش عندي توقعات منشورة أقيس عليها.")
    if bank(q):
        t.append("\nقطاع مالي: هامش المصانع والكاش مش مقياس مناسب هنا. المهم جودة القروض والتغطية وكفاية رأس المال، ودي في القوائم ومش متاحة عندي.")
    elif sym in REAL_ESTATE:
        t.append("\nعقارات: الحجوزات حاجة، والتسليم اللي بيتحول لإيراد حاجة تانية. الحجوزات مش متاحة عندي.")
    t.append("\n<b>راجع في الإفصاح الجاي:</b> " + ("القروض المتعثرة، ونسبة كفاية رأس المال." if bank(q) else "البنود اللي مش بتتكرر، وتكلفة التمويل."))
    t.append(f"\n{src_fin(q)}")
    return "\n".join(t), fin_rows(sym, "") + [[("🔔 راقب بند", f"ws:fi:{sym}")], rate("fn")]


REAL_ESTATE = {"TMGH", "PHDC", "EMFD", "OCDI", "MASR", "HELI", "ORHD", "ZMID", "AMER", "ELSH", "EHDR", "ARAB", "RREI"}


def per_share(q) -> dict | None:
    """Two last full years. The average share count is profit ÷ per-share profit, as the source publishes them."""
    n1, n0, e1, e0 = h(q, "net_income_fy_h", 0), h(q, "net_income_fy_h", 1), h(q, "earnings_per_share_basic_fy_h", 0), h(q, "earnings_per_share_basic_fy_h", 1)
    if None in (n1, n0, e1, e0) or not e1 or not e0 or n1 * e1 <= 0 or n0 * e0 <= 0:
        return None
    s1, s0 = n1 / e1, n0 / e0
    return {"n1": n1, "n0": n0, "e1": e1, "e0": e0, "s1": s1, "s0": s0, "profit": K.growth(n1, n0), "eps": K.growth(e1, e0), "shares": K.growth(s1, s0)}


@screen("fb")
def fb(w, sym):
    q = W.quote(sym)
    x = quarter(q) if q else None
    if not x or x["clash"] or not x["b"]:
        return (f"جسر الربح {to(sym)} مش متاح: " + ("القطاع المالي محتاج قالب مختلف." if q and bank(q) else "فيه رقم ناقص أو متناقض عند المصدر."), fin_rows(sym, "fb"))
    b = x["b"]
    t = (f"🧮 <b>{nm(sym)}: الربح راح وجه منين؟</b>\n\nكان {big(x['n0'])}\n{'➕' if b['sales'] >= 0 else '➖'} أثر المبيعات: {big(abs(b['sales']))}\n{'➕' if b['margin'] >= 0 else '➖'} أثر الهامش: {big(abs(b['margin']))}\nبقى <b>{big(x['n1'])}</b>\n\n"
         f"هامش صافي الربح: {pct(b['m0'], False)} ← {pct(b['m1'], False)}\n\n<b>الحساب:</b> أثر المبيعات = فرق المبيعات × الهامش القديم، والباقي أثر الهامش.\n\n"
         f"<b>جوه الهامش وما نقدرش نفصله هنا:</b> التكلفة، التمويل، الضرايب، فروق العملة، والبنود اللي مش بتتكرر. دي في إيضاحات القوائم.\n\n{src_fin(q)}")
    return t, fin_rows(sym, "fb") + [rate("fn")]


@screen("fe")
def fe(w, sym):
    q = W.quote(sym)
    e = per_share(q) if q else None
    if not e:
        return f"نصيب السهم لسنتين كاملين مش متاح {to(sym)} عند المصدر.\n\nلو معاك القوائم، احسبها بنفسك:", [[("📐 احسب بأرقامي", f"ws:ep:{sym}")]] + fin_rows(sym, "fe")
    t = (f"📐 <b>{nm(sym)}: نصيب السهم من الربح</b>\n\nالربح السنوي: {big(e['n0'])} ← {big(e['n1'])}" + (f" ({pct(e['profit'])})" if e["profit"] is not None else "") +
         f"\nنصيب السهم: {num(e['e0'], 4)} ← <b>{num(e['e1'], 4)}</b> ج" + (f" ({pct(e['eps'])})" if e["eps"] is not None else "") +
         f"\nمتوسط الأسهم المستنتج: {big(e['s0'])} ← {big(e['s1'])}\n\n")
    if abs(e["shares"]) >= 3:
        t += "عدد الأسهم اتغيّر، فالربح ونصيب السهم مش ماشيين بنفس السرعة. راجع: إصدار بفلوس، ولا مجاني أو تجزئة؟ في التانية أرقام السنة القديمة المفروض تتعدل."
    else:
        t += "عدد الأسهم تقريبًا ثابت، فنصيبك ماشي مع ربح الشركة."
    return t + f"\n\n🧮 عدد الأسهم = الربح ÷ نصيب السهم المعلن.\n{src_fin(q)}", fin_rows(sym, "fe") + [[("📐 احسب بأرقامي", f"ws:ep:{sym}")], rate("fn")]


@screen("fc")
def fc(w, sym):
    q = W.quote(sym)
    if not q:
        return gone(sym)
    if bank(q):
        return f"الكاش التشغيلي مش مقياس مناسب لشركة مالية زي <b>{nm(sym)}</b>.", fin_rows(sym, "fc")
    o, n, f = q.get("cash_f_operating_activities_ttm"), q.get("net_income_ttm"), q.get("free_cash_flow_ttm")
    if o is None or n is None:
        return f"كاش آخر 12 شهر مش متاح {to(sym)} عند المصدر.", fin_rows(sym, "fc")
    t = f"💵 <b>{nm(sym)}: الربح دخل كاش؟</b> (آخر 12 شهر)\n\nصافي الربح: {big(n)}\nكاش التشغيل: <b>{big(o)}</b>\n"
    if f is not None:
        t += f"الكاش الحر بعد الاستثمار في الأصول: {big(f)}\n"
    if n > 0:
        t += f"\nكل 100 جنيه ربح قابلهم {num(o / n * 100, 0)} جنيه كاش من التشغيل. " if o >= 0 else "\nفيه ربح، بس التشغيل سحب كاش. "
        t += "ده ممكن يكون عملاء لسه ما دفعوش أو مخزون زاد. فترة واحدة مش دليل على حاجة غلط." if o < n * .8 else "الربح مسنود بكاش في الفترة دي."
    if q.get("total_debt_fq") is not None and q.get("cash_n_short_term_invest_fq") is not None:
        t += f"\n\nالديون {big(q['total_debt_fq'])}، والكاش المتاح {big(q['cash_n_short_term_invest_fq'])}."
    return t + f"\n\nحركة العملاء والمخزون والموردين مش متاحة عندي.\n{src_fin(q)}", fin_rows(sym, "fc") + [rate("fn")]


@screen("fp")
def fp(w, sym):
    q, p = W.quote(sym), W.peers(sym)
    if not q:
        return gone(sym)
    if not p:
        why_ = "الشركة مش كسبانة في آخر 12 شهر أو مكررها مش متاح" if not (q.get("price_earnings_ttm") or 0) > 0 else "أقل من 4 شركات كسبانة في نفس القطاع"
        return f"⚖️ المقارنة مش متاحة {to(sym)}: {why_}.", fin_rows(sym, "fp")
    lo = p["pe"] < p["med"]
    return (f"⚖️ <b>{nm(sym)} {'أرخص' if lo else 'أغلى'} من مين؟</b>\n\nمكرر الربحية <b>{num(p['pe'], 1)}</b>، ووسيط {p['n']} شركات من نفس القطاع <b>{num(p['med'], 1)}</b>.\n\n"
            f"الشركات: {'، '.join(nm(s) for s in p['names'])}\n<b>الاختيار:</b> نفس القطاع عند TradingView، كسبانين، والأقرب في القيمة السوقية.\n\n"
            f"مكرر {'أقل' if lo else 'أعلى'} لوحده مش معناه {'رخيص' if lo else 'غالي'}: ممكن يكون النمو أو المخاطرة أو ربح مرة واحدة.\n\n{src_fin(q)}"), fin_rows(sym, "fp") + [[("📋 السعر العادل", f"fd:{sym}")], rate("fn")]


@screen("ep")
def ep(w, sym):
    w.wait("eps", tool="fn", sym=sym)
    return "📐 اكتب 4 أرقام: ربح السنة القديمة، متوسط الأسهم وقتها، ربح السنة الجديدة، متوسط الأسهم الجديد.\n\nمثال بالمليون: <code>100 100 120 150</code>", []


# ---------- volume ----------

@screen("vo")
def vo(w, sym):
    if x := need(w, "vo", sym):
        return x
    q = W.quote(sym)
    if not q:
        return gone(sym)
    t = [f"🌊 <b>{nm(sym)}: حركة واسعة ولا صفقة واحدة؟</b>\n"]
    m = W.minutes(sym) or {}
    day, past = m.get(q["day"]), [v for k, v in sorted(m.items()) if k < q["day"]]
    r = K.same_time([(a, c) for a, _, c in day], [[(a, c) for a, _, c in s] for s in past]) if day else None
    if r and r["x"] is not None:
        t.append(f"الحجم لحد {r['end']} يساوي <b>{num(r['x'], 1)}×</b> المعتاد لنفس الوقت (وسيط {r['n']} جلسة" + (f"، واستبعدنا {r['bad']} قصيرة أو ناقصة" if r["bad"] else "") + ").")
    elif q.get("average_volume_10d_calc") and q.get("volume") is not None and closed(w, q):
        t.append(f"حجم الجلسة كلها <b>{times(q['volume'] / q['average_volume_10d_calc'])}</b> متوسط آخر 10 جلسات.")
    else:
        t.append("الجلسة لسه شغالة، ومفيش عينة كفاية لنفس الوقت. مش هقارن نص جلسة بيوم كامل.")
    c = K.concentration([(b, v) for _, b, v in day]) if day else None
    if c and c["active"] >= 6:
        t.append(f"أكبر 5 دقايق عملوا <b>{num(c['top1'], 0)}%</b> من قيمة التداول، وأكبر 5 فترات {num(c['top5'], 0)}%. التداول حصل في {c['active']} فترة.")
        t.append("يعني " + ("النشاط متركز في وقت قصير." if c["top1"] >= 40 else "النشاط متوزع على الجلسة."))
    if q.get("VWAP"):
        g = (q["close"] / q["VWAP"] - 1) * 100
        t.append(f"متوسط سعر التنفيذ {price(q['VWAP'])}، وآخر سعر {'أعلى' if g > 0 else 'أقل'} منه بـ{abs(g):.2f}%." if abs(g) >= .05 else f"آخر سعر تقريبًا على متوسط التنفيذ ({price(q['VWAP'])}).")
    t.append("\n<b>اللي ما نعرفوش:</b> أحجام الصفقات واحدة واحدة، ومين وراها. الحجم لوحده مش بيقول «تجميع» ولا «تصريف».")
    t.append("\n" + stamp(w, q))
    return "\n".join(t), [[("✂️ شيل أكبر صفقة", f"ws:vx:{sym}"), ("🧱 الاختراق عاش؟", f"ws:bk:{sym}")], rate("vo")]


@screen("vx")
def vx(w, sym):
    w.wait("volx", tool="vo", sym=sym)
    return ("✂️ <b>شيل أكبر صفقة وشوف</b>\n\nاكتب قيمة التداول كلها، وقيمة أكبر صفقة من شاشة الصفقات عندك.\n\n<code>1000000 700000</code>\n\n"
            "ولو عندك الوسيط التاريخي زوّد رقمين: وسيط الإجمالي، ووسيط الباقي بعد حذف أكبر صفقة كل يوم.\n<code>1000000 700000 500000 375000</code>"), []


# ---------- breakout ----------

@screen("bk")
def bk(w, arg):
    p = (arg or "").split("|") + ["", ""]
    sym = p[0]
    if x := need(w, "bk", sym):
        return x
    n, m = int(p[1]) if p[1] in ("20", "50") else 20, 1 if p[2] == "1" else 0
    q, (rows, tv) = W.quote(sym), W.joined(sym) or (None, False)
    if not rows:
        return f"شموع <b>{nm(sym)}</b> اليومية مش متاحة دلوقتي، والاختراق مش بيتحسب من سعر واحد.", [[("🔄 جرّب تاني", f"ws:bk:{sym}")]]
    live = rows[-1][0] == w.today and w.now.strftime("%H:%M") < "14:45"
    done = rows[:-1] if live else rows
    r = K.breakouts([x[:4] for x in done], n, m)
    if not r:
        return f"محتاج {n + 2} جلسة كاملة على الأقل {to(sym)}، والمتاح {len(done)}.", []
    word = {"close": "قفل <b>فوق</b> المستوى", "wick": "طلع فوق المستوى في الجلسة وقفل <b>تحته</b>", "touch": "<b>لمس</b> المستوى وما عداهوش", "below": "لسه <b>تحت</b> المستوى"}[r["state"]]
    t = [f"🧱 <b>{nm(sym)}: الاختراق</b>\n\nالمستوى {price(r['level'])} (أعلى سعر في {n} جلسة قبلها). آخر شمعة كاملة {E.dmy(r['day'])}: {word}، إقفال {price(r['last'])}."]
    s = r["since"]
    if s:
        t.append(f"آخر اختراق بإقفال كان {E.dmy(s['day'])} فوق {price(s['level'])}. " + (f"عاش {s['lived']} جلسة ورجع تحته يوم {E.dmy(s['back'])}." if s["back"] else f"لسه عايش من {s['lived']} جلسة." if s["lived"] else "دي أول جلسة ليه."))
    a = W.exchange()
    perf = q.get("Perf.1M") if q else None
    med = median(x["Perf.1M"] for x in a["rows"].values() if x.get("Perf.1M") is not None) if a else None
    vx_ = q["volume"] / q["average_volume_10d_calc"] if q and q.get("average_volume_10d_calc") and q.get("volume") and closed(w, q) else None
    good, badd = [], []
    if perf is not None and med is not None:
        (good if perf > med else badd).append(f"السهم {pct(perf)} في شهر، ووسيط السوق {pct(med)}")
    if vx_ is not None and not .8 <= vx_ < 1.2:          # about average says nothing either way
        (good if vx_ >= 1.2 else badd).append(f"حجم آخر جلسة {times(vx_)} متوسط 10 جلسات")
    if r["state"] in ("wick", "touch"):
        badd.insert(0, "الإقفال ما ثبتش فوق المستوى")
    pp = r.get("past")
    if pp and pp["n"] >= 8 and pp["fail"] / pp["n"] >= .5:
        badd.insert(0, f"{pp['fail']} من {pp['n']} اختراقات قبل كده رجعت تحت مستواها خلال 5 جلسات")
    t.append(f"\n➕ <b>أقوى نقطة:</b> {good[0] if good else 'مفيش دليل واضح في صفها دلوقتي'}.")
    t.append(f"➖ <b>أقوى اعتراض:</b> {badd[0] if badd else 'مفيش اعتراض واضح من الأرقام المتاحة'}.")
    lim = r["level"] if r["state"] == "close" else r["low"]
    t.append(f"🚫 <b>يلغي القراءة:</b> إقفال يومي تحت {price(lim)}.")
    if pp:
        t.append(f"\n<b>تاريخ السهم نفسه (سنة):</b> {pp['n']} اختراق بنفس التعريف، {pp['fail']} رجعوا تحت المستوى في 5 جلسات. " + (f"وسيط الحركة {pct(pp['med'])}، والنص اللي في الوسط من {pct(pp['q1'])} لـ{pct(pp['q3'])}، وأسوأ نزول {pct(pp['worst'])}." if pp["n"] >= 8 else "العينة صغيرة، فمفيش نسبة نجاح تتقال."))
    t.append(f"\n<i>شموع يومية كاملة بس، هامش التأكيد {m}%، قبل المصاريف.</i>\n🕒 شموع Yahoo لحد {E.dmy((rows[-2] if tv else done[-1])[0])}" + (f"، وشمعة {E.dmy(done[-1][0])} من TradingView (إقفالها اللي قبلها مطابق)" if tv and not live else ""))
    return "\n".join(t), [[(("✅ " if n == k else "") + f"{k} جلسة", f"ws:bk:{sym}|{k}|{m}") for k in (20, 50)], [(("✅ " if m == k else "") + f"هامش {k}%", f"ws:bk:{sym}|{n}|{k}") for k in (0, 1)],
                          [("🌊 الحركة واسعة؟", f"ws:vo:{sym}"), ("📈 التحليل الفني", f"a:{sym}")], rate("bk")]


# ---------- news and promises ----------

def numbers(t: str) -> set[str]:
    import re
    return set(re.findall(r"\d+(?:[.,]\d+)?%?", t.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫", "0123456789."))))


def stories(items: list[dict]) -> list[list[dict]]:
    """Same event in other words = one story (the Facebook page's own test)."""
    from .facebook import same_story
    out: list[list[dict]] = []
    for x in items:
        for g in out:
            if g[0]["title"] == x["title"] or same_story(g[0]["title"], x["title"]):
                g.append(x)
                break
        else:
            out.append([x])
    return out


@screen("nw")
def nw(w, sym):
    if x := need(w, "nw", sym):
        return x
    items = W.news(sym, 30)
    f = [x for x in E.all_facts(w.state) if x["sym"] == sym]
    fixed = [x for x in f if x.get("replaces")]
    t = [f"🗞 <b>{nm(sym)}: الخبر جديد ولا متعاد؟</b>\n"]
    if items:
        for g in stories(items)[-3:][::-1]:
            a, z = g[0], g[-1]
            when = datetime.fromtimestamp(a["published"], W.TZ)
            t.append(f"• {escape(z['title'][:130])}\nأول نشر عندي: {when:%d/%m %H:%M}" + (f" · اتعاد {len(g) - 1} مرة، آخرها {datetime.fromtimestamp(z['published'], W.TZ):%d/%m %H:%M}" if len(g) > 1 else ""))
            diff = numbers(z["title"]) ^ numbers(a["title"])
            if len(g) > 1:
                t.append("الأرقام اتغيّرت بين النسختين: " + "، ".join(sorted(diff)[:6]) if diff else "نفس الأرقام، يعني إعادة نشر مش خبر جديد.")
            hd = W.daily(sym) or []
            day = when.strftime("%Y-%m-%d")
            b4, af_ = [r for r in hd if r[0] < day], [r for r in hd if r[0] >= day]
            if b4 and af_:
                t.append(f"قبله قفل {price(b4[-1][3])} ({E.dmy(b4[-1][0])})، وأول إقفال معاه {price(af_[0][3])}. ده ترتيب زمني، مش سبب.")
            t.append("")
    else:
        t.append("مفيش أخبار عن السهم في المصدر بتاعي آخر 30 يوم. ده مش معناه إن مفيش إفصاحات، راجع موقع البورصة.\n")
    if fixed:
        old = {x["id"]: x for x in f}
        t.append("<b>اتعدل بمستند أحدث:</b>\n" + "\n".join(f"{E.line(old[x['replaces']])} ← {E.line(x)}" for x in fixed[-3:] if x["replaces"] in old))
    pr_ = {k: x for k, x in E.facts(w.state, sym).items() if k.startswith("promise:")}
    rows = [[("📰 كل أخباره", f"n:{sym}"), ("🔔 بلّغني لو نزل إفصاح", f"ws:fa:{sym}|facts")]]
    if pr_:
        rows.append([("📌 الإدارة قالت ونفذت؟", f"ws:pm:{sym}")])
    t.append("<i>العناوين من TradingView وبترتيب نشرها هناك. وقت الإفصاح الرسمي ممكن يكون أبدر.</i>")
    return "\n".join(t), rows + [rate("nw")]


@screen("pm")
def pm(w, sym):
    f = E.facts(w.state, sym)
    pr_ = [(k[8:], x) for k, x in f.items() if k.startswith("promise:")]
    if not pr_:
        return "مفيش أهداف معلنة متسجلة للسهم ده.", []
    out = []
    for name, x in pr_:
        r = f.get("result:" + name)
        late = x.get("period_end") and x["period_end"] < w.today
        out.append(f"<b>{escape(name)}</b>: {escape(x['value'])}\n{E.source(x)}\n" + (f"النتيجة: {escape(r['value'])}\n{E.source(r)}" if r else "النتيجة لسه ما اتسجلتش." if late else "الميعاد لسه ما جاش."))
    return f"📌 <b>{nm(sym)}: قالوا ونفذوا؟</b>\n\n" + "\n\n".join(out), [rate("nw")]


# ---------- portfolio, changes, pulse ----------

@screen("pt")
def pt(w, arg=""):
    pf = w.state["pf"].get(str(w.uid), {})
    if not pf:
        return "🟥 <b>السوق أخضر ومحفظتي حمرا ليه؟</b>\n\nمحفظتك فاضية هنا. ضيف أسهمك بسطر زي: <code>اشتريت 100 COMI ب 85</code>\n\nأو احسبها بالأوزان: اكتب لكل سهم وزنه وحركته، ومعاهم حركة المؤشر.\n<code>60 -2\n40 1\nالمؤشر 0.5</code>", [[("🧮 احسب بالأوزان", "ws:pw")]]
    x, idx = W.exchange(), W.index()
    if not x:
        return "الأسعار مش متاحة دلوقتي، فمش هقدر أقسم الحركة.", [[("🔄 جرّب تاني", "ws:pt")]]
    rows_ = {s: x["rows"].get(s) for s in pf}
    day = max((r["day"] for r in rows_.values() if r), default=None)
    items = []
    for s, (n, _) in pf.items():
        r = rows_[s]
        ok = r and r["day"] == day and r.get("change_abs") is not None and abs(r["change"]) <= 21
        base = K.d(r["close"]) - K.d(r["change_abs"]) if ok else K.d(r["close"]) if r else None
        if base is None:
            continue
        items.append((s, K.d(n) * base, r["change"] if ok else None))
    lost = [s for s in pf if not rows_[s]]
    if not items:
        return "مفيش سعر حديث لأسهم محفظتك دلوقتي.", []
    i = idx["change"] if idx and idx["day"] == day else None
    c = K.contribution(items, i)
    ret, lead = round(float(c["ret"]), 2), None
    if ret > 0:
        lead = "في الجلسة دي محفظتك خضرا. لو باينة حمرا في برنامجك، غالبًا ده حساب من سعر شرائك مش حركة الجلسة."
    t = [f"💼 <b>محفظتك والسوق، جلسة {E.dmy(day)}</b>\n", *([lead] if lead else []), f"محفظتك <b>{pct(ret)}</b>" + (f"، وEGX30 {pct(i)}. الفارق {pct(ret - round(float(i), 2))[:-1]} نقطة مئوية." if i is not None else ". حركة المؤشر مش متاحة لنفس الجلسة.")]
    t.append("\n<b>كل سهم جاب أو أخد كام؟</b> (وزنه × حركته)")
    for s, wt, k, ch in sorted(c["rows"], key=lambda r: abs(r[2] or 0), reverse=True)[:8]:
        t.append(f"• {nm(s)}: وزن {num(wt, 1)}%، {'حركته ' + pct(ch) + '، أثره ' + pct(k)[:-1] + ' نقطة' if k is not None else 'من غير سعر للجلسة دي'}")
    if c["missing"] or lost:
        t.append(f"\n⚠️ من غير حركة محسوبة: {'، '.join(nm(s) for s in c['missing'] + lost)}. ممكن يكون موقوف، ومش معناه إنه ثابت.")
    top = max(c["rows"], key=lambda r: r[1])
    if top[1] >= 40:
        t.append(f"\n{num(top[1], 0)}% من محفظتك في سهم واحد ({nm(top[0])})، فحركته هي اللي بتحدد يومك مش المؤشر.")
    t.append(f"\n<i>بافتراض إن الكميات ما اتغيرتش في الجلسة، ومن غير كاش أو مصاريف.</i>\n🕒 اتقرا {x['at']:%H:%M} من TradingView")
    return "\n".join(t), [[("💼 محفظتي", "pf"), ("🧮 احسب بالأوزان", "ws:pw")], rate("pt")]


@screen("pw")
def pw(w, arg=""):
    w.wait("weights", tool="pt")
    return "اكتب كل سهم في سطر: الوزن % وبعده الحركة %. وفي الآخر المؤشر.\n\n<code>60 -2\n40 1\nالمؤشر 0.5</code>", []


@screen("ch")
def ch(w, arg=""):
    syms = w.mine()
    if not syms:
        return "🆕 <b>إيه اتغيّر؟</b>\n\nبقولك أهم 3 حاجات اتغيرت في أسهمك من آخر قفلة. ضيف سهم الأول: افتحه ودوس «تابع التغيير».", [[("🔎 حلّل سهم", "ws:pick")]]
    x = W.exchange()
    if not x:
        return "الأسعار مش متاحة دلوقتي.", [[("🔄 جرّب تاني", "ws:ch")]]
    got = []
    for s in syms:
        q = W.quote(s)
        if not q:
            continue
        _, ev = event_line(w, s)
        if ev:
            left = [(k, E.date.fromisoformat(ev[k])) for k in ("trade_to", "sub_to") if ev.get(k) and ev[k] >= w.today]
            soon = min(((d_ - w.now.date()).days, k) for k, d_ in left) if left else None
            if soon:
                got.append((100 - soon[0], f"⏰ <b>{nm(s)}</b>: {'آخر يوم لتداول الحق' if soon[1] == 'trade_to' else 'قفل الاكتتاب'} بعد {soon[0]} يوم ({E.dmy(ev[soon[1]])}). {ev['label']}", s))
        vol = q["volume"] / q["average_volume_10d_calc"] if q.get("average_volume_10d_calc") and q.get("volume") and closed(w, q) else 0
        if q.get("change") is not None and (abs(q["change"]) >= 3 or vol >= 2):
            got.append((abs(q["change"]) * 5 + vol, f"📈 <b>{nm(s)}</b>: {moved(q['change'])} لـ{price(q['close'])}" + (f"، بحجم {vol:.1f}× المعتاد" if vol >= 1.5 else ""), s))
        old = w.peek(s)
        if old and len(old) > 2 and old[2] and q.get("fiscal_period_end_fq") and q["fiscal_period_end_fq"] > old[2]:
            got.append((60, f"📊 <b>{nm(s)}</b>: نتيجة جديدة عن ربع منتهي {period(q)}", s))
    got.sort(key=lambda r: -r[0])
    top = got[:3]
    t = f"🆕 <b>إيه اتغيّر في أسهمك؟</b> ({len(syms)} سهم)\n\n" + ("\n\n".join(r[1] for r in top) if top else "مفيش حركة 3% ولا حجم ضعف المعتاد ولا ميعاد قريب. يوم عادي لأسهمك.")
    sy = list(dict.fromkeys(r[2] for r in top))
    return t + f"\n\n🕒 اتقرا {x['at']:%H:%M} من TradingView", [[(nm(s), f"ws:why:{s}") for s in sy]] if sy else []


@screen("pl")
def pl(w, arg=""):
    x, i = W.exchange(), W.index()
    if not x:
        return "بيانات الجلسة مش متاحة دلوقتي.", [[("🔄 جرّب تاني", "ws:pl")]]
    day = max(r["day"] for r in x["rows"].values())
    live = [r for r in x["rows"].values() if r["day"] == day and r.get("volume") and r.get("change") is not None and abs(r["change"]) <= 21]
    if len(live) < 30:
        return "الجلسة لسه في أولها، والتداول قليل على حكم.", [[("🔄 حدّث", "ws:pl")]]
    up, dn = sum(r["change"] > 0 for r in live), sum(r["change"] < 0 for r in live)
    over = closed(w, {"day": day})
    t = [f"💓 <b>{'آخر جلسة' if over else 'الجلسة دلوقتي'} {E.dmy(day)}</b>\n"]
    if i and i["day"] == day:
        t.append(f"EGX30 عند {num(i['close'], 0)}، {moved(i['change'])}.")
    t.append(f"{up} سهم طالع و{dn} نازل من {len(live)} اتداولوا. وسيط الحركة {pct(median(r['change'] for r in live))}.")
    if i and i["day"] == day and i["change"] * (up - dn) < 0:
        t.append("المؤشر رايح في اتجاه، وأغلب الأسهم في اتجاه تاني.")
    val = sorted(live, key=lambda r: -(r.get("Value.Traded") or 0))
    tot = sum(r.get("Value.Traded") or 0 for r in live)
    if tot:
        t.append(f"قيمة التداول {big(tot)} ج، منها {sum(r.get('Value.Traded') or 0 for r in val[:5]) / tot * 100:.0f}% في 5 أسهم.")
    odd = []
    if over:
        odd = sorted((r for r in live if (r.get("average_volume_10d_calc") or 0) > 0 and (r.get("Value.Traded") or 0) >= 2e6), key=lambda r: -r["volume"] / r["average_volume_10d_calc"])[:4]
        t.append("\n<b>المختلف عن الطبيعي</b> (أعلى حجم مقابل المعتاد):\n" + "\n".join(f"• {nm(r['name'])}: {r['volume'] / r['average_volume_10d_calc']:.1f}×، {moved(r['change'])}" for r in odd))
    t.append(f"\n🕒 اتقرا {x['at']:%H:%M} من TradingView، متأخر حوالي 15 دقيقة")
    return "\n".join(t), [[(nm(r["name"]), f"ws:vo:{r['name']}") for r in odd[i_:i_ + 2]] for i_ in (0, 2) if odd[i_:i_ + 2]] + ([[("🎓 قرار بمعلومة ناقصة؟ جرّب", "ws:qz:5")]] if over else []) + [[("📊 التقرير الكامل", "report"), ("🎲 المضاربة", "spec")]]


# ---------- mine ----------

FOLLOW = {"fin": "نتيجة جديدة", "facts": "إفصاح أو تعديل", "rights": "مواعيد الحق"}


@screen("my")
def my(w, arg=""):
    f = w.mem.get("follow", [])
    mine = w.mine()
    t = "⭐ <b>متابعتي</b>\n\n" + ("أسهمك: " + "، ".join(nm(s) for s in mine[:20]) if mine else "لسه مفيش أسهم متابعة.")
    if f:
        t += "\n\n<b>تنبيهات الورشة</b> (دوس تمسح):"
    rows = [[(f"🗑 {nm(x['sym'])}: {FOLLOW[x['k']]}", f"ws:fd:{x['sym']}|{x['k']}")] for x in f[:12]]
    return t, rows + [[("🆕 إيه اتغيّر؟", "ws:ch"), ("💼 محفظتي والسوق", "ws:pt")], [("⭐ القايمة", "wl"), ("💼 المحفظة", "pf"), ("🔔 تنبيهات السعر", "als")]] + ([[("🔁 افحص القايمة كلها", "ws:sc")]] if mine else [])


@screen("fo")
def fo(w, sym):
    q = W.quote(sym)
    ev = E.rights(w.state, sym, w.today)
    rows = [[("📊 بند في النتيجة الجاية", f"ws:fi:{sym}")], [("📂 إفصاح أو تعديل بيانات", f"ws:fa:{sym}|facts")]]
    if ev and ev["phase"] != "done":
        rows.insert(0, [("⏰ مواعيد الحق", f"ws:fa:{sym}|rights")])
    if q:
        rows.append([(f"🔔 لو وصل {price(q['close'] * k)}", f"al:{sym}:{q['close'] * k:.3f}") for k in (.95, 1.05)])
    rows.append([("⭐ ضيفه لقايمتي", f"w:{sym}")])
    return f"🔔 <b>أبلغك بإيه في {nm(sym)}؟</b>\n\nرسالة واحدة لما الحاجة تحصل، وتقدر تمسحها في أي وقت من «متابعتي».", rows


@screen("fi")
def fi(w, sym):
    return f"📊 أراقبلك أنهي بند في نتيجة <b>{nm(sym)}</b> الجاية؟", [[("صافي الربح", f"ws:fa:{sym}|fin|n"), ("المبيعات", f"ws:fa:{sym}|fin|r")], [("هامش صافي الربح", f"ws:fa:{sym}|fin|m")]]


@screen("sc")
def sc(w, arg=""):
    """The same checks over the whole list: Pro (nothing that was free moved here)."""
    if not (w.pro or w.admin):
        return ("🔁 <b>فحص القايمة كلها</b>\n\nالحجم، ومتوسط التنفيذ، والأرباح ونصيب السهم لكل أسهمك في شاشة واحدة. ده من أدوات ميكا برو.\n\nوكل فحص لسهم واحد مجاني زي ما هو."), [[("👑 تفاصيل برو", "pro")]] if w.sell else []
    out = []
    for s in w.mine()[:25]:
        q = W.quote(s)
        if not q:
            out.append(f"• {nm(s)}: مفيش سعر")
            continue
        b = [moved(q["change"])] if q.get("change") is not None else []
        if q.get("average_volume_10d_calc") and q.get("volume") and closed(w, q):
            b.append(f"حجم {times(q['volume'] / q['average_volume_10d_calc'])}")
        if q.get("VWAP"):
            b.append("فوق متوسط التنفيذ" if q["close"] > q["VWAP"] else "تحت متوسط التنفيذ")
        x = quarter(q)
        if x and not x["clash"] and x["g"] is not None:
            b.append(f"ربح الربع {pct(x['g'])}")
        ev = E.rights(w.state, s, w.today)
        if ev and ev["phase"] != "done":
            b.append("⚠️ عليه حق")
        out.append(f"• <b>{nm(s)}</b>: " + "، ".join(b))
    return "🔁 <b>قايمتك كلها</b>\n\n" + ("\n".join(out) or "القايمة فاضية.") + "\n\n🟡 TradingView بس. افتح أي سهم للتفاصيل.", []


# ---------- world, tools, account ----------

@screen("wo")
def wo(w, arg=""):
    u, t = datetime.now(timezone.utc), []
    from zoneinfo import ZoneInfo
    for n, z, a, b in (("مصر", "Africa/Cairo", "10:00", "14:30"), ("لندن", "Europe/London", "08:00", "16:30"), ("نيويورك", "America/New_York", "09:30", "16:00")):
        k = u.astimezone(ZoneInfo(z))
        wd = k.weekday() in ((6, 0, 1, 2, 3) if n == "مصر" else range(5))
        t.append(f"{'🟢' if wd and a <= k.strftime('%H:%M') < b else '⚪'} {n}: الساعة هناك {k:%H:%M}")
    return ("🌍 <b>مصر والعالم</b>\n\n" + "\n".join(t) + "\n\n<i>حسب المواعيد المعتادة، من غير حساب الإجازات الرسمية.</i>\n\n"
            "خبر من بره بعد 2:30 الضهر ما كانش موجود وقت قفلة مصر، فما ينفعش يفسرها. أول رد فعل ليه في الجلسة اللي بعدها.\n\n"
            "وفرّق بين السعر الفوري للدهب، والعقد الآجل، وصندوق الدهب. التلاتة ممكن يختلفوا في نفس اللحظة."), [[("🟡 مكتب الدهب", "pw:/gold"), ("🌐 الأسواق العالمية", "pw:/world")], [("₿ بيتكوين", "pw:/btc"), ("📰 أخبار مصر", "news")]]


@screen("all")
def all_(w, arg=""):
    return "🧰 <b>كل الأدوات</b>", [
        [("❓ ليه اتغيّر؟", "ws:why:"), ("🔀 تجزئة وحقوق", "ws:sp:")], [("📱 الشارت غير التطبيق", "ws:pg:"), ("🧾 الأمر متنفذش", "ws:od:")],
        [("💧 أقدر أصفّي؟", "ws:dp:"), ("📒 المتوسط", "ws:av:")], [("👥 مين ماسك الشركة", "ws:wh:"), ("📊 الأرباح ونصيبك", "ws:fn:")],
        [("🌊 الحركة واسعة؟", "ws:vo:"), ("🧱 الاختراق", "ws:bk:")], [("🗞 الخبر اتغيّر؟", "ws:nw:"), ("💼 محفظتي والسوق", "ws:pt")],
        [("🧮 احسب بأرقامي", "ws:calc:"), ("🎓 اختبر نفسك", "ws:qz:0")], [("⚖️ قارن سهمين", "cmp"), ("📋 السعر العادل", "fl:disc")],
        [("📊 تقرير السوق", "report"), ("🎲 رادار المضاربة", "spec")], [("📰 الأخبار", "news"), ("🔥 الأكثر سؤالًا", "tr")],
        [("🏆 تحدي ميكا", "ch:me"), ("📚 شرح المؤشرات", "g")], [("📋 كل الأسهم والقايمة القديمة", "m"), ("⌨️ كل الأوامر", "h")]]


@screen("me")
def me(w, arg=""):
    from . import pro as PRO
    until = PRO.until(w.state, w.uid)
    return "👤 <b>حسابي</b>\n\n" + (f"ميكا برو شغال لحد <b>{E.dmy(until)}</b>." if until else "الأدوات المجانية شغالة عندك."), [
        [("⚙️ الإعدادات", "ws:se"), ("👑 ميكا برو", "pro")], [("💬 الاشتراك والمساعدة", "cm:home"), ("🔑 مفتاح ميكا", "key")], [("📧 التقرير على الإيميل", "em"), ("⭐ متابعتي", "ws:my")]]


@screen("se")
def se(w, arg=""):
    m = w.mem
    if arg.startswith("cb"):
        d_ = int(arg[2:]) if arg[2:].isdigit() else 0
        m["cb"] = d_ if d_ in (3, 7, 14, 30) else 0
        m["cb_at"] = w.today
    elif arg == "am":
        m["am"] = not m.get("am")
    elif arg == "mem":
        m["nomem"] = not m.get("nomem")
        if m["nomem"]:
            m.pop("seen", None), m.pop("last", None)
    elif arg == "wipe":
        for k in ("seen", "last", "follow", "cb", "am", "days"):
            m.pop(k, None)
        w.data.clear()
    cb = m.get("cb") or 0
    t = ("⚙️ <b>الإعدادات</b>\n\n" + ("🧹 اتمسح سجل الورشة وتنبيهاتها. محفظتك وقايمتك زي ما هما.\n\n" if arg == "wipe" else "") +
         f"<b>ميكا فاكر:</b> {'مقفول، مش بحفظ آخر سهم' if m.get('nomem') else 'بحفظ آخر سهم فتحته وسعره وقتها، عشان أقولك إيه اتغيّر'}. الكميات اللي بتكتبها في الحسابات مش بتتحفظ.\n\n"
         f"<b>قبل الجلسة:</b> {'أهم 3 تغييرات في أسهمك حوالي 9:15، لو فيه جديد' if m.get('am') else 'مش هبعتلك حاجة'}.\n"
         f"<b>لو غبت:</b> {f'سؤال واحد بس بعد {cb} يوم' if cb else 'مش هبعتلك حاجة'}.")
    return t, [[("🧠 شغّل ميكا فاكر" if m.get("nomem") else "🧠 اقفل ميكا فاكر", "ws:se:mem"), ("☀️ اقفل صباح الجلسة" if m.get("am") else "☀️ صباح الجلسة", "ws:se:am")], [(("✅ " if cb == k else "") + f"{k} يوم", f"ws:se:cb{k}") for k in (3, 7, 14, 30)], [(("✅ " if not cb else "") + "ما تسألنيش لو غبت", "ws:se:cb0")],
               [("🔔 تنبيهاتي", "ws:my"), ("🧹 امسح سجل الورشة", "ws:se:wipe")], [("👤 نوعي كمستثمر", "ws:ty")]]


@screen("ty")
def ty(w, arg=""):
    from . import features as F
    return "👤 <b>إنت أقرب لأنهي؟</b>\n\nبيغيّر شكل التقرير اليومي، وتقدر ترجع فيه.", [[(v if isinstance(v, str) else v[0], f"p:{k}")] for k, v in F.PROFILES.items()]


# ---------- training cases (made-up numbers, always labelled) ----------

QUIZ = [("نسبة المساهم نزلت من 10% لـ8%. باع كام سهم؟", [("باع 20%", 0), ("ممكن ما باعش ولا سهم", 1)], "كان معاه 10 مليون من 100 مليون. الشركة زودت أسهمها لـ125 مليون، وهو لسه معاه 10 مليون. النسبة بقت 8% وعدد أسهمه ما اتغيّرش. <b>اكشف المقام قبل ما تحكم.</b>", "ws:sk:"),
        ("معاك 10,000 سهم وآخر سعر 10. على الشاشة 100 ألف. لو بعت على الطلبات الظاهرة، يدخلك كام قبل العمولة؟", [("100,000", 0), ("99,440", 1)], "الطلبات: 2,000 على 10، و3,000 على 9.98، و5,000 على 9.90. المتوسط 9.944 والحصيلة 99,440. الفرق 560 جنيه.", "ws:dp:"),
        ("ربح الشركة زاد 20%، ونصيب السهم قل 20%. الاتنين صح إزاي؟", [("مستحيل", 0), ("عدد الأسهم زاد", 1)], "الربح من 100 لـ120 مليون، ومتوسط الأسهم من 100 لـ150 مليون. نصيب السهم من 1 جنيه لـ0.80.", "ws:ep:"),
        ("الحق لسه ظاهر في المحفظة. لسه ينفع يتباع؟", [("طالما ظاهر، آه", 0), ("مش لازم", 1)], "تداول الحق بيخلص قبل قفل الاكتتاب. بعد آخر يوم تداول، ممكن يفضل ظاهر ومتاح للاكتتاب بس. راجع التاريخين في الإعلان وعند شركتك.", "ws:rt:"),
        ("سهم اتداول بمليون جنيه، والمعتاد نص مليون. ناس كتير دخلت؟", [("أكيد", 0), ("مش كفاية للحكم", 1)], "صفقة واحدة كانت 700 ألف، يعني 70%. الباقي 300 ألف، والمعتاد بعد نفس الحذف 375 ألف. من غيرها النشاط 0.8× مش 2×.", "ws:vx:"),
        ("السهم قفل فوق المقاومة. وصلك قبلها إن فيه زيادة رأس مال، وما فتحتش الإعلان. القرار كامل؟", [("الشارت كفاية", 0), ("ناقصه معلومة", 1)], "ممكن الاختراق يكمل، وممكن السعر يتعدل بعد فصل الحق والمستوى القديم ما يبقاش له معنى. النتيجتين واردين، واللي ينفع تعمله إنك تقرا التاريخ والشروط الأول.", "ws:sp:")]


@screen("qz")
def qz(w, arg):
    i = int(arg) % len(QUIZ) if arg.isdigit() else 0
    q, opts, _, _ = QUIZ[i]
    return f"🎓 <b>اختبر نفسك</b> ({i + 1} من {len(QUIZ)})\n<i>بيانات تدريب، مش سهم حقيقي.</i>\n\n{q}", [[(a, f"ws:qa:{i}|{ok}")] for a, ok in opts]


@screen("qa")
def qa(w, arg):
    i, ok = (arg + "|").split("|")[:2]
    i = int(i) % len(QUIZ) if i.isdigit() else 0
    q, _, a, go = QUIZ[i]
    return f"{'✅ صح' if ok == '1' else '🤔 مش بالظبط'}\n\n{a}\n\n<i>بيانات تدريب، مش سهم حقيقي.</i>", [[("🧮 جرّبها بأرقامك", go)], [("➡️ السؤال اللي بعده", f"ws:qz:{(i + 1) % len(QUIZ)}")]]
