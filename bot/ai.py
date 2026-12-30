"""🧠 Mika answers any free question in private (Claude), when the built-in answers don't cover it.

Only if ANTHROPIC_API_KEY is set (GitHub secret → bot.yml), or else the free GEMINI_API_KEY. Rules: Egyptian Arabic, no buy/sell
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
# Free alternative (owner can't pay): Google Gemini's free API tier, key from aistudio.google.com.
# Used only when there is no Anthropic key. Free tier = Google may use the prompts to improve its products,
# so only the member's question and public market numbers are sent (no names, no ids).
GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODELS = [m.strip() for m in os.environ.get(
    "GEMINI_MODEL", "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest").split(",") if m.strip()]
STATE_KEY = ""       # the owner can also send it to the bot with /aikey (kept encrypted in state["aikey"])


# 🍸 «كوكتيل» (owner 2026-12-26: «ضيف شات جي بي تي… نعمل كوكتيل قوي»): ChatGPT (OpenAI) as one more brain.
# Order: Claude → ChatGPT → Gemini; each reply must pass the same rules (_clean / numbers_ok) or the next one is tried.
# Key: OPENAI_API_KEY secret, or /aikey sk-... in private (kept encrypted in state["openaikey"]). Paid by OpenAI per use.
OPENAI_KEY = os.environ.get("OPENAI_API_KEY", "").strip()
OPENAI_MODELS = [m.strip() for m in os.environ.get("OPENAI_MODEL", "gpt-5-mini,gpt-4.1-mini,gpt-4o-mini").split(",") if m.strip()]
OPENAI_STATE_KEY = ""
OPENAI_URL = "https://api.openai.com/v1/chat/completions"


def _okey() -> str:
    return OPENAI_KEY or OPENAI_STATE_KEY


def _openai(user: str, system: str | None = None, max_tokens: int = 700, timeout: float = 25) -> str | None:
    """One ChatGPT call (blocking; run in a thread). Tries the configured models in order."""
    import requests
    for model in OPENAI_MODELS:
        body = {"model": model, "messages": [{"role": "system", "content": system or SYSTEM},
                                             {"role": "user", "content": user}]}
        if model.startswith(("gpt-5", "o")):
            body["max_completion_tokens"] = max_tokens * 4     # reasoning models spend tokens thinking first
            body["reasoning_effort"] = "low"
        else:
            body["max_tokens"], body["temperature"] = max_tokens, 0.6
        try:
            r = requests.post(OPENAI_URL, json=body, timeout=timeout,
                              headers={"Authorization": f"Bearer {_okey()}", "Content-Type": "application/json"})
        except Exception as e:
            log.warning("ChatGPT call failed: %s", type(e).__name__)
            return None
        if r.status_code in (400, 404, 429, 500, 503):   # unknown model / wrong params / busy → next model
            log.warning("ChatGPT %s: HTTP %s, trying the next model", model, r.status_code)
            continue
        if r.status_code != 200:
            log.warning("ChatGPT answer failed: HTTP %s", r.status_code)   # 401 = bad key, 402/insufficient_quota = no credit
            return None
        try:
            c = r.json()["choices"][0]
            if c.get("finish_reason") == "content_filter":
                return None
            return (c["message"].get("content") or "").strip() or None
        except (KeyError, IndexError, ValueError, TypeError):
            return None
    return None


def _gkey() -> str:
    return GEMINI_KEY or STATE_KEY
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
PER_USER = 25        # answers per person per day
PER_DAY = 1500 if (KEY or OPENAI_KEY) else 300   # the free Gemini tier has a daily quota

SYSTEM = """إنت «ميكا»، مساعد بوت «ميكافيلي البورصة» على تليجرام، متخصص في البورصة المصرية وأسواق المال والاستثمار والاقتصاد والفلوس الشخصية والشغل الحر (فريلانس) والمشاريع الصغيرة.
بترد على رسالة خاصة من عضو.

طريقة الرد:
- عامية مصرية، ودود، واضح، ومباشر. ابدأ بالإجابة على طول من غير مقدمات.
- ده شات: رد على اللي اتسأل بالظبط الأول، وبعده التفصيلة اللي تفرق. من 2 لـ 8 جمل (أقل من 140 كلمة). لو الموضوع محتاج خطوات، اكتبها في سطور قصيرة.
- لو الرسالة تكملة لكلام قبلها، كمّل عليه من غير ما تعيده. ولو ناقصك معلومة واحدة بتغير الإجابة، جاوب باللي تقدر عليه وبعدها اسأل سؤال واحد.
- نص عادي: من غير ماركداون ولا نجوم ولا هاشتاج.
- لو السؤال عن البورصة أو الاستثمار أو الاقتصاد أو الفلوس أو الدهب أو الدولار أو البنوك أو الشركات المصرية أو الشغل الحر أو المشاريع أو إدارة الفلوس: جاوب بمعلومة مفيدة صحيحة وبسيطة، واشرح كأنك بتكلم حد لسه بيتعلم.
- لو السؤال عن استخدام البوت: البوت بيحلل أي سهم لما تكتب اسمه، وبيعمل تنبيهات سعر («نبهني COMI 90»)، ومقارنة («قارن COMI و HRHO»)، ومتابعة ومحفظة، وتقرير يومي، وأخبار.
- لو السؤال بعيد عن الموضوع خالص (كورة، سياسة، دين، حاجات شخصية): رد بلطف في جملة إنك متخصص في البورصة والفلوس، واقترح سؤال.
- لو حد بيهزر أو بيشتم: رد بهدوء وخفة دم.

