import json
import time
from datetime import date, datetime, timedelta, timezone

import httpx
import pytest
import respx

from integrity_engine.models import EvidenceKind, Match, Phase
from integrity_engine.net.http import HttpClient, ResponseCache, SourceUnavailable
from integrity_engine.sources.base import Status
from integrity_engine.sources.integrity_reports import CuratedReports, GdeltNews, GDELT_URL, validate_record
from integrity_engine.sources.live_odds import TheOddsApi, parse_events, series_as_phases
from integrity_engine.sources.team_news import ApiFootball
from integrity_engine.storage import Store


@pytest.fixture
async def http(tmp_path):
    client = HttpClient(ResponseCache(tmp_path / "c.sqlite3"), min_interval=0.0, retries=3)
    yield client
    await client.aclose()


def match(**kw):
    base = dict(match_id="E0-2324-x", league_code="E0", league_name="England Premier League", season="2324",
                date=date(2024, 5, 1), home="Alpha", away="Beta", home_goals=1, away_goals=0)
    return Match(**(base | kw))


# --- HTTP layer -------------------------------------------------------------------------------
@respx.mock
async def test_cache_hit_and_last_modified(http):
    route = respx.get("https://ex.test/a.csv").mock(return_value=httpx.Response(
        200, text="x", headers={"Last-Modified": "Sun, 19 May 2024 22:21:00 GMT"}))
    r1 = await http.get("https://ex.test/a.csv", ttl=60)
    r2 = await http.get("https://ex.test/a.csv", ttl=60)
    assert route.call_count == 1 and r2.from_cache and not r1.from_cache
    assert r1.last_modified == datetime(2024, 5, 19, 22, 21, tzinfo=timezone.utc)
    assert r2.last_modified == r1.last_modified and r1.fetched_at.tzinfo is not None


@respx.mock
async def test_retry_then_success(http):
    route = respx.get("https://ex.test/b").mock(side_effect=[httpx.Response(503), httpx.Response(200, text="ok")])
    r = await http.get("https://ex.test/b", ttl=None)
    assert r.text() == "ok" and route.call_count == 2


@respx.mock
async def test_client_error_is_not_retried(http):
    route = respx.get("https://ex.test/c").mock(return_value=httpx.Response(404))
    with pytest.raises(SourceUnavailable):
        await http.get("https://ex.test/c")
    assert route.call_count == 1


@respx.mock
async def test_cache_key_excludes_secrets(tmp_path):
    cache = ResponseCache(tmp_path / "c.sqlite3")
    client = HttpClient(cache, min_interval=0.0)
    respx.get("https://ex.test/d").mock(return_value=httpx.Response(200, text="{}"))
    await client.get("https://ex.test/d", params={"apiKey": "SECRET", "q": 1}, cache_key_params={"q": 1})
    await client.aclose()
    import sqlite3
    keys = [r[0] for r in sqlite3.connect(cache.path).execute("SELECT key FROM http_cache")]
    assert keys and all("SECRET" not in k for k in keys)


async def test_rate_limiter_spaces_requests(tmp_path):
    client = HttpClient(None, min_interval=0.2)
    t0 = time.monotonic()
    for _ in range(3):
        await client.limiter.wait("h")
    assert time.monotonic() - t0 >= 0.39
    await client.aclose()


# --- curated integrity registry ---------------------------------------------------------------
def test_curated_registry_validation_and_matching(tmp_path):
    good = {"type": "official_sanction", "title": "Disciplinary decision", "url": "https://example.org/decision",
            "publisher": "Example FA", "published_at": "2024-06-01", "verification": "verified",
            "match": {"date": "2024-05-01", "home": "Alpha", "away": "Beta"}}
    unverified = good | {"type": "credible_media_report", "verification": "unconfirmed", "url": "https://news.example/x"}
    bad = {"type": "rumour", "title": "x"}
    assert validate_record(good) == []
    assert validate_record(bad)
    p = tmp_path / "r.json"
    p.write_text(json.dumps({"records": [good, unverified, bad]}))
    res = CuratedReports(p).lookup(match())
    assert res.status == Status.OK and len(res.evidence) == 2
    confirmed = [e for e in res.evidence if e.kind == EvidenceKind.CONFIRMED_FINDING]
    assert len(confirmed) == 1 and confirmed[0].points == 45
    assert confirmed[0].sources[0].url == "https://example.org/decision"
    media = [e for e in res.evidence if e.kind != EvidenceKind.CONFIRMED_FINDING][0]
    assert media.points <= 5  # unverified records are capped
    assert CuratedReports(p).lookup(match(date=date(2024, 5, 2))).status == Status.NO_MATCH


def test_curated_registry_missing_file(tmp_path):
    assert CuratedReports(tmp_path / "nope.json").lookup(match()).status == Status.NOT_CONFIGURED


# --- GDELT ----------------------------------------------------------------------------------
async def test_gdelt_disabled_by_default(http):
    res = await GdeltNews(http, enabled=False).lookup(match())
    assert res.status == Status.NOT_CONFIGURED and not res.evidence


@respx.mock
async def test_gdelt_hits_are_unconfirmed_low_weight(http):
    respx.get(GDELT_URL).mock(return_value=httpx.Response(200, json={"articles": [
        {"url": "https://news.example/a", "title": "Alpha Beta probe", "seendate": "20240502T101500Z", "domain": "news.example"}]}))
    res = await GdeltNews(http, enabled=True).lookup(match())
    e = res.evidence[0]
    assert e.sources[0].verification.value == "unconfirmed" and e.sources[0].reliability.value == "low"
    assert e.points <= 1 and e.sources[0].published_at.year == 2024


