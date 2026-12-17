"""🌍 ميكا برو — the world: gold, silver, crypto, US indices and US stocks + global news (owner's order 2026-12-17).

Numbers rule (same spirit as the EGX side): a price is shown only when two separate feeds agree.
  • gold/silver: OANDA spot vs TVC (0.3%)            • BTC/ETH: Binance vs Coinbase (0.5%)
  • S&P 500 / Nasdaq-100: the index vs its ETF (SPY/QQQ) day change within 0.3 points; Dow: DJ vs TVC (0.3%)
  • US stocks: TradingView vs Yahoo's last price (0.7%). Yahoo silent or different → the stock is left out.
Technical reads describe levels and conditions («لو ثبت فوق… / لو كسر…»), never buy/sell calls.
"""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)
TZ = ZoneInfo("Africa/Cairo")
SCAN = "https://scanner.tradingview.com/global/scan"
COLS = ["close", "change", "time", "RSI", "SMA20", "SMA50", "SMA200", "ATR", "High.1M", "Low.1M",
        "Pivot.M.Classic.R1", "Pivot.M.Classic.S1", "Pivot.M.Classic.Middle", "description"]
KEYS = ["close", "change", "time", "rsi", "sma20", "sma50", "sma200", "atr", "hi1m", "lo1m", "r1", "s1", "pp", "desc"]

# key: (name, decimals, feed A, feed B, how to compare)
ASSETS = {
    "gold": ("🟡 الدهب (الأونصة)", 0, "OANDA:XAUUSD", "TVC:GOLD", "price"),
    "silver": ("⚪️ الفضة (الأونصة)", 2, "OANDA:XAGUSD", "TVC:SILVER", "price"),
    "btc": ("₿ بيتكوين", 0, "BINANCE:BTCUSDT", "COINBASE:BTCUSD", "price"),
    "eth": ("💠 إيثريوم", 0, "BINANCE:ETHUSDT", "COINBASE:ETHUSD", "price"),
    "spx": ("🇺🇸 S&P 500", 0, "SP:SPX", "AMEX:SPY", "change"),
    "ndx": ("🇺🇸 ناسداك 100", 0, "NASDAQ:NDX", "NASDAQ:QQQ", "change"),
    "dji": ("🇺🇸 داو جونز", 0, "DJ:DJI", "TVC:DJI", "price"),
}
TOL = {"gold": 0.003, "silver": 0.004, "btc": 0.005, "eth": 0.006, "dji": 0.003}
US_TOP = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"]
US_NAMES = {"AAPL": "أبل", "MSFT": "مايكروسوفت", "NVDA": "إنفيديا", "AMZN": "أمازون", "GOOGL": "جوجل",
            "META": "ميتا", "TSLA": "تسلا", "NFLX": "نتفليكس", "AMD": "AMD", "JPM": "جي بي مورجان"}
ALIASES = {"دهب": "gold", "الدهب": "gold", "ذهب": "gold", "الذهب": "gold", "gold": "gold", "فضة": "silver",
           "الفضة": "silver", "فضه": "silver", "silver": "silver", "بيتكوين": "btc", "بتكوين": "btc", "btc": "btc",
           "bitcoin": "btc", "ايثريوم": "eth", "إيثريوم": "eth", "eth": "eth", "ethereum": "eth",
           "spx": "spx", "sp500": "spx", "ناسداك": "ndx", "nasdaq": "ndx", "ndx": "ndx", "داو": "dji", "dow": "dji"}
# Pro move alerts: steps of the day's % change per asset
STEPS = {"gold": (1.0, 2.0, 3.0), "silver": (2.0, 4.0), "btc": (3.0, 5.0, 8.0), "eth": (4.0, 7.0, 10.0),
         "spx": (1.5, 3.0), "ndx": (2.0, 4.0)}
NOTE = "<i>أرقام من مصدرين متطابقين، وقراءة فنية بتوصف الحركة، مش توصية شراء أو بيع ومش ضمان لأي اتجاه.</i>"


def _scan(tickers: list[str]) -> dict:
    import requests
    try:
        r = requests.post(SCAN, timeout=20, json={"symbols": {"tickers": tickers}, "columns": COLS})
        r.raise_for_status()
        return {x["s"]: dict(zip(KEYS, x["d"])) for x in r.json().get("data", [])}
    except Exception:
        log.warning("world scan failed")
        return {}


