"""Investor desk. Synthetic cases and stateless, local calculations only."""
from decimal import Decimal as D, localcontext
import re

from .deal_review import fmt, preview

HOME = """مكتب المستثمر | تجربة الإدارة
شركة بتكسب أكتر بس النقد بيقل. تبدأ منين قبل ما تتفاوض؟
اختار أداة، جرّب تغيير فرضية، أو افتح طريقة إدخال أرقام افتراضية.
كل الأمثلة تعليمية. استخدم أرقام افتراضية فقط، الرسائل بتفضل في تليجرام."""
LABELS = {"cash":"الأرباح راحت فين؟","peer":"قارن بمنافس","plan":"الإدارة وعدت بإيه؟",
          "deal":"فلوس الصفقة","terms":"شروط الخروج","pitch":"جودة المبيعات"}
HELP = {
    "cash":"/cash 1000 100 105 30 1400 145 65 100\nكل فترة بالترتيب: مبيعات، صافي ربح، صافي نقد التشغيل، إنفاق رأسمالي مدفوع موجب أو صفر. الأقدم ثم الأحدث.",
    "peer":"/peer 1400 145 65 100 900 81 135 45\nنفس ترتيب /cash للشركة أ ثم ب لنفس الفترة. قارن نفس النشاط والعملة والسياسات المحاسبية.",
    "plan":"/plan 1000 1200 1100 100 150 90\nالمبيعات ثم ربح التشغيل. لكل بند اكتب أساس المقارنة، هدف الإدارة الأصلي، الفعلي عند نهاية المهلة. استخدم نفس نطاق التجميع والفترة.",
}
CASES = {
    "cash":("1000 100 105 30 1400 145 65 100","1000 100 105 30 1400 145 105 100","تحصيل 40 إضافية بدون تغيير الربح"),
    "peer":("1400 145 65 100 900 81 135 45","1400 145 205 100 900 81 135 45","تحصيل 140 إضافية للشركة أ"),
    "plan":("1000 1200 1100 100 150 90","1000 1200 1200 100 150 90","المبيعات بلغت الهدف والربح ثابت"),
    "deal":("500 300 400 90 1000 15 400 20","500 300 400 90 1000 15 0 20","كل الشيك للشركة"),
    "terms":("1000 20 15 2000 6000 12000","1000 25 15 2000 6000 12000","الحصة العادية بقت 25٪"),
    "pitch":("1000 900 1400 840 60","1000 900 1400 1260 60","التحصيل الجديد بقى 1260"),
}
COMMANDS=frozenset('/'+k for k in LABELS) | {'/desk'}
ERR="راجع الخانات. مبالغ بنفس الوحدة من غير فاصل آلاف، والإنفاق الرأسمالي موجب أو صفر. ابعت الأمر لوحده عشان تشوف الترتيب."
NOTE="النقد الحر هنا = نقد التشغيل ناقص الإنفاق الرأسمالي المدفوع، قبل مراعاة باقي الالتزامات. المقارنة لشركات تشغيلية غير مالية."

def parse(arg, count):
    items=arg.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫−","0123456789.-")).split()
    if len(items)!=count or any(not re.fullmatch(r"-?[0-9]{1,15}(?:\.[0-9]{1,6})?", x) for x in items):
        raise ValueError
    return tuple(map(D,items))

def snapshot(row):
    sales,profit,cfo,capex=row
    if sales<=0 or capex<0:
        raise ValueError
    free=cfo-capex
    return dict(profit=profit,cfo=cfo,capex=capex,free=free,
                net_margin=profit*100/sales,free_margin=free*100/sales,
                conversion=cfo*100/profit if profit>0 else None)

def describe(name, r):
    rate=fmt(r['conversion'])+"٪" if r['conversion'] is not None else "غير معبّر لأن الربح صفر أو سالب"
    return (f"{name} • هامش الربح {fmt(r['net_margin'])}٪، هامش النقد الحر {fmt(r['free_margin'])}٪\n"
            f"نقد التشغيل ÷ صافي الربح {rate} • النقد الحر {fmt(r['free'])}")

