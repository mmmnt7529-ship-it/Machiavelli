"""💚 The main product: the private WHATSAPP group (535 EGP / 30 days). Its own records in state["wa"], never mixed with ميكا برو.

What the bot can and cannot know:
  · someone opened a screen here, or asked for the WhatsApp link → recorded by the bot itself
  · pressing the link and sending the message → invisible to Telegram. An inquiry counts only when an admin confirms it
    with the code in the customer's own message (/vipask), or Wati reports it (bot/wati.py, off until configured)
  · payment, joining the group, leaving → only what an admin typed. The bot has no access to the WhatsApp group
Nothing here messages a member. Renewal alerts go to the admins, with a ready link the admin sends themselves.
"""
from __future__ import annotations

import csv
import io
import re
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from urllib.parse import quote

from . import crm as CRM, payconf as PC

TARGET = 1000
CODES = {"MR535_TG_CHANNEL": "قناة تليجرام", "MR535_TG_BOT": "البوت", "MR535_FB": "فيسبوك", "MR535_TRIAL": "سأل عن تجربة", "MR535_RENEWAL": "تجديد"}
DAY = "%Y-%m-%d"
ALERTS = (7, 3, 1)
STAGES = [("seen", "فتحوا تفاصيل الجروب"), ("link", "طلبوا لينك واتساب"), ("asked", "استفسار متأكد على واتساب"), ("paid", "دفع متأكد"), ("in", "دخلوا الجروب"), ("again", "جددوا")]


def S(state: dict) -> dict:
    w = state.setdefault("wa", {})
    for k, v in (("since", CRM.utc()), ("seq", 0), ("mem", {}), ("req", {}), ("seen", {}), ("alert", {}), ("draft", {})):
        w.setdefault(k, v)
    return w


def today(now: datetime | None = None) -> str:
    return (now or datetime.now(timezone.utc)).astimezone(CRM.TZ).strftime(DAY)


def plus(day: str, n: int) -> str:
    return (datetime.strptime(day, DAY) + timedelta(days=n)).strftime(DAY)


# ---------- links ----------

def code_for(state: dict, uid, hint: str = "") -> str:
    """Where this person really came from, as far as the bot knows."""
    if any(m.get("uid") == str(uid) for m in S(state)["mem"].values()):
        return "MR535_RENEWAL"
    if hint in CODES:
        return hint
    src = [x[0] for x in (CRM.lead(state, uid, make=False) or {}).get("src", [])]
    last = src[-1] if src else ""
    return last if last in CODES else "MR535_TG_CHANNEL" if last.startswith(("VIP_", "MR_", "PRO_")) else "MR535_TG_BOT"


def request(state: dict, uid, hint: str = "", now: datetime | None = None) -> str:
    """The person asked for the WhatsApp link. One open request per person per week: tapping again gives the same code."""
    w, t = S(state), now or datetime.now(timezone.utc)
    code = code_for(state, uid, hint)
    for ref, r in w["req"].items():
        if r["uid"] == str(uid) and r["code"] == code and not r.get("asked") and t - CRM.when(r["at"]) < timedelta(days=7):
            return ref
    while True:
        ref = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(5))
        if ref not in w["req"]:
            break
    src = [x[0] for x in (CRM.lead(state, uid, make=False) or {}).get("src", [])]
    w["req"][ref] = {"uid": str(uid), "code": code, "at": CRM.utc(t), "post": src[-1] if src else ""}
    if len(w["req"]) > 5000:             # keep confirmed ones, drop the oldest unanswered
        for k in sorted((k for k, r in w["req"].items() if not r.get("asked")), key=lambda k: w["req"][k]["at"])[:500]:
            del w["req"][k]
    return ref


