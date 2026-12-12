"""Runtime settings, read from environment variables (optionally a .env file)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader: never overrides variables already set."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _bool(value: str | None, default: bool = False) -> bool:
    if value is None or value == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    db_path: Path = Path("data/integrity.sqlite3")
    odds_api_key: str | None = None
    api_football_key: str | None = None
    enable_gdelt: bool = False
    curated_reports_path: Path = Path("data/integrity_reports.json")
    http_min_interval: float = 1.0
    http_max_concurrency: int = 4
    user_agent: str = "integrity-engine/0.1 (research tool)"
    extra: dict = field(default_factory=dict)

    @classmethod
    def from_env(cls, dotenv: Path | None = Path(".env")) -> "Settings":
        if dotenv is not None:
            _load_dotenv(dotenv)
        env = os.environ
        return cls(
            db_path=Path(env.get("INTEGRITY_DB_PATH") or "data/integrity.sqlite3"),
            odds_api_key=env.get("ODDS_API_KEY") or None,
            api_football_key=env.get("API_FOOTBALL_KEY") or None,
            enable_gdelt=_bool(env.get("ENABLE_GDELT")),
            curated_reports_path=Path(env.get("CURATED_REPORTS_PATH") or "data/integrity_reports.json"),
            http_min_interval=float(env.get("HTTP_MIN_INTERVAL_SECONDS") or 1.0),
            http_max_concurrency=int(env.get("HTTP_MAX_CONCURRENCY") or 4),
        )
