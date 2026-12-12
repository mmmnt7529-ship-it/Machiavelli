# Machiavelli: Match Integrity & Deep Investigation Engine

Evidence-based screening of football matches for betting-market and statistical irregularities.
For each match the engine produces a **Match Integrity Risk Score (0–100)**, a verdict and a
confidence level. Every finding is listed with its source URL, publication date, collection date,
reliability and verification status.

> **A high score does NOT prove that a match was fixed.** It flags statistical irregularities for
> expert review. The engine never labels a team, player, referee or match as corrupt. Only a
> human-verified official decision can produce a *confirmed finding*. It never fabricates odds,
> volumes, reports or statistics: when data is missing, the report says so and confidence drops.

## Quick start

```bash
pip install -e ".[dev]"
cp .env.example .env              # optional keys; nothing is required for historical analysis

python -m integrity_engine investigate E0 2023-24 "Burnley" "Manchester City"
python -m integrity_engine scan T1 2023-24 --top 10        # rank a whole league-season
python -m integrity_engine serve                           # dashboard on http://127.0.0.1:8000
python -m pytest                                           # offline suite (mocked network)
python -m pytest -m live                                   # also hit football-data.co.uk
```

The CLI also has `history`, `show <id>`, `leagues`, `record-live <league>` and `live ...`.

## How a match is investigated

| Step | What the engine does | Source |
|---|---|---|
| 1. Identify | Resolve team names (aliases plus fuzzy matching; ambiguous names are refused, never guessed), competition and season | football-data.co.uk |
| 2. History | Load the full league-season: results, stats and odds | football-data.co.uk |
| 3. Form | Table and last five results built only from matches **before** kickoff; late-season stakes (title clinched, relegation battle, dead rubber) | derived |
| 4. Team news | Injuries, suspensions and lineups | API-Football (key) |
| 5. Early vs closing odds | Margin-free probabilities from the market average (or the same set of books at both times) | football-data.co.uk |
| 6. Market movement | 1X2, over/under 2.5 and Asian-handicap line moves, plus cross-bookmaker dispersion and single-book outliers, each as a percentile and robust z-score against the **same league-season** (leave-one-out) | derived |
| 7. Statistical anomalies | Result vs shot dominance, red cards, upsets, whether the move pointed at the final result, and recurrence of top-1% moves per team | derived |
| 8. Integrity reports | Curated registry of verified official decisions, plus optional GDELT news hits (always *unconfirmed*) | registry / GDELT |
| 9. Sporting explanations | Information arriving after the early snapshot, form, motivation, stale bookmaker quotes, red cards, reported absences. These subtract points (bounded) | derived |
| 10. Assessment | Capped category scores, verdict, and confidence from data coverage | `scoring.py` |

### Scoring (transparent and capped)

| Category | Cap |
|---|---|
| market_movement (1X2 / O/U / AH) | 30 |
| bookmaker_divergence | 12 |
| outcome_alignment | 10 |
| statistical | 8 |
| historical_pattern | 10 |
| integrity_reports (official sanction 45, investigation 25, media 10, unverified ≤5) | 50 |
| sporting explanations (mitigation) | −10 |

Market data alone can reach at most 70. The 80–100 band needs corroboration, such as a verified
official decision.

Bands: 0–19 no significant anomaly · 20–39 low-level irregularities · 40–59 requires further
investigation · 60–79 significant warning indicators · 80–100 multiple serious indicators.

Verdict: ≥80 *Serious integrity concerns*; ≥40 *Further investigation required*; otherwise
*Insufficient data* if data coverage is below 45/100, else *No significant evidence*.

Confidence comes from data coverage (early and closing odds, number of books, O/U, AH, baseline
size, stats, team news, report sources, in-play data): ≥75 High, ≥50 Medium, otherwise Low.

## Data sources

