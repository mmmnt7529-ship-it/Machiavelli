"""Daily EGX report: 50 main stocks + a 10-stock speculation radar (Yahoo Finance data)."""
import logging
from html import escape

import yfinance as yf

log = logging.getLogger(__name__)

INDEX = "^CASE30"  # EGX30

# 50 main EGX stocks (Yahoo uses the .CA suffix)
WATCHLIST = {
    # banks & financials
    "COMI": "التجاري الدولي", "CIEB": "كريدي أجريكول", "ADIB": "أبوظبي الإسلامي", "SAUD": "البركة",
    "HRHO": "هيرميس", "BTFH": "بلتون", "EFIH": "إي فاينانس", "FWRY": "فوري", "CCAP": "القلعة",
    "RAYA": "راية القابضة",
    # real estate
    "TMGH": "طلعت مصطفى", "PHDC": "بالم هيلز", "EMFD": "إعمار مصر", "OCDI": "سوديك", "MASR": "مدينة مصر",
    "HELI": "مصر الجديدة", "ORHD": "أوراسكوم للتنمية", "ZMID": "زهراء المعادي",
    # industry, energy & materials
    "SWDY": "السويدي", "ORAS": "أوراسكوم كونستراكشون", "EAST": "الشرقية للدخان", "ABUK": "أبوقير للأسمدة",
    "MFPC": "موبكو", "EGAL": "مصر للألومنيوم", "AMOC": "أموك", "SKPC": "سيدي كرير", "EGCH": "كيما",
    "SCEM": "سيناء للأسمنت", "ARCC": "العربية للأسمنت", "ELEC": "الكابلات الكهربائية",
    "ENGC": "الصناعات الهندسية", "IRON": "الحديد والصلب", "ATQA": "عتاقة للصلب",
    "ISMQ": "الحديد والصلب للمناجم", "MTIE": "إم إم جروب",
    # telecom, consumer, health, services
    "ETEL": "المصرية للاتصالات", "JUFO": "جهينة", "EFID": "إيديتا", "OLFI": "عبور لاند",
    "POUL": "القاهرة للدواجن", "ORWE": "النساجون الشرقيون", "DSCW": "دايس", "CLHO": "كليوباترا",
    "ISPH": "ابن سينا فارما", "PHAR": "إيبيكو", "NIPH": "النيل للأدوية", "GBCO": "جي بي كوربوريشن",
    "ALCN": "الإسكندرية للحاويات", "CIRA": "سيرا للتعليم", "EGTS": "المصرية للمنتجعات",
}

# Smaller, more volatile names scanned (with the 50 above) for speculation activity
SPEC_EXTRA = {
    "SUGR": "الدلتا للسكر", "AFDI": "الأهلي للتنمية", "ASCM": "أسكوم", "ACAMD": "العربية لإدارة الأصول",
    "KABO": "كابو", "OIH": "أوراسكوم للاستثمار", "MPRC": "مدينة الإنتاج الإعلامي",
    "RREI": "العربية للاستثمار العقاري", "AMER": "عامر جروب", "NCCW": "النصر للأعمال المدنية",
    "UEGC": "الصعيد للمقاولات", "SPMD": "سبيد ميديكال", "GGCC": "الجيزة العامة للمقاولات",
    "EPCO": "مصر للدواجن", "PRCL": "العامة للخزف والصيني", "CERA": "العربية للخزف",
    "AMES": "الإسكندرية الطبي", "ARAB": "المطورون العرب", "ACGC": "حليج الأقطان", "RACC": "راية لخدمات مراكز الاتصال",
    "UNIP": "يونيفرسال", "ELSH": "الشمس للإسكان", "EHDR": "المصريين للإسكان", "ODIN": "أودن",
    "ADPC": "العربية لمنتجات الألبان", "LCSW": "ليسيكو", "MCQE": "أسمنت قنا",
}

ALL_NAMES = {**WATCHLIST, **SPEC_EXTRA}

MIN_TRADED_EGP = 2_000_000  # ignore illiquid names in the speculation radar
MAX_SANE_MOVE = 25.0        # bigger daily moves are usually unadjusted splits/bonus shares


def _fetch():
    syms = [INDEX] + [f"{s}.CA" for s in ALL_NAMES]
    data = yf.download(syms, period="3mo", interval="1d", progress=False, auto_adjust=False,
                       group_by="column", threads=True)
    return data["Close"], data["Volume"]


def _arrow(pct: float) -> str:
    return "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"


