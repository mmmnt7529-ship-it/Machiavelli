"""One-stock technical read with a verdict, plus button menus for browsing stocks."""
import logging
from html import escape

import yfinance as yf
from telegram import InlineKeyboardButton, InlineKeyboardMarkup

from .market import ALL_NAMES, SPEC_EXTRA, WATCHLIST

log = logging.getLogger(__name__)

SECTORS = [
    ("🏦 البنوك والمالية", ["COMI", "CIEB", "ADIB", "SAUD", "HRHO", "BTFH", "EFIH", "FWRY", "CCAP", "RAYA"]),
    ("🏗 العقارات", ["TMGH", "PHDC", "EMFD", "OCDI", "MASR", "HELI", "ORHD", "ZMID"]),
    ("🏭 الصناعة والمواد", ["SWDY", "ORAS", "EAST", "ABUK", "MFPC", "EGAL", "AMOC", "SKPC", "EGCH",
                          "SCEM", "ARCC", "ELEC", "ENGC", "IRON", "ATQA", "ISMQ", "MTIE"]),
    ("🛒 الاتصالات والاستهلاك والصحة", ["ETEL", "JUFO", "EFID", "OLFI", "POUL", "ORWE", "DSCW", "CLHO",
                                       "ISPH", "PHAR", "NIPH", "GBCO", "ALCN", "CIRA", "EGTS"]),
    ("🎲 أسهم المضاربة", list(SPEC_EXTRA)),
]


def _rsi(close, n: int = 14) -> float:
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    down = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    rs = up.iloc[-1] / down.iloc[-1] if down.iloc[-1] else float("inf")
    return 100 - 100 / (1 + rs)


