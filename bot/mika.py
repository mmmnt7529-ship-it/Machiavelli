"""🔑 مفتاح ميكا — referral growth.

Every subscriber has a personal link (t.me/<bot>?start=r<uid>) and a one-tap share button.
A friend counts only when they are NEW to the bot and pick their type (investor/trader/beginner),
so fake or repeat starts don't count. Every GOAL friends = VIP_DAYS in the private group: the bot sends a
one-person invite link (member_limit=1) so it can't be passed around. Expired VIPs are removed from the
private group and told how to renew. A daily leaderboard of top inviters goes to the groups.

State: state["ref"] = {"by": {uid: referrer}, "done": [uid], "n": {uid: count}, "granted": {uid: grants},
"day": {date: {uid: count}}, "vip": {uid: "YYYY-MM-DD" expiry}, "vip_chat": id|None, "pending": [uid]}
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from html import escape
from urllib.parse import quote
from zoneinfo import ZoneInfo

from telegram import Bot, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.error import TelegramError

log = logging.getLogger(__name__)

GOAL = 3
VIP_DAYS = 14
BOARD_TIME = "16:00"
TZ = ZoneInfo("Africa/Cairo")


def R(state: dict) -> dict:
    r = state.setdefault("ref", {})
    for k, v in (("by", {}), ("done", []), ("n", {}), ("granted", {}), ("day", {}), ("vip", {}),
                 ("vip_chat", None), ("vip_linked", None), ("pending", [])):
        r.setdefault(k, v)
    return r


def today() -> str:
    return datetime.now(TZ).strftime("%Y-%m-%d")


def link(bot_username: str, uid: int) -> str:
    return f"https://t.me/{bot_username}?start=r{uid}"


def share_url(bot_username: str, uid: int) -> str:
    text = ("📈 بوت مجاني للبورصة المصرية: اسأله عن سهمك يرد عليك بالسعر وبيقولك اتأكد منه منين، "
            "وبيبعتلك تنبيه لو سهم بتتابعه اتحرك. جربه من هنا 👇")
    return f"https://t.me/share/url?url={quote(link(bot_username, uid))}&text={quote(text)}"


def progress_bar(n: int) -> str:
    k = n % GOAL
    return "🟩" * k + "⬜" * (GOAL - k)


def key_text(state: dict, bot_username: str, uid: int) -> tuple[str, InlineKeyboardMarkup]:
    r = R(state)
    n = r["n"].get(str(uid), 0)
    exp = r["vip"].get(str(uid))
    left = GOAL - n % GOAL
    status = (f"👑 إنت VIP لحد <b>{exp}</b>. كل {GOAL} أصحاب كمان = {VIP_DAYS} يوم زيادة."
              if exp and exp >= today() else
              f"فاضلك <b>{left}</b> {'صاحب' if left == 1 else 'أصحاب'} وتدخل الجروب الخاص 🔓")
    text = (f"🔑 <b>مفتاح ميكا</b>\n\n"
            f"ابعت البوت لـ <b>{GOAL} من صحابك</b> وادخل <b>جروب ميكا الخاص مجانًا {VIP_DAYS} يوم</b> 🎁\n\n"
            f"{progress_bar(n)}  جبت <b>{n}</b>\n{status}\n\n"
            f"🔗 لينكك الخاص:\n<code>{link(bot_username, uid)}</code>\n\n"
            "✅ الصاحب بيتحسب لما يدخل البوت لأول مرة ويختار هو مستثمر ولا مضارب ولا مبتدئ.\n"
            "🏆 أكتر 5 بيجيبوا ناس بيتعلنوا كل يوم في الجروب.\n"
            "<i>ابعته لصحابك وقرايبك اللي مهتمين بالبورصة — مش في جروبات غريبة.</i>")
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("📤 ابعت لصحابك بضغطة", url=share_url(bot_username, uid))],
                               [InlineKeyboardButton("🔄 شوف عدادك", callback_data="key")]])
    return text, kb


def remember(state: dict, uid: int, arg: str, is_new: bool) -> None:
    """/start r<referrer> from a brand-new user: remember who brought them (counted later)."""
    if not is_new or not arg.startswith("r") or not arg[1:].isdigit():
        return
    ref = int(arg[1:])
    r = R(state)
    if ref != uid and str(uid) not in r["by"] and str(ref) in state.get("users", {}):
        r["by"][str(uid)] = ref


async def credit(bot: Bot, state: dict, uid: int, send, admins: set, bot_username: str) -> None:
    """The referred user picked their type: count them for whoever brought them."""
    r = R(state)
    ref = r["by"].get(str(uid))
    if ref is None or uid in r["done"]:
        return
    r["done"].append(uid)
    k = str(ref)
    r["n"][k] = r["n"].get(k, 0) + 1
    day = r["day"].setdefault(today(), {})
    day[k] = day.get(k, 0) + 1
    r["day"] = {d: v for d, v in r["day"].items() if d >= (datetime.now(TZ) - timedelta(days=7)).strftime("%Y-%m-%d")}
    n = r["n"][k]
    if n // GOAL > r["granted"].get(k, 0):
        r["granted"][k] = n // GOAL
        await grant(bot, state, ref, send, admins)
    else:
        left = GOAL - n % GOAL
        name = escape(state.get("users", {}).get(str(uid), {}).get("name", "") or "صاحبك")
        await send(bot, ref, f"🎉 {name} دخل البوت من لينكك!\n{progress_bar(n)} فاضلك <b>{left}</b> وتدخل "
                             f"جروب ميكا الخاص 🔓",
                   markup=InlineKeyboardMarkup([[InlineKeyboardButton("📤 ابعت لصحاب تانيين",
                                                                      url=share_url(bot_username, ref))]]))


async def grant(bot: Bot, state: dict, uid: int, send, admins: set) -> None:
    r = R(state)
    from . import pro as PRO
    exp = PRO.extend(state, uid, VIP_DAYS, "gift:key")
    if not r["vip_chat"]:
        if uid not in r["pending"]:
            r["pending"].append(uid)
        await send(bot, uid, f"🔓 <b>مبروك! فتحت مفتاح ميكا</b> 👑\nإنت VIP لحد <b>{exp}</b>.\n"
                             "لينك دخول الجروب الخاص هيوصلك هنا في أقرب وقت ✋")
        for a in admins:
            await send(bot, a, "🔑 فيه حد فتح مفتاح ميكا ومستني لينك الجروب الخاص. "
                               "ضيف البوت أدمن في الجروب الخاص (صلاحية دعوة أعضاء) واكتب فيه /vip")
        return
    await send_invite(bot, state, uid, exp, send)


async def send_invite(bot: Bot, state: dict, uid: int, exp: str, send) -> bool:
    r = R(state)
    try:
        inv = await bot.create_chat_invite_link(r["vip_chat"], member_limit=1, name=f"VIP {uid}"[:32],
                                                expire_date=datetime.now(TZ) + timedelta(days=2))
        try:  # if they were removed before, let them back in
            await bot.unban_chat_member(r["vip_chat"], uid, only_if_banned=True)
        except TelegramError:
            pass
    except TelegramError as e:
        log.warning("VIP invite failed: %s", e)
        if uid not in r["pending"]:
            r["pending"].append(uid)
        return False
    await send(bot, uid, f"🔓 <b>مبروك! فتحت مفتاح ميكا</b> 👑\n\nإنت VIP لحد <b>{exp}</b>.\n"
                         f"ادخل الجروب الخاص من هنا (اللينك ليك إنت بس، وشغال يومين):\n{inv.invite_link}")
    if uid in r["pending"]:
        r["pending"].remove(uid)
    return True


def vip_ids(state: dict) -> set:
    """The private VIP chat and its linked discussion (comments) group."""
    r = R(state)
    return {c for c in (r["vip_chat"], r["vip_linked"]) if c}


def is_vip_member(state: dict, uid: int) -> bool:
    exp = R(state)["vip"].get(str(uid))
    return bool(exp and exp >= today())


async def set_vip_chat(bot: Bot, state: dict, chat_id: int, send) -> int:
    """/vip inside the private group (admins): that group becomes the VIP group; waiting people get links."""
    r = R(state)
    r["vip_chat"] = chat_id
    try:  # a channel's comments group is private too
        r["vip_linked"] = (await bot.get_chat(chat_id)).linked_chat_id
    except TelegramError:
        r["vip_linked"] = None
    if r["vip_linked"] in state.get("channels", []):  # no market posts / promos in the comments group
        state["channels"].remove(r["vip_linked"])
    done = 0
    for uid in list(r["pending"]):
        exp = r["vip"].get(str(uid))
        if exp and exp >= today() and await send_invite(bot, state, uid, exp, send):
            done += 1
    return done


async def expire(bot: Bot, state: dict, send, bot_username: str) -> None:
    """Remove VIPs whose days are over from the private group (ban + unban = removed, can rejoin later)."""
    from . import crm as CRM, care as CARE
    r = R(state)
    t = today()
    for k, exp in list(r["vip"].items()):
        if exp >= t:
            continue
        removed = True
        for chat in vip_ids(state):
            if r["vip"].get(k) != exp:
                removed = False
                break
            try:
                await bot.ban_chat_member(chat, int(k))
                await bot.unban_chat_member(chat, int(k))
            except TelegramError:
                removed = False
                log.warning("VIP removal failed; expiry retained for retry")
        if not removed or r["vip"].get(k) != exp:
            continue
        del r["vip"][k]
        quiet = r.get("quiet_end", {}).pop(k, None)
        if quiet or int(k) in state.get("stopped", []) or int(k) in CARE.asleep(state):
            continue
        if CRM.promos_on(state) and CRM.agreed(state, k, "pro") and not CRM.no_promos(state, k):
            await send(bot, int(k), f"⏳ مدة الـ VIP / ميكا برو خلصت. لو حابب ترجع، شوف الخيارات من /pro أو مفتاح ميكا.")
        else:
            await send(bot, int(k), "⏳ مدة الـ VIP / ميكا برو خلصت.")


def board_text(state: dict, bot_username: str) -> str:
    r = R(state)
    day = r["day"].get(today(), {})
    if not day:
        return ""
    top = sorted(day.items(), key=lambda kv: -kv[1])[:5]
    medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"]
    users = state.get("users", {})
    lines = ["🏆 <b>أبطال مفتاح ميكا النهارده</b>", ""]
    for m, (k, n) in zip(medals, top):
        name = escape(users.get(k, {}).get("name", "") or "عضو")
        lines.append(f"{m} {name} — جاب <b>{n}</b>")
    total = sum(day.values())
    lines += ["", f"👥 {total} عضو جديد دخلوا البوت النهارده عن طريق صحابهم",
              f"🔑 عايز تدخل الجروب الخاص مجانًا؟ ادخل البوت ودوس «مفتاح ميكا» وابعته لـ {GOAL} من صحابك 👇"]
    return "\n".join(lines)


def launch_text() -> str:
    return (f"🔑 <b>جديد: مفتاح ميكا</b>\n\n"
            f"عايز تدخل <b>جروب ميكا الخاص مجانًا {VIP_DAYS} يوم</b>؟ 🎁\n\n"
            f"1️⃣ خد لينكك الخاص من الزرار تحت\n"
            f"2️⃣ ابعته لـ <b>{GOAL} من صحابك</b> المهتمين بالبورصة\n"
            f"3️⃣ أول ما يدخلوا البوت، لينك الجروب الخاص بيوصلك هنا لوحده 🔓\n\n"
            "🏆 وكل يوم بنعلن أكتر 5 جابوا ناس في الجروب.\n"
            "<i>البوت بيعد لوحده — مفيش حد بيراجع يدوي.</i>")


REMIND_TIME = "14:40"      # after the close, before the session wrap
REMIND_DAYS = (0, 3)       # Monday, Thursday (+ the first one on 2026-12-15)
REMIND = [
    # Rewritten 2026-12-16 with the copywriting + referrals skills (.claude/skills): the counting
    # condition is stated, the friend's side of the deal is said, no shaming, no contrast reveals.
    ("📌 <b>تذكير صغير قبل ما يتنسي</b>\n\n"
     f"كل {GOAL} صحاب يدخلوا البوت من لينكك = {VIP_DAYS} يوم في جروب ميكا الخاص، ببلاش.\n"
     "صاحبك بيتحسب لما يكون أول مرة يفتح البوت ويختار نوعه (مستثمر، مضارب، مبتدئ). "
     "البوت بيعد لوحده وبيقولك وصلت لفين.\n\n"
     "وهو كمان كسبان: يسأل عن سهمه يرد عليه بالسعر وبيقوله اتأكد منه منين، ورسالة الصبح قبل الجلسة، وتنبيه لو سهمه اتحرك.\n\n"
     "لينكك في الزرار تحت."),
    ("🔑 <b>مين من صحابك بيسألك كل يوم «السهم ده عامل إيه»؟</b>\n\n"
     "ابعتله لينكك، والبوت يرد عليه بنفسه بالأرقام في أي وقت، وبيقوله مصدرها.\n"
     f"لما {GOAL} منهم يدخلوا ويختاروا نوعهم، تاخد {VIP_DAYS} يوم في جروب ميكا الخاص من غير اشتراك.\n\n"
     "الزرار تحت فيه لينكك ورسالة جاهزة تبعتها بلمسة."),
    ("ميكافيلي بيمشي بقاعدتين: الرقم مايتنشرش غير لما مصدرين يتفقوا عليه، "
     "والسجل بيبيّن الأهداف اللي ماجتش جنب اللي جت.\n\n"
     f"لو عايز تشوف الشغل ده من جوه، {VIP_DAYS} يوم في الجروب الخاص مجانًا "
     f"أول ما {GOAL} صحاب جداد يدخلوا البوت من لينكك ويختاروا نوعهم.\n\n"
     "🔑 الزرار تحت. ومفيش أي حاجة هنا توصية بيع أو شرا."),
]


def remind_due(r: dict, today_: str, hm: str, weekday: int) -> bool:
    return (REMIND_TIME <= hm <= "15:30" and r.get("remind_on") != today_
            and (weekday in REMIND_DAYS or today_ == "2026-12-15"))


def remind_text(r: dict) -> str:
    i = r.get("remind_i", 0)
    r["remind_i"] = i + 1
    return REMIND[i % len(REMIND)]


def key_button(bot_username: str, private: bool) -> InlineKeyboardMarkup:
    if private:
        return InlineKeyboardMarkup([[InlineKeyboardButton("🔑 خد مفتاحك ولينكك", callback_data="key")]])
    return InlineKeyboardMarkup([[InlineKeyboardButton("🔑 خد مفتاحك من البوت", url=f"https://t.me/{bot_username}?start=key")]])


def stats_text(state: dict) -> str:
    """Admin: how the referral key is doing (who invited, who came, who is stuck halfway)."""
    r = R(state)
    users = state.get("users", {})
    name = lambda k: escape(users.get(str(k), {}).get("name", "") or f"عضو {k}")
    by, done = r["by"], set(map(str, r["done"]))
    senders = {}
    for new, ref in by.items():
        senders.setdefault(str(ref), [0, 0])[0] += 1
        if new in done:
            senders[str(ref)][1] += 1
    week = sum(sum(v.values()) for v in r["day"].values())
    vips = {k: e for k, e in r["vip"].items() if e >= today()}
    lines = ["🔑 <b>مفتاح ميكا — الأرقام</b>", "",
             f"👥 أصحاب دخلوا من لينكات: <b>{len(by)}</b>",
             f"✅ اتحسبوا (اختاروا نوعهم): <b>{len(done)}</b> · ⏳ دخلوا ومكملوش: <b>{len(by) - len(done & set(by))}</b>",
             f"📅 آخر 7 أيام: <b>{week}</b> · النهارده: <b>{sum(r['day'].get(today(), {}).values())}</b>",
             f"📤 عدد اللي بعتوا لينكهم وجه منه حد: <b>{len(senders)}</b>",
             f"👑 VIP دلوقتي: <b>{len(vips)}</b> · مستنيين لينك الجروب الخاص: <b>{len(r['pending'])}</b>",
             "🔒 الجروب الخاص: " + ("متظبط ✅" if r["vip_chat"] else "<b>لسه متظبطش</b> — ضيف البوت أدمن فيه واكتب /vip")]
    if senders:
        lines += ["", "<b>🏆 أكتر اللي جابوا ناس:</b>"]
        for k, (came, counted) in sorted(senders.items(), key=lambda kv: (-kv[1][1], -kv[1][0]))[:10]:
            lines.append(f"• {name(k)} — دخل {came} · اتحسب {counted}" + (" 👑" if k in vips else ""))
    else:
        lines += ["", "😶 لحد دلوقتي محدش جه من لينك حد."]
    return "\n".join(lines)
