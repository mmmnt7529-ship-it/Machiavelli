"""Match-by-match investigation pipeline.

1. identify teams + competition       6. betting-market movement (1X2, O/U, AH)
2. retrieve historical data           7. statistical anomalies
3. recent form / table                8. integrity reports (curated + optional news)
4. injuries / suspensions / lineups   9. sporting explanations
5. early vs closing odds             10. transparent scored assessment
"""

from __future__ import annotations

import asyncio
import difflib
import re
import unicodedata
from datetime import date

from . import DISCLAIMER
from .analysis import indicators as ind
from .analysis.baseline import Baseline
from .analysis.context import build_context
from .config import Settings
from .models import Evidence, EvidenceKind, InvestigationReport, Match
from .net.http import HttpClient, ResponseCache, SourceUnavailable
from .scoring import band_for, confidence_for, data_coverage, score_evidence, verdict_for
from .sources.base import ProviderResult, Status
from .sources.football_data_uk import FootballDataUK
from .sources.integrity_reports import CuratedReports, GdeltNews
from .sources.leagues import get_league, normalise_season
from .sources.live_odds import TheOddsApi, event_key, series_as_phases
from .sources.team_news import ApiFootball, ApiFootballResults
from .storage import Store


class MatchNotFound(LookupError):
    pass


ALIASES = {
    "manchester united": "man united", "manchester utd": "man united", "man utd": "man united",
    "manchester city": "man city", "nottingham forest": "nott'm forest", "wolverhampton": "wolves",
    "wolverhampton wanderers": "wolves", "tottenham hotspur": "tottenham", "spurs": "tottenham",
    "newcastle united": "newcastle", "sheffield united": "sheffield united", "brighton & hove albion": "brighton",
    "brighton and hove albion": "brighton", "west ham united": "west ham", "luton town": "luton",
    "leicester city": "leicester", "ipswich town": "ipswich", "afc bournemouth": "bournemouth",
    "real madrid": "real madrid", "atletico madrid": "ath madrid", "athletic bilbao": "ath bilbao",
    "bayern munich": "bayern munich", "inter milan": "inter", "ac milan": "milan",
    "paris saint-germain": "paris sg", "psg": "paris sg",
}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().strip()
    s = re.sub(r"\b(fc|afc|cf|sc)\b", "", s).strip()
    return ALIASES.get(s, s)


def resolve_team(name: str, teams: list[str]) -> str:
    """Map a user-supplied team name to the data source's spelling; refuse ambiguous guesses."""
    n = _norm(name)
    by_norm = {_norm(t): t for t in teams}
    if n in by_norm:
        return by_norm[n]
    contains = [t for k, t in by_norm.items() if n in k or k in n]
    if len(contains) == 1:
        return contains[0]
    close = difflib.get_close_matches(n, list(by_norm), n=3, cutoff=0.6)
    if len(close) == 1 or (close and difflib.SequenceMatcher(None, n, close[0]).ratio() >= 0.85):
        return by_norm[close[0]]
    hint = ", ".join(by_norm[c] for c in close) if close else ", ".join(sorted(teams))
    raise MatchNotFound(f"could not identify team {name!r}; candidates: {hint}")


def find_match(matches: list[Match], home: str, away: str, on: date | None = None) -> Match:
    teams = sorted({m.home for m in matches} | {m.away for m in matches})
    h, a = resolve_team(home, teams), resolve_team(away, teams)
    cands = [m for m in matches if m.home == h and m.away == a]
    if on:
        cands = [m for m in cands if abs((m.date - on).days) <= 1]
    if not cands:
        raise MatchNotFound(f"no fixture {h} vs {a}" + (f" on {on}" if on else "") + " in this season's data")
    if len(cands) > 1:
        raise MatchNotFound(f"{len(cands)} fixtures {h} vs {a}; pass a date: " + ", ".join(str(m.date) for m in cands))
    return cands[0]


