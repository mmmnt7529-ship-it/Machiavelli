"""🛰 Admin side of the CRM: text screens for Telegram and the private dashboard file. Read-only except where named."""
from __future__ import annotations

import csv
import io
import json
import logging
import re
import resource
from collections import deque
from datetime import datetime, timedelta, timezone
from html import escape

from . import crm as CRM, intent as I

MAX = 12


class Errors(logging.Handler):
    """Last errors of this run, for /errors. Numbers that could be a person or a phone are masked."""
    def __init__(self):
        super().__init__(logging.WARNING)
        self.rows, self.n = deque(maxlen=30), 0

    def emit(self, r):
        self.n += r.levelno >= logging.ERROR
        exc = f" · {r.exc_info[0].__name__}: {r.exc_info[1]}" if r.exc_info and r.exc_info[0] else ""
        self.rows.append(f"{datetime.now(CRM.TZ):%H:%M} {r.levelname} {re.sub(r'-?[0-9]{6,}', '#', (r.getMessage() + exc))[:180]}")


ERR = Errors()


def who(state: dict, uid) -> str:
    n = (state.get("users", {}).get(str(uid)) or {}).get("name") or "عضو"
    return f"<a href=\"tg://user?id={int(uid)}\">{escape(n)}</a> <code>{uid}</code>"


def _rows(state: dict, stages: set[str] | None = None) -> list[tuple[str, str, int, int]]:
    out = [(u, CRM.stage(state, u), CRM.intent_score(p)[0], CRM.support_score(state, u)) for u, p in CRM.S(state)["leads"].items()]
    from . import pro as PRO
    known = {r[0] for r in out}
    for u in set(PRO.S(state)["paid"]) | {str(p["uid"]) for p in PRO.S(state)["pay"].values()}:
        if u not in known:
            out.append((u, CRM.stage(state, u), 0, CRM.support_score(state, u)))
    return [r for r in out if not stages or r[1] in stages]


def _list(state: dict, title: str, rows: list, extra=None, empty: str = "مفيش حد دلوقتي.") -> str:
    L = [f"<b>{title}</b> ({len(rows)})", ""]
    for u, st, sc, sup in rows[:MAX]:
        p = CRM.lead(state, u, make=False) or {}
        L.append(f"• {who(state, u)} · {CRM.STAGES[st][0]}" + (f" · {extra(u, p, sc, sup)}" if extra else ""))
        if p.get("msg"):
            L.append(f"   «{escape(p['msg'][:90])}»")
    if not rows:
        L.append(empty)
    if len(rows) > MAX:
        L.append(f"… و{len(rows) - MAX} كمان. كلهم في /dashboard")
    return "\n".join(L)


def customer(state: dict, uid: str) -> str:
    p = CRM.lead(state, uid, make=False)
    st = CRM.stage(state, uid)
    if not p:
        return f"مفيش محادثة متسجلة للرقم ده. حالته: {CRM.STAGES[st][0]}"
    sc, parts = CRM.intent_score(p)
    L = [f"👤 {who(state, uid)}", f"المرحلة: <b>{CRM.STAGES[st][0]}</b>",
         f"الاهتمام: <b>{sc}</b> من 100 ({CRM.band(sc)}) · النشاط {CRM.engagement_score(state, uid)} · الاستعجال {CRM.support_score(state, uid)}"]
    L += [f"   +{w:.0f} {CRM.WHY[n]} ({CRM.cairo(at)})" for n, w, at in parts]
    o = CRM.objection(p)
    L.append(f"اعتراض مفتوح: {CRM.OBJ_AR[o] if o else '—'}")
    if p.get("ticket"):
        L.append(f"⚠️ مشكلة: {CRM.TICKET_AR[p['ticket']['kind']]} من {CRM.cairo(p['ticket']['at'])}")
    L += [f"المصدر: {' ← '.join(s[0] for s in p['src']) or 'مباشر'}",
          f"موافقة المتابعة: {({'in': 'موافق', 'out': 'رافض'}).get(p.get('consent'), 'ما اتسألش')}",
          f"آخر رسالة منه: {CRM.cairo(p.get('last_in'))}" + (f"\n«{escape(p['msg'])}»" if p.get("msg") else ""),
          f"آخر رد مننا: {CRM.cairo(p.get('last_out'))}"]
    L += [f"📝 {escape(n[1])} ({CRM.cairo(n[0])})" for n in p.get("notes", [])[-3:]]
    return "\n".join(L + ["", f"<b>المقترح:</b> {CRM.next_step(state, uid)}", "",
                          f"<code>/reply {uid} </code>ردك · <code>/note {uid} </code>ملاحظة · <code>/done {uid}</code> اتحلت"])


