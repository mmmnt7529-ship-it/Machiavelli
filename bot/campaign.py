"""📣 The seven-day campaign: texts, tracking links, and what blocks each day. Nothing here is on a schedule.

A post goes out only when an admin previews it and presses the publish button (cron.campaign_publish), once per day
and version. A and B go to the same channel audience at different times: that is a comparison, not a randomised test.
"""
from __future__ import annotations

from html import escape

from . import crm as CRM

CHANNEL = "@Machvail_Elboursa"
FOOT = "<i>محتوى ومتابعة، مش توصية شراء أو بيع، ومفيش مكسب مضمون.</i>"
POLL_Q = "إيه أكتر حاجة موقفاك عن الاشتراك في البرايفت؟"
POLL = ["محتاج أشوف يوم شغل كامل", "عندي تجربة سابقة مش كويسة", "الاشتراك غالي عليا", "مش فاهم الفرق بين الخدمات",
        "محتاج أعرف طريقة تقييم النتائج", "المجاني مكفيني", "مشترك بالفعل"]

DAYS = {
    1: {"name": "نسمع الأول", "goal": "عدد المصوتين، وعدد اللي كتبوا سببهم للبوت", "cta": "✍️ اكتب سببك للبوت",
        "hooks": ["سؤال من غير مجاملة.", "عاوزين نعرف رأيك إنت، مش رأي اللي مشترك.", "قبل ما نكتب كلمة عن البرايفت، عندنا سؤال."],
        "A": "بقالك فترة معانا في القناة، ولسه ما دخلتش البرايفت؟ عاوزين نعرف ليه.\n\nالتصويت تحت مجهول، محدش بيشوف مين اختار إيه. "
             "ولو سببك مش في الاختيارات، اكتبه للبوت بكلامك.\n\nاللي هيطلع الأول هو اللي هنرد عليه بكرة.",
        "B": "إيه اللي موقفك عن البرايفت؟ صوّت تحت، والتصويت مجهول. وأكتر سبب هنرد عليه بكرة."},
    2: {"name": "الرد على أكتر اعتراض", "goal": "عدد اللي بدأوا كلام عن الاشتراك", "cta": "💬 اسأل البوت", "hooks": [], "A": "", "B": ""},
    3: {"name": "السجل زي ما هو", "goal": "عدد اللي طلبوا يشوفوا مثال", "cta": "🔍 جرب بنفسك",
        "hooks": ["السجل كامل، بالغلط قبل الصح.", "أي حد يقدر يوريك اللي كسب. ده اللي خسر كمان.", "رقم واحد أهم من ألف سكرين شوت."],
        "A": "", "B": ""},
    4: {"name": "الفرق بين الخدمات", "goal": "عدد اللي سألوا عن السعر أو الفرق", "cta": "❓ اسأل عن الفرق",
        "hooks": ["القناة، البوت، البرايفت: مين فيهم ليك؟", "ناس كتير بتتلخبط بين التلاتة.", "ممكن تكون محتاج المجاني بس."],
        "A": "", "B": ""},
    5: {"name": "لما الفكرة تفشل", "goal": "عدد الأسئلة اللي وصلت للبوت", "cta": "📚 اسأل عن أي مصطلح",
        "hooks": ["الفكرة ممكن تفشل. وبعدين؟", "أهم سطر في أي خطة هو: هخرج فين لو غلطت؟", "مفيش حد صح على طول في البورصة."],
        "A": "أي فكرة في البورصة ممكن تفشل، مهما كان شكلها حلو.\n\nعلشان كده كل قراءة عندنا بيبقى معاها مستوى وقف: السعر اللي لو السهم نزل تحته تبقى "
             "الفكرة غلط. لما ده بيحصل بتتسجل في السجل إنها وصلت للوقف، وبتفضل موجودة فيه.\n\nقبل أي عملية اسأل نفسك 3 أسئلة: هخرج فين لو غلطت؟ "
             "هخسر كام جنيه ساعتها؟ وأقدر أتحملهم؟ لو مفيش إجابة، يبقى لسه بدري على الدخول.",
        "B": "كل فكرة ليها مستوى وقف. لو السعر كسره، الفكرة غلط وبتتسجل كده في السجل. اعرف هتخرج فين قبل ما تدخل."},
    6: {"name": "بعد ما تشترك بيحصل إيه", "goal": "عدد اللي طلبوا طريقة الدفع", "cta": "🧭 اعرف الخطوات",
        "hooks": ["حوّلت. طب وبعدين؟", "الخطوات من أول التحويل لحد ما تدخل.", "أكتر سؤال بيجيلنا بعد الدفع."],
        "A": "خطوات الاشتراك في ميكا برو، من غير مفاجآت:\n\n1. تختار الباقة من البوت، وبيظهرلك المبلغ ورقم المحفظة.\n2. تحوّل وتبعت صورة التحويل في نفس الشات.\n"
             "3. حد من الإدارة بيتأكد إن المبلغ وصل فعلًا.\n4. بتوصلك رسالة التفعيل ولينك جروب ميكا الخاص، واللينك ليك إنت بس.\n"
             "5. قبل ما الاشتراك يخلص بـ 3 أيام بيوصلك تذكير. مفيش تجديد تلقائي.\n\nمحدش مننا هيطلب منك رقم سري أو كود OTP. لو حد طلب، يبقى مش إحنا.",
        "B": "تختار الباقة، تحوّل، تبعت الصورة، والإدارة تتأكد وتفعّلك. تذكير قبل النهاية بـ 3 أيام ومفيش تجديد تلقائي. ومحدش هيطلب منك رقم سري."},
    7: {"name": "الدعوة", "goal": "عدد الاشتراكات الجديدة المؤكدة", "cta": "👑 تفاصيل الاشتراك",
        "hooks": ["لو حابب تكمل معانا، دي كل التفاصيل.", "السعر والمدة واللي هتاخده، في رسالة واحدة.", "الاشتراك ده مش لكل الناس."],
        "A": "", "B": ""},
}
ANSWERS = {   # day 2: the leading real objection, else a neutral lesson
    "PRICE": (["الاشتراك غالي عليك؟ يبقى ما تشتركش."], "لو قيمة الاشتراك هتفرق معاك في مصاريف الشهر، خليك في المجاني.\n\nفي البوت المجاني: رد على أي سهم، تنبيهات سعر، متابعة "
              "محفظتك، والتقرير بعد القفل. جربه شهر، ولو حسيت إنك محتاج أكتر ساعتها فكر."),
    "PREVIOUS_BAD_EXPERIENCE": (["جربت جروبات قبل كده وندمت؟"], "لو دفعت قبل كده في جروب وما لقيتش اللي اتوعدت بيه، عندك حق تتردد.\n\nقبل ما تدفع لأي حد، وإحنا منهم: اطلب السجل "
              "كامل بالخسارة، واسأل الفلوس بتروح فين، وابعد عن أي حد يقولك «مضمون»."),
    "LACK_OF_PROOF": (["عاوز تشوف قبل ما تدفع؟ ده الصح."], "ما تدفعش على كلام. اكتب للبوت اسم أي سهم عندك وقارن الرد بشاشة شركتك.\n\nاعمل كده كام يوم وإنت مش دافع حاجة، وبعدها "
              "احكم بنفسك."),
    "UNCLEAR_PRODUCT": (["مش فاهم الفرق بين القناة والبوت والبرايفت؟"], "القناة متابعة عامة ببلاش. البوت بيرد عليك إنت في الخاص على أي سهم، وببلاش برضه. والاشتراك المدفوع بيزود أدوات "
              "ومتابعة فوق ده.\n\nمش عارف محتاج أنهي؟ اكتب للبوت بتستخدمه في إيه وهو يوضحلك."),
    "TRUST": (["«هو مضمون؟» لأ."], "أكتر سؤال بيجيلنا، وإجابته لأ. مفيش مكسب مضمون في البورصة، ومفيش حد يقدر يوعدك بيه.\n\nاللي نقدر نوعد بيه: أرقام متراجعة من مصدرين، "
              "وسجل فيه اللي وصل واللي ما وصلش."),
    "FREE_CONTENT_PREFERENCE": (["المجاني مكفيك؟ خليك فيه."], "لو بتتابع سهمين تلاتة وبتشتري على مدى طويل، المجاني غالبًا هيكفيك.\n\nالاشتراك معمول للي بيتابع أسهم كتير وقت الجلسة "
              "ومحتاج التنبيه يوصله أسرع."),
    None: (["قبل ما تشترك في أي جروب، اسأل 3 أسئلة."], "الأسئلة دي تنفع معانا ومع غيرنا:\n\n1. فين السجل كامل، بالخسارة؟\n2. إيه اللي هاخده بالظبط، ولمدة قد إيه؟\n3. لو "
              "عندي مشكلة بعد الدفع، هكلم مين؟\n\nلو مفيش إجابة واضحة على التلاتة، احتفظ بفلوسك."),
}


