"""🎥 TikTok LIVE «ميكا بترد على أسئلة البورصة».

Runs on its own (Railway service, see live/Dockerfile), never inside the Telegram bot:
- reads the comments of TIKTOK_USER's live (TikTokLive library),
- answers only comments that name an Egyptian stock (same matching as the group replies),
- numbers only when Yahoo and TradingView agree (analysis.get_history -> market.patch_today),
- speaks the answer in an Egyptian voice (edge-tts, free; the page falls back to the phone's voice),
- serves the page the owner opens on the phone and shares with TikTok's «ألعاب الهاتف المحمول».

Env: TIKTOK_USER (without @), LIVE_KEY (secret for the owner's test link /ask), PORT.
"""
import asyncio
import json
import logging
import os
import re
import time
import uuid
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from aiohttp import web

log = logging.getLogger("tiktok_live")

PAGE = Path(__file__).resolve().parent.parent / "live" / "page.html"
VOICE = os.environ.get("TTS_VOICE", "ar-EG-ShakirNeural")
TIKTOK_USER = os.environ.get("TIKTOK_USER", "").lstrip("@").strip()
LIVE_KEY = os.environ.get("LIVE_KEY", "").strip()

SAME_STOCK = 180     # the same stock is answered at most once every 3 minutes
PER_USER = 60        # one answered question per viewer per minute
MAX_QUEUE = 6        # questions waiting; more than that are dropped (the live never lags minutes behind)
GAP = 4              # seconds between two answers on screen
IDLE_EVERY = 150     # with no questions, a short reminder line every 2.5 minutes

ADVICE = ("اشتري ايه", "اشتري إيه", "اشتري اي", "انصحني", "توصية", "توصيه", "توصيات", "ادخل في ايه",
          "ادخل ف ايه", "ابيع ولا", "اشتري ولا", "اخش في ايه")
IDLE_LINES = [
    "اكتب اسم السهم أو كوده في التعليقات، وأنا أقولك آخر سعر والدعم والمقاومة.",
    "أي سهم في البورصة المصرية، اكتبه في التعليقات. زي التجاري الدولي أو طلعت مصطفى.",
    "الأرقام هنا متأكدة من مصدرين، ولو مش متأكد مش هقول رقم.",
    "تنبيه: الكلام هنا قراءة فنية آلية، مش توصية شراء أو بيع.",
]


def cairo_now() -> datetime:
    return datetime.now(ZoneInfo("Africa/Cairo"))


def in_session(now: datetime | None = None) -> bool:
    now = now or cairo_now()
    return now.weekday() in (6, 0, 1, 2, 3) and (10, 0) <= (now.hour, now.minute) < (14, 30)


def what_is_asked(text: str) -> tuple[str, str | None] | None:
    """('stock', SYM) / ('advice', None) / None (not about the market: ignored)."""
    from .engage import group_mention
    t = (text or "").strip()
    if not t or len(t) > 150:
        return None
    sym = group_mention(t)
    if not sym:  # a comment that is only a ticker in small letters ("comi", "سعر fwry؟") still counts
        from .symbols import STOCKS
        m = re.fullmatch(r"(?:(?:سعر|سهم|تحليل)\s*)?([A-Za-z]{3,5})\s*[؟?!.]*", t)
        if m and m.group(1).upper() in STOCKS:
            sym = m.group(1).upper()
    if sym:
        return "stock", sym
    if any(k in t for k in ADVICE):
        return "advice", None
    return None


def stock_answer(sym: str, hist=None) -> dict | None:
    """Confirmed numbers for one stock, or None (then nothing is said about it)."""
    from .analysis import get_history, metrics, score, verdict
    from .market import MAX_DAY_MOVE
    from .symbols import display, px
    if hist is None:
        hist = get_history(sym)
    if hist is None or not hist.attrs.get("confirmed"):
        log.warning("%s: price not confirmed by both sources, no answer", sym)
        return None
    m = metrics(hist)
    if not (m["last"] > 0 and abs(m["chg"]) <= MAX_DAY_MOVE):
        return None
    sc = score(m)[0]
    today = cairo_now().strftime("%Y-%m-%d")
    live = m["date"] == today
    when = "النهارده" if live else f"آخر إقفال يوم {m['date']}"
    move = "ثابت" if abs(m["chg"]) < 0.005 else (f"طالع {abs(m['chg']):.2f} في المية" if m["chg"] > 0
                                                 else f"نازل {abs(m['chg']):.2f} في المية")
    name = display(sym)
    v = verdict(sc)
    v_plain = re.sub(r"[^\w\s—-]", "", v).replace("—", "،").strip()
    speech = (f"{name}. {when}: السعر {px(m['last'])} جنيه، {move}. "
              f"الدعم عند {px(m['lo20'])}، والمقاومة عند {px(m['hi20'])}. "
              f"القراءة الفنية: {v_plain}. ده مش توصية شراء أو بيع.")
    return {"kind": "stock", "sym": sym, "name": name, "price": px(m["last"]), "pct": round(m["chg"], 2),
            "date": m["date"], "live": live, "support": px(m["lo20"]), "resistance": px(m["hi20"]),
            "verdict": v, "score": sc, "speech": speech}