class Investigator:
    def __init__(self, settings: Settings, http: HttpClient | None = None, store: Store | None = None):
        self.settings = settings
        self.store = store or Store(settings.db_path)
        self.http = http or HttpClient(
            ResponseCache(settings.db_path), min_interval=settings.http_min_interval,
            max_concurrency=settings.http_max_concurrency, user_agent=settings.user_agent)
        self.history = FootballDataUK(self.http)
        self.curated = CuratedReports(settings.curated_reports_path)
        self.news = GdeltNews(self.http, settings.enable_gdelt)
        self.team_news = ApiFootball(self.http, settings.api_football_key)
        self.results_feed = ApiFootballResults(self.http, settings.api_football_key)
        self.live = TheOddsApi(self.http, settings.odds_api_key, self.store)

    async def aclose(self) -> None:
        await self.http.aclose()

    async def load_season(self, league: str, season: str) -> list[Match]:
        lg = get_league(league)
        if lg.source == "api-football":
            return await self.results_feed.season(lg, season)
        return await self.history.season(league, season, current=_is_current(season))

    # --- entry points -----------------------------------------------------------------------
    async def investigate(self, league: str, season: str, home: str, away: str, on: date | None = None,
                          save: bool = True) -> InvestigationReport:
        matches = await self.load_season(league, season)
        match = find_match(matches, home, away, on)
        return await self.investigate_match(match, matches, save=save)

    async def investigate_live(self, league: str, home: str, away: str, kickoff: date,
                               reference_season: str, save: bool = True) -> InvestigationReport:
        """Investigate an upcoming/in-play match from odds snapshots recorded by `record_live`."""
        lg = get_league(league)
        key = event_key(lg.code, home, away, _as_dt(kickoff))
        series = self.store.snapshots(key)
        if not series:
            raise MatchNotFound(f"no recorded snapshots for {key}; run `record-live {lg.code}` before kickoff")
        reference = await self.load_season(league, reference_season)
        match = Match(match_id=key, league_code=lg.code, league_name=f"{lg.country} {lg.name}", season="live",
                      date=kickoff, home=home, away=away, odds=series_as_phases(series))
        return await self.investigate_match(match, reference, save=save, live=True)

    async def record_live(self, league: str) -> ProviderResult:
        return await self.live.record(league)

    # --- core ---------------------------------------------------------------------------------
    async def investigate_match(self, match: Match, season_matches: list[Match], *, save: bool = True,
                                live: bool = False, prepared: tuple[list[Match], Baseline] | None = None
                                ) -> InvestigationReport:
        league = get_league(match.league_code)
        match, issues = ind.sanitize_quotes(match)
        if prepared is None:
            prepared = self.prepare(season_matches)
        clean_season, full_baseline = prepared

        curated_res = self.curated.lookup(match)
        news_res, team_res = await asyncio.gather(
            self._safe(self.news.lookup(match), self.news.name),
            self._safe(self.team_news.lookup(match), self.team_news.name),
        )
        statuses = {r.provider: r.status.value for r in (curated_res, news_res, team_res)}
        if league.source == "api-football":
            statuses["API-Football (results)"] = "connected"
            statuses["Historical odds (any source)"] = "not available for this competition"
        else:
            statuses["football-data.co.uk (results, stats, odds)"] = "connected"
        statuses[self.live.name] = ("connected" if live else
                                    "not applicable (historical match; prices from football-data.co.uk)")

        baseline = full_baseline.without(match.match_id)
        ctx = None if live else build_context(match, clean_season, league.relegation_places, league.split_format)

        evidence: list[Evidence] = []
        if match.source:
            evidence.append(Evidence(kind=EvidenceKind.CONTEXT, category="identification",
                                     title=f"{match.home} vs {match.away}, {match.league_name} {match.season}, {match.date}",
                                     detail=_match_facts(match), sources=[match.source]))
        if live:
            evidence.append(Evidence(kind=EvidenceKind.CONTEXT, category="identification",
                                     title="Live investigation from recorded snapshots",
                                     detail="'Early' = first snapshot recorded by this engine, not the market opening. "
                                            "Baseline uses early-vs-closing moves from the reference season, whose time "
                                            "window differs; treat percentiles as approximate."))
        for msg in issues:
            evidence.append(Evidence(kind=EvidenceKind.CONTEXT, category="data_quality",
                                     title="Conflicting/implausible data excluded", detail=msg))
        mm, facts = ind.market_movement(match, baseline)
        evidence += mm
        evidence += ind.bookmaker_divergence(match, baseline)
        evidence += ind.outcome_alignment(match, facts)
        evidence += ind.statistical_checks(match, facts)
        evidence += ind.result_improbability(match, clean_season, has_odds=facts.get("move_1x2") is not None)
        evidence += ind.historical_patterns(match, baseline)
        evidence += team_res.evidence
        evidence += ind.sporting_explanations(match, ctx, facts, team_res.evidence)
        evidence += curated_res.evidence + news_res.evidence
        evidence += ind.missing_information(match, statuses, facts)

        score, breakdown = score_evidence(evidence)
        coverage = data_coverage(match, statuses, baseline.size("move_1x2"))
        report = InvestigationReport(
            match=match, score=score, band=band_for(score), verdict=verdict_for(score, coverage),
            confidence=confidence_for(coverage), data_coverage=coverage, breakdown=breakdown,
            evidence=evidence, connectors=statuses, disclaimer=DISCLAIMER,
        )
        if save:
            self.store.save(report)
        return report

    async def scan(self, league: str, season: str, top: int = 10) -> list[InvestigationReport]:
        """Score every match in a league-season (no external lookups per match) and return the top ones."""
        matches = await self.load_season(league, season)
        reports = []
        saved_flags = (self.news.enabled, self.team_news.key)
        self.news.enabled, self.team_news.key = False, None   # avoid hundreds of API calls during a scan
        try:
            prepared = self.prepare(matches)
            for m in matches:
                reports.append(await self.investigate_match(m, matches, save=False, prepared=prepared))
        finally:
            self.news.enabled, self.team_news.key = saved_flags
        reports.sort(key=lambda r: r.score, reverse=True)
        return reports[:top]

    @staticmethod
    def prepare(season_matches: list[Match]) -> tuple[list[Match], Baseline]:
        clean = [ind.sanitize_quotes(m)[0] for m in season_matches]
        return clean, Baseline(clean)

    async def _safe(self, coro, name: str) -> ProviderResult:
        try:
            return await coro
        except (SourceUnavailable, ValueError, KeyError) as exc:
            return ProviderResult(name, Status.UNAVAILABLE, message=str(exc))


