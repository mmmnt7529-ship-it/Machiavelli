"""🧾 Customer intelligence for the paid tiers: who asked what, where each person stands, what is still owed to them.

Lives in state["crm"] (same encrypted file as everything else; the bot runs inside GitHub Actions, there is no
database server). Additive only: no other key is changed, and deleting state["crm"] undoes it.

  leads   {uid: {first, last_in, last_out, msg, ev[[utc, intent, message id]], obj{}, src[], consent, ticket, done[], fu[], notes[]}}
  cfg     replies on/off, follow-ups OFF until an admin approves, pause = emergency stop, the private group's product
  audit   admin decisions   ·   days  one row of totals per day   ·   camp  campaign posts   ·   sales  recorded by hand

Only people who start a subscription conversation, come from a campaign link or pay get a lead. Money and
membership are never stored twice: stage() reads them from bot/pro.py and bot/mika.py every time.
Scores rank who to answer first. They are not purchase probabilities.
"""
from __future__ import annotations

import hashlib
import math
import re
from datetime import datetime, timedelta, timezone
from html import escape
from zoneinfo import ZoneInfo

from . import intent as I

TZ = ZoneInfo("Africa/Cairo")
VERSION = 1
MONEY_ACTS = {"refund", "refund_review", "refund_decided", "viprefund", "sale", "sale_undo", "vip_paid", "vip_renewal", "pay_number", "wa_number", "grant"}
KEEP_EV, KEEP_AUDIT, KEEP_DAYS, KEEP_LOG = 40, 500, 180, 40
MSG_DAYS = 30               # the last message's text is dropped after this
EV_DAYS = 180
SALES_WINDOW_H = 72
CODE = re.compile(r"^(?:(?:MR|PRO)_D[1-7]_[AB]|VIP_D(?:[1-9]|[12]\d|30)_[AB]|MR535_(?:TG_CHANNEL|TG_BOT|FB|TRIAL|RENEWAL))$")

STAGES = {   # stage: (Arabic name, may get acquisition messages, needs a person)
    "NEW_USER": ("جديد", False, False),
    "GENERAL_INQUIRY": ("سؤال عام", False, False),
    "QUALIFIED_LEAD": ("مهتم", True, False),
    "PRICE_INQUIRY": ("سأل عن السعر", True, False),
    "TRIAL_REQUEST": ("عاوز تجربة", True, False),
    "TRUST_OBJECTION": ("متردد في الثقة", True, False),
    "PRICE_OBJECTION": ("السعر عالي عليه", False, False),
    "READY_TO_SUBSCRIBE": ("عاوز يشترك", True, False),
    "PAYMENT_INSTRUCTIONS_REQUESTED": ("طلب طريقة الدفع", True, False),
    "WHATSAPP_LINK": ("طلب لينك واتساب", True, False),
    "CHECKOUT_OPEN": ("اختار باقة وما بعتش تحويل", True, False),
    "LATER": ("قال بعدين", False, False),
    "LAPSED": ("بيقول كان مشترك", False, False),
    "PAYMENT_REVIEW_PENDING": ("تحويل مستني مراجعة", False, True),
    "ACTIVATION_PENDING": ("مستني دخول الجروب", False, True),
    "ACTIVE_SUBSCRIBER": ("مشترك", False, False),
    "RENEWAL_DUE": ("قرب يجدد", False, False),
    "EXPIRED_SUBSCRIBER": ("اشتراكه خلص", False, False),      # win-back is its own list (/renewals), never a new prospect
    "SUPPORT_REQUIRED": ("محتاج دعم", False, True),
    "DECLINED": ("رفض", False, False),
    "OPTED_OUT": ("وقّف الرسايل", False, False),
    "HUMAN_REVIEW": ("محتاج مراجعة", False, True),
}
# What a new message may turn an open sales conversation into. Money, membership, tickets and opt-outs are facts
# read from their own records in stage(), so no message can talk its way into or out of them.
MOVES = {
    I.PRICE: "PRICE_INQUIRY", I.DURATION: "PRICE_INQUIRY", I.SUBSCRIBE: "READY_TO_SUBSCRIBE",
    I.PAY_HOW: "PAYMENT_INSTRUCTIONS_REQUESTED", I.TRIAL: "TRIAL_REQUEST", I.PROOF: "QUALIFIED_LEAD",
    I.BENEFITS: "QUALIFIED_LEAD", I.COMPARE: "QUALIFIED_LEAD", I.CONFUSED: "GENERAL_INQUIRY", I.EXPENSIVE: "PRICE_OBJECTION",
    I.TRUST: "TRUST_OBJECTION", I.GUARANTEE: "TRUST_OBJECTION", I.FREE_OK: "GENERAL_INQUIRY", I.DECLINE: "DECLINED",
    I.CANCEL: "DECLINED", I.ASK: "GENERAL_INQUIRY", "SELECT": "CHECKOUT_OPEN", "WA_LINK": "WHATSAPP_LINK", I.WHY_US: "GENERAL_INQUIRY", I.LATER: "LATER", I.PAST: "GENERAL_INQUIRY", I.MUST: "GENERAL_INQUIRY",
    I.LAPSED: "LAPSED",
}
QUALIFIED = {"SELECT", "WA_LINK", I.PRICE, I.DURATION, I.SUBSCRIBE, I.PAY_HOW, I.TRIAL, I.PROOF, I.BENEFITS, I.COMPARE}
# A trial request had no weight at first (the directive's list has none), so it showed 0. It counts like asking for a
# real example: both are «let me see before I pay».
WEIGHTS = {I.PAY_HOW: 45, I.SUBSCRIBE: 40, "SELECT": 35, "WA_LINK": 35, I.WHY_US: 15, I.PRICE: 25, "READY": 20, I.PROOF: 18, I.TRIAL: 18, I.BENEFITS: 15, I.DURATION: 12,
           I.COMPARE: 12, "FOLLOWUP": 10, "RETURN": 8}
# Evidence that says the same thing twice («بكام» + «كام يوم») shares one ceiling, so wording can't inflate a score.
CAPS = [({I.PRICE, I.DURATION}, 30), ({I.PROOF, I.TRIAL}, 25), ({I.BENEFITS, I.COMPARE}, 20), ({I.PAY_HOW, "SELECT", "WA_LINK", I.SUBSCRIBE}, 85)]
WHY = {"SELECT": "اختار باقة", "WA_LINK": "طلب لينك واتساب", I.WHY_US: "سأل يميزكم إيه", I.PAY_HOW: "طلب طريقة الدفع", I.SUBSCRIBE: "قال عاوز يشترك", I.PRICE: "سأل عن السعر", "READY": "قال النهارده/دلوقتي",
       I.PROOF: "طلب مثال", I.TRIAL: "طلب تجربة", I.BENEFITS: "سأل بياخد إيه", I.DURATION: "سأل عن المدة", I.COMPARE: "قارن المجاني بالمدفوع",
       "FOLLOWUP": "كمّل بسؤال تاني", "RETURN": "رجع بعد يوم أو أكتر"}
OBJ_AR = {"PRICE": "السعر", "TRUST": "الثقة والضمان", "LACK_OF_PROOF": "عاوز يشوف قبل ما يدفع", "PREVIOUS_BAD_EXPERIENCE":
          "تجربة سابقة وحشة", "UNCLEAR_PRODUCT": "مش فاهم الفرق", "FREE_CONTENT_PREFERENCE": "المجاني مكفيه"}
TICKET_AR = {I.COMPLAINT: "شكوى", I.ACTIVATION: "دفع ومستني تفعيل", I.NO_ACCESS: "مش عارف يدخل", I.PAID: "بيقول دفع",
             I.HUMAN: "عاوز يكلم الإدارة", "REVIEW": "رسالة محتاجة مراجعة"}


# ---------- storage ----------

