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

from . import mika as M, payconf as PC

log = logging.getLogger(__name__)

PLANS = {
    "m1": {"price": 149, "days": 30, "name": "شهر"},   # was 99 (until 2026-12-17 evening)
    "m3": {"price": 399, "days": 90, "name": "3 شهور"},  # was 249
}

FREE = {"watch": 15, "alerts": 10, "positions": 20, "ai": 25}
PRO = {"watch": 50, "alerts": 40, "positions": 60, "ai": 100}
MOVE_FREE, MOVE_PRO = 4.0, 2.5

LAUNCH_DAY, LAUNCH_TIME = "2026-12-17", "17:15"  # one announcement, after the wrap

DISCLAIMER = "<i>ميكا برو أدوات ومعلومات، مش توصية بيع أو شرا، ومش بيضمن أي مكسب.</i>"


def S(state: dict) -> dict:
    p = state.setdefault("pro", {})
    for k, v in (("want", {}), ("pay", {}), ("seq", 0), ("numbers", None), ("paid", {}), ("warned", {}), ("grants", {})):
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
    """The wallets members see; "" = not configured (bot/payconf.py)."""
    return " أو ".join(PC.pay_numbers(state))


def until(state: dict, uid: int) -> str | None:
    exp = M.R(state)["vip"].get(str(uid))
    return exp if exp and exp >= M.today() else None


# ---------- what members see ----------

FEATURES = (
    f"⚡ <b>أول بأول في الخاص</b>: كل خبر مهم عن البورصة المصرية، وكل سهم يعدّي +3٪/+6٪ أو −3٪/−6٪ وقت الجلسة، "
    f"بيوصلك قبل ما ينزل في الجروبات\n"
    f"🎯 <b>متابعاتك بالسعر العادل</b>: كل يوم بعد القفل، أسهمك ومكانها من نطاق التقدير\n"
    f"⚖️ <b>قارن لحد 4 أسهم</b> مع مؤشرات الجودة (/qaren)\n"
    f"🔒 <b>جروب ميكا الخاص</b>\n"
    f"⭐ تتابع لحد <b>{PRO['watch']} سهم</b> (بدل {FREE['watch']})\n"
    f"🔔 لحد <b>{PRO['alerts']} تنبيه سعر</b> (بدل {FREE['alerts']})\n"
    f"💼 محفظة لحد <b>{PRO['positions']} سهم</b> (بدل {FREE['positions']})\n"
    f"⚡ تنبيه لما سهم بتتابعه أو في محفظتك يتحرك <b>±{MOVE_PRO:g}%</b> (بدل ±{MOVE_FREE:g}%)، يعني بتعرف بدري\n"
    f"🔬 <b>تحليل عميق لأي سهم</b> وقت ما تحب: <code>/deep COMI</code>\n"
    f"   (ADX، اتجاه، تذبذب، Sharpe، فيبوناتشي، دعم ومقاومة… بأرقام متأكد منها من مصدرين)\n"
    f"📊 <b>السعر العادل الموسّع</b>: لحد 6 طرق تقييم لكل سهم، جودة الشركة وديونها، نقط تاخد بالك منها، "
    f"وقايمة أكبر 180 سهم كاملة بترتيبات أكتر (<code>/fair</code>، <code>/fund COMI</code>)\n"
    f"🧠 <b>{PRO['ai']} سؤال في اليوم</b> لميكا (بدل {FREE['ai']})\n"
    f"🌍 <b>الأسواق العالمية</b> في رسالة: الدهب، الفضة، بيتكوين، إيثريوم، S&P وناسداك وداو، وأكبر 7 أسهم أمريكية (/world)\n"
    f"📐 <b>قراءة فنية بمستويات</b> للدهب والفضة والكريبتو وأي سهم أمريكي: اتجاه، RSI، أقرب دعم ومقاومة، "
    f"وسيناريو لو اخترق أو كسر (/gold · /btc · <code>/us NVDA</code>)\n"
    f"🔔 <b>تنبيه في الخاص</b> لما الدهب يتحرك ±1% أو بيتكوين ±3% أو ناسداك ±2% في اليوم (من 8 الصبح لـ 11 بالليل)\n"
    f"📰 <b>أهم الأخبار العالمية</b>: الفيدرالي والنفط والدولار ووول ستريت والكريبتو، لحد 3 في اليوم + /worldnews\n"
    f"🟡 <b>مكتب الدهب كامل</b> (/dahab): سيناريوهات سريعة بشرط ودخول ووقف وهدفين، خطة يومية وأسبوعية، "
    f"مستويات الدعم والمقاومة، والتحليل الفني على 4 ساعات ويومي وأسبوعي"
)


