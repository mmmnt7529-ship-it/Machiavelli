from integrity_engine.analysis.odds import movement
from integrity_engine.models import Phase
from integrity_engine.sources.football_data_uk import csv_url, parse_csv
from integrity_engine.sources.leagues import get_league, normalise_season


def test_parse_current_format_real_rows(fixture_text):
    ms = parse_csv(fixture_text("E0_2324_first60.csv"), get_league("E0"), "2324")
    assert len(ms) == 60
    m = ms[0]
    assert (m.home, m.away, m.home_goals, m.away_goals, m.result) == ("Burnley", "Man City", 0, 3, "A")
    assert m.referee == "C Pawson" and m.stats.home_red == 1
    b365_early_h = [q.price for q in m.odds if q.bookmaker == "Bet365" and q.market == "1X2"
                    and q.selection == "H" and q.phase == Phase.EARLY]
    b365_close_h = [q.price for q in m.odds if q.bookmaker == "Bet365" and q.market == "1X2"
                    and q.selection == "H" and q.phase == Phase.CLOSING]
    assert b365_early_h == [8.0] and b365_close_h == [9.0]
    assert movement(m.odds, "1X2") is not None
    assert movement(m.odds, "OU2.5") is not None
    assert m.match_id == "E0-2324-20230811-burnley-man-city"


def test_parse_old_format_has_only_pinnacle_closing(fixture_text):
    ms = parse_csv(fixture_text("E0_1819_sample.csv"), get_league("E0"), "1819")
    m = ms[0]
    closing_books = {q.bookmaker for q in m.odds if q.phase == Phase.CLOSING}
    assert closing_books == {"Pinnacle"}
    assert m.kickoff is None
    mv = movement(m.odds, "1X2")
    assert mv is not None and "Pinnacle" in mv.basis


def test_parse_extra_league_format(fixture_text):
    ms = parse_csv(fixture_text("BRA_sample.csv"), get_league("BRA"), "2023")
    assert len(ms) == 3
    assert all(q.phase == Phase.CLOSING for m in ms for q in m.odds)
    assert movement(ms[0].odds, "1X2") is None  # no early prices -> no movement claimed


def test_blank_prices_stay_missing():
    header = "Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,B365H,B365D,B365A,B365CH,B365CD,B365CA\n"
    row = "E0,01/01/2024,A,B,1,0,2.0,3.0,,2.1,3.0,3.9\n"
    m = parse_csv(header + row, get_league("E0"), "2324")[0]
    assert not [q for q in m.odds if q.phase == Phase.EARLY and q.selection == "A"]
    assert movement(m.odds, "1X2") is None


def test_season_and_url():
    assert normalise_season("2023-24") == "2324"
    assert normalise_season("2023/2024") == "2324"
    assert normalise_season("2324") == "2324"
    assert csv_url(get_league("sp1"), "2023-24").endswith("/mmz4281/2324/SP1.csv")
    assert csv_url(get_league("BRA"), "2023").endswith("/new/BRA.csv")
