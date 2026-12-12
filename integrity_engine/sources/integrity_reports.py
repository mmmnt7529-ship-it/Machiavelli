"""Integrity reports: curated official decisions and (optionally) GDELT news mentions.

* Curated registry (data/integrity_reports.json): records entered by a human from primary
  sources - league / federation disciplinary decisions, UEFA/FIFA integrity rulings, court
  judgments. Each record must carry a URL and publication date. Only these records can
  produce a CONFIRMED finding. The shipped file is empty: the engine never invents cases.
* GDELT DOC 2.0 (opt-in, no key): keyword search of world news. A hit only means an article
  mentioned the teams together with integrity keywords; it is reported as UNCONFIRMED.
"""

from __future__ import annotations

import json
import re
import unicodedata
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from ..models import Evidence, EvidenceKind, Match, Reliability, SourceRef, Verification
from ..net.http import HttpClient, SourceUnavailable
from .base import ProviderResult, Status

# how much each kind of record contributes to the score (category is capped in scoring)
RECORD_WEIGHTS = {
    "official_sanction": 45.0,       # match/players sanctioned for manipulation by a competent body
    "court_conviction": 45.0,
    "official_investigation": 25.0,  # an official body has opened an investigation into this match
    "credible_media_report": 10.0,   # reputable outlet reporting specific allegations about this match
    "monitoring_alert": 15.0,        # published alert from an integrity monitoring body
}
RECORD_TYPES = set(RECORD_WEIGHTS)
REQUIRED_FIELDS = {"type", "title", "url", "publisher", "published_at", "verification"}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s.lower())


def validate_record(rec: dict) -> list[str]:
    problems = [f"missing field {f!r}" for f in REQUIRED_FIELDS if not rec.get(f)]
    if rec.get("type") and rec["type"] not in RECORD_TYPES:
        problems.append(f"unknown type {rec['type']!r}")
    if rec.get("verification") and rec["verification"] not in {v.value for v in Verification}:
        problems.append(f"bad verification {rec['verification']!r}")
    if rec.get("url") and not str(rec["url"]).startswith(("http://", "https://")):
        problems.append("url must be http(s)")
    if not (rec.get("match") or rec.get("team")):
        problems.append("record must reference a 'match' {date, home, away} or a 'team'")
    return problems


class CuratedReports:
    name = "curated integrity registry"

    def __init__(self, path: Path):
        self.path = Path(path)

    def load(self) -> list[dict]:
        if not self.path.is_file():
            return []
        payload = json.loads(self.path.read_text(encoding="utf-8"))
        records = payload.get("records", []) if isinstance(payload, dict) else payload
        valid = []
        for rec in records:
            if not validate_record(rec):
                valid.append(rec)
        return valid

    def lookup(self, match: Match) -> ProviderResult:
        if not self.path.is_file():
            return ProviderResult(self.name, Status.NOT_CONFIGURED, message=f"{self.path} not found")
        evidence: list[Evidence] = []
        h, a = _norm(match.home), _norm(match.away)
        for rec in self.load():
            m = rec.get("match")
            direct = False
            if m:
                same_day = str(m.get("date")) == match.date.isoformat()
                teams = {_norm(m.get("home", "")), _norm(m.get("away", ""))}
                direct = same_day and teams == {h, a}
                if not direct:
                    continue
            elif _norm(rec.get("team", "")) not in {h, a}:
                continue
            verified = rec["verification"] == Verification.VERIFIED.value
            weight = RECORD_WEIGHTS[rec["type"]] if direct else 3.0   # team-level history is context only
            if not verified:
                weight = min(weight, 5.0)
            src = SourceRef(
                name=rec["publisher"],
                url=rec["url"],
                published_at=_parse_dt(rec["published_at"]),
                collected_at=_parse_dt(rec.get("collected_at")) if rec.get("collected_at") else None,
                reliability=Reliability(rec.get("reliability", "high" if verified else "medium")),
                verification=Verification(rec["verification"]),
                note=rec.get("note"),
            )
            kind = (EvidenceKind.CONFIRMED_FINDING if direct and verified and rec["type"] in
                    {"official_sanction", "court_conviction", "official_investigation"}
                    else EvidenceKind.CONTEXT if not direct else EvidenceKind.UNUSUAL_INDICATOR)
            scope = "this match" if direct else f"{rec.get('team')} (team-level record, not this match)"
            evidence.append(Evidence(
                kind=kind, category="integrity_reports",
                title=f"{rec['type'].replace('_', ' ').title()}: {rec['title']}",
                detail=f"Scope: {scope}. {rec.get('summary', '')}".strip(),
                sources=[src], points=weight, metrics={"record_type": rec["type"], "direct": direct},
            ))
        return ProviderResult(self.name, Status.OK if evidence else Status.NO_MATCH, evidence)


def _parse_dt(v) -> datetime | None:
    if not v:
        return None
    if isinstance(v, datetime):
        return v
    s = str(v)
    try:
        dt = datetime.fromisoformat(s)
    except ValueError:
        dt = datetime.combine(date.fromisoformat(s[:10]), datetime.min.time())
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


GDELT_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
KEYWORDS = '("match fixing" OR "match-fixing" OR "suspicious betting" OR "betting irregularities" OR "integrity investigation")'


class GdeltNews:
    name = "GDELT news search"

    def __init__(self, http: HttpClient, enabled: bool):
        self.http, self.enabled = http, enabled

    def query(self, match: Match) -> str:
        return f'"{match.home}" "{match.away}" {KEYWORDS}'

    async def lookup(self, match: Match) -> ProviderResult:
        if not self.enabled:
            return ProviderResult(self.name, Status.NOT_CONFIGURED, message="set ENABLE_GDELT=true to search news")
        start = match.date - timedelta(days=7)
        end = min(match.date + timedelta(days=365), date.today())
        params = {
            "query": self.query(match), "mode": "artlist", "format": "json", "maxrecords": "25",
            "startdatetime": f"{start:%Y%m%d}000000", "enddatetime": f"{end:%Y%m%d}235959",
        }
        try:
            resp = await self.http.get(GDELT_URL, params=params, ttl=86400)
            articles = (resp.json() or {}).get("articles", []) if resp.body.strip() else []
        except (SourceUnavailable, ValueError) as exc:
            return ProviderResult(self.name, Status.UNAVAILABLE, message=str(exc))
        if not articles:
            return ProviderResult(self.name, Status.NO_MATCH)
        evidence = []
        for art in articles[:10]:
            evidence.append(Evidence(
                kind=EvidenceKind.UNUSUAL_INDICATOR, category="integrity_reports",
                title=f"Media mention (unverified): {art.get('title', '')[:160]}",
                detail="Keyword match only: the article mentions both teams and integrity-related terms. "
                       "It has not been read or verified and may be unrelated to this fixture.",
                sources=[SourceRef(name=art.get("domain", "news"), url=art.get("url"),
                                   published_at=_gdelt_dt(art.get("seendate")), collected_at=resp.fetched_at,
                                   reliability=Reliability.LOW, verification=Verification.UNCONFIRMED)],
                points=1.0,
            ))
        return ProviderResult(self.name, Status.OK, evidence)


def _gdelt_dt(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        return datetime.strptime(s, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return None