# ---------- ⏳ real 2-hour offer (owner's order 2026-12-17) ----------
# A real deadline: the lower price exists only inside the window, the code enforces it, and whoever picked a plan
# inside the window keeps that price for the screenshot. No fake countdowns, no "last seats".
FLASH = {"m1": 99, "m3": 299}
FLASH_HOURS = 2
FLASH_FROM, FLASH_LAST_START = "09:00", "21:30"   # outside this, the offer starts the next day at FLASH_NEXT
FLASH_NEXT = "12:00"
# Owner 2026-12-26: «اعمل عرض لمدة كام ساعة». A fixed, real window (the price really goes back at the end).
FLASH_AGAIN = ("2026-12-26 13:00", "2026-12-26 16:00")


def flash_on(state: dict) -> bool:
    f = S(state).get("flash") or {}
    now = datetime.now(M.TZ).strftime("%Y-%m-%d %H:%M")
    return bool(f.get("start") and f["start"] <= now < f["end"])


def price(state: dict, plan: str) -> int:
    return FLASH[plan] if flash_on(state) else PLANS[plan]["price"]


def flash_end(state: dict) -> str:
    return (S(state).get("flash") or {}).get("end", "")[-5:]


def flash_text(end_hm: str) -> str:
    return (
        "👑 <b>ميكا برو بـ 99 ج بدل 149، لحد الساعة " + end_hm + " النهارده بس</b>\n\n"
        "لو البورصة تعبتك السنة دي، فإنت مش لوحدك. الدخول على كلام وإحساس بيكلف كتير. "
        "ميكا مش هيقولك تشتري إيه، هو بيوريك الأرقام قبل ما تقرر:\n\n"
        "⚡ أول بأول في الخاص: كل خبر مهم عن البورصة المصرية، وكل سهم يعدّي ±3٪ و±6٪ وقت الجلسة، قبل ما ينزل في الجروبات\n"
        "⚡ تنبيه لما سهم في محفظتك أو متابعاتك يتحرك 2.5%، بدل ما تعرف من الجروب بعد ما الحركة تخلص\n"
        "📊 السعر العادل الموسّع: لحد 6 طرق تقييم لكل سهم، وقايمة أكبر 180 سهم كاملة (/fair)\n"
        "🔬 <code>/deep COMI</code>: تحليل عميق لأي سهم مصري (اتجاه، تذبذب، دعم ومقاومة، فيبوناتشي)\n"
        "🌍 الدهب وبيتكوين وأسهم أمريكا: سعر من مصدرين + أقرب دعم ومقاومة، وتنبيه لما الدهب يتحرك 1%\n"
        "📰 أهم الأخبار العالمية اللي بتحرك الدولار والبورصة\n"
        "🔒 الجروب الخاص · 50 سهم متابعة · 40 تنبيه سعر · 100 سؤال لميكا في اليوم\n\n"
        "💳 <b>99 ج للشهر الأول</b> (بعدها 149) أو <b>299 ج لـ 3 شهور</b> (بعدها 399)، فودافون كاش.\n"
        "اللي يختار باقة قبل " + end_hm + " ياخدها بالسعر ده حتى لو بعت صورة التحويل بعدها.\n\n"
        "مش عايز تدفع؟ البوت المجاني فاضل زي ما هو، وتقدر تاخد برو 14 يوم ببلاش لو بعت البوت لـ 3 أصحاب (/key).\n\n"
        + DISCLAIMER)


