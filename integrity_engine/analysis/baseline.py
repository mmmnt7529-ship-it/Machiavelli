"""League-season baselines: how unusual is a value relative to comparable matches?

A movement is only "unusual" relative to what normally happens in the same competition
and season (liquidity, information flow and bookmaker coverage differ a lot between
leagues), so every indicator is expressed as an empirical percentile and a robust z-score
(median / MAD) against the other matches of the same league-season.
"""

from __future__ import annotations

import bisect
import statistics
from dataclasses import dataclass

from ..models import Match
from .odds import match_features


@dataclass
class Position:
    value: float
    percentile: float       # share of baseline matches with a strictly smaller value (0-100)
    robust_z: float
    n: int
    median: float


class Baseline:
    def __init__(self, matches: list[Match], exclude_id: str | None = None):
        self.features: dict[str, list[float]] = {}
        self.per_match: dict[str, dict[str, float | None]] = {}
        for m in matches:
            f = match_features(m)
            self.per_match[m.match_id] = f
            if m.match_id == exclude_id:
                continue
            for k, v in f.items():
                if v is not None:
                    self.features.setdefault(k, []).append(v)
        for v in self.features.values():
            v.sort()

    def without(self, match_id: str) -> "Baseline":
        """Copy of this baseline with one match's values removed (cheap leave-one-out)."""
        clone = object.__new__(Baseline)
        clone.per_match = self.per_match
        clone.features = {k: list(v) for k, v in self.features.items()}
        for k, v in (self.per_match.get(match_id) or {}).items():
            if v is not None and k in clone.features:
                data = clone.features[k]
                i = bisect.bisect_left(data, v)
                if i < len(data) and data[i] == v:
                    data.pop(i)
        return clone

    def size(self, feature: str) -> int:
        return len(self.features.get(feature, []))

    def position(self, feature: str, value: float | None) -> Position | None:
        data = self.features.get(feature)
        if value is None or not data or len(data) < 20:
            return None
        med = statistics.median(data)
        mad = statistics.median(abs(x - med) for x in data) * 1.4826
        if mad <= 1e-12:
            mad = (statistics.pstdev(data) or 1e-9)
        pct = 100.0 * bisect.bisect_left(data, value) / len(data)
        return Position(value, pct, (value - med) / mad, len(data), med)
