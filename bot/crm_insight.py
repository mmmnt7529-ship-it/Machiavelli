"""🔬 What the records really say: activity, unfinished checkouts, money, behaviour, segments, scores, the journey, and where people leave.

Read-only except track()/selected(), which count first-party use of the bot. Every number carries one of five labels:
  VERIFIED ✅ counted from a complete record · PARTIAL 🟡 the record started late · ZERO ⭕ complete record, nobody ·
  NOT_RECORDED ⬜ the bot never stored it · UNKNOWN ❔ stored, but it can't be told from what we have
Nothing here predicts who will buy: there are about a dozen payers. Rules decide, and each one can be read below.
"""
from __future__ import annotations

import statistics as stat
from datetime import datetime, timedelta, timezone

from . import crm as CRM, intent as I

MARK = {"VERIFIED": "✅", "PARTIAL": "🟡", "ZERO": "⭕", "NOT_RECORDED": "⬜", "UNKNOWN": "❔"}
SEEN_SINCE = "2026-12-27"          # users[...]["seen"] exists from this day (bot/care.py)
KEEP_USE = 120

# ---------- first-party use of the bot ----------

FEATURES = {   # key: (name, tier, what it gives, limits free → pro)
    "stock": ("تحليل أي سهم", "free", "سعر متراجع من مصدرين، اتجاه، أهداف ووقف", "من غير حد"),
    "fund": ("الأساسيات والسعر العادل", "free", "أرباح ومضاعف ونطاق تقدير", "أول 5 في القايمة ← أول 20 وكل الطرق"),
    "compare": ("مقارنة الأسهم", "free", "جدول جنب بعض من غير فايز", "سهمين ← 4 ومؤشرات الجودة"),
    "watch": ("المتابعة", "free", "ملخص أسهمك كل يوم", "15 ← 50 سهم"),
    "alerts": ("تنبيهات السعر", "free", "رسالة لما السهم يوصل لسعرك", "10 ← 40 تنبيه"),
    "pf": ("المحفظة", "free", "مكسبك وخسارتك محسوبين", "20 ← 60 سهم"),
    "move": ("تنبيه حركة سهمك", "free", "رسالة لما سهمك يتحرك بقوة", "4% ← 2.5%"),
    "ai": ("اسأل ميكا", "free", "سؤال بكلامك", "25 ← 100 في اليوم"),
    "report": ("التقرير اليومي", "free", "بعد القفل بأسعار رسمية", "من غير حد"),
    "spec": ("رادار المضاربة", "free", "الأسهم اللي بتتحرك بقوة ومخاطرها", "من غير حد"),
    "news": ("الأخبار", "free", "أخبار الشركات المصرية", "الجروب ← الخاص أول بأول"),
    "trend": ("الأكثر سؤالًا", "free", "الناس بتسأل على إيه", "من غير حد"),
    "calc": ("الحاسبة", "free", "متوسط وربح ونسب", "من غير حد"),
    "challenge": ("تحدي ميكا", "free", "محفظة افتراضية ومنافسة", "من غير حد"),
    "gold": ("مكتب الدهب", "free", "سعر الأونصة والجرام", "الأسعار ← الخطط والتحليل"),
    "deep": ("التحليل العميق /deep", "pro", "اتجاه وتذبذب وفيبوناتشي لأي سهم", "مقفول ← 10 في اليوم"),
    "live": ("أول بأول في الخاص", "pro", "تحركات السوق قبل الجروبات", "مقفول ← مفتوح"),
    "world": ("الأسواق العالمية", "pro", "دهب وكريبتو وأمريكا بمستويات", "مقفول ← مفتوح"),
    "group": ("جروب ميكا الخاص", "pro", "جروب للمشتركين", "مقفول ← مفتوح"),
    "key": ("مفتاح ميكا", "gift", "3 من صحابك يدخلوا = 14 يوم برو", "متاح للكل"),
}
PRO_KEYS = {"deep", "world"}           # opened by a free member → looked at something paid
CMD = {"fund": "fund", "qima": "fund", "fair": "fund", "qaren": "compare", "compare": "compare", "watch": "watch", "alert": "alerts", "alerts": "alerts", "pf": "pf",
       "portfolio": "pf", "buy": "pf", "sell": "pf", "report": "report", "mudarba": "spec", "spec": "spec", "news": "news", "akhbar": "news", "trend": "trend",
       "top": "trend", "tahadi": "challenge", "challenge": "challenge", "gold": "gold", "dahab": "gold", "xau": "gold", "deep": "deep", "world": "world", "worldnews": "world",
       "silver": "world", "btc": "world", "eth": "world", "crypto": "world", "spx": "world", "nasdaq": "world", "us": "world", "pro": "pro_menu", "bro": "pro_menu", "vipro": "pro_menu", "key": "key", "mika": "key"}