| Source | Status | Notes |
|---|---|---|
| football-data.co.uk | **Connected** (no key) | 18 European leagues with early and closing odds from 6–9 books, plus 8 "extra" leagues (closing odds only, so movement can't be assessed and the verdict is *Insufficient data*). Early prices are a fixed snapshot about 2 days pre-match, **not** true opening prices. No volumes, no in-play prices. |
| Curated integrity registry `data/integrity_reports.json` | Connected, **ships empty** | Add only records checked against the primary source (schema in the file). |
| API-Football | Implemented, needs `API_FOOTBALL_KEY` | Injuries, suspensions, lineups. |
| The Odds API | Implemented, needs `ODDS_API_KEY` | `record-live` stores timestamped snapshots; the first one is called "first observed", never "opening". Snapshots after kickoff are stored as in-play. |
| API-Football results feed | **Connected** (key held as a proxy secret; free plan: seasons 2022-2024, 100 requests/day) | Results for competitions football-data.co.uk lacks (Egypt `EGY`, Saudi Arabia `KSA`). **No historical odds**, so those matches get *Insufficient data*; a results-only Elo model flags extreme upsets (weak signal, ≤3 points). |
| GDELT DOC 2.0 | Implemented, off by default (`ENABLE_GDELT=true`) | Keyword hits only: low reliability, unconfirmed, at most 1 point each. |
| Betting volumes | **Not available** | No licensed volume or exchange-liquidity source is connected, and every report says so. |

## Architecture

```
integrity_engine/
  config.py            env settings (.env supported; keys never logged or cached)
  models.py            Match, OddsQuote, Evidence, SourceRef, InvestigationReport
  net/http.py          async httpx client: SQLite cache with TTL, per-host rate limiter,
                       retries with backoff, Last-Modified -> publication date
  sources/             football_data_uk, leagues (registry), team_news, live_odds,
                       integrity_reports (curated + GDELT), base (honest status)
  analysis/            odds (margin removal, movement, dispersion), baseline
                       (percentile / robust z, leave-one-out), context (table, form, stakes),
                       indicators (evidence generation, sanitising conflicting prices)
  scoring.py           caps, mitigation, band, verdict, confidence
  investigator.py      orchestration (providers run concurrently), scan, live mode
  storage.py           SQLite: investigation history + live odds snapshots
  report.py            text report in the standard layout
  web/                 FastAPI JSON API + dashboard (history, detail, submit form)
```

**Data flow:** request → resolve match in league-season CSV (cached) → drop implausible price
sets → concurrent provider lookups → league baseline → indicators, explanations and missing
information → capped score → saved to SQLite → text, JSON or dashboard.

**Scaling to more leagues:** add one `League` entry in `sources/leagues.py`. Baselines are
always per league-season, so markets with different liquidity are not compared with each other.

### REST API

`POST /api/investigations` `{league, season, home, away, date?}` · `GET /api/investigations` ·
`GET /api/investigations/{id}` · `GET /api/investigations/{id}/report.txt` ·
`GET /api/scan/{league}/{season}` · `GET /api/leagues` · `GET /api/health`

## Demonstration (real historical data)

See [`docs/demo/`](docs/demo). Reports and season scans were produced from the real
football-data.co.uk files for the 2023-24 Premier League, La Liga and Süper Lig, plus the
Brazilian Série A 2023.

| Match | Score | Verdict | What the engine found |
|---|---|---|---|
| Burnley 0-3 Man City (E0) | 0 | No significant evidence | Prices barely moved; normal bookmaker agreement. |
| Sheffield Utd 0-1 Crystal Palace (E0) | 20 | No significant evidence | Top E0 score of the season; a moderate move on the opening weekend, when no form exists yet. |
| Real Madrid 0-0 Betis (SP1) | 38 | No significant evidence | The season's largest 1X2 move toward Real, a Bet365 outlier, and a move that was *not* toward the result. It was a dead rubber (title already clinched), which explains rotation. |
| Kasimpasa 2-1 Besiktas (T1) | 40 | Further investigation required | The season's largest 1X2 move and largest AH line move, toward the early outsider that won, and against the side with more at stake. Team news was not connected; schedule congestion or rotation by Besiktas should be checked first. |
| Palmeiras v Fluminense (BRA) | 0 | Insufficient data | Closing odds only, so no movement analysis was possible. Coverage 13/100. |

| Egyptian Premier League 2024-25 (225 matches) | 0 | Insufficient data (all) | No historical odds exist in any connected source. The most surprising result under the Elo model, El Gouna 0-1 Future, had a 19% chance, so nothing was extreme. See `EGY_2024-25_season_summary.txt`. |

No match in these samples reached the 60+ bands. That is expected for top-flight leagues without
corroborating official reports.

## Known limitations

- Early prices are not true opening prices. Moves before the early snapshot are invisible.
- There is no betting volume data. In-play analysis exists only for matches recorded live with The Odds API.
- The curated registry is empty: confirmed findings only appear once someone enters verified records.
- Team-news and live-odds connectors are tested against mocked responses only; no keys were available.
- Stakes and motivation use a simplified points-ceiling model (no tie-breakers or European places by country).