def advice_answer() -> dict:
    return {"kind": "info", "title": "مش بدي توصيات",
            "text": "اكتب اسم السهم اللي في بالك، وأنا أقولك سعره والدعم والمقاومة وقراءته الفنية.",
            "speech": "أنا مش بدي توصيات شراء أو بيع. اكتب اسم السهم اللي في بالك، "
                      "وأنا أقولك سعره والدعم والمقاومة وقراءته الفنية."}


async def tts(text: str) -> bytes | None:
    """Egyptian voice mp3 (edge-tts). None -> the page uses the phone's own Arabic voice."""
    import edge_tts
    for attempt in range(3):
        try:
            out = bytearray()

            async def _get():
                async for chunk in edge_tts.Communicate(text, VOICE, rate="+5%").stream():
                    if chunk["type"] == "audio":
                        out.extend(chunk["data"])
            await asyncio.wait_for(_get(), timeout=10)
            if out:
                return bytes(out)
        except Exception as e:
            log.warning("edge-tts try %d failed (%s)", attempt + 1, type(e).__name__)
        await asyncio.sleep(1)
    log.warning("edge-tts failed, the page will use the phone's voice")
    return None


class Live:
    def __init__(self):
        self.listeners: set[asyncio.Queue] = set()
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=MAX_QUEUE)
        self.audio: dict[str, bytes] = {}
        self.last_stock: dict[str, float] = {}
        self.last_user: dict[str, float] = {}
        self.last_said = time.monotonic()
        self.idle_i = 0
        self.connected = False
        self.answered = 0
        self.history: list[dict] = []
        self.seq = 0

    # ----- incoming comments -----
    def comment(self, user: str, nick: str, text: str, test: bool = False) -> str:
        asked = what_is_asked(text)
        if not asked:
            return "ignored"
        kind, sym = asked
        now = time.monotonic()
        if not test and now - self.last_user.get(user, -1e9) < PER_USER:
            return "user cooldown"
        key = sym or kind
        if not test and now - self.last_stock.get(key, -1e9) < SAME_STOCK:
            return "answered recently"
        try:
            self.queue.put_nowait({"kind": kind, "sym": sym, "nick": nick, "q": text[:80]})
        except asyncio.QueueFull:
            return "queue full"
        self.last_user[user] = self.last_stock[key] = now
        return "queued"

    # ----- answering loop -----
    async def worker(self):
        while True:
            try:
                item = await asyncio.wait_for(self.queue.get(), timeout=10)
            except asyncio.TimeoutError:
                if time.monotonic() - self.last_said > IDLE_EVERY and self.listeners:
                    line = IDLE_LINES[self.idle_i % len(IDLE_LINES)]
                    self.idle_i += 1
                    await self.say({"kind": "idle", "text": line, "speech": line})
                continue
            try:
                if item["kind"] == "stock":
                    try:
                        ans = await asyncio.wait_for(asyncio.to_thread(stock_answer, item["sym"]), timeout=40)
                    except asyncio.TimeoutError:
                        log.warning("%s: data took too long, no answer", item["sym"])
                        ans = None
                    if not ans:
                        continue  # not confirmed: say nothing about it
                else:
                    ans = advice_answer()
                ans.update(nick=item["nick"], q=item["q"])
                ans["speech"] = f"{item['nick']} بيسأل. " + ans["speech"]
                await self.say(ans)
                self.answered += 1
                await asyncio.sleep(GAP)
            except Exception:
                log.exception("answer failed")

    async def say(self, ans: dict):
        ans["id"] = uuid.uuid4().hex[:12]
        log.info("saying: %s", ans["speech"][:80])
        mp3 = await tts(ans["speech"])
        if mp3:
            self.audio[ans["id"]] = mp3
            ans["audio"] = f"/audio/{ans['id']}.mp3"
            while len(self.audio) > 30:
                self.audio.pop(next(iter(self.audio)))
        ans["at"] = cairo_now().strftime("%H:%M")
        self.seq += 1
        ans["seq"], ans["t"] = self.seq, time.monotonic()
        self.history = (self.history + [ans])[-20:]
        self.last_said = time.monotonic()
        for q in list(self.listeners):
            q.put_nowait(ans)

    # ----- TikTok connection -----
    async def tiktok(self):
        if not TIKTOK_USER:
            log.warning("TIKTOK_USER not set: only the /ask test link works")
            return
        from TikTokLive import TikTokLiveClient
        from TikTokLive.events import CommentEvent, ConnectEvent, DisconnectEvent
        while True:
            client = TikTokLiveClient(unique_id=f"@{TIKTOK_USER}")

            @client.on(ConnectEvent)
            async def _on_connect(_):
                self.connected = True
                log.info("connected to @%s's live", TIKTOK_USER)

            @client.on(DisconnectEvent)
            async def _on_disconnect(_):
                self.connected = False

            @client.on(CommentEvent)
            async def _on_comment(ev):
                u = ev.user
                uid = str(getattr(u, "id", "") or getattr(u, "unique_id", ""))
                nick = (getattr(u, "nickname", "") or getattr(u, "unique_id", "") or "واحد").strip()[:24]
                r = self.comment(uid, nick, ev.comment or "")
                if r != "ignored":
                    log.info("comment %r -> %s", (ev.comment or "")[:60], r)

            try:
                await client.connect()  # returns when the live ends
            except Exception as e:
                log.info("not live yet / disconnected (%s): retrying in 30s", type(e).__name__)
            self.connected = False
            await asyncio.sleep(30)


