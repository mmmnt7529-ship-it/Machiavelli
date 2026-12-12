from datetime import date

import pytest

from integrity_engine.analysis.context import build_context
from integrity_engine.investigator import MatchNotFound, find_match, resolve_team
from integrity_engine.models import Confidence, Evidence, EvidenceKind, Match, Verdict
from integrity_engine.scoring import band_for, confidence_for, score_evidence, verdict_for


def ev(cat, pts, kind=EvidenceKind.UNUSUAL_INDICATOR):
    return Evidence(kind=kind, category=cat, title=cat, points=pts)


def test_category_caps_and_total_clamp():
    score, bd = score_evidence([ev("market_movement", 25), ev("market_movement", 25), ev("bookmaker_divergence", 40)])
    assert score == 30 + 12
    mm = next(b for b in bd if b.category == "market_movement")
    assert mm.raw_points == 50 and mm.points == 30


def test_market_signals_alone_cannot_reach_serious_band():
    evidence = [ev(c, 100) for c in ("market_movement", "bookmaker_divergence", "outcome_alignment",
                                     "statistical", "historical_pattern")]
    score, _ = score_evidence(evidence)
    assert score == 70 and score < 80


def test_mitigation_is_bounded_and_never_cancels_reports():
    evidence = [ev("integrity_reports", 45, EvidenceKind.CONFIRMED_FINDING), ev("market_movement", 5),
                ev("form", -20, EvidenceKind.SPORTING_EXPLANATION)]
    score, bd = score_evidence(evidence)
    assert score == 45  # mitigation limited to the 5 market points
    assert any(b.category == "sporting_explanations" and b.points == -5 for b in bd)


def test_unknown_category_is_ignored():
    assert score_evidence([ev("made_up", 50)])[0] == 0


@pytest.mark.parametrize("score,label", [(0, "No significant"), (19, "No significant"), (20, "Low-level"),
                                         (40, "further investigation"), (60, "Significant warning"), (80, "Multiple serious")])
def test_bands(score, label):
    assert label.lower() in band_for(score).lower()


def test_verdicts_and_confidence():
    assert verdict_for(10, 30) == Verdict.INSUFFICIENT_DATA
    assert verdict_for(10, 70) == Verdict.NO_SIGNIFICANT_EVIDENCE
    assert verdict_for(45, 30) == Verdict.FURTHER_INVESTIGATION
    assert verdict_for(85, 90) == Verdict.SERIOUS_CONCERNS
    assert confidence_for(80) == Confidence.HIGH and confidence_for(60) == Confidence.MEDIUM
    assert confidence_for(20) == Confidence.LOW


def test_team_resolution():
    teams = ["Man City", "Man United", "Nott'm Forest", "Wolves", "Sheffield United"]
    assert resolve_team("Manchester City", teams) == "Man City"
    assert resolve_team("manchester utd", teams) == "Man United"
    assert resolve_team("Nottingham Forest", teams) == "Nott'm Forest"
    assert resolve_team("Wolverhampton Wanderers", teams) == "Wolves"
    with pytest.raises(MatchNotFound):
        resolve_team("Man", teams)
    with pytest.raises(MatchNotFound):
        resolve_team("Barcelona", teams)


def _m(i, h, a, hg, ag, d):
    return Match(match_id=f"x{i}", league_code="E0", league_name="L", season="2324", date=d, home=h, away=a,
                 home_goals=hg, away_goals=ag)


def test_find_match_requires_date_when_ambiguous():
    ms = [_m(1, "A", "B", 1, 0, date(2024, 1, 1)), _m(2, "A", "B", 0, 0, date(2024, 3, 1))]
    with pytest.raises(MatchNotFound, match="pass a date"):
        find_match(ms, "A", "B")
    assert find_match(ms, "A", "B", date(2024, 3, 1)).match_id == "x2"


def test_context_uses_only_prior_results_and_detects_clinched_title():
    from datetime import timedelta
    # 4-team double round robin (6 games each). Team A wins every game; final fixture is B vs A.
    teams = ["A", "B", "C", "D"]
    pairs = [(h, a) for h in teams for a in teams if h != a and (h, a) != ("B", "A")] + [("B", "A")]
    ms = []
    for i, (h, a) in enumerate(pairs):
        hg, ag = (2, 0) if h == "A" else (0, 2) if a == "A" else (1, 1)
        ms.append(_m(i, h, a, hg, ag, date(2024, 1, 1) + timedelta(days=i)))
    ctx = build_context(ms[-1], ms, relegation_places=1)
    assert ctx.away.team == "A" and ctx.away.played == 5 and ctx.away.points == 15
    assert ctx.home.played == 5                       # the match itself is not counted
    assert ctx.away.last5 == ["W"] * 5
    assert "title already secured" in ctx.stakes["A"]


def test_elo_flags_only_strong_upsets_and_only_scores_without_odds():
    from datetime import timedelta
    from integrity_engine.analysis.indicators import result_improbability
    from integrity_engine.analysis.strength import outcome_probs
    p = outcome_probs(1500, 1500)
    assert abs(sum(p.values()) - 1) < 1e-9 and p["H"] > p["A"]
    # SYNTHETIC: "Strong" beats "Weak" ten times, then loses 0-4 at home
    ms = []
    for i in range(10):
        h, a = ("Strong", "Weak") if i % 2 == 0 else ("Weak", "Strong")
        hg, ag = (3, 0) if h == "Strong" else (0, 3)
        ms.append(_m(i, h, a, hg, ag, date(2024, 1, 1) + timedelta(days=i)))
    upset = _m(99, "Strong", "Weak", 0, 4, date(2024, 2, 1))
    ms.append(upset)
    ev = result_improbability(upset, ms, has_odds=False)
    flagged = [e for e in ev if e.kind == EvidenceKind.UNUSUAL_INDICATOR]
    assert flagged and flagged[0].points == 3.0
    assert any(e.kind == EvidenceKind.SPORTING_EXPLANATION for e in ev)
    with_odds = result_improbability(upset, ms, has_odds=True)
    assert all(e.points == 0 for e in with_odds)
