"""Sporting context built only from results that were known before kickoff."""

from __future__ import annotations

from dataclasses import dataclass, field

from ..models import Match


@dataclass
class TeamContext:
    team: str
    played: int = 0
    points: int = 0
    goal_diff: int = 0
    position: int | None = None
    last5: list[str] = field(default_factory=list)   # "W","D","L", most recent last
    remaining: int | None = None

    @property
    def form_points(self) -> int:
        return sum({"W": 3, "D": 1, "L": 0}[r] for r in self.last5)


@dataclass
class MatchContext:
    home: TeamContext
    away: TeamContext
    teams_in_league: int
    round_fraction: float          # share of the season already played
    stakes: dict[str, str] = field(default_factory=dict)  # team -> description of what is at stake


def build_context(match: Match, season_matches: list[Match], relegation_places: int = 3,
                  split_format: bool = False) -> MatchContext:
    prior = [m for m in season_matches if m.played and (m.date, m.kickoff or "") < (match.date, match.kickoff or "")]
    teams = sorted({m.home for m in season_matches} | {m.away for m in season_matches})
    table: dict[str, TeamContext] = {t: TeamContext(t) for t in teams}
    for m in prior:
        for team, gf, ga in ((m.home, m.home_goals, m.away_goals), (m.away, m.away_goals, m.home_goals)):
            t = table[team]
            t.played += 1
            t.goal_diff += gf - ga
            r = "W" if gf > ga else "L" if gf < ga else "D"
            t.points += {"W": 3, "D": 1, "L": 0}[r]
            t.last5 = (t.last5 + [r])[-5:]
    ranked = sorted(table.values(), key=lambda t: (-t.points, -t.goal_diff, t.team))
    for i, t in enumerate(ranked, 1):
        t.position = i
    n = len(teams)
    games_per_team = 2 * (n - 1) if n > 1 else 0
    for t in table.values():
        t.remaining = max(0, games_per_team - t.played) if games_per_team else None

    home, away = table.get(match.home, TeamContext(match.home)), table.get(match.away, TeamContext(match.away))
    frac = (home.played + away.played) / (2 * games_per_team) if games_per_team else 0.0
    ctx = MatchContext(home, away, n, frac)
    if split_format:
        return ctx   # championship/relegation split: the double round-robin stakes model does not apply
    if games_per_team and frac >= 0.8:
        for t in (home, away):
            ctx.stakes[t.team] = _stakes(t, ranked, relegation_places)
    return ctx


def _stakes(t: TeamContext, ranked: list[TeamContext], relegation_places: int) -> str:
    """Coarse 'what is left to play for' using maximum attainable points (3 per remaining game)."""
    rem = t.remaining or 0
    max_pts = t.points + 3 * rem
    n = len(ranked)
    leader = ranked[0]
    safety_line_team = ranked[n - relegation_places - 1] if relegation_places and n > relegation_places else None
    first_relegated = ranked[n - relegation_places] if relegation_places and n > relegation_places else None
    runner_up = ranked[1] if n > 1 else None
    title_clinched = runner_up is not None and runner_up.points + 3 * (runner_up.remaining or 0) < leader.points
    if title_clinched and t is leader:
        return "title already secured (little left to play for in the league)"
    can_win_title = not title_clinched and max_pts >= leader.points
    if first_relegated is not None:
        relegation_max = first_relegated.points + 3 * (first_relegated.remaining or 0)
        safe = t.points > relegation_max
        doomed = safety_line_team is not None and max_pts < safety_line_team.points
    else:
        safe, doomed = True, False
    if doomed:
        return "already relegated (mathematically)"
    if can_win_title and t.position and t.position <= 3:
        return "title race"
    if not safe:
        return "relegation battle"
    if t.position and t.position <= max(4, n // 4):
        return "competing for top places / European qualification"
    return "little left to play for (safe, unlikely to change league position meaningfully)"
