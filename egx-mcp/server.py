"""EGX market data MCP server for Claude (custom connector).

Run: python server.py   -> serves Streamable HTTP at /mcp on $PORT (default 8000).
"""
from __future__ import annotations

import logging
import os
from datetime import datetime, timezone

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from starlette.requests import Request
from starlette.responses import JSONResponse

import analysis as A
import data as D
import speculation as S
from concurrent.futures import ThreadPoolExecutor

log = logging.getLogger("egx-mcp")

mcp = FastMCP(
    name="EGX Egyptian Stocks",
    instructions=(
        "أدوات بيانات البورصة المصرية (EGX) من Yahoo Finance. الأسعار بالجنيه المصري "
        "وقد تتأخر حتى 15 دقيقة أو يوم. استخدم رموز البورصة المصرية مثل COMI أو TMGH. "
        "اذكر دائماً تاريخ آخر سعر. لو ظهرت حركة يومية مريبة (suspicious_one_day_moves) "
        "فغالباً أسهم مجانية أو تجزئة غير معدّلة: نبّه المستخدم ولا تعاملها كخسارة/ربح حقيقي."
    ),
    host="0.0.0.0",
    port=int(os.environ.get("PORT", "8000")),
    stateless_http=True,
    json_response=True,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)


def _err(symbol: str, e: Exception) -> dict:
    return {"symbol": symbol, "error": str(e)}


def _index():
    try:
        return D.benchmark("2y")
    except Exception:
        return None


@mcp.tool()
def egx_symbols() -> dict:
    """قائمة بأشهر رموز الأسهم المصرية وأسماء شركاتها (ليست قائمة EGX30 الرسمية)."""
    return {"symbols": D.KNOWN_SYMBOLS,
            "note": "أي سهم مقيد في البورصة المصرية يعمل برمزه حتى لو مش في القائمة."}


@mcp.tool()
def egx_quote(symbols: list[str]) -> list[dict]:
    """آخر سعر وتغير يومي وأعلى/أدنى 52 أسبوع وقيمة التداول لسهم أو أكثر.
    symbols: رموز البورصة المصرية مثل ["COMI", "TMGH"]."""
    out = []
    for s in symbols[:30]:
        try:
            t = A.technicals(D.history(s, "1y"))
            out.append({"symbol": s.upper(), "name": D.KNOWN_SYMBOLS.get(s.upper()),
                        "date": t["last_date"], "close_egp": t["close"],
                        "change_1d_pct": t["change_1d_pct"], "return_1m_pct": t["return_pct"]["1m"],
                        "high_52w": t["high_52w"], "low_52w": t["low_52w"],
                        "avg_traded_value_20d_egp": t["liquidity"]["avg_traded_value_20d_egp"]})
        except Exception as e:
            out.append(_err(s, e))
    return out


@mcp.tool()
def egx_technicals(symbol: str) -> dict:
    """تحليل فني كامل لسهم مصري: العوائد، متوسط 50 و200 يوم، RSI، الدعم والمقاومة،
    التذبذب، السيولة (متوسط قيمة التداول اليومي)، والأداء مقابل سلة الأسهم القيادية (بديل EGX30)."""
    try:
        return {"symbol": symbol.upper(), "name": D.KNOWN_SYMBOLS.get(symbol.upper()),
                **A.technicals(D.history(symbol, "2y"), _index())}
    except Exception as e:
        return _err(symbol, e)


@mcp.tool()
def egx_price_history(symbol: str, period: str = "1y", every_n_days: int = 1) -> dict:
    """سجل أسعار الإغلاق وقيمة التداول اليومية لرسم شارت.
    period: 1mo, 3mo, 6mo, 1y, 2y, 5y, max. every_n_days: خذ يوم كل N يوم لتقليل الحجم (5 = أسبوعي)."""
    try:
        df = D.history(symbol, period)
        n = max(1, int(every_n_days))
        if len(df) > 600 and n == 1:
            n = len(df) // 300 + 1
        df = df.iloc[::-1][::n].iloc[::-1]
        rows = [{"date": d.strftime("%Y-%m-%d"), "close": round(float(r.Close), 3),
                 "volume": int(r.Volume), "value_egp": round(float(r.Close * r.Volume))}
                for d, r in df.iterrows()]
        return {"symbol": symbol.upper(), "period": period, "step_days": n, "rows": rows}
    except Exception as e:
        return _err(symbol, e)


