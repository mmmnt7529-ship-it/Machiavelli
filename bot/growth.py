"""Business scenarios, no persistent customer records. Values are estimates."""
from decimal import Decimal as D, ROUND_CEILING
from .deal_review import fmt as f

TOOLS = {
    "branch": ("🏪 أفتح فرع؟", "سعر الوحدة، تكلفتها المتغيرة، ثابت شهري، تجهيز، طلب شهري متوقع، أقصى طاقة شهرية، نسبة طلبات منقولة من فرعك القديم ٪",
               "200 120 40000 240000 700 750 20"),
    "price": ("🏷 أنافس بالسعر؟","سعرك شامل التوصيل، تكلفتك المتغيرة شاملة التوصيل، مبيعاتك بالوحدات، طاقتك لنفس الفترة، ثم ٣ أسعار نهائية لنفس السلة والمنطقة والتاريخ",
              "500 350 200 260 450 470 430"),
    "ads": ("📣 الإعلان بيكسب؟","الإنفاق الإعلاني، طلبات منسوبة للحملة، طلبات محتفظ بيها بعد المرتجعات، سعر الطلب، تكلفته المتغيرة، تكلفة الطلب الفاشل",
            "12000 300 180 400 300 60"),
    "plant": ("🏭 أولويّة الإنتاج","مساهمة الوحدة بعد المتغير، دقائق المورد المحدود، أقصى طلب مؤكد. كرر التلاتة للمنتج التاني ثم إجمالي الدقائق المتاحة",
              "150 30 200 90 10 300 6000"),
    "subs": ("🔁 تجديد ولا اكتساب؟","المستحق تجديدهم، المجددين، عملاء جدد، تكلفة جذب الجدد إجمالًا، قيمة الدورة، تكلفة الخدمة المتغيرة للعضو",
             "100 75 20 6000 500 150")
}
HOME = """<b>ميكا • نمو البيزنس</b>
اختار القرار اللي محتاج تاخده. كل أداة فيها مثال وطريقة تغيير الأرقام.
استخدم تقديرات مجمعة بنفس العملة والفترة، من غير بيانات شخصية أو أسرار. تليجرام بيحتفظ بالرسائل.
الدراسة أولية قبل التمويل والضرائب."""
def ceil(x):
    return int(x.to_integral_value(rounding=ROUND_CEILING))