def menu(state: dict, uid: int) -> tuple[str, InlineKeyboardMarkup]:
    exp = until(state, uid)
    head = (f"👑 <b>إنت برو لحد {exp}</b> — كل الأدوات دي مفتوحة ليك.\nتقدر تجدد بدري والأيام بتتزاد على اللي فاضل."
            if exp else "👑 <b>ميكا برو</b>\nكل اللي في البوت مجاني هيفضل مجاني. برو بيزوّدلك دول:")
    text = (f"{head}\n\n{FEATURES}\n\n"
            "💳 <b>الاشتراك</b>\n" +
            "\n".join(f"• {p['name']}: <b>{price(state, k)} ج</b>" + (f" بدل {p['price']}" if price(state, k) != p["price"] else "")
                      for k, p in PLANS.items()) +
            (f"\n⏳ السعر ده لحد الساعة {flash_end(state)} النهارده بس" if flash_on(state) else "") +
            f"\n\nالدفع بفودافون كاش، والتفعيل بعد ما نتأكد إن التحويل وصل.\n"
            f"🔑 أو ادخل ببلاش {M.VIP_DAYS} يوم: ابعت البوت لـ {M.GOAL} أصحاب (/key).\n\n{DISCLAIMER}")
    kb = InlineKeyboardMarkup(
        [[InlineKeyboardButton(f"👑 {p['name']} — {price(state, k)} ج", callback_data=f"pro:plan:{k}")]
         for k, p in PLANS.items()] +
        [[InlineKeyboardButton("🔑 أو ادخل ببلاش بمفتاح ميكا", callback_data="key")]])
    return text, kb


def wallet(state: dict) -> str:
    return (PC.pay_numbers(state) or [""])[0]


def ussd(state: dict, amount: int) -> str:
    """Vodafone Cash money transfer: *9*7*wallet*amount#"""
    return f"*9*7*{wallet(state)}*{amount}#"


def pay_text(state: dict, plan: str) -> str:
    if not wallet(state):
        return ("👑 اختيارك اتسجل بنفس السعر.\n\nالدفع واقف دلوقتي لحد ما الإدارة تأكد رقم المحفظة. ما تحوّلش على أي رقم قديم أو رقم جالك من حد، "
                "ودوس «كلم الإدارة» وهيبعتولك الرقم هنا.")
    p = dict(PLANS[plan], price=price(state, plan))
    return (f"👑 اخترت <b>{p['name']} — {p['price']} ج</b>\n\n"
            "<b>1️⃣ حوّل في ثانية:</b> دوس «📋 انسخ كود التحويل» تحت، افتح الاتصال، الصق الكود واتصل، "
            "واكتب الرقم السري بتاع محفظتك.\n"
            f"الكود: <code>{ussd(state, p['price'])}</code>\n\n"
            f"أو حوّل <b>{p['price']} ج</b> من أي محفظة أو إنستاباي على فودافون كاش: <code>{escape(numbers(state))}</code>\n\n"
            "<b>2️⃣ ابعت هنا صورة التحويل</b> 📸 (أو صورة رسالة فودافون اللي جاتلك).\n\n"
            "بنراجعها ونفعّلك، وهيوصلك هنا رسالة أول ما يتفعل.")


def pay_markup(state: dict, plan: str, copy: bool = True) -> InlineKeyboardMarkup:
    amount = price(state, plan)
    rows = []
    if not wallet(state):
        return InlineKeyboardMarkup([[InlineKeyboardButton("🙋 كلم الإدارة", callback_data="cm:hum")], [InlineKeyboardButton("↩️ غيّر الباقة", callback_data="pro")]])
    if copy:   # Bot API copy_text buttons (python-telegram-bot 21.6 has no class for them yet)
        rows.append([InlineKeyboardButton("📋 انسخ كود التحويل", api_kwargs={"copy_text": {"text": ussd(state, amount)}})])
        rows.append([InlineKeyboardButton("📋 انسخ رقم المحفظة", api_kwargs={"copy_text": {"text": wallet(state)}})])
    rows.append([InlineKeyboardButton("❓ وقفت في خطوة؟", callback_data="cm:stuck")])
    rows.append([InlineKeyboardButton("↩️ غيّر الباقة", callback_data="pro")])
    return InlineKeyboardMarkup(rows)


def choose(state: dict, uid: int, plan: str) -> str:
    S(state)["want"][str(uid)] = f"{plan}:{price(state, plan)}"  # the price the member saw
    from . import crm_insight as IN
    IN.selected(state, uid, plan, price(state, plan))      # when, for /abandoned
    return pay_text(state, plan)


def wants(state: dict, uid: int) -> str | None:
    return S(state)["want"].get(str(uid))


# ---------- payments ----------

