"""📒 The gold app's honest trade journal: every «best trade» the app shows is recorded and followed
until it hits the stop, target 1/2, or expires. Wins AND losses are kept; the record is never edited by hand.

Life of a record: waiting (shown, price not in the entry zone yet) → open (price reached the zone)
→ t1 / t2 / stop / be (stopped at entry after t1) ; waiting > 24 h → expired (never counted as a trade).
Stored as JSON at GOLD_DB (a Railway volume when one is mounted at /data).
"""
from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Africa/Cairo")


def path() -> Path:
    p = os.environ.get("GOLD_DB") or ("/data/gold_journal.json" if Path("/data").is_dir() else "")
    return Path(p) if p else Path(__file__).resolve().parent.parent / "live" / "gold_journal.json"


def load() -> list[dict]:
    try:
        return json.loads(path().read_text())
    except Exception:
        return []


def save(j: list[dict]) -> None:
    try:
        p = path()
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(j[-500:], ensure_ascii=False))
        tmp.replace(p)
    except Exception:
        pass


def _same(r: dict, t: dict, atr: float) -> bool:
    return r["dir"] == t["dir"] and abs(r["entry"] - t["entry"]) <= 0.3 * atr


def update(j: list[dict], a: dict, hi: float, lo: float, now: datetime | None = None) -> bool:
    """Advance every live record with the price range seen since the last check (hi/lo), then record a new
    best trade if nothing live is on the same idea. Returns True if anything changed. Pure apart from `now`."""
    now = now or datetime.now(TZ)
    ts = now.strftime("%Y-%m-%d %H:%M")
    ch = False
    for r in j:
        if r["status"] == "waiting":
            if lo <= r["zone"][1] and hi >= r["zone"][0]:
                r.update(status="open", opened=ts)
                ch = True
            elif (now - datetime.strptime(r["at"], "%Y-%m-%d %H:%M").replace(tzinfo=TZ)).total_seconds() > 86400:
                r.update(status="expired", closed=ts)
                ch = True
                continue
        if r["status"] in ("open", "t1"):
            d = r["dir"]
            stop = r["entry"] if r["status"] == "t1" else r["stop"]
            hit_stop = lo <= stop if d > 0 else hi >= stop
            hit_t1 = hi >= r["t1"] if d > 0 else lo <= r["t1"]
            hit_t2 = hi >= r["t2"] if d > 0 else lo <= r["t2"]
            if hit_stop and r["status"] == "open":       # same range touching both: count the loss (honest)
                r.update(status="stop", closed=ts, r=-1.0)
            elif hit_stop:
                r.update(status="be", closed=ts, r=round(r["rr1"] / 2, 2))   # half closed at t1, rest at entry
            elif hit_t2:
                r.update(status="t2", closed=ts, r=round((r["rr1"] + r["rr2"]) / 2, 2))
            elif hit_t1 and r["status"] == "open":
                r.update(status="t1", t1_at=ts)
            else:
                continue
            ch = True
    t = a.get("best")
    if t and not any(r["status"] in ("waiting", "open", "t1") and _same(r, t, a["atr"]) for r in j):
        j.append({"id": len(j) + 1, "at": ts, "dir": t["dir"], "side": t["side"], "mode": t["mode"], "title": t["title"],
                  "zone": t["zone"], "entry": t["entry"], "stop": t["stop"], "t1": t["t1"], "t2": t["t2"],
                  "rr1": t["rr1"], "rr2": t["rr2"], "conf": a.get("confluence"), "price": a["price"], "status": "waiting"})
        ch = True
    return ch


def stats(j: list[dict]) -> dict:
    done = [r for r in j if r["status"] in ("stop", "be", "t2")]
    wins = [r for r in done if r["status"] in ("be", "t2")]
    return {"trades": len(done), "wins": len(wins), "losses": len(done) - len(wins),
            "rate": round(len(wins) / len(done) * 100) if done else None,
            "net_r": round(sum(r.get("r", 0) for r in done), 2),
            "live": [r for r in j if r["status"] in ("waiting", "open", "t1")][-5:],
            "last": [r for r in j if r["status"] in ("stop", "be", "t2", "expired")][-15:][::-1]}
