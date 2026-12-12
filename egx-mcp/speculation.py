"""Speculation radar for EGX stocks.

Reads only daily OHLCV, so it infers what operators are doing from footprints:
volume that rises before price (accumulation), the breakout day (ignition),
limit-up streaks (blow-off), and high volume with long upper wicks or falling
closes after a run (distribution: operators selling to late buyers).
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

from analysis import _r, rsi, ret

LIMIT_MOVE_PCT = 9.5  # a day this big is at or near the EGX daily price limit


def _obv(df: pd.DataFrame) -> pd.Series:
    sign = np.sign(df["Close"].diff().fillna(0))
    return (sign * df["Volume"]).cumsum()


def _slope_pct(series: pd.Series, n: int) -> float:
    """Linear-regression slope over n days, normalised by the series' mean abs."""
    y = series.iloc[-n:].to_numpy(dtype=float)
    if len(y) < 5:
        return 0.0
    x = np.arange(len(y))
    k = np.polyfit(x, y, 1)[0]
    scale = np.mean(np.abs(y)) or 1.0
    return float(k * len(y) / scale)


def analyze(df: pd.DataFrame, shares_outstanding: float | None = None,
            market_cap: float | None = None, eps: float | None = None) -> dict:
    df = df[df["Close"] > 0].copy()
    if len(df) < 80:
        return {"error": "تاريخ تداول غير كاف (أقل من 80 يوم)"}
    c, v, h, l, o = df["Close"], df["Volume"].astype(float), df["High"], df["Low"], df["Open"]
    chg = c.pct_change() * 100
    last = float(c.iloc[-1])

    base_vol = v.iloc[-65:-5].mean() or float("nan")
    vol_ratio_5d = v.iloc[-5:].mean() / base_vol if base_vol else float("nan")
    prior = v.iloc[-120:-20].mean() if len(v) >= 120 else 0
    vol_ratio_20d = v.iloc[-20:].mean() / prior if prior else float("nan")
    vol_spike_today = v.iloc[-1] / base_vol if base_vol else float("nan")

    limit_up_20 = int((chg.iloc[-20:] >= LIMIT_MOVE_PCT).sum())
    limit_up_5 = int((chg.iloc[-5:] >= LIMIT_MOVE_PCT).sum())
    limit_dn_10 = int((chg.iloc[-10:] <= -LIMIT_MOVE_PCT).sum())
    unadjusted = int((chg.iloc[-120:].abs() >= 25).sum())

    streak = 0
    for x in chg.iloc[::-1]:
        if x > 0:
            streak += 1
        else:
            break

    rng = (h - l).replace(0, np.nan)
    upper_wick = ((h - np.maximum(o, c)) / rng).fillna(0)
    clv = (((c - l) - (h - c)) / rng).fillna(0)  # +1 close at high, -1 close at low

    range20 = (h.iloc[-20:].max() / l.iloc[-20:].min() - 1) * 100
    high60_prev = h.iloc[-61:-1].max()
    sma20 = c.rolling(20).mean().iloc[-1]
    ext20 = (last / sma20 - 1) * 100
    r5, r20, r60 = ret(c, 5), ret(c, 20), ret(c, 60)
    rsi14 = rsi(c)
    obv_slope = _slope_pct(_obv(df), 20)
    price_slope = _slope_pct(c, 20)
    off_5d_high = (last / h.iloc[-5:].max() - 1) * 100
    # size of the recent rally: from the 80-day low to the 20-day peak
    run_gain = (h.iloc[-20:].max() / l.iloc[-80:-5].min() - 1) * 100
    off_60d_high = (last / h.iloc[-60:].max() - 1) * 100
    stop_candidate = float(min(l.iloc[-10:].min(), sma20)) if sma20 == sma20 else None
    hv = v.iloc[-5:] > 1.5 * base_vol
    heavy_red = int(((chg.iloc[-5:] < 0) & hv).sum())
    wick_hv = float(upper_wick.iloc[-5:][hv].mean()) if hv.any() else 0.0

    turnover_20d = None
    if shares_outstanding:
        turnover_20d = v.iloc[-20:].mean() / shares_outstanding * 100
    traded_value_20d = float((c * v).iloc[-20:].mean())

    signals: list[str] = []
    stage, score = "خامل", 0.0

    # Accumulation: tight range, volume rising, OBV climbing faster than price
    accum = (range20 < 18 and (vol_ratio_20d or 0) > 1.2 and obv_slope > 0.1
             and abs(r20 or 0) < 10 and clv.iloc[-20:].mean() > 0)
    # Ignition: volume explodes and price breaks its 60-day high
    ignition = ((vol_spike_today > 2.5 or vol_ratio_5d > 2) and (r5 or 0) > 7
                and last >= high60_prev * 0.99 and limit_up_20 <= 2)
    # Blow-off: parabolic, stretched, limit-ups stacking
    blowoff = ((r20 or 0) > 40 or limit_up_5 >= 2 or limit_up_20 >= 4
               or (ext20 > 25 and (rsi14 or 0) > 80))
    # Distribution: after a run, heavy volume but price stalls or falls
    distrib = (run_gain > 30 and (heavy_red >= 2 or (wick_hv > 0.45 and vol_ratio_5d > 1.5)
                                     or (off_5d_high < -10 and vol_ratio_5d > 1.5) or limit_dn_10 >= 1))

    if distrib:
        stage = "تصريف"
        signals.append("بعد صعود كبير: حجم عالي والسعر مش قادر يكمل. ده شكل صانع سوق بيبيع للي داخلين متأخر")
    elif blowoff:
        stage = "ذروة مضاربة"
        signals.append("صعود عمودي وحدود سعرية متتالية. الدخول هنا غالباً شراء من المضارب اللي هيبيع")
    elif ignition:
        stage = "انطلاق"
        signals.append("انفجار في الحجم مع كسر قمة 60 يوم. بداية تحريك محتملة")
    elif accum:
        stage = "تجميع هادي"
        signals.append("السعر محبوس في نطاق ضيق والحجم والـ OBV بيطلعوا. حد بيجمّع من غير ما يحرك السعر")
    elif ((vol_ratio_5d or 0) >= 1.8 or limit_up_20 >= 1
          or (obv_slope > 0.15 and price_slope < 0.05 and (vol_ratio_20d or 0) > 1.1)):
        stage = "مراقبة"
        signals.append("بداية نشاط غير عادي في الحجم أو السعر. ضيفه لقايمة المراقبة واستنى تأكيد")

    # Heat score 0-100: how much speculative energy is in the stock right now
    def clamp(x, a, b):
        return max(a, min(b, x))

    score += clamp((vol_ratio_5d if not math.isnan(vol_ratio_5d) else 0) - 1, 0, 4) * 8   # up to 32
    score += clamp(limit_up_20, 0, 5) * 5                                                 # up to 25
    score += clamp((r20 or 0), 0, 60) / 60 * 18                                           # up to 18
    score += clamp(streak, 0, 7) * 1.5                                                    # up to 10.5
    if market_cap and market_cap < 2e9:
        score += 8
    if turnover_20d and turnover_20d > 1:
        score += 6.5
    score = round(clamp(score, 0, 100))

    if obv_slope > 0.15 and price_slope < 0.05:
        signals.append("OBV طالع والسعر ثابت: تجميع مخفي")
    if obv_slope < -0.15 and price_slope > 0.05:
        signals.append("السعر طالع والـ OBV نازل: الصعود بدون فلوس حقيقية، احتمال فخ")
    if vol_spike_today > 3:
        signals.append(f"حجم النهارده {vol_spike_today:.1f} مرة المتوسط")
    if streak >= 4:
        signals.append(f"{streak} أيام صعود متتالية")
    if limit_up_20:
        signals.append(f"{limit_up_20} مرة قرب الحد الأعلى خلال 20 جلسة")

    traps: list[str] = []
    if eps is not None and eps <= 0 and (r60 or 0) > 30:
        traps.append("شركة خسرانة وطالعة بقوة: الحركة مضاربة صافية مش أساسيات")
    if traded_value_20d < 2_000_000:
        traps.append("سيولة ضعيفة جداً: سهل تدخل وصعب تخرج")
    if limit_dn_10:
        traps.append(f"{limit_dn_10} مرة قرب الحد الأدنى خلال 10 جلسات: خروج جماعي")
    if unadjusted:
        traps.append("حركة يومية أكبر من 25%: غالباً أسهم مجانية أو تجزئة، الأرقام ممكن تكون مضللة")
    if ext20 > 30:
        traps.append(f"السعر بعيد {ext20:.0f}% عن متوسط 20 يوم: ممط جداً")

    plan = None
    if stage in ("تجميع هادي", "انطلاق"):
        stop = float(min(l.iloc[-10:].min(), sma20))
        plan = {"idea": "دخول صغير مع وقف خسارة صارم، وإضافة فقط لو الحجم استمر",
                "stop_loss": _r(stop, 3), "risk_pct": _r((stop / last - 1) * 100),
                "invalidated_if": "إغلاق تحت وقف الخسارة، أو حجم عالي مع إغلاق أحمر"}
    elif stage in ("ذروة مضاربة", "تصريف"):
        plan = {"idea": "مش وقت دخول. لو معاك: ارفع وقف الخسارة أو خد ربح جزئي",
                "trailing_stop": _r(float(l.iloc[-3:].min()), 3)}

    return {
        "stage": stage,
        "heat_score": score,
        "signals": signals,
        "traps": traps,
        "plan": plan,
        "metrics": {
            "close": _r(last, 3), "date": df.index[-1].strftime("%Y-%m-%d"),
            "return_5d_pct": r5, "return_20d_pct": r20, "return_60d_pct": r60,
            "rsi14": rsi14, "pct_above_sma20": _r(ext20),
            "volume_vs_avg_5d": _r(vol_ratio_5d), "volume_vs_avg_today": _r(vol_spike_today),
            "volume_trend_20d_vs_prior_100d": _r(vol_ratio_20d),
            "obv_slope_20d": _r(obv_slope, 3), "price_range_20d_pct": _r(range20),
            "limit_up_days_20d": limit_up_20, "limit_down_days_10d": limit_dn_10,
            "up_streak_days": streak, "pct_off_5d_high": _r(off_5d_high), "rally_low_to_peak_pct": _r(run_gain),
            "pct_off_60d_high": _r(off_60d_high), "stop_candidate": _r(stop_candidate, 3),
            "avg_close_location_5d": _r(float(clv.iloc[-5:].mean())),
            "turnover_20d_pct_of_shares": _r(turnover_20d),
            "avg_traded_value_20d_egp": _r(traded_value_20d, 0),
            "market_cap_egp": market_cap,
        },
    }