@mcp.tool()
def egx_fundamentals(symbol: str) -> dict:
    """الأساسيات المالية لسهم مصري: القيمة السوقية، مكرر الربحية، مضاعف القيمة الدفترية،
    عائد التوزيع، العائد على حقوق الملكية، الديون، الهوامش، وآخر 4 أرباع (إيرادات وصافي ربح).
    بيانات Yahoo للشركات المصرية ناقصة أحياناً: الحقل الفاضي = غير متاح، ويُفضّل مراجعة القوائم الرسمية."""
    try:
        i = D.info(symbol)
        keys = {
            "longName": "name", "sector": "sector", "industry": "industry",
            "currency": "currency", "marketCap": "market_cap", "sharesOutstanding": "shares_outstanding",
            "floatShares": "float_shares", "trailingPE": "pe_trailing", "forwardPE": "pe_forward",
            "priceToBook": "price_to_book", "bookValue": "book_value_per_share",
            "trailingEps": "eps_trailing", "dividendYield": "dividend_yield",
            "dividendRate": "dividend_per_share", "payoutRatio": "payout_ratio",
            "returnOnEquity": "roe", "returnOnAssets": "roa", "debtToEquity": "debt_to_equity",
            "profitMargins": "net_margin", "operatingMargins": "operating_margin",
            "grossMargins": "gross_margin", "revenueGrowth": "revenue_growth_yoy",
            "earningsGrowth": "earnings_growth_yoy", "totalCash": "total_cash",
            "totalDebt": "total_debt", "totalRevenue": "revenue_ttm", "netIncomeToCommon": "net_income_ttm",
            "freeCashflow": "free_cash_flow", "heldPercentInsiders": "insiders_pct",
            "heldPercentInstitutions": "institutions_pct",
        }
        f = {v: i.get(k) for k, v in keys.items() if i.get(k) is not None}
        q = D.quarterly_income(symbol)
        quarters = []
        if not q.empty:
            for col in list(q.columns)[:4]:
                row = {"quarter_end": str(col)[:10]}
                for lbl, name in [("Total Revenue", "revenue"), ("Operating Income", "operating_income"),
                                  ("Net Income", "net_income"), ("Diluted EPS", "eps")]:
                    if lbl in q.index:
                        v = q.at[lbl, col]
                        row[name] = None if v != v else float(v)
                quarters.append(row)
        return {"symbol": symbol.upper(), "fundamentals": f, "last_quarters": quarters,
                "missing": [v for v in keys.values() if v not in f]}
    except Exception as e:
        return _err(symbol, e)


@mcp.tool()
def egx_usd_performance(symbol: str) -> dict:
    """أداء السهم بالجنيه مقابل أداؤه بالدولار (بعد احتساب تغير سعر صرف الجنيه).
    يوضح هل الارتفاع حقيقي أم مجرد تعويض عن تراجع العملة."""
    try:
        return {"symbol": symbol.upper(),
                **A.usd_returns(D.history(symbol, "2y"), D.history(D.USD_EGP, "2y"))}
    except Exception as e:
        return _err(symbol, e)


