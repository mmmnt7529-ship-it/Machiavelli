"""💬 The Telegram side of the CRM: answers subscription questions, hands problems to the admins, runs admin actions.
`send` is cron.send, passed in so this file never imports cron."""
from __future__ import annotations

import logging
import time
from datetime import datetime
from html import escape

from telegram import InlineKeyboardButton as B, InlineKeyboardMarkup as KB, InputFile
from telegram.error import TelegramError

from . import campaign as CP, crm as CRM, crm_admin as CA, intent as I, mika as M, pro as PRO
from .config import ADMIN_IDS

log = logging.getLogger(__name__)
LAST_TICK = 0.0
OFF = False        # True = the start check failed or it kept crashing: the bot behaves as before this system
CRASH = {"n": 0}
FORWARDS_A_DAY = 5
CTA = {"A": "👑 شوف الباقات", "B": "👑 اختار باقتك"}
REASONS = [("السعر", I.EXPENSIVE), ("تجربة سابقة وحشة", I.TRUST), ("عاوز أشوف الأول", I.PROOF), ("مش فاهم الفرق", I.COMPARE), ("المجاني مكفيني", I.FREE_OK)]


def admins(state: dict) -> set[int]:
    return ADMIN_IDS | set(state.get("admins", []))


def shown(state: dict, uid: int) -> bool:
    """Customers see the new screens only after an admin tried them and typed /golive."""
    return not OFF and (uid in admins(state) or CRM.S(state)["cfg"]["stage"] == "all")


def sync_menu(state: dict) -> None:
    from . import analysis
    analysis.SUBS_BUTTON = not OFF and CRM.S(state)["cfg"]["stage"] == "all"


async def guard(coro, bot, send, owners: set) -> bool:
    """Runs one CRM step for a member. If it breaks, the old behaviour answers instead; after 3 breaks it switches itself off."""
    global OFF
    try:
        return bool(await coro)
    except Exception:
        log.exception("crm step failed")
        CRASH["n"] += 1
        if CRASH["n"] == 3:
            OFF = True
            from . import analysis
            analysis.SUBS_BUTTON = False
            for a in owners:
                await send(bot, a, "⚠️ نظام العملاء وقع 3 مرات فقفل نفسه. البوت شغال عادي. التفاصيل: /errors")
        return False


def keyboard(state: dict, uid: int, name: str) -> KB:
    home = [B("🏠 الاشتراك والمساعدة", callback_data="cm:home")]
    human = [B("🙋 كلم الإدارة", callback_data="cm:hum")]
    if name == "plain":
        return KB([home])
    if name == "support":
        return KB([human, home])
    if name == "claim":
        return KB([[B("💳 أنا حوّلت لبرو", callback_data="cm:claim")], human, home])
    if name == "renew":
        return KB([[B("👑 جدد اشتراكك", callback_data="pro")], home])
    p = CRM.lead(state, uid, make=False)
    v = CRM.variant(uid)
    if p is not None and uid not in admins(state) and "cta" not in p:
        p["cta"], p["cta_at"] = v, CRM.utc()       # counted only for people who really saw the button
    if name == "home":
        out = CRM.opted_out(state, uid)
        return KB([[B("🔒 تفاصيل البرايفت", callback_data="cm:prv"), B(CTA[v], callback_data="pro")], [B("🔍 شوف طريقة المتابعة", callback_data="cm:proof")],
                   [B("❓ الفرق بين البوت والبرايفت", callback_data="cm:cmp")], [B("🎁 عاوز أعرف العروض", callback_data="cm:offers"), B("📄 متابعة الاشتراك", callback_data="cm:st")],
                   [B("📚 أسئلة متكررة", callback_data="cm:faq"), B("🙋 التواصل مع الإدارة", callback_data="cm:hum")],
                   [B("🔔 رجّع الرسايل التسويقية" if out else "🔕 وقف الرسايل التسويقية", callback_data="cm:in" if out else "cm:out")], [B("📋 قايمة الأسهم", callback_data="m")]])
    rows = [[B(CTA[v], callback_data="pro")]]
    if name == "trial":
        rows.insert(0, [B(f"🔑 {M.VIP_DAYS} يوم من غير دفع", callback_data="key")])
    if name in ("sales", "trust"):
        rows.append([B("❓ الفرق بين البوت والبرايفت", callback_data="cm:cmp")])
    if p is not None and not p.get("need") and not CRM.ever_paid(state, uid):
        rows.append([B("🧭 ساعدني أختار", callback_data="cm:need")])
    rows.append(human)
    if p is not None and p.get("consent") is None:
        rows.append([B("🔔 عرّفني بالعروض الجاية", callback_data="cm:ask")])
    rows.append(home)
    return KB(rows)