def _num(x: dict, *ks) -> bool:
    return all(isinstance(x.get(k), (int, float)) for k in ks)


def assets(keys=None) -> dict:
    """{key: row} for assets whose two feeds agree. Row = feed A."""
    keys = keys or list(ASSETS)
    rows = _scan([t for k in keys for t in ASSETS[k][2:4]])
    out = {}
    for k in keys:
        _, _, a, b, how = ASSETS[k]
        x, y = rows.get(a), rows.get(b)
        if not x or not y or not _num(x, "close", "change") or not _num(y, "close", "change") or not y["close"]:
            continue
        if how == "price" and abs(x["close"] / y["close"] - 1) > TOL[k]:
            continue
        if abs(x["change"] - y["change"]) > 0.3 + (0.2 if k in ("btc", "eth") else 0):
            continue
        out[k] = x
    return out


def _yahoo_last(sym: str) -> float | None:
    try:
        import yfinance as yf
        h = yf.Ticker(sym).history(period="5d", interval="1d")
        c = h["Close"].dropna()
        return float(c.iloc[-1]) if len(c) else None
    except Exception:
        return None


def us_stocks(syms: list[str]) -> dict:
    """{SYM: row} confirmed by Yahoo."""
    syms = [s.upper() for s in syms if re.fullmatch(r"[A-Za-z.]{1,6}", s)]
    rows = _scan([f"{ex}:{s}" for s in syms for ex in ("NASDAQ", "NYSE", "AMEX")])
    out = {}
    for s in syms:
        x = next((rows[f"{ex}:{s}"] for ex in ("NASDAQ", "NYSE", "AMEX") if f"{ex}:{s}" in rows), None)
        if not x or not _num(x, "close", "change"):
            continue
        y = _yahoo_last(s.replace(".", "-"))
        if y and abs(x["close"] / y - 1) <= 0.007:
            out[s] = x
    return out


def _p(v: float, dec: int) -> str:
    return f"{v:,.{dec}f}"


def _line(name: str, x: dict, dec: int) -> str:
    arrow = "🟢" if x["change"] > 0 else "🔴" if x["change"] < 0 else "⚪️"
    return f"{arrow} {name}: <b>{_p(x['close'], dec)}</b> ({x['change']:+.2f}%)"


def board_text() -> str:
    a = assets()
    us = us_stocks(US_TOP)
    if not a and not us:
        return "⚠️ ما قدرتش أأكد أسعار الأسواق العالمية من مصدرين دلوقتي. جرب بعد شوية."
    now = datetime.now(TZ)
    lines = [f"🌍 <b>الأسواق العالمية · {now:%H:%M} بتوقيت القاهرة</b> 👑", ""]
    for group, keys in (("المعادن", ("gold", "silver")), ("الكريبتو", ("btc", "eth")), ("المؤشرات الأمريكية", ("spx", "ndx", "dji"))):
        got = [_line(ASSETS[k][0], a[k], ASSETS[k][1]) for k in keys if k in a]
        if got:
            lines += [f"<b>{group}</b>"] + got + [""]
    if us:
        lines.append("<b>أكبر الأسهم الأمريكية</b>")
        lines += [_line(f"{US_NAMES.get(s, s)} ({s})", us[s], 2) for s in US_TOP if s in us] + [""]
    lines += ["📐 قراءة فنية: <code>/gold</code> · <code>/btc</code> · <code>/eth</code> · <code>/us NVDA</code>",
              "📰 الأخبار العالمية: <code>/worldnews</code>", "", NOTE]
    return "\n".join(lines)


