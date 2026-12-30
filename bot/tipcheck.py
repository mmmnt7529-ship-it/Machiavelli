"""🧪 كاشف التوصية: a member pastes a stock tip, Mika puts its own numbers beside the market's. Reading is rules only (no language model).
It never says «buy», «sell», «safe» or who wrote it, and the pasted text is not kept: only the stock, the numbers and which kinds of claim were in it."""
from __future__ import annotations

import re
from datetime import date
from urllib.parse import quote as q_url

from . import evidence as E, wire as WR, wsdata as W
from .symbols import resolve
from .wtext import _listed, _num, light, stock

DAYS = 20                      # sessions a target is given when history is counted
THIN = 1_000_000               # EGP a day
BOT = ""                       # our @username, set when the bot starts
_KEY = {**dict.fromkeys("هدف اهداف مستهدف مستهدفات تارجت تارجيت target targets tp tgt tp1 tp2 tp3 هيوصل يوصل رايح مستهدفه".split(), "target"),
        **dict.fromkeys("ستوب استوب stop sl stoploss لوس".split(), "stop"),
        **dict.fromkeys("دخول شرا شراء اشتري اشترو اشتروا تجميع buy entry enter".split(), "entry"),
        **dict.fromkeys("حالي حاليا price now".split(), "cur"), **dict.fromkeys("خلال مده within".split(), "time")}
_FILL = set("اول اولي تاني ثاني تانيه ثانيه تالت ثالث رابع خساره خساير الخساره loss منطقه سعر من في عند علي حدود الي ل لحد حتي و او ثم at to of the كسر اقل اسفل تحت فوق بين يومي اغلاق "
            "جنيه ج egp قريب طويل متوسط هو هي بعدها بعده وبعدين مبدئي نهايي zone price - – / | = @ : • + ← → ✅ 🎯 🛑".split())
_ORD = set("هدف اهداف target tp".split())
CLAIMS = {
    "sure": (r"(?<!مش )(?<!غير )(?<!مفيش )(?<!مافيش )(?<!ومش )\bمضمون\w*|100 ?%|بدون (?:اي )?مخاطر\w*|من غير (?:اي )?(?:خساره|مخاطره)|مستحيل يخسر|(?:مفيش|مافيش) خساره|guaranteed",
             "«مضمون»: مفيش سهم مضمون، ولا حد يقدر يضمن سعر بكرة."),
    "inside": (r"معلومه (?:اكيده|موكده|من|خاصه|حصريه)|معلومات (?:من جوه|داخليه|موكده)|مصد[ا]?ر (?:موثوق|خاص|من جوه|داخل)|تسريب|من جوه الشركه|خبر (?:جاي|قوي جاي)|insider",
               "«معلومة من جوه»: يا إما مش مؤكدة، يا إما التداول عليها قبل ما تتنشر مخالف للقانون."),
    "rush": (r"\bالحق\w*(?! (?:ال)?اكتتاب)(?= |$)|اخر فرصه|فرصه (?:لن|مش هت|ما ?تتعوض)\w*|متفوتش|ما تفوتش|قبل ما (?:يطير|يطلع|يجري|تطير)|ادخل (?:حالا|فورا|بسرعه)|hurry", "«الحق بسرعة»: الاستعجال بيمنعك تراجع. الرقم الكويس بيستحمل ربع ساعة مراجعة."),
    "maker": (r"\bال?ميكر\b|\bالمايكر\b|صانع السوق|الحيتان|\bالحوت\b", "«الميكر داخل»: مفيش صانع سوق رسمي في مصر لحد آخر خبر عندي، ومفيش بيانات منشورة تثبت مين ورا الصفقات."),
    "double": (r"هيدبل|يدبل|دبل فلوسك|هيتضاعف|(?:3|4|5|10) ?(?:اضعاف|x)\b|هيولع|هينفجر|هيطير|صاروخ", "كلام عن انفجار أو مضاعفة: وصف حماسي، مش سبب تقدر تراجعه."),
    "pay": (r"\bvip\b|للاشتراك|اشترك معانا|ادفع|رسوم الاشتراك|كلمني خاص|تواصل (?:معنا|واتس)\w*|wa\.me|t\.me/|واتساب|واتس", "فيها رابط أو رقم أو اشتراك: اتأكد إن الجهة مرخصة من الرقابة المالية قبل ما تدفع أو تدي بياناتك."),
}
WHY = re.compile(r"نتايج|ارباح|توزيع|كوبون|استحواذ|عقد|توسع|صفقه|افصاح|قوايم|اختراق|دعم|مقاومه|نموذج|متوسط (?:20|50|200)|macd|rsi|لان\b|بسبب|سبب", re.I)