HOME = "💬 <b>الاشتراك والمساعدة</b>\n\nاختار من تحت، أو اكتب سؤالك بكلامك."
FAQ = ("📚 <b>أسئلة متكررة</b>\n\n<b>المكسب مضمون؟</b>\nلأ. مفيش حد يقدر يضمن مكسب في البورصة.\n\n<b>التفعيل بياخد قد إيه؟</b>\nبعد ما حد من الإدارة يتأكد إن المبلغ وصل. "
       "هتوصلك رسالة هنا.\n\n<b>فيه تجديد تلقائي؟</b>\nلأ. بيوصلك تذكير قبلها بـ 3 أيام وإنت تقرر.\n\n<b>هتطلبوا مني كود أو رقم سري؟</b>\nأبدًا. لو حد طلب، يبقى مش إحنا."
       "\n\n<b>أمسح بياناتي إزاي؟</b>\nاكتب /forgetme، ولوقف الرسايل /stop.")
ONBOARD = ("🧭 <b>ابدأ من هنا</b>\n\n<b>1. الجروب الخاص:</b> لينك الدخول بيوصلك في رسالة لوحده. اللينك ليك إنت بس وشغال يومين، ولو خلص كلم الإدارة تبعتلك غيره.\n"
           "<b>2. سجّل أسهمك:</b> اكتب <code>اشتريت 100 COMI ب 85</code> أو <code>تابع جهينة</code>، علشان التنبيهات تبقى على أسهمك إنت.\n"
           "<b>3. الرسايل المهمة:</b> دوس على الرسالة المثبتة فوق في الجروب. وتحركات السوق بتوصلك هنا في الخاص.\n"
           "<b>4. تحليل عميق:</b> <code>/deep COMI</code>\n\n<b>اللي في الاشتراك:</b> أدوات ومتابعة وأرقام متراجعة.\n<b>اللي مش فيه:</b> إدارة فلوسك، أو أوامر شرا وبيع، أو ضمان مكسب."
           "\n\nلو وقفت في أي حاجة، دوس «كلم الإدارة».")


async def tell_admins(bot, state: dict, uid: int, head: str, text: str, send) -> None:
    kb = KB([[B("✅ اتحلت", callback_data=f"cm:done:{uid}")]])
    for a in admins(state):
        await send(bot, a, f"{head}\n👤 {CA.who(state, uid)} · {CRM.STAGES[CRM.stage(state, uid)][0]}\n\n«{escape(text[:600])}»\n\n"
                           f"للرد: <code>/reply {uid} </code>وبعدها كلامك", markup=kb)


def stop(state: dict, uid: int, source: str) -> None:
    if uid in state["subscribers"]:
        state["subscribers"].remove(uid)
    if uid not in state.setdefault("stopped", []):
        state["stopped"].append(uid)
    CRM.consent(state, uid, False, source)


async def _answer(bot, state: dict, uid: int, res: I.Result, send, edit=None) -> None:
    text, kb = CRM.reply(state, uid, res)
    p = CRM.lead(state, uid, make=False)
    if p is not None:
        if not p.get("last_out"):
            text = CRM.INTRO + text
        p["last_out"] = CRM.utc()
        CRM.say(p, "bot", text)
    await show(bot, uid, text, keyboard(state, uid, kb), send, edit)


async def show(bot, uid: int, text: str, kb: KB, send, q=None) -> None:
    if q is not None:
        try:
            await q.edit_message_text(text, parse_mode="HTML", reply_markup=kb, disable_web_page_preview=True)
            return
        except TelegramError as e:
            if "not modified" in str(e).lower():
                return
    await send(bot, uid, text, markup=kb)