def link(code: str, ref: str = "", state: dict | None = None) -> str:
    v = CRM.S(state)["cfg"]["private"] if state else {"price": 535, "days": 30}
    t = ("السلام عليكم، عاوز أجدد اشتراكي في جروب واتساب الخاص." if code == "MR535_RENEWAL" else
         "السلام عليكم، عاوز أعرف هل فيه طريقة أجرب جروب واتساب الخاص قبل الاشتراك." if code == "MR535_TRIAL" else
         f"السلام عليكم، عاوز أعرف تفاصيل جروب واتساب الخاص ({v['price']} جنيه / {v['days']} يوم).")
    n = PC.wa_number(state or {})
    return n and f"https://wa.me/{n}?text=" + quote(f"{t}\nكود المتابعة: {code}{'-' + ref if ref else ''}", safe="")


def saw(state: dict, uid, now: datetime | None = None) -> None:
    w = S(state)
    w["seen"].setdefault(str(uid), CRM.utc(now))


def asked(state: dict, ref: str, by, now: datetime | None = None) -> str:
    ref = ref.strip().upper().rsplit("-", 1)[-1]
    r = S(state)["req"].get(ref)
    if not r:
        return ""
    if not r.get("asked"):
        r["asked"], r["by"] = CRM.utc(now), str(by)
        CRM.audit(state, by, "vip_inquiry", ref=ref, code=r["code"])
    return ref


# ---------- members ----------

DIG = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
DATE = re.compile(r"^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}))$")


def _date(t: str) -> str | None:
    m = DATE.match(t)
    if not m:
        return None
    y, mo, d = (m[1], m[2], m[3]) if m[1] else (m[6], m[5], m[4])       # 5-1-2027 = 5 January, as written in Egypt
    try:
        return datetime(int(y), int(mo), int(d)).strftime(DAY)
    except ValueError:
        return None


def phone(t: str) -> str:
    n = re.sub(r"\D", "", t)
    n = n[2:] if n.startswith("00") else n
    return "20" + n[1:] if re.fullmatch(r"01[0125]\d{8}", n) else "20" + n if re.fullmatch(r"1[0125]\d{8}", n) else n


def parse(line: str) -> dict:
    """«أحمد, 01012345678, 1-12-2026, 31-12-2026, 535, MR535_FB». One date = the END date. Whatever isn't understood is an error, not a guess."""
    line = line.translate(DIG).strip()
    parts = [x.strip() for x in re.split(r"[,،;|\t]", line)] if re.search(r"[,،;|\t]", line) else line.split()
    out: dict = {"name": "", "phone": "", "dates": [], "price": None, "src": "", "req": "", "err": ""}
    words = []
    for x in filter(None, parts):
        d, digits = _date(x), re.sub(r"[\s+()\-]", "", x)
        money = re.fullmatch(r"(\d{2,5})(?: ?(?:ج|جنيه|egp))?", x, re.I)
        if d:
            out["dates"].append(d)
        elif DATE.match(x):
            out["err"] = f"تاريخ مش صح: {x}"
        elif x.upper() in CODES or CRM.CODE.match(x.upper()):
            out["src"] = x.upper()
        elif re.fullmatch(r"#[A-Za-z0-9]{5}", x):
            out["req"] = x[1:].upper()
        elif digits.isdigit() and len(digits) >= 9:
            out["phone"] = phone(digits)
            if not re.fullmatch(r"[1-9]\d{8,14}", out["phone"]):
                out["err"] = "رقم تليفون مش صح"
        elif money:
            if out["price"] is not None:
                out["err"] = "فيه مبلغين"
            out["price"] = int(money[1])
        elif re.search(r"\d", x) and not re.search(r"[^\W\d_]", x):
            out["err"] = f"مش مفهوم: {x[:20]}"
        else:
            words.append(x)
    out["name"] = " ".join(words)[:40]
    if len(out["dates"]) > 2 or (len(out["dates"]) == 2 and out["dates"][0] > out["dates"][1]):
        out["err"] = "التواريخ: البداية وبعدها النهاية"
    if not out["name"] and not out["phone"]:
        out["err"] = out["err"] or "محتاج اسم أو رقم"
    return out