def _strip(w: str) -> str:
    if w in _KEY or w in _FILL or w in ("وقف",):
        return w
    for p in ("وال", "بال", "ولل", "ال", "لل", "و", "ب", "ل"):
        if w.startswith(p) and (w[len(p):] == "وقف" or w[len(p):] in _KEY or w[len(p):] in _FILL):
            return w[len(p):]
    return w


def _tokens(text: str) -> list[str]:
    t = light(re.sub(r"[\u200e\u200f\ufe0f]", "", text))
    t = re.sub(r"\b20\d\d[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[-/]\d{1,2}[-/]20\d\d\b", " ", t)      # dates aren't prices
    t = re.sub(r"https?://\S+|\S+\.(?:me|com|net)/\S*|@\w{4,}|\+?\d{10,}", " ", t)
    t = re.sub(r"(?<![\d.,])[.,](?=\d)", "0.", t)                                                       # «.95» is 0.95, never 95
    t = re.sub(r"(\d)\.(?=\s|$)", r"\1 ", t)                                                          # «6.80.» the full stop
    t = re.sub(r"[🎯🛑✅📈📌💰🚀🔥*_~\[\]]", " ", t)
    return re.findall(r"\d+(?:[.,]\d+)*|%|[^\W\d_]+\d?(?!\w)|[^\W\d_]+", re.sub(r"\b(tp|t)(\d) ", r"target \2 ", t))


def numbers(text: str) -> dict:
    """{"entry": [..], "target": [..], "stop": [..], "cur": [..], "pct": target percent or None, "time": bool}"""
    out, field, miss, prev = {"entry": [], "target": [], "stop": [], "cur": []}, None, 0, ""
    pct = None
    tk = _tokens(text)
    for i, w in enumerate(tk):
        nxt = tk[i + 1] if i + 1 < len(tk) else ""
        if w[0].isdigit():
            v = _num(w)
            if nxt == "%":
                if field == "target" and v and 0 < v <= 500 and pct is None:
                    pct = float(v)
            elif re.match(r"جلس|يوم|ايام|اسبوع|اسابيع|شهر|شهور|الف|سهم|اسهم|دقيق|ساع|مليون", nxt):
                pass
            elif field in out and v and v > 0:
                # «هدف 1: 7.5»: a counter, not a price
                if v in (1, 2, 3, 4) and "." not in w and nxt[:1].isdigit() and (prev in _ORD or field == "target" and _strip(prev) in _KEY):
                    pass
                elif len(out[field]) < 5:
                    out[field].append(float(v))
            prev = w
            continue
        s = _strip(w)
        if s in _KEY:
            field, miss = _KEY[s], 0
        elif s in ("كسر", "اختراق") and field != "stop":       # up or down isn't said: a level, not a target
            field = None
        elif s == "وقف":
            field, miss = "stop", 0
        elif s not in _FILL and w != "%":
            miss += 1
            if miss > 3:                      # a company name may stand between «هدف» and its number
                field = None
        prev = s
    out["time"] = bool(re.search(r"\d+ ?(?:جلس|يوم|ايام|اسبوع|اسابيع|شهر|شهور)|خلال (?:جلس|يوم|اسبوع|شهر|ايام)|مدي (?:قصير|متوسط|طويل)|(?:قصير|متوسط|طويل) (?:ال)?(?:اجل|مدي)|مضارب|سوينج|swing", light(text)))
    return out | {"pct": pct}


def _name(text: str):
    """The stock: named exactly anywhere, else the words before the first number or after «سهم»."""
    if (g := stock(text)) and g[1]:
        return g
    t = re.sub(r"[؟?!.,،:()\"«»#$]", " ", text)
    tries = [m.group(1) for m in re.finditer(r"(?:^|\s)(?:ال)?سهم\s+(\S+(?:\s+\S+)?)", t)]
    first = re.split(r"\d", next((ln for ln in t.splitlines() if ln.strip()), ""))[0]
    tries.append(" ".join(w for w in first.split() if _strip(light(w)) not in _KEY and _strip(light(w)) not in _FILL | {"وقف", "سهم", "توصيه", "صفقه", "فرصه", "جديده", "اليوم", "قويه"}))
    for x in tries:
        for y in dict.fromkeys((x, x.split()[0] if x.split() else "")):
            y = " ".join(w for w in y.split() if _strip(light(w)) not in _KEY)
            if len(y) >= 3:
                s, ok = resolve(y)
                if s and s in _listed():
                    return s, ok
    return g


