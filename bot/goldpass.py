"""🔑 The gold app's daily password for the owner's friends (owner's order 2026-12-17).

The code is HMAC(master key, Cairo date): 6 digits, changes at midnight Cairo. The app (gold_app) and the
Telegram bot compute it the same way, so nothing secret lives in this public repo: the app has GOLD_KEY on
Railway, the bot has the same key in its encrypted state (the owner sends /goldkey once, message deleted).
The owner's master key always works; a friend's code works only on its day.
"""
from __future__ import annotations

import hashlib
import hmac
from datetime import datetime
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Africa/Cairo")


def today(now: datetime | None = None) -> str:
    return (now or datetime.now(TZ)).astimezone(TZ).strftime("%Y-%m-%d")


def code(master: str, day: str | None = None) -> str:
    d = hmac.new(master.encode(), f"gold-app:{day or today()}".encode(), hashlib.sha256).digest()
    return f"{int.from_bytes(d[:8], 'big') % 1_000_000:06d}"