def last(m: dict) -> dict | None:
    good = [p for p in m["pay"] if not p.get("back")]
    return max(good, key=lambda p: p["end"]) if good else None


def on(m: dict, day: str) -> bool:
    return not (m.get("left") and m["left"] <= day) and any(p["start"] <= day <= p["end"] for p in m["pay"] if not p.get("back"))


def status(m: dict, day: str) -> str:
    x = last(m)
    return "خرج" if m.get("left") and m["left"] <= day else "من غير دفع" if not x else "شغال" if on(m, day) else "لسه ما بدأش" if x["start"] > day else "خلص"


def verified(p: dict) -> bool:
    return p["price"] is not None and p["kind"] != "import" and not p.get("back")


def find(state: dict, name: str, ph: str) -> str | None:
    """Same phone = same person. Without phones, the exact same name."""
    for ref, m in S(state)["mem"].items():
        if (ph and m["phone"] == ph) or (not ph and not m["phone"] and m["name"] == name):
            return ref
    return None


def add(state: dict, x: dict, by, imported: bool = False, now: datetime | None = None) -> tuple[str, str]:
    """(member ref, error). A payment is recorded only because an admin says the money arrived."""
    w, t, days = S(state), today(now), CRM.S(state)["cfg"]["private"]["days"]
    if x["err"]:
        return "", x["err"]
    if not imported and x["price"] is None:
        return "", "اكتب المبلغ اللي وصل فعلًا"
    if imported and not x["dates"]:
        return "", "محتاج تاريخ الانتهاء"
    old = find(state, x["name"], x["phone"])
    if old:
        return "", f"موجود قبل كده باسم {old}. للتجديد: /viprenew {old} 535"
    if x["req"] and x["req"] not in w["req"]:
        return "", "كود المتابعة مش موجود"
    if imported:
        start, end = (x["dates"][0], x["dates"][1]) if len(x["dates"]) == 2 else (plus(x["dates"][0], -days), x["dates"][0])
    else:
        start = x["dates"][0] if x["dates"] else t
        end = x["dates"][1] if len(x["dates"]) == 2 else plus(start, days)
    if (datetime.strptime(end, DAY) - datetime.strptime(start, DAY)).days > 400 or start > plus(t, 60):
        return "", "المدة أو البداية مش منطقية"
    w["seq"] += 1
    ref, r = f"V{w['seq']}", w["req"].get(x["req"]) or {}
    w["mem"][ref] = {"name": x["name"], "phone": x["phone"], "src": x["src"] or r.get("code", ""), "post": r.get("post", ""), "uid": r.get("uid", ""), "req": x["req"], "at": CRM.utc(now), "by": str(by), "in": None if not imported else CRM.utc(now),
                     "pay": [{"at": CRM.utc(now), "price": x["price"], "kind": "import" if imported else "new", "start": start, "end": end, "by": str(by)}]}
    if x["req"]:
        asked(state, x["req"], by, now)
        r["mem"] = ref
    CRM.audit(state, by, "vip_import" if imported else "vip_paid", ref=ref, price=x["price"] or 0)
    return ref, ""


def renew(state: dict, ref: str, price: int, by, now: datetime | None = None) -> str:
    """Early renewal adds to the days left; a late one starts today."""
    m = S(state)["mem"].get(ref)
    if not m:
        return ""
    t, x, days = today(now), last(m), CRM.S(state)["cfg"]["private"]["days"]
    if any(p["at"][:16] == CRM.utc(now)[:16] and p["price"] == price and p["kind"] == "renewal" for p in m["pay"]):
        return "dup"                    # the same command twice in a minute is one renewal
    start = plus(x["end"], 1) if x and x["end"] >= t and not m.get("left") else t
    end = plus(start, days)
    m["pay"].append({"at": CRM.utc(now), "price": price, "kind": "renewal", "start": start, "end": end, "by": str(by)})
    m["left"] = None
    CRM.audit(state, by, "vip_renewal", ref=ref, price=price)
    return end


