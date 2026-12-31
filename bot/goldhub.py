"""🟡 The owner's gold app without Railway (owner 2026-12-23: «انقله على الموقع اللي ببلاش»).

The Railway account was closed, so the engine (bot/goldengine.py) now runs inside the Telegram bot's own run on
GitHub Actions, in a background thread, and every minute publishes what the page needs as ONE file, gold.json,
on the branch `gold-data` (always a single commit, force-updated: no history pile-up). The record files of the
trend / scalp / analysis journals live on the same branch, so trades carry over from one bot run to the next.
The page itself is static (branch gh-pages, `site/gold.html`): it reads gold.json through the GitHub API and the
live price straight from TradingView in the browser (two sources must still agree).

Honest limits: between two bot runs (a minute or so) nothing is followed; the data file is public like the repo.
"""
from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

log = logging.getLogger("goldhub")
BRANCH = "gold-data"
DIR = Path(os.environ.get("GOLD_HUB_DIR") or Path(__file__).resolve().parent.parent / "gold_hub")
FILES = ("gold_trend.json", "gold_scalps.json", "btc_trend.json", "btc_fast.json", "gold_journal.json", "bt.json")
PAGE_URL = "https://mmmnt7529-ship-it.github.io/Machiavelli/"
HUB: dict = {"on": False, "pub": 0.0, "err": None, "master": None}


def _api(method: str, path: str, body: dict | None = None):
    import requests
    tok, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
    if not tok or not repo:
        return None
    r = requests.request(method, f"https://api.github.com/repos/{repo}/{path}", json=body, timeout=30,
                         headers={"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json"})
    if r.status_code >= 400:
        if r.status_code != 404:
            log.warning("github %s %s → %s %s", method, path, r.status_code, r.text[:200])
        return None
    return r.json() if r.content else {}


def restore() -> None:
    """The record files from the last run (branch gold-data) → local files the engine reads."""
    DIR.mkdir(parents=True, exist_ok=True)
    for f in FILES:
        x = _api("GET", f"contents/{f}?ref={BRANCH}")
        if x and x.get("content"):
            (DIR / f).write_bytes(base64.b64decode(x["content"]))
        elif x and x.get("git_url"):                     # big files come without inline content
            b = _api("GET", f"git/blobs/{x['sha']}")
            if b and b.get("content"):
                (DIR / f).write_bytes(base64.b64decode(b["content"]))


def publish(doc: dict) -> bool:
    """gold.json + the record files as one parentless commit; the branch is force-moved to it."""
    files = {"gold.json": json.dumps(doc, ensure_ascii=False, separators=(",", ":"), default=str)}
    for f in FILES:
        if (DIR / f).exists():
            files[f] = (DIR / f).read_text()
    tree = [{"path": k, "mode": "100644", "type": "blob", "content": v} for k, v in files.items()]
    t = _api("POST", "git/trees", {"tree": tree})
    if not t:
        return False
    c = _api("POST", "git/commits", {"message": "gold data [skip ci]", "tree": t["sha"], "parents": []})
    if not c:
        return False
    if _api("PATCH", f"git/refs/heads/{BRANCH}", {"sha": c["sha"], "force": True}) is None:
        return _api("POST", "git/refs", {"ref": f"refs/heads/{BRANCH}", "sha": c["sha"]}) is not None
    return True


def _hash(s: str) -> str:
    return hashlib.sha256(f"gold-app:{s}".encode()).hexdigest()