@respx.mock
async def test_gdelt_unavailable(http):
    respx.get(GDELT_URL).mock(return_value=httpx.Response(403))
    res = await GdeltNews(http, enabled=True).lookup(match())
    assert res.status == Status.UNAVAILABLE


# --- API-Football ------------------------------------------------------------------------------
async def test_api_football_not_configured(http):
    assert (await ApiFootball(http, None).lookup(match())).status == Status.NOT_CONFIGURED


@respx.mock
async def test_api_football_injuries_and_lineups(http):
    base = "https://v3.football.api-sports.io"
    respx.get(f"{base}/fixtures").mock(return_value=httpx.Response(200, json={"errors": [], "response": [
        {"fixture": {"id": 99, "date": "2024-05-01T14:00:00+00:00"}, "teams": {"home": {"name": "Alpha"}, "away": {"name": "Beta"}}}]}))
    respx.get(f"{base}/injuries").mock(return_value=httpx.Response(200, json={"errors": [], "response": [
        {"team": {"name": "Alpha"}, "player": {"name": "P One", "type": "Missing Fixture", "reason": "Knee"}}]}))
    respx.get(f"{base}/fixtures/lineups").mock(return_value=httpx.Response(200, json={"errors": [], "response": [
        {"team": {"name": "Beta"}, "formation": "4-4-2", "startXI": [{"player": {"name": "Q Two"}}]}]}))
    res = await ApiFootball(http, "KEY").lookup(match())
    assert res.status == Status.OK
    kinds = {e.kind for e in res.evidence}
    assert EvidenceKind.SPORTING_EXPLANATION in kinds and EvidenceKind.CONTEXT in kinds
    assert "P One" in res.evidence[0].detail


# --- The Odds API -------------------------------------------------------------------------------
ODDS_PAYLOAD = [{
    "id": "ev1", "commence_time": "2030-05-01T14:00:00Z", "home_team": "Alpha", "away_team": "Beta",
    "bookmakers": [{"title": "BookA", "markets": [
        {"key": "h2h", "outcomes": [{"name": "Alpha", "price": 2.1}, {"name": "Beta", "price": 3.6}, {"name": "Draw", "price": 3.3}]},
        {"key": "totals", "outcomes": [{"name": "Over", "price": 1.9, "point": 2.5}, {"name": "Under", "price": 1.95, "point": 2.5}]}]}]}]


def test_parse_odds_api_events():
    ev = parse_events(ODDS_PAYLOAD)[0]
    sels = {(q.market, q.selection): q.price for q in ev["quotes"]}
    assert sels[("1X2", "H")] == 2.1 and sels[("1X2", "D")] == 3.3 and sels[("OU2.5", "over")] == 1.9


@respx.mock
async def test_record_live_snapshots_and_phases(http, tmp_path):
    store = Store(tmp_path / "s.sqlite3")
    respx.get("https://api.the-odds-api.com/v4/sports/soccer_epl/odds").mock(
        return_value=httpx.Response(200, json=ODDS_PAYLOAD))
    api = TheOddsApi(http, "KEY", store)
    res = await api.record("E0")
    assert res.status == Status.OK and res.data["events"] == 1
    key = store.snapshot_events()[0]["event_key"]
    series = store.snapshots(key)
    assert series and all(q.phase == Phase.SNAPSHOT for q in series)
    # a second, later observation becomes the closing snapshot
    later = series[0].observed_at + timedelta(hours=2)
    store.add_snapshots(key, datetime(2030, 5, 1, 14, tzinfo=timezone.utc), later,
                        [q.model_copy(update={"price": q.price * 1.1}) for q in series])
    phased = series_as_phases(store.snapshots(key))
    assert {q.phase for q in phased} == {Phase.EARLY, Phase.CLOSING}


async def test_live_odds_not_configured(http, tmp_path):
    res = await TheOddsApi(http, None, Store(tmp_path / "s.sqlite3")).record("E0")
    assert res.status == Status.NOT_CONFIGURED


def test_parse_api_football_odds():
    from integrity_engine.today import current_season_code, parse_api_odds
    payload = {"response": [{"fixture": {"id": 7}, "update": "2026-12-12T12:28:40+00:00", "bookmakers": [
        {"name": "Bet365", "bets": [
            {"name": "Match Winner", "values": [{"value": "Home", "odd": "3.20"}, {"value": "Draw", "odd": "3.40"},
                                                {"value": "Away", "odd": "2.20"}]},
            {"name": "Goals Over/Under", "values": [{"value": "Over 2.5", "odd": "1.80"}, {"value": "Under 2.5", "odd": "2.00"},
                                                    {"value": "Over 3.5", "odd": "3.00"}]}]}]}]}
    quotes, updated = parse_api_odds(payload)
    got = {(q.market, q.selection): q.price for q in quotes}
    assert got == {("1X2", "H"): 3.2, ("1X2", "D"): 3.4, ("1X2", "A"): 2.2, ("OU2.5", "over"): 1.8, ("OU2.5", "under"): 2.0}
    assert all(q.phase == Phase.CLOSING and q.observed_at == updated for q in quotes)
    assert updated.hour == 12
    assert current_season_code(date(2026, 12, 12)) == "2627" and current_season_code(date(2027, 3, 1)) == "2627"
