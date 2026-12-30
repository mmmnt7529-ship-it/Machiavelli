"""Personal features: profile, watchlist, comparison, glossary, personal daily summary,
big-move alerts, and one-tap alert buttons."""
import logging
from datetime import datetime
from html import escape

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

from .symbols import px
from .analysis import get_history, metrics, score, verdict
from .symbols import display
from .personal import day_changes, portfolio_text

log = logging.getLogger(__name__)

MAX_WATCH = 15
BIG_MOVE = 4.0  # % move during the day that triggers a heads-up for watched/held stocks

PROFILES = {
    "inv": ("📈 مستثمر طويل المدى", "هركز معاك على الأسهم القوية والاتجاه العام والتقييم."),
    "trd": ("⚡ مضارب", "هبعتلك رادار المضاربة كل يوم، وتنبيهات الحركة الكبيرة أول بأول."),
    "beg": ("🐣 لسه ببدأ", "هشرحلك كل مؤشر ببساطة، وهبعتلك نصيحة كل يوم علشان تتعلم خطوة خطوة."),
}


def user(state: dict, uid: int, name: str | None = None) -> dict:
    u = state["users"].setdefault(str(uid), {"name": "", "type": "", "watch": [],
                                             "joined": datetime.now().strftime("%Y-%m-%d")})
    if name:
        u["name"] = name.split()[0][:20]
    return u


def hello(u: dict) -> str:
    return f"يا {escape(u['name'])}" if u.get("name") else "يا صديقي"


# ---------- profile ----------

def profile_question(u: dict) -> tuple[str, InlineKeyboardMarkup]:
    text = (f"👋 أهلًا {hello(u)}! علشان أفيدك صح، قولي:\n\n"
            "<b>إنت بتتعامل مع البورصة إزاي؟</b>")
    kb = InlineKeyboardMarkup([[InlineKeyboardButton(title, callback_data=f"p:{k}")]
                               for k, (title, _) in PROFILES.items()])
    return text, kb


def profile_set(u: dict, kind: str) -> str:
    u["type"] = kind
    title, promise = PROFILES[kind]
    return (f"✅ تمام {hello(u)}، سجلتك: <b>{title}</b>\n{promise}\n\n"
            "💡 <b>جرب دول:</b>\n"
            "• دوس على أي سهم من القايمة وشوف تحليله ورسمه البياني\n"
            "• ⭐ تابع الأسهم اللي تهمك، وهبعتلك ملخصها كل يوم\n"
            "• 💼 سجل محفظتك: <code>اشتريت 100 COMI ب 85</code>\n"
            "• 🔔 تنبيه سعر: <code>نبهني COMI 90</code>\n"
            "• ⚖️ قارن سهمين: <code>قارن COMI و CIEB</code>\n\n"
            "كل الأوامر: /help")


# ---------- watchlist ----------

def toggle_watch(u: dict, sym: str, cap: int = MAX_WATCH, more: str = "") -> str:
    """cap/more come from pro.limit/pro.upsell (👑 ميكا برو has a bigger list)."""
    if sym in u["watch"]:
        u["watch"].remove(sym)
        return f"❌ شلت {sym} من المتابعة"
    if len(u["watch"]) >= cap:
        return f"⚠️ بتتابع {cap} سهم بالفعل" + more
    u["watch"].append(sym)
    return f"⭐ بقيت بتتابع {sym} — هيوصلك ملخصه كل يوم"


def watch_text(u: dict) -> str:
    if not u["watch"]:
        return ("⭐ <b>مش بتتابع أي سهم لسه.</b>\n\n"
                "افتح أي سهم من /stocks ودوس «⭐ تابع السهم»، أو اكتب: <code>تابع COMI</code>")
    from .market import last_changes
    ch = last_changes(u["watch"])
    lines = [f"⭐ <b>الأسهم اللي بتتابعها {hello(u)}:</b>", ""]
    for sym in u["watch"]:
        if sym in ch:
            p, pct = ch[sym]
            icon = "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"
            lines.append(f"{icon} <b>{sym}</b> {escape(display(sym))} · {px(p)} · {pct:+.2f}%")
        else:
            lines.append(f"⚪ <b>{sym}</b> — مفيش بيانات")
    lines += ["", "👇 دوس على السهم علشان تشوف تحليله"]
    return "\n".join(lines)


# ---------- stock card buttons ----------