def link(bot_username: str, day: int, v: str) -> str:
    return f"https://t.me/{bot_username}?start=MR_D{day}_{v}"


def leading(state: dict) -> str | None:
    """The top objection from real conversations; None when there is little data (<10 people) or a tie."""
    o = {}
    for p in CRM.S(state)["leads"].values():
        for k in p.get("obj", {}):
            o[k] = o.get(k, 0) + 1
    top = sorted(o.items(), key=lambda x: -x[1])
    if not top or sum(o.values()) < 10 or (len(top) > 1 and top[0][1] == top[1][1]):
        return None
    return top[0][0]


def _record(state: dict) -> str | None:
    """The last 8 finished readings in the order they ended, whatever the result. Under 8 → not enough to show."""
    done = [x for x in (state.get("calls") or {}).get("closed", []) if x.get("closed")]
    if len(done) < 8:
        return None
    ar = {"t1": "وصل للهدف الأول", "t2": "وصل للهدف التاني", "stop": "وصل للوقف", "expired": "المدة خلصت من غير هدف"}
    last = done[-8:]
    hit, stop = sum(x["result"] in ("t1", "t2") for x in done), sum(x["result"] == "stop" for x in done)
    return ("آخر 8 قراءات خلصت، بترتيبها ومن غير اختيار:\n\n"
            + "\n".join(f"{x['sym']} · من {x['date']} لـ {x['closed']} · {ar[x['result']]}" for x in last)
            + f"\n\nالسجل كله: {len(done)} قراءة خلصت، {hit} وصلوا لهدف، {stop} وصلوا للوقف، و{len(done) - hit - stop} مدتهم خلصت من غير هدف.")