def new_payment(state: dict, uid: int, name: str, username: str | None, file_id: str, uniq: str = "",
                src: str = "") -> tuple[str, dict]:
    p = S(state)
    plan, _, seen = p["want"].pop(str(uid)).partition(":")
    price = int(seen) if seen.isdigit() else PLANS[plan]["price"]
    p["seq"] += 1
    pid = str(p["seq"])
    p["pay"][pid] = {"uid": uid, "name": name[:40], "user": username or "", "plan": plan,
                     "price": price, "file": file_id, "status": "waiting",
                     "at": datetime.now(M.TZ).strftime("%Y-%m-%d %H:%M"), "list": PLANS[plan]["price"]}
    if src:
        p["pay"][pid]["src"] = src          # the campaign link this person last came from
    if uniq:                                # the same picture sent before, by anyone → the admin is warned
        dup = next((k for k, x in p["pay"].items() if x.get("uniq") == uniq), None)
        p["pay"][pid]["uniq"] = uniq
        if dup:
            p["pay"][pid]["dup"] = dup
    return pid, p["pay"][pid]


def admin_caption(pid: str, pay: dict) -> str:
    plan = dict(PLANS[pay["plan"]], price=pay["price"])
    who = escape(pay["name"]) + (f" (@{escape(pay['user'])})" if pay["user"] else "")
    return (f"💳 <b>تحويل ميكا برو #{pid}</b>\n👤 {who} · <code>{pay['uid']}</code>\n"
            f"🎫 {plan['name']} — <b>{plan['price']} ج</b>\n🕒 {pay['at']}\n"
            + (f"⚠️ <b>نفس الصورة دي اتبعتت قبل كده في #{pay['dup']}</b>\n" if pay.get("dup") else "") + "\n"
            "افتح فودافون كاش واتأكد إن المبلغ وصل فعلًا قبل ما تدوس ✅")


def admin_buttons(pid: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("✅ وصل، فعّل", callback_data=f"pro:ok:{pid}"),
                                  InlineKeyboardButton("❌ ماوصلش", callback_data=f"pro:no:{pid}")]])


def extend(state: dict, uid: int, days: int, src: str = "gift") -> str:
    """Add days and write down what they were for (bot/refunds.py takes back exactly one of these lines). A payment is added once."""
    r = M.R(state)
    k, t = str(uid), M.today()
    book, had = S(state)["grants"].setdefault(k, []), r["vip"].get(k)
    if src.startswith("pay:") and any(g["id"] == src for g in book):
        return had or t
    if had and had >= t and (not book or book[-1]["to"] != had):
        book[:] = [{"id": "old", "from": t, "to": had}]        # days from before the book: known to exist, not where from
    start = max(t, had or t)
    exp = (datetime.strptime(start, "%Y-%m-%d") + timedelta(days=days)).strftime("%Y-%m-%d")
    r["vip"][k] = exp
    book.append({"id": src, "at": datetime.now(M.TZ).strftime("%Y-%m-%d %H:%M"), "from": start, "to": exp})
    del book[:-40]
    r.get("quiet_end", {}).pop(k, None)
    S(state)["warned"].pop(k, None)
    return exp


def payers(state: dict) -> set[str]:
    """Has at least one confirmed payment that was not given back. A refunded person living on a gift is not a subscriber."""
    p = S(state)
    ok = {str(x["uid"]) for x in p["pay"].values() if x["status"] == "approved"}
    gone = {str(x["uid"]) for x in p["pay"].values() if x["status"] == "refunded"} - ok
    return {k for k in p["paid"] if k not in gone}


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


async def decide(bot: Bot, state: dict, pid: str, ok: bool, send, by: int = 0) -> str:
    """Admin pressed ✅/❌. Returns a short note for the admin's toast."""
    pay = S(state)["pay"].get(pid)
    if not pay or pay["status"] != "waiting":
        return "اتعمله قرار قبل كده"
    uid = int(pay["uid"])
    pay.update(by=by, done=datetime.now(M.TZ).strftime("%Y-%m-%d %H:%M"))
    if not ok:
        pay["status"] = "rejected"
        await send(bot, uid, "⚠️ ماقدرناش نلاقي تحويلك. لو حوّلت فعلًا، ابعت صورة أوضح فيها رقم العملية "
                             "من /pro تاني، أو ابعت هنا وهنراجع.")
        return "اترفض"
    pay["status"] = "approved"
    S(state)["paid"].setdefault(str(uid), []).append(pid)
    exp = extend(state, uid, PLANS[pay["plan"]]["days"], f"pay:{pid}")
    await send(bot, uid, f"🎉 <b>أهلًا بيك في ميكا برو</b> 👑\nاشتراكك شغال لحد <b>{exp}</b>.\n\n{FEATURES}\n\n"
                         f"جرب دلوقتي: <code>/deep COMI</code>\n\n{DISCLAIMER}",
               markup=InlineKeyboardMarkup([[InlineKeyboardButton("🧭 ابدأ من هنا", callback_data="cm:onb")]]))
    await invite(bot, state, uid, exp, send)
    return f"اتفعل لحد {exp}"


