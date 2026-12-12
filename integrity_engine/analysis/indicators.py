"""Turns odds, statistics and context into Evidence items with transparent point values."""

from __future__ import annotations

from ..models import Evidence, EvidenceKind, Match, Phase, Reliability, SourceRef, Verification
from .baseline import Baseline, Position
from .context import MatchContext
from .odds import Movement, ah_line_shift, book_prices, dispersion, exchange_gap, movement, overround, AGGREGATE_BOOKS

SEL_NAMES_1X2 = {"H": "home win", "D": "draw", "A": "away win"}

# (min robust z, min percentile, points) - highest satisfied tier wins
MOVE_TIERS = [(2.5, 95.0, 5.0), (4.0, 99.0, 10.0), (5.0, 99.5, 15.0), (6.5, 99.5, 20.0)]
DISPERSION_TIERS = [(4.0, 99.0, 6.0), (6.0, 99.5, 10.0)]


def tier_points(pos: Position | None, tiers, scale: float = 1.0) -> float:
    if pos is None:
        return 0.0
    pts = 0.0
    for z, pct, p in tiers:
        if pos.robust_z >= z and pos.percentile >= pct:
            pts = p
    return pts * scale


def derived_source(match: Match, what: str) -> SourceRef:
    base = match.source
    return SourceRef(
        name=f"Engine calculation on {base.name if base else 'supplied data'}",
        url=base.url if base else None,
        published_at=base.published_at if base else None,
        collected_at=base.collected_at if base else None,
        reliability=Reliability.MEDIUM if base else Reliability.LOW,
        verification=Verification.DERIVED,
        note=what,
    )


def sanitize_quotes(match: Match) -> tuple[Match, list[str]]:
    """Drop price sets with an impossible margin (data errors / conflicting feeds)."""
    issues: list[str] = []
    bad: set[tuple[str, str, Phase]] = set()
    for market in ("1X2", "OU2.5", "AH"):
        for phase in (Phase.EARLY, Phase.CLOSING):
            for book, prices in book_prices(match.odds, market, phase).items():
                ovr = overround(prices)
                limit_low = -0.08 if book == "Market maximum" else -0.03   # best-price sets can be arbitrage
                if ovr < limit_low or ovr > 0.30:
                    bad.add((book, market, phase))
                    issues.append(f"{book} {market} {phase.value} prices excluded (implausible margin {ovr:+.1%})")
    if not bad:
        return match, issues
    clean = [q for q in match.odds if (q.bookmaker, q.market, q.phase) not in bad]
    return match.model_copy(update={"odds": clean}), issues


def _describe_pos(pos: Position, match: Match) -> str:
    if pos.percentile >= 100.0:
        return (f"the largest of all {pos.n + 1} matches in {match.league_name} {match.season} "
                f"(robust z = {pos.robust_z:.1f}; league median {pos.median:.3f})")
    return (f"larger than {pos.percentile:.1f}% of {pos.n} other {match.league_name} {match.season} matches "
            f"(robust z = {pos.robust_z:.1f}; league median {pos.median:.3f})")


