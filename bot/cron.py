"""Free-hosting mode, run from GitHub Actions.

Each run long-polls Telegram for RUN_MINUTES (so replies and buttons are instant),
sends the daily report / morning engagement when due, then saves state and exits.
The schedule starts the next run right after, so the bot is practically always on.

The state file is committed to a public repo, so it is encrypted with a key
derived from the bot token (which lives only in the GitHub secret).
"""
import asyncio
from html import escape
import base64
import hashlib
import json
import logging
import os
import re
import time
import io
from datetime import datetime, timedelta as PRO_TD, timezone
from pathlib import Path
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet, InvalidToken
from telegram import Bot, InlineKeyboardButton, InlineKeyboardMarkup, InputFile
from telegram.constants import ParseMode
from telegram.error import Forbidden, InvalidToken as InvalidTokenError, RetryAfter, TelegramError

from .symbols import norm, px, resolve
from . import mika as M
from . import payconf as PC
from . import store as ST
from . import pro as PRO
from . import optin as EM
from . import maingroup as MG
from . import care as CARE
from . import leads as LD
from . import crm as CRM
from . import crm_admin as CA
from . import crm_bot as CB
from . import crm_insight as IN
from . import crm_link as CL
from . import crm_deploy as CD
from . import workshop as WS
from .config import (
    ADMIN_IDS, BOT_NAME, DAILY_TIME, GROUP_CHAT_ID, LOGO_PATH, TELEGRAM_BOT_TOKEN,
    TIMEZONE, WEBSITE_URL,
)
from .market import build_pulse, build_report_full, build_spec_report, build_watch
from .analysis import (
    MENU_TEXT, STOCKS_TEXT, SECTORS, analyze_stock, menu_keyboard, menu_page, stocks_keyboard, sector_keyboard, stock_keyboard, symbols_keyboard,
)
from . import features as F
from . import calls as CALLS
from . import interest as INT
from . import personal as P
from . import premarket as PM
from .analysis import get_history, metrics, chart_png
from .engage import auto_reply, group_mention, todays_engagement, random_greeting

logging.basicConfig(format="%(asctime)s %(levelname)s %(message)s", level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("cron")
logging.getLogger().addHandler(CA.ERR)   # /errors: the last problems of this run

STATE_PATH = Path(__file__).resolve().parent.parent / "state" / "state.enc"
TRADING_DAYS = {6, 0, 1, 2, 3}  # Python weekday(): Sun, Mon, Tue, Wed, Thu
ENGAGE_TIME = "10:00"  # morning poll/question, at the EGX open (Cairo)
PULSE_TIME = "12:30"   # midday market pulse in groups
WATCH_SLOTS = ("10:30", "11:30", "12:45", "13:45")  # live 'eyes on' radar during the session
WEEKLY_TIME = "15:45"  # Thursday weekly wrap in groups (after the daily report)
SEND_DELAY = 0.05
RUN_MINUTES = float(os.environ.get("RUN_MINUTES", "45"))
PUSH_EVERY = 120  # seconds between state pushes to GitHub


# Filled in at the start of run(): the website if set, otherwise the bot's own link
LINK = WEBSITE_URL
BOT_USERNAME = ""


def site_button() -> InlineKeyboardMarkup:
    if WEBSITE_URL:
        return InlineKeyboardMarkup([[InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)]])
    share = "https://t.me/share/url?" + urlencode(
        {"url": f"https://t.me/{BOT_USERNAME}", "text": "ميكافيلي البورصة — تقرير البورصة المصرية كل يوم"}
    )
    return InlineKeyboardMarkup([[InlineKeyboardButton("📢 شارك البوت مع أصحابك", url=share)]])


def welcome() -> str:
    site = f"🌐 موقعنا: {WEBSITE_URL}\n\n" if WEBSITE_URL else ""
    return (
        f"<b>أهلًا بيك في {BOT_NAME} ♟️</b>\n\n"
        "إحنا كل يوم بنبعتلك كل حاجة عن البورصة المصرية:\n"
        "📊 تحليل 50 سهم من أكبر أسهم السوق\n"
        "🎲 رادار المضاربة: أكتر 10 أسهم عليها حركة\n"
        "⚖️ تقييم فني لأي سهم بدوسة زرار\n\n"
        f"{site}"
        "اشتراكك اتفعّل ✅ — هيوصلك التقرير كل يوم تداول.\n\n"
        "👇 اختار من الأزرار، أو اكتب «تحليل» واسم السهم"
    )


# ---------- encrypted state ----------

def _fernet() -> Fernet:
    key = hashlib.sha256(("machiavelli-state:" + TELEGRAM_BOT_TOKEN).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


RENAMED = {"QNBA": "QNBE"}  # EGX ticker changes: old -> new


def migrate(obj):
    """Follow EGX ticker changes everywhere in the saved data (portfolios, alerts, counts...).
    Only exact ticker strings and dict keys are renamed; nothing is removed."""
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            nk = RENAMED.get(k, k) if isinstance(k, str) else k
            v = migrate(v)
            if nk in out and isinstance(out[nk], (int, float)) and isinstance(v, (int, float)):
                out[nk] += v  # e.g. request counts under both tickers
            elif nk not in out:
                out[nk] = v
        return out
    if isinstance(obj, list):
        return [migrate(v) for v in obj]
    if isinstance(obj, str):
        return RENAMED.get(obj, obj)
    return obj


def load_state() -> dict:
    empty = {"offset": 0, "subscribers": [], "last_report": "", "admins": [], "channels": [], "last_engage": "", "users": {}, "alerts": [], "pf": {}, "moved": {}, "hits": {}, "stopped": []}
    if not STATE_PATH.exists():
        if os.environ.get("GITHUB_ACTIONS"):
            raise Unreadable("saved production state is missing")
        return empty
    def read(raw: bytes) -> dict:
        return migrate({**empty, **json.loads(_fernet().decrypt(raw))})
    raw = STATE_PATH.read_bytes()
    try:
        return read(raw)
    except (InvalidToken, ValueError):
        STATE_PATH.with_name("unreadable.enc").write_bytes(raw)   # never lose it to the next save
        if not os.environ.get("GITHUB_ACTIONS"):
            log.error("state file can't be decrypted here (no production key) — empty test state")
            return empty
    got = ST.recover(ROOT, STATE_REL, read)
    if not got:                 # the wrong key, most likely: an empty state would be saved over every member and payment
        raise Unreadable("no saved version of the state can be read with this key")
    log.error("the saved state was unreadable; using the last good version from %s", got[1])
    got[0]["_recovered"] = got[1]
    return got[0]


class Unreadable(Exception):
    """Refuse to run rather than start empty."""


ROOT, STATE_REL = STATE_PATH.parent.parent, f"{STATE_PATH.parent.name}/{STATE_PATH.name}"


def _offset_of(raw: bytes) -> int:
    return int(json.loads(_fernet().decrypt(raw)).get("offset") or 0)


def persist() -> bool:
    """Commit and push the state file now (only inside GitHub Actions). False = it did not get there."""
    if not os.environ.get("GITHUB_ACTIONS") or not STATE_PATH.exists():
        return True
    return ST.push(ROOT, STATE_REL, _offset_of)


def money_key(state: dict) -> str:
    """Changes when something must not be lost with the machine: a payment sent, decided or refunded, days added or taken, a WhatsApp
    member record, or somebody withdrawing (or giving) their consent."""
    c, p = state.get("crm") or {}, state.get("pro") or {}
    return json.dumps([[[x.get("status"), x.get("partial"), x.get("refund_events")] for x in p.get("pay", {}).values()], p.get("want"), p.get("numbers"), (state.get("wa") or {}).get("mem"), (state.get("wa") or {}).get("number"),
                       c.get("sales"), c.get("refq"), (state.get("ref") or {}).get("vip"), sorted(state.get("stopped", [])), {k: x.get("consent") for k, x in c.get("leads", {}).items() if x.get("consent")}], sort_keys=True)


def save_state(state: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    state["subscribers"] = sorted(set(state["subscribers"]))
    tmp = STATE_PATH.with_name(STATE_PATH.name + ".tmp")      # whole file or nothing: a kill mid-write can't leave half a state
    tmp.write_bytes(_fernet().encrypt(json.dumps(state, sort_keys=True).encode()))
    os.replace(tmp, STATE_PATH)


# ---------- sending ----------

async def send(bot: Bot, chat_id, text: str, photo: bool = False, markup=None, reply_to=None) -> bool:
    """Send one message; returns False if the user blocked the bot."""
    markup = markup or site_button()
    for _ in range(3):
        try:
            if photo and LOGO_PATH.exists():
                with LOGO_PATH.open("rb") as f:
                    await bot.send_photo(chat_id, f, caption=text, parse_mode=ParseMode.HTML, reply_markup=markup)
            else:
                await bot.send_message(chat_id, text, parse_mode=ParseMode.HTML, reply_markup=markup,
                                       disable_web_page_preview=True, reply_to_message_id=reply_to)
            return True
        except RetryAfter as e:
            await asyncio.sleep(e.retry_after + 1)
        except Forbidden:
            return False
        except TelegramError as e:
            log.warning("send to %s failed: %s", chat_id if int(chat_id) < 0 else "a member", e)  # the run logs are public
            return True
    return True


async def broadcast(bot: Bot, state: dict, text: str, markup=None, promo: bool = False) -> tuple[int, int]:
    """`promo` = this sells something: checked again right before each send, so a «no offers» written a minute ago counts."""
    sent = failed = 0
    for chat_id in list(state["subscribers"]):
        if chat_id in CARE.asleep(state) or chat_id in state.get("stopped", []) or (promo and (not CRM.promos_on(state) or CRM.no_promos(state, chat_id) or not CRM.agreed(state, chat_id, "pro"))):
            continue
        if await send(bot, chat_id, text, markup=markup):
            sent += 1
        else:
            state["subscribers"].remove(chat_id)
            failed += 1
        await asyncio.sleep(SEND_DELAY)
    return sent, failed


async def daily_report(bot: Bot, state: dict, today: str) -> str | None:
    """Private daily report to subscribers, from the official closes only. None = not published yet."""
    text, syms = await asyncio.to_thread(build_report_full, WEBSITE_URL, None, today)
    if not text:
        return None
    sent, failed = await broadcast(bot, state, text, symbols_keyboard(syms, True, BOT_USERNAME))
    return f"📬 التقرير اليومي اتبعت: {sent} ✅ · {failed} ❌"


async def to_main(bot: Bot, state: dict, parts, markup=None) -> None:
    """The official group also gets the day's core posts (morning, scenario, wrap), as its announcement says."""
    gid = MG.S(state).get("chat")
    if not gid:
        return
    parts = [parts] if isinstance(parts, str) else parts
    for i, part in enumerate(parts):
        await send(bot, gid, part, markup=markup if i == len(parts) - 1 else None)
        await asyncio.sleep(SEND_DELAY)


async def session_wrap(bot: Bot, state: dict, today: str) -> bool:
    """End-of-session post in the groups. False = official closes not published yet."""
    from .market import build_wrap
    calls = state.get("calls", {})
    hits = [x["sym"] for x in calls.get("open", []) + calls.get("closed", []) if x.get("hit_date") == today]
    alerted = list(state.get("movers", {}).get("done", {})) if state.get("movers", {}).get("date") == today else []
    radar = state.get("watch", {}).get("syms", []) if state.get("watch", {}).get("date") == today else []
    text, syms = await asyncio.to_thread(build_wrap, today, alerted, radar, hits, CALLS.record_text(state))
    if not text:
        return False
    for target in ([GROUP_CHAT_ID] if GROUP_CHAT_ID else []) + list(state["channels"]):
        await send(bot, target, text, markup=symbols_keyboard(syms, False, BOT_USERNAME))
        await asyncio.sleep(SEND_DELAY)
    await to_main(bot, state, text, symbols_keyboard(syms, False, BOT_USERNAME))
    from . import facebook as FB
    try:
        await asyncio.to_thread(FB.post_wrap, state, text)
    except Exception:
        log.exception("facebook wrap failed")
    return True


# ---------- commands ----------

def used(state: dict, uid: int, feat: str) -> None:
    """📊 First-party use counts for the admin screens. Never in the way: an error here is logged and forgotten."""
    try:
        if uid not in ADMIN_IDS | set(state["admins"]):
            IN.track(state, uid, feat)
    except Exception:
        log.exception("usage count failed")


async def handle(bot: Bot, state: dict, msg) -> None:
    if msg.chat.type in ("group", "supergroup") and msg.chat.id not in state["channels"]:
        if msg.chat.id not in M.vip_ids(state) and msg.chat.id != MG.S(state).get("chat"):   # official group: own feed  # the VIP comments group gets the channel's posts already
            state["channels"].append(msg.chat.id)  # remember groups the bot is in
    if msg.chat.type in ("group", "supergroup") and await block_spam(bot, state, msg):
        return
    if msg.new_chat_members and msg.chat.type in ("group", "supergroup"):
        await welcome_members(bot, state, msg)
        return
    if (msg.chat.type == "private" and msg.from_user and (msg.photo or msg.document)
            and PRO.wants(state, msg.from_user.id)):
        await pro_payment(bot, state, msg)  # 👑 a Vodafone Cash screenshot for ميكا برو
        return
    if msg.chat.type == "private" and msg.from_user and (msg.photo or msg.document):
        await CB.guard(CB.photo(bot, state, msg, send), bot, send, bosses())   # used to be ignored: someone who paid without picking a plan got silence
        return
    if not msg.text:
        return
    if msg.chat.type == "private" and msg.from_user:
        used(state, msg.from_user.id, IN.feature_of(text=msg.text))
    # 💬 subscription questions and payment problems come before the official-group gate: nobody joins a group to ask a price
    if (msg.chat.type == "private" and msg.from_user and not msg.text.startswith("/")
            and not (EM.waiting(state, msg.from_user.id) and "@" in msg.text) and await CB.guard(CB.text(bot, state, msg, send), bot, send, bosses())):
        return
    if msg.chat.type == "private" and msg.from_user and MG.active(state):
        # 👥 owner 2026-12-26: the bot's private tools are for members of the official group (MG docstring)
        cmd0 = msg.text.split()[0].split("@")[0].lower() if msg.text.startswith("/") else ""
        uid0 = msg.from_user.id
        if not MG.exempt(state, uid0, ADMIN_IDS | set(state["admins"]), PRO.is_pro) and not await MG.is_member(bot, state, uid0):
            if cmd0 == "/start":
                async def later(cid=msg.chat.id):
                    await asyncio.sleep(2)
                    await send(bot, cid, MG.gate_text(state), markup=MG.keyboard(state))
                background(later())
            elif cmd0 not in MG.FREE_CMDS:
                await send(bot, msg.chat.id, MG.gate_text(state), markup=MG.keyboard(state))
                return
    if not msg.text.startswith("/"):
        await chat_reply(bot, msg)
        return
    cmd = msg.text.split()[0].split("@")[0].lower()
    arg = msg.text[len(msg.text.split()[0]):].strip()      # also when the text starts on the next line
    chat, user = msg.chat, msg.from_user
    private = chat.type == "private"
    if private and user and cmd == "/start":
        M.remember(state, user.id, "r" + arg[2:] if arg.startswith("vs") else arg,
                   str(user.id) not in state["users"] and chat.id not in state["subscribers"])
        CRM.start(state, user.id, arg)     # 📣 campaign link (MR_D1_A …); any other value is ignored
    if private and user:
        if chat.id not in state["subscribers"] and chat.id not in state.get("stopped", []) and cmd not in ("/stop", "/unsubscribe", "/forgetme"):
            state["subscribers"].append(chat.id)
        u = F.user(state, user.id, user.first_name)
        if CARE.touch(state, user.id):
            await send(bot, chat.id, CARE.BACK_TEXT)
        if await personal_command(bot, state, msg, cmd, arg, u):
            return
    admins = ADMIN_IDS | set(state["admins"])
    admin = bool(user and user.id in admins)
    rows = [[InlineKeyboardButton("✅ اشترك في التقرير اليومي", url=f"https://t.me/{BOT_USERNAME}?start=group")]]
    if WEBSITE_URL:
        rows.append([InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)])
    join = InlineKeyboardMarkup(rows)

    if cmd == "/admin" and private and user:
        # Only a pre-authorized operator may administer the bot. Empty admin
        # configuration is a deployment error, not an open owner registration.
        if not admins:
            await send(bot, chat.id, "إدارة البوت مش متظبطة. صاحب البوت لازم يحدد ADMIN_IDS في إعدادات التشغيل.")
        elif admin:
            await send(bot, chat.id, "👑 إنت أدمن بالفعل.")
        else:
            await send(bot, chat.id, "البوت ليه أدمن بالفعل.")
        return

    if cmd == "/start":
        if private:
            new = chat.id not in state["subscribers"]
            if new:
                state["subscribers"].append(chat.id)
            if chat.id in state.get("stopped", []):
                state["stopped"].remove(chat.id)
            if arg.startswith("a_"):  # deep link from a group/channel button
                await show_stock(bot, chat.id, arg[2:])
            elif arg == "menu":
                await send(bot, chat.id, MENU_TEXT, markup=menu_keyboard(True, BOT_USERNAME))
            elif arg == "key":
                text, kb = M.key_text(state, BOT_USERNAME, user.id)
                await send(bot, chat.id, text, markup=kb)
            elif arg == "email":
                text, kb = EM.menu(state, user.id)
                await send(bot, chat.id, text, markup=kb)
            elif arg == "tahadi":
                await challenge_cmd(bot, state, user, chat.id, "")
            elif arg == "duel":
                await duel_text(bot, state, user, chat.id, None, "")
            elif arg.startswith("dl") and arg[2:].isdigit():   # ⚔️ a one-day duel invite
                from . import duel as DU
                DU.expire(state)
                x = DU.D(state)["list"].get(arg[2:])
                if x and x["st"] == "open" and x["a"] != str(user.id):
                    await send(bot, chat.id, DU.invite_text(state, arg[2:]), markup=duel_kb())
                elif x and x["a"] == str(user.id):
                    await send(bot, chat.id, "ده لينك المبارزة بتاعك إنت 😄 ابعته لصاحبك.")
                else:
                    await send(bot, chat.id, "المبارزة دي اتقبلت أو خلصت. تقدر تبدأ مبارزة جديدة 👇\n\n" + DU.rules(), markup=duel_kb())
            elif arg.startswith("vs") and arg[2:].isdigit():   # 🥊 a friend's duel link
                from . import challenge as CH
                inv = arg[2:]
                if inv != str(user.id) and str(user.id) not in CH.S(state)["players"]:
                    CH.S(state).setdefault("vs_from", {})[str(user.id)] = inv
                    await send(bot, chat.id, CH.duel_invite_text(state, inv), markup=challenge_kb())
                else:
                    await challenge_cmd(bot, state, user, chat.id, "")
            elif CRM.CODE.match(arg):
                await CB.landing(bot, state, user.id, arg, send)
            elif arg == "pro":
                text, kb = PRO.menu(state, user.id)
                await send(bot, chat.id, text, markup=kb)
            elif WS.on(state, user.id, ADMIN_IDS) and F.user(state, user.id, user.first_name)["type"]:
                await WS.show(bot, state, user.id, "home:", send, None, ADMIN_IDS)
            else:
                await send(bot, chat.id, welcome(), photo=True, markup=menu_keyboard(True, BOT_USERNAME))
                u = F.user(state, user.id, user.first_name)
                if not u["type"]:
                    text, kb = F.profile_question(u)
                    await send(bot, chat.id, text, markup=kb)
        elif arg != "host":   # "add to group" link: the intro is already posted
            await send(bot, chat.id, "اشترك من هنا علشان يوصلك التقرير اليومي 👇", markup=join)
    elif cmd in ("/news", "/akhbar"):
        from . import news as N
        items = await asyncio.to_thread(N.latest, 72)
        await send(bot, chat.id, N.digest_text(items))
    elif cmd in ("/email", "/mail") and private and user:
        text, kb = EM.menu(state, user.id)
        await send(bot, chat.id, text, markup=kb)
    elif cmd == "/noemail" and private and user:
        await send(bot, chat.id, EM.remove(state, user.id))
    elif cmd in ("/key", "/mika") and private and user:
        text, kb = M.key_text(state, BOT_USERNAME, user.id)
        await send(bot, chat.id, text, markup=kb)
    elif cmd == "/vip" and not private and (admin or (msg.sender_chat and msg.sender_chat.id == chat.id)):
        # an admin posting anonymously («إخفاء الهوية») comes as the group itself: only admins can do that
        n = await M.set_vip_chat(bot, state, chat.id, send)
        await send(bot, chat.id, f"👑 الجروب ده بقى جروب ميكا الخاص. اتبعت لينك دخول لـ {n} شخص كانوا مستنيين.")
        for a_id in admins:
            await send(bot, a_id, f"👑 «{escape(chat.title or '')}» بقى جروب ميكا الخاص. المشتركين في برو هيوصلهم لينك دخوله.")
    elif cmd == "/forgetme" and private and user:
        CRM.forget(state, user.id)
        WS.root(state)["u"].pop(str(user.id), None)
        WS.SESS.pop(user.id, None)
        await send(bot, chat.id, "🧹 مسحت محادثات الاشتراك ومصدر دخولك وملاحظات الإدارة عنك. سجل التحويلات بيفضل علشان الحسابات.")
    elif cmd in ("/stop", "/unsubscribe") and private:
        CB.stop(state, chat.id, cmd)
        await send(bot, chat.id, "تم إلغاء اشتراكك. تقدر ترجع في أي وقت بـ /start 👋")
    elif cmd == "/site":
        await send(bot, chat.id, f"🌐 {WEBSITE_URL or 'https://t.me/' + BOT_USERNAME}")
    elif cmd == "/report":
        await send_report(bot, chat.id, private)
    elif cmd in ("/mudarba", "/spec"):
        await send_spec(bot, chat.id, private)
    elif cmd in ("/stocks", "/ashom", "/menu"):
        await send(bot, chat.id, MENU_TEXT, markup=menu_keyboard(private, BOT_USERNAME))
    elif cmd in ("/fund", "/qima", "/fair") and not private:   # groups: the free card / list (2026-12-29)
        if arg:
            await send_fund(bot, chat.id, arg)
        else:
            await send_fair_list(bot, chat.id, "disc", None, state)
    elif cmd in ("/qaren", "/compare") and not private:
        await send_compare(bot, state, chat.id, None, arg)
    elif cmd in ("/trend", "/top") and not private:
        await send_trending(bot, state, chat.id)
    elif cmd in ("/a", "/tahlil") and arg:
        from .symbols import resolve
        sym, exact = resolve(arg)
        if sym:
            await show_stock(bot, chat.id, sym, private, fuzzy=not exact, asker=user.id if user else None)
    elif cmd == "/myid":
        await send(bot, chat.id, f"User ID: <code>{user.id if user else '-'}</code>\nChat ID: <code>{chat.id}</code>")
    elif not admin:
        return
    elif private and await CB.admin(bot, state, user.id, chat.id, cmd, arg, send, BOT_USERNAME, msg.message_id):
        return
    elif private and cmd in ("/ws", "/fact", "/facts", "/wspreview") and await WS.admin(bot, state, user.id, cmd, arg, send, ADMIN_IDS):
        return
    elif cmd in ("/perms", "/permissions") and private:
        await send(bot, chat.id, await perms_text(bot, state))
    elif cmd == "/unknown" and private:
        await send(bot, chat.id, unknown_text(state))
    elif cmd in ("/refs", "/keys") and private:
        await send(bot, chat.id, M.stats_text(state))
    elif cmd in ("/leads", "/3omala") and private and user and user.id in ADMIN_IDS:
        if arg:
            await send(bot, chat.id, f"✅ اتضاف {LD.add(state, arg)} للبحث.")
        await leads_send(bot, state, chat.id, search=True)
    elif cmd == "/maingroup" and private:
        await maingroup_admin(bot, state, chat.id, "")
    elif cmd in ("/jard", "/audit") and private and admin:
        await send(bot, chat.id, CARE.report(state))
    elif cmd in ("/tahadistats", "/chstats") and private and admin:
        from . import challenge as CH
        await send(bot, chat.id, CH.admin_text(state))
    elif cmd in ("/groups", "/quietlist") and private:
        text_g, kb_g = await groups_panel(bot, state)
        await send(bot, chat.id, text_g, markup=kb_g)
    elif cmd in ("/vipgroup", "/vipset") and private:
        # pick the private group from the chat with the bot: nothing is typed inside the group
        cands = []
        for cid in dict.fromkeys(list(state["channels"]) + list(state.get("quiet", [])) + [M.R(state)["vip_chat"]]):
            if not cid or cid > 0:
                continue
            try:
                title = (await bot.get_chat(cid)).title or str(cid)
            except TelegramError:
                continue
            mark = "✅ " if cid == M.R(state)["vip_chat"] else ""
            cands.append([InlineKeyboardButton(f"{mark}{title}"[:60], callback_data=f"vg:{cid}")])
        await send(bot, chat.id, "👑 اختار الجروب الخاص (جروب ميكا) من هنا:" if cands
                   else "⚠️ البوت مش لاقي أي جروب هو فيه. ضيفه للجروب الخاص الأول وخليه أدمن.",
                   markup=InlineKeyboardMarkup(cands) if cands else None)
    elif cmd == "/prostats" and private:
        await send(bot, chat.id, PRO.stats_text(state))
    elif cmd == "/pronumber" and private:
        if arg and PC.wallets(arg):
            PRO.S(state)["numbers"] = " أو ".join(PC.wallets(arg))
            CRM.audit(state, msg.from_user.id, "pay_number")
        await send(bot, chat.id, ("⚠️ الرقم مش مظبوط، فما غيرتش حاجة. لازم يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.\n" if arg and not PC.wallets(arg) else "")
                                 + f"📱 رقم الدفع اللي بيظهر للناس: <code>{escape(PRO.numbers(state)) or 'مش متسجل'}</code>"
                                 "\nتغيّره كده: <code>/pronumber 010xxxxxxxx أو 010xxxxxxxx</code>")
    elif cmd == "/progive" and private:
        parts = arg.split()
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit() and 0 < int(parts[1]) <= 400:
            uid, days = int(parts[0]), int(parts[1])
            exp = PRO.extend(state, uid, days, "gift:admin")
            await send(bot, uid, f"👑 اتفعلك <b>ميكا برو</b> لحد <b>{exp}</b>.\n\n{PRO.FEATURES}\n\n{PRO.DISCLAIMER}")
            await PRO.invite(bot, state, uid, exp, send)
            await send(bot, chat.id, f"✅ {uid} بقى برو لحد {exp}")
        else:
            await send(bot, chat.id, "اكتب كده: <code>/progive 123456789 30</code> (رقم الشخص وعدد الأيام)")
    elif cmd in ("/stats", "/insights", "/panel"):
        await send(bot, chat.id, F.insights(state), markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("🔄 تحديث", callback_data="ins")]]))
    elif cmd == "/emails" and private:
        # Admin only: the opt-in list as a CSV file, in this private chat only
        n = EM.count(state)
        if not n:
            await send(bot, chat.id, "📧 لسه محدش سجل إيميله. الزرار في قايمة البوت: «📧 استلم التقرير على الإيميل».")
            return
        name = f"machiavelli_emails_{datetime.now(ZoneInfo(TIMEZONE)).strftime('%Y-%m-%d')}.csv"
        await bot.send_document(chat.id, InputFile(EM.export_csv(state), filename=name),
                                caption=f"📧 {n} مشترك وافقوا يستلموا على الإيميل.\n"
                                        "دي بيانات شخصية: ما تنشرهاش ولا تديها لحد، وابعتلهم بس اللي وافقوا عليه.")
    elif cmd == "/broadcast":
        if not arg and msg.reply_to_message:
            arg = msg.reply_to_message.text_html or msg.reply_to_message.caption_html or ""
        if not arg:
            await send(bot, chat.id, "اكتب: /broadcast الرسالة")
            return
        sent, failed = await broadcast(bot, state, arg)
        await send(bot, chat.id, f"✅ اتبعت: {sent} · ❌ فشل: {failed}")
    elif cmd in ("/khabar", "/ifsah") and private:
        # Owner relays an official EGX disclosure / news he saw: posted in the groups in the news format
        if not arg and msg.reply_to_message:
            arg = msg.reply_to_message.text_html or msg.reply_to_message.caption_html or ""
        if not arg:
            await send(bot, chat.id, "اكتب: /khabar نص الخبر أو الإفصاح\n(أو اعمل Reply على رسالة فيها الخبر واكتب /khabar)")
            return
        from .symbols import find_mention
        text = ("🗞 <b>إفصاح / خبر رسمي</b>\n\n" + arg
                + "\n\n<i>منقول من إفصاحات البورصة المصرية. مش توصية شراء أو بيع.</i>")
        m = find_mention(arg)
        kb = symbols_keyboard([m[0]], False, BOT_USERNAME) if m else None
        n = 0
        for cid in await groups_only(bot, state):
            if await send(bot, cid, text, markup=kb):
                n += 1
            await asyncio.sleep(SEND_DELAY)
        await send(bot, chat.id, f"✅ الخبر نزل في {n} جروب")
    elif cmd == "/aikey" and private:
        # Owner sets the free Gemini key from the phone (GitHub secrets are hard there); kept encrypted in state
        from . import ai
        k = arg.strip()
        if msg.message_id:
            try:
                await bot.delete_message(chat.id, msg.message_id)   # don't leave the key in the chat
            except TelegramError:
                pass
        if k.lower() in ("off", "delete", "مسح"):
            state.pop("aikey", None)
            await send(bot, chat.id, "🗑 مفتاح الذكاء الاصطناعي اتمسح.")
        elif k.lower() in ("gpt off", "chatgpt off"):
            state.pop("openaikey", None)
            ai.OPENAI_STATE_KEY = ""
            await send(bot, chat.id, "🗑 مفتاح ChatGPT اتمسح.")
        elif k.startswith("sk-") and re.fullmatch(r"[A-Za-z0-9._\-]{20,300}", k):
            state["openaikey"] = k
            ai.OPENAI_STATE_KEY = k
            await send(bot, chat.id, "✅ مفتاح ChatGPT اتحفظ (متشفر) ورسالتك اتمسحت. 🍸 ميكا دلوقتي: "
                       + " ← ".join(ai.brains()) + " (لو رد واحد فيهم فيه رقم مش متأكد، بيجرب اللي بعده).")
        elif re.fullmatch(r"[A-Za-z0-9._\-]{20,200}", k):
            state["aikey"] = k
            ai.STATE_KEY = k
            await send(bot, chat.id, "✅ المفتاح اتحفظ (متشفر) ورسالتك اتمسحت. ميكا هيرد بالذكاء الاصطناعي على أي سؤال في الخاص.")
        else:
            await send(bot, chat.id, f"🧠 الذكاء الاصطناعي: {'شغال ✅ (' + ' ← '.join(ai.brains()) + ')' if ai.enabled() else 'مش شغال ❌'}\n"
                       "علشان تحط مفتاح Gemini أو ChatGPT: /aikey وبعدها المفتاح في نفس الرسالة "
                       "(مفتاح ChatGPT بيبدأ بـ sk-).")
    elif cmd == "/fbhook" and private:
        # Owner sets the private Zapier webhook that publishes on the Facebook page (kept encrypted in state)
        if arg.startswith("https://hooks.zapier.com/"):
            state.setdefault("fb", {})["hook"] = arg.strip()
            await send(bot, chat.id, "✅ صفحة الفيسبوك اتربطت. الأخبار هتنزل عليها لوحدها طول اليوم.")
        else:
            fb = state.get("fb", {})
            await send(bot, chat.id, f"📘 الفيسبوك: {'مربوط ✅' if fb.get('hook') else 'مش مربوط ❌'}"
                       f" · نزل النهارده {fb.get('count', 0) if fb.get('date') == datetime.now(ZoneInfo(TIMEZONE)).strftime('%Y-%m-%d') else 0} بوست"
                       f" · الإجمالي {fb.get('posted', 0)}")
    elif cmd == "/deep" and private:
        await send(bot, chat.id, "⏳ بحضّر التحليل العميق لأكتر الأسهم المطلوبة وبراجع الأرقام...")
        await send(bot, chat.id, await post_deep(bot, state))
    elif cmd == "/pre" and private:
        await send(bot, chat.id, "⏳ بدرس السوق سهم سهم وبراجع الأرقام من مصدرين... (معاينة ليك بس)")
        hm = datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M")
        res = await asyncio.to_thread(PM.build, state.get("pre", {}), None, None, "09:58" <= hm < "15:00")
        if not res["ok"]:
            await send(bot, chat.id, f"⚠️ التقرير مش جاهز: {escape(res['why'])}")
        for i, part in enumerate(res.get("parts", [])):
            last = i == len(res["parts"]) - 1
            await send(bot, chat.id, part, markup=symbols_keyboard(res["syms"], True, BOT_USERNAME) if last else None)
    elif cmd == "/sendnow":
        today = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
        await send(bot, chat.id, await daily_report(bot, state, today)
                   or "⏳ أسعار الإقفال الرسمية للنهارده لسه ما نزلتش. هبعته أول ما تنزل.")
    elif cmd == "/invite":
        if private:
            await send(bot, chat.id, "📢 اكتب <code>/invite</code> جوه <b>القناة أو الجروب نفسه</b> (كأنك بتنشر بوست)، "
                                     "مش هنا في الخاص.\nوالبوت لازم يكون أدمن هناك.")
        else:
            await post_intro(bot, state, chat.id)
    elif cmd == "/announce" and private:
        # Keep the admin's formatting and line breaks, and escape stray < > &
        parts = (msg.text_html or "").split(None, 1)
        arg = parts[1].strip() if len(parts) > 1 else ""
        if not arg and msg.reply_to_message:
            arg = msg.reply_to_message.text_html or msg.reply_to_message.caption_html or ""
        if arg:
            # Custom announcement: pinned (with notification) in every group/channel + DM to subscribers
            await send(bot, chat.id, f"⏳ بنشر الإعلان في {len(state['channels'])} جروب/قناة "
                                     f"وببعته لـ {len(state['subscribers'])} مشترك...")
            done = 0
            for cid in list(state["channels"]):
                try:
                    await post_announcement(bot, cid, arg)
                    done += 1
                except Forbidden:
                    state["channels"].remove(cid)
                except TelegramError as e:
                    log.warning("announce to %s failed: %s", cid, e)
            sent, failed = await broadcast(bot, state, arg)
            await send(bot, chat.id, f"📣 الإعلان اتثبت في {done} جروب/قناة\n"
                                     f"✉️ اتبعت في الخاص: {sent} ✅ · {failed} ❌")
            return
        # No text: re-post the bot's introduction in every group/channel it knows
        done = 0
        for cid in list(state["channels"]):
            try:
                await post_intro(bot, state, cid)
                done += 1
            except TelegramError as e:
                log.warning("announce to %s failed: %s", cid, e)
        await send(bot, chat.id, f"📣 اتنشر التعريف في {done} جروب/قناة"
                   if done else "لسه ما أعرفش أي جروب أو قناة. ضيفني فيها كأدمن الأول.")


def subscribe_post() -> tuple[str, InlineKeyboardMarkup]:
    text = (
        f"<b>♟️ أنا {BOT_NAME}</b>\n\n"
        "أنا بوت متخصص في البورصة المصرية، وكل يوم تداول هبعتلك في الخاص:\n"
        "📊 ملخص السوق وحركة مؤشر EGX30\n"
        "🚀 أعلى 5 أسهم ارتفاعًا\n"
        "📉 أكتر 5 أسهم انخفاضًا\n"
        "📰 كل جديد أول بأول\n\n"
        + (f"🌐 موقعنا: {WEBSITE_URL}\n\n" if WEBSITE_URL else "")
        + "الاشتراك مجاني 🎁 اضغط «اشترك» وبعدين Start 👇"
    )
    rows = [[InlineKeyboardButton("✅ اشترك في التقرير اليومي", url=f"https://t.me/{BOT_USERNAME}?start=channel")]]
    if WEBSITE_URL:
        rows.append([InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)])
    return text, InlineKeyboardMarkup(rows)


NEWS_WORDS = {"اخبار", "الاخبار", "خبر", "الخبر", "اخبار السوق", "news"}
NEWS_FILLER = {"اي", "ايه", "في", "فيه", "عن", "بتاع", "بتاعت", "اخر", "الجديد", "جديد", "النهارده", "انهارده",
               "يا", "ميكا", "هات", "عاوز", "عايز", "ابعت", "ابعتلي", "قولي", "شوف", "السوق", "البورصه", "سهم", "شركه"}


def news_ask(text: str) -> tuple[bool, str | None]:
    """«اي الاخبار» / «أخبار COMI» → (True, symbol or None). «اخبارك» (how are you) is not a news ask."""
    words = [w for w in re.sub(r"[^\w\s]", " ", norm(text)).split()]
    if not words or len(words) > 7 or not any(w in NEWS_WORDS for w in words):
        return False, None
    rest = " ".join(w for w in words if w not in NEWS_WORDS and w not in NEWS_FILLER)
    if not rest:
        return True, None
    sym, exact = resolve(rest)
    return (True, sym) if sym and exact else (False, None)


# private shortcuts: what people type instead of pressing a menu button (whole phrases, short messages)
ACTIONS = [
    ("report", ["السوق عامل ايه", "السوق النهارده", "السوق انهارده", "حال السوق النهارده", "الاسهم الطالعه",
                "الاسهم النازله", "اكتر سهم طالع", "اكتر الاسهم طالعه", "اكتر سهم نازل", "مين طالع", "مين نازل",
                "الطالع والنازل", "egx30 عامل ايه", "المؤشر عامل ايه", "مؤشر البورصه", "البورصه عامله ايه",
                "التقرير", "تقرير النهارده", "تقرير السوق", "الماركت", "ايه الاحوال", "الاحوال ايه", "ايه الجديد",
                "في جديد", "فيه جديد", "اخر الاخبار في السوق", "egx30", "egx 30", "المؤشر", "مؤشر egx30",
                "المؤشر الرئيسي", "ايجي اكس 30", "اي جي اكس 30"]),
    ("spec", ["رادار المضاربه", "اسهم المضاربه", "اسهم مضاربه", "المضاربه النهارده"]),
    ("key", ["المفتاح", "مفتاح ميكا", "ازاي ادعو صحابي", "ادعو صحابي", "لينك الدعوه", "اللينك بتاعي",
             "الجروب الخاص", "ادخل الجروب الخاص", "14 يوم", "vip", "الفي اي بي"]),
    ("help", ["ساعدني", "مساعده", "help", "الاوامر", "كل الاوامر", "بتعمل ايه", "تعرف تعمل ايه", "start"]),
    ("menu", ["menu", "المنيو", "كل الاسهم", "قايمه الاسهم", "الاسهم كلها"]),
    ("glossary", ["شرح المؤشرات", "المؤشرات الفنيه"]),
    ("watch", ["قايمه المتابعه", "الاسهم اللي بتابعها", "المتابعه بتاعتي"]),
    ("portfolio", ["محفظتي", "المحفظه بتاعتي", "محفظتي عامله ايه"]),
    ("alerts", ["تنبيهاتي", "التنبيهات بتاعتي"]),
]


