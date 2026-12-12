"""Market data for the Egyptian Exchange (EGX), taken from Yahoo Finance.

EGX tickers on Yahoo carry the ".CA" suffix (COMI -> COMI.CA).
"""
from __future__ import annotations

import time
from typing import Any

import pandas as pd
import yfinance as yf

EGX30_INDEX = "^CASE30"  # Yahoo only returns the latest level, no history
# Yahoo has no EGX30 history, so relative performance uses an equal-weight
# basket of large, liquid EGX stocks as an approximate benchmark.
BENCHMARK_BASKET = ["COMI", "TMGH", "EAST", "HRHO", "SWDY", "ETEL", "ABUK", "FWRY", "EFIH", "ORAS"]
USD_EGP = "EGP=X"

# Common EGX tickers. Not the official EGX30 list (it changes every review).
KNOWN_SYMBOLS: dict[str, str] = {
    "COMI": "البنك التجاري الدولي (CIB)",
    "CIEB": "كريدي أجريكول مصر",
    "ADIB": "مصرف أبوظبي الإسلامي - مصر",
    "HRHO": "إي إف جي القابضة (هيرميس)",
    "BTFH": "بلتون القابضة",
    "EFIH": "إي فاينانس للاستثمارات المالية والرقمية",
    "FWRY": "فوري",
    "TMGH": "طلعت مصطفى القابضة",
    "PHDC": "بالم هيلز للتعمير",
    "EMFD": "إعمار مصر",
    "OCDI": "سوديك",
    "MASR": "مدينة مصر للإسكان",
    "HELI": "مصر الجديدة للإسكان والتعمير",
    "SWDY": "السويدي إليكتريك",
    "ORAS": "أوراسكوم كونستراكشون",
    "EAST": "الشرقية للدخان",
    "ABUK": "أبو قير للأسمدة",
    "MFPC": "مصر لإنتاج الأسمدة (موبكو)",
    "EGAL": "مصر للألومنيوم",
    "AMOC": "الإسكندرية للزيوت المعدنية (أموك)",
    "SKPC": "سيدي كرير للبتروكيماويات",
    "ETEL": "المصرية للاتصالات",
    "JUFO": "جهينة للصناعات الغذائية",
    "ORWE": "النساجون الشرقيون",
    "CLHO": "مستشفى كليوباترا",
    "ISPH": "ابن سينا فارما",
    "GBCO": "جي بي كوربوريشن",
}

# Small/mid caps that often see speculative trading. Only symbols that
# returned live data from Yahoo are kept (checked at deploy time).
SPECULATIVE_UNIVERSE: dict[str, str] = {
    "ACGC": "Arabia Cotton Ginning Company",
    "UEGC": "El-Saeed Company for Contracting and Real Estate Investment \"SCCD\" (S.A.E.)",
    "RREI": "Arab Real Estate Investment Co.",
    "ASCM": "ASEC Company for Mining ASCOM, S.A.E",
    "DSCW": "Dice For Ready-Made Garments (SAE)",
    "EGTS": "Egyptian Resorts Company (S.A.E)",
    "PRCL": "The General Company for Ceramic and Porcelain Products",
    "UNIP": "Universal For Paper and Packaging Materials",
    "OLFI": "Obour Land for Food Industries S.A.E.",
    "ATQA": "Misr National Steel - Ataqa",
    "MPRC": "Egyptian Media Production City",
    "ISMQ": "Iron & Steel for Mines & Quarries",
    "CCAP": "QALA For Financial Investments",
    "ELSH": "Al-Shams Company for Housing and Urban Development",
    "EHDR": "Egyptians for Housing & Development Co.",
    "PHAR": "Egyptian International Pharmaceutical Industries Company",
    "ORHD": "Orascom Development Egypt S.A.E.",
    "EGCH": "Egyptian Chemical Industries",
    "SPMD": "Speed Medical Co",
    "AMER": "Amer Group Holding Company S.A.E.",
    "ZMID": "Zahraa El Maadi Investment and Development Company SAE",
    "POUL": "Cairo Poultry Company S.A.E.",
    "KABO": "El-Nasr Clothing & Textiles Co. (KABO)",
    "MCQE": "Misr Cement (Qena) Company (S.A.E)",
    "NCCW": "Nasr Company for Civil Works",
    "ELEC": "Electro Cable Egypt",
    "IRON": "Egyptian Iron and Steel Company",
    "SUGR": "Delta Sugar Company",
    "CERA": "The Arab Ceramic Co.",
    "ARCC": "Arabian Cement Company S.A.E.",
    "SAUD": "alBaraka Bank Egypt S.A.E.",
    "GGCC": "Giza General - Contracting and Real Estate Investment S.A.E",
    "RAYA": "Raya Holding Company for Financial Investments (S.A.E)",
    "RACC": "Raya Customer Experience",
    "MTIE": "MM Group for Industry and International Trade S.A.E.",
    "ODIN": "ODIN Investments (S.A.E)",
    "ARAB": "Arab Developers Holding",
    "EPCO": "Egypt for Poultry",
    "OIH": "Orascom Investment Holding S.A.E.",
    "ALCN": "Alexandria Container&Cargo Handling Company",
    "DEIN": "Delta Insurance Company",
    "ADPC": "The Arab Dairy Products Co.",
    "LCSW": "Lecico Egypt (S.A.E.)",
    "ENGC": "Industrial Engineering Company for Construction and Development (ICON) (S.A.E.)",
    "AFDI": "Al Ahly for Development & Investment",
    "CIRA": "Cairo For Investment And Real Estate Developments-CIRA Education",
    "EFID": "Edita Food Industries Company (S.A.E)",
    "SCEM": "Sinai Cement Co. (S.A.E)",
    "ACAMD": "Arab Co.,for asset management and development",
    "MOIL": "Maridive and Oil Services S.A.E.",
    "AMES": "Alexandria New Medical Center",
    "ELKA": "Cairo for Housing and Development Company (S.A.E)",
    "NIPH": "Nile Pharmaceuticals and Chemical Industries Company",
    "MICH": "Misr Chemical Industries Co.",
    "APSW": "Unirab Polvara Spinning & Weaving Co.",
}