def parse(text: str) -> dict | None:
    """What the tip says. None = nothing here looks like a tip."""
    text = text[:3000]
    n, t = numbers(text), light(text)
    claims = [k for k, (p, _) in CLAIMS.items() if re.search(p, t)]
    g = _name(text)
    if not g and not n["target"] and not claims:
        return None
    many = []
    for ln in text.splitlines():
        x = stock(ln) if re.search(r"\d", ln.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))) else None
        if x and x[1] and x[0] not in many:
            many.append(x[0])
    return {"sym": g[0] if g else "", "sure": bool(g and g[1]), "entry": sorted(n["entry"][:2]), "target": sorted(set(n["target"])), "stop": min(n["stop"]) if n["stop"] else None,
            "cur": n["cur"][0] if n["cur"] else None, "pct": n["pct"], "time": n["time"], "why": bool(WHY.search(t)), "claims": claims, "many": many[:4]}


def looks(text: str) -> bool:
    """Sure enough to answer without being asked: a stock and a target, plus an entry, a stop or a hard claim. Our own alerts, sums and questions never match."""
    if len(text) < 12 or text.lstrip().startswith("/") or re.search(r"نبهني|نبّهني|فكرني|ذكرني|[؟?]\s*$|^\s*(?:ليه|هل|كام|ايه|إيه|قارن|تنبيه|اشتريت|شريت|بعت)\b|محفظتي", text):
        return False
    n = numbers(text)
    if not (n["target"] or n["pct"]):
        return False
    t = light(text)
    if not (n["entry"] or n["stop"] or any(re.search(p, t) for p, _ in CLAIMS.values())):
        return False
    return bool(_name(text))


# ---------- the sums ----------

def reach(rows: list[tuple], up: float, down: float | None, n: int = DAYS) -> dict | None:
    """From every past session: did the price rise `up`% within n sessions, and if there is a stop, was the stop touched first? A day that touched both counts
    against the tip (the order inside a day isn't known). None = too short, or a split/free share breaks the series."""
    if up <= 0 or len(rows) < n + 60:
        return None
    if any(abs(b[3] / a[3] - 1) > .21 for a, b in zip(rows, rows[1:])):
        return None
    hit = stop = 0
    N = len(rows) - n
    for i in range(N):
        c = rows[i][3]
        for _, hi, lo, *_ in rows[i + 1:i + 1 + n]:
            if down is not None and lo <= c * (1 - down / 100):
                stop += 1
                break
            if hi >= c * (1 + up / 100):
                hit += 1
                break
    return {"n": N, "hit": hit, "stop": stop}


