"""🏢 The company decision centre's sums (screens: bot/bizdesk.py). Plain functions on Decimals: nothing fetched, stored or sent.

A tool = questions (Field) + a `run` that returns Out. A number the user did not give is None: it is named as missing and whatever needs it is left
out. It is never treated as zero. Every result is an estimate on the user's own totals. Tests: tests/test_bizcenter.py"""
from __future__ import annotations

from dataclasses import dataclass, field
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal as D
from fractions import Fraction
from math import lcm

from .deal_review import fmt as f

ZERO = D(0)
HUNDRED = D(100)


@dataclass(frozen=True)
class Field:
    key: str
    label: str            # what the button and the numbers list say
    kind: str             # m money ≥0 · s money, may be negative · n whole count · p percent 0–100 · x change in percent, −90…1000 · t time
    sample: str           # the made-up example
    need: bool = True
    pos: bool = False     # zero makes no sense
    hint: str = ""


@dataclass
class Out:
    head: str                       # the answer, one line
    lines: list[str]
    do: str                         # one step whose result can be measured
    metric: D | None = None         # the number scenarios move
    notes: list[str] = field(default_factory=list)


class Bad(ValueError):
    """An impossible set of numbers; the text says which, in the user's words."""


def up(x: D) -> int:
    return int(x.to_integral_value(rounding=ROUND_CEILING))


def down(x: D) -> int:
    return int(x.to_integral_value(rounding=ROUND_FLOOR))


def pct(a: D, b: D) -> str:
    return f(a * 100 / b) + "٪" if b else "غير معرّفة"


def signed(x: D) -> str:
    return ("+" if x > 0 else "") + f(x)


# ---------- 01 ----------

def cash(v) -> Out:
    gross = v["rev"] - v["cogs"]
    op = gross - v["opex"] - (v["dep"] or ZERO)
    net = op - v["fin"] if v["fin"] is not None else None
    flow = v["coll"] - v["paid"]
    last, name = (net, "صافي الربح") if net is not None else (op, "ربح التشغيل")
    head = ("🟢 بتكسب والكاش بيزيد." if last > 0 and flow >= 0 else
            "🟠 الدفاتر بتكسب، والكاش بينزف." if last > 0 else
            "🟠 الكاش بيزيد، والنشاط نفسه مش بيكسب." if flow > 0 else "🔴 النشاط مش بيكسب والكاش بيقل." if flow < 0 else "🔴 النشاط مش بيكسب، والكاش ثابت.")
    out = [f"مجمل الربح {f(gross)} ({pct(gross, v['rev'])}) • ربح التشغيل {f(op)}" + (f" • صافي الربح {f(net)}" if net is not None else ""),
           f"الكاش في الفترة: دخل {f(v['coll'])} وخرج {f(v['paid'])}، الفرق {signed(flow)}."]
    if flow < 0:
        out.append(f"الكاش الموجود يكفي {f(v['cash'] / -flow)} شهر لو فضل نفس السحب." if v["cash"] else "مفيش كاش يغطي السحب ده.")
    fixed = v["opex"] + (v["dep"] or ZERO) + (v["fin"] or ZERO)
    if gross > 0:
        be = fixed * v["rev"] / gross
        out.append(f"نقطة التعادل مبيعات {f(be)} في الشهر" + (f"، ناقصك {f(be - v['rev'])}." if be > v["rev"] else f"، وفوقها بـ{f(v['rev'] - be)}."))
    else:
        out.append("مفيش نقطة تعادل: تكلفة البضاعة أعلى من سعر بيعها أو قدّه.")
    late = v["cash"] + v["coll"] / 2 - v["paid"]
    out.append("لو نص تحصيل الشهر الجاي اتأخر: " + (f"هيتبقى {f(late)}." if late >= 0 else f"هتحتاج {f(-late)} زيادة."))
    notes = []
    if None not in (v["ar"], v["stock"], v["ap"]):
        wc = v["ar"] + v["stock"] - v["ap"]
        out.append(f"رأس المال العامل {f(wc)}: عند العملاء {f(v['ar'])}، مخزون {f(v['stock'])}، وللموردين {f(v['ap'])}.")
    if v["dead"] is not None:
        if v["stock"] is not None and v["dead"] > v["stock"]:
            raise Bad("المخزون الراكد أكبر من المخزون كله.")
        if v["dead"]:
            out.append(f"المخزون الراكد {f(v['dead'])} محبوس" + (f"، يساوي {f(v['dead'] / -flow)} شهر من السحب." if flow < 0 else "."))
    if v["dep"] is None:
        notes.append("الإهلاك مش داخل، فالربح هنا أعلى من الحقيقي لو عندك أصول.")
    if flow < 0 and v["ar"]:
        do = f"اتصل بأكبر 5 عملاء عليهم فلوس. تحصيل {f(min(v['ar'], -flow))} زيادة الشهر ده " + ("بيوقف السحب." if v["ar"] >= -flow else "مش كفاية لوحده، راجع المدفوعات كمان.")
    elif flow < 0:
        do = f"محتاج تقفل {f(-flow)} في الشهر بين تحصيل أسرع ومدفوعات أقل. ابدأ بأكبر 3 بنود خرجت."
    elif last <= 0:
        do = f"الكاش مغطيك مؤقتًا. قِس هامش كل منتج، والناقص عشان النشاط يتعادل {f(-last)} في الشهر."
    else:
        do = "سجّل نفس الأرقام الشهر الجاي وقارن: لو الربح زاد والكاش ما زادش، الفلوس واقفة في عملاء أو مخزون."
    return Out(head, out, do, flow, notes)


# ---------- 02 ----------

def _branch(v, q: D):
    m = (v["price"] - v["cost"]) * (1 - v["lost"] / 100)
    return m, min(q, v["cap"]) * m - v["fixed"]


