"""One-stock technical read with a verdict, plus button menus for browsing stocks."""
import logging
from html import escape
from urllib.parse import urlencode

import yfinance as yf
from telegram import InlineKeyboardButton, InlineKeyboardMarkup

from .symbols import px
from .market import SPEC_EXTRA, WATCHLIST
from .symbols import display

log = logging.getLogger(__name__)

SECTORS = [
    ("🏦 البنوك", ["COMI", "CIEB", "ADIB", "SAUD", "QNBE", "HDBK", "FAIT", "EXPA", "SAIB", "CANA", "UBEE", "EGBE"]),
    ("💳 الخدمات المالية", ["HRHO", "BTFH", "EFIH", "FWRY", "CCAP", "CICH", "OFH", "EKHO", "VALU", "CNFN", "PRMH",
                          "AIH", "ASPI", "BINV", "RAYA", "OIH", "ACAMD", "AFDI"]),
    ("🏗 العقارات", ["TMGH", "PHDC", "EMFD", "OCDI", "MASR", "HELI", "ORHD", "ZMID", "PRDC", "UNIT", "ELKA", "ELSH",
                   "EHDR", "AMER", "RREI", "ARAB", "PORT", "UTOP", "CAED", "EIUD"]),
    ("🏨 السياحة والإعلام", ["EGTS", "MHOT", "SDTI", "MPRC", "EGSA"]),
    ("🧱 الأسمنت والحديد والبناء", ["ESRS", "IRON", "ATQA", "ISMQ", "SCEM", "ARCC", "MCQE", "SUCE", "SVCE", "MBSC",
                                  "ORAS", "NCCW", "UEGC", "GGCC", "ECAP", "CERA", "PRCL", "LCSW", "ASCM"]),
    ("🧪 الأسمدة والكيماويات والطاقة", ["ABUK", "MFPC", "SKPC", "AMOC", "EGCH", "KZPC", "EFIC", "SMFR", "MICH",
                                       "EGAL", "TAQA", "EGAS", "MOIL"]),
    ("⚙️ الصناعة والهندسة", ["SWDY", "ELEC", "ENGC", "IEEC", "MTIE", "GBCO", "UNIP", "RAKT", "AIDC", "KRDI"]),
    ("🛒 الأغذية والسلع", ["EAST", "JUFO", "EFID", "OLFI", "DOMT", "POUL", "EPCO", "MPCO", "ISMA", "SUGR", "ADPC",
                         "IFAP", "INFI", "AJWA", "MOSC", "ELNA", "ACGC"]),
    ("💊 الصحة والأدوية", ["CLHO", "ISPH", "PHAR", "NIPH", "BIOC", "MIPH", "OCPH", "RMDA", "ADCI", "AXPH", "MCRO",
                         "AMES", "SPMD"]),
    ("📡 الاتصالات والخدمات والنسيج", ["ETEL", "RACC", "ALCN", "CSAG", "ETRS", "CIRA", "ORWE", "DSCW", "KABO", "SPIN",
                                     "ODIN", "DEIN"]),
    ("🎲 أسهم المضاربة", list(SPEC_EXTRA)),
]



def get_history(sym: str):
    """~1 year of daily OHLCV for an EGX symbol, or None."""
    try:
        h = yf.Ticker(f"{sym.upper()}.CA").history(period="1y", auto_adjust=False)
        if h is None or len(h["Close"].dropna()) < 30:
            return None
        from .market import patch_today
        return patch_today(h, sym)  # today's bar from TradingView, only if it agrees with Yahoo
    except Exception:
        log.exception("history fetch failed for %s", sym)
        return None


def _rsi(close, n: int = 14) -> float:
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    down = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return float(100 - 100 / (1 + up.iloc[-1] / down.iloc[-1])) if down.iloc[-1] else 100.0