def market_movement(match: Match, baseline: Baseline) -> tuple[list[Evidence], dict]:
    ev: list[Evidence] = []
    facts: dict = {}
    mv = movement(match.odds, "1X2")
    facts["move_1x2"] = mv
    if mv:
        pos = baseline.position("move_1x2", mv.magnitude)
        pts = tier_points(pos, MOVE_TIERS)
        lines = [f"{SEL_NAMES_1X2[s]} {100 * mv.early[s]:.1f}% -> {100 * mv.closing[s]:.1f}% ({mv.pct_points[s]:+.1f} pp)"
                 for s in ("H", "D", "A")]
        fav_e = max(mv.early, key=mv.early.get)
        fav_c = max(mv.closing, key=mv.closing.get)
        flip = fav_e != fav_c
        detail = ("Margin-free 1X2 probabilities, early snapshot -> close (" + mv.basis + "): " + "; ".join(lines) + ".")
        if pos:
            detail += f" Largest shift ({SEL_NAMES_1X2[mv.biggest_selection]}) is {_describe_pos(pos, match)}."
        if flip:
            detail += f" The market favourite changed from {SEL_NAMES_1X2[fav_e]} to {SEL_NAMES_1X2[fav_c]}."
        kind = EvidenceKind.UNUSUAL_INDICATOR if pts > 0 else EvidenceKind.CONTEXT
        title = ("Unusual 1X2 price movement before kickoff" if pts > 0 else "1X2 price movement within normal range")
        ev.append(Evidence(kind=kind, category="market_movement", title=title, detail=detail, points=pts,
                           sources=[derived_source(match, "1X2 odds early vs closing")],
                           metrics={"magnitude_logit": round(mv.magnitude, 4),
                                    "percentile": round(pos.percentile, 1) if pos else None,
                                    "robust_z": round(pos.robust_z, 2) if pos else None,
                                    "favourite_flip": flip, "shortened": mv.shortened}))
        facts["move_1x2_points"] = pts
        facts["move_1x2_pos"] = pos

    ou = movement(match.odds, "OU2.5")
    facts["move_ou"] = ou
    if ou:
        pos = baseline.position("move_ou", ou.magnitude)
        pts = tier_points(pos, MOVE_TIERS, scale=0.6)
        detail = (f"Over 2.5 goals probability {100 * ou.early['over']:.1f}% -> {100 * ou.closing['over']:.1f}% "
                  f"({ou.pct_points['over']:+.1f} pp; {ou.basis}).")
        if pos:
            detail += f" Movement is {_describe_pos(pos, match)}."
        ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts > 0 else EvidenceKind.CONTEXT,
                           category="market_movement",
                           title="Unusual over/under 2.5 goals movement" if pts > 0 else "Over/under 2.5 movement within normal range",
                           detail=detail, points=pts, sources=[derived_source(match, "O/U 2.5 odds early vs closing")],
                           metrics={"magnitude_logit": round(ou.magnitude, 4),
                                    "percentile": round(pos.percentile, 1) if pos else None,
                                    "robust_z": round(pos.robust_z, 2) if pos else None}))
        facts["move_ou_points"] = pts

    ah = ah_line_shift(match.odds)
    if ah:
        shift = ah[1] - ah[0]
        pos = baseline.position("ah_shift", abs(shift))
        pts = 0.0
        if pos and abs(shift) >= 0.5 and pos.percentile >= 97:
            pts = 8.0 if abs(shift) >= 0.75 else 5.0
        toward = "home" if shift < 0 else "away"
        detail = f"Asian handicap line (home) moved from {ah[0]:+.2f} to {ah[1]:+.2f}"
        detail += f" ({abs(shift):.2f} goals toward the {toward} side)." if shift else " (no change)."
        if pos:
            detail += f" Shift is {_describe_pos(pos, match)}."
        # cross-market consistency: AH moving one way while 1X2 moves strongly the other way
        if mv and shift and abs(mv.pct_points["H"] - mv.pct_points["A"]) >= 6:
            onex2_toward = "home" if mv.pct_points["H"] > mv.pct_points["A"] else "away"
            if onex2_toward != toward:
                detail += " The handicap line moved in the opposite direction to the 1X2 market (cross-market inconsistency)."
                pts += 3.0
        ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts > 0 else EvidenceKind.CONTEXT,
                           category="market_movement",
                           title="Unusual Asian handicap line move" if pts > 0 else "Asian handicap line movement within normal range",
                           detail=detail, points=pts, sources=[derived_source(match, "Asian handicap line early vs closing")],
                           metrics={"early_line": ah[0], "closing_line": ah[1]}))
    return ev, facts


def bookmaker_divergence(match: Match, baseline: Baseline) -> list[Evidence]:
    ev: list[Evidence] = []
    dc = dispersion(match.odds, Phase.CLOSING)
    de = dispersion(match.odds, Phase.EARLY)
    if not dc:
        return early_only_divergence(match, baseline, de)
    pos = baseline.position("dispersion_close", dc.max_spread)
    pts = tier_points(pos, DISPERSION_TIERS)
    detail = (f"At close, {dc.books} bookmakers disagreed by up to {100 * dc.max_spread:.1f} probability points on "
              f"the {SEL_NAMES_1X2[dc.selection]}; the most divergent book was {dc.outlier_book} "
              f"({100 * dc.outlier_deviation:.1f} pp from the others' median).")
    if pos:
        detail += f" Spread is {_describe_pos(pos, match)}."
    same_panel = de is not None and (
        {b for b in book_prices(match.odds, "1X2", Phase.EARLY) if b not in AGGREGATE_BOOKS}
        == {b for b in book_prices(match.odds, "1X2", Phase.CLOSING) if b not in AGGREGATE_BOOKS})
    if de and same_panel:
        change = dc.max_spread - de.max_spread
        cpos = baseline.position("dispersion_change", change)
        if cpos and cpos.robust_z >= 3.5 and cpos.percentile >= 99:
            pts += 4.0
            detail += f" Disagreement widened by {100 * change:.1f} pp between the early snapshot and close, {_describe_pos(cpos, match)}."
    ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts > 0 else EvidenceKind.CONTEXT,
                       category="bookmaker_divergence",
                       title="Unusual disagreement between bookmakers" if pts > 0 else "Bookmaker prices broadly consistent",
                       detail=detail, points=pts, sources=[derived_source(match, "cross-bookmaker comparison")],
                       metrics={"max_spread": round(dc.max_spread, 4), "outlier_book": dc.outlier_book,
                                "percentile": round(pos.percentile, 1) if pos else None}))
    if pts > 0:
        ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="bookmaker_divergence",
                           title="Single-book outliers are often stale or erroneous quotes",
                           detail=f"A divergent price from one bookmaker ({dc.outlier_book}) frequently reflects a quote "
                                  "that was not updated, a promotional price or a recording error rather than "
                                  "informed money. Treat as weak unless confirmed by other books or markets."))
    return ev


