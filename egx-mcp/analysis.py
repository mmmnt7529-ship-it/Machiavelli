"""Calculations on price history. Pure functions, no network."""
from __future__ import annotations

import math

import pandas as pd


def _r(x, n=2):
    if x is None:
        return None
    try:
        if isinstance(x, float) and (math.isnan(x) or math.isinf(x)):
            return None
        return round(float(x), n)
    except (TypeError, ValueError):
        return None


def rsi(close: pd.Series, n: int = 14) -> float | None:
    if len(close) <= n:
        return None
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    rs = up / dn.replace(0, float("nan"))
    v = 100 - 100 / (1 + rs.iloc[-1])
    return _r(100.0 if math.isnan(v) else v, 1)


def ret(close: pd.Series, days: int) -> float | None:
    if len(close) <= days:
        return None
    return _r((close.iloc[-1] / close.iloc[-1 - days] - 1) * 100)


def traded_value(df: pd.DataFrame) -> pd.Series:
    """Approximate daily traded value in EGP (close x volume)."""
    return df["Close"] * df["Volume"]


def suspicious_gaps(df: pd.DataFrame, threshold: float = 25.0) -> list[dict]:
    """One-day moves larger than the threshold. On EGX these are usually
    bonus shares or splits that Yahoo did not adjust for, not real moves."""
    ch = df["Close"].pct_change() * 100
    out = []
    for dt, v in ch[ch.abs() >= threshold].items():
        out.append({"date": dt.strftime("%Y-%m-%d"), "change_pct": _r(v)})
    return out


def technicals(df: pd.DataFrame, index_df: pd.DataFrame | None = None) -> dict:
    c = df["Close"]
    last = c.iloc[-1]
    sma50 = c.rolling(50).mean().iloc[-1] if len(c) >= 50 else None
    sma200 = c.rolling(200).mean().iloc[-1] if len(c) >= 200 else None
    tv = traded_value(df)
    last_year = df.iloc[-252:]
    recent = df.iloc[-60:]
    res = {
        "last_date": df.index[-1].strftime("%Y-%m-%d"),
        "close": _r(last, 3),
        "change_1d_pct": ret(c, 1),
        "return_pct": {"1w": ret(c, 5), "1m": ret(c, 21), "3m": ret(c, 63),
                       "6m": ret(c, 126), "1y": ret(c, 252)},
        "sma50": _r(sma50, 3),
        "sma200": _r(sma200, 3),
        "above_sma50": None if sma50 is None else bool(last > sma50),
        "above_sma200": None if sma200 is None else bool(last > sma200),
        "rsi14": rsi(c),
        "high_52w": _r(last_year["High"].max(), 3),
        "low_52w": _r(last_year["Low"].min(), 3),
        "pct_from_52w_high": _r((last / last_year["High"].max() - 1) * 100),
        "support_60d": _r(recent["Low"].min(), 3),
        "resistance_60d": _r(recent["High"].max(), 3),
        "volatility_annual_pct": _r(c.pct_change().iloc[-252:].std() * math.sqrt(252) * 100),
        "liquidity": {
            "avg_traded_value_20d_egp": _r(tv.iloc[-20:].mean(), 0),
            "avg_traded_value_60d_egp": _r(tv.iloc[-60:].mean(), 0),
            "avg_volume_20d": _r(df["Volume"].iloc[-20:].mean(), 0),
            "zero_volume_days_60d": int((df["Volume"].iloc[-60:] == 0).sum()),
        },
        "suspicious_one_day_moves": suspicious_gaps(df),
    }
    if index_df is not None and not index_df.empty:
        ic = index_df["Close"]
        rel = {}
        for k, n in {"1m": 21, "3m": 63, "1y": 252}.items():
            a, b = ret(c, n), ret(ic, n)
            rel[k] = None if a is None or b is None else _r(a - b)
        res["vs_benchmark_pct_points"] = rel
        res["benchmark_note"] = "مقارنة بسلة متساوية الأوزان من 10 أسهم قيادية (بديل تقريبي لـ EGX30)"
    return res


def usd_returns(df: pd.DataFrame, fx: pd.DataFrame) -> dict:
    """Returns in USD terms, using the USD/EGP rate (EGP per 1 USD)."""
    j = pd.concat([df["Close"].rename("p"), fx["Close"].rename("fx")], axis=1).ffill().dropna()
    usd = j["p"] / j["fx"]
    return {
        "usd_egp_now": _r(j["fx"].iloc[-1], 4),
        "egp_return_pct": {k: ret(j["p"], n) for k, n in {"1m": 21, "3m": 63, "1y": 252}.items()},
        "usd_return_pct": {k: ret(usd, n) for k, n in {"1m": 21, "3m": 63, "1y": 252}.items()},
        "egp_change_vs_usd_1y_pct": None if len(j) <= 252 else _r((j["fx"].iloc[-253] / j["fx"].iloc[-1] - 1) * 100),
    }


def days_to_exit(position_value_egp: float, avg_traded_value: float, max_share: float = 0.10) -> float | None:
    """Trading days to sell a position without exceeding max_share of daily value."""
    if not avg_traded_value:
        return None
    return _r(position_value_egp / (avg_traded_value * max_share), 1)
