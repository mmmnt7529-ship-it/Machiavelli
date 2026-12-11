import os
import tempfile

os.environ.update({
    "DB_PATH": tempfile.mktemp(suffix=".db"),
    "TV_PASSPHRASE": "tvpass", "EA_TOKEN": "eatok",
    "TELEGRAM_CHAT_ID": "42", "TELEGRAM_WEBHOOK_SECRET": "tgsec",
    "ANTHROPIC_API_KEY": "test", "SYMBOLS": "XAUUSD", "TRADING_MODE": "confirm",
})

import pytest
from fastapi.testclient import TestClient

from app import main
from app.analyst import TradeSignal, sanity_check
from app.indicators import atr, rsi, summarize

client = TestClient(main.app)
EA = {"X-EA-Token": "eatok"}
TG = {"X-Telegram-Bot-Api-Secret-Token": "tgsec"}


def candles(n=250, start=2000.0, step=1.0):
    out, p = [], start
    for i in range(n):
        o, p = p, p + (step if i % 3 else -step / 2)
        out.append({"t": i * 900, "o": o, "h": max(o, p) + 0.5, "l": min(o, p) - 0.5, "c": p, "v": 100})
    return out


def sig(**kw):
    base = dict(action="BUY", order_type="MARKET", entry=2100, stop_loss=2090, take_profit=2125,
                confidence=80, timeframe_alignment="D1 up, H4 up", reasoning_ar="سبب", invalidation_ar="كسر 2090")
    return TradeSignal(**{**base, **kw})


@pytest.fixture(autouse=True)
def sent(monkeypatch):
    msgs = []

    async def fake_send(text, buttons=None):
        msgs.append((text, buttons))

    async def noop(*a, **k):
        return None

    monkeypatch.setattr(main.tg, "send", fake_send)
    monkeypatch.setattr(main.tg, "answer_callback", noop)
    monkeypatch.setattr(main.tg, "edit", noop)
    main.state.update(mode="confirm", paused=False)
    return msgs


def test_indicators():
    c = candles()
    assert 50 < rsi([x["c"] for x in c]) <= 100
    assert atr(c) > 0
    s = summarize(c)
    assert s["trend"] == "up" and s["ema200"] is not None


def test_sanity_check_rejects_bad_levels():
    assert sanity_check(sig(stop_loss=2110)).action == "WAIT"        # وقف فوق الدخول في شراء
    assert sanity_check(sig(take_profit=2105)).action == "WAIT"      # عائد/مخاطرة ضعيف
    assert sanity_check(sig()).action == "BUY"


def test_auth():
    assert client.post("/ea/sync", json={}).status_code == 401
    assert client.post("/tv/webhook", json={"passphrase": "x", "symbol": "XAUUSD"}).status_code == 401
    assert client.post("/tg/webhook", json={}).status_code == 401


def test_full_confirm_flow(monkeypatch, sent):
    # 1) الـ EA يرفع البيانات
    body = {"account": {"balance": 1000, "equity": 1000, "positions": [], "spreads": {"XAUUSD": 20}},
            "candles": {"XAUUSD": {tf: candles() for tf in ("M15", "H1", "H4", "D1")}}}
    r = client.post("/ea/sync?format=text", json=body, headers=EA)
    assert r.text == "OK"

    # 2) تنبيه TradingView -> Claude (mock) -> رسالة بأزرار
    seen = {}

    async def fake_analyze(symbol, snapshot, tv_alert=None):
        seen["snap"], seen["alert"] = snapshot, tv_alert
        return sig()

    monkeypatch.setattr(main.analyst, "analyze", fake_analyze)
    r = client.post("/tv/webhook", json={"passphrase": "tvpass", "symbol": "OANDA:XAUUSD", "timeframe": "15"})
    assert r.json() == {"ok": True}
    assert set(seen["snap"]["timeframes"]) == {"M15", "H1", "H4", "D1"}
    assert "passphrase" not in seen["alert"]
    text, buttons = sent[-1]
    sid = buttons[0][0][1].split(":")[1]
    assert "شراء" in text

    # 3) قبل الموافقة الـ EA مايستلمش حاجة
    assert client.post("/ea/sync?format=text", json={}, headers=EA).text == "OK"

    # 4) واحد غريب يضغط الزرار -> يتجاهل
    cb = lambda uid: {"callback_query": {"id": "c", "from": {"id": uid}, "data": f"ok:{sid}",
                                         "message": {"chat": {"id": 42}, "message_id": 1, "text": "t"}}}
    client.post("/tg/webhook", json=cb(999), headers=TG)
    assert main.store.get_signal(sid)["status"] == "pending"

    # 5) انت توافق -> الـ EA يستلم الأمر مرة واحدة بس
    client.post("/tg/webhook", json=cb(42), headers=TG)
    lines = client.post("/ea/sync?format=text", json={}, headers=EA).text.split("\n")
    assert len(lines) == 2 and lines[1].startswith(f"{sid}|XAUUSD|BUY|MARKET|2100")
    assert client.post("/ea/sync?format=text", json={}, headers=EA).text == "OK"

    # 6) تقرير التنفيذ
    r = client.post("/ea/report", json={"id": sid, "ok": True, "ticket": 123, "price": 2100.2, "volume": 0.01}, headers=EA)
    assert r.status_code == 200
    assert main.store.get_signal(sid)["status"] == "executed"
    assert "اتنفذت" in sent[-1][0]


def test_low_confidence_not_tradable(monkeypatch, sent):
    async def fake_analyze(*a, **k):
        return sig(confidence=40)

    monkeypatch.setattr(main.analyst, "analyze", fake_analyze)
    client.post("/tg/webhook", json={"message": {"chat": {"id": 42}, "text": "/analyze xauusd"}}, headers=TG)
    assert sent[-1][1] is None  # من غير أزرار تنفيذ


def test_max_positions(monkeypatch, sent):
    async def fake_analyze(*a, **k):
        return sig()

    monkeypatch.setattr(main.analyst, "analyze", fake_analyze)
    main.state["mode"] = "auto"
    client.post("/tg/webhook", json={"message": {"chat": {"id": 42}, "text": "/analyze XAUUSD"}}, headers=TG)
    full = {"account": {"positions": [{}, {}, {}]}}
    assert client.post("/ea/sync?format=text", json=full, headers=EA).text == "OK"
    assert "الأقصى" in sent[-1][0]
