"""📂 The evidence book: every corporate fact with where it came from and when. Shipped facts (egx_data/facts.json) + what an admin adds
with /fact (state["facts"]). Corrections replace nothing: the old line stays, marked superseded. Document text is data, never instructions.

status  doc   = an admin opened the document and typed what is written there        → «مؤكد بمستند»
        press = published by a named news site, the official paper not opened here  → «احتمال يحتاج تأكيد»
        cited = quoted to us from an official announcement nobody has opened here   → «احتمال يحتاج تأكيد»"""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from html import escape
from pathlib import Path
from urllib.parse import urlparse

SHIPPED = json.loads((Path(__file__).parent / "egx_data" / "facts.json").read_text(encoding="utf-8"))
LABEL = {"doc": "✅ مؤكد بمستند", "calc": "🧮 محسوب من الأرقام", "press": "🟡 احتمال يحتاج تأكيد", "cited": "🟡 احتمال يحتاج تأكيد", "none": "⬜ غير متاح"}
OFFICIAL = ("egx.com.eg", "fra.gov.eg", "mcsd.com.eg", "cbe.org.eg")
# field → (kind of value, Arabic name). owner:<name> and promise:<what> take a free name after the colon.
FIELDS = {
    "rights.issue": ("num", "عدد أسهم الزيادة"), "rights.old_total": ("num", "عدد الأسهم قبل الزيادة"), "rights.price": ("num", "سعر الاكتتاب للسهم"),
    "rights.code": ("text", "كود الحق"), "rights.last_entitled": ("date", "آخر يوم شراء بالحق"), "rights.ex_date": ("date", "أول جلسة من غير الحق"),
    "rights.trade_from": ("date", "بداية تداول الحق"), "rights.trade_to": ("date", "آخر يوم تداول للحق"), "rights.sub_to": ("date", "غلق الاكتتاب"),
    "split.new": ("num", "عدد الأسهم الجديدة"), "split.old": ("num", "مقابل كل كام سهم قديم"), "split.ex_date": ("date", "أول جلسة بعد التعديل"),
    "coupon.amount": ("num", "الكوبون للسهم"), "coupon.ex_date": ("date", "أول جلسة من غير الكوبون"), "coupon.pay_date": ("date", "تاريخ الصرف"),
    "chair": ("text", "رئيس مجلس الإدارة"), "ceo": ("text", "الرئيس التنفيذي"), "md": ("text", "العضو المنتدب"), "acting": ("text", "قائم بالأعمال"),
    "owner": ("num", "أسهم يملكها"), "shares_total": ("num", "إجمالي الأسهم المصدرة"), "maker": ("text", "صانع السوق المعلن"),
    "promise": ("text", "هدف معلن من الإدارة"), "result": ("text", "نتيجة الهدف"), "form.owners": ("date", "نموذج هيكل المساهمين")}


def all_facts(state: dict | None) -> list[dict]:
    mine = (state or {}).get("facts") or []
    fixed = {f["replaces"]: f for f in mine if f.get("replaces")}
    return [f | {"superseded_by": fixed[f["id"]]["id"]} if f["id"] in fixed else f for f in SHIPPED + mine]


def known(f: dict) -> str:
    """The day anyone could have known it: published, else when it was put here."""
    return f.get("published_at") or f.get("fetched_at") or ""


def facts(state: dict | None, sym: str, as_of: str | None = None, prefix: str = "") -> dict[str, dict]:
    """field → the fact in force. as_of: only what was already public that day (a later paper never explains an earlier decision)."""
    out: dict[str, dict] = {}
    for f in all_facts(state):
        if f["sym"] != sym or not f["field"].startswith(prefix):
            continue
        if as_of:
            if known(f) > as_of:
                continue
        elif f.get("superseded_by"):
            continue
        out[f["field"]] = f                      # later lines win
    return out


def value(f: dict | None):
    if not f:
        return None
    kind = FIELDS[f["field"].split(":")[0]][0]
    return Decimal(f["value"]) if kind == "num" else f["value"]


def weakest(fs) -> str:
    """The label of a result built from several facts is the label of its weakest one."""
    s = {f["status"] for f in fs if f}
    return LABEL["none"] if not s else LABEL["doc"] if s == {"doc"} else LABEL["press"]


def dmy(iso: str | None) -> str:
    if not iso:
        return "تاريخ النشر مش متاح"
    y, m, dd = iso[:10].split("-")
    return f"{int(dd)}/{int(m)}/{y}"


def source(f: dict) -> str:
    n = f" · مستند {escape(f['document_id'])}" if f.get("document_id") else ""
    pg = f" · صفحة {escape(str(f['source_page']))}" if f.get("source_page") else ""
    return f"<a href=\"{escape(f['source_url'], quote=True)}\">{escape(f['source_title'])}</a>{n}{pg} · نشر: {dmy(f.get('published_at'))}"


def sources(fs) -> str:
    seen = dict.fromkeys(source(f) for f in fs if f)
    return "\n".join("• " + s for s in seen)


def line(f: dict) -> str:
    name = FIELDS[f["field"].split(":")[0]][1] + (f" «{escape(f['field'].split(':', 1)[1])}»" if ":" in f["field"] else "")
    kind = FIELDS[f["field"].split(":")[0]][0]
    v = dmy(f["value"]) if kind == "date" else f"{Decimal(f['value']):,f}" if kind == "num" else escape(f["value"])
    return f"{name}: <b>{v}</b>" + (f" {f['unit']}" if f.get("unit") else "") + (f" ({escape(f['note'])})" if f.get("note") else "")


