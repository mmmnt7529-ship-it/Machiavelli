from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pytest

from integrity_engine.config import Settings
from integrity_engine.models import Match, MatchStats, OddsQuote, Phase

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def fixture_text():
    def _read(name: str) -> str:
        return (FIXTURES / name).read_text(encoding="utf-8-sig")
    return _read


@pytest.fixture
def settings(tmp_path) -> Settings:
    reports = tmp_path / "reports.json"
    reports.write_text('{"records": []}')
    return Settings(db_path=tmp_path / "test.sqlite3", curated_reports_path=reports, http_min_interval=0.0)


def quotes_1x2(early: tuple[float, float, float], close: tuple[float, float, float],
               books=("Bet365", "Pinnacle", "William Hill", "Interwetten"), with_avg=True,
               book_close_override: dict | None = None) -> list[OddsQuote]:
    """SYNTHETIC test prices (unit tests only)."""
    q = []
    for phase, prices in ((Phase.EARLY, early), (Phase.CLOSING, close)):
        names = list(books) + (["Market average"] if with_avg else [])
        for b in names:
            p = prices
            if phase == Phase.CLOSING and book_close_override and b in book_close_override:
                p = book_close_override[b]
            for sel, price in zip(("H", "D", "A"), p):
                q.append(OddsQuote(bookmaker=b, market="1X2", selection=sel, price=price, phase=phase))
    return q


def synthetic_season(n: int = 120, league: str = "E0") -> list[Match]:
    """SYNTHETIC league-season with small, varied price moves - used only to test the statistics."""
    teams = [f"Team{i:02d}" for i in range(16)]
    out = []
    d0 = date(2023, 8, 12)
    for i in range(n):
        h, a = teams[i % 16], teams[(i * 7 + 3) % 16]
        if h == a:
            a = teams[(i + 1) % 16]
        drift = ((i * 37) % 11 - 5) / 100.0          # -5% .. +5% price change
        early = (2.4, 3.3, 3.0)
        close = (round(2.4 * (1 + drift), 2), 3.3, round(3.0 * (1 - drift), 2))
        out.append(Match(
            match_id=f"{league}-2324-{i:03d}-{h.lower()}-{a.lower()}", league_code=league,
            league_name="England Premier League", season="2324", date=d0 + timedelta(days=i // 8 * 7),
            home=h, away=a, home_goals=i % 3, away_goals=(i + 1) % 3,
            stats=MatchStats(home_shots_on_target=4, away_shots_on_target=4),
            odds=quotes_1x2(early, close)))
    return out