@mcp.tool()
def egx_market_overview() -> dict:
    """حالة السوق: مستوى EGX30 الرسمي الحالي، واتجاه وعوائد سلة الأسهم القيادية، وسعر الدولار مقابل الجنيه."""
    out = {}
    try:
        out["egx30_official_level"] = D.egx30_level()
        t = A.technicals(D.benchmark("2y"))
        out["large_cap_basket"] = {
            "note": "سلة متساوية الأوزان من: " + ", ".join(D.BENCHMARK_BASKET) + " (Yahoo لا يوفر تاريخ EGX30)",
            **{k: t[k] for k in ["last_date", "change_1d_pct", "return_pct", "above_sma50",
                                 "above_sma200", "rsi14", "pct_from_52w_high"]}}
    except Exception as e:
        out["large_cap_basket"] = {"error": str(e)}
    try:
        fx = D.history(D.USD_EGP, "1y")["Close"]
        out["usd_egp"] = {"date": fx.index[-1].strftime("%Y-%m-%d"), "rate": round(float(fx.iloc[-1]), 4),
                          "change_1m_pct": A.ret(fx, 21), "change_1y_pct": A.ret(fx, 252)}
    except Exception as e:
        out["usd_egp"] = {"error": str(e)}
    return out


@mcp.tool()
def egx_screen(symbols: list[str], min_avg_traded_value_egp: float = 5_000_000,
               require_above_sma200: bool = True, max_pe: float | None = None,
               require_positive_earnings: bool = True, max_debt_to_equity: float | None = None,
               max_rsi: float | None = None) -> dict:
    """فلترة قائمة أسهم مصرية بقواعد محددة (سيولة، اتجاه، تقييم، ربحية، ديون، RSI).
    يرجع لكل سهم: كل قاعدة ناجح/راسب/غير متاح، والنتيجة النهائية."""
    idx = _index()
    results = []
    for s in symbols[:40]:
        try:
            t = A.technicals(D.history(s, "2y"), idx)
            i = D.info(s)
            checks = {}
            tv = t["liquidity"]["avg_traded_value_20d_egp"]
            checks["liquidity"] = None if tv is None else tv >= min_avg_traded_value_egp
            if require_above_sma200:
                checks["above_sma200"] = t["above_sma200"]
            pe, eps, de = i.get("trailingPE"), i.get("trailingEps"), i.get("debtToEquity")
            if require_positive_earnings:
                checks["positive_earnings"] = None if eps is None else eps > 0
            if max_pe is not None:
                checks["pe_below_max"] = None if pe is None else pe <= max_pe
            if max_debt_to_equity is not None:
                # Yahoo reports debtToEquity as a percentage (150 = 1.5x)
                checks["debt_to_equity_ok"] = None if de is None else de / 100 <= max_debt_to_equity
            if max_rsi is not None:
                checks["rsi_ok"] = None if t["rsi14"] is None else t["rsi14"] <= max_rsi
            failed = [k for k, v in checks.items() if v is False]
            unknown = [k for k, v in checks.items() if v is None]
            verdict = "راسب" if failed else ("يحتاج مراجعة" if unknown else "ناجح")
            results.append({"symbol": s.upper(), "name": D.KNOWN_SYMBOLS.get(s.upper()),
                            "close": t["close"], "avg_traded_value_20d_egp": tv,
                            "pe": pe, "rsi14": t["rsi14"], "return_3m_pct": t["return_pct"]["3m"],
                            "checks": checks, "failed": failed, "unknown": unknown, "verdict": verdict})
        except Exception as e:
            results.append(_err(s, e))
    order = {"ناجح": 0, "يحتاج مراجعة": 1, "راسب": 2}
    results.sort(key=lambda r: order.get(r.get("verdict"), 3))
    return {"rules": {"min_avg_traded_value_egp": min_avg_traded_value_egp,
                      "require_above_sma200": require_above_sma200, "max_pe": max_pe,
                      "require_positive_earnings": require_positive_earnings,
                      "max_debt_to_equity": max_debt_to_equity, "max_rsi": max_rsi},
            "results": results}


