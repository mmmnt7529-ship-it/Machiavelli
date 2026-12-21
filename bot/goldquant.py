"""🧮 الرياضيات — the gold app's quantitative panel (owner 2026-12-21: «معادلات رياضية معقدة جدًا»).

Measured on Yahoo GC=F 5-minute candles (refreshed every minute) and shown as a DESCRIPTION of the market, plus
probabilities for the trades on screen. Tested honestly first (60 days of 5 m bars, spread charged): used as entry
signals on their own, z-score mean-reversion, Kalman-slope, efficiency-ratio and variance-ratio momentum all LOST
money. So nothing here opens a trade; it explains the market and prices the odds.

  • Variance ratio VR(4) and the Hurst exponent H ≈ ½ + ln VR / (2 ln 4): H>½ trending, H<½ mean-reverting
  • Kaufman efficiency ratio ER = |net move| / path length (0 = noise, 1 = straight line)
  • Local-linear-trend Kalman filter → filtered price and slope ($ per 5 min) with its uncertainty
  • GARCH(1,1) σ² ← ω + α·r² + β·σ² (α, β by maximum likelihood on a grid, ω by variance targeting)
    → expected 1σ/2σ ranges for 15 min and 1 hour
  • z-score vs EMA20, lag-1 autocorrelation, normalized Shannon entropy of 3-bar up/down patterns
  • OLS regression over 4 hours: slope $/hour, R² and t-statistic
  • First-passage probability of Brownian motion with drift μ, variance σ²: P(hit +a before −b)
      = (1 − e^{2μb/σ²}) / (e^{−2μa/σ²} − e^{2μb/σ²})   (μ = 0 → b / (a+b))
"""
from __future__ import annotations

import math

import numpy as np


def _ema(x: np.ndarray, n: int) -> np.ndarray:
    a = 2 / (n + 1)
    out = np.empty_like(x)
    out[0] = x[:n].mean() if len(x) >= n else x[0]
    for i in range(1, len(x)):
        out[i] = a * x[i] + (1 - a) * out[i - 1]
    return out


def garch(r: np.ndarray) -> dict:
    """GARCH(1,1) by grid maximum likelihood (variance targeting). Returns params + next-bar σ."""
    r = r - r.mean()
    v = r.var()
    best = None
    for a in (0.02, 0.04, 0.06, 0.08, 0.10, 0.13, 0.16):
        for b in (0.75, 0.80, 0.84, 0.88, 0.91, 0.94, 0.96):
            if a + b >= 0.995:
                continue
            w = v * (1 - a - b)
            s2 = np.empty_like(r)
            s2[0] = v
            for i in range(1, len(r)):
                s2[i] = w + a * r[i - 1] ** 2 + b * s2[i - 1]
            ll = -0.5 * np.sum(np.log(s2) + r ** 2 / s2)
            if best is None or ll > best[0]:
                nxt = w + a * r[-1] ** 2 + b * s2[-1]
                best = (ll, a, b, w, nxt)
    _, a, b, w, nxt = best
    return {"alpha": a, "beta": b, "omega": w, "sigma": math.sqrt(nxt), "long": math.sqrt(v), "persist": a + b}


def kalman(c: np.ndarray, atr: float) -> tuple[float, float, float]:
    """Local linear trend: state (level, slope). Noise scaled by ATR. Returns level, slope, slope sd."""
    F = np.array([[1.0, 1.0], [0.0, 1.0]])
    H = np.array([1.0, 0.0])
    Q = np.diag([0.01, 0.0005]) * atr ** 2
    R = atr ** 2
    x = np.array([c[0], 0.0])
    P = np.eye(2) * atr ** 2 * 10
    for z in c:
        x = F @ x
        P = F @ P @ F.T + Q
        S = H @ P @ H + R
        K = P @ H / S
        x = x + K * (z - H @ x)
        P = (np.eye(2) - np.outer(K, H)) @ P
    return float(x[0]), float(x[1]), float(math.sqrt(max(P[1, 1], 0)))


def hit_prob(a: float, b: float, mu: float, s2: float) -> float:
    """P(Brownian motion with drift mu, variance s2 per step hits +a before -b)."""
    if a <= 0 or b <= 0 or s2 <= 0:
        return float("nan")
    k = 2 * mu / s2
    if abs(k * (a + b)) < 1e-9:
        return b / (a + b)
    try:
        return (1 - math.exp(k * b)) / (math.exp(-k * a) - math.exp(k * b))
    except OverflowError:
        return 1.0 if mu > 0 else 0.0


