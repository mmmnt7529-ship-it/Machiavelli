"""Daily EGX report: 50 main stocks + a 10-stock speculation radar (Yahoo Finance data)."""
from .symbols import px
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
    "ZEOT": "الزيوت المستخلصة",
}

ALL_NAMES = {**WATCHLIST, **SPEC_EXTRA}

MIN_TRADED_EGP = 2_000_000  # ignore illiquid names in the speculation radar


def _fetch():
    syms = [INDEX] + [f"{s}.CA" for s in ALL_NAMES]
    data = yf.download(syms, period="3mo", interval="1d", progress=False, auto_adjust=False,
                       group_by="column", threads=True)
    return data["Close"], data["Volume"]


def _arrow(pct: float) -> str:
    return "🟢" if pct > 0 else "🔴" if pct < 0 else "⚪"


# ---------- number checks: nothing is posted unless it passes ----------

MAX_DAY_MOVE = 20.0   # EGX daily price limits: a bigger "move" is bad data (split/bonus/glitch)
PRICE_TOL = 0.01      # the second fetch must agree within 1% on the price
PCT_TOL = 0.3         # ... and within 0.3 percentage points on the day's change


def _today_bars(series):
    """The part of an intraday series that belongs to today's Cairo session."""
    idx = series.index
    if getattr(idx, "tz", None) is not None:
        idx = idx.tz_convert("Africa/Cairo")
    mask = [d.strftime("%Y-%m-%d") == cairo_today() for d in idx]
    return series[mask]


SECOND_LOOK_TIMEOUT = 25  # seconds; Yahoo sometimes hangs for many minutes (2026-12-14 wrap never posted)
_SL_POOL = None


def second_look(sym: str) -> tuple[float, float, str] | None:
    """Re-fetch one symbol through a separate request: (last, % change, date) or None.
    Never waits more than SECOND_LOOK_TIMEOUT: a hung Yahoo request counts as 'not confirmed'."""
    import concurrent.futures as cf
    global _SL_POOL
    if _SL_POOL is None:
        _SL_POOL = cf.ThreadPoolExecutor(max_workers=4, thread_name_prefix="second_look")
    fut = _SL_POOL.submit(_second_look, sym)
    try:
        return fut.result(timeout=SECOND_LOOK_TIMEOUT)
    except cf.TimeoutError:
        log.warning("second look for %s timed out", sym)
        return None
    except Exception:
        log.warning("second look failed for %s", sym)
        return None


def _second_look(sym: str) -> tuple[float, float, str] | None:
    """If the daily bar isn't from today yet, today's 5-minute bars are used for the price."""
    ticker = sym if sym.startswith("^") or sym.endswith(".CA") else f"{sym}.CA"
    try:
        t = yf.Ticker(ticker)
        c = t.history(period="10d", auto_adjust=False)["Close"].dropna()
        if len(c) and c.index[-1].strftime("%Y-%m-%d") < cairo_today():
            live = _today_bars(t.history(period="1d", interval="5m", auto_adjust=False)["Close"].dropna())
            if len(live):
                last, prev = float(live.iloc[-1]), float(c.iloc[-1])
                return (last, (last / prev - 1) * 100, cairo_today()) if prev else None
    except Exception:
        log.warning("second look failed for %s", sym)
        return None
    if len(c) < 2 or not float(c.iloc[-2]):
        return None
    last, prev = float(c.iloc[-1]), float(c.iloc[-2])
    return last, (last / prev - 1) * 100, c.index[-1].strftime("%Y-%m-%d")


TV_URL = "https://scanner.tradingview.com/egypt/scan"
TV_INDEX_URL = "https://scanner.tradingview.com/global/scan"
TV_TOL = 0.01  # TradingView and Yahoo must agree within 1%


from datetime import date, timedelta  # noqa: E402


class TVData(dict):
    """tv_snapshot() result; .days[sym] is the Cairo date of TradingView's daily bar."""
    def __init__(self):
        super().__init__()
        self.days: dict[str, str] = {}
        self.back: dict[str, list[tuple[str, float]]] = {}  # [(date, close) one and two sessions back]


