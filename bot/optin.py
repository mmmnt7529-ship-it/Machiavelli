"""📧 Email opt-in — subscribers who CHOOSE to get the bot's report and news by email.

Only people who press the button, read what they'll get, agree, and type their own email are saved.
Anyone can see, change or delete their email at any time (/email, /noemail, or the buttons).
Nothing is sent by email yet; this only builds an opt-in list the owner can export (/emails, admins only).

State: state["mail"] = {"list": {uid: {"email": str, "at": "YYYY-MM-DD", "name": str}},
                        "wait": {uid: unix_time}, "gone": int}
"""
from __future__ import annotations

import csv
import io
import re
import time
from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

TZ = ZoneInfo("Africa/Cairo")
WAIT_SECONDS = 15 * 60  # how long the bot waits for the typed email after "agree"
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,24}$")
CANCEL = ("إلغاء", "الغاء", "لا", "cancel", "/cancel")

BUTTON = "📧 استلم التقرير على الإيميل"


def S(state: dict) -> dict:
    m = state.setdefault("mail", {})
    m.setdefault("list", {})
    m.setdefault("wait", {})
    m.setdefault("gone", 0)
    return m


def valid(text: str) -> str | None:
    e = text.strip().strip("<>").replace(" ", "").lower()
    return e if len(e) <= 254 and EMAIL_RE.match(e) else None


def menu(state: dict, uid: int) -> tuple[str, InlineKeyboardMarkup]:
    rec = S(state)["list"].get(str(uid))
    if rec:
        text = ("📧 <b>الإيميل بتاعك متسجل</b>\n\n"
                f"<code>{escape(rec['email'])}</code> (من {rec['at']})\n\n"
                "هيوصلك عليه ملخص البورصة وأهم مميزات البوت الجديدة.\n"
                "تقدر تغيّره أو تلغيه في أي وقت.")
        kb = InlineKeyboardMarkup([[InlineKeyboardButton("✏️ غيّر الإيميل", callback_data="em:new")],
                                   [InlineKeyboardButton("🗑 الغي الإيميل", callback_data="em:del")]])
        return text, kb
    text = ("📧 <b>استلم التقرير على الإيميل</b>\n\n"
            "لو عاوز يوصلك على الإيميل:\n"
            "• ملخص البورصة الأسبوعي\n"
            "• أهم مميزات ميكافيلي الجديدة أول بأول\n\n"
            "🔒 إيميلك مش هيتشاف في أي جروب، ومش هيتباع أو يتدّي لأي حد.\n"
            "❌ تقدر تلغيه في أي وقت بضغطة أو بـ /noemail.\n\n"
            "<i>لو موافق دوس الزرار تحت واكتب إيميلك.</i>")
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("✅ موافق — هكتب إيميلي", callback_data="em:new")]])
    return text, kb


def ask(state: dict, uid: int) -> str:
    S(state)["wait"][str(uid)] = time.time()
    return ("✍️ اكتب إيميلك هنا في رسالة لوحده، مثلًا:\n<code>name@gmail.com</code>\n\n"
            "<i>(أو اكتب «إلغاء»)</i>")


def waiting(state: dict, uid: int) -> bool:
    w = S(state)["wait"]
    for k in [k for k, t in w.items() if time.time() - t > WAIT_SECONDS]:
        del w[k]
    return str(uid) in w


def take(state: dict, uid: int, text: str, name: str = "") -> tuple[str, bool]:
    """The user typed something while the bot waits for their email. Returns (reply, done)."""
    m = S(state)
    t = text.strip()
    if t.lower() in CANCEL:
        m["wait"].pop(str(uid), None)
        return "تمام، ما سجلتش حاجة 👍", True
    e = valid(t)
    if not e:
        return ("🤔 ده مش شكل إيميل. اكتبه كده: <code>name@gmail.com</code>\n<i>(أو اكتب «إلغاء»)</i>"), False
    m["wait"].pop(str(uid), None)
    m["list"][str(uid)] = {"email": e, "at": datetime.now(TZ).strftime("%Y-%m-%d"), "name": (name or "")[:40]}
    return (f"✅ <b>تمام! اتسجل</b> <code>{escape(e)}</code>\n\n"
            "هيوصلك عليه ملخص البورصة وجديد البوت.\n"
            "تغيّره أو تلغيه في أي وقت: /email"), True


def remove(state: dict, uid: int) -> str:
    m = S(state)
    m["wait"].pop(str(uid), None)
    if m["list"].pop(str(uid), None):
        m["gone"] += 1
        return "🗑 اتمسح إيميلك. مش هيوصلك عليه أي حاجة تاني."
    return "مفيش إيميل متسجل ليك أصلًا 👍"


def count(state: dict) -> int:
    return len(S(state)["list"])


def export_csv(state: dict) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["email", "name", "opted_in", "telegram_id"])
    for uid, r in sorted(S(state)["list"].items(), key=lambda kv: kv[1]["at"]):
        w.writerow([r["email"], r.get("name", ""), r["at"], uid])
    return ("﻿" + buf.getvalue()).encode("utf-8")  # BOM so Excel shows Arabic names
