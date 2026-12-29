"""📣 Two separate campaigns: VIP (the WhatsApp group, 535, thirty days, bot/vip_campaign.py) and PRO (ميكا برو, 149/399, seven days). Drafts only;
nothing here is on a schedule and the two products are never priced in the same post except on the comparison day.

A post goes out only when an admin previews it and presses the publish button (cron.campaign_publish), once per day
and version. A and B go to the same channel audience at different times: that is a comparison, not a randomised test.
"""
from __future__ import annotations

from html import escape

from . import crm as CRM, vip_campaign as VC

CHANNEL = "@Machvail_Elboursa"
FOOT = "<i>محتوى ومتابعة، مش توصية شراء أو بيع، ومفيش مكسب مضمون.</i>"
PRO_Q = "بتستخدم إيه أكتر في بوت ميكافيلي؟"
PRO_POLL = ["تحليل السهم", "متابعة أسهمي وتنبيهاتها", "المحفظة", "السعر العادل", "مقارنة الأسهم", "لسه ما جربتوش"]
CAMP = {"VIP": "جروب واتساب الخاص", "PRO": "ميكا برو"}
FLAG = {"PRO": "pro_campaign", "VIP": "vip_campaign"}

DAYS = {
 "PRO": {
  1: {"name": "نسمع الأول", "goal": "عدد المصوتين", "cta": "🤖 جرب البوت", "hooks": ["بتستخدم البوت في إيه؟", "سؤال سريع لأهل البورصة.", "عاوزين نعرف إيه اللي بيفيدك فعلًا."],
      "A": "البوت فيه أدوات كتير، ومش عارفين إيه منها بيفرق معاك وإيه لأ.\n\nصوّت تحت، والتصويت مجهول. ولو فيه حاجة نفسك تبقى موجودة، اكتبها للبوت بكلامك.",
      "B": "أنهي أداة في البوت بتفتحها كل يوم؟ صوّت تحت، والتصويت مجهول."},
  2: {"name": "الرد على أكتر اعتراض", "goal": "عدد اللي بدأوا كلام عن الاشتراك", "cta": "💬 اسأل البوت", "hooks": [], "A": "", "B": ""},
  3: {"name": "شوفه وهو شغال", "goal": "عدد اللي جربوا سهم بعد ما دخلوا", "cta": "🔍 جرب سهم عندك", "hooks": ["جربه على سهم إنت عارفه كويس.", "ما تصدقناش، قارن.", "30 ثانية وتحكم بنفسك."],
      "A": "خد سهم عندك وحافظ سعره، واكتب اسمه للبوت.\n\nهيرد عليك بالسعر والاتجاه وأقرب مستويات والوقف. قارنهم بشاشة شركتك.\n\nالأرقام بتتراجع من مصدرين قبل ما توصلك، ولو المصدرين مش متفقين البوت "
           "مش بيبعت رقم. والتحليل ده ببلاش.",
      "B": "اكتب للبوت اسم سهم عندك، وقارن الرد بشاشة شركتك. ببلاش ومن غير اشتراك."},
  4: {"name": "المجاني قصاد برو", "goal": "عدد اللي فتحوا الباقات", "cta": "👑 قارن الباقات", "hooks": ["المجاني فيه إيه، وبرو بيزود إيه؟", "ممكن يكون المجاني كفاية عليك.", "الفرق بالأرقام."], "A": "", "B": ""},
  5: {"name": "برو مش بيعمل إيه", "goal": "عدد الأسئلة اللي وصلت", "cta": "📚 اسأل قبل ما تشترك", "hooks": ["اللي برو مش هيعمله ليك.", "ما تشتركش لو مستني ده.", "3 حاجات لازم تعرفها قبل ما تدفع."],
      "A": "ميكا برو مش بيقولك اشتري إيه ولا بيع إمتى. مش بيدير فلوسك. ومش بيضمن مكسب.\n\nالأسعار ممكن تتأخر لحد 15 دقيقة، وفيه أسهم صغيرة أرقامها مش بتتأكد من مصدرين، فالبوت بيسكت عنها.\n\n"
           "أكتر غلطة بنشوفها: حد يشترك وما يسجلش أسهمه، فالتنبيهات مش بتوصله. لو هتشترك، سجل أسهمك أول يوم.",
      "B": "برو أدوات ومتابعة، مش توصيات ومش ضمان. ولو اشتركت، سجل أسهمك أول يوم علشان التنبيهات توصلك."},
  6: {"name": "بعد ما تشترك بيحصل إيه", "goal": "عدد اللي اختاروا باقة", "cta": "🧭 اعرف الخطوات", "hooks": ["حوّلت. طب وبعدين؟", "الخطوات من أول التحويل لحد ما تدخل.", "أكتر سؤال بيجيلنا بعد الدفع."],
      "A": "خطوات الاشتراك في ميكا برو، من غير مفاجآت:\n\n1. تختار الباقة من البوت، وبيظهرلك المبلغ ورقم المحفظة.\n2. تحوّل وتبعت صورة التحويل في نفس الشات.\n3. حد من الإدارة بيتأكد إن المبلغ وصل فعلًا.\n"
           "4. بتوصلك رسالة التفعيل ولينك جروب ميكا الخاص، واللينك ليك إنت بس.\n5. قبل ما الاشتراك يخلص بـ 3 أيام بيوصلك تذكير. مفيش تجديد تلقائي.\n\nمحدش مننا هيطلب منك رقم سري أو كود OTP. لو حد طلب، يبقى مش إحنا.",
      "B": "تختار الباقة، تحوّل، تبعت الصورة، والإدارة تتأكد وتفعّلك. تذكير قبل النهاية بـ 3 أيام ومفيش تجديد تلقائي. ومحدش هيطلب منك رقم سري."},
  7: {"name": "الدعوة", "goal": "عدد الاشتراكات الجديدة المؤكدة", "cta": "👑 تفاصيل الباقات", "hooks": ["لو البوت بقى جزء من يومك، ده اللي بعده.", "السعر والمدة واللي هتاخده، في رسالة واحدة.", "برو مش لكل الناس."], "A": "", "B": ""}},
 "VIP": VC.DAYS,
}
ANSWERS = {   # day 2: the leading real objection, else a neutral lesson
    "PRICE": (["الاشتراك غالي عليك؟ يبقى ما تشتركش.", "احسبها قبل ما تدفع.", "إمتى المجاني أحسن من الاشتراك؟"], "لو قيمة الاشتراك هتفرق معاك في مصاريف الشهر، خليك في المجاني.\n\nفي البوت المجاني: رد على أي سهم، تنبيهات سعر، متابعة "
              "محفظتك، والتقرير بعد القفل. جربه شهر، ولو حسيت إنك محتاج أكتر ساعتها فكر."),
    "PREVIOUS_BAD_EXPERIENCE": (["جربت جروبات قبل كده وندمت؟", "اللي حصلك قبل كده مش غلطتك.", "إزاي تعرف الجروب ده جد ولا لأ؟"], "لو دفعت قبل كده في جروب وما لقيتش اللي اتوعدت بيه، عندك حق تتردد.\n\nقبل ما تدفع لأي حد، وإحنا منهم: اطلب السجل "
              "كامل بالخسارة، واسأل الفلوس بتروح فين، وابعد عن أي حد يقولك «مضمون»."),
    "LACK_OF_PROOF": (["عاوز تشوف قبل ما تدفع؟ ده الصح.", "الكلام سهل. جرب بنفسك.", "سهم واحد تعرفه كويس يكفي للحكم."], "ما تدفعش على كلام. اكتب للبوت اسم أي سهم عندك وقارن الرد بشاشة شركتك.\n\nاعمل كده كام يوم وإنت مش دافع حاجة، وبعدها "
              "احكم بنفسك."),
    "UNCLEAR_PRODUCT": (["مش فاهم الفرق بين القناة والبوت وجروب واتساب؟", "تلات حاجات باسم واحد، نفرقهم؟", "قبل ما تدفع، اعرف بتدفع في إيه."], "القناة متابعة عامة ببلاش. البوت بيرد عليك إنت في الخاص على أي سهم، وببلاش برضه. والاشتراك المدفوع بيزود أدوات "
              "ومتابعة فوق ده.\n\nمش عارف محتاج أنهي؟ اكتب للبوت بتستخدمه في إيه وهو يوضحلك."),
    "TRUST": (["«هو مضمون؟» لأ.", "السؤال اللي بنجاوب عليه كل يوم.", "لو حد ضمنلك مكسب، امشي."], "أكتر سؤال بيجيلنا، وإجابته لأ. مفيش مكسب مضمون في البورصة، ومفيش حد يقدر يوعدك بيه.\n\nاللي نقدر نوعد بيه: أرقام متراجعة من مصدرين، "
              "وسجل فيه اللي وصل واللي ما وصلش."),
    "FREE_CONTENT_PREFERENCE": (["المجاني مكفيك؟ خليك فيه.", "مش كل الناس محتاجة اشتراك.", "إمتى تحتاج أكتر من المجاني؟"], "لو بتتابع سهمين تلاتة وبتشتري على مدى طويل، المجاني غالبًا هيكفيك.\n\nالاشتراك معمول للي بيتابع أسهم كتير وقت الجلسة "
              "ومحتاج التنبيه يوصله أسرع."),
    None: (["قبل ما تشترك في أي جروب، اسأل 3 أسئلة.", "3 أسئلة توفر عليك اشتراك غلط.", "لو ما ردوش على دول، احتفظ بفلوسك."], "الأسئلة دي تنفع معانا ومع غيرنا:\n\n1. فين السجل كامل، بالخسارة؟\n2. إيه اللي هاخده بالظبط، ولمدة قد إيه؟\n3. لو "
              "عندي مشكلة بعد الدفع، هكلم مين؟\n\nلو مفيش إجابة واضحة على التلاتة، احتفظ بفلوسك."),
}


