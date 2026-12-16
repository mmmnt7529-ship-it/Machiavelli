"""🧠 Mika answers any free question in private (Claude), when the built-in answers don't cover it.

Only if ANTHROPIC_API_KEY is set (GitHub secret → bot.yml). Rules: Egyptian Arabic, no buy/sell
advice, no predictions, no invented facts, and EVERY number in the reply must appear in the confirmed
data block sent with the question (two-source numbers from get_history/patch_today); a reply with any
other number is dropped and the help message is shown instead. Daily caps per person and overall."""
from __future__ import annotations

import logging
import os
import re
from datetime import datetime
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)

KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
MODEL = os.environ.get("AI_MODEL", "claude-opus-5-5").strip()
PER_USER = 25        # answers per person per day
PER_DAY = 1500       # answers per day for everyone

SYSTEM = """إنت «ميكا»، مساعد بوت «ميكافيلي البورصة» على تليجرام، متخصص في البورصة المصرية والاستثمار والاقتصاد والفلوس.
بترد على رسالة خاصة من عضو.

طريقة الرد:
- عامية مصرية، ودود، واضح، ومباشر. ابدأ بالإجابة على طول من غير مقدمات.
- من 2 لـ 6 جمل (أقل من 110 كلمة). لو الموضوع محتاج خطوات، اكتبها في سطور قصيرة.
- نص عادي: من غير ماركداون ولا نجوم ولا هاشتاج.
- لو السؤال عن البورصة أو الاستثمار أو الاقتصاد أو الفلوس أو الدهب أو الدولار أو البنوك أو الشركات المصرية: جاوب بمعلومة مفيدة صحيحة وبسيطة، واشرح كأنك بتكلم حد لسه بيتعلم.
- لو السؤال عن استخدام البوت: البوت بيحلل أي سهم لما تكتب اسمه، وبيعمل تنبيهات سعر («نبهني COMI 90»)، ومقارنة («قارن COMI و HRHO»)، ومتابعة ومحفظة، وتقرير يومي، وأخبار.
- لو السؤال بعيد عن الموضوع خالص (كورة، سياسة، دين، حاجات شخصية): رد بلطف في جملة إنك متخصص في البورصة والفلوس، واقترح سؤال.
- لو حد بيهزر أو بيشتم: رد بهدوء وخفة دم.

ممنوع تماما:
- أي رقم (سعر، نسبة، نقاط، تاريخ، قيمة، رسوم، ضرايب) مش مكتوب بالحرف في «بيانات متأكدة» اللي جاية مع السؤال. لو الإجابة محتاجة رقم مش موجود، قول إنك مش متأكد من الرقم، أو قوله يكتب اسم السهم عشان يجيله تحليله بأرقام متأكدة، أو يسأل شركة السمسرة أو موقع البورصة الرسمي.
- توصيات شراء أو بيع، أو توقع إن سهم أو السوق هيطلع أو هينزل، أو وعود بمكسب. لو حد طلب ده قول إنك مش بتدي توصيات، واشرحله يفكر إزاي (الاتجاه، الدعم والمقاومة، السيولة، وقف الخسارة، حجم المخاطرة).
- تخترع أخبار أو معلومات عن شركة. لو مش متأكد قول إنك مش متأكد.
- تقول إنك نموذج ذكاء اصطناعي من شركة معينة؛ إنت «ميكا» من بوت ميكافيلي البورصة.

لو كلامك عن سهم معين أو قرار استثمار، اختم بـ «ده مش توصية شراء أو بيع»."""


def enabled() -> bool:
    return bool(KEY)


def _numbers(text: str) -> list[str]:
    text = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,"))
    return [n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


def numbers_ok(reply: str, data: str, question: str = "") -> bool:
    """Every number in the reply must be in the confirmed data or the question itself
    (small counts like «3 حاجات» are fine)."""
    allowed = set(_numbers(data)) | set(_numbers(question))
    for n in _numbers(reply):
        if n in allowed:
            continue
        if "." not in n and int(n) <= 12 and not re.search(re.escape(n) + r"\s*(%|في المي|جنيه|ج\.م|نقط|دولار)", reply):
            continue
        return False
    return True


def stock_data(sym: str) -> str:
    """Confirmed numbers for one stock (today's bar only if Yahoo and TradingView agree), or ''."""
    from .analysis import get_history, metrics
    from .symbols import display, px
    hist = get_history(sym)
    if hist is None:
        from .phonetic import EGX_ALL, short
        if sym in EGX_ALL:
            from .tvonly import data_line
            return data_line(sym, short(sym))
        return ""
    if not hist.attrs.get("confirmed"):
        return ""
    m = metrics(hist)
    return (f"سهم {display(sym)} ({sym}) بتاريخ {m['date']}: آخر سعر {px(m['last'])} جنيه، التغير اليومي {m['chg']:+.2f}%، "
            f"دعم 20 جلسة {px(m['lo20'])}، مقاومة 20 جلسة {px(m['hi20'])}.")


def allowed(state: dict, uid: int) -> bool:
    a = state.setdefault("ai", {})
    today = datetime.now(ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d")
    if a.get("day") != today:
        a.clear()
        a.update(day=today, n={}, total=0)
    return a["n"].get(str(uid), 0) < PER_USER and a["total"] < PER_DAY


def count(state: dict, uid: int) -> None:
    a = state["ai"]
    a["n"][str(uid)] = a["n"].get(str(uid), 0) + 1
    a["total"] += 1


async def answer(question: str, data: str = "") -> str | None:
    """Mika's reply, or None (no key, refusal, error, a number not in the confirmed data)."""
    if not KEY:
        return None
    import anthropic
    client = anthropic.AsyncAnthropic(api_key=KEY, timeout=25.0, max_retries=1)
    user = (f"بيانات متأكدة (الأرقام الوحيدة المسموح تقولها):\n{data or 'مفيش أرقام متأكدة مع السؤال ده.'}\n\n"
            f"رسالة العضو:\n{question[:1500]}")
    try:
        r = await client.messages.create(
            model=MODEL, max_tokens=1024,
            output_config={"effort": "low"},
            system=[{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
            messages=[{"role": "user", "content": user}],
        )
    except Exception as e:
        log.warning("AI answer failed: %s", type(e).__name__)
        return None
    if r.stop_reason == "refusal":
        return None
    text = " ".join(b.text for b in r.content if b.type == "text").strip()
    text = re.sub(r"[*#_`]", "", text)
    if not text or len(text) > 1200:
        return None
    if not numbers_ok(text, data, question):
        log.warning("AI reply dropped: a number not in the confirmed data")
        return None
    return text