def check(w, p: dict) -> dict:
    """Everything the screen says, as data. `flags` most important first."""
    s = p["sym"]
    q, rows = W.quote(s), None
    try:
        rows = W.daily(s)
    except Exception:
        rows = None
    now = q["close"] if q else None
    r = {"q": q, "now": now, "flags": [], "facts": [], "miss": [], "two": bool(q and W.second(s, q["close"], q["day"])), "bad": False}
    entry = p["entry"]
    base = entry[-1] if entry else p["cur"]
    tg = list(p["target"])
    if p["pct"] and not tg and (base or now):
        tg = [round((base or now) * (1 + p["pct"] / 100), 3)]
    stop = p["stop"]
    r["tg"] = tg
    F, A = r["flags"].append, r["facts"].append
    low = entry[0] if entry else base
    odd = bool(q and abs(q.get("change") or 0) > 21)
    if odd:                               # rights or a split today: prices before and after can't be compared
        r["bad"] = True
        F("سعر السهم اتعدل النهارده (غالبًا حق اكتتاب أو تجزئة أو مجاني)")
        A("لو التوصية اتكتبت قبل التعديل، أرقامها القديمة ما تنفعش مع السعر الجديد.")
    elif base and tg and tg[0] <= base or stop and low and stop >= low or stop and tg and stop >= tg[0]:
        r["bad"] = True
        F("أرقام التوصية نفسها مش راكبة على بعض")
    if now:
        ref = base or stop or (tg[0] if tg else None)
        if ref and not .4 <= ref / now <= 2.5:
            r["bad"] = r["far"] = True
            F("أسعار التوصية بعيدة جدًا عن سعر السهم")
            A("ممكن تكون قديمة، أو قبل تجزئة أو أسهم مجانية، أو لسهم تاني.")
        if not r["bad"]:
            if tg and now >= tg[-1]:
                F("السعر عدّى آخر هدف فيها" if len(tg) > 1 else "السعر عدّى الهدف أصلًا")
            elif tg and now >= tg[0]:
                F("السعر عدّى أول هدف")
            if stop and now <= stop:
                F("السعر تحت وقف الخسارة اللي فيها")
            if entry and now > entry[-1] * 1.02 and not (tg and now >= tg[0]):
                F(f"السعر سبق سعر الدخول بـ{(now / entry[-1] - 1) * 100:.1f}%")
            left = [x for x in tg if x > now]
            if left and not (stop and now <= stop):
                up = (left[0] / now - 1) * 100
                line = f"من السعر دلوقتي {'لأول هدف باقي' if len(tg) > 1 else 'للهدف'}: <b>\u200e+{up:.1f}%</b>"
                if stop:
                    dn = (1 - stop / now) * 100
                    r["rr"] = up / dn
                    line += f"، ولوقف الخسارة: <b>\u200e-{dn:.1f}%</b>. يعني قصاد كل جنيه ممكن تخسره، بتوعد بـ<b>{up / dn:.2f} جنيه</b>"
                    if up / dn < 1:
                        F("الخسارة المحتملة أكبر من المكسب اللي بتوعد بيه")
                A(line + ".")
                h = reach(rows or [], up, (1 - stop / now) * 100 if stop else None)
                if h:
                    A(f"جرّبت نفس الأرقام على كل يوم في السنة اللي فاتت ({h['n']} يوم): خلال {DAYS} جلسة، السهم وصل لزي الهدف" +
                      (f" قبل الوقف في <b>{h['hit']}</b>، ولمس الوقف الأول في <b>{h['stop']}</b>" if stop else f" في <b>{h['hit']}</b>") + ". ده اللي حصل، مش توقع.")
                    if stop and h["stop"] > 1.5 * h["hit"] and h["stop"] >= 20:
                        F("في السنة اللي فاتت الوقف كان بيتلمس قبل الهدف أكتر")
                    elif h["hit"] / h["n"] < .1:
                        F("الهدف نادرًا ما السهم وصل لزيه في المدة دي")
        if entry and rows and not r.get("far"):
            seen = [x[0] for x in rows if x[2] <= entry[-1] and x[1] >= entry[0]]
            if seen and len(rows) > 6 and seen[-1] < rows[-6][0]:
                F(f"السهم ما اتداولش عند سعر الدخول من يوم {E.dmy(seen[-1])}")
        m1, wk = (None, None) if odd else (q.get("Perf.1M"), q.get("Perf.W"))
        if m1 is not None and m1 >= 25 or wk is not None and wk >= 15:
            F("السهم طالع جامد قبل التوصية")
        if m1 is not None:
            A(f"السهم {_mv(m1)} في شهر" + (f"، و{_mv(wk)} في أسبوع." if wk is not None else "."))
        if q.get("average_volume_10d_calc"):
            val = q["average_volume_10d_calc"] * now
            A(f"متوسط التداول حوالي <b>{_big(val)} جنيه</b> في اليوم.")
            if val < THIN:
                F("السيولة ضعيفة، والبيع وقت النزول ممكن يبقى صعب")
    r["out"] = [e for e in WR.of(w.state, s, "out") if date.fromisoformat(e["d"]).toordinal() >= w.now.date().toordinal() - 60]
    if r["out"]:
        r["flags"].insert(0, "منشور عنه خبر شطب" if any("شطب" in e["t"] for e in r["out"]) else "البورصة كانت وقفت التداول عليه قريب")
    if not stop:
        F("مفيهاش وقف خسارة")
        r["miss"].append("هتخرج منين لو السهم نزل؟")
    if not entry:
        r["miss"].append("سعر الدخول كام؟")
    if not tg:
        r["miss"].append("الهدف كام؟")
    if not p["time"]:
        r["miss"].append("الهدف ده في قد إيه؟")
    if not p["why"]:
        r["miss"].append("إيه السبب؟ خبر، نتايج، ولا شارت؟")
    r["miss"].append("إنت معاك السهم؟ اشتريته بكام؟")
    cut = w.now.date().toordinal() - 180
    r["sold"] = [e for e in WR.of(w.state, s, "own") if e.get("dir") in ("down", "out") and date.fromisoformat(e["d"]).toordinal() >= cut][:2]
    r["ev"] = [e for e in reversed(WR.of(w.state, s)) if e not in r["sold"] and e["k"] != "out" and date.fromisoformat(e["d"]).toordinal() >= cut + 120][:2]
    try:
        r["news"] = list(reversed(W.news(s, 14)))[:2]
    except Exception:
        r["news"] = None
    return r


def _mv(x: float) -> str:
    return "ثابت" if abs(x) < .05 else f"{'طلع' if x > 0 else 'نزل'} {abs(x):.1f}%"


def _big(x: float) -> str:
    return f"{x / 1e9:,.1f} مليار" if x >= 1e9 else f"{x / 1e6:,.1f} مليون" if x >= 1e6 else f"{x / 1e3:,.0f} ألف" if x >= 1e3 else f"{x:,.0f}"


def share(name: str, head: str) -> str:
    text = f"فحصت توصية على {name} في ميكا: {head}.\nابعتله أي توصية ويراجعها بالأرقام. معلومات مش نصيحة شراء أو بيع."
    return f"https://t.me/share/url?url={q_url(f'https://t.me/{BOT}', safe='')}&text={q_url(text, safe='')}"
