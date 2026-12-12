"""Investigate today's (or any near-today) matches.

Prices
* EARLY  : football-data.co.uk `fixtures.csv`, collected before the weekend/midweek round
           (its Last-Modified header is reported as the collection time of those prices).
* CLOSING: API-Football's latest pre-match odds for the fixture (its `update` timestamp is
           reported). For matches not yet started this is the price at query time, not the
           final close, so movement may still grow before kickoff.
Movement is computed only over bookmakers present in both snapshots, so different bookmaker
panels cannot create a phantom move. The comparison baseline is the league's current season
(early vs true closing prices); because today's window ends earlier, percentiles are
conservative.
"""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime

from .investigator import Investigator, MatchNotFound, resolve_team
from .models import InvestigationReport, Match, OddsQuote, Phase, Reliability, SourceRef, Verification
from .net.http import SourceUnavailable
from .sources.football_data_uk import BASE, parse_csv, source_ref
from .sources.leagues import LEAGUES, get_league
from .sources.team_news import API

# preferred order when more matches are available than requested
LEAGUE_PRIORITY = ["E0", "SP1", "I1", "D1", "F1", "N1", "P1", "T1", "B1", "SC0", "G1", "E1", "D2", "I2", "SP2", "F2",
                   "E2", "E3"]
FINISHED = {"FT", "AET", "PEN"}
NOT_STARTED = {"NS", "TBD"}


def current_season_code(d: date) -> str:
    start = d.year if d.month >= 7 else d.year - 1
    return f"{start % 100:02d}{(start + 1) % 100:02d}"


@dataclass
class TodayResult:
    reports: list[InvestigationReport]
    skipped: list[str]
    requests_note: str


def parse_api_odds(payload: dict) -> tuple[list[OddsQuote], datetime | None]:
    quotes: list[OddsQuote] = []
    updated = None
    for item in payload.get("response", []):
        updated = datetime.fromisoformat(item["update"]) if item.get("update") else None
        for bm in item.get("bookmakers", []):
            for bet in bm.get("bets", []):
                if bet["name"] == "Match Winner":
                    for v in bet["values"]:
                        sel = {"Home": "H", "Draw": "D", "Away": "A"}.get(v["value"])
                        if sel:
                            quotes.append(OddsQuote(bookmaker=bm["name"], market="1X2", selection=sel,
                                                    price=float(v["odd"]), phase=Phase.CLOSING, observed_at=updated))
                elif bet["name"] == "Goals Over/Under":
                    for v in bet["values"]:
                        if v["value"] in ("Over 2.5", "Under 2.5"):
                            quotes.append(OddsQuote(bookmaker=bm["name"], market="OU2.5",
                                                    selection=v["value"].split()[0].lower(), price=float(v["odd"]),
                                                    phase=Phase.CLOSING, observed_at=updated))
    return [q for q in quotes if q.price > 1.0], updated


