"""💾 Getting the encrypted state safely to GitHub and back.

push(): the state goes up as its own commit on top of the newest main, built from git objects only. The running code's files are
never touched (the old way did `reset --hard` under a live process, so a module loaded later could come from a newer version).
A saved state that is newer than ours is never overwritten.
recover(): when the saved file can't be read, the last readable saved versions are tried; an empty state is never invented."""
from __future__ import annotations

import logging
import os
import subprocess
import tempfile
import threading
import time
from pathlib import Path

log = logging.getLogger(__name__)
LOCK = threading.Lock()
BASE = {"blob": ""}          # the saved version this run started from, or last pushed itself
WAITS = (2, 5, 12)
WHO = {f"GIT_{r}_{k}": v for r in ("AUTHOR", "COMMITTER") for k, v in (("NAME", "machiavelli-bot"), ("EMAIL", "41898282+github-actions[bot]@users.noreply.github.com"))}


class Newer(Exception):
    """GitHub holds a state this run didn't write and that is ahead of ours."""


def git(root: Path, *args, env: dict | None = None, ok: bool = True) -> str:
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, timeout=60, env={**os.environ, **WHO, "GIT_TERMINAL_PROMPT": "0", **(env or {})})
    if r.returncode and ok:
        raise RuntimeError(f"git {args[0]}: {r.stderr.strip()[-200:]}")
    return r.stdout.strip() if not r.returncode else ""


def _once(root: Path, rel: str, offset_of) -> None:
    git(root, "fetch", "-q", "origin", "main")
    theirs, mine = git(root, "rev-parse", "-q", "--verify", f"origin/main:{rel}", ok=False), git(root, "hash-object", "-w", rel)
    # The remote must be the exact version we loaded or last wrote. Offset alone
    # cannot distinguish timers, two writes with the same update ID, or ID resets.
    if theirs != mine and theirs != BASE["blob"]:
        raise Newer
    with tempfile.TemporaryDirectory() as d:
        env = {"GIT_INDEX_FILE": str(Path(d) / "index")}
        git(root, "read-tree", "origin/main", env=env)
        for f in sorted((root / rel).parent.glob("*.enc")):
            p = f.relative_to(root).as_posix()
            if p == rel or not git(root, "rev-parse", "-q", "--verify", f"origin/main:{p}", ok=False):      # backups are written once
                git(root, "update-index", "--add", "--cacheinfo", f"100644,{git(root, 'hash-object', '-w', p)},{p}", env=env)
        tree = git(root, "write-tree", env=env)
    if tree != git(root, "rev-parse", "origin/main^{tree}"):
        c = git(root, "commit-tree", tree, "-p", "origin/main", "-m", "Update bot state [skip ci]")
        git(root, "push", "-q", "origin", f"{c}:refs/heads/main")
    remember_base(mine)


def remember_base(blob: str) -> None:
    BASE["blob"] = blob
    # The workflow's emergency checkpoint may only push against this exact blob.
    # No decrypted data or keys are written to the marker.
    tmp = os.environ.get("RUNNER_TEMP") if os.environ.get("GITHUB_ACTIONS") else None
    if tmp:
        try:
            marker = Path(tmp) / "mika-state-base"
            # Atomic; an incomplete marker always fails closed in the workflow.
            draft = marker.with_suffix(".tmp")
            draft.write_text(blob)
            os.replace(draft, marker)
        except OSError:
            log.warning("could not update state checkpoint marker")


def push(root: Path, rel: str, offset_of, waits=WAITS) -> bool:
    """True = it is on GitHub. Bounded retries; raises Newer when our copy is the old one."""
    if not LOCK.acquire(timeout=90):
        return False
    try:
        for i in range(len(waits) + 1):
            try:
                _once(root, rel, offset_of)
                return True
            except Newer:
                raise
            except Exception as e:
                log.warning("state push failed (try %d): %s", i + 1, str(e)[:200])
                if i < len(waits):
                    time.sleep(waits[i])
        return False
    finally:
        LOCK.release()


def start_from(root: Path, rel: str) -> None:
    try:
        remember_base(git(root, "hash-object", rel, ok=False))
    except Exception:
        remember_base("")


def recover(root: Path, rel: str, read) -> tuple[dict, str] | None:
    """(state, how old) from the newest saved version that can be read."""
    git(root, "fetch", "-q", "--depth=40", "origin", "main", ok=False)
    for c in git(root, "log", "-40", "--format=%H", "origin/main", "--", rel, ok=False).split():
        raw = subprocess.run(["git", "cat-file", "blob", f"{c}:{rel}"], cwd=root, capture_output=True, timeout=60).stdout
        try:
            return read(raw), git(root, "log", "-1", "--format=%cI", c)
        except Exception:
            continue
    return None
