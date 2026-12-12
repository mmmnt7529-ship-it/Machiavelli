"""FastAPI application: JSON API + server-rendered investigation dashboard."""

from __future__ import annotations

from contextlib import asynccontextmanager
import datetime as dt
from datetime import date
from pathlib import Path

from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

from ..config import Settings
from ..investigator import Investigator, MatchNotFound
from ..models import EvidenceKind
from ..net.http import SourceUnavailable
from ..report import render_text
from ..sources.leagues import LEAGUES

TEMPLATES = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))


class InvestigationRequest(BaseModel):
    league: str
    season: str
    home: str
    away: str
    date: dt.date | None = None


def create_app(settings: Settings | None = None, investigator: Investigator | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.inv = investigator or Investigator(settings)
        yield
        await app.state.inv.aclose()

    app = FastAPI(title="Match Integrity & Deep Investigation Engine", version="0.1.0", lifespan=lifespan)

    async def _investigate(inv: Investigator, req: InvestigationRequest):
        try:
            return await inv.investigate(req.league, req.season, req.home, req.away, req.date)
        except (MatchNotFound, ValueError) as exc:
            raise HTTPException(404, str(exc)) from exc
        except SourceUnavailable as exc:
            raise HTTPException(503, f"data source unavailable: {exc}") from exc

    # ---- JSON API ----
    @app.get("/api/health")
    async def health():
        inv: Investigator = app.state.inv
        return {"status": "ok", "connectors": {
            "football-data.co.uk": "enabled",
            "the-odds-api": "configured" if settings.odds_api_key else "not configured",
            "api-football": "configured" if settings.api_football_key else "not configured",
            "gdelt": "enabled" if settings.enable_gdelt else "disabled",
            "curated_reports": str(inv.curated.path) if inv.curated.path.is_file() else "missing",
        }}

    @app.get("/api/leagues")
    async def leagues():
        return [{"code": l.code, "name": l.name, "country": l.country, "closing_only": l.extra_format}
                for l in LEAGUES.values()]

    @app.post("/api/investigations")
    async def create(req: InvestigationRequest):
        r = await _investigate(app.state.inv, req)
        return r.model_dump(mode="json")

    @app.get("/api/investigations")
    async def list_(limit: int = 100, league: str | None = None):
        return app.state.inv.store.list(limit, league)

    @app.get("/api/investigations/{iid}")
    async def get(iid: str):
        r = app.state.inv.store.get(iid)
        if not r:
            raise HTTPException(404, "investigation not found")
        return r.model_dump(mode="json")

    @app.get("/api/investigations/{iid}/report.txt", response_class=PlainTextResponse)
    async def get_text(iid: str):
        r = app.state.inv.store.get(iid)
        if not r:
            raise HTTPException(404, "investigation not found")
        return render_text(r)

    @app.get("/api/scan/{league}/{season}")
    async def scan(league: str, season: str, top: int = 20):
        try:
            reports = await app.state.inv.scan(league, season, top)
        except (ValueError, SourceUnavailable) as exc:
            raise HTTPException(400, str(exc)) from exc
        return [{"match_id": r.match.match_id, "date": str(r.match.date), "home": r.match.home, "away": r.match.away,
                 "result": f"{r.match.home_goals}-{r.match.away_goals}", "score": r.score, "band": r.band}
                for r in reports]

    # ---- Dashboard ----
    @app.get("/", response_class=HTMLResponse)
    async def dashboard(request: Request, error: str | None = None):
        rows = app.state.inv.store.list(200)
        return TEMPLATES.TemplateResponse(request, "dashboard.html", {
            "rows": rows, "leagues": LEAGUES.values(), "error": error})

    @app.post("/investigate")
    async def investigate_form(league: str = Form(...), season: str = Form(...), home: str = Form(...),
                               away: str = Form(...), match_date: str = Form("")):
        try:
            req = InvestigationRequest(league=league, season=season, home=home, away=away,
                                       date=date.fromisoformat(match_date) if match_date else None)
            r = await _investigate(app.state.inv, req)
        except (HTTPException, ValueError) as exc:
            msg = exc.detail if isinstance(exc, HTTPException) else str(exc)
            from urllib.parse import quote
            return RedirectResponse(f"/?error={quote(str(msg))}", status_code=303)
        return RedirectResponse(f"/investigations/{r.investigation_id}", status_code=303)

    @app.get("/investigations/{iid}", response_class=HTMLResponse)
    async def detail(request: Request, iid: str):
        r = app.state.inv.store.get(iid)
        if not r:
            raise HTTPException(404, "investigation not found")
        sections = [
            ("Confirmed findings", r.by_kind(EvidenceKind.CONFIRMED_FINDING)),
            ("Unusual indicators", r.by_kind(EvidenceKind.UNUSUAL_INDICATOR)),
            ("Normal sporting explanations", r.by_kind(EvidenceKind.SPORTING_EXPLANATION)),
            ("Context (within normal range)", r.by_kind(EvidenceKind.CONTEXT)),
            ("Missing information", r.by_kind(EvidenceKind.MISSING_INFORMATION)),
        ]
        return TEMPLATES.TemplateResponse(request, "detail.html", {"r": r, "sections": sections})

    return app