def branch(v) -> Out:
    m, base = _branch(v, v["demand"])
    if m <= 0:
        return Out("🔴 كل طلب جديد مش بيضيف حاجة.", ["بعد خصم تكلفة الوحدة والطلبات اللي هتتنقل من فرعك القديم، مفيش مساهمة موجبة."],
                   "راجع سعر البيع وتكلفة الوحدة قبل أي عقد إيجار.", base)
    need = up(v["fixed"] / m)
    head = (f"🟢 الفرع بيغطي نفسه ويزيد {f(base)} في الشهر." if base > 0 else f"🔴 الفرع ناقصه {f(-base)} في الشهر عشان يتعادل." if base < 0 else "🟠 الفرع على التعادل بالظبط.")
    out = [f"التعادل {need} وحدة في الشهر • متوقع {f(v['demand'])} • أقصى طاقة {f(v['cap'])}.",
           f"مساهمة الوحدة بعد اللي هيتنقل من القديم: {f(m)}."]
    if need > v["cap"]:
        out.append("حتى بأقصى طاقة الفرع مش هيتعادل.")
    if base > 0:
        out.append(f"استرداد التجهيز {f(v['setup'] / base)} شهر من التشغيل الكامل.")
    if v["ramp"] is not None:
        r, total, worst = int(v["ramp"]), -v["setup"], -v["setup"]
        for i in range(1, r + 1):
            total += _branch(v, v["demand"] * i / (r + 1))[1]
            worst = min(worst, total)
        out.append(f"لو الطلب وصل لمستواه بالتدريج في {r} شهر، أقصى تمويل هتحتاجه {f(-worst)}" +
                   (f"، واسترداد كل ده بعد {f(-total / base)} شهر كمان." if base > 0 and total < 0 else "."))
        if v["have"] is not None:
            gap = -worst - v["have"]
            out.append(f"معاك {f(v['have'])}، " + (f"ناقصك {f(gap)}." if gap > 0 else f"ويتبقى احتياطي {f(-gap)}."))
    goal = up((v["fixed"] + v["setup"] / 24) / m)
    do = (f"افتح تجربة أونلاين أو كشك أسبوعين في نفس المنطقة. عشان التجهيز يرجع في سنتين محتاج {up(D(goal) * 14 / 30)} طلب مدفوع في الـ14 يوم."
          if goal <= v["cap"] else f"الطاقة أقل من {goal} وحدة المطلوبة لاسترداد التجهيز في سنتين. فاوض على الإيجار أو كبّر الطاقة قبل ما تمضي.")
    return Out(head, out, do, base, ["ضريبة الدخل ومخزون أول المدة وتكلفة التمويل مش داخلين."])


# ---------- 03 ----------