def analyze(close, volume) -> dict:
    """Per-symbol stats: last, pct (1d), ret5, vol_ratio (today vs 20d avg), traded (20d avg EGP)."""
    out = {}
    for col in close.columns:
        c = close[col].dropna()
        if len(c) < 6:
            continue
        sym = col.removesuffix(".CA")
        last, prev = float(c.iloc[-1]), float(c.iloc[-2])
        if not prev:
            continue
        row = {"last": last, "pct": (last / prev - 1) * 100, "ret5": (last / float(c.iloc[-6]) - 1) * 100,
               "date": c.index[-1].strftime("%Y-%m-%d"), "vol_ratio": 0.0, "traded": 0.0}
        if volume is not None and col in volume.columns:
            v = volume[col].reindex(c.index).fillna(0)
            base = float(v.iloc[-21:-1].mean()) if len(v) > 21 else float(v.iloc[:-1].mean())
            if base > 0:
                row["vol_ratio"] = float(v.iloc[-1]) / base
            row["traded"] = float((v.iloc[-20:] * c.iloc[-20:]).mean())
        out[sym] = row
    return out


def speculation(stats: dict, n: int = 10) -> list[tuple[str, dict, str]]:
    """Top-n names with unusual volume and movement, labelled by what it looks like."""
    picks = []
    for sym, r in stats.items():
        if sym == INDEX or r["traded"] < MIN_TRADED_EGP or abs(r["pct"]) > MAX_SANE_MOVE:
            continue
        if r["vol_ratio"] < 1.3 and abs(r["pct"]) < 4:
            continue
        score = r["vol_ratio"] * (1 + abs(r["pct"]) / 3) * (1 + abs(r["ret5"]) / 20)
        if r["pct"] >= 1 and r["vol_ratio"] >= 1.5:
            tag = "🚀 انطلاق بحجم عالي"
        elif r["pct"] <= -1 and r["vol_ratio"] >= 1.5:
            tag = "⚠️ بيع بحجم عالي (تصريف؟)"
        elif r["ret5"] > 8:
            tag = "🔥 صاعد بقوة في 5 جلسات"
        elif r["ret5"] < -8:
            tag = "🧊 نازل بقوة في 5 جلسات"
        else:
            tag = "👀 نشاط غير عادي — مراقبة"
        picks.append((score, sym, r, tag))
    picks.sort(reverse=True)
    return [(sym, r, tag) for _, sym, r, tag in picks[:n]]


def _line(sym: str, r: dict) -> str:
    return f"{_arrow(r['pct'])} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {r['last']:,.2f} · {r['pct']:+.2f}%"


def _spec_line(sym: str, r: dict, tag: str) -> str:
    return f"{tag.split()[0]} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {r['pct']:+.2f}% · حجم ×{r['vol_ratio']:.1f}"


SPEC_LEGEND = "🚀 انطلاق بحجم · ⚠️ تصريف · 🔥 صاعد بقوة · 🧊 نازل بقوة · 👀 مراقبة"


def build_report(website_url: str, data=None) -> str:
    return build_report_full(website_url, data)[0]