async def remind_expiring(bot: Bot, state: dict, send) -> None:
    """Paid members: one heads-up 3 days before the end (the referral VIPs get mika's own message)."""
    from . import care as CARE, crm as CRM
    p = S(state)
    soon = (datetime.now(M.TZ) + timedelta(days=3)).strftime("%Y-%m-%d")
    paying = payers(state)
    for k, exp in M.R(state)["vip"].items():
        if int(k) in state.get("stopped", []) or int(k) in CARE.asleep(state):
            continue
        if k in paying and M.today() <= exp <= soon and p["warned"].get(k) != exp:
            p["warned"][k] = exp
            text = f"⏳ اشتراك <b>ميكا برو</b> بيخلص يوم <b>{exp}</b>."
            if CRM.promos_on(state) and CRM.agreed(state, k, "pro") and not CRM.no_promos(state, k):
                await send(bot, int(k), text + "\nلو حابب تكمل، جدد من الزرار.",
                           markup=InlineKeyboardMarkup([[InlineKeyboardButton("👑 جدد اشتراكك", callback_data="pro")]]))
            else:
                await send(bot, int(k), text)


def stats_text(state: dict) -> str:
    p = S(state)
    pays = p["pay"].values()
    from . import refund_ledger as RL
    ok = [x for x in pays if x["status"] in ("approved", "refunded")]
    active = [k for k in payers(state) if until(state, int(k))]
    month = datetime.now(M.TZ).strftime("%Y-%m")
    refunds = [e for x in ok for e in RL.events(x)]
    total = sum(x["price"] for x in ok) - sum(e["amount"] for e in refunds)
    monthly = sum(x["price"] for x in ok if (x.get("done") or x["at"]).startswith(month)) - sum(e["amount"] for e in refunds if e["at"].startswith(month))
    return ("👑 <b>ميكا برو — الأرقام</b>\n\n"
            f"✅ مشتركين دافعين شغالين: <b>{len(active)}</b>\n"
            f"💰 صافي المقبوض بعد المرتجعات المسجلة: <b>{total:,} ج</b> "
            f"(الشهر ده {monthly:,} ج)\n"
            f"⏳ تحويلات مستنية مراجعة: <b>{sum(1 for x in pays if x['status'] == 'waiting')}</b>\n"
            f"❌ اترفضت: {sum(1 for x in pays if x['status'] == 'rejected')}\n"
            f"📱 رقم الدفع الظاهر: <code>{escape(numbers(state)) or "مش متسجل"}</code> (غيّره بـ /pronumber)")


def launch_text() -> str:
    return ("👑 <b>جديد: ميكا برو</b>\n\n"
            "كل حاجة في البوت مجانية وهتفضل مجانية. ولو عايز أدوات أكتر، برو بيديك:\n\n"
            f"{FEATURES}\n\n"
            f"💳 {PLANS['m1']['price']} ج في الشهر، أو {PLANS['m3']['price']} ج لـ 3 شهور، بفودافون كاش.\n"
            f"🔑 أو ادخل ببلاش {M.VIP_DAYS} يوم لما تبعت البوت لـ {M.GOAL} أصحاب.\n\n{DISCLAIMER}")


def launch_button(bot_username: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("👑 شوف ميكا برو", url=f"https://t.me/{bot_username}?start=pro")]])


def pro_ids(state: dict) -> list[int]:
    t = M.today()
    return [int(k) for k, exp in M.R(state)["vip"].items() if exp >= t]


def live_ids(state: dict) -> list[int]:
    """Pro members who get the «أول بأول» DMs (anyone can mute them with one tap)."""
    mute = set(S(state).get("mute_live", []))
    return [u for u in pro_ids(state) if u not in mute]


UPGRADE_DAY = "2026-12-17"
UPGRADE_GROUPS_DAY, UPGRADE_GROUPS_TIME = "2026-12-18", "12:00"


