"""Machiavelli: TradingView + Claude + MT5 (XS) + Telegram.

المسارات:
  POST /tv/webhook   تنبيهات TradingView
  POST /ea/sync      الـ EA يرفع الشموع وحالة الحساب ويستلم الأوامر الموافق عليها
  POST /ea/report    الـ EA يبلغ بنتيجة التنفيذ
  POST /tg/webhook   أوامر وأزرار تليجرام
  GET  /health
"""
from __future__ import annotations

import asyncio
import html
import hmac
import logging
import re

from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel

from .analyst import Analyst, TradeSignal
from .config import get_settings
from .store import Store
from .telegram import Telegram

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("machiavelli")

settings = get_settings()
store = Store(settings.db_path)
tg = Telegram(settings.telegram_bot_token, settings.telegram_chat_id)
analyst = Analyst(settings)
state = {"mode": settings.trading_mode, "paused": False}
_symbol_locks: dict[str, asyncio.Lock] = {}

app = FastAPI(title="Machiavelli")


@app.on_event("startup")
async def auto_set_telegram_webhook() -> None:
    """على Railway: يربط تليجرام تلقائياً بالرابط العام (RAILWAY_PUBLIC_DOMAIN أو PUBLIC_URL)."""
    import os
    domain = os.getenv("PUBLIC_URL") or os.getenv("RAILWAY_PUBLIC_DOMAIN")
    if not (domain and tg.enabled and settings.telegram_webhook_secret):
        return
    base = domain if domain.startswith("http") else f"https://{domain}"
    res = await tg.set_webhook(base.rstrip("/") + "/tg/webhook", settings.telegram_webhook_secret)
    log.info("telegram webhook -> %s: %s", base, res)
    if res and res.get("ok"):
        await tg.send("🟢 Machiavelli شغال ومتوصل. اكتب /help")


def _eq(a: str, b: str) -> bool:
    return bool(b) and hmac.compare_digest(a.encode(), b.encode())


def normalize_symbol(raw: str) -> str:
    """'OANDA:XAUUSD' أو 'XAUUSD.x' أو 'xauusd' -> 'XAUUSD'."""
    s = raw.split(":")[-1].upper()
    return re.sub(r"[^A-Z0-9]", "", s.split(".")[0])


# ------------------------------------------------------------------ core flow
def format_signal(symbol: str, sig: TradeSignal, sid: str | None, source: str) -> str:
    icon = {"BUY": "🟢 شراء", "SELL": "🔴 بيع", "WAIT": "⏸ انتظار"}[sig.action]
    lines = [f"<b>{icon} {symbol}</b>  ({source})", f"الثقة: <b>{sig.confidence}%</b>"]
    if sig.action != "WAIT":
        risk = abs(sig.entry - sig.stop_loss)
        rr = abs(sig.take_profit - sig.entry) / risk if risk else 0
        lines += [
            f"النوع: {sig.order_type}",
            f"الدخول: <code>{sig.entry}</code>",
            f"الوقف: <code>{sig.stop_loss}</code>",
            f"الهدف: <code>{sig.take_profit}</code>",
            f"العائد/المخاطرة: {rr:.2f}  |  المخاطرة: {settings.risk_percent}% من الرصيد",
        ]
    lines += [
        f"\n📊 {html.escape(sig.timeframe_alignment)}",
        f"\n🧠 {html.escape(sig.reasoning_ar)}",
        f"\n❌ يلغي الفكرة: {html.escape(sig.invalidation_ar)}",
    ]
    if sid:
        lines.append(f"\n<i>id: {sid}</i>")
    return "\n".join(lines)