def radar(state: dict, days: int = 1, off: int = 0) -> str:
    n = CRM.numbers(state, days, off)
    aud = CRM.audience(state)
    rows = _rows(state)
    hot = [r for r in rows if CRM.eligible(state, r[0])[0] and r[2] >= 65]
    title = "تقرير اليوم" if days == 1 and not off else "تقرير امبارح" if days == 1 else f"آخر {days} يوم"
    top = next(iter(n["objections"].items()), None)
    wait = [r for r in rows if r[1] in ("PAYMENT_REVIEW_PENDING", "ACTIVATION_PENDING", "SUPPORT_REQUIRED", "HUMAN_REVIEW")]
    todo = (f"خلّص الـ {len(wait)} اللي مستنيين رد أو تفعيل قبل أي حاجة: /support و/payments" if wait else
            f"كلم الـ {len(hot)} المهتمين جدًا: /hot" if hot else
            "شغّل أول يوم في الحملة: /preview vip 1" if not CRM.S(state)["camp"] else "مفيش حاجة مستعجلة")
    return "\n".join([
        "🛰 <b>رادار ميكافيلي</b>", title, "", f"المستخدمين المتاحين: <b>{aud[0][1]:,}</b>",
        f"اتكلموا عن الاشتراك: <b>{n['qualified']}</b>", f"مهتمين جدًا دلوقتي: <b>{len(hot)}</b>",
        f"سألوا عن السعر: {n['price']} · عاوزين تجربة: {n['trial']} · طلبوا الدفع: {n['pay_how']}",
        f"مستنيين مراجعة أو رد: <b>{len(wait)}</b>",
        f"اشتراكات مؤكدة: <b>{n['paid'] + n['hand']}</b> (جديد {n['new_paid']})", f"إيراد مؤكد: <b>{n['revenue'] - n['refunds']:,} ج</b>",
        f"أكبر اعتراض: {CRM.OBJ_AR[top[0]] + f' ({top[1]})' if top else 'مفيش بيانات كفاية'}",
        "متوسط وقت حل المشاكل: " + (f"{n['hours']:.1f} ساعة" if n["hours"] is not None else "مفيش مشاكل اتقفلت"),
        "", f"<b>المقترح:</b> {todo}", "", f"<i>البيانات من أول تشغيل النظام {CRM.cairo(CRM.S(state)['since'])}. اشتراكات جروب واتساب مش داخلة "
        "غير لو سجلتها بـ /sale.</i>"])


def audience_text(state: dict) -> str:
    return (f"👥 <b>الجمهور الحقيقي</b> · {'الإنتاج' if CRM.origin(state)['env'] == 'production' else '⚠️ بيئة تجربة'}\nاتحسب {datetime.now(CRM.TZ):%Y-%m-%d %H:%M}\n\n"
            + "\n".join(f"• {n}: <b>{'مش مسجل' if v is None else f'{v:,}'}</b>\n   <i>{s}</i>" for n, v, s in CRM.audience(state))
            + "\n\n<i>«مش مسجل» غير الصفر: معناها إن البوت ما عندوش الرقم.</i>")


def draft(state: dict) -> str:
    from . import campaign as CP
    q = CP.poll("VIP", 1, "A")
    return CP.build(state, "VIP", 1, "A") + "\n\n📊 " + q[0] + "\n" + "\n".join("• " + x for x in q[1])