TAP = [("pro:plan:", "select"), ("pro", "pro_menu"), ("cm:prv", "vip_view"), ("cm:cmp", "compare_view"), ("cm:proof", "proof_view"), ("cm:offers", "offers_view"), ("key", "key"), ("fd:", "fund"), ("fl:", "fund"), ("cmp", "compare"), ("tr", "trend"),
       ("w:", "watch"), ("wl", "watch"), ("al:", "alerts"), ("da:", "alerts"), ("ch:", "challenge"), ("gd:", "gold"), ("pw:/gold", "gold"), ("pw:", "world"), ("report", "report"), ("spec", "spec"), ("news", "news")]


def feature_of(text: str = "", data: str = "") -> str:
    if data:
        return next((f for pre, f in TAP if data == pre or (pre.endswith(":") and data.startswith(pre)) or (pre == "pw:/gold" and data.startswith(pre))), "button")
    return CMD.get(text[1:].split()[0].split("@")[0].lower(), "command") if text.startswith("/") and len(text) > 1 else "text"


def track(state: dict, uid: int, feat: str, now: datetime | None = None) -> None:
    """One private message or tap. Per person: how often each feature, how many different days. Per day: totals and hours."""
    now = (now or datetime.now(timezone.utc)).astimezone(CRM.TZ)
    u, day = state.get("users", {}).get(str(uid)), now.strftime("%Y-%m-%d")
    if u is None:
        return
    c = CRM.S(state)
    use = c.setdefault("use", {})
    d = use.setdefault(day, {"dau": 0, "f": {}, "h": {}})
    if u.get("ld") != day:
        u["ld"], u["dn"] = day, u.get("dn", 0) + 1
        d["dau"] += 1
    x = u.setdefault("f", {}).setdefault(feat, [0, day])
    x[0], x[1] = x[0] + 1, day
    if feat in ("pro_menu",) or feat in PRO_KEYS:       # different days, so five taps in a minute are one look
        look = u.setdefault("look", [])
        if day not in look:
            u["look"] = (look + [day])[-10:]
    d["f"][feat] = d["f"].get(feat, 0) + 1
    d["h"][str(now.hour)] = d["h"].get(str(now.hour), 0) + 1
    for k in sorted(use)[:-KEEP_USE]:
        del use[k]


def use_since(state: dict) -> str | None:
    return min(CRM.S(state).get("use") or {}, default=None)


def selected(state: dict, uid: int, plan: str, price: int, now: datetime | None = None) -> None:
    from . import pro as PRO
    s = PRO.S(state).setdefault("sel", {})
    s[str(uid)] = (s.get(str(uid), []) + [[CRM.utc(now), plan, price]])[-10:]


def _admins(state: dict) -> set[str]:
    from .config import ADMIN_IDS
    return {str(a) for a in ADMIN_IDS | set(state.get("admins", []))}


def known(state: dict) -> set[int]:
    return {int(k) for k in state.get("users", {})} | {u for u in state.get("subscribers", []) if u > 0} | set(state.get("stopped", []))


# ---------- activity ----------

def activity(state: dict, now: datetime | None = None) -> list[tuple[str, int | None, str, str]]:
    """(name, value, label, note)."""
    now = now or datetime.now(timezone.utc)
    users, loc, since = state.get("users", {}), now.astimezone(CRM.TZ), CRM.when(CRM.S(state)["since"])
    out = []
    for name, h in (("آخر 24 ساعة", 24), ("آخر 48 ساعة", 48)):
        full = now - since >= timedelta(hours=h)
        n = sum(1 for u in users.values() if now.timestamp() - u.get("ts", 0) < h * 3600)
        out.append((name, n, ("VERIFIED" if n else "ZERO") if full else "PARTIAL", "" if full else f"الساعة بدأت تتسجل {CRM.cairo(CRM.S(state)['since'])}"))
    have = (loc.date() - datetime.strptime(SEEN_SINCE, "%Y-%m-%d").date()).days + 1
    for d in (7, 14, 30):
        cut = (loc - timedelta(days=d - 1)).strftime("%Y-%m-%d")
        n = sum(1 for u in users.values() if u.get("seen", "") >= cut)
        out.append((f"آخر {d} {'أيام' if d < 11 else 'يوم'}", n, "VERIFIED" if have >= d else "PARTIAL", "" if have >= d else f"المتسجل {have} من {d}"))
    out.append(("كل اللي متسجل", sum(1 for u in users.values() if u.get("seen")), "PARTIAL", f"من {SEEN_SINCE}"))
    return out


