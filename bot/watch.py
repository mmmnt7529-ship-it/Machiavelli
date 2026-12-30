"""🩺 The outside eye (.github/workflows/watch.yml): is a bot run alive, and is the saved state fresh?

Runs on its own small job when a bot run ends for any reason, and on a schedule. It may START a run when none is running or
waiting. It never cancels one: a run that looks frozen is reported to the owner, who decides. Standard library only.
Facts used: this repository's own run list and the time of the last state commit. No customer data is read."""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone

STALE_MIN = 30          # the bot saves at least every ~10 minutes while it is alive
QUICK_FAILS = 3


def age(at: str, now: datetime) -> float:
    return (now - datetime.fromisoformat(at.replace("Z", "+00:00"))).total_seconds() / 60


def decide(runs: list[dict], saved_at: str, now: datetime) -> tuple[str, str]:
    """("ok" | "start" | "stale", what to tell the owner)."""
    live = [r for r in runs if r["status"] == "in_progress"]
    waiting = [r for r in runs if r["status"] in ("queued", "pending", "waiting", "requested")]
    old = age(saved_at, now)
    if not live and not waiting:
        fails = 0
        for r in runs:
            if r.get("conclusion") not in ("failure", "timed_out", "startup_failure"):
                break
            fails += 1
        note = f"البوت كان واقف ومفيش تشغيل شغال، فشغلته تاني. آخر حفظ كان من {old:.0f} دقيقة."
        if fails >= QUICK_FAILS:
            note += f" آخر {fails} تشغيلات فشلوا ورا بعض، محتاجة مراجعة."
        return "start", note
    if live and old > STALE_MIN and min(age(r.get("run_started_at") or r["created_at"], now) for r in live) > STALE_MIN:
        return "stale", f"فيه تشغيل شغال على GitHub بس ما حفظش حاجة من {old:.0f} دقيقة، فغالبًا البوت مش بيرد. هيقف لوحده عند الحد الأقصى ويبدأ غيره. لو مستعجل، الإلغاء بإيدك من صفحة Actions."
    return "ok", ""


def _call(url: str, token: str = "", data: dict | None = None):
    h = {"Accept": "application/vnd.github+json", "User-Agent": "bot-watch"} | ({"Authorization": f"Bearer {token}"} if token else {})
    for i in range(4):
        try:
            body = json.dumps(data).encode() if data is not None else None
            with urllib.request.urlopen(urllib.request.Request(url, body, h | ({"Content-Type": "application/json"} if body else {})), timeout=20) as r:
                t = r.read()
                return json.loads(t) if t else {}
        except Exception as e:      # the URL can hold the bot token: never print it
            if i == 3:
                raise RuntimeError(type(e).__name__) from None
            time.sleep(2 ** i * 2)


def tell(text: str) -> None:
    bot, ids = os.environ.get("TELEGRAM_BOT_TOKEN", ""), [x for x in os.environ.get("ADMIN_IDS", "").replace(",", " ").split() if x.isdigit()]
    if not (bot and ids):
        print("no one to tell: ADMIN_IDS is not set")
    for i in ids if bot else []:
        try:
            _call(f"https://api.telegram.org/bot{bot}/sendMessage", data={"chat_id": int(i), "text": "🩺 " + text})
        except RuntimeError as e:
            print("telling an admin failed:", e)


def main() -> int:
    repo, token = os.environ["GITHUB_REPOSITORY"], os.environ["GH_TOKEN"]
    api = f"https://api.github.com/repos/{repo}"

    def look():
        runs = _call(f"{api}/actions/workflows/bot.yml/runs?branch=main&per_page=20", token)["workflow_runs"]
        last = _call(f"{api}/commits?sha=main&path=state/state.enc&per_page=1", token)
        return decide(runs, last[0]["commit"]["committer"]["date"], datetime.now(timezone.utc))
    what, note = look()
    if what == "start":             # the run that just ended starts the next one itself: give it a moment, then look again
        time.sleep(45)
        what, note = look()
    print("watch:", what)
    if what == "start":
        _call(f"{api}/actions/workflows/bot.yml/dispatches", token, {"ref": "main"})
    if what != "ok":
        tell(note)
    return 0


if __name__ == "__main__":
    sys.exit(main())
