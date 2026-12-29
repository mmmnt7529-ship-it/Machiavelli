"""👥 جروب ميكافيلي الرسمي (owner 2026-12-26: «جروب البوت… لازم الكل يخش وإلا البوت هيقف»).

The owner creates the group and makes the bot an admin (bots can't create groups), then /maingroup in private →
picks it. From then on the bot's on-demand tools in PRIVATE work for members of that group only: anyone else gets
one message with a join button and «✅ دخلت». Never locked: admins, paying ميكا برو members (they paid for the
service), /start + the type question, /stop, the Pro/payment flow, the key/referral screens.
Scheduled DMs (alerts the person set, morning message, reports) keep going: they bring people back.
A check that fails (bot not admin there, Telegram error) lets the person through: the bot never stops for everyone
because of a setup problem. state["main"] = {chat, title, link, since, announced}."""
from __future__ import annotations

import time

from telegram import InlineKeyboardButton, InlineKeyboardMarkup
from telegram.error import TelegramError

OK_TTL, NO_TTL = 6 * 3600, 20
CACHE: dict[int, tuple[float, bool]] = {}
FREE_CMDS = {"/start", "/stop", "/pro", "/key", "/help", "/maingroup", "/id", "/unsubscribe", "/forgetme"}
FREE_DATA = ("p:", "pro", "key", "mg:", "vg:", "gq:", "em", "cm:")


def S(state: dict) -> dict:
    return state.setdefault("main", {})


def active(state: dict) -> bool:
    m = S(state)
    return bool(m.get("chat") and m.get("link") and m.get("on", True))


def keyboard(state: dict) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("👥 ادخل جروب ميكافيلي", url=S(state)["link"])],
                                 [InlineKeyboardButton("✅ دخلت، كمّل", callback_data="mg:chk")]])


def gate_text(state: dict) -> str:
    return ("🔒 <b>خطوة واحدة وتكمّل مع ميكا</b>\n\n"
            f"البوت بقى شغال لأعضاء جروب «{S(state).get('title') or 'ميكافيلي'}». الدخول مجاني وبدوسة واحدة من الزرار تحت.\n\n"
            "في الجروب حاجات مش بتنزل في أي مكان تاني: كل أخبار البورصة المصرية أول بأول، "
            "وكل يوم سهم تحت المجهر بأرباحه وتوزيعاته ونطاق سعره العادل، وقايمة الأسبوع بالسعر العادل.\n\n"
            "بعد ما تدخل ارجع هنا ودوس «✅ دخلت، كمّل».")


async def is_member(bot, state: dict, uid: int) -> bool:
    hit = CACHE.get(uid)
    if hit and time.time() - hit[0] < (OK_TTL if hit[1] else NO_TTL):
        return hit[1]
    try:
        m = await bot.get_chat_member(S(state)["chat"], uid)
        ok = m.status in ("member", "administrator", "creator") or (m.status == "restricted" and getattr(m, "is_member", False))
    except TelegramError:
        ok = True   # setup problem → let people through, never lock everyone out
    CACHE[uid] = (time.time(), ok)
    return ok


def exempt(state: dict, uid: int, admins: set, is_pro) -> bool:
    return uid in admins or is_pro(state, uid)


def announce_text(state: dict) -> str:
    return ("📣 <b>جروب ميكافيلي الرسمي</b>\n\n"
            f"عملنا جروب «{S(state).get('title') or 'ميكافيلي'}»، وفيه حاجات مش هتنزل في أي مكان تاني:\n\n"
            "كل أخبار البورصة المصرية أول بأول، مش 4 أخبار في اليوم بس.\n"
            "كل يوم الساعة 5 سهم تحت المجهر: أرباحه وتوزيعاته ومكرره ونطاق سعره العادل، بأرقام متطابقة من مصدرين.\n"
            "وكل سبت قايمة الأسبوع بالسعر العادل.\n\n"
            "ومن النهارده أدوات البوت في الخاص (كارت السهم، التنبيهات، المحفظة، الأسئلة) شغالة لأعضاء الجروب. "
            "الدخول مجاني وبدوسة واحدة، وكل حاجة فاضلة مجانية زي ما هي.\n\n"
            "ادخل من الزرار تحت 👇")


def announce_keyboard(state: dict) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("👥 ادخل جروب ميكافيلي", url=S(state)["link"])]])


# Owner 2026-12-26: «77 عضو بس واحنا 2100 في البوت». One targeted, resumable DM to subscribers who are NOT in the group yet.
INVITE_FROM = "2026-12-26 19:30"
INVITE_UNTIL = "21:30"   # never late at night; continues the next day from INVITE_HM
INVITE_HM = "11:00"


def invite_text(state: dict) -> str:
    return ("👥 <b>إنت لسه مش في جروب ميكافيلي الرسمي</b>\n\n"
            "البوت هيفضل يبعتلك هنا زي ما هو، بس فيه حاجات بقت بتنزل في الجروب بس:\n\n"
            "🏆 ترتيب تحدي ميكا كل يوم بعد القفل (في الجروبات التانية يوم الخميس بس)\n"
            "📰 كل أخبار البورصة المصرية أول بأول\n"
            "🔍 كل يوم الساعة 5: سهم تحت المجهر بأرباحه وسعره العادل\n\n"
            "وأدوات البوت في الخاص (كارت السهم، التنبيهات، المحفظة) بقت لأعضاء الجروب. الدخول مجاني بدوسة واحدة.\n\n"
            "دي رسالة واحدة بس، مش هتتكرر.")
