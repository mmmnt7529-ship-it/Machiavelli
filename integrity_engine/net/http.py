"""Async HTTP client with SQLite response cache, per-host rate limiting and retries.

Every response carries `fetched_at` (data collection date) and, when the server
sends one, `last_modified` (used as the source's publication date).
"""

from __future__ import annotations

import asyncio
import sqlite3
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit

import httpx


class SourceUnavailable(RuntimeError):
    """A data source could not be reached or refused the request."""


@dataclass
class CachedResponse:
    url: str
    status: int
    body: bytes
    fetched_at: datetime
    last_modified: datetime | None
    from_cache: bool

    def text(self, encoding: str = "utf-8-sig") -> str:
        return self.body.decode(encoding, errors="replace")

    def json(self):
        import json

        return json.loads(self.body)


class ResponseCache:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._conn() as c:
            c.execute(
                """CREATE TABLE IF NOT EXISTS http_cache (
                    key TEXT PRIMARY KEY, url TEXT, status INTEGER, body BLOB,
                    fetched_at REAL, last_modified TEXT)"""
            )

    def _conn(self) -> sqlite3.Connection:
        return sqlite3.connect(self.path, timeout=30)

    def get(self, key: str, ttl: float | None) -> CachedResponse | None:
        with self._conn() as c:
            row = c.execute(
                "SELECT url,status,body,fetched_at,last_modified FROM http_cache WHERE key=?", (key,)
            ).fetchone()
        if not row:
            return None
        url, status, body, fetched_at, last_modified = row
        if ttl is not None and time.time() - fetched_at > ttl:
            return None
        return CachedResponse(
            url=url,
            status=status,
            body=body,
            fetched_at=datetime.fromtimestamp(fetched_at, tz=timezone.utc),
            last_modified=datetime.fromisoformat(last_modified) if last_modified else None,
            from_cache=True,
        )

    def put(self, key: str, resp: CachedResponse) -> None:
        with self._conn() as c:
            c.execute(
                "INSERT OR REPLACE INTO http_cache VALUES (?,?,?,?,?,?)",
                (
                    key,
                    resp.url,
                    resp.status,
                    resp.body,
                    resp.fetched_at.timestamp(),
                    resp.last_modified.isoformat() if resp.last_modified else None,
                ),
            )


class HostRateLimiter:
    """Enforces a minimum interval between requests to the same host."""

    def __init__(self, min_interval: float):
        self.min_interval = min_interval
        self._locks: dict[str, asyncio.Lock] = {}
        self._last: dict[str, float] = {}

    async def wait(self, host: str) -> None:
        lock = self._locks.setdefault(host, asyncio.Lock())
        async with lock:
            elapsed = time.monotonic() - self._last.get(host, 0.0)
            if elapsed < self.min_interval:
                await asyncio.sleep(self.min_interval - elapsed)
            self._last[host] = time.monotonic()


class HttpClient:
    def __init__(
        self,
        cache: ResponseCache | None,
        *,
        min_interval: float = 1.0,
        max_concurrency: int = 4,
        user_agent: str = "integrity-engine/0.1",
        retries: int = 3,
        timeout: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.cache = cache
        self.limiter = HostRateLimiter(min_interval)
        self.semaphore = asyncio.Semaphore(max_concurrency)
        self.retries = retries
        self._client = httpx.AsyncClient(
            timeout=timeout,
            follow_redirects=True,
            headers={"User-Agent": user_agent},
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def __aenter__(self) -> "HttpClient":
        return self

    async def __aexit__(self, *exc) -> None:
        await self.aclose()

    async def get(
        self,
        url: str,
        *,
        params: dict | None = None,
        headers: dict | None = None,
        ttl: float | None = 3600,
        cache_key_params: dict | None = None,
    ) -> CachedResponse:
        """GET with cache. `cache_key_params` lets callers drop secrets (API keys) from the key."""
        key_params = cache_key_params if cache_key_params is not None else (params or {})
        key = url + ("?" + "&".join(f"{k}={key_params[k]}" for k in sorted(key_params)) if key_params else "")
        if self.cache is not None:
            hit = self.cache.get(key, ttl)
            if hit is not None:
                return hit

        host = urlsplit(url).netloc
        last_error: Exception | None = None
        for attempt in range(self.retries):
            await self.limiter.wait(host)
            try:
                async with self.semaphore:
                    r = await self._client.get(url, params=params, headers=headers)
            except httpx.HTTPError as exc:  # network / proxy / TLS failure
                last_error = exc
            else:
                if r.status_code == 429 or r.status_code >= 500:
                    last_error = SourceUnavailable(f"{host} answered HTTP {r.status_code}")
                elif r.status_code >= 400:
                    raise SourceUnavailable(f"{host} answered HTTP {r.status_code} for {url}")
                else:
                    lm = r.headers.get("Last-Modified")
                    try:
                        last_modified = parsedate_to_datetime(lm) if lm else None
                    except (TypeError, ValueError):
                        last_modified = None
                    resp = CachedResponse(
                        url=str(r.url),
                        status=r.status_code,
                        body=r.content,
                        fetched_at=datetime.now(timezone.utc),
                        last_modified=last_modified,
                        from_cache=False,
                    )
                    if self.cache is not None:
                        self.cache.put(key, resp)
                    return resp
            await asyncio.sleep(min(8.0, 0.5 * 2**attempt))
        raise SourceUnavailable(f"could not fetch {url}: {last_error}")