def link(bot_username: str, camp: str, day: int, v: str) -> str:
    return f"https://t.me/{bot_username}?start={camp}_D{day}_{v}"


def parse(words: list[str]) -> tuple[str, int, str] | None:
    """«pro 1 b» → ("PRO", 1, "B")."""
    w = [x.upper() for x in words]
    if len(w) < 2 or w[0] not in DAYS or not w[1].isdigit() or int(w[1]) not in DAYS[w[0]] or (len(w) > 2 and w[2] not in ("A", "B")):
        return None
    return w[0], int(w[1]), w[2] if len(w) > 2 else "A"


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


def blocked(state: dict, camp: str, day: int) -> str:
    if camp == "VIP" and DAYS[camp][day]["kind"] == VC.INVITE and not CRM.S(state)["cfg"]["private"]["what"]:
        return "اكتب اللي بياخده المشترك بالظبط الأول، علشان ما نوعدش بحاجة مش موجودة: <code>/private 535 30 الوصف</code>"
    if camp == "VIP" and day in VC.LIVE and not _record(state):
        return "السجل لسه أقل من 8 قراءات خلصت، فمفيش مثال نقدر نعرضه بأمانة"
    return ""


def build(state: dict, camp: str, day: int, v: str) -> str:
    from . import mika as M, pro as PRO
    d, long = DAYS[camp][day], v == "A"
    hook, body, F, P = (d["hooks"] or [""])[0], d[v], PRO.FREE, PRO.PRO
    m1, m3 = PRO.PLANS["m1"], PRO.PLANS["m3"]
    if day == 2:
        hooks, body = ANSWERS[leading(state)]
        hook, body = hooks[0], body if long else next(x for x in body.split("\n\n") if not x.rstrip().endswith(":"))      # a short version never stops at "the following:"
    elif camp == "PRO" and day == 4:
        body = (f"<b>المجاني:</b>\nتحليل أي سهم، {F['watch']} سهم متابعة، {F['alerts']} تنبيهات، محفظة، التقرير اليومي، وتنبيه لما سهمك يتحرك {PRO.MOVE_FREE:g}%.\n\n"
                f"<b>برو بيزود:</b>\n{P['watch']} سهم متابعة، {P['alerts']} تنبيه، تنبيه الحركة عند {PRO.MOVE_PRO:g}%، تحليل عميق، مقارنة 4 أسهم، وتحركات الجلسة في الخاص قبل الجروبات.\n\n"
                "لو بتتابع أقل من 15 سهم ومش قاعد قدام الجلسة، المجاني كفاية." if long else
                f"المجاني: {F['watch']} سهم و{F['alerts']} تنبيهات. برو: {P['watch']} سهم و{P['alerts']} تنبيه وتحليل أعمق. لو المجاني مكفيك خليك فيه.")
    elif camp == "PRO" and day == 7:
        body = (f"<b>ميكا برو:</b> {m1['price']} ج لـ {m1['days']} يوم، أو {m3['price']} ج لـ {m3['days']} يوم. نفس الأدوات في الاتنين.\n\n<b>مناسب ليك لو:</b> بتتابع أسهم كتير وقت الجلسة.\n"
                "<b>مش مناسب لو:</b> مستني توصيات أو مكسب مضمون.\n\n"
                f"مش عاوز تدفع؟ {M.GOAL} من صحابك يدخلوا البوت من لينكك وتاخد {M.VIP_DAYS} يوم برو. والمجاني فاضل مجاني." if long else
                f"ميكا برو {m1['price']} ج لـ {m1['days']} يوم أو {m3['price']} ج لـ {m3['days']} يوم. أدوات ومتابعة، مش توصيات. وفيه طريقة تاخد {M.VIP_DAYS} يوم من غير دفع.")
    elif camp == "VIP" and day in VC.LIVE:
        rec = _record(state) or ""
        body = rec if long else rec.split("\n\n")[-1]
    elif camp == "VIP" and (day == 4 or d["kind"] == VC.INVITE):
        w = CRM.S(state)["cfg"]["private"]
        what = f": {escape(w['what'])}" if w["what"] else ""
        if day == 4:
            body = ("<b>القناة:</b> متابعة عامة، ببلاش.\n<b>البوت:</b> بيرد عليك في الخاص على أي سهم، ببلاش.\n"
                    f"<b>ميكا برو:</b> أدوات أكتر جوه البوت وجروب ميكا الخاص، {m1['price']} ج لـ {m1['days']} يوم.\n"
                    f"<b>جروب واتساب الخاص:</b> متابعة على واتساب، {w['price']} ج لمدة {w['days']} يوم{what}. منفصل عن برو.\n\nلو لسه بتبدأ، القناة والبوت كفاية." if long else
                    "القناة والبوت ببلاش. البرو أدوات أكتر جوه البوت. وجروب واتساب الخاص منتج تاني منفصل. مش عارف محتاج أنهي؟ اسأل البوت.")
        else:
            body = (f"<b>جروب واتساب الخاص:</b> {w['price']} ج لمدة {w['days']} يوم{what}.\n\n<b>مناسب ليك لو:</b> بتتابع السوق وقت الجلسة، وبتاخد قرارك بنفسك.\n"
                    "<b>مش مناسب لو:</b> مستني مكسب مضمون، أو هتدفع من فلوس محتاجها.\n\n"
                    "<b>الاشتراك:</b> دوس الزرار، والبوت يطلعلك واتساب الإدارة الرسمي. الدخول بعد ما المبلغ يوصل، ومفيش تجديد تلقائي." if long else
                    f"جروب واتساب الخاص {w['price']} ج لمدة {w['days']} يوم. التفاصيل ومين يناسبه ومين لأ، عند البوت.")
    return f"<b>{hook}</b>\n\n{body}\n\n{FOOT}"