def read(name: str, x: dict, dec: int) -> str:
    """Technical read with levels and conditions. No calls."""
    if not _num(x, "close", "change", "rsi", "sma20", "sma50", "atr", "hi1m", "lo1m", "r1", "s1"):
        return ""
    c = x["close"]
    trend = []
    for k, label in (("sma20", "20"), ("sma50", "50"), ("sma200", "200")):
        if _num(x, k):
            trend.append(f"{'فوق' if c > x[k] else 'تحت'} متوسط {label} يوم ({_p(x[k], dec)})")
    above = sum(1 for k in ("sma20", "sma50", "sma200") if _num(x, k) and c > x[k])
    mood = ("اتجاه صاعد واضح" if above == 3 else "اتجاه هابط واضح" if above == 0 and _num(x, "sma200")
            else "اتجاه مختلط")
    rsi = x["rsi"]
    rsi_t = ("تشبع شرائي (الصعود سخن ومعرض لتهدئة)" if rsi >= 70 else "تشبع بيعي (النزول سخن ومعرض لارتداد)"
             if rsi <= 30 else "منطقة محايدة")
    atr_pct = x["atr"] / c * 100
    lv = {"متوسط 20": x["sma20"], "متوسط 50": x["sma50"], "أعلى الشهر": x["hi1m"], "أقل الشهر": x["lo1m"],
          "R1 الشهري": x["r1"], "S1 الشهري": x["s1"]}
    if _num(x, "sma200"):
        lv["متوسط 200"] = x["sma200"]
    if _num(x, "pp"):
        lv["المحور الشهري"] = x["pp"]
    ups = sorted((v, k) for k, v in lv.items() if v > c * 1.002)
    dns = sorted(((v, k) for k, v in lv.items() if v < c * 0.998), reverse=True)
    sc = []
    if ups:
        nxt = (f"المستوى اللي بعده {ups[1][1]} {_p(ups[1][0], dec)}" if len(ups) > 1
               else "مفيش مستوى قريب بعده في البيانات دي")
        sc.append(f"• أقرب مقاومة: <b>{_p(ups[0][0], dec)}</b> ({ups[0][1]}، +{(ups[0][0] / c - 1) * 100:.1f}%). "
                  f"لو اخترقها وثبت فوقها، {nxt}")
    if dns:
        nxt = (f"المستوى اللي بعده {dns[1][1]} {_p(dns[1][0], dec)}" if len(dns) > 1
               else "مفيش مستوى قريب تحته في البيانات دي")
        sc.append(f"• أقرب دعم: <b>{_p(dns[0][0], dec)}</b> ({dns[0][1]}، {(dns[0][0] / c - 1) * 100:.1f}%). "
                  f"لو كسره، {nxt}")
    if ups and dns:
        sc.append(f"• بينهم: مسافة حوالي {(ups[0][0] - dns[0][0]) / c * 100:.1f}%، وده قد {(ups[0][0] - dns[0][0]) / x['atr']:.1f} يوم حركة معتادة")
    when = datetime.now(TZ).strftime("%Y-%m-%d %H:%M")
    return "\n".join([
        f"📐 <b>{name} — قراءة فنية</b> 👑", "",
        f"💵 السعر: <b>{_p(c, dec)}</b> ({x['change']:+.2f}% النهارده) · {when} القاهرة", "",
        f"🧭 <b>الاتجاه:</b> {mood}", *[f"• {t}" for t in trend],
        f"📊 <b>RSI:</b> {rsi:.0f} ← {rsi_t}",
        f"🌊 <b>الحركة المعتادة في اليوم (ATR):</b> حوالي {_p(x['atr'], dec)} ({atr_pct:.1f}%)", "",
        "🎯 <b>مستويات الشهر</b>",
        f"• أعلى الشهر: {_p(x['hi1m'], dec)} · أقل الشهر: {_p(x['lo1m'], dec)}",
        f"• المحور الشهري: {_p(x['pp'], dec) if _num(x, 'pp') else '-'} · مقاومة 1: {_p(x['r1'], dec)} · دعم 1: {_p(x['s1'], dec)}", "",
        "🔀 <b>السيناريوهات (أقرب مستويات للسعر)</b>", *sc, "",
        NOTE])


def asset_read(key: str) -> str:
    a = assets([key])
    if key not in a:
        return "⚠️ المصدرين مش متفقين على السعر دلوقتي، فمش هبعت أرقام مش متأكد منها. جرب بعد شوية."
    name, dec = ASSETS[key][0], ASSETS[key][1]
    return read(name, a[key], dec) or "⚠️ بيانات المؤشرات ناقصة دلوقتي. جرب بعد شوية."


def us_read(sym: str) -> str:
    sym = sym.strip().upper()
    got = us_stocks([sym])
    if sym not in got:
        return (f"⚠️ ما قدرتش أأكد سعر {escape(sym)} من مصدرين (TradingView وYahoo). اتأكد من الكود "
                "(زي <code>/us AAPL</code>) أو جرب بعد شوية.")
    return read(f"{US_NAMES.get(sym, got[sym].get('desc') or sym)} ({sym})", got[sym], 2)