async def text(bot, state: dict, msg, send) -> bool:
    """True = this was about the subscription and it has been handled."""
    if OFF:
        return False
    uid, t = msg.from_user.id, msg.text
    boss = uid in admins(state)
    res = I.classify(t, CRM.ctx(state, uid))
    if not res.primary:
        return False
    if boss:      # the owner trying it out: same answer, nothing recorded
        if CRM.S(state)["cfg"]["replies"] and res.primary != I.OPT_OUT:
            await _answer(bot, state, uid, res, send)
            return True
        return False
    if uid not in state["subscribers"] and uid not in state.get("stopped", []) and res.primary != I.OPT_OUT:
        state["subscribers"].append(uid)          # same rule as any private message
    from . import care as CARE, features as F
    F.user(state, uid, msg.from_user.first_name)
    CARE.touch(state, uid)
    CRM.note(state, uid, res, t, msg.message_id, msg.date)
    if res.primary == I.OPT_OUT and not res.review:
        stop(state, uid, "text")
        await send(bot, uid, "تمام، وقفت كل الرسايل. لو كتبتلي هرد عليك عادي، ولو حبيت ترجع اكتب /start.", markup=KB([]))
        return True
    if not shown(state, uid):         # admin-only stage: recorded and the admins told, but the member sees the bot as before
        if res.review or res.primary in I.SUPPORT or res.primary == I.HUMAN:
            if CRM.open_ticket(state, uid, "REVIEW" if res.review else res.primary):
                await tell_admins(bot, state, uid, "🛟 <b>عضو محتاج رد</b>", t, send)
        return False
    if res.review:
        if CRM.open_ticket(state, uid, "REVIEW"):
            await tell_admins(bot, state, uid, "🤔 <b>رسالة محتاجة مراجعة</b>", t, send)
        if CRM.S(state)["cfg"]["replies"]:
            CRM.lead(state, uid)["last_out"] = CRM.utc()
            await send(bot, uid, "مش متأكد إني فهمتك صح، فبعت رسالتك للإدارة. ولو سؤالك عن الاشتراك، التفاصيل من هنا:", markup=keyboard(state, uid, "sales"))
            return True
        return False
    if (res.primary in I.SUPPORT or res.primary == I.HUMAN) and not (res.primary == I.PAID and PRO.wants(state, uid)):
        if CRM.open_ticket(state, uid, res.primary):
            await tell_admins(bot, state, uid, f"🛟 <b>{CRM.TICKET_AR[res.primary]}</b>", t, send)
    if not CRM.S(state)["cfg"]["replies"]:
        return False
    await _answer(bot, state, uid, res, send)
    return True


async def ticket_text(bot, state: dict, uid: int, t: str, send) -> bool:
    """A message the bot couldn't answer from someone with an open problem: it is probably about that problem."""
    p = CRM.lead(state, uid, make=False) if not OFF else None
    if not p or not p.get("ticket") or uid in admins(state) or not shown(state, uid):
        return False
    tk, day = p["ticket"], datetime.now(CRM.TZ).strftime("%Y-%m-%d")
    if tk.get("fd") != day:
        tk.update(fd=day, fn=0)
    if tk["fn"] >= FORWARDS_A_DAY:       # enough for today: the admins already have the case
        await send(bot, uid, "رسايلك وصلت للإدارة ولسه بيراجعوها. لو سؤالك عن سهم، اكتب اسمه لوحده.", markup=keyboard(state, uid, "support"))
        return True
    tk["fn"] += 1
    p.update(msg=CRM.redact(t), last_in=CRM.utc(), last_out=CRM.utc())
    CRM.say(p, "in", t)
    await tell_admins(bot, state, uid, "💬 <b>كلام جديد في مشكلة مفتوحة</b>", t, send)
    await send(bot, uid, "وصلت للإدارة. لو سؤالك عن سهم، اكتب اسمه لوحده.", markup=keyboard(state, uid, "support"))
    return True


async def photo(bot, state: dict, msg, send) -> None:
    """A private picture from someone who didn't pick a plan. It is never treated as proof of payment."""
    uid = msg.from_user.id
    if OFF or not shown(state, uid) or uid in admins(state) or getattr(msg, "media_group_id", None):
        return
    if CRM._pays(state, uid, "waiting"):
        await send(bot, uid, "صورة التحويل وصلتنا قبل كده ولسه بتتراجع. مش محتاج تبعتها تاني، هتوصلك رسالة هنا.", markup=keyboard(state, uid, "support"))
        return
    if CRM.ctx(state, uid)["sales"] or (CRM.lead(state, uid, make=False) or {}).get("ticket"):
        if CRM.open_ticket(state, uid, I.PAID):
            await tell_admins(bot, state, uid, "🖼 <b>بعت صورة من غير ما يختار باقة</b>", msg.caption or "صورة", send)
        for a in admins(state):
            try:
                await bot.forward_message(a, msg.chat.id, msg.message_id)
            except TelegramError as e:
                log.warning("forwarding a picture to an admin failed: %s", type(e).__name__)
    await send(bot, uid, "وصلتني صورة. لو دي صورة تحويل لميكا برو، دوس «أنا حوّلت لبرو»، اختار الباقة وابعتها تاني علشان تتسجل باسمك.\n\n"
                         "لو لبرايفت القناة، دوس «كلم الإدارة». ولو حاجة تانية اكتبهالي.", markup=keyboard(state, uid, "claim"))