def poll(camp: str, day: int, v: str) -> tuple[str, list[str]] | None:
    return None if v != "A" else (PRO_Q, PRO_POLL) if (camp, day) == ("PRO", 1) else DAYS[camp][day].get("poll")


def overview(state: dict, only: str = "") -> str:
    c, L = CRM.S(state), ["📣 <b>الحملتين، كل منتج لوحده</b>", "كله مسودات. مفيش حاجة بتنزل من غير معاينة وزرار نشر.", ""]
    for camp, days in DAYS.items():
        if only and camp != only:
            continue
        L.append(f"<b>{CAMP[camp]}</b> · النشر {'مسموح' if c['cfg'][FLAG[camp]] and not c['cfg']['paused'] else 'مقفول'}")
        for d, x in days.items():
            why, out = blocked(state, camp, d), [v for v in "AB" if f"{camp}_{d}_{v}" in c["camp"]]
            L.append(f"{'✅' if out else '⛔' if why else '📝'} {d}. {x['name']}" + (f" · {x['kind']}" if x.get("kind") else "") + (f" (نزل {' و'.join(out)})" if out else "") + (f"\n   {why}" if why and not out else ""))
        L.append("")
    return "\n".join(L + ["المعاينة: <code>/preview pro 1</code> أو <code>/preview vip 1 b</code>", "المشاهدات بتتكتب باليد، تليجرام مش بيديها للبوت: <code>/views pro 1 a 1200</code>"])