def metrics(hist) -> dict:
    """All the numbers behind the analysis card and the score."""
    c = hist["Close"].dropna()
    h = hist["High"].reindex(c.index).fillna(c) if "High" in hist else c
    l = hist["Low"].reindex(c.index).fillna(c) if "Low" in hist else c
    v = hist["Volume"].reindex(c.index).fillna(0)
    last, prev = float(c.iloc[-1]), float(c.iloc[-2])
    n = len(c)
    tr = (h - l).combine((h - c.shift()).abs(), max).combine((l - c.shift()).abs(), max)
    ema12, ema26 = c.ewm(span=12, adjust=False).mean(), c.ewm(span=26, adjust=False).mean()
    macd = ema12 - ema26
    sig = macd.ewm(span=9, adjust=False).mean()
    sma20 = c.rolling(20).mean()
    std20 = c.rolling(20).std()
    vbase = float(v.iloc[-21:-1].mean())
    return {
        "last": last, "date": c.index[-1].strftime("%Y-%m-%d"),
        "chg": (last / prev - 1) * 100,
        "r5": (last / float(c.iloc[-6]) - 1) * 100,
        "r20": (last / float(c.iloc[-21]) - 1) * 100,
        "r60": (last / float(c.iloc[-61]) - 1) * 100 if n > 61 else None,
        "sma20": float(sma20.iloc[-1]), "sma50": float(c.iloc[-50:].mean()),
        "sma200": float(c.iloc[-200:].mean()) if n >= 200 else None,
        "rsi": _rsi(c),
        "macd": float(macd.iloc[-1]), "macd_sig": float(sig.iloc[-1]),
        "macd_cross": (macd.iloc[-1] > sig.iloc[-1]) != (macd.iloc[-2] > sig.iloc[-2]),
        "bb_up": float(sma20.iloc[-1] + 2 * std20.iloc[-1]), "bb_low": float(sma20.iloc[-1] - 2 * std20.iloc[-1]),
        "atr": float(tr.iloc[-14:].mean()),
        "hi20": float(h.iloc[-20:].max()), "lo20": float(l.iloc[-20:].min()),
        "hi52": float(h.max()), "lo52": float(l.min()),
        "vratio": float(v.iloc[-1]) / vbase if vbase else 0.0,
        "traded_m": float((v.iloc[-20:] * c.iloc[-20:]).mean()) / 1e6,
    }


def score(m: dict) -> tuple[int, list[str], list[str]]:
    """0–100 technical score with reasons for and against."""
    pts, plus, minus = 50, [], []

    def add(n, good, text):
        nonlocal pts
        pts += n
        (plus if good else minus).append(text)

    last = m["last"]
    add(8, True, "السعر فوق متوسط 20 يوم") if last > m["sma20"] else add(-8, False, "السعر تحت متوسط 20 يوم")
    add(8, True, "متوسط 20 فوق متوسط 50 (اتجاه قصير صاعد)") if m["sma20"] > m["sma50"] else add(-8, False, "متوسط 20 تحت متوسط 50 (اتجاه قصير هابط)")
    if m["sma200"]:
        add(8, True, "فوق متوسط 200 يوم (اتجاه طويل صاعد)") if last > m["sma200"] else add(-8, False, "تحت متوسط 200 يوم (اتجاه طويل هابط)")
    rsi = m["rsi"]
    if rsi > 75:
        add(-8, False, f"تشبع شرائي RSI {rsi:.0f} — احتمال تصحيح")
    elif rsi >= 55:
        add(6, True, f"زخم قوي RSI {rsi:.0f}")
    elif rsi < 30:
        add(4, True, f"تشبع بيعي RSI {rsi:.0f} — ممكن ارتداد")
    elif rsi < 45:
        add(-5, False, f"زخم ضعيف RSI {rsi:.0f}")
    if m["macd"] > m["macd_sig"]:
        add(7, True, "MACD إيجابي" + (" — تقاطع صاعد جديد 🔔" if m["macd_cross"] else ""))
    else:
        add(-7, False, "MACD سلبي" + (" — تقاطع هابط جديد 🔔" if m["macd_cross"] else ""))
    if last > m["bb_up"]:
        add(-4, False, "السعر فوق حد بولنجر العلوي (ممتد)")
    elif last < m["bb_low"]:
        add(3, True, "السعر تحت حد بولنجر السفلي (رخيص فنيًا)")
    if m["vratio"] >= 1.5:
        add(6, True, f"حجم عالي ×{m['vratio']:.1f} مع صعود") if m["chg"] > 0 else add(-6, False, f"حجم عالي ×{m['vratio']:.1f} مع هبوط")
    if m["r20"] > 5:
        add(5, True, f"كسبان {m['r20']:+.1f}% في شهر")
    elif m["r20"] < -5:
        add(-5, False, f"خسران {m['r20']:.1f}% في شهر")
    if m["traded_m"] < 2:
        add(-6, False, f"سيولة ضعيفة (متوسط {m['traded_m']:.1f} مليون ج يوميًا)")
    return max(0, min(100, round(pts))), plus, minus


