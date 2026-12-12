"""football-data.co.uk: historical results, match statistics and bookmaker odds.

Reliability notes (shown in every report that uses this source):
* "Early" prices are collected by football-data.co.uk at a fixed time before the
  match (typically Friday afternoon for weekend games, Tuesday for midweek), not
  at true market opening. "Closing" prices are the last available before kickoff.
* The site does not publish market volumes or in-play prices.
* The engine never fills a missing price: absent columns stay absent.
"""

from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime

from ..models import Match, MatchStats, OddsQuote, Phase, Reliability, SourceRef, Verification
from ..net.http import CachedResponse, HttpClient
from .leagues import League, get_league, normalise_season

BASE = "https://www.football-data.co.uk"
SOURCE_NAME = "football-data.co.uk"

# bookmaker column prefix -> display name
BOOKMAKERS = {
    "B365": "Bet365",
    "BW": "Bet&Win",
    "IW": "Interwetten",
    "PS": "Pinnacle",
    "WH": "William Hill",
    "VC": "VC Bet",
    "LB": "Ladbrokes",
    "SJ": "Stan James",
    "GB": "Gamebookers",
    "BS": "Blue Square",
    "SB": "Sportingbet",
    "SY": "Stanleybet",
    "BFE": "Betfair Exchange",
    "BF": "Betfair",
    "1XB": "1xBet",
    "CL": "Coral",
    "BV": "BetVictor",
    "BFD": "Betfred",
    "PP": "Paddy Power",
    "SKB": "Sky Bet",
}
# columns that are aggregates over many books, not a single bookmaker
AGGREGATES = {"Avg": "Market average", "Max": "Market maximum", "BbAv": "Market average", "BbMx": "Market maximum"}

# Over/Under 2.5 prefixes: early, closing
OU_PREFIXES = {
    "B365": ("B365", "B365C"),
    "P": ("P", "PC"),
    "Avg": ("Avg", "AvgC"),
    "Max": ("Max", "MaxC"),
    "BbAv": ("BbAv", None),
    "BbMx": ("BbMx", None),
}
OU_NAMES = {"B365": "Bet365", "P": "Pinnacle", "Avg": "Market average", "Max": "Market maximum",
            "BbAv": "Market average", "BbMx": "Market maximum"}
# Asian handicap: (early line col, closing line col), per book prefix (early, closing)
AH_PREFIXES = {
    "B365": ("B365AH", "B365CAH"),
    "P": ("PAH", "PCAH"),
    "Avg": ("AvgAH", "AvgCAH"),
    "Max": ("MaxAH", "MaxCAH"),
    "BbAv": ("BbAvAH", None),
    "BbMx": ("BbMxAH", None),
}


def csv_url(league: League, season: str) -> str:
    if league.extra_format:
        return f"{BASE}/new/{league.code}.csv"
    return f"{BASE}/mmz4281/{normalise_season(season)}/{league.code}.csv"


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _float(row: dict, col: str) -> float | None:
    v = (row.get(col) or "").strip()
    if not v:
        return None
    try:
        f = float(v)
    except ValueError:
        return None
    return f


def _price(row: dict, col: str) -> float | None:
    f = _float(row, col)
    return f if f is not None and f > 1.0 else None   # decimal odds must exceed 1.0


def _int(row: dict, col: str) -> int | None:
    f = _float(row, col)
    return int(f) if f is not None else None


