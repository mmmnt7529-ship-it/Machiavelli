import math

import pytest

from integrity_engine.analysis.baseline import Baseline
from integrity_engine.analysis.odds import (
    ah_line_shift, consensus, dispersion, fair_probabilities, movement, overround)
from integrity_engine.models import OddsQuote, Phase

from .conftest import quotes_1x2, synthetic_season


def test_fair_probabilities_remove_margin():
    prices = {"H": 2.0, "D": 3.4, "A": 3.8}
    fair = fair_probabilities(prices)
    assert math.isclose(sum(fair.values()), 1.0)
    assert overround(prices) > 0
    assert fair["H"] > fair["A"] > 0


def test_movement_detects_shortening_selection():
    q = quotes_1x2((2.5, 3.3, 2.9), (1.9, 3.5, 4.2))
    mv = movement(q, "1X2")
    assert mv is not None and mv.basis == "market average"
    assert mv.shortened == "H"
    assert mv.pct_points["H"] > 10
    assert mv.magnitude > 0.3


def test_movement_uses_common_books_only_without_average():
    q = quotes_1x2((2.5, 3.3, 2.9), (2.5, 3.3, 2.9), with_avg=False)
    # a book present only at close must not create a phantom movement
    q += [OddsQuote(bookmaker="NewBook", market="1X2", selection=s, price=p, phase=Phase.CLOSING)
          for s, p in zip("HDA", (1.5, 4.0, 6.0))]
    mv = movement(q, "1X2")
    assert "NewBook" not in mv.basis
    assert mv.magnitude == pytest.approx(0.0, abs=1e-9)


def test_movement_missing_phase_returns_none():
    q = [x for x in quotes_1x2((2, 3, 4), (2, 3, 4)) if x.phase == Phase.CLOSING]
    assert movement(q, "1X2") is None
    probs, desc = consensus(q, "1X2", Phase.CLOSING)
    assert probs and "average" in desc


def test_incomplete_price_sets_are_ignored():
    q = [OddsQuote(bookmaker="B", market="1X2", selection="H", price=2.0, phase=Phase.EARLY)]
    assert movement(q, "1X2") is None


def test_dispersion_identifies_outlier_book():
    q = quotes_1x2((2.5, 3.3, 2.9), (2.5, 3.3, 2.9), book_close_override={"Interwetten": (1.8, 3.6, 4.5)})
    d = dispersion(q, Phase.CLOSING)
    assert d.outlier_book == "Interwetten"
    assert d.max_spread > 0.08


def test_ah_line_shift():
    q = [OddsQuote(bookmaker="Bet365", market="AH", selection="home", price=1.9, phase=Phase.EARLY, line=-0.5),
         OddsQuote(bookmaker="Bet365", market="AH", selection="home", price=1.9, phase=Phase.CLOSING, line=-1.0)]
    assert ah_line_shift(q) == (-0.5, -1.0)


def test_baseline_percentile_and_leave_one_out():
    season = synthetic_season(100)
    outlier = season[0].model_copy(update={"match_id": "outlier", "odds": quotes_1x2((2.4, 3.3, 3.0), (1.6, 3.8, 6.0))})
    season.append(outlier)
    b = Baseline(season)
    biggest = max(season, key=lambda m: b.per_match[m.match_id]["move_1x2"])
    assert biggest.match_id == "outlier"
    full = b.position("move_1x2", b.per_match[biggest.match_id]["move_1x2"])
    loo = b.without(biggest.match_id)
    assert loo.size("move_1x2") == b.size("move_1x2") - 1
    pos = loo.position("move_1x2", b.per_match[biggest.match_id]["move_1x2"])
    assert pos.percentile == 100.0
    assert full.percentile < 100.0


def test_baseline_needs_enough_matches():
    b = Baseline(synthetic_season(10))
    assert b.position("move_1x2", 0.5) is None


def test_sanitize_drops_implausible_price_sets():
    from integrity_engine.analysis.indicators import sanitize_quotes
    from .conftest import synthetic_season
    m = synthetic_season(1)[0]
    # conflicting feed: a book whose closing prices imply a 40% margin is excluded, others kept
    bad = [OddsQuote(bookmaker="BrokenFeed", market="1X2", selection=s, price=p, phase=Phase.CLOSING)
           for s, p in zip("HDA", (1.5, 2.0, 2.2))]
    clean, issues = sanitize_quotes(m.model_copy(update={"odds": m.odds + bad}))
    assert not any(q.bookmaker == "BrokenFeed" for q in clean.odds)
    assert issues and "BrokenFeed" in issues[0]
    assert len(clean.odds) == len(m.odds)