def document() -> dict:
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from . import goldengine as E, goldpass as GP
    doc = {"ts": time.time(), "time": datetime.now(ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d %H:%M:%S"),
           "gold": E.gold_view(), "btc": E.btc_view(), "data": E.STATE["a"]}
    m = HUB.get("master")
    if m:                       # friends' code of today and tomorrow, as hashes only (the page compares)
        from datetime import timedelta
        now = datetime.now(GP.TZ)
        doc["auth"] = [_hash(GP.code(m, GP.today(now + timedelta(days=i)))) for i in (-1, 0, 1)]
        doc["auth_day"] = GP.today(now)
    return doc


def _backtest() -> None:
    """The backtest is heavy pure Python: a separate process, so the bot's thread never stalls."""
    out = DIR / "bt.json"
    code = ("import json,sys;from bot import goldbt as B, goldengine as E;"
            "json.dump({'gold':B.server(),'btc':B.btc_server(E.BTC['cost'])},open(sys.argv[1],'w'),default=str)")
    try:
        subprocess.run([sys.executable, "-c", code, str(out)], timeout=1800, check=False,
                       cwd=str(Path(__file__).resolve().parent.parent))
    except Exception:
        log.exception("backtest failed")


def _load_bt() -> None:
    from . import goldengine as E
    try:
        b = json.loads((DIR / "bt.json").read_text())
        E.SCALP["bt"], E.BX["bt"] = b.get("gold"), b.get("btc")
    except Exception:
        pass


def _run(stop: threading.Event) -> None:
    from . import goldengine as E
    try:
        restore()
    except Exception:
        log.exception("gold restore failed")
    os.environ["GOLD_DB"] = str(DIR / "gold_journal.json")
    os.environ["GOLD_SCALP_DB"] = str(DIR / "gold_scalps.json")
    os.environ["GOLD_TREND_DB"] = str(DIR / "gold_trend.json")
    os.environ["GOLD_BTC_DB"] = str(DIR / "btc_trend.json")
    os.environ["GOLD_FAST_DB"] = str(DIR / "btc_fast.json")
    _load_bt()
    try:
        _b = json.loads((DIR / "bt.json").read_text())
        bt_at = _b.get("_at", 0) if "fast" in (_b.get("btc") or {}) and "aplus" in (_b.get("gold") or {}) else 0   # new test added → recompute
    except Exception:
        bt_at = 0
    last = {"scalp": 0.0, "btc": 0.0, "reg": 0.0, "tick": 0.0, "pub": 0.0}
    bt_th = None
    if time.time() - (bt_at or 0) > 12 * 3600:
        bt_th = threading.Thread(target=_backtest, daemon=True)
        bt_th.start()
    while not stop.is_set():
        now = time.time()
        for name, every, fn in (("reg", 60, E.reg_tick), ("scalp", 4, E.scalp_tick), ("btc", 5, E.btc_tick),
                                ("tick", 60, E.tick)):
            if now - last[name] >= every:
                last[name] = now
                try:
                    fn()
                except Exception:
                    log.exception("gold %s failed", name)
        if bt_th is not None and not bt_th.is_alive():
            bt_th = None
            try:
                b = json.loads((DIR / "bt.json").read_text())
                b["_at"] = time.time()
                (DIR / "bt.json").write_text(json.dumps(b, default=str))
            except Exception:
                pass
            _load_bt()
        if now - last["pub"] >= 60:
            last["pub"] = now
            try:
                if publish(document()):
                    HUB["pub"], HUB["err"] = time.time(), None
            except Exception as e:
                HUB["err"] = str(e)[:200]
                log.exception("gold publish failed")
        stop.wait(1)


STOP = threading.Event()


def start(master: str | None) -> bool:
    """Called once per bot run. Needs GITHUB_TOKEN + GITHUB_REPOSITORY (set by Actions)."""
    HUB["master"] = master
    if HUB["on"] or not os.environ.get("GITHUB_TOKEN") or not os.environ.get("GITHUB_REPOSITORY"):
        return False
    HUB["on"] = True
    threading.Thread(target=_run, args=(STOP,), daemon=True, name="goldhub").start()
    log.info("gold hub started")
    return True


def final_publish() -> None:
    """At the end of a run: stop the loop and save the records one last time."""
    if not HUB["on"]:
        return
    STOP.set()
    try:
        publish(document())
    except Exception:
        log.exception("final gold publish failed")
