"""Results-only team-strength model (Elo), used when no betting odds exist.

Probabilities come from an Elo rating built only from matches played before kickoff. This is
far cruder than a betting market (it ignores injuries, lineups and transfers), so it can only
flag a *surprising result*. It says nothing about betting activity.
"""

from __future__ import annotations

import math

from ..models import Match

HOME_ADV = 60.0
K = 24.0
BASE_DRAW = 0.27


def outcome_probs(r_home: float, r_away: float) -> dict[str, float]:
    diff = r_home + HOME_ADV - r_away
    e = 1.0 / (1.0 + 10 ** (-diff / 400.0))
    p_draw = BASE_DRAW * math.exp(-((diff / 400.0) ** 2))
    return {"H": e * (1 - p_draw), "D": p_draw, "A": (1 - e) * (1 - p_draw)}


def pre_match_ratings(match: Match, season: list[Match]) -> tuple[dict[str, float], dict[str, int]]:
    ratings: dict[str, float] = {}
    played: dict[str, int] = {}
    key = (match.date, match.kickoff or "")
    for m in season:
        if not m.played or (m.date, m.kickoff or "") >= key:
            continue
        rh, ra = ratings.get(m.home, 1500.0), ratings.get(m.away, 1500.0)
        e = 1.0 / (1.0 + 10 ** (-(rh + HOME_ADV - ra) / 400.0))
        s = 1.0 if m.home_goals > m.away_goals else 0.5 if m.home_goals == m.away_goals else 0.0
        margin = math.log(abs(m.home_goals - m.away_goals) + 1) + 1
        ratings[m.home] = rh + K * margin * (s - e)
        ratings[m.away] = ra - K * margin * (s - e)
        played[m.home] = played.get(m.home, 0) + 1
        played[m.away] = played.get(m.away, 0) + 1
    return ratings, played