def outcome_alignment(match: Match, facts: dict) -> list[Evidence]:
    ev: list[Evidence] = []
    if not match.played:
        return ev
    mv: Movement | None = facts.get("move_1x2")
    if mv and facts.get("move_1x2_points", 0) > 0:
        aligned = mv.shortened == match.result
        if aligned:
            pts = 8.0 if facts["move_1x2_points"] >= 10 else 5.0
            longshot = mv.early[mv.shortened] < 0.30
            if longshot:
                pts += 2.0
            ev.append(Evidence(
                kind=EvidenceKind.UNUSUAL_INDICATOR, category="outcome_alignment",
                title="Anomalous 1X2 move was toward the eventual result",
                detail=(f"The selection the market moved toward ({SEL_NAMES_1X2[mv.shortened]}, early "
                        f"{100 * mv.early[mv.shortened]:.1f}% -> close {100 * mv.closing[mv.shortened]:.1f}%) was the final "
                        f"result ({match.home_goals}-{match.away_goals})." + (" It was an outsider at the early snapshot." if longshot else "")),
                points=pts, sources=[derived_source(match, "odds movement vs final result")]))
        else:
            ev.append(Evidence(
                kind=EvidenceKind.CONTEXT, category="outcome_alignment",
                title="Anomalous 1X2 move was NOT toward the eventual result",
                detail=f"The market moved toward {SEL_NAMES_1X2[mv.shortened]} but the result was "
                       f"{match.home_goals}-{match.away_goals}. Misdirected moves are weaker integrity signals.",
                sources=[derived_source(match, "odds movement vs final result")]))
    ou: Movement | None = facts.get("move_ou")
    if ou and facts.get("move_ou_points", 0) > 0:
        goals = match.home_goals + match.away_goals
        actual = "over" if goals > 2.5 else "under"
        if ou.shortened == actual:
            ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR, category="outcome_alignment",
                               title="Anomalous goals-market move was toward the eventual total",
                               detail=f"Market moved toward {ou.shortened} 2.5 goals; the match finished with {goals} goals.",
                               points=4.0, sources=[derived_source(match, "O/U movement vs final total")]))
    if mv or ou:
        ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="outcome_alignment",
                           title="Markets that move on genuine information are usually right",
                           detail="Late moves driven by lawful information (confirmed lineups, injuries, weather) also "
                                  "tend to point at the eventual outcome, so alignment alone is weak evidence."))
    return ev


def statistical_checks(match: Match, facts: dict) -> list[Evidence]:
    ev: list[Evidence] = []
    if not match.played:
        return ev
    s = match.stats
    src = [derived_source(match, "match statistics")]
    if None not in (s.home_shots_on_target, s.away_shots_on_target) and match.result in ("H", "A"):
        win_sot = s.home_shots_on_target if match.result == "H" else s.away_shots_on_target
        lose_sot = s.away_shots_on_target if match.result == "H" else s.home_shots_on_target
        if lose_sot >= 2 * max(win_sot, 1) and lose_sot - win_sot >= 5:
            ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR, category="statistical",
                               title="Result contradicts shot dominance",
                               detail=f"The losing side had {lose_sot} shots on target vs {win_sot} for the winner. "
                                      "This happens regularly in football (finishing variance, goalkeeping) and is "
                                      "only meaningful together with market indicators.",
                               points=4.0 if facts.get("move_1x2_points", 0) > 0 else 2.0, sources=src,
                               metrics={"winner_sot": win_sot, "loser_sot": lose_sot}))
    reds = [(match.home, s.home_red), (match.away, s.away_red)]
    for team, r in reds:
        if r:
            ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="statistical",
                               title=f"{team} had {r} player(s) sent off",
                               detail="A red card changes match dynamics and explains many statistical oddities "
                                      "(shot counts, late goals, results against the run of play).", sources=src))
    mv: Movement | None = facts.get("move_1x2")
    if mv and match.result:
        p = mv.closing[match.result]
        if p < 0.15:
            ev.append(Evidence(kind=EvidenceKind.CONTEXT, category="statistical",
                               title="Result was a significant upset relative to closing prices",
                               detail=f"The market gave the actual result ({SEL_NAMES_1X2[match.result]}) a "
                                      f"{100 * p:.1f}% chance at close. Upsets of this size occur in roughly one match "
                                      "in seven to ten and are not by themselves irregular.", sources=src))
    return ev


