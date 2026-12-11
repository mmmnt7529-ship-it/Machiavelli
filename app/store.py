"""تخزين SQLite: آخر الشموع لكل رمز/فريم، الإشارات وحالتها، وحالة الحساب."""
from __future__ import annotations

import json
import sqlite3
import threading
import time
import uuid
from typing import Any

_SCHEMA = """
CREATE TABLE IF NOT EXISTS candles (
  symbol TEXT, timeframe TEXT, data TEXT, updated_at REAL,
  PRIMARY KEY (symbol, timeframe));
CREATE TABLE IF NOT EXISTS signals (
  id TEXT PRIMARY KEY, symbol TEXT, payload TEXT, status TEXT,
  created_at REAL, expires_at REAL, result TEXT);
CREATE TABLE IF NOT EXISTS account (
  id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT, updated_at REAL);
"""

# حالات الإشارة: pending (مستنية موافقتك) -> approved (في الطابور للـ EA)
#                -> sent (الـ EA استلمها) -> executed / failed | rejected | expired
class Store:
    def __init__(self, path: str):
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(_SCHEMA)

    # ---- candles ----
    def save_candles(self, symbol: str, timeframe: str, candles: list[dict]) -> None:
        with self._lock:
            self._db.execute(
                "REPLACE INTO candles VALUES (?,?,?,?)",
                (symbol, timeframe, json.dumps(candles), time.time()),
            )
            self._db.commit()

    def get_candles(self, symbol: str) -> dict[str, dict[str, Any]]:
        with self._lock:
            rows = self._db.execute(
                "SELECT timeframe, data, updated_at FROM candles WHERE symbol=?", (symbol,)
            ).fetchall()
        return {r["timeframe"]: {"candles": json.loads(r["data"]), "updated_at": r["updated_at"]} for r in rows}

    # ---- account ----
    def save_account(self, data: dict) -> None:
        with self._lock:
            self._db.execute("REPLACE INTO account VALUES (1,?,?)", (json.dumps(data), time.time()))
            self._db.commit()

    def get_account(self) -> dict | None:
        with self._lock:
            r = self._db.execute("SELECT data, updated_at FROM account WHERE id=1").fetchone()
        if not r:
            return None
        return {**json.loads(r["data"]), "updated_at": r["updated_at"]}

    # ---- signals ----
    def add_signal(self, symbol: str, payload: dict, status: str, ttl: int) -> str:
        sid = uuid.uuid4().hex[:10]
        now = time.time()
        with self._lock:
            self._db.execute(
                "INSERT INTO signals VALUES (?,?,?,?,?,?,NULL)",
                (sid, symbol, json.dumps(payload), status, now, now + ttl),
            )
            self._db.commit()
        return sid

    def get_signal(self, sid: str) -> dict | None:
        with self._lock:
            r = self._db.execute("SELECT * FROM signals WHERE id=?", (sid,)).fetchone()
        return self._row(r) if r else None

    def set_status(self, sid: str, status: str, result: dict | None = None, only_from: tuple[str, ...] = ()) -> bool:
        q = "UPDATE signals SET status=?, result=COALESCE(?, result) WHERE id=?"
        args: list[Any] = [status, json.dumps(result) if result is not None else None, sid]
        if only_from:
            q += f" AND status IN ({','.join('?' * len(only_from))})"
            args += list(only_from)
        with self._lock:
            cur = self._db.execute(q, args)
            self._db.commit()
            return cur.rowcount > 0

    def expire_old(self) -> list[str]:
        now = time.time()
        with self._lock:
            rows = self._db.execute(
                "SELECT id FROM signals WHERE status IN ('pending','approved') AND expires_at < ?", (now,)
            ).fetchall()
            self._db.execute(
                "UPDATE signals SET status='expired' WHERE status IN ('pending','approved') AND expires_at < ?", (now,)
            )
            self._db.commit()
        return [r["id"] for r in rows]

    def take_approved(self) -> list[dict]:
        """يرجّع الأوامر الموافق عليها ويعلّمها sent - كل أمر بيتسلم مرة واحدة بس."""
        self.expire_old()
        with self._lock:
            rows = self._db.execute("SELECT * FROM signals WHERE status='approved' ORDER BY created_at").fetchall()
            for r in rows:
                self._db.execute("UPDATE signals SET status='sent' WHERE id=?", (r["id"],))
            self._db.commit()
        return [self._row(r) for r in rows]

    def recent(self, limit: int = 10) -> list[dict]:
        with self._lock:
            rows = self._db.execute("SELECT * FROM signals ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        return [self._row(r) for r in rows]

    @staticmethod
    def _row(r: sqlite3.Row) -> dict:
        d = dict(r)
        d["payload"] = json.loads(d["payload"])
        d["result"] = json.loads(d["result"]) if d["result"] else None
        return d