MARKET_WORDS = {"سوق", "السوق", "البورصه", "بورصه", "المؤشر", "مؤشر", "egx30", "egx", "الماركت", "الشاشه"}
STATE_WORDS = {"ماله", "مالو", "مالها", "عامل", "عامله", "ايه", "اخباره", "اخبارها", "حاله", "حال", "وضع", "وضعه",
               "رايح", "رايحه", "نازل", "نازله", "طالع", "طالعه", "واقع", "واقعه", "ليه", "النهارده", "دلوقتي",
               "اليومين", "الايام", "احمر", "اخضر", "هادي", "متوتر", "خربان", "بايظ", "مقلوب"}


def action_ask(text: str) -> str | None:
    """A short private message that is really a button («السوق عامل ايه», «ساعدني») → the button's action."""
    t = " ".join(re.sub(r"[^\w\s]", " ", norm(text)).split())
    t = re.sub(r"\b(يا )?ميكا\b", " ", t)
    t = " ".join(t.split())
    if not t or len(t.split()) > 6:
        return None
    padded = f" {t} "
    # «سوق مالو الايام دي», «البورصه عامله ايه», «المؤشر واقع ليه» → today's market, not a lesson
    from .engage import colloq
    cw = set(colloq(t).split())
    mw = {colloq(w) for w in MARKET_WORDS}
    sw = {colloq(w) for w in STATE_WORDS}
    if (cw & mw) and (cw & sw) and not (cw & {"يعني", "معني", "اتعلم", "اشرح"}):
        sym, exact = resolve(t)
        if not (sym and exact):
            return "report"
    for act, phrases in ACTIONS:
        if any(f" {norm(p)} " in padded for p in phrases):
            if act != "report":  # «السوق عامل ايه» is never a stock, but «COMI عامل ايه» must stay the stock card
                return act
            sym, exact = resolve(t)
            return None if sym and exact else act
    return None


def fund_pro(state: dict, uid) -> bool:
    return bool(uid) and (PRO.is_pro(state, uid) or uid in (ADMIN_IDS | set(state.get("admins", []))))


async def send_fund(bot: Bot, chat_id: int, arg: str, uid: int | None = None, state: dict | None = None) -> None:
    """📊 Fundamentals + fair-value range (owner's format, 2026-12-20): TradingView + Yahoo must agree, else omitted.
    👑 Pro (in private only): every valuation method, quality ratios, warnings, rank among the 180 biggest."""
    from . import fundcard as FC
    state = state if state is not None else STATE
    sym, _ = resolve(arg or "")
    if not sym:
        await send(bot, chat_id, "اكتب كود السهم أو اسمه، مثلًا: <code>/fund ETEL</code> أو «أساسيات جهينة»",
                   markup=InlineKeyboardMarkup([[InlineKeyboardButton("📊 السعر العادل لأكبر 180 سهم", callback_data="fl:disc")]]))
        return
    pro = chat_id > 0 and fund_pro(state, uid)
    text, why = await asyncio.to_thread(FC.build, sym, pro, state.get("fair"))
    if not text:
        text = f"📊 مش هقدر أطلع أساسيات {escape(sym)} دلوقتي: {escape(why.rstrip('.'))}.\nمش بنكتب رقم إلا لو المصدرين متفقين."
    await send(bot, chat_id, text, markup=InlineKeyboardMarkup(
        [[InlineKeyboardButton("🔍 تحليل السهم", callback_data=f"a:{sym}"),
          InlineKeyboardButton("📰 أخباره", callback_data=f"n:{sym}")],
         [InlineKeyboardButton("📊 السعر العادل لأكبر 180 سهم", callback_data="fl:disc")]]))


async def send_compare(bot: Bot, state: dict, chat_id: int, uid: int | None, arg: str) -> None:
    """⚖️ قارن ميكا: 2 stocks free, up to 4 for Pro; same two-source checks as the fundamentals card."""
    from . import compare as CMP, fundcard as FC
    pro = chat_id > 0 and fund_pro(state, uid)
    syms = CMP.split_syms(arg or "", resolve)
    if len(syms) < 2:
        miss = CMP.unknown_words(arg or "", resolve, syms) if (arg or "").strip() else []
        if syms or miss:   # tell exactly what was (and wasn't) understood instead of the bare help
            got = f"فهمت {escape(syms[0])} بس. " if syms else ""
            why = (f"مش لاقي سهم باسم «{escape(' '.join(miss[:3]))}». " if miss
                   else "المقارنة محتاجة سهم تاني جنبه. ")
            await send(bot, chat_id, f"⚖️ {got}{why}اكتب الكود أو اسم الشركة، مثلًا: "
                                     f"<code>قارن {escape(syms[0]) if syms else 'COMI'} ETEL</code>" + CMP.FOOT)
        else:
            await send(bot, chat_id, CMP.HELP)
        return
    cap = CMP.PRO_N if pro else CMP.FREE_N
    extra = ""
    if len(syms) > cap:
        extra = (f"\n\n👑 قارنت أول {cap}. في ميكا برو تقدر تقارن لحد {CMP.PRO_N} أسهم (/pro)" if not pro
                 else f"\n\nقارنت أول {cap} بس.")
        syms = syms[:cap]
    res = await asyncio.gather(*(asyncio.to_thread(FC.compute, s) for s in syms))
    ds = [d for d, _ in res if d]
    bad = [s for s, (d, _) in zip(syms, res) if not d]
    if len(ds) < 2:
        await send(bot, chat_id, f"⚖️ مش هقدر أقارن دلوقتي: المصدرين مش متفقين على أرقام {escape(' و '.join(bad))}، "
                                 "ومش بنكتب رقم من مصدر واحد. جرّب كمان شوية أو سهم تاني." + CMP.FOOT)
        return
    note = f"\n\nمش داخل في المقارنة: {escape(' '.join(bad))} (المصدرين مش متفقين)." if bad else ""
    await send(bot, chat_id, CMP.text(ds, pro) + note + extra,
               markup=symbols_keyboard([d["sym"] for d in ds], chat_id > 0, BOT_USERNAME))


async def send_trending(bot: Bot, state: dict, chat_id: int) -> None:
    from . import compare as CMP
    now = datetime.now(ZoneInfo(TIMEZONE))
    rows = CMP.trending(state, now.strftime("%Y-%m-%d"), (now - PRO_TD(days=1)).strftime("%Y-%m-%d"))
    await send(bot, chat_id, CMP.trending_text(rows),
               markup=symbols_keyboard([s for s, _ in rows[:6]], chat_id > 0, BOT_USERNAME) if rows else None)


async def pro_fair_watch(bot: Bot, state: dict, now) -> None:
    """🎯 Pro: once a day after the 180 list is done for today's close, your watched/held stocks vs the fair range."""
    from . import compare as CMP
    st, p = state.get("fair") or {}, PRO.S(state)
    today, hm = now.strftime("%Y-%m-%d"), now.strftime("%H:%M")
    if (p.get("fairdm") == today or not st.get("done") or st.get("day") != today or st.get("date") != today
            or not ("16:30" <= hm <= "21:30")):
        return
    p["fairdm"] = today
    n = 0
    for uid in PRO.pro_ids(state):
        text = CMP.fair_watch_text(state, uid)
        if text:
            await send(bot, uid, text)
            n += 1
            await asyncio.sleep(0.05)
    log.info("pro fair watch sent to %d", n)


async def send_fair_list(bot: Bot, chat_id: int, kind: str, uid: int | None, state: dict | None = None) -> None:
    from . import fundcard as FC
    state = state if state is not None else STATE
    pro = chat_id > 0 and fund_pro(state, uid)
    if kind not in FC.KINDS:
        kind = "disc"
    if kind != "disc" and not pro:
        await send(bot, chat_id, "👑 الترتيب ده لمشتركين <b>ميكا برو</b>: أقل مكرر، أعلى توزيعات، أكبر نمو ربح، "
                   "والأسهم اللي سعرها فوق أعلى تقدير. التفاصيل: /pro\n\nالقايمة المجانية: أول 5 أسهم بالفرق بين السعر والتقدير.",
                   markup=InlineKeyboardMarkup([[InlineKeyboardButton("📊 القايمة المجانية", callback_data="fl:disc"),
                                                 InlineKeyboardButton("👑 ميكا برو", callback_data="pro")]]))
        return
    rows = [[InlineKeyboardButton(("✅ " if k == kind else "") + v, callback_data=f"fl:{k}")]
            for k, v in FC.KINDS.items()] if chat_id > 0 else []
    await send(bot, chat_id, FC.list_text(state.get("fair", {}), kind, pro),
               markup=InlineKeyboardMarkup(rows) if rows else None)


FAIR_BUSY = False


async def fair_job(state: dict, now) -> None:
    """📋 Fair value for the 180 biggest stocks: computed after the close (from 16:30 on session days, or at once if the
    list is empty and the session isn't running), each stock checked with TradingView + Yahoo. Runs in the background."""
    global FAIR_BUSY
    from . import fundcard as FC
    st = state.setdefault("fair", {})
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    in_session = now.weekday() in TRADING_DAYS and "09:55" <= hm < "16:30"
    if FAIR_BUSY or in_session:
        return
    if not st.get("todo") and ((not st.get("rows") and st.get("day") != today)
                               or (now.weekday() in TRADING_DAYS and hm >= "16:30" and st.get("day") != today)):
        await asyncio.to_thread(FC.start_batch, st, today)
    if not st.get("todo"):
        return

    async def run():
        global FAIR_BUSY
        try:
            while st.get("todo"):
                if datetime.now(ZoneInfo(TIMEZONE)).weekday() in TRADING_DAYS and \
                        "09:55" <= datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M") < "16:30":
                    break
                sym = st["todo"][0]
                tvs = await asyncio.to_thread(FC.scan_all)
                d, _ = await asyncio.to_thread(FC.compute, sym, next((r for r in tvs if r.get("name") == sym), None))
                st["todo"].pop(0)        # state is only changed here, on the event loop (never from a thread)
                st["checked"] = st.get("checked", 0) + 1
                if d and d.get("fair"):
                    st.setdefault("rows", {})[sym] = FC.row_of(d)
                else:
                    st.setdefault("rows", {}).pop(sym, None)
                await asyncio.sleep(0.8)
            if not st.get("todo"):
                dates = [r["date"] for r in st.get("rows", {}).values()]
                st["date"] = max(set(dates), key=dates.count) if dates else None
                st["done"] = True
                log.info("fair list: %d of %d stocks confirmed", len(st.get("rows", {})), st.get("checked", 0))
        except Exception:
            log.exception("fair list failed")
        finally:
            FAIR_BUSY = False
    FAIR_BUSY = True   # set before the task starts, so the next minute's call can't start a second one
    background(run())


async def send_stock_news(bot: Bot, chat_id: int, sym: str, reply_to: int | None = None) -> None:
    from . import news as N
    cut = time.time() - 14 * 86400
    items = [x for x in await asyncio.to_thread(N.fetch, sym) if x.get("published", 0) >= cut]
    if items:
        text = (f"📰 <b>آخر أخبار {escape(sym if len(sym) <= 6 else display_name(sym))}</b> (آخر أسبوعين)\n\n"
                + "\n\n".join(N.item_text(x) for x in items[:6])
                + "\n\n<i>أخبار منقولة من مصادرها. مش توصية شراء أو بيع.</i>")
    else:
        text = "📰 مفيش أخبار عن السهم ده في آخر أسبوعين على مصادرنا."
    await send(bot, chat_id, text, reply_to=reply_to, markup=InlineKeyboardMarkup(
        [[InlineKeyboardButton("🔍 تحليل السهم", callback_data=f"a:{sym}"),
          InlineKeyboardButton("📋 كل الأسهم", callback_data="m")]]))


async def chat_reply(bot: Bot, msg) -> None:
    """Auto-reply to free text: always in private; in groups only for questions it knows,
    replies to the bot, or mentions of the bot."""
    private = msg.chat.type == "private"
    to_bot = bool(msg.reply_to_message and msg.reply_to_message.from_user
                  and msg.reply_to_message.from_user.username == BOT_USERNAME)
    mentioned = f"@{BOT_USERNAME}".lower() in msg.text.lower()
    if private and msg.from_user:
        if msg.chat.id not in STATE["subscribers"] and msg.chat.id not in STATE.get("stopped", []):
            STATE["subscribers"].append(msg.chat.id)
        if EM.waiting(STATE, msg.from_user.id) and ("@" in msg.text or msg.text.strip().lower() in EM.CANCEL):
            # they pressed "agree" and typed their email (anything else is handled as usual)
            reply, done = EM.take(STATE, msg.from_user.id, msg.text, msg.from_user.full_name)
            await send(bot, msg.chat.id, reply, markup=menu_keyboard(True, BOT_USERNAME) if done else None)
            return
        u = F.user(STATE, msg.from_user.id, msg.from_user.first_name)
        if msg.chat.id == msg.from_user.id and await WS.text(bot, STATE, msg.from_user.id, msg.text, send, ADMIN_IDS):   # ♟️ ورشة السهم: «ليه نزل؟», «أقدر أصفي؟», follow-ups
            return
        if await personal_text(bot, STATE, msg, u):
            return
    if not (private or to_bot or mentioned) and "تحليل" not in msg.text:
        sym = group_mention(msg.text)
        if sym:
            await mention_reply(bot, msg, sym)
            return
    from . import calc as CALC, franco as FR
    raw = msg.text
    if mentioned:   # the @username must go BEFORE Franco: «Borsa» in it used to become «البورصه» (2026-12-29)
        raw = " ".join(re.sub(rf"@{re.escape(BOT_USERNAME)}", " ", raw, flags=re.I).split()) or raw
    txt = FR.to_arabic(raw)               # Franco («el borsa 3amla eh») → Arabic letters; anything else unchanged
    if private or to_bot or mentioned:
        calc = CALC.answer(txt.replace(f"@{BOT_USERNAME}", " "))
        if calc:
            await send(bot, msg.chat.id, calc, reply_to=None if private else msg.message_id)
            return
        is_news, nsym = news_ask(txt.replace(f"@{BOT_USERNAME}", " "))
        if is_news:
            reply_to = None if private else msg.message_id
            if nsym:
                await send_stock_news(bot, msg.chat.id, nsym, reply_to)
            else:
                from . import news as N
                items = await asyncio.to_thread(N.latest, 72)
                await send(bot, msg.chat.id, N.digest_text(items), reply_to=reply_to)
            return
    if (private or to_bot or mentioned) and CB.I.N.nameless_stock(CB.I.normalize(re.sub(rf"@{re.escape(BOT_USERNAME)}", " ", raw, flags=re.I) if BOT_USERNAME else raw)):
        await send(bot, msg.chat.id, WHICH_STOCK, reply_to=None if private else msg.message_id)     # «السهم بكام»: ask, never guess and never lecture
        return
    if private:
        act = action_ask(txt)
        u = F.user(STATE, msg.from_user.id, msg.from_user.first_name) if msg.from_user else None
        if act == "report":
            await send_report(bot, msg.chat.id, True)
            return
        if act == "spec":
            await send_spec(bot, msg.chat.id, True)
            return
        if act == "key" and msg.from_user:
            text, kb = M.key_text(STATE, BOT_USERNAME, msg.from_user.id)
            await send(bot, msg.chat.id, text, markup=kb)
            return
        if act == "help":
            await send(bot, msg.chat.id, F.HELP, markup=menu_keyboard(True, BOT_USERNAME))
            return
        if act == "menu":
            await send(bot, msg.chat.id, MENU_TEXT, markup=menu_keyboard(True, BOT_USERNAME))
            return
        if act == "glossary":
            await send(bot, msg.chat.id, F.GLOSSARY, markup=quick_menu())
            return
        if act == "watch" and u is not None:
            await send_watch(bot, msg.chat.id, u)
            return
        if act == "portfolio":
            await send_portfolio(bot, STATE, msg.chat.id)
            return
        if act == "alerts":
            await send_alerts(bot, STATE, msg.chat.id)
            return
    if not private and (to_bot or mentioned):   # «@bot السوق عامل ايه» / «@bot قارن …» / «@bot أساسيات …» (2026-12-29)
        t0 = " ".join(re.sub(rf"@{re.escape(BOT_USERNAME)}", " ", txt, flags=re.I).split())
        n0 = norm(t0)
        if n0.startswith(("قارن", "مقارنه")):
            await send_compare(bot, STATE, msg.chat.id, None, t0.split(None, 1)[1] if len(t0.split()) > 1 else "")
            return
        m0 = re.match(r"^(?:اساسيات|السعر العادل|القيمه العادله|سعر عادل)\s+(.+)$", n0)
        if m0 and resolve(m0.group(1))[0]:
            await send_fund(bot, msg.chat.id, m0.group(1))
            return
        act0 = action_ask(t0)
        if act0 == "report":
            await send_report(bot, msg.chat.id, False)
            return
        if act0 == "spec":
            await send_spec(bot, msg.chat.id, False, msg.message_id)
            return
    if mentioned:   # «@Machiavelli_Borsa_bot …» contains «hi»: the greeting list used to answer every mention
        txt = " ".join(re.sub(rf"@{re.escape(BOT_USERNAME)}", " ", txt, flags=re.I).split()) or txt
    reply = await asyncio.to_thread(auto_reply, txt, private or to_bot or mentioned)
    reply_to = None if private else msg.message_id
    if (private and msg.from_user and (reply == "H" or (reply or "").startswith("K:") and CB.I.ABOUT_PAYMENT.search(CB.I.normalize(msg.text)))
            and await CB.ticket_text(bot, STATE, msg.from_user.id, msg.text, send)):
        return          # someone with an open problem, adding to it; before the outside AI: a complaint is not sent there
    if reply == "SPEC":
        await send_spec(bot, msg.chat.id, private, reply_to)
    elif reply and reply.startswith(("A:", "A~:")):
        fuzzy = reply.startswith("A~:")
        await show_stock(bot, msg.chat.id, reply.split(":", 1)[1], private, reply_to, fuzzy=fuzzy,
                         asker=msg.from_user.id if msg.from_user else None)
    elif reply and reply.startswith("S:"):
        syms = reply[2:].split(",")
        await send(bot, msg.chat.id, "🤔 <b>تقصد أنهي سهم؟</b>", reply_to=reply_to,
                   markup=symbols_keyboard(syms, private, BOT_USERNAME))
    elif reply and reply.startswith("K:"):
        from .mika_kb import entry, tg_text
        title, body, _ = entry(int(reply[2:]))
        near_q = WS.guess(STATE, msg.from_user.id, msg.text, ADMIN_IDS) if private else []
        await send(bot, msg.chat.id, f"💡 <b>{escape(title)}</b>\n\n{escape(tg_text(body))}\n\n"
                   "<i>عندك سؤال تاني؟ اكتبه زي ما بتتكلم، أو اكتب اسم أي سهم.</i>", reply_to=reply_to,
                   markup=(InlineKeyboardMarkup([[InlineKeyboardButton("🤔 ولا تقصد: " + b[0].text, callback_data=b[0].callback_data)] for b in near_q[:2]] + list(help_keyboard().inline_keyboard)) if near_q else help_keyboard()) if private else None)
    elif reply == "H":
        asked = WS.guess(STATE, msg.from_user.id, msg.text, ADMIN_IDS) if private else []
        if asked:                            # ♟️ close to one of the workshop's questions: ask, don't guess
            await send(bot, msg.chat.id, "🤔 <b>تقصد واحدة من دي؟</b>\nدوس عليها، أو اكتبها بطريقة تانية.", reply_to=reply_to,
                       markup=InlineKeyboardMarkup(asked + [[InlineKeyboardButton("❓ كل الأوامر", callback_data="h"), InlineKeyboardButton("💬 المساعدة", callback_data="cm:home")]]))
            note_unknown(STATE, msg.text, True)
            return
        text = await ai_reply(msg) if private else None
        if text:
            await send(bot, msg.chat.id, f"🧠 {escape(text)}", reply_to=reply_to, markup=help_keyboard())
        else:
            from .mika_kb import KB, closest
            near = closest(txt) if private else []
            if private:
                note_unknown(STATE, msg.text, bool(near))
            if near:
                rows = [[InlineKeyboardButton(f"💡 {KB[i][1]}", callback_data=f"k:{i}")] for i in near]
                rows.append([InlineKeyboardButton("📊 السوق النهارده", callback_data="report"),
                             InlineKeyboardButton("❓ كل الأوامر", callback_data="h")])
                await send(bot, msg.chat.id, "🤔 <b>قصدك حاجة من دول؟</b>\nدوس على الموضوع، أو اكتب اسم أي سهم.",
                           reply_to=reply_to, markup=InlineKeyboardMarkup(rows))
            else:
                await send(bot, msg.chat.id, HELP_FALLBACK, reply_to=reply_to,
                           markup=help_keyboard() if private else None)
    elif reply:
        await send(bot, msg.chat.id, reply, reply_to=reply_to,
                   markup=menu_keyboard(private, BOT_USERNAME) if private else None)


def note_unknown(state: dict, text: str, near: bool) -> None:
    """Keep what members typed that the bot had no answer for (text only, no names), so the owner can see
    it with /unknown and we can add answers. Last 300, same text counted once."""
    log_ = state.setdefault("unknown", [])
    t = " ".join(text.split())[:200]
    for e in log_:
        if e["t"] == t:
            e["n"] = e.get("n", 1) + 1
            e["d"] = datetime.now(ZoneInfo(TIMEZONE)).date().isoformat()
            return
    log_.append({"t": t, "n": 1, "d": datetime.now(ZoneInfo(TIMEZONE)).date().isoformat(), "near": near})
    del log_[:-300]


def unknown_text(state: dict) -> str:
    items = state.get("unknown", [])
    if not items:
        return "📝 لسه مفيش رسايل البوت ما فهمهاش."
    top = sorted(items, key=lambda e: (e.get("n", 1), e.get("d", "")), reverse=True)[:40]
    lines = [f"{'🟡' if e.get('near') else '🔴'} {escape(e['t'])}" + (f" ×{e['n']}" if e.get("n", 1) > 1 else "")
             for e in top]
    return ("📝 <b>رسايل البوت ما لقاش ليها رد جاهز</b> (الأكتر تكرارًا الأول)\n"
            "🔴 مالقاش حاجة قريبة · 🟡 اقترح مواضيع\n\n" + "\n".join(lines)
            + "\n\n<i>ابعتها لـ Claude Code علشان يضيف ليها ردود.</i>")


def display_name(sym: str) -> str:
    from .symbols import display
    return display(sym)


async def ai_reply(msg) -> str | None:
    """🧠 Any other question in private → Mika (Claude), numbers only from confirmed data."""
    from . import ai
    uid = msg.from_user.id if msg.from_user else msg.chat.id
    ai.STATE_KEY = STATE.get("aikey", "")
    ai.OPENAI_STATE_KEY = STATE.get("openaikey", "")
    if not ai.enabled() or not ai.allowed(STATE, uid):
        return None
    from .symbols import resolve
    sym, _ = resolve(msg.text)
    data = await asyncio.to_thread(ai.stock_data, sym) if sym else ""
    try:
        await bot_typing(msg)
    except Exception:
        pass
    text = await ai.answer(msg.text, data)
    if text:
        ai.count(STATE, uid)
    return text


async def bot_typing(msg) -> None:
    from telegram.constants import ChatAction
    await msg.get_bot().send_chat_action(msg.chat.id, ChatAction.TYPING)


HELP_FALLBACK = ("♟️ <b>ملحقتش أفهم قصدك</b>، بس جرّب كده:\n\n"
                 "🔎 <b>اسم أي سهم زي ما بتنطقه:</b> «جهينة»، «فيوتشر كير»، «سيدي كرير»، أو كوده COMI\n"
                 "❓ <b>اسأل زي ما بتتكلم:</b> «يعني إيه وقف خسارة؟»، «إزاي أفتح حساب؟»، «يعني إيه توزيع كوبون؟»\n"
                 "⚖️ <b>قارن سهمين:</b> «قارن COMI و HRHO»\n"
                 "🔔 <b>نبهني:</b> «نبهني لو جهينة وصل 20»\n\n"
                 "أو دوس على زرار من تحت 👇")


def help_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("📊 السوق النهارده", callback_data="report"),
         InlineKeyboardButton("🎲 رادار المضاربة", callback_data="spec")],
        [InlineKeyboardButton("📰 آخر الأخبار", callback_data="news"),
         InlineKeyboardButton("📋 كل الأسهم", callback_data="m")],
        [InlineKeyboardButton("📊 تحليل الأسهم بالسعر العادل", callback_data="fl:disc")],
        [InlineKeyboardButton("⚖️ قارن سهمين", callback_data="cmp"),
         InlineKeyboardButton("🔥 الأكثر سؤالًا", callback_data="tr")],
        [InlineKeyboardButton("🔑 ادخل الجروب الخاص مجانًا", callback_data="key")],
        [InlineKeyboardButton("📚 شرح المؤشرات", callback_data="g"),
         InlineKeyboardButton("❓ كل الأوامر", callback_data="h")],
        [InlineKeyboardButton("⬅️ الرئيسية", callback_data="menu:home")],
    ])


MENTION_SEEN: dict = {}   # (chat, symbol) -> last reply time
MENTION_LAST: dict = {}   # chat -> last reply time
MENTION_SAME = 15 * 60    # same stock in the same group: at most once per 15 minutes
MENTION_GAP = 20          # any stock in the same group: at most once per 20 seconds


def quick_card(sym: str, hist) -> str | None:
    """Short card for a stock someone mentioned in a group; None if the price isn't confirmed."""
    from .analysis import score, trade_plan, verdict
    from .market import agrees, second_look
    from .symbols import display
    m = metrics(hist)
    if not hist.attrs.get("confirmed"):
        log.warning("quick card for %s skipped: price not confirmed", sym)
        return None
    sc = score(m)[0]
    stop, t1, _ = trade_plan(m)
    icon = "🟢" if m["chg"] > 0 else "🔴" if m["chg"] < 0 else "⚪"
    lines = [f"♟️ <b>{display(sym)} ({sym})</b>  🗓 {m['date']}",
             f"💵 <b>{px(m['last'])}</b> ج.م  {icon} {m['chg']:+.2f}%",
             f"⚖️ التقييم: <b>{verdict(sc)}</b> ({sc}/100)",
             f"🧱 دعم: {m['lo20']:,.2f} · مقاومة: {m['hi20']:,.2f}"]
    if sc >= 44:
        lines.append(f"🎯 هدف: {px(t1)} · 🛑 وقف خسارة: {px(stop)}")
    else:
        lines.append("⏳ الاتجاه ضعيف دلوقتي، الأفضل تستنى إشارة ارتداد")
    lines.append("<i>قراءة فنية آلية، مش توصية شراء أو بيع.</i>")
    return "\n".join(lines)


async def mention_reply(bot: Bot, msg, sym: str) -> None:
    """Someone talked about a stock in a group: reply with a short card (rate-limited)."""
    now, chat = time.monotonic(), msg.chat.id
    if now - MENTION_SEEN.get((chat, sym), -1e9) < MENTION_SAME or now - MENTION_LAST.get(chat, -1e9) < MENTION_GAP:
        return
    MENTION_SEEN[(chat, sym)] = MENTION_LAST[chat] = now
    if msg.from_user:
        INT.remember(STATE, msg.from_user.id, sym, datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d"))
    hist = await asyncio.to_thread(get_history, sym)
    if hist is None:
        return
    text = await asyncio.to_thread(quick_card, sym, hist)
    if not text:
        return
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("📊 التحليل الكامل بالرسم والأهداف",
                                                     url=f"https://t.me/{BOT_USERNAME}?start=a_{sym}")],
                               [InlineKeyboardButton("⚠️ شايف رقم غلط؟ بلّغ", callback_data="rp")]])
    await send(bot, chat, text, markup=kb, reply_to=msg.message_id)
    STATE.setdefault("hits", {})[sym] = STATE.get("hits", {}).get(sym, 0) + 1
    CALLS.record(STATE, sym, hist, datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d"))


def quick_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("⭐ متابعاتي", callback_data="wl"), InlineKeyboardButton("💼 محفظتي", callback_data="pf"),
         InlineKeyboardButton("🔔 تنبيهاتي", callback_data="als")],
        [InlineKeyboardButton("📋 كل الأسهم", callback_data="m")],
    ])


STATE: dict = {}  # the live state (set in run) for handlers that don't get it passed


def two_symbols(text: str) -> tuple[str, str] | None:
    """'COMI و CIEB' / 'طلعت مصطفى و بالم هيلز' / 'جهينة, ايديتا' -> two symbols."""
    import re as _re
    from .symbols import resolve
    parts = [p for p in _re.split(r"\s+و\s*|\s*،\s*|\s*,\s*|\s+vs\s+|\s+مع\s+|\s+ضد\s+", text.strip()) if p.strip()]
    if len(parts) < 2:
        parts = text.split()
    syms = [s for s in (resolve(p)[0] for p in parts) if s]
    return (syms[0], syms[1]) if len(syms) >= 2 and syms[0] != syms[1] else None


async def personal_command(bot: Bot, state: dict, msg, cmd: str, arg: str, u: dict) -> bool:
    cid = msg.chat.id
    menu = quick_menu()
    if cmd in ("/help", "/commands"):
        await send(bot, cid, F.HELP, markup=menu)
    elif cmd in ("/pro", "/vipro", "/bro"):
        text, kb = PRO.menu(state, msg.from_user.id)
        await send(bot, cid, text, markup=kb)
    elif cmd in ("/goldkey", "/goldpass") and msg.from_user.id in ADMIN_IDS:
        from . import goldpass as GPASS
        ga = state.setdefault("goldapp", {})
        if cmd == "/goldkey" and arg:
            ga["k"] = arg.split()[0]
            from . import goldhub
            goldhub.HUB["master"] = ga["k"]
            try:
                await msg.delete()   # the master key never stays in the chat
            except TelegramError:
                pass
        if not ga.get("k"):
            await send(bot, cid, "ابعتلي مفتاح برنامج الدهب الأساسي مرة واحدة كده: <code>/goldkey المفتاح</code>\n"
                                 "هحفظه متشفر وأمسح رسالتك، وبعدها أبعتلك كلمة سر أصحابك كل يوم الصبح.", markup=menu)
        else:
            await send(bot, cid, gold_code_text(ga["k"]), markup=menu)
    elif cmd == "/goldalerts" and msg.from_user.id in ADMIN_IDS:
        mem = state.setdefault("goldalert", {"on": True})
        if arg.lower() in ("off", "قفل", "stop"):
            mem["on"] = False
        elif arg.lower() in ("on", "شغل", "start"):
            mem["on"] = True
        rec = mem.get("record", {})
        await send(bot, cid, f"🔔 إشعارات الدهب: <b>{'شغالة' if mem.get('on', True) else 'مقفولة'}</b>\n"
                             f"النهارده اتبعت {mem.get('n', 0)} من {15} · صفقات متابعة دلوقتي: {len(mem.get('open', []))}\n"
                             f"سجل «فرصة نار»: هدف 2 {rec.get('t2', 0)} · هدف 1 ثم خروج على الدخول {rec.get('be', 0)} · "
                             f"وقف {rec.get('stop', 0)}\n\n"
                             "<code>/goldalerts off</code> للقفل · <code>/goldalerts on</code> للتشغيل", markup=menu)
    elif cmd in ("/galert", "/palert") and msg.from_user.id in ADMIN_IDS:
        await send(bot, cid, price_alert_cmd(state, msg.from_user.id, arg), markup=menu)
    elif cmd in ("/dahab", "/gold", "/xau"):
        await gold_desk(bot, state, msg.from_user.id, cid, "home!")
    elif cmd in ("/world", "/silver", "/btc", "/eth", "/crypto", "/us", "/worldnews", "/spx", "/nasdaq"):
        await pro_world(bot, state, msg.from_user.id, cid, cmd, arg)
    elif cmd in ("/tahadi", "/challenge"):
        await challenge_cmd(bot, state, msg.from_user, cid, arg)
    elif cmd in ("/qaren", "/compare"):
        await send_compare(bot, state, cid, msg.from_user.id, arg)
    elif cmd in ("/trend", "/top"):
        await send_trending(bot, state, cid)
    elif cmd in ("/fund", "/qima"):
        await send_fund(bot, cid, arg, msg.from_user.id, state)
    elif cmd in ("/fair", "/fairlist"):
        await send_fair_list(bot, cid, "disc", msg.from_user.id, state)
    elif cmd == "/deep" and (arg or msg.from_user.id not in (ADMIN_IDS | set(state["admins"]))):
        await pro_deep(bot, state, msg.from_user.id, cid, arg)
    elif cmd == "/learn":
        await send(bot, cid, F.GLOSSARY, markup=menu)
    elif cmd == "/profile":
        text, kb = F.profile_question(u)
        await send(bot, cid, text, markup=kb)
    elif cmd == "/watch":
        from .symbols import resolve
        if arg and resolve(arg)[0]:
            await send(bot, cid, watch_toggle(state, u, resolve(arg)[0]), markup=menu)
        else:
            await send_watch(bot, cid, u)
    elif cmd in ("/portfolio", "/pf"):
        await send_portfolio(bot, state, cid)
    elif cmd == "/alerts":
        await send_alerts(bot, state, cid)
    elif cmd == "/alert":
        p = P.parse_alert(arg)
        await send(bot, cid, await asyncio.to_thread(P.add_alert, state, cid, *p) if p
                   else "اكتب كده: <code>/alert COMI 90</code>", markup=menu)
    elif cmd == "/buy":
        p = P.parse_buy(arg)
        await send(bot, cid, P.buy(state, cid, *p) if p else "اكتب كده: <code>/buy COMI 100 85</code>\n(الكود، الكمية، سعر الشرا)", markup=menu)
    elif cmd == "/sell":
        p = P.parse_sell(arg)
        await send(bot, cid, P.sell(state, cid, *p) if p else "اكتب كده: <code>/sell COMI</code>", markup=menu)
    elif cmd == "/compare":
        syms = two_symbols(arg)
        if syms:
            await send(bot, cid, await asyncio.to_thread(F.compare, *syms), markup=menu)
        else:
            await send(bot, cid, "اكتب كده: <code>قارن COMI و CIEB</code>", markup=menu)
    else:
        return False
    return True