@mcp.tool()
def egx_portfolio(holdings: list[dict], max_position_pct: float = 20.0) -> dict:
    """تحليل محفظة أسهم مصرية. holdings: [{"symbol": "COMI", "shares": 100, "avg_cost": 80.5}]
    (avg_cost اختياري). يرجع القيمة الحالية، وزن كل سهم وكل قطاع، الربح/الخسارة، المراكز المتركزة،
    وعدد أيام التداول اللازمة للخروج من كل مركز بدون الضغط على السعر."""
    rows, total = [], 0.0
    for h in holdings[:50]:
        s = str(h.get("symbol", "")).upper()
        try:
            df = D.history(s, "1y")
            t = A.technicals(df)
            qty = float(h.get("shares", 0))
            val = qty * t["close"]
            total += val
            cost = h.get("avg_cost")
            rows.append({"symbol": s, "name": D.KNOWN_SYMBOLS.get(s), "shares": qty,
                         "price": t["close"], "value_egp": round(val, 2),
                         "pnl_pct": None if not cost else round((t["close"] / float(cost) - 1) * 100, 2),
                         "sector": D.info(s).get("sector"),
                         "avg_traded_value_20d_egp": t["liquidity"]["avg_traded_value_20d_egp"],
                         "days_to_exit_at_10pct_of_volume": A.days_to_exit(
                             val, t["liquidity"]["avg_traded_value_20d_egp"] or 0)})
        except Exception as e:
            rows.append(_err(s, e))
    sectors: dict[str, float] = {}
    for r in rows:
        if "value_egp" in r:
            r["weight_pct"] = round(r["value_egp"] / total * 100, 2) if total else None
            sec = r.get("sector") or "غير معروف"
            sectors[sec] = sectors.get(sec, 0) + r["value_egp"]
    rows.sort(key=lambda r: r.get("value_egp", 0), reverse=True)
    return {"total_value_egp": round(total, 2), "positions": rows,
            "sector_weights_pct": {k: round(v / total * 100, 2) for k, v in sectors.items()} if total else {},
            "over_concentrated": [r["symbol"] for r in rows if (r.get("weight_pct") or 0) > max_position_pct],
            "hard_to_exit": [r["symbol"] for r in rows if (r.get("days_to_exit_at_10pct_of_volume") or 0) > 5]}


def _spec_one(sym: str) -> dict:
    sym = sym.upper()
    try:
        i = D.info(sym)
        r = S.analyze(D.history(sym, "1y"), i.get("sharesOutstanding"), i.get("marketCap"), i.get("trailingEps"))
        name = D.KNOWN_SYMBOLS.get(sym) or D.SPECULATIVE_UNIVERSE.get(sym) or i.get("longName")
        return {"symbol": sym, "name": name, **r}
    except Exception as e:
        return _err(sym, e)


@mcp.tool()
def egx_speculation_radar(symbols: list[str] | None = None, top: int = 15,
                          stage: str | None = None) -> dict:
    """رادار المضاربة: يمسح الأسهم ويكشف بصمات صناع السوق من بيانات السعر والحجم.
    يصنّف كل سهم لمرحلة: "تجميع هادي" (حد بيجمّع قبل التحريك)، "انطلاق" (بداية التحريك)،
    "ذروة مضاربة" (متأخر، خطر)، "تصريف" (المضارب بيبيع للناس)، "مراقبة" (نشاط غير عادي محتاج تأكيد)، أو "خامل".
    ويدي heat_score من 0 لـ 100 وإشارات وفخاخ وخطة (وقف خسارة).
    symbols: اتركها فاضية لمسح القائمة الافتراضية (أسهم قيادية + أسهم مضاربة صغيرة)، أو حدد رموز.
    stage: فلتر اختياري على مرحلة واحدة (مثلاً "تجميع هادي").
    التحليل من بيانات يومية فقط (مش دفتر أوامر)، فهو احتمالات مش يقين."""
    syms = [s.upper() for s in (symbols or list(D.KNOWN_SYMBOLS) + list(D.SPECULATIVE_UNIVERSE))][:80]
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = list(ex.map(_spec_one, syms))
    ok = [r for r in res if "stage" in r]
    if stage:
        ok = [r for r in ok if r["stage"] == stage]
    order = {"تجميع هادي": 0, "انطلاق": 1, "مراقبة": 2, "ذروة مضاربة": 3, "تصريف": 4, "خامل": 5}
    ok.sort(key=lambda r: (order.get(r["stage"], 5), -r["heat_score"]))
    groups: dict[str, list] = {}
    for r in ok:
        groups.setdefault(r["stage"], []).append(r["symbol"])
    return {"scanned": len(syms), "by_stage": groups,
            "results": ([r for r in ok if r["stage"] != "خامل"]
                        + sorted([r for r in ok if r["stage"] == "خامل"], key=lambda r: -r["heat_score"]))[:top],
            "errors": [r for r in res if "error" in r],
            "how_to_read": "الأفضلية: تجميع هادي ثم انطلاق، والمراقبة تستنى تأكيد. ذروة وتصريف = ابعد أو اخرج. "
                           "أي سهم عليه traps اقرأها قبل أي قرار."}