def historical_patterns(match: Match, baseline: Baseline) -> list[Evidence]:
    """How often each team was involved in top-1% price movements this season (excluding this match)."""
    ev: list[Evidence] = []
    data = baseline.features.get("move_1x2")
    if not data or len(data) < 50:
        return ev
    cutoff = data[int(0.99 * (len(data) - 1))]
    counts: dict[str, list[str]] = {match.home: [], match.away: []}
    for mid, f in baseline.per_match.items():
        if mid == match.match_id or f.get("move_1x2") is None or f["move_1x2"] < cutoff:
            continue
        for team in counts:
            if f"-{_slug(team)}-" in f"-{mid}-":
                counts[team].append(mid)
    for team, mids in counts.items():
        n = len(mids)
        if n == 0:
            continue
        pts = 3.0 * (n - 1) if n >= 2 else 0.0
        ev.append(Evidence(
            kind=EvidenceKind.UNUSUAL_INDICATOR if pts else EvidenceKind.CONTEXT, category="historical_pattern",
            title=f"{team}: {n} other match(es) this season with a top-1% price movement",
            detail="Matches: " + ", ".join(mids) + ". Recurrence can reflect volatile team news (injury crises, "
                   "managerial change, rotation for other competitions) and is not evidence against the club.",
            points=pts, sources=[derived_source(match, "season-wide movement recurrence")], metrics={"count": n}))
    return ev


