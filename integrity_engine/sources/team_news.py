"""Injuries, suspensions and lineups via API-Football (api-sports.io). Needs API_FOOTBALL_KEY.

Late team news is the most common legitimate cause of late odds movement, so when this
provider is not connected the report says so and confidence is reduced.
"""

from __future__ import annotations

import re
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
            fx = await self._get("fixtures", {"league": league.api_football_id, "season": _season_year(match),
                                              "date": match.date.isoformat()})
            fixture = None
            for f in fx.get("response", []):
                teams = f.get("teams", {})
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