def upgrade_text() -> str:
    """The owner asked for a very convincing message. Convincing here = concrete and honest."""
    return (
        "👑 <b>ميكا برو بقى يغطي العالم كله</b>\n\n"
        "لو بتتابع الدهب أو بيتكوين أو أسهم أمريكا، غالبًا بتقلب بين كذا تطبيق عشان تعرف إيه اللي حصل. "
        "من النهارده ده كله بقى في البوت اللي بتسأله عن البورصة المصرية:\n\n"
        "🌍 /world: الدهب والفضة وبيتكوين وإيثريوم وS&P وناسداك وداو وأكبر 7 أسهم أمريكية في رسالة واحدة\n"
        "📐 /gold أو /btc أو <code>/us NVDA</code>: الاتجاه، RSI، أقرب دعم ومقاومة، والمسافة لكل واحد بالنسبة\n"
        "🔔 لو الدهب اتحرك 1% أو بيتكوين 3% في اليوم، توصلك رسالة في الخاص من غير ما تفتح شارت\n"
        "📰 أهم 3 أخبار عالمية في اليوم: الفيدرالي، النفط، الدولار، وول ستريت\n\n"
        "وكمان كل أدوات البورصة المصرية بحدود أكبر: 50 سهم متابعة، 40 تنبيه سعر، تحليل عميق لأي سهم بـ /deep، "
        "وتنبيه حركة من ±2.5%، والجروب الخاص.\n\n"
        "كل سعر بيطلع لازم مصدرين يتفقوا عليه (مثلًا Binance وCoinbase لبيتكوين). لو مش متفقين، البوت بيقولك "
        "إنه مش متأكد بدل ما يديك رقم غلط.\n\n"
        f"💳 <b>{PLANS['m1']['price']} ج في الشهر</b>، يعني حوالي 5 جنيه في اليوم، أو {PLANS['m3']['price']} ج لـ 3 شهور. "
        "فودافون كاش، والتفعيل بعد ما نتأكد إن التحويل وصل.\n"
        f"🔑 عايز تجرب الأول؟ ابعت البوت لـ {M.GOAL} أصحاب وتاخد برو {M.VIP_DAYS} يوم ببلاش (/key).\n\n"
        "البوت المجاني فاضل مجاني زي ما هو.\n\n" + DISCLAIMER)


# ---------- 📣 reminders (owner's order 2026-12-17: today, tomorrow, the day after) ----------
# Each goes once to the groups (posted, not pinned) and once privately to subscribers. Real facts only.
CAMPAIGN = [
    ("fri", "2026-12-18", "13:00",
     "🟡 <b>النهارده الجمعة: البورصة المصرية قافلة، بس الدهب وبيتكوين شغالين</b>\n\n"
     "ولو الأونصة اتحركت 1% أو بيتكوين 3%، مشترك ميكا برو بتوصله رسالة في الخاص من غير ما يفتح شارت. "
     "وبيقدر يكتب /gold يشوف السعر من مصدرين وأقرب دعم ومقاومة.\n\n"
     "وفي البورصة المصرية: تنبيه لما سهم في محفظتك يتحرك 2.5%، و<code>/deep</code> لأي سهم قبل ما تقرر، "
     "و50 سهم متابعة، والجروب الخاص.\n\n"
     "💳 149 ج في الشهر (حوالي 5 جنيه في اليوم) أو 399 ج لـ 3 شهور، فودافون كاش بكود جاهز تنسخه.\n"
     "🔑 أو جرّبه 14 يوم ببلاش لو بعت البوت لـ 3 أصحاب (/key)."),
    ("sat", "2026-12-19", "20:00",
     "📅 <b>بكرة الأحد الجلسة بتفتح الساعة 10</b>\n\n"
     "لو عايز تبدأ الأسبوع وإنت شايف الأرقام قبل ما تدخل، ده اللي ميكا برو بيعمله:\n"
     "🔬 <code>/deep COMI</code> لأي سهم: الاتجاه، التذبذب، الدعم والمقاومة، فيبوناتشي\n"
     "⚡ تنبيه في الخاص لما سهم معاك أو بتتابعه يتحرك 2.5% (المجاني 4%)\n"
     "🔔 40 تنبيه سعر و50 سهم متابعة\n"
     "🌍 الدهب والكريبتو وأسهم أمريكا والأخبار العالمية\n\n"
     "💳 149 ج في الشهر أو 399 ج لـ 3 شهور. بتنسخ كود فودافون كاش وتتصل، وتبعت صورة التحويل، وبيتفعّل بعد المراجعة.\n"
     "🔑 أو 14 يوم ببلاش بمفتاح ميكا (/key)."),
]
CAMPAIGN_FOR_H = 2   # a reminder that missed its hour by more than this is skipped (no late-night sends)


