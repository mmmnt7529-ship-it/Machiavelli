"""🔄 Reverse valuation (admin preview): what profit growth does today's price already assume? No target, no «cheap» or «dear».

Model: this year's EPS grows at g for YEARS, then at END forever; every pound of profit counts as cash for the owner, discounted at r. That flatters
a company that must reinvest, so the needed growth shown is the LOWEST one. Inputs: bot/fundcard.compute (price and profit agreed by two sources)."""
from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from .deal_review import fmt as f

YEARS = 5
END = 8.0                        # growth after that: an assumption (long-run inflation in Egypt)
RATES = (22.0, 26.0, 30.0)       # 26 = fundcard.REQ, the same assumption as the fair-value card


def worth(eps: float, g: float, r: float, years: int = YEARS, end: float = END) -> float:
    if r <= end:
        raise ValueError("discount rate must be above final growth")
    g, r, end, v, e = g / 100, r / 100, end / 100, 0.0, eps
    for t in range(1, years + 1):
        e *= 1 + g
        v += e / (1 + r) ** t
    return v + e * (1 + end) / (r - end) / (1 + r) ** years


def implied(price: float, eps: float, r: float, years: int = YEARS, end: float = END) -> float | None:
    """The yearly growth that makes worth() equal the price; None when nothing between −90% and 300% does."""
    if price <= 0 or eps <= 0:
        return None
    lo, hi = -90.0, 300.0
    if not worth(eps, lo, r, years, end) <= price <= worth(eps, hi, r, years, end):
        return None
    for _ in range(80):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if worth(eps, mid, r, years, end) < price else (lo, mid)
    return (lo + hi) / 2


def say(g: float | None) -> str:
    return "خارج المدى" if g is None else f"{g:+.1f}٪"


def page(sym: str, d: dict | None, why: str = "", now: datetime | None = None) -> str:
    now = now or datetime.now(ZoneInfo("Africa/Cairo"))
    if not d:
        return f"🔄 <b>{sym}</b>\n{why or 'البيانات مش متاحة.'}"
    if not d.get("eps"):
        return f"🔄 <b>{sym}</b>\nربح آخر 12 شهر مش متأكد من مصدرين، فمش هحسب النمو المطلوب."
    price, eps = d["price"], d["eps"]
    if eps <= 0:
        return f"🔄 <b>{sym}</b>\nالشركة خسرانة في آخر 12 شهر. الطريقة دي محتاجة ربح موجب."
    mid = implied(price, eps, RATES[1])
    live = d["date"] == now.strftime("%Y-%m-%d") and (now.hour, now.minute) < (15, 0)       # today's bar before the official close
    when = "آخر سعر ظهر النهارده، متأخر حوالي ربع ساعة ومش إغلاق" if live else f"إغلاق {d['date']}"
    out = [f"🔄 <b>{d.get('name') or sym}</b> ({sym}) • السعر بيفترض إيه؟", f"{when}: {f(price)} جنيه • ربح السهم آخر 12 شهر {f(eps)} • المكرر {f(price / eps)}", "",
           f"عشان السعر ده يتبرر بعائد مطلوب {RATES[1]:.0f}٪، ربح السهم لازم يتغير <b>{say(mid)} كل سنة لـ{YEARS} سنين</b>." if mid is not None else "مفيش نمو بين −90٪ و300٪ في السنة يبرر السعر بالافتراضات دي.", "",
           "<b>لو العائد المطلوب اتغير</b>"] + [f"• {r:.0f}٪: {say(implied(price, eps, r))} في السنة" for r in RATES] + ["", "<b>لو هامش الربح اتغير الأول والمبيعات ثابتة</b>"]
    out += [f"• الربح {n}: {say(implied(price, eps * k, RATES[1]))} في السنة" for n, k in (("أقل 20٪", .8), ("أعلى 20٪", 1.2))]
    if d.get("ni_g") is not None:
        out += ["", f"للمقارنة: صافي الربح اتغير {d['ni_g']:+.1f}٪ في آخر 12 شهر. سنة واحدة مش دليل على اللي جاي."]
    out += ["", f"الافتراضات بتاعتنا: نمو {END:.0f}٪ بعد السنة الخامسة، وكل الربح كاش للمساهم. الشركة اللي بتعيد استثمار ربحها محتاجة نمو أعلى من ده.",
            "المصدر: TradingView وYahoo Finance، صافي الربح متطابق في الاتنين، والسعر من TradingView ومتطابق مع إغلاقات Yahoo الأخيرة.", "<i>حساب على افتراضات، مش سعر مستهدف ولا توصية.</i>"]
    return "\n".join(out)