def analyze(key, v):
    if any(x<0 for x in v):
        raise ValueError
    indices={"branch":[4,5],"price":[2,3],"ads":[1,2],"plant":[1,2,4,5,6],"subs":[0,1,2]}
    if any(v[i]!=int(v[i]) for i in indices[key]):
        raise ValueError
    if key=="branch":
        p,c,fixed,setup,q,cap,lost=v
        if lost>100 or not cap or not p:
            raise ValueError
        m=(p-c)*(1-lost/100)
        if m<=0:
            return "مفيش مساهمة إضافية موجبة. راجع تكلفة الوحدة ونسبة الطلبات اللي هتتنقل من فروعك."
        need=ceil(fixed/m)
        base=min(cap,q)*m-fixed
        stress=min(cap,q*D(".8"))*m-fixed
        goal=ceil((fixed+setup/24)/m)
        return "\n".join([f"تعادل التشغيل {need} وحدة شهريًا • الطاقة {cap}.",
            f"فائض التشغيل الشهري {f(base)} • لو الطلب قل 20٪ يبقى {f(stress)}.",
            (f"استرداد التجهيز البسيط {f(setup/base)} شهر." if base>0 else "مفيش فائض لاسترداد التجهيز."),
            f"لتغطية التجهيز خلال سنتين تحتاج {goal} وحدة شهريًا.",
            ("الطاقة أقل من المطلوب للسنتين. تفاوض على الثابت أو التكلفة قبل الالتزام." if goal>cap else
             f"اختبر الطلبات المدفوعة 14 يوم بنفس المنطقة وقارن مع {ceil(D(goal)*14/30)} طلب على أساس شهر 30 يوم."),
            "بنفرض إن الطلب المنقول بيفقد الفرع القديم نفس المساهمة، وثبات الطلب. أضف تكلفة المخزون والسيولة للدراسة الكاملة."])
    if key=="price":
        p,c,q,cap,*r=v
        if min(p,q,*r)<=0 or q>cap:
            raise ValueError
        rival=sorted(r)[1]
        head=f"وسيط ٣ عروض {f(rival)} • فرق سعرك {f((p/rival-1)*100)}٪."
        if p<=c:
            return head+" مساهمتك الحالية مش موجبة. راجع التكلفة قبل أي خصم."
        if rival<=c:
            return head+" مجاراة الوسيط هتلغي هامش الوحدة. اختبر باقة أصغر بنفس معيار المقارنة."
        need=ceil(q*(p-c)/(rival-c))
        return "\n".join([head,f"عشان تحافظ على نفس المساهمة عند الوسيط محتاج {need} وحدة بدل {q} • طاقتك {cap}.",
              ("حتى لو بعت بكل طاقتك في فجوة "+str(need-int(cap))+" وحدة. اختبر ميزة في الخدمة بدل الخصم." if need>cap else
               "اختبر السعرين على زيارات متقاربة وقارن المساهمة لكل 100 زيارة بعد المرتجعات."),
              "وثّق تاريخ وسعر ومصدر كل عرض. التلاتة عينة محدودة، والطلب الجديد مش مضمون."])
    if key=="ads":
        spend,n,ok,p,c,fail=v
        if ok>n or not p:
            raise ValueError
        m=p-c
        result=ok*m-(n-ok)*fail-spend
        if not n:
            return f"صفر طلبات • بعد الإعلان {f(result)} قبل الثوابت. تكلفة اكتساب الطلب غير معرّفة."
        if m<=0:
            return f"بعد الإعلان {f(result)} قبل الثوابت. هامش الطلب المحتفظ بيه مش موجب. راجع التكلفة قبل التوسع."
        need=ceil((spend+n*fail)/(m+fail))
        return "\n".join([f"بعد الإعلان والطلبات الفاشلة {f(result)} قبل الثوابت.",
            f"تعادل الحملة {need} طلب ناجح من {n}. كل فشل يتحول لبيع يضيف {f(m+fail)}.",
            "حتى نجاح كل الطلبات مش كفاية. راجع تكلفة الإعلان أو الهامش." if need>n else
            "قسّم أسباب الفشل أسبوع حسب القناة والمنطقة، وجرّب تأكيد العنوان على عينة. قارن المساهمة لكل طلب وارد."])
    if key=="plant":
        a,x,qa,b,y,qb,t=map(int,[v[0]*100,v[1],v[2],v[3]*100,v[4],v[5],v[6]])
        if min(x,y,t)<=0 or v[0]*100!=a or v[3]*100!=b or min(qa,t//x)>100000:
            raise ValueError
        score,i,j=max((a*i+b*min(qb,(t-i*x)//y),i,min(qb,(t-i*x)//y)) for i in range(min(qa,t//x)+1))
        return (f"مساهمة الدقيقة • أ {f(D(a)/100/x)}، ب {f(D(b)/100/y)}.\n"
                f"أفضل مزيج حسابي أ {i}، ب {j} • إجمالي المساهمة {f(D(score)/100)} • متبقي {t-i*x-j*y} دقيقة.\n"
                "قِس زمن التشغيل الفعلي شامل الهالك. النموذج لمورد واحد من غير حد أدنى للتعاقدات أو زمن تبديل.")
    n,r,new,spend,p,c=v
    if r>n:
        raise ValueError
    rate=f(100*r/n)+"٪" if n else "غير معرّف"
    cost=f(spend/new) if new else "غير معرّفة"
    return "\n".join([f"تكلفة اكتساب العميل {cost}.",f"التجديد {rate} • صافي تغير العدد {f(new+r-n)}.",
        f"مساهمة أول دورة للجدد بعد الاكتساب {f(new*(p-c)-spend)}.",
        f"مطلوب {max(0,n-r-new)} تجديد إضافي لتثبيت العدد بنفس الاكتساب.",
        "اسأل المنسحبين اختياريًا عن السبب. اختبر تحسين أول أسبوع وقارن تجديد دفعتين متساويتين في مدة الاشتراك."])

# Fixed demo buttons; the version where people change every number is bizcalc.rescue (/biz)
SCENARIOS={"rescue":0,"plus7":7,"plus8":8,"plus10":10}
RESCUE=("🧮 أنقذ كام طلب؟","iv:grow:rescue")

def page(arg=""):
    from .investor_desk import parse
    home=[("↩️ نمو البيزنس","iv:grow:home")]
    parts=arg.split()
    if not parts or parts==["home"]:
        items=[(v[0],"iv:grow:"+k) for k,v in TOOLS.items()]+[("🌐 تكلفة المنصة","iv:grow:store")]
        return HOME,[items[i:i+2] for i in range(0,len(items),2)]+[[RESCUE,("🔍 فحص شركة","iv:audit:home")]]
    if len(parts)==1 and parts[0] in SCENARIOS:
        spend,n,ok,p,c,fail=parse(TOOLS["ads"][2],6)
        k=SCENARIOS[parts[0]]
        base=ok*(p-c)-(n-ok)*fail-spend
        gain=p-c+fail
        return (f"<b>مثال افتراضي • حملة واحدة بالجنيه</b>\nإعلان {f(spend)} • نجح {ok} من {n} طلب. "
                f"سعر {p} وتكلفة {c} وفشل {fail}.\nقبل الثوابت {f(base)}. كل طلب تمنع فشله بيوفّر التكلفة وبيضيف الهامش، بإجمالي {gain} من غير تكلفة تدخل. "
                f"للتعادل محتاج {ceil(-base/gain)} طلب.\nلو أنقذت {k} النتيجة {f(base+k*gain)} جنيه.",
                [[(str(v),"iv:grow:"+s) for s,v in SCENARIOS.items()],home])
    if parts==["store"]:
        return ('<b>تكلفة منصة البيع</b>\nالمقارنة بين اشتراك شهري ثابت ورسم على كل طلب:\nعدد التعادل = الاشتراك الشهري ÷ رسم الطلب. فوق العدد ده الاشتراك أوفر في رسم المنصة بس.\n'
                'هات السعرين من موقع المنصة نفسها النهارده، وراجع هل الطلب الملغي محسوب. ميكا مش عارضة أسعار منصات لأنها ما اتأكدتش منها.',[home])
    key=parts[0]
    if key not in TOOLS:
        return "اكتب /grow لاختيار أداة.",[home]
    label,guide,sample=TOOLS[key]
    if len(parts)==1:
        return f"<b>{label}</b>\n{guide}\n\nانسخ وغيّر القيم من اليسار لليمين\n<code>/grow {key} {sample}</code>\nاستخدم بيانات مجمعة فقط.",[[("جرّب المثال","iv:grow:"+key+"Demo")],home]
    demo=parts[1:]==["demo"]
    try:
        result=analyze(key,parse(sample if demo else " ".join(parts[1:]),len(sample.split())))
    except ValueError:
        result="راجع العدد والترتيب. الكميات أعداد صحيحة والنسب من صفر لـ100. حد البحث لأ 100 ألف وحدة والتكلفة بمنزلتين في الإنتاج."
    return f"<b>{label}</b> • "+("مثال افتراضي" if demo else "تقدير على مدخلاتك")+"\n"+result,[[("🔢 غيّر الأرقام","iv:grow:"+key)]+([RESCUE] if demo and key=="ads" else []),home]
