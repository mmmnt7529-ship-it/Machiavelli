"""حاسبة ميكا — plain arithmetic on the numbers the member typed (no market data, nothing to confirm):
average buy price, profit/loss, % between two prices, a price ± a %, the % needed to get back after a loss.
Every reply says fees/taxes are not included and that it's a calculation, not advice."""
import re

from .symbols import px

_AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")
N = r"(\d+(?:\.\d+)?)"
FOOT = "\n\n<i>🧮 حساب بس من الأرقام اللي كتبتها، من غير العمولة والضرايب. مش توصية شراء أو بيع.</i>"

BUY_W = r"(?:اشتريت|شريت|اشتري|داخل|دخلت|شاري|جايبه|جبته|جبت|متوسطي|سعر شرايا|سعر الشرا|شرايي)"
SELL_W = r"(?:بعتهم|بعتها|بعته|بعت|بيعت|هبيع|ابيع|خرجت|قفلت)"
NOW_W = r"(?:بعتهم|بعتها|بعته|بعت|بيعت|هبيع|ابيع|خرجت|قفلت|السعر|سعره|دلوقتي|دلوقت|بقي|بقا|وصل|الحالي|النهارده|هو|بقى|نزل ل|نزل|طلع ل|طلع)"
AT = r"\s*(?:على|علي|عند|ب|بـ|بسعر|ب سعر|من|@)?\s*"
PCT_W = r"(?:%|٪|في الميه|في الميا|في المية|بالميه|بالمية|في المائه)"


def _clean(text: str) -> str:
    t = text.translate(_AR_DIGITS)
    t = re.sub(r"(\d),(\d{3})", r"\1\2", t)        # 1,250 → 1250
    t = t.lower()
    t = re.sub(r"[\u064B-\u0652\u0640]", "", t)                      # tashkeel, tatweel
    t = t.translate(str.maketrans("أإآةى", "اااهي"))
    t = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", t)                          # keep 8.5, drop full stops
    t = re.sub(r"[،؛,!?؟:\"'()«»]", " ", t)
    t = re.sub(r"(\d)\s*(%|٪)", r"\1\2", t)
    t = re.sub(r"(\d)\s*(?:جنيه|ج|ج\.م|egp)\b", r"\1", t)
    return " ".join(t.split())


def _f(x: str) -> float:
    return float(x)


def _pct(x: float) -> str:
    return f"{x:+.2f}%".replace("+-", "-")


def average(t: str) -> str | None:
    """«اشتريت 100 ب 10 و 50 ب 8» / «100 سهم على 12 و 200 على 9.5 متوسطي كام»"""
    if not re.search(r"متوسط|اشتريت|شريت|جبت|دخلت|عملت|اشتري|زودت|عززت", t) and t.count("سهم") < 2:
        return None
    pairs = re.findall(N + r"\s*(?:سهم|اسهم|ورقه|ورق)?\s*(?:على|علي|ب|بـ|بسعر|ب سعر|@)\s*" + N, t)
    if len(pairs) < 2:
        return None
    q = [(_f(a), _f(b)) for a, b in pairs]
    tot_q = sum(a for a, _ in q)
    if tot_q <= 0 or any(p <= 0 for _, p in q):
        return None
    cost = sum(a * b for a, b in q)
    avg = cost / tot_q
    lines = "\n".join(f"• {a:g} سهم × {px(b)}" for a, b in q)
    return (f"🧮 <b>متوسط سعر الشرا</b>\n\n{lines}\n\n"
            f"إجمالي الأسهم: <b>{tot_q:g}</b>\nإجمالي التكلفة: <b>{px(cost)}</b> جنيه\n"
            f"المتوسط: <b>{px(avg)}</b> جنيه للسهم" + FOOT)


def profit(t: str) -> str | None:
    """«اشتريت ب 10 والسعر 12» / «داخل على 8.5 ودلوقتي 7.9 ومعايا 300 سهم»"""
    # «اشتريت 100 ب 10 وبعت ب 12»: the first number is the quantity when a price follows it (2026-12-29)
    m0 = re.search(BUY_W + r"\s+" + N + r"\s*(?:سهم|اسهم)?\s*(?:على|علي|ب|بـ|بسعر|ب سعر|@)\s*" + N, t)
    m1 = m0 or re.search(BUY_W + AT + N, t)
    if not m1:
        return None
    rest = t[m1.end():]
    m2 = re.search(NOW_W + AT + N, rest)
    if not m2:
        return None
    buy, now = (_f(m0.group(2)), _f(m2.group(1))) if m0 else (_f(m1.group(1)), _f(m2.group(1)))
    if buy <= 0 or now <= 0:
        return None
    qm = re.search(N + r"\s*(?:سهم|اسهم)", t)
    qty = _f(m0.group(1)) if m0 else (_f(qm.group(1)) if qm and _f(qm.group(1)) not in (buy, now) else None)
    sold = bool(re.search(SELL_W, rest))
    ch = (now - buy) / buy * 100
    word = "كسبان" if now > buy else ("خسران" if now < buy else "على التعادل")
    out = (f"🧮 <b>مكسبك / خسارتك</b>\n\nسعر الشرا: <b>{px(buy)}</b>\n{'سعر البيع' if sold else 'السعر دلوقتي'}: <b>{px(now)}</b>\n"
           f"التغير: <b>{_pct(ch)}</b> · {word}")
    if qty:
        out += f"\nعلى {qty:g} سهم: <b>{(now - buy) * qty:+,.2f}</b> جنيه".replace("+-", "-")
    if now < buy and not sold:
        need = (buy / now - 1) * 100
        out += f"\n\nعشان ترجع لسعر شراك، السهم محتاج يطلع <b>{need:.2f}%</b> من {px(now)}."
    return out + FOOT