@mcp.tool()
def egx_speculation_check(symbol: str) -> dict:
    """فحص مضاربة تفصيلي لسهم واحد: المرحلة، heat_score، كل المؤشرات (الحجم مقابل المتوسط،
    OBV، الحدود السعرية، أيام الصعود المتتالية، الذيول العلوية، التداول كنسبة من الأسهم)،
    والفخاخ، وخطة بوقف خسارة."""
    return _spec_one(symbol)


def _readiness(r: dict) -> float:
    """How ready a stock looks for a +10% move. Rewards hidden accumulation,
    rising volume and a price sitting just under its 60-day high; punishes traps."""
    m = r["metrics"]
    st = r["stage"]
    score = {"انطلاق": 35, "تجميع هادي": 30, "مراقبة": 15}.get(st, 0)
    obv = m.get("obv_slope_20d") or 0
    score += max(0, min(obv, 1.5)) * 10                                  # up to 15
    vt = m.get("volume_trend_20d_vs_prior_100d") or 0
    score += max(0, min(vt - 1, 2)) * 6                                  # up to 12
    v5 = m.get("volume_vs_avg_5d") or 0
    score += max(0, min(v5 - 1, 2)) * 4                                  # up to 8
    off = m.get("pct_off_60d_high")
    if off is not None and -8 <= off <= 0:
        score += 12 - abs(off)                                           # up to 12
    rsi = m.get("rsi14") or 50
    if 50 <= rsi <= 70:
        score += 8
    elif rsi > 75:
        score -= 10
    if (m.get("avg_close_location_5d") or 0) > 0.2:
        score += 5
    if (m.get("pct_above_sma20") or 0) > 15:
        score -= 10
    score -= 15 * len(r.get("traps", []))
    return round(score, 1)


