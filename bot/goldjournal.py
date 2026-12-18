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


def _kind(r: dict) -> str:
    if r.get("kind"):
        return r["kind"]
    t = r.get("title", "")
    return ("breakout" if "اختراق" in t else "breakdown" if "كسر" in t else "rally" if "مقاومة" in t else "pullback")


def _r(r: dict, exit_px: float) -> float:
    risk = abs(r["fill"] - r["stop"]) or 1
    return round((exit_px - r["fill"]) * r["dir"] / risk, 2)


def update(j: list[dict], a: dict, hi: float, lo: float, now: datetime | None = None, g: dict | None = None) -> bool:
    """Advance every live record, then record the app's best trade. Pure apart from `now`.
    • a record OPENS only when its own condition fired on a closed bar (goldpro.fired), at the real price then
    • results are in R from that real fill: stop −1, t1 then back to entry +½·t1R, t2 = average of t1R and t2R
    • when the app turns strongly the other way, a live opposite record is closed at the market price ("flip")
    • waiting > 24 h → expired (never counted)."""
    from . import goldpro as P
    now = now or datetime.now(TZ)
    ts = now.strftime("%Y-%m-%d %H:%M")
    c = a["price"]
    ch = False
    t = a.get("best")
    for r in j:
        r.setdefault("kind", _kind(r))
        if r["status"] == "waiting":
            if t and t["dir"] != r["dir"]:
                r.update(status="cancelled", closed=ts)
                ch = True
                continue
            ok = P.fired({"zone": r["zone"], "kind": r["kind"], "mode": r.get("mode")}, g) if g else \
                (lo <= r["zone"][1] and hi >= r["zone"][0])
            near = r["zone"][0] - abs(r["entry"] - r["stop"]) * 0.5 <= c <= r["zone"][1] + abs(r["entry"] - r["stop"]) * 0.5
            if ok and near and ((c - r["stop"]) * r["dir"] > 0):
                r.update(status="open", opened=ts, fill=c)
                ch = True
            elif (now - datetime.strptime(r["at"], "%Y-%m-%d %H:%M").replace(tzinfo=TZ)).total_seconds() > 86400:
                r.update(status="expired", closed=ts)
                ch = True
            continue
        if r["status"] in ("open", "t1"):
            r.setdefault("fill", r["entry"])
            d = r["dir"]
            if t and t["dir"] != d:
                r.update(status="flip", closed=ts, exit=c,
                         r=round(_r(r, c) / (2 if r["status"] == "t1" else 1) + (_r(r, r["t1"]) / 2 if r["status"] == "t1" else 0), 2))
                ch = True
                continue
            stop = r["fill"] if r["status"] == "t1" else r["stop"]
            hit_stop = lo <= stop if d > 0 else hi >= stop
            hit_t1 = hi >= r["t1"] if d > 0 else lo <= r["t1"]
            hit_t2 = hi >= r["t2"] if d > 0 else lo <= r["t2"]
            if hit_stop and r["status"] == "open":        # the same range touching both: counted as the loss
                r.update(status="stop", closed=ts, r=-1.0)
            elif hit_stop:
                r.update(status="be", closed=ts, r=round(_r(r, r["t1"]) / 2, 2))
            elif hit_t2:
                r.update(status="t2", closed=ts, r=round((_r(r, r["t1"]) + _r(r, r["t2"])) / 2, 2))
            elif hit_t1 and r["status"] == "open":
                r.update(status="t1", t1_at=ts)
            else:
                continue
            ch = True
    if t and not any(r["status"] in ("waiting", "open", "t1") and _same(r, t, a["atr"]) for r in j):
        j.append({"id": len(j) + 1, "at": ts, "dir": t["dir"], "side": t["side"], "mode": t["mode"], "title": t["title"],
                  "kind": t.get("kind"), "zone": t["zone"], "entry": t["entry"], "stop": t["stop"], "t1": t["t1"],
                  "t2": t["t2"], "rr1": t["rr1"], "rr2": t["rr2"], "conf": a.get("confluence"), "price": c,
                  "status": "waiting"})
        ch = True
    return ch


def stats(j: list[dict]) -> dict:
    done = [r for r in j if r["status"] in ("stop", "be", "t2", "flip")]
    wins = [r for r in done if r.get("r", 0) > 0]
    return {"trades": len(done), "wins": len(wins), "losses": len(done) - len(wins),
            "rate": round(len(wins) / len(done) * 100) if done else None,
            "net_r": round(sum(r.get("r", 0) for r in done), 2),
            "live": [r for r in j if r["status"] in ("waiting", "open", "t1")][-5:],
            "last": [r for r in j if r["status"] in ("stop", "be", "t2", "flip", "expired", "cancelled")][-15:][::-1]}