def text(state: dict, cmd: str, arg: str, bot_username: str = "") -> str | None:
    """Every read-only admin screen; None = not one of ours."""
    from . import campaign as CP, pro as PRO
    c = CRM.S(state)
    score = lambda u, p, sc, sup: f"{sc} ({CRM.band(sc)})"   # noqa: E731
    if cmd == "/radar":
        d = {"امبارح": (1, 1), "7": (7, 0), "30": (30, 0)}.get(arg.strip(), (1, 0))
        return radar(state, *d)
    if cmd == "/today":
        rows = sorted((r for r in _rows(state) if r[3] or (r[2] >= 40 and CRM.eligible(state, r[0])[0])), key=lambda r: (-r[3], -r[2]))
        return _list(state, "📌 شغل النهارده بالترتيب", rows, lambda u, p, sc, sup: CRM.next_step(state, u), "مفيش حد مستني حاجة.")
    if cmd == "/hot":
        rows = sorted((r for r in _rows(state) if r[2] >= 40 and CRM.eligible(state, r[0])[0]), key=lambda r: -r[2])
        return _list(state, "🔥 المهتمين بالاشتراك", rows, score) + "\n\n<i>النقاط ترتيب للأولوية، مش احتمال شراء. المشتركين الحاليين والسابقين مش في القايمة دي.</i>"
    if cmd == "/who":
        return customer(state, arg.strip()) if arg.strip().isdigit() else "اكتب كده: <code>/who 123456789</code>"
    if cmd == "/objections":
        n = CRM.numbers(state, 30)
        L = ["🧱 <b>الاعتراضات</b> · آخر 30 يوم", ""]
        for k, v in n["objections"].items():
            has = [p for p in c["leads"].values() if k in p.get("obj", {})]
            moved = sum(1 for p in has if any(e[1] in (I.PAY_HOW, I.SUBSCRIBE) and e[0] > p["obj"][k]["last"] for e in p["ev"]))
            L.append(f"• {CRM.OBJ_AR[k]}: {v} شخص · كمّل بعده للاشتراك أو الدفع: {CRM.rate(moved, len(has))}")
        return "\n".join(L) if n["objections"] else "🧱 لسه مفيش اعتراضات متسجلة."
    if cmd in ("/support", "/unanswered"):
        rows = sorted((r for r in _rows(state) if r[3]), key=lambda r: -r[3])
        t = _list(state, "🛟 مستنيين رد أو حل", rows, lambda u, p, sc, sup: (CRM.TICKET_AR[p["ticket"]["kind"]] + " من " + CRM.cairo(p["ticket"]["at"]))
                  if p.get("ticket") else "تحويل تحت المراجعة", "مفيش مشاكل مفتوحة.")
        return t + ("\n\nالأسئلة اللي البوت ما فهمهاش: /unknown" if cmd == "/unanswered" else "")
    if cmd == "/payments":
        L = ["💳 <b>التحويلات</b>", ""]
        ar = {"waiting": "⏳ مستني", "approved": "✅ اتأكد", "rejected": "❌ اترفض", "refunded": "↩️ رجع"}
        for pid, p in list(PRO.S(state)["pay"].items())[-15:][::-1]:
            L.append(f"#{pid} {ar[p['status']]} · {p['price']} ج · {p['at']} · {who(state, p['uid'])}" + (f" · ⚠️ نفس صورة #{p['dup']}" if p.get("dup") else ""))
        return "\n".join(L + ["", "رجّعت فلوس لحد؟ <code>/refund رقم_التحويل</code>"]) if len(L) > 2 else "💳 لسه مفيش تحويلات."
    if cmd == "/activation":
        return _list(state, "🔑 دفعوا ومستنيين الدخول", _rows(state, {"PAYMENT_REVIEW_PENDING", "ACTIVATION_PENDING"}), lambda u, p, sc, sup: CRM.next_step(state, u))
    if cmd == "/subscribers":
        rows = [r for r in _rows(state, {"ACTIVE_SUBSCRIBER", "RENEWAL_DUE", "ACTIVATION_PENDING"}) if CRM.ever_paid(state, r[0])]
        return _list(state, "👑 المشتركين الدافعين في برو", rows, lambda u, p, sc, sup: f"لحد {CRM._until(state, u)}") + "\n\n<i>جروب واتساب مش متسجل في البوت.</i>"
    if cmd == "/renewals":
        return (_list(state, "⏳ هيخلصوا في 3 أيام", _rows(state, {"RENEWAL_DUE"}), lambda u, p, sc, sup: f"لحد {CRM._until(state, u)}")
                + "\n\n" + _list(state, "⌛ خلصوا وما جددوش", [r for r in _rows(state) if CRM.ever_paid(state, r[0]) and not CRM._until(state, r[0])]))
    if cmd == "/revenue":
        L = ["💰 <b>الإيراد المؤكد، كل منتج لوحده</b>"]
        for k, name in CRM.PRODUCTS.items():
            L += ["", f"<b>{name}</b>"]
            for t, d, o in (("النهارده", 1, 0), ("آخر 7 أيام", 7, 0), ("آخر 30 يوم", 30, 0)):
                x = CRM.products(state, d, o)[k]
                L.append(f"{t}: <b>{x['net']:,} ج</b> · {x['new']} جديد · {x['renewal']} تجديد" + (f" · منهم {x['promo']} بسعر عرض" if x["promo"] else "")
                         + (f" · رجع {x['refunded']:,} ج" if x["refunds"] else ""))
        m, bad = CRM.members(state), CRM.reconcile(state)
        return "\n".join(L + ["", f"برو ببلاش (دعوات وهدايا): {m['bot_free']} · مش محسوبين في الإيراد", "المطابقة: " + ("، ".join(bad) or "✅ متطابقة"),
                              "", "اللي أكده أدمن بس، ورسوم التحويل مش محسوبة.", "جروب واتساب بيتسجل باليد: <code>/sale 535</code>"])
    if cmd == "/campaign":
        return CP.overview(state)
    if cmd == "/experiment":
        return CP.experiment(state)
    if cmd == "/segments":
        return ("🧩 <b>تقسيم العملاء</b> من كلامهم المسجل بس\n\n" + "\n".join(f"• {n}: <b>{a}</b> · وافقوا على رسايل: {b}" for n, a, b in CRM.segments(state))
                + "\n\n<i>الشخص ممكن يبقى في أكتر من مجموعة.</i>")
    if cmd == "/audience":
        return audience_text(state)
    if cmd == "/auto":
        f = c["cfg"]
        return ("⚙️ <b>التشغيل الآلي</b>\n\n" + f"الرد على أسئلة الاشتراك: {'شغال' if f['replies'] else 'مقفول'}\n"
                f"رسايل المتابعة: {'شغالة' if f['followup'] else 'مقفولة'}\nالتسويق: {'موقوف' if f['paused'] else 'مسموح'}\nمين شايف النظام: {'كل الناس' if f['stage'] == 'all' else 'الأدمن بس'}\n\n"
                f"نص المتابعة:\n«{CRM.FOLLOW['ask']}»\n\nبتروح بس للي وافق، مرة واحدة، من 11 الصبح لـ 9 بالليل.\n\n"
                "<code>/approve followup</code> تشغيل المتابعة\n<code>/pause</code> إيقاف كل التسويق فورًا\n<code>/resume</code> رجوع\n<code>/auto replies off</code> قفل الردود")
    if cmd == "/errors":
        return "🧯 <b>آخر أخطاء الدورة دي</b>\n\n" + ("\n".join(escape(x) for x in list(ERR.rows)[-12:]) or "مفيش.")
    if cmd == "/health":
        size = len(json.dumps(state, ensure_ascii=False).encode()) / 1024
        return ("🩺 <b>الحالة</b>\n\n" f"أخطاء في الدورة دي: {ERR.n}\nحجم البيانات: {size:,.0f} KB (منها العملاء {len(json.dumps(c, ensure_ascii=False).encode()) / 1024:,.0f} KB)\n"
                f"آخر حصاد جلسة: {state.get('last_wrap') or '—'}\nعملاء متسجلين: {len(c['leads'])}\nنسخة النظام: {c['v']}\nالتسويق: {'موقوف' if c['cfg']['paused'] else 'مش موقوف'}\n{timing()}\nالذاكرة: {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024:,.0f} MB")
    if cmd == "/log":
        return "🧾 <b>قرارات الأدمن</b>\n\n" + ("\n".join(f"{CRM.cairo(a['at'])} · {a['act']} · {escape(' '.join(str(v) for k, v in a.items() if k not in ('at', 'by', 'act')))} · {a['by']}"
                                                         for a in c["audit"][-15:][::-1]) or "مفيش لسه.")
    return None


