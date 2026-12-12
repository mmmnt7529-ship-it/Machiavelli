"""End-to-end: real football-data.co.uk rows served through a mocked HTTP layer."""

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from integrity_engine.investigator import Investigator, MatchNotFound
from integrity_engine.models import EvidenceKind, OddsQuote, Phase, Verdict
from integrity_engine.report import render_text
from integrity_engine.web.app import create_app

URL = "https://www.football-data.co.uk/mmz4281/2324/E0.csv"


@pytest.fixture
def served(fixture_text):
    with respx.mock(assert_all_called=False) as mock:
        mock.get(URL).mock(return_value=httpx.Response(
            200, text=fixture_text("E0_2324_first60.csv"), headers={"Last-Modified": "Sun, 19 May 2024 22:21:00 GMT"}))
        yield mock


async def test_investigate_real_match(settings, served):
    inv = Investigator(settings)
    try:
        r = await inv.investigate("E0", "2023-24", "Burnley", "Manchester City")
    finally:
        await inv.aclose()
    assert r.match.home == "Burnley" and r.match.result == "A"
    assert 0 <= r.score <= 100 and r.verdict in Verdict
    # every derived finding cites the CSV with publication and collection dates
    cited = [s for e in r.evidence for s in e.sources if s.url]
    assert cited and all(s.url.endswith("E0.csv") for s in cited)
    assert all(s.published_at and s.collected_at for s in cited)
    assert r.by_kind(EvidenceKind.MISSING_INFORMATION)
    assert any("volume" in e.title.lower() for e in r.by_kind(EvidenceKind.MISSING_INFORMATION))
    assert inv.store.get(r.investigation_id).score == r.score
    text = render_text(r)
    for heading in ("MATCH: Burnley vs Man City", "INTEGRITY RISK SCORE:", "EVIDENCE:", "Confirmed findings:",
                    "Unusual indicators:", "Normal sporting explanations:", "Missing information:", "VERDICT:",
                    "CONFIDENCE LEVEL:", "does NOT prove"):
        assert heading in text


async def test_planted_anomaly_raises_score_but_not_to_serious(settings, served):
    """A synthetic copy of a real match with a huge late move toward the eventual winner."""
    inv = Investigator(settings)
    try:
        season = await inv.load_season("E0", "2324")
        real = season[5]
        planted_odds = [q for q in real.odds if not (q.market == "1X2" and q.phase == Phase.CLOSING)]
        winner = real.result
        for b in {q.bookmaker for q in real.odds if q.market == "1X2"}:
            for sel in "HDA":
                price = 1.35 if sel == winner else 6.5
                planted_odds.append(OddsQuote(bookmaker=b, market="1X2", selection=sel, price=price, phase=Phase.CLOSING))
        planted = real.model_copy(update={"odds": planted_odds})
        r = await inv.investigate_match(planted, season, save=False)
        base = await inv.investigate_match(real, season, save=False)
    finally:
        await inv.aclose()
    assert r.score > base.score
    assert any(e.category == "outcome_alignment" and e.points > 0 for e in r.evidence)
    assert r.score < 80  # market data alone never reaches the "serious" band
    assert not r.by_kind(EvidenceKind.CONFIRMED_FINDING)


async def test_unknown_team(settings, served):
    inv = Investigator(settings)
    try:
        with pytest.raises(MatchNotFound):
            await inv.investigate("E0", "2324", "Real Madrid", "Arsenal")
    finally:
        await inv.aclose()


async def test_scan_ranks_matches(settings, served):
    inv = Investigator(settings)
    try:
        top = await inv.scan("E0", "2324", top=5)
    finally:
        await inv.aclose()
    assert len(top) == 5 and [r.score for r in top] == sorted([r.score for r in top], reverse=True)


def test_web_api_and_dashboard(settings, served):
    app = create_app(settings)
    with TestClient(app) as client:
        assert client.get("/api/health").json()["connectors"]["the-odds-api"] == "not configured"
        r = client.post("/api/investigations", json={"league": "E0", "season": "2023-24", "home": "Arsenal",
                                                    "away": "Nottingham Forest"})
        assert r.status_code == 200, r.text
        iid = r.json()["investigation_id"]
        assert client.get("/api/investigations").json()[0]["id"] == iid
        assert "INTEGRITY RISK SCORE" in client.get(f"/api/investigations/{iid}/report.txt").text
        page = client.get("/")
        assert page.status_code == 200 and "Arsenal vs Nott" in page.text
        detail = client.get(f"/investigations/{iid}")
        assert detail.status_code == 200 and "Missing information" in detail.text
        form = client.post("/investigate", data={"league": "E0", "season": "2023-24", "home": "Nope FC",
                                                 "away": "Arsenal", "match_date": ""}, follow_redirects=False)
        assert form.status_code == 303 and "error=" in form.headers["location"]
        assert client.post("/api/investigations", json={"league": "XX", "season": "2324", "home": "a",
                                                        "away": "b"}).status_code == 404


@pytest.mark.live
async def test_live_football_data(settings):
    """Hits the real football-data.co.uk (run with: pytest -m live)."""
    inv = Investigator(settings)
    try:
        r = await inv.investigate("E0", "2023-24", "Burnley", "Man City", save=False)
    finally:
        await inv.aclose()
    assert r.match.home_goals == 0 and r.match.away_goals == 3