async def landing(bot, state: dict, uid: int, code: str, send) -> None:
    if code.startswith("MR_D1"):
        rows = [[B(t, callback_data=f"cm:ob:{i}")] for i, (t, _) in enumerate(REASONS)]
        await send(bot, uid, "أهلًا بيك. إيه أكتر حاجة موقفاك عن الاشتراك؟\n\nاختار، أو اكتب سببك بكلامك. إجابتك هنا بتتسجل على حسابك عندنا، مش مجهولة زي التصويت.", markup=KB(rows))
        return
    await send(bot, uid, HOME, markup=keyboard(state, uid, "home"))


async def button(bot, state: dict, q, data: str, send, adm: set, bot_username: str) -> None:
    uid = q.from_user.id
    if OFF:
        await send(bot, uid, "الجزء ده واقف دلوقتي. لو عندك سؤال اكتبه هنا.")
        return
    if data.startswith("cm:done:") or data.startswith("cp:"):
        if uid not in adm:
            return
        if data.startswith("cm:done:"):
            ok = CRM.close_ticket(state, data[8:], uid)
            await send(bot, uid, "✅ اتقفلت." if ok else "دي اتقفلت قبل كده.")
        else:
            _, _, d, v = data.split(":")
            await send(bot, uid, await publish(bot, state, int(d), v, uid, bot_username))
        return
    if uid not in adm:
        CRM.lead(state, uid)
    what = data[3:]
    named = {"cmp": I.COMPARE, "proof": I.PROOF, "st": I.STATUS}
    if what.startswith("ob:") and what[3:].isdigit() and int(what[3:]) < len(REASONS):
        named[what] = REASONS[int(what[3:])][1]
    if what == "home":
        await show(bot, uid, HOME, keyboard(state, uid, "home"), send, q)
    elif what in named:
        res = I.Result(named[what], [named[what]], 1.0)
        if uid not in adm:
            CRM.note(state, uid, res)
        await _answer(bot, state, uid, res, send, q)
    elif what in ("prv", "offers"):
        if uid not in adm:
            ev = "PRIVATE" if what == "prv" else "OFFERS"
            CRM.note(state, uid, I.Result(ev, [ev], 1.0))
        await show(bot, uid, CRM.private_text(state) if what == "prv" else CRM.offers_text(state), keyboard(state, uid, "sales"), send, q)
    elif what == "need":
        await show(bot, uid, "سؤال واحد، وتقدر تسيبه: بتتابع البورصة إزاي؟", KB([[B(t, callback_data=f"cm:n:{k}")] for k, t in CRM.NEEDS.items()] + [[B("مش عاوز أجاوب", callback_data="cm:home")]]), send, q)
    elif what.startswith("n:") and what[2:] in CRM.NEEDS:
        if uid not in adm:
            CRM.lead(state, uid)["need"] = what[2:]
        await show(bot, uid, CRM.fit_text(state, what[2:]), keyboard(state, uid, "sales"), send, q)
    elif what == "ask":
        await show(bot, uid, CRM.CONSENT, KB([[B("✅ موافق", callback_data="cm:in"), B("لأ، شكرًا", callback_data="cm:home")]]), send, q)
    elif what == "faq":
        await show(bot, uid, FAQ, keyboard(state, uid, "plain"), send, q)
    elif what == "onb":
        await show(bot, uid, ONBOARD, keyboard(state, uid, "support"), send)
    elif what == "hum":
        res = I.Result(I.HUMAN, [I.HUMAN], 1.0)
        if uid not in adm:
            CRM.note(state, uid, res)
            if CRM.open_ticket(state, uid, I.HUMAN):
                await tell_admins(bot, state, uid, "🙋 <b>عاوز يكلم الإدارة</b>", (CRM.lead(state, uid) or {}).get("msg", "داس على الزرار"), send)
        await _answer(bot, state, uid, res, send)
    elif what == "claim":
        await send(bot, uid, "حوّلت لأنهي باقة؟", markup=KB([[B(f"{p['name']} · {PRO.price(state, k)} ج", callback_data=f"cm:cl:{k}")] for k, p in PRO.PLANS.items()]))
    elif what.startswith("cl:") and what[3:] in PRO.PLANS:
        PRO.choose(state, uid, what[3:])
        await send(bot, uid, "تمام، ابعت صورة التحويل هنا دلوقتي. لازم يبان فيها المبلغ والوقت.", markup=keyboard(state, uid, "support"))
    elif what in ("in", "out"):
        CRM.consent(state, uid, what == "in", "button")
        if what == "in":
            t = "✅ اتسجلت موافقتك. لو فيه عرض أو جديد في الاشتراك هنقولك، ومش أكتر من رسالتين في الأسبوع. تقدر توقفها من نفس القايمة في أي وقت."
        else:
            t = "تمام، مش هتوصلك رسايل تسويقية عن الاشتراك. التقرير والتنبيهات زي ما هي، ولو عاوز توقفهم كمان اكتب /stop."
        await show(bot, uid, t, keyboard(state, uid, "plain"), send, q)