def _bar_day(ts) -> str | None:
    """TradingView's bar 'time' (unix seconds, bar open) -> Cairo date. Before ~10:15 TradingView
    still shows the previous session's bar, so this is how we know whose numbers they are."""
    if not ts:
        return None
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(int(ts), ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d")


STOPPED: dict[str, str] = {}      # 🛡 symbol → why: bot/guard.py found its numbers can't be trusted. Every reader below leaves it out.


def tv_snapshot(raw: bool = False) -> "TVData":
    """symbol -> (price, % change, change in EGP, volume) from TradingView (15-min delayed),
    with .days[symbol] = the session date of that bar. EGX30 comes back under INDEX.
    Empty on any error."""
    import requests
    out = TVData()
    cols = ["name", "close", "change", "change_abs", "volume", "time", "close[1]", "time[1]", "close[2]", "time[2]"]

    def take(key, d):
        _, close, chg, chg_abs, vol, ts, c1, t1, c2, t2 = d
        if close and chg is not None and chg_abs is not None and _bar_day(ts):
            out[key] = (float(close), float(chg), float(chg_abs), float(vol or 0))
            out.days[key] = _bar_day(ts)
            out.back[key] = [(_bar_day(t), float(c)) for c, t in ((c1, t1), (c2, t2)) if c and _bar_day(t)]
    try:
        r = requests.post(TV_URL, timeout=20, json={"columns": cols, "range": [0, 2000]})
        r.raise_for_status()
        for row in r.json().get("data", []):
            take(str(row["d"][0]).upper(), row["d"])
        r = requests.post(TV_INDEX_URL, timeout=20, json={"symbols": {"tickers": ["EGX:EGX30"]}, "columns": cols})
        r.raise_for_status()
        for row in r.json().get("data", []):
            take(INDEX, row["d"])
    except Exception:
        log.exception("TradingView fetch failed")
        return TVData()
    if not raw:                              # raw = the guard itself, which must see a stopped stock to let it back
        for s in list(STOPPED):
            out.pop(s, None)
    return out


def tv_bars() -> dict[str, list[dict]]:
    """The last three daily bars per stock (oldest first) from TradingView, each with its session date:
    {sym: [{"day", "Open", "High", "Low", "Close", "Volume"}, ...]}. EGX30 comes back under INDEX."""
    import requests
    cols = ["name"]
    for k in ("", "[1]", "[2]"):
        cols += [f"{c}{k}" for c in ("open", "high", "low", "close", "volume", "time")]
    out: dict[str, list[dict]] = {}

    def take(key, d):
        bars = []
        for i in (2, 1, 0):
            o, h, l, c, v, t = d[1 + 6 * i: 7 + 6 * i]
            if c and _bar_day(t):
                bars.append({"day": _bar_day(t), "Open": float(o or c), "High": float(h or c),
                             "Low": float(l or c), "Close": float(c), "Volume": float(v or 0)})
        if bars:
            out[key] = bars
    try:
        r = requests.post(TV_URL, timeout=25, json={"columns": cols, "range": [0, 2000]})
        r.raise_for_status()
        for row in r.json().get("data", []):
            take(str(row["d"][0]).upper(), row["d"])
        r = requests.post(TV_INDEX_URL, timeout=20, json={"symbols": {"tickers": ["EGX:EGX30"]}, "columns": cols})
        r.raise_for_status()
        for row in r.json().get("data", []):
            take(INDEX, row["d"])
    except Exception:
        log.exception("TradingView bars fetch failed")
        return {}
    for s in list(STOPPED):
        out.pop(s, None)
    return out


def fill_frames(frames: dict, bars: dict, before: str | None = None) -> int:
    """Yahoo often misses whole sessions. For each column whose last Yahoo bar equals one of
    TradingView's bars (same session date, close within 0.5%), append TradingView's newer bars.
    `before`: only bars dated before this day (e.g. leave today's running bar out).
    frames = {"Open": df, "High": df, ...} with columns like "COMI.CA" / "^CASE30". Returns columns filled."""
    import pandas as pd
    C = frames["Close"]
    tz = C.index.tz
    filled = 0
    adds: dict[str, dict] = {}
    for col in C.columns:
        sym = str(col).removesuffix(".CA")
        b = bars.get(sym)
        c = C[col].dropna()
        if not b or c.empty:
            continue
        last, label = float(c.iloc[-1]), c.index[-1].strftime("%Y-%m-%d")
        k = next((i for i, x in enumerate(b) if x["day"] == label and abs(x["Close"] - last) <= 0.005 * last), None)
        if k is None:
            continue
        newer = [x for x in b[k + 1:] if (before is None or x["day"] < before) and x["Volume"] > 0]
        if not newer:
            continue
        filled += 1
        for x in newer:
            adds.setdefault(x["day"], {})[col] = x
    if not adds:
        return 0
    days = sorted(adds)
    idx = [pd.Timestamp(d).tz_localize(tz) if tz is not None else pd.Timestamp(d) for d in days]
    for name, df in frames.items():
        new = pd.DataFrame(float("nan"), index=idx, columns=df.columns)
        for d, t in zip(days, idx):
            for col, x in adds[d].items():
                new.at[t, col] = x[name]
        keep = df[[d.strftime("%Y-%m-%d") not in adds for d in df.index]]
        merged = pd.concat([keep, new]).sort_index()
        # a session row that already existed for other columns: keep their Yahoo values
        old = df[[d.strftime("%Y-%m-%d") in adds for d in df.index]]
        for t in old.index:
            tt = pd.Timestamp(t.strftime("%Y-%m-%d"))
            tt = tt.tz_localize(tz) if tz is not None else tt
            for col in df.columns:
                if pd.isna(merged.at[tt, col]) and not pd.isna(old.at[t, col]):
                    merged.at[tt, col] = old.at[t, col]
        frames[name] = merged
    return filled


def tv_quote(sym: str) -> dict | None:
    """Today's OHLCV for one stock from TradingView (15-min delayed), or None."""
    import requests
    if sym.upper() in STOPPED:
        return None
    try:
        r = requests.post(TV_INDEX_URL, timeout=15, json={
            "symbols": {"tickers": [f"EGX:{sym.upper()}"]},
            "columns": ["open", "high", "low", "close", "change", "change_abs", "volume", "time",
                        "open[1]", "high[1]", "low[1]", "close[1]", "volume[1]", "time[1]", "close[2]", "time[2]"]})
        r.raise_for_status()
        data = r.json().get("data", [])
        if not data:
            return None
        o, h, l, c, chg, chg_abs, v, ts, o1, h1, l1, c1, v1, t1, c2, t2 = data[0]["d"]
        if not c or chg_abs is None or not _bar_day(ts):
            return None
        q = {"open": float(o or c), "high": float(h or c), "low": float(l or c), "close": float(c),
             "pct": float(chg), "prev": float(c) - float(chg_abs), "volume": float(v or 0),
             "day": _bar_day(ts)}
        if c1 and _bar_day(t1) and c2 and _bar_day(t2):  # the session before, and the one before that
            q["bar1"] = {"day": _bar_day(t1), "Open": float(o1 or c1), "High": float(h1 or c1),
                         "Low": float(l1 or c1), "Close": float(c1), "Volume": float(v1 or 0)}
            q["close2"], q["day2"] = float(c2), _bar_day(t2)
        return q
    except Exception:
        log.warning("TradingView quote failed for %s", sym)
        return None


def tv_live_ok(sym: str, last: float, pct: float) -> bool:
    """TradingView's bar for `sym` is from today's Cairo session, has traded, and shows the same price (1%) and change
    (0.5 point). Used as the separate second look for live alerts: an old close can never pass (its bar date is old)."""
    q = tv_quote(sym)
    if not q or q["day"] != cairo_today() or q["volume"] <= 0:
        log.warning("live check %s: TradingView bar not from today (%s)", sym, q and q["day"])
        return False
    ok = abs(q["close"] - last) <= 0.01 * max(last, 1e-9) and abs(q["pct"] - pct) <= 0.5
    if not ok:
        log.warning("live check %s: %.3f %+.2f%% vs TradingView %.3f %+.2f%%", sym, last, pct, q["close"], q["pct"])
    return ok


def dead_feed(close, volume, n: int = 20) -> bool:
    """Yahoo keeps repeating one old number: the same close and not one share traded in n sessions (ORAS, 2026-12-30: 71.05 for a year, really 729)."""
    c = close.dropna()
    return len(c) >= n and c.iloc[-n:].nunique() == 1 and not volume.reindex(c.index).fillna(0).iloc[-n:].sum()


def jump(close, n: int = 60) -> bool:
    """A one-day move no EGX session allows inside the last n: a split, free shares or a rights issue Yahoo didn't adjust. Averages and RSI across it are wrong."""
    c = close.dropna()
    return bool((c.pct_change().abs().iloc[-n:] * 100 > MAX_DAY_MOVE + 1).any())


def contradicts(last: float, price: float, prev: float) -> bool:
    """The two sources aren't one session apart, they describe different prices: Yahoo's number must not be shown, not even as «the last close»."""
    lim = MAX_DAY_MOVE / 100 + .01
    return abs(price / last - 1) > lim or abs(prev / last - 1) > lim


def patch_today(hist, sym: str):
    """Bring Yahoo's daily history up to today with TradingView's bar, only when the two agree.
    Sets hist.attrs["confirmed"] = True when the last bar is confirmed by both sources,
    and hist.attrs["stale"] = True when today's price couldn't be confirmed."""
    import pandas as pd
    hist = hist.copy()
    q = tv_quote(sym)
    last = float(hist["Close"].dropna().iloc[-1])
    hist.attrs["confirmed"] = hist.attrs["stale"] = False
    if not q or not last:
        hist.attrs["stale"] = True
        return hist
    # On a small move TradingView's price and previous close are both within 1% of Yahoo's last close,
    # so pick the closer one; on a tie, Yahoo's label decides (its EGX labels run a day early).
    d_close, d_prev = abs(q["close"] - last), abs(q["prev"] - last)
    label = hist.index[-1].strftime("%Y-%m-%d")
    behind = d_prev < d_close or (d_prev == d_close and
                                  label < (date.fromisoformat(q["day"]) - timedelta(days=1)).isoformat())
    if d_close <= TV_TOL * last and not behind:          # Yahoo already has today's close
        hist.attrs["confirmed"] = True
        return hist
    if d_prev <= TV_TOL * last and q["volume"] > 0:   # Yahoo is one session behind
        day = pd.Timestamp(q["day"])  # TradingView's session date, never "today" by assumption
        if hist.index.tz is not None:
            day = day.tz_localize(hist.index.tz)
        hist = hist[[d.strftime("%Y-%m-%d") < q["day"] for d in hist.index]]
        row = {"Open": q["open"], "High": q["high"], "Low": q["low"], "Close": q["close"], "Volume": q["volume"]}
        hist = pd.concat([hist, pd.DataFrame([{c: row.get(c, float("nan")) for c in hist.columns}], index=[day])])
        hist.attrs["confirmed"] = True
        hist.attrs["stale"] = False
        return hist
    if (q.get("bar1") and q["day2"] == label and abs(q["close2"] - last) <= 0.005 * last
            and q["bar1"]["Volume"] > 0):
        # Yahoo missed a whole session: its last bar is TradingView's close two sessions back (same date,
        # same price). Add the missing session and today's bar from TradingView.
        rows, idx = [], []
        for d, row in ((q["bar1"]["day"], q["bar1"]),
                       (q["day"], {"Open": q["open"], "High": q["high"], "Low": q["low"],
                                   "Close": q["close"], "Volume": q["volume"]})):
            t = pd.Timestamp(d)
            if hist.index.tz is not None:
                t = t.tz_localize(hist.index.tz)
            rows.append({c: row.get(c, float("nan")) for c in hist.columns})
            idx.append(t)
        hist = hist[[d.strftime("%Y-%m-%d") < q["bar1"]["day"] for d in hist.index]]
        hist = pd.concat([hist, pd.DataFrame(rows, index=idx)])
        hist.attrs["confirmed"] = True
        hist.attrs["stale"] = False
        return hist
    log.warning("%s: Yahoo %.3f vs TradingView %.3f/%.3f don't match", sym, last, q["close"], q["prev"])
    hist.attrs["stale"] = True
    hist.attrs["conflict"] = contradicts(last, q["close"], q["prev"])
    return hist


def reconcile(stats: dict, tv: dict, day: str) -> dict:
    """Today's numbers confirmed by two independent sources (Yahoo + TradingView).
    - Yahoo already has today's bar: its close must match TradingView's within 1%.
    - Yahoo still shows the previous session: its close must match TradingView's previous close
      (price - change) within 1%, which proves TradingView's price is today's.
    Returns rows dated `day` (with reconciled=True) only for stocks that pass."""
    out = {}
    for sym, r in stats.items():
        t = tv.get(sym)
        if not t or not r["last"]:
            continue
        price, chg, chg_abs, vol = t
        days = getattr(tv, "days", None)
        if days is None or days.get(sym) != day:
            continue  # TradingView's bar isn't from that session (e.g. yesterday's before ~10:15)
        prev_tv = price - chg_abs
        # Yahoo's EGX bar dates can be shifted by a day (time zones), so match on prices, not
        # labels: Yahoo's last close is either today's close (= TradingView's price) or the
        # previous session's (= TradingView's previous close). Stale Yahoo data (> 6 days) never counts.
        recent = r["date"] >= (date.fromisoformat(day) - timedelta(days=6)).isoformat()
        same_day = abs(price - r["last"]) <= TV_TOL * r["last"]
        one_behind = abs(prev_tv - r["last"]) <= TV_TOL * r["last"]
        # Yahoo can miss a whole session: then its last bar must be TradingView's close two sessions
        # back, same date and price (tight), which still ties the two sources together.
        back = getattr(tv, "back", {}).get(sym, [])
        two_behind = (len(back) == 2 and back[1][0] == r["date"]
                      and abs(back[1][1] - r["last"]) <= 0.005 * r["last"])
        ok = recent and vol > 0 and (same_day or one_behind or two_behind)
        if ok and abs(chg) <= MAX_DAY_MOVE and price > 0:
            base = r["traded"] / r["last"] if r["last"] else 0
            out[sym] = dict(r, last=price, pct=chg, date=day, reconciled=True,
                            vol_ratio=(vol / base) if base else r.get("vol_ratio", 0.0))
    return out


def with_live(stats: dict, symbols: list[str]) -> dict:
    """If Yahoo's daily bars are still yesterday's, patch in today's price from 5-minute bars
    (today's change is then measured from the last daily close). Rows without today's bars
    keep their old date, so fresh(live=True) drops them."""
    today = cairo_today()
    if not stats or max(r["date"] for r in stats.values()) == today:
        return stats
    tv = tv_snapshot()
    rec = reconcile(stats, tv, today) if tv else {}
    if len(rec) >= 0.5 * len([s for s in stats if s in WATCHLIST]):
        return {**stats, **rec}  # unreconciled rows keep yesterday's date and get dropped by fresh(live=True)
    try:
        data = yf.download([f"{s}.CA" if not s.startswith("^") else s for s in symbols], period="1d",
                           interval="5m", progress=False, auto_adjust=False, group_by="column", threads=True)
        close, vol = data["Close"], data["Volume"]
    except Exception:
        log.exception("intraday fetch failed")
        return stats
    for col in getattr(close, "columns", []):
        sym = str(col).removesuffix(".CA")
        r = stats.get(sym)
        bars = _today_bars(close[col].dropna())
        if r is None or not len(bars) or r["date"] >= today:
            continue
        prev, last = r["last"], float(bars.iloc[-1])
        if not prev:
            continue
        v = float(_today_bars(vol[col].fillna(0)).sum()) if col in vol.columns else 0.0
        base = r["traded"] / prev if prev else 0  # ~average daily shares
        stats[sym] = dict(r, last=last, pct=(last / prev - 1) * 100, date=today,
                          vol_ratio=(v / base) if base else 0.0)
    return stats


def agrees(last: float, pct: float, date: str | None, check) -> bool:
    if check is None:
        return False
    l2, p2, d2 = check
    if date and d2 != date:
        return False
    return abs(l2 - last) <= PRICE_TOL * max(abs(last), 1e-9) and abs(p2 - pct) <= PCT_TOL


def sane(r: dict) -> bool:
    return r["last"] > 0 and abs(r["pct"]) <= MAX_DAY_MOVE and r["last"] == r["last"]


CONFIRM_BUDGET = 240


def confirmed(stats: dict, ordered: list[str], n: int, cache: dict) -> list[str]:
    """First n symbols from `ordered` whose numbers are confirmed by a second, separate fetch."""
    import time as _t
    out, tries = [], 0
    start = cache.setdefault("_start", _t.monotonic())
    for sym in ordered:
        if len(out) >= n or tries >= n + 8:
            break
        r = stats[sym]
        if not sane(r):
            continue
        if r.get("reconciled"):  # Yahoo and TradingView already agreed on it
            out.append(sym)
            continue
        if sym not in cache:
            if _t.monotonic() - start > CONFIRM_BUDGET:  # one post never waits more than ~4 min on Yahoo
                log.warning("second-check time budget used up: %s left out", sym)
                continue
            tries += 1
            cache[sym] = agrees(r["last"], r["pct"], r["date"], second_look(sym))
            if not cache[sym]:
                log.warning("dropped %s: numbers didn't match on the second check", sym)
        if cache[sym]:
            out.append(sym)
    return out


def cairo_today() -> str:
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return datetime.now(ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d")


def fresh(stats: dict, live: bool = False) -> dict:
    """Keep only sane rows from the latest trading day (a stock that didn't trade
    today must not show yesterday's move as today's). With live=True the data must be
    from today's session, otherwise nothing is returned: an old close must never be
    posted as a live move."""
    rows = {s: r for s, r in stats.items() if s != INDEX and sane(r)}
    if not rows:
        return {}
    latest = max(r["date"] for r in rows.values())
    if live and latest != cairo_today():
        log.warning("live data is from %s, not today: nothing will be posted", latest)
        return {}
    out = {s: r for s, r in rows.items() if r["date"] == latest}
    if INDEX in stats and stats[INDEX]["date"] == latest and sane(stats[INDEX]):
        out[INDEX] = stats[INDEX]
    return out


def analyze(close, volume) -> dict:
    """Per-symbol stats: last, pct (1d), ret5, vol_ratio (today vs 20d avg), traded (20d avg EGP)."""
    out = {}
    for col in close.columns:
        c = close[col].dropna()
        if len(c) < 6:
            continue
        sym = col.removesuffix(".CA")
        if sym in STOPPED:
            continue
        if sym != INDEX and volume is not None and col in volume.columns and dead_feed(c, volume[col]):
            continue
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
        if sym == INDEX or r["traded"] < MIN_TRADED_EGP or not sane(r):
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
    return f"{_arrow(r['pct'])} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {px(r['last'])} · {r['pct']:+.2f}%"


def _spec_line(sym: str, r: dict, tag: str) -> str:
    return f"{tag.split()[0]} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {r['pct']:+.2f}% · حجم ×{r['vol_ratio']:.1f}"


SPEC_LEGEND = "🚀 انطلاق بحجم · ⚠️ تصريف · 🔥 صاعد بقوة · 🧊 نازل بقوة · 👀 مراقبة"


def build_report(website_url: str, data=None) -> str:
    return build_report_full(website_url, data)[0]


FINAL_SNAPS: list = []          # [(monotonic time, day, {sym: TradingView close})]
FINAL_STABLE: dict = {}         # day -> True once TradingView's closes stopped changing
SETTLE_SECONDS = 8 * 60


def final_stats(raw: dict, day: str) -> dict:
    """Official-close rows for `day`: Yahoo's own bars if it has them, otherwise TradingView's
    closes reconciled against Yahoo. Rows that can't be confirmed are left out.
    Also checks that the closes have SETTLED: right after 14:30 the closing auction can still move
    them, so TradingView's closes must be identical to a snapshot taken at least 8 minutes earlier."""
    import time as _t
    tv = tv_snapshot()
    rec = reconcile(raw, tv, day) if tv else {}
    now = _t.monotonic()
    snap = {s: tv[s][0] for s in WATCHLIST if s in tv and getattr(tv, "days", {}).get(s) == day}
    if snap and not FINAL_STABLE.get(day):
        for t0, d0, old in FINAL_SNAPS:
            if d0 == day and now - t0 >= SETTLE_SECONDS:
                same = [s for s in snap if s in old and abs(old[s] - snap[s]) <= 1e-9]
                from datetime import datetime as _dt
                from zoneinfo import ZoneInfo as _Z
                # after 15:20 the closing auction is long over: a few late TradingView ticks must not hold the wrap
                need = 0.85 if _dt.now(_Z("Africa/Cairo")).strftime("%H:%M") >= "15:20" else 0.95
                if len(same) >= need * len(snap):
                    FINAL_STABLE[day] = True
                    break
        FINAL_SNAPS.append((now, day, snap))
        del FINAL_SNAPS[:-12]
    return {**{s: r for s, r in raw.items() if r["date"] == day}, **rec}


def final_ready(stats: dict, day: str) -> bool:
    """True when the official daily close for `day` is in: most of the main stocks have a confirmed bar
    dated `day`, and TradingView's closes haven't changed for 8+ minutes (closing auction done)."""
    rows = [r for s, r in stats.items() if s in WATCHLIST]
    if not rows or sum(r["date"] == day for r in rows) < 0.8 * len(rows):
        return False
    if not FINAL_STABLE.get(day):
        log.info("closes for %s still settling (closing auction) — waiting", day)
        return False
    return True


def build_report_full(website_url: str, data=None, require_date: str | None = None) -> tuple[str, list[str]]:
    """(HTML text, symbols worth a button). `data` = (close, volume) can be injected for tests.
    With require_date, returns ("", []) unless the official closes for that day are published."""
    if data is None:
        try:
            data = _fetch()
        except Exception:
            log.exception("market data fetch failed")
            data = None
    raw = analyze(*data) if data is not None and not data[0].empty else {}
    if not require_date and raw:
        raw = latest_closes(raw)
    if require_date:
        raw = final_stats(raw, require_date)
        if not final_ready(raw, require_date):
            log.info("final closes for %s not confirmed yet", require_date)
            return "", []
    stats = fresh(raw)
    cache: dict = {}

    lines = ["<b>♟️ ميكافيلي البورصة — تقرير اليوم</b>", ""]
    idx = stats.pop(INDEX, None)
    if idx and not confirmed({INDEX: idx}, [INDEX], 1, cache):
        idx = None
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
        top = confirmed(main, [s for s, r in ranked if r["pct"] > 0], 5, cache)
        low = confirmed(main, [s for s, r in ranked[::-1] if r["pct"] < 0], 5, cache)
        if top:
            lines += ["", "🚀 <b>الأعلى ارتفاعًا:</b>"] + [_line(s, main[s]) for s in top]
        if low:
            lines += ["", "📉 <b>الأكثر انخفاضًا:</b>"] + [_line(s, main[s]) for s in low]
        featured += top + low
        hot = sorted(main.items(), key=lambda kv: kv[1]["traded"], reverse=True)[:3]
        lines += ["", "💰 <b>الأعلى سيولة:</b> " + " · ".join(escape(WATCHLIST[s]) for s, _ in hot)]

    spec = speculation(stats, 18)
    ok = set(confirmed(stats, [sym for sym, _, _ in spec], 10, cache))
    spec = [x for x in spec if x[0] in ok][:10]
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


def latest_closes(raw: dict) -> dict:
    """On-demand report/radar (2026-12-29: /report said «آخر إغلاق 2026-12-27» on the 29th): Yahoo's EGX bars are
    often a session behind, so the last FINISHED session is taken from TradingView for every stock that reconciles
    with Yahoo (same rules as live). During today's session (before 15:10 Cairo) today's bar is not a close: skipped."""
    from collections import Counter
    from datetime import datetime as _dt
    from zoneinfo import ZoneInfo as _Z
    try:
        tv = tv_snapshot()
        days = Counter(d for s, d in getattr(tv, "days", {}).items() if s in WATCHLIST)
        if not days:
            return raw
        day = days.most_common(1)[0][0]
        now = _dt.now(_Z("Africa/Cairo"))
        if day == now.strftime("%Y-%m-%d") and now.strftime("%H:%M") < "15:10":
            return raw
        if not raw or max(r["date"] for r in raw.values()) >= day:
            return raw
        rec = reconcile(raw, tv, day)
        if len(rec) >= 0.5 * len([s for s in raw if s in WATCHLIST]):
            log.info("on-demand data brought to %s from TradingView (%d stocks reconciled)", day, len(rec))
            return {**raw, **rec}
    except Exception:
        log.exception("latest closes failed")
    return raw


def build_spec_report() -> tuple[str, list[str]]:
    """Speculation radar only (for /mudarba): (HTML text, symbols)."""
    try:
        stats = fresh(latest_closes(analyze(*_fetch())))
    except Exception:
        log.exception("market data fetch failed")
        return "⚠️ بيانات السوق مش متاحة دلوقتي، جرّب كمان شوية.", []
    stats.pop(INDEX, None)
    spec = speculation(stats, 18)
    ok = set(confirmed(stats, [sym for sym, _, _ in spec], 10, {}))
    spec = [x for x in spec if x[0] in ok][:10]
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
        raw = analyze(*_fetch())
        stats = fresh(raw if weekly else with_live(raw, [INDEX] + list(ALL_NAMES)), live=not weekly)
    except Exception:
        log.exception("market data fetch failed")
        return "", []
    cache: dict = {}
    idx = stats.pop(INDEX, None)
    if idx and not confirmed({INDEX: idx}, [INDEX], 1, cache):
        idx = None
    main = {s: r for s, r in stats.items() if s in WATCHLIST}
    if not main:
        return "", []
    key = "ret5" if weekly else "pct"
    if weekly:  # a 5-session move above 50% is bad data, not a real week
        main = {s: r for s, r in main.items() if abs(r["ret5"]) <= 50}
    ranked = sorted(main.items(), key=lambda kv: kv[1][key], reverse=True)
    top = confirmed(main, [s for s, r in ranked if r[key] > 0], 5, cache)
    low = confirmed(main, [s for s, r in ranked[::-1] if r[key] < 0], 5, cache)
    if not weekly:   # live pulse: TradingView's own bar must be today's too (same rule as the live alerts)
        top = [s for s in top if tv_live_ok(s, main[s]["last"], main[s]["pct"])]
        low = [s for s in low if tv_live_ok(s, main[s]["last"], main[s]["pct"])]
    top, low = top[:3], low[:3]
    if not top and not low:
        return "", []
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

    if top:
        lines += ["", "🚀 <b>الأعلى:</b>"] + [row(s, main[s]) for s in top]
    if low:
        lines += ["", "📉 <b>الأقل:</b>"] + [row(s, main[s]) for s in low]
    lines += ["", "💬 " + ("إيه أحسن صفقة عملتها الأسبوع ده؟ 👇" if weekly else "إنتوا داخلين في إيه النهارده؟ 👇"),
              "<i>البيانات قد تتأخر 15 دقيقة. مش توصية شراء أو بيع.</i>"]
    featured = top + low
    return "\n".join(lines), featured


SESSION_MINUTES = 270  # EGX session 10:00–14:30


def build_watch(minutes_in: float, exclude: set[str]) -> tuple[str, list[str]]:
    """Live 'eyes on' list during the session: stocks rising now on unusually heavy volume.
    Today's volume is partial, so it is compared with the share of the day that has passed.
    Every number is double-checked; nothing is posted if nothing qualifies."""
    try:
        stats = fresh(with_live(analyze(*_fetch()), [INDEX] + list(ALL_NAMES)), live=True)
    except Exception:
        log.exception("market data fetch failed")
        return "", []
    stats.pop(INDEX, None)
    part = max(min(minutes_in / SESSION_MINUTES, 1.0), 0.2)
    picks = []
    for sym, r in stats.items():
        if sym in exclude or r["traded"] < MIN_TRADED_EGP:
            continue
        pace = r["vol_ratio"] / part  # >1 = trading faster than a normal day
        if 1.0 <= r["pct"] <= 8.0 and pace >= 1.8 and r["ret5"] <= 25:
            picks.append((pace * (1 + r["pct"] / 3), sym, pace))
    picks.sort(reverse=True)
    pace_of = {sym: pace for _, sym, pace in picks}
    syms = [s for s in confirmed(stats, [sym for _, sym, _ in picks], 7, {})
            if tv_live_ok(s, stats[s]["last"], stats[s]["pct"])][:5]   # TradingView's bar dated today, same numbers
    if not syms:
        return "", []
    lines = ["👀 <b>أسهم عليها العين دلوقتي — لايف من الجلسة</b>", "",
             "أسهم طالعة وعليها سيولة أعلى من العادي النهارده:", ""]
    for sym in syms:
        r = stats[sym]
        lines.append(f"🟢 <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {px(r['last'])} · {r['pct']:+.2f}% · "
                     f"سيولة ×{pace_of[sym]:.1f}")
    lines += ["", "👇 دوس على السهم تشوف تحليله والأهداف ووقف الخسارة",
              "<i>متابعة لحركة السوق، مش توصية شراء. الحركة ممكن تكمل أو ترجع، "
              "وحدد وقف خسارة دايمًا. الأسعار قد تتأخر 15 دقيقة.</i>"]
    return "\n".join(lines), syms


RISE_LEVELS = (3.0, 6.0)  # announce a stock live when it first crosses +3%, then again at +6%


def moves_now(done_up: dict, done_down: dict) -> tuple[list, list]:
    """Stocks crossing a RISE_LEVELS step up (or the same step down) today that weren't announced at
    that step yet. `done_*` map symbol -> biggest step already announced. Numbers are double-checked."""
    try:
        data = yf.download([INDEX] + [f"{s}.CA" for s in ALL_NAMES], period="1mo", interval="1d",
                           progress=False, auto_adjust=False, group_by="column", threads=True)
        stats = fresh(with_live(analyze(data["Close"], data["Volume"]), [INDEX] + list(ALL_NAMES)), live=True)
    except Exception:
        log.exception("live movers fetch failed")
        return [], []
    stats.pop(INDEX, None)
    ups, downs = [], []
    for sym, r in stats.items():
        if r["traded"] < MIN_TRADED_EGP:
            continue
        step = max((lv for lv in RISE_LEVELS if r["pct"] >= lv), default=None)
        if step and step > done_up.get(sym, 0):
            ups.append((r["pct"], sym, step))
        step = max((lv for lv in RISE_LEVELS if r["pct"] <= -lv), default=None)
        if step and step > done_down.get(sym, 0):
            downs.append((-r["pct"], sym, step))
    ups.sort(reverse=True)
    downs.sort(reverse=True)
    cache: dict = {}
    ok_up = {s for s in confirmed(stats, [sym for _, sym, _ in ups], 6, cache)
             if tv_live_ok(s, stats[s]["last"], stats[s]["pct"])}   # + TradingView's own bar must be today's
    ok_down = {s for s in confirmed(stats, [sym for _, sym, _ in downs], 6, cache)
               if tv_live_ok(s, stats[s]["last"], stats[s]["pct"])}
    if ok_up or ok_down:
        log.info("live movers: up %s · down %s", {s: round(stats[s]["pct"], 2) for s in ok_up},
                 {s: round(stats[s]["pct"], 2) for s in ok_down})
    return ([(sym, stats[sym], step) for _, sym, step in ups if sym in ok_up],
            [(sym, stats[sym], step) for _, sym, step in downs if sym in ok_down])


def rising_now(done: dict) -> list[tuple[str, dict, float]]:
    return moves_now(done, {})[0]


def rising_text(items: list[tuple[str, dict, float]]) -> str:
    lines = ["🚀 <b>صعود لايف دلوقتي من الجلسة</b>", ""]
    for sym, r, step in items:
        fire = "🔥" if step >= RISE_LEVELS[-1] else "🟢"
        lines.append(f"{fire} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {px(r['last'])} · <b>{r['pct']:+.2f}%</b>")
    lines += ["", "👇 دوس على السهم تشوف تحليله والدعم والمقاومة",
              "<i>متابعة لحظية لحركة السوق، مش توصية شراء. الأسعار قد تتأخر 15 دقيقة.</i>"]
    return "\n".join(lines)



def falling_text(items: list[tuple[str, dict, float]]) -> str:
    lines = ["🔻 <b>هبوط لايف دلوقتي من الجلسة — خلي بالك</b>", ""]
    for sym, r, step in items:
        mark = "🩸" if step >= RISE_LEVELS[-1] else "🔴"
        lines.append(f"{mark} <b>{sym}</b> {escape(ALL_NAMES.get(sym, sym))} · {px(r['last'])} · <b>{r['pct']:+.2f}%</b>")
    lines += ["", "🛑 لو ماسك سهم منهم: راجع وقف الخسارة بتاعك، ومتزودش وهو نازل",
              "👇 دوس على السهم تشوف الدعم الجاي فين",
              "<i>متابعة لحظية لحركة السوق، مش توصية بيع. الأسعار قد تتأخر 15 دقيقة.</i>"]
    return "\n".join(lines)


def live_changes(symbols: list[str]) -> dict[str, tuple[float, float]]:
    """symbol -> (price, % change) from today's session only (5-minute bars if the daily
    bar is still yesterday's). Empty if Yahoo has nothing from today."""
    syms = sorted(set(symbols))
    if not syms:
        return {}
    try:
        data = yf.download([f"{s}.CA" for s in syms], period="1mo", interval="1d", progress=False,
                           auto_adjust=False, group_by="column", threads=True)
        stats = fresh(with_live(analyze(data["Close"], data["Volume"]), syms), live=True)
    except Exception:
        log.exception("live changes fetch failed")
        return {}
    return {s: (r["last"], r["pct"]) for s, r in stats.items() if s != INDEX}



def last_changes(symbols: list[str]) -> dict[str, tuple[float, float]]:
    """symbol -> (price, % change) of the latest session for watch lists and personal summaries.
    During the session: today's live numbers (`live_changes` rules). Otherwise: the last finished session, from
    TradingView where it reconciles with Yahoo (Yahoo alone is often a session behind; 2026-12-29 /watch showed
    «مفيش بيانات» for every stock)."""
    from datetime import datetime as _dt
    from zoneinfo import ZoneInfo as _Z
    syms = sorted(set(symbols))
    if not syms:
        return {}
    now = _dt.now(_Z("Africa/Cairo"))
    if now.weekday() in (6, 0, 1, 2, 3) and "10:00" <= now.strftime("%H:%M") < "15:10":
        live = live_changes(syms)
        if live:
            return live
    try:
        data = yf.download([f"{s}.CA" for s in syms], period="1mo", interval="1d", progress=False,
                           auto_adjust=False, group_by="column", threads=True)
        stats = fresh(latest_closes(analyze(data["Close"], data["Volume"])))
    except Exception:
        log.exception("last changes fetch failed")
        return {}
    return {s: (r["last"], r["pct"]) for s, r in stats.items() if s != INDEX}


def build_wrap(day: str, alerted: list[str], radar: list[str], hits: list[str], record: str) -> tuple[str, list[str]]:
    """End-of-session group post, from the official closes only (after the closing auction).
    Returns ("", []) until those closes are published. Every listed number is double-checked."""
    try:
        raw = analyze(*_fetch())
    except Exception:
        log.exception("market data fetch failed")
        return "", []
    raw = final_stats(raw, day)
    if not final_ready(raw, day):
        log.info("final closes for %s not confirmed yet", day)
        return "", []
    stats = {s: r for s, r in fresh(raw).items() if r["date"] == day}
    cache: dict = {}
    idx = stats.pop(INDEX, None)
    if idx and not confirmed({INDEX: idx}, [INDEX], 1, cache):
        idx = None
    main = {s: r for s, r in stats.items() if s in WATCHLIST}
    ranked = sorted(main.items(), key=lambda kv: kv[1]["pct"], reverse=True)
    top = confirmed(main, [s for s, r in ranked if r["pct"] > 0], 5, cache)
    low = confirmed(main, [s for s, r in ranked[::-1] if r["pct"] < 0], 5, cache)
    up = sum(1 for r in main.values() if r["pct"] > 0)
    down = sum(1 for r in main.values() if r["pct"] < 0)
    lines = [f"🔔 <b>حصاد الجلسة — {day}</b>", "<i>بأسعار الإقفال الرسمية بعد المزاد</i>", ""]
    if idx:
        lines.append(f"📊 <b>EGX30:</b> {idx['last']:,.0f} نقطة {_arrow(idx['pct'])} {idx['pct']:+.2f}%")
    lines.append(f"🔎 {len(main)} سهم: 🟢 {up} صاعد · 🔴 {down} هابط · ⚪ {len(main) - up - down} ثابت")
    if top:
        lines += ["", "🚀 <b>الأعلى ارتفاعًا:</b>"] + [_line(s, main[s]) for s in top]
    if low:
        lines += ["", "📉 <b>الأكثر انخفاضًا:</b>"] + [_line(s, main[s]) for s in low]
    told = [s for s in dict.fromkeys(alerted + radar) if s in stats]
    ok = confirmed(stats, told, len(told), cache) if told else []
    if ok:
        lines += ["", "📣 <b>الأسهم اللي نبهنا عليها لايف النهارده — قفلت إزاي:</b>"]
        lines += [_line(s, stats[s]) for s in ok]
    if hits:
        lines += ["", "🎯 <b>أهداف اتحققت النهارده:</b> " + " · ".join(hits)]
    if record:
        lines += ["", record]
    lines += ["", "👇 دوس على أي سهم تشوف تحليله", "<i>مش توصية شراء أو بيع.</i>"]
    return "\n".join(lines), list(dict.fromkeys(top + low + ok))


if __name__ == "__main__":  # quick manual check: python -m bot.market
    print(build_report(""))
