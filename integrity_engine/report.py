"""Plain-text / Markdown rendering of an investigation in the standard report layout."""

from __future__ import annotations

from datetime import datetime

from .models import Evidence, EvidenceKind, InvestigationReport, SourceRef


def _dt(d: datetime | None) -> str:
    return d.strftime("%Y-%m-%d %H:%M UTC") if d else "not stated by source"


def _source_line(s: SourceRef) -> str:
    return (f"source: {s.name}" + (f" <{s.url}>" if s.url else "") +
            f" | published: {_dt(s.published_at)} | collected: {_dt(s.collected_at)}"
            f" | reliability: {s.reliability.value} | status: {s.verification.value}")


def _item(e: Evidence, show_points: bool = True) -> list[str]:
    pts = f" [{e.points:+.0f}]" if show_points and e.points else ""
    out = [f"- {e.title}{pts}"]
    if e.detail:
        out.append(f"    {e.detail}")
    for s in e.sources:
        out.append(f"    {_source_line(s)}")
    return out


def render_text(r: InvestigationReport) -> str:
    m = r.match
    L: list[str] = []
    L.append(f"MATCH: {m.home} vs {m.away}")
    L.append(f"Competition: {m.league_name} {m.season} | Date: {m.date}"
             + (f" | Result: {m.home_goals}-{m.away_goals}" if m.played else " | Result: not final when data was collected"))
    L.append("")
    L.append(f"INTEGRITY RISK SCORE: {r.score}/100  ({r.band})")
    L.append("Score breakdown: " + (", ".join(f"{b.category} {b.points:+.0f}"
                                               + (f" (raw {b.raw_points:+.0f}, cap {b.cap:.0f})" if b.raw_points != b.points else "")
                                               for b in r.breakdown) or "no scoring indicators"))
    L.append("")
    L.append("EVIDENCE:")
    sections = [
        ("Confirmed findings", [EvidenceKind.CONFIRMED_FINDING]),
        ("Unusual indicators", [EvidenceKind.UNUSUAL_INDICATOR]),
        ("Normal sporting explanations", [EvidenceKind.SPORTING_EXPLANATION]),
        ("Context (measured, within normal range)", [EvidenceKind.CONTEXT]),
        ("Missing information", [EvidenceKind.MISSING_INFORMATION]),
    ]
    for title, kinds in sections:
        items = [e for e in r.evidence if e.kind in kinds]
        L.append("")
        L.append(f"{title}:")
        if not items:
            L.append("- None." if title != "Confirmed findings" else
                     "- None. No verified official decision or investigation concerning this match was found in "
                     "the sources queried.")
        for e in items:
            L += _item(e)
    L.append("")
    L.append(f"VERDICT: {r.verdict.value}")
    L.append(f"CONFIDENCE LEVEL: {r.confidence.value} (data coverage {r.data_coverage}/100)")
    L.append("")
    L.append("Connectors: " + "; ".join(f"{k}: {v}" for k, v in r.connectors.items()))
    L.append(f"Report generated: {_dt(r.created_at)}" + (f" | id {r.investigation_id}" if r.investigation_id else ""))
    L.append("")
    L.append("NOTE: " + r.disclaimer)
    return "\n".join(L)


def render_scan(reports: list[InvestigationReport]) -> str:
    L = ["Rank | Date       | Match                                   | Score | Band", "-" * 100]
    for i, r in enumerate(reports, 1):
        m = r.match
        res = f"{m.home_goals}-{m.away_goals}" if m.played else "-"
        L.append(f"{i:>4} | {m.date} | {(m.home + ' ' + res + ' ' + m.away)[:39]:<39} | {r.score:>5} | {r.band}")
    return "\n".join(L)


def render_today(reports: list[InvestigationReport]) -> str:
    from .analysis.odds import movement

    L = [f"{'#':>2} | League | KO (UTC) | Match                                  | Status  | Move (pp)        | Score | Verdict",
         "-" * 120]
    for i, r in enumerate(sorted(reports, key=lambda x: -x.score), 1):
        m = r.match
        mv = movement(m.odds, "1X2")
        move = (f"{max(mv.pct_points.values(), key=abs):+5.1f} {'HDA'[['H','D','A'].index(mv.shortened)]}" if mv else "n/a")
        status = f"{m.home_goals}-{m.away_goals} FT" if m.played else "pending"
        L.append(f"{i:>2} | {m.league_code:<6} | {(m.kickoff or '')[:5]:<8} | {(m.home + ' v ' + m.away)[:38]:<38} | "
                 f"{status:<7} | {move:<16} | {r.score:>5} | {r.verdict.value} ({r.confidence.value})")
    return "\n".join(L)