def sales(state: dict) -> list[dict]:
    """Verified payments for CRM.ledger(). Imported amounts are shown on their own, never as confirmed revenue."""
    return [{"id": f"{ref}.{i}", "at": p["at"], "product": "private", "renewal": p["kind"] == "renewal", "promo": False, "price": p["price"], "back": p.get("back"),
             "uid": m.get("uid") or "", "src": m.get("post") or m.get("src") or "", "ref": ref}
            for ref, m in (state.get("wa") or {}).get("mem", {}).items() for i, p in enumerate(m["pay"], 1) if p["price"] is not None and p["kind"] != "import"]


# ---------- numbers ----------

def count(state: dict, day: str) -> int:
    return sum(on(m, day) for m in S(state)["mem"].values())


def stats(state: dict, days: int = 1, now: datetime | None = None) -> dict:
    """The last `days` Cairo days, today included."""
    w, t = S(state), today(now)
    a = plus(t, 1 - days)
    inside = lambda d: a <= d <= t   # noqa: E731
    local = lambda s: CRM.when(s).astimezone(CRM.TZ).strftime(DAY)   # noqa: E731
    P = [(m, p) for m in w["mem"].values() for p in m["pay"]]
    ended = [m for m in w["mem"].values() if (x := last(m)) and a <= plus(x["end"], 1) <= t]
    return {"active": count(state, t), "paid_active": sum(on(m, t) and any(verified(p) for p in m["pay"]) for m in w["mem"].values()),
            "new": sum(p["kind"] == "new" and inside(local(p["at"])) for _, p in P if not p.get("back")), "renew": sum(p["kind"] == "renewal" and inside(local(p["at"])) for _, p in P if not p.get("back")),
            "expired": len(ended), "left": sum(bool(m.get("left")) and inside(m["left"]) for m in w["mem"].values()), "net": count(state, t) - count(state, plus(a, -1)),
            "gross": sum(p["price"] for _, p in P if p["kind"] != "import" and p["price"] is not None and inside(local(p["at"]))), "back": sum(p["price"] for _, p in P if p.get("back") and p["kind"] != "import" and p["price"] is not None and inside(local(p["back"]))),
            "imported": sum(p["kind"] == "import" for _, p in P), "links": sum(inside(local(r["at"])) for r in w["req"].values()), "asked": sum(bool(r.get("asked")) and inside(local(r["asked"])) for r in w["req"].values())}


def funnel(state: dict, code: str = "") -> list[tuple[str, int, str]]:
    w = S(state)
    req = {k: r for k, r in w["req"].items() if not code or r["code"] == code}
    who = {r["uid"] for r in req.values()}
    mem = [m for m in w["mem"].values() if m["pay"][0]["kind"] != "import" and (not code or m.get("src") == code)]
    n = {"seen": len(set(w["seen"]) | who) if not code else len(who & set(w["seen"]) | who), "link": len(who), "asked": len({r["uid"] for r in req.values() if r.get("asked")}), "paid": sum(any(verified(p) for p in m["pay"]) for m in mem),
         "in": sum(bool(m.get("in")) for m in mem), "again": sum(any(p["kind"] == "renewal" and not p.get("back") for p in m["pay"]) for m in w["mem"].values() if not code or m.get("src") == code)}
    how = {"seen": "البوت", "link": "البوت", "asked": "تأكيد أدمن", "paid": "تأكيد أدمن", "in": "تأكيد أدمن", "again": "تأكيد أدمن"}
    return [(name, n[k], how[k]) for k, name in STAGES]