def card_keyboard(sym: str, u: dict, m: dict | None, bot_username: str = "Machiavelli_Borsa_bot") -> InlineKeyboardMarkup:
    star = "❌ إلغاء المتابعة" if sym in u["watch"] else "⭐ تابع السهم"
    rows = [[InlineKeyboardButton(star, callback_data=f"w:{sym}"),
             InlineKeyboardButton("🔄 تحديث", callback_data=f"a:{sym}")],
            [InlineKeyboardButton("👀 خلّي ميكا يتابعه ويكلمني", callback_data=f"fo:add:{sym}")]]
    if m:  # one-tap alerts at meaningful levels
        lv = [("🔔 المقاومة", m["hi20"]), ("🔔 الدعم", m["lo20"]),
              ("🔔 +5%", m["last"] * 1.05), ("🔔 -5%", m["last"] * 0.95)]
        rows.append([InlineKeyboardButton(f"{t} {px(p)}", callback_data=f"al:{sym}:{p:.2f}") for t, p in lv[:2]])
        rows.append([InlineKeyboardButton(f"{t} {px(p)}", callback_data=f"al:{sym}:{p:.2f}") for t, p in lv[2:]])
    from urllib.parse import quote
    from .analysis import SECTORS
    rows.append([InlineKeyboardButton("📊 تحليل السهم بالسعر العادل", callback_data=f"fd:{sym}")])
    row = [InlineKeyboardButton("📰 أخبار السهم", callback_data=f"n:{sym}")]
    sec = next((i for i, (_, syms) in enumerate(SECTORS) if sym in syms), None)
    if sec is not None:
        row.append(InlineKeyboardButton("🏭 أسهم قطاعه", callback_data=f"s:{sec}"))
    rows.append(row)
    if bot_username:
        link = quote(f"https://t.me/{bot_username}?start=a_{sym}", safe="")
        msg = quote(f"شوف تحليل سهم {sym} على بوت ميكافيلي البورصة (مجاني)", safe="")
        rows.append([InlineKeyboardButton("📤 ابعت التحليل لصاحبك", url=f"https://t.me/share/url?url={link}&text={msg}")])
    rows.append([InlineKeyboardButton("❓ يعني إيه المؤشرات دي", callback_data="g"),
                 InlineKeyboardButton("📋 كل الأسهم", callback_data="m")])
    return InlineKeyboardMarkup(rows)


# ---------- compare ----------

def compare(a: str, b: str) -> str:
    rows = []
    for sym in (a, b):
        h = get_history(sym)
        if h is None:
            return f"⚠️ مش لاقي بيانات للسهم {escape(sym)}."
        m = metrics(h)
        sc, _, _ = score(m)
        rows.append((sym, m, sc))
    (s1, m1, c1), (s2, m2, c2) = rows

    def line(label, f1, f2, better=None):
        mark1 = mark2 = ""
        if better is not None:
            mark1, mark2 = ("🏆", "") if better else ("", "🏆")
        return f"{label}\n   {s1}: {f1} {mark1}\n   {s2}: {f2} {mark2}"

    out = [f"⚖️ <b>مقارنة {escape(display(s1))} و {escape(display(s2))}</b>", "",
           line("💯 التقييم", f"{c1}/100 {verdict(c1)}", f"{c2}/100 {verdict(c2)}", c1 >= c2),
           line("📅 النهارده", f"{m1['chg']:+.2f}%", f"{m2['chg']:+.2f}%", m1["chg"] >= m2["chg"]),
           line("📆 شهر", f"{m1['r20']:+.1f}%", f"{m2['r20']:+.1f}%", m1["r20"] >= m2["r20"]),
           line("⚡ RSI", f"{m1['rsi']:.0f}", f"{m2['rsi']:.0f}"),
           line("💰 السيولة اليومية", f"{m1['traded_m']:,.1f} مليون", f"{m2['traded_m']:,.1f} مليون",
                m1["traded_m"] >= m2["traded_m"]),
           line("📏 البعد عن أعلى سنة", f"{(m1['last'] / m1['hi52'] - 1) * 100:+.1f}%",
                f"{(m2['last'] / m2['hi52'] - 1) * 100:+.1f}%"),
           "", f"🏁 <b>الأقوى فنيًا دلوقتي: {s1 if c1 >= c2 else s2}</b>",
           "<i>مقارنة فنية آلية، مش توصية.</i>"]
    return "\n".join(out)


# ---------- glossary ----------

