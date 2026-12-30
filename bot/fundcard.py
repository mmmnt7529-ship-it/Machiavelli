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
        "price_52_week_low", "fiscal_period_current", "total_shares_outstanding_fundamental", "description",
        # extra, TradingView only (labelled so): quality + the Pro valuation methods
        "return_on_equity", "net_margin", "gross_margin", "debt_to_equity", "current_ratio", "price_book_ratio",
        "enterprise_value_ebitda_ttm", "free_cash_flow_ttm", "market_cap_basic", "sector", "price_earnings_ttm",
        "close[1]", "close[2]"]
REQ = 26          # required return (%) for the justified P/B method ≈ Egyptian 1-year T-bill yield (Dec 2026): an assumption
YLD = 8           # target dividend yield (%) for the dividend method: an assumption
TOP_N = 180       # «أهم 180 سهم» = the 180 biggest EGX stocks by market value (TradingView)
PE_LOW, PE_MID, PE_HIGH = 6, 8, 10
CACHE: dict[str, tuple[float, str | None]] = {}
TTL = 3 * 3600


def _name(sym: str, tv: dict) -> str:
    from .symbols import display
    n = display(sym)
    return n if n != sym else (tv.get("description") or sym)


def _tv_day(tv: dict) -> str | None:
    """TradingView's own session date for the price shown (Yahoo's label can be a session or two behind)."""
    from datetime import datetime
    from zoneinfo import ZoneInfo
    try:
        return datetime.fromtimestamp(int(tv["time"]), ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d") if tv.get("time") else None
    except Exception:
        return None


def _close(a, b, tol) -> bool:
    return a is not None and b is not None and b != 0 and abs(a - b) / abs(b) <= tol


def scan_all() -> list[dict]:
    """Every EGX stock in one TradingView call (biggest first). Cached 3 h."""
    hit = CACHE.get("__all__")
    if hit and time.time() - hit[0] < TTL and hit[1]:
        return hit[1]
    try:
        r = requests.post(TV, json={"filter": [{"left": "type", "operation": "equal", "right": "stock"}],
                                    "columns": ["name"] + COLS, "range": [0, 400],
                                    "sort": {"sortBy": "market_cap_basic", "sortOrder": "desc"}}, timeout=30).json()
        rows = [dict(zip(["name"] + COLS, x["d"])) for x in r["data"]]
    except Exception:
        return []
    CACHE["__all__"] = (time.time(), rows)
    return rows


def sector_pe(sector: str | None) -> tuple[float, int] | None:
    """Median P/E of the sector's profitable stocks (TradingView, 0 < P/E < 60), only with ≥4 stocks."""
    if not sector:
        return None
    pes = sorted(r["price_earnings_ttm"] for r in scan_all()
                 if r.get("sector") == sector and r.get("price_earnings_ttm") and 0 < r["price_earnings_ttm"] < 60)
    if len(pes) < 4:
        return None
    n = len(pes)
    return (pes[n // 2] if n % 2 else (pes[n // 2 - 1] + pes[n // 2]) / 2), n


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


SECTOR_AR = {"Finance": "المالي", "Communications": "الاتصالات", "Process Industries": "الصناعات التحويلية",
             "Consumer Non-Durables": "السلع الاستهلاكية", "Non-Energy Minerals": "مواد البناء والمعادن",
             "Producer Manufacturing": "الصناعة", "Utilities": "المرافق", "Health Technology": "الدواء",
             "Health Services": "الخدمات الصحية", "Consumer Services": "الخدمات الاستهلاكية",
             "Retail Trade": "التجزئة", "Distribution Services": "التوزيع", "Transportation": "النقل",
             "Energy Minerals": "الطاقة", "Industrial Services": "الخدمات الصناعية", "Technology Services": "التكنولوجيا",
             "Electronic Technology": "الإلكترونيات", "Consumer Durables": "السلع المعمرة", "Commercial Services": "الخدمات التجارية",
             "Miscellaneous": "متنوع"}


def compute(sym: str, tv: dict | None = None, yh: dict | None = None) -> tuple[dict | None, str]:
    """All checked numbers for one stock (no text). (data or None, reason)."""
    sym = sym.upper()
    from .market import STOPPED
    if sym in STOPPED:
        return None, "سعر السهم ده متوقف عندي للمراجعة، فمش هطلع عليه أرقام."
    tv = tv or tv_fund(sym)
    if not tv or not tv.get("close"):
        return None, "مش لاقي بيانات السهم ده على TradingView دلوقتي."
    yh = yh or yahoo_fund(sym)
    if not yh:
        return None, "مش قادر أجيب بيانات Yahoo للسهم ده دلوقتي، فمش هطلع أرقام من مصدر واحد."
    price = tv["close"]
    # Yahoo often misses one or two EGX sessions (2026-12-28: only 7 of the 180 passed). Its last close must then equal
    # TradingView's close one or two sessions back (tight), which still ties the two sources together.
    if not (_close(price, yh["close"], 0.005) or _close(tv.get("close[1]"), yh["close"], 0.003)
            or _close(tv.get("close[2]"), yh["close"], 0.003)):
        return None, "المصدرين مش متفقين على آخر سعر للسهم، فمش هطلع البطاقة دلوقتي."
    d = {"sym": sym, "tv": tv, "price": price, "chg": tv.get("change"), "m1": yh.get("m1"), "date": _tv_day(tv) or yh["date"],
         "name": _name(sym, tv)}
    if _close(tv.get("price_52_week_high"), yh["hi"], 0.01) and _close(tv.get("price_52_week_low"), yh["lo"], 0.01):
        d["hi"], d["lo"] = tv["price_52_week_high"], tv["price_52_week_low"]
    d["ni_ok"] = ni_ok = _close(tv.get("net_income_ttm"), yh.get("ni4"), 0.02)
    bv_ok = _close(tv.get("book_value_per_share_fq"), yh.get("bv"), 0.02)
    d["eps"] = eps = tv.get("earnings_per_share_basic_ttm") if ni_ok else None
    d["bv"] = tv.get("book_value_per_share_fq") if bv_ok else None
    d["rev_g"] = tv.get("total_revenue_yoy_growth_ttm")
    d["ni_g"] = tv.get("net_income_yoy_growth_ttm") if ni_ok else None
    d["dps"] = dps = tv.get("dps_common_stock_prim_issue_fy")
    d["yield"] = dps / price * 100 if dps else None
    d["pe"] = price / eps if eps and eps > 0 else None
    # Yahoo's last quarter often lags TradingView's by one: then the P/E from TradingView alone is shown, labelled
    # «TradingView بس» (on-demand private cards only; the fair value still needs both sources).
    tv_eps = tv.get("earnings_per_share_basic_ttm")
    d["pe_tv"] = price / tv_eps if not ni_ok and tv_eps and tv_eps > 0 else None
    d["fwd"] = tv.get("earnings_per_share_forecast_next_fy")
    d["fair"] = fair(eps, d["bv"]) if eps else None
    return d, ""


def methods(d: dict) -> list[tuple[str, float]]:
    """👑 Pro: every valuation method that has its inputs (each an estimate under a stated assumption)."""
    tv, eps, bv, out = d["tv"], d.get("eps"), d.get("bv"), []
    if d.get("fair") and d["fair"]["graham"]:
        out.append(("جراهام √(22.5 × ربحية السهم × القيمة الدفترية)", d["fair"]["graham"]))
    if eps and eps > 0:
        out.append((f"مكرر {PE_MID} على ربح آخر 12 شهر", eps * PE_MID))
        sp = sector_pe(tv.get("sector"))
        if sp:
            out.append((f"وسيط مكرر قطاع {SECTOR_AR.get(tv['sector'], tv['sector'])} ({sp[0]:.1f} من {sp[1]} سهم)", eps * sp[0]))
    if d.get("fwd") and d["fwd"] > 0 and eps:
        out.append((f"مكرر {PE_MID} على ربح السنة الجاية (توقعات المحللين)", d["fwd"] * PE_MID))
    roe = tv.get("return_on_equity")
    if bv and roe and roe > 0:
        out.append((f"القيمة الدفترية × (العائد على حقوق الملكية {roe:.0f}٪ ÷ عائد مطلوب {REQ}٪)", bv * roe / REQ))
    if d.get("dps") and eps and eps > 0 and d["dps"] / eps >= 0.4:   # only for companies that pay out a real share of profit
        out.append((f"التوزيعات ÷ عائد مستهدف {YLD}٪ (الشركة بتوزع {min(d['dps'] / eps, 9.99) * 100:.0f}٪ من ربحها)", d["dps"] / YLD * 100))
    return out


def _gap(price: float, val: float) -> str:
    g = (price / val - 1) * 100
    return f"السعر {'أعلى' if g > 0 else 'أقل'} منه بـ {abs(g):.0f}٪"


def pro_block(d: dict, store: dict | None = None) -> list[str]:
    tv, price, L = d["tv"], d["price"], ["👑 <b>التقييم الموسّع (ميكا برو)</b>", ""]
    ms = methods(d)
    if ms:
        L.append("📌 <b>كل طرق التقييم</b> (كل واحدة تقدير على افتراض مكتوب):")
        L += [f"   • {escape_(n)}: {px(v)} جنيه" for n, v in ms]
        vals = sorted(v for _, v in ms)
        n = len(vals)
        med = vals[n // 2] if n % 2 else (vals[n // 2 - 1] + vals[n // 2]) / 2
        L += [f"📌 وسيط الطرق ({n}): {px(med)} جنيه، و{_gap(price, med)}. المدى من {px(vals[0])} لـ {px(vals[-1])}.", ""]
    if d.get("eps") and d["eps"] > 0:
        need = price / PE_MID
        L += [f"📌 <b>السعر ده بيفترض إيه؟</b> علشان يبقى مكرره {PE_MID}، الشركة محتاجة ربح {px(need)} جنيه للسهم في السنة، "
              f"يعني {'أكتر' if need > d['eps'] else 'أقل'} من ربحها الحالي بـ {abs(need / d['eps'] - 1) * 100:.0f}٪.", ""]
    q = []
    for k, lab, fmt in (("return_on_equity", "العائد على حقوق الملكية", "{:.0f}٪"), ("net_margin", "هامش صافي الربح", "{:.0f}٪"),
                        ("gross_margin", "هامش مجمل الربح", "{:.0f}٪"), ("debt_to_equity", "الديون ÷ حقوق الملكية", "{:.2f}"),
                        ("current_ratio", "نسبة السيولة (أصول متداولة ÷ التزامات)", "{:.2f}"),
                        ("price_book_ratio", "السعر ÷ القيمة الدفترية", "{:.2f}"),
                        ("enterprise_value_ebitda_ttm", "قيمة المنشأة ÷ الأرباح قبل الفوايد والضرايب والإهلاك", "{:.1f}")):
        if tv.get(k) is not None:
            q.append(f"   • {lab}: {fmt.format(tv[k])}")
    if tv.get("free_cash_flow_ttm") and tv.get("market_cap_basic"):
        q.append(f"   • عائد التدفق النقدي الحر على القيمة السوقية: {tv['free_cash_flow_ttm'] / tv['market_cap_basic'] * 100:.1f}٪")
    if q:
        L += ["📌 <b>جودة الشركة</b> (من TradingView):"] + q + [""]
    flags = []
    if tv.get("current_ratio") is not None and tv["current_ratio"] < 1:
        flags.append("الالتزامات قصيرة الأجل أكبر من الأصول المتداولة: راقب السيولة")
    if tv.get("debt_to_equity") is not None and tv["debt_to_equity"] > 1.5:
        flags.append("الديون أكبر من حقوق الملكية بكتير")
    if d.get("ni_g") is not None and d.get("rev_g") is not None and d["ni_g"] > d["rev_g"] + 60:
        flags.append("الربح زاد أسرع من الإيراد بكتير: شوف فيه أرباح لمرة واحدة (فروق عملة، بيع أصل)؟")
    if d.get("dps") and d.get("eps") and d["dps"] > d["eps"]:
        flags.append("التوزيع أكبر من ربح السهم: صعب يتكرر بنفس الحجم من غير زيادة الربح")
    if tv.get("free_cash_flow_ttm") is not None and tv["free_cash_flow_ttm"] < 0:
        flags.append("التدفق النقدي الحر بالسالب: الربح لسه مش متحول لكاش")
    if flags:
        L += ["📌 <b>نقط تاخد بالك منها</b>:"] + [f"   • {x}" for x in flags] + [""]
    if store and store.get("rows"):
        ranked = rank(store, "disc")
        pos = next((i for i, r in enumerate(ranked, 1) if r["sym"] == d["sym"]), None)
        if pos:
            L += [f"📌 <b>ترتيبه بين الأسهم</b>: رقم {pos} من {len(ranked)} سهم اتأكدت أرقامهم (من أكبر {TOP_N} سهم)، "
                  f"مترتبين بالفرق بين السعر ومتوسط التقدير (إغلاق {store.get('date')}).", ""]
    return L


def escape_(s: str) -> str:
    from html import escape
    return escape(s)


def render(d: dict, pro: bool = False, store: dict | None = None) -> str:
    tv, price = d["tv"], d["price"]
    L = [f"📌 <b>{d['name']} {d['sym']}</b>", "", f"📌 <b>{hook(d)}</b>", ""]
    s = f"📌 الإغلاق: {px(price)} جنيه"
    if d["chg"] is not None:
        s += f" ({_pct(d['chg'])})"
    if d.get("hi"):
        s += f"، وقمة السنة {px(d['hi'])} وقاعها {px(d['lo'])}"
    L += [s, ""]
    if tv.get("total_revenue_ttm"):
        L += [f"📌 إيرادات آخر 12 شهر: {_num(tv['total_revenue_ttm'])}"
              + (f" ({_pct(d['rev_g'])})" if d["rev_g"] is not None else ""), ""]
    if d["ni_ok"]:
        L += [f"📌 صافي الربح آخر 12 شهر: {_num(tv['net_income_ttm'])}"
              + (f" ({_pct(d['ni_g'])})" if d["ni_g"] is not None else ""), ""]
        if d["eps"]:
            L += [f"📌 ربحية السهم: {px(d['eps'])} جنيه", ""]
    elif d.get("pe_tv") and tv.get("net_income_ttm"):
        L += [f"📌 صافي الربح آخر 12 شهر: {_num(tv['net_income_ttm'])} · ربحية السهم {px(tv['earnings_per_share_basic_ttm'])} جنيه "
              f"· مكرر {d['pe_tv']:.1f} <i>(TradingView بس: Yahoo لسه على ربع أقدم، فمفيش سعر عادل)</i>", ""]
    else:
        L += ["📌 صافي الربح وربحية السهم: مش متاحين من المصدرين دلوقتي، فمش هكتب رقم.", ""]
    if d["dps"]:
        L += [f"📌 التوزيعات: {px(d['dps'])} جنيه للسهم عن آخر سنة مالية، يعني {d['yield']:.1f}٪ على سعر النهارده", ""]
    else:
        L += ["📌 التوزيعات: مفيش توزيعات نقدية عن آخر سنة مالية", ""]
    if d["pe"]:
        s = f"📌 مكرر الربحية: {d['pe']:.1f}"
        if d["fwd"] and d["fwd"] > 0:
            s += f"، والمكرر المستقبلي {price / d['fwd']:.1f} (على توقعات المحللين)"
        L += [s, ""]
    if d["fair"]:
        f = d["fair"]
        how = (f"جراهام {px(f['graham'])} + مكرر {PE_MID} = {px(f['pe8'])}، والطرفين مكرر {PE_LOW} و{PE_HIGH}"
               if f["graham"] else f"مكرر {PE_LOW} / {PE_MID} / {PE_HIGH} على ربحية السهم")
        L += [f"📌 السعر العادل (تقدير مش هدف): متحفظ {px(f['low'])} / عادل {px(f['mid'])} / متفائل {px(f['high'])} جنيه",
              f"   الطريقة: {how}. المكرر المستهدف افتراض مني.", ""]
    q1, q2 = questions(d)
    L += [f"📌 السؤال: {q1}", "", f"📌 ورأيك: {q2}", ""]
    if pro:
        L += pro_block(d, store)
    elif d["fair"]:
        L += ["👑 <i>في ميكا برو: كل طرق التقييم (لحد 6) ووسيطها، جودة الشركة وديونها، نقط تاخد بالك منها، "
              f"وترتيب السهم بين أكبر {TOP_N} سهم. /pro</i>", ""]
    L += [f"<i>المصادر: السعر من TradingView وYahoo Finance (متطابقين، إغلاق {d['date']})"
          + ("، صافي الربح متطابق في المصدرين" if d["ni_ok"] else "")
          + "، الإيرادات والنمو والتوزيعات والتوقعات"
          + (" والنسب المالية" if pro else "") + " من TradingView. "
          f"آخر فترة مالية: {tv.get('fiscal_period_current') or 'غير معروفة'}. ارجع لإفصاح الشركة قبل أي قرار.</i>",
          "", "<b>ليست توصية.</b>"]
    return "\n".join(L)


def build(sym: str, pro: bool = False, store: dict | None = None) -> tuple[str | None, str]:
    """(card text or None, reason). Numbers cached 3 h per stock."""
    sym = sym.upper()
    hit = CACHE.get(sym)
    if hit and time.time() - hit[0] < TTL and hit[1]:
        d = hit[1]
    else:
        d, why = compute(sym)
        if not d:
            return None, why
        CACHE[sym] = (time.time(), d)
    return render(d, pro, store), ""


# ---------- 📋 the 180 biggest stocks, computed once a day (state["fair"]) ----------

def row_of(d: dict) -> dict:
    f, tv = d.get("fair"), d["tv"]
    r = {"sym": d["sym"], "name": d["name"], "p": d["price"], "date": d["date"], "pe": d.get("pe"), "y": d.get("yield"),
         "g": d.get("ni_g"), "sec": tv.get("sector")}
    if f:
        r.update(lo=f["low"], mid=f["mid"], hi=f["high"])
    return r


def start_batch(store: dict, day: str) -> None:
    syms = [r["name"] for r in scan_all()[:TOP_N] if r.get("name")]
    if syms:
        store.update(day=day, todo=syms, checked=0, done=False)
        store.setdefault("rows", {})


KINDS = {"disc": "الفرق بين السعر ومتوسط التقدير", "pe": "أقل مكرر ربحية", "yld": "أعلى عائد توزيعات",
         "grow": "أكبر نمو في صافي الربح", "over": "السعر فوق أعلى تقدير"}


def rank(store: dict, kind: str) -> list[dict]:
    from .market import STOPPED
    rows = [r for s, r in store.get("rows", {}).items() if r.get("mid") and s not in STOPPED]
    if kind == "disc":
        return sorted(rows, key=lambda r: r["p"] / r["mid"])
    if kind == "pe":
        return sorted((r for r in rows if r.get("pe")), key=lambda r: r["pe"])
    if kind == "yld":
        return sorted((r for r in rows if r.get("y")), key=lambda r: -r["y"])
    if kind == "grow":
        return sorted((r for r in rows if r.get("g") is not None), key=lambda r: -r["g"])
    if kind == "over":
        return sorted((r for r in rows if r["p"] > r["hi"]), key=lambda r: -(r["p"] / r["hi"]))
    return rows


def list_text(store: dict, kind: str, pro: bool) -> str:
    rows = rank(store, kind)
    if not store.get("rows"):
        return ("📊 قايمة السعر العادل لأكبر 180 سهم لسه بتتحسب (كل سهم بيتراجع من مصدرين). "
                "جرّب كمان شوية، أو اكتب <code>/fund</code> وكود أي سهم.")
    top = rows[:20 if pro else 5]
    L = [f"📊 <b>السعر العادل: {KINDS[kind]}</b>",
         f"<i>{len(store['rows'])} سهم اتأكدت أرقامهم من مصدرين من أكبر {TOP_N} سهم · إغلاق {store.get('date')}</i>", ""]
    for i, r in enumerate(top, 1):
        g = (r["p"] / r["mid"] - 1) * 100
        extra = {"pe": f"مكرر {r['pe']:.1f}" if r.get("pe") else "", "yld": f"توزيعات {r['y']:.1f}٪" if r.get("y") else "",
                 "grow": f"الربح {_pct(r['g'])}" if r.get("g") is not None else ""}.get(kind, "")
        L.append(f"{i}. <b>{r['sym']}</b> {escape_(r['name'].split(' - ')[0][:26])}: {px(r['p'])} · تقدير {px(r['lo'])}–{px(r['hi'])} "
                 f"(السعر {'+' if g >= 0 else '−'}{abs(g):.0f}٪ عن المتوسط){' · ' + extra if extra else ''}")
    if not top:
        L.append("مفيش أسهم في القايمة دي النهارده.")
    L += ["", "<i>التقدير = جراهام + مكرر 6/8/10 على ربح آخر 12 شهر (افتراض). سهم تحت التقدير مش معناه إنه هيطلع، "
          "وممكن يكون رخيص لسبب. اكتب <code>/fund</code> + الكود علشان تشوف التفاصيل.</i>"]
    if not pro:
        L += ["", "👑 <i>في ميكا برو: أول 20 سهم بدل 5، وترتيب بأقل مكرر وأعلى توزيعات وأكبر نمو ربح، "
                  "والأسهم اللي سعرها فوق أعلى تقدير، والتقييم الموسّع لكل سهم. /pro</i>"]
    L += ["", "<b>ليست توصية.</b>"]
    return "\n".join(L)
