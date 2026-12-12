"""Command line interface.

  python -m integrity_engine investigate E0 2023-24 "Burnley" "Man City"
  python -m integrity_engine scan E0 2023-24 --top 10
  python -m integrity_engine record-live E0            (needs ODDS_API_KEY)
  python -m integrity_engine history
  python -m integrity_engine serve --port 8000
  python -m integrity_engine leagues
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import date

from .config import Settings
from .investigator import Investigator, MatchNotFound
from .net.http import SourceUnavailable
from .report import render_scan, render_text, render_today
from .sources.leagues import LEAGUES


async def _run(args: argparse.Namespace) -> int:
    settings = Settings.from_env()
    inv = Investigator(settings)
    try:
        if args.cmd == "investigate":
            on = date.fromisoformat(args.date) if args.date else None
            r = await inv.investigate(args.league, args.season, args.home, args.away, on, save=not args.no_save)
            print(r.model_dump_json(indent=2) if args.json else render_text(r))
        elif args.cmd == "scan":
            reports = await inv.scan(args.league, args.season, args.top)
            print(render_scan(reports))
            if args.save:
                for r in reports:
                    inv.store.save(r)
                print(f"\nSaved {len(reports)} investigations to history.")
        elif args.cmd == "record-live":
            res = await inv.record_live(args.league)
            print(f"{res.provider}: {res.status.value} {res.message} {json.dumps(res.data or {})}")
        elif args.cmd == "live":
            r = await inv.investigate_live(args.league, args.home, args.away, date.fromisoformat(args.date),
                                           args.reference_season)
            print(render_text(r))
        elif args.cmd == "today":
            from .today import investigate_today
            on = date.fromisoformat(args.date) if args.date else date.today()
            lgs = args.leagues.split(",") if args.leagues else None
            if inv.settings.api_football_key and not args.early_only:
                res = await investigate_today(inv, on, args.min, args.max, lgs)
            else:
                from .today import investigate_today_early_only
                print("Mode: early prices only (no API key) - price movement is NOT assessed.\n")
                res = await investigate_today_early_only(inv, on, args.min, args.max, lgs,
                                                         upcoming_only=not args.include_started)
            print(render_today(res.reports))
            for s in res.skipped:
                print(f"skipped: {s}")
            if args.full:
                for r in res.reports:
                    print("\n" + "=" * 100 + "\n" + render_text(r))
        elif args.cmd == "history":
            for row in inv.store.list(args.limit):
                print(f"{row['created_at'][:19]}  {row['id']}  {row['league']} {row['match_date']}  "
                      f"{row['home']} vs {row['away']}  {row['score']:>3}/100  {row['verdict']} ({row['confidence']})")
        elif args.cmd == "show":
            r = inv.store.get(args.id)
            if not r:
                print("not found", file=sys.stderr)
                return 1
            print(render_text(r))
    except (MatchNotFound, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    except SourceUnavailable as exc:
        print(f"data source unavailable: {exc}", file=sys.stderr)
        return 3
    finally:
        await inv.aclose()
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="integrity_engine", description="Match Integrity & Deep Investigation Engine")
    sub = p.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("investigate", help="investigate one historical match")
    i.add_argument("league"), i.add_argument("season"), i.add_argument("home"), i.add_argument("away")
    i.add_argument("--date"), i.add_argument("--json", action="store_true"), i.add_argument("--no-save", action="store_true")
    s = sub.add_parser("scan", help="rank every match of a league-season by risk score")
    s.add_argument("league"), s.add_argument("season"), s.add_argument("--top", type=int, default=10)
    s.add_argument("--save", action="store_true")
    r = sub.add_parser("record-live", help="store a live odds snapshot for a league (ODDS_API_KEY)")
    r.add_argument("league")
    lv = sub.add_parser("live", help="investigate a match from recorded live snapshots")
    lv.add_argument("league"), lv.add_argument("home"), lv.add_argument("away"), lv.add_argument("date")
    lv.add_argument("--reference-season", default="2425")
    t = sub.add_parser("today", help="investigate today's matches (early vs latest pre-match prices)")
    t.add_argument("--date"), t.add_argument("--min", type=int, default=8), t.add_argument("--max", type=int, default=16)
    t.add_argument("--leagues", help="comma-separated league codes in priority order")
    t.add_argument("--full", action="store_true", help="also print every full report")
    t.add_argument("--early-only", action="store_true", help="skip API-Football; use only football-data prices")
    t.add_argument("--include-started", action="store_true", help="early-only mode: include matches already kicked off")
    h = sub.add_parser("history", help="list past investigations")
    h.add_argument("--limit", type=int, default=50)
    sh = sub.add_parser("show", help="print a stored investigation")
    sh.add_argument("id")
    sv = sub.add_parser("serve", help="run the web dashboard / API")
    sv.add_argument("--host", default="127.0.0.1"), sv.add_argument("--port", type=int, default=8000)
    sub.add_parser("leagues", help="list supported leagues")
    args = p.parse_args(argv)

    if args.cmd == "leagues":
        for code, lg in LEAGUES.items():
            print(f"{code:<4} {lg.country:<12} {lg.name}" + ("  (closing odds only)" if lg.extra_format else ""))
        return 0
    if args.cmd == "serve":
        import uvicorn
        uvicorn.run("integrity_engine.web.app:create_app", factory=True, host=args.host, port=args.port)
        return 0
    return asyncio.run(_run(args))


if __name__ == "__main__":
    raise SystemExit(main())