async def personal_text(bot: Bot, state: dict, msg, u: dict) -> bool:
    """Natural-language personal requests in private chat."""
    t, cid = msg.text.strip(), msg.chat.id
    menu = quick_menu()
    from . import gold as GOLD
    if GOLD.is_ask(t):
        await gold_desk(bot, state, msg.from_user.id, cid, "home!")
        return True
    if t.startswith(("قارن", "مقارنة", "مقارنه")) and len(t.split()) <= 14:
        await send_compare(bot, state, cid, msg.from_user.id, t.split(None, 1)[1] if len(t.split()) > 1 else "")
        return True
    if t.strip(" ؟?") in ("الأكثر سؤالا", "الاكثر سؤالا", "الأكثر سؤالًا", "التريند", "ترند", "الناس بتسأل على ايه"):
        await send_trending(bot, state, cid)
        return True
    m_d = re.match(r"^/?(?:مبارزه|مبارزة|مبارزات|duel|نافس)(?:\s+(\d+))?(?:\s+(.+))?$", t, re.I)
    if m_d and len(t.split()) <= 6:
        await duel_text(bot, state, msg.from_user, cid, m_d.group(1), (m_d.group(2) or "").strip())
        return True
    m_n = re.match(r"^(?:اسمي|إسمي|اسمى)\s+(?:في الصورة|ف الصورة|في التحدي)?\s*(.+)$", t)
    if m_n and len(t.split()) <= 7:   # 🖼 the name written on the challenge picture
        from . import challenge as CH
        raw = re.match(r"^\s*\S+\s+(?:في الصورة|ف الصورة|في التحدي|في الصوره|ف الصوره)?\s*(.+)$", msg.text or "")
        adm = msg.from_user.id in ADMIN_IDS or msg.from_user.id in state["admins"]
        nm = CH.clean_name(raw.group(1) if raw else m_n.group(1), not adm)   # the member's own spelling (ة, أ…)
        if len(nm) < 2:
            await send(bot, cid, "اكتب اسمك الحقيقي بالحروف، مثلًا: <code>اسمي أحمد محمود</code>\n"
                       "(أسماء البوت أو الإدارة مينفعش تتكتب على الصورة)")
        elif str(msg.from_user.id) not in CH_players(state):
            CH.S(state).setdefault("names", {})[str(msg.from_user.id)] = nm
            await send(bot, cid, f"✅ حفظت اسمك: <b>{escape(nm)}</b>\nهيطلع على صورتك أول ما تدخل تحدي ميكا.\n\n"
                       "ادخل دلوقتي: ابعت <code>تحدي</code> وبعدها 5 أسهم، مثلًا:\n<code>تحدي COMI ETEL SWDY TMGH FWRY</code>",
                       markup=challenge_kb())
        else:
            CH.S(state)["players"][str(msg.from_user.id)]["card_name"] = nm
            await send(bot, cid, f"✅ تمام، اسمك على صورة التحدي بقى: <b>{escape(nm)}</b>",
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton("🖼 اعمل الصورة دلوقتي", callback_data="ch:img")]]))
        return True
    if t.startswith(("تحدي", "التحدي")) and len(t.split()) <= 12:
        await challenge_cmd(bot, state, msg.from_user, cid, t.split(None, 1)[1] if len(t.split()) > 1 else "")
        return True
    m_f = re.match(r"^(?:ال)?(?:اساسيات|أساسيات|السعر العادل|القيمه العادله|القيمة العادلة|قيمه عادله|قيمة عادلة|مكرر ربحيه|مكرر ربحية)\s+(?:سهم\s+)?(.+)$", t)
    if m_f and resolve(m_f.group(1))[0]:
        await send_fund(bot, cid, m_f.group(1), msg.from_user.id, state)
        return True
    if t.strip(" ؟?") in ("السعر العادل", "القيمة العادلة", "القيمه العادله", "اساسيات", "أساسيات", "تحليل بالسعر العادل"):
        await send_fair_list(bot, cid, "disc", msg.from_user.id, state)
        return True
    if re.match(r"^(تنبيه|نبه|نبهنى|ابعتلي لو)\s", t) and re.search(r"\d", t):   # «تنبيه COMI 130» = «نبهني COMI 130»
        t = "نبهني " + t.split(None, 1)[1]
    if not t.startswith(("نبهني", "نبّهني", "ذكرني", "اشتريت", "شريت", "بعت", "/")):
        from . import worldask as WA   # «بيتكوين», «تحليل الدهب», «اسهم امريكا» → the real tools, not «البورصة بس»
        r = WA.route(t)
        if r:
            kind, what, arg = r
            if kind == "gold":
                await gold_desk(bot, state, msg.from_user.id, cid, what)
            else:
                await pro_world(bot, state, msg.from_user.id, cid, what, arg)
            return True
    if t.startswith(("نبهني", "نبّهني", "ذكرني")):
        p = P.parse_alert(t)
        await send(bot, cid, await asyncio.to_thread(P.add_alert, state, cid, *p) if p
                   else "اكتب الكود والسعر، مثلًا: <code>نبهني COMI 90</code>", markup=menu)
    elif t.startswith(("اشتريت", "شريت")):
        p = P.parse_buy(t)
        if not p:
            from . import calc as CALC
            c = CALC.answer(t)       # «اشتريت 100 ب 10 و 50 ب 8» / «اشتريت ب 10 والسعر 12» → the calculator
            if c:
                await send(bot, cid, c, markup=menu)
                return True
        await send(bot, cid, P.buy(state, cid, *p) if p
                   else "اكتب كده: <code>اشتريت 100 COMI ب 85</code>\n"
                        "ولو عاوز تحسب متوسطك: <code>اشتريت 100 ب 10 و 50 ب 8</code>", markup=menu)
    elif t.startswith(("بعت", "بيعت")):
        p = P.parse_sell(t)
        await send(bot, cid, P.sell(state, cid, *p) if p else "اكتب كده: <code>بعت COMI</code>", markup=menu)
    elif t.startswith("قارن"):
        syms = two_symbols(t[4:])
        await send(bot, cid, await asyncio.to_thread(F.compare, *syms) if syms
                   else "اكتب كده: <code>قارن COMI و CIEB</code> أو <code>قارن طلعت مصطفى و بالم هيلز</code>", markup=menu)
    elif t.startswith("تابع"):
        sym = resolve(t[4:])[0]
        await send(bot, cid, watch_toggle(state, u, sym) if sym else "اكتب كده: <code>تابع COMI</code> أو <code>تابع جهينة</code>", markup=menu)
    elif t in ("محفظتي", "المحفظة", "محفظه"):
        await send_portfolio(bot, state, cid)
    elif t in ("تنبيهاتي", "التنبيهات"):
        await send_alerts(bot, state, cid)
    elif t in ("متابعاتي", "أسهمي", "اسهمي", "المتابعة"):
        await send_watch(bot, cid, u)
    elif t in ("مساعدة", "الأوامر", "الاوامر", "help"):
        await send(bot, cid, F.HELP, markup=menu)
    else:
        return False
    return True


def watch_toggle(state: dict, u: dict, sym: str) -> str:
    uid = u.get("id") or next((k for k, v in state["users"].items() if v is u), 0)
    return F.toggle_watch(u, sym, PRO.limit(state, uid, "watch"), PRO.upsell(state, uid, "watch"))


async def pro_payment(bot: Bot, state: dict, msg) -> None:
    """👑 a member sent the transfer screenshot → to every admin with ✅/❌."""
    user = msg.from_user
    file_id = msg.photo[-1].file_id if msg.photo else msg.document.file_id
    src = ((CRM.lead(state, user.id, make=False) or {}).get("src") or [[""]])[-1][0]
    pid, pay = PRO.new_payment(state, user.id, user.full_name or user.first_name or "", user.username, file_id,
                               getattr(msg.photo[-1] if msg.photo else msg.document, "file_unique_id", "") or "", src)
    cap, kb = PRO.admin_caption(pid, pay), PRO.admin_buttons(pid)
    for admin in ADMIN_IDS | set(state["admins"]):
        try:
            if msg.photo:
                await bot.send_photo(admin, file_id, caption=cap, parse_mode=ParseMode.HTML, reply_markup=kb)
            else:
                await bot.send_document(admin, file_id, caption=cap, parse_mode=ParseMode.HTML, reply_markup=kb)
        except TelegramError as e:
            log.warning("PRO: forwarding payment %s to an admin failed: %s", pid, type(e).__name__)
    await send(bot, msg.chat.id, "✅ وصلتنا صورة التحويل. بنراجعها ونفعّلك، وهيوصلك هنا رسالة أول ما يتفعل 👑")


async def gold_desk(bot: Bot, state: dict, uid: int, cid: int, sec: str, q=None) -> None:
    """🟡 مكتب الدهب (bot/gold.py): prices + quick conditional entry/exit, then detail buttons.
    Prices, the Egypt guide and the rules are free; entry plans and analysis are ميكا برو (+ admins).
    A button tap edits the same message (no flood); a new message only if the edit fails."""
    from . import gold as G
    pro = uid in (ADMIN_IDS | set(state["admins"])) or PRO.is_pro(state, uid)
    if not pro and sec.rstrip("!") not in G.FREE:
        text, kb = PRO.menu(state, uid)
        await send(bot, cid, "🟡 التحليل وخطة الدخول والخروج في مكتب الدهب من أدوات <b>ميكا برو</b> 👑\n"
                             "الأسعار والجرام بالجنيه ودليل الدهب في مصر ببلاش.\n\n" + text, markup=kb)
        return
    text = await asyncio.to_thread(G.section, sec, pro)
    kb = G.kb(pro)
    if q is not None:
        try:
            await q.edit_message_text(text, parse_mode=ParseMode.HTML, reply_markup=kb, disable_web_page_preview=True)
            return
        except TelegramError as e:
            if "not modified" in str(e).lower():
                return
    await send(bot, cid, text, markup=kb)


async def pro_world(bot: Bot, state: dict, uid: int, cid: int, cmd: str, arg: str) -> None:
    """🌍 world markets for ميكا برو (and admins): confirmed by two sources (bot/world.py)."""
    from . import world as W
    if uid not in (ADMIN_IDS | set(state["admins"])) and not PRO.is_pro(state, uid):
        text, kb = PRO.menu(state, uid)
        await send(bot, cid, "🌍 الدهب والكريبتو وأسهم أمريكا والأخبار العالمية من أدوات <b>ميكا برو</b> 👑\n\n" + text, markup=kb)
        return
    if cmd == "/world":
        text = await asyncio.to_thread(W.board_text)
    elif cmd == "/worldnews":
        text = W.news_digest(await asyncio.to_thread(W.world_news, 24))
    elif cmd == "/us":
        if not arg:
            text = "اكتب كود السهم الأمريكي، مثلًا: <code>/us NVDA</code> أو <code>/us AAPL</code>"
        else:
            text = await asyncio.to_thread(W.us_read, arg.split()[0])
    elif cmd == "/crypto":
        text = "\n\n".join([await asyncio.to_thread(W.asset_read, "btc"), await asyncio.to_thread(W.asset_read, "eth")])
    else:
        key = {"/gold": "gold", "/silver": "silver", "/btc": "btc", "/eth": "eth", "/spx": "spx", "/nasdaq": "ndx"}[cmd]
        text = await asyncio.to_thread(W.asset_read, key)
    await send(bot, cid, text, markup=InlineKeyboardMarkup([
        [InlineKeyboardButton("🌍 العالم", callback_data="pw:/world"), InlineKeyboardButton("🟡 الدهب", callback_data="pw:/gold"),
         InlineKeyboardButton("₿ بيتكوين", callback_data="pw:/btc")],
        [InlineKeyboardButton("📰 أخبار عالمية", callback_data="pw:/worldnews")]]))


async def flash_open(bot: Bot, state: dict, f: dict) -> None:
    """Start of a real timed offer: one pinned post (with notification) per group + the official group, DM to subscribers."""
    text = PRO.flash_text(f["end"][-5:])
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("👑 شوف العرض", url=f"https://t.me/{BOT_USERNAME}?start=pro")]])
    gid = MG.S(state).get("chat")
    for cid in (await groups_only(bot, state)) + ([gid] if gid else []):
        try:
            m = await bot.send_message(cid, text, parse_mode=ParseMode.HTML, reply_markup=kb, disable_web_page_preview=True)
            await m.pin(disable_notification=False)
            f["pins"][str(cid)] = m.message_id
        except TelegramError as e:
            log.warning("flash post in %s failed: %s", cid, e)
        await asyncio.sleep(SEND_DELAY)
    background(broadcast(bot, state, text, markup=InlineKeyboardMarkup(
        [[InlineKeyboardButton(f"👑 اشترك بـ {PRO.FLASH['m1']} ج", callback_data="pro")],
         [InlineKeyboardButton("🔑 جرّب 14 يوم ببلاش", callback_data="key")]]), promo=True))
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"⏳ العرض بدأ ({f['start'][-5:]} → {f['end'][-5:]}) في "
                               f"{len(f['pins'])} جروب + المشتركين في الخاص. الصور هتوصلك هنا بزرار ✅.")


async def pro_flash(bot: Bot, state: dict, now: datetime) -> None:
    """⏳ The owner's 2-hour offer: one pinned post (with notification) in every group + one DM to every
    subscriber; the lower price really ends at the end; the pin is removed then. Replaces the upgrade message."""
    p = PRO.S(state)
    f = p.get("flash")
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    stamp = now.strftime("%Y-%m-%d %H:%M")
    a_start, a_end = PRO.FLASH_AGAIN
    if f and f.get("start", "") < a_start <= stamp < a_end and not (f.get("pins") and stamp < f.get("end", "")):
        p.setdefault("flash_hist", []).append({k: v for k, v in f.items() if k != "pins"})   # keep the old offer's record
        f = p["flash"] = {"start": stamp, "end": a_end, "pins": {}}
        await flash_open(bot, state, f)
        return
    if f is None:
        if today < "2026-12-17" or not (PRO.FLASH_FROM <= hm <= PRO.FLASH_LAST_START):
            if not (today > "2026-12-17" and hm >= PRO.FLASH_NEXT):
                return
        end = now + PRO_TD(hours=PRO.FLASH_HOURS)
        f = p["flash"] = {"start": now.strftime("%Y-%m-%d %H:%M"), "end": end.strftime("%Y-%m-%d %H:%M"), "pins": {}}
        p["upgrade_sent"] = p.get("upgrade_sent") or today      # the offer text already covers the upgrade
        p["upgrade_groups"] = p.get("upgrade_groups") or today
        await flash_open(bot, state, f)
    elif (not f.get("reminded") and f.get("end", "") > now.strftime("%Y-%m-%d %H:%M")
          and (now + PRO_TD(minutes=30)).strftime("%Y-%m-%d %H:%M") >= f["end"]):
        f["reminded"] = True   # one true "ends at HH:MM" note, 30 minutes before the end
        text = PRO.flash_reminder(f["end"][-5:])
        for cid in await groups_only(bot, state):
            await send(bot, cid, text, markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
        background(broadcast(bot, state, text, markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("👑 اشترك بـ 99 ج", callback_data="pro")]]), promo=True))
    elif not f.get("over_sent") and now.strftime("%Y-%m-%d %H:%M") >= f["end"]:
        f["over_sent"] = True   # owner's order 2026-12-18: one true "the offer is over, normal price is back" post
        for cid in await groups_only(bot, state):
            await send(bot, cid, PRO.flash_over_text(), markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, "⌛ بوست «العرض خلص والسعر رجع» نزل في الجروبات")
    if f and f.get("pins") and now.strftime("%Y-%m-%d %H:%M") >= f["end"]:
        for cid, mid in list(f["pins"].items()):
            try:
                await bot.unpin_chat_message(int(cid), message_id=mid)
            except TelegramError:
                pass
            del f["pins"][cid]


WORLD_LAST = 0.0
WORLD_EVERY = 5 * 60
WNEWS_MAX, WNEWS_GAP = 3, 2 * 3600


async def pro_world_job(bot: Bot, state: dict, now: datetime) -> None:
    """Every day (crypto/gold trade on weekends too): Pro move alerts + up to 3 world news a day,
    08:00–23:00 only; and the one-time upgrade message."""
    global WORLD_LAST
    from . import world as W
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    p = PRO.S(state)
    await pro_flash(bot, state, now)
    if (not p.get("host_call") and today >= PRO.HOST_CALL_DAY and hm >= PRO.HOST_CALL_TIME
            and (today > PRO.HOST_CALL_DAY or hm < "21:00")):
        p["host_call"] = today
        kb = InlineKeyboardMarkup([[InlineKeyboardButton("➕ ضيف البوت لجروبك", url=PRO.add_link(BOT_USERNAME))]])
        for cid in await groups_only(bot, state):
            await send(bot, cid, PRO.host_call_text(), markup=kb)
            await asyncio.sleep(SEND_DELAY)
    for key, text in ([] if not CRM.promos_on(state) else PRO.campaign_due(state, now)):
        for cid in await groups_only(bot, state):
            await send(bot, cid, text, markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
        background(broadcast(bot, state, text, markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("👑 اشترك في ميكا برو", callback_data="pro")],
             [InlineKeyboardButton("🔑 جرّب 14 يوم ببلاش", callback_data="key")]]), promo=True))
        log.info("pro reminder %s sent", key)
    due = None if not CRM.promos_on(state) else PRO.weekly_due(state, now)   # /pause = emergency stop
    if due:
        text, private = due
        for cid in await groups_only(bot, state):
            await send(bot, cid, text, markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
        if private:
            background(pro_weekly_dm(bot, state, text))
        log.info("pro weekly reminder sent (private=%s)", private)
    if not p.get("upgrade_sent") and today >= PRO.UPGRADE_DAY and "08:30" <= hm < "22:30":
        p["upgrade_sent"] = today   # once, privately to every subscriber (they pressed Start)
        background(broadcast(bot, state, PRO.upgrade_text(), markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("👑 اشترك في ميكا برو", callback_data="pro")],
             [InlineKeyboardButton("🔑 جرّب 14 يوم ببلاش", callback_data="key")]]), promo=True))
    if not p.get("upgrade_groups") and today >= PRO.UPGRADE_GROUPS_DAY and hm >= PRO.UPGRADE_GROUPS_TIME:
        p["upgrade_groups"] = today
        for cid in await groups_only(bot, state):
            await send(bot, cid, PRO.upgrade_text(), markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
    if time.monotonic() - WORLD_LAST < WORLD_EVERY or not ("08:00" <= hm < "23:00"):
        return
    WORLD_LAST = time.monotonic()
    ids = PRO.pro_ids(state)
    if not ids:
        return
    for text in await asyncio.to_thread(W.moves, state):
        for uid in ids:
            await send(bot, uid, text)
            await asyncio.sleep(SEND_DELAY)
    wn = p.setdefault("wnews", {"day": "", "n": 0, "last": 0, "ids": []})
    if wn["day"] != today:
        wn.update(day=today, n=0)
    if "09:00" <= hm < "22:00" and wn["n"] < WNEWS_MAX and time.time() - wn["last"] > WNEWS_GAP:
        fresh = [x for x in await asyncio.to_thread(W.world_news, 3) if x["id"] not in wn["ids"]]
        if fresh:
            x = fresh[-1] if len(fresh) > 1 else fresh[0]  # the oldest of the fresh ones first
            wn["ids"] = (wn["ids"] + [x["id"]])[-300:]
            wn["n"] += 1
            wn["last"] = time.time()
            text = ("📰 <b>خبر عالمي مهم</b> 👑\n\n" + W.news_line(x)
                    + "\n\n<i>خبر منقول من مصدره زي ما هو. مش توصية شراء أو بيع.</i>")
            for uid in ids:
                await send(bot, uid, text)
                await asyncio.sleep(SEND_DELAY)


async def pro_weekly_dm(bot: Bot, state: dict, text: str) -> None:
    """Weekly Pro reminder to subscribers, skipping members who already have Pro."""
    have = set(PRO.pro_ids(state))
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("👑 اشترك في ميكا برو", callback_data="pro")],
                               [InlineKeyboardButton("🔑 جرّب 14 يوم ببلاش", callback_data="key")]])
    for cid in list(state["subscribers"]):
        if int(cid) in have or CRM.no_promos(state, cid) or not CRM.agreed(state, cid, "pro"):   # opted out, said no, or still waiting on us
            continue
        await send(bot, cid, text, markup=kb)
        await asyncio.sleep(SEND_DELAY)


PRO_DEEP_PER_DAY = 10


async def pro_deep(bot: Bot, state: dict, uid: int, cid: int, arg: str) -> None:
    """🔬 /deep SYM in private: ميكا برو (and admins). Confirmed numbers only, sent to this person only."""
    admin = uid in (ADMIN_IDS | set(state["admins"]))
    if not admin and not PRO.is_pro(state, uid):
        text, kb = PRO.menu(state, uid)
        await send(bot, cid, "🔬 التحليل العميق لأي سهم من أدوات <b>ميكا برو</b> 👑\n\n" + text, markup=kb)
        return
    sym = resolve(arg)[0] if arg else None
    if not sym:
        await send(bot, cid, "اكتب كود السهم أو اسمه، مثلًا: <code>/deep COMI</code> أو <code>/deep جهينة</code>")
        return
    d = PRO.S(state).setdefault("deep", {})
    today = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
    if d.get("day") != today:
        d.clear()
        d["day"] = today
    if not admin and d.get(str(uid), 0) >= PRO_DEEP_PER_DAY:
        await send(bot, cid, f"⚠️ خلصت الـ {PRO_DEEP_PER_DAY} تحليلات بتوع النهارده. بكرة تقدر تكمل.")
        return
    await send(bot, cid, f"⏳ بحضّر التحليل العميق لـ {sym} وبراجع الأرقام من مصدرين...")
    head = (f"🔬 <b>التحليل العميق — {escape(sym)}</b> 👑\n\n"
            "اتجاه (ADX وانحدار السعر)، زخم (RSI وستوكاستك وMACD)، تذبذب ومخاطرة (بولنجر وATR وشارب وأقصى تراجع)، "
            "سيولة (OBV)، ومستويات (بيفوت وفيبوناتشي).")
    msgs, done = await asyncio.to_thread(build_deep_post, [sym], head)
    if not msgs:
        await send(bot, cid, f"⚠️ ما قدرتش أأكد أرقام {escape(sym)} من مصدرين دلوقتي، فمش هبعت أرقام مش متأكد منها. "
                             "جرب تاني بعد شوية.")
        return
    d[str(uid)] = d.get(str(uid), 0) + 1
    for i, text in enumerate(msgs):
        await send(bot, cid, text, markup=symbols_keyboard(done, True, BOT_USERNAME) if i == len(msgs) - 1 else None)


async def send_watch(bot: Bot, cid: int, u: dict) -> None:
    text = await asyncio.to_thread(F.watch_text, u)
    markup = symbols_keyboard(u["watch"], True, BOT_USERNAME) if u["watch"] else menu_keyboard(True, BOT_USERNAME)
    await send(bot, cid, text, markup=markup)


async def send_portfolio(bot: Bot, state: dict, cid: int) -> None:
    text = await asyncio.to_thread(P.portfolio_text, state, cid)
    if not text:
        text = ("💼 <b>محفظتك فاضية.</b>\n\nسجل الأسهم اللي معاك وأنا أحسبلك المكسب والخسارة كل يوم:\n"
                "<code>اشتريت 100 COMI ب 85</code>")
        await send(bot, cid, text, markup=menu_keyboard(True, BOT_USERNAME))
        return
    syms = sorted(state["pf"].get(str(cid), {}))
    await send(bot, cid, text, markup=symbols_keyboard(syms, True, BOT_USERNAME))


def alert_key(alert: dict) -> str:
    """Fingerprint the alert, not its mutable position in the list."""
    return hashlib.sha256(json.dumps(alert, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()[:20]


async def send_alerts(bot: Bot, state: dict, cid: int) -> None:
    text, btns = P.list_alerts(state, cid)
    rows = [[InlineKeyboardButton(label, callback_data=f"da:{i}:{alert_key(state['alerts'][i])}")] for i, label in btns]
    rows.append([InlineKeyboardButton("📋 كل الأسهم", callback_data="m")])
    await send(bot, cid, text, markup=InlineKeyboardMarkup(rows))


async def personal_button(bot: Bot, state: dict, q, data: str, cid: int) -> None:
    u = F.user(state, q.from_user.id, q.from_user.first_name)
    if data.startswith("w:"):
        sym = data[2:]
        msg = watch_toggle(state, u, sym)
        if "👑" in msg:
            await send(bot, cid, msg)
            msg = msg.split("\n")[0]
        try:
            await q.answer(msg)
            await q.edit_message_reply_markup(F.card_keyboard(sym, u, None, BOT_USERNAME or 'Machiavelli_Borsa_bot'))
        except TelegramError:
            await send(bot, cid, msg)
    elif data.startswith("al:"):
        from math import isfinite
        parts = data.split(":")
        try:
            price = float(parts[2]) if len(parts) == 3 else None
        except ValueError:
            price = None
        if price is None or not isfinite(price) or price <= 0:
            await q.answer("سعر التنبيه مش صالح. افتح تحليل السهم من جديد.", show_alert=True)
            return
        sym = parts[1]
        text = await asyncio.to_thread(P.add_alert, state, cid, sym, price)
        try:
            await q.answer("🔔 اتعمل التنبيه")
        except TelegramError:
            pass
        await send(bot, cid, text, markup=quick_menu())
    elif data.startswith("da:"):
        match = re.fullmatch(r"da:([0-9]{1,8}):([0-9a-f]{20})", data)
        i = int(match[1]) if match else -1
        if (match and 0 <= i < len(state["alerts"]) and state["alerts"][i]["uid"] == cid
                and alert_key(state["alerts"][i]) == match[2]):
            a = state["alerts"].pop(i)
            try:
                await q.answer(f"🗑 اتمسح تنبيه {a['sym']}")
            except TelegramError:
                pass
        await send_alerts(bot, state, cid)
    elif data.startswith("p:"):
        await send(bot, cid, F.profile_set(u, data[2:]), markup=menu_keyboard(True, BOT_USERNAME))
        await M.credit(bot, state, q.from_user.id, send, ADMIN_IDS | set(state["admins"]), BOT_USERNAME)
    elif data == "g":
        await send(bot, cid, F.GLOSSARY, markup=quick_menu())
    elif data == "h":
        await send(bot, cid, F.HELP, markup=menu_keyboard(True, BOT_USERNAME))
    elif data == "wl":
        await send_watch(bot, cid, u)
    elif data == "pf":
        await send_portfolio(bot, state, cid)
    elif data == "als":
        await send_alerts(bot, state, cid)
    elif data == "ins" and q.from_user.id in (ADMIN_IDS | set(state["admins"])):
        try:
            await q.edit_message_text(F.insights(state), parse_mode=ParseMode.HTML,
                                      reply_markup=q.message.reply_markup)
        except TelegramError:
            pass


async def show_stock(bot: Bot, chat_id, sym: str, private: bool = True, reply_to=None, fuzzy: bool = False,
                     asker: int | None = None) -> None:
    sym = sym.upper()
    if private and int(asker or chat_id) > 0:
        used(STATE, int(asker or chat_id), "stock")
    INT.remember(STATE, asker or (chat_id if private else 0), sym, datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d"))
    if fuzzy:
        from .symbols import display
        await send(bot, chat_id, f"🔎 افتكرتك تقصد <b>{display(sym)} ({sym})</b>", reply_to=reply_to,
                   markup=InlineKeyboardMarkup([[InlineKeyboardButton("📋 مش ده؟ اختار من القايمة", callback_data="m")]])
                   if private else menu_keyboard(False, BOT_USERNAME))
    hist = await asyncio.to_thread(get_history, sym)
    if hist is None:
        from .phonetic import EGX_ALL, has_ticker
        if sym in EGX_ALL:
            from .phonetic import short
            from . import tvonly
            code = sym if has_ticker(sym) else (short(sym) if short(sym) != sym else f"كوده الدولي {sym}")
            from .phonetic import AR_NAME
            text = await asyncio.to_thread(tvonly.card, sym, short(sym), AR_NAME.get(sym, EGX_ALL[sym]))
            if text:   # owner's decision: Yahoo doesn't carry it → TradingView only, labelled as one source
                await send(bot, chat_id, text, reply_to=reply_to, markup=InlineKeyboardMarkup(
                    [[InlineKeyboardButton("🔄 تحديث", callback_data=f"a:{sym}"),
                      InlineKeyboardButton("📰 أخباره", callback_data=f"n:{sym}")],
                     [InlineKeyboardButton("📋 كل الأسهم", callback_data="m")]]) if private else None)
                return
            await send(bot, chat_id,
                       f"♟️ لقيته: <b>{escape(EGX_ALL[sym])}</b> ({code})، سهم مقيد في البورصة المصرية.\n\n"
                       "بس مصادر البيانات اللي بنتأكد منها (Yahoo + TradingView مع بعض) مش مغطياه دلوقتي، "
                       "وأنا مش بقول سعر أو تحليل غير لما يتأكد من مصدرين. أول ما البيانات تتوفر هتلاقي تحليله هنا.",
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton("📰 أخباره", callback_data=f"n:{sym}")],
                                                    [InlineKeyboardButton("📋 كل الأسهم", callback_data="m")]])
                       if private else None, reply_to=reply_to)
            return
        await send(bot, chat_id, f"⚠️ مش لاقي سهم بالاسم ده ({escape(sym)}). اكتب اسمه زي ما بتنطقه "
                   "(«جهينة»، «فيوتشر كير») أو كوده (COMI).",
                   markup=menu_keyboard(private, BOT_USERNAME), reply_to=reply_to)
        return
    STATE.setdefault("hits", {})[sym] = STATE.get("hits", {}).get(sym, 0) + 1
    CALLS.record(STATE, sym, hist, datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d"))
    text = await asyncio.to_thread(analyze_stock, sym, hist)
    png = await asyncio.to_thread(chart_png, sym, hist)
    if png:
        try:
            await bot.send_photo(chat_id, png, caption=f"📈 {sym} — آخر 6 شهور", reply_to_message_id=reply_to)
        except TelegramError as e:
            log.warning("chart send failed: %s", e)
    if private:
        u = F.user(STATE, chat_id)
        markup = F.card_keyboard(sym, u, metrics(hist), BOT_USERNAME or 'Machiavelli_Borsa_bot')
        if WS.on(STATE, int(asker or chat_id), ADMIN_IDS):
            markup = InlineKeyboardMarkup([[InlineKeyboardButton("❓ ليه السعر اتغيّر؟", callback_data=f"ws:why:{sym}"),
                                            InlineKeyboardButton("🆘 عندي مشكلة فيه", callback_data=f"ws:st:{sym}")], *markup.inline_keyboard])
    else:
        markup = InlineKeyboardMarkup([[InlineKeyboardButton(
            "⭐ تابع السهم ونبهني", url=f"https://t.me/{BOT_USERNAME}?start=a_{sym}")]])
    await send(bot, chat_id, text, markup=markup, reply_to=reply_to)


async def send_report(bot: Bot, chat_id, private: bool) -> None:
    text, syms = await asyncio.to_thread(build_report_full, WEBSITE_URL)
    await send(bot, chat_id, text, markup=symbols_keyboard(syms, private, BOT_USERNAME))


async def send_spec(bot: Bot, chat_id, private: bool, reply_to=None) -> None:
    text, syms = await asyncio.to_thread(build_spec_report)
    await send(bot, chat_id, text, markup=symbols_keyboard(syms, private, BOT_USERNAME), reply_to=reply_to)


async def on_button(bot: Bot, q) -> None:
    """Personal actions cannot run on group/channel/inline messages, even for admins."""
    data = q.data or ""
    chat = getattr(q.message, "chat", None)
    private = getattr(chat, "type", "") == "private" and chat.id == q.from_user.id
    public = data in ("rp", "news", "report", "spec", "ch:board", "tr") or data.startswith(("a:", "n:"))
    if not chat or (not private and not public):
        try:
            await q.answer("الزرار ده في الخاص فقط. افتح @" + BOT_USERNAME + " واختار الأداة من الرئيسية.", show_alert=True)
        except TelegramError:
            pass
        return
    try:
        if not data.startswith(("w:", "al:", "da:", "im:", "pro:ok:", "pro:no:", "rp")):  # these answer with their own toast
            await q.answer("⏳ ثانية واحدة..." if data.startswith(("a:", "spec", "report")) else None)
    except TelegramError:
        pass  # too old to answer; still handle it
    if getattr(getattr(q.message, "chat", None), "type", "") == "private":
        used(STATE, q.from_user.id, IN.feature_of(data=data))
    chat_id = q.message.chat.id if q.message else q.from_user.id
    if chat_id < 0 and data.startswith(("ch:", "dl:")):   # contest buttons never answer inside a group
        chat_id = q.from_user.id
    if chat_id > 0 and CARE.touch(STATE, q.from_user.id) and not data.startswith("cr:"):
        await send(bot, chat_id, CARE.BACK_TEXT)
    if data == "rp":   # ⚠️ a member says a number in this post is wrong → the post goes to the admins at once
        rpt = STATE.setdefault("reports", {})
        day = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
        if rpt.get("day") != day:
            rpt.clear()
            rpt.update(day=day, n={}, msgs=[])
        uid_s, mid = str(q.from_user.id), f"{chat_id}:{q.message.message_id if q.message else 0}"
        first = mid not in rpt["msgs"]
        if rpt["n"].get(uid_s, 0) >= 3:
            await q.answer("وصلنا بلاغاتك النهارده، شكرًا 🙏", show_alert=False)
            return
        rpt["n"][uid_s] = rpt["n"].get(uid_s, 0) + 1
        await q.answer("شكرًا! البلاغ وصل للأدمن وهيتراجع الرقم 🙏", show_alert=True)
        if first:
            rpt["msgs"].append(mid)
            body = escape(((q.message.text or q.message.caption or "") if q.message else "")[:1500])
            who = escape(q.from_user.first_name or "عضو")
            where = escape(getattr(q.message.chat, "title", "") or "") if q.message else ""
            for a in ADMIN_IDS | set(STATE["admins"]):
                await send(bot, a, f"⚠️ <b>بلاغ رقم غلط</b> من {who} ({q.from_user.id}) في «{where}»:\n\n{body}")
        return
    if data.startswith("ld:"):   # 🧲 leads: the owner only
        if q.from_user.id not in ADMIN_IDS:
            return
        if data == "ld:more":
            await leads_send(bot, STATE, chat_id, search=True)
            return
        _, st, u = data.split(":", 2)
        if st in ("done", "no") and LD.mark(STATE, u, st):
            await send(bot, chat_id, f"{'✅ اتسجل إنك كلمت' if st == 'done' else '❌ اتشال'} {escape(u)}")
        return
    if data in ("cr:yes", "cr:off"):   # 💛 the care question: no gate, always answered
        await send(bot, chat_id, CARE.answer(STATE, q.from_user.id, data == "cr:yes"))
        return
    if data.startswith(("cm:", "cp:")):   # 💬 subscription & help screens · admin: close a problem, publish a campaign post
        await CB.button(bot, STATE, q, data, send, ADMIN_IDS | set(STATE["admins"]), BOT_USERNAME)
        return
    if chat_id > 0 and chat_id not in STATE.get("subscribers", []) and chat_id not in STATE.get("stopped", []):
        STATE["subscribers"].append(chat_id)
        F.user(STATE, q.from_user.id, q.from_user.first_name)
    if (chat_id > 0 and MG.active(STATE) and not data.startswith(MG.FREE_DATA)
            and not MG.exempt(STATE, q.from_user.id, ADMIN_IDS | set(STATE["admins"]), PRO.is_pro)
            and not await MG.is_member(bot, STATE, q.from_user.id)):
        await send(bot, chat_id, MG.gate_text(STATE), markup=MG.keyboard(STATE))
        return
    if data.startswith("ws:"):
        if chat_id == q.from_user.id:      # private only: nobody's numbers in a group
            await WS.button(bot, STATE, q, data, send, ADMIN_IDS)
        return
    if data == "m" or data.startswith("menu:"):
        text, kb = (STOCKS_TEXT, stocks_keyboard()) if data == "m" else menu_page(data[5:], BOT_USERNAME)
        try:
            await q.edit_message_text(text, parse_mode=ParseMode.HTML, reply_markup=kb)
        except TelegramError:
            await send(bot, chat_id, text, markup=kb)
    elif data == "news":
        from . import news as N
        items = await asyncio.to_thread(N.latest, 72)
        await send(bot, chat_id, N.digest_text(items))
    elif data == "key":
        text, kb = M.key_text(STATE, BOT_USERNAME, q.from_user.id)
        await send(bot, chat_id, text, markup=kb)
    elif data == "em":
        text, kb = EM.menu(STATE, q.from_user.id)
        await send(bot, chat_id, text, markup=kb)
    elif data == "pro":
        text, kb = PRO.menu(STATE, q.from_user.id)
        await send(bot, chat_id, text, markup=kb)
    elif data in ("ch:img", "ch:img:photo"):
        from . import challenge as CH, sharecard as SC
        cd = CH.card_data(STATE, q.from_user.id)
        if cd and not img_ok(q.from_user.id):
            await send(bot, chat_id, "⏳ استنى شوية قبل صورة جديدة (صورة كل 20 ثانية، و15 في اليوم) 🙏")
        elif not cd:
            text = ("مستنيين أسعار إغلاق كاملة قبل ما نطلع بطاقة ترتيبك."
                    if str(q.from_user.id) in CH_players(STATE)
                    else "الصورة للاعبين في التحدي. ادخل الأول: ابعت <code>تحدي</code> وبعدها 5 أسهم 🙏")
            await send(bot, chat_id, text, markup=challenge_kb(q.from_user.id))
        else:
            u = q.from_user
            name = cd["name"] if cd["custom"] else f"لاعب {cd['no']:03d}"
            photo = await tg_photo(bot, u.id) if data == "ch:img:photo" else None
            await send(bot, chat_id, "⏳ بجهّز صورتك بجودة عالية…")
            img = await asyncio.to_thread(SC.rank_card, name, cd["rank"], cd["total"], cd["pct"], cd["picks"],
                                          cd["after"], BOT_USERNAME, photo, cd["value"], cd["pick_pcts"], cd["no"], cd["duels"],
                                          provisional=cd.get("provisional", False), status=cd.get("status", "day1"))
            tips = []
            if cd.get("provisional"):
                tips.append("⚠️ مركزك مؤقت؛ فيه محافظ تانية لسه بياناتها تحت التحقق.")
            if cd.get("status") == "wait":
                tips.append("⏳ ترتيبك مستني تحقق أسعار الدخول والإغلاق لـ " + (" و".join(cd.get("waiting") or []) or "أسهم محفظتك") + "، "
                            "وبعدها دوس الزرار تاني تطلعلك الصورة بمركزك ونسبتك.")
            elif not cd["rank"]:
                tips.append("🆕 لسه مفيش ترتيب: سعر دخولك إغلاق " + cd["after"] + "، وبعد الإغلاق اللي بعده دوس الزرار تاني "
                            "تطلعلك الصورة بمركزك ونسبتك.")
            if not photo:
                tips.append("📸 النسخة دي من غير صورة بروفايل. لو حابب تستخدم صورتك باختيارك، دوس زرار الصورة الشخصية. مش محتاج تغيّر إعدادات الخصوصية.")
            if not cd["custom"]:
                tips.append("✍️ عاوز اسمك الثنائي بدل اسم تليجرام؟ ابعت: <code>اسمي أحمد محمود</code>")
            cap = ("🖼 بطاقة محفظتك في تحدي ميكا. ابعتها واتساب أو حطها ستوري، واللينك اللي عليها بيودّي على البوت."
                   + ("\n\n" + "\n".join(tips) if tips else "") + "\n\nلعبة بفلوس افتراضية، مش توصية.")
            try:
                await bot.send_photo(chat_id, img, caption=cap, parse_mode=ParseMode.HTML,
                                     reply_markup=challenge_kb(q.from_user.id))
                await bot.send_document(chat_id, InputFile(io.BytesIO(img), filename="mika_challenge_4k.jpg"),
                                        caption="📥 نفس الصورة بالجودة الكاملة 1728×2160 (من غير ضغط تليجرام)")
            except TelegramError as e:
                log.warning("rank card failed: %s", e)
    elif data in ("pm:off", "pm:on"):
        mute = PRO.S(STATE).setdefault("mute_live", [])
        uid = q.from_user.id
        if data == "pm:off" and uid not in mute:
            mute.append(uid)
        elif data == "pm:on" and uid in mute:
            mute.remove(uid)
        await send(bot, chat_id, "🔕 تمام، «أول بأول» وقف. ترجّعه من هنا وقت ما تحب." if data == "pm:off"
                   else "🔔 «أول بأول» رجع شغال.", markup=InlineKeyboardMarkup([[InlineKeyboardButton(
                       "🔔 رجّع «أول بأول»" if data == "pm:off" else "🔕 وقّفه", callback_data="pm:on" if data == "pm:off" else "pm:off")]]))
    elif data == "ch:join":
        from . import challenge as CH
        if str(q.from_user.id) in CH_players(STATE):
            await challenge_cmd(bot, STATE, q.from_user, chat_id, "")
        elif not CH.open_for_join():
            await send(bot, chat_id, "التسجيل في الموسم ده قفل.", markup=challenge_kb(q.from_user.id))
        else:
            await send(bot, chat_id, "اختار 5 أسهم مختلفة واكتب أكوادهم في رسالة واحدة تبدأ بكلمة تحدي. مثال للتنسيق فقط، مش ترشيحات: <code>تحدي COMI ETEL SWDY TMGH FWRY</code>")
    elif data == "ch:rules":
        from . import challenge as CH
        await send(bot, chat_id, CH.rules_text(), markup=challenge_kb(q.from_user.id if str(q.from_user.id) in CH_players(STATE) else None))
    elif data == "ch:name":
        await send(bot, chat_id, "✍️ ابعت اسمك زي ما تحب يطلع على الصورة، كده:\n<code>اسمي أحمد محمود</code>\n\n"
                   "حروف بس (عربي أو إنجليزي)، من كلمتين لـ 4.")
    elif data.startswith("dl:"):
        await duel_button(bot, STATE, q.from_user, chat_id, data[3:])
    elif data == "ch:me":
        await challenge_cmd(bot, STATE, q.from_user, chat_id, "")
    elif data == "ch:board" or data.startswith("ch:board:"):
        from . import challenge as CH
        raw = data.removeprefix("ch:board:") if data != "ch:board" else "0"
        if not raw.isdigit() or len(raw) > 6:
            return
        count, size = len(CH.board(STATE)), 10
        page = min(int(raw), max(0, (count - 1) // size))
        nav = []
        if page:
            nav.append(InlineKeyboardButton("⬅️ السابق", callback_data=f"ch:board:{page - 1}"))
        if (page + 1) * size < count:
            nav.append(InlineKeyboardButton("التالي ➡️", callback_data=f"ch:board:{page + 1}"))
        rows = ([nav] if nav else []) + [[InlineKeyboardButton("🏆 التحدي", callback_data="ch:me")]]
        await send(bot, chat_id, CH.board_text(STATE, size, offset=page * size) or "لسه مفيش لاعبين في التحدي.",
                   markup=InlineKeyboardMarkup(rows))
    elif data == "mg:chk":
        MG.CACHE.pop(q.from_user.id, None)
        if not MG.active(STATE) or await MG.is_member(bot, STATE, q.from_user.id):
            await send(bot, chat_id, "✅ تمام، أهلًا بيك في جروب ميكافيلي. كل أدوات البوت شغالة دلوقتي 👇\n\n"
                       "اكتب اسم أي سهم، أو دوس على زرار من تحت.", markup=help_keyboard())
        else:
            await send(bot, chat_id, "لسه مش شايفك في الجروب 🤔 ادخل من الزرار الأول، وبعدها دوس «✅ دخلت» تاني.",
                       markup=MG.keyboard(STATE))
    elif data.startswith("mg:") and q.from_user.id in (ADMIN_IDS | set(STATE["admins"])):
        await maingroup_admin(bot, STATE, chat_id, data[3:])
    elif data.startswith("gq:"):
        # admin /groups: one tap makes a group quiet or brings the bot back there (same as /quiet, /unquiet inside it)
        if q.from_user.id not in (ADMIN_IDS | set(STATE["admins"])):
            return
        cid = int(data[3:])
        qq = STATE.setdefault("quiet", [])
        if cid in qq:
            qq.remove(cid)
            if cid not in STATE["channels"] and cid not in M.vip_ids(STATE):
                STATE["channels"].append(cid)
        else:
            qq.append(cid)
            if cid in STATE["channels"]:
                STATE["channels"].remove(cid)
        text, kb = await groups_panel(bot, STATE)
        try:
            await q.edit_message_text(text, parse_mode=ParseMode.HTML, reply_markup=kb)
        except TelegramError:
            await send(bot, chat_id, text, markup=kb)
    elif data.startswith("vg:"):
        if q.from_user.id not in (ADMIN_IDS | set(STATE["admins"])):
            return
        cid = int(data[3:])
        n = await M.set_vip_chat(bot, STATE, cid, send)
        try:
            title = (await bot.get_chat(cid)).title
        except TelegramError:
            title = str(cid)
        await send(bot, chat_id, f"✅ «{escape(title or '')}» بقى جروب ميكا الخاص. مانزلش فيه أي رسالة.\n"
                                 f"اتبعت لينك دخول لـ {n} شخص كانوا مستنيين، وأي حد يشترك في برو هيوصله لينكه لوحده.")
    elif data.startswith("gd:"):
        await gold_desk(bot, STATE, q.from_user.id, chat_id, data[3:], q)
    elif data == "pw:/gold":
        await gold_desk(bot, STATE, q.from_user.id, chat_id, "home!")
    elif data.startswith("pw:/"):
        await pro_world(bot, STATE, q.from_user.id, chat_id, data[3:], "")
    elif data.startswith("pro:plan:") and data[9:] in PRO.PLANS:
        plan = data[9:]
        text = PRO.choose(STATE, q.from_user.id, plan)
        if q.from_user.id not in (ADMIN_IDS | set(STATE["admins"])):
            CRM.note(STATE, q.from_user.id, CB.I.Result("SELECT", ["SELECT"], 1.0, product="pro"))
        try:   # copy buttons first; an older Telegram app/server answer → the same text without them
            await bot.send_message(chat_id, text, parse_mode=ParseMode.HTML, reply_markup=PRO.pay_markup(STATE, plan))
        except TelegramError as e:
            log.warning("pay message with copy buttons failed: %s", e)
            await send(bot, chat_id, text, markup=PRO.pay_markup(STATE, plan, copy=False))
    elif data.startswith(("pro:ok:", "pro:no:")):
        if q.from_user.id not in (ADMIN_IDS | set(STATE["admins"])):
            return
        note = await PRO.decide(bot, STATE, data[7:], data.startswith("pro:ok:"), send, q.from_user.id)
        CB.decided(STATE, data[7:], q.from_user.id)
        try:
            await q.answer(note)
            await q.edit_message_caption((q.message.caption_html or "") + f"\n\n<b>{escape(note)}</b> ← {escape(q.from_user.first_name or '')}",
                                         parse_mode=ParseMode.HTML)
        except TelegramError:
            await send(bot, chat_id, f"#{data[7:]}: {note}")
    elif data == "em:new":
        await send(bot, chat_id, EM.ask(STATE, q.from_user.id))
    elif data == "em:del":
        await send(bot, chat_id, EM.remove(STATE, q.from_user.id), markup=menu_keyboard(True, BOT_USERNAME))
    elif data.startswith("s:"):
        i = int(data[2:]) if data[2:].isascii() and data[2:].isdigit() and len(data[2:]) <= 4 else -1
        if not 0 <= i < len(SECTORS):
            await send(bot, chat_id, "القطاع ده اتغير. اختار من القايمة الجديدة.", markup=stocks_keyboard())
            return
        title = SECTORS[i][0]
        text = f"{title}\n👇 دوس على السهم علشان تشوف تحليله"
        try:
            await q.edit_message_text(text, reply_markup=sector_keyboard(i))
        except TelegramError:
            await send(bot, chat_id, text, markup=sector_keyboard(i))
    elif data.startswith("k:"):
        from .mika_kb import KB, entry, tg_text
        i = int(data[2:]) if data[2:].isdigit() else -1
        if 0 <= i < len(KB):
            title, body, _ = entry(i)
            await send(bot, chat_id, f"💡 <b>{escape(title)}</b>\n\n{escape(tg_text(body))}\n\n"
                       "<i>عندك سؤال تاني؟ اكتبه زي ما بتتكلم، أو اكتب اسم أي سهم.</i>", markup=help_keyboard())
    elif data.startswith("n:"):
        await send_stock_news(bot, chat_id, data[2:])
    elif data.startswith("fd:"):
        await send_fund(bot, chat_id, data[3:], q.from_user.id)
    elif data.startswith("fl:"):
        await send_fair_list(bot, chat_id, data[3:], q.from_user.id)
    elif data == "cmp":
        from . import compare as CMP
        await send(bot, chat_id, CMP.HELP)
    elif data == "tr":
        await send_trending(bot, STATE, chat_id)
    elif data.startswith("a:"):
        await show_stock(bot, chat_id, data[2:], private=private)
    elif data.startswith("im:"):
        INT.mute(STATE, q.from_user.id, data[3:])
        try:
            await q.answer("🔕 تمام، مش هبعتلك عن السهم ده تاني")
            await q.edit_message_reply_markup(None)
        except TelegramError:
            pass
    elif data == "spec":
        await send_spec(bot, chat_id, private)
    elif data == "report":
        await send_report(bot, chat_id, private)
    else:
        await personal_button(bot, STATE, q, data, chat_id)


async def engagement(bot: Bot, state: dict, today) -> None:
    """Morning post in every group/channel: greeting + poll, then a question or a tip."""
    (question, options), extra = todays_engagement(today)
    for cid in list(state["channels"]):
        try:
            await bot.send_message(cid, f"♟️ {random_greeting()}")
            await bot.send_poll(cid, question, options, is_anonymous=True)
            await bot.send_message(cid, extra, parse_mode=ParseMode.HTML)
        except Forbidden:
            state["channels"].remove(cid)
        except TelegramError as e:
            log.warning("engagement post to %s failed: %s", cid, e)
        await asyncio.sleep(SEND_DELAY)


SPAM_LINK = re.compile(r"(https?://|www\.|t\.me/|telegram\.me/|telegram\.dog/|\bwa\.me/|chat\.whatsapp\.com)", re.I)
ADMIN_CACHE: dict[int, tuple[float, set[int]]] = {}
ADMIN_TTL = 600  # seconds to trust a group's admin list


async def group_admins(bot: Bot, chat_id: int) -> set[int]:
    hit = ADMIN_CACHE.get(chat_id)
    if hit and time.monotonic() - hit[0] < ADMIN_TTL:
        return hit[1]
    try:
        ids = {m.user.id for m in await bot.get_chat_administrators(chat_id)}
    except TelegramError as e:
        log.warning("admin list for %s failed: %s", chat_id, e)
        ids = hit[1] if hit else set()
    ADMIN_CACHE[chat_id] = (time.monotonic(), ids)
    return ids


def looks_like_spam(msg) -> bool:
    """Links, invite links or posts forwarded from channels/other chats."""
    if msg.forward_origin and msg.forward_origin.type in ("channel", "chat"):
        return True
    text = msg.text or msg.caption or ""
    if SPAM_LINK.search(text):
        return True
    ents = list(msg.entities or []) + list(msg.caption_entities or [])
    return any(e.type in ("url", "text_link") for e in ents)


MENTION_KIND: dict = {}   # @username -> "channel" / "group" / "bot" / "user"


async def promo_mention(bot: Bot, msg) -> bool:
    """«اشترك في قناتي @xyz»: a tagged CHANNEL, other group or another bot is an ad (2026-12-29). Tagging a person is fine."""
    text = msg.text or msg.caption or ""
    names = {m.lower() for m in re.findall(r"@([A-Za-z][A-Za-z0-9_]{4,31})", text)} - {BOT_USERNAME.lower()}
    own = {"mika_borsa_eg", "machvail_elboursa",
           (MG.S(STATE).get("link") or "").rstrip("/").rsplit("/", 1)[-1].lower()}
    for n in list(names)[:3]:
        if n in own:
            continue                          # our own official group / channel
        if n.endswith("bot"):
            return True
        if n not in MENTION_KIND:
            try:
                c = await bot.get_chat("@" + n)
                MENTION_KIND[n] = {"channel": "channel", "group": "group", "supergroup": "group"}.get(c.type, "user")
            except TelegramError:
                MENTION_KIND[n] = "user"       # unknown / a person: never delete on a guess
        if MENTION_KIND[n] in ("channel", "group") and getattr(msg.chat, "username", None) != n:
            return True
    return False


async def block_spam(bot: Bot, state: dict, msg) -> bool:
    """Delete links/ads from non-admins in groups, with one short warning. True if deleted."""
    if msg.sender_chat and msg.sender_chat.id == msg.chat.id:
        return False  # posted anonymously as the group itself = an admin
    user = msg.from_user
    if not user or user.is_bot or not (looks_like_spam(msg) or await promo_mention(bot, msg)):
        return False
    if user.id in (ADMIN_IDS | set(state["admins"])) or user.id in await group_admins(bot, msg.chat.id):
        return False
    try:
        await msg.delete()
    except TelegramError as e:
        log.warning("spam delete in %s failed: %s", msg.chat.id, e)
        return False
    try:   # 🧲 whoever advertises a channel here owns/runs one: a candidate for the owner's lead list (public name only)
        fwd = getattr(getattr(msg.forward_origin, "chat", None), "username", None)
        ents = list(msg.entities or []) + list(msg.caption_entities or [])
        LD.spotted(state, " ".join([msg.text or msg.caption or "", *(e.url or "" for e in ents),
                                    f"t.me/{fwd}" if fwd else ""]))
    except Exception:
        log.exception("lead spotting failed")
    warns = state.setdefault("spam_warns", {})
    old = warns.get(str(msg.chat.id))
    try:
        sent = await bot.send_message(
            msg.chat.id, f"🚫 يا {escape(user.first_name or 'صديقنا')}، ممنوع اللينكات والإعلانات في الجروب. "
                         "رسالتك اتمسحت 🙏", parse_mode=ParseMode.HTML)
        warns[str(msg.chat.id)] = sent.message_id
    except TelegramError:
        pass
    if old:
        try:
            await bot.delete_message(msg.chat.id, old)
        except TelegramError:
            pass
    return True


async def welcome_members(bot: Bot, state: dict, msg) -> None:
    """Greet people who join a group, with the subscribe button. Only the latest
    welcome is kept in each group so big groups don't fill up with them."""
    people = [m for m in msg.new_chat_members if not m.is_bot]
    if not people:
        return
    names = "، ".join(escape(m.first_name or "صديقنا") for m in people[:5])
    text = (f"👋 أهلًا بيك يا {names} في الجروب ♟️\n\n"
            "أنا بوت الجروب، اكتبلي اسم أي سهم (زي «جهينة» أو «COMI») وأنا أحللهولك.\n"
            "واشترك علشان يوصلك تقرير البورصة كل يوم في الخاص ببلاش 👇")
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("✅ اشترك في التقرير اليومي",
                                                     url=f"https://t.me/{BOT_USERNAME}?start=group")]])
    last = state.setdefault("welcomes", {})
    old = last.get(str(msg.chat.id))
    try:
        sent = await bot.send_message(msg.chat.id, text, parse_mode=ParseMode.HTML, reply_markup=kb)
    except TelegramError as e:
        log.warning("welcome in %s failed: %s", msg.chat.id, e)
        return
    last[str(msg.chat.id)] = sent.message_id
    if old:
        try:
            await bot.delete_message(msg.chat.id, old)
        except TelegramError:
            pass


