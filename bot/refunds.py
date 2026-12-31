"""↩️ Refunds: one transaction, its own days, nothing else.

Pro has one end date that paid months and gifts are added to, so every addition is written down (`state["pro"]["grants"]`):
which transaction or gift, from which day to which day. A verified full refund takes back only the unused days of its own
line; what was added later moves earlier by the same number of days and keeps its full length. The bot never decides alone:
  full refund     → preview → the admin confirms the money went back → applied once
  partial refund  → waits in `state["crm"]["refq"]` for an admin decision (keep the days, or take N of them)
  old payment whose days cannot be told apart from a gift → same queue
WhatsApp members have separate periods per payment, so the same rule is applied to those. Nothing here sends a customer a
message or moves money. Every step is in the audit log."""
from __future__ import annotations

from datetime import datetime, timedelta

from . import crm as CRM, mika as M, pro as PRO, vip as V
from . import refund_ledger as RL
import secrets

DAY = "%Y-%m-%d"


def _d(s: str) -> datetime:
    return datetime.strptime(s, DAY)


def _plus(day: str, n: int) -> str:
    return (_d(day) + timedelta(days=n)).strftime(DAY)


def _gap(a: str, b: str) -> int:
    return (_d(b) - _d(a)).days


def queue(state: dict) -> dict:
    return CRM.S(state).setdefault("refq", {})


# ---------- what a refund would do ----------

def _lines(state: dict, uid: str, pid: str, pay: dict) -> tuple[list[dict], str]:
    """The person's additions that explain today's end date, or why they can't be told apart."""
    exp = M.R(state)["vip"].get(uid)
    book = [dict(g) for g in PRO.S(state)["grants"].get(uid, [])]
    if book and book[-1]["to"] == exp:
        return (book, "") if any(g["id"] == f"pay:{pid}" for g in book) else ([], "التحويل ده أقدم من سجل المدد")
    if book:
        return [], "تاريخ الانتهاء مش مطابق لسجل المدد"
    # from before the book existed: only when this one payment explains the end date by itself
    start = (pay.get("done") or pay["at"])[:10]
    others = [k for k, p in PRO.S(state)["pay"].items() if str(p["uid"]) == uid and p["status"] == "approved" and k != pid]
    if not others and exp == _plus(start, PRO.PLANS[pay["plan"]]["days"]):
        return [{"id": f"pay:{pid}", "from": start, "to": exp}], ""
    return [], "المدة مخلوطة بهدية أو تحويل تاني من قبل ما السجل يبدأ"


def plan_bot(state: dict, pid: str) -> dict:
    """{"err"} or {"uid","price","take" (days),"before","after","review" (why a person has to decide)}. Changes nothing."""
    pay = PRO.S(state)["pay"].get(pid)
    if not pay:
        return {"err": "مفيش تحويل بالرقم ده."}
    if pay["status"] == "refunded":
        return {"err": f"التحويل #{pid} متسجل إنه رجع قبل كده يوم {pay.get('back', '—')}. مش هيتنفذ مرتين."}
    if pay["status"] != "approved":
        return {"err": "التحويل ده ما اتأكدش أصلًا، فمفيش حاجة ترجع."}
    uid, t = str(pay["uid"]), M.today()
    exp = M.R(state)["vip"].get(uid)
    left = RL.remaining(pay)
    if not left:
        return {"err": "مفيش مبلغ باقي للرجوع."}
    out = {"uid": uid, "price": left, "original_price": pay["price"], "before": exp, "after": exp, "take": 0, "review": "", "lines": []}
    if not exp or exp < t:
        return out                                            # nothing left to take back
    lines, why = _lines(state, uid, pid, pay)
    if why:
        return out | {"review": why}
    return out | _take(lines, f"pay:{pid}", t)


