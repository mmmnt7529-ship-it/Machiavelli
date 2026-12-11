"""المحلل: يبني صورة متعددة الفريمات من بيانات البروكر ويطلب من Claude قرار منظم (JSON)."""
from __future__ import annotations

import json
import logging
import time
from typing import Literal

import anthropic
from pydantic import BaseModel, Field, ValidationError

from .config import Settings
from .indicators import summarize

log = logging.getLogger(__name__)

RECENT_BARS = 40  # عدد الشموع الخام اللي بتتبعت لكل فريم (الباقي ملخص بالمؤشرات)


class TradeSignal(BaseModel):
    action: Literal["BUY", "SELL", "WAIT"]
    order_type: Literal["MARKET", "LIMIT", "STOP"]
    entry: float
    stop_loss: float
    take_profit: float
    confidence: int = Field(ge=0, le=100)
    timeframe_alignment: str
    reasoning_ar: str
    invalidation_ar: str


SIGNAL_SCHEMA = {
    "type": "object",
    "properties": {
        "action": {"type": "string", "enum": ["BUY", "SELL", "WAIT"]},
        "order_type": {"type": "string", "enum": ["MARKET", "LIMIT", "STOP"]},
        "entry": {"type": "number", "description": "سعر الدخول. مع WAIT ضع آخر سعر."},
        "stop_loss": {"type": "number", "description": "مع WAIT ضع 0"},
        "take_profit": {"type": "number", "description": "مع WAIT ضع 0"},
        "confidence": {"type": "integer", "description": "0-100"},
        "timeframe_alignment": {"type": "string", "description": "وصف قصير لاتجاه كل فريم"},
        "reasoning_ar": {"type": "string", "description": "سبب القرار بالعربي في 3-5 سطور"},
        "invalidation_ar": {"type": "string", "description": "إيه اللي يلغي الفكرة"},
    },
    "required": [
        "action", "order_type", "entry", "stop_loss", "take_profit",
        "confidence", "timeframe_alignment", "reasoning_ar", "invalidation_ar",
    ],
    "additionalProperties": False,
}

SYSTEM_PROMPT = """أنت محلل فني محترف لأسواق الفوركس والذهب والمؤشرات، تعمل على بيانات حية من حساب MetaTrader 5 لدى بروكر XS.

منهجك:
- ابدأ من الفريم الأكبر (D1 ثم H4) لتحديد الاتجاه والمناطق المهمة، ثم انزل للفريم الأصغر (H1 ثم M15) لتوقيت الدخول.
- لا تقترح صفقة إلا لو الفريمات الكبيرة والصغيرة متوافقة، أو لو في ارتداد واضح من مستوى قوي على الفريم الكبير.
- وقف الخسارة يكون خلف مستوى هيكلي (قمة/قاع) وليس أقل من 1×ATR للفريم المستخدم للدخول.
- نسبة العائد للمخاطرة لا تقل عن 1.5.
- MARKET يعني دخول بالسعر الحالي، LIMIT دخول عند ارتداد لسعر أفضل، STOP دخول عند كسر مستوى.
- لو الصورة غير واضحة أو البيانات قديمة أو ناقصة، القرار WAIT. عدم الدخول قرار صحيح.
- تنبيه TradingView (إن وجد) هو إشارة مبدئية تحتاج تأكيد، وليس أمراً.
- الثقة (confidence) تعكس جودة الإعداد بصدق؛ لا تبالغ.

اكتب reasoning_ar و invalidation_ar بالعربية المصرية الواضحة والمختصرة."""


class Analyst:
    def __init__(self, settings: Settings):
        self.s = settings
        self.client = anthropic.AsyncAnthropic()  # يقرأ ANTHROPIC_API_KEY من البيئة

    def build_snapshot(self, symbol: str, tf_data: dict[str, dict], account: dict | None) -> dict:
        frames = {}
        now = time.time()
        for tf in self.s.timeframe_list:
            entry = tf_data.get(tf)
            if not entry or len(entry["candles"]) < 30:
                frames[tf] = {"missing": True}
                continue
            candles = entry["candles"]
            frames[tf] = {
                "age_seconds": int(now - entry["updated_at"]),
                "indicators": summarize(candles),
                "recent_ohlc": [[c["t"], c["o"], c["h"], c["l"], c["c"]] for c in candles[-RECENT_BARS:]],
            }
        snap = {"symbol": symbol, "server_time": int(now), "timeframes": frames}
        if account:
            snap["spread_points"] = account.get("spreads", {}).get(symbol)
        return snap

    async def analyze(self, symbol: str, snapshot: dict, tv_alert: dict | None = None) -> TradeSignal | None:
        user = (
            f"حلّل {symbol} واتخذ قراراً.\n\n"
            f"بيانات السوق (OHLC الأحدث آخراً، الوقت unix):\n```json\n{json.dumps(snapshot, ensure_ascii=False)}\n```"
        )
        if tv_alert:
            user += f"\n\nتنبيه TradingView الذي أطلق التحليل:\n```json\n{json.dumps(tv_alert, ensure_ascii=False)}\n```"

        try:
            resp = await self.client.beta.messages.create(
                model=self.s.claude_model,
                max_tokens=16000,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                thinking={"type": "adaptive"},
                output_config={
                    "effort": self.s.claude_effort,
                    "format": {"type": "json_schema", "schema": SIGNAL_SCHEMA},
                },
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user}],
            )
        except anthropic.RateLimitError:
            log.warning("Claude rate limited")
            return None
        except anthropic.APIStatusError as e:
            log.error("Claude API error %s: %s", e.status_code, e.message)
            return None
        except anthropic.APIConnectionError:
            log.error("Claude connection error")
            return None

        if resp.stop_reason == "refusal":
            log.warning("Claude refused: %s", resp.stop_details)
            return None
        if resp.stop_reason == "max_tokens":
            log.warning("Claude hit max_tokens")
            return None

        text = "".join(b.text for b in resp.content if b.type == "text")
        try:
            sig = TradeSignal.model_validate_json(text)
        except ValidationError as e:
            log.error("Invalid signal JSON: %s", e)
            return None
        return sanity_check(sig)


def sanity_check(sig: TradeSignal) -> TradeSignal:
    """حماية أخيرة: لو المستويات مش منطقية حوّل القرار لـ WAIT بدل ما ننفذ غلط."""
    if sig.action == "WAIT":
        return sig
    ok = (
        sig.action == "BUY" and sig.stop_loss < sig.entry < sig.take_profit
    ) or (
        sig.action == "SELL" and sig.take_profit < sig.entry < sig.stop_loss
    )
    risk = abs(sig.entry - sig.stop_loss)
    if not ok or risk == 0 or abs(sig.take_profit - sig.entry) / risk < 1.2:
        return sig.model_copy(update={
            "action": "WAIT",
            "reasoning_ar": "تم إلغاء الإشارة تلقائياً: مستويات الدخول/الوقف/الهدف غير متسقة.\n" + sig.reasoning_ar,
        })
    return sig