async def live_watch(bot: Bot, state: dict, now) -> None:
    """Post stocks rising on heavy volume right now; each stock once a day.
    Positive ones are tracked so a reached target gets announced later."""
    minutes_in = (now.hour - 10) * 60 + now.minute
    w = state["watch"]
    text, syms = await asyncio.to_thread(build_watch, minutes_in, set(w["syms"]))
    if not text:
        log.info("live watch: nothing qualified")
        return
    w["syms"] += syms
    log.info("live watch posted: %s", ", ".join(syms))
    for cid in list(state["channels"]):
        if not await send(bot, cid, text, markup=symbols_keyboard(syms, False, BOT_USERNAME)):
            state["channels"].remove(cid)
        await asyncio.sleep(SEND_DELAY)
    today = now.strftime("%Y-%m-%d")
    for sym in syms:
        hist = await asyncio.to_thread(get_history, sym)
        if hist is not None:
            CALLS.record(state, sym, hist, today)


SPOTLIGHTS = [{"key": "spot_ZEOT_20261214", "date": "2026-12-14", "from": "11:35", "until": "11:55", "sym": "ZEOT"}] + [
    {"key": f"spot_{s}_20261215", "date": "2026-12-15", "from": "10:20", "until": "12:30", "sym": s,
     "private": s == "ZEOT"}  # owner: the video's 4, live in the groups; only ZEOT also in private (no DM flood)
    for s in ("ZEOT", "FERC", "AJWA", "ICID")]
SPOT_TRY = -1e9


def build_spotlight(sym: str) -> str:
    """'Eyes on' card for one stock with confirmed live numbers only. No promise of a move."""
    from .market import tv_quote, cairo_today, PRICE_TOL
    from .analysis import _rsi
    from .symbols import display
    hist = get_history(sym)
    today = cairo_today()
    if hist is None or not hist.attrs.get("confirmed") or hist.index[-1].strftime("%Y-%m-%d") != today:
        log.warning("spotlight %s: today's price not confirmed", sym)
        return ""
    q = tv_quote(sym)  # a second, separate fetch
    c = hist["Close"].dropna()
    last = float(c.iloc[-1])
    if not q or q.get("day") != today or abs(q["close"] - last) > PRICE_TOL * last:
        log.warning("spotlight %s: second fetch doesn't match", sym)
        return ""
    prev = float(c.iloc[-2])
    pct = (last / prev - 1) * 100
    past = hist.iloc[:-1]
    sma50 = float(c.tail(50).mean())
    sma200 = float(c.tail(200).mean()) if len(c) >= 200 else None
    rsi = float(_rsi(c))
    hi20, lo20 = float(past["High"].tail(20).max()), float(past["Low"].tail(20).min())
    avg_vol = float(past["Volume"].tail(20).mean())
    now = datetime.now(ZoneInfo(TIMEZONE))
    part = min(max((now.hour * 60 + now.minute - 600) / 270, 0.1), 1.0)  # share of the session gone
    pace = q["volume"] / (avg_vol * part) if avg_vol else 0
    name = escape(display(sym))
    trend = ("فوق متوسط 50 يوم" + (" و200 يوم" if sma200 and last > sma200 else "")) if last > sma50 else "تحت متوسط 50 يوم"
    vol_line = ("سيولة أعلى من العادي" if pace >= 1.3 else "سيولة عادية" if pace >= 0.8 else "سيولة أقل من العادي لحد دلوقتي")
    lines = [f"👀 <b>عين على سهم: {name} ({sym})</b>",
             f"<i>لايف · الساعة {now.strftime('%H:%M')} · أسعار متأخرة حوالي 15 دقيقة</i>", "",
             f"💵 السعر: <b>{px(last)}</b> ({'🟢' if pct > 0 else '🔴' if pct < 0 else '⚪'} {pct:+.2f}%)",
             f"📏 مدى النهارده: أقل {px(q['low'])} · أعلى {px(q['high'])} · فتح {px(q['open'])}",
             f"📊 الحجم لحد دلوقتي {q['volume']:,.0f} سهم — {vol_line} (×{pace:.1f} من معدل يوم عادي)",
             f"📈 الاتجاه: {trend} ({px(sma50)}" + (f" / {px(sma200)}" if sma200 else "") + ")",
             f"⚡ RSI: {rsi:.0f}" + (" — منطقة تشبع شراء، خلي بالك" if rsi >= 70 else ""),
             "",
             "<b>🔑 المستويات اللي تفرق:</b>",
             f"🔼 مقاومة: {px(hi20)} (أعلى سعر في 20 جلسة) — اختراقها بحجم كبير = إشارة قوة",
             f"🔽 دعم: {px(lo20)} (أقل سعر في 20 جلسة) — كسره يلغي الصورة الإيجابية",
             "",
             "🧠 الاتجاه العام كويس، بس الصعود الكبير محتاج تأكيد: اختراق المقاومة مع سيولة أعلى من العادي. "
             "متدخلش بكل فلوسك، وحط وقف خسارة تحت الدعم.",
             "📲 لو السهم طلع +3% أو +6% النهارده، البوت هيبلغ الجروب لايف.",
             "",
             "<i>⚠️ دي متابعة بأرقام متأكدة من مصدرين، مش توصية شراء أو بيع ولا وعد بصعود. القرار قرارك.</i>"]
    return "\n".join(lines)


async def spotlight(bot: Bot, state: dict, today: str, hm: str) -> None:
    global SPOT_TRY
    if time.monotonic() - SPOT_TRY < 60:
        return
    for sp in SPOTLIGHTS:
        await spotlight_one(bot, state, today, hm, sp)
        await asyncio.sleep(0)
    SPOT_TRY = time.monotonic()


async def spotlight_one(bot: Bot, state: dict, today: str, hm: str, sp: dict) -> None:
    done = state.setdefault("oneoff_done", [])
    if today != sp["date"] or hm < sp["from"] or sp["key"] in done:
        return
    if hm > sp["until"]:
        done.append(sp["key"])
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"⚠️ رسالة «عين على {sp['sym']}» ما نزلتش: الأرقام ما اتأكدتش لحد {sp['until']}")
        return
    text = await asyncio.to_thread(build_spotlight, sp["sym"])
    if not text:
        return
    done.append(sp["key"])
    ss = state.get("spot_sent")
    if not ss or ss.get("day") != today:
        ss = state["spot_sent"] = {"day": today, "syms": []}
    if sp["sym"] not in ss["syms"]:
        ss["syms"].append(sp["sym"])
    kb = symbols_keyboard([sp["sym"]], False, BOT_USERNAME)
    for cid in list(state["channels"]):
        if not await send(bot, cid, text, markup=kb):
            state["channels"].remove(cid)
        await asyncio.sleep(SEND_DELAY)
    async def private_part():
        sent = (await broadcast(bot, state, text))[0] if sp.get("private", True) else 0
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"👀 «عين على {sp['sym']}» نزلت في {len(state['channels'])} جروب و{sent} في الخاص")
    background(private_part())


# 📋 After the session wrap: how every stock the bot named today closed (morning scenario picks and
# spotlights), up AND down, with official closes confirmed by two sources (owner's ask, 2026-12-15).
PICKS_FROM, PICKS_UNTIL = "15:10", "20:00"
PICKS_TRY = -1e9


def pick_close(sym: str, day: str) -> tuple[float, float] | None:
    """(close, day %) from Yahoo's history patched with TradingView only where the two agree,
    then a second, separate TradingView fetch must give the same close. Else None."""
    from .market import tv_quote, PRICE_TOL, MAX_DAY_MOVE
    hist = get_history(sym)
    if hist is None or not hist.attrs.get("confirmed") or hist.index[-1].strftime("%Y-%m-%d") != day:
        return None
    c = hist["Close"].dropna()
    last, prev = float(c.iloc[-1]), float(c.iloc[-2])
    q = tv_quote(sym)
    if not q or q.get("day") != day or abs(q["close"] - last) > PRICE_TOL * last or not prev:
        return None
    pct = (last / prev - 1) * 100
    return (last, pct) if abs(pct) <= MAX_DAY_MOVE else None


def close_on(sym: str, day: str) -> float | None:
    """Dated close corroborated by TradingView and Yahoo for the SAME session, not an official exchange feed."""
    from math import isfinite
    from .challenge_prices import known_close
    # Dated independently verified corrections, never substituted for another day.
    if (known := known_close(sym, day)) is not None:
        return known
    from .market import tv_quote
    import yfinance as yf

    def bars(q):
        if not q:
            return {}
        d = {}
        if q.get("day") and q.get("close") is not None and q.get("volume") is not None:
            d[q["day"]] = (q["close"], q["volume"])
        b1 = q.get("bar1") or {}
        if b1.get("day") and b1.get("Close") is not None and b1.get("Volume") is not None:
            d[b1["day"]] = (b1["Close"], b1["Volume"])
        if q.get("day2") and q.get("close2"):
            d[q["day2"]] = (q["close2"], 1)  # historical volume unavailable; corroboration required below
        return d
    try:
        a = bars(tv_quote(sym))
        time.sleep(0.3)
        b = bars(tv_quote(sym))
    except Exception:
        return None  # a broken quote must not block other holdings
    if day not in a or day not in b:
        # A three-bar quote cannot recover older missed sessions; request
        # dated history and require two matching observations plus Yahoo.
        try:
            from .market import tv_historical_closes
            a = tv_historical_closes(sym)
            time.sleep(0.3)
            b = tv_historical_closes(sym)
        except Exception:
            return None
    try:
        if day not in a or day not in b:
            return None
        pa, va = a[day]
        pb, vb = b[day]
        if (not all(isinstance(v, (float, int)) and not isinstance(v, bool) and isfinite(v) and v > 0
                    for v in (pa, pb, va, vb)) or abs(pa - pb) > 0.001 * pa):
            return None
    except (TypeError, ValueError, KeyError):
        return None
    px = pa
    try:
        y = yf.Ticker(f"{sym.upper()}.CA").history(period="1mo", auto_adjust=False)["Close"].dropna()
    except Exception:
        return None
    if y.empty:
        return None
    d0 = datetime.strptime(day, "%Y-%m-%d").date()
    for ts, v in y.items():
        if ts.date() == d0 and isfinite(float(v)) and abs(float(v) - px) <= 0.005 * px:
            return px
    return None


def tv_adjusted(sym: str, day: str) -> float | None:
    """TradingView's close for `day` as it shows it now (adjusted after bonus shares / splits), two fetches agree."""
    from .market import tv_quote

    def bars(q):
        if not q:
            return {}
        d = {q["day"]: q["close"]}
        if "bar1" in q:
            d[q["bar1"]["day"]] = q["bar1"]["Close"]
            d[q["day2"]] = q["close2"]
        return d
    a = bars(tv_quote(sym))
    time.sleep(0.3)
    b = bars(tv_quote(sym))
    if day in a and day in b and a[day] and abs(a[day] - b[day]) <= 0.001 * a[day]:
        return a[day]
    return None


def CH_players(state: dict) -> dict:
    return (state.get("challenge") or {}).get("players") or {}


def picks_sections(state: dict, today: str) -> list[tuple[str, list[str]]]:
    sc = state.get("scenario_syms") or {}
    if sc.get("day") == today:
        big, up, down = sc.get("big", []), sc.get("up", []), sc.get("down", [])
    else:  # scenario sent before these were stored: rebuild the upside picks from the record
        pre = state.get("pre", {})
        big = [p["sym"] for p in pre.get("big_open", []) if p.get("day") == today]
        up = [p["sym"] for p in pre.get("open", []) if p.get("day") == today and p["sym"] not in big][:4]
        down = []
    ss = state.get("spot_sent") or {}
    spots = ss.get("syms", []) if ss.get("day") == today else []
    if today == "2026-12-15":  # the 4 stocks were named in the groups today (video + «عين على»)
        spots = list(dict.fromkeys(spots + [sp["sym"] for sp in SPOTLIGHTS if sp["date"] == today]))
    return [("🚀 مرشحة الصبح لحركة كبيرة", big), ("📈 مرشحة الصبح لصعود عادي", up),
            ("📉 مرشحة الصبح للهبوط", down), ("👀 أسهم سلطنا عليها الضوء النهارده", spots)]


from .symbols import EXTRA_AR as EXTRA_NAMES


def build_picks_wrap(day: str, sections: list[tuple[str, list[str]]]) -> tuple[str, list[str]]:
    from .symbols import display
    lines = [f"📋 <b>الأسهم اللي ميكافيلي ذكرها النهارده — قفلت إزاي؟</b>",
             f"<i>{day} · بأسعار الإقفال الرسمية، متأكدة من مصدرين · الطالع والنازل</i>"]
    syms, up, down, missing = [], 0, 0, []
    for title, group in sections:
        rows = []
        for s in dict.fromkeys(group):
            r = pick_close(s, day)
            if not r:
                missing.append(s)
                continue
            last, pct = r
            up += pct > 0
            down += pct < 0
            arrow = "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"
            name = EXTRA_NAMES.get(s) if display(s) == s else display(s)
            rows.append(f"{arrow} <b>{s}</b> {escape(name or '')} · {px(last)} · {pct:+.2f}%")
            syms.append(s)
        if rows:
            lines += ["", f"<b>{title}:</b>"] + rows
    if not syms:
        return "", []
    lines += ["", f"🧾 الحصيلة: 🟢 {up} قفلوا طالعين · 🔴 {down} قفلوا نازلين"]
    if missing:
        lines.append("<i>ما ذكرناش: " + " · ".join(dict.fromkeys(missing)) + " — رقم الإقفال ما اتأكدش من مصدرين.</i>")
    lines += ["", "<i>بنعرض اللي طلع واللي نزل علشان السجل يبقى حقيقي. يوم واحد مش حكم، "
              "والترشيحات بتتتابع 5 جلسات. مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines), list(dict.fromkeys(syms))[:8]


async def picks_wrap(bot: Bot, state: dict, today: str, hm: str) -> None:
    global PICKS_TRY
    if (state.get("last_picks_wrap") == today or state.get("last_wrap") != today
            or not (PICKS_FROM <= hm <= PICKS_UNTIL) or time.monotonic() - PICKS_TRY < 600):
        return
    PICKS_TRY = time.monotonic()
    sections = picks_sections(state, today)
    if not any(g for _, g in sections):
        state["last_picks_wrap"] = today
        return
    text, syms = await asyncio.to_thread(build_picks_wrap, today, sections)
    if not text:
        if hm >= "19:30":
            state["last_picks_wrap"] = today
        return
    state["last_picks_wrap"] = today
    for cid in list(state["channels"]):
        await send(bot, cid, text, markup=symbols_keyboard(syms, False, BOT_USERNAME))
        await asyncio.sleep(SEND_DELAY)
    log.info("picks wrap posted: %s", ", ".join(syms))


# 🎬 One-off video posts in the groups (owner's orders). Each once (state["oneoff_done"]), VIP group skipped.
# The file is uploaded once; the other groups get Telegram's file_id (fast, no re-upload).
VIDEO_POSTS = [
    {"key": "vid_4stocks_20261215", "date": "2026-12-15", "from": "09:50", "until": "20:00",
     "file": "videos/machiavelli_4stocks_v2.mp4", "w": 768, "h": 576, "name": "صاروا 4",
     "caption": ("⚽📉 <b>صاروا 4… والكورة ضاعت!</b>\n"
                 "أجواء · الزيوت المستخلصة · العالمية للاستثمار والتنمية · فيركيم\n"
                 "البورصة وقعت… وهنا تدخّل ميكافيلي بالتحليل الفني 🧠\n\n"
                 "📲 @Machiavelli_Borsa_bot\n"
                 "<i>⚠️ فيديو للترفيه والمتابعة، مش توصية شراء أو بيع. القرار قرارك.</i>")},
    # 2026-12-16: the bot explainer (11 tools), owner asked to post it in the groups.
    {"key": "vid_explainer_20261216", "date": "2026-12-16", "from": "10:00", "until": "20:00",
     "file": "videos/mika_explainer.mp4", "w": 1080, "h": 1920, "name": "شرح ميكا",
     "caption": ("🤖 <b>إنت نايم… وميكا صاحي</b>\n"
                 "في دقيقة ونص: الـ 11 أداة اللي جوه بوت ميكافيلي البورصة 👇\n\n"
                 "🔍 تحليل أي سهم باسمه زي ما بتنطقه\n"
                 "🌅 سيناريو الصبح قبل الجلسة\n"
                 "🚦 حالة الجلسة لحظة بلحظة\n"
                 "🚀 الحركات اللحظية ±3% و±6%\n"
                 "🎲 رادار المضاربة · 🔔 تنبيه السعر · 💼 محفظتك\n"
                 "⚖️ قارن سهمين · 📰 الأخبار · 💡 اسأل ميكا · 🎯 سجل بأمانة\n\n"
                 "✅ ولا رقم إلا لما يتأكد من مصدرين، ولو مش متأكد بيسكت.\n"
                 "🆓 كله ببلاش — دوس Start 👇\n"
                 "📲 @Machiavelli_Borsa_bot\n\n"
                 "<i>⚠️ ده مش توصية شراء أو بيع. القرار قرارك.</i>")},
    # 2026-12-27: the 3D academy film (support, resistance, breakout, stop loss, the candle), owner asked for it in the groups.
    {"key": "vid_academy_20261227", "date": "2026-12-27", "from": "08:20", "until": "20:00",
     "file": "videos/machiavelli_academy.mp4", "w": 1920, "h": 1080, "name": "رحلة السهم",
     "caption": ("🚕 <b>لو الشارت كان طريق… كنت هتعرف تسوق؟</b>\n\n"
                 "ركبنا تاكسي مصري على شارت سهم، وفي دقيقة شرحنا اللي بيلخبط ناس كتير:\n\n"
                 "🟢 الدعم: السعر نزل له قبل كده ورجع طلع\n"
                 "🔴 المقاومة: السعر وصلها ومقدرش يعدّي\n"
                 "💥 الاختراق: المقاومة لما تتكسر وتبقى دعم\n"
                 "🛑 وقف الخسارة: تخرج فين لو السهم عكسك\n"
                 "🕯 والشمعة: تقراها إزاي\n\n"
                 "عندك سؤال؟ اكتبه لميكا بالبلدي زي ما بتقوله لصاحبك 👇\n"
                 "📲 @Machiavelli_Borsa_bot\n\n"
                 "<i>⚠️ فيديو تعليمي، مش توصية شراء أو بيع. القرار قرارك.</i>")},
]


async def video_post(bot: Bot, state: dict, today: str, hm: str) -> None:
    done = state.setdefault("oneoff_done", [])
    for v in VIDEO_POSTS:
        if today != v["date"] or not (v["from"] <= hm <= v["until"]) or v["key"] in done:
            continue
        done.append(v["key"])  # once, even if a send fails
        sent, file_id = 0, None
        vip = M.vip_ids(state)
        for cid in list(state["channels"]):
            if cid in vip:
                continue
            try:
                kw = dict(caption=v["caption"], parse_mode=ParseMode.HTML, supports_streaming=True,
                          width=v["w"], height=v["h"], read_timeout=180, write_timeout=180)
                if file_id:
                    await bot.send_video(cid, file_id, **kw)
                else:
                    with open(v["file"], "rb") as f:
                        msg = await bot.send_video(cid, f, **kw)
                    if msg and msg.video:
                        file_id = msg.video.file_id
                sent += 1
            except TelegramError as e:
                log.warning("video post %s to %s failed: %s", v["key"], cid, e)
            await asyncio.sleep(SEND_DELAY)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"🎬 فيديو «{v['name']}» نزل في {sent} جروب/قناة")


# One-off "2027 outlook" posts in the groups (owner's order, 2026-12-15, after the close), in a plain,
# professional style (owner: no emojis at the start of lines). Owner's format ("current price → expected"), but
# honest: the high target is labelled the optimistic scenario, with the normal scenario and the condition.
# Prices = today's official close, confirmed by Yahoo + a separate TradingView fetch and within 15% of the 14-12
# close the targets were set on (split / bad data → left out). Too few confirmed → nothing posted, admin told.
# Items: (symbol, name, 14-12 close, normal scenario, optimistic scenario, "gets there if…")
FORECAST_POSTS = [
    {"key": "fc2027_20261215", "date": "off", "from": "17:00", "until": "20:00", "min": 12,
     "title": "حسب توقعي لبعض الأسهم في 2027 (الجزء الأول)", "items": [
        ("TMGH", "طلعت مصطفى", 84.01, 115, 168, "استمرار نمو المبيعات المسبقة والفنادق"),
        ("PHDC", "بالم هيلز", 11.0, 15.5, 22, "اختراق قمة السنة 16.43"),
        ("EMFD", "إعمار مصر", 12.36, 17, 24.7, "استمرار مبيعات مراسي ومشاريع الساحل"),
        ("HELI", "مصر الجديدة للإسكان", 6.1, 8.5, 12.2, "تنفيذ بيع الأراضي / شراكة هليوبوليس الجديدة"),
        ("MASR", "مدينة مصر", 6.03, 8.3, 12, "توقف النزول واستمرار المبيعات"),
        ("COMI", "التجاري الدولي", 124.98, 165, 210, "خفض الفائدة؛ سهم قيادي كبير والدبل فيه صعب"),
        ("HRHO", "إي إف جي هيرميس", 24.41, 33, 46, "زيادة نشاط السوق والطروحات"),
        ("FWRY", "فوري", 17.5, 24, 33, "استمرار نمو المدفوعات الرقمية"),
        ("ABUK", "أبو قير للأسمدة", 68.0, 88, 120, "ارتفاع أسعار اليوريا العالمية"),
        ("EGAL", "مصر للألومنيوم", 277.05, 360, 500, "بقاء سعر الألومنيوم العالمي مرتفع"),
        ("SWDY", "السويدي إليكتريك", 107.55, 145, 200, "استمرار عقود البنية التحتية والتصدير"),
        ("ISPH", "ابن سينا فارما", 9.15, 13, 18.3, "ارتداد بعد هبوط الـ 3 شهور الماضية"),
        ("GBCO", "جي بي كوربوريشن", 19.29, 26, 38, "تعافي مبيعات السيارات"),
        ("AMOC", "أموك", 10.77, 14, 19, "تحسن هوامش التكرير"),
        ("RAYA", "راية القابضة", 5.9, 8.5, 12, "استمرار نمو الشركات التابعة"),
     ],
     "note": "الأقرب للسيناريو المتفائل لو السوق تعافى: العقارات وابن سينا وجي بي ومصر للألومنيوم (مكررات ربحية "
             "منخفضة وبعيدة عن قممها)."},
    {"key": "fc2027b_20261215", "date": "off", "from": "18:00", "until": "20:30", "min": 15,
     "title": "حسب توقعي لبعض الأسهم في 2027 (الجزء الثاني)", "items": [
        ("CIEB", "كريدي أجريكول", 22.95, 30, 42, "خفض الفائدة مع ثبات الأرباح"),
        ("ADIB", "أبوظبي الإسلامي مصر", 45.2, 60, 85, "استمرار نمو المحفظة الائتمانية"),
        ("HDBK", "بنك التعمير والإسكان", 95.06, 125, 175, "استمرار الأرباح الحالية (مكرر منخفض)"),
        ("CCAP", "القلعة", 5.59, 7.5, 10.5, "استقرار أرباح المصرية للتكرير"),
        ("EFIH", "إي فاينانس", 23.59, 30, 40, "نمو الإيرادات يبرر المكرر المرتفع"),
        ("BTFH", "بلتون", 2.09, 2.8, 4.0, "تحسن الربحية؛ مكرر مرتفع ومخاطرة أعلى"),
        ("OCDI", "سوديك", 23.16, 31, 44, "استمرار المبيعات بعد هبوط 24%"),
        ("MFPC", "موبكو", 36.16, 46, 64, "ارتفاع أسعار الأسمدة وثبات الغاز"),
        ("SKPC", "سيدي كرير", 14.53, 18.5, 25, "تحسن هوامش البتروكيماويات"),
        ("ETEL", "المصرية للاتصالات", 136.0, 165, 210, "نمو الإيرادات؛ جزء من الأرباح الأخيرة استثنائي"),
        ("EAST", "الشرقية للدخان", 33.29, 40, 50, "سهم دفاعي، الدبل غير متوقع"),
        ("JUFO", "جهينة", 21.05, 28, 38, "تحسن الهوامش بعد هبوط 21%"),
        ("ORWE", "النساجون الشرقيون", 22.34, 30, 42, "نمو التصدير"),
        ("CLHO", "مستشفى كليوباترا", 12.21, 16, 22, "توسعات جديدة وتحسن الأرباح"),
        ("EFID", "إيديتا", 21.2, 27, 38, "تعافي الهوامش"),
        ("CIRA", "سيرا للتعليم", 36.78, 46, 62, "زيادة أعداد الطلاب والجامعات الجديدة"),
        ("ACGC", "العربية لحليج الأقطان", 13.5, 17.5, 24, "استمرار الأرباح الحالية"),
        ("EXPA", "بنك تنمية الصادرات", 12.8, 17, 24, "ارتداد بعد هبوط 38%"),
        ("MTIE", "إم إم جروب", 6.63, 8.5, 12, "نمو مبيعات الأجهزة والسيارات"),
     ],
     "note": "في القائمة دي أسهم دفاعية (الشرقية والمصرية للاتصالات) أهدافها أقل، وأسهم مضاربية (بلتون) مخاطرتها أعلى."},
]
FC_TRY: dict[str, float] = {}