def preview(state: dict, camp: str, day: int, v: str, bot_username: str) -> str:
    d = DAYS[camp][day]
    if blocked(state, camp, day):
        return f"⛔ {CAMP[camp]}، اليوم {day} لسه مش جاهز.\n{blocked(state, camp, day)}"
    hooks = ANSWERS[leading(state)][0] if day == 2 else d["hooks"]
    q = poll(camp, day, v)
    extra = f"\n📊 ومعاه تصويت مجهول: {q[0]}\n" + "\n".join("• " + x for x in q[1]) if q else ""
    return (f"👀 <b>{CAMP[camp]} · اليوم {day} · نسخة {v}</b>\nالهدف: {d['goal']}\nبدايات تانية: {' / '.join(hooks[1:]) or '—'}\n"
            f"الزرار: {d['cta']}\nاللينك: {link(bot_username, camp, day, v)}{extra}\n\n━━━━━━━━\n{build(state, camp, day, v)}")


def funnel(state: dict, code: str) -> dict:
    """What happened after people pressed Start from this link. Clicks that never pressed Start are invisible to Telegram bots."""
    from . import pro as PRO
    c, users = CRM.S(state), (CRM.S(state)["starts"].get(code) or {}).get("all", [])
    def after(uid):   # noqa: E306
        t = next((x[1] for x in c["leads"].get(uid, {}).get("src", []) if x[0] == code), None)
        return {e[1] for e in c["leads"].get(uid, {}).get("ev", []) if t and e[0] >= t}
    ev = {u: after(u) for u in users}
    pays = [p for p in PRO.S(state)["pay"].values() if p.get("src") == code]
    ok, hand = [p for p in pays if p["status"] == "approved"], [x for x in c["sales"] if x.get("src") == code and not x.get("back")]
    pend = (state.get("ref") or {}).get("pending") or []
    return {"starts": len(users), "q": sum(bool(e & CRM.QUALIFIED) for e in ev.values()), "select": sum("SELECT" in e for e in ev.values()), "sent": len(pays), "ok": len(ok), "hand": len(hand),
            "active": sum(p["uid"] not in pend for p in ok), "money": sum(p["price"] for p in ok) + sum(x["price"] for x in hand)}