def renewal_rate(state: dict, now: datetime | None = None) -> tuple[int, int]:
    """(renewed, came due). A membership is due when a period ended; renewed = another period was paid after it."""
    t, yes, due = today(now), 0, 0
    for m in S(state)["mem"].values():
        good = sorted((p for p in m["pay"] if not p.get("back")), key=lambda p: p["end"])
        for i, p in enumerate(good):
            if p["end"] < t or i < len(good) - 1:
                due, yes = due + 1, yes + (i < len(good) - 1)
    return yes, due


def due(state: dict, within: int = 7, now: datetime | None = None) -> list[tuple[int, str, dict]]:
    t = datetime.strptime(today(now), DAY)
    rows = [((datetime.strptime(x["end"], DAY) - t).days, ref, m) for ref, m in S(state)["mem"].items() if not m.get("left") and (x := last(m))]
    return sorted((r for r in rows if 0 <= r[0] <= within), key=lambda r: r[0])


def alert(state: dict, now: datetime | None = None) -> str:
    """Once per member per step (7, 3, 1 days). To the admins only."""
    w, rows = S(state), []
    for left, ref, m in due(state, 7, now):
        step = next(k for k in reversed(ALERTS) if left <= k) if left <= 7 else None
        key = f"{ref}:{last(m)['end']}:{step}"
        if step and key not in w["alert"]:
            w["alert"][key] = today(now)
            rows.append((left, ref, m))
    for k in [k for k, d in w["alert"].items() if d < plus(today(now), -60)]:
        del w["alert"][k]
    if not rows:
        return ""
    return ("⏳ <b>اشتراكات واتساب قربت تخلص</b>\n\n" + "\n".join(f"• {ref} {escape(m['name'] or 'من غير اسم')}: " + ("بيخلص النهارده" if d == 0 else f"فاضل {d} يوم") + f" ({last(m)['end']})" for d, ref, m in rows[:40])
            + "\n\nالبوت ما بعتش لحد فيهم. لرسالة جاهزة تبعتها بنفسك: <code>/vipwho " + rows[0][1] + "</code>\nبعد ما المبلغ يوصل: <code>/viprenew " + rows[0][1] + " 535</code>")


# ---------- admin screens ----------

def name_of(ref: str, m: dict) -> str:
    return f"{ref} {escape(m['name'] or 'من غير اسم')}" + (f" (…{m['phone'][-4:]})" if m["phone"] else "")


def _base(state: dict) -> str:
    n = sum(m["pay"][0]["kind"] == "import" for m in S(state)["mem"].values())
    return (f"مستوردين من كشف الإدارة: {n}" if n else "⬜ الأعضاء الحاليين لسه ما اتسجلوش، فالأرقام هنا مش عدد الجروب الحقيقي. استوردهم بـ /vipimport")