@mcp.tool()
def egx_daily_picks(top: int = 5, min_avg_traded_value_egp: float = 5_000_000,
                    target_pct: float = 10.0) -> dict:
    """ترشيحات اليوم: أكتر الأسهم المصرية جاهزية لصعود target_pct% (افتراضي 10%)
    بناءً على بصمات التجميع (OBV، تصاعد الحجم، قرب السعر من قمة 60 يوم، مرحلة الرادار)
    مع استبعاد الفخاخ والسيولة الضعيفة. لكل سهم: سبب الترشيح، منطقة دخول، وقف خسارة، هدف،
    ونسبة العائد للمخاطرة. شغّلها قبل فتح السوق. احتمالات من بيانات يومية، مش يقين ولا توصية."""
    syms = list(D.KNOWN_SYMBOLS) + list(D.SPECULATIVE_UNIVERSE)
    with ThreadPoolExecutor(max_workers=8) as ex:
        res = [r for r in ex.map(_spec_one, syms) if "stage" in r]
    picks = []
    for r in res:
        m = r["metrics"]
        if r["stage"] in ("ذروة مضاربة", "تصريف"):
            continue
        if (m.get("avg_traded_value_20d_egp") or 0) < min_avg_traded_value_egp:
            continue
        score = _readiness(r)
        if score < 25:
            continue
        why = list(r["signals"])
        if (m.get("obv_slope_20d") or 0) > 0.5 and not any("OBV" in w for w in why):
            why.append("فلوس داخلة في السهم (OBV طالع بقوة) من غير ما السعر يطير")
        if (m.get("volume_trend_20d_vs_prior_100d") or 0) > 1.5:
            why.append(f"حجم آخر شهر {m['volume_trend_20d_vs_prior_100d']} مرة اللي قبله")
        off = m.get("pct_off_60d_high")
        if off is not None and -8 <= off <= 0:
            why.append(f"قريب {abs(off)}% من قمة 60 يوم: لو كسرها بحجم ممكن ينطلق")
        close = m["close"]
        stop = m.get("stop_candidate") or round(close * 0.94, 3)
        stop = min(stop, round(close * 0.97, 3))
        risk = (close - stop) / close * 100
        target = round(close * (1 + target_pct / 100), 3)
        picks.append({
            "symbol": r["symbol"], "name": r["name"], "stage": r["stage"],
            "readiness_score": score, "close": close, "date": m["date"],
            "why": why, "traps": r["traps"],
            "warning": "وقف الخسارة بعيد: قلل حجم المركز" if risk > 7 else None,
            "entry_zone": [round(close * 0.98, 3), round(close * 1.02, 3)],
            "stop_loss": stop, "target": target,
            "risk_pct": round(risk, 2), "reward_to_risk": round(target_pct / risk, 2) if risk > 0 else None,
            "volume_vs_avg_5d": m.get("volume_vs_avg_5d"),
            "obv_slope_20d": m.get("obv_slope_20d"),
            "pct_off_60d_high": m.get("pct_off_60d_high"),
            "avg_traded_value_20d_egp": m.get("avg_traded_value_20d_egp"),
        })
    picks.sort(key=lambda p: -p["readiness_score"])
    avoid = sorted([r for r in res if r["stage"] in ("ذروة مضاربة", "تصريف")],
                   key=lambda r: -r["heat_score"])
    return {"scanned": len(syms), "data_date": max((r["metrics"]["date"] for r in res), default=None),
            "picks": picks[:top],
            "avoid": [{"symbol": r["symbol"], "name": r["name"], "stage": r["stage"],
                       "why": r["signals"] + r["traps"]} for r in avoid[:8]],
            "note": "لو مفيش picks يبقى مفيش فرصة واضحة النهارده، وده في حد ذاته معلومة: متدخلش عشان تدخل."}


@mcp.custom_route("/", methods=["GET"])
async def health(_: Request) -> JSONResponse:
    return JSONResponse({"ok": True, "service": "egx-mcp", "mcp_endpoint": "/mcp",
                         "time": datetime.now(timezone.utc).isoformat()})


@mcp.custom_route("/selftest", methods=["GET"])
async def selftest(_: Request) -> JSONResponse:
    try:
        t = A.technicals(D.history("COMI", "1y"))
        return JSONResponse({"ok": True, "COMI": {"date": t["last_date"], "close": t["close"]}})
    except Exception as e:
        return JSONResponse({"ok": False, "error": str(e)}, status_code=500)


def _startup_check() -> None:
    try:
        t = A.technicals(D.history("COMI", "1y"))
        log.info("SELFTEST OK COMI %s close=%s", t["last_date"], t["close"])
        p = egx_daily_picks(top=5)  # also warms the cache
        for x in p["picks"]:
            log.info("PICK %s %s score=%s close=%s stop=%s target=%s rr=%s why=%s", x["symbol"], x["stage"],
                     x["readiness_score"], x["close"], x["stop_loss"], x["target"], x["reward_to_risk"], x["why"])
        log.info("AVOID %s", [a["symbol"] for a in p["avoid"]])
    except Exception as e:  # never block startup
        log.warning("SELFTEST FAILED: %s", e)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    import threading
    threading.Thread(target=_startup_check, daemon=True).start()
    mcp.run(transport="streamable-http")