_CACHE: dict[str, tuple[float, Any]] = {}
_TTL = 300  # seconds


def _cached(key: str, fn):
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < _TTL:
        return hit[1]
    val = fn()
    _CACHE[key] = (time.time(), val)
    return val


def yahoo_symbol(symbol: str) -> str:
    s = symbol.strip().upper()
    if s.startswith("^") or s.endswith(".CA") or "=" in s:
        return s
    return f"{s}.CA"


def history(symbol: str, period: str = "2y") -> pd.DataFrame:
    ys = yahoo_symbol(symbol)

    def load():
        df = yf.Ticker(ys).history(period=period, interval="1d", auto_adjust=False)
        if df is None or df.empty:
            raise ValueError(f"لا توجد بيانات للرمز {ys} على Yahoo Finance")
        df.index = pd.to_datetime(df.index).tz_localize(None)
        return df[["Open", "High", "Low", "Close", "Volume"]].dropna(subset=["Close"])

    return _cached(f"h:{ys}:{period}", load)


def info(symbol: str) -> dict:
    ys = yahoo_symbol(symbol)

    def load():
        try:
            return yf.Ticker(ys).info or {}
        except Exception:
            return {}

    return _cached(f"i:{ys}", load)


def quarterly_income(symbol: str) -> pd.DataFrame:
    ys = yahoo_symbol(symbol)

    def load():
        try:
            df = yf.Ticker(ys).quarterly_income_stmt
            return df if df is not None else pd.DataFrame()
        except Exception:
            return pd.DataFrame()

    return _cached(f"q:{ys}", load)


def benchmark(period: str = "2y") -> pd.DataFrame:
    """Equal-weight daily-rebalanced index of BENCHMARK_BASKET, starting at 1000."""

    def load():
        closes = {}
        for s in BENCHMARK_BASKET:
            try:
                closes[s] = history(s, period)["Close"]
            except Exception:
                pass
        if len(closes) < 3:
            raise ValueError("تعذر بناء سلة المقارنة")
        px = pd.concat(closes, axis=1).sort_index().ffill()
        r = px.pct_change(fill_method=None).clip(-0.5, 0.5)  # damp unadjusted bonus-share gaps
        idx = 1000 * (1 + r.mean(axis=1, skipna=True).fillna(0)).cumprod()
        return pd.DataFrame({"Open": idx, "High": idx, "Low": idx, "Close": idx, "Volume": 0})

    return _cached(f"bench:{period}", load)


def egx30_level() -> dict | None:
    try:
        h = yf.Ticker(EGX30_INDEX).history(period="5d", interval="1d").dropna(subset=["Close"])
        if h.empty:
            return None
        return {"date": pd.to_datetime(h.index[-1]).strftime("%Y-%m-%d"), "level": round(float(h["Close"].iloc[-1]), 2)}
    except Exception:
        return None