def build_report_full(website_url: str, data=None) -> tuple[str, list[str]]:
    """(HTML text, symbols worth a button). `data` = (close, volume) can be injected for tests."""
    if data is None:
        try:
            data = _fetch()
        except Exception:
            log.exception("market data fetch failed")
            data = None
    stats = analyze(*data) if data is not None and not data[0].empty else {}

    lines = ["<b>♟️ ميكافيلي البورصة — تقرير اليوم</b>", ""]
    idx = stats.pop(INDEX, None)
    main = {s: r for s, r in stats.items() if s in WATCHLIST}
    featured: list[str] = []
    if idx:
        lines.append(f"📊 <b>EGX30:</b> {idx['last']:,.0f} نقطة {_arrow(idx['pct'])} {idx['pct']:+.2f}%")
    elif main:
        avg = sum(r["pct"] for r in main.values()) / len(main)
        lines.append(f"📊 <b>متوسط حركة السوق:</b> {_arrow(avg)} {avg:+.2f}%")
    if main:
        lines.append(f"🗓 آخر إغلاق: {max(r['date'] for r in main.values())}")
    if main:
        ranked = sorted(main.items(), key=lambda kv: kv[1]["pct"], reverse=True)
        up = sum(1 for r in main.values() if r["pct"] > 0)
        down = sum(1 for r in main.values() if r["pct"] < 0)
        lines += ["", f"🔎 <b>تحليل {len(main)} سهم:</b> 🟢 {up} صاعد · 🔴 {down} هابط · ⚪ {len(main) - up - down} ثابت"]
        lines += ["", "🚀 <b>الأعلى ارتفاعًا:</b>"] + [_line(s, r) for s, r in ranked[:5]]
        lines += ["", "📉 <b>الأكثر انخفاضًا:</b>"] + [_line(s, r) for s, r in ranked[::-1][:5]]
        featured += [s for s, _ in ranked[:5]] + [s for s, _ in ranked[::-1][:5]]
        hot = sorted(main.items(), key=lambda kv: kv[1]["traded"], reverse=True)[:3]
        lines += ["", "💰 <b>الأعلى سيولة:</b> " + " · ".join(escape(WATCHLIST[s]) for s, _ in hot)]

    spec = speculation(stats)
    if spec:
        lines += ["", "🎲 <b>رادار المضاربة — أكتر 10 أسهم عليها حركة:</b>"]
        lines += [_spec_line(sym, r, tag) for sym, r, tag in spec]
        lines.append(f"<i>{SPEC_LEGEND}</i>")
        featured += [sym for sym, _, _ in spec if sym not in featured]

    if not stats:
        lines += ["⚠️ بيانات السوق مش متاحة دلوقتي، هنبعتها أول ما توصل."]

    if website_url:
        lines += ["", f"🌐 كل التحليلات على موقعنا: {escape(website_url)}"]
    lines += ["", "👇 <b>دوس على أي سهم تحت علشان تشوف تحليله وتقييمه</b>",
              "<i>البيانات من Yahoo Finance وقد تتأخر. مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines), featured


def build_spec_report() -> tuple[str, list[str]]:
    """Speculation radar only (for /mudarba): (HTML text, symbols)."""
    try:
        stats = analyze(*_fetch())
    except Exception:
        log.exception("market data fetch failed")
        return "⚠️ بيانات السوق مش متاحة دلوقتي، جرّب كمان شوية.", []
    stats.pop(INDEX, None)
    spec = speculation(stats)
    if not spec:
        return "🎲 مفيش أسهم عليها حركة مضاربة واضحة النهارده.", []
    lines = ["🎲 <b>رادار المضاربة — أكتر 10 أسهم عليها حركة:</b>", ""]
    lines += [_spec_line(sym, r, tag) for sym, r, tag in spec]
    lines += ["", f"<i>{SPEC_LEGEND}</i>", "",
              "👇 دوس على السهم علشان تشوف تحليله",
              "<i>أسهم المضاربة عالية المخاطرة. حدد وقف خسارة دايمًا. مش توصية.</i>"]
    return "\n".join(lines), [sym for sym, _, _ in spec]


def build_pulse(weekly: bool = False) -> tuple[str, list[str]]:
    """Short group post: midday market pulse, or (weekly=True) the week's wrap by 5-session return."""
    try:
        stats = analyze(*_fetch())
    except Exception:
        log.exception("market data fetch failed")
        return "", []
    idx = stats.pop(INDEX, None)
    main = {s: r for s, r in stats.items() if s in WATCHLIST}
    if not main:
        return "", []
    key = "ret5" if weekly else "pct"
    ranked = sorted(main.items(), key=lambda kv: kv[1][key], reverse=True)
    if weekly:
        lines = ["<b>📅 ميكافيلي البورصة — حصاد الأسبوع</b>", ""]
        if idx:
            lines.append(f"📊 <b>EGX30 في الأسبوع:</b> {_arrow(idx['ret5'])} {idx['ret5']:+.2f}%")
    else:
        lines = ["<b>⏱ نبض السوق — نص الجلسة</b>", ""]
        if idx:
            lines.append(f"📊 <b>EGX30:</b> {idx['last']:,.0f} نقطة {_arrow(idx['pct'])} {idx['pct']:+.2f}%")
    up = sum(1 for r in main.values() if r[key] > 0)
    down = sum(1 for r in main.values() if r[key] < 0)
    lines.append(f"🟢 {up} صاعد · 🔴 {down} هابط")

    def row(s, r):
        return f"{_arrow(r[key])} <b>{s}</b> {escape(WATCHLIST[s])} · {r[key]:+.2f}%"

    lines += ["", "🚀 <b>الأعلى:</b>"] + [row(s, r) for s, r in ranked[:3]]
    lines += ["", "📉 <b>الأقل:</b>"] + [row(s, r) for s, r in ranked[::-1][:3]]
    lines += ["", "💬 " + ("إيه أحسن صفقة عملتها الأسبوع ده؟ 👇" if weekly else "إنتوا داخلين في إيه النهارده؟ 👇"),
              "<i>البيانات قد تتأخر 15 دقيقة. مش توصية شراء أو بيع.</i>"]
    featured = [s for s, _ in ranked[:3]] + [s for s, _ in ranked[::-1][:3]]
    return "\n".join(lines), featured


if __name__ == "__main__":  # quick manual check: python -m bot.market
    print(build_report(""))
