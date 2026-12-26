"""👥 What only the official group gets (owner 2026-12-26: «خلي الجروب ده حاجة مخصصة… أخبار معينة مش كل حاجة تنزل تكرار،
لفت على طول المتابعين ولعب على فضول»).

The official group is NOT in state["channels"]: the bot's normal group posts don't go there (no copy of the other groups).
It gets its own feed instead:
  📰 every filtered Egypt-market news item as it comes (max 12 a day; the other groups get 4), `main["news"]`;
  🔍 «سهم تحت المجهر» every day 17:00: one of the 180 biggest stocks with the fundamentals card (two sources, «ليست توصية»),
     never the same stock twice in 30 days, `main["spot"]`;
  📋 Saturday 12:00 the fair-value list of the week (free version, 5 stocks).
And the other groups get ONE honest teaser a day pointing there, built from the same card's real hook, without the
stock's name (curiosity, no invented number, no fake urgency)."""
from __future__ import annotations

import time

SPOT_AT, SPOT_UNTIL = "17:00", "20:00"
LIST_AT, LIST_UNTIL, LIST_DAY = "12:00", "15:00", 5   # Saturday
NEWS_CAP = 12
REPEAT_DAYS = 30


def S(state: dict) -> dict:
    return state.setdefault("main", {})


def news_due(state: dict, items: list[dict], today: str) -> list[dict]:
    """News items for the official group: not posted there yet, within today's cap. Marks them."""
    m = S(state)
    if m.get("news_day") != today:
        m["news_day"], m["news_n"] = today, 0
    seen = m.setdefault("news_seen", [])
    if not m.get("news_seeded"):          # first run: today's backlog isn't news any more
        seen.extend(x["id"] for x in items)
        m["news_seeded"] = True
        m["news_seen"] = seen[-400:]
        return []
    out = []
    for x in reversed(items):             # oldest first
        if x["id"] in seen:
            continue
        seen.append(x["id"])
        if m["news_n"] < NEWS_CAP:
            out.append(x)
            m["news_n"] += 1
    m["news_seen"] = seen[-400:]
    return out


def spot_candidates(state: dict) -> list[str]:
    """Stocks from the fair list, most interesting first (biggest gap either side of the estimate), skipping recent ones."""
    rows = list(state.get("fair", {}).get("rows", {}).values())
    recent = {s for s, t in S(state).get("spot_hist", {}).items() if time.time() - t < REPEAT_DAYS * 86400}
    rows = [r for r in rows if r["sym"] not in recent and r.get("mid")]
    rows.sort(key=lambda r: -abs(r["p"] / r["mid"] - 1))
    # alternate: one day the most «below» the estimate, the next the most «above» → not always the same kind of stock
    below = [r for r in rows if r["p"] < r["mid"]]
    above = [r for r in rows if r["p"] >= r["mid"]]
    first, second = (below, above) if S(state).get("spot_flip", 0) % 2 == 0 else (above, below)
    return [r["sym"] for r in first[:6] + second[:6]]


def teaser(hook: str, title: str) -> str:
    return ("🔍 <b>سهم النهارده تحت المجهر</b>\n\n"
            f"سهم من أكبر 180 سهم في البورصة المصرية:\n«{hook}»\n\n"
            f"اسمه وأرباحه وتوزيعاته ونطاق سعره العادل بأرقام متطابقة من مصدرين، نزلوا دلوقتي في جروب «{title}».\n\n"
            "<i>تحليل أرقام مش توصية شراء أو بيع.</i>")
