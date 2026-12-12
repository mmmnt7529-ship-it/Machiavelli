"""Domain models shared by sources, analysis, scoring, storage and reporting."""

from __future__ import annotations

from datetime import date, datetime, timezone
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Reliability(str, Enum):
    HIGH = "high"        # official body / established data provider, directly observed
    MEDIUM = "medium"    # reputable secondary source, or derived from high-reliability data
    LOW = "low"          # keyword media hit, single unverified source


class Verification(str, Enum):
    VERIFIED = "verified"          # primary/official source, checked
    DERIVED = "derived"            # computed by this engine from cited data
    UNCONFIRMED = "unconfirmed"    # not independently corroborated


class EvidenceKind(str, Enum):
    CONFIRMED_FINDING = "confirmed_finding"
    UNUSUAL_INDICATOR = "unusual_indicator"
    SPORTING_EXPLANATION = "sporting_explanation"
    MISSING_INFORMATION = "missing_information"
    CONTEXT = "context"


class SourceRef(BaseModel):
    name: str
    url: str | None = None
    published_at: datetime | None = None   # as stated by the source (e.g. HTTP Last-Modified)
    collected_at: datetime | None = None   # when this engine fetched it
    reliability: Reliability = Reliability.MEDIUM
    verification: Verification = Verification.UNCONFIRMED
    note: str | None = None


class Evidence(BaseModel):
    kind: EvidenceKind
    category: str
    title: str
    detail: str = ""
    sources: list[SourceRef] = Field(default_factory=list)
    points: float = 0.0          # contribution to the risk score (negative = mitigation)
    metrics: dict[str, Any] = Field(default_factory=dict)


class Phase(str, Enum):
    EARLY = "early"        # earliest snapshot available (football-data: collected ~2 days pre-match)
    CLOSING = "closing"    # last pre-kickoff price
    LIVE = "live"          # observed after kickoff (in-play)
    SNAPSHOT = "snapshot"  # timestamped observation recorded by this engine


class OddsQuote(BaseModel):
    bookmaker: str
    market: str            # "1X2" | "OU2.5" | "AH"
    selection: str         # "H","D","A" | "over","under" | "home","away"
    price: float
    phase: Phase
    line: float | None = None          # handicap line (AH, from home side)
    observed_at: datetime | None = None


class MatchStats(BaseModel):
    home_shots: int | None = None
    away_shots: int | None = None
    home_shots_on_target: int | None = None
    away_shots_on_target: int | None = None
    home_fouls: int | None = None
    away_fouls: int | None = None
    home_corners: int | None = None
    away_corners: int | None = None
    home_yellow: int | None = None
    away_yellow: int | None = None
    home_red: int | None = None
    away_red: int | None = None


class Match(BaseModel):
    match_id: str
    league_code: str
    league_name: str
    season: str
    date: date
    kickoff: str | None = None
    home: str
    away: str
    home_goals: int | None = None
    away_goals: int | None = None
    ht_home_goals: int | None = None
    ht_away_goals: int | None = None
    referee: str | None = None
    stats: MatchStats = Field(default_factory=MatchStats)
    odds: list[OddsQuote] = Field(default_factory=list)
    source: SourceRef | None = None

    @property
    def played(self) -> bool:
        return self.home_goals is not None and self.away_goals is not None

    @property
    def result(self) -> str | None:
        if not self.played:
            return None
        if self.home_goals > self.away_goals:
            return "H"
        if self.home_goals < self.away_goals:
            return "A"
        return "D"

    @property
    def label(self) -> str:
        return f"{self.home} vs {self.away}"


class ScoreBreakdown(BaseModel):
    category: str
    raw_points: float
    cap: float
    points: float


class Verdict(str, Enum):
    NO_SIGNIFICANT_EVIDENCE = "No significant evidence"
    INSUFFICIENT_DATA = "Insufficient data"
    FURTHER_INVESTIGATION = "Further investigation required"
    SERIOUS_CONCERNS = "Serious integrity concerns"


class Confidence(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class InvestigationReport(BaseModel):
    investigation_id: str | None = None
    created_at: datetime = Field(default_factory=utcnow)
    match: Match
    score: int
    band: str
    verdict: Verdict
    confidence: Confidence
    data_coverage: int
    breakdown: list[ScoreBreakdown] = Field(default_factory=list)
    evidence: list[Evidence] = Field(default_factory=list)
    connectors: dict[str, str] = Field(default_factory=dict)
    disclaimer: str = ""

    def by_kind(self, kind: EvidenceKind) -> list[Evidence]:
        return [e for e in self.evidence if e.kind == kind]