async def run_analysis(symbol: str, source: str, tv_alert: dict | None = None) -> None:
    lock = _symbol_locks.setdefault(symbol, asyncio.Lock())
    if lock.locked():
        log.info("analysis already running for %s", symbol)
        return
    async with lock:
        tf_data = store.get_candles(symbol)
        if not tf_data:
            await tg.send(f"⚠️ مفيش بيانات لـ {symbol} من MT5. اتأكد إن الـ EA شغال والرمز في قائمة SYMBOLS.")
            return
        account = store.get_account()
        snapshot = analyst.build_snapshot(symbol, tf_data, account)
        sig = await analyst.analyze(symbol, snapshot, tv_alert)
        if sig is None:
            await tg.send(f"⚠️ التحليل فشل لـ {symbol} (راجع اللوج).")
            return

        tradable = sig.action != "WAIT" and sig.confidence >= settings.min_confidence
        if not tradable:
            await tg.send(format_signal(symbol, sig, None, source))
            return

        if state["paused"]:
            await tg.send(format_signal(symbol, sig, None, source) + "\n\n⏯ التداول موقوف (/resume).")
            return

        atr = (snapshot["timeframes"].get("M15", {}).get("indicators") or {}).get("atr14") or 0
        payload = {
            **sig.model_dump(),
            "symbol": symbol,
            "risk_percent": settings.risk_percent,
            "max_slippage": round(atr * settings.max_slippage_atr, 5),
        }
        if state["mode"] == "auto":
            sid = store.add_signal(symbol, payload, "approved", settings.signal_ttl_seconds)
            await tg.send(format_signal(symbol, sig, sid, source) + "\n\n🤖 وضع تلقائي: اتبعت للتنفيذ.")
        else:
            sid = store.add_signal(symbol, payload, "pending", settings.signal_ttl_seconds)
            mins = settings.signal_ttl_seconds // 60
            await tg.send(
                format_signal(symbol, sig, sid, source) + f"\n\n⏳ صالحة لمدة {mins} دقيقة.",
                buttons=[[("✅ نفّذ", f"ok:{sid}"), ("❌ تجاهل", f"no:{sid}")]],
            )


# ------------------------------------------------------------------ TradingView
class TVAlert(BaseModel):
    passphrase: str
    symbol: str
    timeframe: str = ""
    side: str = ""
    price: float | None = None
    message: str = ""


@app.post("/tv/webhook")
async def tv_webhook(alert: TVAlert, bg: BackgroundTasks):
    if not _eq(alert.passphrase, settings.tv_passphrase):
        raise HTTPException(401, "bad passphrase")
    symbol = normalize_symbol(alert.symbol)
    if symbol not in settings.symbol_list:
        return {"ok": False, "reason": f"{symbol} not in SYMBOLS"}
    # TradingView بيقفل الطلب بعد ~3 ثواني، فالتحليل يشتغل في الخلفية
    bg.add_task(run_analysis, symbol, f"TradingView {alert.timeframe}",
                alert.model_dump(exclude={"passphrase"}))
    return {"ok": True}


# ------------------------------------------------------------------ MT5 EA
def _check_ea(token: str | None) -> None:
    if not token or not _eq(token, settings.ea_token):
        raise HTTPException(401, "bad EA token")


@app.post("/ea/sync")
async def ea_sync(request: Request, format: str = "json", x_ea_token: str | None = Header(default=None)):
    _check_ea(x_ea_token)
    body = await request.json()
    if acc := body.get("account"):
        store.save_account(acc)
    for sym, frames in (body.get("candles") or {}).items():
        for tf, candles in frames.items():
            if candles:
                store.save_candles(normalize_symbol(sym), tf.upper(), candles)

    orders = []
    open_positions = len((body.get("account") or {}).get("positions", []))
    for s in store.take_approved():
        if open_positions >= settings.max_open_positions:
            store.set_status(s["id"], "failed", {"error": "max open positions reached"})
            await tg.send(f"⛔ {s['symbol']} ({s['id']}): اتلغت، وصلت للحد الأقصى للصفقات المفتوحة.")
            continue
        p = s["payload"]
        orders.append({
            "id": s["id"], "symbol": p["symbol"], "action": p["action"], "order_type": p["order_type"],
            "entry": p["entry"], "sl": p["stop_loss"], "tp": p["take_profit"],
            "risk_percent": p["risk_percent"], "max_slippage": p["max_slippage"],
        })
        open_positions += 1
    if format == "text":
        # صيغة بسيطة للـ EA: سطر لكل أمر  id|symbol|action|type|entry|sl|tp|risk%|max_slippage
        lines = ["OK"] + [
            "|".join(str(o[k]) for k in ("id", "symbol", "action", "order_type", "entry", "sl", "tp",
                                         "risk_percent", "max_slippage"))
            for o in orders
        ]
        return PlainTextResponse("\n".join(lines))
    return {"orders": orders, "symbols": settings.symbol_list, "timeframes": settings.timeframe_list}


class EAReport(BaseModel):
    id: str
    ok: bool
    ticket: int | None = None
    price: float | None = None
    volume: float | None = None
    error: str = ""


