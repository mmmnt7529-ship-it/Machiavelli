"""📎 The contract every real published figure carries, and the refusal to compare two that don't match (directive 10.0, phase 05).
A link is a pointer, not a proof: `status` says who actually opened the page. Tests: tests/test_bizcenter.py"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal as D
from urllib.parse import urlsplit

SCOPES = {"consolidated": "مجمعة", "standalone": "مستقلة", "unknown": "نطاق غير محدد"}
KINDS = {"instant", "quarter", "ytd", "year"}
STATUS = {"primary": "متراجع على المستند الأصلي", "secondary": "متطابق مع خبر منشور، مش المستند نفسه", "unverified": "لسه ما اتراجعش على المستند الأصلي"}
UNITS = {"one": 1, "thousand": 1000, "million": 10 ** 6, "percent": None, "shares": 1}


@dataclass(frozen=True)
class Datum:
    name: str
    value: D
    source: str
    source_url: str
    published_at: str
    retrieved_at: str
    period_start: str | None      # None for a balance on one day
    period_end: str
    currency: str | None          # None for a percentage or a share count
    unit: str
    consolidation_scope: str
    calculation_method: str       # "as reported" or the formula
    verification_status: str
    period_kind: str = "instant"

    def __post_init__(self):
        end, pub, got = map(date.fromisoformat, (self.period_end, self.published_at, self.retrieved_at))
        if self.period_start and date.fromisoformat(self.period_start) >= end:
            raise ValueError("period order")
        if (self.period_start is None) != (self.period_kind == "instant") or self.period_kind not in KINDS:
            raise ValueError("period kind")
        if not end <= pub <= got:
            raise ValueError("published before the period ended, or read before it was published")
        u = urlsplit(self.source_url)
        if u.scheme != "https" or not u.hostname:
            raise ValueError("source url")
        if self.consolidation_scope not in SCOPES or self.verification_status not in STATUS or self.unit not in UNITS or not self.value.is_finite():
            raise ValueError("unknown scope, status or unit")
        if (self.unit in ("percent", "shares")) != (self.currency is None):
            raise ValueError("currency")

    def freshness_status(self, today: str, days: int = 135) -> str:
        """A quarter's figures are history once the next quarter's deadline has passed."""
        return "fresh" if (date.fromisoformat(today) - date.fromisoformat(self.period_end)).days <= days else "stale"

    def base(self) -> D:
        m = UNITS[self.unit]
        return self.value if m is None else self.value * m


def why_not(a: Datum, b: Datum) -> str | None:
    """The reason these two can't be compared, or None. Thousand vs million is fine (base() converts); a currency never is."""
    if a.name != b.name:
        return "بندين مختلفين"
    if a.currency != b.currency:
        return "عملتين مختلفتين"
    if (a.unit in ("percent", "shares") or b.unit in ("percent", "shares")) and a.unit != b.unit:
        return "وحدتين مختلفتين"
    if "unknown" in (a.consolidation_scope, b.consolidation_scope) or a.consolidation_scope != b.consolidation_scope:
        return "قوائم مستقلة مع مجمعة، أو نطاق غير محدد"
    if a.period_kind != b.period_kind:
        return "فترتين من نوعين مختلفين (ربع مع تراكمي مثلًا)"
    if a.period_start and b.period_start:
        la, lb = ((date.fromisoformat(x.period_end) - date.fromisoformat(x.period_start)).days for x in (a, b))
        if abs(la - lb) > 5:
            return "مدتين مش متساويتين"
    return None


def change(a: Datum, b: Datum) -> D:
    r = why_not(a, b)
    if r:
        raise ValueError(r)
    return b.base() - a.base()


def conflict(a: Datum, b: Datum, tol: D = D("0.005")) -> bool:
    """Two sources for the same figure and period that disagree by more than tol."""
    if why_not(a, b) or (a.period_start, a.period_end) != (b.period_start, b.period_end):
        raise ValueError("not the same figure")
    top = max(abs(a.base()), abs(b.base()))
    return bool(top) and abs(a.base() - b.base()) > tol * top