def _take(lines: list[dict], gid: str, t: str, days: int | None = None) -> dict:
    """Remove the unused part of one line; the later ones slide back whole."""
    i = next(k for k, g in enumerate(lines) if g["id"] == gid)
    g = lines[i]
    unused = max(0, _gap(max(g["from"], t), g["to"]))
    take = unused if days is None else min(days, unused)
    new = [dict(x) for x in lines]
    new[i]["to"] = _plus(g["to"], -take)
    if days is None:
        new[i]["void"] = t
    for x in new[i + 1:]:
        x["from"], x["to"] = _plus(x["from"], -take), _plus(x["to"], -take)
    end = new[-1]["to"]
    alive = any(x["to"] > max(x["from"], t) for x in new if not x.get("void"))
    if not alive and end <= t and days is None:
        end = _plus(t, -1)                                    # nothing else holds it open: it stops now, not tonight
    return {"take": take, "after": end, "lines": new}


# ---------- applying it, once ----------

def _write(state: dict, uid: str, plan: dict) -> None:
    r = M.R(state)
    if plan["after"] != plan["before"]:
        r["vip"][uid] = plan["after"]
        PRO.S(state)["warned"].pop(uid, None)
    if plan["lines"]:
        PRO.S(state)["grants"][uid] = plan["lines"]
    if plan["after"] and plan["after"] < M.today():
        r.setdefault("quiet_end", {})[uid] = plan["after"]    # mika.expire(): leave the group without the «come back» advert
        if int(uid) in r["pending"]:
            r["pending"].remove(int(uid))


def full_bot(state: dict, pid: str, by, days: int | None = None) -> tuple[bool, str]:
    """The admin has confirmed that all the money went back. No awaits: it happens completely or not at all."""
    plan = plan_bot(state, pid)
    if plan.get("err"):
        return False, plan["err"]
    if plan["review"]:
        return False, plan["review"]
    if pid in queue(state):
        return False, "فيه مراجعة مفتوحة للتحويل ده؛ خلصها الأول."
    pay = PRO.S(state)["pay"][pid]
    _write(state, plan["uid"], plan)
    RL.record(pay, plan["price"], datetime.now(CRM.TZ).strftime("%Y-%m-%d %H:%M"), by)
    CRM.audit(state, by, "refund", pid=pid, price=plan["price"], took=plan["take"], was=plan["before"] or "", now=plan["after"] or "")
    return True, (f"↩️ اتسجل رجوع باقي تحويل #{pid} ({plan['price']} ج).\n" + _effect(plan)
                  + "\n\nالتسجيل هنا مش بيبعت فلوس، والعضو ما اتبعتلوش حاجة. لو عاوز تبلّغه: <code>/reply " + plan["uid"] + " ...</code>")


def _effect(p: dict) -> str:
    if not p["before"] or p["before"] < M.today():
        return "مدته كانت خلصانة، فمفيش أيام اتشالت."
    if p["after"] < M.today():
        return f"اتشال {p['take']} يوم فاضلين من التحويل ده، وبرو هيقف (كان لحد {p['before']})."
    return f"اتشال {p['take']} يوم فاضلين من التحويل ده بس. اللي اشتراه أو كسبه غير كده زي ما هو: برو شغال لحد <b>{p['after']}</b> (كان {p['before']})."


def hold(state: dict, pid: str, amount: int, why: str, by) -> str:
    q = queue(state)
    if pid in q:
        return "فيه مراجعة مفتوحة للتحويل ده بالفعل."
    pay = PRO.S(state)["pay"].get(pid)
    if not pay or pay["status"] != "approved" or not 0 < amount <= RL.remaining(pay):
        return "المبلغ أكبر من المتبقي أو التحويل غير مؤكد."
    q[pid] = {"at": CRM.utc(), "by": str(by), "amount": amount, "why": why}
    if RL.events(pay):
        q[pid]["nonce"] = secrets.token_hex(4)
    CRM.audit(state, by, "refund_review", pid=pid, price=amount, why=why)
    return ""


