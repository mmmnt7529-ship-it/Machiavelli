"""Odds mathematics: margin removal, consensus prices, movement and dispersion.

All functions are pure and work only with quotes actually present in the data;
when a required price is missing the function returns None instead of guessing.
"""

from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, field

from ..models import Match, OddsQuote, Phase

SELECTIONS = {"1X2": ("H", "D", "A"), "OU2.5": ("over", "under"), "AH": ("home", "away")}
AGGREGATE_BOOKS = {"Market average", "Market maximum"}


def fair_probabilities(prices: dict[str, float]) -> dict[str, float]:
    """Remove the bookmaker margin by proportional normalisation of implied probabilities."""
    implied = {k: 1.0 / v for k, v in prices.items()}
    total = sum(implied.values())
    return {k: v / total for k, v in implied.items()}


def overround(prices: dict[str, float]) -> float:
    return sum(1.0 / v for v in prices.values()) - 1.0


def book_prices(quotes: list[OddsQuote], market: str, phase: Phase) -> dict[str, dict[str, float]]:
    """bookmaker -> {selection: price}, keeping only books with a complete set of selections."""
    sels = SELECTIONS[market]
    out: dict[str, dict[str, float]] = {}
    for q in quotes:
        if q.market == market and q.phase == phase:
            out.setdefault(q.bookmaker, {})[q.selection] = q.price
    return {b: p for b, p in out.items() if all(s in p for s in sels)}


def consensus(quotes: list[OddsQuote], market: str, phase: Phase) -> tuple[dict[str, float] | None, str]:
    """Fair probabilities from the market average if present, else the mean of individual books.

    Returns (probabilities, description of what was used).
    """
    books = book_prices(quotes, market, phase)
    if "Market average" in books:
        return fair_probabilities(books["Market average"]), "market average across bookmakers"
    singles = {b: p for b, p in books.items() if b not in AGGREGATE_BOOKS}
    if not singles:
        return None, "no complete price set"
    fair = [fair_probabilities(p) for p in singles.values()]
    sels = SELECTIONS[market]
    mean = {s: statistics.fmean(f[s] for f in fair) for s in sels}
    tot = sum(mean.values())
    return {s: v / tot for s, v in mean.items()}, f"mean of {len(singles)} bookmaker(s)"


def logit(p: float) -> float:
    p = min(max(p, 1e-6), 1 - 1e-6)
    return math.log(p / (1 - p))


@dataclass
class Movement:
    market: str
    early: dict[str, float]
    closing: dict[str, float]
    basis: str
    shifts: dict[str, float] = field(default_factory=dict)     # logit(close) - logit(early)
    biggest_selection: str = ""
    magnitude: float = 0.0                                       # max |shift|
    shortened: str = ""                                          # selection whose probability rose most

    @property
    def pct_points(self) -> dict[str, float]:
        return {s: 100 * (self.closing[s] - self.early[s]) for s in self.early}


def movement(quotes: list[OddsQuote], market: str) -> Movement | None:
    """Early -> closing movement of the consensus fair probabilities.

    Uses the same basis (market average, or the same set of books) at both phases so that a
    change in which books are present cannot masquerade as a price movement.
    """
    early_books = book_prices(quotes, market, Phase.EARLY)
    close_books = book_prices(quotes, market, Phase.CLOSING)
    if "Market average" in early_books and "Market average" in close_books:
        e = fair_probabilities(early_books["Market average"])
        c = fair_probabilities(close_books["Market average"])
        basis = "market average"
    else:
        common = sorted((set(early_books) & set(close_books)) - AGGREGATE_BOOKS)
        if not common:
            return None
        sels = SELECTIONS[market]

        def mean_fair(books):
            fair = [fair_probabilities(books[b]) for b in common]
            m = {s: statistics.fmean(f[s] for f in fair) for s in sels}
            t = sum(m.values())
            return {s: v / t for s, v in m.items()}

        e, c = mean_fair(early_books), mean_fair(close_books)
        basis = f"{len(common)} bookmaker(s) quoted at both times: {', '.join(common)}"
    shifts = {s: logit(c[s]) - logit(e[s]) for s in e}
    big = max(shifts, key=lambda s: abs(shifts[s]))
    shortened = max(shifts, key=lambda s: c[s] - e[s])
    return Movement(market, e, c, basis, shifts, big, abs(shifts[big]), shortened)