def decided(state: dict, pid: str, by: int) -> None:
    pay = PRO.S(state)["pay"].get(pid)
    if not pay or any(a["act"].startswith("payment_") and a.get("pid") == pid for a in CRM.S(state)["audit"]):
        return
    CRM.audit(state, by, "payment_" + pay["status"], pid=pid, uid=str(pay["uid"]), price=pay["price"])
    p = CRM.lead(state, pay["uid"], make=False)
    if pay["status"] == "approved" and p and (p.get("ticket") or {}).get("kind") in (I.PAID, I.ACTIVATION):
        CRM.close_ticket(state, pay["uid"], by)


async def publish(bot, state: dict, day: int, v: str, by: int, bot_username: str) -> str:
    c = CRM.S(state)
    key = f"{day}_{v}"
    if day not in CP.DAYS or v not in "AB":
        return "اليوم من 1 لـ 7، والنسخة A أو B."
    if c["cfg"]["paused"]:
        return "⛔ التسويق موقوف. رجّعه بـ /resume الأول."
    if CP.blocked(state, day):
        return "⛔ " + CP.blocked(state, day)
    if not bot_username:
        return "⛔ اسم البوت لسه ما اتحملش، جرب كمان دقيقة."      # a link without it would be dead
    if key in c["camp"]:
        return "البوست ده نزل قبل كده، ومش هينزل مرتين."
    c["camp"][key] = {"at": CRM.utc(), "by": str(by)}       # taken before sending: two taps can't post it twice
    kb = KB([[B(CP.DAYS[day]["cta"], url=CP.link(bot_username, day, v))]])
    try:
        m = await bot.send_message(CP.CHANNEL, CP.build(state, day, v), parse_mode="HTML", reply_markup=kb, disable_web_page_preview=True)
    except TelegramError as e:
        del c["camp"][key]
        return f"❌ ما نزلش. اتأكد إن البوت أدمن في {CP.CHANNEL} وله صلاحية النشر.\n{escape(str(e))[:120]}"
    c["camp"][key]["mid"] = m.message_id
    CRM.audit(state, by, "campaign_published", post=key)
    note = ""
    if day == 1 and v == "A":
        try:
            pm = await bot.send_poll(CP.CHANNEL, CP.POLL_Q, CP.POLL, is_anonymous=True)
            c["camp"][key]["poll"] = pm.message_id
        except TelegramError:
            note = "\n⚠️ البوست نزل بس التصويت ما نزلش."
    return f"✅ نزل في {CP.CHANNEL}." + note


async def channel_rights(bot) -> str:
    """What Telegram itself says the bot may do in the channel, asked live."""
    try:
        me = await bot.get_me()
        m = await bot.get_chat_member(CP.CHANNEL, me.id)
    except TelegramError as e:
        return f"❌ البوت مش قادر يشوف {CP.CHANNEL} ({type(e).__name__})"
    if getattr(m, "status", "") not in ("administrator", "creator"):
        return f"❌ البوت مش أدمن في {CP.CHANNEL}"
    return "✅ أدمن وبيقدر ينشر" if m.status == "creator" or getattr(m, "can_post_messages", False) else "⚠️ أدمن بس من غير صلاحية النشر"