def campaign_due(state: dict, now) -> list[tuple[str, str]]:
    done = S(state).setdefault("campaign", [])
    out = []
    for key, day, hm, text in CAMPAIGN:
        if key in done:
            continue
        start = datetime.strptime(f"{day} {hm}", "%Y-%m-%d %H:%M").replace(tzinfo=M.TZ)
        if start <= now:
            done.append(key)
            if (now - start).total_seconds() <= CAMPAIGN_FOR_H * 3600:
                out.append((key, text + "\n\n" + DISCLAIMER))
    return out


def flash_reminder(end_hm: str) -> str:
    return ("⏳ <b>سعر 99 ج لميكا برو بيخلص الساعة " + end_hm + "</b>\n\n"
            "بعدها بيرجع 149. اللي يختار الباقة قبل " + end_hm + " بياخدها بـ 99 حتى لو حوّل بعدها.\n"
            "التحويل بكود فودافون كاش جاهز تنسخه وتتصل بيه، وبعدين تبعت صورة التحويل للبوت.\n\n" + DISCLAIMER)


def flash_over_text() -> str:
    """Owner's order 2026-12-18: say the offer is over and the normal price is back (true once flash ended)."""
    return ("⌛ <b>عرض الـ 99 ج لميكا برو خلص، والسعر رجع لسعره العادي</b>\n\n"
            f"💳 <b>{PLANS['m1']['price']} ج في الشهر</b> أو <b>{PLANS['m3']['price']} ج لـ 3 شهور</b>، فودافون كاش.\n"
            "اللي كان اختار باقة وقت العرض ولسه ما بعتش صورة التحويل، لسه ليه سعر العرض.\n\n"
            f"🔑 عايز تجرّب الأول؟ ابعت البوت لـ {M.GOAL} أصحاب وتاخد برو {M.VIP_DAYS} يوم ببلاش (/key).\n"
            "والبوت المجاني فاضل مجاني زي ما هو.\n\n" + DISCLAIMER)


# ---------- 🎁 host gift (owner's order 2026-12-17): admins of other stock groups add the bot themselves ----------
# Whoever adds the bot to a real group (≥ HOST_MIN members) gets HOST_DAYS of Pro, once per person and once per group.
HOST_MIN, HOST_DAYS = 300, 30
HOST_CALL_DAY, HOST_CALL_TIME = "2026-12-18", "18:00"


def add_link(bot_username: str) -> str:
    """Opens Telegram's "add to group" picker with the admin rights the bot needs."""
    return (f"https://t.me/{bot_username}?startgroup=host"
            "&admin=delete_messages+invite_users+pin_messages+restrict_members")


def host_gift(state: dict, uid: int, chat_id: int) -> str | None:
    """Expiry date if this person/group earns the gift now, else None (and nothing changes)."""
    h = S(state).setdefault("hosts", {})
    if str(chat_id) in h or any(x.get("uid") == uid for x in h.values()):
        return None
    exp = extend(state, uid, HOST_DAYS, "gift:host")
    h[str(chat_id)] = {"uid": uid, "day": M.today(), "exp": exp}
    return exp


def host_call_text() -> str:
    return ("🤝 <b>عندك جروب بورصة أو قناة؟</b>\n\n"
            "ضيف بوت ميكافيلي لجروبك ببلاش، وهو هيشيل عنك شغل الأدمن:\n"
            "• يرد على أي عضو يسأل عن سهم بالسعر والدعم والمقاومة (السعر من مصدرين)\n"
            "• 9:45 الصبح: إقفال امبارح ومستويات النهارده\n"
            "• تنبيه لو سهم طلع أو نزل 3% خلال الجلسة، وملخص بعد الإقفال\n"
            "• يمسح لينكات السبام والإعلانات لوحده، ويرحب بالأعضاء الجداد\n\n"
            f"🎁 واللي يضيفه لجروب فيه {HOST_MIN} عضو أو أكتر ياخد <b>شهر ميكا برو هدية</b> "
            "(مرة واحدة لكل شخص ولكل جروب).\n\n"
            "دوس الزرار، اختار جروبك، ووافق على صلاحيات الأدمن. ولو ما عجبكش، تشيله في ثانية.\n\n"
            "<i>البوت مابيقولش اشتري وبيع، وكل رسالة فيها إنها مش توصية.</i>")