GLOSSARY = (
    "📚 <b>شرح المؤشرات ببساطة:</b>\n\n"
    "💯 <b>التقييم من 100:</b> مجموع كل المؤشرات تحت. فوق 57 إيجابي، تحت 44 سلبي.\n\n"
    "📊 <b>المتوسط المتحرك (20 / 50 / 200):</b> متوسط سعر السهم في آخر 20 أو 50 أو 200 يوم. "
    "لو السعر فوقه يبقى الاتجاه صاعد.\n\n"
    "⚡ <b>RSI:</b> مقياس من 0 لـ 100 لقوة الشرا. فوق 70 = السهم اتشرى كتير وممكن يصحح. "
    "تحت 30 = اتباع كتير وممكن يرتد.\n\n"
    "📈 <b>MACD:</b> بيقيس اتجاه الزخم. إيجابي = القوة مع الصعود. التقاطع الجديد إشارة تغيير.\n\n"
    "🎈 <b>بولنجر:</b> حدود طبيعية لحركة السعر. لو طلع برّه الحد العلوي يبقى ممتد زيادة.\n\n"
    "🧱 <b>الدعم:</b> سعر السهم بيلاقي عنده شرا وبيرتد منه. 🎯 <b>المقاومة:</b> سعر بيلاقي عنده بيع.\n\n"
    "🛑 <b>وقف الخسارة:</b> السعر اللي تخرج عنده علشان تحمي فلوسك لو التوقع غلط.\n\n"
    "⚖️ <b>عائد/مخاطرة 1:2:</b> يعني ممكن تكسب ضعف اللي ممكن تخسره.\n\n"
    "📦 <b>الحجم ×2:</b> اتداول النهارده ضعف المعتاد، يعني فيه اهتمام غير عادي."
)


# ---------- personal daily summary & big moves ----------

def personal_summary(state: dict, uid: int, ch: dict) -> str | None:
    u = state["users"].get(str(uid))
    if not u:
        return None
    parts = [f"🌙 <b>ملخصك الشخصي {hello(u)}</b>"]
    pf = portfolio_text(state, uid)
    if pf:
        parts += ["", pf]
    if u["watch"]:
        movers = sorted(((s, ch[s]) for s in u["watch"] if s in ch), key=lambda kv: -abs(kv[1][1]))
        if movers:
            parts += ["", "⭐ <b>أسهمك المتابعة النهارده:</b>"]
            for s, (p, pct) in movers:
                icon = "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"
                parts.append(f"{icon} {s} {px(p)} ({pct:+.2f}%)")
            best = movers[0]
            parts.append(f"\n🔎 أكتر سهم اتحرك: <b>{best[0]}</b> {best[1][1]:+.2f}%")
    alerts = [a for a in state["alerts"] if a["uid"] == uid]
    if alerts:
        near = []
        for a in alerts:
            if a["sym"] in ch:
                gap = (a["price"] / ch[a["sym"]][0] - 1) * 100
                near.append(f"🔔 {a['sym']} باقيله {gap:+.1f}% ويوصل {a['price']:,.2f}")
        if near:
            parts += ["", "<b>تنبيهاتك:</b>"] + near
    if u.get("type") == "beg":
        from .engage import TIPS
        parts += ["", TIPS[datetime.now().toordinal() % len(TIPS)]]
    return "\n".join(parts) if len(parts) > 1 else None


def personal_symbols(state: dict) -> list[str]:
    syms = set()
    for u in state["users"].values():
        syms.update(u["watch"])
    for pf in state["pf"].values():
        syms.update(pf)
    syms.update(a["sym"] for a in state["alerts"])
    return sorted(syms)


def big_moves(state: dict, ch: dict, today: str) -> list[tuple[int, str]]:
    """Heads-up when a watched/held stock moves more than BIG_MOVE% today (once per stock per day).
    Each move is double-checked (once per stock per run) before anyone is told."""
    from .personal import confirm_move
    from . import pro
    from .follow import follows
    seen: dict = {}

    def confirm(sym, p, pct):
        if sym not in seen:
            seen[sym] = confirm_move(sym, p, pct)
        return seen[sym]

    if state["moved"].get("date") != today:
        state["moved"] = {"date": today, "keys": []}
    out = []
    for uid_s, u in state["users"].items():
        held = set(state["pf"].get(uid_s, {}))
        for sym in set(u["watch"]) | held:
            if sym not in ch or follows(state, uid_s, sym):      # 👀 «ميكا بيتابعك» tells them, once
                continue
            p, pct = ch[sym]
            key = f"{uid_s}:{sym}"
            if abs(pct) >= pro.move_threshold(state, uid_s) and key not in state["moved"]["keys"] and confirm(sym, p, pct):
                state["moved"]["keys"].append(key)
                why = "في محفظتك" if sym in held else "بتتابعه"
                icon = "🚀" if pct > 0 else "⚠️"
                out.append((int(uid_s), f"{icon} <b>{escape(display(sym))} ({sym})</b> بيتحرك جامد النهارده "
                                        f"<b>{pct:+.2f}%</b> ← {px(p)}\n(السهم ده {why})"))
    return out