def settle(state: dict, pid: str, by, days: int = 0) -> tuple[bool, str]:
    """The decision on a held refund: take `days` of the days left (0 = keep them all)."""
    x, pay = queue(state).get(pid), PRO.S(state)["pay"].get(pid)
    if not x or not pay or pay["status"] != "approved":
        return False, "مفيش مراجعة مفتوحة للتحويل ده."
    if not isinstance(days, int) or isinstance(days, bool) or days < 0 or not 0 < x["amount"] <= RL.remaining(pay):
        return False, "عدد الأيام أو المبلغ مش صالح."
    uid, exp, t = str(pay["uid"]), M.R(state)["vip"].get(str(pay["uid"])), M.today()
    left = max(0, _gap(t, exp)) if exp else 0
    cap = min(PRO.PLANS[pay["plan"]]["days"], left)
    if days > cap:
        return False, f"أقصى حاجة تتشال {cap} يوم."
    plan = {"before": exp, "after": exp, "take": 0, "lines": []}
    if days:
        lines, why = _lines(state, uid, pid, pay)
        plan |= _take(lines, f"pay:{pid}", t, days) if not why else {"take": days, "after": _plus(exp, -days)}
        if plan["take"] < days:
            return False, f"اللي فاضل من التحويل ده {plan['take']} يوم بس، والباقي مش بتاعه."
        if why:                                               # the book can't explain this person: restart it from the decided date
            plan["lines"] = [{"id": "decided", "from": t, "to": plan["after"]}] if plan["after"] >= t else []
    now = datetime.now(CRM.TZ).strftime("%Y-%m-%d %H:%M")
    _write(state, uid, plan)
    RL.record(pay, x["amount"], now, by)
    del queue(state)[pid]
    CRM.audit(state, by, "refund_decided", pid=pid, price=x["amount"], took=plan["take"], was=exp or "", now=plan["after"] or "")
    return True, f"✅ اتسجل رجوع {x['amount']} ج من #{pid}. " + (f"اتشال {plan['take']} يوم، والمدة بقت لحد {plan['after']} (كانت {exp})." if days else "المدة زي ما هي.")


# ---------- WhatsApp: every payment already has its own period ----------

def plan_wa(state: dict, ref: str, n: int | None = None) -> dict:
    m = V.S(state)["mem"].get(ref)
    if not m:
        return {"err": "مش لاقي العضو ده."}
    money = [i for i, p in enumerate(m["pay"]) if p["price"] is not None and p["kind"] != "import"]
    if not money:
        return {"err": "مفيش مبلغ متأكد أسجل رجوعه للعضو ده."}
    live = [i for i in money if not m["pay"][i].get("back")]
    i = n - 1 if n else live[-1] if live else money[-1]
    if i not in money:
        return {"err": "رقم الدفعة مش صح. شوفها في /vipwho " + ref}
    p = m["pay"][i]
    if p.get("back"):
        return {"err": f"الدفعة دي متسجل إنها رجعت قبل كده يوم {CRM.cairo(p['back'])}. مش هتتنفذ مرتين."}
    take = max(0, _gap(max(p["start"], V.today()), p["end"]) + 1)
    return {"i": i, "price": p["price"], "take": take, "start": p["start"], "end": p["end"],
            "later": [k for k, x in enumerate(m["pay"]) if x["start"] > p["end"] and not x.get("back")]}


def full_wa(state: dict, ref: str, i: int, by) -> tuple[bool, str]:
    x = plan_wa(state, ref, i + 1)
    if x.get("err"):
        return False, x["err"]
    m = V.S(state)["mem"][ref]
    m["pay"][i].update(back=CRM.utc(), back_by=str(by))
    for k in x["later"]:
        for f in ("start", "end"):
            m["pay"][k][f] = _plus(m["pay"][k][f], -x["take"])
    CRM.audit(state, by, "viprefund", ref=ref, n=i + 1, price=x["price"], took=x["take"])
    end = max((p["end"] for p in m["pay"] if not p.get("back")), default="")
    return True, (f"↩️ اتسجل رجوع {x['price']} ج ({ref}، الدفعة {i + 1}).\n" + (f"باقي مدده زي ما هي لحد <b>{end}</b>." if end >= V.today() else "مفيش مدة تانية شغالة ليه.")
                  + "\nالبوت مش بيشيل حد من جروب واتساب، دي عندك.")