def _date(s: str) -> date:
    s = s.strip()
    for fmt in ("%d/%m/%Y", "%d/%m/%y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"bad date {s!r}")


def _odds_from_row(row: dict) -> list[OddsQuote]:
    quotes: list[OddsQuote] = []
    names = {**BOOKMAKERS, **AGGREGATES}

    # 1X2. Older files use Bb* aggregates ("BbAvH") for early prices.
    for prefix, name in names.items():
        for sel in ("H", "D", "A"):
            if prefix in ("BbAv", "BbMx"):
                early_col, close_col = f"{prefix}{sel}", None
            else:
                early_col, close_col = f"{prefix}{sel}", f"{prefix}C{sel}"
            for col, phase in ((early_col, Phase.EARLY), (close_col, Phase.CLOSING)):
                if col is None:
                    continue
                p = _price(row, col)
                if p is not None:
                    quotes.append(OddsQuote(bookmaker=name, market="1X2", selection=sel, price=p, phase=phase))

    for key, (early, close) in OU_PREFIXES.items():
        for pre, phase in ((early, Phase.EARLY), (close, Phase.CLOSING)):
            if pre is None:
                continue
            for sel, sym in (("over", ">2.5"), ("under", "<2.5")):
                p = _price(row, f"{pre}{sym}")
                if p is not None:
                    quotes.append(OddsQuote(bookmaker=OU_NAMES[key], market="OU2.5", selection=sel, price=p, phase=phase))

    early_line = _float(row, "AHh")
    if early_line is None:
        early_line = _float(row, "BbAHh")
    close_line = _float(row, "AHCh")
    for key, (early, close) in AH_PREFIXES.items():
        for pre, phase, line in ((early, Phase.EARLY, early_line), (close, Phase.CLOSING, close_line)):
            if pre is None or line is None:
                continue
            for sel, suf in (("home", "H"), ("away", "A")):
                p = _price(row, f"{pre}{suf}")
                if p is not None:
                    quotes.append(OddsQuote(bookmaker=OU_NAMES[key], market="AH", selection=sel,
                                            price=p, phase=phase, line=line))
    return quotes


def parse_csv(text: str, league: League, season: str, source: SourceRef | None = None) -> list[Match]:
    """Parse a football-data.co.uk CSV into Match objects. Rows without teams/date are skipped."""
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    matches: list[Match] = []
    for row in reader:
        row = {(k or "").strip(): (v or "") for k, v in row.items()}
        if league.extra_format:
            if (row.get("Season") or "").strip() not in {season, season.replace("-", "/")}:
                continue
            home, away = row.get("Home", "").strip(), row.get("Away", "").strip()
            hg, ag = _int(row, "HG"), _int(row, "AG")
        else:
            home, away = row.get("HomeTeam", "").strip(), row.get("AwayTeam", "").strip()
            hg, ag = _int(row, "FTHG"), _int(row, "FTAG")
        if not home or not away or not (row.get("Date") or "").strip():
            continue
        d = _date(row["Date"])
        matches.append(
            Match(
                match_id=f"{league.code}-{season}-{d:%Y%m%d}-{_slug(home)}-{_slug(away)}",
                league_code=league.code,
                league_name=f"{league.country} {league.name}",
                season=season,
                date=d,
                kickoff=(row.get("Time") or "").strip() or None,
                home=home,
                away=away,
                home_goals=hg,
                away_goals=ag,
                ht_home_goals=_int(row, "HTHG"),
                ht_away_goals=_int(row, "HTAG"),
                referee=(row.get("Referee") or "").strip() or None,
                stats=MatchStats(
                    home_shots=_int(row, "HS"), away_shots=_int(row, "AS"),
                    home_shots_on_target=_int(row, "HST"), away_shots_on_target=_int(row, "AST"),
                    home_fouls=_int(row, "HF"), away_fouls=_int(row, "AF"),
                    home_corners=_int(row, "HC"), away_corners=_int(row, "AC"),
                    home_yellow=_int(row, "HY"), away_yellow=_int(row, "AY"),
                    home_red=_int(row, "HR"), away_red=_int(row, "AR"),
                ),
                odds=_odds_from_row(row),
                source=source,
            )
        )
    matches.sort(key=lambda m: (m.date, m.kickoff or ""))
    return matches


def source_ref(resp: CachedResponse) -> SourceRef:
    return SourceRef(
        name=SOURCE_NAME,
        url=resp.url,
        published_at=resp.last_modified,
        collected_at=resp.fetched_at,
        reliability=Reliability.HIGH,
        verification=Verification.VERIFIED,
        note="Results, match statistics and bookmaker odds. Early prices are a fixed pre-match "
        "snapshot (not true opening); no volumes and no in-play prices.",
    )


class FootballDataUK:
    """Fetches and parses one league-season. Finished seasons are cached for 30 days."""

    name = SOURCE_NAME

    def __init__(self, http: HttpClient):
        self.http = http

    async def season(self, league_code: str, season: str, *, current: bool = False) -> list[Match]:
        league = get_league(league_code)
        season = season if league.extra_format else normalise_season(season)
        ttl = 6 * 3600 if current else 30 * 86400
        resp = await self.http.get(csv_url(league, season), ttl=ttl)
        return parse_csv(resp.text(), league, season, source_ref(resp))