def blocked(state: dict, day: int) -> str:
    if day in (4, 7) and not CRM.S(state)["cfg"]["private"]["ok"]:
        return "أكد سعر البرايفت ومدته الأول: <code>/private 535 30 اللي بياخده المشترك</code>"
    if day == 3 and not _record(state):
        return "السجل لسه أقل من 8 قراءات خلصت، فمفيش مثال نقدر نعرضه بأمانة"
    return ""


def build(state: dict, day: int, v: str) -> str:
    d = DAYS[day]
    hook, body = (d["hooks"] or [""])[0], d[v]
    v_long = v == "A"
    if day == 2:
        hooks, body = ANSWERS[leading(state)]
        hook = hooks[0]
        body = body if v_long else body.split("\n\n")[0]
    elif day == 3:
        rec = _record(state) or ""
        body = rec if v_long else rec.split("\n\n")[-1]
    elif day in (4, 7):
        from . import pro as PRO
        w = CRM.S(state)["cfg"]["private"]
        what = f": {escape(w['what'])}" if w["what"] else ""
        if day == 4:
            body = ("<b>القناة:</b> متابعة عامة، ببلاش.\n<b>البوت:</b> بيرد عليك في الخاص على أي سهم، ببلاش.\n"
                    f"<b>ميكا برو:</b> أدوات أكتر جوه البوت وجروب ميكا الخاص، {PRO.PLANS['m1']['price']} ج في الشهر.\n"
                    f"<b>البرايفت:</b> {w['price']} ج لمدة {w['days']} يوم{what}.\n\n"
                    "لو لسه بتبدأ، القناة والبوت كفاية." if v_long else
                    "القناة والبوت ببلاش. البرو أدوات أكتر جوه البوت. والبرايفت جروب متابعة منفصل. مش عارف محتاج أنهي؟ اسأل البوت.")
        else:
            body = (f"<b>البرايفت:</b> {w['price']} ج لمدة {w['days']} يوم{what}.\n\n"
                    "<b>مناسب ليك لو:</b> بتتابع السوق وقت الجلسة، وبتاخد قرارك بنفسك.\n"
                    "<b>مش مناسب لو:</b> مستني مكسب مضمون، أو هتدفع من فلوس محتاجها.\n\n"
                    "<b>الاشتراك:</b> كلم الإدارة من البوت، والتفعيل بعد التأكد إن المبلغ وصل. ولو حصلت أي مشكلة ابعتها لنفس البوت." if v_long else
                    f"البرايفت {w['price']} ج لمدة {w['days']} يوم. التفاصيل ومين يناسبه ومين لأ، عند البوت.")
    return f"<b>{hook}</b>\n\n{body}\n\n{FOOT}"