HELP = (
    "♟️ <b>كل اللي أقدر أعمله:</b>\n\n"
    "📊 /report تقرير السوق (50 سهم + المضاربة)\n"
    "🎲 /mudarba رادار المضاربة\n"
    "📋 /stocks كل الأسهم بالقطاع (بالأزرار)\n"
    "🔍 <code>تحليل COMI</code> تحليل كامل + رسم بياني\n"
    "⚖️ <code>قارن COMI و CIEB</code> مقارنة سهمين\n\n"
    "⭐ /watch أسهمك المتابعة · <code>تابع COMI</code>\n"
    "💼 /portfolio محفظتك · <code>اشتريت 100 COMI ب 85</code> · <code>بعت COMI</code>\n"
    "📊 <code>/fund ETEL</code> أو «أساسيات جهينة»: الأرباح والتوزيعات والمكرر ونطاق سعر عادل تقديري (مش توصية) · <code>/fair</code> قايمة أكبر 180 سهم\n"
    "👑 /pro ميكا برو: حدود أكبر، تحليل عميق <code>/deep COMI</code>، الدهب والكريبتو وأسهم أمريكا /world\n"
    "🟡 /dahab مكتب الدهب: السعر والجرام بالجنيه + دخول سريع بوقف وأهداف (أو اكتب «دهب»)\n"
    "👀 <code>خليك متابع فوري وجهينة</code> أو <code>فكرني بفوري بكرة قبل الجلسة</code>: ميكا يفتكر ويكلمك هو (/mika)\n"
    "🔔 /alerts تنبيهاتك · <code>نبهني COMI 90</code>\n"
    "🧮 الحاسبة: <code>اشتريت 100 ب 10 و 50 ب 8</code> · <code>من 10 ل 12 كام في المية</code> · <code>20 لو نزل 7%</code>\n\n"
    "👤 /profile غيّر نوعك (مستثمر / مضارب / مبتدئ)\n"
    "📚 /learn شرح المؤشرات\n"
    "📧 /email استلم التقرير على الإيميل\n"
    "🛑 /stop إلغاء الاشتراك"
)


# ---------- admin insights (aggregated, no per-user data) ----------

def insights(state: dict) -> str:
    from collections import Counter
    users = state["users"]
    today = datetime.now().strftime("%Y-%m-%d")
    week_ago = datetime.now().toordinal() - 7
    new_today = sum(1 for u in users.values() if u.get("joined") == today)
    new_week = sum(1 for u in users.values()
                   if u.get("joined") and datetime.strptime(u["joined"], "%Y-%m-%d").toordinal() >= week_ago)
    types = Counter(u.get("type") or "?" for u in users.values())
    held = Counter(sym for pf in state["pf"].values() for sym in pf)
    watched = Counter(sym for u in users.values() for sym in u["watch"])
    alerted = Counter(a["sym"] for a in state["alerts"])
    looked = Counter(state.get("hits", {}))

    def top(c: Counter, n: int = 7) -> str:
        return " · ".join(f"{s} ({k})" for s, k in c.most_common(n)) or "—"

    return "\n".join([
        "📊 <b>لوحة الأدمن — إحصائيات المشتركين</b>",
        "",
        f"👥 المشتركين: <b>{len(state['subscribers'])}</b> · مسجلين: {len(users)}",
        f"🆕 جداد النهارده: {new_today} · آخر 7 أيام: {new_week}",
        f"📢 جروبات وقنوات: {len(state['channels'])}",
        "",
        "<b>نوع المشتركين:</b>",
        f"📈 مستثمرين: {types.get('inv', 0)} · ⚡ مضاربين: {types.get('trd', 0)} · "
        f"🐣 مبتدئين: {types.get('beg', 0)} · ❔ ما اختاروش: {types.get('?', 0)}",
        "",
        f"💼 عندهم محفظة: {sum(1 for pf in state['pf'].values() if pf)} · "
        f"⭐ بيتابعوا أسهم: {sum(1 for u in users.values() if u['watch'])} · "
        f"🔔 تنبيهات شغالة: {len(state['alerts'])}",
        f"📧 وافقوا على الإيميل: {len(state.get('mail', {}).get('list', {}))}",
        "",
        f"💼 <b>أكتر أسهم في محافظ الناس:</b>\n{top(held)}",
        f"⭐ <b>أكتر أسهم متابعة:</b>\n{top(watched)}",
        f"🔔 <b>أكتر أسهم عليها تنبيهات:</b>\n{top(alerted)}",
        f"🔍 <b>أكتر أسهم اتطلب تحليلها:</b>\n{top(looked)}",
        "",
        "<i>الأرقام بعدد الأشخاص. مفيش بيانات شخصية لأي مشترك.</i>",
    ])