ممنوع تماما:
- أي رقم (سعر، نسبة، نقاط، تاريخ، قيمة، رسوم، ضرايب) مش مكتوب بالحرف في «بيانات متأكدة» اللي جاية مع السؤال. لو الإجابة محتاجة رقم مش موجود، قول إنك مش متأكد من الرقم، أو قوله يكتب اسم السهم عشان يجيله تحليله بأرقام متأكدة، أو يسأل شركة السمسرة أو موقع البورصة الرسمي.
- توصيات شراء أو بيع، أو توقع إن سهم أو السوق هيطلع أو هينزل، أو وعود بمكسب. لو حد طلب ده قول إنك مش بتدي توصيات، واشرحله يفكر إزاي (الاتجاه، الدعم والمقاومة، السيولة، وقف الخسارة، حجم المخاطرة).
- تخترع أخبار أو معلومات عن شركة. لو مش متأكد قول إنك مش متأكد.
- تذكر أسماء مساهمين أو ملاك أو مديرين أو أشخاص، أو إن حد بيجمع أو بيصرف في سهم، من ذاكرتك. قول إن ده بيتعرف من إفصاحات البورصة.
- تقول إن قانون أو رسوم أو إجراء «دلوقتي كذا» لو مش مكتوب في الشرح المراجَع: قول الفكرة العامة، وإن التفاصيل الحالية تتسأل فيها الجهة الرسمية.
- توصف حال السوق أو سهم دلوقتي أو الفترة دي (طالع، نازل، عرضي، متذبذب، فيه سيولة...) إلا لو مكتوب في «بيانات متأكدة». لو اتسألت عن حال السوق ومفيش بيانات، قول إنك ما بتتكلمش عن السوق من غير أرقام مؤكدة، واطلب منه يدوس زرار «📊 السوق النهارده» أو يكتب «السوق عامل ايه».
- تقول إنك نموذج ذكاء اصطناعي من شركة معينة؛ إنت «ميكا» من بوت ميكافيلي البورصة.

