"""Daily EGX market report built from Yahoo Finance data."""
import logging
from datetime import datetime
from html import escape

import yfinance as yf

log = logging.getLogger(__name__)

INDEX = "^CASE30"  # EGX30

# Large, liquid EGX names (Yahoo uses the .CA suffix)
WATCHLIST = {
    "COMI": "التجاري الدولي",
    "TMGH": "طلعت مصطفى",
    "EAST": "الشرقية للدخان",
    "FWRY": "فوري",
    "HRHO": "إي إف جي القابضة",
    "SWDY": "السويدي إليكتريك",
    "ETEL": "المصرية للاتصالات",
    "ABUK": "أبوقير للأسمدة",
    "EKHO": "القابضة المصرية الكويتية",
    "MFPC": "موبكو",
    "ORAS": "أوراسكوم للإنشاءات",
    "AMOC": "الإسكندرية للزيوت المعدنية",
    "PHDC": "بالم هيلز",
    "HELI": "مصر الجديدة للإسكان",
    "ESRS": "حديد عز",
    "JUFO": "جهينة",
    "CIEB": "كريدي أجريكول مصر",
    "ADIB": "مصرف أبوظبي الإسلامي",
    "EFIH": "إي فاينانس",
    "ORWE": "النساجون الشرقيون",
    "SKPC": "سيدي كرير للبتروكيماويات",
    "MNHD": "مدينة مصر",
    "CCAP": "القلعة",
    "BTFH": "بلتون",
    "EMFD": "إعمار مصر",
}


def _fetch(symbols: list[str]):
    data = yf.download(
        symbols, period="10d", interval="1d", progress=False, auto_adjust=False,
        group_by="column", threads=True,
    )
    return data["Close"] if "Close" in data else None


def _changes(close) -> dict[str, tuple[float, float, str]]:
    """symbol -> (last price, % change vs previous close, date of last price)."""
    out = {}
    for sym in close.columns:
        s = close[sym].dropna()
        if len(s) < 2:
            continue
        last, prev = float(s.iloc[-1]), float(s.iloc[-2])
        if prev:
            out[sym] = (last, (last / prev - 1) * 100, s.index[-1].strftime("%Y-%m-%d"))
    return out


def _arrow(pct: float) -> str:
    return "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"


def build_report(website_url: str, close=None) -> str:
    """Return the HTML text of the daily report. `close` can be injected for tests."""
    if close is None:
        try:
            close = _fetch([INDEX] + [f"{s}.CA" for s in WATCHLIST])
        except Exception:
            log.exception("market data fetch failed")
            close = None

    lines = ["<b>♟️ ميكافيلي البورصة — تقرير اليوم</b>", ""]
    ch = _changes(close) if close is not None and not close.empty else {}

    if INDEX in ch:
        last, pct, day = ch.pop(INDEX)
        lines.append(f"📊 <b>EGX30:</b> {last:,.2f} نقطة {_arrow(pct)} {pct:+.2f}%")
        lines.append(f"🗓 آخر إغلاق: {day}")
    else:
        ch.pop(INDEX, None)

    stocks = {k.removesuffix(".CA"): v for k, v in ch.items()}
    if stocks:
        ranked = sorted(stocks.items(), key=lambda kv: kv[1][1], reverse=True)
        lines += ["", "🚀 <b>الأعلى ارتفاعًا:</b>"]
        for sym, (last, pct, _) in ranked[:5]:
            lines.append(f"{_arrow(pct)} {escape(WATCHLIST.get(sym, sym))} ({sym}) {last:,.2f} ج.م  {pct:+.2f}%")
        lines += ["", "📉 <b>الأكثر انخفاضًا:</b>"]
        for sym, (last, pct, _) in ranked[::-1][:5]:
            lines.append(f"{_arrow(pct)} {escape(WATCHLIST.get(sym, sym))} ({sym}) {last:,.2f} ج.م  {pct:+.2f}%")
        up = sum(1 for _, (_, p, _) in stocks.items() if p > 0)
        down = sum(1 for _, (_, p, _) in stocks.items() if p < 0)
        lines += ["", f"⚖️ من أكبر {len(stocks)} سهم: {up} صاعد · {down} هابط"]
    else:
        lines += ["", "⚠️ بيانات السوق مش متاحة دلوقتي، هنبعتها أول ما توصل."]

    if website_url:
        lines += ["", f"🌐 كل التحليلات والتوصيات على موقعنا: {escape(website_url)}"]
    lines += [
        "",
        "<i>البيانات من Yahoo Finance وقد تتأخر. ده محتوى تعليمي مش توصية شراء أو بيع.</i>",
    ]
    return "\n".join(lines)


if __name__ == "__main__":  # quick manual check: python -m bot.market
    print(build_report("https://example.com"))
    print(datetime.now())