async def investigate_today(inv: Investigator, on: date, min_n: int = 8, max_n: int = 16,
                            leagues: list[str] | None = None) -> TodayResult:
    http, key = inv.http, inv.settings.api_football_key
    if not key:
        raise SourceUnavailable("API_FOOTBALL_KEY is required for today's prices and results")
    headers = {"x-apisports-key": key}

    # 1. early prices for the round
    fx_resp = await http.get(f"{BASE}/fixtures.csv", ttl=3 * 3600)
    rows_by_div: dict[str, list[str]] = {}
    text = fx_resp.text()
    header, *lines = text.splitlines()
    for line in lines:
        div = line.split(",", 1)[0]
        rows_by_div.setdefault(div, []).append(line)
    early_src = source_ref(fx_resp).model_copy(update={
        "note": "Early prices for the current round; the file's Last-Modified time is when they were collected."})

    # 2. today's fixtures (results / status / fixture ids)
    api_fx = (await http.get(f"{API}/fixtures", params={"date": on.isoformat()}, headers=headers, ttl=600,
                             cache_key_params={"date": on.isoformat()})).json()
    if api_fx.get("errors"):
        raise SourceUnavailable(f"API-Football: {api_fx['errors']}")
    by_league: dict[int, list[dict]] = {}
    for f in api_fx.get("response", []):
        by_league.setdefault(f["league"]["id"], []).append(f)

    order = leagues or LEAGUE_PRIORITY
    candidates: list[tuple[str, Match, dict]] = []
    skipped: list[str] = []
    for code in order:
        if code not in rows_by_div or code not in LEAGUES:
            continue
        lg = get_league(code)
        early = [m for m in parse_csv(header + "\n" + "\n".join(rows_by_div[code]), lg, current_season_code(on), early_src)
                 if m.date == on]
        api_list = by_league.get(lg.api_football_id or -1, [])
        names = sorted({m.home for m in early} | {m.away for m in early})
        for f in api_list:
            try:
                h = resolve_team(f["teams"]["home"]["name"], names)
                a = resolve_team(f["teams"]["away"]["name"], names)
            except MatchNotFound:
                continue
            m = next((x for x in early if x.home == h and x.away == a), None)
            if m is None:
                continue
            if f["fixture"]["status"]["short"] in {"PST", "CANC", "ABD", "AWD", "WO"}:
                skipped.append(f"{m.label}: {f['fixture']['status']['long']}")
                continue
            candidates.append((code, m, f))
    if len(candidates) < min_n:
        raise MatchNotFound(f"only {len(candidates)} of today's matches have both early prices and an API-Football "
                            f"fixture (minimum {min_n})")

    # spread the selection across leagues (round-robin by priority) up to max_n
    picked: list[tuple[str, Match, dict]] = []
    pools = {c: [x for x in candidates if x[0] == c] for c in order}
    while len(picked) < max_n and any(pools.values()):
        for c in order:
            if pools.get(c) and len(picked) < max_n:
                picked.append(pools[c].pop(0))

    # 3. latest pre-match prices + investigation
    reports: list[InvestigationReport] = []
    seasons: dict[str, list[Match]] = {}
    for code, m, f in picked:
        fid = f["fixture"]["id"]
        try:
            odds_resp = await http.get(f"{API}/odds", params={"fixture": fid}, headers=headers, ttl=900,
                                       cache_key_params={"fixture": fid})
            payload = odds_resp.json()
            got = {item.get("fixture", {}).get("id") for item in payload.get("response", [])}
            if got and got != {fid}:
                skipped.append(f"{m.label}: odds response belongs to fixture(s) {sorted(got)}, not {fid}; discarded")
                continue
            latest, updated = parse_api_odds(payload)
        except SourceUnavailable as exc:
            skipped.append(f"{m.label}: odds unavailable ({exc})")
            continue
        if not latest:
            skipped.append(f"{m.label}: API-Football has no odds for this fixture")
            continue
        status = f["fixture"]["status"]["short"]
        goals = f["goals"]
        finished = status in FINISHED
        match = m.model_copy(update={
            "odds": [q for q in m.odds if q.phase == Phase.EARLY] + latest,
            "home_goals": goals["home"] if finished else None,
            "away_goals": goals["away"] if finished else None,
            "ht_home_goals": (f.get("score") or {}).get("halftime", {}).get("home") if finished else None,
            "ht_away_goals": (f.get("score") or {}).get("halftime", {}).get("away") if finished else None,
            "kickoff": f"{datetime.fromisoformat(f['fixture']['date']):%H:%M} UTC",
            "referee": f["fixture"].get("referee") or m.referee,
            "source": early_src.model_copy(update={"note": (
                f"Early prices: football-data.co.uk fixtures.csv. Latest pre-match prices: API-Football odds "
                f"(fixture {fid}, updated {updated:%Y-%m-%d %H:%M UTC} if available). Status at collection: "
                f"{f['fixture']['status']['long']}.") if updated else early_src.note}),
        })
        if code not in seasons:
            try:
                seasons[code] = await inv.load_season(code, current_season_code(on))
            except SourceUnavailable as exc:
                skipped.append(f"{m.label}: season baseline unavailable ({exc})")
                continue
        season = [x for x in seasons[code] if x.match_id != match.match_id] + [match]
        inv.team_news.known_fixtures[match.match_id] = fid
        r = await inv.investigate_match(match, season, save=True)
        r.connectors["API-Football (latest pre-match odds)"] = "connected"
        r.connectors["football-data.co.uk fixtures.csv (early odds)"] = "connected"
        r.evidence.insert(0, _timing_note(match, f, updated, fx_resp.last_modified))
        inv.store.save(r)
        reports.append(r)
    return TodayResult(reports, skipped, "")