def compute(bars: list[dict], price: float | None = None) -> dict | None:
    if len(bars) < 300:
        return None
    c = np.array([b["c"] for b in bars[-600:]], float)
    h = np.array([b["h"] for b in bars[-600:]], float)
    l = np.array([b["l"] for b in bars[-600:]], float)
    basis = (price - c[-1]) if price else 0.0          # Yahoo futures → OANDA spot
    r = np.diff(np.log(c))
    tr = np.maximum(h[1:] - l[1:], np.maximum(abs(h[1:] - c[:-1]), abs(l[1:] - c[:-1])))
    atr = float(tr[-14:].mean())
    # variance ratio + Hurst
    x = r[-240:]
    xk = np.convolve(x, np.ones(4), "valid")
    vr = float(xk.var() / (4 * x.var())) if x.var() > 0 else 1.0
    hurst = 0.5 + math.log(max(vr, 1e-6)) / (2 * math.log(4))
    # efficiency ratio
    er = float(abs(c[-1] - c[-21]) / np.abs(np.diff(c[-21:])).sum())
    # z-score vs EMA20
    e20 = _ema(c, 20)
    sd20 = float(c[-20:].std())
    z = float((c[-1] - e20[-1]) / sd20) if sd20 else 0.0
    # autocorrelation lag 1
    ac = float(np.corrcoef(r[-241:-1], r[-240:])[0, 1])
    # entropy of 3-bar up/down patterns (normalized: 1 = pure noise)
    s = (r[-240:] > 0).astype(int)
    pat = s[:-2] * 4 + s[1:-1] * 2 + s[2:]
    p = np.bincount(pat, minlength=8) / len(pat)
    ent = float(-(p[p > 0] * np.log2(p[p > 0])).sum() / 3)
    # OLS over the last 48 bars (4 h)
    y = c[-48:]
    t = np.arange(48, dtype=float)
    A = np.vstack([t, np.ones(48)]).T
    coef, res, *_ = np.linalg.lstsq(A, y, rcond=None)
    fit = A @ coef
    ss_res = float(((y - fit) ** 2).sum())
    ss_tot = float(((y - y.mean()) ** 2).sum())
    r2 = 1 - ss_res / ss_tot if ss_tot else 0.0
    se = math.sqrt(ss_res / 46 / ((t - t.mean()) ** 2).sum())
    tstat = float(coef[0] / se) if se else 0.0
    # Kalman
    lvl, slope, slope_sd = kalman(c[-300:], atr)
    # GARCH on 5-minute log returns (last 500)
    gk = garch(r[-500:])
    px = float(price or c[-1])
    sig5 = gk["sigma"] * px                     # $ per 5 min, next bar
    rng = {k: round(sig5 * math.sqrt(n), 2) for k, n in (("m15", 3), ("h1", 12), ("h4", 48))}
    if hurst > 0.55 and er > 0.3:
        regime, rtxt = "trend", "ترند: الحركة ماشية في اتجاه (Hurst > 0.5 والكفاءة عالية)"
    elif hurst < 0.45:
        regime, rtxt = "revert", "تذبذب: السوق بيرجع في نفسه (Hurst < 0.5)"
    else:
        regime, rtxt = "random", "عشوائي تقريبًا: مفيش اتجاه ولا ارتداد واضح (Hurst ≈ 0.5)"
    return {
        "hurst": round(hurst, 3), "vr": round(vr, 3), "er": round(er, 3), "z": round(z, 2), "ac": round(ac, 3),
        "entropy": round(ent, 3), "r2": round(r2, 3), "slope_h": round(float(coef[0]) * 12, 2), "tstat": round(tstat, 2),
        "kal_level": round(float(lvl + basis), 2), "kal_slope": round(slope, 3), "kal_sd": round(slope_sd, 3),
        "kal_t": round(slope / slope_sd, 2) if slope_sd else 0.0,
        "garch": {"alpha": gk["alpha"], "beta": gk["beta"], "persist": round(gk["persist"], 3),
                  "sig5": round(sig5, 2), "long5": round(gk["long"] * px, 2),
                  "hot": round(gk["sigma"] / gk["long"], 2) if gk["long"] else 1.0},
        "range": rng, "atr5": round(atr, 2), "regime": regime, "regime_txt": rtxt,
        "mu5": slope, "s2_5": sig5 ** 2, "bars": len(bars), "last": bars[-1]["t"],
    }


def odds(q: dict | None, entry: float, stop: float, t1: float, t2: float, d: int, px: float) -> dict | None:
    """Probabilities for a live trade from the current price: target 1 / target 2 before the stop, for a driftless
    random walk. (With the Kalman drift plugged in they came out 90%+ — overconfident: the drift has no tested edge,
    so it is not shown.)"""
    if not q:
        return None
    s2 = q["s2_5"]
    a1, a2, b = (t1 - px) * d, (t2 - px) * d, (px - stop) * d
    out = {}
    for k, a in (("t1", a1), ("t2", a2)):
        if a <= 0:
            out[k] = 100
        elif b <= 0:
            out[k] = 0
        else:
            out[k] = round(hit_prob(a, b, 0.0, s2) * 100)
    return out