def verdict(sc: int) -> str:
    if sc >= 70:
        return "🟢🟢 إيجابي قوي"
    if sc >= 57:
        return "🟢 إيجابي"
    if sc >= 44:
        return "🟡 محايد — استنى تأكيد"
    if sc >= 30:
        return "🔴 سلبي"
    return "🔴🔴 سلبي قوي — الاتجاه هابط"


def _bar(sc: int) -> str:
    full = round(sc / 10)
    return "█" * full + "░" * (10 - full)


def trade_plan(m: dict) -> tuple[float, float, float]:
    """(stop, target 1, target 2) shown on the card, from ATR and the 20-day low."""
    last, atr = m["last"], m["atr"]
    stop = max(last - 2 * atr, m["lo20"] * 0.98) if m["lo20"] < last else last - 2 * atr
    return stop, last + 1.5 * atr, last + 3 * atr


def analyze_stock(sym: str, hist=None) -> str:
    """HTML analysis card for one stock. `hist` (OHLCV DataFrame) can be injected for tests."""
    sym = sym.upper()
    name = display(sym)
    if hist is None:
        hist = get_history(sym)
    if hist is None or len(hist["Close"].dropna()) < 30:
        return f"⚠️ مش لاقي بيانات كفاية للسهم {escape(sym)}. اتأكد من الكود (زي COMI أو TMGH)."
    m = metrics(hist)
    sc, plus, minus = score(m)
    last = m["last"]
    stop, t1, t2 = trade_plan(m)
    rr = (t2 - last) / (last - stop) if last > stop else 0
    icon = "🟢" if m["chg"] > 0 else "🔴" if m["chg"] < 0 else "⚪"
    from datetime import datetime
    from zoneinfo import ZoneInfo
    now = datetime.now(ZoneInfo("Africa/Cairo"))
    hm = now.strftime("%H:%M")
    is_today = m["date"] == now.strftime("%Y-%m-%d")
    live = is_today and "10:00" <= hm < "14:30" and not getattr(hist, "attrs", {}).get("stale")
    if live:
        when = f"⚡ لايف · الساعة {hm} (متأخر ~15 دقيقة)"
        part = min(max((now.hour * 60 + now.minute - 600) / 270, 0.1), 1.0)  # share of the session gone
        pace = m["vratio"] / part
        vol = (f"📦 الحجم لحد دلوقتي: ×{pace:.1f} من معدل نفس الوقت"
               + (" 🔥" if pace >= 1.5 else "") + f" · السيولة المعتادة: {m['traded_m']:,.1f} مليون ج/يوم")
    else:
        when = f"🗓 إقفال {m['date']}"
        vol = f"📦 الحجم: ×{m['vratio']:.1f} من المعتاد · السيولة: {m['traded_m']:,.1f} مليون ج/يوم"
    r60 = f" · 3 شهور: {m['r60']:+.1f}%" if m["r60"] is not None else ""
    lines = [
        f"♟️ <b>{escape(name)} ({sym})</b>",
        when,
        "",
        f"💵 <b>{px(last)}</b> ج.م  {icon} {m['chg']:+.2f}%",
        f"📅 أسبوع: {m['r5']:+.1f}% · شهر: {m['r20']:+.1f}%{r60}",
        f"📏 أعلى/أقل سنة: {px(m['hi52'])} / {px(m['lo52'])}",
        vol,
        "",
        f"⚖️ <b>التقييم: {verdict(sc)}</b>",
        f"<code>{_bar(sc)}</code> <b>{sc}/100</b>",
        "",
        "🎯 <b>خطة فنية:</b>" if sc >= 44 else "🎯 <b>لو حصل ارتداد:</b>",
        f"🧱 دعم: {px(m['lo20'])}  ·  مقاومة: {px(m['hi20'])}",
        f"🎯 هدف 1: {px(t1)}  ·  هدف 2: {px(t2)}",
        f"🛑 وقف خسارة: {px(stop)}  ·  عائد/مخاطرة: 1:{rr:.1f}",
        "",
        "📊 <b>المؤشرات:</b>",
        f"RSI {m['rsi']:.0f} · متوسط20 {px(m['sma20'])} · متوسط50 {px(m['sma50'])}"
        + (f" · متوسط200 {px(m['sma200'])}" if m["sma200"] else ""),
        "",
    ]
    lines += [f"✅ {p}" for p in plus] + [f"⚠️ {x}" for x in minus]
    if getattr(hist, "attrs", {}).get("stale"):
        lines[0:0] = [f"⚠️ <b>ما قدرتش أأكد سعر النهارده.</b> الأرقام دي على آخر إقفال متاح ({m['date']}).", ""]
    lines += ["", "<i>قراءة فنية آلية من بيانات يومية، مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines)


def chart_png(sym: str, hist) -> bytes | None:
    """Dark price chart: 6 months close + SMA20/50 + support/resistance + volume."""
    try:
        import io
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        d = hist.dropna(subset=["Close"]).iloc[-130:]
        c, v = d["Close"], d["Volume"].fillna(0)
        full = hist["Close"].dropna()
        s20, s50 = full.rolling(20).mean().reindex(d.index), full.rolling(50).mean().reindex(d.index)
        lo, hi = float(d["Low"].iloc[-20:].min()), float(d["High"].iloc[-20:].max())
        fig, (ax, axv) = plt.subplots(2, 1, figsize=(8, 4.6), dpi=130, sharex=True,
                                      gridspec_kw={"height_ratios": [3.2, 1]}, facecolor="#0b0f14")
        for a in (ax, axv):
            a.set_facecolor("#0b0f14")
            a.tick_params(colors="#9aa4ae", labelsize=8)
            for sp in a.spines.values():
                sp.set_color("#22303c")
            a.grid(color="#16202a", linewidth=0.6)
        up = c.iloc[-1] >= c.iloc[0]
        ax.plot(c.index, c, color="#22c55e" if up else "#ef4444", linewidth=1.8, label="Price")
        ax.fill_between(c.index, c, c.min() * 0.98, color="#22c55e" if up else "#ef4444", alpha=0.08)
        ax.plot(s20.index, s20, color="#f5c542", linewidth=1, label="SMA20")
        ax.plot(s50.index, s50, color="#60a5fa", linewidth=1, label="SMA50")
        ax.axhline(lo, color="#22c55e", linestyle="--", linewidth=0.8, alpha=0.7)
        ax.axhline(hi, color="#ef4444", linestyle="--", linewidth=0.8, alpha=0.7)
        ax.text(c.index[0], lo, f" support {lo:,.2f}", color="#22c55e", fontsize=7, va="bottom")
        ax.text(c.index[0], hi, f" resistance {hi:,.2f}", color="#ef4444", fontsize=7, va="bottom")
        ax.set_title(f"{sym}  {c.iloc[-1]:,.2f} EGP", color="white", fontsize=12, loc="left", fontweight="bold")
        ax.text(1, 1.02, "Machiavelli El-Borsa", transform=ax.transAxes, ha="right", color="#9aa4ae", fontsize=8)
        ax.legend(facecolor="#0b0f14", edgecolor="#22303c", labelcolor="#cfd6dd", fontsize=7, loc="upper left")
        colors = ["#22c55e" if x >= y else "#ef4444" for x, y in zip(c, c.shift().fillna(c))]
        axv.bar(v.index, v, color=colors, width=0.8)
        axv.set_yticks([])
        fig.tight_layout()
        buf = io.BytesIO()
        fig.savefig(buf, format="png", facecolor=fig.get_facecolor())
        plt.close(fig)
        return buf.getvalue()
    except Exception:
        log.exception("chart failed for %s", sym)
        return None


def stock_card(sym: str) -> tuple[str, bytes | None]:
    """Analysis text + chart image (fetches data once)."""
    hist = get_history(sym)
    text = analyze_stock(sym, hist) if hist is not None else analyze_stock(sym, hist=_EMPTY)
    return text, (chart_png(sym.upper(), hist) if hist is not None else None)


class _Empty:
    def __getitem__(self, k):
        import pandas as pd
        return pd.Series(dtype=float)


_EMPTY = _Empty()


# ---------- keyboards ----------

def _grid(buttons: list, per_row: int = 3) -> list[list]:
    return [buttons[i:i + per_row] for i in range(0, len(buttons), per_row)]


def stock_button(sym: str, private: bool, bot_username: str) -> InlineKeyboardButton:
    """In private chats use instant callbacks; in groups/channels a deep link to the bot."""
    label = f"{sym} · {display(sym)}"[:30]
    if private:
        return InlineKeyboardButton(label, callback_data=f"a:{sym}")
    return InlineKeyboardButton(label, url=f"https://t.me/{bot_username}?start=a_{sym}")


SUBS_BUTTON = False      # the subscription menu button; set from state["crm"]["cfg"]["stage"] (crm_bot.sync_menu)


def menu_keyboard(private: bool, bot_username: str) -> InlineKeyboardMarkup:
    if not private:
        return InlineKeyboardMarkup([[InlineKeyboardButton("📋 حلل أي سهم", url=f"https://t.me/{bot_username}?start=menu")]])
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("📈 السوق والرادار", callback_data="menu:market")],
        [InlineKeyboardButton("🔎 تحليل سهم أو قطاع", callback_data="m")],
        [InlineKeyboardButton("💼 محفظتي وتنبيهاتي", callback_data="menu:personal")],
        [InlineKeyboardButton("🏆 تحدي ميكا والمبارزات", callback_data="ch:me")],
        [InlineKeyboardButton("🔑 الاشتراكات والجروبات", callback_data="menu:services")],
        [InlineKeyboardButton("📚 التعليم والمساعدة", callback_data="menu:learn")],
    ])