def change(t: str) -> str | None:
    """«من 10 ل 12 كام في المية» / «الفرق بين 8 و 10 نسبة كام»"""
    if not re.search(r"كام|نسبه|نسبة|%|٪|في الميه|في المية|في الميا|بالميه", t):
        return None
    m = re.search(r"من\s*" + N + r"\s*(?:ل|الي|إلى|الى|لـ|لحد|ل حد)\s*" + N, t) or \
        re.search(r"(?:الفرق )?بين\s*" + N + r"\s*و\s*" + N, t)
    if not m:
        return None
    a, b = _f(m.group(1)), _f(m.group(2))
    if a <= 0:
        return None
    ch = (b - a) / a * 100
    return (f"🧮 <b>نسبة التغير</b>\n\nمن <b>{px(a)}</b> لـ <b>{px(b)}</b> = <b>{_pct(ch)}</b>"
            f"\nالفرق: {b - a:+,.3f} جنيه".replace("+-", "-") + FOOT)


def apply_pct(t: str) -> str | None:
    """«10 + 5%» / «20 لو نزل 7%» / «زود 5% على 10» / «12 وقف 6%» / «5% من 2000»"""
    m = re.search(N + r"\s*([+\-])\s*" + N + r"\s*" + PCT_W, t)
    if m:
        base, sign, p = _f(m.group(1)), m.group(2), _f(m.group(3))
    else:
        m = re.search(N + r"\s*" + PCT_W + r"\s*(?:من|على|علي)\s*" + N, t)
        if m and not re.search(r"زود|نزل|طلع|وقف|هدف|زياده|نقص", t):
            p, base = _f(m.group(1)), _f(m.group(2))
            return f"🧮 <b>{p:g}% من {base:g}</b> = <b>{base * p / 100:,.2f}</b>" + FOOT
        m = re.search(N + r"\s*(?:لو|و)?\s*(طلع|زاد|زود|هدف|نزل|نقص|وقف|خسر)\s*" + N + r"\s*" + PCT_W, t)
        if m:
            base, verb, p = _f(m.group(1)), m.group(2), _f(m.group(3))
            sign = "-" if verb in ("نزل", "نقص", "وقف", "خسر") else "+"
        else:
            m = re.search(r"(زود|طلع|نزل|نقص|وقف|هدف)\s*" + N + r"\s*" + PCT_W + r"\s*(?:على|علي|من|ل)\s*" + N, t)
            if not m:
                return None
            verb, p, base = m.group(1), _f(m.group(2)), _f(m.group(3))
            sign = "-" if verb in ("نزل", "نقص", "وقف") else "+"
    if base <= 0 or p <= 0 or p >= 1000:
        return None
    res = base * (1 + p / 100) if sign == "+" else base * (1 - p / 100)
    word = "يبقى" if sign == "+" else "ينزل لـ"
    return (f"🧮 <b>{px(base)} {'+' if sign == '+' else '−'} {p:g}%</b>\n\nالسعر {word} <b>{px(res)}</b> "
            f"(الفرق {abs(res - base):,.3f} جنيه)" + FOOT)


def recovery(t: str) -> str | None:
    """«خسران 30% محتاج يطلع كام عشان ارجع»"""
    if not re.search(r"ارجع|اعوض|يرجع|ارجع لسعري|عشان اتعادل|اتعادل|يطلع كام", t):
        return None
    m = re.search(r"(?:خسران|خسرت|نازل|نزل|خساره|خسارتي|خسارة)\s*" + N + r"\s*" + PCT_W, t) or \
        re.search(N + r"\s*" + PCT_W + r"\s*(?:خساره|خسارة|خسران|نازل)", t)
    if not m:
        return None
    loss = _f(m.group(1))
    if not 0 < loss < 100:
        return None
    need = (1 / (1 - loss / 100) - 1) * 100
    return (f"🧮 <b>بعد خسارة {loss:g}%</b>\n\nعشان ترجع لنقطة البداية، محتاج مكسب <b>{need:.2f}%</b>.\n"
            "عشان كده الوقف بيفرق: الخسارة الصغيرة بتترجع أسهل بكتير من الكبيرة." + FOOT)


def answer(text: str) -> str | None:
    """A calculation reply for the message, or None. Needs at least two numbers (or one with %)."""
    t = _clean(text)
    nums = re.findall(r"\d+(?:\.\d+)?", t)
    if len(nums) < 2 and not (nums and re.search(PCT_W, t)):
        return None
    for fn in (average, recovery, change, apply_pct, profit):
        try:
            r = fn(t)
        except (ValueError, ZeroDivisionError):
            r = None
        if r:
            return r
    return None
