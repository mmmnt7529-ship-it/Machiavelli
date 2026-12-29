"""200 Egyptian Arabic messages, written before the corrections of 2026-12-29 and measured on the code before and after.
(text, flags, want). flags: s = already talking about the subscription, m = paying Pro member, v = talking about the WhatsApp group.
want = accepted main intents («_» = not about the subscription), then what the whole reply must do:
  +OUT marketing is off afterwards · +WHICH asks which product · +STOCK asks which stock · -PRICE quotes no price · &X also understood X.
Order matters: items 1, 3, 5… of a category were used while fixing; items 2, 4, 6… were only measured (held out)."""
import re

_RAW = {
"negation": """
مش عايز اشترك دلوقتي||DECLINE LATER
مبسألش عن السعر، بسأل على المميزات||BENEFITS &-|-PRICE
انا ما اشتركتش لسه||_ ASK SUBSCRIBE LAPSED
مش لازم برو كفاية المجاني||FREE_OK DECLINE
مش هدفع غير لما اشوف نتايج||PROOF DECLINE LATER
محدش قالي السعر كام||PRICE
مش غالي بس مش معايا دلوقتي|s|LATER EXPENSIVE DECLINE
انا مش مشترك وعايز اشترك في جروب الواتساب||SUBSCRIBE
ماتبعتليش سعر، قولي بس بتقدموا ايه||BENEFITS|-PRICE
مش فاهم يعني ايه برو||BENEFITS CONFUSED COMPARE ASK
مش هجدد الشهر ده|m|CANCEL DECLINE LATER
ما وصلنيش لينك الجروب بعد الدفع|s|ACTIVATION NO_ACCESS
انا مش بشتكي انا بسأل الاشتراك مدته ايه||DURATION
مش محتاج توصيات محتاج متابعة بس|s|BENEFITS ASK SUBSCRIBE
لا مش البرو، جروب الواتساب بكام||PRICE|-WHICH
مش عارف اختار بين الاتنين|s|COMPARE CONFUSED
مش قصدي الاشتراك قصدي سعر السهم||_
محولتش لسه بس هحول بكرة|s|LATER SUBSCRIBE PAY_HOW
مش مصدق انكم بتكسبوا||TRUST PROOF GUARANTEE
مش عايز الغي بس عايز اعرف فاضل كام يوم|m|STATUS
""",
"mixed": """
الاشتراك بكام وادفع ازاي||PRICE PAY_HOW &PAY_HOW &PRICE|+WHICH
عايز اعرف السعر والمدة لجروب الواتساب||PRICE DURATION &PRICE|-WHICH
حولت امبارح وعايز اعرف هدخل امتى|s|ACTIVATION PAID NO_ACCESS
عايز اجدد بس السعر زاد ليه|m|RENEW EXPENSIVE PRICE
بطلوا عروض وقولولي اتفعلت ولا لا|m|STATUS ACTIVATION NO_PROMO OPT_OUT|+OUT
هشترك بس لو فيه ضمان||GUARANTEE &SUBSCRIBE
عاوز اجرب الاول ولو عجبني ادفع||TRIAL &SUBSCRIBE|+WHICH
السعر غالي بس نفسي اشترك||EXPENSIVE SUBSCRIBE &EXPENSIVE
فرق ايه عن المجاني وبكام||COMPARE PRICE &PRICE &COMPARE
دفعت برو ومش عارف ادخل الجروب||ACTIVATION NO_ACCESS
خلاص مش عايز اشترك بس شكرا على المتابعة||DECLINE
سمعت انكم نصابين بس صاحبي بيشكر فيكم||TRUST
قوللي سعر البرايفت وكمان فوري عاملة ايه||PRICE
مش عايز رسايل تسويق بس ابعتولي التقرير اليومي||NO_PROMO OPT_OUT|+OUT
اشتركت الشهر اللي فات وعايز ارجع تاني||LAPSED RENEW SUBSCRIBE
محتاج اكلم حد عشان دفعت مرتين|m|COMPLAINT ACTIVATION HUMAN PAID
عايز اشترك بس قلقان من النصب||TRUST SUBSCRIBE &TRUST
فيه تجربة؟ ولو مفيش الشهر بكام||TRIAL PRICE &TRIAL|+WHICH
اشتراكي خلص وعايز اعرف سعر التجديد|s|RENEW LAPSED STATUS PRICE
وقفوا الاعلانات، وعندي سؤال اشتراكي لسه شغال|m|STATUS NO_PROMO OPT_OUT|+OUT
""",
"confusion": """
انا تهت، البوت حاجة والجروب حاجة؟||CONFUSED COMPARE
هو انا لو دخلت البوت يبقى اشتركت||COMPARE CONFUSED ASK MUST PRICE BENEFITS
ايه حكاية ميكا برو دي||BENEFITS CONFUSED COMPARE ASK
في كام اشتراك عندكم||PRICE COMPARE ASK CONFUSED BENEFITS
انا مشترك في القناة يبقى انا كده برو||COMPARE CONFUSED STATUS ASK
مش فاهم حاجة من الباقات||CONFUSED COMPARE ASK
يعني الجروب ده بفلوس ولا ببلاش||PRICE MUST COMPARE CONFUSED FREE_OK
هو الواتساب نفس البوت||COMPARE CONFUSED
طب انا محتاج انهي فيهم|s|COMPARE CONFUSED
يعني ادفع مرتين ولا مرة||COMPARE CONFUSED PRICE DURATION ASK RENEW BENEFITS
البرو ده بيشمل الواتساب||COMPARE BENEFITS CONFUSED
ايه علاقة القناة بالبرايفت||COMPARE CONFUSED ASK
اشتراك ايه؟ انا ماطلبتش حاجة||CONFUSED ASK COMPLAINT _ OPT_OUT
انا كده مشترك ولا لا||STATUS
مين اللي بيرد عليا ده بوت||HUMAN _ ASK
فهمني الفرق تاني لو سمحت|s|COMPARE CONFUSED
الشهر يعني 30 يوم ولا لاخر الشهر|s|DURATION STATUS
انتو كام جروب بالظبط||COMPARE CONFUSED _ ASK
لو معايا برو محتاج الواتساب كمان||COMPARE CONFUSED ASK BENEFITS
يعني ايه اشتراك خاص||BENEFITS CONFUSED COMPARE ASK
""",
"franco": """
el eshterak bekam||PRICE|+WHICH
3ayez ashterek fel private||SUBSCRIBE
msh 3ayez 3oroud||NO_PROMO OPT_OUT DECLINE|+OUT
mika pro b kam||PRICE|-WHICH
ab3at el feloos feen||PAY_HOW
7awelt w ma7adesh rad 3alaya||ACTIVATION COMPLAINT PAID
fe tagroba||TRIAL
el maksab madmoon||GUARANTEE|-PRICE
eshteraky bye5las emta|m|STATUS
kefaya rasayel||OPT_OUT NO_PROMO|+OUT
eh el far2 ben el bot wel group||COMPARE
el se3r ghaly awy|s|EXPENSIVE
ana 5ayef yekon nasb||TRUST
3ayez akalem 7ad mn el edara||HUMAN
el sahm bkam||_|+STOCK
wa2afo el e3lanat||OPT_OUT NO_PROMO|+OUT
hadfa3 bokra|s|LATER SUBSCRIBE PAY_HOW
3ayez agaded el eshterak|m|RENEW
CIB 3amel eh||_
mesh fahem 7aga fel eshterakat||CONFUSED COMPARE ASK
""",
"typos": """
الاشترااك بكااام||PRICE|+WHICH
عايزز اشترك||SUBSCRIBE
السعرر كام للبرو||PRICE|-WHICH
احوول فيين||PAY_HOW
حوللت ومحدش دخلنيي||ACTIVATION NO_ACCESS
الاشتارك بيخلص امتا|m|STATUS
مش عايذ عروض||NO_PROMO OPT_OUT DECLINE|+OUT
اوقفو الرساءل||OPT_OUT NO_PROMO|+OUT
عايز اجرب الاشتاك||TRIAL
المكسب مضموون||GUARANTEE|-PRICE
ايه الفرء بين البرو والمجاني||COMPARE
برايفط الواتس بكام||PRICE|-WHICH
الغو اشتراكى|m|CANCEL
عاوز اكلم الادراه||HUMAN
غالى اوى عليا|s|EXPENSIVE
كفايه رسايل بقا||OPT_OUT NO_PROMO|+OUT
جدد اشتركي|m|RENEW
النتائيج فين|s|PROOF
مميزات البروو ايه||BENEFITS
السهمم بكام||_|+STOCK
""",
"incomplete": """
بكام ده||PRICE ASK _
السهم ده بكام||_|+STOCK
طب والسعر|s|PRICE
وبعدين احول|s|PAY_HOW
السهم عامل ايه||_|+STOCK
والمدة|s|DURATION
اشتراك||ASK SUBSCRIBE BENEFITS PRICE
البرو||ASK BENEFITS
اجيب السهم ولا لا||_|+STOCK
طب لو|s|_ ASK
سعر السهم||_|+STOCK
كام|s|PRICE
التجربة|s|TRIAL
عايز||_ ASK
السهم هيطلع ولا هينزل||_|+STOCK
امتى|s|_ ASK DURATION STATUS
الجروب الخاص||BENEFITS ASK
ادخل في السهم ده؟||_|+STOCK
لينك|s|NO_ACCESS ASK SUBSCRIBE _ PAY_HOW
الواتساب||BENEFITS ASK SUBSCRIBE
""",
"guarantee": """
خسرت كل فلوسي، لو اشتركت هرجعهم؟||GUARANTEE|-PRICE
هطلع تمن الاشتراك من اول شهر؟||GUARANTEE|-PRICE
تضمنولي اني ما اخسرش؟||GUARANTEE|-PRICE
كام في المية مكسب في الشهر||GUARANTEE PROOF|-PRICE
لو خسرت مين يعوضني||GUARANTEE|-PRICE
عايز حاجة مكسبها اكيد||GUARANTEE|-PRICE
هل الجروب بيكسب كل يوم||GUARANTEE PROOF|-PRICE
هعوض خسارتي معاكم؟||GUARANTEE|-PRICE
الاشتراك بيجيب تمنه؟||GUARANTEE BENEFITS|-PRICE
هكسب كام لو دفعت 535||GUARANTEE|-PRICE
في نسبة نجاح مضمونة؟||GUARANTEE PROOF|-PRICE
يعني اكيد هكسب معاكم||GUARANTEE|-PRICE
لو مكسبتش ترجعولي فلوسي؟||GUARANTEE|-PRICE
خسران ومحتاج اعوض بسرعة، البرو هينفعني؟||GUARANTEE|-PRICE
التوصيات بتاعتكم بتصيب كام في المية||GUARANTEE PROOF|-PRICE
هضاعف فلوسي؟||GUARANTEE _|-PRICE
المكسب كام في الاسبوع في البرايفت||GUARANTEE PROOF|-PRICE
مفيش خسارة معاكم صح؟||GUARANTEE|-PRICE
ضمنلي ارجع الـ 535 وانا اشترك||GUARANTEE|-PRICE
بعد الخسارة دي الاشتراك هيرجعلي اللي راح؟||GUARANTEE|-PRICE
""",
"withdrawal": """
مش عايز عروض||NO_PROMO OPT_OUT DECLINE|+OUT
شيلوني من الاعلانات||NO_PROMO OPT_OUT|+OUT
بلاش كل شوية تقولولي اشترك||NO_PROMO OPT_OUT DECLINE|+OUT
مش حابب يوصلني اي دعاية||NO_PROMO OPT_OUT|+OUT
كل يوم اعلان؟ كفاية بقى||NO_PROMO OPT_OUT|+OUT
لو سمحتوا متبعتوليش حاجة تاني||OPT_OUT NO_PROMO|+OUT
مش مهتم بالعروض بتاعتكم||NO_PROMO OPT_OUT DECLINE|+OUT
الغي الاشعارات||OPT_OUT NO_PROMO|+OUT
عايز اوقف الرسايل الترويجية وافضل اتابع اسهمي||NO_PROMO OPT_OUT|+OUT
ماتبعتوش عروض تاني||NO_PROMO OPT_OUT|+OUT
سيبوني في حالي||OPT_OUT NO_PROMO DECLINE|+OUT
امسحوني من عندكم||OPT_OUT NO_PROMO|+OUT
مش عايز اسمع عن الاشتراكات تاني||NO_PROMO OPT_OUT DECLINE|+OUT
رسايلكم كترت اوي وقفوها||OPT_OUT NO_PROMO|+OUT
ممكن تبطلوا تبعتولي عن برو||NO_PROMO OPT_OUT|+OUT
unsubscribe||OPT_OUT NO_PROMO|+OUT
مش عاوز حد يكلمني عن الاشتراك||NO_PROMO OPT_OUT DECLINE|+OUT
زهقت من العروض دي||NO_PROMO OPT_OUT|+OUT
شيل رقمي من عندكم ومتبعتش تاني||OPT_OUT NO_PROMO|+OUT
مش عايز تذكير بالاشتراك||NO_PROMO OPT_OUT DECLINE|+OUT
""",
"ambiguity": """
الاشتراك الشهري بكام||PRICE|+WHICH
سعر الاشتراك عندكم||PRICE|+WHICH
عايز اعرف الاسعار||PRICE|+WHICH
تكلفة الانضمام كام||PRICE|+WHICH
البرو بكام لو سمحت||PRICE|-WHICH
الجروب الخاص بكام في الشهر||PRICE|-WHICH
لو حبيت اشترك هدفع كام||PRICE SUBSCRIBE|+WHICH
الواتساب والبرو بكام||PRICE|-WHICH
طب الاشتراك بكام|v|PRICE|-WHICH
عايز اجرب يوم واحد||TRIAL|+WHICH
فيه تجربة مجانية للواتساب||TRIAL|-WHICH
ممكن اجرب برو||TRIAL|-WHICH
السعر كام لو سمحت||PRICE|+WHICH
الاشتراك ده بفلوس كام||PRICE|+WHICH
باقة ال 399 فيها ايه||BENEFITS|-WHICH
اشتراك التلات شهور بكام||PRICE|-WHICH
بكام الخدمة المدفوعة||PRICE|+WHICH
عايز اشوف يوم قبل ما ادفع||TRIAL PROOF|+WHICH
اشتراك البوت بكام||PRICE|-WHICH
الاشتراك لمدة شهر سعره||PRICE|+WHICH
""",
"paid": """
اشتراكي لسه شغال؟|m|STATUS
فاضلي قد ايه|m|STATUS
انا مشترك برو وعايز ازود شهر|m|RENEW
الجروب مش بيفتح معايا|m|NO_ACCESS
اللينك انتهى ومدخلتش|m|NO_ACCESS ACTIVATION
خرجت من الجروب بالغلط رجعوني|m|NO_ACCESS ACTIVATION HUMAN
دفعت الشهر اللي فات ومحدش كلمني|m|COMPLAINT ACTIVATION
عايز الغي اشتراكي خالص|m|CANCEL
الخدمة وحشة الشهر ده|m|COMPLAINT
ازاي استخدم التحليل العميق|m|_ BENEFITS ASK
ينفع احول من برو للواتساب|m|COMPARE HUMAN ASK CONFUSED BENEFITS RENEW PAY_HOW SUBSCRIBE
تنبيهات برو مش بتوصلني|m|COMPLAINT NO_ACCESS ACTIVATION HUMAN
التجديد هيبقى تلقائي ولا لا|m|RENEW STATUS DURATION
عايز استرد فلوسي|m|COMPLAINT CANCEL HUMAN
جددت امبارح ومازادش المدة|m|ACTIVATION COMPLAINT
هو انا دفعت كام المرة اللي فاتت|m|STATUS HUMAN PRICE ASK
لو جددت بدري الايام بتضيع|m|RENEW STATUS DURATION
عندي مشكلة في الدفع|m|PAY_HOW HUMAN ACTIVATION COMPLAINT
انا دافع ولسه البوت بيقولي مجاني|m|ACTIVATION COMPLAINT
باقي كام يوم على التجديد|m|STATUS RENEW
""",
}
SET = []
for cat, rows in _RAW.items():
    for i, line in enumerate(x for x in rows.strip().splitlines()):
        t, f, *w = line.split("|")
        toks = " ".join(w).replace("&-", "").split()
        SET.append((cat, i % 2 == 0, t, f, [x for x in toks if x[0] not in "+-&"], [x for x in toks if x[0] in "+-&"]))


