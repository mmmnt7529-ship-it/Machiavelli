"""👑 ميكا برو — the optional paid tier (owner's order, 2026-12-17).

Everything free stays free. برو adds more room and earlier/deeper tools, never advice:
  • the private Mika group (same VIP group as «مفتاح ميكا»)
  • 50 watched stocks (free 15), 40 price alerts (free 10), 60 portfolio stocks (free 20)
  • big-move heads-up at ±2.5% for watched/held stocks (free ±4%)
  • 🔬 deep analysis of ANY stock on demand: /deep COMI (confirmed numbers only)
  • 100 questions a day to Mika's AI (free 25)

Payment: Vodafone Cash only. The member picks a plan, transfers, sends the screenshot here; it goes to the
admins with ✅/❌ buttons. Nothing is activated before an admin confirms the money arrived.
Being برو = state["ref"]["vip"][uid] >= today (one expiry for paid days and referral days), so a member who
earned VIP with «مفتاح ميكا» gets the برو tools too, and mika.expire() removes both when the days end.

State: state["pro"] = {"want": {uid: plan}, "pay": {pid: {...}}, "seq": n, "numbers": str|None,
"paid": {uid: [pid, ...]}, "warned": {uid: "YYYY-MM-DD"}, "launched": bool}
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from html import escape

from telegram import Bot, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.error import TelegramError

from . import mika as M

log = logging.getLogger(__name__)

PLANS = {
    "m1": {"price": 99, "days": 30, "name": "شهر"},
    "m3": {"price": 249, "days": 90, "name": "3 شهور"},
}
DEFAULT_NUMBERS = "01041492082 أو 01029229932"

FREE = {"watch": 15, "alerts": 10, "positions": 20, "ai": 25}
PRO = {"watch": 50, "alerts": 40, "positions": 60, "ai": 100}
MOVE_FREE, MOVE_PRO = 4.0, 2.5

LAUNCH_DAY, LAUNCH_TIME = "2026-12-17", "17:15"  # one announcement, after the wrap

DISCLAIMER = "<i>ميكا برو أدوات ومعلومات، مش توصية بيع أو شرا، ومش بيضمن أي مكسب.</i>"


def S(state: dict) -> dict:
    p = state.setdefault("pro", {})
    for k, v in (("want", {}), ("pay", {}), ("seq", 0), ("numbers", None), ("paid", {}), ("warned", {})):
        p.setdefault(k, v)
    return p


def is_pro(state: dict, uid: int | str) -> bool:
    return M.is_vip_member(state, int(uid))


def limit(state: dict, uid: int | str, kind: str) -> int:
    return (PRO if is_pro(state, uid) else FREE)[kind]


def move_threshold(state: dict, uid: int | str) -> float:
    return MOVE_PRO if is_pro(state, uid) else MOVE_FREE


def upsell(state: dict, uid: int | str, kind: str) -> str:
    """One honest line when a free member hits a limit."""
    if is_pro(state, uid):
        return ""
    return f"\n\n👑 مع <b>ميكا برو</b> الحد بيبقى {PRO[kind]} بدل {FREE[kind]}. التفاصيل: /pro"


def numbers(state: dict) -> str:
    return S(state)["numbers"] or DEFAULT_NUMBERS


def until(state: dict, uid: int) -> str | None:
    exp = M.R(state)["vip"].get(str(uid))
    return exp if exp and exp >= M.today() else None


# ---------- what members see ----------

FEATURES = (
    f"🔒 <b>جروب ميكا الخاص</b>\n"
    f"⭐ تتابع لحد <b>{PRO['watch']} سهم</b> (بدل {FREE['watch']})\n"
    f"🔔 لحد <b>{PRO['alerts']} تنبيه سعر</b> (بدل {FREE['alerts']})\n"
    f"💼 محفظة لحد <b>{PRO['positions']} سهم</b> (بدل {FREE['positions']})\n"
    f"⚡ تنبيه لما سهم بتتابعه أو في محفظتك يتحرك <b>±{MOVE_PRO:g}%</b> (بدل ±{MOVE_FREE:g}%)، يعني بتعرف بدري\n"
    f"🔬 <b>تحليل عميق لأي سهم</b> وقت ما تحب: <code>/deep COMI</code>\n"
    f"   (ADX، اتجاه، تذبذب، Sharpe، فيبوناتشي، دعم ومقاومة… بأرقام متأكد منها من مصدرين)\n"
    f"🧠 <b>{PRO['ai']} سؤال في اليوم</b> لميكا (بدل {FREE['ai']})"
)


def menu(state: dict, uid: int) -> tuple[str, InlineKeyboardMarkup]:
    exp = until(state, uid)
    head = (f"👑 <b>إنت برو لحد {exp}</b> — كل الأدوات دي مفتوحة ليك.\nتقدر تجدد بدري والأيام بتتزاد على اللي فاضل."
            if exp else "👑 <b>ميكا برو</b>\nكل اللي في البوت مجاني هيفضل مجاني. برو بيزوّدلك دول:")
    text = (f"{head}\n\n{FEATURES}\n\n"
            "💳 <b>الاشتراك</b>\n" +
            "\n".join(f"• {p['name']}: <b>{p['price']} ج</b>" for p in PLANS.values()) +
            f"\n\nالدفع بفودافون كاش، والتفعيل بعد ما نتأكد إن التحويل وصل.\n"
            f"🔑 أو ادخل ببلاش {M.VIP_DAYS} يوم: ابعت البوت لـ {M.GOAL} أصحاب (/key).\n\n{DISCLAIMER}")
    kb = InlineKeyboardMarkup(
        [[InlineKeyboardButton(f"👑 {p['name']} — {p['price']} ج", callback_data=f"pro:plan:{k}")]
         for k, p in PLANS.items()] +
        [[InlineKeyboardButton("🔑 أو ادخل ببلاش بمفتاح ميكا", callback_data="key")]])
    return text, kb


def pay_text(state: dict, plan: str) -> str:
    p = PLANS[plan]
    return (f"👑 اخترت <b>{p['name']} — {p['price']} ج</b>\n\n"
            f"1️⃣ حوّل <b>{p['price']} ج</b> فودافون كاش على: <code>{escape(numbers(state))}</code>\n"
            "2️⃣ ابعت <b>صورة التحويل</b> هنا في الشات 📸\n\n"
            "هنراجعها ونفعّلك، وهيوصلك هنا رسالة أول ما يتفعل.")


def choose(state: dict, uid: int, plan: str) -> str:
    S(state)["want"][str(uid)] = plan
    return pay_text(state, plan)


def wants(state: dict, uid: int) -> str | None:
    return S(state)["want"].get(str(uid))


# ---------- payments ----------

def new_payment(state: dict, uid: int, name: str, username: str | None, file_id: str) -> tuple[str, dict]:
    p = S(state)
    plan = p["want"].pop(str(uid))
    p["seq"] += 1
    pid = str(p["seq"])
    p["pay"][pid] = {"uid": uid, "name": name[:40], "user": username or "", "plan": plan,
                     "price": PLANS[plan]["price"], "file": file_id, "status": "waiting",
                     "at": datetime.now(M.TZ).strftime("%Y-%m-%d %H:%M")}
    return pid, p["pay"][pid]


def admin_caption(pid: str, pay: dict) -> str:
    plan = PLANS[pay["plan"]]
    who = escape(pay["name"]) + (f" (@{escape(pay['user'])})" if pay["user"] else "")
    return (f"💳 <b>تحويل ميكا برو #{pid}</b>\n👤 {who} · <code>{pay['uid']}</code>\n"
            f"🎫 {plan['name']} — <b>{plan['price']} ج</b>\n🕒 {pay['at']}\n\n"
            "افتح فودافون كاش واتأكد إن المبلغ وصل فعلًا قبل ما تدوس ✅")


def admin_buttons(pid: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("✅ وصل، فعّل", callback_data=f"pro:ok:{pid}"),
                                  InlineKeyboardButton("❌ ماوصلش", callback_data=f"pro:no:{pid}")]])


def extend(state: dict, uid: int, days: int) -> str:
    r = M.R(state)
    k = str(uid)
    start = max(M.today(), r["vip"].get(k) or M.today())
    exp = (datetime.strptime(start, "%Y-%m-%d") + timedelta(days=days)).strftime("%Y-%m-%d")
    r["vip"][k] = exp
    S(state)["warned"].pop(k, None)
    return exp


async def invite(bot: Bot, state: dict, uid: int, exp: str, send) -> None:
    r = M.R(state)
    if not r["vip_chat"]:
        if uid not in r["pending"]:
            r["pending"].append(uid)
        return
    try:
        inv = await bot.create_chat_invite_link(r["vip_chat"], member_limit=1, name=f"PRO {uid}"[:32],
                                                expire_date=datetime.now(M.TZ) + timedelta(days=2))
        try:
            await bot.unban_chat_member(r["vip_chat"], uid, only_if_banned=True)
        except TelegramError:
            pass
    except TelegramError as e:
        log.warning("PRO invite failed: %s", e)
        if uid not in r["pending"]:
            r["pending"].append(uid)
        return
    await send(bot, uid, "🔒 لينك دخول <b>جروب ميكا الخاص</b> (ليك إنت بس، وشغال يومين):\n" + inv.invite_link)
    if uid in r["pending"]:
        r["pending"].remove(uid)


async def decide(bot: Bot, state: dict, pid: str, ok: bool, send) -> str:
    """Admin pressed ✅/❌. Returns a short note for the admin's toast."""
    pay = S(state)["pay"].get(pid)
    if not pay or pay["status"] != "waiting":
        return "اتعمله قرار قبل كده"
    uid = int(pay["uid"])
    if not ok:
        pay["status"] = "rejected"
        await send(bot, uid, "⚠️ ماقدرناش نلاقي تحويلك. لو حوّلت فعلًا، ابعت صورة أوضح فيها رقم العملية "
                             "من /pro تاني، أو ابعت هنا وهنراجع.")
        return "اترفض"
    pay["status"] = "approved"
    S(state)["paid"].setdefault(str(uid), []).append(pid)
    exp = extend(state, uid, PLANS[pay["plan"]]["days"])
    await send(bot, uid, f"🎉 <b>أهلًا بيك في ميكا برو</b> 👑\nاشتراكك شغال لحد <b>{exp}</b>.\n\n{FEATURES}\n\n"
                         f"جرب دلوقتي: <code>/deep COMI</code>\n\n{DISCLAIMER}")
    await invite(bot, state, uid, exp, send)
    return f"اتفعل لحد {exp}"


