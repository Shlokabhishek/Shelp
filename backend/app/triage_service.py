"""Core Triage Orchestration Service: Crisis Guardrails + Live LLM + Hybrid NLP Verification."""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from .catalog import DEPARTMENTS, PRIORITY_SLA_MINUTES
from .database import get_ticket, next_ticket_sequence, save_ticket
from .llm_client import call_llm_triage
from .models import (
    ClarificationOption,
    ClarificationPrompt,
    ClarifyRequest,
    FeedbackRequest,
    PriorityLevel,
    ReasoningStage,
    StudentContext,
    TicketRecord,
    TicketUpdateRequest,
    TriageRequest,
)
from .nlp_engine import run_local_hybrid_triage


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _due_iso(sla_minutes: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(minutes=sla_minutes)).isoformat()


def build_ticket_sync(
    message: str,
    context: StudentContext,
    seq: int | None = None,
    has_prior_clarification: bool = False,
    llm_result: dict[str, Any] | None = None,
    llm_detail: str = "Hybrid Local NLP Engine",
    use_llm_requested: bool = False,
    elapsed_ms: int = 12,
) -> TicketRecord:
    """Construct a TicketRecord combining Crisis Guardrails, Hybrid NLP, and optional LLM output."""
    t0 = time.perf_counter()
    nlp = run_local_hybrid_triage(message, context, has_prior_clarification=has_prior_clarification)
    nlp_ms = max(2, int((time.perf_counter() - t0) * 1000))

    crisis = nlp["crisis"]
    entities = nlp["entities"]
    scores = nlp["scores"]

    # Safety-first invariant: if Crisis Detector triggers immediate_crisis, never let LLM downgrade it.
    if llm_result and crisis.severity != "immediate_crisis":
        primary_dept_id = llm_result["primary_department_id"]
        secondary_ids = [
            d for d in llm_result.get("secondary_department_ids", [])
            if d in DEPARTMENTS and d != primary_dept_id
        ][:2]
        raw_prio = llm_result.get("priority", nlp["priority"])
        priority: PriorityLevel = raw_prio if raw_prio in PRIORITY_SLA_MINUTES else nlp["priority"]
        confidence = float(llm_result.get("confidence", nlp["confidence"]))
        confidence = round(max(0.05, min(0.99, confidence)), 3)
        summary = str(llm_result.get("summary") or nlp["summary"])[:160]
        student_response = str(llm_result.get("student_response") or nlp["student_response"])
        rationale = str(llm_result.get("routing_rationale") or nlp["routing_rationale"])
        handoff_brief = [str(b) for b in llm_result.get("agent_handoff_brief", [])][:4] or nlp["agent_handoff_brief"]

        raw_breakdown = llm_result.get("issue_breakdown")
        if isinstance(raw_breakdown, list) and raw_breakdown:
            issue_breakdown = []
            for item in raw_breakdown[:4]:
                if isinstance(item, dict):
                    did = item.get("department_id") if item.get("department_id") in DEPARTMENTS else primary_dept_id
                    issue_breakdown.append(
                        {
                            "category": str(item.get("category", "Support")),
                            "issue": str(item.get("issue", "")),
                            "urgency": str(item.get("urgency", "Within 48 Hours")),
                            "department_id": did,
                            "department_name": DEPARTMENTS[did].name,
                            "who_to_contact": DEPARTMENTS[did].primary_contact_role,
                            "what_they_can_do": str(item.get("what_they_can_do", DEPARTMENTS[did].capabilities[0])),
                        }
                    )
            if not issue_breakdown:
                issue_breakdown = nlp["issue_breakdown"]
        else:
            issue_breakdown = nlp["issue_breakdown"]

        raw_plan = llm_result.get("action_plan")
        action_plan = [str(s) for s in raw_plan[:10]] if isinstance(raw_plan, list) and raw_plan else nlp["action_plan"]

        raw_docs = llm_result.get("documents_to_gather")
        documents_to_gather = [str(d) for d in raw_docs[:6]] if isinstance(raw_docs, list) and raw_docs else nlp["documents_to_gather"]

        dept_primary_obj = DEPARTMENTS[primary_dept_id]
        if llm_result.get("outreach_subject") and llm_result.get("outreach_body"):
            outreach_template = {
                "to_office": dept_primary_obj.name,
                "contact_role": dept_primary_obj.primary_contact_role,
                "to_email": dept_primary_obj.contact_email,
                "subject": str(llm_result["outreach_subject"]),
                "body": str(llm_result["outreach_body"]),
            }
        else:
            outreach_template = nlp["outreach_template"]

        if llm_result.get("needs_clarification") and not has_prior_clarification and llm_result.get("clarification_question"):
            opts = [
                ClarificationOption(
                    id=str(o.get("id", f"opt_{i}")),
                    label=str(o.get("label", "Option")),
                    department_hint=o.get("department_hint") if o.get("department_hint") in DEPARTMENTS else None,
                )
                for i, o in enumerate(llm_result.get("clarification_options", [])[:4])
                if isinstance(o, dict)
            ]
            clarification = ClarificationPrompt(
                needed=bool(opts),
                question=str(llm_result["clarification_question"]),
                options=opts,
            )
        else:
            clarification = nlp["clarification"]

        engine_used = "live_llm"
    else:
        primary_dept_id = nlp["primary_department_id"]
        secondary_ids = nlp["secondary_department_ids"]
        priority = nlp["priority"]
        confidence = nlp["confidence"]
        summary = nlp["summary"]
        student_response = nlp["student_response"]
        rationale = nlp["routing_rationale"]
        handoff_brief = nlp["agent_handoff_brief"]
        clarification = nlp["clarification"]
        issue_breakdown = nlp["issue_breakdown"]
        action_plan = nlp["action_plan"]
        documents_to_gather = nlp["documents_to_gather"]
        outreach_template = nlp["outreach_template"]
        engine_used = "hybrid_nlp_fallback" if use_llm_requested else "hybrid_nlp"

    sla_minutes = PRIORITY_SLA_MINUTES[priority]
    privacy_badge = (
        "Confidential Restricted Scope • Counseling / Title IX Privacy"
        if primary_dept_id in ("counseling_crisis", "campus_safety")
        else "FERPA Protected • Standard Support Scope"
    )
    follow_up_at = _due_iso(max(sla_minutes * 2, 120))
    dept_def = DEPARTMENTS[primary_dept_id]
    secondary_names = [DEPARTMENTS[d].name for d in secondary_ids]
    playbook = nlp["playbook"]

    if crisis.severity == "immediate_crisis":
        status = "escalated"
    elif clarification.needed:
        status = "clarifying"
    else:
        status = "routed"

    pipeline = [
        ReasoningStage(
            stage="Safety & Crisis Guardrail",
            status="flagged" if crisis.triggered else "completed",
            summary=(
                f"TRIGGERED ({crisis.severity}): Immediate care protocol active"
                if crisis.triggered
                else "No immediate physical safety or self-harm risk detected"
            ),
            latency_ms=1,
        ),
        ReasoningStage(
            stage="Entity & Context Extraction",
            status="completed",
            summary=f"Extracted {len(entities)} structured entities ({', '.join(e.kind for e in entities[:3]) or 'none'})",
            latency_ms=max(1, nlp_ms // 3),
        ),
        ReasoningStage(
            stage="Semantic & Ontology Routing",
            status="completed",
            summary=(
                f"Assigned {dept_def.name} ({int(confidence * 100)}%) via "
                f"{'Live LLM + Local Verification' if engine_used == 'live_llm' else 'Hybrid TF-IDF & Campus Ontology'}"
            ),
            latency_ms=max(2, elapsed_ms),
        ),
        ReasoningStage(
            stage="Self-Service Deflection Check",
            status="completed" if playbook else "skipped",
            summary=(
                f"Matched instant playbook: {playbook.title} (~{playbook.estimated_minutes}m)"
                if playbook
                else "No instant self-service playbook applies; direct human queue routing"
            ),
            latency_ms=1,
        ),
        ReasoningStage(
            stage="Ticket & Handoff Synthesis",
            status="completed",
            summary=f"Priority {priority} ({sla_minutes}m SLA) | Queue {dept_def.queue_code}",
            latency_ms=1,
        ),
    ]

    seq_num = seq if seq is not None else next_ticket_sequence()
    now = _now_iso()

    return TicketRecord(
        id=str(uuid.uuid4()),
        ticket_number=f"UT-{seq_num}",
        created_at=now,
        updated_at=now,
        student_message=message,
        student_context=context,
        status=status,
        priority=priority,
        sla_minutes=sla_minutes,
        sla_due_at=_due_iso(sla_minutes),
        primary_department_id=primary_dept_id,
        primary_department_name=dept_def.name,
        primary_queue_code=dept_def.queue_code,
        secondary_department_ids=secondary_ids,
        secondary_department_names=secondary_names,
        confidence=confidence,
        department_scores=scores,
        summary=summary,
        student_response=student_response,
        agent_handoff_brief=handoff_brief,
        routing_rationale=rationale,
        extracted_entities=entities,
        clarification=clarification,
        self_service=playbook,
        crisis=crisis,
        reasoning_pipeline=pipeline,
        issue_breakdown=issue_breakdown,
        action_plan=action_plan,
        documents_to_gather=documents_to_gather,
        outreach_template=outreach_template,
        privacy_badge=privacy_badge,
        follow_up_at=follow_up_at,
        engine_used=engine_used,
        llm_status_detail=llm_detail,
        processing_ms=max(elapsed_ms, nlp_ms),
    )


async def create_and_triage_ticket(req: TriageRequest) -> TicketRecord:
    t0 = time.perf_counter()
    llm_result = None
    llm_detail = "Local Hybrid NLP Engine selected by request."

    if req.use_llm:
        llm_result, llm_detail = await call_llm_triage(req.message, req.context)

    elapsed_ms = max(3, int((time.perf_counter() - t0) * 1000))
    ticket = build_ticket_sync(
        message=req.message.strip(),
        context=req.context,
        llm_result=llm_result,
        llm_detail=llm_detail,
        use_llm_requested=req.use_llm,
        elapsed_ms=elapsed_ms,
    )
    return save_ticket(ticket)


async def clarify_ticket(ticket_id: str, req: ClarifyRequest) -> TicketRecord | None:
    existing = get_ticket(ticket_id)
    if not existing:
        return None

    combined_message = f"{existing.student_message}\n[Student Clarification]: {req.answer.strip()}"
    t0 = time.perf_counter()
    llm_result = None
    llm_detail = "Local Hybrid NLP Engine refinement."

    if req.use_llm:
        llm_result, llm_detail = await call_llm_triage(combined_message, existing.student_context)

    elapsed_ms = max(3, int((time.perf_counter() - t0) * 1000))
    updated = build_ticket_sync(
        message=combined_message,
        context=existing.student_context,
        seq=int(existing.ticket_number.replace("UT-", "")),
        has_prior_clarification=True,
        llm_result=llm_result,
        llm_detail=llm_detail,
        use_llm_requested=req.use_llm,
        elapsed_ms=elapsed_ms,
    )

    # Respect explicit department hint from clicked chip if valid
    hint_dept = None
    if req.selected_option_id and existing.clarification.options:
        for opt in existing.clarification.options:
            if opt.id == req.selected_option_id and opt.department_hint in DEPARTMENTS:
                hint_dept = opt.department_hint
                break

    if hint_dept and updated.crisis.severity != "immediate_crisis":
        dept_def = DEPARTMENTS[hint_dept]
        updated.primary_department_id = hint_dept
        updated.primary_department_name = dept_def.name
        updated.primary_queue_code = dept_def.queue_code
        updated.confidence = max(updated.confidence, 0.91)
        updated.status = "routed"
        updated.summary = f"{dept_def.name}: {existing.student_message[:80]}"
        sla_txt = (
            f"{updated.sla_minutes // 60} hours"
            if updated.sla_minutes >= 60 and updated.sla_minutes % 60 == 0
            else f"{updated.sla_minutes} mins"
        )
        updated.student_response = (
            f"Thanks for clarifying! Your request is now confirmed and routed to {dept_def.name} "
            f"({dept_def.queue_code}) at priority {updated.priority} (target response: {sla_txt})."
        )

    updated.id = existing.id
    updated.ticket_number = existing.ticket_number
    updated.created_at = existing.created_at
    updated.student_message = existing.student_message
    updated.clarification_history = existing.clarification_history + [
        {"question": existing.clarification.question or "Clarification", "answer": req.answer.strip()}
    ]
    return save_ticket(updated)


def apply_feedback(ticket_id: str, req: FeedbackRequest) -> TicketRecord | None:
    ticket = get_ticket(ticket_id)
    if not ticket:
        return None

    if req.override_department_id and req.override_department_id in DEPARTMENTS:
        dept = DEPARTMENTS[req.override_department_id]
        if ticket.primary_department_id != req.override_department_id:
            ticket.was_overridden = True
            ticket.was_routing_accurate = False
            ticket.agent_notes.append(
                f"Re-routed from {ticket.primary_department_name} to {dept.name}"
            )
            ticket.primary_department_id = dept.id
            ticket.primary_department_name = dept.name
            ticket.primary_queue_code = dept.queue_code

    if req.override_priority and req.override_priority in PRIORITY_SLA_MINUTES:
        ticket.priority = req.override_priority
        ticket.sla_minutes = PRIORITY_SLA_MINUTES[req.override_priority]

    if req.status:
        ticket.status = req.status

    if req.was_routing_accurate is not None:
        ticket.was_routing_accurate = req.was_routing_accurate

    if req.agent_note and req.agent_note.strip():
        ticket.agent_notes.append(req.agent_note.strip())

    ticket.updated_at = _now_iso()
    return save_ticket(ticket)


def update_ticket(ticket_id: str, req: TicketUpdateRequest) -> TicketRecord | None:
    return apply_feedback(
        ticket_id,
        FeedbackRequest(
            override_department_id=req.assigned_department_id,
            override_priority=req.priority,
            status=req.status,
            agent_note=req.agent_note,
        ),
    )
