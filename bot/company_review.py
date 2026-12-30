"""Manually verified release snapshots. No live feed or automated credit decisions."""
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal as D
from .datum import SCOPES, STATUS, Datum
from .deal_review import fmt

PDF = "https://irfiles.technologyverse.com/efid/Edita-3Q2026-Earnings-Release-E-v2.pdf#page=10"
RELEASE = ("https://edita.com.eg/edita-achieves-its-highest-ever-quarterly-revenues-of-egp-7-3-"
           "billion-in-3q2026-up-32-9-y-o-y-while-net-profit-increases-41-5-y-o-y-to-egp-938-1-million/")

@dataclass(frozen=True)
class Position:
    date: str
    cash: D
    debt: D
    stock: D
    receivable: D
    reported_net_cash: D  # negative for net debt

    def checked(self):
        net = self.cash - self.debt
        if min(self.cash,self.debt,self.stock,self.receivable) < 0:
            raise ValueError("negative balance")
        if abs(net-self.reported_net_cash)>D("0.15") or net*self.reported_net_cash<0:
            raise ValueError("check cash, borrowings and sign against original page")
        return net

def bridge(old,new):
    if old.date >= new.date:
        raise ValueError("period order")
    n0,n1 = old.checked(),new.checked()
    return dict(before=n0,after=n1,change=n1-n0,cash=new.cash-old.cash,
                debt=new.debt-old.debt,stock=new.stock-old.stock,
                receivable=new.receivable-old.receivable)

def unit_growth(value_growth,volume_growth):
    if volume_growth <= -100 or value_growth < -100:
        raise ValueError("no valid volume base")
    return (D(value_growth)-D(volume_growth))*100/(100+D(volume_growth))

# EGP million. Overdraft is not added to total debt a second time.
DEC = Position("2025-12-31",*map(D,"4741.1 4474.6 2315.1 243.5 266.5".split()))
SEP = Position("2026-09-30",*map(D,"5890.0 5904.7 3164.0 519.2 -14.7".split()))
# Quarterly year-on-year growth, followed by old/new gross and net margins.
Q3 = tuple(map(D,"32.9 20.2 18.5 35.0 32.9 12.1 12.9".split()))
# Every figure above with its contract, read on 2026-12-30 in the company's report itself (page 10 for balances, pages 1–2 for growth and margins).
def data() -> list[Datum]:
    out = []
    for name, end in (("cash", None), ("debt", None), ("stock", None), ("receivable", None)):
        for p in (DEC, SEP):
            out.append(Datum(name, getattr(p, name), "تقرير نتائج إيديتا للربع الثالث 2026", PDF, "2026-11-15", "2026-12-30", None, p.date, "EGP", "million",
                             "consolidated", "as reported (IFRS, unaudited)", "primary"))
    names = ("sales_growth", "tons_growth", "packs_growth")
    for name, v in zip(names, Q3):
        out.append(Datum(name, v, "بيان نتائج إيديتا للربع الثالث 2026", PDF.split("#")[0] + "#page=1", "2026-11-15", "2026-12-30", "2026-07-01", "2026-09-30", None, "percent",
                         "consolidated", "as reported, year on year", "primary", "quarter"))
    return out


TABS = {"debt":"🏦 الكاش والدين","working":"🧾 العملاء والمخزون",
        "volume":"📦 سر نمو المبيعات","margin":"🔎 هامش الربح"}

