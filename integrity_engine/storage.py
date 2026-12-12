"""SQLite persistence: investigation history and recorded live odds snapshots."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime
from pathlib import Path

from .models import InvestigationReport, OddsQuote, Phase


class Store:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._conn() as c:
            c.executescript(
                """
                CREATE TABLE IF NOT EXISTS investigations (
                    id TEXT PRIMARY KEY, created_at TEXT, match_id TEXT, league TEXT, season TEXT,
                    match_date TEXT, home TEXT, away TEXT, score INTEGER, band TEXT, verdict TEXT,
                    confidence TEXT, report_json TEXT);
                CREATE INDEX IF NOT EXISTS idx_inv_created ON investigations(created_at);
                CREATE TABLE IF NOT EXISTS odds_snapshots (
                    event_key TEXT, observed_at TEXT, commence_time TEXT, bookmaker TEXT, market TEXT,
                    selection TEXT, price REAL, line REAL, in_play INTEGER,
                    PRIMARY KEY (event_key, observed_at, bookmaker, market, selection));
                """
            )

    def _conn(self) -> sqlite3.Connection:
        return sqlite3.connect(self.path, timeout=30)

    # investigations ---------------------------------------------------------------------
    def save(self, report: InvestigationReport) -> str:
        report.investigation_id = report.investigation_id or uuid.uuid4().hex[:12]
        m = report.match
        with self._conn() as c:
            c.execute(
                "INSERT OR REPLACE INTO investigations VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (report.investigation_id, report.created_at.isoformat(), m.match_id, m.league_code, m.season,
                 m.date.isoformat(), m.home, m.away, report.score, report.band, report.verdict.value,
                 report.confidence.value, report.model_dump_json()),
            )
        return report.investigation_id

    def list(self, limit: int = 100, league: str | None = None) -> list[dict]:
        q = "SELECT id,created_at,match_id,league,season,match_date,home,away,score,band,verdict,confidence FROM investigations"
        args: list = []
        if league:
            q += " WHERE league=?"
            args.append(league)
        q += " ORDER BY created_at DESC LIMIT ?"
        args.append(limit)
        with self._conn() as c:
            cols = ["id", "created_at", "match_id", "league", "season", "match_date", "home", "away", "score",
                    "band", "verdict", "confidence"]
            return [dict(zip(cols, r)) for r in c.execute(q, args).fetchall()]

    def get(self, investigation_id: str) -> InvestigationReport | None:
        with self._conn() as c:
            row = c.execute("SELECT report_json FROM investigations WHERE id=?", (investigation_id,)).fetchone()
        return InvestigationReport.model_validate_json(row[0]) if row else None

    # live odds snapshots -------------------------------------------------------------------
    def add_snapshots(self, event_key: str, commence_time: datetime, observed_at: datetime,
                      quotes: list[OddsQuote]) -> int:
        rows = [
            (event_key, observed_at.isoformat(), commence_time.isoformat(), q.bookmaker, q.market, q.selection,
             q.price, q.line, int(observed_at >= commence_time))
            for q in quotes
        ]
        with self._conn() as c:
            c.executemany("INSERT OR IGNORE INTO odds_snapshots VALUES (?,?,?,?,?,?,?,?,?)", rows)
        return len(rows)

    def snapshots(self, event_key: str) -> list[OddsQuote]:
        with self._conn() as c:
            rows = c.execute(
                "SELECT observed_at,bookmaker,market,selection,price,line,in_play FROM odds_snapshots "
                "WHERE event_key=? ORDER BY observed_at", (event_key,)).fetchall()
        return [
            OddsQuote(bookmaker=b, market=mk, selection=s, price=p, line=ln,
                      phase=Phase.LIVE if ip else Phase.SNAPSHOT, observed_at=datetime.fromisoformat(t))
            for t, b, mk, s, p, ln, ip in rows
        ]

    def snapshot_events(self) -> list[dict]:
        with self._conn() as c:
            rows = c.execute(
                "SELECT event_key, MIN(observed_at), MAX(observed_at), COUNT(DISTINCT observed_at), commence_time "
                "FROM odds_snapshots GROUP BY event_key ORDER BY commence_time DESC").fetchall()
        return [dict(zip(["event_key", "first", "last", "snapshots", "commence_time"], r)) for r in rows]


def dumps(obj) -> str:
    return json.dumps(obj, default=str, indent=2)
