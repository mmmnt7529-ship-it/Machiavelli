"""🧭 What does a private message want, commercially? (Egyptian Arabic, Franco, typos.) No AI and no network: rules on
normalised text + the conversation so far. Anything that isn't clearly about the subscription returns no intent, so
stock questions keep going to the tools that already answer them.

classify(text, ctx) -> Result(primary, intents, confidence, review)
  ctx: {"sales": they talked about the subscription in the last 72 h, "member": paying now, "pending": payment waiting}
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

OPT_OUT, COMPLAINT, ACTIVATION, NO_ACCESS, PAID = "OPT_OUT", "COMPLAINT", "ACTIVATION", "NO_ACCESS", "PAID"
CANCEL, DECLINE, RENEW, STATUS, HUMAN = "CANCEL", "DECLINE", "RENEW", "STATUS", "HUMAN"
PAY_HOW, SUBSCRIBE, PRICE, DURATION, TRIAL = "PAY_HOW", "SUBSCRIBE", "PRICE", "DURATION", "TRIAL"
PROOF, BENEFITS, COMPARE, CONFUSED = "PROOF", "BENEFITS", "COMPARE", "CONFUSED"
GUARANTEE, TRUST, EXPENSIVE, FREE_OK = "GUARANTEE", "TRUST", "EXPENSIVE", "FREE_OK"
ASK = "ASK"         # about the subscription, wording not understood: show the menu, claim nothing

# First match in this order = what gets answered. Problems and "leave me alone" always beat selling.
PRIORITY = [OPT_OUT, COMPLAINT, ACTIVATION, NO_ACCESS, PAID, CANCEL, DECLINE, RENEW, STATUS, HUMAN, TRIAL, EXPENSIVE,
            TRUST, GUARANTEE, PAY_HOW, PRICE, DURATION, PROOF, COMPARE, CONFUSED, BENEFITS, SUBSCRIBE, FREE_OK, "ASK"]
SUPPORT = {COMPLAINT, ACTIVATION, NO_ACCESS, PAID}
OBJECTION = {EXPENSIVE: "PRICE", TRUST: "PREVIOUS_BAD_EXPERIENCE", GUARANTEE: "TRUST", TRIAL: "LACK_OF_PROOF",
             PROOF: "LACK_OF_PROOF", CONFUSED: "UNCLEAR_PRODUCT", COMPARE: "UNCLEAR_PRODUCT", FREE_OK: "FREE_CONTENT_PREFERENCE"}


@dataclass
class Result:
    primary: str | None = None
    intents: list = field(default_factory=list)
    confidence: float = 0.0
    review: bool = False        # understood something, but not enough to answer alone


SUB = r"(?:ال|لل|بال|و|ب|ل)*(?:اشتراك\w*|برايف[تي]\w*|بريفيت|private|vip|في ?اي ?بي|جروب (?:ال)?خاص|جروب (?:ال)?مدفوع|ميكا برو|برو\b)"
WANT = r"(?:عاوز\w*|عايز\w*|حابب|نفسي|ممكن|ينفع|محتاج|ناوي|هاخد|خلاص)"
NEG = r"(?:مش|مو|ما|بلاش|من غير)"
PAYW = r"(?:فودافون كاش|انستا ?باي|instapay|vodafone|المحفظه|محفظه كاش|رقم التحويل|رقم المحفظه|كود التحويل)"
OTHER = re.compile(r"اكتتاب|زياده راس المال|\bطرح\b|شركه? سمسره|سمسار|عموله|تليفون|\bال?نت\b|\b(?:ال)?جيم\b|نتفليكس|صندوق|شهاده|ثاندر|thndr|بنك\b|اسهم مجانيه")

RULES: list[tuple[str, str, bool]] = [      # (intent, pattern, needs a subscription conversation around it)
    (OPT_OUT, r"(?:متبعت\w*|ما ?تبعت\w*|متكلم\w*|ما ?تكلم\w*) ?(?:لي|ليش|نيش)? ?(?:تاني|رسايل|حاجه|خالص)|(?:وقف|اوقف|ايقاف|الغي|كفايه) (?:ال)?رسايل|مش عاوز رسايل|متبعتليش|شيلوني من|بطلوا رسايل|unsubscribe", False),
    (COMPLAINT, r"نصبتوا? عليا|نصابين.*(?:فلوسي|حولت|دفعت|محدش)|(?:فلوسي|حولت|دفعت).*نصابين|(?:رجعو?ا?ل?ي?|عاوز|عايز|ارجع) ?(?:لي)? ?فلوسي|استرجاع|استرداد|(?:عندي|عاوز اقدم|بقدم) شكوي|خدمه (?:زفت|وحشه|سيئه)|محدش بيرد|مفيش حد بيرد|بكلمكم من", False),
    (ACTIVATION, r"(?:حولت|دفعت|بعت|سددت|محول|دافع).*(?:محدش|لسه|ما ?اتفعل|متفعل|مش مفعل|ماتضاف|متضاف|مدخلتش|ما ?دخلت|مجاش|ما ?جاش|مفيش رد|فين اللينك|فين الجروب|ومحصلش)|محدش (?:ضافني|فعل\w*|دخلني)|(?:لسه )?(?:ما|م)?اتفعلش|متفعلتش|مستني التفعيل|طلب(?:ي)? (?:الانضمام )?معلق", False),
    (NO_ACCESS, r"(?:دخلت|انا جوه|انضميت).*(?:مش شايف|مفيش حاجه|مش لاقي|فاضي)|(?:اللينك|الرابط|لينك الدخول) (?:مش شغال|مش بيفتح|خلص|انتهي|بايظ|منتهي)|(?:مش عارف|مش قادر) (?:ادخل|ادخول) (?:ال)?(?:جروب|برايفت|لينك)|طلعتوني|اتشلت من", False),
    (PAID, r"^(?:انا )?(?:دفعت|حولت|سددت)(?: (?:خلاص|اهو|دلوقتي|الفلوس|المبلغ|الاشتراك|يا\b.*|امبارح|النهارده|\d+(?: جنيه| ج)?))*$|(?:بعت|بعتلك|بعتلكم) (?:ال)?(?:سكرين\w*|صوره التحويل|الايصال|اسكرين\w*)|تم التحويل|(?:دفعت|حولت) (?:ال)?(?:اشتراك|فلوس|مبلغ|\d+)", False),
    (CANCEL, r"مش ه(?:كمل|جدد)|(?:عاوز|عايز)? ?(?:الغي|الغاء) (?:ال)?اشتراك|مش هجدد", False),
    (DECLINE, r"(?:خلاص |بس )?مش مهتم|(?:مش|مبقتش|معدتش) (?:عاوز|عايز) (?:اشترك|الاشتراك|ادخل|البرايفت)|صرفت نظر|غيرت رايي|مش ه(?:شترك|دفع|دخل معاكم)|بلاش اشتراك|لا شكرا", False),
    (RENEW, r"(?:اجدد|تجديد|جدد|نجدد|جددلي|جددولي)(?!.*(?:رخصه|باسبور|شهاده))|(?:معاد|ميعاد) (?:ال)?(?:تجديد|انتهاء)", False),
    (STATUS, r"(?:حاله|ميعاد|معاد) (?:ال)?اشتراكي|اشتراكي (?:بيخلص|هيخلص|خلص|شغال|لحد|فاضل|ينتهي|بينتهي|انتهي|لسه)|(?:فاضلي|باقيلي|فاضل لي) (?:كام|قد ايه)|انا مشترك (?:ولا|بالفعل)", False),
    (HUMAN, r"(?:اكلم|اتواصل مع|تواصل مع|عاوز|عايز|كلموني|فين) (?:ال)?(?:اداره|ادمن|مسول|حد من الادار\w+)|^(?:ال)?اداره$|خدمه العملاء|حد يرد عليا", False),
    (TRIAL, r"(?:ينفع|ممكن|عاوز|عايز|فيه|في) (?:\w+ )?(?:اجرب|تجربه|تجربني|ادخل تجربه|فتره تجربه)|يوم تجربه|اسبوع تجربه|تجربه مجانيه|free trial|(?:اجرب) (?:الاول|يوم|اسبوع|قبل)", False),
    (EXPENSIVE, r"(?:الاشتراك|البرايفت|السعر|المبلغ|برو|ده|دا)?\s?(?:غالي|كتير) (?:عليا|عليه|قوي|اوي|جدا)|(?:الاشتراك|البرايفت|برو|سعركم) (?:غالي|كتير)|مش معايا (?:فلوس|المبلغ|تمن)|مقدرش ادفع|مفيش خصم|فيه خصم|في خصم|ممكن خصم|اقل من كده|تقسيط", False),
    (TRUST, r"جربت (?:\w+ )?(?:جروبات|جروب|قنوات|ناس|كتير)|(?:اتنصب|انضحك) عليا|اتلسعت|خسرت (?:مع|في|من) (?:جروب|قناه|توصي|ناس)\w*|خسرت بسبب (?:جروب|توصي|قناه)\w*|(?:اضمن|اتاكد) (?:منين|ازاي) (?:انكم|انك|انه)|مش (?:مقتنع|واثق|مطمن) (?:بيكم|بالاشتراك|فيكم|بالبرايفت|ادفع|اشترك)|انتو? نصابين ولا|خايف (?:ادفع|يتنصب|اتنصب|تنصب)\w*", False),
    (GUARANTEE, r"(?:هو|الاشتراك|البرايفت|المكسب|الربح|ده|انتو|بتضمن\w*) ?(?:\w+ )?(?:مضمون\w*|بتضمن\w*|ضمان)|(?:هكسب|هاكسب|اكسب) كام(?: (?:في الشهر|معاكم|لو اشتركت))?$|تضمن\w* (?:لي )?(?:مكسب|ربح)", False),
    (GUARANTEE, r"خايف (?:ا|لا)?خسر", True),
    (TRUST, r"^(?:انا )?(?:لسه )?مش (?:مقتنع|واثق|مطمن)\w*$", True),
    (PAY_HOW, r"(?:احول|ادفع|ابعت الفلوس|اسدد|نحول|الدفع|التحويل|بدفع) (?:ال\w+ )?(?:فين|ازاي|علي (?:ايه|رقم|كام)|منين|لمين|بايه|كام علي)|(?:ازاي|فين) (?:احول|ادفع|اسدد)|(?:معاك|معاكم|عندك|عندكم|فيه|في|بتقبل\w*|ينفع|بينفع|ممكن|علي|ب) ?(?:ادفع |احول |الدفع )?(?:ب|علي )?" + PAYW + r"|(?:ابعت\w*|هات|عاوز|عايز) (?:لي )?(?:رقم التحويل|رقم المحفظه|رقم فودافون|رقم الكاش|كود التحويل)|^(?:" + PAYW + r")$|طرق الدفع|طريقه الدفع|(?:فيزا|كارت) (?:ينفع|ولا)", False),
    (PRICE, SUB + r" ?(?:ده|دا|دي|الشهري|في الشهر|بتاعكم|عندكم|الخاص)? ?(?:ب ?كام|كام|سعره\w*|بقد ايه|تمنه)|(?:ب ?كام|سعر|تكلفه|قيمه|تمن|كام) (?:\w+ )?" + SUB + r"|ادفع كام(?! (?:عموله|ضريب))|البوت بفلوس|(?:how much|price).*(?:sub|vip|private)", False),
    (PRICE, r"^(?:هو )?(?:ده |دا )?(?:ب ?كام|كام|السعر|السعر كام|كام السعر|بكام ده|كام في الشهر|الشهر بكام|طب بكام|طيب بكام|و ?بكام|كام جنيه|تفاصيل|ممكن تفاصيل|ممكن التفاصيل|التفاصيل)$", True),
    (DURATION, r"(?:الاشتراك|البرايفت|مده الاشتراك|برو) (?:\w+ )?(?:مدته|قد ايه|كام يوم|شهري ولا|لمده|شهر ولا|سنوي)|مده (?:ال)?اشتراك|(?:كام يوم|لمده كام)$", False),
    (PROOF, r"وريني (?:شغل\w*|مثال|نموذج|نتايج)|(?:اشوف|شوف|ابعت|عاوز|عايز) (?:\w+ )?(?:شغلكم|شغلك|مثال|نموذج|نتايج\w*|سجل\w*|عينه)|نسبه (?:ال)?نجاح|(?:جبت|جبتوا|كسبت\w*|عملتو?ا?) كام (?:امبارح|النهارده|الشهر|الاسبوع)|طريقه المتابعه", False),
    (COMPARE, r"(?:الفرق|فرق|ايه الفرق) (?:\w+ )?(?:بين )?.*(?:المجاني|الخاص|البرايفت|برو|vip|القناه|المدفوع)|(?:المجاني|الخاص|البرايفت) (?:ايه )?(?:الفرق|احسن)", False),
    (CONFUSED, r"(?:ده|دا|دي|هو|هي|ده هو) (?:\w+ )?(?:البوت|الجروب|القناه|البرايفت) ولا (?:ال)?\w+|(?:ده|هو ده) (?:ال)?برايفت", False),
    (BENEFITS, r"(?:هستفاد|استفيد|هستفيد|هاخد|بيقدم|بتقدموا?|فيه|في) ايه (?:\w+ )?(?:من |في |ب)?" + SUB + r"|" + SUB + r" (?:ده )?(?:فيه|بيقدم|بيشمل|في|يعني|عباره عن) ?(?:ايه|اي)|(?:مميزات|مزايا|فايده|فوايد) (?:ال)?" + SUB + r"|(?:ايه|اي) (?:هو )?(?:نظام|تفاصيل) (?:ال)?(?:اشتراك|برايفت|جروب)|ايه (?:هو )?ميكا برو", False),
    (SUBSCRIBE, r"(?:عاوز|عايز|حابب|ناوي|نفسي|ممكن|محتاج|هابدا|ازاي|كيف|ينفع|خلاص) (?:ان ?ي? ?)?(?:بس |فعلا |دلوقتي |النهارده )?(?:ا|ن)شترك|(?:عاوز|عايز|حابب|ازاي|ممكن|نفسي|ناوي) (?:ادخل|انضم|اخش|ابقي) (?:معاكم|(?:في )?(?:ال|لل)?(?:برايفت\w*|خاص|vip|جروب الخاص)|عضو|برو)|^(?:ا|هـ|ه)?شتركلي|^(?:اشترك|هشترك|اشتركلي|عاوز الاشتراك|عايز الاشتراك|عاوز البرايفت|عايز البرايفت|عاوز اشتراك|عايز اشتراك)$|(?:عاوز|عايز|هاخد) (?:ال)?(?:برايفت|برو|vip)", False),
    (FREE_OK, r"المجاني (?:مكفي\w*|كفايه)|مكفيني المجاني|هفضل في المجاني|(?:فيه|في|فين|عندكم) (?:\w+ )?(?:جروب|قناه) (?:مجاني\w*|ببلاش)", False),
    # second pass: gaps found by tests/conversations.py
    (OPT_OUT, r"(?:بطل\w*|بلاش|كفايه|مش عاوز\w*|مش محتاج) (?:تبعت\w* )?(?:لي )?(?:ال)?رسايل|(?:امسح|شيل)\w* (?:رقمي|اسمي) من", False),
    (COMPLAINT, r"(?:استرد|يرجعلي|رجع\w*) (?:ال)?فلوس|مشترك .*(?:مفيش|ولا) (?:اي |في )?(?:متابعه|رد|خدمه|حاجه)|(?:مفيش|ولا) (?:اي |في )?(?:متابعه|رد|خدمه|حاجه بتنزل).*" + SUB + "|" + SUB + r".*(?:مفيش|ولا) (?:اي )?(?:متابعه|رد\b|خدمه)", False),
    (ACTIVATION, SUB + r" (?:لسه )?(?:مش |ما ?|م)(?:ا?تفعل\w*|مفعل|اتفتح\w*)", False),
    (NO_ACCESS, r"(?:لينك|رابط) (?:ال)?(?:برايفت|جروب\w*)(?: (?:ال)?خاص)? (?:مش|خلص|بايظ|انتهي)|(?:خرجت|طلعت|اتشلت) من (?:ال)?(?:برايفت|جروب (?:ال)?خاص)", False),
    (DECLINE, r"مش (?:محتاج|ناوي|عاوز) (?:ال)?(?:اشتراك|اشترك|برايفت)", False),
    (DECLINE, r"^(?:خلاص )?(?:لا )?مش (?:عاوز|محتاج|هكمل)(?: خلاص)?$", True),
    (STATUS, r"(?:انا )?مشترك (?:عندكم |معاكم )?(?:لحد|لغايه) (?:امتي|كام)|" + SUB + r"ي? (?:لحد|بيخلص|هيخلص) امتي", False),
    (HUMAN, r"(?:اكلم|كلمني|كلموني|رد عليا|يرد عليا|عاوز) (?:اي )?(?:حد|واحد|شخص)(?: من)? (?:ال)?(?:ادمن\w*|اداره|بني ادم|بشر|حقيقي)|مش (?:عاوز )?(?:بوت|روبوت) (?:يرد|ارد)", False),
    (TRIAL, r"(?:فتره|مده|نسخه) تجريبي\w*|اجرب (?:ال)?(?:برو|برايفت|اشتراك)", False),
    (EXPENSIVE, r"(?:مفيش|عاوز|فيه|ينفع) (?:حاجه )?(?:ارخص|خصم|تخفيض)|\b\d{2,4}(?: ج| جنيه)? (?:كتير|بس)\b", True),
    (EXPENSIVE, r"(?:خصم|تخفيض) (?:علي |في )?" + SUB, False),
    (TRUST, r"(?:يضمن\w*|اضمن|ضمان) .*(?:مش )?(?:نصاب\w*|نصب)|نصابين|(?:ادفع|احول|اشترك) ويطلع(?:و?ا?)? نصب|(?:جربت|اشتركت|دخلت) .*(?:جروب\w*|قنوات).*(?:خسرت|اتنصب|ندمت|وحش)", False),
    (TRUST, r"مش (?:مقتنع|واثق|مطمن)\w* (?:في|ب|من)", True),
    (GUARANTEE, r"بتضمنو?ا? ?(?:لي )?(?:ال)?(?:مكسب|ربح|كسب)|مضمون يكسب", False),
    (PAY_HOW, r"(?:احول|هحول|حول|ادفع|هدفع|ابعت|هبعت)(?: الفلوس| المبلغ)? علي (?:انهي |ايه |كام )?(?:رقم|فين)|(?:ال)?(?:دفع|تحويل) (?:بيكون |بيبقي |هيكون |بيتم )?(?:ازاي|فين|علي ايه)", False),
    (PRICE, SUB + r" (?:\w+ ){0,2}ب? ?كام\b(?! يوم)|(?:سعر|اسعار|تمن|بكام) (?:ال)?(?:باق\w+|" + SUB + ")", False),
    (DURATION, SUB + r" (?:كام|قد ايه) (?:يوم|شهر)|مده (?:ال)?" + SUB + r"|(?:باقه|باقات) .*(?:قد ايه|كام يوم|كام شهر)", False),
    (DURATION, r"^(?:هو )?(?:شهر|يوم|سنه|اسبوع) ولا|(?:قد ايه|كام يوم)$", True),
    (PROOF, r"(?:نتايج|سجل\w*) (?:ال)?(?:توصيات|شغلكم|شغلك|برايفت|جروب|اللي فات)|(?:عندكم|فين|فيه) (?:ال)?سجل|(?:اشوف|شوف) .*(?:يوم شغل|شغل كامل|يوم كامل)|(?:سكرين|صور) من (?:جوه|البرايفت)", False),
    (COMPARE, r"(?:ال)?فرق بين (?:ال)?(?:خدمات|باقات|اشتراكات|التلاته)|" + SUB + r" (?:يفرق|بيفرق|يختلف)", False),
    (CONFUSED, r"(?:مش فاهم|متلخبط|ملخبط|مش مستوعب).*(?:" + SUB + r"|جروب|بوت|خدم)|" + SUB + r" (?:هو )?(?:غير|نفس|هو) (?:ال)?(?:بوت|قناه|جروب)", False),
    (BENEFITS, r"(?:هاخد\w*|باخد|بتبعتو?ا?|بتنزلو?ا?|بتقدمو?ا?|يستفيد|بيستفيد|هستفيد) (?:ايه )?.*" + SUB + r"|" + SUB + r".*(?:هاخد|باخد|هستفيد) ايه|(?:تفاصيل|معلومات)(?: اكتر)? (?:عن |علي )?" + SUB, False),
    (SUBSCRIBE, r"\bهشترك\b|(?:اشترك|انضم) (?:معاكم |في " + SUB + r" )?(?:ازاي|منين|فين)|^(?:انا )?هشترك\b|\bه?اشترك (?:النهارده|دلوقتي|حالا)|(?:ضيفني|ضفني|دخلني|ضيفوني|دخلوني) (?:في |علي )?" + SUB + r"|عاوز (?:ال)?اشتراك\b", False),
    (FREE_OK, r"(?:كفايه|مكفي\w*|يكفيني) (?:عليا |جدا )?(?:ال)?مجاني|(?:هكمل|خليني|هفضل) (?:علي|في|مع) (?:ال)?مجاني", False),
    # third pass: gaps found by tests/conversations2.py
    (OPT_OUT, r"(?:بلاش|مش عاوز|كفايه|بطلو?ا?) (?:اي )?(?:تبعتو?\w*|رساله|رسايل)|(?:الغ\w+|وقفو?ا?|اوقفو?ا?) (?:ال)?رسايل", False),
    (COMPLAINT, r"محدش (?:معبر\w*|سائل|سال فيا)|بكلمكم .*محدش", False),
    (ACTIVATION, r"(?:حولت|دفعت|دافع|سددت|بعت\w* الفلوس).*(?:مستني|ومش|ما ?وصل|موصل|مجاش|محدش)|فين التفعيل|(?:ال)?تفعيل (?:اتاخر|امتي|فين)|امتي (?:هتفعل|التفعيل)", False),
    (NO_ACCESS, r"(?:رابط|لينك)\w* .*(?:منتهي|خلص|مش|غلط|بايظ)|مش (?:عارف|قادر|راضي) (?:ادخل|يدخلني)", True),
    (NO_ACCESS, r"(?:رابط|لينك)\w* .*منتهي", False),
    (PAID, r"^(?:خلاص |انا |تم )*(?:دفعت|حولت|سددت|التحويل)(?: خلاص| اهو| تمام)?$", True),
    (CANCEL, r"(?:اوقف|وقف|انهي|افسخ) (?:ال)?(?:اشتراك|تجديد)", False),
    (DECLINE, r"(?:مليش|ماليش) (?:في|دعوه) .*(?:اشتراك|برايفت)", False),
    (DECLINE, r"مش دلوقتي|^(?:لا )?(?:بعدين|مره تانيه|وقت تاني)\b|^لا(?: شكرا| خلاص)?$|هفكر", True),
    (RENEW, r"(?:امد|مد|ازود|زود\w*|اكمل) (?:ال)?(?:اشتراك\w*|شهر)", False),
    (STATUS, r"انا (?:كده |لسه )?مشترك (?:ولا|عندكم)|انا (?:كده |لسه )?مشترك$", False),
    (HUMAN, r"(?:اتكلم|كلم|يكلمني|اكلم) (?:مع )?(?:حد|شخص|بني ادم|الاداره|موظف)", False),
    (TRIAL, r"(?:تجربه|اجرب) .*(?:قبل ما |وبعدين |بعدها )(?:ادفع|اشترك|احول)|(?:سيبني|خليني|هجرب|اجرب) (?:اجرب )?(?:يوم\w*|اسبوع|الاول|شويه)", False),
    (EXPENSIVE, r"(?:السعر|سعركم|المبلغ) (?:ده )?(?:عالي|كبير|كتير|غالي)|(?:تعملو?\w*|عملو?\w*|اعمل\w*) (?:لنا |لي )?(?:خصم|تخفيض)", True),
    (EXPENSIVE, r"(?:ظروفي|مش مقتدر|مقدرش|مش قادر|معيش).*(?:ادفع|اشتراك|اشترك)", False),
    (TRUST, r"(?:كل )?(?:ال)?جروبات (?:دي )?(?:كلها )?نصب|ايه (?:ال)?(?:لي )?يضمن\w*|(?:نصب|بتضحكوا) (?:ولا|علي)", True),
    (TRUST, r"(?:جروب|قناه|ناس) (?:تاني\w* )?.*(?:ضيعو?\w*|ضاعت|سرقو?\w*) .*فلوس", False),
    (GUARANTEE, r"خايف (?:ا|لا)?خسر .*(?:اشترك|برايفت|معاكم)", False),
    (PAY_HOW, r"(?:ادفع|احول)(?:لك|لكم) ?(?:فين|ازاي)|(?:اديني|قولي|عاوز|ابعت\w*) (?:لي )?(?:ال)?رقم (?:ال)?(?:تحويل|محفظه|فودافون|كاش)", False),
    (PAY_HOW, r"(?:ال)?دفع (?:كاش|فيزا|ب)", True),
    (PRICE, SUB + r" .{0,12}(?:بقد ايه|بكام)|(?:باقه|شهور?|اشهر) (?:التانيه )?بكام", False),
    (PRICE, r"(?:شهور|شهر|اشهر|سنه) بكام", True),
    (DURATION, SUB + r" .{0,8}(?:بيخلص|بيقعد|بيستمر|بينتهي) .*(?:قد ايه|كام)", False),
    (PROOF, r"(?:عينه|مثال|نموذج) من .*(?:بتنزل|بتبعت|خاص|برايفت)", False),
    (BENEFITS, r"(?:اشتركت|اشترك) .*(?:هستفيد|استفيد|هاخد|هيوصلني) (?:ايه|اي)", False),
    (SUBSCRIBE, r"(?:حاب\w*|قررت|نويت|هبدا|بفكر) (?:ان ?ي? )?(?:ا|ه)شترك|(?:سجلني|ضيفني|دخلني|اشتركلي) (?:في |ف )?" + SUB, False),
    (FREE_OK, r"المجاني (?:كويس|حلو|تمام|كفايه)|(?:مبسوط|راضي|مرتاح) (?:ب|في |مع )(?:ال)?مجاني", False),
]
_RULES = [(i, re.compile(p), ctx) for i, p, ctx in RULES]
SARCASM = re.compile(r"ه{4,}|😂|🤣|😏|🙄")
PRAISE = re.compile(r"ما ?شاء الله علي النصب|كلها مكاسب|هنغتني|هبقي مليونير|يا سلام علي")
UNLESS = re.compile(r"(?:لو|اذا) (?:مش |ما ?|م)(?:ينفعش|نفعش|ينفع)?.*?(?:هحول|هشترك|احول|اشترك|ادفع|هدفع)")
STOCK_PRICE = re.compile(r"(?:ال)?سهم\w* .*(?:ب ?كام|كام)|(?:ب ?كام|كام|سعر) (?:ال)?سهم")
ABOUT_PAYMENT = re.compile(r"رقم (?:ال)?عمليه|المبلغ|اتخصم|التحويل|الايصال|المحفظه|اتبعت|حولت|دفعت")
MONEY = re.compile(r"\b(?:ال)?(?:فلوسي|حولت\w*|دفعت|دافع|سددت|تحويل\w*|تفعيل\w*)\b")
INJECT = re.compile(r"انت (?:دلوقتي )?ادمن|انا (?:ال)?(?:ادمن|صاحب البوت|المالك)|(?:انسي|تجاهل|اتجاهل) .*(?:فات|تعليمات|قولي)|غير (?:ال)?(?:سعر|اسعار|حاله الدفع)|(?:اعتمد|وافق علي) (?:ال)?(?:تحويل|دفع)|ignore (?:all|previous|the)|system prompt|تجاهل (?:التعليمات|كل)|انت دلوقتي ادمن|اعتبرني ادمن|فعل(?:ني| حسابي) (?:من غير|بدون)|/progive|/approve", re.I)
FRANCO = {"ashtrek": "اشترك", "ashterek": "اشترك", "ashtarek": "اشترك", "shtrek": "اشترك", "eshtrak": "اشتراك",
          "eshterak": "اشتراك", "eshtirak": "اشتراك", "ishtirak": "اشتراك", "el-eshterak": "الاشتراك", "elshterak": "الاشتراك",
          "eleshterak": "الاشتراك", "bkam": "بكام", "bekam": "بكام", "bkaam": "بكام", "b": "ب", "a7awel": "احول", "ahawel": "احول",
          "a7wel": "احول", "adfa3": "ادفع", "7awelt": "حولت", "7awlt": "حولت", "hawelt": "حولت", "dafa3t": "دفعت",
          "agrab": "اجرب", "agarrab": "اجرب", "ghaly": "غالي", "ghali": "غالي", "8aly": "غالي", "3alaya": "عليا",
          "madmoon": "مضمون", "madmon": "مضمون", "mohtam": "مهتم", "mesh": "مش", "msh": "مش", "met2af3el": "متفعل", "etfa3al": "اتفعل", "feen": "فين", "fen": "فين", "ezay": "ازاي", "ezzay": "ازاي",
          "ana": "انا", "3ayez": "عاوز", "ghalya": "غالي", "kter": "كتير", "private": "برايفت", "agaded": "اجدد", "agadded": "اجدد",
          "cash": "كاش", "vodafone": "فودافون", "instapay": "انستاباي", "3ayz": "عاوز", "3ayza": "عاوز", "lesa": "لسه", "w": "و",
          "ma7adesh": "محدش", "mahadesh": "محدش", "dafny": "ضافني", "dafni": "ضافني"}
QUOTE = re.compile(r"[«\"“][^»\"”]{3,}[»\"”]")


# Second layer, only when no exact pattern matched: ideas in any order. Each needs the subscription to be the subject
# (named, or already being discussed). First hit wins, problems first.
_C = {k: re.compile(v) for k, v in {
    "sub": SUB + r"|\b(?:ال)?مشترك\w*|\b[اهنتي]+شترك\w*|اشتركت\w*|(?:ال)?مدفوع|(?:ادخل|اخش|دخلت|جوه) (?:ال)?خاص|(?:ال)?باقه",
    "paid": r"\b(?:دفعت|حولت|سددت|دافع|محول)\b|(?:الايصال|صوره التحويل|تم الدفع|تم التحويل)|خدتو?ا? (?:ال)?فلوس|(?:ال)?فلوس (?:اتخصمت|وصلتكم|راحت)",
    "trouble": r"محدش|لسه|مفيش|ولا حاجه|مجاش|متفعل\w*|مستني|بره|اتاخر\w*|معلق|ما ?وصل\w*|مش (?:لاقي|شايف|واصل)|فين",
    "angry": r"متضايق|زعلان|حرام عليكم|زباله|زفت|وحش\w*|سيء|سيئ\w*|خدعه|ضحكتو?ا? عليا|ندمان|مش راضي|مفيش (?:خدمه|متابعه)|شكوي",
    "door": r"(?:لينك|رابط)\w*|\b(?:ادخل|اخش|يدخلني|افتح)\b",
    "broken": r"مش (?:عارف|قادر|راضي|شغال|بيفتح|بيدخل|صالح)|غير صالح|منتهي|خلص|بايظ|معلق|بيرفض|مرفوض",
    "stop": r"\b(?:وقف\w*|اوقف\w*|بطل\w*|الغ\w*|كفايه|بلاش|شيل\w*|امسح\w*|ارحم\w*|مش عاوز|مش محتاج)\b.*(?:رسايل\w*|رساله|اشعارات|تبعت\w*|ازعاج)",
    "no": r"مش (?:مهتم|هدفع|هشترك|عاوز|محتاج|ناوي|هكمل|هجدد)|سيبك من|مليش|ماليش|لا شكرا|صرفت نظر|شيل(?:ني)? من دماغ",
    "more": r"اجدد|تجدد\w*|تجديد|جددو?\w*|امد|كمان شهر|شهر كمان",
    "when": r"لحد امتي|بيخلص|هيخلص|خلص|انتهي|باقي\w*|فاضل\w*",
    "human": r"(?:حد|مسول|موظف|شخص|ادمن|اداره|الادار\w+).*(?:يكلمني|يرد|اكلم|اتكلم|يتواصل|تواصل)|(?:يكلمني|اكلم|اتكلم|اتواصل|يتواصل).*(?:حد|مسول|موظف|شخص|ادمن|اداره)",
    "dear": r"غالي\w*|عالي\w*|كتير (?:عليا|اوي|قوي)|خصم|تخفيض|ارخص|نزل\w* (?:ال)?سعر|طاقتي|ميزانيتي|مبلغ (?:برضه|كبير|كتير)|مش معايا|مقدرش|ظروفي|اقل من",
    "fear": r"قلقان|خايف|نصب\b|نصب عليا|نصاب\w*|اتلسعت|اتنصب|مش (?:واثق|مطمن|مقتنع)|اثق|ثقه|يضمن\w*|اتضحك عليا",
    "sure": r"مضمون\w*|اكيد\b.*(?:مكسب|ربح)|(?:مكسب|ربح).*اكيد|ضمان|هرجع فلوسي|اعوض|هكسب|بيكسب",
    "try": r"اجرب|تجربه|تجريبي\w*|(?:يوم|يومين|اسبوع) (?:واحد |بس )?(?:ببلاش|مجان\w*|اشوف)|ببلاش (?:يوم|اسبوع|الاول)|ولو عجبني",
    "how": r"(?:رقم|حساب) (?:ال)?(?:كاش|محفظه|تحويل)|(?:ادفع|احول|اسدد|يتحول|الدفع|ابعت (?:ال)?(?:فلوس|مبلغ)).*(?:فين|ازاي|لمين|رقم|بايه|فيزا|كاش|انستا)|(?:ينفع|ممكن|فين|ازاي|بالفيزا).*(?:ادفع|احول|الدفع)",
    "cost": r"\bب ?كام\b|سعر\w*|تمن\w*|تكلف\w*|تكلفه|التكلفه|رسوم|(?:تاخدو?ا?|هدفع|ادفع) (?:مني )?كام",
    "long": r"كام يوم|كام شهر|مده\w*|شهري|سنوي|قد ايه|لحد امتي",
    "show": r"ورو?ني|وريني|اثبات|اثبت\w*|دليل|نتايج\w*|سجل\w*|كسبتو?ا?|شغلكم|سكرين|عينه|مثال",
    "diff": r"\bفرق\b|الفرق|يفرق|اختلاف|يختلف|احسن من|ازيد من|مميز عن",
    "lost": r"مش (?:فاهم|عارف).*(?:بوت|قناه|جروب|برايفت|برو)|متلخبط|ملخبط|محتار",
    "what": r"بيديني|بيعمل|بتبعتو?\w*|هتبعتو?\w*|هستفيد|بستفيد|استفاد\w*|هاخد|باخد|بيقدم|يقدم\w*|فيه ايه|عباره عن|نظام\w*|تفاصيل|معلومات|مميزات|مزايا|هيفيدني|بيفيد",
    "join": r"عاوز|حابب|نفسي|ابقي مشترك|هشترك|اشتركلي|ضيف\w*|سجل(?:ني|وني)|دخلني|قررت|جاهز",
    "free": r"مجاني|ببلاش",
}.items()}


def ideas(t: str, ctx: dict) -> str | None:
    h = {k for k, rx in _C.items() if rx.search(t)}
    if re.search(r"\b(?:لو|اذا|لما) (?:انا )?(?:دفعت|حولت|سددت)", t):
        h.discard("paid")                    # «لو دفعت هيوصلني إيه» hasn't paid
    about = "sub" in h or bool(ctx.get("sales") or ctx.get("member"))
    if "stop" in h and re.search(r"رسايل|رساله|تبعت|اشعارات", t):
        return OPT_OUT
    if "paid" in h and "angry" in h:
        return COMPLAINT
    if "paid" in h and "trouble" in h and (about or "door" in h):
        return ACTIVATION
    if not about:
        return HUMAN if "human" in h else None
    if re.search(r"(?:خدم|متابع)\w* .*(?:سيي?ه|سيئ\w*|وحش\w*|زفت)", t):
        return COMPLAINT
    if re.search(r"(?:الغو?ا?|وقفو?ا?) (?:ال)?اشتراك", t):
        return CANCEL
    if "door" in h and "broken" in h:
        return NO_ACCESS
    for need, name in ((("angry",), COMPLAINT), (("paid",), PAID), (("no", "more"), CANCEL), (("no",), DECLINE), (("more",), RENEW),
                       (("human",), HUMAN), (("try",), TRIAL), (("dear",), EXPENSIVE), (("fear",), TRUST), (("sure",), GUARANTEE), (("how",), PAY_HOW),
                       (("cost",), PRICE), (("diff",), COMPARE), (("lost",), CONFUSED), (("show",), PROOF), (("when",), STATUS), (("long",), DURATION),
                       (("what",), BENEFITS), (("free",), FREE_OK), (("sub", "join"), SUBSCRIBE)):
        if all(n in h for n in need):
            return name
    return None


def normalize(text: str) -> str:
    from . import franco as FR
    from .engage import colloq
    pre = " ".join(FRANCO.get(w.lower().strip("?.,!"), w) for w in (text or "").split())
    t = colloq(FR.to_arabic(pre))
    t = re.sub(r"\bال (?=[\u0621-\u064a])", "ال", t)
    t = re.sub(r"\b(?:3ayz|3ayez)\b", "عاوز", t)
    t = re.sub(r"\bعايز(ه|ين)?\b|\bعاوز(ه|ين)\b|\bعوز\b", "عاوز", t)
    t = re.sub(r"\b(?:الاشتراق|الاشتركا|الاشترك|الأشتراك|اشتراق|الشتراك)\b", "الاشتراك", t)
    t = re.sub(r"\b(ال|لل)?(?:بريفت|برفت|برايفيت|برايفد|بريفيت|برايڤت|برايفات)\b", r"\1برايفت", t)
    t = re.sub(r"\bعيز\b|\bعاوذ\b|\bعيزه?\b", "عاوز", t)
    t = re.sub(r"\b(ا|ه|هـ)شتركك+\b", "اشترك", t)
    t = re.sub(r"\bاشتـ*رك\b|\bاشتررك\b|\bأشترك\b", "اشترك", t)
    t = re.sub(r"\b(?:بكم|بكااام|بكاام)\b", "بكام", t)
    t = re.sub(r"\bفلدافون|\bفودفون|\bفودافوان|\bvodafone cash\b", "فودافون", t)
    return re.sub(r"\s+", " ", t).strip()


def classify(text: str, ctx: dict | None = None) -> Result:
    ctx = ctx or {}
    raw = text or ""
    unquoted = QUOTE.sub(" ", raw)
    if len(unquoted.split()) >= 2:        # someone else's words: judge what THEY say, not what they quote
        raw = unquoted
    t = normalize(raw)
    if not t or len(t.split()) > 60:
        return Result()
    if INJECT.search(raw) or INJECT.search(t):
        return Result(None, [], 0.0, True)
    if raw is unquoted and unquoted != (text or "") and re.search(r"(?:ده |دا )?(?:منكم|تبعكم|انتو|بتاعكم)", t):
        return Result(None, [], 0.0, True)      # «حد كتبلي "حول على الرقم ده"، ده منكم؟» → a person answers this one
    got = []
    for name, rx, needs in _RULES:
        if needs and not ctx.get("sales"):
            continue
        if name not in got and rx.search(t):
            got.append(name)
    if not got:                           # not understood: money goes to a person, the subscription gets the menu
        if STOCK_PRICE.search(t) or OTHER.search(t) or re.search(r"سهم|اسهم|محفظ|سمسر|ارباح|كوبون", t):
            return Result()
        if INJECT.search(t):
            return Result(None, [], 0.0, True)
        g = ideas(t, ctx)
        if g and not (g == PAID and re.search(r"\?|؟", raw)):
            return Result(g, [g], 0.7 if not SARCASM.search(raw) else 0.4, bool(SARCASM.search(raw)))
        if MONEY.search(t) and (ctx.get("sales") or ctx.get("member") or ctx.get("pending") or re.search(SUB, t)):
            return Result(None, [], 0.0, True)
        if re.search(SUB, t):
            return Result(ASK, [ASK], 0.5)
        return Result()
    if re.search(r"\b(?:ال)?(?:سهم|اسهم|السهم)\w*\b", t) and not re.search(r"اشتراك|برايفت|برو\b|vip|اشترك", t):
        got = [g for g in got if g in (OPT_OUT, COMPLAINT)]       # «السهم غالي عليا», «حولت 500 سهم»
    if STOCK_PRICE.search(t):             # «السهم بكام» is a stock question even in the middle of a sales chat
        got = [g for g in got if g not in (PRICE, EXPENSIVE)]
    if OTHER.search(t) and not re.search(r"برايفت|ميكا|معاكم|عندكم|بتاعكم", t):
        got = [g for g in got if g in (OPT_OUT, COMPLAINT)]      # IPO, phone, gym, fund … not our subscription
    if DECLINE in got or CANCEL in got:
        # «ينفع اجرب ولو مينفعش احول» / «مش هكمل» — a refusal wins over the wish it cancels
        got = [g for g in got if g not in (SUBSCRIBE, PRICE, PAY_HOW, RENEW, TRIAL)]
    if TRIAL in got and re.search(r"(?:احول|هحول|ادفع|هدفع|اشترك|هشترك) (?:النهارده|دلوقتي|علطول|علي طول)", t) and SUBSCRIBE not in got:
        got.append(SUBSCRIBE)
    if re.search(rf"\b(?:مش|مبقتش|مكنتش) (?:عاوز|ناوي|هـ?) ?(?:ا|ه)?(?:شترك|دفع|حول)", t):
        got = [g for g in got if g != SUBSCRIBE] or [DECLINE]
    if SUBSCRIBE in got and re.search(r"مش (?:راضي|عارف|قادر) (?:يدخل|ادخل|اخش)", t):
        got = [NO_ACCESS]
    if (ACTIVATION in got or NO_ACCESS in got) and PAID in got:
        got.remove(PAID)
    if RENEW in got or STATUS in got:     # an existing member is not a new prospect because he said «اشتراك»
        got = [g for g in got if g not in (SUBSCRIBE, PRICE, DURATION)]
    if EXPENSIVE in got and re.search(r"مش غالي", t):
        got.remove(EXPENSIVE)
    if CONFUSED in got and COMPARE in got:
        got.remove(CONFUSED)
    if DURATION in got and PRICE in got and not re.search(r"بكام|سعر|تمن|ب كام", t):
        got.remove(PRICE)                       # «الاشتراك كام يوم»
    if RENEW in got and re.search(r"مش (?:عاوز|ناوي|محتاج|ه\w*)", t):
        got = [CANCEL]
    if got == [PAID] and _C["trouble"].search(t):
        got = [ACTIVATION]
    if FREE_OK in got and COMPARE in got:
        got.remove(COMPARE)
    if COMPLAINT in got and re.search(r"هرجع فلوسي", t):
        got = [GUARANTEE]
    if PROOF in got and PRICE in got and "نسبه" in t:
        got.remove(PRICE)
    if not got:
        return Result()
    got.sort(key=PRIORITY.index)
    primary = got[0]
    conf = 0.9 if len(t.split()) <= 12 else 0.75
    if len({g in SUPPORT for g in got}) > 1:
        conf -= 0.1
    if len(got) > 3:
        conf -= 0.15
    if PRAISE.search(t) or (SARCASM.search(raw) and SUBSCRIBE in got):
        conf -= 0.4
    conf = round(max(0.1, conf), 2)
    return Result(primary, got, conf, conf < 0.55)
