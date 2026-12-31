"""💬 The Telegram side of the CRM: answers subscription questions, hands problems to the admins, runs admin actions.
`send` is cron.send, passed in so this file never imports cron."""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from html import escape

from telegram import InlineKeyboardButton as B, InlineKeyboardMarkup as KB, InputFile
from telegram.error import TelegramError

from . import campaign as CP, crm as CRM, crm_admin as CA, crm_ops as OPS, intent as I, mika as M, payconf as PC, pro as PRO, refunds as RF, replies as R, vip as V, wati as W
from .config import ADMIN_IDS

log = logging.getLogger(__name__)
LAST_TICK = 0.0
OFF = False        # True = the start check failed or it kept crashing: the bot behaves as before this system
CRASH = {"n": 0}
FORWARDS_A_DAY = 5
CTA = {"A": "👑 شوف الباقات", "B": "👑 اختار باقتك"}
STUCK = [("مش عارف أحوّل", I.PAY_HOW), ("حوّلت ومفيش رد", I.PAID), ("السعر مش مناسب", I.EXPENSIVE), ("مش مطمن", I.TRUST), ("هكمل بعدين", I.LATER)]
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
    if name == "calm":                 # nothing to sell on this one
        return KB([human])
    if name == "which":
        return KB([[B("👑 ميكا برو (البوت)", callback_data="cm:w:pro"), B("🟢 جروب الواتساب", callback_data="cm:w:vip")], [B("❓ إيه الفرق بينهم؟", callback_data="cm:cmp")]])
    if name == "claim":
        return KB([[B("💳 أنا حوّلت لبرو", callback_data="cm:claim")], [B("🟢 حوّلت لجروب واتساب", callback_data="cm:wa")], human, home])
    if name == "renew":
        return KB([[B("👑 جدد اشتراكك", callback_data="pro")], home])
    p = CRM.lead(state, uid, make=False)
    v = CRM.variant(uid)
    if p is not None and uid not in admins(state) and "cta" not in p:
        p["cta"], p["cta_at"] = v, CRM.utc()       # counted only for people who really saw the button
    price = CRM.S(state)["cfg"]["private"]["price"]
    wa = [B(f"🟢 الاشتراك بـ {price} جنيه (واتساب)", callback_data="cm:wa")]
    if name == "home":                 # what this person needs first goes first
        rows = []
        if p is not None and p.get("ticket"):
            rows.append([B("🛟 مشكلتي لسه ما اتحلتش", callback_data="cm:hum")])
        if CRM._until(state, uid):
            rows.append([B("📄 حالة اشتراكي", callback_data="cm:st"), B("🔄 تجديد الاشتراك", callback_data="pro")])
        rows += [[B("💚 جروب واتساب الخاص", callback_data="cm:prv"), B("✨ مميزات الاشتراك", callback_data="cm:vb")], [B("🔍 شوف طريقة المتابعة", callback_data="cm:proof")],
                 [B("❓ الفرق بين البوت والجروب", callback_data="cm:cmp")], wa, [B(CTA[v], callback_data="pro"), B("💰 الأسعار", callback_data="cm:price")]]
        if not CRM._until(state, uid):
            rows.append([B("🎁 العروض", callback_data="cm:offers"), B("📄 حالة اشتراكي", callback_data="cm:st")])
        return KB(rows + [[B("📚 أسئلة متكررة", callback_data="cm:faq"), B("⚙️ إعدادات الرسايل", callback_data="cm:set")], [B("🙋 التواصل مع الإدارة", callback_data="cm:hum")], [B("📋 القايمة الرئيسية", callback_data="m")]])
    if name == "vip":
        return KB([[B("🟢 كلمنا على واتساب", callback_data="cm:wa")], [B("✨ مميزات الاشتراك", callback_data="cm:vb"), B("🔍 طريقة المتابعة", callback_data="cm:proof")], [B("❓ الفرق بين البوت والجروب", callback_data="cm:cmp")], human, home])
    rows = [[B(CTA[v], callback_data="pro")]]
    if name in ("sales", "plans", "trust"):
        rows.insert(0, wa)
    if name == "trial":
        rows.insert(0, [B(f"🔑 {M.VIP_DAYS} يوم برو من غير دفع", callback_data="key")])
    if name in ("sales", "trust"):
        rows.append([B("❓ الفرق بين البوت والجروب", callback_data="cm:cmp")])
    if p is not None and not p.get("need") and not CRM.ever_paid(state, uid):
        rows.append([B("🧭 ساعدني أختار", callback_data="cm:need")])
    rows.append(human)
    if p is not None and p.get("consent") is None and not p.get("asked_no"):
        rows.append([B("🔔 عرّفني بالجديد", callback_data="cm:ask")])
    rows.append(home)
    return KB(rows)


