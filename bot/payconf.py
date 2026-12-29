"""🔒 Payment and contact numbers. They live in the encrypted state (/pronumber, /vipnumber) or in repository secrets
(PAY_NUMBERS, WA_NUMBER), never in the source, the tests or the logs. Missing or malformed → the payment screen closes
politely and the admins are told; a wrong number is worse than no number."""
from __future__ import annotations

import os
import re

_AR = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def wallets(text: str | None) -> list[str]:
    """Every Egyptian mobile number in the text, in order; [] when anything that looks like a number is malformed."""
    t = re.sub(r"(?<=\d)[ \-](?=\d)", "", (text or "").translate(_AR)).replace("+20", "0")
    found = re.findall(r"\d{3,}", t)
    good = [x for x in found if re.fullmatch(r"01[0125]\d{8}", x)]
    return list(dict.fromkeys(good)) if len(good) == len(found) else []


def pay_numbers(state: dict) -> list[str]:
    return wallets((state.get("pro") or {}).get("numbers")) or wallets(os.environ.get("PAY_NUMBERS"))


def wa_number(state: dict) -> str:
    """International form for wa.me, or ""."""
    x = wallets((state.get("wa") or {}).get("number")) or wallets(os.environ.get("WA_NUMBER"))
    return "2" + x[0] if x else ""


def hidden(number: str) -> str:
    return "•••••••" + number[-3:] if number else "—"


def problems(state: dict) -> list[str]:
    out = []
    if not pay_numbers(state):
        out.append("رقم محفظة ميكا برو مش متسجل، فشاشة الدفع مقفولة. سجله: <code>/pronumber الرقم</code>")
    if not wa_number(state):
        out.append("رقم واتساب الإدارة مش متسجل، فزرار واتساب مقفول. سجله: <code>/vipnumber الرقم</code>")
    return out