def forecast_price(sym: str, ref: float, today: str) -> float | None:
    """Today's close, only if Yahoo's history (patched + confirmed) and a separate TradingView fetch agree."""
    from .market import tv_quote, PRICE_TOL
    hist = get_history(sym)
    if hist is None or not hist.attrs.get("confirmed") or hist.index[-1].strftime("%Y-%m-%d") != today:
        return None
    last = float(hist["Close"].dropna().iloc[-1])
    q = tv_quote(sym)
    if not q or q.get("day") != today or not last or abs(q["close"] - last) > PRICE_TOL * last:
        return None
    if abs(last / ref - 1) > 0.15:
        log.warning("forecast %s: %.3f too far from the reference close %.3f", sym, last, ref)
        return None
    return last


def build_forecast(f: dict, today: str, prices: dict[str, float]) -> list[str]:
    """The post as Telegram messages (split under 4096 chars), or [] if too few prices are confirmed."""
    rows = [it for it in f["items"] if prices.get(it[0])]
    if len(rows) < f["min"]:
        return []
    head = [f"<b>{escape(f['title'])}</b>",
            f"السعر الحالي = إقفال جلسة {today[8:]}/{today[5:7]} الرسمي، مؤكد من مصدرين. الأهداف حتى نهاية 2027.", ""]
    blocks = []
    for sym, name, _ref, base, bull, cond in rows:
        p = prices[sym]
        blocks.append(f"<b>{escape(name)} ({sym})</b> — السعر الحالي {px(p)}\n"
                      f"متوقع يروح {px(bull)} ({(bull / p - 1) * 100:+.0f}%) في السيناريو المتفائل، "
                      f"والسيناريو العادي {px(base)} ({(base / p - 1) * 100:+.0f}%)\n"
                      f"الشرط: {escape(cond)}")
    tail = ["", escape(f["note"]),
            "السيناريو العادي هو الأقرب للواقع لأغلب الأسهم. السيناريو المتفائل يحتاج خفض الفائدة واستقرار الجنيه "
            "ودخول سيولة جديدة، وأي تعويم أو رفع للفائدة يؤجل الأهداف.",
            "",
            "<i>تنويه: توقعات وسيناريوهات وليست وعدًا بالصعود، وليست توصية بالشراء أو البيع. "
            "وزّع استثماراتك والتزم بوقف الخسارة.</i>"]
    msgs, cur = [], "\n".join(head)
    for blk in blocks:
        if len(cur) + len(blk) + 2 > 3800:
            msgs.append(cur)
            cur = blk
        else:
            cur += ("\n\n" if not cur.endswith("\n") else "\n") + blk
    t = "\n".join(tail)
    if len(cur) + len(t) + 1 > 4000:
        msgs.append(cur)
        cur = t.lstrip("\n")
    else:
        cur += "\n" + t
    msgs.append(cur)
    return msgs


async def forecast_post(bot: Bot, state: dict, today: str, hm: str) -> None:
    for f in FORECAST_POSTS:
        await forecast_one(bot, state, today, hm, f)


async def forecast_one(bot: Bot, state: dict, today: str, hm: str, f: dict) -> None:
    done = state.setdefault("oneoff_done", [])
    if (today != f["date"] or hm < f["from"] or f["key"] in done
            or time.monotonic() - FC_TRY.get(f["key"], -1e9) < 120):
        return
    FC_TRY[f["key"]] = time.monotonic()
    if hm > f["until"]:
        done.append(f["key"])
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"⚠️ بوست «{f['title']}» ما نزلش: الأسعار ما اتأكدتش لحد {f['until']}")
        return
    prices = {}
    for sym, _n, ref, *_ in f["items"]:
        p = await asyncio.to_thread(forecast_price, sym, ref, today)
        if p:
            prices[sym] = p
    msgs = build_forecast(f, today, prices)
    if not msgs:
        log.warning("forecast %s: only %d prices confirmed", f["key"], len(prices))
        return
    done.append(f["key"])
    kb = symbols_keyboard([it[0] for it in f["items"] if it[0] in prices][:6], False, BOT_USERNAME)
    sent = 0
    for cid in await groups_only(bot, state):
        ok = True
        for i, m in enumerate(msgs):
            ok = bool(await send(bot, cid, m, markup=kb if i == len(msgs) - 1 else None)) and ok
            await asyncio.sleep(SEND_DELAY)
        sent += ok
    left = [it[0] for it in f["items"] if it[0] not in prices]
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"📅 «{f['title']}» نزلت في {sent} جروب"
                               + (f" (اتشال لعدم تأكيد السعر: {', '.join(left)})" if left else ""))


# 🗓 One-off company-events posts (coupons, general assemblies, free shares), gathered from published EGX
# disclosures as reported by Mubasher / Youm7 (sources named in the post). Dates and amounts copied as published;
# no prices, no advice. Sent once to the groups, tracked in state["oneoff_done"].
CORP_POSTS = [
    {"key": "corp_20261216", "date": "2026-12-16", "from": "10:30", "until": "14:20",
     "syms": ["ZEOT", "EFIH", "CIRA", "CAED"],
     "text": (
         "🗓 <b>أجندة الشركات: كوبونات وجمعيات وأسهم مجانية</b>\n\n"
         "⏰ <b>النهارده الأربعاء 16 ديسمبر آخر يوم:</b>\n"
         "• <b>مطاحن مصر العليا (UEFM):</b> آخر يوم شرا للي عاوز ياخد الكوبون رقم 31، بواقع 18 جنيه للسهم، "
         "والصرف من 21 ديسمبر.\n"
         "• <b>المصرية العربية «ثمار» للوساطة:</b> آخر يوم لحق التوزيع المجاني، سهم مجاني لكل 4 أسهم، "
         "والسهم يتداول بسعر مرجعي جديد من بكرة الخميس 17 ديسمبر.\n\n"
         "🏛 <b>بكرة الخميس 17 ديسمبر، جمعيات عامة عادية:</b>\n"
         "• <b>الزيوت المستخلصة (ZEOT):</b> نتايج سنة 2025/2026 (المنتهية 30 يونيو) وقايمة التوزيعات المقترحة.\n"
         "• <b>القاهرة للخدمات التعليمية (CAED):</b> قوايم سنة 2025/2026 (المنتهية 31 أغسطس) وتشكيل مجلس الإدارة.\n\n"
         "💰 <b>كوبونات جاية:</b>\n"
         "• <b>سيرا للتعليم (CIRA):</b> الحق لحد نهاية جلسة الاثنين 21 ديسمبر، كوبون رقم 30 بحوالي 0.535 جنيه "
         "للسهم، والصرف من 24 ديسمبر.\n"
         "• <b>قناة السويس لتوطين التكنولوجيا (SCTS):</b> الحق لحد نهاية جلسة الخميس 24 ديسمبر، كوبون رقم 28 "
         "بـ 6.3 جنيه للسهم، والصرف من 29 ديسمبر.\n"
         "• <b>إي فاينانس (EFIH):</b> الحق لحد نهاية جلسة الأحد 27 ديسمبر، كوبون رقم 20 بحوالي 0.114 جنيه "
         "للسهم، والصرف من 30 ديسمبر.\n\n"
         "💡 <b>تفكرة:</b> عشان تاخد الكوبون لازم تكون شاري السهم لحد نهاية جلسة «آخر يوم للحق». "
         "وتاني يوم السهم بيفتح بعد خصم قيمة الكوبون، فالنزول ده مش خسارة حقيقية.\n\n"
         "<i>المصدر: إفصاحات البورصة المصرية زي ما نشرتها «مباشر» و«اليوم السابع». "
         "قبل أي قرار اتأكد من الإفصاح الرسمي ومن شركة السمسرة. ده مش توصية شراء أو بيع.</i>")},
]

# 📚 Short-selling explainer series (owner's order 2026-12-17): 4 educational posts during the session, groups only,
# each once (state["oneoff_done"]). The only numbers are clearly-marked examples, plus GameStop's widely reported
# Jan-2021 figures. No advice, no stock named for Egypt.
SHORT_FOOT = ("\n\n<i>شرح تعليمي بس، مش توصية شراء أو بيع. وقبل أي حاجة اسأل شركة السمسرة بتاعتك "
              "عن المتاح لحسابك وشروطه.</i>")
CORP_POSTS += [
    {"key": "short_1_20261217", "date": "2026-12-17", "from": "10:40", "until": "11:35",
     "label": "شرح الشورت 1/4", "syms": [],
     "text": (
         "📚 <b>الشورت سيلنج ببساطة (1 من 4)</b>\n\n"
         "كلنا متعودين نشتري الأول ونبيع بعدين. الشورت سيلنج (البيع على المكشوف) بالعكس: "
         "<b>بتبيع الأول سهم مش معاك، وتشتريه بعدين.</b>\n\n"
         "إزاي تبيع حاجة مش معاك؟ بتستلف الأسهم من حد عنده (عن طريق شركة السمسرة)، تبيعها في السوق، "
         "وبعدين لازم تشتريها تاني من السوق وترجّعها لصاحبها.\n\n"
         "<b>مثال بأرقام افتراضية:</b>\n"
         "استلفت 100 سهم وبعتهم بـ 10 جنيه، يعني قبضت 1,000 جنيه.\n"
         "لو السهم نزل لـ 8: تشتري الـ 100 بـ 800 وترجّعهم. الفرق 200 جنيه مكسب.\n"
         "لو السهم طلع لـ 15: لازم تشتري بـ 1,500. يعني خسرت 500 جنيه.\n"
         "وفي الحالتين لسه هتدفع عمولة، وكمان تمن استلاف الأسهم طول ما هي معاك.\n\n"
         "يعني اللي بيعمل شورت بيكسب لما السهم <b>ينزل</b>، وبيخسر لما <b>يطلع</b>.\n"
         "الساعة 11:40 هنتكلم في أخطر حاجة فيه: ليه خسارته ممكن تبقى أكبر من الفلوس اللي دخل بيها."
         + SHORT_FOOT)},
    {"key": "short_2_20261217", "date": "2026-12-17", "from": "11:40", "until": "12:35",
     "label": "شرح الشورت 2/4", "syms": [],
     "text": (
         "📚 <b>ليه خسارة الشورت ملهاش سقف؟ (2 من 4)</b>\n\n"
         "لو اشتريت سهم بـ 10 جنيه، أسوأ حاجة إنه يوصل صفر. يعني أقصى خسارة 100% من فلوسك، وخلاص.\n\n"
         "لكن لو بعت شورت بـ 10:\n"
         "السهم بقى 20، خسرت 100%.\n"
         "بقى 30، خسرت 200%.\n"
         "بقى 50، خسرت 400%.\n"
         "مفيش رقم بيوقف عنده، لأن السعر نظريًا ممكن يفضل يطلع.\n\n"
         "<b>وفيه 3 حاجات بتزوّد الوجع:</b>\n"
         "<b>طلب التغطية (مارجن كول):</b> لو السهم طلع ضدك، السمسار هيطلب منك تحط فلوس زيادة. "
         "ما حطيتش؟ يقفل مركزك بالعافية، وغالبًا في أوحش سعر.\n"
         "<b>تكلفة الاستلاف:</b> بتدفعها كل يوم المركز مفتوح، فالوقت نفسه بيبقى ضدك.\n"
         "<b>صاحب الأسهم ممكن يطلبها:</b> لو اللي سلّفك عاوز أسهمه، ممكن تضطر تقفل قبل ما فكرتك تتحقق.\n\n"
         "الشاري بيقدر يستنى سنة على سهمه. اللي عامل شورت ساعات ما يقدرش يستنى أسبوع.\n"
         "الساعة 12:40: أشهر مرة الشورت قلب فيها على أصحابه."
         + SHORT_FOOT)},
    {"key": "short_3_20261217", "date": "2026-12-17", "from": "12:40", "until": "13:35",
     "label": "شرح الشورت 3/4", "syms": [],
     "text": (
         "📚 <b>الشورت سكويز: لما الصيّاد يبقى هو الفريسة (3 من 4)</b>\n\n"
         "لما ناس كتير تكون عاملة شورت على نفس السهم، والسعر يبتدي يطلع، كل واحد فيهم بيضطر "
         "<b>يشتري</b> عشان يقفل خسارته. الشرا ده بيطلّع السعر أكتر، فاللي بعده يضطر يشتري، وهكذا. "
         "ده اسمه الشورت سكويز (العصرة).\n\n"
         "<b>أشهر مثال: سهم GameStop الأمريكاني، يناير 2021.</b>\n"
         "السهم كان أقل من 20 دولار أول الشهر، وكان عليه شورت أكتر من عدد أسهمه المتاحة للتداول.\n"
         "مستثمرين أفراد اتجمعوا على منتدى Reddit واشتروا، فابتدت العصرة.\n"
         "يوم 28 يناير السهم لمس 483 دولار في نفس الجلسة.\n"
         "صندوق Melvin Capital، من أكبر اللي كانوا عاملين شورت، خسر حوالي 53% من فلوسه في يناير لوحده، "
         "واحتاج حوالي 2.75 مليار دولار من صناديق تانية عشان يكمّل.\n\n"
         "<b>بس خد بالك:</b> السهم نزل بعدها بسرعة جامدة، وناس كتير اشترت فوق وخسرت هي كمان. "
         "العصرة حركة عنيفة ومؤقتة غالبًا، مش طريقة مضمونة لأي حد."
         + SHORT_FOOT)},
    {"key": "short_4_20261217", "date": "2026-12-17", "from": "13:40", "until": "14:25",
     "label": "شرح الشورت 4/4", "syms": [],
     "text": (
         "📚 <b>طب وفي مصر؟ وإيه اللي لازم تعرفه (4 من 4)</b>\n\n"
         "البيع على المكشوف عندنا مش مفتوح لأي حد على أي سهم. مسموح بقواعد الرقابة المالية، "
         "من خلال شركات سمسرة معيّنة، وعلى أسهم محددة بس، ومحتاج اتفاق خاص مع شركة السمسرة. "
         "وعشان كده استخدامه عندنا لسه محدود.\n\n"
         "<b>غلطة منتشرة:</b> ناس كتير بتقول «عملت شورت» وهي قصدها إنها باعت أسهمها اللي معاها "
         "عشان تشتريها تاني أرخص. ده مش شورت. ده بيع عادي لأسهم انت مالكها، وأقصى حاجة فيه إن السهم "
         "يطلع من غيرك. في الشورت الحقيقي انت بايع حاجة مش معاك، ولازم ترجّعها.\n\n"
         "<b>لو حد عرض عليك تعمل شورت، اسأل نفسك الأول:</b>\n"
         "1. أنا فاهم إن خسارتي ممكن تعدّي فلوسي كلها؟\n"
         "2. تكلفة الاستلاف كام في اليوم، والعمولة كام؟\n"
         "3. لو السهم طلع ضدي، عندي فلوس للتغطية؟ ولا هيقفلوا عليا؟\n"
         "4. هخرج عند أنهي سعر لو غلطت؟\n"
         "لو مش عارف إجابة واحدة منهم، يبقى لسه مش وقته.\n\n"
         "أي سؤال عن الشورت ابعته لميكا في الخاص، والصورة الكاملة في 3 كلمات: "
         "<b>مكسبه محدود، وخسارته مفتوحة.</b>"
         + SHORT_FOOT)},
]

# 🤝 Owner's message to everyone (2026-12-18, owner's order: groups + subscribers, at once): calm answer to the
# criticism of the last days; names no one.
NEW_20261227 = (
    "🆕 <b>الجديد في ميكا</b>\n\n"
    "<b>للكل ومجاني:</b>\n\n"
    "<b>قارن ميكا.</b> ابعت للبوت «قارن COMI ETEL» أو بالأسامي «قارن فوري جهينة»، وهتطلعلك أرقام السهمين جنب بعض: "
    "السعر، مدى 52 أسبوع، مكرر الربحية، عائد التوزيعات، نمو صافي الربح، ونطاق السعر العادل. "
    "وأي رقم المصدرين مش متفقين عليه بيتكتب «—» بدل ما يتخمّن.\n\n"
    "<b>الأكثر سؤالًا.</b> ابعت «الأكثر سؤالا» أو /trend وتشوف الأسهم اللي الناس سألت عنها في البوت آخر يومين، "
    "بعدد الأشخاص الحقيقي.\n\n"
    "وده جنب اللي نزل الأيام اللي فاتت: تحدي ميكا بفلوس افتراضية (ابعت «تحدي»)، والسعر العادل لأكبر 180 سهم (/fair).\n\n"
    "<b>👑 لمشتركين ميكا برو:</b>\n\n"
    "<b>أول بأول.</b> أي سهم يعدّي ±3٪ أو ±6٪ وقت الجلسة، وكل خبر مهم عن البورصة المصرية، بيوصلك في الخاص قبل الجروبات.\n\n"
    "<b>متابعاتك بالسعر العادل.</b> كل يوم بعد ما قايمة الـ 180 تتحسب، رسالة فيها الأسهم اللي بتتابعها أو في محفظتك، "
    "ومكان سعرها من نطاق التقدير، ومين فيهم بقى تحت أقل تقدير أو فوق أعلى تقدير.\n\n"
    "<b>المقارنة الموسعة.</b> لحد 4 أسهم مرة واحدة، ومعاها العائد على حقوق الملكية والهوامش والديون ووسيط طرق التقييم.\n\n"
    "كل الأرقام من مصدرين لازم يتفقوا، والتقدير مش هدف سعري. مش توصية بشرا أو بيع."
)
CORP_POSTS += [
    {"key": "new_20261227", "date": "2026-12-27", "from": "16:10", "until": "18:10",
     "label": "رسالة الجديد في ميكا", "syms": [], "private": True, "main": True, "bot_button": "⚖️ جرّب قارن ميكا",
     "text": NEW_20261227,
     "dm_kb": InlineKeyboardMarkup([[InlineKeyboardButton("⚖️ قارن سهمين", callback_data="cmp"),
                                     InlineKeyboardButton("🔥 الأكثر سؤالًا", callback_data="tr")],
                                    [InlineKeyboardButton("👑 ميكا برو", callback_data="pro")]])},
]
CORP_POSTS += [
    {"key": "owner_msg_20261218", "date": "2026-12-18", "from": "14:00", "until": "21:00",
     "label": "رسالة التوضيح", "syms": [], "private": True,
     "text": (
         "🤝 <b>كلمة للكل</b>\n\n"
         "بخصوص الكلام اللي اتقال الأيام اللي فاتت، حابين نوضح كام حاجة بهدوء.\n\n"
         "ميكا من أول يوم مش جروب توصيات، ولا عمرنا قلنا لحد اشتري أو بيع. اللي بنعمله إننا بنوريك الأرقام "
         "من مصدرين، وبنشرح تتعامل إزاي: يعني إيه وقف خسارة، إزاي تحسب متوسطك، إمتى تبقى حذر، وإيه اللي "
         "بيحصل في الجلسة وقت ما بيحصل.\n\n"
         "وأغلب ده مجاني ولسه مجاني: الأسعار، التنبيهات، حالة الجلسة، الأخبار، الحاسبة، وأسئلتك لميكا في الخاص. "
         "اللي عاوز أدوات زيادة ليه اختيار، واللي مش عاوز البوت المجاني موجود زي ما هو.\n\n"
         "إحنا بشر وممكن نغلط، وبنعرض سجلنا كامل بالصح والغلط عشان كده. بس الفرق كبير بين حد بيغلط وهو "
         "بيحاول يساعد، وحد مستني أي غلطة عشان يهد.\n\n"
         "القرار في الآخر قرارك إنت، وفلوسك مسؤوليتك. إحنا دورنا نخليك تشوف أوضح قبل ما تقرر.\n\n"
         "شكرًا لكل حد فاهم ده ومكمل معانا 🤝")},
]


async def corp_posts(bot: Bot, state: dict, today: str, hm: str) -> None:
    done = state.setdefault("oneoff_done", [])
    for f in CORP_POSTS:
        if today != f["date"] or not (f["from"] <= hm <= f["until"]) or f["key"] in done:
            continue
        done.append(f["key"])
        kb = symbols_keyboard(f["syms"], False, BOT_USERNAME) if f.get("syms") else None
        if f.get("bot_button"):
            kb = InlineKeyboardMarkup([[InlineKeyboardButton(f["bot_button"], url=f"https://t.me/{BOT_USERNAME}?start=new")]])
        sent = 0
        gid = MG.S(state).get("chat") if f.get("main") else None
        for cid in (await groups_only(bot, state)) + ([gid] if gid else []):
            sent += bool(await send(bot, cid, f["text"], markup=kb))
            await asyncio.sleep(SEND_DELAY)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"🗓 {f.get('label', 'أجندة الشركات')} نزلت في {sent} جروب"
                                   + (" + المشتركين في الخاص" if f.get("private") else ""))
        if f.get("private"):
            background(broadcast(bot, state, f.get("dm_text") or f["text"], f.get("dm_kb")))


NEWS_EVERY = 15 * 60
NEWS_LAST = -1e9


async def news_job(bot: Bot, state: dict, hm: str, weekend: bool = False) -> None:
    """📰 New Egypt market news → groups (max 4 a day; Fri/Sat max 3, owner 2026-12-26: «مفيش أخبار وقت الإجازة»),
    checked every 15 minutes 08:30–20:00."""
    global NEWS_LAST
    if not ("08:30" <= hm <= "20:00") or time.monotonic() - NEWS_LAST < NEWS_EVERY:
        return
    NEWS_LAST = time.monotonic()
    from . import news as N
    items = await asyncio.to_thread(N.new_for_groups, state, 3 if weekend else None)
    for x in items:
        syms = N.stocks_of(x)
        kb = symbols_keyboard(syms[:4], False, BOT_USERNAME) if syms else None
        for cid in await groups_only(bot, state):
            await send(bot, cid, N.post_text(x), markup=kb)
            await asyncio.sleep(SEND_DELAY)


FB_LAST = -1e9


async def fb_job(state: dict) -> None:
    """📘 One news post on the Facebook page when due (checked every 3 minutes)."""
    global FB_LAST
    from . import facebook as FB
    if time.monotonic() - FB_LAST < FB.CHECK_EVERY or not FB.hook(state):
        return
    FB_LAST = time.monotonic()
    title = await asyncio.to_thread(FB.run_once, state)
    if title:
        log.info("facebook post: %s", title)


S_MORNING_FROM = "09:45"
MORNING_TRY = -1e9


async def morning_post(bot: Bot, state: dict, today: str) -> None:
    """☀️ Every session day before the open: last close, today's EGX30 levels, what to watch.
    Groups + subscribers. Retries every 3 minutes until 10:00; if never confirmed, nothing is sent."""
    global MORNING_TRY
    if time.monotonic() - MORNING_TRY < 180:
        return
    MORNING_TRY = time.monotonic()
    from .session import build_morning
    text = await asyncio.to_thread(build_morning)
    if not text:
        log.warning("morning message not confirmed yet (two sources) — retrying until 10:00")
        return
    state["last_morning"] = today
    log.info("morning message sent to %d groups", len(state["channels"]))
    for cid in list(state["channels"]):
        if not await send(bot, cid, text):
            state["channels"].remove(cid)
        await asyncio.sleep(SEND_DELAY)
    await to_main(bot, state, text)
    background(broadcast(bot, state, text))


BACKGROUND: set = set()


def background(coro) -> None:
    """Send to all subscribers without blocking the update loop (the bot keeps answering meanwhile)."""
    task = asyncio.create_task(coro)
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)


STATUS_TRY = -1e9
STATUS_RED_CHECK = -1e9
LEVEL_RANK = {"green": 0, "yellow": 1, "orange": 2, "red": 3}


async def session_status(bot: Bot, state: dict, today: str, hm: str) -> None:
    """🚦 Live session status (calm / careful / selling pressure / dangerous) with confirmed numbers:
    in groups at session.SLOTS, privately to subscribers at session.PRIVATE_SLOTS, and right away
    (groups + private, once a day) if the session turns 🔴 dangerous between slots."""
    from . import session as S
    global STATUS_TRY, STATUS_RED_CHECK
    st = state.setdefault("status", {})
    if st.get("date") != today:
        st.clear()
        st.update(date=today, slots=[], red=False, level="")
    slot = max((x for x in S.SLOTS if x <= hm), default=None)
    due = slot and hm <= "14:25" and slot not in st["slots"]
    red_check = (not st["red"] and "10:20" <= hm <= "14:15"
                 and time.monotonic() - STATUS_RED_CHECK > 900)
    if not due and not red_check:
        return
    if due and time.monotonic() - STATUS_TRY < 180:
        return
    STATUS_TRY = time.monotonic()
    STATUS_RED_CHECK = time.monotonic()
    text, lv = await asyncio.to_thread(S.build_status, hm)
    if not text:
        return
    escalate = lv == "red" and not st["red"]
    if not due and not escalate:
        return
    if due:
        st["slots"].append(slot)
    if lv == "red":
        st["red"] = True
    st["level"] = lv
    for cid in list(state["channels"]):
        if not await send(bot, cid, text):
            state["channels"].remove(cid)
        await asyncio.sleep(SEND_DELAY)
    private = escalate or (due and slot in S.PRIVATE_SLOTS)
    if private:
        background(broadcast(bot, state, text))
    log.info("session status %s (%s): groups=%d private=%s", slot, lv, len(state["channels"]), private)


async def group_pulse(bot: Bot, state: dict, weekly: bool) -> None:
    text, syms = await asyncio.to_thread(build_pulse, weekly)
    log.info("%s: %s", "weekly wrap" if weekly else "market pulse", "posted " + ", ".join(syms) if text else "not confirmed")
    if not text:
        return
    for cid in list(state["channels"]):
        if not await send(bot, cid, text, markup=symbols_keyboard(syms, False, BOT_USERNAME)):
            state["channels"].remove(cid)
        await asyncio.sleep(SEND_DELAY)


async def post_intro(bot: Bot, state: dict, chat_id: int) -> None:
    if chat_id in M.vip_ids(state):
        return
    if chat_id < 0 and chat_id not in state["channels"] and chat_id != MG.S(state).get("chat"):
        state["channels"].append(chat_id)
    text, kb = subscribe_post()
    with LOGO_PATH.open("rb") as f:
        sent = await bot.send_photo(chat_id, f, caption=text, parse_mode=ParseMode.HTML, reply_markup=kb)
    try:
        await sent.pin()
    except TelegramError as e:
        log.warning("pin failed in %s: %s", chat_id, e)


async def post_announcement(bot: Bot, chat_id: int, text: str) -> None:
    """Post an admin announcement with the subscribe button and pin it so every member is notified."""
    rows = [[InlineKeyboardButton("✅ اشترك في البوت علشان يوصلك كل جديد في الخاص",
                                  url=f"https://t.me/{BOT_USERNAME}?start=group")]]
    if WEBSITE_URL:
        rows.append([InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)])
    sent = await bot.send_message(chat_id, f"📣 {text}", parse_mode=ParseMode.HTML,
                                  reply_markup=InlineKeyboardMarkup(rows), disable_web_page_preview=True)
    try:
        await sent.pin(disable_notification=False)
    except TelegramError as e:
        log.warning("pin failed in %s: %s", chat_id, e)


async def on_membership(bot: Bot, state: dict, upd) -> None:
    """Bot added to / removed from a group or channel."""
    chat = upd.chat
    if chat.type not in ("group", "supergroup", "channel"):
        return
    was_in = upd.old_chat_member.status in ("member", "administrator")
    now_in = upd.new_chat_member.status in ("member", "administrator")
    if now_in and not was_in:
        await post_intro(bot, state, chat.id)
        await host_thanks(bot, state, upd)
    elif now_in and upd.new_chat_member.status == "administrator" and chat.id not in state["channels"]:
        await post_intro(bot, state, chat.id)  # promoted to admin (channels add bots this way)
        await host_thanks(bot, state, upd)
    elif not now_in and chat.id in state["channels"]:
        state["channels"].remove(chat.id)


async def host_thanks(bot: Bot, state: dict, upd) -> None:
    """🎁 the person who added the bot to a real group/channel gets a month of Pro (pro.host_gift)."""
    user, chat = upd.from_user, upd.chat
    if not user or user.is_bot or chat.id in set(state.get("quiet", [])):
        return
    try:
        n = await bot.get_chat_member_count(chat.id)
    except TelegramError:
        return
    admins = ADMIN_IDS | set(state["admins"])
    title = escape(chat.title or str(chat.id))
    exp = PRO.host_gift(state, user.id, chat.id) if n >= PRO.HOST_MIN and user.id not in admins else None
    for a in admins:
        await send(bot, a, f"🤝 البوت اتضاف لـ «{title}» ({n:,} عضو) بواسطة {escape(user.full_name or '')}"
                           + (f" (@{escape(user.username)})" if user.username else "")
                           + (f"\n🎁 خد شهر برو هدية لحد {exp}" if exp else ""))
    if not exp:
        return
    ok = await send(bot, user.id, f"🎁 <b>شكرًا إنك ضفت ميكافيلي لـ «{title}»</b>\n\n"
                                  f"اتفعلك <b>ميكا برو</b> هدية لحد <b>{exp}</b>.\n\n{PRO.FEATURES}\n\n{PRO.DISCLAIMER}")
    if ok:
        await PRO.invite(bot, state, user.id, exp, send)
    else:   # never pressed Start: one short line in the group so they can claim it
        await send(bot, chat.id, f"🎁 شكرًا يا {escape(user.first_name or '')} إنك ضفت البوت. اتفعلك شهر ميكا برو هدية: "
                                 "دوس Start في البوت علشان توصلك أدواته.",
                   markup=InlineKeyboardMarkup([[InlineKeyboardButton("▶️ Start", url=f"https://t.me/{BOT_USERNAME}?start=pro")]]))


async def handle_channel(bot: Bot, state: dict, post) -> None:
    """Posts in a channel can only come from its admins. The bot remembers the
    channel (daily report goes there too); /invite posts a pinned subscribe message."""
    if post.chat.id not in state["channels"]:
        state["channels"].append(post.chat.id)
    cmd = (post.text or "").split("@")[0].strip().lower()
    if cmd == "/vip":  # only channel admins can post: this channel becomes the private VIP channel
        try:
            await post.delete()
        except TelegramError:
            pass
        n = await M.set_vip_chat(bot, state, post.chat.id, send)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"👑 قناة «{escape(post.chat.title or '')}» بقت قناة ميكا الخاصة. "
                                   f"اتبعت لينك دخول لـ {n} شخص كانوا مستنيين.")
        return
    if cmd != "/invite":
        return
    try:
        await post.delete()
    except TelegramError as e:
        log.warning("channel delete failed: %s", e)
    await post_intro(bot, state, post.chat.id)


# 🤫 Quiet groups (owner's order, 2026-12-16): an admin types /quiet inside a group → the bot sends NOTHING there
# any more (no posts, replies, welcomes, pins, join handling) but keeps working everywhere else. /unquiet undoes it.
# state["quiet"] = list of chat ids. QuietBot is the safety net: any send/pin to a quiet chat raises Forbidden,
# which every sender already treats as "can't post here".
QUIET_CMDS = ("/quiet", "/unquiet")


def quiet_ids() -> set:
    return {int(c) for c in (STATE or {}).get("quiet", [])}


class QuietBot(Bot):
    def _blocked(self, args, kwargs):
        cid = kwargs.get("chat_id", args[0] if args else None)
        try:
            return cid is not None and int(cid) in quiet_ids()
        except (TypeError, ValueError):
            return False

    async def _guarded(self, name, args, kwargs):
        if self._blocked(args, kwargs):
            raise Forbidden("quiet group: the owner asked the bot to stay silent here")
        return await getattr(super(), name)(*args, **kwargs)

    async def send_message(self, *a, **k): return await self._guarded("send_message", a, k)
    async def send_photo(self, *a, **k): return await self._guarded("send_photo", a, k)
    async def send_video(self, *a, **k): return await self._guarded("send_video", a, k)
    async def send_animation(self, *a, **k): return await self._guarded("send_animation", a, k)
    async def send_document(self, *a, **k): return await self._guarded("send_document", a, k)
    async def send_poll(self, *a, **k): return await self._guarded("send_poll", a, k)
    async def send_media_group(self, *a, **k): return await self._guarded("send_media_group", a, k)
    async def send_audio(self, *a, **k): return await self._guarded("send_audio", a, k)
    async def send_voice(self, *a, **k): return await self._guarded("send_voice", a, k)
    async def send_sticker(self, *a, **k): return await self._guarded("send_sticker", a, k)
    async def copy_message(self, *a, **k): return await self._guarded("copy_message", a, k)
    async def forward_message(self, *a, **k): return await self._guarded("forward_message", a, k)
    async def pin_chat_message(self, *a, **k): return await self._guarded("pin_chat_message", a, k)
    async def unpin_chat_message(self, *a, **k): return await self._guarded("unpin_chat_message", a, k)
    async def approve_chat_join_request(self, *a, **k): return await self._guarded("approve_chat_join_request", a, k)
    async def decline_chat_join_request(self, *a, **k): return await self._guarded("decline_chat_join_request", a, k)


def _group_admin(state: dict, msg) -> bool:
    user = msg.from_user
    if user and user.id in (ADMIN_IDS | set(state["admins"])):
        return True
    # anonymous group admins post as the group itself (only admins can)
    return bool(msg.sender_chat and msg.sender_chat.id == msg.chat.id)


async def quiet_command(bot: Bot, state: dict, msg) -> bool:
    """/quiet or /unquiet typed in a group or channel by an admin. True = handled."""
    text = (msg.text or "").strip()
    if not text.startswith("/"):
        return False
    cmd = text.split()[0].split("@")[0].lower()
    if (cmd == "/vip" and msg.chat.type != "private" and msg.chat.id in state.get("quiet", [])
            and (msg.chat.type == "channel" or _group_admin(state, msg))):
        # owner's order 2026-12-17: a quiet group can still become the VIP group; this one reply is allowed
        n = await M.set_vip_chat(bot, state, msg.chat.id, send)
        try:
            await Bot.send_message(bot, msg.chat.id, "👑 الجروب ده بقى جروب ميكا الخاص.", parse_mode=ParseMode.HTML)
        except TelegramError as e:
            log.warning("vip reply in quiet group failed: %s", e)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"👑 «{escape(msg.chat.title or '')}» بقى جروب ميكا الخاص، وفاضل ساكت زي ما هو "
                                   f"(مفيش بوستات فيه). اتبعت لينك دخول لـ {n} شخص كانوا مستنيين، "
                                   "والمشتركين في برو هيوصلهم لينكه أول ما يتفعلوا.")
        return True
    if cmd not in QUIET_CMDS or msg.chat.type == "private":
        return False
    if msg.chat.type != "channel" and not _group_admin(state, msg):
        return True
    q = state.setdefault("quiet", [])
    cid = msg.chat.id
    title = escape(msg.chat.title or str(cid))
    if cmd == "/quiet":
        if cid not in q:
            q.append(cid)
        if cid in state["channels"]:
            state["channels"].remove(cid)
        note = f"🤫 خلاص: البوت مش هيبعت أي حاجة في «{title}» تاني (ولا بوستات ولا ردود ولا ترحيب).\nترجّعه بـ /unquiet جوه الجروب."
    else:
        if cid in q:
            q.remove(cid)
        if cid not in state["channels"] and cid not in M.vip_ids(state):
            state["channels"].append(cid)
        note = f"🔊 البوت رجع يشتغل في «{title}» زي الأول."
    try:
        await bot.delete_message(cid, msg.message_id)
    except TelegramError:
        pass
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, note)
    log.info("quiet %s: %s", cmd, cid)
    return True


def seen_before(state: dict, update_id: int) -> bool:
    """Telegram repeats an update when a run died before confirming it. Ids only grow, except after a quiet week, when they
    may restart anywhere: so only an id just behind ours is a repeat."""
    return 0 < state["offset"] - update_id <= 1000


async def process(bot: Bot, state: dict, u) -> None:
    if seen_before(state, u.update_id):
        log.info("skipped a repeated update")
        return
    state["offset"], began = u.update_id + 1, time.monotonic()
    try:
        qm = u.message or u.channel_post
        if qm and await quiet_command(bot, state, qm):
            return
        q = set(state.get("quiet", []))
        chat = (u.my_chat_member or u.chat_join_request or u.channel_post or u.message)
        chat = getattr(chat, "chat", None)
        if chat is not None and chat.id in q:
            return  # quiet group: the bot ignores everything there
        if u.my_chat_member:
            await on_membership(bot, state, u.my_chat_member)
        if u.chat_join_request:
            await on_join_request(bot, state, u.chat_join_request)
        if u.channel_post:
            await handle_channel(bot, state, u.channel_post)
        if u.message:
            await handle(bot, state, u.message)
        if u.callback_query:
            await on_button(bot, u.callback_query)
    except Exception:
        log.exception("failed handling update %s", u.update_id)
    finally:
        CB.CA.TIMES.append(time.monotonic() - began)


