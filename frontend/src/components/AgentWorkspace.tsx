import { useMemo, useState } from 'react'
import { Check, CheckCircle2, FileText, RefreshCw, Search, ShieldAlert, ThumbsDown, ThumbsUp } from 'lucide-react'
import { api } from '../api'
import type { DepartmentInfo, PriorityLevel, TicketRecord, TicketStatus } from '../types'

interface Props {
  tickets: TicketRecord[]
  departments: DepartmentInfo[]
  onRefresh: () => void
}

export function AgentWorkspace({ tickets, departments, onRefresh }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null)
  const [deptFilter, setDeptFilter] = useState('all')
  const [prioFilter, setPrioFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [overrideDept, setOverrideDept] = useState('')
  const [overridePrio, setOverridePrio] = useState<PriorityLevel | ''>('')
  const [agentNote, setAgentNote] = useState('')
  const [saving, setSaving] = useState(false)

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

  const selected = filtered.find((t) => t.id === selectedId) || filtered[0] || null

  async function applyAction(payload: {
    override_department_id?: string
    override_priority?: PriorityLevel
    status?: TicketStatus
    agent_note?: string
    was_routing_accurate?: boolean
  }) {
    if (!selected || saving) return
    setSaving(true)
    try {
      await api.feedback(selected.id, payload)
      setAgentNote('')
      setOverrideDept('')
      setOverridePrio('')
      onRefresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Filter Toolbar */}
      <div className="card" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={15} style={{ position: 'absolute', left: 11, top: 11, color: 'var(--text-subtle)' }} />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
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
        <button className="btn btn-secondary btn-sm" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Master-Detail Split */}
      <div className="two-col-agent">
        {/* Ticket Queue List */}
        <div className="card" style={{ padding: 10, maxHeight: '72vh', overflowY: 'auto', display: 'grid', gap: 8 }}>
          {filtered.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-subtle)', fontSize: 13.5 }}>
              No tickets match your filters.
            </div>
          ) : (
            filtered.map((t) => {
              const active = selected?.id === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  style={{
                    textAlign: 'left',
                    width: '100%',
                    border: active ? '1.5px solid var(--brand)' : '1px solid var(--border)',
                    background: active ? 'var(--brand-soft)' : '#fff',
                    borderRadius: 11,
                    padding: 12,
                    cursor: 'pointer',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{t.ticket_number}</span>
                      <span className={`pill prio-${t.priority}`} style={{ padding: '1px 7px', fontSize: 11 }}>{t.priority}</span>
                      <span className={`pill status-${t.status}`} style={{ padding: '1px 7px', fontSize: 11 }}>{t.status}</span>
                    </div>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                      {Math.round(t.confidence * 100)}%
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.35 }}>
                    {t.summary}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-subtle)' }}>
                    <span>{t.primary_department_name}</span>
                    <span>{t.student_context.student_name || 'Student'}</span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Selected Ticket Detail */}
        {selected ? (
          <div className="card-elevated" style={{ padding: 22, display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{selected.ticket_number}</span>
                  <span className={`pill prio-${selected.priority}`}>{selected.priority} • {selected.sla_minutes}m SLA</span>
                  <span className={`pill status-${selected.status}`}>{selected.status.toUpperCase()}</span>
                  {selected.crisis.triggered && (
                    <span className="pill" style={{ background: '#be123c', color: '#fff' }}>
                      <ShieldAlert size={12} /> Crisis Protocol
                    </span>
                  )}
                </div>
                <h2 style={{ margin: 0, fontSize: 18.5, fontWeight: 800 }}>{selected.summary}</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-subtle)', marginTop: 4 }}>
                  Student: <strong>{selected.student_context.student_name}</strong> ({selected.student_context.student_id || 'ID N/A'},{' '}
                  {selected.student_context.student_type}) • Queue <code className="mono">{selected.primary_queue_code}</code>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={saving}
                  onClick={() => applyAction({ was_routing_accurate: true })}
                  title="Confirm AI routing was accurate"
                >
                  <ThumbsUp size={14} color="#059669" /> Accurate
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={saving}
                  onClick={() => applyAction({ was_routing_accurate: false })}
                  title="Flag routing mismatch"
                >
                  <ThumbsDown size={14} color="#e11d48" /> Mismatch
                </button>
              </div>
            </div>

            <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border)', borderRadius: 10, padding: 13 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-subtle)', textTransform: 'uppercase', marginBottom: 5 }}>
                Original Student Inquiry
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{selected.student_message}</div>
            </div>

            <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 10, padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 800, color: '#3730a3', marginBottom: 8 }}>
                <FileText size={15} /> AI Agent Handoff Brief (Zero-Repeat Context)
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: '#1e1b4b', lineHeight: 1.55 }}>
                {selected.agent_handoff_brief.map((b, i) => (
                  <li key={i} style={{ marginBottom: 3 }}>{b}</li>
                ))}
              </ul>
              <div style={{ marginTop: 8, fontSize: 12, color: '#4338ca' }}>
                <strong>Rationale:</strong> {selected.routing_rationale}
              </div>
            </div>

            {/* Human-in-the-Loop Re-route & Workflow Controls */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'grid', gap: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>Human-in-the-Loop Routing & Resolution</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 10 }}>
                <select className="select" value={overrideDept} onChange={(e) => setOverrideDept(e.target.value)}>
                  <option value="">Keep Department ({selected.primary_department_name})</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>Re-route → {d.name}</option>
                  ))}
                </select>
                <select className="select" value={overridePrio} onChange={(e) => setOverridePrio(e.target.value as PriorityLevel | '')}>
                  <option value="">Keep ({selected.priority})</option>
                  <option value="P1">P1 (15m)</option>
                  <option value="P2">P2 (2h)</option>
                  <option value="P3">P3 (24h)</option>
                  <option value="P4">P4 (72h)</option>
                </select>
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
                  Escalate to Lead
                </button>
                <button className="btn btn-secondary btn-sm" disabled={saving} onClick={() => applyAction({ status: 'deflected' })}>
                  Mark Self-Service Deflected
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
    </div>
  )
}