def joined(state: dict, days: int, now: datetime | None = None) -> int:
    cut = ((now or datetime.now(timezone.utc)).astimezone(CRM.TZ) - timedelta(days=days - 1)).strftime("%Y-%m-%d")
    return sum(1 for u in state.get("users", {}).values() if u.get("joined", "") >= cut)


# ---------- unfinished checkouts ----------

KINDS = {"admin": "تجربة أدمن، مش عميل", "member": "مشترك دلوقتي وفتح الباقات تاني", "gifted": "عنده برو ببلاش", "former": "دفع قبل كده وبيفكر يجدد", "help": "عنده مشكلة مفتوحة",
         "refused": "قال مش عاوز بعدها", "gone": "وقّف الرسايل", "stale": "قديم: ما ظهرش من أسبوعين أو أكتر", "open": "اختار باقة ومفيش تحويل بعدها"}


def checkouts(state: dict, now: datetime | None = None) -> list[dict]:
    """Every row of pro.want. One row per person by construction, and sending a transfer removes it, so a row can be neither a
    duplicate nor an already-sent payment. Old rows have no time: only the price says roughly when."""
    from . import pro as PRO
    now = now or datetime.now(timezone.utc)
    s, adm, out = PRO.S(state), _admins(state), []
    for i, (uid, w) in enumerate(sorted(s["want"].items()), 1):
        plan, _, seen_price = w.partition(":")
        price = int(seen_price) if seen_price.isdigit() else PRO.PLANS[plan]["price"]
        sel = s.get("sel", {}).get(uid, [])
        p, u = CRM.lead(state, uid, make=False) or {"ev": [], "obj": {}}, state.get("users", {}).get(uid) or {}
        paid = [x for _, x in CRM._pays(state, uid) if x["status"] in ("approved", "refunded")]
        rejected = len(CRM._pays(state, uid, "rejected"))
        idle = (now.astimezone(CRM.TZ).date() - datetime.strptime(u["seen"], "%Y-%m-%d").date()).days if u.get("seen") else None
        said = [e for e in p["ev"] if e[1] in (I.DECLINE, I.CANCEL) and (not sel or e[0] >= sel[-1][0])]
        kind = ("admin" if uid in adm else "help" if p.get("ticket") else "gone" if CRM.opted_out(state, uid) else "member" if CRM._until(state, uid) and paid else
                "gifted" if CRM._until(state, uid) else "refused" if said else "former" if paid else "stale" if idle is not None and idle >= 14 else "open")
        when_ = CRM.cairo(sel[-1][0]) if sel else {("m1", 99): "وقت سعر 99 (17-12 أو عرض 26-12)", ("m3", 299): "وقت عرض (17-12 أو 26-12)", ("m3", 249): "17-12 قبل تغيير السعر"}.get((plan, price), "بعد 17-12، الوقت مش متسجل")
        out.append({"ref": f"C{i}", "uid": uid, "plan": plan, "price": price, "at": when_, "hours": (now - CRM.when(sel[-1][0])).total_seconds() / 3600 if sel else None, "times": len(sel) or None,
                    "idle": idle, "bought": len(paid), "rejected": rejected, "kind": kind, "objection": CRM.objection(p), "consent": CRM.agreed(state, uid, "pro"),
                    "old_price": price < PRO.PLANS[plan]["price"]})
    return out


# ---------- money ----------

