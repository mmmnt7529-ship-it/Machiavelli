"""Deep technical read of the most-requested stocks, for a group post.

Indicators (all from daily bars of the last year):
- Trend: SMA 20/50/200, linear regression of log-price over 60 sessions -> annualized slope and R²
- Momentum: RSI(14), MACD(12,26,9), Stochastic %K/%D(14,3)
- Trend strength: ADX(14) with +DI/-DI (Wilder smoothing)
- Volatility: ATR(14), Bollinger %B(20,2), annualized volatility of 60-day log returns
- Risk: 60-day Sharpe-style ratio (mean/std * sqrt(252)), max drawdown over 60 sessions
- Flow: OBV 20-session slope, volume vs 20-day average
- Levels: classic pivot P/R1/S1 from the last bar, Fibonacci 38.2/61.8 of the 60-session swing
"""
import math
from html import escape

import numpy as np

from .symbols import px
from .analysis import metrics, score, trade_plan, verdict
from .symbols import display


def _wilder(x, n):
    return x.ewm(alpha=1 / n, adjust=False).mean()


def deep(hist) -> dict:
    c = hist["Close"].dropna()
    h = hist["High"].reindex(c.index).fillna(c)
    l = hist["Low"].reindex(c.index).fillna(c)
    v = hist["Volume"].reindex(c.index).fillna(0)
    m = metrics(hist)
    # ADX
    up, dn = h.diff(), -l.diff()
    pdm = up.where((up > dn) & (up > 0), 0.0)
    mdm = dn.where((dn > up) & (dn > 0), 0.0)
    tr = (h - l).combine((h - c.shift()).abs(), max).combine((l - c.shift()).abs(), max)
    atr = _wilder(tr, 14)
    pdi = 100 * _wilder(pdm, 14) / atr
    mdi = 100 * _wilder(mdm, 14) / atr
    dx = 100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan)
    adx = _wilder(dx.fillna(0), 14)
    # Stochastic
    ll, hh = l.rolling(14).min(), h.rolling(14).max()
    k = 100 * (c - ll) / (hh - ll).replace(0, np.nan)
    d = k.rolling(3).mean()
    # regression on log price (60)
    y = np.log(c.iloc[-60:].values)
    x = np.arange(len(y))
    slope, icpt = np.polyfit(x, y, 1)
    fit = slope * x + icpt
    r2 = 1 - ((y - fit) ** 2).sum() / max(((y - y.mean()) ** 2).sum(), 1e-12)
    # risk
    lr = np.diff(np.log(c.iloc[-61:].values))
    vol = float(lr.std(ddof=1) * math.sqrt(252) * 100)
    sharpe = float(lr.mean() / lr.std(ddof=1) * math.sqrt(252)) if lr.std(ddof=1) else 0.0
    w = c.iloc[-60:]
    mdd = float(((w / w.cummax()) - 1).min() * 100)
    # OBV slope (20), as % of average daily volume
    obv = (np.sign(c.diff().fillna(0)) * v).cumsum()
    ob = obv.iloc[-20:].values
    obv_slope = np.polyfit(np.arange(len(ob)), ob, 1)[0] / max(float(v.iloc[-20:].mean()), 1)
    # levels: pivots come from the last COMPLETED session (not today's running bar)
    from .market import cairo_today
    j = -2 if c.index[-1].strftime("%Y-%m-%d") == cairo_today() and len(c) > 2 else -1
    H, L, C = float(h.iloc[j]), float(l.iloc[j]), float(c.iloc[j])
    piv = (H + L + C) / 3
    sw_hi, sw_lo = float(h.iloc[-60:].max()), float(l.iloc[-60:].min())
    bb_w = m["bb_up"] - m["bb_low"]
    sc, plus, minus = score(m)
    stop, t1, t2 = trade_plan(m)
    return dict(
        m=m, score=sc, plus=plus, minus=minus, stop=stop, t1=t1, t2=t2,
        adx=float(adx.iloc[-1]), pdi=float(pdi.iloc[-1]), mdi=float(mdi.iloc[-1]),
        k=float(k.iloc[-1]), d=float(d.iloc[-1]),
        trend_yr=(math.exp(slope * 252) - 1) * 100, r2=float(r2),
        vol=vol, sharpe=sharpe, mdd=mdd, obv=float(obv_slope),
        pb=(m["last"] - m["bb_low"]) / bb_w if bb_w else 0.5,
        pivot=piv, r1=2 * piv - L, s1=2 * piv - H,
        fib382=sw_hi - 0.382 * (sw_hi - sw_lo), fib618=sw_hi - 0.618 * (sw_hi - sw_lo),
        atr_pct=m["atr"] / C * 100,
    )