async def admin(bot, state: dict, uid: int, cid: int, cmd: str, arg: str, send, bot_username: str, msg_id: int = 0) -> bool:
    """Admin only; cron checks who is asking before calling."""
    if OFF and cmd not in ("/errors", "/health"):
        return False
    c, a = CRM.S(state), arg.split()
    out, kb = None, None
    if cmd == "/crm":
        out = CA.HELP
    elif cmd == "/dashboard":
        from . import crm_link as CL
        url = CL.login_url(state, uid)
        if url:
            CRM.audit(state, uid, "dashboard")
            await bot.send_message(cid, "🖥 <b>لوحة العملاء</b>\nاللينك ليك إنت بس، بيتفتح مرة واحدة وخلال 5 دقايق.\n" + CL.status_text(),
                                   parse_mode="HTML", reply_markup=KB([[B("🔐 افتح اللوحة", url=url)]]))
            return True
        out = ("🖥 اللوحة محتاجة استضافة، ولسه مفيش سيرفر متوصل.\nلحد ما تتوصل، نفس البيانات هنا: /radar و/today و/hot و/revenue و/audit")
    elif cmd == "/crmserver":
        from . import crm_link as CL
        if msg_id:
            try:
                await bot.delete_message(cid, msg_id)       # the secret doesn't stay in the chat
            except TelegramError:
                pass
        out = CL.configure(state, a) if uid in ADMIN_IDS else "ده لصاحب البوت بس."
        CRM.audit(state, uid, "server_config")
    elif cmd == "/audit":
        o = CRM.origin(state)
        chan = await channel_rights(bot)
        out = (f"🔎 <b>جرد البيانات الفعلية</b>\nالمصدر: {'✅ بيانات الإنتاج' if o['env'] == 'production' else '⚠️ بيئة تجربة، مش الإنتاج'}\n"
               f"الوقت: {datetime.now(CRM.TZ):%Y-%m-%d %H:%M:%S} · دورة {o['run']} · كود {o['code']}\n\n"
               + "\n".join(f"• {n}: <b>{'مش متسجل' if v is None else f'{v:,}'}</b>\n   <i>{q}</i>" for n, v, q in CRM.evidence(state))
               + "\n\n<b>مطابقة الفلوس:</b> " + ("، ".join(CRM.reconcile(state)) or "✅ متطابقة") + f"\n<b>القناة:</b> {chan}")
    elif cmd == "/export":
        CRM.audit(state, uid, "export")
        await bot.send_document(cid, InputFile(CA.export(state), filename=f"machiavelli_customers_{datetime.now(CRM.TZ):%Y-%m-%d_%H%M}.csv"),
                                caption="فيه بيانات عملاء، ما تبعتهوش لحد.")
        return True
    elif cmd == "/preview" or (cmd == "/approve" and arg and a[0].isdigit()):
        d, v = (int(a[0]) if a and a[0].isdigit() else 0), (a[1].upper() if len(a) > 1 else "A")
        if d not in CP.DAYS or v not in ("A", "B"):
            out = "اكتب كده: <code>/preview 1</code> أو <code>/preview 1 B</code>"
        else:
            out = CP.preview(state, d, v, bot_username)
            if c["cfg"]["paused"]:
                out = "📝 <b>مسودة</b>. النشر مقفول طول ما التسويق موقوف.\n\n" + out
            elif not CP.blocked(state, d) and f"{d}_{v}" not in c["camp"]:
                kb = KB([[B(f"✅ انشر دلوقتي في {CP.CHANNEL}", callback_data=f"cp:go:{d}:{v}")]])
    elif cmd == "/approve":
        if arg.strip() == "followup":
            c["cfg"]["followup"] = True
            CRM.audit(state, uid, "followup_on")
            out = "✅ رسايل المتابعة اشتغلت، للي وافقوا بس ومرة واحدة لكل واحد. توقفها بـ /pause."
        else:
            out = "بوست حملة: <code>/approve 1 A</code>\nرسايل المتابعة: <code>/approve followup</code>"
    elif cmd in ("/pause", "/resume"):
        c["cfg"]["paused"] = cmd == "/pause"
        CRM.audit(state, uid, cmd[1:])
        out = ("⛔ وقفت المتابعة وبوستات الحملة وتذكيرات برو الأسبوعية. الردود على الناس لسه شغالة." if cmd == "/pause" else
               "▶️ الإيقاف اتشال. المتابعة " + ("شغالة." if c["cfg"]["followup"] else "لسه مقفولة لحد ما توافق عليها."))
    elif cmd == "/golive":
        on = arg.strip() != "off"
        c["cfg"]["stage"] = "all" if on else "admin"
        sync_menu(state)
        CRM.audit(state, uid, "golive" if on else "golive_off")
        out = ("✅ النظام بقى شغال للناس كلها: الرد على أسئلة الاشتراك وزرار «الاشتراك والمساعدة». التسويق لسه موقوف."
               + ("" if c["cfg"]["private"]["ok"] else "\n\n⚠️ البرايفت لسه ما اتأكدش، فالبوت مش هيقول سعره. أكده: <code>/private 535 30 اللي بياخده المشترك</code>")
               if on else "↩️ رجع للأدمن بس. الناس شايفة البوت زي الأول.")
    elif cmd == "/auto" and len(a) == 2 and a[0] == "replies" and a[1] in ("on", "off"):
        c["cfg"]["replies"] = a[1] == "on"
        CRM.audit(state, uid, "replies_" + a[1])
        out = "✅ الرد على أسئلة الاشتراك " + ("شغال." if a[1] == "on" else "مقفول. المشاكل لسه بتوصلك.")
    elif cmd == "/private":
        if len(a) >= 3 and a[0].isdigit() and a[1].isdigit() and int(a[0]) > 0 and 0 < int(a[1]) <= 400:
            c["cfg"]["private"] = {"price": int(a[0]), "days": int(a[1]), "what": " ".join(a[2:])[:200], "ok": True}
            CRM.audit(state, uid, "private_set", price=int(a[0]), days=int(a[1]))
        v = c["cfg"]["private"]
        out = (f"🔒 <b>برايفت القناة</b>: {v['price']} ج لمدة {v['days']} يوم · {'✅ متأكد والبوت بيقوله للناس' if v['ok'] else '⚠️ لسه محدش أكده، والبوت مش بيقوله'}"
               + (f"\nبياخد: {escape(v['what'])}" if v["what"] else "") + "\n\nللتأكيد أو التغيير: <code>/private 535 30 اللي بياخده المشترك</code>\nلازم تكتب اللي بياخده، علشان الناس تعرف بتدفع في إيه."
               + "\n\n<b>ميكا برو</b>: " + " · ".join(f"{p['price']} ج / {p['days']} يوم" for p in PRO.PLANS.values()))
    elif cmd == "/reply":
        body = arg.partition(" ")[2].strip()
        if a and a[0].isdigit() and body:
            try:       # not send(): it hides delivery errors, and the admin must know if it really arrived
                await bot.send_message(int(a[0]), f"💬 <b>من الإدارة:</b>\n\n{escape(body)}", parse_mode="HTML",
                                       reply_markup=keyboard(state, int(a[0]), "support"))
                ok = True
            except TelegramError:
                ok = False
            if ok:
                CRM.lead(state, a[0])["last_out"] = CRM.utc()
                CRM.say(CRM.lead(state, a[0]), "admin", body)
                CRM.audit(state, uid, "reply", uid=a[0])
            out = "✅ اتبعت. لو المشكلة اتحلت: <code>/done " + a[0] + "</code>" if ok else "❌ ما وصلتش. الشخص ده قافل البوت أو عمره ما داس Start."
        else:
            out = "اكتب كده: <code>/reply 123456789 ردك</code>"
    elif cmd == "/note":
        body = arg.partition(" ")[2].strip()
        p = CRM.lead(state, a[0], make=False) if a and a[0].isdigit() else None
        if p and body:
            p["notes"] = (p.get("notes", []) + [[CRM.utc(), CRM.redact(body)]])[-20:]
        out = "✅ اتسجلت." if p and body else "اكتب كده: <code>/note 123456789 الملاحظة</code> لعميل متسجل."
    elif cmd == "/done":
        out = "✅ اتقفلت." if a and a[0].isdigit() and CRM.close_ticket(state, a[0], uid) else "مفيش مشكلة مفتوحة للرقم ده."
    elif cmd == "/sale":
        extra = a[1:]
        if a and a[0].isdigit() and 0 < int(a[0]) <= 100000 and all(CRM.CODE.match(x) or x == "تجديد" or (x.isdigit() and len(x) >= 5) for x in extra):
            c["sale_seq"] = c.get("sale_seq", 0) + 1
            sid = f"P{c['sale_seq']}"
            c["sales"].append({"id": sid, "at": CRM.utc(), "price": int(a[0]), "days": c["cfg"]["private"]["days"], "renewal": "تجديد" in extra,
                               "src": next((x for x in extra if CRM.CODE.match(x)), ""), "uid": next((x for x in extra if x.isdigit()), ""), "by": str(uid)})
            CRM.audit(state, uid, "sale", price=int(a[0]), pid=sid)
            out = f"✅ اتسجل اشتراك برايفت {sid} بـ {int(a[0]):,} ج لمدة {c['cfg']['private']['days']} يوم. لو غلط: <code>/sale undo</code>"
        elif arg.strip() == "undo" and c["sales"]:
            x = c["sales"].pop()
            CRM.audit(state, uid, "sale_undo", price=x["price"])
            out = f"↩️ اتشال آخر اشتراك ({x['price']:,} ج)."
        else:
            out = ("اشتراك في برايفت القناة اتدفع بره البوت واتأكدت منه:\n<code>/sale 535</code>\nوتقدر تزود <code>تجديد</code> أو رقم العضو أو <code>MR_D1_A</code>")
    elif cmd == "/refund":
        pay = PRO.S(state)["pay"].get(a[0].lstrip("#")) if a else None
        sale = next((x for x in c["sales"] if a and x.get("id") == a[0].upper() and not x.get("back")), None)
        if sale:
            sale["back"] = CRM.utc()
            CRM.audit(state, uid, "refund", pid=sale["id"], price=sale["price"])
            out = f"↩️ اتسجل إن {sale['id']} في البرايفت رجع ({sale['price']} ج)."
        elif pay and pay["status"] == "approved":
            pay.update(status="refunded", back=datetime.now(CRM.TZ).strftime("%Y-%m-%d %H:%M"))
            CRM.audit(state, uid, "refund", pid=a[0].lstrip("#"), price=pay["price"])
            out = f"↩️ اتسجل إن #{a[0].lstrip('#')} رجع ({pay['price']} ج).\nاشتراكه لسه شغال لحد {CRM._until(state, pay['uid']) or '—'}. التسجيل هنا مش بيبعت فلوس."
        else:
            out = "ميكا برو: <code>/refund 12</code> · البرايفت: <code>/refund P3</code>"
    elif cmd == "/views":
        if len(a) == 3 and f"{a[0]}_{a[1].upper()}" in c["camp"] and a[2].isdigit():
            c["camp"][f"{a[0]}_{a[1].upper()}"]["views"] = int(a[2])
            out = "✅ اتسجلت."
        else:
            out = "لبوست نزل فعلًا: <code>/views 1 A 1200</code>"
    elif cmd == "/campaign" and arg.strip() == "poll":
        mid = (c["camp"].get("1_A") or {}).get("poll")
        try:
            r = await bot.stop_poll(CP.CHANNEL, mid) if mid and "votes" not in c["camp"]["1_A"] else None
            if r:
                c["camp"]["1_A"]["votes"] = [[o.text, o.voter_count] for o in r.options]
        except TelegramError as e:
            log.warning("closing the poll failed: %s", type(e).__name__)
        votes = (c["camp"].get("1_A") or {}).get("votes")
        out = ("📊 <b>نتيجة التصويت</b> (اتقفل)\n\n" + "\n".join(f"{escape(t)}: {n}" for t, n in votes)) if votes else "مفيش تصويت نقدر نقفله."
    else:
        out = CA.text(state, cmd, arg, bot_username)
    if out is None:
        return False
    if len(out) > 4000:
        out = out[:out.rfind("\n", 0, 3900)] + "\n… الباقي في /dashboard"
    await send(bot, cid, out, markup=kb or KB([]))
    return True


