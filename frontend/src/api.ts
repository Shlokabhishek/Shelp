import type {
  AnalyticsSummary,
  DepartmentInfo,
  HealthInfo,
  PriorityLevel,
  StudentContext,
  TicketRecord,
  TicketStatus,
} from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const targetUrl = url.startsWith('http') ? url : `${API_BASE}${url}`
  const res = await fetch(targetUrl, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => req<HealthInfo>('/api/health'),
  departments: () => req<DepartmentInfo[]>('/api/departments'),
  analytics: () => req<AnalyticsSummary>('/api/analytics'),
  tickets: (params?: { department_id?: string; priority?: string; status?: string; search?: string }) => {
    const sp = new URLSearchParams()
    if (params?.department_id && params.department_id !== 'all') sp.set('department_id', params.department_id)
    if (params?.priority && params.priority !== 'all') sp.set('priority', params.priority)
    if (params?.status && params.status !== 'all') sp.set('status', params.status)
    if (params?.search?.trim()) sp.set('search', params.search.trim())
    const q = sp.toString()
    return req<TicketRecord[]>(`/api/tickets${q ? `?${q}` : ''}`)
  },
  triage: (message: string, context: StudentContext, use_llm = true) =>
    req<TicketRecord>('/api/triage', {
      method: 'POST',
      body: JSON.stringify({ message, context, use_llm }),
    }),
  clarify: (ticketId: string, answer: string, selected_option_id?: string, use_llm = true) =>
    req<TicketRecord>(`/api/triage/${ticketId}/clarify`, {
      method: 'POST',
      body: JSON.stringify({ answer, selected_option_id, use_llm }),
    }),
  feedback: (
    ticketId: string,
    payload: {
      override_department_id?: string
      override_priority?: PriorityLevel
      status?: TicketStatus
      agent_note?: string
      was_routing_accurate?: boolean
    }
  ) =>
    req<TicketRecord>(`/api/triage/${ticketId}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  testLlm: (payload: {
    api_key?: string
    base_url?: string
    model?: string
    auth_mode?: string
    persist_runtime?: boolean
  }) =>
    req<{
      ok: boolean
      status_code: number
      detail: string
      active_model: string
      active_base_url: string
      active_key_masked: string
    }>('/api/settings/test-llm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