def overview(state: dict) -> str:
    c = CRM.S(state)
    L = ["📣 <b>حملة السبع أيام</b>", "مفيش حاجة بتنزل لوحدها. كل بوست بمعاينة وزرار نشر.", ""]
    for d, x in DAYS.items():
        why = blocked(state, d)
        out = [v for v in "AB" if f"{d}_{v}" in c["camp"]]
        L.append(f"{'✅' if out else '⛔' if why else '📝'} اليوم {d}: {x['name']}" + (f" (نزل {' و'.join(out)})" if out else ""))
        if why and not out:
            L.append(f"   {why}")
    return "\n".join(L + ["", "المعاينة: <code>/preview 1</code> أو <code>/preview 1 B</code>",
                          "المشاهدات بتتكتب باليد، تليجرام مش بيديها للبوت: <code>/views 1 A 1200</code>"])


def preview(state: dict, day: int, v: str, bot_username: str) -> str:
    d = DAYS[day]
    if blocked(state, day):
        return f"⛔ اليوم {day} لسه مش جاهز.\n{blocked(state, day)}"
    hooks = ANSWERS[leading(state)][0] if day == 2 else d["hooks"]
    extra = "\n📊 ومعاه تصويت مجهول من 7 اختيارات" if day == 1 and v == "A" else ""
    return (f"👀 <b>معاينة اليوم {day} · نسخة {v}</b>\nالهدف: {d['goal']}\nبدايات تانية: {' / '.join(hooks[1:]) or '—'}\n"
            f"الزرار: {d['cta']}\nاللينك: {link(bot_username, day, v)}{extra}\n\n━━━━━━━━\n{build(state, day, v)}")


def results(state: dict) -> str:
    c = CRM.S(state)
    from . import pro as PRO
    rows = []
    for d in DAYS:
        for v in "AB":
            code, s, post = f"MR_D{d}_{v}", c["starts"].get(f"MR_D{d}_{v}"), c["camp"].get(f"{d}_{v}")
            if not s and not post:
                continue
            users = (s or {}).get("all", [])
            def after(uid):   # noqa: E306  (only what happened after they came from this link)
                t = next((x[1] for x in c["leads"].get(uid, {}).get("src", []) if x[0] == code), None)
                return {e[1] for e in c["leads"].get(uid, {}).get("ev", []) if t and e[0] >= t}
            q = [u for u in users if after(u) & CRM.QUALIFIED]
            pays = [p for _, p in PRO.S(state)["pay"].items() if p["status"] == "approved" and p.get("src") == code]
            hand = [x for x in c["sales"] if x.get("src") == code]
            money = sum(p["price"] for p in pays) + sum(x["price"] for x in hand)
            views = (post or {}).get("views")
            L = [f"<b>{code}</b>", f"دخلوا البوت: {len(users)} (أول مرة نعرفهم من هنا: {len((s or {}).get('first', []))})",
                 f"سألوا عن الاشتراك: {CRM.rate(len(q), len(users))}", f"دفعوا: {len(pays) + len(hand)} · {money:,} ج"]
            L.append(f"المشاهدات: {views:,} · {money / views * 1000:,.0f} ج لكل 1000 مشاهدة" if views else "المشاهدات: لسه ما اتكتبتش")
            rows.append("\n".join(L))
    return "\n\n".join(rows) or "لسه محدش دخل من لينكات الحملة."


def experiment(state: dict) -> str:
    """The one real random test: the main button's wording, fixed per person. Outcome = picked a plan afterwards."""
    from . import intent as I
    c, n, k = CRM.S(state), {"A": 0, "B": 0}, {"A": 0, "B": 0}
    for uid, p in c["leads"].items():
        if p.get("cta") in n:
            n[p["cta"]] += 1
            k[p["cta"]] += any(e[1] == I.PAY_HOW and e[0] >= p["cta_at"] for e in p["ev"])
    L = ["🧪 <b>تجربة كلام الزرار</b> (كل شخص بيشوف نسخة واحدة ثابتة)",
         f"A «شوف الباقات»: {CRM.rate(k['A'], n['A'])}", f"B «اختار باقتك»: {CRM.rate(k['B'], n['B'])}"]
    if min(n.values()) < 100:
        L.append(f"\nلسه بدري نحكم: محتاجين 100 شخص على الأقل في كل نسخة، وعندنا {n['A']} و{n['B']}.")
    else:
        a, b = CRM.wilson(k["A"], n["A"]), CRM.wilson(k["B"], n["B"])
        L.append("\nالفرق واضح لصالح " + ("A" if a[0] > b[1] else "B") + "." if a[0] > b[1] or b[0] > a[1] else "\nالفرق مش واضح، المدى بتاعهم متداخل.")
    return "\n".join(L) + ("\n\n📣 <b>نسخ الحملة</b> (نفس جمهور القناة شايف الاتنين، فدي مقارنة مش تجربة عشوائية)\n\n" + results(state))
