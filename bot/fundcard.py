"""📊 بطاقة الأساسيات والسعر العادل (owner 2026-12-20): the owner's post format, built from real data only.

Two sources, as everywhere in the bot:
  price          = TradingView close must equal Yahoo's last close (same day, within 0.5%), else no card;
  net profit TTM = sum of Yahoo's last 4 quarters must match TradingView's TTM within 2%, else no EPS / P/E / fair value;
  book value     = TradingView vs Yahoo within 2%, else no Graham;
  52-week range  = shown only when both agree within 1%.
Revenue, growth rates, dividends and the analysts' next-year EPS come from TradingView only and say so.
Fair value is an ESTIMATE range, never a target: Graham sqrt(22.5 × EPS × BVPS) and EPS × an assumed P/E
(6 cautious, 8 fair, 10 optimistic). No buy/sell words, no promised return; «ليست توصية» at the end."""
import math
import time

import requests

from .symbols import NAMES, px

TV = "https://scanner.tradingview.com/egypt/scan"
COLS = ["close", "change", "time", "earnings_per_share_basic_ttm", "total_revenue_ttm", "net_income_ttm",
        "total_revenue_yoy_growth_ttm", "net_income_yoy_growth_ttm", "dps_common_stock_prim_issue_fy",
        "book_value_per_share_fq", "earnings_per_share_forecast_next_fy", "price_52_week_high",
        "price_52_week_low", "fiscal_period_current", "total_shares_outstanding_fundamental", "description"]
PE_LOW, PE_MID, PE_HIGH = 6, 8, 10
CACHE: dict[str, tuple[float, str | None]] = {}
TTL = 3 * 3600


def _close(a, b, tol) -> bool:
    return a is not None and b is not None and b != 0 and abs(a - b) / abs(b) <= tol


def tv_fund(sym: str) -> dict | None:
    try:
        r = requests.post(TV, json={"symbols": {"tickers": [f"EGX:{sym}"]}, "columns": COLS}, timeout=20).json()
        row = r["data"][0]["d"]
    except Exception:
        return None
    return dict(zip(COLS, row))


def yahoo_fund(sym: str) -> dict | None:
    """Last close (+ 1-month change), sum of the last 4 quarterly net profits, book value per share, 52-week range."""
    try:
        import yfinance as yf
        t = yf.Ticker(f"{sym}.CA")
        h = t.history(period="1y", auto_adjust=False)
        if h is None or h.empty:
            return None
        out = {"close": float(h["Close"].iloc[-1]), "date": h.index[-1].strftime("%Y-%m-%d"),
               "hi": float(h["High"].max()), "lo": float(h["Low"].min()),
               "m1": (float(h["Close"].iloc[-1]) / float(h["Close"].iloc[-22]) - 1) * 100 if len(h) > 22 else None}
        try:
            q = t.quarterly_income_stmt
            row = next((q.loc[k] for k in ("Net Income Common Stockholders", "Net Income") if k in q.index), None)
            vals = [float(v) for v in row.dropna().iloc[:4]] if row is not None else []
            out["ni4"] = sum(vals) if len(vals) == 4 else None
            out["q_end"] = row.dropna().index[0].strftime("%Y-%m-%d") if vals else None
        except Exception:
            out["ni4"] = None
        try:
            out["bv"] = float(t.info.get("bookValue")) if t.info.get("bookValue") else None
        except Exception:
            out["bv"] = None
        return out
    except Exception:
        return None


def _num(x: float) -> str:
    """Big EGP amounts in مليار / مليون, 1 decimal."""
    if abs(x) >= 1e9:
        return f"{x / 1e9:,.1f} مليار جنيه"
    return f"{x / 1e6:,.0f} مليون جنيه"


def _pct(x: float) -> str:
    return f"{'+' if x >= 0 else '−'}{abs(x):.0f}٪" if abs(x) >= 10 else f"{'+' if x >= 0 else '−'}{abs(x):.1f}٪"


def fair(eps: float, bv: float | None) -> dict | None:
    if not eps or eps <= 0:
        return None
    graham = math.sqrt(22.5 * eps * bv) if bv and bv > 0 else None
    pe = {k: eps * v for k, v in (("low", PE_LOW), ("mid", PE_MID), ("high", PE_HIGH))}
    mid = (graham + pe["mid"]) / 2 if graham else pe["mid"]
    low = min(pe["low"], graham) if graham else pe["low"]
    high = max(pe["high"], graham) if graham else pe["high"]
    return {"low": low, "mid": mid, "high": high, "graham": graham, "pe8": pe["mid"]}