def complete(x: dict) -> bool:
    """False if any number came out NaN/inf (flat or illiquid stock): then don't post it."""
    vals = [v for k, v in x.items() if isinstance(v, float)] + [v for v in x["m"].values() if isinstance(v, float)]
    return all(math.isfinite(v) for v in vals)


def _trend_word(x: dict) -> str:
    if x["adx"] >= 25:
        return "اتجاه صاعد قوي" if x["pdi"] > x["mdi"] else "اتجاه هابط قوي"
    if x["adx"] >= 18:
        return "اتجاه بيتكوّن " + ("لفوق" if x["pdi"] > x["mdi"] else "لتحت")
    return "عرضي من غير اتجاه واضح"


def block(sym: str, x: dict, live: tuple[float, float] | None) -> str:
    m = x["m"]
    price, chg = live if live else (m["last"], m["chg"])
    from .market import cairo_today
    from datetime import datetime
    from zoneinfo import ZoneInfo
    after_close = datetime.now(ZoneInfo("Africa/Cairo")).strftime("%H:%M") >= "14:30"
    if m["date"] == cairo_today():
        when = "إقفال النهارده" if after_close else "لايف"
    else:
        when = f"إقفال {m['date']}"
    icon = "🟢" if chg > 0 else "🔴" if chg < 0 else "⚪"
    rr = (x["t2"] - m["last"]) / (m["last"] - x["stop"]) if m["last"] > x["stop"] else 0
    sma200 = f" · م200 {m['sma200']:,.2f}" if m["sma200"] else ""
    lines = [
        f"♟️ <b>{escape(display(sym))} ({sym})</b>",
        f"💵 <b>{px(price)}</b> {icon} {chg:+.2f}% ({when})",
        f"⚖️ <b>{verdict(x['score'])}</b> — {x['score']}/100 · {_trend_word(x)}"
        + (f" <i>(المؤشرات على إقفال {m['date']})</i>" if live else ""),
        f"📐 ADX {x['adx']:.0f} (+DI {x['pdi']:.0f} / −DI {x['mdi']:.0f}) · انحدار 60 جلسة "
        f"{x['trend_yr']:+.0f}%/سنة (R² {x['r2']:.2f})",
        f"⚡ RSI {m['rsi']:.0f} · ستوكاستك {x['k']:.0f}/{x['d']:.0f} · MACD "
        + ("فوق" if m["macd"] > m["macd_sig"] else "تحت") + " الإشارة",
        f"📏 م20 {m['sma20']:,.2f} · م50 {m['sma50']:,.2f}{sma200} · بولنجر %B {x['pb']:.2f}",
        f"🌊 تذبذب سنوي {x['vol']:.0f}% · ATR {x['atr_pct']:.1f}% · شارب 60ي {x['sharpe']:+.2f} · أقصى تراجع {x['mdd']:.1f}%",
        f"📦 حجم ×{m['vratio']:.1f} · OBV " + ("داخل سيولة 🟢" if x["obv"] > 0.05 else "خارج سيولة 🔴" if x["obv"] < -0.05 else "محايد ⚪"),
        f"🧱 بيفوت {x['pivot']:,.2f} · R1 {x['r1']:,.2f} · S1 {x['s1']:,.2f} · فيبو 38/62: {x['fib382']:,.2f} / {x['fib618']:,.2f}",
    ]
    if x["score"] >= 44:
        lines.append(f"🎯 هدف1 {px(x['t1'])} · هدف2 {px(x['t2'])} · 🛑 وقف {px(x['stop'])} · عائد/مخاطرة 1:{rr:.1f}")
    else:
        lines.append(f"⏳ الاتجاه ضعيف: مفيش خطة شراء دلوقتي. أول إشارة تحسن: إغلاق فوق متوسط 20 ({m['sma20']:,.2f})")
    return "\n".join(lines)


HEADER = ("🔬 <b>التحليل العميق — أكتر الأسهم اللي طلبتوها</b>\n\n"
          "تحليل فني بالأرقام لكل سهم: اتجاه (ADX وانحدار السعر)، زخم (RSI وستوكاستك وMACD)، "
          "تذبذب ومخاطرة (بولنجر وATR وشارب وأقصى تراجع)، سيولة (OBV)، ومستويات (بيفوت وفيبوناتشي).")
FOOTER = ("<i>قراءة فنية آلية من بيانات يومية، والأسعار قد تتأخر 15 دقيقة. "
          "المؤشرات بتوصف اللي حصل، مش بتضمن اللي جاي. مش توصية شراء أو بيع.</i>")


def split_messages(parts: list[str], limit: int = 3800) -> list[str]:
    out, cur = [], ""
    for p in parts:
        if cur and len(cur) + len(p) + 2 > limit:
            out.append(cur)
            cur = p
        else:
            cur = f"{cur}\n\n{p}" if cur else p
    if cur:
        out.append(cur)
    return out