def _match_facts(m: Match) -> str:
    parts = []
    if m.played:
        ht = f" (HT {m.ht_home_goals}-{m.ht_away_goals})" if m.ht_home_goals is not None else ""
        parts.append(f"Final score {m.home_goals}-{m.away_goals}{ht}.")
    if m.kickoff:
        parts.append(f"Kickoff {m.kickoff} (UK time).")
    if m.referee:
        parts.append(f"Referee: {m.referee}.")
    s = m.stats
    if s.home_shots is not None:
        parts.append(f"Shots {s.home_shots}-{s.away_shots}, on target {s.home_shots_on_target}-{s.away_shots_on_target}, "
                     f"corners {s.home_corners}-{s.away_corners}, yellow {s.home_yellow}-{s.away_yellow}, "
                     f"red {s.home_red}-{s.away_red}.")
    return " ".join(parts)


def _is_current(season: str) -> bool:
    s = normalise_season(season) if "-" in season or "/" in season or len(season) == 4 else season
    today = date.today()
    start = today.year if today.month >= 7 else today.year - 1
    return s == f"{start % 100:02d}{(start + 1) % 100:02d}" or s == str(today.year)


def _as_dt(d: date):
    from datetime import datetime, timezone
    return datetime(d.year, d.month, d.day, tzinfo=timezone.utc)


__all__ = ["Investigator", "MatchNotFound", "find_match", "resolve_team"]