def utc(t: datetime | None = None) -> str:
    return (t or datetime.now(timezone.utc)).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def when(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def cairo(s: str | None) -> str:
    return when(s).astimezone(TZ).strftime("%Y-%m-%d %H:%M") if s else "—"


def S(state: dict) -> dict:
    """Create/upgrade the block in place. Safe to run any number of times; touches no other key."""
    c = state.setdefault("crm", {})
    c.setdefault("v", VERSION)
    c.setdefault("since", utc())
    for k, v in (("leads", {}), ("audit", []), ("days", {}), ("camp", {}), ("sales", []), ("starts", {}), ("wins", {})):
        c.setdefault(k, v)
    cfg = c.setdefault("cfg", {})
    for k, v in (("replies", True), ("followup", False), ("paused", True), ("stage", "admin"), ("promo", False), ("pro_campaign", False), ("vip_campaign", False), ("report", "20:30"),   # stage: admin = only admins see it, all = everyone
                 ("private", {"price": 535, "days": 30, "what": "", "ok": True, "wa": True})):
        cfg.setdefault(k, v)
    if not cfg["private"].get("wa"):       # 2026-12-29: the owner stated the product (WhatsApp), its price and its length. What members get still needs /private
        cfg["private"].update(wa=True, ok=True, price=535, days=30)
    return c


def lead(state: dict, uid: int | str, make: bool = True, now: datetime | None = None) -> dict | None:
    ls = S(state)["leads"]
    k = str(uid)
    if k not in ls:
        if not make:
            return None
        ls[k] = {"first": utc(now), "ev": [], "obj": {}, "src": [], "fu": [], "done": []}
    return ls[k]


def redact(text: str) -> str:
    """No phone, wallet, card or code numbers in the stored text, and no links."""
    t = re.sub(r"https?://\S+|t\.me/\S+|\S+@\S+\.\S+", "[لينك]", " ".join((text or "").split()))
    t = t.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
    return re.sub(r"\d(?:[\s-]?\d){3,}", "[رقم]", t)[:160]


def audit(state: dict, admin: int | str, act: str, **kw) -> None:
    a = S(state)["audit"]
    a.append({"at": utc(), "by": str(admin), "act": act, **kw})
    while len(a) > KEEP_AUDIT:           # money decisions are never the ones that go
        a.pop(next((i for i, x in enumerate(a) if x["act"] not in MONEY_ACTS), 0))


def forget(state: dict, uid: int | str) -> bool:
    """Delete everything this module holds about a person (payment records belong to bot/pro.py and stay).
    An opt-out survives as a bare flag, otherwise deleting would switch marketing back on."""
    c = S(state)
    old = c["leads"].pop(str(uid), None)
    if old and old.get("consent") == "out":
        lead(state, uid)["consent"] = "out"
    from . import pro as PRO, vip as V
    PRO.S(state).setdefault("sel", {}).pop(str(uid), None)
    w = V.S(state)
    w["seen"].pop(str(uid), None)
    for ref in [r for r, x in w["req"].items() if x["uid"] == str(uid)]:
        if w["req"][ref].get("asked"):
            w["req"][ref]["uid"] = ""          # a confirmed inquiry stays as a count, without the person
        else:
            del w["req"][ref]
    for m in w["mem"].values():                # the membership is a business record; its link to this Telegram account goes
        if m.get("uid") == str(uid):
            m["uid"] = ""
    for users in c["starts"].values():
        for k in ("first", "all"):
            if str(uid) in users.get(k, []):
                users[k].remove(str(uid))
    return bool(old)


def tidy(state: dict, now: datetime | None = None) -> None:
    now = now or datetime.now(timezone.utc)
    c = S(state)
    for p in c["leads"].values():
        p["ev"] = [e for e in p["ev"] if now - when(e[0]) < timedelta(days=EV_DAYS)][-KEEP_EV:]
        if p.get("msg") and p.get("last_in") and now - when(p["last_in"]) > timedelta(days=MSG_DAYS):
            p.pop("msg")
        if p.get("log"):
            p["log"] = [x for x in p["log"] if now - when(x[0]) <= timedelta(days=MSG_DAYS)]
    for d in sorted(c["days"])[:-KEEP_DAYS]:
        del c["days"][d]


# ---------- facts from the other modules ----------

def _pays(state: dict, uid: int | str | None = None, status: str | None = None) -> list[tuple[str, dict]]:
    from . import pro as PRO
    return [(k, p) for k, p in PRO.S(state)["pay"].items()
            if (uid is None or str(p["uid"]) == str(uid)) and (status is None or p["status"] == status)]


def _until(state: dict, uid) -> str | None:
    from . import pro as PRO
    return PRO.until(state, int(uid))


def ever_paid(state: dict, uid) -> bool:
    from . import pro as PRO
    return str(uid) in PRO.S(state)["paid"]


def opted_out(state: dict, uid) -> bool:
    p = lead(state, uid, make=False)
    return int(uid) in state.get("stopped", []) or bool(p and p.get("consent") == "out")


def ctx(state: dict, uid, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    p = lead(state, uid, make=False) or {}
    talk = [e for e in p.get("ev", []) if e[1] in MOVES and now - when(e[0]) < timedelta(hours=SALES_WINDOW_H)]
    return {"sales": bool(talk), "member": bool(_until(state, uid)), "pending": bool(_pays(state, uid, "waiting"))}


def stage(state: dict, uid, now: datetime | None = None) -> str:
    """Facts first (opt-out, open problem, money, membership), the conversation last."""
    p = lead(state, uid, make=False) or {"ev": []}
    if _pays(state, uid, "waiting"):
        return "PAYMENT_REVIEW_PENDING"
    tk = p.get("ticket")
    if tk:
        return "HUMAN_REVIEW" if tk["kind"] == "REVIEW" else "SUPPORT_REQUIRED"
    if opted_out(state, uid):
        return "OPTED_OUT"
    exp = _until(state, uid)
    if exp:
        if ever_paid(state, uid) and int(uid) in ((state.get("ref") or {}).get("pending") or []):
            return "ACTIVATION_PENDING"
        soon = ((now or datetime.now(timezone.utc)).astimezone(TZ) + timedelta(days=3)).strftime("%Y-%m-%d")
        return "RENEWAL_DUE" if ever_paid(state, uid) and exp <= soon else "ACTIVE_SUBSCRIBER"
    talk = [e[1] for e in p["ev"] if e[1] in MOVES]
    if ever_paid(state, uid) and (not talk or MOVES[talk[-1]] not in ("DECLINED", "PAYMENT_INSTRUCTIONS_REQUESTED")):
        return "EXPIRED_SUBSCRIBER"
    return MOVES[talk[-1]] if talk else "NEW_USER"


# ---------- recording ----------

def say(p: dict, side: str, text: str, at: datetime | None = None) -> None:
    """One line of the subscription conversation (in / bot / admin), redacted, in time order, kept MSG_DAYS."""
    p["log"] = sorted(p.get("log", []) + [[utc(at), side, redact(re.sub(r"<[^>]+>", "", text))]], key=lambda x: x[0])[-KEEP_LOG:]


def note(state: dict, uid, res: I.Result, text: str = "", mid: int = 0, now: datetime | None = None) -> dict:
    """Record one incoming message at the time it was sent (`now` = Telegram's date), wherever it falls in the history.
    The same Telegram message is never counted twice, and an old message arriving late never becomes «the last one»."""
    now = min(now or datetime.now(timezone.utc), datetime.now(timezone.utc)) if now is None or mid else now
    p = lead(state, uid, now=now)
    if mid and any(e[2] == mid for e in p["ev"]):
        return p
    before = [e for e in p["ev"] if e[1] in QUALIFIED and e[0] <= utc(now)]
    names = list(res.intents)
    if I.SUBSCRIBE in names or I.PAY_HOW in names:
        if re.search(r"النهارده|دلوقتي|حالا|علطول", I.normalize(text)):
            names.append("READY")
    if before and any(n in QUALIFIED for n in names):
        gap = now - when(before[-1][0])
        if gap >= timedelta(hours=24):
            names.append("RETURN")
        elif any(n in QUALIFIED and n not in {e[1] for e in before} for n in names):
            names.append("FOLLOWUP")
    # the primary goes last: stage() reads the latest conversational event
    for n in sorted(names, key=lambda n: n == res.primary):
        p["ev"].append([utc(now), n, mid])
    p["ev"] = sorted(p["ev"], key=lambda e: e[0])[-KEEP_EV:]
    p["first"] = min(p["first"], utc(now))
    newest = utc(now) >= p.get("last_in", "")
    if newest:
        p["last_in"] = utc(now)
    if text:
        if newest:
            p["msg"] = redact(text)
        say(p, "in", text, now)
    if res.product and newest:
        p["prod"] = [res.product, utc(now)]
    for n in res.intents:
        o = I.OBJECTION.get(n)
        if o:
            x = p["obj"].setdefault(o, {"first": utc(now), "n": 0})
            x["n"] += 1
            x["first"], x["last"] = min(x["first"], utc(now)), max(x.get("last", ""), utc(now))
    return p


def objection(p: dict) -> str | None:
    """The latest objection still open. Moving on to payment or subscribing afterwards counts as resolved."""
    go = [e[0] for e in p.get("ev", []) if e[1] in (I.PAY_HOW, I.SUBSCRIBE)]
    live = [(x["last"], k) for k, x in p.get("obj", {}).items() if not go or max(go) <= x["last"]]
    return max(live)[1] if live else None


def open_ticket(state: dict, uid, kind: str, now: datetime | None = None) -> bool:
    """True the first time (admins are told once), False if that problem is already open."""
    p = lead(state, uid, now=now)
    old = p.get("ticket")
    rank = [I.COMPLAINT, I.ACTIVATION, I.NO_ACCESS, I.PAID, I.HUMAN, "REVIEW"]
    if old and rank.index(kind) >= rank.index(old["kind"]):
        return False
    p["ticket"] = {"kind": kind, "at": old["at"] if old else utc(now)}
    return True


def close_ticket(state: dict, uid, by, now: datetime | None = None) -> bool:
    p = lead(state, uid, make=False)
    if not p or not p.get("ticket"):
        return False
    t = p.pop("ticket")
    p["done"] = (p["done"] + [{**t, "end": utc(now), "by": str(by)}])[-20:]
    audit(state, by, "ticket_closed", uid=str(uid), kind=t["kind"])
    return True


def start(state: dict, uid, code: str, now: datetime | None = None) -> bool:
    """A completed /start from a campaign link (Telegram never tells us about clicks). True = first time for this code."""
    if not CODE.match(code or ""):
        return False
    c, k = S(state), str(uid)
    p = lead(state, uid, now=now)
    s = c["starts"].setdefault(code, {"first": [], "all": [], "n": 0})
    s["n"] += 1
    new = k not in s["all"]
    if new:
        s["all"].append(k)
    if not p["src"]:
        s["first"].append(k)
    if not p["src"] or p["src"][-1][0] != code:
        p["src"] = (p["src"][:1] + p["src"][1:][-8:] + [[code, utc(now)]])
    return new


CONSENT_V = 2
CATS = {"pro": "جديد ميكا برو", "vip": "جروب واتساب الخاص", "offers": "العروض والخصومات", "news": "الجديد في البوت"}


def consent(state: dict, uid, yes: bool, source: str, now: datetime | None = None, cats=None) -> None:
    """cats=None → all categories. A category keeps when and where it was agreed, under which wording, and when it was taken back."""
    p, t = lead(state, uid, now=now), utc(now)
    book = p.setdefault("cons", {})
    for k in (cats or CATS):
        if yes:
            book[k] = {"at": t, "src": source, "v": CONSENT_V}
        elif k in book and not book[k].get("out"):
            book[k]["out"] = t
    on = [k for k, x in book.items() if not x.get("out")]
    p["consent"] = "in" if on else "out"
    p["chist"] = (p.get("chist", []) + [[utc(now), p["consent"], source]])[-10:]


# ---------- scores ----------

def agreed(state: dict, uid, cat: str) -> bool:
    """An explicit yes to this kind of message, still standing. Pressing Start is not one."""
    p = lead(state, uid, make=False) or {}
    x = (p.get("cons") or {}).get(cat)
    return p.get("consent") == "in" and not opted_out(state, uid) and (bool(x and not x.get("out")) if p.get("cons") else True)


def emergency(state: dict, by) -> None:
    """Everything that reaches out stops, and each thing has to be opened again on its own."""
    S(state)["cfg"].update(paused=True, followup=False, promo=False, pro_campaign=False, vip_campaign=False)
    audit(state, by, "emergency_stop")


def promos_on(state: dict) -> bool:
    f = S(state)["cfg"]
    return f["promo"] and not f["paused"]


def intent_score(p: dict, now: datetime | None = None) -> tuple[int, list[tuple[str, float, str]]]:
    """Σ weight × 2^(−age/72 h), each kind of evidence once (its newest). A ranking, not a probability."""
    now = now or datetime.now(timezone.utc)
    newest: dict[str, str] = {}
    for at, name, _ in p.get("ev", []):
        if name in WEIGHTS:
            newest[name] = max(at, newest.get(name, ""))
        elif name in (I.DECLINE, I.CANCEL, I.PAST):
            newest.clear()                 # said no: what came before doesn't count any more
    parts = [(n, WEIGHTS[n] * math.exp(-math.log(2) * max(0, (now - when(at)).total_seconds() / 3600) / 72), at)
             for n, at in newest.items()]
    for group, cap in CAPS:
        total = sum(x[1] for x in parts if x[0] in group)
        if total > cap:
            parts = [(n, w * cap / total if n in group else w, at) for n, w, at in parts]
    parts.sort(key=lambda x: -x[1])
    return min(100, round(sum(x[1] for x in parts))), parts


def engagement(state: dict, uid, now: datetime | None = None) -> list[tuple[str, int]]:
    """What this person really uses, with points (100 at most). At first anyone seen in 14 days got a flat 25, so
    everybody who had just written looked the same; now recency and number of days are graded."""
    from . import care as CARE
    now = now or datetime.now(timezone.utc)
    sig = CARE.signals(state, int(uid))
    seen = (state.get("users", {}).get(str(uid)) or {}).get("seen", "")
    out = []
    if seen:
        d = (now.astimezone(TZ).date() - datetime.strptime(seen, "%Y-%m-%d").date()).days
        out.append(("آخر استخدام", 15 if d <= 1 else 10 if d <= 7 else 5 if d <= 14 else 0))
    p = lead(state, uid, make=False) or {}
    out.append(("أيام اتكلم فيها عن الاشتراك", 5 * min(4, len({cairo(e[0])[:10] for e in p.get("ev", []) if now - when(e[0]) < timedelta(days=30)}))))
    out += [(n, w) for k, n, w in (("portfolio", "مسجل محفظة", 15), ("watch", "بيتابع أسهم", 10), ("alerts", "عامل تنبيهات", 10), ("challenge", "داخل التحدي", 10),
                                   ("asked", "سأل عن سهم", 10), ("invited", "دعا أصحابه", 5), ("ai", "سأل ميكا", 5)) if k in sig]
    return [x for x in out if x[1]]


def engagement_score(state: dict, uid, now: datetime | None = None) -> int:
    return min(100, sum(w for _, w in engagement(state, uid, now)))


def eligible(state: dict, uid, now: datetime | None = None) -> tuple[bool, str]:
    """May this person be in a sales ranking today? Separate from the score, which only says what they once asked for."""
    st = stage(state, uid, now)
    if st in ("ACTIVE_SUBSCRIBER", "RENEWAL_DUE", "ACTIVATION_PENDING"):
        return False, "مشترك فعلًا"
    if ever_paid(state, uid):
        return False, "مشترك سابق، مكانه في التجديدات"
    if not STAGES[st][1]:
        return False, STAGES[st][0]
    return True, "متاح"


def support_score(state: dict, uid, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    p = lead(state, uid, make=False) or {}
    base, since = 0, None
    if p.get("ticket"):
        base = {I.COMPLAINT: 60, I.ACTIVATION: 60, I.NO_ACCESS: 50, I.PAID: 45, I.HUMAN: 35, "REVIEW": 20}[p["ticket"]["kind"]]
        since = when(p["ticket"]["at"])
    for _, pay in _pays(state, uid, "waiting"):
        base = max(base, 50)
        at = datetime.strptime(pay["at"], "%Y-%m-%d %H:%M").replace(tzinfo=TZ)
        since = min(since, at) if since else at
    if not base:
        return 0
    return min(100, round(base + min(40, 4 * max(0, (now - since).total_seconds() / 3600))))


def band(n: int) -> str:
    return ("عالي جدًا" if n >= 85 else "عالي" if n >= 65 else "بيفكر" if n >= 40 else "بيجمع معلومات" if n >= 20 else "لسه بدري")


def next_step(state: dict, uid) -> str:
    st, p = stage(state, uid), lead(state, uid, make=False) or {}
    return {
        "PAYMENT_REVIEW_PENDING": "راجع التحويل في المحفظة ودوس ✅ أو ❌",
        "ACTIVATION_PENDING": "حدد الجروب الخاص بـ /vipgroup علشان يوصله اللينك",
        "SUPPORT_REQUIRED": "رد عليه الأول، ومفيش أي عرض قبل ما مشكلته تتحل",
        "HUMAN_REVIEW": "اقرا رسالته ورد بنفسك",
        "PAYMENT_INSTRUCTIONS_REQUESTED": "اتأكد إن بيانات التحويل وصلته واسأله لو وقف في حاجة",
        "READY_TO_SUBSCRIBE": "ساعده يختار الباقة",
        "WHATSAPP_LINK": "لو رسالته وصلتك على واتساب، أكدها بـ /vipask وكود المتابعة",
        "CHECKOUT_OPEN": "شوف وقف فين، وما تبعتلوش تذكير غير لو سأل",
        "LATER": "سيبه لحد ما يرجع لوحده", "LAPSED": "اسأله كان مشترك في إيه وإيه اللي كان ناقصه",
        "PRICE_INQUIRY": "اسأله محتاج إيه بالظبط في المتابعة",
        "TRIAL_REQUEST": "وضحله الـ 14 يوم المجانية بمفتاح ميكا",
        "TRUST_OBJECTION": "وريه السجل بالخسارة قبل المكسب",
        "PRICE_OBJECTION": "سيبه في المجاني، من غير ضغط",
        "RENEWAL_DUE": "التذكير بيتبعت لوحده، تابع لو سأل",
        "EXPIRED_SUBSCRIBER": "اسأله إيه اللي كان ناقصه",
        "DECLINED": "ما تبعتلوش عروض", "OPTED_OUT": "ما تبعتلوش أي حاجة",
    }.get(st, "رد على سؤاله" if p.get("ev") else "—")


# ---------- follow-ups: OFF until an admin approves ----------

QUIET_FROM, QUIET_TO = 21, 11       # no follow-up between 21:00 and 11:00 Cairo
GAP_H, PER_WEEK = 48, 2
FOLLOW = {
    "ask": ("كنت سألت عن ميكا برو ووافقت أبعتلك متابعة.\n\nلو فيه حاجة لسه مش واضحة في الاشتراك أو طريقة الدفع، اكتبها هنا وأرد عليك. "
            "ولو صرفت نظر عادي، المجاني شغال زي ما هو."),
}


def may_follow(state: dict, uid, now: datetime | None = None, tpl: str = "ask") -> tuple[bool, str]:
    now = now or datetime.now(timezone.utc)
    c, p = S(state), lead(state, uid, make=False)
    if c["cfg"]["paused"]:
        return False, "paused"
    if not c["cfg"]["followup"]:
        return False, "disabled"
    if not p or int(uid) not in state.get("subscribers", []):
        return False, "never started the bot"
    if opted_out(state, uid):
        return False, "opted out"
    if not agreed(state, uid, "pro"):
        return False, "no consent"
    if p.get("ticket"):
        return False, "open problem"
    from . import care as CARE
    if int(uid) in CARE.asleep(state):
        return False, "asked for quiet"
    st = stage(state, uid, now)
    if not STAGES[st][1]:
        return False, f"stage {st}"
    if not QUIET_TO <= now.astimezone(TZ).hour < QUIET_FROM:
        return False, "quiet hours"
    fu = p["fu"]
    if any(f["tpl"] == tpl for f in fu):
        return False, "already got this message"
    if fu and (not p.get("last_in") or p["last_in"] <= fu[-1]["at"]):
        return False, "last follow-up unanswered"
    if fu and now - when(fu[-1]["at"]) < timedelta(hours=GAP_H):
        return False, "48h gap"
    if sum(1 for f in fu if now - when(f["at"]) < timedelta(days=7)) >= PER_WEEK:
        return False, "weekly cap"
    if not p.get("last_in") or now - when(p["last_in"]) < timedelta(hours=24):
        return False, "talked less than 24h ago"
    if now - when(p["last_in"]) > timedelta(days=14):
        return False, "conversation is too old"
    return True, "ok"


# ---------- replies ----------

INTRO = "أنا ميكا، الرد الآلي بتاع ميكافيلي.\n\n"
NO_PROMISE = "مفيش حد يقدر يضمن مكسب في البورصة، ولا إحنا."


def _private(state: dict) -> str:
    """The main product. What members get is quoted only in the words an admin confirmed with /private."""
    v = S(state)["cfg"]["private"]
    if v["ok"]:
        return f"• <b>جروب واتساب الخاص</b>: {v['price']} ج لمدة {v['days']} يوم" + (f". {escape(v['what'])}" if v["what"] else "") + ". الاشتراك مع الإدارة على واتساب"
    return "لو تقصد جروب واتساب الخاص مش أدوات البوت، دوس «كلم الإدارة» وهيردوا عليك بتفاصيله."


def prices(state: dict, only: str = "") -> str:
    from . import pro as PRO
    if only == "vip":
        return _private(state)
    pr = " أو ".join(f"{PRO.price(state, k)} ج لمدة {p['days']} يوم" for k, p in PRO.PLANS.items())
    mine = f"• <b>ميكا برو</b> (أدوات جوه البوت + جروب ميكا): {pr}"
    return mine if only == "pro" else f"{_private(state)}\n{mine}"


def reply(state: dict, uid, res: I.Result) -> tuple[str, str]:
    """(text, keyboard name). Every fact comes from the live configuration or this person's own records."""
    from . import calls as CALLS, mika as M, pro as PRO
    n, exp, waiting = res.primary, _until(state, uid), _pays(state, uid, "waiting")
    free = f"وتقدر تجرب برو {M.VIP_DAYS} يوم من غير دفع لو {M.GOAL} من صحابك دخلوا البوت من لينكك"
    if n in (I.ACTIVATION, I.PAID, I.NO_ACCESS) or (n == I.STATUS and waiting):
        if waiting:
            return (f"تحويلك وصلنا يوم {waiting[-1][1]['at']} ولسه بيتراجع. بلّغت الإدارة تاني إنك مستني.\n\n"
                    "أول ما يتأكد إن المبلغ وصل هيجيلك رسالة هنا. ومحدش مننا هيطلب منك كود أو رقم سري.", "support")
        if exp:
            return (f"اشتراكك متفعل عندنا لحد <b>{exp}</b>.\n\nلو لينك الجروب مش شغال أو ما وصلكش، أنا بلّغت الإدارة تبعتلك "
                    "واحد جديد. طلب الانضمام ظاهر عندك معلق ولا مش ظاهر خالص؟", "support")
        if PRO.wants(state, int(uid)):
            return ("لسه صورة التحويل ما وصلتنيش. ابعتها هنا في الشات ده، ويكون باين فيها المبلغ والوقت.\n\n"
                    "بلّغت الإدارة كمان. ومحدش مننا هيطلب منك كود أو رقم سري.", "support")
        return ("حقك عليا، هنراجعها حالًا. مش لاقي تحويل متسجل على حسابك هنا، فبلّغت الإدارة.\n\n"
                "لو التحويل كان لميكا برو، دوس «أنا حوّلت لبرو» وابعت الصورة. ولو كان لجروب واتساب، الإدارة هترد عليك هنا.\n"
                "ما تبعتش أي كود سري أو بيانات بنكية.", "claim")
    if n == I.COMPLAINT:
        return ("وصلتني شكوتك وبعتها للإدارة دلوقتي، وهيردوا عليك هنا.\n\nلو فيها تحويل، اكتب تاريخه والمبلغ بس، من غير أي كود سري.", "support")
    if n == I.HUMAN:
        return "بلّغت الإدارة، وهيردوا عليك هنا في الشات. لو عندك تفاصيل اكتبها علشان يردوا أسرع.", "support"
    if n == I.ASK:
        return "سؤالك عن الاشتراك، بس مش متأكد إني فهمته صح. اختار الأقرب من تحت، أو دوس «كلم الإدارة» وهيردوا عليك.", "home"
    if n in (I.RENEW, I.STATUS):
        if exp:
            return f"اشتراكك في ميكا برو شغال لحد <b>{exp}</b>.\nلو جددت دلوقتي الأيام بتتزاد على اللي فاضل.", "renew"
        if ever_paid(state, uid):
            return "اشتراكك في ميكا برو خلص. تقدر تجدده من الزرار.\n\n" + prices(state), "sales"
        return ("مش لاقي اشتراك برو على حسابك هنا. لو مشترك في جروب واتساب الخاص، دوس «كلم الإدارة» وهما يقولولك الميعاد.", "sales")
    if n in (I.NO_PROMO, I.OPT_OUT):
        return "تمام، مش هتوصلك عروض ولا رسايل تسويقية تاني.", "plain"
    if n in (I.DECLINE, I.CANCEL):
        if exp:
            return f"تمام، مفيش تجديد تلقائي ومفيش حاجة هتتسحب منك. اشتراكك هيفضل شغال لحد <b>{exp}</b> وبعدها يقف لوحده.", "plain"
        return "ولا يهمك، ومش هبعتلك عروض. المجاني شغال زي ما هو، ولو احتجت أي سهم اكتب اسمه.", "plain"
    which = product_of(state, uid, res)
    if n == I.GUARANTEE:                      # never a price and never an offer here, whichever product they had in mind
        return ("لأ، مفيش ضمان. " + NO_PROMISE + "\n\nوما نقدرش نقولك إن أي اشتراك هيرجع تمنه أو هيعوض خسارة. لو الفلوس دي محتاجها، ما تدفعهاش في اشتراك ولا في سهم.\n\n"
                "اللي بيفيد فعلًا إنك تحدد هتخرج فين قبل ما تدخل. اكتب اسم أي سهم وشوف مستوى الوقف بتاعه، ببلاش.", "calm")
    if not which and n in ASK_WHICH:
        return which_text(state, uid, res), "which"
    if which == "vip" and (t := vip_reply(state, uid, n)):
        return t, "vip"
    if n == I.WHY_US:
        return ("سؤال في محله. اللي نقدر نقوله ويتراجع:\n• كل سعر بيتراجع من مصدرين، ولو مش متفقين البوت بيسكت\n• القراءات اللي ما نجحتش بتفضل في السجل زي اللي نجحت\n"
                "• فيه جزء مجاني كامل تجربه قبل ما تدفع\n\n" + NO_PROMISE + " لو ده مش كفاية تقتنع، خليك في المجاني لحد ما تطمن.", "trust")
    if n == I.TRIAL:
        t = f"مفيش يوم تجربة منفصل، بس فيه طريقة تجرب برو من غير دفع: {M.GOAL} من صحابك يدخلوا البوت من لينكك وتاخد {M.VIP_DAYS} يوم."
        if I.SUBSCRIBE in res.intents:
            t += "\n\nولو حابب تشترك على طول:\n" + prices(state, which)
        return t + "\n\nوقبل ده كله، جرب المجاني: اكتب اسم أي سهم وشوف الرد بنفسك.", "trial"
    if n == I.EXPENSIVE:
        return (f"ولا يهمك. لو الاشتراك هيضغط عليك خليك في المجاني، فيه التحليل والتنبيهات والتقرير اليومي.\n\n{free}.", "trial")
    if n == I.TRUST:
        rec = CALLS.record_text(state)
        return ("من حقك تتأكد قبل ما تدفع أي حاجة. " + NO_PROMISE + "\n\n" + (rec + ". والباقي ما وصلش، وبنقولها زي ما هي.\n\n" if rec else "")
                + "ابدأ بالمجاني أسبوع وقارن أرقامنا بشاشة شركتك، وبعدها قرر. إيه أكتر حاجة ضايقتك في التجربة اللي فاتت؟", "trust")
    if n == I.PAY_HOW:
        return ("الدفع لميكا برو بفودافون كاش، أو من إنستاباي على رقم المحفظة. اختار الباقة وهيطلعلك الرقم والمبلغ وكود التحويل.\n\n"
                "التفعيل بعد ما الإدارة تتأكد إن المبلغ وصل. ومحدش هيطلب منك كود أو رقم سري." + ("" if which == "pro" else "\n\n" + _private(state)), "plans")
    if n in (I.PRICE, I.DURATION):
        return (("" if which == "pro" else "عندنا منتجين منفصلين:\n") + prices(state, which) + "\n\nوكل اللي في البوت المجاني بيفضل مجاني. إيه أكتر حاجة محتاجها في المتابعة؟", "sales")
    if n == I.PROOF:
        rec = CALLS.record_text(state)
        return ((rec + ".\nالرقم ده فيه اللي وصل واللي ما وصلش.\n\n" if rec else "لسه مفيش سجل كفاية أعرضه عليك بأمانة.\n\n")
                + "أحسن مثال تجربه بنفسك: اكتب اسم أي سهم وقارن الرد بشاشة شركتك. " + NO_PROMISE, "trust")
    if n == I.COMPARE or n == I.CONFUSED:
        return ("إنت دلوقتي بتكلم <b>البوت</b>: بيرد على أي سهم ببلاش.\n"
                "• <b>القناة والجروبات العامة</b>: متابعة الجلسة ببلاش\n"
                "• <b>ميكا برو</b>: أدوات أكتر جوه البوت + جروب ميكا الخاص، باشتراك\n"
                + "• <b>جروب واتساب الخاص</b>: متابعة مع الإدارة على واتساب، باشتراك منفصل\n"
                + "\nقولي إنت بتدور على إيه قبل ما تحوّل أي حاجة.", "sales")
    if n == I.BENEFITS:
        return ("أهم اللي في <b>ميكا برو</b>:\n"
                f"• تنبيه لو سهمك اتحرك {PRO.MOVE_PRO:g}% بدل {PRO.MOVE_FREE:g}%\n• الأخبار وتحركات الأسهم في الخاص قبل الجروبات\n"
                f"• متابعة {PRO.PRO['watch']} سهم و{PRO.PRO['alerts']} تنبيه سعر\n• تحليل عميق لأي سهم، والسعر العادل بأكتر من طريقة\n\n"
                f"اللي مش فيه: توصيات مضمونة. {NO_PROMISE}\n\n" + prices(state) + "\n\nبتتابع كام سهم تقريبًا؟", "sales")
    if n == I.SUBSCRIBE:
        return ("تمام. " + ("" if which == "pro" else "عندنا:\n") + prices(state, which) + "\n\nلو أول مرة تعرفنا، جرب المجاني الأول واتأكد إنه مناسب ليك.", "plans")
    if n == I.LATER:
        return "تمام، مفيش استعجال. وقت ما تكون جاهز افتح /pro، ولحد ساعتها المجاني شغال معاك.", "plain"
    if n == I.PAST:
        return "لسه بتفكر في الاشتراك ولا صرفت نظر؟ لو فيه حاجة وقفتك اكتبها وأرد عليها.", "sales"
    if n == I.MUST:
        return ("لأ، مش لازم. تحليل أي سهم والتنبيهات والمحفظة والتقرير اليومي ببلاش ومن غير اشتراك.\n\n"
                "الاشتراك للي عاوز حدود أكبر وتنبيه أسرع وأدوات أعمق.", "sales")
    if n == I.LAPSED:
        return ("أهلًا بيك من تاني. كنت مشترك في جروب واتساب الخاص ولا في ميكا برو؟\n\nولو فيه حاجة كانت ناقصاك قولها، الإدارة بتقرا الكلام ده.", "sales")
    if n == I.FREE_OK:
        return "المجاني موجود ومش محتاج اشتراك: اكتب اسم أي سهم، أو تابع الجروب. لو احتجت أدوات أكتر بعدين هتلاقي برو في القايمة.", "plain"
    return "", ""


CONSENT = ("🔔 <b>رسايل اختيارية</b>\n\nتحب نبلغك بالعروض الجديدة ومميزات ميكا برو وتحديثات الاشتراكات من وقت للتاني؟\n\n"
           "رسالتين في الأسبوع بالكتير، وتقدر توقفها في أي وقت. ولو قلت لأ، كل حاجة في البوت شغالة زي ما هي.")


ASK_WHICH = (I.PRICE, I.SUBSCRIBE, I.PAY_HOW, I.TRIAL)       # these answers differ by product, so the product comes first
_WISH = {I.TRIAL: "تجرب الأول", I.PRICE: "تعرف السعر", I.PAY_HOW: "تعرف تحوّل إزاي", I.SUBSCRIBE: "تشترك", I.DURATION: "تعرف المدة", I.COMPARE: "تعرف الفرق", I.BENEFITS: "تعرف بتاخد إيه"}
_WHICH = ("تقصد ميكا برو بتاع البوت ولا جروب الواتساب؟", "تقصد أنهي فيهم: ميكا برو (أدوات البوت) ولا جروب الواتساب الخاص؟", "علشان أرد صح: تقصد ميكا برو ولا جروب الواتساب؟",
          "دول منتجين منفصلين. تقصد جروب الواتساب ولا ميكا برو بتاع البوت؟", "قولي بس تقصد أنهي واحد: جروب الواتساب ولا ميكا برو؟")


def which_text(state: dict, uid, res: I.Result) -> str:
    """One short question, and everything they asked for is repeated back and remembered until they pick."""
    p, want = lead(state, uid, make=False), [i for i in res.intents if i in _WISH]
    want.sort(key=lambda i: i != res.primary)
    if p is not None:
        p["ask"] = {"i": [res.primary] + [i for i in res.intents if i != res.primary], "at": utc()}
        p["askn"] = p.get("askn", -1) + 1
    q = _WHICH[(p or {}).get("askn", 0) % len(_WHICH)]
    if I.TRIAL in want and I.SUBSCRIBE in want:
        return "فهمتك: عاوز تجرب الأول، ولو مفيش تجربة مناسبة تشترك. الإجابة بتختلف حسب المنتج.\n\n" + q
    return (f"فهمتك: عاوز {_WISH[want[0]]} و{_WISH[want[1]]}.\n\n" if len(want) > 1 else "") + q


def answered(state: dict, uid, text: str, now: datetime | None = None) -> I.Result | None:
    """They were asked «which product?» and this is the answer: go back to what they wanted."""
    p = lead(state, uid, make=False) or {}
    a, t = p.get("ask"), I.normalize(text)
    left = re.sub(r"\b(?:ال|لل|ب|بال)?(?:ميكا|برو|بوت|بتاع|واتس\w*|جروب|خاص|برايفت|اتنين|اقصد|قصدي|هو|انا|عن|في|ال|طبعا|معلش|يعني|535|149|399|مع|بعض|لا|ايوه)\b", " ", t)
    w = I.product(text) or ("pro" if re.search(r"\bبوت|البوت\b", t) else "")
    if not a or not w or left.strip() or (now or datetime.now(timezone.utc)) - when(a["at"]) > timedelta(hours=24):
        return None
    return I.Result(a["i"][0], list(a["i"]), 0.95, product=w)


def product_of(state: dict, uid, res: I.Result) -> str:
    """What they are asking about: the words of this message, else what they were asking about in the last day."""
    if res.product:
        return res.product
    last = (lead(state, uid, make=False) or {}).get("prod")
    return last[0] if last and datetime.now(timezone.utc) - when(last[1]) < timedelta(days=1) else ""


def private_text(state: dict) -> str:
    v = S(state)["cfg"]["private"]
    if not v["ok"]:
        return "💚 <b>جروب واتساب الخاص</b>\n\nجروب متابعة منفصل عن البوت، وتفاصيله وسعره عند الإدارة. دوس «كلم الإدارة» وهيردوا عليك هنا."
    return ("💚 <b>جروب واتساب الخاص</b>\n\n" + (escape(v["what"]) if v["what"] else "جروب متابعة على واتساب مع الإدارة. اسألهم بيتابعوا إيه بالظبط قبل ما تحوّل")
            + f"\n\n<b>{v['price']} ج لمدة {v['days']} يوم.</b> الدخول بعد ما الإدارة تتأكد إن المبلغ وصل، ومفيش تجديد تلقائي.\n\n"
            f"ده منتج منفصل عن ميكا برو، والاشتراك في واحد مش بيفتح التاني. {NO_PROMISE}")


def vip_reply(state: dict, uid, n: str) -> str:
    """The WhatsApp group, in the customer's own question. Only what the owner stated: price, length, who runs it."""
    from . import pro as PRO
    v = S(state)["cfg"]["private"]
    if not v["ok"]:
        return ""
    price, what = f"<b>{v['price']} ج لمدة {v['days']} يوم</b>", escape(v["what"])
    return {
        I.PRICE: f"جروب واتساب الخاص بـ {price}، بتتدفع مرة ومفيش تجديد تلقائي.\n\n{what + chr(10) + chr(10) if what else ''}الاشتراك مع الإدارة على واتساب. دوس الزرار يطلعلك اللينك الرسمي وتسأل براحتك قبل أي تحويل.",
        I.DURATION: f"المدة {v['days']} يوم من يوم الدخول، والسعر {v['price']} ج. مفيش تجديد تلقائي، لو عاوز تكمل بتكلم الإدارة.",
        I.SUBSCRIBE: f"أهلًا بيك. جروب واتساب الخاص بـ {price}.\n\nدوس «كلمنا على واتساب»، والإدارة تقولك تحوّل فين. ولما المبلغ يوصل بتدخل الجروب.",
        I.PAY_HOW: "التحويل لجروب واتساب بيتم مع الإدارة نفسها، مش من هنا. دوس «كلمنا على واتساب» وهيبعتولك رقم التحويل.\n\nما تحوّلش على رقم جالك من أي حد تاني، ومحدش هيطلب منك رقم سري أو كود.",
        I.TRIAL: ("مش عندي تجربة متأكدة لجروب واتساب، فمش هوعدك بحاجة. تقدر تسأل الإدارة من الزرار.\n\nاللي تقدر تجربه دلوقتي ببلاش: القناة والبوت. تابعهم كام جلسة وشوف طريقة الشغل."),
        I.EXPENSIVE: f"فاهمك يا غالي. لو {v['price']} ج هتضغط عليك دلوقتي، خليك في المجاني: القناة، وتحليل أي سهم من البوت.\n\nولو محتاج أدوات بس، ميكا برو {PRO.price(state, 'm1')} ج في الشهر. ما تدفعش من فلوس محتاجها.",
        I.BENEFITS: (f"اللي بتاخده في جروب واتساب:\n{what}\n\nالمدة {v['days']} يوم بـ {v['price']} ج. {NO_PROMISE}" if what else
                     f"المتأكد عندي: جروب خاص على واتساب مع الإدارة، {v['days']} يوم بـ {v['price']} ج، ومفيش تجديد تلقائي.\n\nتفاصيل المتابعة اليومية اسأل عنها الإدارة قبل ما تدفع، علشان ما أقولكش حاجة مش دقيقة. {NO_PROMISE}"),
        I.COMPARE: f"الفرق ببساطة:\n• <b>البوت</b>: بيرد عليك لما تسأل عن سهم، وأغلبه ببلاش\n• <b>جروب واتساب</b>: متابعة مع الإدارة على واتساب، {price}\n\nالاشتراك في واحد مش بيفتح التاني. بتدور على إجابات وقت ما تسأل، ولا متابعة؟",
        I.RENEW: "تجديد جروب واتساب مع الإدارة على واتساب. دوس الزرار، وكود التجديد هيبقى في الرسالة.\n\nأنا مش بشوف مين جوه الجروب، فميعاد انتهاء اشتراكك عندهم.",
        I.STATUS: "أنا مش بشوف مين جوه جروب واتساب ولا ميعاد اشتراكه. الإدارة عندها الكشف، كلمهم من الزرار وهيقولولك.",
    }.get({I.CONFUSED: I.COMPARE}.get(n, n), "")


def offers_text(state: dict) -> str:
    from . import mika as M, pro as PRO
    now = (f"فيه عرض شغال لحد الساعة {PRO.flash_end(state)}:" if PRO.flash_on(state) else "مفيش خصم شغال دلوقتي. الأسعار العادية:")
    return (f"🎁 <b>العروض</b>\n\n{now}\n{prices(state)}\n\nومن غير دفع: {M.GOAL} من صحابك يدخلوا البوت من لينكك، وتاخد {M.VIP_DAYS} يوم برو."
            "\n\nلو عاوز نعرّفك بالعرض الجاي، دوس «عرّفني بالعروض الجاية». اختياري.")


def fit_text(state: dict, need: str) -> str:
    from . import pro as PRO
    return {"new": "لو لسه بتبدأ، المجاني كفاية دلوقتي: اكتب اسم أي سهم، واسأل عن أي مصطلح مش فاهمه. ما تدفعش غير لما تعرف محتاج إيه.",
            "few": f"لو بتتابع كام سهم، المجاني بيديك متابعة {PRO.FREE['watch']} سهم و{PRO.FREE['alerts']} تنبيهات. جربه الأول، ولو الحد ده ضاق عليك فكر في برو.",
            "live": f"لو بتتابع وقت الجلسة، الفرق في برو إن التنبيه بيجيلك عند {PRO.MOVE_PRO:g}% بدل {PRO.MOVE_FREE:g}%، وتحركات السوق بتوصلك في الخاص قبل الجروبات."}[need] + "\n\n" + NO_PROMISE


def variant(uid) -> str:
    """Stable A/B assignment inside the bot (one variable only: the wording of the main button)."""
    return "AB"[int(hashlib.sha256(f"cta1:{uid}".encode()).hexdigest(), 16) % 2]


# ---------- numbers ----------

def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float] | None:
    if not n:
        return None
    p, d = k / n, 1 + z * z / n
    mid, half = (p + z * z / (2 * n)) / d, z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, mid - half), min(1.0, mid + half)


def rate(k: int, n: int) -> str:
    w = wilson(k, n)
    return f"{k} من {n}" + (f" ({k / n:.0%}، المدى {w[0]:.0%}–{w[1]:.0%})" if w and n >= 5 else "")


def in_period(at: str | None, days: int, now: datetime, off: int = 0) -> bool:
    """`days` whole Cairo days ending `off` days ago (days=1, off=0 → today)."""
    if not at:
        return False
    d = (when(at) if at.endswith("Z") else datetime.strptime(at[:16], "%Y-%m-%d %H:%M").replace(tzinfo=TZ)).astimezone(TZ).date()
    last = now.astimezone(TZ).date() - timedelta(days=off)
    return last - timedelta(days=days - 1) <= d <= last


def numbers(state: dict, days: int = 1, off: int = 0, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    c = S(state)
    ev = {uid: {e[1] for e in p["ev"] if in_period(e[0], days, now, off)} for uid, p in c["leads"].items()}
    q = {u for u, s in ev.items() if s & QUALIFIED}
    ok = [p for _, p in _pays(state) if p["status"] in ("approved", "refunded") and in_period(p.get("done") or p["at"], days, now, off)]
    refunds = [p for _, p in _pays(state, status="refunded") if in_period(p.get("back"), days, now, off)]
    from . import vip as V
    outside = [s for s in c["sales"]] + V.sales(state)
    hand = [s for s in outside if in_period(s["at"], days, now, off)]
    firsts = {}
    for _, p in _pays(state):
        if p["status"] in ("approved", "refunded"):
            t = p.get("done") or p["at"]
            firsts[str(p["uid"])] = min(t, firsts.get(str(p["uid"]), "9"), key=lambda s: s.replace("T", " "))
    new_paid = {u for u, t in firsts.items() if in_period(t, days, now, off)}
    objs: dict[str, int] = {}
    for u in q | {u for u, s in ev.items() if s & set(I.OBJECTION)}:
        for o in {I.OBJECTION[n] for n in ev[u] if n in I.OBJECTION}:
            objs[o] = objs.get(o, 0) + 1
    done = [(when(t["end"]) - when(t["at"])).total_seconds() / 3600 for p in c["leads"].values() for t in p["done"]
            if in_period(t["end"], days, now, off)]
    return {"talked": sum(1 for s in ev.values() if s), "qualified": len(q), "price": sum(1 for s in ev.values() if I.PRICE in s),
            "trial": sum(1 for s in ev.values() if I.TRIAL in s), "pay_how": sum(1 for s in ev.values() if I.PAY_HOW in s),
            "paid": len(ok), "new_paid": len(new_paid), "q_paid": len(q & new_paid), "hand": len(hand),
            "revenue": sum(p["price"] for p in ok) + sum(s["price"] for s in hand), "refunds": sum(p["price"] for p in refunds) + sum(p["partial"]["amount"] for _, p in _pays(state, status="approved") if p.get("partial") and in_period(p["partial"]["at"], days, now, off)) + sum(s["price"] for s in outside if in_period(s.get("back"), days, now, off)),
            "objections": dict(sorted(objs.items(), key=lambda x: -x[1])), "solved": len(done),
            "hours": sum(done) / len(done) if done else None}


def old_inquiries(state: dict) -> dict:
    """What people had asked before this system existed: the texts the old bot couldn't answer (last 300, no names)."""
    n: dict[str, int] = {}
    for e in state.get("unknown", []):
        r = I.classify(e["t"])
        k = r.primary or ("REVIEW" if r.review else None)
        if k:
            n[k] = n.get(k, 0) + e.get("n", 1)
    return n


def audience(state: dict, now: datetime | None = None) -> list[tuple[str, int | None, str]]:
    """(name, value, source). None = not recorded, never shown as zero."""
    from . import care as CARE, pro as PRO
    now = now or datetime.now(timezone.utc)
    users, c, s, m = state.get("users", {}), S(state), PRO.S(state), members(state, now)
    subs = [u for u in state.get("subscribers", []) if u > 0]
    seen = lambda n: sum(1 for u in users.values() if u.get("seen", "") >= (now.astimezone(TZ) - timedelta(days=n)).strftime("%Y-%m-%d"))   # noqa: E731
    full_day = now - when(c["since"]) >= timedelta(hours=24)
    old = old_inquiries(state)
    waiting = _pays(state, status="waiting")
    care_days = (now.astimezone(TZ).date() - datetime(2026, 12, 27).date()).days
    part = lambda n: "" if care_days >= n else f". ناقص: التسجيل بدأ 27-12، يعني {care_days} يوم بس"   # noqa: E731
    return [
        ("كل اللي البوت يعرفهم", len({int(k) for k in users} | set(subs) | set(state.get("stopped", []))), "users ∪ subscribers ∪ stopped"),
        ("بيوصلهم رسايل", len(subs), "subscribers"),
        ("بيوصلهم ومش طالبين هدوء", len(set(subs) - CARE.asleep(state)), "subscribers − care.sleep"),
        ("نشطين آخر 24 ساعة", sum(1 for u in users.values() if now.timestamp() - u.get("ts", 0) < 86400) if full_day else None,
         "users.ts" if full_day else f"الوقت بالساعة بدأ يتسجل من {cairo(c['since'])}. أقرب رقم: {seen(1)} النهارده أو امبارح"),
        ("نشطين آخر 7 أيام", seen(6), "users.seen" + part(7)), ("نشطين آخر 30 يوم", seen(29), "users.seen" + part(30)),
        ("مشتركين دافعين في ميكا برو", m["bot_paid"], "pro.paid وله مدة شغالة"), ("برو ببلاش (دعوات وهدايا)", m["bot_free"], "مدة شغالة من غير تحويل متأكد"),
        ("اشتراكهم خلص", m["bot_expired"], "pro.paid ومدته خلصت"),
        ("أسئلة قديمة عن الاشتراك ما اتردش عليها", sum(v for k, v in old.items() if k not in (I.OPT_OUT, "REVIEW")), "unknown، آخر 300 رسالة بس ومن غير أسماء"),
        ("محادثات اشتراك من أول النظام", sum(any(e[1] in QUALIFIED for e in p["ev"]) for p in c["leads"].values()), "crm.leads من " + cairo(c["since"])),
        ("اختاروا باقة وما بعتوش تحويل", len(s["want"]), "pro.want"), ("بعتوا تحويل", len({p["uid"] for p in s["pay"].values()}), "pro.pay"),
        ("تحويلات محتاجة قرار", len(waiting), "pro.pay[waiting]"), ("اترفضت", len(_pays(state, status="rejected")), "pro.pay[rejected]"),
        ("مستنيين دخول الجروب", len((state.get("ref") or {}).get("pending") or []), "ref.pending"),
        ("مشاكل مفتوحة", sum(bool(p.get("ticket")) for p in c["leads"].values()), "crm.leads.ticket"),
        ("وافقوا على التسويق", sum(p.get("consent") == "in" for p in c["leads"].values()), "crm.leads.consent"),
        ("أعضاء جروب واتساب المسجلين", m["private"], "اللي الإدارة سجلتهم أو استوردتهم بس"),
        ("أسئلة البوت ما فهمهاش", len(state.get("unknown", [])), "unknown، بحد أقصى 300"),
        ("وقّفوا الرسايل بنفسهم", len(set(state.get("stopped", []))), "stopped"),
        ("طلبوا هدوء أو سكتوا", len(CARE.asleep(state)), "care.sleep"), ("قفلوا البوت", None, "تليجرام بيشيلهم من القايمة وما بنسجلش عددهم")]


NEEDS = {"new": "لسه ببدأ", "few": "بتابع كام سهم", "live": "بتابع وقت الجلسة"}
SEGMENTS = {   # name: who, from recorded actions only
    "سألوا عن السعر": lambda p, st: any(e[1] in (I.PRICE, I.DURATION) for e in p["ev"]),
    "طلبوا طريقة الدفع": lambda p, st: any(e[1] == I.PAY_HOW for e in p["ev"]),
    "عاوزين يشوفوا أو يجربوا الأول": lambda p, st: any(e[1] in (I.TRIAL, I.PROOF) for e in p["ev"]),
    "مترددين في الثقة": lambda p, st: bool({"TRUST", "PREVIOUS_BAD_EXPERIENCE"} & set(p.get("obj", {}))),
    "السعر عالي عليهم": lambda p, st: "PRICE" in p.get("obj", {}),
    "مش فاهمين الفرق": lambda p, st: "UNCLEAR_PRODUCT" in p.get("obj", {}),
    "سألوا عن العروض": lambda p, st: any(e[1] == "OFFERS" for e in p["ev"]),
    "فتحوا تفاصيل جروب واتساب": lambda p, st: any(e[1] == "PRIVATE" for e in p["ev"]),
    **{f"قال: {v}": (lambda p, st, k=k: p.get("need") == k) for k, v in NEEDS.items()},
}


def segments(state: dict) -> list[tuple[str, int, int]]:
    """(name, people, how many of them may be written to: agreed, no problem open, not a subscriber)."""
    out = []
    for name, f in SEGMENTS.items():
        who = [(u, p) for u, p in S(state)["leads"].items() if f(p, None)]
        out.append((name, len(who), sum(p.get("consent") == "in" and not no_promos(state, u) and eligible(state, u)[0] for u, p in who)))
    return out


def snapshot(state: dict, now: datetime | None = None) -> None:
    now = now or datetime.now(timezone.utc)
    n = numbers(state, 1, 0, now)
    S(state)["days"][now.astimezone(TZ).strftime("%Y-%m-%d")] = {k: n[k] for k in ("talked", "qualified", "paid", "new_paid", "revenue", "refunds")}


def no_promos(state: dict, uid) -> bool:
    """Existing promo broadcasts skip: opted out, said no, open problem, payment under review, asked for quiet."""
    from . import care as CARE
    if opted_out(state, uid) or int(uid) in CARE.asleep(state):
        return True
    return stage(state, uid) in ("DECLINED", "SUPPORT_REQUIRED", "HUMAN_REVIEW", "PAYMENT_REVIEW_PENDING", "ACTIVATION_PENDING")


# ---------- money, one product at a time ----------

PRODUCTS = {"bot": "ميكا برو (البوت)", "private": "جروب واتساب الخاص"}


def ledger(state: dict) -> list[dict]:
    """Every confirmed sale: which product, new or renewal, normal price or offer. Nothing is guessed from the amount:
    bot payments come from the bot's own payment records, private-group ones only from /sale."""
    from . import pro as PRO
    s, out, seen = PRO.S(state), [], set()
    offers = [f for f in s.get("flash_hist", []) + [s.get("flash") or {}] if f.get("start")]
    first_offer = min((f["start"] for f in offers), default="9")
    for pid, p in sorted(s["pay"].items(), key=lambda x: (x[1].get("done") or x[1]["at"])):
        if p["status"] not in ("approved", "refunded"):
            continue
        # records from before "list" existed: 299 was only ever the offer; 99 was the normal price until the first offer
        promo = p["price"] < p["list"] if p.get("list") else p["price"] == 299 or (p["price"] == 99 and p["at"] >= first_offer)
        out.append({"id": pid, "at": p.get("done") or p["at"], "product": "bot", "renewal": p["uid"] in seen, "promo": promo, "price": p["price"],
                    "back": p.get("back") or (p["at"] if p["status"] == "refunded" else (p.get("partial") or {}).get("at")),
                    "back_price": p["price"] if p["status"] == "refunded" else (p.get("partial") or {}).get("amount", p["price"]), "uid": str(p["uid"]), "src": p.get("src", "")})
        seen.add(p["uid"])
    for x in S(state)["sales"]:
        out.append({"id": x.get("id", "P?"), "at": x["at"], "product": "private", "renewal": bool(x.get("renewal")), "promo": False, "price": x["price"],
                    "back": x.get("back"), "uid": x.get("uid", ""), "src": x.get("src", "")})
    from . import vip as V
    return out + V.sales(state)


def products(state: dict, days: int = 30, off: int = 0, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    led, out = ledger(state), {}
    for k in PRODUCTS:
        mine = [x for x in led if x["product"] == k]
        r = [x for x in mine if in_period(x["at"], days, now, off)]
        back = [x for x in mine if in_period(x["back"], days, now, off)]
        out[k] = {"n": len(r), "gross": sum(x["price"] for x in r), "new": sum(not x["renewal"] for x in r), "renewal": sum(x["renewal"] for x in r),
                  "promo": sum(x["promo"] for x in r), "promo_gross": sum(x["price"] for x in r if x["promo"]), "refunds": len(back),
                  "refunded": sum(x.get("back_price", x["price"]) for x in back)}
        out[k]["net"] = out[k]["gross"] - out[k]["refunded"]
    return out


def members(state: dict, now: datetime | None = None) -> dict:
    """Memberships right now. Free access (invited friends, host gift, contest, admin gift) is never called a subscriber."""
    from . import pro as PRO, vip as V
    now = now or datetime.now(timezone.utc)
    active, paid = {str(u) for u in PRO.pro_ids(state)}, PRO.payers(state)
    sales = [x for x in S(state)["sales"] if not x.get("back")]
    return {"bot_paid": len(active & paid), "bot_free": len(active - paid), "bot_expired": len(paid - active),
            "private": sum(when(x["at"]) + timedelta(days=x.get("days", 30)) > now for x in sales) + V.count(state, V.today(now))
            if S(state)["sales"] or V.S(state)["mem"] else None}


def reconcile(state: dict) -> list[str]:
    """Where the money records disagree with each other. Empty = they match."""
    from . import pro as PRO, vip as V
    s, bad = PRO.S(state), []
    ok = {k for k, p in s["pay"].items() if p["status"] in ("approved", "refunded")}
    listed = {str(i) for v in s["paid"].values() if isinstance(v, list) for i in v}
    if ok - listed:
        bad.append(f"{len(ok - listed)} تحويل متأكد ومش مربوط بمشترك")
    if listed - ok:
        bad.append(f"{len(listed - ok)} اشتراك متسجل ومفيش تحويل متأكد وراه")
    dup = sum(1 for k in ok if s["pay"][k].get("dup"))
    if dup:
        bad.append(f"{dup} تحويل اتأكد بصورة اتبعتت قبل كده")
    total = sum(s["pay"][k]["price"] for k in ok) + sum(x["price"] for x in S(state)["sales"]) + sum(x["price"] for x in V.sales(state))
    if total != sum(x["price"] for x in ledger(state)):
        bad.append("مجموع المنتجات مش مساوي لمجموع التحويلات")
    return bad


# ---------- where do these numbers come from ----------

def origin(state: dict) -> dict:
    """production only inside the bot's own GitHub run with a real Telegram position; everything else says so."""
    import os
    prod = os.environ.get("GITHUB_ACTIONS") == "true" and bool(state.get("offset")) and os.environ.get("GITHUB_REF_NAME") == "main"
    return {"env": "production" if prod else "test", "run": os.environ.get("GITHUB_RUN_ID", "—"), "code": os.environ.get("GITHUB_SHA", "—")[:7]}


def evidence(state: dict, now: datetime | None = None) -> list[tuple[str, int | None, str]]:
    """Aggregates only, each with the exact record it was counted from."""
    from . import care as CARE, pro as PRO
    users, subs, c, m = state.get("users", {}), [u for u in state.get("subscribers", []) if u > 0], S(state), members(state, now)
    sleep, stopped = CARE.asleep(state), set(state.get("stopped", []))
    known = {int(k) for k in users} | set(subs) | stopped
    fake = sum(1 for u in known if u < 10000) + sum("تجربة" in (v.get("name") or "") for v in users.values())
    return [("ناس حقيقيين البوت يعرفهم", len(known), "users ∪ subscribers ∪ stopped"),
            ("داسوا Start أو كتبوا للبوت ولسه بيوصلهم", len(subs), "subscribers"),
            ("نقدر نبعتلهم فعلًا (من غير اللي نايمين)", len([u for u in subs if u not in sleep]), "subscribers − care.sleep"),
            ("وقّفوا الرسايل", len(stopped), "stopped"),
            ("وافقوا على التسويق", sum(p.get("consent") == "in" for p in c["leads"].values()), "crm.leads[consent=in]"),
            ("مشتركين دافعين في ميكا برو", m["bot_paid"], "pro.paid ∩ ref.vip الشغال"),
            ("برو ببلاش (دعوات وهدايا)", m["bot_free"], "ref.vip الشغال − pro.paid"),
            ("اشتراكهم خلص", m["bot_expired"], "pro.paid − ref.vip الشغال"),
            ("أعضاء جروب واتساب المسجلين", m["private"], "wa.mem + crm.sales"),
            ("تحويلات مستنية مراجعة", len(_pays(state, status="waiting")), "pro.pay[waiting]"),
            ("مستنيين دخول الجروب", len((state.get("ref") or {}).get("pending") or []), "ref.pending"),
            ("محادثات اشتراك متسجلة", sum(bool(p.get("log")) for p in c["leads"].values()), "crm.leads.log من " + cairo(c["since"])),
            ("سجلات شكلها تجريبي", fake, "id أقل من 10000 أو اسم فيه «تجربة»")]