HELP = ("🛰 <b>أوامر إدارة العملاء</b>\n\n/dashboard اللوحة المباشرة\n/audit جرد البيانات الفعلية ومصدر كل رقم\n/radar التقرير (أو <code>/radar 7</code>)\n/today شغل النهارده بالترتيب\n/hot المهتمين\n/who رقم · كارت العميل\n"
        "/support المشاكل المفتوحة\n/payments التحويلات\n/activation مستنيين الدخول\n/subscribers المشتركين\n/renewals التجديدات\n/revenue الإيراد\n/objections الاعتراضات\n"
        "/audience الجمهور الحقيقي\n/segments تقسيم العملاء\n/golive تشغيل النظام للناس\n/campaign الحملة\n/experiment التجارب\n/auto التشغيل الآلي\n/pause إيقاف التسويق\n/export ملف العملاء\n/health الحالة · /errors الأخطاء · /log القرارات")


TIMES: deque = deque(maxlen=1000)      # seconds per incoming message in this run, waiting for sources and Telegram included


def timing() -> str:
    x = sorted(TIMES)
    if len(x) < 20:
        return f"سرعة الرد: لسه {len(x)} رسالة بس في الدورة دي"
    at = lambda p: x[min(len(x) - 1, int(p * len(x)))]   # noqa: E731
    return f"سرعة الرد ({len(x)} رسالة): نصهم في {at(.5):.2f} ث · 95% في {at(.95):.2f} ث · 99% في {at(.99):.2f} ث"