def page(tab):
    if tab not in TABS:
        return None
    rows = [[(("✓ " if key==tab else "")+TABS[key],"iv:efid:"+key) for key in pair]
            for pair in (("debt","working"),("volume","margin"))]
    rows.append([("🏠 مكتب المستثمر","iv:desk:base")])
    header = "🏭 <b>إيديتا • EFID</b>  |  إفصاح 15 نوفمبر 2026\nقراءة تاريخية لنتائج الإدارة غير المدققة • مليون جنيه\n"
    if tab in ("debt","working"):
        try:
            b = bridge(DEC,SEP)
        except ValueError:
            return header+"توقّف العرض لمراجعة تطابق الأرصدة مع المصدر.",rows
        header += "31 ديسمبر 2025 ← 30 سبتمبر 2026\n"
        url,source = PDF,"راجع صفحة 10 من تقرير الشركة"
        if tab=="debt":
            body = [
                f"<b>الكاش زاد {fmt(b['cash'])}، والقروض زادت {fmt(b['debt'])}.</b>",
                f"النقد والبنوك من {fmt(DEC.cash)} إلى {fmt(SEP.cash)}.",
                f"إجمالي القروض من {fmt(DEC.debt)} إلى {fmt(SEP.debt)}.",
                f"صافي النقد اتحرك من فائض {fmt(b['before'])} لدين {fmt(-b['after'])}. الفرق {fmt(b['change'])}.",
                "الحساب = النقد والبنوك ناقص إجمالي القروض. السحب على المكشوف ما اتضافش تاني.",
                "اسأل الإدارة عن آجال القروض وتكلفتها والجزء المتاح فعلًا من النقد. الرصيد وحده ما يحددش قدرة السداد."
            ]
        else:
            body = [
                f"<b>العملاء وأوراق القبض من {fmt(DEC.receivable)} إلى {fmt(SEP.receivable)}.</b>",
                f"زيادة {fmt(b['receivable'])}، حوالي {fmt(100*b['receivable']/DEC.receivable)}٪.",
                f"المخزون من {fmt(DEC.stock)} إلى {fmt(SEP.stock)}.",
                f"مجموع الزيادتين {fmt(b['stock']+b['receivable'])}. حساب صافي رأس المال العامل محتاج أرصدة الموردين وباقي البنود.",
                "الأرصدة في موسمين مختلفين. التحصيل الفعلي غير محسوب. اطلب أعمار الديون ورصيد سبتمبر السابق والمتحصلات بعد الإقفال قبل الحكم."
            ]
    else:
        header += "الربع الثالث 2026 مقابل نفس الربع 2025\n"
        url,source = RELEASE,"بيان النتائج على موقع إيديتا"
        sales,tons,packs,g0,g1,n0,n1=Q3
        if tab=="volume":
            body = [
                f"<b>الإيراد زاد {sales}٪. الأطنان زادت {tons}٪ والعبوات {packs}٪.</b>",
                f"متوسط الإيراد للطن زاد تقريبًا {fmt(unit_growth(sales,tons))}٪، وللعبوة {fmt(unit_growth(sales,packs))}٪.",
                f"متوسط وزن العبوة المباعة زاد حوالي {fmt(unit_growth(tons,packs))}٪.",
                "بنقسم معامل نمو الإيراد على معامل نمو الكمية ونطرح واحد. النتيجة تشمل مزيج المنتجات والأسواق.",
                "اسأل عن تغيّر سعر نفس المنتج بنفس الوزن في نفس السوق لعزل أثر التسعير."
            ]
        else:
            body = [
                f"<b>هامش مجمل الربح من {g0}٪ إلى {g1}٪، وصافي الربح من {n0}٪ إلى {n1}٪.</b>",
                f"التغير بالنقط المئوية • مجمل {fmt(g1-g0)}، صافي +{fmt(n1-n0)}.",
                f"الفارق بين الهامشين ضاق {fmt((g0-n0)-(g1-n1))} نقطة. ده صافي أثر كل البنود بين مجمل وصافي الربح.",
                "اسأل عن مساهمة مصاريف التشغيل والتمويل والضرائب والبنود الاستثنائية. الأرقام دي لوحدها ما تحددش السبب."
            ]
    d = next(x for x in data() if x.name == ("sales_growth" if tab in ("volume", "margin") else "cash"))
    old = d.freshness_status(datetime.now(timezone.utc).strftime("%Y-%m-%d")) == "stale"
    body.append(f"الأرقام: {STATUS[d.verification_status]} يوم {d.retrieved_at}. القوائم {SCOPES[d.consolidation_scope]}، والنشر {d.published_at}."
                + (" في نتايج أحدث غالبًا نزلت بعدها، راجعها الأول." if old else ""))
    return header+"\n"+"\n\n".join(body)+f'\n\n<a href="{url}">{source}</a>',rows
