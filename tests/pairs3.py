"""Third set (WhatsApp group questions), written after the rules above and run once before any fix."""
SET = [(a, b, tuple(c.split())) for a, b, c in [
 ("جروب الواتس ده فيه ايه", "", "BENEFITS ASK"), ("عايز رقم الواتساب", "", "HUMAN SUBSCRIBE ASK PAY_HOW"), ("ضيفني في جروب الواتساب", "", "SUBSCRIBE"), ("انا في جروب الواتساب وعايز اجدد", "", "RENEW"),
 ("الواتساب بكام في الشهر", "", "PRICE"), ("بتعملوا ايه في الجروب الخاص", "", "BENEFITS"), ("فيه متابعة لحظية في الجروب", "", "BENEFITS ASK"), ("الجروب الخاص بيدي توصيات", "", "BENEFITS ASK GUARANTEE"),
 ("ممكن ادخل الواتساب يومين اشوف", "", "TRIAL"), ("ادخل ببلاش يوم واقرر", "s", "TRIAL"), ("الشهر ب 535 كتير", "", "EXPENSIVE"), ("فيه خصم لو شهرين", "s", "PRICE EXPENSIVE ASK"),
 ("دخلوني الجروب دفعت", "", "ACTIVATION NO_ACCESS PAID"), ("بعت الفلوس ومحدش رد عليا", "", "ACTIVATION COMPLAINT PAID"), ("حولت 535 دلوقتي", "", "PAID ACTIVATION"), ("محتاج احول 535 لمين", "", "PAY_HOW"),
 ("خرجت من جروب الواتساب بالغلط", "", "NO_ACCESS ACTIVATION HUMAN ASK"), ("مش عايز اكمل في الجروب الخاص", "", "CANCEL DECLINE"), ("اشتراكي في الواتساب بيخلص امتى", "", "STATUS"), ("فاضلي كام يوم في الاشتراك", "", "STATUS"),
 ("ايه اللي يخليني اشترك معاكم", "", "WHY_US BENEFITS TRUST"), ("انتو احسن من غيركم في ايه", "", "WHY_US COMPARE TRUST"), ("كام واحد في الجروب", "", "ASK PROOF _"), ("مين بيتابع معانا في الجروب الخاص", "", "BENEFITS ASK HUMAN"),
 ("السهم خسرني كتير", "", "_"), ("اعمل ايه في سهم خسران", "", "_"), ("سعر الدهب بكام", "", "_"), ("CIB بكام دلوقتي", "", "_"), ("واتساب واقع عندي", "", "_ ASK"), ("شكرا يا ميكا", "", "_"),
 ("لو خسرت ترجعوا الاشتراك", "s", "GUARANTEE COMPLAINT"), ("نسبة النجاح كام", "s", "PROOF GUARANTEE"), ("عندكم سجل صفقات", "", "PROOF"), ("هل المتابعة وقت الجلسة", "s", "BENEFITS ASK DURATION"),
 ("3yz ashtrek fel whatsapp", "", "SUBSCRIBE"), ("el eshterak bkam", "", "PRICE"), ("عاوز اكلم حد من الادارة", "", "HUMAN"), ("وقفوا الرسايل دي", "", "OPT_OUT"), ("مش فاهم البوت ولا الجروب اللي بفلوس", "", "CONFUSED COMPARE"), ("هستنى الراتب واكلمكم", "s", "LATER DECLINE"),
]]
