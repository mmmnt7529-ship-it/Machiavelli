"""🔌 Wati, prepared and OFF. It is a paid service nobody approved, and its reference pages could not be read from here, so there is no
network code: writing endpoints and field names from memory would only look finished.

Ready now: ingest() turns incoming WhatsApp texts into confirmed inquiries by the code in the customer's message, whatever delivers
them. To switch on: the owner's approval of the cost, the account's API address and token, and one real sample of an incoming-message
payload. Sending is not planned here: templates need Meta's approval and each member's consent.
"""
from __future__ import annotations

import re

from . import vip as V

READY = False
CODE = re.compile(r"MR535_(?:TG_CHANNEL|TG_BOT|FB|TRIAL|RENEWAL)(?:-([A-Z0-9]{5}))?", re.I)


def ref_in(text: str) -> str:
    """The personal code in a customer's message, or the bare code an admin typed."""
    m = CODE.search(text)
    if m:
        return (m[1] or "").upper()
    t = text.strip().lstrip("#").upper()
    return t if re.fullmatch(r"[A-Z0-9]{5}", t) else ""


def ingest(state: dict, texts: list[str], by: str = "wati") -> list[str]:
    return [r for t in texts if (x := ref_in(t)) and (r := V.asked(state, x, by))]


STATUS = ("🔌 <b>Wati</b>: مش متوصل\n\nجاهز: قراءة كود المتابعة من رسالة العميل وتسجيل الاستفسار.\nناقص: موافقتك على تكلفة الخدمة، عنوان الـ API والتوكن من حسابك، ومثال حقيقي لرسالة واردة.\n\n"
          "لحد ما يتوصل: انسخ رسالة العميل وابعتها كده <code>/vipask الرسالة</code>")