def price(v) -> Out:
    rivals = sorted(v[k] for k in ("r1", "r2", "r3") if v[k] is not None)
    if v["units"] > v["cap"]:
        raise Bad("مبيعاتك أكبر من طاقتك.")
    k = len(rivals)
    mid = rivals[k // 2] if k % 2 else (rivals[k // 2 - 1] + rivals[k // 2]) / 2
    m = v["price"] - v["cost"]
    now = m * v["units"]
    out = [f"وسيط {k} من أسعار المنافسين {f(mid)} • سعرك {signed((v['price'] / mid - 1) * 100)}٪ عنه.", f"هامش مساهمتك {f(m)} في الوحدة ({pct(m, v['price'])})، {f(now)} في الفترة."]
    if m <= 0:
        return Out("🔴 سعرك الحالي مش مغطي تكلفتك المتغيرة.", out, "أي خصم هيزود الخسارة. راجع التكلفة أو السعر الأول.", now)
    floor = v["cost"] + now / v["cap"]
    out.append(f"أقل سعر يحافظ على نفس المساهمة لو بعت كل طاقتك: {f(floor)}، يعني خصم {pct(v['price'] - floor, v['price'])} كحد أقصى.")
    if mid >= v["price"]:
        return Out("🟢 سعرك مش أغلى من السوق. المنافسة هنا بالخدمة.", out, f"جرّب رفع السعر 3٪ على ربع زياراتك أسبوعين. لو المبيعات في المجموعة دي قلّت أقل من {pct(v['price'] * D('.03'), m + v['price'] * D('.03'))}، المساهمة زادت.", now)
    if mid <= v["cost"]:
        return Out("🔴 ماتنافسش بالسعر: سعر السوق تحت تكلفتك.", out, "اعمل باقة أصغر أو ميزة خدمة (ضمان، سرعة توصيل) واختبرها على 50 عميل قبل أي خصم.", now)
    need = up(now / (mid - v["cost"]))
    out.append(f"لو نزلت لسعر الوسيط محتاج {need} وحدة بدل {f(v['units'])} عشان تكسب نفس الرقم (زيادة {pct(D(need) - v['units'], v['units'])}).")
    ok = need <= v["cap"]
    return Out("🟠 الخصم ممكن بشرط زيادة كبيرة في المبيعات." if ok else "🔴 نافس بالخدمة: طاقتك مش هتعوّض الخصم.", out,
               (f"اختبر السعر الجديد على ربع زياراتك أسبوعين. ينجح لو البيع في المجموعة دي زاد {pct(D(need) - v['units'], v['units'])} أو أكتر." if ok else
                f"ناقصك {need - down(v['cap'])} وحدة طاقة. ثبّت السعر وجرّب ميزة واحدة في الخدمة، وقِس نسبة اللي اشتروا قبلها وبعدها."), now,
               ["أسعار المنافسين من عندك. اكتب مصدر وتاريخ كل سعر، ولنفس المقاس والتوصيل."])


# ---------- 04 ----------

def ads(v) -> Out:
    if v["kept"] > v["orders"]:
        raise Bad("الطلبات الناجحة أكتر من إجمالي الطلبات.")
    m = v["price"] - v["cost"]
    bad = v["orders"] - v["kept"]
    off = v["cancel"]
    if off is not None and off > bad:
        raise Bad("الملغي قبل الشحن أكتر من كل الطلبات اللي ما نجحتش.")
    if off is not None and off and v["ccost"] is None:
        lost, extra = (bad - off) * v["fail"], [f"تكلفة الـ{f(off)} الملغيين قبل الشحن مش داخلة لأنك ما كتبتهاش."]
    else:
        lost, extra = (bad - (off or ZERO)) * v["fail"] + (off or ZERO) * (v["ccost"] or ZERO), []
    if off is None and bad:
        extra = ["كل طلب ما نجحش محسوب بنفس تكلفة الفشل. لو جزء اتلغى قبل الشحن، ضيفه في «غيّر الأرقام»."]
    res = v["kept"] * m - lost - v["spend"]
    head = f"🟢 الحملة كسبت {f(res)} قبل المصاريف الثابتة." if res > 0 else f"🔴 الحملة خسرت {f(-res)} قبل المصاريف الثابتة." if res < 0 else "🟠 الحملة على التعادل."
    out = []
    if not v["orders"]:
        out.append("مفيش طلبات، فتكلفة اكتساب العميل مش معرّفة. المصروف كله خسارة لحد دلوقتي.")
    elif not v["kept"]:
        out.append("مفيش ولا طلب نجح، فتكلفة الطلب الناجح مش معرّفة.")
    else:
        out.append(f"نجح {f(v['kept'])} من {f(v['orders'])} ({pct(v['kept'], v['orders'])}) • إعلان الطلب الناجح {f(v['spend'] / v['kept'])}.")
    if v["spend"]:
        roas = v["kept"] * v["price"] / v["spend"]
        s = f"العائد على الإعلان ROAS بعد المرتجعات {f(roas)}، وعلى كل الطلبات {f(v['orders'] * v['price'] / v['spend'])}."
        out.append(s)
    out.append(f"المرتجع والملغي كلّفوك {f(lost)}.")
    if m > 0:
        need = up((v["spend"] + lost - v["kept"] * m) / (m + v["fail"])) if res < 0 else 0
        most = (v["kept"] * m - lost) / v["orders"] if v["orders"] else None
        if most is not None:
            out.append(f"أقصى إعلان تتحمله للطلب الوارد من غير خسارة: {f(max(ZERO, most))}، وإنت صارف {f(v['spend'] / v['orders'])}.")
    else:
        need = None
        out.append("الطلب الناجح نفسه مش بيكسب، فكل طلب زيادة بيزود الخسارة أو ما بيقللهاش.")
    if v["fresh"] is not None:
        if v["fresh"] > v["kept"]:
            raise Bad("العملاء الجدد أكتر من الطلبات الناجحة.")
        if v["fresh"]:
            cac = v["spend"] / v["fresh"]
            s = f"تكلفة اكتساب العميل الجديد CAC {f(cac)}."
            if v["repeat"] is not None and m > 0:
                ltv = m * v["repeat"]
                s += f" مساهمته على {f(v['repeat'])} طلب {f(ltv)}" + (f"، يعني {f(ltv / cac)}× تكلفته." if cac else ".")
            out.append(s)
        else:
            out.append("مفيش عملاء جدد، فتكلفة اكتساب العميل مش معرّفة.")
    if m <= 0:
        do = f"وقّف التوسع. ارفع سعر الطلب أو نزّل تكلفته بأكتر من {f(-m)} الأول." if m else "وقّف التوسع لحد ما يبقى فيه هامش في الطلب."
    elif res >= 0:
        do = "زوّد الميزانية 20٪ أسبوع واحد، وقارن مساهمة الطلب الوارد قبل وبعد. لو قلّت، ارجع."
    elif need <= bad - (off or ZERO):
        do = f"أنقذ {need} من {f(bad - (off or ZERO))} طلب اتشحن وفشل وتتعادل. قسّمهم حسب سبب الفشل، وابدأ بأكبر سبب على عينة 30 طلب."
    else:
        do = "إنقاذ الطلبات اللي اتشحنت وفشلت مش كفاية يعادل الحملة. جرّب إعلان أو جمهور تاني بميزانية صغيرة، وماتكبّرش ده."
    return Out(head, out, do, res, extra)


# ---------- 04b ----------

def rescue(v) -> Out:
    if v["kept"] > v["orders"]:
        raise Bad("الطلبات الناجحة أكتر من إجمالي الطلبات.")
    bad = v["orders"] - v["kept"]
    if v["save"] > bad:
        raise Bad(f"مفيش غير {f(bad)} طلب فاشل، فماينفعش تنقذ أكتر منهم.")
    base = v["kept"] * (v["price"] - v["cost"]) - bad * v["fail"] - v["spend"]
    back = v["fail"] * (1 - v["sunk"] / 100)
    worth = v["price"] - v["cost"] + back               # what one rescued order is worth before paying for the rescue
    gain = worth - v["each"]
    start = base - v["plan"]
    need = 0 if start >= 0 else up(-start / gain) if gain > 0 else None
    end = start + v["save"] * gain
    head = f"لو أنقذت {f(v['save'])} طلب النتيجة " + (f"🟢 {f(end)}." if end > 0 else f"🔴 {f(end)}." if end < 0 else "🟠 صفر، تعادل.")
    out = [f"قبل التدخل {f(base)} • تأثير الخطة كلها {signed(end - base)}.",
           f"الطلب اللي تنقذه بيضيف {f(gain)}: هامش {f(v['price'] - v['cost'])}، زائد فشل وفّرته {f(back)}، ناقص تكلفة إنقاذه {f(v['each'])}."]
    if need == 0:
        out.append("الحملة مغطية نفسها حتى بعد مصاريف الخطة.")
    elif not bad:
        out.append("مفيش طلبات فاشلة تنقذها.")
    elif need is None:
        out.append("بالتكلفة دي كل إنقاذ مش بيقلل الخسارة.")
    elif need > bad:
        out.append(f"حتى لو أنقذت الـ{f(bad)} كلهم هيفضل عجز {f(-start - bad * gain)}.")
    else:
        out.append(f"للتعادل محتاج {need} من {f(bad)} طلب.")
    most = worth
    out.append(f"أقصى تكلفة إنقاذ للطلب الواحد: {f(max(ZERO, most))}. فوقها الإنقاذ بيخسّرك." if most > 0 else "الطلب الناجح نفسه مش بيكسب، فالإنقاذ مش هيفيد.")
    if v["save"] and worth > 0:
        roof = v["save"] * worth
        out.append(f"أقصى ميزانية لخطة تنقذ {f(v['save'])} طلب: {f(roof)}، شاملة كل مصاريفها.")
    if need and bad and need <= bad:
        do = f"جرّب التدخل على 30 طلب فاشل. محتاج نسبة نجاح {pct(D(need), bad)} على الأقل عشان توصل للتعادل."
    elif gain <= 0 or need and need > bad:
        do = "سيب الإنقاذ وراجع هامش الطلب وتكلفة الإعلان الأول."
    else:
        do = "قِس على 30 طلب: كام اتحول لبيع نهائي بعد مدة الاسترجاع، مش كام رد على التليفون."
    return Out(head, out, do, end, ["العدد المطلوب حساب، مش توقع لنسبة النجاح."])


# ---------- 05 ----------

def _mix(ca, xa, qa, cb, xb, qb, t):
    """Best whole-unit mix on one limited resource. Exact (fractions); the smaller side is enumerated."""
    if min(xa, xb) <= 0:
        raise Bad("دقايق الوحدة لازم تكون أكبر من صفر.")
    s = lcm(xa.denominator, xb.denominator, t.denominator)
    xa, xb, t = int(xa * s), int(xb * s), int(t * s)
    na, nb = min(int(qa), t // xa) if ca > 0 else 0, min(int(qb), t // xb) if cb > 0 else 0
    if min(na, nb) > 200000:
        raise Bad("الأعداد كبيرة على حساب المزيج. اكتبها بالدستة أو بالكرتونة.")
    k = lcm(ca.denominator, cb.denominator)
    pa, pb = int(ca * k), int(cb * k)
    if na <= nb:
        best = max((pa * i + pb * min(nb, (t - i * xa) // xb), i) for i in range(na + 1))
        i = best[1]
        j = min(nb, (t - i * xa) // xb)
    else:
        best = max((pb * j + pa * min(na, (t - j * xb) // xa), j) for j in range(nb + 1))
        j = best[1]
        i = min(na, (t - j * xb) // xa)
    return i, j, Fraction(best[0], k), Fraction(t - i * xa - j * xb, s)


def _dec(x: Fraction) -> D:
    return D(x.numerator) / D(x.denominator)


def plant(v) -> Out:
    def unit(k):
        s = v["s" + k] or ZERO
        if s >= 100:
            raise Bad("الهالك لازم يكون أقل من 100٪.")
        g = 1 - Fraction(s) / 100
        return Fraction(v["p" + k]) - Fraction(v["c" + k]) / g, Fraction(v["m" + k]) / g
    ca, xa = unit("a")
    cb, xb = unit("b")
    if v["stop"] is not None and v["stop"] > v["time"]:
        raise Bad("وقت التوقف أكبر من الوقت المتاح كله.")
    t = Fraction(v["time"]) - Fraction(v["stop"] or 0)
    if ca <= 0 and cb <= 0:
        return Out("🔴 المنتجين مش بيغطوا تكلفتهم المتغيرة.", [f"مساهمة أ {f(_dec(ca))} وب {f(_dec(cb))} في الوحدة السليمة."], "راجع السعر أو الخامة قبل تشغيل أي وردية.", ZERO)
    i, j, best, left = _mix(ca, xa, v["qa"], cb, xb, v["qb"], t)
    ra, rb = ca / xa, cb / xb
    first = "أ" if ra > rb else "ب" if rb > ra else "الاتنين زي بعض"
    head = f"🏭 أفضل مزيج: أ {i} وحدة، ب {j} وحدة. المساهمة {f(_dec(best))}."
    out = [f"الدقيقة بتكسب من أ {f(_dec(ra))} ومن ب {f(_dec(rb))}. الأولوية: {first}.", f"متبقي من الوقت {f(_dec(left))} دقيقة."]
    full = i >= v["qa"] and j >= v["qb"]
    if full:
        out.append("الطلب كله متغطي. المشكلة عندك طلب مش طاقة، والدقيقة الزيادة مش هتكسب.")
    else:
        more = _mix(ca, xa, v["qa"], cb, xb, v["qb"], t + 60)[2] - best
        out.append(f"ساعة تشغيل زيادة تكسب {f(_dec(more))}، وده أقصى سعر تدفعه فيها فوق التكلفة العادية.")
        if v["stop"]:
            gain = _mix(ca, xa, v["qa"], cb, xb, v["qb"], t + Fraction(v["stop"]))[2] - best
            out.append(f"التوقف كلّفك مساهمة {f(_dec(gain))} في الفترة.")
    for k, n, q in (("a", "أ", i), ("b", "ب", j)):
        s = v["s" + k]
        if s and q:
            waste = Fraction(q) * (Fraction(v["c" + k]) / (1 - Fraction(s) / 100) - Fraction(v["c" + k]))
            out.append(f"هالك {n} ({f(s)}٪) تكلفته {f(_dec(waste))}، غير الوقت الضايع.")
    raw = {**v, "ca": v["ca"] * D("1.1"), "cb": v["cb"] * D("1.1")}
    def again(w):
        a = Fraction(w["pa"]) - Fraction(w["ca"]) / (1 - Fraction(w["sa"] or 0) / 100)
        b = Fraction(w["pb"]) - Fraction(w["cb"]) / (1 - Fraction(w["sb"] or 0) / 100)
        return _mix(a, xa, w["qa"], b, xb, w["qb"], t) if max(a, b) > 0 else (0, 0, Fraction(0), t)
    r = again(raw)
    out.append(f"لو التكلفة المتغيرة زادت 10٪: أ {r[0]}، ب {r[1]}، والمساهمة {f(_dec(r[2]))}.")
    notes = [f"هالك {n} مش داخل." for k, n in (("a", "أ"), ("b", "ب")) if v["s" + k] is None]
    return Out(head, out, "سجّل وقت التشغيل الفعلي لأول 20 وحدة من كل منتج. لو فرق عن الرقم هنا أكتر من 10٪، غيّره وأعد الحساب." if not full else
               "جرّب عرض محدود على المنتج صاحب الأولوية وقِس الطلبات المؤكدة قبل ما تزود طاقة.", _dec(best),
               notes + ["مورد واحد محدود، من غير وقت تبديل أو حد أدنى للتشغيلة."])


# ---------- 06 ----------

def client(v) -> Out:
    def one(k):
        m = (v["p" + k] - v["c" + k]) * v["o" + k] - v["s" + k]
        return m, m - v["a" + k]
    a, na = one("1")
    b, nb = one("2")
    ta, tb = na * v["n1"], nb * v["n2"]
    total = ta + tb
    name = {True: "الأولى", False: "التانية"}
    if min(na, nb) < 0 <= max(na, nb):
        head = f"🟠 الشريحة {name[na < nb]} بتخسّرك {f(-min(na, nb))} في العميل."
    elif max(na, nb) < 0:
        head = "🔴 الشريحتين بيخسّروك بعد الخدمة والجذب."
    else:
        head = f"🟢 الشريحتين كسبانين، والعميل في {name[na >= nb]} أكسب."
    if na == nb >= 0:
        head = "🟢 العميل في الشريحتين بيكسّبك نفس الرقم." if na else "🟠 الشريحتين على التعادل."
    out = [f"العميل في الأولى: مساهمة {f(a)} بعد خدمته، و{f(na)} بعد تكلفة جذبه.",
           f"العميل في التانية: مساهمة {f(b)} بعد خدمته، و{f(nb)} بعد تكلفة جذبه.",
           f"الإجمالي: {f(ta)} من {f(v['n1'])} عميل، و{f(tb)} من {f(v['n2'])} عميل = {f(total)}."]
    for k, x, n in (("1", na, "الأولى"), ("2", nb, "التانية")):
        m = v["p" + k] - v["c" + k]
        if x < 0 and m > 0:
            out.append(f"العميل في {n} يتعادل عند {up((v['s' + k] + v['a' + k]) / m)} طلب، وهو بيطلب {f(v['o' + k])}.")
    low = "الأولى" if na < nb else "التانية"
    k = "1" if na < nb else "2"
    if min(na, nb) < 0:
        do = (f"في الشريحة {low}: حد أدنى للطلب أو رسوم خدمة على 20 عميل شهر واحد، وقِس مساهمة العميل قبل وبعد." if v["s" + k] >= v["a" + k] else
              f"في الشريحة {low} تكلفة الجذب أكبر من الخدمة. وقّف إعلانها أسبوعين ووجّه نفس المبلغ للشريحة التانية وقارن." if low == "الأولى" else
              "في الشريحة التانية تكلفة الجذب أكبر من الخدمة. وقّف إعلانها أسبوعين ووجّه نفس المبلغ للأولى وقارن.")
    else:
        do = "وجّه أول 20٪ زيادة في ميزانية الجذب للشريحة الأكسب، وراجع مساهمة العميل بعد شهر."
    return Out(head, out, do, total, ["المدة واحدة للشريحتين. تكلفة الجذب بتتحسب مرة، فلو العميل كمّل بعد المدة ربحه هيزيد."])


# ---------- 06b ----------

def subs(v) -> Out:
    if v["renewed"] > v["due"]:
        raise Bad("اللي جددوا أكتر من المستحق تجديدهم.")
    m = v["price"] - v["serve"]
    lost = v["due"] - v["renewed"]
    net = v["fresh"] - lost
    first = v["fresh"] * m - v["spend"]
    total = first + v["renewed"] * (m - (v["keep"] or ZERO))
    head = f"العدد {'زاد' if net > 0 else 'قل' if net < 0 else 'ثابت'}{'' if not net else f' {f(abs(net))}'}، والدورة {'كسبت' if total > 0 else 'خسرت' if total < 0 else 'اتعادلت'}{'' if not total else ' ' + f(abs(total))}."
    out = [f"التجديد {pct(v['renewed'], v['due'])}، ومشي {f(lost)}." if v["due"] else "مفيش حد كان مستحق تجديد، فنسبة التجديد غير معرّفة."]
    if v["fresh"]:
        cac = v["spend"] / v["fresh"]
        out.append(f"تكلفة اكتساب العميل {f(cac)}، وأول دورة للجدد " + (f"كسبت {f(first)}." if first >= 0 else f"خسرت {f(-first)}."))
        if m > 0:
            out.append(f"العميل الجديد يرجّع تكلفته بعد {up(cac / m)} دورة." if cac else "الجدد من غير تكلفة جذب.")
    else:
        out.append("مفيش عملاء جدد، فتكلفة اكتساب العميل غير معرّفة" + (f"، والـ{f(v['spend'])} اتصرفت من غير نتيجة لحد دلوقتي." if v["spend"] else "."))
    if v["due"] and m > 0 and v["fresh"] and v["spend"]:
        out.append(f"كل عميل يجدد بدل ما يمشي يوفّر عليك جذب بديل بـ{f(v['spend'] / v['fresh'])}، فده أقصى تكلفة تدفعها عشان تحتفظ بيه.")
    if v["odue"] and v["oren"] is not None:
        if v["oren"] > v["odue"]:
            raise Bad("اللي جددوا في الدفعة الأقدم أكتر من المستحقين فيها.")
        if v["due"]:
            diff = v["renewed"] * 100 / v["due"] - v["oren"] * 100 / v["odue"]
            out.append(f"الدفعة الأقدم جددت {pct(v['oren'], v['odue'])}، الفرق {signed(diff)} نقطة.")
            if min(v["due"], v["odue"]) < 30:
                out.append("العدد أقل من 30 في دفعة، فالفرق ممكن يكون صدفة.")
    if net < 0:
        do = f"محتاج {f(-net)} تجديد كمان عشان العدد يثبت. كلّم اللي مشيوا واسأل عن سبب واحد، وصلّح أكتر سبب اتكرر."
    elif first < 0:
        do = "الجدد بيخسروا في أول دورة. اختبر قناة جذب أرخص، أو ركّز على التجديد شهر وقارن."
    else:
        do = "قارن تجديد دفعتين دخلوا من مصدرين مختلفين بعد نفس المدة، وزوّد المصدر اللي بيجدد أكتر."
    return Out(head, out, do, total, [] if v["keep"] is not None else ["تكلفة الاحتفاظ بالمجددين مش داخلة."])


# ---------- 07 ----------

GAPS = [("ar", -1, "فلوس عند العملاء", "اعمل كشف أعمار ديون، وابدأ بالمتأخر أكتر من 60 يوم."),
        ("stock", -1, "بضاعة في المخزن", "وقّف شراء الأصناف اللي ما اتحركتش 90 يوم، واعرض الراكد بباقات."),
        ("ap", 1, "سداد للموردين", "اتفق على أجل أطول مع أكبر مورد، وقِس أيام السداد الشهر الجاي."),
        ("capex", -1, "توسعات وأصول", "حدد الأصول اللي لسه ما اشتغلتش، وأجّل أي دفعة جديدة لحد ما تشتغل."),
        ("debt", 1, "سداد ديون", "اطلب جدولة تخلّي القسط أقل من الكاش اللي التشغيل بيطلعه."),
        ("draw", -1, "مسحوبات الملاك", "ثبّت مبلغ سحب شهري أقل من كاش التشغيل.")]


def gone(v) -> Out:
    base = v["net"] + v["dep"]
    parts = [(v[k] * s, name, tip) for k, s, name, tip in GAPS]
    want = base + sum((p[0] for p in parts), ZERO)
    real = v["end"] - v["start"]
    miss = real - want
    eaten = sorted((p for p in parts if p[0] < 0), key=lambda p: p[0])
    top = eaten[0] if eaten else None
    if abs(miss) > max([-top[0] if top else ZERO, D("0.005")]) and abs(miss) * 10 > max(abs(v["net"]), abs(real)):
        head = f"🔴 أكبر فرق مالوش تفسير في أرقامك: {f(abs(miss))}."
        do = "طابق كشف حساب البنك والخزنة مع المدفوعات بند بند. ده لازم يتفسر قبل أي قرار."
    elif top:
        head = f"💸 أكتر حاجة سحبت الكاش: {top[1]} ({f(-top[0])})."
        do = top[2]
    else:
        head = "🟢 مفيش بند سحب كاش في الفترة."
        do = "كرر نفس الحساب الشهر الجاي عشان تمسك أي بند أول ما يكبر."
    out = [f"الربح {f(v['net'])} زائد إهلاك مش بيخرج كاش {f(v['dep'])} = {f(base)}."]
    out += [f"• {n}: {signed(x)}" for x, n, _ in eaten]
    out += [f"• {({'ap': 'أجل زيادة من الموردين', 'debt': 'قروض جديدة'}.get(k) or n + ' قلّت')}: {signed(v[k] * s)}" for k, s, n, _ in GAPS if v[k] * s > 0]
    out.append(f"المفروض الكاش يتغير {signed(want)}، والفعلي {signed(real)}.")
    if miss:
        out.append(f"فرق من غير تفسير {signed(miss)}: بند ناقص، أو تاريخين مختلفين، أو رقم غلط.")
    return Out(head, out, do, real, ["الزيادة بالموجب والنقص بالسالب. لو حصيلة بيع أصول دخلت، اطرحها من التوسعات."])


# ---------- 08 ----------

def fx(v) -> Out:
    imp, fuel = v["usd"] * v["fx"], v["fuel"]
    before = v["rev"] - imp - fuel - v["local"]
    d1 = imp * v["up"] / 100
    d2 = fuel * v["fup"] / 100
    d3 = v["debt"] * v["rate"] / 100 / 12 if v["debt"] is not None and v["rate"] is not None else ZERO
    extra = d1 + d2 + d3
    after = before - extra
    out = [f"الدولار من {f(v['fx'])} لـ{f(v['fx'] * (1 + v['up'] / 100))}: الاستيراد يزيد {signed(d1)} في الشهر.",
           f"الوقود والنقل {signed(d2)}" + (f" • فوايد القرض {signed(d3)}." if v["debt"] is not None and v["rate"] is not None else "."),
           f"الربح من {f(before)} لـ{f(after)} في الشهر، والهامش من {pct(before, v['rev'])} لـ{pct(after, v['rev'])}."]
    cost = v["rev"] - before + extra
    keep = None
    if extra > 0:
        out.append(f"زيادة السعر اللي تحافظ على نفس مبلغ الربح: {pct(extra, v['rev'])}.")
        if 0 < before < v["rev"]:
            keep = cost / (1 - before / v["rev"]) / v["rev"] - 1
            out.append(f"زيادة السعر اللي تحافظ على نفس نسبة الهامش: {f(keep * 100)}٪.")
    if v["cycle"] is not None:
        need = d1 * v["cycle"]
        out.append(f"وعشان تشتري نفس البضاعة لدورة {f(v['cycle'])} شهر محتاج كاش زيادة {f(need)}." if need > 0 else "نفس البضاعة مش محتاجة كاش زيادة.")
    if extra > 0:
        head = (f"🔴 الربح يتحول لخسارة {f(-after)} في الشهر." if after < 0 <= before else f"🟠 الربح يقل {f(extra)} في الشهر." if before >= 0 else f"🔴 الخسارة تزيد {f(extra)} في الشهر.")
        if d1 >= d2 + d3:
            do = "اطلب عرض سعر من مورد محلي لأكبر صنف مستورد، وثبّت سعر الشحنة الجاية كتابةً قبل ما تلتزم مع عملائك."
        elif d2 >= d3:
            do = "اجمع طلبيات التوصيل يومين في الأسبوع شهر واحد، وقِس تكلفة النقل على كل 100 جنيه مبيعات."
        else:
            do = "احسب سداد جزء من القرض من الكاش الزيادة مقابل الفايدة الجديدة، وابدأ بأغلى تسهيل."
    else:
        head = "🟢 التغير ده مش بيقلل ربحك."
        do = "جرّب نفس الأرقام بزيادة 10٪ و20٪ في الدولار قبل ما تثبّت أسعارك."
    be = before * 100 / imp if imp > 0 and before > 0 else None
    if be is not None:
        out.append(f"الدولار لوحده يلغي ربحك لو زاد {f(be)}٪.")
    return Out(head, out, do, after, ["زيادة السعر محسوبة على مبيعات ثابتة. لو الطلب هيقل بعدها محتاج زيادة أكبر."])


# ---------- the list ----------

@dataclass(frozen=True)
class Tool:
    key: str
    name: str             # button
    ask: str              # the question it answers
    start: str            # what to have ready, in one line
    fields: tuple[Field, ...]
    run: object
    what: str             # name of the number scenarios move
    cases: tuple          # (name, {field: percent change})
    how: str


F_ = Field
TOOLS: dict[str, Tool] = {t.key: t for t in (
    Tool("cash", "💵 شركتي بتكسب؟", "شركتي بتكسب ولا بتسيّل رأس المال؟", "أرقام شهر واحد.", (
        F_("rev", "مبيعات الشهر", "m", "500000", pos=True), F_("cogs", "تكلفة البضاعة المباعة", "m", "320000"),
        F_("opex", "مصاريف التشغيل", "m", "120000", hint="مرتبات وإيجار ومصاريف، من غير إهلاك أو فوايد."),
        F_("coll", "اتحصّل فعلًا", "m", "410000", hint="الفلوس اللي دخلت من العملاء، مش الفواتير."),
        F_("paid", "اتدفع فعلًا", "m", "470000", hint="كل اللي خرج: موردين ومرتبات وإيجار وفوايد."),
        F_("cash", "الكاش الموجود", "m", "180000"),
        F_("dep", "الإهلاك", "m", "10000", need=False), F_("fin", "فوايد وضرايب", "m", "15000", need=False),
        F_("ar", "فلوسك عند العملاء", "m", "260000", need=False), F_("stock", "المخزون", "m", "300000", need=False),
        F_("dead", "منه راكد", "m", "80000", need=False), F_("ap", "عليك للموردين", "m", "150000", need=False)),
        cash, "صافي كاش الشهر", (("متشائم: التحصيل أقل 20٪", {"coll": -20}), ("متفائل: التحصيل أعلى 10٪ والمدفوع أقل 5٪", {"coll": 10, "paid": -5})),
        "مجمل الربح = المبيعات − تكلفة البضاعة.\nربح التشغيل = مجمل الربح − المصاريف − الإهلاك.\nصافي كاش الشهر = اللي اتحصّل − اللي اتدفع.\nأيام البقاء = الكاش ÷ السحب الشهري.\n"
        "التعادل = المصاريف الثابتة ÷ نسبة مجمل الربح، بفرض إن تكلفة البضاعة بتتغير مع المبيعات والباقي ثابت."),
    Tool("branch", "🏪 أفتح فرع؟", "أفتح فرع جديد؟", "تقدير شهري للفرع.", (
        F_("price", "سعر الوحدة", "m", "200", pos=True), F_("cost", "تكلفتها المتغيرة", "m", "120"), F_("fixed", "مصاريف الفرع الثابتة", "m", "40000"),
        F_("setup", "تكلفة التجهيز", "m", "240000"), F_("demand", "الطلب المتوقع في الشهر", "n", "700"), F_("cap", "أقصى طاقة في الشهر", "n", "750", pos=True),
        F_("lost", "طلبات هتتنقل من فرعك القديم ٪", "p", "20"),
        F_("ramp", "شهور لحد ما الطلب يكمل", "t", "3", need=False), F_("have", "تمويل متاح", "m", "300000", need=False)),
        branch, "فايض الفرع الشهري", (("متشائم: الطلب أقل 20٪ والتكلفة أعلى 5٪", {"demand": -20, "cost": 5}), ("متفائل: الطلب أعلى 15٪", {"demand": 15})),
        "مساهمة الوحدة = (السعر − التكلفة) × (1 − نسبة المنقول). الطلب المنقول بيفقد القديم نفس المساهمة.\nالتعادل = الثابت ÷ مساهمة الوحدة، لأعلى رقم صحيح.\nالاسترداد = التجهيز ÷ الفايض.\n"
        "التدرج: الطلب بيزيد بالتساوي كل شهر لحد المستوى المتوقع، والتمويل = أقصى عجز متراكم."),
    Tool("price", "🏷 سعر ولا خدمة؟", "أنافس بالسعر ولا بالخدمة؟", "سعرك وسعر منافس واحد على الأقل لنفس المنتج.", (
        F_("price", "سعرك", "m", "500", pos=True), F_("cost", "تكلفتك المتغيرة", "m", "350"), F_("units", "مبيعاتك بالوحدة", "n", "200", pos=True),
        F_("cap", "أقصى طاقتك", "n", "260", pos=True), F_("r1", "سعر منافس 1", "m", "450", pos=True),
        F_("r2", "سعر منافس 2", "m", "470", need=False, pos=True), F_("r3", "سعر منافس 3", "m", "430", need=False, pos=True)),
        price, "مساهمتك في الفترة", (("متشائم: المبيعات أقل 15٪", {"units": -15}), ("التكلفة أعلى 10٪", {"cost": 10}), ("خصم 5٪ من غير زيادة مبيعات", {"price": -5})),
        "هامش المساهمة = السعر − التكلفة المتغيرة.\nالمطلوب بعد الخصم = المساهمة الحالية ÷ الهامش الجديد.\nأقل سعر = التكلفة + (المساهمة الحالية ÷ أقصى طاقة)."),
    Tool("ads", "📣 الإعلان بيكسب؟", "الإعلان بيكسب فعلًا؟", "أرقام حملة واحدة بعد ما مدة الاسترجاع تخلص.", (
        F_("spend", "مصروف الإعلان", "m", "12000"), F_("orders", "إجمالي الطلبات", "n", "300"), F_("kept", "الناجح بعد المرتجعات", "n", "180"),
        F_("price", "سعر بيع الطلب", "m", "400", pos=True), F_("cost", "تكلفة الطلب الناجح", "m", "300", hint="البضاعة والتغليف والشحن والتحصيل."),
        F_("fail", "خسارة كل طلب فاشل", "m", "60", hint="شحن رايح جاي وتغليف وتلف."),
        F_("cancel", "منهم ملغي قبل الشحن", "n", "20", need=False), F_("ccost", "تكلفة الملغي الواحد", "m", "5", need=False),
        F_("fresh", "عملاء جدد من الناجحين", "n", "150", need=False), F_("repeat", "طلبات العميل على بعضها", "t", "1.8", need=False, hint="متوسط من بيانات عملاء قدام عندك. لو مش عندك، سيبها فاضية.")),
        ads, "نتيجة الحملة", (("متشائم: الناجح أقل 10٪", {"kept": -10}), ("الإعلان أغلى 20٪", {"spend": 20}), ("خسارة الفشل أقل 30٪", {"fail": -30})),
        "النتيجة = الناجح × (السعر − التكلفة) − خسارة الفاشل − الإعلان.\nROAS بعد المرتجعات = مبيعات الناجح ÷ الإعلان.\nCAC = الإعلان ÷ العملاء الجدد، ومايتحسبش لو العدد مش معروف أو صفر.\nقيمة العميل = هامش الطلب × عدد طلباته، ومحتاجة بيانات فعلية."),
    Tool("rescue", "🧮 أنقذ كام طلب؟", "أنقذ كام طلب عشان أغطي الخسارة؟", "نفس أرقام الحملة وتكلفة التدخل.", (
        F_("spend", "مصروف الإعلان", "m", "12000"), F_("orders", "إجمالي الطلبات", "n", "300"), F_("kept", "الناجح بعد المرتجعات", "n", "180"),
        F_("price", "سعر بيع الطلب", "m", "400", pos=True), F_("cost", "تكلفة الطلب الناجح", "m", "300"), F_("fail", "خسارة كل طلب فاشل", "m", "60"),
        F_("save", "طلبات هتنقذها", "n", "8"), F_("each", "تكلفة إنقاذ الطلب", "m", "0", hint="مكالمة أو شحن تاني أو خصم."),
        F_("plan", "مصاريف الخطة الثابتة", "m", "0", hint="بتتدفع مرة، حتى لو مفيش طلب اتنقذ."),
        F_("sunk", "فشل اتدفع ومش هيرجع ٪", "p", "0", hint="0 لو بتمنع الفشل قبل ما يحصل. 100 لو تكلفته اتدفعت خلاص.")),
        rescue, "النتيجة بعد التدخل", (("نص الإنقاذ بس نجح", {"save": -50}), ("الإنقاذ أعلى 25٪", {"save": 25}), ("تكلفة الإنقاذ الضعف", {"each": 100})),
        "الطلب المنقذ يضيف = هامشه + الفشل اللي وفّرته − تكلفة إنقاذه.\nالنتيجة = نتيجة الحملة − مصاريف الخطة + عدد المنقذ × إضافته.\nبنفرض إن الطلب المنقذ فضل بيع نهائي بنفس السعر والتكلفة."),
    Tool("plant", "🏭 أنتج إيه الأول؟", "المصنع ينتج إيه الأول؟", "منتجين والوقت المتاح على الماكينة الضيقة.", (
        F_("pa", "سعر أ", "m", "400", pos=True), F_("ca", "تكلفة أ المتغيرة", "m", "250"), F_("ma", "دقايق أ على الماكينة", "t", "30", pos=True), F_("qa", "طلب أ المؤكد", "n", "200"),
        F_("pb", "سعر ب", "m", "240", pos=True), F_("cb", "تكلفة ب المتغيرة", "m", "150"), F_("mb", "دقايق ب على الماكينة", "t", "10", pos=True), F_("qb", "طلب ب المؤكد", "n", "300"),
        F_("time", "الدقايق المتاحة", "t", "6000", pos=True),
        F_("sa", "هالك أ ٪", "p", "4", need=False), F_("sb", "هالك ب ٪", "p", "2", need=False), F_("stop", "دقايق توقف", "t", "600", need=False)),
        plant, "أفضل مساهمة", (("متشائم: الوقت أقل 15٪", {"time": -15}), ("الخامات أعلى 10٪", {"ca": 10, "cb": 10}), ("طلب ب أقل 30٪", {"qb": -30})),
        "مساهمة الوحدة السليمة = السعر − التكلفة ÷ (1 − الهالك).\nأولوية المنتج = مساهمته ÷ دقايقه الفعلية، مش سعره.\nالمزيج بيتجرب بالوحدة الصحيحة لحد أعلى مساهمة في الوقت المتاح."),
    Tool("client", "👥 العميل بيكسّبني؟", "العميل اللي بيشتري مني بيكسّبني؟", "متوسطات شريحتين في نفس المدة، من غير أسماء.", (
        F_("n1", "عدد الشريحة 1", "n", "120", pos=True), F_("o1", "طلبات العميل فيها", "t", "6"), F_("p1", "قيمة طلبه", "m", "500"), F_("c1", "تكلفة طلبه", "m", "380"),
        F_("s1", "خدمته في المدة", "m", "150", hint="مندوب وتوصيل ومتابعة ومرتجعات."), F_("a1", "تكلفة جذبه", "m", "200"),
        F_("n2", "عدد الشريحة 2", "n", "30", pos=True), F_("o2", "طلبات العميل في 2", "t", "3"), F_("p2", "قيمة طلبه في 2", "m", "2000"), F_("c2", "تكلفة طلبه في 2", "m", "1700"),
        F_("s2", "خدمته في 2", "m", "900"), F_("a2", "تكلفة جذبه في 2", "m", "350")),
        client, "ربح الشريحتين", (("متشائم: الطلبات أقل 20٪", {"o1": -20, "o2": -20}), ("الخدمة أعلى 25٪", {"s1": 25, "s2": 25}), ("الطلبات أعلى 15٪", {"o1": 15, "o2": 15})),
        "مساهمة العميل = (قيمة الطلب − تكلفته) × عدد طلباته − تكلفة خدمته.\nبعد الجذب = المساهمة − تكلفة جذبه مرة واحدة."),
    Tool("subs", "🔁 تجديد ولا جذب؟", "أركّز على التجديد ولا العملاء الجدد؟", "دورة اشتراك واحدة.", (
        F_("due", "مستحق تجديدهم", "n", "100"), F_("renewed", "جددوا", "n", "75"), F_("fresh", "عملاء جدد", "n", "20"), F_("spend", "تكلفة جذب الجدد كلهم", "m", "6000"),
        F_("price", "سعر الدورة", "m", "500", pos=True), F_("serve", "تكلفة خدمة العضو", "m", "150"),
        F_("keep", "تكلفة الاحتفاظ بالمجدد", "m", "20", need=False), F_("odue", "مستحقين في دفعة أقدم", "n", "90", need=False), F_("oren", "جددوا فيها", "n", "72", need=False)),
        subs, "نتيجة الدورة", (("متشائم: المجددين أقل 15٪", {"renewed": -15}), ("الجذب أغلى 25٪", {"spend": 25}), ("الجدد أكتر 20٪ بنفس المصروف", {"fresh": 20})),
        "التجديد = المجددين ÷ المستحقين.\nصافي العدد = الجدد − اللي مشيوا.\nنتيجة الدورة = الجدد × الهامش − الجذب + المجددين × (الهامش − تكلفة الاحتفاظ)."),
    Tool("gone", "🔎 فلوسي راحت فين؟", "الربح موجود، فلوسي راحت فين؟", "تغيّر الأرصدة بين تاريخين.", (
        F_("net", "صافي الربح", "s", "300000"), F_("dep", "الإهلاك", "m", "40000"), F_("ar", "زيادة فلوسك عند العملاء", "s", "180000", hint="بالسالب لو قلّت."),
        F_("stock", "زيادة المخزون", "s", "120000", hint="بالسالب لو قلّ."), F_("ap", "زيادة اللي عليك للموردين", "s", "30000", hint="بالسالب لو سددت أكتر."),
        F_("capex", "أصول وتوسعات اتدفعت", "s", "150000"), F_("debt", "قروض جديدة ناقص السداد", "s", "-50000"), F_("draw", "مسحوبات الملاك", "m", "60000"),
        F_("start", "الكاش أول المدة", "m", "400000"), F_("end", "الكاش آخر المدة", "m", "190000")),
        gone, "تغير الكاش", (),
        "التغير المتوقع = الربح + الإهلاك − زيادة العملاء − زيادة المخزون + زيادة الموردين − التوسعات + صافي القروض − المسحوبات.\nالفرق عن التغير الفعلي بيظهر لوحده ومابيتوزعش على البنود."),
    Tool("fx", "💱 لو الدولار زاد؟", "لو الدولار أو الفايدة أو الوقود اتغيروا؟", "أرقام شهر وتغيّر تختبره.", (
        F_("rev", "مبيعات الشهر", "m", "1000000", pos=True), F_("usd", "استيراد الشهر بالدولار", "m", "8000"), F_("fx", "سعر الدولار اللي بتحسب بيه", "m", "50", pos=True, hint="اكتبه إنت. ميكا مابتجيبوش هنا."),
        F_("local", "باقي التكاليف المحلية", "m", "400000"), F_("fuel", "وقود ونقل", "m", "60000"), F_("up", "تغير الدولار ٪", "x", "10"), F_("fup", "تغير الوقود والنقل ٪", "x", "15"),
        F_("debt", "قروض بفايدة متغيرة", "m", "600000", need=False), F_("rate", "تغير الفايدة بالنقطة", "x", "2", need=False), F_("cycle", "شهور دورة البضاعة", "t", "2", need=False)),
        fx, "الربح الشهري بعد التغير", (("المبيعات أقل 5٪ من غير رفع سعر", {"rev": -5}), ("التغير في الدولار الضعف", {"up": 100}), ("الاستيراد أقل 25٪ ببديل محلي بنفس التكلفة", {"usd": -25, "local": None})),
        "زيادة الاستيراد = الدولارات × السعر × نسبة التغير.\nالسعر اللي يحافظ على الهامش = التكلفة الجديدة ÷ (1 − الهامش القديم).\nالفايدة = القرض × التغير بالنقطة ÷ 12."),
)}


def check(tool: Tool, v: dict) -> dict:
    """Every field present and in range, or Bad with the field's own name."""
    out = {}
    for x in tool.fields:
        val = v.get(x.key)
        if val is None:
            if x.need:
                raise Bad(f"ناقص «{x.label}».")
            out[x.key] = None
            continue
        out[x.key] = ranged(x, D(val))
    return out


def ranged(x: Field, val: D) -> D:
    if not val.is_finite() or abs(val) > D("1e12"):
        raise Bad(f"«{x.label}» رقم كبير زيادة. اكتبه بالألف أو بالمليون في كل الخانات.")
    if x.kind == "x":
        if not -90 <= val <= 1000:
            raise Bad(f"«{x.label}» لازم يكون بين −90 و1000.")
    elif x.kind != "s" and val < 0:
        raise Bad(f"«{x.label}» ماينفعش يكون بالسالب.")
    if x.kind == "p" and val > 100:
        raise Bad(f"«{x.label}» نسبة من صفر لـ100.")
    if x.kind == "n" and val != val.to_integral_value():
        raise Bad(f"«{x.label}» عدد صحيح من غير كسور.")
    if x.key == "ramp" and (val > 60 or val != val.to_integral_value()):
        raise Bad(f"«{x.label}» عدد شهور صحيح لحد 60.")
    if x.pos and not val:
        raise Bad(f"«{x.label}» لازم يكون أكبر من صفر.")
    return val


def run(tool: Tool, v: dict) -> Out:
    return tool.run(check(tool, v))


def example(tool: Tool) -> dict:
    return {x.key: D(x.sample) for x in tool.fields}


def moved(tool: Tool, v: dict, change: dict) -> dict:
    """The same numbers with some of them changed by a percentage. Counts stay whole and never pass what holds them."""
    w = dict(v)
    for k, p in change.items():
        x = next(y for y in tool.fields if y.key == k)
        if p is None or w.get(k) is None:
            continue
        val = w[k] * (HUNDRED + p) / HUNDRED
        if x.kind == "n":
            val = D(int(val.to_integral_value()))
        w[k] = val
    if tool.key == "fx" and change.get("usd") and v.get("usd") is not None:      # a local substitute at the same cost today
        w["local"] = w["local"] + (v["usd"] - w["usd"]) * v["fx"]
    for a, b in (("kept", "orders"), ("renewed", "due"), ("units", "cap")):
        if w.get(a) is not None and w.get(b) is not None:
            w[a] = min(w[a], w[b])
    if "save" in w and w.get("save") is not None:
        w["save"] = min(w["save"], w["orders"] - w["kept"])
    if tool.key == "ads" and w.get("fresh") is not None:
        w["fresh"] = min(w["fresh"], w["kept"])
    return w


def scenarios(tool: Tool, v: dict) -> list[tuple[str, D | None]]:
    out = [("أرقامك دلوقتي", run(tool, v).metric)]
    for name, change in tool.cases:
        if all(v.get(k) in (None, ZERO) for k in change):
            continue                                       # changing a missing or zero number shows nothing
        try:
            out.append((name, run(tool, moved(tool, v, change)).metric))
        except Bad:
            continue
    return out


def levers(tool: Tool, v: dict, top: int = 3) -> list[tuple[str, D]]:
    """Which single number moves the result most when it gets 5% worse or better: (label, size of the move)."""
    base = run(tool, v).metric
    out = []
    if base is None or tool.key == "gone":
        return out
    for x in tool.fields:
        if v.get(x.key) in (None, ZERO) or x.kind in ("p", "x"):
            continue
        best = ZERO
        for p in (-5, 5):
            try:
                best = max(best, run(tool, moved(tool, v, {x.key: p})).metric - base)
            except Bad:
                continue
        if best > 0:
            out.append((x.label, best))
    return sorted(out, key=lambda r: -r[1])[:top]
