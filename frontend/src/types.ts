export type PriorityLevel = 'P1' | 'P2' | 'P3' | 'P4'
export type TicketStatus = 'triaged' | 'clarifying' | 'routed' | 'escalated' | 'deflected' | 'resolved'

export interface StudentContext {
  student_name?: string
  student_id?: string
  student_type: 'undergraduate' | 'graduate' | 'international' | 'online' | 'prospective'
  campus_location?: string
  channel: 'web_portal' | 'mobile_app' | 'email' | 'chat'
}

export interface DepartmentScore {
  department_id: string
  department_name: string
  queue_code: string
  score: number
  matched_signals: string[]
}

export interface ExtractedEntity {
  kind: string
  value: string
  confidence: number
}

export interface ClarificationOption {
  id: string
  label: string
  department_hint?: string | null
}

export interface ClarificationPrompt {
  needed: boolean
  question?: string | null
  options: ClarificationOption[]
}

export interface SelfServicePlaybook {
  id: string
  title: string
  estimated_minutes: number
  steps: string[]
  action_label: string
  action_url: string
}

export interface CrisisBanner {
  triggered: boolean
  severity: 'none' | 'urgent_care' | 'immediate_crisis'
  headline: string
  guidance: string
  hotlines: { name: string; contact: string; type: string }[]
}

export interface ReasoningStage {
  stage: string
  status: 'completed' | 'flagged' | 'skipped'
  summary: string
  latency_ms: number
}

export interface IssueBreakdownItem {
  category: string
  issue: string
  urgency: string
  department_id: string
  department_name?: string
  who_to_contact?: string
  what_they_can_do: string
}

export interface TicketRecord {
  id: string
  ticket_number: string
  created_at: string
  updated_at: string
  student_message: string
  clarification_history: { question: string; answer: string }[]
  student_context: StudentContext
  status: TicketStatus
  priority: PriorityLevel
  sla_minutes: number
  sla_due_at: string
  primary_department_id: string
  primary_department_name: string
  primary_queue_code: string
  secondary_department_ids: string[]
  secondary_department_names: string[]
  confidence: number
  department_scores: DepartmentScore[]
  summary: string
  student_response: string
  agent_handoff_brief: string[]
  routing_rationale: string
  extracted_entities: ExtractedEntity[]
  clarification: ClarificationPrompt
  self_service?: SelfServicePlaybook | null
  crisis: CrisisBanner
  reasoning_pipeline: ReasoningStage[]
  issue_breakdown: IssueBreakdownItem[]
  action_plan: string[]
  documents_to_gather: string[]
  outreach_template: {
    to_office?: string
    contact_role?: string
    to_email?: string
    subject?: string
    body?: string
  }
  privacy_badge: string
  follow_up_at: string
  engine_used: 'live_llm' | 'hybrid_nlp' | 'hybrid_nlp_fallback'
  llm_status_detail: string
  processing_ms: number
  was_overridden: boolean
  was_routing_accurate?: boolean | null
  agent_notes: string[]
}

export interface DepartmentInfo {
  id: string
  name: string
  queue_code: string
  primary_contact_role: string
  tagline: string
  hours: string
  location: string
  contact_email: string
  phone: string
  default_sla_minutes: number
  escalation_team: string
  capabilities: string[]
  common_issues: string[]
  active_tickets: number
  avg_confidence: number
  color: string
}

export interface AnalyticsSummary {
  total_tickets: intLike
  deflected_count: number
  deflection_rate: number
  escalated_count: number
  p1_count: number
  avg_confidence: number
  avg_processing_ms: number
  estimated_hours_saved: number
  routing_accuracy_rate?: number | null
  reviewed_count: number
  by_department: {
    department_id: string
    department_name: string
    count: number
    p1_count: number
    avg_confidence: number
  }[]
  by_priority: { priority: string; count: number }[]
  by_status: { status: string; count: number }[]
  by_engine: { engine: string; count: number }[]
}

type intLike = number

export interface HealthInfo {
  status: string
  service: string
  llm_configured: boolean
  llm_model: string
  llm_base_url: string
  llm_key_masked: string
}