WHICH_STOCK = "تقصد أنهي سهم؟ اكتب اسمه أو كوده، زي «فوري» أو <code>COMI</code>، وهجيبلك سعره وتحليله."

SORRY = (
    "♟️ <b>معلش على التأخير 🙏</b>\n\n"
    "لو بعتلنا رسالة والرد اتأخر أو ما فهمناكش، ده كان علشان كنا بنطوّر البوت.\n"
    "دلوقتي البوت بيرد على طول، وفيه حاجات جديدة:\n\n"
    "📈 تحليل أي سهم برسم بياني وتقييم من 100\n"
    "⭐ تابع الأسهم اللي تهمك ويوصلك ملخصها كل يوم\n"
    "💼 سجل محفظتك وأنا أحسبلك المكسب والخسارة\n"
    "🔔 تنبيه لما السهم يوصل للسعر اللي إنت عاوزه\n\n"
    "جرب تاني دلوقتي 👇"
)


CORRECTION = (
    "⚠️ <b>تصحيح مهم</b>\n\n"
    "رسالة «🚀 صعود لايف» اللي نزلت النهارده الصبح كانت أرقامها <b>غلط</b>: "
    "كانت أسعار إقفال الجلسة اللي فاتت، مش أسعار جلسة النهارده.\n"
    "مثلًا إم إم جروب (MTIE) كان النهارده حوالي 7.17 (+4.8%)، مش 6.84 زي ما اتكتب.\n\n"
    "حقكم علينا 🙏 الغلطة اتصلحت، والبوت دلوقتي ما بينزلش أي رقم لايف إلا لو اتأكد إنه من جلسة "
    "النهارده ومراجَع مرتين. ولو مش متأكد، مش هينزل حاجة.\n\n"
    "<i>أي أسعار من البوت ممكن تتأخر لحد 15 دقيقة، ومش توصية شراء أو بيع.</i>"
)


async def correct_once(bot: Bot, state: dict) -> None:
    """One-time correction in every group for the stale 'live' post of 2026-12-13."""
    if state.get("correction_20261213"):
        return
    state["correction_20261213"] = True
    for cid in list(state["channels"]):
        await send(bot, cid, CORRECTION)
        await asyncio.sleep(SEND_DELAY)
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, "✅ رسالة التصحيح اتبعتت في الجروبات:\n\n" + CORRECTION)


def follow_text() -> str:
    link = f"https://t.me/{BOT_USERNAME}"
    return (
        "♟️ <b>رسالة مهمة لكل أعضاء الجروب</b>\n\n"
        "الجروب ده معمول علشانك إنت، مش علشاننا.\n"
        "البوت بقى شغال معاك طول الجلسة، لايف:\n\n"
        "🚀 أول ما سهم يطلع +3% بنبلغك على طول\n"
        "👀 رادار الأسهم اللي عليها سيولة وحركة النهارده\n"
        "🎯 لما سهم البوت قال عليه إيجابي يحقق هدفه، بنعلن فورًا "
        "(وبنعرض سجل البوت بصراحة: الصح والغلط)\n"
        "💬 اكتب اسم أي سهم في الجروب والبوت يرد عليك بالسعر والدعم والمقاومة\n\n"
        "📬 والأهم: اشترك في البوت علشان يوصلك التقرير اليومي في الخاص، "
        "وتقدر تعمل محفظتك وتنبيهات على الأسهم اللي تهمك.\n\n"
        f"🤖 <b>لينك البوت:</b> {link}\n"
        "ادخل عليه ودوس <b>Start</b> 👆\n\n"
        "تابع علشان فلوسك تبقى قدام عينك 💰\n"
        "<i>كل اللي بننشره متابعة وقراءة فنية، مش توصية شراء أو بيع.</i>"
    )


async def announce_follow_once(bot: Bot, state: dict) -> None:
    """One-time owner announcement: pinned with a notification in every group, and DM'd to subscribers."""
    if state.get("announce_follow_20261213") or not BOT_USERNAME:
        return
    state["announce_follow_20261213"] = True
    text = follow_text()
    done = 0
    for cid in list(state["channels"]):
        try:
            await post_announcement(bot, cid, text)
            done += 1
        except Forbidden:
            state["channels"].remove(cid)
        except TelegramError as e:
            log.warning("follow announce to %s failed: %s", cid, e)
    sent, failed = await broadcast(bot, state, text, markup=InlineKeyboardMarkup(
        [[InlineKeyboardButton("📋 كل الأسهم", callback_data="m")]]))
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"📣 رسالة «تابع علشانك» اتثبتت في {done} جروب/قناة\n"
                               f"✉️ اتبعتت في الخاص: {sent} ✅ · {failed} ❌")


def invite_text() -> str:
    return (
        "🔔 <b>للي عايز يعرف الحركة قبل ما الجروب يزحم</b>\n\n"
        "تليجرام مش بيسمح للبوت يكلمك في الخاص غير لو إنت دوست <b>Start</b> مرة واحدة.\n"
        "دوسها مرة وخلاص، وده اللي هيوصلك لوحدك:\n\n"
        "📲 تنبيه في الخاص لو سهم سألت عليه طلع أو نزل ±4% أو وصل هدفه\n"
        "🚦 حالة الجلسة: هادية ولا خطر، ونعمل إيه\n"
        "💼 تابع محفظتك وحط تنبيه على أي سعر يهمك\n"
        "📈 تحليل أي سهم في ثواني: السعر والدعم والمقاومة والأهداف\n\n"
        "👇 دوس على الزرار تحت ← وبعدين <b>Start</b>\n"
        "<i>مجاني. وتقدر توقفه في أي وقت بـ /stop. مش توصية شراء أو بيع.</i>"
    )


INVITE_EVERY_DAYS = 7
INVITE_DAY, INVITE_TIME = 6, "09:40"   # weekly re-pin: Sunday before the session


async def pin_invite(bot: Bot, state: dict, today: str) -> None:
    """Post the 'press Start' invite in every group and pin it WITH a notification, so every member
    who hasn't muted the group gets it. The previous invite pin is unpinned so pins don't pile up."""
    state["last_invite"] = today
    pins = state.setdefault("invite_pins", {})
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("🤖 افتح البوت ودوس Start",
                                                      url=f"https://t.me/{BOT_USERNAME}?start=pin")]])
    done = 0
    for cid in await groups_only(bot, state):
        try:
            msg = await bot.send_message(cid, invite_text(), parse_mode=ParseMode.HTML, reply_markup=kb,
                                         disable_web_page_preview=True)
        except Forbidden:
            state["channels"].remove(cid)
            continue
        except TelegramError as e:
            log.warning("invite to %s failed: %s", cid, e)
            continue
        old = pins.get(str(cid))
        if old:
            try:
                await bot.unpin_chat_message(cid, message_id=old)
            except TelegramError:
                pass
        try:
            await msg.pin(disable_notification=False)
            pins[str(cid)] = msg.message_id
            done += 1
        except TelegramError as e:
            log.warning("invite pin failed in %s: %s", cid, e)
        await asyncio.sleep(SEND_DELAY)
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"📌 رسالة «دوس Start» اتثبتت بإشعار لكل الأعضاء في {done} جروب. "
                               f"التثبيت الجاي تلقائي بعد أسبوع.")


CHAT_KIND: dict[int, str] = {}


async def groups_only(bot: Bot, state: dict) -> list[int]:
    """Group chats the bot is in (not channels, never the private VIP chat)."""
    out = []
    for cid in list(state["channels"]):
        if cid >= 0 or cid in M.vip_ids(state):
            continue
        if cid not in CHAT_KIND:
            try:
                CHAT_KIND[cid] = (await bot.get_chat(cid)).type
            except TelegramError:
                CHAT_KIND[cid] = "?"
        if CHAT_KIND[cid] in ("group", "supergroup"):
            out.append(cid)
    return out


DEAD_CHATS = {-2073769265956}  # a channel's "direct messages" chat: every send fails ("topic must be specified")


async def drop_dead_chats(bot: Bot, state: dict) -> None:
    for cid in DEAD_CHATS:
        if cid in state["channels"]:
            state["channels"].remove(cid)


async def vip_linked_fix(bot: Bot, state: dict) -> None:
    """The VIP channel's comments group must be private too: find it, take it out of the broadcast list,
    and unpin the 'press Start' invite there (2026-12-14: it was treated as an ordinary group)."""
    r = M.R(state)
    if not r["vip_chat"] or r.get("linked_checked"):
        return
    try:
        r["vip_linked"] = (await bot.get_chat(r["vip_chat"])).linked_chat_id
    except TelegramError as e:
        log.warning("VIP linked chat lookup failed: %s", e)
        return
    r["linked_checked"] = True
    lk = r["vip_linked"]
    if not lk:
        return
    if lk in state["channels"]:
        state["channels"].remove(lk)
    mid = state.get("invite_pins", {}).pop(str(lk), None)
    if mid:
        try:
            await bot.unpin_chat_message(lk, message_id=mid)
            await bot.delete_message(lk, mid)
        except TelegramError as e:
            log.warning("VIP comments unpin failed: %s", e)
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, "🔒 جروب تعليقات القناة الخاصة بقى خاص كمان: مفيش فيه إعلانات، ومحدش يدخله "
                               "لوحده غير الـ VIP. رسالة «دوس Start» اتشالت منه.")


async def mika_launch_once(bot: Bot, state: dict) -> None:
    """Launch 'مفتاح ميكا': post in the groups, then tell every subscriber privately."""
    done = state.setdefault("oneoff_done", [])
    if "mika_launch_20261214" in done or not BOT_USERNAME:
        return
    done.append("mika_launch_20261214")
    for cid in await groups_only(bot, state):
        await send(bot, cid, M.launch_text(), markup=M.key_button(BOT_USERNAME, False))
        await asyncio.sleep(SEND_DELAY)
    sent, failed = await broadcast(bot, state, M.launch_text(), M.key_button(BOT_USERNAME, True))
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"🔑 «مفتاح ميكا» اتعلن في {len(await groups_only(bot, state))} جروب و{sent} في الخاص.\n"
                               "⚠️ مهم: ضيف البوت أدمن في الجروب الخاص (صلاحية دعوة أعضاء + حظر) "
                               "واكتب فيه /vip — من غيرها اللي يفتح المفتاح هيستنى اللينك.")


async def mika_jobs(bot: Bot, state: dict, today: str, hm: str) -> None:
    r = M.R(state)
    if r.get("expired_on") != today:
        r["expired_on"] = today
        await M.expire(bot, state, send, BOT_USERNAME)
        await PRO.remind_expiring(bot, state, send)
    p = PRO.S(state)
    if not p.get("launched") and p.get("flash"):
        p["launched"] = today   # the offer post already announced Pro: never a second launch message
    if not p.get("launched") and today >= PRO.LAUNCH_DAY and hm >= PRO.LAUNCH_TIME:
        p["launched"] = today  # once: groups + subscribers, honest text
        text = PRO.launch_text()
        for cid in await groups_only(bot, state):
            await send(bot, cid, text, markup=PRO.launch_button(BOT_USERNAME))
            await asyncio.sleep(SEND_DELAY)
        background(broadcast(bot, state, text, markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("👑 شوف ميكا برو", callback_data="pro")]]), promo=True))
    if M.remind_due(r, today, hm, datetime.now(ZoneInfo(TIMEZONE)).weekday()):
        r["remind_on"] = today
        text = M.remind_text(r)
        for cid in await groups_only(bot, state):
            await send(bot, cid, text, markup=M.key_button(BOT_USERNAME, False))
            await asyncio.sleep(SEND_DELAY)
    if hm >= M.BOARD_TIME and r.get("board_on") != today:
        r["board_on"] = today
        text = M.board_text(state, BOT_USERNAME)
        if text:
            for cid in await groups_only(bot, state):
                await send(bot, cid, text, markup=M.key_button(BOT_USERNAME, False))
                await asyncio.sleep(SEND_DELAY)


async def invite_jobs(bot: Bot, state: dict) -> None:
    if not BOT_USERNAME or not state["channels"]:
        return
    now = datetime.now(ZoneInfo(TIMEZONE))
    today, hm = now.strftime("%Y-%m-%d"), now.strftime("%H:%M")
    last = state.get("last_invite")
    if not last:
        await pin_invite(bot, state, today)
        return
    age = (now.date() - datetime.strptime(last, "%Y-%m-%d").date()).days
    if age >= INVITE_EVERY_DAYS - 1 and now.weekday() == INVITE_DAY and hm >= INVITE_TIME:
        await pin_invite(bot, state, today)


async def join_link_once(bot: Bot, state: dict) -> None:
    """Make an invite link per group that goes through 'request to join', so the bot can greet each new
    member in private before letting them in, and send it to the admins."""
    links = state.setdefault("join_links", {})
    for cid in await groups_only(bot, state):
        if str(cid) in links:
            continue
        try:
            link = await bot.create_chat_invite_link(cid, name="Machiavelli join", creates_join_request=True)
        except TelegramError as e:
            log.warning("join link for %s failed: %s", cid, e)
            continue
        links[str(cid)] = link.invite_link
        try:
            title = (await bot.get_chat(cid)).title or str(cid)
        except TelegramError:
            title = str(cid)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin,
                       f"🔗 <b>لينك دخول جديد لجروب «{escape(title)}»</b>\n{link.invite_link}\n\n"
                       "أي حد يدخل من اللينك ده، البوت يبعتله في الخاص الأول (ترحيب + دوس Start) "
                       "وبعدين يقبله في الجروب على طول.\n"
                       "انشر اللينك ده بدل القديم. ولو الجروب عام وعايز ده يحصل لكل الناس: "
                       "إعدادات الجروب ← نوع الجروب ← فعّل «Approve new members».")


async def on_join_request(bot: Bot, state: dict, req) -> None:
    """Someone asked to join a group: Telegram lets the bot message them in private now, even though they
    never pressed Start. Greet them, ask them to press Start, then let them in."""
    if req.chat.id == M.R(state)["vip_linked"]:
        # the VIP channel's comments group: the owner wants every request approved (2026-12-14)
        try:
            await bot.approve_chat_join_request(req.chat.id, req.from_user.id)
        except TelegramError as e:
            log.warning("approve join request failed: %s", e)
        return
    if req.chat.id in M.vip_ids(state):
        # the private VIP channel itself: only VIP members get in automatically; others wait for the owner
        if M.is_vip_member(state, req.from_user.id):
            try:
                await bot.approve_chat_join_request(req.chat.id, req.from_user.id)
            except TelegramError as e:
                log.warning("VIP approve failed: %s", e)
        return
    if req.chat.id not in state["channels"] or req.chat.type == "channel":
        return
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("✅ دوس Start علشان التنبيهات توصلك",
                                                      url=f"https://t.me/{BOT_USERNAME}?start=join")]])
    title = escape(req.chat.title or "الجروب")
    text = (f"👋 أهلاً {escape(req.from_user.first_name or '')}! طلبك لدخول «{title}» اتقبل ✅\n\n"
            "أنا ميكافيلي، بوت الجروب. لو عايز يوصلك في الخاص:\n"
            "📲 تنبيه لو سهم سألت عليه اتحرك أو وصل هدفه\n"
            "🚦 حالة الجلسة: هادية ولا خطر\n"
            "💼 متابعة محفظتك وتنبيهات الأسعار\n\n"
            "دوس الزرار تحت وبعدين <b>Start</b> 👇\n"
            "<i>مش توصية شراء أو بيع.</i>")
    uid = getattr(req, "user_chat_id", None) or req.from_user.id
    if await send(bot, uid, text, markup=kb):
        state["join_dm"] = state.get("join_dm", 0) + 1
    try:
        await bot.approve_chat_join_request(req.chat.id, req.from_user.id)
    except TelegramError as e:
        log.warning("approve join request failed: %s", e)


def top_requested(state: dict, n: int = 7) -> list[str]:
    hits = state.get("hits", {})
    return [s for s, _ in sorted(hits.items(), key=lambda kv: kv[1], reverse=True)[:n]]


def build_deep_post(syms: list[str], header: str | None = None) -> tuple[list[str], list[str]]:
    """(messages, symbols that made it). A stock is left out if its numbers can't be confirmed."""
    from . import deep as D
    from .market import PRICE_TOL, PCT_TOL, cairo_today, second_look
    blocks, done = [], []
    for sym in syms:
        hist = get_history(sym)
        if hist is None or len(hist["Close"].dropna()) < 61:
            continue
        try:
            x = D.deep(hist)
        except Exception:
            log.exception("deep analysis failed for %s", sym)
            continue
        if not D.complete(x):
            log.warning("deep: %s skipped, incomplete numbers", sym)
            continue
        if not hist.attrs.get("confirmed"):  # Yahoo and TradingView must agree on the last bar
            log.warning("deep: %s skipped, price not confirmed", sym)
            continue
        live = None
        blocks.append(D.block(sym, x, live))
        done.append(sym)
    if not blocks:
        return [], []
    return D.split_messages([header or D.HEADER] + blocks + [D.FOOTER]), done


async def post_deep(bot: Bot, state: dict) -> str:
    syms = top_requested(state)
    msgs, done = await asyncio.to_thread(build_deep_post, syms)
    if not msgs:
        return "⚠️ ما قدرتش أأكد أرقام الأسهم دلوقتي، ما نزلتش حاجة."
    for cid in list(state["channels"]):
        for i, text in enumerate(msgs):
            markup = symbols_keyboard(done, False, BOT_USERNAME) if i == len(msgs) - 1 else None
            if not await send(bot, cid, text, markup=markup or site_button()):
                break
            await asyncio.sleep(SEND_DELAY)
    return f"🔬 التحليل العميق نزل في {len(state['channels'])} جروب/قناة: {', '.join(done)}"


async def deep_once(bot: Bot, state: dict) -> None:
    if state.get("deep_20261213"):
        return
    state["deep_20261213"] = True
    summary = await post_deep(bot, state)
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, summary + "\n\nتقدر تنزله تاني في أي وقت بـ /deep")


async def type_reminder_once(bot: Bot, state: dict) -> None:
    """One-time nudge to subscribers who never picked investor/trader/beginner."""
    if state.get("type_reminder_20261213"):
        return
    state["type_reminder_20261213"] = True
    targets = [uid for uid in list(state["subscribers"])
               if uid > 0 and not (state["users"].get(str(uid)) or {}).get("type")]
    sent = 0
    for uid in targets:
        u = state["users"].get(str(uid)) or {"name": ""}
        text, kb = F.profile_question(u)
        text = ("♟️ <b>سؤال واحد بس، وبعدها مش هسألك تاني</b>\n\n"
                "علشان أبعتلك اللي يناسبك إنت:\n"
                "⚡ المضارب: رادار المضاربة والأسهم اللي عليها حركة\n"
                "📈 المستثمر: ملخص هادي ونظرة على المدى الطويل\n"
                "🐣 المبتدئ: شرح بسيط ونصايح خطوة بخطوة\n\n" + text)
        if await send(bot, uid, text, markup=kb):
            sent += 1
        await asyncio.sleep(SEND_DELAY)
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"❓ سؤال «إنت مستثمر ولا مضارب» اتبعت لـ {sent} من {len(targets)} مشترك")


async def oneoff_posts(bot: Bot, state: dict) -> None:
    """Hand-written group posts from bot/oneoff.py, each sent once."""
    from .oneoff import POSTS
    done = state.setdefault("oneoff_done", [])
    for key, text in POSTS.items():
        if key in done:
            continue
        done.append(key)
        n = 0
        for cid in list(state["channels"]):
            if await send(bot, cid, text):
                n += 1
            await asyncio.sleep(SEND_DELAY)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, f"🧭 رسالة ({key}) نزلت في {n} جروب/قناة")


async def pre_preview_once(bot: Bot, state: dict) -> None:
    """Owner asked (2026-12-14): send the pre-session report on yesterday's close to the admins
    only, once, as a preview. Nothing goes to groups or subscribers, and the picks record is untouched."""
    done = state.setdefault("oneoff_done", [])
    if "pre_preview_20261214" in done:
        return
    global LAST_PRE
    LAST_PRE = time.monotonic()  # the scheduled report waits, so the owner doesn't get it twice
    hm = datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M")
    res = await asyncio.to_thread(PM.build, state.get("pre", {}), None, None, "09:58" <= hm < "15:00")
    if not res["ok"]:
        log.info("pre preview not ready: %s", res["why"])
        return  # try again next run
    done.append("pre_preview_20261214")
    state["last_pre"] = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, "👀 <b>معاينة ليك بس</b> — تقرير ما قبل الجلسة على إقفال امبارح. "
                   "ما اتبعتش لأي حد تاني ولا في الجروبات.")
        for i, part in enumerate(res["parts"]):
            last = i == len(res["parts"]) - 1
            await send(bot, admin, part, markup=symbols_keyboard(res["syms"], True, BOT_USERNAME) if last else None)


async def startup_jobs(bot: Bot, state: dict) -> None:
    for job in (drop_dead_chats, vip_linked_fix, mika_launch_once, invite_jobs, join_link_once, pre_preview_once, apologize_once, correct_once, announce_follow_once, deep_once, type_reminder_once, oneoff_posts):
        try:
            await job(bot, state)
        except Exception:
            log.exception("%s failed", job.__name__)


async def apologize_once(bot: Bot, state: dict) -> None:
    """One-time apology to early subscribers who haven't used the new version yet."""
    if state.get("sorry_sent"):
        return
    state["sorry_sent"] = True
    targets = [uid for uid in state["subscribers"] if str(uid) not in state["users"]]
    sent = 0
    for uid in targets:
        if await send(bot, uid, SORRY, markup=menu_keyboard(True, BOT_USERNAME)):
            sent += 1
        await asyncio.sleep(SEND_DELAY)
    log.info("apology sent to %d of %d early subscribers", sent, len(targets))
    for admin in ADMIN_IDS | set(state["admins"]):
        await send(bot, admin, f"🙏 اتبعت اعتذار لـ {sent} مشترك من الأوائل")


GOLD_LAST = 0.0


def gold_code_text(master: str) -> str:
    from . import goldpass as GPASS
    from . import goldpro as GP
    return (f"🔑 <b>كلمة سر برنامج الدهب النهارده</b> ({GPASS.today()}):\n\n<code>{GPASS.code(master)}</code>\n\n"
            f"ابعتها لأصحابك مع اللينك: {GP.APP_URL}\n"
            "بتتغير لوحدها الساعة 12 بالليل، والقديمة بتبطل. مفتاحك الأساسي شغال معاك على طول.")


PA_WORDS = {"btc": "btc", "بيتكوين": "btc", "بتكوين": "btc", "₿": "btc", "gold": "p", "دهب": "p", "ذهب": "p", "xau": "p"}


def price_alert_cmd(state: dict, uid: int, arg: str) -> str:
    """🔔 /galert btc 50600 · /galert gold 3650 · /galert (list) · /galert del: the owner's own price levels.
    The bot DMs once when the confirmed price (two sources) reaches the level, then the alert is gone."""
    from . import goldengine as E
    al = state.setdefault("palert", {}).setdefault(str(uid), [])
    w = arg.replace(",", "").split()
    help_ = ("🔔 <b>تنبيه سعر</b>\n<code>/galert btc 50600</code> · <code>/galert gold 3650</code>\n"
             "<code>/galert</code> = تنبيهاتك · <code>/galert del</code> = امسحهم كلهم\n"
             "هبعتلك أول ما السعر يوصل (بعد ما المصدرين يتفقوا)، مرة واحدة.")
    if w and w[0].lower() in ("del", "clear", "امسح", "مسح"):
        al.clear()
        return "🗑 مسحت كل تنبيهات السعر."
    if len(w) >= 2 and w[0].lower() in PA_WORDS:
        key = PA_WORDS[w[0].lower()]
        try:
            lvl = float(w[1])
        except ValueError:
            return help_
        cur = (E.PRICE.get(key) or {}).get("price")
        if not cur:
            return "⏳ مش لاقي سعر متأكد منه دلوقتي (المصدرين مش متفقين أو البوت لسه بيبدأ). جرب كمان دقيقة."
        if len(al) >= 15:
            return "عندك 15 تنبيه. امسح الأول بـ <code>/galert del</code>."
        d = 1 if lvl > cur else -1
        al.append({"k": key, "px": lvl, "d": d, "at": datetime.now(ZoneInfo(TIMEZONE)).strftime("%m-%d %H:%M")})
        name = "₿ البيتكوين" if key == "btc" else "🟡 الدهب"
        return (f"✅ تمام: هبعتلك لما {name} {'يطلع لـ' if d > 0 else 'ينزل لـ'} <b>{lvl:,.2f}</b>\n"
                f"السعر دلوقتي {cur:,.2f} (فاضل {abs(lvl - cur):,.2f}$ = {abs(lvl / cur - 1) * 100:.2f}%).")
    if not al:
        return "مفيش تنبيهات سعر.\n\n" + help_
    return "🔔 <b>تنبيهاتك</b>\n" + "\n".join(
        f"• {'₿' if x['k'] == 'btc' else '🟡'} {'فوق' if x['d'] > 0 else 'تحت'} {x['px']:,.2f} (من {x['at']})" for x in al) + "\n\n" + help_


async def price_alert_job(bot: Bot, state: dict) -> None:
    """Every pass of the loop (seconds): the lowest/highest confirmed price since the last pass vs the levels."""
    from . import goldengine as E
    seen, E.SEEN = dict(E.SEEN), {}
    if not seen or not state.get("palert"):
        return
    for uid, al in state["palert"].items():
        keep = []
        for x in al:
            lo, hi = seen.get(x["k"], (None, None))
            hit = lo is not None and ((hi >= x["px"]) if x["d"] > 0 else (lo <= x["px"]))
            if not hit:
                keep.append(x)
                continue
            name = "₿ البيتكوين" if x["k"] == "btc" else "🟡 الدهب"
            cur = (E.PRICE.get(x["k"]) or {}).get("price") or x["px"]
            await send(bot, int(uid), f"🔔 <b>{name} {'وصل فوق' if x['d'] > 0 else 'نزل تحت'} {x['px']:,.2f}</b>\n"
                                      f"السعر دلوقتي {cur:,.2f} (المصدرين متفقين).\n<i>تنبيه بالسعر بس، مش توصية.</i>")
        al[:] = keep


async def gold_code_job(bot: Bot, state: dict, now: datetime) -> None:
    """Every morning from 07:30 Cairo: today's friends' code to the owner (once a day)."""
    ga = state.get("goldapp") or {}
    today = now.strftime("%Y-%m-%d")
    if not ga.get("k") or ga.get("sent") == today or now.strftime("%H:%M") < "07:30":
        return
    ga["sent"] = today
    for admin in ADMIN_IDS:
        await send(bot, admin, gold_code_text(ga["k"]))


async def leads_send(bot: Bot, state: dict, chat_id: int, search: bool, quiet: bool = False) -> None:
    """🧲 Owner only: search the public pages, then the next leads as cards. The bot never contacts them."""
    if search and not getattr(leads_send, "busy", False):
        leads_send.busy = True
        try:
            if not quiet:
                await send(bot, chat_id, "🔎 بدوّر على جروبات وقنوات… حوالي دقيقة.")
            d = LD.S(state)
            own = {BOT_USERNAME, "mika_borsa_eg", "machvail_elboursa", *LD.links(str(MG.S(state).get("link") or ""))} - {""}
            res = await asyncio.to_thread(LD.crawl, list(d["queue"]), list(d["seen"]), own, list(d["mine"]))
            n = LD.merge(state, res)
            log.info("leads: read %d, failed %d, new %d, queue %d", res["read"], res["failed"], n, len(d["queue"]))
        finally:
            leads_send.busy = False
    rows = [r for r in LD.nxt(state) if not quiet or r["st"] == "new"]
    if quiet and not rows:
        return
    await send(bot, chat_id, LD.summary(state) + ("" if rows else "\n\nمفيش جديد دلوقتي."),
               markup=InlineKeyboardMarkup([[InlineKeyboardButton("🔎 دوّر تاني", callback_data="ld:more")]]))
    for r in rows:
        r["st"] = "shown"
        await send(bot, chat_id, LD.card(r, BOT_USERNAME), markup=InlineKeyboardMarkup([
            [InlineKeyboardButton("افتح", url=f"https://t.me/{r['u']}")],
            [InlineKeyboardButton("✅ كلمته", callback_data=f"ld:done:{r['u']}"),
             InlineKeyboardButton("❌ مش مناسب", callback_data=f"ld:no:{r['u']}")]]))


async def leads_job(bot: Bot, state: dict, now: datetime) -> None:
    """Every day at 18:00 (once): up to 5 new leads to the owner, nothing if there are none."""
    today = now.strftime("%Y-%m-%d")
    d = LD.S(state)
    if d["day"] == today or not "18:00" <= now.strftime("%H:%M") <= "21:00":
        return
    d["day"] = today
    task = asyncio.create_task(_leads_daily(bot, state))   # in the background: the search takes about a minute
    leads_job.task = task


async def _leads_daily(bot: Bot, state: dict) -> None:
    try:
        for admin in sorted(ADMIN_IDS)[:1]:
            await leads_send(bot, state, admin, search=True, quiet=True)
    except Exception:
        log.exception("leads job failed")


async def gold_owner_job(bot: Bot, state: dict, now: datetime) -> None:
    """🔔 Push alerts from the owner's gold app (bot/goldpro.hot) to the owner (ADMIN_IDS) only, every minute,
    every day (gold trades nights and Sundays too; closed Saturday). /goldalerts on|off in private."""
    global GOLD_LAST
    mem = state.setdefault("goldalert", {"on": True})
    if not mem.get("on", True) or time.monotonic() - GOLD_LAST < 60 or not ADMIN_IDS:
        return
    GOLD_LAST = time.monotonic()
    from . import gold as G, goldpro as GP

    master = (state.get("goldapp") or {}).get("k")

    def app_trades() -> list[str]:
        """🏆 big-trend trades (gold + ₿ bitcoin) and ⚡ gold scalps opened/closed on the gold-app server
        (needs /goldkey once)."""
        from . import goldhub, goldengine as E
        if not goldhub.HUB["on"] and not master:
            return []
        import requests
        out, seen = [], mem.setdefault("app", {})

        def q(v):
            return f"{v:,.2f}"
        for asset, pre, name in (("", "", "🟡 الدهب"), ("btc", "btc_", "₿ بيتكوين")):
            try:
                if goldhub.HUB["on"]:            # the engine runs inside this bot run (Railway closed 2026-12-23)
                    s = E.btc_view() if asset else E.gold_view()
                else:
                    prm = {"key": master, **({"a": asset} if asset else {})}
                    s = requests.get("https://gold-app-production-b5baf406.up.railway.app/scalp", params=prm,
                                     timeout=10).json()
            except Exception:
                continue
            t = (s.get("trend") or {}).get("cur")
            if t and seen.get(pre + "trend") != t.get("at"):
                first = (pre + "trend") not in seen and asset == "btc"
                seen[pre + "trend"] = t.get("at")
                if not first:                        # bitcoin's first look only seeds (no old trade replayed)
                    out.append(f"🏆 <b>{name} · {'صفقة اختراق' if t.get('kind') != 'with' else 'صفقة مع الاتجاه'}: {t['side']} دلوقتي بسعر السوق</b>\n{t.get('sig', '')}\n"
                               f"دخول {q(t['entry'])} · وقف {q(t['stop'])}\nهدف 1 {q(t['t1'])} (اقفل النص والوقف على الدخول)"
                               f" · هدف 2 {q(t['t2'])}\nأقصى مدة 48 ساعة."
                               + ("\nميزتها أصغر من الاختراق: خلّي الحجم أصغر." if t.get('kind') == 'with' else
                                  "\nفي الاختبار: أضعف من الدهب." if asset == "btc" else
                                  "\n🎯 صفقة مركّزة A+: شمعة اختراق بجسم حقيقي + اتجاه قوي (ADX 20+). في الاختبار 58.8% كسبانة."
                                  if t.get("grade") == "A+" else
                                  "\nدرجة B (ناقصها شرط من A+): أضعف في الاختبار، خلّي الحجم نص." if t.get("grade") == "B" else
                                  "\nدي أقوى إشارة في الاختبار على سنتين ونص."))
            last = ((s.get("trend") or {}).get("stats") or {}).get("last") or []
            top = last[0].get("closed") if last else ""
            if pre + "trend_done" not in seen:
                seen[pre + "trend_done"] = top           # first look: remember, don't replay old results
            elif top and seen[pre + "trend_done"] != top:
                seen[pre + "trend_done"] = top
                x = last[0]
                out.append(f"🏁 <b>{name} · صفقة الاتجاه الكبير اتقفلت</b>: {x['side']} من {q(x['entry'])} لـ {q(x['exit'])}"
                           f" = <b>{x['r']:+}R</b> ({x['status']})")
            fs = s.get("fast") or {}
            ft = fs.get("cur")
            if asset == "btc" and ft and seen.get("btc_fast") != ft.get("at"):
                first = "btc_fast" not in seen
                seen["btc_fast"] = ft.get("at")
                if not first:
                    out.append(f"⚡ <b>₿ صفقة اليوم السريعة: {ft['side']} دلوقتي بسعر السوق</b>\n{ft.get('sig', '')}\n"
                               f"دخول {q(ft['entry'])} · وقف {q(ft['stop'])}\nهدف 1 {q(ft['t1'])} (اقفل النص والوقف على الدخول)"
                               f" · هدف 2 {q(ft['t2'])}\nأقصى مدة 24 ساعة (متوسطها في الاختبار حوالي 7 ساعات).\n"
                               "ميزتها صغيرة في الاختبار: أصغر حجم.")
            if asset == "btc" and fs:
                fl = (fs.get("stats") or {}).get("last") or []
                ftop = fl[0].get("closed") if fl else ""
                if "btc_fast_done" not in seen:
                    seen["btc_fast_done"] = ftop
                elif ftop and seen["btc_fast_done"] != ftop:
                    seen["btc_fast_done"] = ftop
                    x = fl[0]
                    out.append(f"🏁 <b>₿ صفقة اليوم اتقفلت</b>: {x['side']} من {q(x['entry'])} لـ {q(x['exit'])}"
                               f" = <b>{x['r']:+}R</b> ({x['status']})")
            c = s.get("cur")
            if c and str(c.get("label", "")).startswith("إعداد") and seen.get("scalp") != c.get("at"):
                seen["scalp"] = c.get("at")
                tag = "✅ في اتجاه الاختراق" if c.get("tier") == "trend" else "🧪 من غير اختراق: في الاختبار صافيها ≈ صفر، أصغر حجم"
                out.append(f"⚡ <b>صفقة سريعة: {c['side']} دلوقتي</b>\n{tag}\nدخول {q(c['entry'])} · وقف {q(c['stop'])}"
                           f" · هدف 1 {q(c['t1'])} · هدف 2 {q(c['t2'])}\nأقصى مدة 45 دقيقة.")
        return out

    def news_soon() -> list[str]:
        """📅 30 minutes before each big US news item (TradingView calendar): one heads-up to the owner."""
        from . import goldengine as E
        out, sent = [], mem.setdefault("cal", [])
        for e in E.cal() or []:
            m = (e["t"] - time.time()) / 60
            if 0 < m <= 35 and e["id"] not in sent:
                sent.append(e["id"])
                exp = f" · المتوقع {e['forecast']}{e['unit']}" if e.get("forecast") is not None else ""
                out.append(f"📢 <b>خبر قوي بعد {round(m)} دقيقة: {e['ar']}</b>{exp}\n"
                           "الدهب والبيتكوين بيتحركوا بعنف وقت الخبر، والسبريد بيوسع. لو عندك صفقة: اتأكد إن الوقف موجود.")
        del sent[:-60]
        return out

    def work():
        msgs = news_soon() + app_trades()
        if now.weekday() == 5:          # gold is shut on Saturday; bitcoin's trades still come through
            return msgs
        d = G.data(True)
        if not d:
            return msgs
        a = GP.analyze(d, GP.flow_rows())
        return msgs + GP.hot(a, d["g"], mem, now)
    msgs = await asyncio.to_thread(work)
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("📱 افتح برنامج الدهب", url=GP.APP_URL)]])
    for m in msgs:
        for admin in ADMIN_IDS:
            await send(bot, admin, m + "\n\n<i>حسابات فنية مش ضمان. احترم الوقف.</i>", markup=kb)