def _slug(s: str) -> str:
    import re
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def sporting_explanations(match: Match, ctx: MatchContext | None, facts: dict, team_news: list[Evidence]) -> list[Evidence]:
    ev: list[Evidence] = []
    mv: Movement | None = facts.get("move_1x2")
    anomalous = facts.get("move_1x2_points", 0) > 0 or facts.get("move_ou_points", 0) > 0
    src = [derived_source(match, "league table and form before kickoff")]
    if ctx:
        h, a = ctx.home, ctx.away
        if h.played == 0 and a.played == 0:
            ev.append(Evidence(kind=EvidenceKind.CONTEXT, category="form", title="Opening round",
                               detail="Neither team had played a league match this season; no in-season form "
                                      "or table context exists.", sources=src))
        else:
          ev.append(Evidence(kind=EvidenceKind.CONTEXT, category="form",
                             title="Pre-match table and form",
                           detail=(f"{h.team}: position {h.position}, {h.points} pts from {h.played}, last five "
                                   f"{''.join(h.last5) or 'n/a'} ({h.form_points} pts). {a.team}: position {a.position}, "
                                   f"{a.points} pts from {a.played}, last five {''.join(a.last5) or 'n/a'} ({a.form_points} pts)."),
                           sources=src))
        if mv and anomalous and mv.shortened in ("H", "A") and len(h.last5) == 5 and len(a.last5) == 5:
            fav, other = (h, a) if mv.shortened == "H" else (a, h)
            if fav.form_points - other.form_points >= 5:
                ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="form",
                                   title=f"Movement toward {fav.team} is consistent with recent form",
                                   detail=f"{fav.team} took {fav.form_points} pts from its last five vs {other.form_points} "
                                          f"for {other.team}; markets often correct early prices toward form.",
                                   points=-2.0, sources=src))
        if ctx.stakes:
            text = "; ".join(f"{t}: {s}" for t, s in ctx.stakes.items())
            ev.append(Evidence(kind=EvidenceKind.CONTEXT, category="motivation",
                               title="Late-season stakes", detail=text + ".", sources=src))
            low = [t for t, s in ctx.stakes.items() if s.startswith(("little left", "already relegated", "title already"))]
            high = [t for t, s in ctx.stakes.items() if t not in low]
            if len(low) == 2:
                ev.append(Evidence(
                    kind=EvidenceKind.SPORTING_EXPLANATION, category="motivation", title="Dead rubber",
                    detail="Neither team has much left to play for in the league. Squad rotation, resting players "
                           "before other competitions and farewells are common and move prices legitimately; "
                           "dead rubbers are also a recognised integrity risk context.", sources=src))
            if len(low) == 1 and high:
                motivated = high[0]
                toward = None
                if mv:
                    toward = match.home if mv.shortened == "H" else match.away if mv.shortened == "A" else None
                expl = toward == motivated
                ev.append(Evidence(
                    kind=EvidenceKind.SPORTING_EXPLANATION if expl else EvidenceKind.CONTEXT, category="motivation",
                    title="Motivation asymmetry",
                    detail=(f"{low[0]} has little or nothing to play for while {motivated} does. Motivation gaps "
                            "legitimately move prices; they are also a recognised integrity risk context, so they "
                            "neither prove nor rule out manipulation." + (f" The market moved toward {motivated}." if expl else "")),
                    points=-3.0 if (expl and anomalous) else 0.0, sources=src))
                if anomalous and toward == low[0]:
                    ev.append(Evidence(
                        kind=EvidenceKind.UNUSUAL_INDICATOR, category="market_movement",
                        title="Market moved toward the side with less at stake",
                        detail=f"Prices moved toward {low[0]} although {motivated} had more to play for. Motivation "
                               "does not explain this direction; squad rotation by the motivated side (e.g. a "
                               "congested schedule or cup final) would, so team news should be checked.",
                        points=3.0, sources=src))
    if team_news and anomalous:
        n = sum(e.metrics.get("count", 0) for e in team_news if e.kind == EvidenceKind.SPORTING_EXPLANATION)
        if n:
            ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="team_news",
                               title="Reported absences may explain part of the movement",
                               detail=f"{n} player absence(s)/doubts were reported for this fixture.", points=-3.0,
                               sources=team_news[0].sources))
    if mv:
        ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="market_movement",
                           title="The early snapshot predates lineups and late team news",
                           detail="football-data.co.uk collects early prices roughly two days before kickoff; confirmed "
                                  "lineups (about one hour before kickoff), injury news and weather routinely move "
                                  "prices in that window. Movement is judged against the league norm, which already "
                                  "contains this ordinary information flow."))
    return ev


def missing_information(match: Match, statuses: dict[str, str], facts: dict) -> list[Evidence]:
    miss: list[tuple[str, str]] = []
    books_close = [b for b in book_prices(match.odds, "1X2", Phase.CLOSING) if b not in AGGREGATE_BOOKS]
    if facts.get("move_1x2") is None:
        miss.append(("Early-vs-closing 1X2 prices unavailable",
                     "Movement analysis (the strongest market indicator) could not be performed."))
    if facts.get("move_ou") is None:
        miss.append(("No over/under early-vs-closing prices", "Goals-market movement not assessed."))
    if len(books_close) < 3:
        miss.append(("Fewer than three bookmakers at close", f"Only {len(books_close)} individual books available; "
                     "cross-bookmaker comparison is weak or impossible."))
    miss.append(("No true opening prices", "The earliest available price is a fixed pre-match snapshot, not the "
                 "market's opening line; moves before that snapshot are invisible."))
    miss.append(("No betting volumes / liquidity data", "No licensed source of matched volumes (e.g. exchange or "
                 "regulator data) is connected. Volume anomalies cannot be assessed."))
    if not any(q.phase == Phase.LIVE for q in match.odds):
        miss.append(("No in-play prices", "In-play market behaviour cannot be assessed for this match."))
    for provider, status in statuses.items():
        if status not in ("connected", "connected, nothing found for this match") and not status.startswith("not applicable"):
            miss.append((f"{provider}: {status}", "This source was not queried, so its absence of findings is not "
                         "evidence of absence."))
    return [Evidence(kind=EvidenceKind.MISSING_INFORMATION, category="data_coverage", title=t, detail=d) for t, d in miss]


