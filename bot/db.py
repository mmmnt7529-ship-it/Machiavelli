"""Tiny SQLite store for subscribers."""
import sqlite3
from contextlib import closing

from .config import DATA_DIR, DB_PATH


def _conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """CREATE TABLE IF NOT EXISTS subscribers (
               chat_id    INTEGER PRIMARY KEY,
               name       TEXT,
               username   TEXT,
               active     INTEGER NOT NULL DEFAULT 1,
               joined_at  TEXT NOT NULL DEFAULT (datetime('now'))
           )"""
    )
    return conn


def subscribe(chat_id: int, name: str | None, username: str | None) -> bool:
    """Add or re-activate a subscriber. Returns True if they were not active before."""
    with closing(_conn()) as c, c:
        row = c.execute("SELECT active FROM subscribers WHERE chat_id=?", (chat_id,)).fetchone()
        c.execute(
            """INSERT INTO subscribers (chat_id, name, username, active) VALUES (?,?,?,1)
               ON CONFLICT(chat_id) DO UPDATE SET active=1, name=excluded.name,
               username=excluded.username""",
            (chat_id, name, username),
        )
        return row is None or row[0] == 0


def unsubscribe(chat_id: int) -> None:
    with closing(_conn()) as c, c:
        c.execute("UPDATE subscribers SET active=0 WHERE chat_id=?", (chat_id,))


def active_ids() -> list[int]:
    with closing(_conn()) as c:
        return [r[0] for r in c.execute("SELECT chat_id FROM subscribers WHERE active=1")]


def counts() -> tuple[int, int]:
    with closing(_conn()) as c:
        total, active = c.execute(
            "SELECT COUNT(*), COALESCE(SUM(active),0) FROM subscribers"
        ).fetchone()
        return total, active