def hook(d: dict) -> str:
    rg, ng, m1, y = d.get("rev_g"), d.get("ni_g"), d.get("m1"), d.get("yield")
    if rg is not None and ng is not None and rg >= 15 and ng < rg / 2:
        return f"إيراداتها زادت {_pct(rg)}… وصافي ربحها {_pct(ng)} بس. الفرق راح فين؟"
    if ng is not None and m1 is not None and ng >= 40 and m1 <= -8:
        return f"صافي ربحها زاد {_pct(ng)}… والسهم نازل {abs(m1):.0f}٪ في شهر. مين فيهم الصح؟"
    if d.get("hi") and d["price"] <= d["hi"] * 0.75 and ng is not None and ng > 0:
        return f"ربحها زاد {_pct(ng)}، والسهم تحت قمة السنة بـ {(1 - d['price'] / d['hi']) * 100:.0f}٪."
    if y is not None and y >= 6:
        return f"بتوزع {y:.1f}٪ على سعرها… والسوق مش مهتم. ليه؟"
    if d.get("lo") and d.get("pe") and d["price"] >= d["lo"] * 1.8:
        return f"السهم طلع {(d['price'] / d['lo'] - 1) * 100:.0f}٪ من قاع السنة… ولسه مكرره {d['pe']:.1f}."
    if d.get("pe"):
        return f"مكرر ربحيته {d['pe']:.1f}… والسؤال: الرقم ده رخيص ولا غالي على ربح بيتحرك {_pct(ng or 0)}؟"
    return "قبل ما تسأل «السهم ده رايح فين؟»… بص على أرقامه الأول."


def questions(d: dict) -> tuple[str, str]:
    ng, rg, y = d.get("ni_g"), d.get("rev_g"), d.get("yield")
    if rg is not None and ng is not None and ng < rg / 2:
        q1 = "الإيراد بيكبر والربح مش ماشي معاه: تكاليف؟ فوايد؟ ولا حاجة لمرة واحدة؟"
    elif ng is not None and ng >= 40:
        q1 = "الربح ده هيتكرر السنة الجاية، ولا كان فيه سبب مؤقت؟"
    else:
        q1 = "السوق شايف حاجة في الشركة دي إحنا مش شايفينها؟"
    if y is not None and y >= 5:
        q2 = f"توزيعات {y:.1f}٪ ومكرر {d['pe']:.1f}… فرصة ولا فخ؟" if d.get("pe") else f"توزيعات {y:.1f}٪… فرصة ولا فخ؟"
    elif d.get("fair") and d["price"] < d["fair"]["low"]:
        q2 = "السعر تحت أقل تقدير… السوق غلطان ولا الأرقام هتتغير؟"
    elif d.get("fair") and d["price"] > d["fair"]["high"]:
        q2 = "السعر فوق أعلى تقدير… السوق شايف نمو إحنا مش حاسبينه؟"
    else:
        q2 = "لو كنت شايل السهم ده، الأرقام دي تطمنك ولا تقلقك؟"
    return q1, q2


