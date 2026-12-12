"""Injuries, suspensions and lineups via API-Football (api-sports.io). Needs API_FOOTBALL_KEY.

Late team news is the most common legitimate cause of late odds movement, so when this
provider is not connected the report says so and confidence is reduced.
"""

from __future__ import annotations

import re
from datetime import timedelta
import unicodedata

from ..models import Evidence, EvidenceKind, Match, Reliability, SourceRef, Verification
from ..net.http import HttpClient, SourceUnavailable
from .base import ProviderResult, Status
from .leagues import get_league

API = "https://v3.football.api-sports.io"


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = s.replace("utd", "united").replace("man ", "manchester ")
    return re.sub(r"[^a-z0-9]", "", s)


def _season_year(m: Match) -> int:
    s = m.season
    if len(s) == 4 and s.isdigit() and not s.startswith(("19", "20")):
        return 2000 + int(s[:2])
    return int(s[:4]) if s[:4].isdigit() else m.date.year


class ApiFootball:
    name = "API-Football (injuries, lineups)"

    def __init__(self, http: HttpClient, api_key: str | None):
        self.http, self.key = http, api_key
        self.known_fixtures: dict[str, int] = {}   # match_id -> API-Football fixture id (skips a lookup)

    def _headers(self) -> dict:
        return {"x-apisports-key": self.key or ""}

    async def _get(self, path: str, params: dict) -> dict:
        resp = await self.http.get(f"{API}/{path}", params=params, headers=self._headers(), ttl=12 * 3600)
        data = resp.json()
        if data.get("errors"):
            raise SourceUnavailable(f"API-Football error: {data['errors']}")
        return data | {"_fetched_at": resp.fetched_at, "_url": resp.url}

    async def lookup(self, match: Match) -> ProviderResult:
        if not self.key:
            return ProviderResult(self.name, Status.NOT_CONFIGURED,
                                  message="set API_FOOTBALL_KEY to retrieve injuries, suspensions and lineups")
        league = get_league(match.league_code)
        if not league.api_football_id:
            return ProviderResult(self.name, Status.UNAVAILABLE, message="league not mapped to API-Football")
        try:
            if match.match_id in self.known_fixtures:
                fid = self.known_fixtures[match.match_id]
                inj = await self._get("injuries", {"fixture": fid})
                lineups = await self._get("fixtures/lineups", {"fixture": fid})
                return self._evidence(fid, inj, lineups)
            # query the whole season (cached, shared with the results feed) and filter locally:
            # the free plan refuses `date` queries outside a few days around today
            fx = await self._get("fixtures", {"league": league.api_football_id, "season": _season_year(match)})
            fixture = None
            for f in fx.get("response", []):
                teams = f.get("teams", {})
                if f.get("fixture", {}).get("date", "")[:10] not in {match.date.isoformat(), (match.date + timedelta(days=1)).isoformat(), (match.date - timedelta(days=1)).isoformat()}:
                    continue
                if {_norm(teams.get("home", {}).get("name", "")), _norm(teams.get("away", {}).get("name", ""))} == \
                        {_norm(match.home), _norm(match.away)}:
                    fixture = f
                    break
            if fixture is None:
                return ProviderResult(self.name, Status.NO_MATCH, message="fixture not found on API-Football")
            fid = fixture["fixture"]["id"]
            inj = await self._get("injuries", {"fixture": fid})
            lineups = await self._get("fixtures/lineups", {"fixture": fid})
        except SourceUnavailable as exc:
            return ProviderResult(self.name, Status.UNAVAILABLE, message=str(exc))
        return self._evidence(fid, inj, lineups)

    def _evidence(self, fid: int, inj: dict, lineups: dict) -> ProviderResult:
        src = SourceRef(name="API-Football", url=f"{API}/injuries?fixture={fid}", collected_at=inj["_fetched_at"],
                        reliability=Reliability.MEDIUM, verification=Verification.UNCONFIRMED,
                        note="Commercial data feed; player availability as reported by clubs/media.")
        evidence: list[Evidence] = []
        by_team: dict[str, list[str]] = {}
        for item in inj.get("response", []):
            team = item.get("team", {}).get("name", "?")
            p = item.get("player", {})
            by_team.setdefault(team, []).append(f"{p.get('name')} ({p.get('type')}: {p.get('reason')})")
        for team, players in by_team.items():
            evidence.append(Evidence(
                kind=EvidenceKind.SPORTING_EXPLANATION, category="team_news",
                title=f"{team}: {len(players)} player(s) unavailable or doubtful",
                detail="; ".join(players), sources=[src], metrics={"team": team, "count": len(players)},
            ))
        for lu in lineups.get("response", []):
            team = lu.get("team", {}).get("name", "?")
            xi = [x.get("player", {}).get("name") for x in lu.get("startXI", [])]
            evidence.append(Evidence(
                kind=EvidenceKind.CONTEXT, category="team_news", title=f"{team} starting XI ({lu.get('formation')})",
                detail=", ".join(filter(None, xi)), sources=[src.model_copy(update={"url": f"{API}/fixtures/lineups?fixture={fid}"})],
            ))
        return ProviderResult(self.name, Status.OK, evidence, data={"fixture_id": fid, "injuries": by_team})