def text(state: dict, cmd: str, arg: str = "", now: datetime | None = None) -> str | None:
    w, t = S(state), today(now)
    v = CRM.S(state)["cfg"]["private"]
    if cmd == "/vip":
        d, m = stats(state, 1, now), stats(state, 30, now)
        bar = min(10, round(d["active"] / TARGET * 10))
        return (f"💚 <b>جروب واتساب الخاص</b> · {v['price']} ج / {v['days']} يوم\n{t}\n\nالأعضاء الشغالين المسجلين: <b>{d['active']:,}</b>\nمنهم دفع أكدته الإدارة هنا: {d['paid_active']:,}\n"
                f"الهدف {TARGET:,}: {'🟩' * bar}{'⬜' * (10 - bar)} فاضل <b>{max(0, TARGET - d['active']):,}</b>\n\n<b>النهارده:</b> {d['new']} جديد · {d['renew']} تجديد · {d['expired']} خلص · صافي {d['net']:+}\n"
                f"<b>30 يوم:</b> {m['new']} جديد · {m['renew']} تجديد · {m['expired']} خلص\nإيراد متأكد في 30 يوم: <b>{m['gross'] - m['back']:,} ج</b>\nقربوا يخلصوا (7 أيام): <b>{len(due(state, 7, now))}</b>\n\n<i>{_base(state)}</i>")
    if cmd == "/vipleads":
        rows = sorted(((k, r) for k, r in w["req"].items() if not r.get("mem")), key=lambda x: (not x[1].get("asked"), x[1]["at"]), reverse=False)
        rows = [x for x in rows if x[1].get("asked")] + sorted((x for x in rows if not x[1].get("asked")), key=lambda x: x[1]["at"], reverse=True)
        L = ["🎯 <b>مهتمين بجروب واتساب</b>", ""] + [f"{i}. {CODES[r['code']]} · كود <code>{k}</code> · {'✅ كلم الإدارة' if r.get('asked') else 'طلب اللينك'} {CRM.cairo(r.get('asked') or r['at'])}\n   {_lead(state, r['uid'])}"
                                                        for i, (k, r) in enumerate(rows[:20], 1)]
        only = [u for u in w["seen"] if u not in {r["uid"] for r in w["req"].values()}]
        return "\n".join(L if rows else L + ["لسه محدش طلب اللينك."]) + (f"\n\nفتحوا التفاصيل بس: {len(only)}" if only else "") + "\n\n<i>البوت مش بيشوف هل الرسالة اتبعتت على واتساب. لما توصلك رسالة فيها كود:</i> <code>/vipask الكود</code>"
    if cmd == "/vipstats":
        L = ["🔻 <b>رحلة العميل لجروب واتساب</b>", ""]
        prev = None
        for n, x, how in funnel(state):
            L.append(f"• {n}: <b>{x}</b>" + (f" ({x / prev:.0%})" if prev and x <= prev else "") + f" <i>{how}</i>")
            prev = x
        L += ["", "<b>حسب المصدر</b> (طلب لينك ← استفسار ← دفع)"]
        for c, name in CODES.items():
            f = [x for _, x, _ in funnel(state, c)]
            L.append(f"• {name}: {f[1]} ← {f[2]} ← {f[3]}")
        n = CRM.numbers(state, 30)["objections"]
        L += ["", "<b>أكتر الاعتراضات (30 يوم):</b> " + ("، ".join(f"{CRM.OBJ_AR[k]} {x}" for k, x in list(n.items())[:3]) or "لسه مفيش")]
        bad = [m for m in w["mem"].values() if not m.get("src") and m["pay"][0]["kind"] != "import"]
        return "\n".join(L + ([f"مصدرهم مش معروف: {len(bad)}"] if bad else []) + ["", f"<i>الضغط على اللينك نفسه وإرسال الرسالة مش ظاهرين للبوت. التسجيل بدأ {CRM.cairo(w['since'])}.</i>"])
    if cmd == "/viprenewals":
        rows, y = due(state, 7, now), renewal_rate(state, now)
        late = sorted(((last(m)["end"], ref, m) for ref, m in w["mem"].items() if last(m) and last(m)["end"] < t and not m.get("left")), reverse=True)
        L = ["⏳ <b>التجديدات</b>", ""] + [f"• {name_of(ref, m)}: " + ("النهارده" if d == 0 else f"فاضل {d} يوم") for d, ref, m in rows[:40]]
        L += [] if rows else ["مفيش حد بيخلص في 7 أيام."]
        L += ["", f"⌛ خلصوا وما جددوش: {len(late)}"] + [f"• {name_of(ref, m)}: {e}" for e, ref, m in late[:15]]
        return "\n".join(L + ["", "نسبة التجديد المسجلة: " + CRM.rate(*y), "\nكارت ورسالة جاهزة: <code>/vipwho V1</code> · بعد التحويل: <code>/viprenew V1 535</code>"])
    if cmd == "/viprevenue":
        L = ["💰 <b>إيراد جروب واتساب</b> (اللي أكدته الإدارة بس)", ""]
        for n, d in (("النهارده", 1), ("7 أيام", 7), ("30 يوم", 30)):
            x = stats(state, d, now)
            L.append(f"{n}: <b>{x['gross'] - x['back']:,} ج</b> · {x['new']} جديد · {x['renew']} تجديد" + (f" · رجع {x['back']:,} ج" if x["back"] else ""))
        good = [x for x in sales(state) if not x["back"]]
        imp = [p["price"] for m in w["mem"].values() for p in m["pay"] if p["kind"] == "import" and not p.get("back")]
        old = [x for x in CRM.S(state)["sales"] if not x.get("back")]
        L += ["", f"الإجمالي المسجل: <b>{sum(x['price'] for x in good):,} ج</b> من {len({x['ref'] for x in good})} عضو"]
        if imp:
            L.append(f"مبالغ مستوردة من الكشف: {sum(x for x in imp if x):,} ج من {sum(x is not None for x in imp)} عضو، {sum(x is None for x in imp)} من غير مبلغ. مش داخلة في الإيراد المتأكد.")
        if old:
            L.append(f"متسجل بـ /sale من غير عضو: {sum(x['price'] for x in old):,} ج")
        return "\n".join(L + ["", "<i>ميكا برو مش داخل هنا خالص، إيراده في /revenue.</i>"])
    if cmd == "/vipgrowth":
        L = ["📈 <b>النمو اليومي</b> (آخر 14 يوم)", "", "<code>اليوم   شغال جديد تجديد خلص صافي</code>"]
        for i in range(13, -1, -1):
            d = plus(t, -i)
            x = stats(state, 1, datetime.strptime(d, DAY).replace(hour=12, tzinfo=CRM.TZ))
            L.append(f"<code>{d[5:]}  {x['active']:>4} {x['new']:>4} {x['renew']:>5} {x['expired']:>4} {x['net']:>+4}</code>")
        return "\n".join(L + ["", f"<i>{_base(state)}. الأيام اللي قبل {CRM.cairo(w['since'])[:10]} ناقصة لأن اللي خرج قبلها مش متسجل.</i>"])
    if cmd == "/vipforecast":
        return forecast(state, now)
    return None


