"""FastAPI entrypoint for Solace — Student Support Triage & Routing Platform."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .catalog import DEPARTMENTS
from .config import ROOT_DIR, settings
from .database import _get_conn, _is_postgres, compute_analytics, get_ticket, init_db, list_tickets, seed_initial_tickets_if_empty
from .llm_client import test_llm_connection
from .models import (
    AnalyticsSummary,
    ClarifyRequest,
    DepartmentInfo,
    FeedbackRequest,
    LLMTestRequest,
    TicketRecord,
    TicketUpdateRequest,
    TriageRequest,
)
from .triage_service import (
    apply_feedback,
    build_ticket_sync,
    clarify_ticket,
    create_and_triage_ticket,
    update_ticket,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        init_db()
        seed_initial_tickets_if_empty(
            lambda msg, ctx, seq: build_ticket_sync(
                msg,
                ctx,
                seq=seq,
                llm_detail="Initial Campus Benchmark Dataset (Hybrid NLP)",
                use_llm_requested=False,
            )
        )
    except Exception as exc:
        print(f"[startup] DB initialization warning: {type(exc).__name__}: {exc}")
    yield


app = FastAPI(
    title="Solace",
    description="Intelligent Student Support Triage & Routing Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    db_ok = False
    db_error: str | None = None
    try:
        with _get_conn() as conn:
            conn.execute("SELECT 1").fetchone()
        db_ok = True
    except Exception as exc:
        db_error = f"{type(exc).__name__}: {exc}"
    return {
        "status": "ok",
        "service": "Solace",
        "db_backend": "postgres" if _is_postgres() else "sqlite",
        "db_ok": db_ok,
        "db_error": db_error,
        "llm_configured": bool(settings.llm_api_key),
        "llm_model": settings.llm_model,
        "llm_base_url": settings.llm_base_url,
        "llm_key_masked": settings.masked_key(),
    }


@app.post("/api/settings/test-llm")
async def test_llm_settings(req: LLMTestRequest):
    result = await test_llm_connection(
        api_key=req.api_key,
        base_url=req.base_url,
        model=req.model,
        auth_mode=req.auth_mode,
    )
    if req.persist_runtime and result.get("ok"):
        if req.api_key:
            settings.llm_api_key = req.api_key.strip()
        if req.base_url:
            settings.llm_base_url = req.base_url.strip().rstrip("/")
        if req.model:
            settings.llm_model = req.model.strip()
        if req.auth_mode:
            settings.llm_auth_mode = req.auth_mode.strip().lower()
    return {
        **result,
        "active_model": settings.llm_model,
        "active_base_url": settings.llm_base_url,
        "active_key_masked": settings.masked_key(),
    }


@app.post("/api/triage", response_model=TicketRecord)
async def triage_inquiry(req: TriageRequest):
    return await create_and_triage_ticket(req)


@app.post("/api/triage/{ticket_id}/clarify", response_model=TicketRecord)
async def clarify_inquiry(ticket_id: str, req: ClarifyRequest):
    ticket = await clarify_ticket(ticket_id, req)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@app.post("/api/triage/{ticket_id}/feedback", response_model=TicketRecord)
def submit_feedback(ticket_id: str, req: FeedbackRequest):
    ticket = apply_feedback(ticket_id, req)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@app.get("/api/tickets", response_model=list[TicketRecord])
def get_tickets(
    department_id: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
):
    return list_tickets(department_id=department_id, priority=priority, status=status, search=search, limit=limit)


@app.get("/api/tickets/{ticket_id}", response_model=TicketRecord)
def get_ticket_by_id(ticket_id: str):
    ticket = get_ticket(ticket_id)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@app.patch("/api/tickets/{ticket_id}", response_model=TicketRecord)
def patch_ticket(ticket_id: str, req: TicketUpdateRequest):
    ticket = update_ticket(ticket_id, req)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@app.get("/api/departments", response_model=list[DepartmentInfo])
def get_departments():
    all_tickets = list_tickets(limit=500)
    by_dept: dict[str, list[TicketRecord]] = {}
    for t in all_tickets:
        by_dept.setdefault(t.primary_department_id, []).append(t)

    infos: list[DepartmentInfo] = []
    for d in DEPARTMENTS.values():
        dept_tickets = by_dept.get(d.id, [])
        active = sum(1 for t in dept_tickets if t.status not in ("resolved", "deflected"))
        avg_conf = round(sum(t.confidence for t in dept_tickets) / len(dept_tickets), 3) if dept_tickets else 0.0
        infos.append(
            DepartmentInfo(
                id=d.id,
                name=d.name,
                queue_code=d.queue_code,
                primary_contact_role=d.primary_contact_role,
                tagline=d.tagline,
                hours=d.hours,
                location=d.location,
                contact_email=d.contact_email,
                phone=d.phone,
                default_sla_minutes=d.default_sla_minutes,
                escalation_team=d.escalation_team,
                capabilities=list(d.capabilities),
                common_issues=list(d.common_issues),
                active_tickets=active,
                avg_confidence=avg_conf,
                color=d.color,
            )
        )
    return infos


@app.get("/api/analytics", response_model=AnalyticsSummary)
def get_analytics():
    return compute_analytics()


# Serve built frontend in local single-port mode (skipped on Vercel multi-service deploys)
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
if not os.getenv("VERCEL") and FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        target = FRONTEND_DIST / full_path
        if target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