def data(state: dict) -> dict:
    """Everything the private dashboard shows, computed now from the live records."""
    from . import pro as PRO
    now = datetime.now(timezone.utc)
    day = lambda t: (when_any(t).astimezone(CRM.TZ).strftime("%Y-%m-%d") if t else "")   # noqa: E731
    paid_for: dict[str, set] = {}
    for x in CRM.ledger(state):
        paid_for.setdefault(x["uid"], set()).add(CRM.PRODUCTS[x["product"]])
    ppl = []
    for u, st, sc, sup in _rows(state):
        p = CRM.lead(state, u, make=False) or {"ev": [], "obj": {}, "src": []}
        o, (ok, why_not) = CRM.objection(p), CRM.eligible(state, u, now)
        ppl.append({"id": u, "n": (state.get("users", {}).get(u) or {}).get("name") or "عضو", "st": CRM.STAGES[st][0], "s": sc, "b": CRM.band(sc),
                    "e": CRM.engagement_score(state, u, now), "ew": [[n, w] for n, w in CRM.engagement(state, u, now)], "u": sup, "o": CRM.OBJ_AR.get(o, ""),
                    "src": p["src"][-1][0] if p["src"] else "", "src1": p["src"][0][0] if p["src"] else "", "d": day(p.get("last_in")),
                    "in": CRM.cairo(p.get("last_in")), "out": CRM.cairo(p.get("last_out")), "msg": p.get("msg", ""), "next": CRM.next_step(state, u),
                    "tk": CRM.TICKET_AR[p["ticket"]["kind"]] if p.get("ticket") else "", "ok": {"in": "موافق", "out": "رافض"}.get(p.get("consent"), "ما اتسألش"),
                    "why": [[CRM.WHY[n], round(w), CRM.cairo(at)] for n, w, at in CRM.intent_score(p, now)[1]],
                    "tl": [[CRM.cairo(e[0]), NAMES.get(e[1], e[1])] for e in p["ev"][-15:][::-1]], "notes": [x[1] for x in p.get("notes", [])],
                    "log": [[CRM.cairo(a), side, t] for a, side, t in p.get("log", [])],
                    "int": sorted({NAMES[e[1]] for e in p["ev"] if e[1] in NAMES}), "prod": sorted(paid_for.get(u, [])),
                    "till": CRM._until(state, u) or "", "act": ok, "no": why_not})
    ppl.sort(key=lambda x: (-x["u"], -x["act"], -x["s"]))
    P = {}
    for k, d, o in (("today", 1, 0), ("yest", 1, 1), ("d7", 7, 0), ("d30", 30, 0)):
        n = CRM.numbers(state, d, o, now)
        n["objections"] = {CRM.OBJ_AR[a]: b for a, b in n["objections"].items()}
        n["products"] = CRM.products(state, d, o, now)
        P[k] = n
    trend = []
    for i in range(29, -1, -1):
        x = CRM.products(state, 1, i, now)
        trend.append([(now.astimezone(CRM.TZ) - timedelta(days=i)).strftime("%d/%m"), x["bot"]["net"], x["private"]["net"]])
    camp = []
    for code, v in sorted(CRM.S(state)["starts"].items()):
        led = [x for x in CRM.ledger(state) if x["src"] == code]
        asked = sum(any(e[1] in CRM.QUALIFIED for e in (CRM.lead(state, u, make=False) or {"ev": []})["ev"]) for u in v["all"])
        camp.append([code, len(v["all"]), asked, len(led), sum(x["price"] for x in led)])
    return {"at": f"{now.astimezone(CRM.TZ):%Y-%m-%d %H:%M:%S}", "origin": CRM.origin(state), "since": CRM.cairo(CRM.S(state)["since"]), "people": ppl, "p": P, "trend": trend,
            "camp": camp, "aud": CRM.evidence(state, now), "waiting": sum(p["status"] == "waiting" for p in PRO.S(state)["pay"].values()), "members": CRM.members(state, now),
            "bad": CRM.reconcile(state), "prod": CRM.PRODUCTS, "private": CRM.S(state)["cfg"]["private"]}