def money(state: dict) -> dict:
    from . import pro as PRO
    led = CRM.ledger(state)
    good = [x for x in led if not x["back"]]
    gross, back = sum(x["price"] for x in led), sum(x["price"] for x in led if x["back"])
    by = lambda f: {k: (sum(1 for x in led if f(x) == k), sum(x["price"] for x in led if f(x) == k)) for k in sorted({f(x) for x in led}, key=str)}   # noqa: E731
    who = {x["uid"] for x in good if x["uid"]}
    return {"n": len(led), "gross": gross, "net": gross - back, "back": back, "payers": len(who), "avg": gross / len(led) if led else None,
            "per_payer": sum(x["price"] for x in good if x["uid"]) / len(who) if who else None, "per_user": (gross - back) / len(known(state)) if known(state) else None,
            "price": by(lambda x: x["price"]), "product": by(lambda x: x["product"]), "day": by(lambda x: x["at"][:10]), "src": by(lambda x: x["src"] or "مباشر"),
            "first": sum(not x["renewal"] for x in led), "renew": sum(x["renewal"] for x in led), "promo": sum(x["promo"] for x in led),
            "waiting": len(CRM._pays(state, status="waiting")), "rejected": len(CRM._pays(state, status="rejected")), "bad": CRM.reconcile(state) + checks(state), "seq": PRO.S(state)["seq"]}


def checks(state: dict) -> list[str]:
    """More ways the money could be wrong, beyond CRM.reconcile()."""
    from . import pro as PRO
    s, bad = PRO.S(state), []
    ok = {k: p for k, p in s["pay"].items() if p["status"] == "approved"}
    twice = [i for v in s["paid"].values() if isinstance(v, list) for i in v]
    if len(twice) != len(set(twice)):
        bad.append("نفس التحويل متسجل لاشتراكين")
    odd = sum(1 for p in ok.values() if p["price"] not in {x["price"] for x in PRO.PLANS.values()} | set(PRO.FLASH.values()) | {249})
    if odd:
        bad.append(f"{odd} تحويل بمبلغ مش من أسعارنا")
    if s["seq"] != len(s["pay"]):
        bad.append(f"عداد التحويلات {s['seq']} والمسجل {len(s['pay'])}")
    nov = sum(1 for p in ok.values() if str(p["uid"]) not in s["paid"])
    if nov:
        bad.append(f"{nov} تحويل متأكد من غير اشتراك")
    return bad


# ---------- behaviour ----------

GROUPS = {"paid": "دافعين", "gift": "برو ببلاش", "chose": "اختاروا وما دفعوش", "active": "مجاني نشط", "idle": "مجاني ساكت"}


def cohorts(state: dict, now: datetime | None = None) -> dict[str, list[str]]:
    from . import pro as PRO
    now = now or datetime.now(timezone.utc)
    adm, paid, pro = _admins(state), set(PRO.S(state)["paid"]), {str(u) for u in PRO.pro_ids(state)}
    chose = {x["uid"] for x in checkouts(state, now) if x["kind"] in ("open", "stale", "refused", "help")}
    cut = (now.astimezone(CRM.TZ) - timedelta(days=6)).strftime("%Y-%m-%d")
    g: dict[str, list[str]] = {k: [] for k in GROUPS}
    for k in {str(u) for u in known(state)} - adm:
        u = state.get("users", {}).get(k) or {}
        g["paid" if k in paid else "gift" if k in pro else "chose" if k in chose else "active" if u.get("seen", "") >= cut else "idle"].append(k)
    return g


def traits(state: dict, k: str, now: datetime | None = None) -> dict:
    """What is stored about one person, as numbers. None = not recorded."""
    now = now or datetime.now(timezone.utc)
    u = state.get("users", {}).get(k) or {}
    first = min((p.get("done") or p["at"] for _, p in CRM._pays(state, k) if p["status"] in ("approved", "refunded")), default=None)
    j = u.get("joined")
    return {"أسهم بيتابعها": len(u.get("watch") or []), "أسهم في المحفظة": len(state.get("pf", {}).get(k) or {}),
            "تنبيهات سعر": sum(1 for a in state.get("alerts", []) if str(a.get("uid")) == k), "أيام من أول دخول": (now.astimezone(CRM.TZ).date() - datetime.strptime(j, "%Y-%m-%d").date()).days if j else None,
            "أيام استخدام": u.get("dn"), "أيام لحد أول شراء": max(0, (datetime.strptime(first[:10], "%Y-%m-%d") - datetime.strptime(j, "%Y-%m-%d")).days) if first and j else None}


def spread(xs: list) -> str:
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return "مش مسجل"
    if len(xs) < 4:
        return f"{stat.median(xs):g} (ن={len(xs)})"
    q = stat.quantiles(xs, n=4, method="inclusive")
    return f"{stat.median(xs):g} (نصهم بين {q[0]:g} و{q[2]:g}، ن={len(xs)})"


# ---------- segments ----------