def settings(state: dict, uid: int) -> tuple[str, KB]:
    on = {k for k in CRM.CATS if CRM.agreed(state, uid, k)}
    return ("⚙️ <b>إعدادات الرسايل</b>\n\nاختار اللي تحب يوصلك. اللي عليه ✅ إنت موافق عليه، والباقي مش هيتبعتلك.\n\nرسالتين في الأسبوع بالكتير. التنبيهات والتقرير اليومي مالهمش دعوة بالاختيارات دي.",
            KB([[B(("✅ " if k in on else "◻️ ") + n, callback_data=f"cm:c:{k}")] for k, n in CRM.CATS.items()] + [[B("🔕 وقف كل الرسايل التسويقية", callback_data="cm:out")], [B("🏠 الاشتراك والمساعدة", callback_data="cm:home")]]))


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


SECOND = (I.TRIAL, I.PRICE, I.PAY_HOW, I.COMPARE, I.STATUS)      # a second question worth its own answer in the same message


async def _answer(bot, state: dict, uid: int, res: I.Result, send, edit=None, lead_in: str = "") -> None:
    text, kb = CRM.reply(state, uid, res)
    which = CRM.product_of(state, uid, res)
    shelf = R.key(which, res.primary)
    if kb != "which":
        text = R.pick(state, uid, shelf, text, which) if shelf else text
        for n in [i for i in res.intents if i != res.primary and i in SECOND and res.primary in SECOND][:1]:
            more = CRM.reply(state, uid, I.Result(n, [n], res.confidence, product=which))[0]
            if more and len(text) + len(more) < 1100 and more not in text:
                text += "\n\n" + more
    if res.noprice:                     # «don't send me a price»: the paragraphs that carry one are left out
        text = "\n\n".join(x for x in text.split("\n\n") if not re.search(r"\d+ ج\b", x)) or CRM.NO_PROMISE
    if lead_in:                         # they just asked for no marketing: the answer comes without anything to sell
        text, kb = lead_in + "\n\n" + text, "support"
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
    res = CRM.answered(state, uid, t)
    if not res:
        res = I.classify(t, CRM.ctx(state, uid))
        res.product = I.product(t)
    if not res.primary and I.N.maybe_withdraw(I.normalize(t)):
        CRM.note(state, uid, res, t, mid=msg.message_id, now=msg.date)
        CRM.consent(state, uid, False, "text, unsure")       # stopped first, asked after: the safe side of a doubt
        await send(bot, uid, "وقفت عنك العروض والرسايل التسويقية. تحب أوقف كل الرسايل كمان، ولا ترجع العروض؟",
                   markup=KB([[B("⛔ وقف كل الرسايل", callback_data="cm:outall")], [B("↩️ لا، رجّع العروض", callback_data="cm:in")]]))
        return True
    if not res.primary:
        return False
    if boss:      # the owner trying it out: same answer, nothing recorded
        if CRM.S(state)["cfg"]["replies"] and not res.out:
            await _answer(bot, state, uid, res, send)
            return True
        return False
    if uid not in state["subscribers"] and uid not in state.get("stopped", []) and res.out != "all":
        state["subscribers"].append(uid)          # same rule as any private message
    from . import care as CARE, features as F
    F.user(state, uid, msg.from_user.first_name)
    CARE.touch(state, uid)
    CRM.note(state, uid, res, t, msg.message_id, msg.date)
    if res.out:                       # obeyed first and at once, in every stage; the question that came with it is answered after
        if res.out == "all":
            stop(state, uid, "text")
        else:
            CRM.consent(state, uid, False, "text")
        done = ("تمام، وقفت كل الرسايل. لو كتبتلي هرد عليك عادي، ولو حبيت ترجع اكتب /start." if res.out == "all" else
                "تمام، مش هتوصلك عروض ولا رسايل تسويقية تاني. تنبيهات أسهمك والتقرير زي ما هي، ولو عاوز توقفهم كمان اكتب /stop.")
        if res.primary in (I.OPT_OUT, I.NO_PROMO):
            await send(bot, uid, done, markup=KB([]))
            return True
        if not shown(state, uid) or not CRM.S(state)["cfg"]["replies"]:
            await send(bot, uid, done, markup=KB([]))
        else:
            if res.primary in I.SUPPORT or res.primary == I.HUMAN:
                if CRM.open_ticket(state, uid, res.primary):
                    await tell_admins(bot, state, uid, f"🛟 <b>{CRM.TICKET_AR[res.primary]}</b>", t, send)
            await _answer(bot, state, uid, res, send, lead_in=done)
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
                         "لو لجروب واتساب، ابعتها للإدارة على واتساب أو دوس «كلم الإدارة». ولو حاجة تانية اكتبهالي.", markup=keyboard(state, uid, "claim"))