async def remind_expiring(bot: Bot, state: dict, send) -> None:
    """Paid members: one heads-up 3 days before the end (the referral VIPs get mika's own message)."""
    p = S(state)
    soon = (datetime.now(M.TZ) + timedelta(days=3)).strftime("%Y-%m-%d")
    for k, exp in M.R(state)["vip"].items():
        if k in p["paid"] and M.today() <= exp <= soon and p["warned"].get(k) != exp:
            p["warned"][k] = exp
            await send(bot, int(k), f"⏳ اشتراك <b>ميكا برو</b> بيخلص يوم <b>{exp}</b>.\n"
                                    "لو حابب تكمل، جدد من الزرار. الأيام الجديدة بتتزاد على اللي فاضل.",
                       markup=InlineKeyboardMarkup([[InlineKeyboardButton("👑 جدد اشتراكك", callback_data="pro")]]))


def stats_text(state: dict) -> str:
    p = S(state)
    pays = p["pay"].values()
    ok = [x for x in pays if x["status"] == "approved"]
    active = [k for k in p["paid"] if until(state, int(k))]
    month = datetime.now(M.TZ).strftime("%Y-%m")
    return ("👑 <b>ميكا برو — الأرقام</b>\n\n"
            f"✅ مشتركين دافعين شغالين: <b>{len(active)}</b>\n"
            f"💰 إجمالي المتأكد منه: <b>{sum(x['price'] for x in ok):,} ج</b> "
            f"(الشهر ده {sum(x['price'] for x in ok if x['at'].startswith(month)):,} ج)\n"
            f"⏳ تحويلات مستنية مراجعة: <b>{sum(1 for x in pays if x['status'] == 'waiting')}</b>\n"
            f"❌ اترفضت: {sum(1 for x in pays if x['status'] == 'rejected')}\n"
            f"📱 رقم الدفع الظاهر: <code>{escape(numbers(state))}</code> (غيّره بـ /pronumber)")


def launch_text() -> str:
    return ("👑 <b>جديد: ميكا برو</b>\n\n"
            "كل حاجة في البوت مجانية وهتفضل مجانية. ولو عايز أدوات أكتر، برو بيديك:\n\n"
            f"{FEATURES}\n\n"
            f"💳 {PLANS['m1']['price']} ج في الشهر، أو {PLANS['m3']['price']} ج لـ 3 شهور، بفودافون كاش.\n"
            f"🔑 أو ادخل ببلاش {M.VIP_DAYS} يوم لما تبعت البوت لـ {M.GOAL} أصحاب.\n\n{DISCLAIMER}")


def launch_button(bot_username: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("👑 شوف ميكا برو", url=f"https://t.me/{bot_username}?start=pro")]])