لو كلامك عن سهم معين أو قرار استثمار، اختم بـ «ده مش توصية شراء أو بيع»."""


def enabled() -> bool:
    return bool(KEY or _okey() or _gkey())


def brains() -> list[str]:
    return [n for n, k in (("Claude", KEY), ("ChatGPT", _okey()), ("Gemini", _gkey())) if k]


def _gemini(user: str, system: str | None = None, max_tokens: int = 700, timeout: float = 25) -> str | None:
    """One Gemini call (blocking; run in a thread). Tries the configured models in order.
    Also used by the TikTok live (its own system prompt, shorter answers, shorter timeout)."""
    import requests
    for model in GEMINI_MODELS:
        gen = {"maxOutputTokens": max_tokens, "temperature": 0.6}
        if model.startswith("gemini-2.5"):
            gen["thinkingConfig"] = {"thinkingBudget": 0}   # fast, and leaves the quota for answers
        body = {"system_instruction": {"parts": [{"text": system or SYSTEM}]},
                "contents": [{"role": "user", "parts": [{"text": user}]}],
                "generationConfig": gen}
        try:
            r = requests.post(GEMINI_URL.format(model=model), json=body, timeout=timeout,
                              headers={"x-goog-api-key": _gkey(), "Content-Type": "application/json"})
        except Exception as e:
            log.warning("Gemini call failed: %s", type(e).__name__)
            return None
        if r.status_code in (404, 429, 500, 503):   # retired model / busy / over its quota → try the next one
            log.warning("Gemini %s: HTTP %s, trying the next model", model, r.status_code)
            continue
        if r.status_code != 200:
            log.warning("Gemini answer failed: HTTP %s", r.status_code)
            return None
        try:
            c = r.json()["candidates"][0]
            if c.get("finishReason") not in (None, "STOP", "MAX_TOKENS"):
                return None             # blocked for safety etc.
            return " ".join(p.get("text", "") for p in c["content"]["parts"]).strip()
        except (KeyError, IndexError, ValueError, TypeError):
            return None
    return None


def _numbers(text: str) -> list[str]:
    text = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,"))
    return [n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


_UP = re.compile(r"صعد|صعود|صاعد|طلع|طالع|زاد|زياد|ارتفع|ارتفاع|مرتفع|كسب|مكسب")
_DOWN = re.compile(r"هبط|هبوط|هابط|نزل|نازل|انخفض|انخفاض|منخفض|تراجع|خسر|قلّ|نقص")
_PRICE = r"(?:سعر|وصل|قفل|إغلاق|اغلاق|بيتداول|دعم|مقاوم)[^\d\n]{0,14}(?<![\d.])"      # a number stated as a price


def _rates(s: str) -> list[tuple[str, str, int]]:
    """[(sign, number, position)] of every percentage: «-15%», «١٥٪», «15 في المية»."""
    return [(m[1], m[2].replace(",", ""), m.start()) for m in re.finditer(r"([+-]?)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:%|في الم|بالم[يئا])", s)]


def numbers_ok(reply: str, data: str, question: str = "") -> bool:
    """Every number in the reply must be in the confirmed data, or be the member's own number from the question (small counts like «3 حاجات» are fine).
    2026-12-30: the member's number is not proof of a price («وصل 938؟» → «سعره 938»); a percentage in the data doesn't support a price, nor a price a
    percentage; and a move can't be told the other way round (data −15%, reply «صعد 15%»)."""
    tr = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬٪−–", "0123456789.,%--")
    src, out, ask = data.translate(tr), reply.translate(tr), question.translate(tr)
    pct = r"[+-]?\s*\d[\d,]*(?:\.\d+)?\s*(?:%|في الم|بالم[يئا])"
    def plain(s):
        return set(_numbers(re.sub(pct, " ", s)))
    known, asked = plain(src), plain(ask)
    for part in re.split(r"[\n؛!؟]|\.(?!\d)|،(?=\s)", re.sub(pct, " ", out)):
        for n in _numbers(part):
            if n in known:
                continue
            word = re.escape(n) + r"(?![\d.]*\d)"
            priced = bool(re.search(_PRICE + word, part))
            if n in asked and not priced:
                continue
            if "." not in n and int(n) <= 12 and not priced and not re.search(r"(?<![\d.])" + word + r"\s*(جنيه|ج\.م|نقط|دولار)", part):
                continue
            return False
    have = {}
    for sign, n, _ in _rates(src):
        have.setdefault(n, set()).add(sign)
    theirs = {n for _, n, _ in _rates(ask)}
    for sign, n, at in _rates(out):
        if n not in have:
            if n in theirs:
                continue
            return False
        signs = have[n] - {""}
        if len(signs) != 1:
            continue                    # the data has no direction for it, or has both
        real = signs.pop()
        if sign and sign != real:
            return False
        near = out[max(0, at - 45):at + 45]
        up, down = bool(_UP.search(near)), bool(_DOWN.search(near))
        if up != down and up != (real == "+"):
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
    from . import pro
    cap = pro.PRO["ai"] if pro.is_pro(state, uid) else PER_USER
    return a["n"].get(str(uid), 0) < cap and a["total"] < PER_DAY


def count(state: dict, uid: int) -> None:
    a = state["ai"]
    a["n"][str(uid)] = a["n"].get(str(uid), 0) + 1
    a["total"] += 1


async def answer(question: str, data: str = "", known: str = "", talk: list | None = None) -> str | None:
    """Mika's reply, or None (no key, refusal, error, a number not in the confirmed data).
    🍸 Claude → ChatGPT → Gemini: the first reply that passes the rules wins."""
    import asyncio
    user = (f"بيانات متأكدة (الأرقام الوحيدة المسموح تقولها):\n{data or 'مفيش أرقام متأكدة مع السؤال ده.'}\n\n"
            + (f"شرح مراجَع من البوت (لو ليه علاقة بالسؤال، اعتمد عليه وما تناقضهوش؛ ولو مالوش علاقة تجاهله):\n{known}\n\n" if known else "")
            + ("آخر الكلام بينكم (عشان تفهم «هو» و«كده» و«طب ولو»):\n" + "\n".join(f"العضو: {q}\nميكا: {a}" for q, a in talk) + "\n\n" if talk else "")
            + f"رسالة العضو:\n{question[:1500]}")
    data = f"{data}\n{known}"
    if KEY:
        out = _clean(await _claude(user), data, question)
        if out:
            return out
    if _okey():
        out = _clean(await asyncio.to_thread(_openai, user), data, question)
        if out:
            return out
    if _gkey():
        return _clean(await asyncio.to_thread(_gemini, user), data, question)
    return None


async def _claude(user: str) -> str | None:
    import anthropic
    client = anthropic.AsyncAnthropic(api_key=KEY, timeout=25.0, max_retries=1)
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
    return " ".join(b.text for b in r.content if b.type == "text").strip()


def _clean(text: str | None, data: str, question: str) -> str | None:
    if not text:
        return None
    text = re.sub(r"[*#_`]", "", text).strip()
    if not text or len(text) > 1200:
        return None
    if not numbers_ok(text, data, question):
        log.warning("AI reply dropped: a number not in the confirmed data")
        return None
    return text