def _lead(state: dict, uid) -> str:
    u = (state.get("users", {}).get(str(uid)) or {}).get("name") or "عضو"
    p = CRM.lead(state, uid, make=False) or {}
    o = CRM.objection(p) if p else ""
    return f"{escape(u)} <code>{uid}</code>" + (f" · {CRM.OBJ_AR[o]}" if o in CRM.OBJ_AR else "")


def forecast(state: dict, now: datetime | None = None) -> str:
    """Arithmetic, and it says so. A date appears only after enough recorded days and sales."""
    w, t = S(state), today(now)
    active, (yes, n), x = count(state, t), renewal_rate(state, now), stats(state, 30, now)
    days = (datetime.strptime(t, DAY) - datetime.strptime(CRM.when(w["since"]).astimezone(CRM.TZ).strftime(DAY), DAY)).days + 1
    L = [f"🎯 <b>الطريق لـ {TARGET:,} عضو</b>", "", f"شغالين ومسجلين: {active:,} · فاضل {max(0, TARGET - active):,}", ""]
    if days >= 14 and n >= 20 and x["new"] >= 20:
        a, new, keep, m = float(active), x["new"] / min(days, 30) * 30, yes / n, 0
        while a < TARGET and m < 36:
            nxt = a * keep + new
            m += 1
            if nxt <= a + 0.5:
                m = 99
                break
            a = nxt
        L += [f"بمعدلك المسجل: {new:.0f} جديد في الشهر وتجديد {keep:.0%} (من {n}).", f"لو فضلوا زي ما هم: حوالي {m} شهر." if m < 36 else f"بالمعدل ده الجروب هيثبت عند حوالي {new / (1 - keep):,.0f} عضو ومش هيوصل للهدف." if keep < 1 else "المعدل ده مش بيوصل للهدف في 3 سنين."]
    else:
        L += [f"⬜ لسه مفيش بيانات تكفي لتوقع: محتاج 14 يوم تسجيل (عندك {days})، و20 اشتراك جديد (عندك {x['new']})، و20 ميعاد تجديد (عندك {n})."]
    L += ["", "<b>علشان تحافظ على 1000، محتاج كل شهر:</b>"] + [f"• لو {k}% بيجددوا: {TARGET * (100 - k) // 100} عضو جديد" for k in (50, 60, 70, 80, 90)]
    return "\n".join(L + ["", "<i>دي حسبة ضرب وطرح على افتراضات، مش توقع. أكبر رافعة هي نسبة التجديد.</i>"])