async def landing(bot, state: dict, uid: int, code: str, send) -> None:
    if code.split("_", 1)[1][:3] == "D1_" and not code.startswith("PRO"):
        rows = [[B(t, callback_data=f"cm:ob:{i}")] for i, (t, _) in enumerate(REASONS)]
        await send(bot, uid, "أهلًا بيك. إيه أكتر حاجة موقفاك عن الاشتراك؟\n\nاختار، أو اكتب سببك بكلامك. إجابتك هنا بتتسجل على حسابك عندنا، مش مجهولة زي التصويت.", markup=KB(rows))
        return
    if code.startswith(("MR535_", "VIP_")):
        V.saw(state, uid)
        if code == "MR535_RENEWAL":
            await send(bot, uid, CRM.vip_reply(state, uid, I.RENEW), markup=keyboard(state, uid, "vip"))
        else:
            await send(bot, uid, CRM.private_text(state), markup=keyboard(state, uid, "vip"))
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
            await panel(bot, state, uid, data, send, bot_username, q)
        return
    if uid not in adm:
        CRM.lead(state, uid)
    what = data[3:]
    named = {"cmp": I.COMPARE, "proof": I.PROOF, "st": I.STATUS, "price": I.PRICE, "vb": I.BENEFITS}
    if what.startswith("sk:") and what[3:].isdigit() and int(what[3:]) < len(STUCK):
        named[what] = STUCK[int(what[3:])][1]
    if what.startswith("ob:") and what[3:].isdigit() and int(what[3:]) < len(REASONS):
        named[what] = REASONS[int(what[3:])][1]
    if what == "home":
        await show(bot, uid, HOME, keyboard(state, uid, "home"), send, q)
    elif what in named:
        res = I.Result(named[what], [named[what]], 1.0, product="vip" if what == "vb" else "")
        if uid not in adm:
            CRM.note(state, uid, res)
            if res.primary in I.SUPPORT and CRM.open_ticket(state, uid, res.primary):
                await tell_admins(bot, state, uid, f"🛟 <b>{CRM.TICKET_AR[res.primary]}</b>", "وقف في شاشة الدفع", send)
        await _answer(bot, state, uid, res, send, q)
    elif what == "stuck":
        await send(bot, uid, "وقفت فين؟ اختار، أو اكتبها بكلامك.", markup=KB([[B(t, callback_data=f"cm:sk:{i}")] for i, (t, _) in enumerate(STUCK)]))
    elif what == "wa":
        ref, code = V.request(state, uid), V.code_for(state, uid)
        if uid not in adm:
            CRM.note(state, uid, I.Result("WA_LINK", ["WA_LINK"], 1.0, product="vip"))
        if not PC.wa_number(state):
            await send(bot, uid, "رقم واتساب الإدارة بيتراجع دلوقتي. دوس «كلم الإدارة» وهيردوا عليك هنا، وما تتعاملش مع أي رقم جالك من حد.", markup=KB([[B("🙋 كلم الإدارة", callback_data="cm:hum")]]))
            return
        await send(bot, uid, f"🟢 <b>الإدارة على واتساب</b>\n\nدوس الزرار هتلاقي الرسالة مكتوبة. ابعتها زي ما هي علشان نعرف طلبك.\n\nالرقم الرسمي: <code>+{PC.wa_number(state)}</code>\n"
                             "لو اتكلمت مع أي رقم تاني، ده مش إحنا. ومحدش هيطلب منك رقم سري أو كود.", markup=KB([[B("🟢 افتح واتساب", url=V.link(code, ref, state))], [B("💚 تفاصيل الجروب", callback_data="cm:prv")], [B("🏠 الاشتراك والمساعدة", callback_data="cm:home")]]))
    elif what == "set" or (what.startswith("c:") and what[2:] in CRM.CATS):
        if what != "set":
            CRM.consent(state, uid, not CRM.agreed(state, uid, what[2:]), "settings", cats=[what[2:]])
        t, kb = settings(state, uid)
        await show(bot, uid, t, kb, send, q)
    elif what == "no":
        if uid not in adm:
            CRM.lead(state, uid)["asked_no"] = CRM.utc()
        await show(bot, uid, "تمام، مش هنبعتلك عروض ومش هنسألك تاني. لو غيرت رأيك هتلاقيها في «إعدادات الرسايل».", keyboard(state, uid, "plain"), send, q)
    elif what in ("prv", "offers"):
        if what == "prv":
            V.saw(state, uid) if uid not in adm else None
        if uid not in adm:
            ev = "PRIVATE" if what == "prv" else "OFFERS"
            CRM.note(state, uid, I.Result(ev, [ev], 1.0, product="vip" if what == "prv" else ""))
        await show(bot, uid, CRM.private_text(state) if what == "prv" else CRM.offers_text(state), keyboard(state, uid, "vip" if what == "prv" else "sales"), send, q)
    elif what == "need":
        await show(bot, uid, "سؤال واحد، وتقدر تسيبه: بتتابع البورصة إزاي؟", KB([[B(t, callback_data=f"cm:n:{k}")] for k, t in CRM.NEEDS.items()] + [[B("مش عاوز أجاوب", callback_data="cm:home")]]), send, q)
    elif what.startswith("n:") and what[2:] in CRM.NEEDS:
        if uid not in adm:
            CRM.lead(state, uid)["need"] = what[2:]
        await show(bot, uid, CRM.fit_text(state, what[2:]), keyboard(state, uid, "sales"), send, q)
    elif what == "ask":
        await show(bot, uid, CRM.CONSENT, KB([[B("أيوه مهتم", callback_data="cm:in"), B("لأ شكرًا", callback_data="cm:no")], [B("اختار نوع الرسائل", callback_data="cm:set")]]), send, q)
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
    elif what in ("w:pro", "w:vip"):      # the answer to «which product?»
        a = (CRM.lead(state, uid, make=False) or {}).get("ask") or {"i": [I.PRICE]}
        res = I.Result(a["i"][0], list(a["i"]), 1.0, product=what[2:])
        if uid not in adm:
            CRM.lead(state, uid)["prod"] = [what[2:], CRM.utc()]
        await _answer(bot, state, uid, res, send, q)
    elif what == "claim":
        await send(bot, uid, "حوّلت لأنهي باقة؟", markup=KB([[B(f"{p['name']} · {PRO.price(state, k)} ج", callback_data=f"cm:cl:{k}")] for k, p in PRO.PLANS.items()]))
    elif what.startswith("cl:") and what[3:] in PRO.PLANS:
        PRO.choose(state, uid, what[3:])
        await send(bot, uid, "تمام، ابعت صورة التحويل هنا دلوقتي. لازم يبان فيها المبلغ والوقت.", markup=keyboard(state, uid, "support"))
    elif what == "outall":
        stop(state, uid, "button")
        await show(bot, uid, "تمام، وقفت كل الرسايل. لو كتبتلي هرد عليك عادي، ولو حبيت ترجع اكتب /start.", KB([]), send, q)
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