def stocks_keyboard() -> InlineKeyboardMarkup:
    rows = [[InlineKeyboardButton(title, callback_data=f"s:{i}")] for i, (title, _) in enumerate(SECTORS)]
    rows.append([InlineKeyboardButton("⬅️ الرئيسية", callback_data="menu:home")])
    return InlineKeyboardMarkup(rows)


def menu_page(section: str, bot_username: str):
    pages = {
        "market": ("📈 السوق والرادار", [
            [("📊 تقرير الجلسة", "report"), ("🎲 رادار المضاربة", "spec")],
            [("📰 الأخبار", "news"), ("🔥 الأكثر سؤالًا", "tr")],
            [("⚖️ قارن سهمين", "cmp"), ("📊 السعر العادل", "fl:disc")],
        ]),
        "personal": ("💼 أدواتك الشخصية", [
            [("💼 محفظتي", "pf"), ("⭐ متابعاتي", "wl")],
            [("🔔 تنبيهاتي", "als"), ("📧 التقرير بالإيميل", "em")],
        ]),
        "services": ("🔑 الاشتراكات والجروبات", [
            [("👑 ميكا برو", "pro")], [("🔑 مفتاح ميكا", "key")],
        ] + ([[("💬 الاشتراك والمساعدة", "cm:home")]] if SUBS_BUTTON else [])),
        "learn": ("📚 التعليم والمساعدة", [
            [("📚 شرح المؤشرات", "g"), ("❓ كل الأوامر", "h")],
        ]),
    }
    if section not in pages:
        return MENU_TEXT, menu_keyboard(True, bot_username)
    title, items = pages[section]
    rows = [[InlineKeyboardButton(label, callback_data=data) for label, data in row] for row in items]
    if section == "services":
        rows.append([InlineKeyboardButton("➕ ضيف البوت لجروبك (وخد شهر برو هدية)",
            url=f"https://t.me/{bot_username}?startgroup=host&admin=delete_messages+invite_users+pin_messages+restrict_members")])
    rows.append([InlineKeyboardButton("⬅️ الرئيسية", callback_data="menu:home")])
    return title, InlineKeyboardMarkup(rows)


def sector_keyboard(i: int) -> InlineKeyboardMarkup:
    _, syms = SECTORS[i]
    rows = _grid([InlineKeyboardButton(f"{s} · {display(s)}"[:30], callback_data=f"a:{s}") for s in syms], 2)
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
        share = "https://t.me/share/url?" + urlencode(
            {"url": f"https://t.me/{bot_username}",
             "text": "بوت مجاني للبورصة المصرية: اسأله عن أي سهم يرد بالسعر من مصدرين، وبيبعت تنبيه لو سهمك اتحرك 👇"})
        rows.append([InlineKeyboardButton("📋 حلل أي سهم", url=f"https://t.me/{bot_username}?start=menu"),
                     InlineKeyboardButton("📢 ابعته لصاحبك", url=share)])
        rows.append([InlineKeyboardButton("⚠️ شايف رقم غلط؟ بلّغ", callback_data="rp")])   # owner 2026-12-28
    return InlineKeyboardMarkup(rows)


MENU_TEXT = "♟️ <b>ميكا | اختار الأداة اللي محتاجها</b>\nأو اكتب اسم أي سهم مباشرة."
STOCKS_TEXT = "📋 <b>اختار القطاع، وبعدها السهم:</b>"