# ---------- 🔁 weekly Pro reminder (2026-12-21: the one-off campaign ended 19-12, Pro went silent after it) ----------
# Groups: Tuesday 15:45 (after the wrap) + Saturday 20:00. Subscribers privately: Saturday only (once a week),
# never current Pro members. Texts rotate. Real features and real prices only; no deadlines, no scarcity.
WEEKLY_FROM = "2026-12-22"
WEEKLY_SLOTS = {1: ("15:45", False), 5: ("20:00", True)}   # weekday → (time, also privately)
WEEKLY_FOR_H = 2

WEEKLY = [
    "🟡 <b>بتتابع الدهب؟</b>\n\n"
    "في ميكا برو تكتب /dahab وتلاقي في رسالة واحدة: سعر الأونصة من مصدرين متفقين، وسعر الجرام عيار 21 و24 "
    "بالجنيه، وسيناريوهات بشرط واضح، يعني لو قفلت شمعة الساعة فوق مستوى معيّن يبقى الدخول هنا، "
    "والوقف هنا، والهدف الأول والتاني هنا. السيناريو اللي مكسبه المتوقع أقل من خسارته مابيظهرش أصلًا.\n\n"
    "ولو الأونصة اتحركت 1% في اليوم، بتوصلك رسالة في الخاص.",

    "⚡ <b>الفرق بين 4% و2.5%</b>\n\n"
    "في البوت المجاني بيوصلك تنبيه لما سهم في محفظتك يتحرك 4%. في ميكا برو بيوصلك عند 2.5%، "
    "يعني بتعرف والحركة لسه في أولها بدل ما تعرف من الجروب بعد ما تخلص.\n\n"
    "وكمان <code>/deep COMI</code> لأي سهم: الاتجاه، قوته، التذبذب، الدعم والمقاومة، فيبوناتشي، "
    "وكل رقم فيه متأكد منه من مصدرين.",

    "📊 <b>السهم ده غالي ولا رخيص؟</b>\n\n"
    "البوت المجاني بيديك السعر العادل بطريقتين. ميكا برو بيديك لحد 6 طرق تقييم وبعدين المتوسط بتاعهم، "
    "ونسب جودة الشركة (العائد على حقوق الملكية، هامش الربح، الديون)، ونقط تاخد بالك منها، "
    "وقايمة أكبر 180 سهم مترتبة بأقل مكرر أو أعلى توزيع أو أسرع نمو في الأرباح.\n\n"
    "ده تقدير بمعادلات معروفة، مش هدف سعري. جرّب: <code>/fund COMI</code>",

    "🌍 <b>البورصة المصرية قافلة… والعالم شغال</b>\n\n"
    "في ميكا برو: /world فيها الدهب والفضة وبيتكوين وإيثريوم وS&P وناسداك وأكبر 7 أسهم أمريكية في رسالة واحدة، "
    "و<code>/us NVDA</code> لأي سهم أمريكي بأقرب دعم ومقاومة، وأهم 3 أخبار عالمية في اليوم في الخاص.\n\n"
    "ولو سعرين من مصدرين مختلفين مااتفقوش، البوت بيقولك إنه مش متأكد بدل ما يديك رقم غلط.",
]


def weekly_tail() -> str:
    return (f"\n\n💳 {PLANS['m1']['price']} ج في الشهر أو {PLANS['m3']['price']} ج لـ 3 شهور، فودافون كاش، "
            "والتفعيل بعد ما نتأكد إن التحويل وصل.\n"
            f"🔑 أو جرّبه {M.VIP_DAYS} يوم ببلاش لو بعت البوت لـ {M.GOAL} أصحاب (/key).\n"
            "والبوت المجاني فاضل مجاني.\n\n" + DISCLAIMER)


def weekly_due(state: dict, now) -> tuple[str, bool] | None:
    """(text, also_private) once per slot, else None. A slot missed by more than WEEKLY_FOR_H is skipped."""
    today = now.strftime("%Y-%m-%d")
    slot = WEEKLY_SLOTS.get(now.weekday())
    if today < WEEKLY_FROM or not slot:
        return None
    hm, private = slot
    w = S(state).setdefault("weekly", {"done": [], "i": 0})
    if today in w["done"]:
        return None
    start = datetime.strptime(f"{today} {hm}", "%Y-%m-%d %H:%M").replace(tzinfo=M.TZ)
    if now < start:
        return None
    w["done"] = (w["done"] + [today])[-20:]
    if (now - start).total_seconds() > WEEKLY_FOR_H * 3600:
        return None
    text = WEEKLY[w["i"] % len(WEEKLY)] + weekly_tail()
    w["i"] += 1
    return text, private