async def panel(bot, state: dict, uid: int, data: str, send, bot_username: str, q=None) -> None:
    """Admin buttons. cron already checked who is pressing, and button() checks again."""
    a = data.split(":")
    if a[1] == "go" and len(a) == 5 and (x := CP.parse(a[2:])):
        await send(bot, uid, await publish(bot, state, *x, uid, bot_username))
    elif a[1] == "imp":
        rows = V.S(state)["draft"].pop(str(uid), None)
        if a[2] != "yes" or not rows:
            await send(bot, uid, "اتلغى. مفيش حاجة اتسجلت." if a[2] != "yes" else "الكشف ده اتسجل أو اتلغى قبل كده.")
            return
        done = [V.add(state, x, uid, imported=True) for x in rows]
        ok = sum(bool(ref) for ref, _ in done)
        await send(bot, uid, f"✅ اتسجل {ok} عضو." + (f" و{len(done) - ok} ما اتسجلوش (مكررين)." if ok < len(done) else "") + "\n\nاللوحة: /vip")
    elif a[1] == "rf" and len(a) in (3, 4):             # checked again and applied once
        if a[2].startswith("P"):
            sale = next((x for x in CRM.S(state)["sales"] if x.get("id") == a[2]), None)
            if not sale or sale.get("back"):
                await show(bot, uid, "اتسجل قبل كده. مش هيتنفذ مرتين.", KB([]), send, q)
                return
            sale["back"] = CRM.utc()
            CRM.audit(state, uid, "refund", pid=a[2], price=sale["price"])
            await show(bot, uid, f"↩️ اتسجل إن {a[2]} في جروب واتساب رجع ({sale['price']} ج).", KB([]), send, q)
        else:
            pay = PRO.S(state)["pay"].get(a[2]) or {}
            if pay.get("status") == "approved" and RF.RL.events(pay) and (len(a) != 4 or a[3] != str(RF.RL.remaining(pay))):
                await show(bot, uid, "الزرار قديم، افتح /refund والتحويل من جديد.", KB([]), send, q)
                return
            await show(bot, uid, RF.full_bot(state, a[2], uid)[1], KB([]), send, q)
    elif a[1] == "rk" and len(a) in (3, 4):
        pending = RF.queue(state).get(a[2]) or {}
        if pending.get("nonce") and (len(a) != 4 or a[3] != pending["nonce"]):
            await show(bot, uid, "الزرار قديم، افتح مراجعة التحويل من جديد.", KB([]), send, q)
            return
        await show(bot, uid, RF.settle(state, a[2], uid)[1], KB([]), send, q)
    elif a[1] == "rv" and len(a) == 4 and a[3].isdigit():
        await show(bot, uid, RF.full_wa(state, a[2], int(a[3]), uid)[1], KB([]), send, q)
    elif a[1] == "back" and a[2] == "yes":
        CRM.S(state)["cfg"]["stage"] = "admin"
        CRM.emergency(state, uid)
        sync_menu(state)
        await send(bot, uid, "↩️ رجع للأدمن بس، والتسويق كله مقفول. الناس شايفة البوت زي الأول، ومفيش بيانات اتمسحت.")
    elif a[1] == "d":
        t, rows = OPS.dashboard(state, a[2], a[3] if len(a) > 3 else "1")
        await show(bot, uid, t, KB([[B(n, callback_data=d) for n, d in row] for row in rows]), send, q)
    elif a[1] == "csv":
        await bot.send_document(uid, InputFile(OPS.aggregate_csv(state), filename=f"mika_totals_{datetime.now(CRM.TZ):%Y-%m-%d}.csv"), caption="أرقام مجمعة بس، من غير أسماء ولا أرقام عملاء.")