class ApiFootballResults:
    """League-season results from API-Football, for competitions football-data.co.uk does not cover.

    Provides fixtures, scores and referees only. API-Football keeps bookmaker odds for just a
    few days around each fixture, so historical odds are NOT available from this feed.
    """

    name = "API-Football (results)"

    def __init__(self, http: HttpClient, api_key: str | None):
        self.http, self.key = http, api_key

    async def season(self, league, season: str) -> list[Match]:
        from datetime import datetime as _dt

        from ..models import Match as _Match

        if not self.key:
            raise SourceUnavailable("API_FOOTBALL_KEY is not set; it is required for this competition")
        year = int(season[:4]) if season[:4].isdigit() else int(season)
        url = f"{API}/fixtures"
        resp = await self.http.get(url, params={"league": league.api_football_id, "season": year},
                                   headers={"x-apisports-key": self.key}, ttl=30 * 86400,
                                   cache_key_params={"league": league.api_football_id, "season": year})
        data = resp.json()
        if data.get("errors"):
            raise SourceUnavailable(f"API-Football: {data['errors']}")
        src = SourceRef(name="API-Football", url=f"{url}?league={league.api_football_id}&season={year}",
                        collected_at=resp.fetched_at, published_at=resp.last_modified,
                        reliability=Reliability.MEDIUM, verification=Verification.UNCONFIRMED,
                        note="Commercial results feed; not cross-checked against the national federation. "
                             "No historical odds.")
        out = []
        for f in data.get("response", []):
            fx, teams, goals = f["fixture"], f["teams"], f["goals"]
            kick = _dt.fromisoformat(fx["date"])
            finished = fx["status"]["short"] in {"FT", "AET", "PEN"}
            ht = (f.get("score") or {}).get("halftime") or {}
            home, away = teams["home"]["name"], teams["away"]["name"]
            out.append(_Match(
                match_id=f"{league.code}-{year}-{kick:%Y%m%d}-{_slug(home)}-{_slug(away)}",
                league_code=league.code, league_name=f"{league.country} {league.name}", season=str(year),
                date=kick.date(), kickoff=f"{kick:%H:%M} UTC", home=home, away=away,
                home_goals=goals["home"] if finished else None, away_goals=goals["away"] if finished else None,
                ht_home_goals=ht.get("home") if finished else None, ht_away_goals=ht.get("away") if finished else None,
                referee=fx.get("referee") or None, source=src,
            ))
        out.sort(key=lambda m: (m.date, m.kickoff or ""))
        return out


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
