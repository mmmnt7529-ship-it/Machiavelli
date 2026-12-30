"""Private admin preview. No network, storage, model calls, or real company data."""
from decimal import Decimal as D, localcontext
import re

HELP = """معمل الصفقات • تجربة الإدارة
استخدم أرقام افتراضية فقط، الرسالة بتفضل في تليجرام. كل المبالغ بنفس الوحدة.
 /pitch demo • اختبر جودة المبيعات
 /deal demo
 /deal 500 300 400 90 1000 15 400 20
بالترتيب: النقد المتاح، تحصيل شهر، مدفوعات شهر، تحصيل أكبر عميل ضمن الإجمالي، إجمالي الشيك، نسبة المستثمر بعد الصفقة، نصيب البائع من الشيك، تخفيف نسبي لاحق بالمئة.
 /terms demo
 /terms 1000 20 15 2000 6000 12000
الاستثمار، حصة عادية، حصة بديلة بأولوية، ثم قيم الخروج الصافية بعد الديون. اكتب النسبة 15 من غير علامة."""
ERROR = "راجع عدد الخانات والنسب. اكتب كل مبلغ موجب أو صفر من غير فواصل آلاف. ابعت الأمر لوحده للمثال."

def read(arg):
    tokens = arg.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫", "0123456789.")).split()
    if len(tokens)>10 or any(not re.fullmatch(r"[0-9]{1,15}(?:\.[0-9]{1,6})?", t) for t in tokens):
        raise ValueError
    return list(map(D,tokens))

def fmt(v):
    if 0 < abs(v) < D("0.005"):
        return f"{v:.3E}"
    return f"{v:,.2f}".rstrip("0").rstrip(".")

def months(cash,burn):
    return fmt(cash/burn)+" شهر" if burn>0 else "مفيش استنزاف بالفرض ده"

def deal(values):
    cash, inflow, spend, client, check, pct, secondary, dilution = values
    if client>inflow or not check or secondary>check or not 0<pct<100 or dilution>=100:
        raise ValueError
    primary = check-secondary
    post = check*100/pct
    burn = spend-inflow
    stress = burn+client
    gap = max(D(0),stress*12-cash-primary)
    text = [
        "الشيك رايح لمين؟",
        f"للشركة {fmt(primary)} • للبائع {fmt(secondary)}",
        f"تقييم ضمني قبل ضخ النقد {fmt(post-primary)} وبعده {fmt(post)}، بافتراض نفس سعر السهم للجزأين.",
        f"بعد التخفيف حصتك {fmt(pct*(100-dilution)/100)}٪ لو ما شاركتش تاني.",
        "النقد يكفي قد إيه؟",
        f"قبل الصفقة {months(cash,burn)} • بعدها {months(cash+primary,burn)}",
        f"لو أكبر عميل وقف الدفع بعد الصفقة {months(cash+primary,stress)}",
        f"لو الشيك كله دخل الشركة مع نفس الصدمة {months(cash+check,stress)}",
        f"فجوة تمويل سنة مع الصدمة في العرض الحالي {fmt(gap)}",
    ]
    if gap and secondary:
        text.append(f"لو حوّلنا {fmt(min(gap,secondary))} من حصة البائع لضخ جديد يتبقى عجز {fmt(max(D(0),gap-secondary))}.")
    text += ["بافتراض ثبات باقي التحصيل والمدفوعات وبدون رسوم أو تمويل لاحق.",
             "سؤال الاجتماع: عقد أكبر عميل يسمح له يوقف الدفع إمتى؟ طابق التحصيل مع كشف الحساب."]
    return "\n".join(text)

def terms(values):
    check,ordinary,pref,*exits = values
    if not exits or not check or not 0<pref<ordinary<100:
        return "اكتب حصة عادية أكبر من الحصة ذات الأولوية، ومبلغ استثمار موجب وقيمة خروج واحدة على الأقل."
    lines = ["مقارنة نفس الشيك بعرضين بديلين",
             f"العادي {fmt(ordinary)}٪ • البديل {fmt(pref)}٪ بأولوية استرداد مرة واحدة غير مشاركة.",
             "المستثمر في البديل بياخد الأكبر من استرداد أصل الشيك المتاح أو تحويل حصته لعادية. مفيش جمع بينهم.",
             f"العادي يتفوّق فوق خروج صافي {fmt(check*100/ordinary)} تقريبًا."]
    for x in exits:
        a=x*ordinary/100
        b=max(min(x,check),x*pref/100)
        lines.append(f"خروج {fmt(x)} ← للمستثمر عادي {fmt(a)} أو أولوية {fmt(b)}. للباقيين {fmt(x-a)} أو {fmt(x-b)} بنفس الترتيب.")
    return "\n".join(lines+["مثال مبسط بدون أولوية أخرى أو رسوم إضافية أو تخفيف. راجع نص توزيع العائد الفعلي في العقد."])

def preview(text, private, admin):
    parts=(text or "").split(maxsplit=1)
    if not parts or parts[0].lower() not in ("/deal","/terms","/pitch"):
        return None
    if not private or not admin:
        return ""
    if parts[0].lower()=="/pitch":
        return pitch(parts[1].strip().lower() if len(parts)>1 else "")
    if len(parts)==1:
        return HELP
    first=parts[0].lower()=="/deal"
    demo=parts[1].strip().lower()=="demo"
    arg=("500 300 400 90 1000 15 400 20" if first else "1000 20 15 2000 6000 12000") if demo else parts[1]
    try:
        with localcontext() as ctx:
            ctx.prec=45
            return "محاكاة افتراضية • بنفس وحدة المدخلات\n"+(deal if first else terms)(read(arg))
    except ValueError:
        return ERROR


def pitch(arg):
    """Compare cash collected from two invoice cohorts at identical ages."""
    if not arg:
        return ("جودة المبيعات • محاكاة بالأرقام الافتراضية فقط\n"
                "/pitch 1000 900 1400 840 60\n"
                "قيمة فواتير الدفعة القديمة، المحصّل منها، قيمة فواتير الدفعة الجديدة، المحصّل منها، عمر كل دفعة بالأيام وقت القياس. "
                "نفس العملة ونفس شروط الائتمان وبدون تحصيل من فترات تانية.")
    try:
        old, a, new, b, age = read("1000 900 1400 840 60" if arg=="demo" else arg)
        if not old or not new or a>old or b>new or age<1 or age>3650 or age!=int(age):
            return ERROR
    except ValueError:
        return ERROR
    delta = new*a/old-b
    change = fmt((b-a)*100/a)+"٪" if a else "غير قابل للحساب من أساس صفر"
    gap = ("نقص عن المعدل السابق " if delta>0 else "زيادة عن المعدل السابق ") + fmt(abs(delta)) if delta else "التحصيل بنفس المعدل"
    return (f"جودة المبيعات • افتراضي بعد {int(age)} يوم لكل دفعة\n"
            f"تغير الفواتير {fmt((new-old)*100/old)}٪ • تغير التحصيل {change}\n"
            f"نسبة التحصيل من {fmt(a*100/old)}٪ إلى {fmt(b*100/new)}٪\n"
            f"{gap} بنفس وحدة الإدخال. الباقي على الدفعة الجديدة {fmt(new-b)}.\n"
            "فرق التوقيت وحده ما يثبتش تعثر. اطلب كشف أعمار الديون وقارن مواعيد الاستحقاق والمرتجعات.")