HELP = ("📂 <b>دفتر الأدلة</b>\n\nسطر لكل معلومة، وبعد ما تفتح المستند بنفسك:\n"
        "<code>/fact RUBX rights.trade_to 2027-01-17 | 2026-12-17 | https://… | عنوان الإعلان</code>\n"
        "الترتيب: السهم، البند، القيمة | تاريخ النشر | اللينك | العنوان | الصفحة (اختياري) | تاريخ البيانات (اختياري)\n\n"
        "المساهم: <code>owner:الاسم 1000000</code> · الهدف: <code>promise:مبيعات 2027 …</code>\n"
        "أكد معلومة موجودة بعد ما تفتح مستندها: <code>/fact ok rubx-6</code>\nشوف اللي متسجل: <code>/facts RUBX</code>\n\nالبنود:\n"
        + "\n".join(f"<code>{k}</code> {v[1]}" for k, v in FIELDS.items() if k != "form.owners"))


def _day(x: str) -> str:
    return date.fromisoformat(x.strip()).isoformat()


def add(state: dict, text: str, admin: int, today: str, listed) -> tuple[bool, str]:
    """One line typed by an admin. listed(sym) → is it a listed stock."""
    mine = state.setdefault("facts", [])
    m = re.match(r"^(?:ok|تأكيد)\s+(\S+)$", text.strip())
    if m:
        f = next((x for x in all_facts(state) if x["id"] == m.group(1) and not x.get("superseded_by")), None)
        if not f:
            return False, "مش لاقي المعلومة دي، أو اتغيرت بعدها."
        if f["status"] == "doc":
            return False, "متأكدة بالفعل."
        new = {k: v for k, v in f.items() if k not in ("id", "superseded_by", "replaces")} | {"status": "doc"}
    else:
        parts = [p.strip() for p in text.split("|")]
        head = parts[0].split(None, 1)
        if len(parts) < 4 or len(head) < 2:
            return False, HELP
        sym, rest = head[0].upper(), head[1]
        if not listed(sym):
            return False, f"{escape(sym)} مش كود سهم مقيد."
        base = rest.split(":")[0].split()[0]
        if base not in FIELDS or base == "form.owners":
            return False, "البند ده مش معروف.\n\n" + HELP
        if base in ("owner", "promise", "result"):
            mm = re.match(rf"^({base}):\s*(.+)\s+(\S+)$" if base == "owner" else rf"^({base}):\s*([^=]+)=\s*(.+)$", rest)
            if not mm:
                return False, "اكتبها كده: <code>owner:الاسم 1000000</code> أو <code>promise:الاسم = النص</code>"
            field, val = f"{base}:{' '.join(mm.group(2).split())}"[:80], mm.group(3)
        else:
            field, val = base, rest[len(base):].strip()
        kind, url = FIELDS[base][0], parts[2]
        try:
            if kind == "num":
                val = str(Decimal(val.replace(",", "")))
                if not Decimal(val).is_finite() or Decimal(val) <= 0:
                    raise ValueError
            elif kind == "date":
                val = _day(val)
            pub, per = _day(parts[1]), _day(parts[5]) if len(parts) > 5 and parts[5] else None
        except (ValueError, InvalidOperation):
            return False, "الرقم أو التاريخ مش مظبوط. التاريخ يتكتب 2027-01-17."
        if not val:
            return False, "القيمة ناقصة."
        if pub > today:
            return False, "تاريخ النشر لسه ما جاش."
        u = urlparse(url)
        if u.scheme != "https" or "." not in (u.hostname or ""):
            return False, "لازم لينك المستند، ويبدأ بـ https."
        off = any(u.hostname == h or u.hostname.endswith("." + h) for h in OFFICIAL)
        new = {"sym": sym, "field": field, "value": val[:200], "published_at": pub, "period_end": per, "source_url": url, "source_title": parts[3][:120],
               "source_page": parts[4][:20] if len(parts) > 4 and parts[4] else None, "status": "doc" if off or base in ("chair", "ceo", "md", "owner") else "press"}
        if not off:
            new["status"] = "press"               # a news site stays a news site, whoever typed it
    old = facts(state, new["sym"]).get(new["field"])
    n = 1 + max([int(x["id"][1:]) for x in mine if x["id"][1:].isdigit()] or [0])
    new |= {"id": f"F{n}", "fetched_at": today, "by": admin, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "replaces": old["id"] if old else None}
    mine.append(new)
    return True, f"{LABEL[new['status']]} اتسجلت ({new['id']}).\n{line(new)}\n{source(new)}" + (f"\n\nالقديمة ({old['id']}): {line(old)}. فضلت محفوظة في السجل." if old else "")


def listing(state: dict, sym: str) -> str:
    rows = [f for f in all_facts(state) if f["sym"] == sym]
    return (f"📂 <b>{escape(sym)}</b>\n\n" + "\n\n".join(f"<code>{f['id']}</code> {line(f)}\n{LABEL[f['status']]}{' · ⛔ اتغيرت بـ ' + f['superseded_by'] if f.get('superseded_by') else ''}\n{source(f)}" for f in rows)
            if rows else "مفيش معلومات متسجلة للسهم ده.\n\n" + HELP)


# ---------- events built from facts ----------

def rights(state: dict | None, sym: str, today: str) -> dict | None:
    f = facts(state, sym, prefix="rights.")
    if not f:
        return None
    v = {k.split(".")[1]: value(x) for k, x in f.items()}
    to, sub = v.get("trade_to"), v.get("sub_to")
    phase = ("done" if sub and today > sub else "sub" if to and today > to else "trade" if v.get("trade_from") and today >= v["trade_from"]
             else "wait" if v.get("ex_date") and today >= v["ex_date"] else "before")
    return v | {"facts": f, "phase": phase, "label": weakest(f.values()), "sources": sources(f.values())}