def compare(v, peer):
    a,b=snapshot(v[:4]),snapshot(v[4:])
    if peer:
        profit=a["net_margin"]-b["net_margin"]
        free=a["free_margin"]-b["free_margin"]
        flip=profit*free<0
        gap=v[0]*b["free"]/v[4]-a["free"]
        tie=(f"عشان أ تعادل هامش النقد الحر للشركة ب، محتاجة {fmt(gap)} نقد تشغيل إضافي مع ثبات المبيعات والإنفاق وباقي البنود."
             if gap>0 else "أ محققة نفس هامش النقد الحر أو أعلى من ب.")
        return "\n".join([
            "ترتيب الشركتين اتقلب بين هامش الربح وهامش النقد الحر" if flip else "مقارنة على أساس كل 100 مبيعات",
            describe("أ",a),describe("ب",b),
            f"فرق أ ناقص ب بالنقط المئوية • هامش الربح {fmt(profit)}، هامش النقد الحر {fmt(free)}.",
            tie,
            "قبل الحكم: كام من الإنفاق الرأسمالي كان توسع اختياري وكام كان صيانة ضرورية؟",NOTE])
    changes={k:b[k]-a[k] for k in ("profit","free","cfo","capex")}
    headline="الربح زاد والنقد الحر قلّ" if changes["profit"]>0>changes["free"] else "حركة الربح والنقد"
    ask=("اطلب تفصيل حركة العملاء والمخزون والموردين، وإيه اللي اتدفع بعد الإقفال؟"
         if changes["cfo"]<0 else "اطلب جدول الإنفاق الرأسمالي وعائد التوسعات المتوقع وتوقيت التشغيل.")
    return "\n".join([headline,describe("قبل",a),describe("بعد",b),
        f"تغيّر الربح {fmt(changes['profit'])} • تغيّر النقد الحر {fmt(changes['free'])}",
        f"أثر حركة نقد التشغيل {fmt(changes['cfo'])} • أثر حركة الإنفاق {fmt(-changes['capex'])}",
        ask,NOTE])

def targets(v):
    base, goal, actual, p0, pg, pa = v
    if min(base,goal,actual)<=0:
        raise ValueError
    volume=(actual-goal)*pg/goal
    margin=pa-actual*pg/goal
    lines=["مراجعة هدف الإدارة • الفعلي ناقص المستهدف",
           f"فجوة المبيعات {fmt(actual-goal)} • فجوة ربح التشغيل {fmt(pa-pg)}",
           f"تغيّر عن فترة الأساس • المبيعات {fmt(actual-base)}، ربح التشغيل {fmt(pa-p0)}",
           f"هامش التشغيل المستهدف {fmt(pg*100/goal)}٪، الفعلي {fmt(pa*100/actual)}٪",
           f"أثر فرق المبيعات بهامش الخطة {fmt(volume)} • أثر فرق الهامش على المبيعات الفعلية {fmt(margin)}"]
    if margin<0:
        lines.append("اسأل الإدارة: كام من فرق الهامش سببه خصومات أو تكلفة أو مزيج المنتجات؟")
    elif actual<goal:
        lines.append("اسأل الإدارة: إيه اللي اتأجل من التعاقدات وإيه اللي اتلغى؟")
    else:
        lines.append("اسأل الإدارة: إيه البنود غير المتكررة اللي أثّرت على النتيجة؟")
    return "\n".join(lines+["التفصيل حسابي مع تقريب. راجع تاريخ الإفصاح الأصلي وأي تعديل للهدف قبل تقييم الإدارة."])

def report(key,arg):
    if key not in HELP:
        return preview('/'+key+' '+arg,True,True)
    if not arg:
        return HELP[key]
    try:
        with localcontext() as ctx:
            ctx.prec=48
            if key=="plan":
                return targets(parse(arg,6))
            return compare(parse(arg,8),key=="peer")
    except ValueError:
        return ERR

def view(key="desk",arg=""):
    if key=="desk":
        buttons=[(label,"iv:"+k+":base") for k,label in LABELS.items()]
        return HOME,[buttons[i:i+2] for i in range(0,len(buttons),2)]
    base,alt,change=CASES[key]
    demo=arg in ("demo","alt")
    value=(alt if arg=="alt" else base) if demo else arg
    title="مثال افتراضي" if demo else "محاكاة على مدخلاتك" if arg else "طريقة الاستخدام"
    if demo:
        title+=" • "+(change if arg=="alt" else "الحالة الأصلية")+"\n/"+key+" "+value
    text=title+"\n"+report(key,value)
    rows=[]
    if demo:
        rows.append([("ارجع للأصل" if arg=="alt" else change,"iv:"+key+(":base" if arg=="alt" else ":alt"))])
    else:
        rows.append([("جرّب المثال","iv:"+key+":base")])
    if arg:
        rows.append([("ترتيب الأرقام","iv:"+key+":help")])
    rows.append([("مكتب المستثمر","iv:desk:base")])
    return text,rows

def callback(data):
    fields=data.split(":")
    if len(fields)!=3 or fields[0]!="iv":
        return None
    _,key,action=fields
    if key=="desk" and action=="base":
        return view()
    if key not in CASES or action not in ("base","alt","help"):
        return None
    return view(key,{"base":"demo","alt":"alt","help":""}[action])