def card(state: dict, ref: str, now: datetime | None = None) -> str:
    m = S(state)["mem"].get(ref)
    if not m:
        return ""
    kinds = {"new": "أول اشتراك", "renewal": "تجديد", "import": "مستورد"}
    L = [f"👤 <b>{name_of(ref, m)}</b> · {status(m, today(now))}", f"المصدر: {CODES.get(m['src'], m['src'] or 'مش معروف')}", f"دخول الجروب: {'✅ ' + CRM.cairo(m['in']) if m.get('in') else 'لسه ما اتأكدش (/vipin ' + ref + ')'}", ""]
    for p in m["pay"]:
        L.append(f"• {kinds[p['kind']]}: {'المبلغ مش مسجل' if p['price'] is None else str(p['price']) + ' ج'} · من {p['start']} لـ {p['end']}" + (" · ↩️ رجع" if p.get("back") else ""))
    return "\n".join(L)


def renewal_link(m: dict) -> str:
    """Opens the admin's own WhatsApp with a draft to this member. The admin decides to press send."""
    x = last(m)
    t = (f"السلام عليكم{' يا ' + m['name'].split()[0] if m['name'] else ''}، اشتراكك في جروب ميكافيلي الخاص بيخلص يوم {x['end']}. "
         "لو حابب تكمل معانا قولي، ولو فيه حاجة كانت ناقصاك يهمني أعرفها.\nMR535_RENEWAL")
    return f"https://wa.me/{m['phone']}?text=" + quote(t, safe="")


def export(state: dict, now: datetime | None = None) -> bytes:
    b = io.StringIO()
    out = csv.writer(b)
    out.writerow(["ref", "name", "phone", "status", "source", "start", "end", "verified_paid_egp", "renewals", "joined_group"])
    safe = lambda s: "'" + s if s[:1] in "=+-@" else s   # noqa: E731
    for ref, m in S(state)["mem"].items():
        x = last(m) or {"start": "", "end": ""}
        out.writerow([ref, safe(m["name"]), m["phone"], status(m, today(now)), m["src"], x["start"], x["end"], sum(p["price"] for p in m["pay"] if verified(p)), sum(p["kind"] == "renewal" for p in m["pay"]), bool(m.get("in"))])
    return b.getvalue().encode("utf-8-sig")


HELP = ("💚 <b>أوامر جروب واتساب</b>\n\n/vip اللوحة · /vipleads المهتمين · /vipstats الرحلة والمصادر\n/viprenewals التجديدات · /viprevenue الإيراد · /vipgrowth النمو · /vipforecast الطريق لـ 1000\n/vipcampaign حملة الـ 30 يوم\n\n"
        "<b>التسجيل:</b>\n<code>/vipask AB2CD</code> وصلك استفسار فيه الكود ده\n<code>/vipadd أحمد 01012345678 535 #AB2CD</code> المبلغ وصل\n<code>/vipin V1</code> دخل الجروب\n<code>/viprenew V1 535</code> جدد\n<code>/vipout V1</code> خرج\n"
        "<code>/viprefund V1</code> رجّعت آخر مبلغ\n<code>/vipwho V1</code> كارت العضو\n/vipimport استيراد الأعضاء الحاليين · /vipcsv كشف الأعضاء · /viplinks اللينكات")