@app.post("/ea/report")
async def ea_report(rep: EAReport, x_ea_token: str | None = Header(default=None)):
    _check_ea(x_ea_token)
    s = store.get_signal(rep.id)
    if not s:
        raise HTTPException(404, "unknown signal")
    store.set_status(rep.id, "executed" if rep.ok else "failed", rep.model_dump())
    if rep.ok:
        await tg.send(f"✅ اتنفذت {s['symbol']} {s['payload']['action']}\n"
                      f"تيكت: {rep.ticket} | لوت: {rep.volume} | سعر: {rep.price}")
    else:
        await tg.send(f"❌ فشل تنفيذ {s['symbol']} ({rep.id}): {html.escape(rep.error)}")
    return {"ok": True}


# ------------------------------------------------------------------ Telegram
HELP = """<b>Machiavelli</b> 🤖
/analyze XAUUSD  تحليل فوري
/status  حالة الحساب والصفقات
/signals  آخر الإشارات
/mode confirm|auto  وضع التنفيذ
/pause  إيقاف التنفيذ  |  /resume  تشغيل
/help"""


@app.post("/tg/webhook")
async def tg_webhook(request: Request, bg: BackgroundTasks,
                     x_telegram_bot_api_secret_token: str | None = Header(default=None)):
    if not _eq(x_telegram_bot_api_secret_token or "", settings.telegram_webhook_secret):
        raise HTTPException(401, "bad secret")
    upd = await request.json()

    if cq := upd.get("callback_query"):
        if str(cq["from"]["id"]) != settings.telegram_chat_id:
            return {"ok": True}
        action, _, sid = cq.get("data", "").partition(":")
        store.expire_old()
        msg = cq["message"]
        if action == "ok" and store.set_status(sid, "approved", only_from=("pending",)):
            await tg.answer_callback(cq["id"], "اتبعت للتنفيذ")
            await tg.edit(msg["chat"]["id"], msg["message_id"], msg.get("text", "") + "\n\n✅ وافقت، مستني MT5...")
        elif action == "no" and store.set_status(sid, "rejected", only_from=("pending",)):
            await tg.answer_callback(cq["id"], "اتلغت")
            await tg.edit(msg["chat"]["id"], msg["message_id"], msg.get("text", "") + "\n\n❌ اتجاهلت.")
        else:
            await tg.answer_callback(cq["id"], "الإشارة انتهت أو اتعاملت قبل كده")
        return {"ok": True}

    m = upd.get("message") or {}
    if str((m.get("chat") or {}).get("id")) != settings.telegram_chat_id:
        return {"ok": True}  # تجاهل أي حد غيرك
    parts = (m.get("text") or "").strip().split()
    if not parts:
        return {"ok": True}
    cmd, args = parts[0].split("@")[0].lower(), parts[1:]

    if cmd == "/analyze" and args:
        sym = normalize_symbol(args[0])
        await tg.send(f"⏳ بحلل {sym} على {', '.join(settings.timeframe_list)}...")
        bg.add_task(run_analysis, sym, "طلب يدوي")
    elif cmd == "/status":
        acc = store.get_account()
        if not acc:
            await tg.send("مفيش اتصال من MT5 لسه.")
        else:
            pos = "\n".join(
                f"• {p.get('symbol')} {p.get('type')} {p.get('volume')} | ربح: {p.get('profit')}"
                for p in acc.get("positions", [])
            ) or "لا يوجد"
            await tg.send(f"💼 الرصيد: {acc.get('balance')} | الإكويتي: {acc.get('equity')}\n"
                          f"الوضع: {state['mode']} {'(موقوف)' if state['paused'] else ''}\n\nالصفقات:\n{pos}")
    elif cmd == "/signals":
        rows = store.recent(10)
        txt = "\n".join(f"{r['id']} {r['symbol']} {r['payload']['action']} → {r['status']}" for r in rows)
        await tg.send(txt or "لا توجد إشارات")
    elif cmd == "/mode" and args and args[0] in ("auto", "confirm"):
        state["mode"] = args[0]
        await tg.send(f"الوضع بقى: {args[0]}" + ("  ⚠️ تنفيذ تلقائي بدون موافقة!" if args[0] == "auto" else ""))
    elif cmd == "/pause":
        state["paused"] = True
        await tg.send("⏸ التنفيذ موقوف. التحليلات هتوصلك بس من غير أوامر.")
    elif cmd == "/resume":
        state["paused"] = False
        await tg.send("▶️ التنفيذ رجع.")
    else:
        await tg.send(HELP)
    return {"ok": True}


@app.get("/health")
async def health():
    acc = store.get_account()
    return {"ok": True, "mode": state["mode"], "paused": state["paused"],
            "mt5_last_sync": acc["updated_at"] if acc else None}
