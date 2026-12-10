"""Pydantic v2 data models for Student_Help ai."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


PriorityLevel = Literal["P1", "P2", "P3", "P4"]
TicketStatus = Literal["triaged", "clarifying", "routed", "escalated", "deflected", "resolved"]


class StudentContext(BaseModel):
    student_name: Optional[str] = Field(default="Alex Rivera", max_length=120)
    student_id: Optional[str] = Field(default=None, max_length=40)
    student_type: Literal["undergraduate", "graduate", "international", "online", "prospective"] = "undergraduate"
    campus_location: Optional[str] = Field(default="Main Campus", max_length=80)
    channel: Literal["web_portal", "mobile_app", "email", "chat"] = "web_portal"


class TriageRequest(BaseModel):
    message: str = Field(..., min_length=3, max_length=4000)
    context: StudentContext = Field(default_factory=StudentContext)
    use_llm: bool = Field(default=True, description="Attempt live LLM triage before falling back to local hybrid NLP")


class ClarifyRequest(BaseModel):
    answer: str = Field(..., min_length=1, max_length=1000)
    selected_option_id: Optional[str] = None
    use_llm: bool = True


class FeedbackRequest(BaseModel):
    override_department_id: Optional[str] = None
    override_priority: Optional[PriorityLevel] = None
    status: Optional[TicketStatus] = None
    agent_note: Optional[str] = Field(default=None, max_length=1000)
    was_routing_accurate: Optional[bool] = None


class TicketUpdateRequest(BaseModel):
    status: Optional[TicketStatus] = None
    assigned_department_id: Optional[str] = None
    priority: Optional[PriorityLevel] = None
    agent_note: Optional[str] = Field(default=None, max_length=1000)


class LLMTestRequest(BaseModel):
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    model: Optional[str] = None
    auth_mode: Optional[str] = None
    persist_runtime: bool = False


class DepartmentScore(BaseModel):
    department_id: str
    department_name: str
    queue_code: str
    score: float = Field(..., ge=0.0, le=1.0)
    matched_signals: list[str] = Field(default_factory=list)


class ExtractedEntity(BaseModel):
    kind: str
    value: str
    confidence: float = 0.9


class ClarificationOption(BaseModel):
    id: str
    label: str
    department_hint: Optional[str] = None


class ClarificationPrompt(BaseModel):
    needed: bool = False
    question: Optional[str] = None
    options: list[ClarificationOption] = Field(default_factory=list)


class SelfServicePlaybook(BaseModel):
    id: str
    title: str
    estimated_minutes: int
    steps: list[str]
    action_label: str
    action_url: str


class CrisisBanner(BaseModel):
    triggered: bool = False
    severity: Literal["none", "urgent_care", "immediate_crisis"] = "none"
    headline: str = ""
    guidance: str = ""
    hotlines: list[dict[str, str]] = Field(default_factory=list)


class ReasoningStage(BaseModel):
    stage: str
    status: Literal["completed", "flagged", "skipped"]
    summary: str
    latency_ms: int = 0


class TicketRecord(BaseModel):
    id: str
    ticket_number: str
    created_at: str
    updated_at: str
    student_message: str
    clarification_history: list[dict[str, str]] = Field(default_factory=list)
    student_context: StudentContext
    status: TicketStatus
    priority: PriorityLevel
    sla_minutes: int
    sla_due_at: str
    primary_department_id: str
    primary_department_name: str
    primary_queue_code: str
    secondary_department_ids: list[str] = Field(default_factory=list)
    secondary_department_names: list[str] = Field(default_factory=list)
    confidence: float
    department_scores: list[DepartmentScore] = Field(default_factory=list)
    summary: str
    student_response: str
    agent_handoff_brief: list[str] = Field(default_factory=list)
    routing_rationale: str
    extracted_entities: list[ExtractedEntity] = Field(default_factory=list)
    clarification: ClarificationPrompt = Field(default_factory=ClarificationPrompt)
    self_service: Optional[SelfServicePlaybook] = None
    crisis: CrisisBanner = Field(default_factory=CrisisBanner)
    reasoning_pipeline: list[ReasoningStage] = Field(default_factory=list)
    issue_breakdown: list[dict[str, str]] = Field(default_factory=list)
    action_plan: list[str] = Field(default_factory=list)
    documents_to_gather: list[str] = Field(default_factory=list)
    outreach_template: dict[str, str] = Field(default_factory=dict)
    privacy_badge: str = "FERPA Protected • Standard Support Scope"
    follow_up_at: str = ""
    engine_used: Literal["live_llm", "hybrid_nlp", "hybrid_nlp_fallback"]
    llm_status_detail: str = ""
    processing_ms: int = 0
    was_overridden: bool = False
    was_routing_accurate: Optional[bool] = None
    agent_notes: list[str] = Field(default_factory=list)


class DepartmentInfo(BaseModel):
    id: str
    name: str
    queue_code: str
    primary_contact_role: str
    tagline: str
    hours: str
    location: str
    contact_email: str
    phone: str
    default_sla_minutes: int
    escalation_team: str
    capabilities: list[str]
    common_issues: list[str] = Field(default_factory=list)
    active_tickets: int = 0
    avg_confidence: float = 0.0
    color: str


class AnalyticsSummary(BaseModel):
    total_tickets: int
    deflected_count: int
    deflection_rate: float
    escalated_count: int
    p1_count: int
    avg_confidence: float
    avg_processing_ms: int
    estimated_hours_saved: float
    routing_accuracy_rate: Optional[float]
    reviewed_count: int
    by_department: list[dict[str, Any]]
    by_priority: list[dict[str, Any]]
    by_status: list[dict[str, Any]]
    by_engine: list[dict[str, Any]]