def when_any(t: str) -> datetime:
    return CRM.when(t) if t.endswith("Z") else datetime.strptime(t[:16], "%Y-%m-%d %H:%M").replace(tzinfo=CRM.TZ)


NAMES = {**CRM.WHY, I.TRIAL: "طلب تجربة", I.LATER: "قال بعدين", I.PAST: "كان عاوز يشترك", I.MUST: "سأل لازم يشترك", I.LAPSED: "كان مشترك", I.EXPENSIVE: "قال غالي", I.TRUST: "متردد", I.GUARANTEE: "سأل عن الضمان", I.DECLINE: "قال مش مهتم", I.CANCEL: "مش هيكمل",
         I.ACTIVATION: "مستني تفعيل", I.PAID: "قال دفع", I.NO_ACCESS: "مش عارف يدخل", I.COMPLAINT: "شكوى", I.HUMAN: "طلب الإدارة", I.RENEW: "تجديد", I.STATUS: "سأل عن اشتراكه",
         I.CONFUSED: "مش فاهم الفرق", I.FREE_OK: "المجاني", I.OPT_OUT: "وقف الرسايل", I.NO_PROMO: "وقف العروض", I.ASK: "سؤال عن الاشتراك", "PRIVATE": "فتح تفاصيل جروب واتساب", "OFFERS": "سأل عن العروض"}


def export(state: dict) -> bytes:
    b = io.StringIO()
    w = csv.writer(b)
    w.writerow(["telegram_id", "name", "stage", "intent_score", "engagement", "support", "objection", "first_source", "last_source", "consent", "first_seen_utc", "last_in_utc", "pro_until"])
    for u, st, sc, sup in _rows(state):
        p = CRM.lead(state, u, make=False) or {"src": [], "ev": [], "obj": {}}
        n = (state.get("users", {}).get(u) or {}).get("name", "")
        n = "'" + n if n[:1] in "=+-@\t" else n       # a name must not run as a spreadsheet formula
        w.writerow([u, n, st, sc, CRM.engagement_score(state, u), sup, CRM.objection(p) or "", p["src"][0][0] if p["src"] else "", p["src"][-1][0] if p["src"] else "",
                    p.get("consent") or "", p.get("first", ""), p.get("last_in", ""), CRM._until(state, u) or ""])
    return ("\ufeff" + b.getvalue()).encode()