def ah_line_shift(quotes: list[OddsQuote]) -> tuple[float, float] | None:
    """(early line, closing line) of the Asian handicap, home perspective."""
    early = {q.line for q in quotes if q.market == "AH" and q.phase == Phase.EARLY and q.line is not None}
    close = {q.line for q in quotes if q.market == "AH" and q.phase == Phase.CLOSING and q.line is not None}
    if len(early) != 1 or len(close) != 1:
        return None
    return early.pop(), close.pop()


@dataclass
class Dispersion:
    phase: Phase
    books: int
    max_spread: float               # max over selections of (max - min) fair probability across books
    selection: str
    outlier_book: str | None
    outlier_deviation: float        # that book's deviation from the median of the others (prob points)


def dispersion(quotes: list[OddsQuote], phase: Phase, market: str = "1X2") -> Dispersion | None:
    books = {b: p for b, p in book_prices(quotes, market, phase).items() if b not in AGGREGATE_BOOKS}
    if len(books) < 3:
        return None
    fair = {b: fair_probabilities(p) for b, p in books.items()}
    best = None
    for s in SELECTIONS[market]:
        vals = {b: f[s] for b, f in fair.items()}
        spread = max(vals.values()) - min(vals.values())
        # leave-one-out deviation identifies a single disagreeing book
        devs = {b: abs(v - statistics.median([x for k, x in vals.items() if k != b])) for b, v in vals.items()}
        ob = max(devs, key=devs.get)
        if best is None or spread > best.max_spread:
            best = Dispersion(phase, len(books), spread, s, ob, devs[ob])
    return best


def overround_change(quotes: list[OddsQuote], book: str = "Market average") -> tuple[float, float] | None:
    e = book_prices(quotes, "1X2", Phase.EARLY).get(book)
    c = book_prices(quotes, "1X2", Phase.CLOSING).get(book)
    if not e or not c:
        return None
    return overround(e), overround(c)


EXCHANGE = "Betfair Exchange"


def exchange_gap(quotes: list[OddsQuote], phase: Phase) -> tuple[float, str, int] | None:
    """Max |fair prob(exchange) - mean fair prob(bookmakers)| over 1X2 selections.

    Exchanges have near-zero margin and reflect matched bettor money, so a persistent gap
    to bookmakers can indicate money the bookmakers have not priced in. Returns (gap, selection,
    number of bookmakers) or None.
    """
    books = book_prices(quotes, "1X2", phase)
    if EXCHANGE not in books:
        return None
    others = {b: p for b, p in books.items() if b not in AGGREGATE_BOOKS and b != EXCHANGE}
    if len(others) < 3:
        return None
    ex = fair_probabilities(books[EXCHANGE])
    fair = [fair_probabilities(p) for p in others.values()]
    gaps = {s: ex[s] - statistics.fmean(f[s] for f in fair) for s in SELECTIONS["1X2"]}
    sel = max(gaps, key=lambda s: abs(gaps[s]))
    return abs(gaps[sel]), sel, len(others)


def match_features(m: Match) -> dict[str, float | None]:
    """Numeric features used both for the league baseline and for the match under review."""
    mv = movement(m.odds, "1X2")
    ou = movement(m.odds, "OU2.5")
    ah = ah_line_shift(m.odds)
    dc = dispersion(m.odds, Phase.CLOSING)
    de = dispersion(m.odds, Phase.EARLY)
    return {
        "move_1x2": mv.magnitude if mv else None,
        "move_ou": ou.magnitude if ou else None,
        "ah_shift": abs(ah[1] - ah[0]) if ah else None,
        "dispersion_close": dc.max_spread if dc else None,
        "dispersion_change": (dc.max_spread - de.max_spread) if dc and de else None,
        "dispersion_early": de.max_spread if de else None,
        "exchange_gap_early": (exchange_gap(m.odds, Phase.EARLY) or (None,))[0],
    }