def results(state: dict) -> str:
    rows, c = [], CRM.S(state)
    for code in sorted(set(c["starts"]) | {f"{k.split('_')[0]}_D{k.split('_', 1)[1]}" for k in c["camp"] if k.count("_") == 2}):
        camp, d, v = code.split("_")
        x, views = funnel(state, code), (c["camp"].get(f"{camp}_{d[1:]}_{v}") or {}).get("views")
        paid = x["ok"] + x["hand"]
        L = [f"<b>{code}</b>", f"دخلوا البوت: {x['starts']}", f"سألوا عن الاشتراك: {CRM.rate(x['q'], x['starts'])}", f"اختاروا باقة: {x['select']} · بعتوا تحويل: {x['sent']} · اتأكد: {x['ok']} · اتفعل: {x['active']}",
             f"دفعوا من اللي سألوا: {CRM.rate(paid, x['q'])} · {x['money']:,} ج" + (f" · {x['money'] / x['q']:,.0f} ج لكل سائل" if x["q"] else "")]
        L.append(f"المشاهدات: {views:,} (مشاهدات، مش أشخاص) · {x['starts'] / views * 1000:.1f} دخول و{x['money'] / views * 1000:,.0f} ج لكل 1000" if views else "المشاهدات: لسه ما اتكتبتش")
        rows.append("\n".join(L))
    return "\n\n".join(rows) or "لسه محدش دخل من لينكات الحملة."


def experiment(state: dict) -> str:
    """The one real random test: the main button's wording, fixed per person. Outcome = picked a plan afterwards."""
    from . import intent as I
    c, n, k = CRM.S(state), {"A": 0, "B": 0}, {"A": 0, "B": 0}
    for uid, p in c["leads"].items():
        if p.get("cta") in n:
            n[p["cta"]] += 1
            k[p["cta"]] += any(e[1] == "SELECT" and e[0] >= p["cta_at"] for e in p["ev"])
    L = ["🧪 <b>تجربة كلام الزرار</b> (كل شخص بيشوف نسخة واحدة ثابتة)",
         f"A «شوف الباقات»: {CRM.rate(k['A'], n['A'])}", f"B «اختار باقتك»: {CRM.rate(k['B'], n['B'])}"]
    if min(n.values()) < 100:
        L.append(f"\nلسه بدري نحكم: محتاجين 100 شخص على الأقل في كل نسخة، وعندنا {n['A']} و{n['B']}.")
    else:
        a, b = CRM.wilson(k["A"], n["A"]), CRM.wilson(k["B"], n["B"])
        L.append("\nالفرق واضح لصالح " + ("A" if a[0] > b[1] else "B") + "." if a[0] > b[1] or b[0] > a[1] else "\nالفرق مش واضح، المدى بتاعهم متداخل.")
    return "\n".join(L) + ("\n\n📣 <b>نسخ الحملة</b> (نفس جمهور القناة شايف الاتنين، فدي مقارنة مش تجربة عشوائية)\n\n" + results(state))