SEG = {"F4": "شكوى", "F1": "تحويل تحت المراجعة", "F2": "دفع ومستني التفعيل", "F3": "محتاج دعم", "X1": "وقّف الرسايل", "E3": "اشتراكه قرب يخلص", "E1": "مشترك دافع", "E2": "برو ببلاش",
       "A1": "طلب طريقة الدفع", "A2": "قال عاوز يشترك", "A3": "اختار باقة وما كملش", "D2": "مشترك سابق", "B1": "سأل عن السعر", "B2": "بيقارن", "B3": "عاوز تجربة أو مثال", "X2": "نايم",
       "C3": "جديد", "C2": "بيرجع كل شوية", "C1": "مجاني نشط", "D1": "ساكت"}      # the order is the precedence: service, wishes, membership, buying, the rest
LIVE = timedelta(days=14)          # an old question doesn't keep someone in a buying segment


def labels(state: dict, uid, now: datetime | None = None, sleep: set | None = None, want: dict | None = None) -> list[str]:
    """All codes that fit, in precedence order. The first is the person's one primary state."""
    from . import care as CARE, pro as PRO
    now = now or datetime.now(timezone.utc)
    p, u = CRM.lead(state, uid, make=False) or {"ev": []}, state.get("users", {}).get(str(uid)) or {}
    st, exp, paid = CRM.stage(state, uid, now), CRM._until(state, uid), CRM.ever_paid(state, uid)
    kind = (p.get("ticket") or {}).get("kind")
    on = {"F4": kind == I.COMPLAINT, "F1": st == "PAYMENT_REVIEW_PENDING", "F2": st == "ACTIVATION_PENDING" or kind in (I.ACTIVATION, I.PAID), "F3": bool(kind) and kind not in (I.COMPLAINT, I.ACTIVATION, I.PAID),
          "X1": CRM.opted_out(state, uid), "E3": bool(exp and paid and exp <= (now.astimezone(CRM.TZ) + timedelta(days=3)).strftime("%Y-%m-%d")), "E1": bool(exp and paid), "E2": bool(exp and not paid),
          "D2": paid and not exp, "X2": int(uid) in (CARE.asleep(state) if sleep is None else sleep)}
    recent, bought = [], max((x.get("done") or x["at"] for _, x in CRM._pays(state, uid) if x["status"] == "approved"), default="")
    for e in p["ev"]:
        if bought and CRM.when(e[0]).astimezone(CRM.TZ).strftime("%Y-%m-%d %H:%M") <= bought:
            continue                         # what they asked before paying was answered by paying
        if e[1] in (I.DECLINE, I.CANCEL, I.LATER, I.PAST):
            recent = []                      # what came before a «no» or «later» is history
        elif now - CRM.when(e[0]) < LIVE:
            recent.append(e[1])
    if not exp:
        w = PRO.S(state)["want"] if want is None else want
        on |= {"A1": I.PAY_HOW in recent, "A2": I.SUBSCRIBE in recent, "A3": str(uid) in w or "SELECT" in recent, "B1": bool({I.PRICE, I.DURATION} & set(recent)),
               "B2": bool({I.COMPARE, I.CONFUSED} & set(recent)), "B3": bool({I.TRIAL, I.PROOF} & set(recent))}
    d = lambda k, n: u.get(k, "") >= (now.astimezone(CRM.TZ) - timedelta(days=n - 1)).strftime("%Y-%m-%d")   # noqa: E731
    on |= {"C3": d("joined", 7), "C2": d("seen", 7) and u.get("dn", 0) >= 2, "C1": d("seen", 7)}
    return [k for k in SEG if on.get(k)] or ["D1"]


def segment_counts(state: dict, now: datetime | None = None) -> dict[str, int]:
    from . import care as CARE, pro as PRO
    adm, sleep, want, n = _admins(state), CARE.asleep(state), PRO.S(state)["want"], dict.fromkeys(SEG, 0)
    for uid in known(state):
        if str(uid) not in adm:
            n[labels(state, uid, now, sleep, want)[0]] += 1
    return n


# ---------- who comes first, and what to do ----------

PRI = {1: "مشكلة دفع أو تفعيل", 2: "سأل يدفع إزاي", 3: "عاوز يشترك أو اختار باقة", 4: "سأل عن السعر أو الباقات", 5: "اعتراض أو عاوز يشوف", 6: "بيستكشف المدفوع", 7: "اهتمام عام"}