async def job(bot, state: dict, now, send, owners: set) -> None:
    """Once a minute at most: approved follow-ups. Once a day at 21:15: the radar to the owner, totals, clean-up."""
    global LAST_TICK
    if OFF or time.monotonic() - LAST_TICK < 60 and LAST_TICK:
        return
    LAST_TICK = time.monotonic()
    c, today = CRM.S(state), now.strftime("%Y-%m-%d")
    n = 0
    for uid, p in list(c["leads"].items()):
        if n >= 10:
            break
        ok, _ = CRM.may_follow(state, uid)
        if ok:
            p["fu"].append({"at": CRM.utc(), "tpl": "ask"})     # recorded first: a crash can't send it twice
            await send(bot, int(uid), CRM.FOLLOW["ask"], markup=KB([[B("👑 تفاصيل الاشتراك", callback_data="pro")], [B("🔕 وقف الرسايل دي", callback_data="cm:out")]]))
            p["last_out"] = CRM.utc()
            n += 1
    if n:
        log.info("crm follow-ups sent: %d", n)
    if c.get("radar") != today and "21:15" <= now.strftime("%H:%M") < "23:30":
        c["radar"] = today
        CRM.snapshot(state)
        CRM.tidy(state)
        for a in owners:
            await send(bot, a, CA.radar(state), markup=KB([]))