def resolve(text: str) -> str | None:
    return ALIASES.get(text.strip().lower())


# ---------- Pro move alerts ----------

def moves(state: dict) -> list[str]:
    """New ±steps crossed today on confirmed prices (once per step per direction per asset per day)."""
    from . import pro
    p = pro.S(state)
    seed = "wmoves" not in p          # first run ever: remember today's levels, send nothing
    mv = p.setdefault("wmoves", {})
    out = []
    for k, x in assets(list(STEPS)).items():
        if not _num(x, "time"):
            continue
        day = datetime.fromtimestamp(x["time"], TZ).strftime("%Y-%m-%d")
        m = mv.get(k) or {}
        if m.get("day") != day:
            m = {"day": day, "up": 0, "down": 0}
        mv[k] = m
        side = "up" if x["change"] > 0 else "down"
        step = max([s for s in STEPS[k] if abs(x["change"]) >= s], default=0)
        if step > m[side]:
            m[side] = step
            if seed:
                continue
            name, dec = ASSETS[k][0], ASSETS[k][1]
            icon = "🚀" if side == "up" else "🔻"
            out.append(f"{icon} <b>{name}</b> {'طالع' if side == 'up' else 'نازل'} <b>{x['change']:+.2f}%</b> "
                       f"النهارده ← {_p(x['close'], dec)}\nأعلى الشهر {_p(x['hi1m'], dec) if _num(x, 'hi1m') else '-'} · "
                       f"أقل الشهر {_p(x['lo1m'], dec) if _num(x, 'lo1m') else '-'}\n"
                       f"👑 تنبيه ميكا برو · <i>متابعة حركة، مش توصية.</i>")
        mv[k] = m
    return out


# ---------- global news ----------

WORLD = re.compile(r"الفيدرالي|أسعار الفائدة|التضخم|النفط|برنت|أوبك|الدولار|وول ستريت|الأسهم الأمريكية|"
                   r"الأسهم الأوروبية|الأسهم الآسيوية|الركود|البنك المركزي الأوروبي|الرسوم الجمركية|الأسواق العالمية|"
                   r"الأسهم العالمية|صندوق النقد|الذهب|الفضة|بيتكوين|البيتكوين|العملات المشفرة|العملات الرقمية|"
                   r"إيثريوم|ناسداك|داو جونز|ستاندرد آند بورز|إنفيديا|أبل|مايكروسوفت|تسلا|أمازون|ميتا|ألفابت|جوجل")
GULF = re.compile(r"الخليجية|الخليج|السعودية|تاسي|دبي|أبوظبي|قطر|الكويت|البحرين|عمان|مسقط")


def world_news(hours: float = 24) -> list[dict]:
    from .facebook import _get
    items: dict = {}
    for params in ({}, {"symbol": "TVC:GOLD"}, {"symbol": "BITSTAMP:BTCUSD"}, {"symbol": "SP:SPX"}):
        for x in _get(params):
            items.setdefault(x["id"], x)
    cut = time.time() - hours * 3600
    out = [x for x in items.values() if x.get("published", 0) >= cut and WORLD.search(x.get("title", ""))
           and not GULF.search(x.get("title", ""))]
    return sorted(out, key=lambda x: -x["published"])


def news_line(x: dict) -> str:
    from .facebook import PROVIDERS
    when = datetime.fromtimestamp(x["published"], TZ).strftime("%H:%M")
    src = PROVIDERS.get(x.get("provider", ""), x.get("source", ""))
    link = f"https://www.tradingview.com{x['storyPath']}" if x.get("storyPath") else ""
    return (f"🌍 <b>{escape(x['title'])}</b>\n<i>{escape(src)} · {when}</i>"
            + (f" · <a href=\"{link}\">التفاصيل</a>" if link else ""))


def news_digest(items: list[dict]) -> str:
    if not items:
        return "🌍 مفيش أخبار عالمية مهمة في آخر 24 ساعة."
    return ("🌍 <b>أهم الأخبار العالمية (آخر 24 ساعة)</b> 👑\n\n" + "\n\n".join(news_line(x) for x in items[:10])
            + "\n\n<i>أخبار منقولة من مصادرها زي ما هي. مش توصية شراء أو بيع.</i>")