def build(sym: str) -> tuple[str | None, str]:
    """(card text or None, reason). Cached 3 h per stock."""
    sym = sym.upper()
    hit = CACHE.get(sym)
    if hit and time.time() - hit[0] < TTL and hit[1]:
        return hit[1], ""
    tv, yh = tv_fund(sym), yahoo_fund(sym)
    if not tv or not tv.get("close"):
        return None, "مش لاقي بيانات السهم ده على TradingView دلوقتي."
    if not yh:
        return None, "مش قادر أجيب بيانات Yahoo للسهم ده دلوقتي، فمش هطلع أرقام من مصدر واحد."
    price = tv["close"]
    if not _close(price, yh["close"], 0.005):
        return None, "المصدرين مش متفقين على آخر سعر للسهم، فمش هطلع البطاقة دلوقتي."
    d = {"price": price, "chg": tv.get("change"), "m1": yh.get("m1"), "date": yh["date"]}
    if _close(tv.get("price_52_week_high"), yh["hi"], 0.01) and _close(tv.get("price_52_week_low"), yh["lo"], 0.01):
        d["hi"], d["lo"] = tv["price_52_week_high"], tv["price_52_week_low"]
    ni_ok = _close(tv.get("net_income_ttm"), yh.get("ni4"), 0.02)
    bv_ok = _close(tv.get("book_value_per_share_fq"), yh.get("bv"), 0.02)
    eps = tv.get("earnings_per_share_basic_ttm") if ni_ok else None
    bv = tv.get("book_value_per_share_fq") if bv_ok else None
    d["rev_g"] = tv.get("total_revenue_yoy_growth_ttm")
    d["ni_g"] = tv.get("net_income_yoy_growth_ttm") if ni_ok else None
    dps = tv.get("dps_common_stock_prim_issue_fy")
    d["yield"] = dps / price * 100 if dps else None
    d["pe"] = price / eps if eps and eps > 0 else None
    fwd = tv.get("earnings_per_share_forecast_next_fy")
    d["fair"] = fair(eps, bv) if eps else None

    name = NAMES.get(sym) or tv.get("description") or sym
    L = [f"📌 <b>{name} {sym}</b>", "", f"📌 <b>{hook(d)}</b>", ""]
    s = f"📌 الإغلاق: {px(price)} جنيه"
    if d["chg"] is not None:
        s += f" ({_pct(d['chg'])})"
    if d.get("hi"):
        s += f"، وقمة السنة {px(d['hi'])} وقاعها {px(d['lo'])}"
    L += [s, ""]
    if tv.get("total_revenue_ttm"):
        L += [f"📌 إيرادات آخر 12 شهر: {_num(tv['total_revenue_ttm'])}"
              + (f" ({_pct(d['rev_g'])})" if d["rev_g"] is not None else ""), ""]
    if ni_ok:
        L += [f"📌 صافي الربح آخر 12 شهر: {_num(tv['net_income_ttm'])}"
              + (f" ({_pct(d['ni_g'])})" if d["ni_g"] is not None else ""), ""]
        if eps:
            L += [f"📌 ربحية السهم: {px(eps)} جنيه", ""]
    else:
        L += ["📌 صافي الربح وربحية السهم: المصدرين مش متفقين على آخر أرباح، فمش هكتب رقم.", ""]
    if dps:
        L += [f"📌 التوزيعات: {px(dps)} جنيه للسهم عن آخر سنة مالية، يعني {d['yield']:.1f}٪ على سعر النهارده", ""]
    else:
        L += ["📌 التوزيعات: مفيش توزيعات نقدية عن آخر سنة مالية", ""]
    if d["pe"]:
        s = f"📌 مكرر الربحية: {d['pe']:.1f}"
        if fwd and fwd > 0:
            s += f"، والمكرر المستقبلي {price / fwd:.1f} (على توقعات المحللين)"
        L += [s, ""]
    if d["fair"]:
        f = d["fair"]
        how = (f"جراهام {px(f['graham'])} + مكرر {PE_MID} = {px(f['pe8'])}، والطرفين مكرر {PE_LOW} و{PE_HIGH}"
               if f["graham"] else f"مكرر {PE_LOW} / {PE_MID} / {PE_HIGH} على ربحية السهم")
        L += [f"📌 السعر العادل (تقدير مش هدف): متحفظ {px(f['low'])} / عادل {px(f['mid'])} / متفائل {px(f['high'])} جنيه",
              f"   الطريقة: {how}. المكرر المستهدف افتراض مني.", ""]
    q1, q2 = questions(d)
    L += [f"📌 السؤال: {q1}", "", f"📌 ورأيك: {q2}", "",
          f"<i>المصادر: السعر من TradingView وYahoo Finance (متطابقين، إغلاق {d['date']})"
          + ("، صافي الربح متطابق في المصدرين" if ni_ok else "")
          + "، الإيرادات والنمو والتوزيعات والتوقعات من TradingView. "
          f"آخر فترة مالية: {tv.get('fiscal_period_current') or 'غير معروفة'}. ارجع لإفصاح الشركة قبل أي قرار.</i>",
          "", "<b>ليست توصية.</b>"]
    text = "\n".join(L)
    CACHE[sym] = (time.time(), text)
    return text, ""