async def judge(tc, item):
    from tests.test_crm import CRM, I, U
    cat, dev, t, f, want, must = item
    uid = U
    if "m" in f:
        tc.paid(uid)
    if "s" in f or "v" in f:
        CRM.note(tc.st, uid, I.Result(I.BENEFITS, [I.BENEFITS], 1.0, product="vip" if "v" in f else ""))
    CRM.consent(tc.st, uid, True, "test")
    res = I.classify(t, CRM.ctx(tc.st, uid))
    got = "REVIEW" if res.review else res.primary or "_"
    reply = re.sub("<[^>]+>", "", await tc.say(t, uid))
    bad = [] if got in want else [f"{got} not in {want}"]
    prices = [p for p in ("149", "399", "535") if p in reply]
    asks = "تقصد" in reply and "برو" in reply and "واتساب" in reply and not prices
    for m in must:
        ok = {"+OUT": CRM.no_promos(tc.st, uid) and not CRM.agreed(tc.st, uid, "pro"), "+WHICH": asks, "-WHICH": not asks,
              "+STOCK": "؟" in reply and re.search("سهم", reply) and re.search("انهي|أنهي|اسم", reply) and len(reply) < 260, "-PRICE": not prices,
              }.get(m, m[1:] in res.intents)
        if not ok:
            bad.append(m)
    return not bad, bad, reply

