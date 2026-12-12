import { useMemo, useState } from 'react'
import { Check, CheckCircle2, FileText, Inbox, RefreshCw, Search, ShieldAlert, ThumbsDown, ThumbsUp } from 'lucide-react'
import { api } from '../api'
import type { DepartmentInfo, PriorityLevel, TicketRecord, TicketStatus } from '../types'

interface Props {
  tickets: TicketRecord[]
  departments: DepartmentInfo[]
  onTicketUpdated?: (ticket: TicketRecord) => void
  onRefresh: () => Promise<void> | void
}

function formatStatus(status: string): string {
  if (!status) return ''
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
}

function formatDuration(minutes: number): string {
  if (minutes >= 60) {
    const hrs = Math.round((minutes / 60) * 10) / 10
    return `${hrs} h`
  }
  return `${minutes} min`
}

export function AgentWorkspace({ tickets, departments, onTicketUpdated, onRefresh }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null)
  const [deptFilter, setDeptFilter] = useState('all')
  const [prioFilter, setPrioFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [overrideDept, setOverrideDept] = useState('')
  const [overridePrio, setOverridePrio] = useState<PriorityLevel | ''>('')
  const [agentNote, setAgentNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (deptFilter !== 'all' && t.primary_department_id !== deptFilter) return false
      if (prioFilter !== 'all' && t.priority !== prioFilter) return false
      if (statusFilter !== 'all' && t.status !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          t.ticket_number.toLowerCase().includes(q) ||
          t.summary.toLowerCase().includes(q) ||
          t.student_message.toLowerCase().includes(q) ||
          t.primary_department_name.toLowerCase().includes(q) ||
          (t.student_context.student_name || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [tickets, deptFilter, prioFilter, statusFilter, search])

  const activeTickets = useMemo(() => filtered.filter((t) => t.status !== 'resolved'), [filtered])
  const resolvedTickets = useMemo(() => filtered.filter((t) => t.status === 'resolved'), [filtered])

  const selected = filtered.find((t) => t.id === selectedId) || activeTickets[0] || resolvedTickets[0] || null

  async function applyAction(payload: {
    override_department_id?: string
    override_priority?: PriorityLevel
    status?: TicketStatus
    agent_note?: string
    was_routing_accurate?: boolean
  }) {
    if (!selected || saving) return
    setSaving(true)
    setActionError(null)
    try {
      const updated = await api.feedback(selected.id, payload)
      onTicketUpdated?.(updated)
      setAgentNote('')
      setOverrideDept('')
      setOverridePrio('')
      await onRefresh()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Filter Toolbar */}
      <div className="agent-toolbar" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--brand)',
              zIndex: 2,
              pointerEvents: 'none',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Search ticket #, student, keyword..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="select" style={{ width: 'auto', minWidth: 190 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="all">All Departments ({tickets.length})</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select className="select" style={{ width: 'auto' }} value={prioFilter} onChange={(e) => setPrioFilter(e.target.value)}>
          <option value="all">All Priorities</option>
          <option value="P1">P1 Critical (15m)</option>
          <option value="P2">P2 Urgent (2h)</option>
          <option value="P3">P3 Standard (24h)</option>
          <option value="P4">P4 Low (72h)</option>
        </select>
        <select className="select" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="escalated">Escalated</option>
          <option value="clarifying">Clarifying</option>
          <option value="routed">Routed</option>
          <option value="deflected">Deflected</option>
          <option value="resolved">Resolved</option>
        </select>
        <button
          type="button"
          className="glass-icon-btn"
          onClick={onRefresh}
          aria-label="Refresh tickets"
          title="Refresh tickets"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {/* Master-Detail Split */}
      <div className="two-col-agent">
        {/* Ticket Queue List (Active / Unresolved only) */}
        <div className="agent-queue-col">
          <div className="agent-queue-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '18px 18px 12px', flexShrink: 0 }}>
              <Inbox size={18} color="var(--brand)" />
              <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>Active Queue</h3>
              <span
                className="mono"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  background: 'var(--brand-soft)',
                  color: 'var(--brand-dark)',
                  border: '1px solid var(--brand-border)',
                  padding: '2px 9px',
                  borderRadius: 999,
                }}
              >
                {activeTickets.length}
              </span>
            </div>
            <div className="agent-queue-list custom-scrollbar" style={{ padding: '2px 14px 14px' }}>
              {activeTickets.length === 0 ? (
                <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-subtle)', fontSize: 13.5 }}>
                  No active tickets match your filters.
                </div>
              ) : (
                activeTickets.map((t) => {
                  const active = selected?.id === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={`ticket-item ${active ? 'active' : ''}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-subtle)' }}>
                          {t.ticket_number}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <span
                            className="mono"
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: 'var(--brand-dark)',
                              background: 'var(--brand-soft)',
                              border: '1px solid var(--brand-border)',
                              padding: '1px 7px',
                              borderRadius: 999,
                            }}
                          >
                            {Math.round(t.confidence * 100)}%
                          </span>
                          <span className={`pill prio-${t.priority}`} style={{ padding: '1px 7px', fontSize: 11 }}>
                            {t.priority}
                          </span>
                          <span className={`pill status-${t.status}`} style={{ padding: '1px 8px', fontSize: 11 }}>
                            {formatStatus(t.status)}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.4 }}>
                        {t.summary}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--text-subtle)' }}>
                        <span>{t.primary_department_name}</span>
                        <span style={{ flexShrink: 0 }}>{t.student_context.student_name || 'Student'}</span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>

        {/* Selected Ticket Detail */}
        {selected ? (
          <div className="agent-detail-panel" style={{ padding: 22, display: 'grid', gap: 16 }}>
            <div style={{ display: 'grid', gap: 10 }}>
              {/* Top Row: Ticket # on left, Tags on right */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span className="mono" style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-subtle)' }}>
                  {selected.ticket_number}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span className={`pill prio-${selected.priority}`}>
                    {selected.priority} • {formatDuration(selected.sla_minutes)}
                  </span>
                  <span className={`pill status-${selected.status}`}>{formatStatus(selected.status)}</span>
                  {selected.crisis.triggered && (
                    <span className="pill" style={{ background: '#be123c', color: '#fff' }}>
                      <ShieldAlert size={12} /> Crisis Protocol
                    </span>
                  )}
                </div>
              </div>

              {/* Title & Student Meta + Icon-only Feedback on right */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.35 }}>
                    {selected.summary.endsWith('...')
                      ? `${selected.primary_department_name}: ${selected.student_message}`
                      : selected.summary}
                  </h2>
                  <div style={{ fontSize: 12.5, color: 'var(--text-subtle)', marginTop: 6 }}>
                    Student: <strong>{selected.student_context.student_name || 'Student'}</strong> (
                    {selected.student_context.student_id || 'ID N/A'}, {selected.student_context.student_type}) • Queue{' '}
                    <code className="mono">{selected.primary_queue_code}</code>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="glass-icon-btn"
                    style={{
                      width: 34,
                      height: 34,
                      borderWidth: selected.was_routing_accurate === true ? 1.5 : 1,
                      borderColor: selected.was_routing_accurate === true ? '#10b981' : undefined,
                      background: selected.was_routing_accurate === true ? '#d1fae5' : undefined,
                      boxShadow: selected.was_routing_accurate === true ? '0 0 0 2px rgba(16, 185, 129, 0.18)' : undefined,
                    }}
                    disabled={saving}
                    onClick={() => applyAction({ was_routing_accurate: true })}
                    aria-label="Mark routing accurate"
                    aria-pressed={selected.was_routing_accurate === true}
                    title="Routing is accurate"
                  >
                    <ThumbsUp size={15} color="#059669" />
                  </button>
                  <button
                    type="button"
                    className="glass-icon-btn"
                    style={{
                      width: 34,
                      height: 34,
                      borderWidth: selected.was_routing_accurate === false ? 1.5 : 1,
                      borderColor: selected.was_routing_accurate === false ? '#e11d48' : undefined,
                      background: selected.was_routing_accurate === false ? '#ffe4e6' : undefined,
                      boxShadow: selected.was_routing_accurate === false ? '0 0 0 2px rgba(225, 29, 72, 0.18)' : undefined,
                    }}
                    disabled={saving}
                    onClick={() => applyAction({ was_routing_accurate: false })}
                    aria-label="Flag routing mismatch"
                    aria-pressed={selected.was_routing_accurate === false}
                    title="Flag routing mismatch"
                  >
                    <ThumbsDown size={15} color="#e11d48" />
                  </button>
                </div>
              </div>
              {actionError && (
                <div style={{ marginTop: 8, fontSize: 12, color: '#be123c', fontWeight: 600 }}>
                  Failed to save action: {actionError}
                </div>
              )}
            </div>

            <div style={{ background: 'rgba(248, 250, 252, 0.72)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-subtle)', textTransform: 'uppercase', marginBottom: 5 }}>
                Original Student Inquiry
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{selected.student_message}</div>
            </div>

            <div style={{ background: 'rgba(224, 242, 254, 0.65)', border: '1px solid var(--brand-border)', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 800, color: 'var(--brand-dark)', marginBottom: 8 }}>
                <FileText size={15} /> Case Summary & Context
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text)', lineHeight: 1.55 }}>
                {selected.agent_handoff_brief.map((b, i) => (
                  <li key={i} style={{ marginBottom: 3 }}>{b}</li>
                ))}
              </ul>
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--brand-dark)' }}>
                <strong>Rationale:</strong> {selected.routing_rationale}
              </div>
            </div>

            {/* Department Routing & Status Controls */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'grid', gap: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Department Routing & Status</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 165px', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Department
                  </label>
                  <select className="select" value={overrideDept} onChange={(e) => setOverrideDept(e.target.value)}>
                    <option value="">Keep Department ({selected.primary_department_name})</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>Re-route → {d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-subtle)', marginBottom: 4 }}>
                    Priority
                  </label>
                  <select className="select" value={overridePrio} onChange={(e) => setOverridePrio(e.target.value as PriorityLevel | '')}>
                    <option value="">Keep ({selected.priority})</option>
                    <option value="P1">P1 (15 min)</option>
                    <option value="P2">P2 (2 h)</option>
                    <option value="P3">P3 (24 h)</option>
                    <option value="P4">P4 (72 h)</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Add agent resolution or handoff note..."
                  value={agentNote}
                  onChange={(e) => setAgentNote(e.target.value)}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={saving || (!overrideDept && !overridePrio && !agentNote.trim())}
                  onClick={() =>
                    applyAction({
                      override_department_id: overrideDept || undefined,
                      override_priority: overridePrio || undefined,
                      agent_note: agentNote || undefined,
                    })
                  }
                >
                  <Check size={14} /> Apply
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="btn btn-success btn-sm" disabled={saving} onClick={() => applyAction({ status: 'resolved' })}>
                  <CheckCircle2 size={14} /> Mark Resolved
                </button>
                <button className="btn btn-secondary btn-sm" disabled={saving} onClick={() => applyAction({ status: 'escalated' })}>
                  Escalate Ticket
                </button>
                <button className="btn btn-secondary btn-sm" disabled={saving} onClick={() => applyAction({ status: 'deflected' })}>
                  Resolved via Self-Service
                </button>
              </div>
              {selected.agent_notes.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-muted)', padding: 10, borderRadius: 8 }}>
                  <strong>Audit Log:</strong>
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {selected.agent_notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Panel: Resolved Issues */}
      <div className="agent-resolved-panel" style={{ padding: 20, display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <CheckCircle2 size={18} color="#059669" />
            <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>Resolved Issues</h3>
            <span
              className="mono"
              style={{
                fontSize: 12,
                fontWeight: 700,
                background: 'var(--emerald-soft)',
                color: '#065f46',
                border: '1px solid #a7f3d0',
                padding: '2px 9px',
                borderRadius: 999,
              }}
            >
              {resolvedTickets.length}
            </span>
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--text-subtle)' }}>
            Click any resolved ticket to inspect its full details above.
          </span>
        </div>

        {resolvedTickets.length === 0 ? (
          <div style={{ padding: '18px 12px', textAlign: 'center', color: 'var(--text-subtle)', fontSize: 13.5 }}>
            No resolved tickets match your current filters.
          </div>
        ) : (
          <div className="resolved-grid">
            {resolvedTickets.map((t) => {
              const active = selected?.id === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id)
                    document.querySelector('.main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className={`ticket-item ${active ? 'active' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-subtle)' }}>
                      {t.ticket_number}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--brand-dark)',
                          background: 'var(--brand-soft)',
                          border: '1px solid var(--brand-border)',
                          padding: '1px 7px',
                          borderRadius: 999,
                        }}
                      >
                        {Math.round(t.confidence * 100)}%
                      </span>
                      <span className={`pill prio-${t.priority}`} style={{ padding: '1px 7px', fontSize: 11 }}>
                        {t.priority}
                      </span>
                      <span className={`pill status-${t.status}`} style={{ padding: '1px 8px', fontSize: 11 }}>
                        {formatStatus(t.status)}
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.4 }}>
                    {t.summary}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--text-subtle)' }}>
                    <span>{t.primary_department_name}</span>
                    <span style={{ flexShrink: 0 }}>{t.student_context.student_name || 'Student'}</span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
