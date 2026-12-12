"""Live odds via The Odds API (https://the-odds-api.com). Needs ODDS_API_KEY.

The free tier gives current prices only, so the engine builds its own time series: each
`record()` call stores a timestamped snapshot of every bookmaker's price. The first
snapshot this engine observed is labelled "first observed" - never "opening" - because the
true opening price is unknown unless the snapshot recorder was running when the market opened.
Snapshots taken after kickoff are stored as in-play.
"""

from __future__ import annotations

from datetime import datetime, timezone

from ..models import OddsQuote, Phase
from ..net.http import HttpClient, SourceUnavailable
from ..storage import Store
from .base import ProviderResult, Status
from .leagues import get_league

API = "https://api.the-odds-api.com/v4"


def event_key(league_code: str, home: str, away: str, commence: datetime) -> str:
    return f"{league_code}:{commence:%Y-%m-%d}:{home}:{away}"


def parse_events(payload: list[dict]) -> list[dict]:
    """Normalise The Odds API /odds payload into events with OddsQuote lists."""
    events = []
    for ev in payload:
        commence = datetime.fromisoformat(ev["commence_time"].replace("Z", "+00:00"))
        home, away = ev["home_team"], ev["away_team"]
        quotes: list[OddsQuote] = []
        for bm in ev.get("bookmakers", []):
            for mk in bm.get("markets", []):
                if mk["key"] == "h2h":
                    for o in mk["outcomes"]:
                        sel = "H" if o["name"] == home else "A" if o["name"] == away else "D"
                        quotes.append(OddsQuote(bookmaker=bm["title"], market="1X2", selection=sel,
                                                price=float(o["price"]), phase=Phase.SNAPSHOT))
                elif mk["key"] == "totals":
                    for o in mk["outcomes"]:
                        if float(o.get("point", 0)) == 2.5:
                            quotes.append(OddsQuote(bookmaker=bm["title"], market="OU2.5",
                                                    selection=o["name"].lower(), price=float(o["price"]),
                                                    phase=Phase.SNAPSHOT))
        events.append({"id": ev.get("id"), "home": home, "away": away, "commence": commence, "quotes": quotes})
    return events


class TheOddsApi:
    name = "The Odds API (live odds snapshots)"

    def __init__(self, http: HttpClient, api_key: str | None, store: Store):
        self.http, self.key, self.store = http, api_key, store

    async def record(self, league_code: str) -> ProviderResult:
        """Fetch current prices for a league and append a snapshot for every event."""
        if not self.key:
            return ProviderResult(self.name, Status.NOT_CONFIGURED, message="set ODDS_API_KEY to record live odds")
        league = get_league(league_code)
        if not league.odds_api_key:
            return ProviderResult(self.name, Status.UNAVAILABLE, message="league not mapped to The Odds API")
        params = {"apiKey": self.key, "regions": "uk,eu", "markets": "h2h,totals", "oddsFormat": "decimal"}
        try:
            resp = await self.http.get(f"{API}/sports/{league.odds_api_key}/odds", params=params, ttl=0,
                                       cache_key_params={"regions": "uk,eu", "markets": "h2h,totals"})
        except SourceUnavailable as exc:
            return ProviderResult(self.name, Status.UNAVAILABLE, message=str(exc))
        events = parse_events(resp.json())
        now = resp.fetched_at
        stored = 0
        for ev in events:
            stored += self.store.add_snapshots(event_key(league.code, ev["home"], ev["away"], ev["commence"]),
                                               ev["commence"], now, ev["quotes"])
        return ProviderResult(self.name, Status.OK, data={"events": len(events), "quotes": stored,
                                                          "observed_at": now.isoformat()})


def series_as_phases(quotes: list[OddsQuote]) -> list[OddsQuote]:
    """Map a recorded series onto EARLY (first pre-match snapshot) / CLOSING (last pre-match) / LIVE."""
    pre = [q for q in quotes if q.phase == Phase.SNAPSHOT]
    live = [q for q in quotes if q.phase == Phase.LIVE]
    out: list[OddsQuote] = []
    if pre:
        first_t, last_t = pre[0].observed_at, pre[-1].observed_at
        out += [q.model_copy(update={"phase": Phase.EARLY}) for q in pre if q.observed_at == first_t]
        if last_t != first_t:
            out += [q.model_copy(update={"phase": Phase.CLOSING}) for q in pre if q.observed_at == last_t]
    out += live
    return out


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