def priority(state: dict, uid, now: datetime | None = None) -> int:
    """What they said decides the group; the score only orders people inside it."""
    labs = labels(state, uid, now)
    if {"F1", "F2", "F3", "F4"} & set(labs):
        return 1
    if labs[0] in ("X1", "X2", "E1", "E2", "E3", "D2"):
        return 7
    p = CRM.lead(state, uid, make=False) or {}
    return (2 if "A1" in labs else 3 if {"A2", "A3"} & set(labs) else 4 if {"B1", "B2"} & set(labs) else 5 if "B3" in labs or CRM.objection(p) else
            6 if len((state.get("users", {}).get(str(uid)) or {}).get("look", [])) >= 2 else 7)


def ranked(state: dict, upto: int = 5, now: datetime | None = None) -> list[tuple[str, int, int]]:
    """(uid, priority, score), service first. Everyone who asked how to pay is here, whatever the score."""
    from . import pro as PRO
    adm = _admins(state)
    ids = set(CRM.S(state)["leads"]) | set(PRO.S(state)["want"]) | {str(p["uid"]) for _, p in CRM._pays(state, status="waiting")}
    rows = [(u, priority(state, u, now), CRM.intent_score(CRM.lead(state, u, make=False) or {}, now)[0], CRM.support_score(state, u, now)) for u in ids - adm]
    return [(u, pr, sc) for u, pr, sc, sup in sorted(rows, key=lambda r: (r[1], -r[3] if r[1] == 1 else 0, -r[2])) if pr <= upto]


def recommend(state: dict, uid) -> tuple[str, str, str]:
    """(product, why it fits, when it doesn't). The free bot unless something recorded says they need more. Never the dearest by default."""
    from . import pro as PRO
    p, k = CRM.lead(state, uid, make=False) or {}, str(uid)
    u, t = state.get("users", {}).get(k) or {}, traits(state, k)
    full = [n for n, have, cap in (("المتابعة", t["أسهم بيتابعها"], PRO.FREE["watch"]), ("المحفظة", t["أسهم في المحفظة"], PRO.FREE["positions"]), ("التنبيهات", t["تنبيهات سعر"], PRO.FREE["alerts"])) if have >= cap * 0.8]
    if CRM._until(state, uid):
        n = len([x for x in CRM.ledger(state) if x["uid"] == k and x["product"] == "bot"])
        return ("ميكا برو 90 يوم", "جدد قبل كده وبيستخدمه", "لو مش متأكد إنه مكمل، الشهر أرحم") if n >= 2 else ("ولا حاجة دلوقتي", "عنده برو شغال", "")
    if CRM.objection(p) == "PRICE" or p.get("need") == "new":
        return "المجاني", "السعر عالي عليه" if CRM.objection(p) == "PRICE" else "قال إنه لسه بيبدأ", "لو احتاج حدود أكبر بعدين"
    if any(e[1] == "PRIVATE" for e in p.get("ev", [])[-3:]) and CRM.S(state)["cfg"]["private"]["ok"]:
        return "برايفت القناة", "فتح تفاصيله بنفسه", "لو عاوز أدوات مش متابعة، برو أرخص وأنسب"
    if full:
        return "ميكا برو 30 يوم", "قرب من حد المجاني في " + " و".join(full), "لو مش هيزود أسهم، المجاني كفاية"
    if p.get("need") == "live" or len(u.get("look", [])) >= 2:
        return "ميكا برو 30 يوم", "بيتابع وقت الجلسة" if p.get("need") == "live" else "رجع للأدوات المدفوعة في أكتر من يوم", "لو بيشتري على مدى طويل"
    return "المجاني", "مفيش حاجة متسجلة بتقول إنه محتاج أكتر", "لو وصل لحد من حدود المجاني"