async def scheduled(bot: Bot, state: dict) -> None:
    now = datetime.now(ZoneInfo(TIMEZONE))
    today = now.strftime("%Y-%m-%d")
    try:
        await gold_code_job(bot, state, now)    # 🔑 friends' daily code for the gold app, to the owner
    except Exception:
        log.exception("gold code job failed")
    try:
        await price_alert_job(bot, state)       # 🔔 the owner's own gold/BTC price levels (/galert)
        await gold_owner_job(bot, state, now)   # 🔔 owner's gold push alerts: every minute, every day
    except Exception:
        log.exception("gold owner job failed")
    try:
        CL.push(state, ADMIN_IDS | set(state["admins"]))     # 🖥 live dashboard: a fresh view every ~30 s, if a server is connected
        await CB.job(bot, state, now, send, bosses())   # 🧾 daily admin radar, clean-up, approved follow-ups
    except Exception:
        log.exception("crm job failed")
    try:
        WS.ADMIN_IDS = ADMIN_IDS
        await WS.job(bot, state, now, send)   # ♟️ alerts members asked the workshop for (opt-in only)
    except Exception:
        log.exception("workshop job failed")
    try:
        await leads_job(bot, state, now)   # 🧲 new public channels/groups for the owner to contact himself
    except Exception:
        log.exception("leads job failed")
    try:
        await fb_job(state)   # Facebook page news: every day, weekends too
    except Exception:
        log.exception("facebook job failed")
    try:
        await pro_world_job(bot, state, now)   # 👑 gold/crypto/US alerts + world news: every day
    except Exception:
        log.exception("pro world job failed")
    try:
        await corp_posts(bot, state, today, now.strftime("%H:%M"))   # one-off posts: each has its own date, any day
    except Exception:
        log.exception("one-off posts failed")
    try:
        await fair_job(state, now)   # 📋 fair value for the 180 biggest stocks, after the close (background)
        await pro_fair_watch(bot, state, now)   # 🎯 Pro: their stocks vs the fair range, once the list is done
    except Exception:
        log.exception("fair list job failed")
    try:   # news, the Facebook-page invite and the community posts run every day (owner 2026-12-26: holidays too)
        await news_job(bot, state, now.strftime("%H:%M"), now.weekday() not in TRADING_DAYS)
    except Exception:
        log.exception("news job failed")
    try:
        await fb_promo(bot, state, today, now.strftime("%H:%M"), now.weekday())
    except Exception:
        log.exception("fb promo failed")
    try:
        await pro_news_job(bot, state, now)   # ⚡ Pro: every Egypt news item in private, first
    except Exception:
        log.exception("pro news failed")
    try:
        await challenge_launch(bot, state, now)   # 🏆 one launch post
    except Exception:
        log.exception("challenge launch failed")
    try:
        await main_feed_job(bot, state, now)   # 👥 the official group's own feed
        await main_invite_job(bot, state, now)   # 👥 one DM to subscribers not in it yet
        await care_job(bot, state, now)   # 💛 care campaign + sleeping silent subscribers
    except Exception:
        log.exception("main group feed failed")
    try:
        await community_job(bot, state, today, now.strftime("%H:%M"), now.weekday())
    except Exception:
        log.exception("community job failed")
    if now.weekday() not in TRADING_DAYS:
        if "10:00" <= now.strftime("%H:%M") <= "21:00":
            try:   # 🏆 only the catch-up of a session that was never scored (challenge_job does nothing else today)
                await challenge_job(bot, state, now.strftime("%Y-%m-%d"), now.strftime("%H:%M"), now.weekday())
            except Exception:
                log.exception("challenge catch-up failed")
        return
    try:
        await mika_jobs(bot, state, today, now.strftime("%H:%M"))
    except Exception:
        log.exception("mika jobs failed")
    if state.get("last_invite") and state["last_invite"] != today:
        await invite_jobs(bot, state)  # weekly re-pin (Sunday 09:40)
    await premarket(bot, state, today, now.strftime("%H:%M"))
    if now.strftime("%H:%M") >= ENGAGE_TIME and state["last_engage"] != today and state["channels"]:
        state["last_engage"] = today
        await engagement(bot, state, now.date())
        log.info("engagement posted to %d chats", len(state["channels"]))
    hm = now.strftime("%H:%M")
    slot = max((s for s in WATCH_SLOTS if s <= hm), default=None)
    w = state.setdefault("watch", {})
    if w.get("date") != today:
        w.clear()
        w.update(date=today, slots=[], syms=[])
    if slot and hm <= "14:20" and slot not in w["slots"] and state["channels"]:
        w["slots"].append(slot)
        await live_watch(bot, state, now)
    if S_MORNING_FROM <= hm < "10:00" and state.get("last_morning") != today:
        try:
            await morning_post(bot, state, today)
        except Exception:
            log.exception("morning post failed")
    if today == "2026-12-15" and "refstats_20261215" not in state.setdefault("oneoff_done", []):
        state["oneoff_done"].append("refstats_20261215")
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, M.stats_text(state) + "\n\n<i>بعد كده اكتب /refs في الخاص في أي وقت.</i>")
    try:
        await video_post(bot, state, today, hm)
    except Exception:
        log.exception("video post failed")
    try:
        await forecast_post(bot, state, today, hm)
    except Exception:
        log.exception("forecast post failed")
    try:
        await spotlight(bot, state, today, hm)
    except Exception:
        log.exception("spotlight failed")
    try:
        await session_status(bot, state, today, hm)
    except Exception:
        log.exception("session status failed")
    if PULSE_TIME <= hm <= "14:30" and state.get("last_pulse") != today and state["channels"]:
        state["last_pulse"] = today
        await group_pulse(bot, state, weekly=False)
    if (now.weekday() == 3 and hm >= WEEKLY_TIME and state.get("last_weekly") != today
            and state.get("last_wrap") == today and state["channels"]):  # after the official closes
        state["last_weekly"] = today
        await group_pulse(bot, state, weekly=True)
    global LAST_CHECK
    if "10:05" <= hm <= "15:00" and time.monotonic() - LAST_CHECK > CHECK_EVERY:
        LAST_CHECK = time.monotonic()
        await intraday(bot, state, today)
    # After the close: wait for the OFFICIAL closes (after the closing auction) before posting
    # anything; check every 10 minutes from WRAP_FROM, give up (and tell the admin) at WRAP_UNTIL.
    global LAST_FINAL
    if (hm >= WRAP_FROM and state["last_report"] != today and hm < WRAP_UNTIL
            and time.monotonic() - LAST_FINAL > FINAL_EVERY):
        LAST_FINAL = time.monotonic()
        if state.get("last_wrap") != today and await session_wrap(bot, state, today):
            state["last_wrap"] = today
            log.info("session wrap for %s posted to %d chats", today, len(state["channels"]))
            for admin in ADMIN_IDS | set(state["admins"]):
                await send(bot, admin, "🔔 حصاد الجلسة نزل في الجروبات بأسعار الإقفال الرسمية")
            try:
                await alert_audit(bot, state, today)   # 🧾 re-check every live alert of the day against the official bar
            except Exception:
                log.exception("alert audit failed")
        if state.get("last_wrap") == today and hm >= DAILY_TIME:
            summary = await daily_report(bot, state, today)
            if summary:
                state["last_report"] = today
                log.info(summary)
                sent = await personal_summaries(bot, state)
                for admin in ADMIN_IDS | set(state["admins"]):
                    await send(bot, admin, summary + f"\n👤 ملخصات شخصية: {sent}")
    try:
        await picks_wrap(bot, state, today, hm)
    except Exception:
        log.exception("picks wrap failed")
    try:
        await challenge_job(bot, state, today, hm, now.weekday())   # 🏆 score the contest after the official closes
    except Exception:
        log.exception("challenge job failed")
    try:
        await duel_job(bot, state, today)      # ⚔️ one-day duels
    except Exception:
        log.exception("duel job failed")
    if hm >= WRAP_UNTIL and state["last_report"] != today:
        state["last_report"] = today
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, "⚠️ أسعار الإقفال الرسمية للنهارده ما نزلتش لحد دلوقتي، "
                                   "فما بعتش حصاد الجلسة ولا التقرير اليومي علشان ما نبعتش أرقام غلط.")


PRE_FROM, PRE_UNTIL = "09:00", "09:58"  # pre-session window
PRE_EVERY = 600   # seconds between tries while the numbers aren't confirmed
LAST_PRE = -1e9
PRE_WHY = ""


async def premarket(bot: Bot, state: dict, today: str, hm: str) -> None:
    """🌅 Before the session. The full report goes to the admins only; since 2026-12-15 (owner's
    order) the groups and subscribers get 🎬 the day's scenario + stocks for a big move (+10%),
    for a normal rise, and for a fall, with the honest record. Not confirmed by 09:58 → nothing."""
    global LAST_PRE, PRE_WHY
    admin_due = state.get("last_pre") != today
    group_due = state.get("last_scenario") != today
    if not (admin_due or group_due) or hm < PRE_FROM:
        return
    admins = ADMIN_IDS | set(state["admins"])
    if hm >= PRE_UNTIL:
        state["last_pre"] = state["last_scenario"] = today
        for admin in admins:
            await send(bot, admin, "⚠️ تقرير/سيناريو ما قبل الجلسة ما اتبعتش النهارده علشان الأرقام ما اتأكدتش"
                       + (f" ({escape(PRE_WHY)})" if PRE_WHY else "") + ". ما بعتناش أرقام مش متأكدين منها.")
        return
    if time.monotonic() - LAST_PRE < PRE_EVERY:
        return
    LAST_PRE = time.monotonic()
    res = await asyncio.to_thread(PM.build, state.get("pre", {}), None, today)
    if not res["ok"]:
        PRE_WHY = res["why"]
        log.info("pre-market report not ready: %s", PRE_WHY)
        return
    pre = state.setdefault("pre", {})
    pre.update(open=res["open"], done=res["done"], big_open=res["big_open"], big_done=res["big_done"])
    if admin_due:
        state["last_pre"] = today
        parts = res["parts"]
        for admin in admins:
            await send(bot, admin, "🔒 <b>التقرير الكامل ليك إنت بس</b> — الجروبات بياخدوا نسخة السيناريو المختصرة.")
            for i, part in enumerate(parts):
                last = i == len(parts) - 1
                await send(bot, admin, part, markup=symbols_keyboard(res["syms"], True, BOT_USERNAME) if last else None)
    if group_due:
        state["last_scenario"] = today
        state["scenario_syms"] = dict(res["scen"], day=today)
        parts = res["group"]
        for cid in list(state["channels"]):
            for i, part in enumerate(parts):
                mk = symbols_keyboard(res["group_syms"], False, BOT_USERNAME) if i == len(parts) - 1 else None
                if not await send(bot, cid, part, markup=mk):
                    state["channels"].remove(cid)
                    break
                await asyncio.sleep(SEND_DELAY)
        async def private(parts=parts, mk=symbols_keyboard(res["group_syms"], True, BOT_USERNAME)):
            for i, part in enumerate(parts):  # in order: one part to everyone, then the next
                await broadcast(bot, state, part, mk if i == len(parts) - 1 else None)
        await to_main(bot, state, parts, symbols_keyboard(res["group_syms"], False, BOT_USERNAME))
        background(private())
        log.info("scenario sent to %d groups", len(state["channels"]))
        from . import facebook as FB
        try:
            await asyncio.to_thread(FB.post_scenario, state, parts)
        except Exception:
            log.exception("facebook scenario failed")


FB_PROMO_TIME = "16:20"
FB_PROMO_DAYS = (6, 2, 4)  # Sunday, Wednesday, Friday (Friday added 2026-12-26: the page needs reach)


async def fb_promo(bot: Bot, state: dict, today: str, hm: str, weekday: int) -> None:
    """📘 Twice a week: invite the Telegram groups to follow the Facebook page (owner asked for reach)."""
    from . import facebook as FB
    if hm < FB_PROMO_TIME or hm > "18:00" or state.get("last_fbpromo") == today:
        return
    if weekday not in FB_PROMO_DAYS and today != "2026-12-15":
        return
    state["last_fbpromo"] = today
    text = ("📘 <b>ميكافيلي بقى على فيسبوك كمان</b>\n\n"
            "الصفحة شغالة 24 ساعة: أخبار البورصة المصرية والصفقات أول بأول، وحركة الدهب والفضة لحظتها "
            "حتى بالليل، وكل خبر معاه «يعني إيه الخبر ده؟» بالمصري، وسيناريو الجلسة كل يوم قبل الجرس.\n\n"
            "تابع الصفحة وفعّل الإشعارات علشان تلحق الخبر قبل ما السهم يتحرك، "
            "ولو عندك صاحب بيتداول ابعتله الصفحة 🙏")
    mk = InlineKeyboardMarkup([[InlineKeyboardButton("📘 تابع صفحة ميكافيلي", url=FB.PAGE_LINK)]])
    for cid in list(state["channels"]):
        await send(bot, cid, text, markup=mk)
        await asyncio.sleep(SEND_DELAY)


async def maingroup_admin(bot: Bot, state: dict, cid_admin: int, act: str) -> None:
    """Admin: choose the official group (mg:set:<id>), announce it once (mg:ann), lock on/off (mg:on / mg:off)."""
    m = MG.S(state)
    if act.startswith("set:"):
        gid = int(act[4:])
        try:
            ch = await bot.get_chat(gid)
            link = f"https://t.me/{ch.username}" if ch.username else (
                await bot.create_chat_invite_link(gid, name="جروب ميكافيلي")).invite_link
        except TelegramError as e:
            await send(bot, cid_admin, "⚠️ مقدرتش أعمل لينك للجروب ده. خلي البوت أدمن فيه ومعاه صلاحية «إضافة أعضاء / دعوة بلينك»، "
                                       f"وجرب تاني.\n<i>{escape(str(e))[:120]}</i>")
            return
        m.update(chat=gid, title=ch.title or "", link=link, since=time.time(), on=True)
        MG.CACHE.clear()
        if gid in state.get("quiet", []):
            state["quiet"].remove(gid)
        if gid in state["channels"]:
            state["channels"].remove(gid)   # the official group gets its own feed (bot/mainfeed.py), not a copy
    elif act in ("on", "off"):
        m["on"] = act == "on"
        MG.CACHE.clear()
    elif act == "ann" and MG.active(state):
        if m.get("announced"):
            await send(bot, cid_admin, f"الإعلان نزل قبل كده ({m['announced']}).")
            return
        m["announced"] = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d %H:%M")
        text, kb = MG.announce_text(state), MG.announce_keyboard(state)
        n = 0
        for gid in await groups_only(bot, state):
            if gid == m["chat"]:
                continue
            try:
                sent = await bot.send_message(gid, text, parse_mode=ParseMode.HTML, reply_markup=kb)
                n += 1
                try:
                    await bot.pin_chat_message(gid, sent.message_id, disable_notification=False)
                except TelegramError:
                    pass
            except TelegramError as e:
                log.warning("main group announce to %s failed: %s", gid, e)
            await asyncio.sleep(SEND_DELAY)
        background(broadcast(bot, state, text, kb))
        await send(bot, cid_admin, f"📣 الإعلان نزل ومتثبت في {n} جروب، وبيتبعت دلوقتي لكل المشتركين في الخاص.")
        return
    if m.get("chat"):
        head = (f"👥 <b>الجروب الرسمي:</b> «{escape(m.get('title', ''))}»\n{m.get('link')}\n"
                f"القفل: {'شغال 🔒 (أدوات الخاص لأعضاء الجروب بس)' if m.get('on', True) else 'مقفول 🔓 (البوت شغال للكل)'}\n"
                f"الإعلان: {'نزل ' + m['announced'] if m.get('announced') else 'لسه'}\n\nتغيّر الجروب من هنا:")
    else:
        head = ("👥 <b>اختار الجروب الرسمي</b>\nاعمل الجروب، ضيف البوت أدمن (معاه صلاحية الدعوة بلينك)، ابعت فيه أي رسالة، "
                "وبعدها اختاره من هنا:")
    rows = []
    for gid in dict.fromkeys(list(state["channels"]) + list(state.get("quiet", []))):
        if gid >= 0 or gid in M.vip_ids(state):
            continue
        try:
            title = (await bot.get_chat(gid)).title or str(gid)
        except TelegramError:
            continue
        rows.append([InlineKeyboardButton(f"{'✅ ' if gid == m.get('chat') else ''}{title}"[:60], callback_data=f"mg:set:{gid}")])
    if m.get("chat"):
        rows.append([InlineKeyboardButton("📣 ابعت الإعلان في الجروبات + المشتركين", callback_data="mg:ann")])
        rows.append([InlineKeyboardButton("🔓 افتح البوت للكل" if m.get("on", True) else "🔒 رجّع القفل",
                                          callback_data="mg:off" if m.get("on", True) else "mg:on")])
    await send(bot, cid_admin, head, markup=InlineKeyboardMarkup(rows) if rows else None)


IMG_USE: dict[int, list] = {}


def img_ok(uid: int) -> bool:
    """1 picture per 20 s and 15 a day per person (memory only; a restart forgets, which is fine)."""
    t, day = time.time(), datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
    last, d, n = IMG_USE.get(uid, [0, day, 0])
    if d != day:
        n = 0
    if t - last < 20 or n >= 15:
        return False
    IMG_USE[uid] = [t, day, n + 1]
    return True


async def tg_photo(bot: Bot, uid: int) -> bytes | None:
    """The person's own Telegram profile photo, if it's visible to bots."""
    try:
        pics = await bot.get_user_profile_photos(uid, limit=1)
        if pics.total_count and pics.photos:
            f = await bot.get_file(pics.photos[0][-1].file_id)
            return bytes(await f.download_as_bytearray())
    except Exception as e:      # no photo / hidden / Telegram hiccup → initials, never a failed picture
        log.info("no profile photo for %s: %s", uid, e)
    return None


def duel_name(state: dict, user) -> str:
    from . import challenge as CH
    p = CH_players(state).get(str(user.id)) or {}
    strict = not (user.id in ADMIN_IDS or user.id in state["admins"])
    return (p.get("card_name") or CH.clean_name(getattr(user, "full_name", "") or "", strict)
            or CH.clean_name(user.first_name or "", strict) or "لاعب")


def duel_kb(k: str | None = None, uid: int | None = None) -> InlineKeyboardMarkup:
    rows = []
    if k:
        rows.append([InlineKeyboardButton("🖼 صورة المبارزة (VS) للستوري", callback_data=f"dl:img:{k}")])
    rows += [[InlineKeyboardButton("⚔️ مبارزة جديدة · اختار سهمك", callback_data="dl:new")],
             [InlineKeyboardButton("📋 مبارزاتي", callback_data="dl:my"),
              InlineKeyboardButton("📜 القواعد", callback_data="dl:rules")],
             [InlineKeyboardButton("🏆 تحدي ميكا · محفظتي وترتيبي", callback_data="ch:me")],
             [InlineKeyboardButton("⬅️ الرئيسية", callback_data="menu:home")]]
    return InlineKeyboardMarkup(rows)


async def duel_set_notice(bot: Bot, state: dict, k: str) -> None:
    from . import duel as DU
    x = DU.D(state)["list"][k]
    for me, other in ((x["a"], x["b"]), (x["b"], x["a"])):
        mine_s = x["sa"] if me == x["a"] else x["sb"]
        await send(bot, int(me), f"⚔️ <b>المبارزة #{k} اتحددت!</b>\n\n"
                   f"إنت: <b>{mine_s}</b> ضد <b>{DU._name(state, other, x)}</b> (سهمه مستخبي لحد ما الجلسة تفتح)\n"
                   f"📅 يوم المبارزة: جلسة <b>{x['day']}</b>\nالنتيجة توصلك هنا بعد الإغلاق الرسمي بتاع اليوم ده.\n\n{DU.FOOT}",
                   markup=duel_kb())


async def duel_text(bot: Bot, state: dict, user, cid: int, k: str | None, arg: str) -> None:
    from . import duel as DU
    DU.expire(state)
    uid = str(user.id)
    if not arg:
        L = DU.status_lines(state, uid)
        await send(bot, cid, DU.rules() + (("\n\n⚔️ <b>مبارزاتك</b>\n" + "\n".join(L)) if L else ""), markup=duel_kb())
        return
    sym, why = await asyncio.to_thread(DU.pick, arg, resolve)
    if not sym:
        await send(bot, cid, f"⚠️ {escape(why or 'اكتب سهم واحد')}\n\nمثال: <code>مبارزة COMI</code>")
        return
    if DU.too_many(state, uid):
        await send(bot, cid, f"عندك {DU.MAX_PER_DAY} مبارزات على نفس اليوم بالفعل 🙏 استنى نتيجتهم.")
        return
    if k:      # accepting a friend's invite
        x = DU.D(state)["list"].get(k)
        if not x or x["st"] != "open":
            await send(bot, cid, "المبارزة دي مش متاحة (اتقبلت أو خلصت). ابدأ واحدة جديدة: <code>مبارزة COMI</code>")
            return
        if x["a"] == uid:
            await send(bot, cid, "مينفعش تبارز نفسك 😄 ابعت اللينك لصاحبك.")
            return
        if DU.same_pair(state, x["a"], uid, DU.duel_day(DU.now())):
            await send(bot, cid, "إنتوا الاتنين عندكم مبارزة على نفس اليوم بالفعل. مبارزة واحدة بس بين نفس الاتنين في اليوم 🙏")
            return
        if DU.accept(state, k, uid, sym, duel_name(state, user)) is None:
            await send(bot, cid, "المبارزة مبقتش متاحة أو وصل لاعب للحد اليومي. جرّب واحدة جديدة.", markup=duel_kb())
            return
        await duel_set_notice(bot, state, k)
        return
    DU.D(state).setdefault("draft", {})[uid] = sym
    await send(bot, cid, DU.chosen_text(sym), markup=InlineKeyboardMarkup([
        [InlineKeyboardButton("🔗 ابعت المبارزة لصاحبك (لينك باسمك)", callback_data="dl:link")],
        [InlineKeyboardButton("🎲 دوّرلي على منافس عشوائي", callback_data="dl:rand")],
        [InlineKeyboardButton("📜 القواعد", callback_data="dl:rules")]]))


async def duel_button(bot: Bot, state: dict, user, cid: int, what: str) -> None:
    from urllib.parse import quote
    from . import duel as DU, sharecard as SC
    uid = str(user.id)
    d = DU.D(state)
    DU.expire(state)
    if what == "my":
        await duel_text(bot, state, user, cid, None, "")
    elif what == "rules":
        await send(bot, cid, DU.rules(), markup=duel_kb())
    elif what == "new":
        await send(bot, cid, "⚔️ ابعت السهم اللي هتنافس بيه، كده:\n<code>مبارزة COMI</code>\n\n(سهم واحد من أكبر 180 سهم)")
    elif what in ("link", "rand"):
        sym = d.get("draft", {}).pop(uid, None)
        if not sym:
            await send(bot, cid, "اختار سهمك الأول: <code>مبارزة COMI</code>")
            return
        if DU.too_many(state, uid):
            await send(bot, cid, f"عندك {DU.MAX_PER_DAY} مبارزات على نفس اليوم بالفعل 🙏")
            return
        if what == "link":
            k = DU.create(state, uid, sym, duel_name(state, user))
            link = f"https://t.me/{BOT_USERNAME}?start=dl{k}"
            txt = f"⚔️ بتحداك مبارزة يوم ضد يوم في البورصة المصرية: سهم قصاد سهم، جلسة واحدة. تقبل؟ 👇"
            await send(bot, cid, f"🔗 <b>لينك المبارزة #{k}</b>\n{link}\n\nسهمك <b>{sym}</b> مستخبي عن صاحبك لحد ما الجلسة تفتح. "
                       "اللينك شغال يومين.", markup=InlineKeyboardMarkup([
                           [InlineKeyboardButton("📤 ابعته على تليجرام", url=f"https://t.me/share/url?url={quote(link)}&text={quote(txt)}")],
                           [InlineKeyboardButton("💬 ابعته واتساب", url=f"https://wa.me/?text={quote(txt + ' ' + link)}")]]))
        else:
            got = DU.match(state, uid, sym, duel_name(state, user))
            if got:
                await duel_set_notice(bot, state, got["id"])
            else:
                await send(bot, cid, f"🎲 تمام، إنت في قايمة الانتظار بسهم <b>{sym}</b>. أول ما لاعب تاني يطلب منافس هنوصّلكم "
                           "ونبعتلك هنا (لحد يومين).", markup=InlineKeyboardMarkup([[InlineKeyboardButton("❌ اخرج من الانتظار", callback_data="dl:unq")]]))
    elif what == "unq":
        d["queue"] = [x for x in d["queue"] if x[0] != uid]
        await send(bot, cid, "تمام، خرجت من قايمة الانتظار.")
    elif what.startswith("img:"):
        k = what[4:]
        x = d["list"].get(k)
        if not x or uid not in (x["a"], x.get("b")) or x["st"] not in ("set", "done") or not DU.started(x["day"]):
            await send(bot, cid, "صورة المبارزة بتطلع بعد ما الجلسة بتاعتها تفتح 🙏")
            return
        if not img_ok(user.id):
            await send(bot, cid, "⏳ استنى شوية قبل صورة جديدة (صورة كل 20 ثانية، و15 في اليوم) 🙏")
            return
        await send(bot, cid, "⏳ بجهّز صورة المبارزة…")
        # Do not turn somebody else's profile photo/name into a shareable image.
        pa = pb = None
        done = x["st"] == "done"
        img = await asyncio.to_thread(SC.duel_card,
                                      {"name": "لاعب A", "photo": pa, "sym": x["sa"], "pct": x.get("ra") if done else None},
                                      {"name": "لاعب B", "photo": pb, "sym": x["sb"], "pct": x.get("rb") if done else None},
                                      x["day"], x.get("res") if done else None, BOT_USERNAME)
        try:
            await bot.send_photo(cid, img, caption="⚔️ صورة المبارزة حسب الإغلاقات المتحقق منها. لعبة بفلوس افتراضية، مش توصية.",
                                 reply_markup=duel_kb())
            await bot.send_document(cid, InputFile(io.BytesIO(img), filename=f"mika_duel_{k}.jpg"), caption="📥 بالجودة الكاملة")
        except TelegramError as e:
            log.warning("duel card failed: %s", e)


def duel_pct(sym: str, day: str) -> float | None:
    """A stock's % on the duel day: confirmed close of that day vs the confirmed close of the session before."""
    from .market import tv_quote
    q = tv_quote(sym)
    if not q:
        return None
    days = sorted({q["day"]} | ({q["bar1"]["day"], q["day2"]} if "bar1" in q else set()))
    prev = [x for x in days if x < day]
    if day not in days or not prev:
        return None
    c1, c0 = close_on(sym, day), close_on(sym, prev[-1])
    if not c1 or not c0:
        return None
    pct = (c1 / c0 - 1) * 100
    return pct if abs(pct) <= 21 else None   # bigger = corporate action / bad data: no result


DUEL_BUSY = False


async def duel_job(bot: Bot, state: dict, today: str) -> None:
    """After the official closes: settle today's duels, DM both players the result + the VS picture button."""
    global DUEL_BUSY
    from . import duel as DU
    DU.expire(state)
    due = DU.due(state, today)
    if DUEL_BUSY or not due or state.get("last_wrap") != today:
        return
    d = DU.D(state)
    tries = d.get("try") if (d.get("try") or [""])[0] == today else [today, 0, 0]
    if time.time() - tries[2] < 900:
        return
    d["try"] = [today, tries[1] + 1, int(time.time())]
    DUEL_BUSY = True

    async def run():
        global DUEL_BUSY
        try:
            need = sorted({(x["sa"], x["day"]) for _, x in due} | {(x["sb"], x["day"]) for _, x in due})

            def fetch():
                out = {}
                for sym, day in need:
                    out[(sym, day)] = duel_pct(sym, day)
                    time.sleep(0.3)
                return out
            res = await asyncio.to_thread(fetch)
            n = 0
            for k, x in due:
                r = DU.settle(state, k, res.get((x["sa"], x["day"])), res.get((x["sb"], x["day"])), today)
                if r == "void":
                    for who in (x["a"], x["b"]):
                        await send(bot, int(who), f"⚔️ المبارزة #{k} اتلغت: مقدرناش نتأكد من أسعار الإغلاق الرسمية من مصدرين. "
                                   "محدش كسب ولا خسر، وتقدر تبدأ واحدة جديدة.", markup=duel_kb())
                elif r:
                    n += 1
                    for who in (x["a"], x["b"]):
                        await send(bot, int(who), DU.result_text(state, x, who), markup=duel_kb(k))
                        await asyncio.sleep(0.06)
            log.info("duels settled for %s: %d of %d", today, n, len(due))
        except Exception:
            log.exception("duel job failed")
        finally:
            DUEL_BUSY = False
    background(run())


def challenge_kb(uid: int | None = None, private: bool = True) -> InlineKeyboardMarkup:
    """Wide buttons, one per row, each saying what it opens (owner 2026-12-31: «خليها واسعة وفيها تفاصيل»)."""
    from urllib.parse import quote
    from . import challenge as CH, duel as DU
    if not private:
        return InlineKeyboardMarkup([
            [InlineKeyboardButton("🏆 ادخل التحدي في الخاص", url=f"https://t.me/{BOT_USERNAME}?start=tahadi")],
            [InlineKeyboardButton("⚔️ ابدأ مبارزة في الخاص", url=f"https://t.me/{BOT_USERNAME}?start=duel")],
            [InlineKeyboardButton("📊 الترتيب", callback_data="ch:board")],
        ])
    p = CH_players(STATE).get(str(uid)) if uid else None
    rows = []
    if p:
        b = CH.board(STATE)
        r = CH.rank_of(b, uid)
        v = CH.value(p)
        if r and v:
            me = f"🏆 محفظتي · المركز {r} من {len(b)} · {CH._pct(v)}"
        elif p.get("base"):
            me = "🏆 محفظتي · راجع حالة الإغلاق والترتيب"
        else:
            me = f"🏆 محفظتي · مستني إغلاق {p['base_day']}"
        rows.append([InlineKeyboardButton(me, callback_data="ch:me")])
    else:
        rows.append([InlineKeyboardButton("🏆 ادخل التحدي · 100 ألف افتراضي و5 أسهم", callback_data="ch:join")])
    st = CH.board_status(STATE)
    rows.append([InlineKeyboardButton(f"📊 الترتيب · {st['ranked']} محسوبة من {len(CH_players(STATE))}", callback_data="ch:board")])
    w, l, dr = DU.record(STATE, str(uid)) if uid else (0, 0, 0)
    rows.append([InlineKeyboardButton("⚔️ مبارزة يوم ضد يوم · سهم قصاد سهم" + (f" · {w}-{l}" if w or l else ""),
                                      callback_data="dl:rules")])
    if p:
        link = f"https://t.me/{BOT_USERNAME}?start=vs{uid}"   # 🥊 duel link (counts as a referral too)
        url = f"https://t.me/share/url?url={quote(link)}&text={quote(CH.share_text(STATE, uid))}"
        rows.append([InlineKeyboardButton("🥊 ابعت التحدي لصاحبك · لينك باسمك", url=url)])
        if CH.card_data(STATE, uid):
            rows.append([InlineKeyboardButton("🖼 بطاقة ترتيبي (بدون صورة شخصية)", callback_data="ch:img")])
            rows.append([InlineKeyboardButton("📸 بطاقة بصورتي الشخصية (اختياري)", callback_data="ch:img:photo")])
        rows.append([InlineKeyboardButton("✍️ اكتب اسمك اللي يطلع على الصورة", callback_data="ch:name")])
    rows.append([InlineKeyboardButton("📜 القواعد والجوايز (أول 3 = 30 يوم برو)", callback_data="ch:rules")])
    rows.append([InlineKeyboardButton("⬅️ الرئيسية", callback_data="menu:home")])
    return InlineKeyboardMarkup(rows)


async def challenge_cmd(bot: Bot, state: dict, user, cid: int, arg: str) -> None:
    """🏆 تحدي ميكا in private: rules / join with 5 stocks / my portfolio."""
    from . import challenge as CH
    c = CH.S(state)
    uid = user.id
    if str(uid) in c["players"] or not arg.strip():
        await send(bot, cid, CH.me_text(state, uid) if str(uid) in c["players"] else CH.rules_text(),
                   markup=challenge_kb(uid if str(uid) in c["players"] else None))
        if str(uid) in c["players"] and arg.strip():
            await send(bot, cid, "اختيارك نهائي للموسم ده، ومينفعش يتغير 🙏")
        return
    if not CH.open_for_join():
        await send(bot, cid, "الاشتراك في الموسم ده قفل. تابع الترتيب في جروب ميكافيلي، والموسم الجاي هنعلن عنه هناك.",
                   markup=challenge_kb())
        return
    picks, why = await asyncio.to_thread(CH.parse_picks, arg, resolve)
    if not picks:
        await send(bot, cid, f"⚠️ {escape(why)}\n\nاكتب كده: <code>تحدي COMI TMGH ETEL SWDY JUFO</code>")
        return
    day = CH.join(state, uid, user.first_name or "", picks)
    rv = c["players"][str(uid)].get("rival")
    if rv:
        await send(bot, int(rv), f"🥊 <b>تحديك اتقبل!</b> {escape(user.first_name or 'صاحبك')} في التحدي دلوقتي بـ {' '.join(picks)}.\n"
                                 "من أول إغلاق هتلاقوا بعض في «إنت وصحابك» في محفظتك.", markup=challenge_kb(int(rv)))
    await send(bot, cid, f"✅ <b>دخلت تحدي ميكا</b> بـ: <b>{' '.join(picks)}</b>\n\n"
                         f"سعر دخولك هيبقى إغلاق جلسة {day} الرسمي، وكل يوم بعد القفل هتلاقي ترتيبك هنا وفي جروب ميكافيلي.\n\n"
                         f"ابعت التحدي لصاحبك من الزرار، ولو دخل البوت جديد من لينكك بيتحسبلك في مفتاح ميكا كمان.\n\n{CH.FOOT}",
               markup=challenge_kb(uid))


CH_BUSY = False


async def challenge_dm(bot: Bot, state: dict, uids: list[str], head: str) -> None:
    """A player's own portfolio in private; not to people who stopped the bot or asked for quiet."""
    from . import challenge as CH
    off, n = set(state.get("stopped", [])) | CARE.asleep(state), 0
    for uid in uids:
        p = CH.S(state)["players"].get(uid)
        if p and p.get("base") and int(uid) not in off:
            await send(bot, int(uid), head + CH.me_text(state, int(uid)), markup=challenge_kb(int(uid)))
            n += 1
            await asyncio.sleep(0.06)
    log.info("challenge: portfolio sent to %d players", n)


async def challenge_job(bot: Bot, state: dict, today: str, hm: str, weekday: int) -> None:
    """After the official closes: score every portfolio with confirmed closes (background), then post the board:
    every day in the official group, Thursday in every group, the final + prizes on the last day."""
    global CH_BUSY
    from . import challenge as CH
    c = CH.S(state)
    if CH_BUSY or not c["players"] or c.get("final"):
        return
    def checked_close(sym, day):
        try:
            px = close_on(sym, day)
            return px if CH.valid_price(px) else None
        except Exception:
            log.warning("challenge close fetch failed: %s %s", sym, day, exc_info=True)
            return None
    # Catch-up (owner 2026-12-31 «احسب إغلاق النهارده كمان»): the last wrapped session was never scored (the contest
    # used to wait for a complete set forever) → score that session now, with whatever closes are confirmed.
    lw = state.get("last_wrap") or ""
    # A partial session must also be recovered the next morning/weekend.
    catch = lw != today and "" < lw <= CH.END_DAY and today > lw and (
        (c.get("scored") or "") < lw or (c.get("scored") == lw and not CH.score_ready(state, lw)))
    if today > CH.END_DAY:
        if lw < CH.END_DAY:
            return
        # The closing day may have been incomplete. Retry its dated prices,
        # never the next trading day; do not finalize with missing players.
        today, catch = CH.END_DAY, True
    if catch:
        if today != CH.END_DAY:
            today = lw
        weekday = datetime.strptime(today, "%Y-%m-%d").weekday()
    if state.get("last_wrap") != today and not (today == CH.END_DAY and lw >= today):
        target = c.get("scored")
        if target and target < today:
            late = CH.late_entries(state, target, inclusive=True)
            if late and time.time() - c.get("history_try", 0) >= 900:
                c["history_try"] = int(time.time())
                CH_BUSY = True
                async def repair_history():
                    global CH_BUSY
                    try:
                        def retrieve():
                            back = {}
                            for day, picks in sorted(late.items()):
                                for sym in sorted(picks):
                                    px = checked_close(sym, day)
                                    if px:
                                        back.setdefault(day, {})[sym] = px
                            return back
                        back = await asyncio.to_thread(retrieve)
                        if c.get("scored") == target:
                            fixed = CH.backfill(state, back)
                            CH.repair_verified_history(state)
                            log.info("challenge historical entry recovery: %d portfolios", len(fixed))
                    except Exception:
                        log.exception("challenge historical entry recovery failed")
                    finally:
                        CH_BUSY = False
                background(repair_history())
        return
    if (today != CH.END_DAY and c.get("scored") == today and CH.score_ready(state, today)
            and not CH.late_entries(state, today, inclusive=True)):
        return
    topup = c.get("scored") == today and (c.get("missing") or {}).get("day") == today and bool(c["missing"].get("syms"))
    if topup and today != CH.END_DAY:   # quietly retry missing stocks, including the next morning
        tries = c.get("topup_try") or ["", 0]
        if tries[0] == today and time.time() - tries[1] < 900:
            return
        c["topup_try"] = [today, int(time.time())]
        CH_BUSY = True

        async def top():
            global CH_BUSY
            try:
                miss = list(c["missing"]["syms"])
                got = await asyncio.to_thread(lambda: {s_: v for s_ in miss if (v := checked_close(s_, today))})
                if got and c.get("scored") == today:
                    jumps = {s: c["prices"][s][0] for s, px in got.items()
                             if c["prices"].get(s) and CH.valid_price(c["prices"][s][1])
                             and abs(px / c["prices"][s][1] - 1) > CH.JUMP}
                    adj = await asyncio.to_thread(lambda: {s: checked_close(s, d) for s, d in jumps.items()})
                    if c.get("scored") != today:
                        return
                    held = CH.apply_closes(state, today, got, adj, partial=True)
                    CH.repair_verified_history(state)
                    CH.sync_last(state)
                    log.info("challenge top-up %s: +%s, still waiting %s (held %s)", today, sorted(got),
                             c.get("missing", {}).get("syms"), held)
            except Exception:
                log.exception("challenge top-up failed")
            finally:
                CH_BUSY = False
        background(top())
        return
    if c.get("scored") != today or not CH.score_ready(state, today):
        tries = c.get("score_try") or ["", 0]
        if tries[0] == today and time.time() - tries[1] < 300:
            return
        c["score_try"] = [today, int(time.time())]
    if c.get("scored") == today and CH.score_ready(state, today):   # only a COMPLETE score can enter backfill-only mode
        tries = c.get("fix_try") if (c.get("fix_try") or [""])[0] == today else [today, 0, 0]
        if time.time() - tries[2] < 900:
            return
        c["fix_try"] = [today, tries[1] + 1, int(time.time())]
    CH_BUSY = True

    async def run():
        global CH_BUSY
        try:
            syms = CH.needed_syms(state, today)
            late = CH.late_entries(state, today, inclusive=True)
            fix_only = c.get("scored") == today and CH.score_ready(state, today)
            if fix_only:
                syms = sorted(set().union(*late.values())) if late else []

            def fetch():
                out, back = {}, {}
                for sym in syms:
                    r = None if fix_only else checked_close(sym, today)
                    if r:
                        out[sym] = r
                    for day in sorted({d for d, ps in late.items() if sym in ps}):
                        v = checked_close(sym, day)
                        if v:
                            back.setdefault(day, {})[sym] = v
                    time.sleep(0.3)
                return out, back
            closes, back = await asyncio.to_thread(fetch)
            # Only a complete same-session set may advance the contest.
            if not fix_only:
                complete = CH.stage_closes(state, today, closes)
                partial = complete is None
                if partial:
                    staged = dict(c.get("pending_closes", {}).get("prices", {}))
                    if today == CH.END_DAY or (hm < "17:30" and not catch) or not staged:
                        log.warning("challenge: waiting for complete dated closes (%s), %d/%d so far", today, len(staged), len(syms))
                        return
                    closes = staged
                else:
                    closes = complete
            jumps = {s_: c["prices"][s_][0] for s_, px in closes.items() if c["prices"].get(s_) and c["prices"][s_][1]
                     and abs(px / c["prices"][s_][1] - 1) > CH.JUMP}
            adj = {}
            if jumps:
                # A second fetch of one provider is not an independent confirmation.
                adj = await asyncio.to_thread(lambda: {s_: checked_close(s_, d_) for s_, d_ in jumps.items()})
                log.info("challenge: possible corporate action on %s; same-date corroboration %s", today, adj)
            if fix_only:  # already scored: only recover entries, no duplicate messages
                fixed = CH.backfill(state, back)
                CH.repair_verified_history(state)
                log.info("challenge entry recovery: %d portfolios", len(fixed))
                if today != CH.END_DAY:
                    return
                closes = {s: c["prices"][s][1] for s in CH.needed_syms(state, today)}
                partial = False
            if today == CH.END_DAY and any(
                    day < today and not all(CH.valid_price(back.get(day, {}).get(sym)) for sym in picks)
                    for day, picks in late.items()):
                log.warning("challenge final withheld: incomplete entry prices")
                return
            if not closes:
                log.warning("challenge: no confirmed closes for %s yet (%d stocks) — will retry", today, len(syms))
                return
            try:
                held = CH.apply_closes(state, today, closes, adj, partial=partial)
            except ValueError as e:
                log.warning("challenge score withheld: %s", e)
                return
            if partial:
                miss = CH.S(state).get("missing", {}).get("syms", [])
                log.warning("challenge partial score %s: waiting on %s (held corporate actions %s)", today, miss, held)
                for a in ADMIN_IDS | set(state["admins"]):
                    await send(bot, a, f"⚠️ تحدي ميكا {today}: إغلاق {', '.join(miss) or '—'} متأكدش من مصدرين. "
                                       "اللاعبين اللي أسهمهم كلها متأكدة اتحسبوا، والباقي مستني ومحدش اتحسب برقم مش متأكد.")
            # Apply corporate actions before backfilling already-adjusted entries.
            if today in late:
                back[today] = closes
            fixed = CH.backfill(state, back)
            CH.repair_verified_history(state)
            CH.sync_last(state)
            if today == CH.END_DAY and not CH.final_ready(state, today):
                log.warning("challenge final withheld: incomplete portfolios or stale same-session closes")
                return
            log.info("challenge scored for %s: %d/%d closes, %d players, %d recovered entries", today, len(closes), len(syms), len(c["players"]), len(fixed))
            for a in ADMIN_IDS | set(state["admins"]):
                await send(bot, a, CH.admin_text(state, len(syms), len(closes)))
            await challenge_dm(bot, state, list(c["players"]), "")   # every player's own daily result, once a day
            text = CH.board_text(state)
            if not text:
                return
            gid = MG.S(state).get("chat")
            final = today == CH.END_DAY
            if final:
                text = CH.board_text(state, 10, "🏁 النتيجة النهائية لتحدي ميكا · الموسم الأول")
            if gid:
                await send(bot, gid, text, markup=challenge_kb(private=False))
            if weekday == 3 or final:   # Thursday (and the last day): every group
                for cid in await groups_only(bot, state):
                    await send(bot, cid, text, markup=MG.announce_keyboard(state) if gid and MG.S(state).get("link") else None)
                    await asyncio.sleep(SEND_DELAY)
            if final and not c.get("final"):
                c["final"] = today
                for uid, p, v in CH.board(state)[:CH.PRIZE_TOP]:
                    exp = PRO.extend(state, int(uid), CH.PRIZE_DAYS, "gift:contest")
                    await send(bot, int(uid), f"🏆 مبروك! خلصت تحدي ميكا في المراكز الأولى، وكسبت <b>ميكا برو</b> لحد <b>{exp}</b>.\n\n{PRO.FEATURES}")
                    await PRO.invite(bot, state, int(uid), exp, send)
                    for a in ADMIN_IDS | set(state["admins"]):
                        await send(bot, a, f"🏆 جايزة التحدي: {escape(p['name'])} ({uid}) خد برو لحد {exp}")
            if today >= "2026-12-28" and not c.get("duel_dm") and CH.open_for_join():   # 🥊 once, after the first real moves
                c["duel_dm"] = today
                log.info("challenge duel announcement: groups + %d players", len(c["players"]))
                kb_join = InlineKeyboardMarkup([[InlineKeyboardButton("🏆 ادخل التحدي", url=f"https://t.me/{BOT_USERNAME}?start=tahadi")]])
                for cid in (await groups_only(bot, state)) + ([gid] if gid else []):
                    await send(bot, cid, CH.DUEL_POST, markup=kb_join)
                    await asyncio.sleep(SEND_DELAY)
                n = 0
                for uid in list(c["players"]):
                    await send(bot, int(uid), CH.DUEL_DM + "\n\n" + CH.FOOT, markup=challenge_kb(int(uid)))
                    n += 1
                    await asyncio.sleep(0.06)
                for a in ADMIN_IDS | set(state["admins"]):
                    await send(bot, a, f"🥊 «تحدّى صاحبك» + صورة الترتيب: اتعلن في الجروبات واتبعت لـ {n} لاعب.")
        except Exception:
            log.exception("challenge scoring failed")
        finally:
            CH_BUSY = False
    background(run())