def analyze_stock(sym: str, hist=None) -> str:
    """HTML analysis card for one stock. `hist` (OHLCV DataFrame) can be injected for tests."""
    sym = sym.upper()
    name = ALL_NAMES.get(sym, sym)
    if hist is None:
        try:
            hist = yf.Ticker(f"{sym}.CA").history(period="6mo", auto_adjust=False)
        except Exception:
            log.exception("history fetch failed for %s", sym)
            hist = None
    if hist is None or hist.empty or len(hist["Close"].dropna()) < 30:
        return f"⚠️ مش لاقي بيانات كفاية للسهم {escape(sym)}. اتأكد من الكود (زي COMI أو TMGH)."

    c, v = hist["Close"].dropna(), hist["Volume"].fillna(0)
    last, prev = float(c.iloc[-1]), float(c.iloc[-2])
    chg = (last / prev - 1) * 100
    r5 = (last / float(c.iloc[-6]) - 1) * 100
    r20 = (last / float(c.iloc[-21]) - 1) * 100
    sma20, sma50 = float(c.iloc[-20:].mean()), float(c.iloc[-50:].mean())
    rsi = _rsi(c)
    hi20, lo20 = float(c.iloc[-20:].max()), float(c.iloc[-20:].min())
    vbase = float(v.iloc[-21:-1].mean())
    vratio = float(v.iloc[-1]) / vbase if vbase else 0.0

    score, plus, minus = 0, [], []
    if last > sma20:
        score += 1; plus.append("السعر فوق متوسط 20 يوم")
    else:
        score -= 1; minus.append("السعر تحت متوسط 20 يوم")
    if sma20 > sma50:
        score += 1; plus.append("الاتجاه القصير أقوى من المتوسط (20 فوق 50)")
    else:
        score -= 1; minus.append("الاتجاه العام ضعيف (20 تحت 50)")
    if 50 <= rsi <= 70:
        score += 1; plus.append(f"زخم إيجابي (RSI {rsi:.0f})")
    elif rsi > 75:
        score -= 1; minus.append(f"تشبع شرائي (RSI {rsi:.0f}) — احتمال تصحيح")
    elif rsi < 30:
        plus.append(f"تشبع بيعي (RSI {rsi:.0f}) — ممكن ارتداد")
    else:
        minus.append(f"زخم ضعيف (RSI {rsi:.0f})")
    if vratio >= 1.5:
        if chg > 0:
            score += 1; plus.append(f"حجم تداول عالي مع صعود (×{vratio:.1f})")
        else:
            score -= 1; minus.append(f"حجم تداول عالي مع هبوط (×{vratio:.1f})")
    if r20 > 5:
        score += 1; plus.append(f"كسبان {r20:+.1f}% في شهر")
    elif r20 < -5:
        score -= 1; minus.append(f"خسران {r20:.1f}% في شهر")

    if score >= 3:
        verdict = "🟢 إيجابي — الاتجاه صاعد"
    elif score <= -2:
        verdict = "🔴 سلبي — الأفضل الانتظار"
    else:
        verdict = "🟡 محايد — مراقبة لحد ما يأكد اتجاه"
    stop = lo20 * 0.98

    icon = "🟢" if chg > 0 else "🔴" if chg < 0 else "⚪"
    lines = [
        f"♟️ <b>{escape(name)} ({sym})</b>",
        f"🗓 {c.index[-1]:%Y-%m-%d}",
        "",
        f"💵 السعر: <b>{last:,.2f}</b> ج.م  {icon} {chg:+.2f}%",
        f"📅 أسبوع: {r5:+.1f}%  ·  شهر: {r20:+.1f}%",
        f"📦 الحجم: ×{vratio:.1f} من المتوسط",
        "",
        f"🧱 دعم: {lo20:,.2f}   🎯 مقاومة: {hi20:,.2f}",
        f"🛑 وقف خسارة مقترح: {stop:,.2f}",
        "",
        f"⚖️ <b>التقييم الفني: {verdict}</b>",
    ]
    lines += [f"✅ {p}" for p in plus] + [f"⚠️ {m}" for m in minus]
    lines += ["", "<i>قراءة فنية آلية من بيانات يومية، مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines)


# ---------- keyboards ----------

def _grid(buttons: list, per_row: int = 3) -> list[list]:
    return [buttons[i:i + per_row] for i in range(0, len(buttons), per_row)]


def stock_button(sym: str, private: bool, bot_username: str) -> InlineKeyboardButton:
    """In private chats use instant callbacks; in groups/channels a deep link to the bot."""
    label = f"{sym} · {ALL_NAMES.get(sym, sym)}"[:30]
    if private:
        return InlineKeyboardButton(label, callback_data=f"a:{sym}")
    return InlineKeyboardButton(label, url=f"https://t.me/{bot_username}?start=a_{sym}")


def menu_keyboard(private: bool, bot_username: str) -> InlineKeyboardMarkup:
    if not private:
        return InlineKeyboardMarkup([[InlineKeyboardButton("📋 حلل أي سهم", url=f"https://t.me/{bot_username}?start=menu")]])
    rows = [[InlineKeyboardButton(title, callback_data=f"s:{i}")] for i, (title, _) in enumerate(SECTORS)]
    rows.append([InlineKeyboardButton("🎲 رادار المضاربة", callback_data="spec"),
                 InlineKeyboardButton("📊 تقرير النهارده", callback_data="report")])
    return InlineKeyboardMarkup(rows)


def sector_keyboard(i: int) -> InlineKeyboardMarkup:
    _, syms = SECTORS[i]
    rows = _grid([InlineKeyboardButton(f"{s} · {ALL_NAMES.get(s, s)}"[:30], callback_data=f"a:{s}") for s in syms], 2)
    rows.append([InlineKeyboardButton("⬅️ رجوع للقطاعات", callback_data="m")])
    return InlineKeyboardMarkup(rows)


def stock_keyboard(sym: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("🔄 تحديث", callback_data=f"a:{sym}"),
                                  InlineKeyboardButton("📋 كل الأسهم", callback_data="m")]])


def symbols_keyboard(syms: list[str], private: bool, bot_username: str) -> InlineKeyboardMarkup:
    rows = _grid([stock_button(s, private, bot_username) for s in syms], 2)
    if private:
        rows.append([InlineKeyboardButton("📋 كل الأسهم بالقطاع", callback_data="m")])
    else:
        rows.append([InlineKeyboardButton("📋 حلل أي سهم", url=f"https://t.me/{bot_username}?start=menu")])
    return InlineKeyboardMarkup(rows)


MENU_TEXT = "📋 <b>اختار القطاع، وبعدين دوس على السهم علشان تشوف تحليله:</b>"