def next_action(state: dict, uid, now: datetime | None = None) -> tuple[str, str]:
    """(action, reason). «Nothing» is a normal answer."""
    labs, p = labels(state, uid, now), CRM.lead(state, uid, make=False) or {}
    top, o = labs[0], CRM.objection(p)
    if top in ("F1", "F2"):
        return "حل مشكلة الدفع", SEG[top]
    if top in ("F3", "F4"):
        return "رد بنفسك", SEG[top]
    if top in ("X1", "X2"):
        return "ولا حاجة", SEG[top]
    if top == "E3":
        return "استنى سؤاله، تذكير التجديد بيروح لوحده", SEG[top]
    if top in ("E1", "E2", "D2"):
        return "ولا حاجة", "مش هدف بيع: " + SEG[top]
    if p.get("last_out") and p.get("last_in") and p["last_out"] >= p["last_in"] and top not in ("A1", "A3"):
        return "ولا حاجة", "اترد عليه، والكورة عنده"
    if o == "PRICE":
        return "وضحله المجاني", "قال غالي"
    if top == "A1":
        return "ساعده في الدفع", "سأل يدفع إزاي"
    if top == "A3":
        return "شوف لو وقف بسبب مشكلة، من غير تذكير", "اختار باقة"
    return {"A2": ("ساعده يختار الباقة", "قال عاوز يشترك"), "B1": ("قول السعر واللي بياخده", "سأل عن السعر"), "B2": ("وضح الفرق", "بيقارن"),
            "B3": ("وريه السجل أو مفتاح ميكا", "عاوز يشوف قبل ما يدفع")}.get(top, ("ولا حاجة", "ما سألش عن الاشتراك"))


# ---------- scores ----------

def confidence(p: dict, now: datetime | None = None) -> int:
    """How much the intent score is standing on: how many kinds of evidence, how fresh. Not a chance of buying."""
    _, parts = CRM.intent_score(p, now)
    if not parts:
        return 0
    age = min(((now or datetime.now(timezone.utc)) - CRM.when(x[2])).total_seconds() / 86400 for x in parts)
    return round(min(3, len(parts)) / 3 * 60 + (40 if age < 1 else 25 if age < 3 else 10 if age < 7 else 0))


def retention(state: dict, uid, now: datetime | None = None) -> tuple[int | None, list[tuple[str, int]], list[str]]:
    """(risk 0–100, evidence, what is missing). None for people without Pro: they have nothing to keep."""
    now = now or datetime.now(timezone.utc)
    exp = CRM._until(state, uid)
    if not exp:
        return None, [], []
    u, p, out, miss = state.get("users", {}).get(str(uid)) or {}, CRM.lead(state, uid, make=False) or {}, [], []
    if u.get("seen"):
        d = (now.astimezone(CRM.TZ).date() - datetime.strptime(u["seen"], "%Y-%m-%d").date()).days
        if d >= 3:
            out.append((f"ما فتحش البوت من {d} يوم", min(40, 5 * d)))
    else:
        miss.append("آخر استخدام")
    since = use_since(state)
    if since and (now.astimezone(CRM.TZ).date() - datetime.strptime(since, "%Y-%m-%d").date()).days >= 7:
        if not {"deep", "world", "gold", "fund", "compare"} & set(u.get("f", {})):
            out.append(("ما استخدمش أي أداة من بتوع برو", 20))
    else:
        miss.append("استخدام أدوات برو (لسه بدأ يتسجل)")
    if p.get("ticket"):
        out.append(("عنده مشكلة مفتوحة", 25))
    if any(e[1] in (I.CANCEL, I.EXPENSIVE, I.COMPLAINT) for e in p.get("ev", [])):
        out.append(("اشتكى أو قال مش مكمل", 30))
    if not (u.get("watch") or state.get("pf", {}).get(str(uid))):
        out.append(("ما سجلش ولا سهم، فمفيش تنبيهات بتوصله", 15))
    return min(100, sum(w for _, w in out)), out, miss


# ---------- the journey ----------

