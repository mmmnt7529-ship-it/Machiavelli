"""Combines evidence into the 0-100 Match Integrity Risk Score, verdict and confidence.

Design principles
* Each category is capped, so no single kind of signal can dominate the score.
* Market signals alone can reach at most ~70: scores of 80+ require corroboration such as an
  official/credible integrity report.
* Sporting explanations reduce the score (bounded), and they are always shown.
* Confidence reflects data coverage, not how high the score is.
"""

from __future__ import annotations

from .models import Confidence, Evidence, Match, Phase, ScoreBreakdown, Verdict
from .analysis.odds import movement

CATEGORY_CAPS = {
    "market_movement": 30.0,
    "bookmaker_divergence": 12.0,
    "outcome_alignment": 10.0,
    "statistical": 8.0,
    "historical_pattern": 10.0,
    "integrity_reports": 50.0,
}
MAX_MITIGATION = 10.0

BANDS = [
    (80, "Multiple serious indicators requiring expert investigation"),
    (60, "Significant warning indicators"),
    (40, "Requires further investigation"),
    (20, "Low-level irregularities"),
    (0, "No significant anomaly detected"),
]


def band_for(score: int) -> str:
    for threshold, label in BANDS:
        if score >= threshold:
            return label
    return BANDS[-1][1]


def score_evidence(evidence: list[Evidence]) -> tuple[int, list[ScoreBreakdown]]:
    raw: dict[str, float] = {}
    mitigation = 0.0
    for e in evidence:
        if e.points < 0:
            mitigation += -e.points
        elif e.points > 0:
            raw[e.category] = raw.get(e.category, 0.0) + e.points
    breakdown = []
    total = 0.0
    for cat, cap in CATEGORY_CAPS.items():
        r = raw.get(cat, 0.0)
        p = min(r, cap)
        total += p
        if r:
            breakdown.append(ScoreBreakdown(category=cat, raw_points=r, cap=cap, points=p))
    # unknown categories are ignored for safety but listed
    for cat, r in raw.items():
        if cat not in CATEGORY_CAPS:
            breakdown.append(ScoreBreakdown(category=cat, raw_points=r, cap=0.0, points=0.0))
    market_part = sum(b.points for b in breakdown if b.category != "integrity_reports")
    mit = min(mitigation, MAX_MITIGATION, market_part)
    if mit:
        breakdown.append(ScoreBreakdown(category="sporting_explanations", raw_points=-mitigation,
                                        cap=-MAX_MITIGATION, points=-mit))
        total -= mit
    return int(round(max(0.0, min(100.0, total)))), breakdown


def data_coverage(match: Match, statuses: dict[str, str], baseline_n: int) -> int:
    """0-100: how much of the evidence an expert would want is actually available."""
    from .analysis.odds import AGGREGATE_BOOKS, book_prices

    cov = 0
    if movement(match.odds, "1X2"):
        cov += 25
    elif book_prices(match.odds, "1X2", Phase.CLOSING):
        cov += 8
    books = [b for b in book_prices(match.odds, "1X2", Phase.CLOSING) if b not in AGGREGATE_BOOKS]
    cov += 10 if len(books) >= 4 else 5 if len(books) >= 2 else 0
    if movement(match.odds, "OU2.5"):
        cov += 10
    if any(q.market == "AH" and q.phase == Phase.CLOSING for q in match.odds):
        cov += 5
    if baseline_n >= 100:
        cov += 10
    elif baseline_n >= 30:
        cov += 5
    if match.stats.home_shots_on_target is not None:
        cov += 5
    ok = {"connected", "connected, nothing found for this match"}
    for name, status in statuses.items():
        if status in ok:
            if "injur" in name.lower() or "lineup" in name.lower():
                cov += 15
            elif "gdelt" in name.lower():
                cov += 10
            elif "curated" in name.lower():
                cov += 5
    if any(q.phase == Phase.LIVE for q in match.odds):
        cov += 5
    return min(100, cov)


def confidence_for(coverage: int) -> Confidence:
    if coverage >= 75:
        return Confidence.HIGH
    if coverage >= 50:
        return Confidence.MEDIUM
    return Confidence.LOW


def verdict_for(score: int, coverage: int) -> Verdict:
    if score >= 80:
        return Verdict.SERIOUS_CONCERNS
    if score >= 40:
        return Verdict.FURTHER_INVESTIGATION
    if coverage < 45:
        return Verdict.INSUFFICIENT_DATA
    return Verdict.NO_SIGNIFICANT_EVIDENCE
