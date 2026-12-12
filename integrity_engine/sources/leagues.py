"""League registry. Adding a league = adding one entry here."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class League:
    code: str                    # football-data.co.uk division code
    name: str
    country: str
    teams: int | None = None     # for table / motivation context
    relegation_places: int = 3
    odds_api_key: str | None = None   # The Odds API sport key
    api_football_id: int | None = None
    extra_format: bool = False   # football-data "new/" single-file format (closing odds only)
    source: str = "football-data"   # "football-data" | "api-football" (results only, no historical odds)
    split_format: bool = False      # season splits into championship/relegation groups


LEAGUES: dict[str, League] = {
    l.code: l
    for l in [
        League("E0", "Premier League", "England", 20, 3, "soccer_epl", 39),
        League("E1", "Championship", "England", 24, 3, "soccer_efl_champ", 40),
        League("E2", "League One", "England", 24, 4, "soccer_england_league1", 41),
        League("E3", "League Two", "England", 24, 2, "soccer_england_league2", 42),
        League("SC0", "Scottish Premiership", "Scotland", 12, 1, "soccer_spl", 179),
        League("D1", "Bundesliga", "Germany", 18, 2, "soccer_germany_bundesliga", 78),
        League("D2", "2. Bundesliga", "Germany", 18, 2, "soccer_germany_bundesliga2", 79),
        League("SP1", "La Liga", "Spain", 20, 3, "soccer_spain_la_liga", 140),
        League("SP2", "Segunda Division", "Spain", 22, 4, "soccer_spain_segunda_division", 141),
        League("I1", "Serie A", "Italy", 20, 3, "soccer_italy_serie_a", 135),
        League("I2", "Serie B", "Italy", 20, 3, "soccer_italy_serie_b", 136),
        League("F1", "Ligue 1", "France", 18, 2, "soccer_france_ligue_one", 61),
        League("F2", "Ligue 2", "France", 18, 2, "soccer_france_ligue_two", 62),
        League("N1", "Eredivisie", "Netherlands", 18, 2, "soccer_netherlands_eredivisie", 88),
        League("B1", "Pro League", "Belgium", 16, 2, "soccer_belgium_first_div", 144),
        League("P1", "Primeira Liga", "Portugal", 18, 2, "soccer_portugal_primeira_liga", 94),
        League("T1", "Super Lig", "Turkey", 20, 4, "soccer_turkey_super_league", 203),
        League("G1", "Super League", "Greece", 14, 2, "soccer_greece_super_league", 197),
        # "extra" leagues: one file per league, closing odds only (no early prices)
        League("BRA", "Serie A", "Brazil", 20, 4, "soccer_brazil_campeonato", 71, extra_format=True),
        League("ARG", "Liga Profesional", "Argentina", None, 0, "soccer_argentina_primera_division", 128, extra_format=True),
        League("USA", "MLS", "USA", None, 0, "soccer_usa_mls", 253, extra_format=True),
        League("MEX", "Liga MX", "Mexico", 18, 0, "soccer_mexico_ligamx", 262, extra_format=True),
        League("JPN", "J1 League", "Japan", 20, 3, "soccer_japan_j_league", 98, extra_format=True),
        League("SWE", "Allsvenskan", "Sweden", 16, 2, "soccer_sweden_allsvenskan", 113, extra_format=True),
        League("NOR", "Eliteserien", "Norway", 16, 2, "soccer_norway_eliteserien", 103, extra_format=True),
        League("CHN", "Super League", "China", 16, 2, "soccer_china_superleague", 169, extra_format=True),
        # results via API-Football only: no historical odds exist for these competitions in any connected source
        League("EGY", "Premier League", "Egypt", 18, 0, None, 233, source="api-football", split_format=True),
        League("KSA", "Pro League", "Saudi Arabia", 18, 3, "soccer_saudi_arabia_pro_league", 307, source="api-football"),
    ]
}


def get_league(code: str) -> League:
    try:
        return LEAGUES[code.upper()]
    except KeyError as exc:
        raise ValueError(f"unknown league code {code!r}; known: {', '.join(sorted(LEAGUES))}") from exc


def normalise_season(season: str) -> str:
    """Accept '2023-24', '2023/2024', '2324' -> '2324'. Extra leagues use a year, e.g. '2023'."""
    s = season.strip().replace("/", "-")
    if len(s) == 4 and s.isdigit():  # already a code ('2324') or a calendar year ('2024')
        return s
    if "-" in s:
        a, b = s.split("-", 1)
        if a.isdigit() and b.isdigit():
            return a[-2:] + b[-2:]
    raise ValueError(f"cannot understand season {season!r}")