def journey(state: dict) -> list[tuple[str, int, str]]:
    """(step, people, label), each step only those who also made the one before. Steps recorded from the release on are PARTIAL."""
    from . import care as CARE, pro as PRO
    adm, users, s = _admins(state), state.get("users", {}), PRO.S(state)
    leads = CRM.S(state)["leads"]
    has = lambda *f: {k for k, u in users.items() if set(f) & set(u.get("f", {}))}   # noqa: E731
    ev = lambda *n: {k for k, p in leads.items() if {e[1] for e in p["ev"]} & set(n)}   # noqa: E731
    pay = {str(p["uid"]) for p in s["pay"].values()}
    ok = {str(p["uid"]) for p in s["pay"].values() if p["status"] in ("approved", "refunded")}
    useful = {k for k in users if set(CARE.signals(state, int(k))) - {"seen", "pro"}} | has("stock", "fund", "compare", "report", "news", "watch", "alerts", "pf")
    pending = {str(x) for x in (state.get("ref") or {}).get("pending") or []}
    looked = has("pro_menu", "deep", "world") | ev(I.PRICE, I.BENEFITS, I.COMPARE, "SELECT") | set(s["want"]) | pay
    chose = set(s["want"]) | set(s.get("sel", {})) | pay | ev("SELECT")
    steps = [("دخلوا البوت", {str(u) for u in known(state)}, "VERIFIED"), ("استخدموه فعلًا", useful | chose, "PARTIAL"), ("شافوا المدفوع أو سألوا عنه", looked | chose, "PARTIAL"),
             ("اختاروا باقة", chose, "PARTIAL"), ("بعتوا تحويل", pay, "VERIFIED"), ("اتأكد التحويل", ok, "VERIFIED"), ("اتفعلوا", {u for u in ok if u not in pending}, "VERIFIED"),
             ("استخدموا أداة برو", {u for u in ok if set((users.get(u) or {}).get("f", {})) & {"deep", "world", "gold"}}, "PARTIAL"),
             ("جددوا", {x["uid"] for x in CRM.ledger(state) if x["renewal"] and x["product"] == "bot"}, "VERIFIED")]
    out, later = [], set()
    for n, x, lab in reversed(steps):          # whoever reached a step went through the ones before it, even if those weren't recorded yet
        later |= x - adm
        out.append((n, len(later), lab))
    return out[::-1]


def leaks(state: dict) -> list[tuple[str, str, int, int]]:
    j = journey(state)[:7]
    return [(a[0], b[0], a[1] - b[1], a[1]) for a, b in zip(j, j[1:])]


# ---------- what to fix, ranked ----------

def problems(state: dict) -> list[dict]:
    """Only things that are in the records. Reach is counted. Impact, confidence and effort are written judgements (1–3), shown as such."""
    from . import pro as PRO
    out = []
    add = lambda what, data, reach, fix, how, imp, conf, eff: reach and out.append({"what": what, "data": data, "reach": reach, "fix": fix, "how": how, "i": imp, "c": conf, "e": eff, "rice": reach * imp * conf / 3 / eff})   # noqa: E731
    ck = [x for x in checkouts(state) if x["kind"] in ("open", "stale", "help", "former")]
    add("اختاروا باقة وما بعتوش تحويل", f"{len(ck)} شخص في pro.want", len(ck), "زرار «وقفت فين؟» في شاشة الدفع بيسأل اللي وقف، والمشاكل بتوصل للإدارة في /support", "نسبة اللي بيبعتوا تحويل من اللي بيختاروا", 3, 2, 1)
    idle = [u for u in PRO.pro_ids(state) if str(u) not in _admins(state) and (retention(state, u)[0] or 0) >= 40]
    add("مشتركين مش بيستفيدوا من برو", f"{len(idle)} خطر عدم التجديد عندهم 40 أو أكتر", len(idle), "كلمهم بنفسك واسألهم إيه اللي ناقصهم", "نسبة التجديد", 3, 2, 1)
    n = CRM.numbers(state, 7)
    if n["objections"]:
        k, v = next(iter(n["objections"].items()))
        add(f"أكتر اعتراض: {CRM.OBJ_AR[k]}", f"{v} شخص في 7 أيام", v, "اليوم التاني في الحملة بيرد على الاعتراض ده", "كام واحد كمّل بعد الرد", 2, 2, 1)
    lost = CRM.old_inquiries(state)
    q = sum(v for k, v in lost.items() if k != I.OPT_OUT)
    add("أسئلة اشتراك البوت القديم ما ردش عليها", f"{q} مرة في آخر 300 رسالة مش مفهومة", q, "تشغيل الردود الجديدة للناس بـ /golive", "عددهم في /unknown يقل", 3, 3, 1)
    other = sum(e.get("n", 1) for e in state.get("unknown", [])) - sum(lost.values())
    add("أسئلة تانية البوت ما فهمهاش", f"{other} مرة", other, "راجع /unknown وزود إجابات لأكتر 10 متكررين", "عددهم الأسبوع الجاي", 1, 3, 2)
    return sorted(out, key=lambda x: -x["rice"])


def hours(state: dict, days: int = 28) -> tuple[dict[int, int], int]:
    use = CRM.S(state).get("use") or {}
    keep = sorted(use)[-days:]
    out: dict[int, int] = {}
    for d in keep:
        for h, n in use[d]["h"].items():
            out[int(h)] = out.get(int(h), 0) + n
    return out, len(keep)