def _timing_note(match: Match, f: dict, updated: datetime | None, early_at: datetime | None):
    from .models import Evidence, EvidenceKind
    status = f["fixture"]["status"]
    pending = status["short"] in NOT_STARTED
    return Evidence(
        kind=EvidenceKind.CONTEXT, category="identification",
        title=f"Price snapshots: early {early_at:%a %d %b %H:%M UTC} -> latest pre-match "
              f"{updated:%a %d %b %H:%M UTC}" if early_at and updated else "Price snapshots",
        detail=(f"Match status when collected: {status['long']}"
                + (f" ({status.get('elapsed')}')" if status.get("elapsed") and not pending and status["short"] not in FINISHED else "")
                + ". " + ("The match had not started: prices can still move before kickoff, so this is a provisional "
                          "reading." if pending else "The latest snapshot predates kickoff.")),
        sources=[SourceRef(name="API-Football", url=f"{API}/odds?fixture={f['fixture']['id']}", published_at=updated,
                           collected_at=datetime.now().astimezone(), reliability=Reliability.MEDIUM,
                           verification=Verification.UNCONFIRMED,
                           note="Commercial odds feed aggregating listed bookmakers.")])


async def investigate_today_early_only(inv: Investigator, on: date, min_n: int = 8, max_n: int = 16,
                                       leagues: list[str] | None = None, upcoming_only: bool = True,
                                       now: datetime | None = None) -> TodayResult:
    """No API key needed: one early price snapshot per match from football-data.co.uk.

    Price *movement* cannot be measured from a single snapshot, so this mode screens only
    bookmaker disagreement, the exchange-vs-bookmaker gap and sporting context.
    """
    from datetime import timezone

    fx_resp = await inv.http.get(f"{BASE}/fixtures.csv", ttl=3 * 3600)
    header, *lines = fx_resp.text().splitlines()
    rows_by_div: dict[str, list[str]] = {}
    for line in lines:
        rows_by_div.setdefault(line.split(",", 1)[0], []).append(line)
    early_src = source_ref(fx_resp).model_copy(update={
        "note": "Early prices for the current round (single snapshot; collection time = Last-Modified)."})
    now = now or datetime.now(timezone.utc)
    order = leagues or LEAGUE_PRIORITY
    pools: dict[str, list[Match]] = {}
    skipped: list[str] = []
    for code in order:
        if code not in rows_by_div or code not in LEAGUES:
            continue
        ms = [m for m in parse_csv(header + "\n" + "\n".join(rows_by_div[code]), get_league(code),
                                   current_season_code(on), early_src) if m.date == on]
        if upcoming_only:
            # football-data kickoff times are UK local time; UTC == UK time from late October to late March
            ms = [m for m in ms if m.kickoff and m.kickoff >= f"{now:%H:%M}"]
        if ms:
            pools[code] = sorted(ms, key=lambda m: m.kickoff or "")
    total = sum(len(v) for v in pools.values())
    if total < min_n:
        raise MatchNotFound(f"only {total} matches available today with early prices (minimum {min_n})")
    picked: list[Match] = []
    while len(picked) < max_n and any(pools.values()):
        for c in order:
            if pools.get(c) and len(picked) < max_n:
                picked.append(pools[c].pop(0))

    from .models import Evidence, EvidenceKind
    reports: list[InvestigationReport] = []
    seasons: dict[str, list[Match]] = {}
    for m in picked:
        code = m.league_code
        if code not in seasons:
            try:
                seasons[code] = await inv.load_season(code, current_season_code(on))
            except SourceUnavailable as exc:
                skipped.append(f"{m.label}: season baseline unavailable ({exc})")
                seasons[code] = []
        if not seasons[code]:
            continue
        season = [x for x in seasons[code] if x.match_id != m.match_id] + [m]
        r = await inv.investigate_match(m, season, save=False)
        r.evidence.insert(0, Evidence(
            kind=EvidenceKind.CONTEXT, category="identification",
            title=f"Pre-match screening from one price snapshot ({fx_resp.last_modified:%a %d %b %H:%M UTC})"
            if fx_resp.last_modified else "Pre-match screening from one price snapshot",
            detail="Only early prices were available (no second snapshot), so price movement before kickoff was "
                   "NOT assessed. This screen checks bookmaker disagreement, the betting-exchange gap and "
                   "sporting context only.", sources=[early_src]))
        inv.store.save(r)
        reports.append(r)
    return TodayResult(reports, skipped, "")