def result_improbability(match: Match, season: list[Match], has_odds: bool) -> list[Evidence]:
    """Elo-based surprise check. Only scores (weakly) when no betting odds exist for the match."""
    from .strength import outcome_probs, pre_match_ratings

    if not match.played:
        return []
    ratings, played = pre_match_ratings(match, season)
    if played.get(match.home, 0) < 5 or played.get(match.away, 0) < 5:
        return []
    probs = outcome_probs(ratings.get(match.home, 1500.0), ratings.get(match.away, 1500.0))
    p = probs[match.result]
    src = [derived_source(match, "Elo ratings from earlier results this season")]
    detail = (f"Elo model before kickoff: {match.home} {ratings[match.home]:.0f}, {match.away} {ratings[match.away]:.0f}; "
              f"home {100 * probs['H']:.0f}% / draw {100 * probs['D']:.0f}% / away {100 * probs['A']:.0f}%. "
              f"Actual result ({match.home_goals}-{match.away_goals}) had an estimated {100 * p:.0f}% chance. "
              "Results-only model: it ignores injuries, lineups and motivation and is much less accurate than a "
              "betting market.")
    if p < 0.12:
        margin = abs(match.home_goals - match.away_goals)
        pts = 0.0 if has_odds else (3.0 if margin >= 3 else 2.0)
        return [Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts else EvidenceKind.CONTEXT, category="statistical",
                         title="Result strongly against pre-match team strength", detail=detail, points=pts,
                         sources=src, metrics={"elo_prob": round(p, 3)}),
                Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="statistical",
                         title="Upsets are a normal part of football",
                         detail="Results the model rates below 12% happen in a sizeable share of matches in any "
                                "season. On its own a surprising result is not evidence of manipulation.")]
    return [Evidence(kind=EvidenceKind.CONTEXT, category="statistical", title="Result consistent with team strength",
                     detail=detail, sources=src, metrics={"elo_prob": round(p, 3)})]


def early_only_divergence(match: Match, baseline: Baseline, de) -> list[Evidence]:
    """When only one (early) price snapshot exists: bookmaker disagreement and exchange gap."""
    ev: list[Evidence] = []
    if de:
        pos = baseline.position("dispersion_early", de.max_spread)
        pts = tier_points(pos, DISPERSION_TIERS)
        detail = (f"At the early snapshot, {de.books} bookmakers disagreed by up to {100 * de.max_spread:.1f} probability "
                  f"points on the {SEL_NAMES_1X2[de.selection]}; most divergent: {de.outlier_book} "
                  f"({100 * de.outlier_deviation:.1f} pp from the others' median).")
        if pos:
            detail += f" Spread is {_describe_pos(pos, match)}."
        ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts else EvidenceKind.CONTEXT,
                           category="bookmaker_divergence",
                           title="Unusual disagreement between bookmakers (early prices)" if pts
                           else "Bookmaker prices broadly consistent (early prices)",
                           detail=detail, points=pts, sources=[derived_source(match, "cross-bookmaker comparison, early")],
                           metrics={"max_spread": round(de.max_spread, 4), "outlier_book": de.outlier_book,
                                    "percentile": round(pos.percentile, 1) if pos else None}))
        if pts:
            ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="bookmaker_divergence",
                               title="Single-book outliers are often stale or erroneous quotes",
                               detail=f"A divergent price from one bookmaker ({de.outlier_book}) frequently reflects a "
                                      "quote not yet updated or a promotional price."))
    xg = exchange_gap(match.odds, Phase.EARLY)
    if xg:
        gap, sel, n = xg
        pos = baseline.position("exchange_gap_early", gap)
        pts = tier_points(pos, [(4.0, 99.0, 5.0), (6.0, 99.5, 8.0)])
        detail = (f"Betfair Exchange priced the {SEL_NAMES_1X2[sel]} {100 * gap:.1f} probability points away from the "
                  f"average of {n} bookmakers (margins removed).")
        if pos:
            detail += f" Gap is {_describe_pos(pos, match)}."
        ev.append(Evidence(kind=EvidenceKind.UNUSUAL_INDICATOR if pts else EvidenceKind.CONTEXT,
                           category="bookmaker_divergence",
                           title="Unusual gap between betting exchange and bookmakers" if pts
                           else "Exchange and bookmakers aligned",
                           detail=detail, points=pts, sources=[derived_source(match, "exchange vs bookmakers, early")],
                           metrics={"gap": round(gap, 4), "selection": sel}))
        if pts:
            ev.append(Evidence(kind=EvidenceKind.SPORTING_EXPLANATION, category="bookmaker_divergence",
                               title="Exchange prices can be thin early",
                               detail="Days before kickoff exchange markets can have little matched money, so their "
                                      "prices may sit away from bookmakers without any informed betting."))
    return ev