async def challenge_launch(bot: Bot, state: dict, now) -> None:
    """One launch post: every group (pinned with notification) + the official group + every subscriber."""
    from . import challenge as CH
    c = CH.S(state)
    stamp = now.strftime("%Y-%m-%d %H:%M")
    if c.get("launched") or not ("2026-12-26 08:00" <= stamp <= "2026-12-27 23:00"):   # owner 2026-12-26: «شغل التحدي دلوقتي»
        return
    c["launched"] = stamp
    text = CH.launch_text()
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("🏆 ادخل التحدي", url=f"https://t.me/{BOT_USERNAME}?start=tahadi")]])
    gid = MG.S(state).get("chat")
    for cid in (await groups_only(bot, state)) + ([gid] if gid else []):
        try:
            m = await bot.send_message(cid, text, parse_mode=ParseMode.HTML, reply_markup=kb)
            try:
                await bot.pin_chat_message(cid, m.message_id, disable_notification=False)
            except TelegramError:
                pass
        except TelegramError as e:
            log.warning("challenge launch to %s failed: %s", cid, e)
        await asyncio.sleep(SEND_DELAY)
    background(broadcast(bot, state, text, InlineKeyboardMarkup([[InlineKeyboardButton("🏆 ادخل التحدي", callback_data="ch:me")]])))
    for a in ADMIN_IDS | set(state["admins"]):
        await send(bot, a, "🏆 تحدي ميكا اتعلن في الجروبات (متثبت) وبيتبعت للمشتركين دلوقتي.")


MAIN_NEWS_LAST = -1e9


CARE_BUSY = False


async def care_job(bot: Bot, state: dict, now) -> None:
    """💛 One honest «كمّل ولا وقّف؟» DM to silent subscribers (resumable), then sleep for non-answers after 7 days."""
    global CARE_BUSY
    c = CARE.S(state)
    stamp, hm = now.strftime("%Y-%m-%d %H:%M"), now.strftime("%H:%M")
    admins = ADMIN_IDS | set(state["admins"])
    if stamp < CARE.START or CARE_BUSY:
        return
    if c["done"] and not c.get("slept"):
        due = CARE.due_sleep(state)
        last = max(c["asked"].values(), default="")
        if last and stamp >= (datetime.strptime(last, "%Y-%m-%d %H:%M") + PRO_TD(days=CARE.WAIT_DAYS)).strftime("%Y-%m-%d %H:%M"):
            c["sleep"].extend(u for u in due if u not in c["sleep"])
            c["slept"] = f"{len(due)} ({stamp[:10]})"
            for a in admins:
                await send(bot, a, f"😴 حملة الاهتمام: {len(due)} ما ردّوش ولا استخدموا البوت في {CARE.WAIT_DAYS} أيام، "
                                   "فوقفت عنهم الرسايل اليومية (محدش اتمسح، وبيرجعوا أول ما يكتبوا).\n\n" + CARE.report(state))
        return
    if c["done"] or not (CARE.FROM_HM <= hm <= CARE.UNTIL_HM):
        return
    CARE_BUSY = True

    async def run():
        global CARE_BUSY
        try:
            if not c.get("before"):
                c["before"] = CARE.report(state)
                for a in admins:
                    await send(bot, a, "💛 حملة الاهتمام بدأت. ده الجرد قبلها:\n\n" + c["before"])
            for uid in CARE.targets(state):
                if str(uid) in c["asked"] or uid in admins:
                    continue
                if datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M") > CARE.UNTIL_HM:
                    return   # continue tomorrow evening
                c["asked"][str(uid)] = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d %H:%M")
                await send(bot, uid, CARE.ask_text(state, uid), markup=CARE.ask_kb())
                await asyncio.sleep(0.06)
            c["done"] = True
            for a in admins:
                await send(bot, a, f"💛 سؤال «كمّل ولا وقّف؟» وصل لـ {len(c['asked'])} مشترك ساكت. "
                                   f"اللي ما يردّش ولا يستخدم البوت هيقف عنه الإرسال اليومي بعد {CARE.WAIT_DAYS} أيام. "
                                   "تابع بـ /jard")
        finally:
            CARE_BUSY = False
    background(run())


MAIN_INVITE_BUSY = False


async def main_invite_job(bot: Bot, state: dict, now) -> None:
    """One DM to every subscriber who is not in the official group yet (checked one by one), resumable across runs."""
    global MAIN_INVITE_BUSY
    m = MG.S(state)
    stamp, hm = now.strftime("%Y-%m-%d %H:%M"), now.strftime("%H:%M")
    if MAIN_INVITE_BUSY or not m.get("chat") or not m.get("link") or stamp < MG.INVITE_FROM:
        return
    inv = m.setdefault("invite", {"done": [], "sent": 0, "members": 0, "fails": 0})
    if inv.get("fin"):
        return
    if hm > MG.INVITE_UNTIL or (stamp[:10] > MG.INVITE_FROM[:10] and hm < MG.INVITE_HM):
        return
    MAIN_INVITE_BUSY = True

    async def run():
        global MAIN_INVITE_BUSY
        try:
            done = set(inv["done"])
            admins = ADMIN_IDS | set(state["admins"])
            for uid in list(state["subscribers"]):
                if uid in done:
                    continue
                if datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M") > MG.INVITE_UNTIL:
                    return   # continue tomorrow
                if uid in admins or await MG.is_member(bot, state, uid):
                    inv["members"] += 1
                elif await send(bot, uid, MG.invite_text(state), markup=MG.keyboard(state)):
                    inv["sent"] += 1
                else:
                    inv["fails"] += 1
                done.add(uid)
                inv["done"].append(uid)
                await asyncio.sleep(0.06)
            inv["fin"] = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d %H:%M")
            try:
                count = await bot.get_chat_member_count(m["chat"])
            except TelegramError:
                count = "?"
            for a in admins:
                await send(bot, a, f"👥 دعوة الجروب الرسمي خلصت: اتبعتت لـ {inv['sent']} مشترك مش في الجروب · "
                                   f"{inv['members']} كانوا جوه أصلًا · {inv['fails']} قفلوا البوت.\n"
                                   f"عدد أعضاء الجروب دلوقتي: {count}")
        finally:
            MAIN_INVITE_BUSY = False
    background(run())


async def main_feed_job(bot: Bot, state: dict, now) -> None:
    """👥 The official group's own feed (bot/mainfeed.py): all news, a stock under the microscope, the weekly list."""
    global MAIN_NEWS_LAST
    from . import mainfeed as MF, fundcard as FC, news as N
    m = MG.S(state)
    gid = m.get("chat")
    if not gid:
        return
    if gid in state["channels"]:
        state["channels"].remove(gid)
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    if "08:00" <= hm <= "23:00" and time.monotonic() - MAIN_NEWS_LAST >= NEWS_EVERY:
        MAIN_NEWS_LAST = time.monotonic()
        items = await asyncio.to_thread(N.latest)
        for x in MF.news_due(state, items, today):
            syms = N.stocks_of(x)
            await send(bot, gid, N.post_text(x), markup=symbols_keyboard(syms[:4], False, BOT_USERNAME) if syms else None)
            await asyncio.sleep(SEND_DELAY)
    if MF.SPOT_AT <= hm <= MF.SPOT_UNTIL and m.get("spot_day") != today and state.get("fair", {}).get("rows"):
        m["spot_day"] = today
        for sym in MF.spot_candidates(state):
            d, _ = await asyncio.to_thread(FC.compute, sym)
            if not d or not d.get("fair"):
                continue
            card = FC.render(d, False, state.get("fair"))
            ok = await send(bot, gid, "🔍 <b>سهم النهارده تحت المجهر</b>\n\n" + card, markup=InlineKeyboardMarkup(
                [[InlineKeyboardButton("🔍 تحليل السهم في البوت", url=f"https://t.me/{BOT_USERNAME}?start=a_{sym}")]]))
            if not ok:
                break
            m.setdefault("spot_hist", {})[sym] = time.time()
            m["spot_flip"] = m.get("spot_flip", 0) + 1
            hook = re.sub(r"<[^>]+>", "", FC.hook(d))
            kb = MG.announce_keyboard(state)
            for cid in await groups_only(bot, state):
                await send(bot, cid, MF.teaser(hook, m.get("title") or "ميكافيلي"), markup=kb)
                await asyncio.sleep(SEND_DELAY)
            log.info("main group spotlight: %s", sym)
            break
    if (now.weekday() == MF.LIST_DAY and MF.LIST_AT <= hm <= MF.LIST_UNTIL and m.get("list_day") != today
            and state.get("fair", {}).get("rows")):
        m["list_day"] = today
        await send(bot, gid, FC.list_text(state["fair"], "disc", False), markup=InlineKeyboardMarkup(
            [[InlineKeyboardButton("📊 شوف أي سهم بالسعر العادل", url=f"https://t.me/{BOT_USERNAME}?start=menu")]]))


async def groups_panel(bot: Bot, state: dict):
    """Admin: every group/channel the bot knows, 🔊 active or 🤫 quiet, one button each to switch."""
    rows, lines = [], []
    vip = M.vip_ids(state)
    for cid in dict.fromkeys(list(state["channels"]) + list(state.get("quiet", []))):
        if cid >= 0 or cid in vip:
            continue
        try:
            title = (await bot.get_chat(cid)).title or str(cid)
        except TelegramError:
            continue
        quiet = cid in state.get("quiet", [])
        lines.append(f"{'🤫' if quiet else '🔊'} {escape(title)}")
        rows.append([InlineKeyboardButton(f"{'🔊 رجّع البوت في' if quiet else '🤫 اسكت في'} {title}"[:60], callback_data=f"gq:{cid}")])
    text = ("👥 <b>الجروبات والقنوات</b>\n🔊 = البوت شغال فيها · 🤫 = ساكت\n\n" + "\n".join(lines)
            + "\n\nدوس على أي زرار يغيّر حالته على طول.") if lines else "مفيش جروبات معروفة للبوت."
    return text, InlineKeyboardMarkup(rows) if rows else None


async def community_job(bot: Bot, state: dict, today: str, hm: str, weekday: int) -> None:
    """💬 Community posts in the groups (bot/community.py): questions, quizzes, polls, stories, tools.
    2 a day after the close on session days, 5 on Friday/Saturday. Each slot once; quiet groups are never touched."""
    from . import community as CM
    d = CM.due(state, today, hm, weekday)
    if not d:
        return
    key, kind = d
    CM.mark(state, key)
    item = CM.pick(state, kind)
    out = CM.render(kind, item)
    mk = None
    if kind == "tool":
        mk = InlineKeyboardMarkup([[InlineKeyboardButton("🤖 افتح البوت", url=f"https://t.me/{BOT_USERNAME}?start=community")]])
    n = 0
    for cid in await groups_only(bot, state):
        try:
            if "quiz" in out:
                q, opts, ok, why = out["quiz"]
                await bot.send_poll(cid, q, opts, type="quiz", correct_option_id=ok, explanation=why, is_anonymous=True)
            elif "poll" in out:
                q, opts = out["poll"]
                await bot.send_poll(cid, q, opts, is_anonymous=True)
            else:
                await send(bot, cid, out["text"], markup=mk)
            n += 1
        except TelegramError as e:
            log.warning("community post to %s failed: %s", cid, e)
        await asyncio.sleep(SEND_DELAY)
    log.info("community %s (%s) → %d groups", key, kind, n)


LAST_CHECK = -1e9  # "long ago", so the first check runs right away
LAST_FINAL = -1e9
FINAL_EVERY = 600     # seconds between checks for the official closes
WRAP_FROM = "14:50"   # after the 14:30 close and the closing auction
WRAP_UNTIL = "20:00"
CHECK_EVERY = 300  # seconds between intraday alert checks


async def intraday(bot: Bot, state: dict, today: str) -> None:
    """Fire price alerts and big-move heads-ups for watched/held stocks."""
    for uid, text in await asyncio.to_thread(P.due_alerts, state):
        await send(bot, uid, text, markup=InlineKeyboardMarkup([[InlineKeyboardButton("🔔 تنبيهاتي", callback_data="als")]]))
    await target_hits(bot, state)
    await live_risers(bot, state, today)
    await interest_moves(bot, state, today)
    syms = F.personal_symbols(state)
    if not syms:
        return
    from .market import live_changes   # today's session only (Yahoo + TradingView reconciled by bar date), never
    ch = await asyncio.to_thread(live_changes, syms)   # Yahoo's daily bar alone: it often carries yesterday's move
    for uid, text in await asyncio.to_thread(F.big_moves, state, ch, today):
        await send(bot, uid, text, markup=InlineKeyboardMarkup([[InlineKeyboardButton("🔍 شوف التحليل", callback_data=f"a:{text.split('(')[1].split(')')[0]}")]]))


async def interest_moves(bot: Bot, state: dict, today: str) -> None:
    """Private heads-up for people who asked about a stock that is now moving BIG_MOVE%."""
    INT.prune(state, today)
    syms = INT.symbols(state)
    if not syms:
        return
    from .market import live_changes
    ch = await asyncio.to_thread(live_changes, syms)  # today's session only
    for sym, (price, pct) in ch.items():
        if abs(pct) < INT.BIG_MOVE:
            continue
        if not await asyncio.to_thread(P.confirm_move, sym, price, pct):
            continue
        for uid in INT.targets(state, sym, "move"):
            await send(bot, uid, INT.move_text(sym, price, pct, INT.asked_when(state, uid, sym, today)),
                       markup=INT.keyboard(sym))
            await asyncio.sleep(SEND_DELAY)


async def alert_audit(bot: Bot, state: dict, today: str) -> None:
    """🧾 Owner 2026-12-28 («غلطات في الأرقام»): after the wrap, every live riser/faller alert of the day is checked
    against TradingView's final bar for today (date, high, low). The owner gets one honest report, problems first."""
    from .market import tv_quote
    mv = state.get("movers", {})
    if mv.get("date") != today:
        return
    items = [(s, st, "up") for s, st in mv.get("done", {}).items()] + [(s, st, "down") for s, st in mv.get("down", {}).items()]
    if not items:
        return
    bad, good = [], 0
    for sym, step, way in items:
        q = await asyncio.to_thread(tv_quote, sym)
        if not q or q["day"] != today or not q["prev"]:
            bad.append(f"• {sym} ({'+' if way == 'up' else '−'}{step}٪): مفيش بار متأكد للنهارده على TradingView")
            continue
        hi, lo = (q["high"] / q["prev"] - 1) * 100, (q["low"] / q["prev"] - 1) * 100
        ok = hi >= step - 0.3 if way == "up" else lo <= -step + 0.3
        if ok:
            good += 1
        else:
            bad.append(f"• {sym}: اتبعت {'+' if way == 'up' else '−'}{step}٪ بس أعلى/أقل النهارده كان {hi:+.1f}٪ / {lo:+.1f}٪")
        await asyncio.sleep(0.3)
    text = (f"🧾 <b>مراجعة تنبيهات النهارده</b> ({today})\n\n"
            f"✅ {good} تنبيه اتأكد إن الحركة حصلت فعلًا النهارده (أعلى/أقل سعر في بار اليوم الرسمي)."
            + (f"\n\n⚠️ <b>محتاجين مراجعة ({len(bad)}):</b>\n" + "\n".join(bad) if bad else "\nمفيش تنبيه غلط النهارده."))
    for a in ADMIN_IDS | set(state["admins"]):
        await send(bot, a, text)


async def pro_live(bot: Bot, state: dict, text: str, syms: list[str]) -> None:
    """⚡ «أول بأول» (owner 2026-12-26): the same confirmed post, to every Pro member in private first."""
    rows = [list(r) for r in symbols_keyboard(syms[:4], True, BOT_USERNAME).inline_keyboard] if syms else []
    rows.append([InlineKeyboardButton("🔕 وقّف «أول بأول»", callback_data="pm:off")])
    for uid in PRO.live_ids(state):
        await send(bot, uid, text, markup=InlineKeyboardMarkup(rows))
        await asyncio.sleep(0.05)


PRO_NEWS_LAST = -1e9


async def pro_news_job(bot: Bot, state: dict, now) -> None:
    """⚡ Every filtered Egypt-market news item to Pro members in private as it comes (08:00–23:00, max 12 a day)."""
    global PRO_NEWS_LAST
    hm, today = now.strftime("%H:%M"), now.strftime("%Y-%m-%d")
    if not ("08:00" <= hm <= "23:00") or time.monotonic() - PRO_NEWS_LAST < 5 * 60 or not PRO.live_ids(state):
        return
    PRO_NEWS_LAST = time.monotonic()
    from . import news as N
    p = PRO.S(state)
    items = await asyncio.to_thread(N.latest)
    if p.get("news_day") != today:
        p["news_day"], p["news_n"] = today, 0
    seen = p.setdefault("news_seen", [])
    if not p.get("news_seeded"):
        seen.extend(x["id"] for x in items)
        p["news_seeded"] = True
        p["news_seen"] = seen[-400:]
        return
    for x in reversed(items):
        if x["id"] in seen:
            continue
        seen.append(x["id"])
        if p["news_n"] >= 12:
            continue
        p["news_n"] += 1
        await pro_live(bot, state, "⚡ <b>أول بأول · ميكا برو</b>\n\n" + N.post_text(x), N.stocks_of(x))
    p["news_seen"] = seen[-400:]


async def live_risers(bot: Bot, state: dict, today: str) -> None:
    """Every few minutes in the session: tell the groups as soon as a stock crosses +3% / +6%."""
    hm = datetime.now(ZoneInfo(TIMEZONE)).strftime("%H:%M")
    if not state["channels"] or not ("10:05" <= hm <= "14:35"):
        return  # live = during the session only
    from .market import moves_now, rising_text, falling_text
    mv = state.setdefault("movers", {})
    if mv.get("date") != today:
        mv.clear()
        mv.update(date=today, done={}, down={})
    mv.setdefault("down", {})
    ups, downs = await asyncio.to_thread(moves_now, mv["done"], mv["down"])
    for items, done, build in ((ups, mv["done"], rising_text), (downs, mv["down"], falling_text)):
        if not items:
            continue
        for sym, _, step in items:
            done[sym] = step
        text = build(items)
        syms = [sym for sym, _, _ in items]
        await pro_live(bot, state, "⚡ <b>أول بأول · ميكا برو</b>\n\n" + text, syms)   # Pro first, then the groups
        for cid in list(state["channels"]):
            if not await send(bot, cid, text, markup=symbols_keyboard(syms, False, BOT_USERNAME)):
                state["channels"].remove(cid)
            await asyncio.sleep(SEND_DELAY)


async def target_hits(bot: Bot, state: dict) -> None:
    """Announce in every group when a stock the bot rated positive reaches its target."""
    open_calls = state.get("calls", {}).get("open", [])
    if not open_calls:
        return
    from .market import PRICE_TOL, tv_quote, cairo_today

    def today_look(sym):   # the confirmation must be TradingView's bar dated TODAY, with trades (2026-12-29)
        q = tv_quote(sym)
        return (q["close"],) if q and q["day"] == cairo_today() and q["volume"] > 0 else None
    now = await asyncio.to_thread(P.prices, [x["sym"] for x in open_calls])
    msgs = await asyncio.to_thread(CALLS.check, state, now, today_look, PRICE_TOL)
    today = datetime.now(ZoneInfo(TIMEZONE)).strftime("%Y-%m-%d")
    for sym, text in msgs:
        for uid in INT.targets(state, sym, "target"):
            await send(bot, uid, INT.target_text(sym, INT.asked_when(state, uid, sym, today), text),
                       markup=INT.keyboard(sym))
            await asyncio.sleep(SEND_DELAY)
        for cid in list(state["channels"]):
            if not await send(bot, cid, text):
                state["channels"].remove(cid)
            await asyncio.sleep(SEND_DELAY)
        for admin in ADMIN_IDS | set(state["admins"]):
            await send(bot, admin, text)


async def personal_summaries(bot: Bot, state: dict) -> int:
    """After the daily report: a personal note for each subscriber (portfolio, watchlist, alerts, tips),
    and the speculation radar for traders."""
    from .market import last_changes   # the session just closed, TradingView-patched when Yahoo lags
    ch = await asyncio.to_thread(last_changes, F.personal_symbols(state)) if F.personal_symbols(state) else {}
    spec = None
    sent = 0
    sleep = CARE.asleep(state)
    for uid in list(state["subscribers"]):
        u = state["users"].get(str(uid))
        if not u or uid in sleep:
            continue
        text = F.personal_summary(state, uid, ch)
        if text:
            await send(bot, uid, text, markup=menu_keyboard(True, BOT_USERNAME))
            sent += 1
        if u.get("type") == "trd":
            if spec is None:
                spec = await asyncio.to_thread(build_spec_report)
            await send(bot, uid, spec[0], markup=symbols_keyboard(spec[1], True, BOT_USERNAME))
        await asyncio.sleep(SEND_DELAY)
    return sent


# right → (its name in Telegram's admin screen, what doesn't work without it)
RIGHTS = {"can_invite_users": ("دعوة المستخدمين عبر رابط", "لينك الانضمام بموافقة مش بيتعمل، فالعضو الجديد مش بيوصله ترحيب في الخاص ولا بيتقبل لوحده"),
          "can_delete_messages": ("حذف الرسائل", "إعلانات ولينكات السبام مش بتتمسح"),
          "can_pin_messages": ("تثبيت الرسائل", "دعوة «دوس Start» والبوستات المهمة مش بتتثبت"),
          "can_restrict_members": ("حظر المستخدمين", "اللي مدته خلصت مش بيخرج من الجروب الخاص")}


async def perms_text(bot: Bot, state: dict) -> str:
    """Read only: which groups lack a right the bot uses, and what that stops. The owner changes it in Telegram."""
    vip, main = set(M.vip_ids(state)), MG.S(state).get("chat")
    ids, good, L = list(dict.fromkeys([*state["channels"], *vip, *([main] if main else [])])), 0, []
    for cid in ids:
        try:
            chat, me = await bot.get_chat(cid), await bot.get_chat_member(cid, bot.id)
        except TelegramError as e:
            L.append(f"❓ <code>{cid}</code>: مش قادر أشوفه ({type(e).__name__})")
            continue
        name = f"<b>{escape(chat.title or '')}</b> <code>{cid}</code>"
        if chat.type == "channel" or me.status == "creator":
            good += 1
            continue
        need = ["can_restrict_members", "can_invite_users"] if cid in vip else ["can_invite_users", "can_delete_messages", "can_pin_messages"]
        miss = [r for r in need if me.status != "administrator" or not getattr(me, r, False)]
        if not miss:
            good += 1
        else:
            L.append(f"⚠️ {name}" + ("" if me.status == "administrator" else " · البوت مش أدمن") + "".join(f"\n   • ناقص «{RIGHTS[r][0]}»: {RIGHTS[r][1]}" for r in miss))
    tail = f"✅ تمام: {good} من {len(ids)}" + ("\n\nعلشان تديله صلاحية: الجروب ← تعديل ← المشرفين ← البوت، وشغّل اللي ناقص بس. أنا ما بغيرش أي صلاحية لوحدي." if L else "")
    shown = []
    for x in L:                     # whole entries only: a message cut inside a tag would not be delivered
        if sum(map(len, shown)) + len(x) > 3200:
            shown.append(f"… و{len(L) - len(shown)} جروب كمان")
            break
        shown.append(x)
    return "🔐 <b>صلاحيات البوت في الجروبات</b>\n\n" + ("\n\n".join(shown) + "\n\n" if shown else "") + tail


async def patiently(call, what: str, waits=(1, 2, 4, 8, 15, 30, 30)):
    """Telegram unreachable for a moment at start-up used to end the whole run (26-12: a timeout and a failed connection)."""
    for i, w in enumerate((*waits, None)):
        try:
            return await call()
        except InvalidTokenError:
            raise
        except TelegramError as e:
            if w is None:
                raise
            wait = e.retry_after + 1 if isinstance(e, RetryAfter) else w
            log.warning("%s failed (try %d): %s; again in %ss", what, i + 1, type(e).__name__, wait)
            await asyncio.sleep(wait)


BEAT_EVERY, GAP_MIN = 600, 25


def beat(state: dict, now: datetime | None = None) -> None:
    """A sign of life in the saved state, so the next run (and bot/watch.py) can tell how long nobody was here."""
    now = now or datetime.now(timezone.utc)
    b = state.get("beat")
    if not b or (now - datetime.fromisoformat(b)).total_seconds() >= BEAT_EVERY:
        state["beat"] = now.isoformat(timespec="seconds")


def outage(state: dict, now: datetime | None = None) -> str:
    """At start-up: was there a gap? Noted once and told to the owner."""
    now, out = now or datetime.now(timezone.utc), []
    if state.get("beat"):
        last = datetime.fromisoformat(state["beat"])
        gap = int((now - last).total_seconds() // 60)
        if gap >= GAP_MIN:
            state["outages"] = (state.get("outages", []) + [{"from": state["beat"], "min": gap}])[-30:]
            f, t = (x.astimezone(ZoneInfo(TIMEZONE)).strftime("%d-%m %H:%M") for x in (last, now))
            out.append(f"🩺 <b>البوت كان واقف حوالي {gap} دقيقة</b> (من {f} لـ {t}).\nرجع يشتغل لوحده، ورسايل الناس اللي وصلت في الوقت ده بيرد عليها دلوقتي.")
    if at := state.pop("_recovered", None):
        out.append(f"⚠️ <b>ملف البيانات كان تالف</b>، فرجعت لآخر نسخة سليمة ({at}). راجع آخر المدفوعات: /payments. النسخة التالفة محفوظة ومتمسحتش.")
    state["beat"] = now.isoformat(timespec="seconds")
    return "\n\n".join(out)


def bosses() -> set[int]:
    """Who hears about trouble: the ADMIN_IDS setting plus the admins saved in the data (the setting was empty in production)."""
    return ADMIN_IDS | set((STATE or {}).get("admins", []))


async def tell_owners(bot: Bot, text: str) -> None:
    for a in bosses():
        try:
            await send(bot, a, text)
        except Exception as e:
            log.warning("telling an admin failed: %s", type(e).__name__)


async def save_now(bot: Bot, health: dict) -> bool | None:
    """Push, and say so when it keeps failing. None = this run is the old one and must stop."""
    try:
        ok = await asyncio.to_thread(persist)
    except ST.Newer:
        log.error("GitHub holds a newer state than this run: stopping without saving over it")
        return None
    now = time.monotonic()
    if ok:
        if health.pop("told", None):
            await tell_owners(bot, "✅ الحفظ على GitHub رجع يشتغل، وكل اللي حصل اتحفظ.")
        health.pop("since", None)
    else:
        health.setdefault("since", now)
        if now - health["since"] >= 300 and not health.get("told"):
            health["told"] = True
            await tell_owners(bot, "⚠️ <b>الحفظ على GitHub بيفشل من 5 دقايق</b>. البوت شغال وبيحاول تاني، بس لو وقف دلوقتي ممكن آخر حاجات حصلت تضيع.")
    return ok


async def run() -> None:
    if not TELEGRAM_BOT_TOKEN:
        log.warning("TELEGRAM_BOT_TOKEN secret is not set yet — nothing to do")
        return
    global BOT_USERNAME, STATE
    bot = QuietBot(TELEGRAM_BOT_TOKEN)
    try:
        await patiently(bot.initialize, "connecting to Telegram")
        try:
            state = load_state()
        except Unreadable:
            await tell_owners(bot, "🛑 <b>البوت وقف نفسه</b>: ملف البيانات مش بيتقري بالمفتاح الحالي (غالبًا التوكن اتغير). ما بدأش من الصفر علشان ما يمسحش بيانات الأعضاء. محتاج مراجعة.")
            raise
        ST.start_from(ROOT, STATE_REL)
        await serve(bot, state)
    finally:
        await bot.shutdown()


async def serve(bot: Bot, state: dict) -> None:
    global BOT_USERNAME, STATE
    crm_start = CD.prepare(state, STATE_PATH, lambda b: json.loads(_fernet().decrypt(b)), migrate)   # 🛟 backup + check before anything new
    state["channels"] = [c for c in state["channels"] if c < 0]  # groups/channels only
    state["channels"] = [c for c in state["channels"] if c not in set(state.get("quiet", []))]
    before = json.dumps(state, sort_keys=True)
    # Backup already checked by CD.prepare. Repair only contest state using
    # historical public evidence; never contact users or log identifiers.
    from . import challenge as CH
    repaired = CH.repair_verified_history(state)
    if state.get("challenge"):
        CH.sync_last(state)
    if repaired:
        log.info("challenge verified historical correction: %d portfolios", repaired)
    STATE = state
    deadline = time.monotonic() + RUN_MINUTES * 60
    BOT_USERNAME = (await patiently(bot.get_me, "getMe")).username
    log.info("running as @%s for %.0f min", BOT_USERNAME, RUN_MINUTES)
    await patiently(bot.delete_webhook, "deleteWebhook")
    if note := outage(state):
        log.warning("there was a gap before this run")
        await tell_owners(bot, note)
    if (wrong := PC.problems(state)) and state.get("conf_told") != M.today():
        state["conf_told"] = M.today()
        await tell_owners(bot, "🔒 <b>إعدادات ناقصة</b>\n\n" + "\n".join("• " + x for x in wrong))
    try:
        await CD.tell_owner(bot, state, crm_start, bosses(), send)
    except Exception:
        log.exception("deploy report failed")
    # One-time posts/broadcasts run in the background, so the bot answers
    # messages (and the admin) right away instead of after thousands of DMs.
    startup = asyncio.create_task(startup_jobs(bot, state))
    try:                 # 🟡 the owner's gold app engine (free: runs here, the page is static on GitHub)
        from . import goldhub
        goldhub.start((state.get("goldapp") or {}).get("k"))
    except Exception:
        log.exception("gold hub start failed")
    handled, misses, health = 0, 0, {}
    last_push, dirty, paid_was = time.monotonic(), False, money_key(state)
    while True:
        left = deadline - time.monotonic()
        try:
            updates = await bot.get_updates(
                offset=state["offset"], timeout=int(max(0, min(25, left))),
                allowed_updates=["message", "channel_post", "my_chat_member", "callback_query", "chat_join_request"],
            )
            misses = 0
        except TelegramError as e:
            log.warning("getUpdates failed: %s", e)
            await asyncio.sleep(min(30, 3 * 2 ** min(misses, 4)))
            misses += 1
            updates = []
        for u in updates:
            await process(bot, state, u)
            handled += 1
            paid = money_key(state)
            if paid != paid_was:        # a payment, a refund or a withdrawal is on GitHub before the next message is read
                save_state(state)
                paid_was, dirty = paid, True
                ok = await save_now(bot, health)
                if ok is None:
                    return await _leave()
                last_push, dirty = time.monotonic(), not ok
        if left > 0:                    # 27-12: a long evening job started in the last seconds ran past the time limit
            try:
                await scheduled(bot, state)
            except Exception:
                log.exception("scheduled job failed")
        beat(state)
        now_json = json.dumps(state, sort_keys=True)
        if now_json != before:  # keep the file current in case the job is stopped
            save_state(state)
            before = now_json
            dirty = True
        paid = money_key(state)
        if dirty and (time.monotonic() - last_push > PUSH_EVERY or paid != paid_was):     # a payment or a member record never waits
            paid_was = paid
            ok = await save_now(bot, health)
            if ok is None:
                return await _leave()
            last_push, dirty = time.monotonic(), not ok         # not saved = still waiting to be saved
        if left <= 0 and not updates:
            break
    if not startup.done():
        await startup
    if BACKGROUND:  # let subscriber broadcasts finish before the run ends
        await asyncio.wait(list(BACKGROUND), timeout=600)
    log.info("handled %d updates; subscribers=%d", handled, len(state["subscribers"]))
    state["subscribers"] = sorted(set(state["subscribers"]))
    save_state(state)
    if await save_now(bot, health) is None:
        return await _leave()
    try:
        from . import goldhub
        await asyncio.to_thread(goldhub.final_publish)
    except Exception:
        log.exception("gold final publish failed")


async def _leave() -> None:
    """Another run is ahead: take its file, so the workflow's last step can't put ours on top of it."""
    global STATE
    STATE = None
    for t in list(BACKGROUND):
        t.cancel()
    ST.git(ROOT, "checkout", "-q", "origin/main", "--", STATE_REL, ok=False)


def _graceful(*_):
    if STATE:
        try:
            save_state(STATE)
            persist()
        except ST.Newer:
            ST.git(ROOT, "checkout", "-q", "origin/main", "--", STATE_REL, ok=False)
        except Exception:
            log.exception("save on stop failed")
        try:
            from . import goldhub
            goldhub.final_publish()
        except Exception:
            pass
    raise SystemExit(0)


if __name__ == "__main__":
    import signal
    signal.signal(signal.SIGTERM, _graceful)
    signal.signal(signal.SIGINT, _graceful)
    asyncio.run(run())