async def publish(bot, state: dict, camp: str, day: int, v: str, by: int, bot_username: str) -> str:
    c = CRM.S(state)
    key = f"{camp}_{day}_{v}"
    if c["cfg"]["paused"]:
        return "⛔ التسويق موقوف. رجّعه بـ /resume الأول."
    if not c["cfg"][CP.FLAG[camp]]:
        return f"⛔ حملة {CP.CAMP[camp]} مقفولة. افتحها بـ /{CP.FLAG[camp]}_on الأول."
    if CP.blocked(state, camp, day):
        return "⛔ " + CP.blocked(state, camp, day)
    if not bot_username:
        return "⛔ اسم البوت لسه ما اتحملش، جرب كمان دقيقة."      # a link without it would be dead
    if key in c["camp"]:
        return "البوست ده نزل قبل كده، ومش هينزل مرتين."
    c["camp"][key] = {"at": CRM.utc(), "by": str(by)}       # taken before sending: two taps can't post it twice
    kb = KB([[B(CP.DAYS[camp][day]["cta"], url=CP.link(bot_username, camp, day, v))]])
    try:
        m = await bot.send_message(CP.CHANNEL, CP.build(state, camp, day, v), parse_mode="HTML", reply_markup=kb, disable_web_page_preview=True)
    except TelegramError as e:
        del c["camp"][key]
        return f"❌ ما نزلش. اتأكد إن البوت أدمن في {CP.CHANNEL} وله صلاحية النشر.\n{escape(str(e))[:120]}"
    c["camp"][key]["mid"] = m.message_id
    CRM.audit(state, by, "campaign_published", post=key)
    note, ask = "", CP.poll(camp, day, v)
    if ask:
        try:
            pm = await bot.send_poll(CP.CHANNEL, ask[0], ask[1], is_anonymous=True)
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
        out = CA.HELP + OPS.HELP
    elif cmd in ("/dashboard", "/vipdashboard"):
        t, rows = OPS.dashboard(state, "vip" if cmd == "/vipdashboard" else "home", "1")
        from . import crm_link as CL
        url = CL.login_url(state, uid)
        buttons = [[B(n, callback_data=d) for n, d in row] for row in rows] + ([[B("🔐 لوحة الويب", url=url)]] if url else [])
        CRM.audit(state, uid, "dashboard")
        await bot.send_message(cid, t, parse_mode="HTML", reply_markup=KB(buttons))
        return True
    elif cmd in FLAGS:
        key, on = FLAGS[cmd]
        c["cfg"][key] = on
        CRM.audit(state, uid, key + ("_on" if on else "_off"))
        out = f"{'✅ اتفتح' if on else '⛔ اتقفل'}: {FLAG_AR[key]}." + ("\n\nلسه مش هيشتغل: التسويق كله موقوف. /resume بيشيل الإيقاف العام، ومش بيفتح أي حاجة غير اللي إنت فتحتها بنفسك." if on and c["cfg"]["paused"] else "")
    elif cmd in ("/emergency_stop", "/marketing_off"):
        CRM.emergency(state, uid)
        out = "🛑 كل التسويق وقف: الحملتين، المتابعة، وتذكيرات برو. الردود على الناس والدعم والتنبيهات شغالين. الرجوع: /resume وبعدها تفتح كل حاجة لوحدها."
    elif cmd == "/rollback":
        b = c.get("backup") or {}
        out = (f"↩️ <b>الرجوع</b>\n\nالنظام شغال لـ: {'كل الناس' if c['cfg']['stage'] == 'all' else 'الأدمن بس'}\nالنسخة الاحتياطية: {b.get('file', 'مش مسجلة')} ({CRM.cairo(b.get('at'))})\nالمشتركين وقتها: {b.get('subs', '—')}\n\n"
               "الزرار بيرجع الناس للبوت القديم ويقفل التسويق، من غير ما يمسح بيانات. الرجوع للنسخة الاحتياطية نفسها بيمسح كل اللي اتسجل بعدها، فمش بيتعمل من هنا.")
        kb = KB([[B("↩️ رجّع الناس للبوت القديم", callback_data="cp:back:yes")]])
    elif cmd == "/report_time":
        if re.fullmatch(r"(?:1\d|2[0-2]):[0-5]\d", arg.strip()):
            c["cfg"]["report"] = arg.strip()
            CRM.audit(state, uid, "report_time", at=arg.strip())
        out = f"🕗 التقرير اليومي بيوصلك الساعة {c['cfg']['report']}. للتغيير: <code>/report_time 21:00</code> (من 10:00 لـ 22:59)"
    elif cmd.startswith("/vip") and (r := await vip_admin(bot, state, uid, cid, cmd, arg, bot_username)):
        out, kb = r
        if not out:
            return True
    elif cmd == "/wati":
        out = W.STATUS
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
    elif cmd in ("/preview", "/vipcampaign") and (a or cmd == "/preview"):
        x = CP.parse((["vip"] if a[:1] and a[0].isdigit() else []) + a)       # «/preview 1» = the main product
        if not x:
            out = "اكتب كده: <code>/preview vip 1</code> أو <code>/preview pro 1 b</code>"
        else:
            out = CP.preview(state, *x, bot_username)
            if c["cfg"]["paused"] or not c["cfg"][CP.FLAG[x[0]]]:
                out = "📝 <b>مسودة</b>. النشر مقفول.\n\n" + out
            elif not CP.blocked(state, *x[:2]) and f"{x[0]}_{x[1]}_{x[2]}" not in c["camp"]:
                kb = KB([[B(f"✅ انشر دلوقتي في {CP.CHANNEL}", callback_data=f"cp:go:{x[0]}:{x[1]}:{x[2]}")]])
    elif cmd == "/approve":
        if arg.strip() == "followup":
            c["cfg"]["followup"] = True
            CRM.audit(state, uid, "followup_on")
            out = "✅ رسايل المتابعة اشتغلت، للي وافقوا بس ومرة واحدة لكل واحد. توقفها بـ /pause."
        else:
            out = "بوست حملة: <code>/preview vip 1</code>\nرسايل المتابعة: <code>/approve followup</code>"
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
               + ("" if c["cfg"]["private"]["what"] else "\n\n⚠️ اللي بياخده المشترك في جروب واتساب لسه مش مكتوب، فالبوت بيقول «اسأل الإدارة». اكتبه: <code>/private 535 30 الوصف</code>")
               if on else "↩️ رجع للأدمن بس. الناس شايفة البوت زي الأول.")
    elif cmd == "/auto" and len(a) == 2 and a[0] == "replies" and a[1] in ("on", "off"):
        c["cfg"]["replies"] = a[1] == "on"
        CRM.audit(state, uid, "replies_" + a[1])
        out = "✅ الرد على أسئلة الاشتراك " + ("شغال." if a[1] == "on" else "مقفول. المشاكل لسه بتوصلك.")
    elif cmd == "/private":
        if len(a) >= 3 and a[0].isdigit() and a[1].isdigit() and int(a[0]) > 0 and 0 < int(a[1]) <= 400:
            c["cfg"]["private"] = {"price": int(a[0]), "days": int(a[1]), "what": " ".join(a[2:])[:200], "ok": True, "wa": True}
            CRM.audit(state, uid, "private_set", price=int(a[0]), days=int(a[1]))
        v = c["cfg"]["private"]
        out = (f"💚 <b>جروب واتساب الخاص</b>: {v['price']} ج لمدة {v['days']} يوم · {'✅ متأكد والبوت بيقوله للناس' if v['ok'] else '⚠️ لسه محدش أكده، والبوت مش بيقوله'}"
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
            out = ("الأحسن تسجل باسم العضو: <code>/vipadd أحمد 01012345678 535</code>\n\nأو من غير عضو:\n<code>/sale 535</code>\nوتقدر تزود <code>تجديد</code> أو رقم العضو أو <code>MR_D1_A</code>")
    elif cmd == "/refund":
        pid = a[0].lstrip("#").upper() if a else ""
        if pid.startswith("P"):
            sale = next((x for x in c["sales"] if x.get("id") == pid), None)
            out = "مش لاقي البيعة دي." if not sale else f"{pid} متسجل إنه رجع قبل كده. مش هيتنفذ مرتين." if sale.get("back") else ""
            if sale and len(a) == 2 and a[1].isdigit() and int(a[1]) != sale["price"]:
                out = "المبلغ ده مش قيمة البيعة كلها. الرجوع الجزئي في جروب واتساب قراره عندك: سجله في ملاحظاتك، والبوت مش هيغير حاجة لوحده."
                CRM.audit(state, uid, "refund_review", pid=pid, price=int(a[1]), why="partial")
            elif not out:
                out, kb = f"هسجل إن {pid} رجع كامل: <b>{sale['price']} ج</b>.\n\nدوس بس لو الفلوس رجعت فعلًا.", KB([[B("✅ رجعت كلها، سجل", callback_data=f"cp:rf:{pid}")]])
        elif pid and len(a) == 3 and a[1] == "days" and a[2].isdigit():
            out = RF.settle(state, pid, uid, int(a[2]))[1]
        elif pid and (len(a) == 1 or len(a) == 2 and a[1].isdigit()):
            plan = RF.plan_bot(state, pid)
            amount = int(a[1]) if len(a) == 2 else plan.get("price", 0)
            why = "" if plan.get("err") else plan["review"] if amount == plan["price"] else "partial"
            if plan.get("err"):
                out = plan["err"]
            elif not 0 < amount <= plan["price"]:
                out = f"المبلغ لازم يكون بين 1 و{plan['price']} ج."
            elif why:
                out = RF.hold(state, pid, amount, why, uid) or (
                    f"🔎 <b>محتاج قرارك</b> · #{pid}\nالمبلغ اللي رجع: {amount} ج من {plan['price']} ج" + ("" if why == "partial" else f"\nالسبب: {why}")
                    + f"\nمدته دلوقتي لحد: {plan['before'] or '—'}\n\nما غيرتش أي حاجة. اختار:\n• تسيب المدة زي ما هي (الزرار)\n• تشيل عدد أيام: <code>/refund {pid} days 10</code>")
                nonce = (RF.queue(state).get(pid) or {}).get("nonce")
                kb = KB([[B("سيب المدة زي ما هي", callback_data=f"cp:rk:{pid}" + (f":{nonce}" if nonce else ""))]])
            else:
                out = (f"↩️ <b>رجوع كامل</b> · #{pid} · {plan['price']} ج\n\nاللي هيحصل: " + RF._effect(plan).replace("اتشال", "هيتشال") + "\n\nدوس بس لو الفلوس رجعت فعلًا.")
                kb = KB([[B("✅ رجعت المبلغ الباقي، نفّذ", callback_data=f"cp:rf:{pid}" + (f":{plan['price']}" if plan["price"] != plan["original_price"] else ""))]])
        else:
            q = RF.queue(state)
            out = ("رجوع كامل: <code>/refund 12</code> · جزء من المبلغ: <code>/refund 12 100</code>\nجروب واتساب: <code>/viprefund V1</code> أو <code>/refund P3</code>"
                   + ("\n\n<b>مستني قرارك</b>\n" + "\n".join(f"• #{k}: {x['amount']} ج" for k, x in q.items()) if q else ""))
    elif cmd == "/views":
        x = CP.parse(a[:3]) if len(a) == 4 else None
        k = f"{x[0]}_{x[1]}_{x[2]}" if x else ""
        if k in c["camp"] and a[3].isdigit():
            c["camp"][k]["views"] = int(a[3])
            out = "✅ اتسجلت."
        else:
            out = "لبوست نزل فعلًا: <code>/views vip 1 a 1200</code>"
    elif cmd == "/campaign" and arg.strip() == "poll":
        mid = (c["camp"].get("VIP_1_A") or {}).get("poll")
        try:
            r = await bot.stop_poll(CP.CHANNEL, mid) if mid and "votes" not in c["camp"]["VIP_1_A"] else None
            if r:
                c["camp"]["VIP_1_A"]["votes"] = [[o.text, o.voter_count] for o in r.options]
        except TelegramError as e:
            log.warning("closing the poll failed: %s", type(e).__name__)
        votes = (c["camp"].get("VIP_1_A") or {}).get("votes")
        out = ("📊 <b>نتيجة التصويت</b> (اتقفل)\n\n" + "\n".join(f"{escape(t)}: {n}" for t, n in votes)) if votes else "مفيش تصويت نقدر نقفله."
    else:
        out = OPS.text(state, cmd, arg)
        out = CA.text(state, cmd, arg, bot_username) if out is None else out
    if out is None:
        return False
    if len(out) > 4000:
        out = out[:out.rfind("\n", 0, 3900)] + "\n… الباقي في /dashboard"
    await send(bot, cid, out, markup=kb or KB([]))
    return True


FLAGS = {f"/{k}_{w}": (k, w == "on") for k in ("pro_campaign", "vip_campaign", "followup", "promo") for w in ("on", "off")}
FLAG_AR = {"pro_campaign": "نشر حملة ميكا برو (بوست بوست، بزرار)", "vip_campaign": "نشر حملة جروب واتساب (بوست بوست، بزرار)", "followup": "رسالة متابعة واحدة للي وافق", "promo": "تذكيرات برو الأسبوعية في الجروبات والخاص"}


async def vip_admin(bot, state: dict, uid: int, cid: int, cmd: str, arg: str, bot_username: str) -> tuple[str, KB | None] | None:
    """Every record here is an admin saying what they saw. Unknown /vip… command → None."""
    a, ref = arg.split(), (arg.split() or [""])[0].upper()
    m = V.S(state)["mem"].get(ref)
    if cmd == "/vipcampaign":
        return CP.overview(state, "VIP"), None
    if cmd == "/vipnumber":
        good = PC.wallets(arg)
        if good:
            V.S(state)["number"] = good[0]
            CRM.audit(state, uid, "wa_number")
        return (("" if good or not arg else "⚠️ الرقم مش مظبوط، فما غيرتش حاجة.\n") + f"🟢 رقم واتساب الإدارة: <code>{'+' + PC.wa_number(state) if PC.wa_number(state) else 'مش متسجل'}</code>\nللتغيير: <code>/vipnumber 01xxxxxxxxx</code>"), None
    if cmd == "/viphelp":
        return V.HELP, None
    if cmd == "/viplinks":
        b = f"https://t.me/{bot_username}?start="
        return ("🔗 <b>اللينكات</b>\n\nاستخدم لينك البوت كل ما تقدر: بيسجل مين طلب واتساب ومنين.\n\n" + "\n\n".join(f"<b>{n}</b>\nالبوت: {b}{k}\nواتساب مباشر: {V.link(k, '', state) or 'سجل الرقم الأول: /vipnumber'}" for k, n in V.CODES.items())
                + "\n\n<i>واتساب المباشر مش بيتحسب عليه ضغطات، بيبان بس لما الرسالة توصلك.</i>"), None
    if cmd == "/vipask":
        code = W.ref_in(arg)
        got = V.asked(state, code, uid) if code else ""
        return (f"✅ اتسجل استفسار متأكد {got} ({V.CODES[V.S(state)['req'][got]['code']]}).\nلما يدفع: <code>/vipadd الاسم الرقم 535 #{got}</code>" if got else
                "الكود ده مش متسجل عندي." if code else "ابعت كود المتابعة أو رسالة العميل كلها: <code>/vipask AB2CD</code>"), None
    if cmd == "/vipadd":
        got, err = V.add(state, V.parse(arg), uid) if arg else ("", "")
        return (f"✅ اتسجل {V.card(state, got)}\n\nدخل الجروب؟ <code>/vipin {got}</code>" if got else (f"⚠️ {err}\n\n" if err else "") + "بعد ما تتأكد إن المبلغ وصل:\n<code>/vipadd أحمد 01012345678 535 #AB2CD</code>\nالكود والتاريخ والمصدر اختياري."), None
    if cmd == "/vipimport":
        rows = [V.parse(x) for x in arg.splitlines() if x.strip()]
        if not rows:
            return ("📥 <b>استيراد الأعضاء الحاليين</b>\n\nابعت الأمر وتحته سطر لكل عضو:\n<code>/vipimport\nأحمد, 01012345678, 31-12-2026, 535\nمنى, 01112345678, 5-12-2026, 4-1-2027</code>\n\n"
                    "تاريخ واحد = يوم الانتهاء. تاريخين = البداية والنهاية. المبلغ اختياري. هتشوف مراجعة قبل ما أي حاجة تتسجل."), None
        seen, bad, good = set(), [], []
        for i, x in enumerate(rows, 1):
            k = x["phone"] or x["name"]
            why = x["err"] or ("محتاج تاريخ الانتهاء" if not x["dates"] else "مكرر في الكشف" if k in seen else "موجود قبل كده" if V.find(state, x["name"], x["phone"]) else "")
            seen.add(k)
            bad.append(f"سطر {i}: {why}") if why else good.append(x)
        V.S(state)["draft"][str(uid)] = good
        t = V.today()
        return (f"📥 <b>مراجعة الكشف</b>\n\nهيتسجل: <b>{len(good)}</b> عضو · شغالين منهم: {sum(x['dates'][-1] >= t for x in good)}\nمن غير مبلغ: {sum(x['price'] is None for x in good)}\nمن غير رقم: {sum(not x['phone'] for x in good)}"
                + ("\n\n⚠️ مش هيتسجل:\n" + "\n".join(bad[:25]) if bad else "") + "\n\nالمبالغ المستوردة بتتحسب لوحدها، مش مع الإيراد المتأكد."), KB([[B(f"✅ سجل الـ {len(good)}", callback_data="cp:imp:yes"), B("❌ إلغاء", callback_data="cp:imp:no")]]) if good else None
    if cmd == "/vipcsv":
        CRM.audit(state, uid, "vip_export")
        await bot.send_document(cid, InputFile(V.export(state), filename=f"whatsapp_members_{V.today()}.csv"), caption="فيه أسماء وأرقام أعضاء، ما تبعتهوش لحد.")
        return "", None
    if cmd in ("/viprenew", "/vipin", "/vipout", "/viprefund", "/vipwho"):
        if not m:
            return f"مش لاقي العضو ده. اكتب كده: <code>{cmd} V1{' 535' if cmd == '/viprenew' else ''}</code>", None
        if cmd == "/viprenew":
            if len(a) != 2 or not a[1].isdigit() or not 0 < int(a[1]) <= 100000:
                return f"اكتب المبلغ اللي وصل: <code>/viprenew {ref} 535</code>", None
            end = V.renew(state, ref, int(a[1]), uid)
            return ("التجديد ده اتسجل من شوية، مش هسجله مرتين." if end == "dup" else f"✅ اتجدد {V.name_of(ref, m)} لحد {end}."), None
        if cmd == "/vipin":
            m["in"] = m.get("in") or CRM.utc()
        elif cmd == "/vipout":
            m["left"] = V.today()
        elif cmd == "/viprefund":
            x = RF.plan_wa(state, ref, int(a[1]) if len(a) == 2 and a[1].isdigit() else None)
            if x.get("err"):
                return x["err"], None
            return (f"↩️ {V.name_of(ref, m)} · الدفعة {x['i'] + 1}: <b>{x['price']} ج</b> (من {x['start']} لـ {x['end']})\n\nهتتلغي مدة الدفعة دي بس ({x['take']} يوم فاضلين)، وباقي مدده زي ما هي. "
                    "لو رجّعت جزء بس من المبلغ ما تدوسش، ده قرار عندك.\n\nدوس بس لو الفلوس رجعت كلها فعلًا."), KB([[B("✅ رجعت كلها، نفّذ", callback_data=f"cp:rv:{ref}:{x['i']}")]])
        if cmd != "/vipwho":
            CRM.audit(state, uid, cmd[1:], ref=ref)
        kb = KB([[B("🟢 افتح رسالة التجديد (إنت اللي تبعتها)", url=V.renewal_link(m))]]) if cmd == "/vipwho" and m["phone"] and V.last(m) else None
        return V.card(state, ref), kb
    out = V.text(state, cmd, arg)
    return (out, None) if out is not None else None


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
    t = now.strftime("%H:%M")
    if c.get("vipday") != today and "10:00" <= t < "22:00":
        c["vipday"] = today
        if note := V.alert(state):
            for a in owners:
                await send(bot, a, note, markup=KB([]))
    if c.get("radar") != today and c["cfg"]["report"] <= t < "23:45":
        c["radar"] = today                 # taken first: a restart can't send it twice
        CRM.snapshot(state)
        CRM.tidy(state)
        for a in owners:
            for part in OPS.daily(state):
                await send(bot, a, part, markup=KB([]))
