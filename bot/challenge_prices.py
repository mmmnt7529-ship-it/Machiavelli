"""Verified historical contest corrections; EGP per share, not live quotes.

ELEC: EGX notice 299846 (30 December 2026, first ex-right session):
https://beta.egx.com.eg/ar/news/299846
Old capital EGP 662,708,074.60 at nominal EGP 0.20; increase EGP
650,000,000 (3.25bn shares at EGP 0.20). Raw closes 27–29 Dec:
1.62, 1.58, 1.56; 30 Dec close 1.04. Investing historical prices and the
EGXBot closing report corroborate the adjusted 29 Dec reference (~0.8866).
KABO raw closes 28–30 Dec: 8.79, 9.29, 9.35 (dated historical quotes).

Price-adjusted contest performance: not cash proceeds from selling rights.
The source snapshot is as of 30 Dec, not an ongoing market-data provider.
"""
from decimal import Decimal

EX_DAY = "2026-12-30"
OLD_CAPITAL = Decimal("662708074.60")
NEW_CAPITAL = Decimal("650000000")
SUBSCRIPTION_PRICE = Decimal("0.20")
ELEC_RAW = {
    "2026-12-27": Decimal("1.62"),
    "2026-12-28": Decimal("1.58"),
    "2026-12-29": Decimal("1.56"),
}
REFERENCE = (ELEC_RAW["2026-12-29"] * OLD_CAPITAL + SUBSCRIPTION_PRICE * NEW_CAPITAL) / (OLD_CAPITAL + NEW_CAPITAL)
FACTOR = REFERENCE / ELEC_RAW["2026-12-29"]
VERIFIED = {
    "ELEC": {**{d: float(p * FACTOR) for d, p in ELEC_RAW.items()}, EX_DAY: 1.04},
    "KABO": {"2026-12-28": 8.79, "2026-12-29": 9.29, EX_DAY: 9.35},
}


def known_close(sym: str, day: str) -> float | None:
    return VERIFIED.get(sym.upper(), {}).get(day)