LIVE = Live()


async def page(_req):
    return web.FileResponse(PAGE, headers={"Cache-Control": "no-store"})


async def events(req):
    resp = web.StreamResponse(headers={"Content-Type": "text/event-stream", "Cache-Control": "no-cache",
                                       "X-Accel-Buffering": "no"})
    await resp.prepare(req)
    q: asyncio.Queue = asyncio.Queue()
    LIVE.listeners.add(q)
    try:
        await resp.write(f"event: status\ndata: {json.dumps(status_dict())}\n\n".encode())
        # the phone's connection drops now and then: replay what it missed (last 90 s only)
        last = int(req.headers.get("Last-Event-ID") or req.query.get("last") or 0)
        for ans in LIVE.history:
            if ans["seq"] > last and time.monotonic() - ans["t"] < 90:
                q.put_nowait(ans)
        while True:
            try:
                ans = await asyncio.wait_for(q.get(), timeout=15)
                await resp.write(f"id: {ans['seq']}\ndata: {json.dumps(ans, ensure_ascii=False)}\n\n".encode())
            except asyncio.TimeoutError:
                await resp.write(f"event: status\ndata: {json.dumps(status_dict())}\n\n".encode())
    except (ConnectionResetError, asyncio.CancelledError):
        pass
    finally:
        LIVE.listeners.discard(q)
    return resp


async def audio(req):
    mp3 = LIVE.audio.get(req.match_info["id"])
    if not mp3:
        raise web.HTTPNotFound()
    return web.Response(body=mp3, content_type="audio/mpeg")


def status_dict() -> dict:
    return {"tiktok": LIVE.connected, "user": TIKTOK_USER, "answered": LIVE.answered, "session": in_session()}


async def status(_req):
    return web.json_response(status_dict())


async def ask(req):
    """Owner's test: /ask?key=LIVE_KEY&q=سعر COMI — goes through the same checks as a real comment."""
    if not LIVE_KEY or req.query.get("key") != LIVE_KEY:
        raise web.HTTPForbidden()
    r = LIVE.comment("owner-test", req.query.get("name", "تجربة"), req.query.get("q", ""), test=True)
    return web.json_response({"result": r})


async def start_bg(app):
    app["tasks"] = [asyncio.create_task(LIVE.worker()), asyncio.create_task(LIVE.tiktok())]


def make_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", page)
    app.router.add_get("/events", events)
    app.router.add_get("/audio/{id}.mp3", audio)
    app.router.add_get("/status", status)
    app.router.add_get("/ask", ask)
    app.on_startup.append(start_bg)
    return app


if __name__ == "__main__":
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
    web.run_app(make_app(), port=int(os.environ.get("PORT", "8080")))