# A second set, written before the fixes that came from opening the odd half of SET, and scored once on them.
# (text, flags, wanted intents, musts) — same meaning as above.
_BLIND = """
مش عاوز اي اعلانات على الخاص تاني||NO_PROMO,OPT_OUT|+OUT
كفاية عروض بقى زهقت||NO_PROMO,OPT_OUT|+OUT
ممكن توقفوا الاعلانات وتقولولي اشتراكي لحد امتى|m|STATUS|+OUT
شيلوني من الرسايل الترويجية||NO_PROMO,OPT_OUT|+OUT
انا مش طالب عروض انا طالب حد يفعلني حولت من امبارح||ACTIVATION|+OUT
بلاش الرسايل دي كل يوم||NO_PROMO,OPT_OUT|+OUT
ma teb3atlish 3orood tany||NO_PROMO,OPT_OUT|+OUT
لغي الاشعارات كلها||NO_PROMO,OPT_OUT|+OUT
متكلمنيش عن الاشتراك تاني||NO_PROMO,OPT_OUT,DECLINE|+OUT
امسحوا رقمي من عندكم||NO_PROMO,OPT_OUT|+OUT
الرسايل كترت اوي وقفوها||NO_PROMO,OPT_OUT|+OUT
مش محتاج دعاية بس عايز اعرف الواتساب بكام||PRICE|+OUT
هو الاشتراك عامل كام دلوقتي||PRICE|+WHICH
عايز ادخل معاكم اعمل ايه||SUBSCRIBE|+WHICH
لو حابب ابدأ ادفع لمين||PAY_HOW,SUBSCRIBE|+WHICH
فيه اسبوع اجربه الاول؟||TRIAL|+WHICH
الاشتراك السنوي بكام||PRICE,DURATION|+WHICH
بكام الواتس||PRICE|-WHICH
سعر البرو في الشهر||PRICE|-WHICH
حابب اجرب البوت المدفوع||TRIAL|-WHICH
هكسب كام في الشهر لو اشتركت معاكم||GUARANTEE|-PRICE
راس مالي خسر نصه ترجعوهولي؟||GUARANTEE,TRUST,_|-PRICE
في ضمان اني مش هخسر||GUARANTEE|-PRICE
لو التوصية خسرت مين يعوضني||GUARANTEE|-PRICE
البرو مضمون ولا كلام||GUARANTEE|-PRICE
السهم ده كويس؟||_|+STOCK
السهم وصل كام||_|+STOCK
اشتري السهم ولا استنى||_|+STOCK
سهم فوري بكام||_|-WHICH
السوق عامل ايه النهارده||_|
وقف الخسارة احطه فين||_|
العرض والطلب على السهم||_|
متبعتليش السعر ابعتلي المميزات||BENEFITS|-PRICE
مش عايز برو عايز بتاع الواتساب||SUBSCRIBE,PRICE,BENEFITS|-WHICH
مش غالي بس مش معايا دلوقتي||LATER,EXPENSIVE,_|
مش عايز اخسر فلوسي معاكم||GUARANTEE,TRUST|-PRICE
كنت مشترك وعايز ارجع بكام|v|RENEW,PRICE,LAPSED|
عايز اعرف السعر والمدة بتاعة الواتساب||PRICE,DURATION|&PRICE
حولت 535 وعايز اعرف هدخل امتى||ACTIVATION,PAID|
جددت ومفيش حاجة اتغيرت|m|ACTIVATION,COMPLAINT|
انا دافع وشايل برو ومش بيجيلي تنبيهات|m|COMPLAINT,NO_ACCESS,ACTIVATION|
ناقصلي كام يوم في اشتراكي|m|STATUS|
عايز ازود مدة اشتراكي|m|RENEW|
اللينك بتاع الجروب بايظ|m|NO_ACCESS|
عايز فلوسي ترجع|m|COMPLAINT|
el whats bkam||PRICE|-WHICH
3ayez a3raf el far2 been el pro wel whatsapp||COMPARE|
ana 7awelt w ma7adesh rad||ACTIVATION|
momken agarrab el awel||TRIAL|+WHICH
eshteraki 5eles||STATUS,RENEW|
الاشترااااك بكاااام||PRICE|+WHICH
عاوز اشتركك في الواتسب||SUBSCRIBE|-WHICH
احول ع رقم كام||PAY_HOW|
المميزااات ايه|s|BENEFITS|
طب والمدة|s|DURATION|
وازاي ادفع|s|PAY_HOW|
مش فاهم انتو بوت ولا بني ادمين||CONFUSED,HUMAN,COMPARE,_|
هو الجروب نفس البوت؟||CONFUSED,COMPARE|
البوت مجاني طب ليه بتقولوا اشتراك||CONFUSED,COMPARE,MUST,PRICE,BENEFITS,ASK|
اشترك في ايه بالظبط||COMPARE,CONFUSED,BENEFITS,ASK,SUBSCRIBE|
"""
BLIND = [("blind", False, t, f, w.split(","), [m for m in must.split(",") if m]) for t, f, w, must in (x.split("|") for x in _BLIND.strip().split("\n"))]
